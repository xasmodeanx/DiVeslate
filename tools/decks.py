"""DS-REQ-002/003/033/034. Make private page images only from explicitly display-cleared decks."""

import argparse
import base64
import gzip
import json
import subprocess
import sys
import xml.etree.ElementTree as ET
from datetime import date
from pathlib import Path
from zipfile import BadZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
sys.path.insert(0, str(ROOT / ".agents/skills/ssi-oracle/scripts"))
import collection  # noqa: E402
import presentation_pdf  # noqa: E402
import private_store as store  # noqa: E402
import readers  # noqa: E402
from readability import check_readable  # noqa: E402

FORMAT = "diveslate-decks-1"
LIMIT = 8 * 1024 * 1024


def eligible(row):
    """Display clearance is independent of text indexing and model access."""
    return (
        row["state"] == "current"
        and {"copy", "display"} <= set(row["uses"])
        and Path(row["file"]).suffix.lower() in {".pdf", ".pptx"}
    )


def picture(pdf, index):
    """Rasterize one physical page. No text layer, annotation, file name, PDF action or presenter note."""
    output = readers.poppler(
        pdf,
        "pdftoppm",
        "-f",
        str(index),
        "-l",
        str(index),
        "-singlefile",
        "-hide-annotations",
        "-scale-to",
        "1920",
        "-jpeg",
        "-jpegopt",
        "quality=91",
        "-",
    )
    if not jpeg(output):
        raise ValueError("Incomplete page render")
    return base64.b64encode(output).decode("ascii")


def jpeg(data):
    return data.startswith(b"\xff\xd8\xff") and data.endswith(b"\xff\xd9") and len(data) <= LIMIT


def build(folder, data, chosen=None):
    """Preserve page order and blank pages. A broken or unapproved selection fails the entire replacement."""
    if collection.day(data["reviewBy"]) < date.today():
        raise ValueError("Expired review")
    wanted = set(chosen or [])
    entries = [row for row in data["sources"] if eligible(row) and (not wanted or row["id"] in wanted)]
    if wanted and (len(entries) != len(chosen) or {row["id"] for row in entries} != wanted):
        raise ValueError("Review requested deck permissions and format")
    decks = []
    total = 0
    for row in entries:
        pdf = collection.read_source(folder, row)
        expected = None
        if row["file"].lower().endswith(".pptx"):
            pdf, expected = presentation_pdf.render(pdf)
        count = readers.pdf_pages(pdf)
        if expected is not None and count != expected:
            raise ValueError("Page count changed")
        page_images = []
        for i in range(1, count + 1):
            image = picture(pdf, i)
            total += len(image)
            if total > store.CAP - 1_000_000:
                raise ValueError("Select a smaller set of decks")
            page_images.append(image)
        decks.append(
            {
                **collection.metadata(row),
                "digest": row["sha256"],
                "pages": page_images,
            }
        )
    result = {
        "format": FORMAT,
        "manifest": collection.digest(collection.canonical(data)),
        "reviewBy": data["reviewBy"],
        "decks": decks,
    }
    return {**result, "revision": collection.digest(collection.canonical(result))}


def check(folder, value):
    """Recheck rights, originals and saved slide bytes before sealing a workspace."""
    data = collection.manifest(folder)
    if (
        value["format"] != FORMAT
        or set(value) != {"format", "manifest", "reviewBy", "decks", "revision"}
        or value["reviewBy"] != data["reviewBy"]
        or collection.day(data["reviewBy"]) < date.today()
        or value["manifest"] != collection.digest(collection.canonical(data))
        or value["revision"]
        != collection.digest(collection.canonical({k: v for k, v in value.items() if k != "revision"}))
        or not isinstance(value["decks"], list)
    ):
        raise ValueError("Unverified deck collection")
    allowed = {row["id"]: row for row in data["sources"] if eligible(row)}
    for deck in value["decks"]:
        row = allowed.pop(deck["id"])
        expected = {**collection.metadata(row), "digest": row["sha256"]}
        if {k: v for k, v in deck.items() if k != "pages"} != expected:
            raise ValueError("Changed deck identity")
        collection.read_source(folder, row)
        if (
            not isinstance(deck["pages"], list)
            or not 1 <= len(deck["pages"]) <= readers.MAX_PAGES
            or not all(jpeg(base64.b64decode(page, validate=True)) for page in deck["pages"])
        ):
            raise ValueError("Missing pages")
    if data != collection.manifest(folder):
        raise ValueError("Source list changed")
    return value


def ingest(home, chosen=None):
    sources, inputs = collection.home_dirs(home)
    with store.locked(sources) as folder, store.locked(inputs) as target:
        path = target / "decks.json.gz"
        prior = store.previous(path)
        data = collection.manifest(folder)
        value = build(folder, data, chosen)
        raw = collection.canonical(value)
        if len(raw) > store.CAP:
            raise ValueError("Oversize classroom collection")
        encoded = gzip.compress(raw, compresslevel=6, mtime=0)
        if gzip.decompress(encoded) != raw:
            raise ValueError("Verification failed")
        check_readable(b'{"format":"diveslate-vault-1","decks":' + raw + b"}")
        if encoded != prior:
            store.replace(path, encoded, expected=prior, before_commit=lambda: check(folder, value))
        else:
            check(folder, value)
        return {
            "result": "verified" if encoded == prior else "saved",
            "decks": len(value["decks"]),
            "pages": sum(len(row["pages"]) for row in value["decks"]),
            "notIncluded": len(data["sources"]) - len(value["decks"]),
            "revision": value["revision"],
        }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--home", type=Path, default=store.HOME)
    parser.add_argument(
        "--only", nargs="+", help="Replace the set with just these authorized source IDs"
    )
    args = parser.parse_args()
    try:
        print(json.dumps(ingest(args.home, args.only)))
    except (
        AttributeError,
        KeyError,
        ValueError,
        TypeError,
        OSError,
        RuntimeError,
        BadZipFile,
        ET.ParseError,
        EOFError,
        subprocess.SubprocessError,
    ):
        parser.exit(
            1,
            "No confirmed update. Check rights, source versions, approved slide exports, conversion tools and available space.\n",
        )
