"""DS-REQ-040-043. Build one complete, permission-bound reference snapshot outside repositories."""

import gzip
import json
import re
import subprocess
from datetime import date
from hashlib import sha256
from io import BytesIO
from pathlib import Path

import private_store as store
import readers

FORMAT = "diveslate-library-2"
INVENTORY = "diveslate-sources-1"
KINDS = ("standards", "instructor", "student", "peg", "itc", "bulletin", "other")
RIGHTS = {"copy", "index", "codex", "display"}
MAX_SOURCE = 128 * 1024 * 1024


def canonical(value):
    return json.dumps(
        value,
        allow_nan=False,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    ).encode()


def digest(data):
    return sha256(data).hexdigest()


def object_pairs(entries):
    if len({key for key, _ in entries}) != len(entries):
        raise ValueError("Duplicate property")
    return dict(entries)


def parse(data):
    return json.loads(data, object_pairs_hook=object_pairs)


def day(value):
    if not isinstance(value, str) or date.fromisoformat(value).isoformat() != value:
        raise ValueError("Use a calendar date")
    return date.fromisoformat(value)


def text(value, limit=128):
    if (
        not isinstance(value, str)
        or not value.strip()
        or readers.clean(value) != value
        or len(value) > limit
    ):
        raise ValueError("Missing or invalid label")
    return value


def manifest(folder):
    """Validate coverage and independent rights. An inventory is a declaration, never a grant of rights."""
    raw = store.read(folder / "sources.json", 4_000_000)
    data = parse(raw)
    required = {"format", "reviewed", "reviewBy", "scopeChecked", "programs", "sources"}
    if (
        not isinstance(data, dict)
        or set(data) != required
        or data["format"] != INVENTORY
        or day(data["reviewed"]) > date.today()
        or day(data["reviewBy"]) < day(data["reviewed"])
        or type(data["scopeChecked"]) is not bool
        or not isinstance(data["programs"], list)
        or not 1 <= len(data["programs"]) <= 1000
        or not isinstance(data["sources"], list)
        or len(data["sources"]) > 5000
    ):
        raise ValueError("Invalid source list")
    programs = {text(name) for name in data["programs"]}
    if len(programs) != len(data["programs"]):
        raise ValueError("Duplicate program")
    ids = set()
    seen = set()
    base = {"id", "program", "kind", "title", "edition", "state"}
    for entry in data["sources"]:
        if not isinstance(entry, dict) or not base <= set(entry):
            raise ValueError("Incomplete inventory entry")
        for key in base:
            text(entry[key], 160)
        code = entry["id"]
        if (
            code in ids
            or not re.fullmatch(r"[a-z][a-z0-9-]{0,55}", code)
            or entry["kind"] not in KINDS
            or entry["program"] not in programs
        ):
            raise ValueError("Check record identity")
        ids.add(code)
        if entry["state"] in {"pending", "missing", "restricted", "superseded"}:
            if set(entry) != base:
                raise ValueError("Keep unavailable entries descriptive only")
            continue
        full = base | {"file", "sha256", "permission", "uses"}
        if (
            entry["state"] != "current"
            or set(entry) != full
            or not isinstance(entry["uses"], list)
            or not set(entry["uses"]) <= RIGHTS
            or "copy" not in entry["uses"]
            or ("codex" in entry["uses"] and "index" not in entry["uses"])
            or len(text(entry["permission"], 240)) < 4
            or not re.fullmatch(r"[0-9a-f]{64}", entry["sha256"])
        ):
            raise ValueError("Missing explicit use record")
        name = text(entry["file"], 255)
        if (
            not plain_name(name)
            or Path(name).suffix.lower() not in readers.FORMATS
            or entry["sha256"] in seen
        ):
            raise ValueError("Unrecognized or duplicate source")
        seen.add(entry["sha256"])
    return data


def plain_name(name):
    return bool(name) and name == Path(name).name and not name.startswith(".") and "\\" not in name


def read_source(folder, entry):
    """Bind each reviewed use to the exact bytes, independent of modification times."""
    data = store.read(folder / entry["file"], MAX_SOURCE)
    if digest(data) != entry["sha256"]:
        raise ValueError("Source changed after review")
    return data


def metadata(entry):
    return {k: entry[k] for k in ("id", "program", "kind", "title", "edition", "state")}


def summary(data, documents):
    """Only name a program when one of its current documents is available for this use."""
    available = {doc["program"] for doc in documents}
    return {
        **{k: data[k] for k in ("reviewed", "reviewBy", "scopeChecked")},
        "programs": [name for name in data["programs"] if name in available],
        "missingPrograms": len(data["programs"]) - len(available),
    }


def build(folder, data):
    """Index only documents permitted for local search and Codex. Never read missing or unapproved files."""
    if day(data["reviewBy"]) < date.today():
        raise ValueError("Review expired")
    documents = []
    excluded = []
    used = 0
    for entry in data["sources"]:
        if entry["state"] != "current" or not {"copy", "index", "codex"} <= set(entry["uses"]):
            state = entry["state"]
            excluded.append({"state": "not approved for Codex search" if state == "current" else state})
            continue
        pages, gaps = readers.extract(read_source(folder, entry), entry["file"])
        if not pages:
            excluded.append({"state": "no readable text"})
            continue
        item = metadata(entry)
        doc = {**item, "digest": entry["sha256"], "parts": pages, "gaps": gaps}
        used += len(canonical(doc))
        if used > store.CAP - 1_000_000:
            raise ValueError("Library too large")
        documents.append(doc)
    value = {
        "format": FORMAT,
        **summary(data, documents),
        "manifest": digest(canonical(data)),
        "documents": documents,
        "excluded": excluded,
    }
    return {**value, "revision": digest(canonical(value))}


def unpack(raw):
    """Check the complete stored fingerprint before any passage can be returned."""
    with gzip.open(BytesIO(raw)) as stream:
        payload = stream.read(store.CAP + 1)
    if len(payload) > store.CAP:
        raise ValueError("Oversize snapshot")
    value = parse(payload)
    if value.get("format") != FORMAT or value.get("revision") != digest(
        canonical({k: v for k, v in value.items() if k != "revision"})
    ):
        raise ValueError("Index integrity")
    return value


def check(folder, value):
    """Refuse stale editions after a failed import, revoked permission or an altered document."""
    data = manifest(folder)
    if day(data["reviewBy"]) < date.today() or value["manifest"] != digest(canonical(data)):
        raise ValueError("Inventory changed or expired")
    for entry in data["sources"]:
        if entry["state"] == "current" and "codex" in entry["uses"]:
            read_source(folder, entry)
    if value["manifest"] != digest(canonical(manifest(folder))):
        raise ValueError("Inventory changed during read")
    return value


def home_dirs(home):
    root = store.owner_dir(home, create=True)
    return root / "sources", root / "inputs"


def query(index, request):
    """Run the same pure lookup as the offline browser. Keep questions off the command line."""
    runner = """
    const reference = require('./reference.js');
    const [index,request] = JSON.parse(require('node:fs').readFileSync(0,'utf8'));
    const reply = request.op==='search'?reference.search(index,request.question,request):
      request.op==='read'?reference.read(index,request.documentId,request.number,request.revision):
      reference.status(index);
    process.stdout.write(JSON.stringify(reply));
    """
    result = subprocess.run(
        ["node", "-e", runner],
        cwd=Path(__file__).resolve().parent,
        timeout=90,
        input=canonical([index, request]),
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        check=True,
    )
    return parse(result.stdout)


def ingest(home):
    """Hold both directories through recheck and atomic publication. Interrupted attempts leave the old copy intact."""
    sources, inputs = home_dirs(home)
    with store.locked(sources) as folder, store.locked(inputs) as target:
        path = target / "library.json.gz"
        prior = store.previous(path)
        data = manifest(folder)
        index = build(folder, data)
        payload = canonical(index)
        if len(payload) > store.CAP:
            raise ValueError("Oversize reference collection")
        encoded = gzip.compress(payload, compresslevel=6, mtime=0)
        if unpack(encoded) != index:
            raise ValueError("Verification failed")
        query(index, {"op": "status"})
        if encoded != prior:
            store.replace(path, encoded, expected=prior, before_commit=lambda: check(folder, index))
        else:
            check(folder, index)
        return {
            "result": "verified" if encoded == prior else "saved",
            "documents": len(index["documents"]),
            "excluded": len(index["excluded"]),
            "revision": index["revision"],
        }


def current(home):
    """Open an existing snapshot without creating, refreshing or repairing it during a question."""
    root = store.owner_dir(home)
    folder = store.owner_dir(root / "sources")
    target = store.owner_dir(root / "inputs")
    with store.locked(folder), store.locked(target):
        return check(folder, unpack(store.read(target / "library.json.gz")))
