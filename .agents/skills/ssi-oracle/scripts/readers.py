"""DS-REQ-040/042. Read explicitly authorized, ordinary exports without active content."""

import re
import subprocess
import unicodedata
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from io import BytesIO
from pathlib import PurePosixPath
from tempfile import TemporaryFile
from zipfile import ZipFile

FORMATS = (".md", ".txt", ".html", ".htm", ".pdf", ".pptx", ".docx")
MAX_TEXT = 32_000_000
MAX_PAGES = 3000


def clean(text):
    """Preserve human-readable words, punctuation and displayed numbers."""
    text = unicodedata.normalize("NFC", text)
    return " ".join(
        re.sub(r"[\x00-\x08\x0B-\x1F\u007f-\u009f\u202a-\u202e\u2066-\u2069]", " ", text).split()
    )


def poppler(data, command, *options):
    """Run a system converter without network, owner files, ambient credentials or writable mounts."""
    if command not in {"pdfinfo", "pdftotext", "pdftoppm"} or not data.startswith(b"%PDF-"):
        raise ValueError("Use an ordinary PDF")
    args = [
        "/usr/bin/prlimit",
        "--as=1073741824",
        "--fsize=67108864",
        "--cpu=45",
        "--",
        "/usr/bin/bwrap",
        "--die-with-parent",
        "--unshare-all",
        "--new-session",
        "--clearenv",
        "--setenv",
        "LC_ALL",
        "C",
        "--setenv",
        "HOME",
        "/tmp",
        "--ro-bind",
        "/usr",
        "/usr",
        "--symlink",
        "usr/lib",
        "/lib",
        "--symlink",
        "usr/lib64",
        "/lib64",
        "--ro-bind",
        "/etc/fonts",
        "/etc/fonts",
        "--tmpfs",
        "/tmp",
        "--dev",
        "/dev",
        "--chdir",
        "/tmp",
        "--",
        "/usr/bin/" + command,
        *options,
    ]
    with TemporaryFile() as output:
        subprocess.run(
            args,
            env={},
            input=data,
            stdout=output,
            stderr=subprocess.DEVNULL,
            check=True,
            timeout=60,
        )
        output.seek(0)
        result = output.read(MAX_TEXT + 1)
        if len(result) > MAX_TEXT:
            raise ValueError("Conversion limit")
        return result


def pdf_pages(data):
    """Decline encrypted files. Require a normal export with an independently readable page count."""
    info = poppler(data, "pdfinfo", "-").decode("utf-8", errors="replace")
    pages = re.findall(r"^Pages:\s+([0-9]+)\s*$", info, flags=re.MULTILINE)
    if (
        len(pages) != 1
        or not 1 <= int(pages[0]) <= MAX_PAGES
        or re.findall(r"^Encrypted:\s+(\S+)", info, flags=re.MULTILINE) != ["no"]
    ):
        raise ValueError("Cannot verify unencrypted PDF")
    return int(pages[0])


def read_pdf(data):
    """Use actual PDF page numbers including blank or illustration-only pages."""
    count = pdf_pages(data)
    pages = poppler(data, "pdftotext", "-layout", "-enc", "UTF-8", "-", "-").decode().split("\f")
    if pages and not pages[-1].strip():
        pages.pop()
    if len(pages) != count:
        raise ValueError("Inconsistent page numbers")
    for number, page in enumerate(pages, 1):
        yield "PDF page " + str(number), page


class Page(HTMLParser):
    """Read document text in source order. Never follow or execute embedded links."""

    ignored = frozenset(
        {
            "head",
            "script",
            "style",
            "svg",
            "object",
            "audio",
            "video",
            "template",
            "noscript",
            "iframe",
            "canvas",
        }
    )
    void = frozenset(
        {
            "img",
            "br",
            "meta",
            "link",
            "col",
            "input",
            "embed",
            "param",
            "area",
            "base",
            "hr",
            "source",
            "track",
            "wbr",
        }
    )
    line_breaks = frozenset(
        {
            "h1",
            "h2",
            "h3",
            "h4",
            "h5",
            "h6",
            "br",
            "p",
            "li",
            "div",
            "tr",
            "section",
        }
    )

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.blocks = []
        self.buffer = []
        self.skipped = []

    def flush(self):
        text = clean("".join(self.buffer))
        if text:
            self.blocks.append(text)
        self.buffer = []

    def handle_starttag(self, tag, attrs):
        if tag not in self.void:
            options = dict(attrs)
            if (
                self.skipped
                or tag in self.ignored
                or "hidden" in options
                or options.get("aria-hidden") == "true"
            ):
                self.skipped.append(tag)
                return
        if not self.skipped and tag in self.line_breaks:
            self.flush()

    def handle_endtag(self, tag):
        if self.skipped:
            if tag == self.skipped[-1]:
                self.skipped.pop()
        elif tag in self.line_breaks:
            self.flush()

    def handle_data(self, data):
        if not self.skipped:
            self.buffer.append(data)

    def finish(self):
        self.close()
        self.flush()
        if self.skipped:
            raise ValueError("Unclosed hidden content")
        for i, text in enumerate(self.blocks, 1):
            yield "HTML block " + str(i), text


def read_office(data, suffix):
    """Read body paragraphs or explicit presentation order. Ignore notes, relationships and external media."""
    with ZipFile(BytesIO(data)) as doc:
        entries = doc.infolist()
        paths = {info.filename for info in entries}
        if (
            len(entries) > 5000
            or len(entries) != len(paths)
            or sum(i.file_size for i in entries) > 256_000_000
            or any(i.flag_bits & 1 or i.filename.lower().endswith("vbaproject.bin") for i in entries)
        ):
            raise ValueError("Unsupported document package")

        def xml(name):
            if doc.getinfo(name).file_size > MAX_TEXT:
                raise ValueError("Oversize document part")
            raw = doc.read(name)
            if b"\0" in raw or re.search(rb"<!\s*(?:DOCTYPE|ENTITY)", raw, re.IGNORECASE):
                raise ValueError("Unsupported XML")
            return ET.fromstring(raw)

        def paragraphs(root):
            for par in root.findall(".//{*}p"):
                yield "".join(part.text or "" for part in par.findall(".//{*}t"))

        if suffix == ".docx":
            body = xml("word/document.xml").find("{*}body")
            if body is None:
                raise ValueError("Missing body")
            for position, text in enumerate(paragraphs(body), 1):
                if text.strip():
                    yield "Word paragraph " + str(position), text
            return
        deck = xml("ppt/presentation.xml")
        rels = xml("ppt/_rels/presentation.xml.rels")
        slides = {
            r.attrib["Id"]: r.attrib["Target"]
            for r in rels
            if r.get("Type", "").endswith("/slide") and r.get("TargetMode") != "External"
        }
        order = deck.findall("./{*}sldIdLst/{*}sldId")
        if not 1 <= len(order) <= MAX_PAGES:
            raise ValueError("Slide count")
        for position, item in enumerate(order, 1):
            ids = [v for k, v in item.attrib.items() if k.endswith("}id")]
            if len(ids) != 1:
                raise ValueError("Slide identity")
            target = slides[ids[0]].removeprefix("/ppt/")
            if not re.fullmatch(r"slides/slide\d+\.xml", target):
                raise ValueError("Slide reference")
            slide = xml("ppt/" + target)
            empty = slide.get("show") in {"false", "0"}
            yield (
                "Slide " + str(position),
                "" if empty else "\n".join(paragraphs(slide)),
            )


def sections(data, filename):
    """Yield a stable locator and untrusted plain text. No OCR or interpretation of illustrations."""
    suffix = PurePosixPath(filename).suffix.lower()
    if suffix == ".pdf":
        yield from read_pdf(data)
    elif suffix in {".pptx", ".docx"}:
        yield from read_office(data, suffix)
    elif suffix in {".html", ".htm"}:
        page = Page()
        page.feed(data.decode("utf-8-sig"))
        yield from page.finish()
    elif suffix in {".md", ".txt"}:
        heading = ""
        for line, text in enumerate(data.decode("utf-8-sig").splitlines(), 1):
            if not text.strip():
                continue
            if suffix == ".md" and re.match(r"^#{1,6}\s+", text):
                heading = clean(text.lstrip("#"))[:96]
            yield ("Line " + str(line) + (" · " + heading if heading else "")), text
    else:
        raise ValueError("Unsupported export")


def extract(data, filename):
    """Split long sections into numbered passages. Report skipped pages and retain original locations."""
    parts = []
    gaps = []
    total = 0
    for locator, text in sections(data, filename):
        body = clean(text)
        if not body:
            gaps.append(locator)
            continue
        total += len(body)
        if total > MAX_TEXT:
            raise ValueError("Text size limit")
        fragments = []
        while len(body) > 1500:
            cut = body.rfind(" ", 550, 1501)
            if cut < 0:
                cut = 1500
            fragments.append(body[:cut])
            body = body[cut:].lstrip()
        fragments.append(body)
        for i, part in enumerate(fragments, 1):
            where = locator + (" · passage " + str(i) if len(fragments) > 1 else "")
            parts.append({"locator": where, "text": part})
        if len(parts) > 120000:
            raise ValueError("Passage count limit")
    return parts, gaps
