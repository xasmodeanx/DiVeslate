"""DS-REQ-032/033. Render an authorized static PPTX in an isolated converter with no network."""

import json
import re
import subprocess
import xml.etree.ElementTree as ET
from io import BytesIO
from pathlib import PurePosixPath
from tempfile import TemporaryFile
from zipfile import ZipFile

MAX_BYTES = 128 * 1024 * 1024
MAX_PART = 32 * 1024 * 1024


def slides(data):
    """Require one ordinary static package with explicit order and no hidden or active slide content."""
    with ZipFile(BytesIO(data)) as doc:
        entries = doc.infolist()
        if (
            len(entries) > 5000
            or len(entries) != len({i.filename.casefold() for i in entries})
            or sum(i.file_size for i in entries) > 256_000_000
        ):
            raise ValueError("Unsupported deck")
        for entry in entries:
            name = entry.filename.casefold()
            if (
                entry.flag_bits & 1
                or name.startswith("/")
                or "\\" in name
                or ".." in PurePosixPath(name).parts
                or (
                    name.endswith(".bin")
                    and not re.fullmatch(r"ppt/printersettings/printersettings[0-9]+\.bin", name)
                )
                or name.endswith((".vba", ".exe", ".js", ".swf"))
                or name.startswith(("ppt/embeddings/", "ppt/activex/"))
            ):
                raise ValueError("Unsupported deck contents")
            if name.endswith((".xml", ".rels")):
                if entry.file_size > MAX_PART:
                    raise ValueError("Oversize presentation part")
                raw = doc.read(entry.filename)
                if b"\0" in raw or re.search(
                    rb"<!\s*(?:DOCTYPE|ENTITY)|macroenabled|vbaproject|oleobject", raw, re.IGNORECASE
                ):
                    raise ValueError("Unsupported XML")
                node = ET.fromstring(raw)
                if name.endswith(".rels") and any(
                    child.get("TargetMode", "").casefold() == "external" for child in node
                ):
                    raise ValueError("Use an approved standalone export")
                if name.startswith("ppt/slides/slide") and node.get("show", "1") not in {"1", "true"}:
                    raise ValueError("Export just the slides cleared for display")
        listing = ET.fromstring(doc.read("ppt/presentation.xml")).findall("./{*}sldIdLst/{*}sldId")
        if not 1 <= len(listing) <= 3000:
            raise ValueError("Slide count")
        return len(listing)


def render(data):
    """Produce only PDF bytes on stdout. Input, profile and output exist inside a temporary namespace."""
    expected = slides(data)
    flags = {
        name: {"type": "boolean", "value": "false"}
        for name in [
            "ExportNotes",
            "ExportNotesPages",
            "ExportOnlyNotesPages",
            "ExportHiddenSlides",
            "ExportBookmarks",
            "ExportFormFields",
            "IsAddStream",
        ]
    }
    args = [
        "/usr/bin/prlimit",
        "--as=3221225472",
        "--fsize=" + str(MAX_BYTES),
        "--cpu=90",
        "--",
        "/usr/bin/bwrap",
        "--die-with-parent",
        "--unshare-all",
        "--new-session",
        "--clearenv",
        "--setenv",
        "PATH",
        "/usr/bin",
        "--setenv",
        "HOME",
        "/tmp",
        "--setenv",
        "LANG",
        "C.UTF-8",
        "--setenv",
        "SAL_USE_VCLPLUGIN",
        "svp",
        "--ro-bind",
        "/usr",
        "/usr",
        "--symlink",
        "usr/lib",
        "/lib",
        "--symlink",
        "usr/lib64",
        "/lib64",
        "--symlink",
        "usr/bin",
        "/bin",
        "--ro-bind",
        "/etc/fonts",
        "/etc/fonts",
        "--ro-bind",
        "/etc/libreoffice",
        "/etc/libreoffice",
        "--proc",
        "/proc",
        "--dev",
        "/dev",
        "--size",
        "536870912",
        "--tmpfs",
        "/tmp",
        "--ro-bind-data",
        "0",
        "/tmp/slides.pptx",
        "--chdir",
        "/tmp",
        "--",
        "/bin/sh",
        "-ec",
        "/usr/bin/libreoffice -env:UserInstallation=file:///tmp/profile --headless --nologo "
        '--norestore --nodefault --convert-to "$1" --outdir /tmp /tmp/slides.pptx >/dev/null && '
        "/usr/bin/cat /tmp/slides.pdf",
        "render",
        "pdf:impress_pdf_Export:" + json.dumps(flags, separators=(",", ":")),
    ]
    with TemporaryFile() as output:
        subprocess.run(
            args, input=data, stdout=output, stderr=subprocess.DEVNULL, env={}, check=True, timeout=120
        )
        output.seek(0)
        pdf = output.read(MAX_BYTES + 1)
    if len(pdf) > MAX_BYTES or not pdf.startswith(b"%PDF-"):
        raise ValueError("No complete PDF")
    return pdf, expected
