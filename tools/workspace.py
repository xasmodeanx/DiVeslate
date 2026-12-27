"""DS-REQ-002/003. Prepare a disconnected owner edition from verified local inputs."""

import argparse
import base64
import getpass
import gzip
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import tempfile
from contextlib import ExitStack
from pathlib import Path

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build
import classes
import decks
from readability import check_readable

sys.path.insert(0, str(build.ROOT / ".agents/skills/ssi-oracle/scripts"))
import collection
import private_store as store

FORMAT = "diveslate-vault-1"
AAD = FORMAT.encode()
DEFAULT = Path.home() / "Documents/DiveSlate"
KDF_COST = 600_000
INPUTS = {
    "history": ("history.json.gz", "diveslate-history-1"),
    "schedule": ("classes.json", "diveslate-classes-1"),
    "library": ("library.json.gz", collection.FORMAT),
    "decks": ("decks.json.gz", "diveslate-decks-1"),
}


def b64(data):
    return base64.b64encode(data).decode("ascii")


def expand(data):
    """Inflate a single offline source within a strict uncompressed size limit."""
    with gzip.open(io.BytesIO(data)) as stream:
        payload = stream.read(store.CAP + 1)
    if len(payload) > store.CAP:
        raise ValueError("Input is too large")
    return payload


def fingerprint(data):
    return hashlib.sha256(data).digest() if data is not None else None


def payload(folder, selected, *, versions=None):
    """Load only explicit normalized inputs. No email, browser, raw source or unrelated file discovery."""
    bundle = {"format": FORMAT}
    for kind in selected:
        name, version = INPUTS[kind]
        source = store.previous(folder / name)
        if versions is not None:
            versions[kind] = fingerprint(source)
        if source is None:
            continue
        if kind == "schedule":
            classes.check(source)
        if kind == "library":
            collection.check(store.owner_dir(folder.parent / "sources"), collection.unpack(source))
        item = json.loads(expand(source) if name.endswith(".gz") else source)
        if kind == "decks":
            decks.check(store.owner_dir(folder.parent / "sources"), item)
        if item.get("format") != version:
            raise ValueError("Incompatible source")
        bundle[kind] = item
    plain = json.dumps(bundle, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode()
    if len(plain) > store.CAP:
        raise ValueError("Choose fewer inputs")
    check_readable(plain)
    return gzip.compress(plain, compresslevel=6, mtime=0), list(bundle)[1:]


def recheck(folder, versions):
    """Catch a manual edit, source withdrawal or expiry during compression and page assembly."""
    originals = folder.parent / "sources"
    for kind, expected in versions.items():
        name = INPUTS[kind][0]
        value = store.previous(folder / name)
        if fingerprint(value) != expected:
            raise ValueError("A workspace input changed during preparation.")
        if value is not None and kind == "library":
            collection.check(store.owner_dir(originals), collection.unpack(value))
        if value is not None and kind == "decks":
            decks.check(store.owner_dir(originals), json.loads(expand(value)))


def compare_schedule(old, new):
    """Refuse older enrollment or a conflicting equal-time refresh from a different input folder."""
    previous = json.loads(expand(old)).get("schedule")
    if previous is not None:
        current = json.loads(expand(new))["schedule"]
        classes.check(json.dumps(current).encode(), json.dumps(previous).encode())


def derive(secret, salt):
    """Use a standard, interoperable PBKDF2 key for the optional passphrase-protected phone edition."""
    return hashlib.pbkdf2_hmac("sha256", secret, salt, KDF_COST, dklen=32)


def protect(data, key, phrase=None):
    """Authenticate versioned compressed data using a fresh 96-bit nonce per AES-GCM operation."""
    salt = os.urandom(16) if phrase is not None else b""
    secret = derive(phrase, salt) if phrase is not None else key
    nonce = os.urandom(12)
    encrypted = AESGCM(secret).encrypt(nonce, data, AAD)
    if AESGCM(secret).decrypt(nonce, encrypted, AAD) != data:
        raise ValueError("Encryption check failed")
    return {
        "format": FORMAT,
        "iv": b64(nonce),
        "salt": b64(salt),
        "rounds": KDF_COST if salt else 0,
        "payload": b64(encrypted),
    }


def unlock(envelope, key, phrase):
    """Refuse to replace an earlier workspace whose key is unavailable or whose data is damaged."""
    if envelope["format"] != FORMAT or bool(envelope["salt"]) != (phrase is not None):
        raise ValueError("Incompatible previous file")

    def decode(field):
        return base64.b64decode(envelope[field], validate=True)

    secret = derive(phrase, decode("salt")) if phrase is not None else key
    return AESGCM(secret).decrypt(decode("iv"), decode("payload"), AAD)


def embed(folder, envelope):
    """Inline reviewed application assets and allow scripts by content hash. Owner bytes are inert ciphertext."""
    document = (folder / "index.html").read_text(encoding="utf-8")
    if document != (build.WEB / "index.html").read_text(encoding="utf-8"):
        raise ValueError("Unexpected offline startup document")

    def inline(path, mime):
        file = (folder / path).resolve()
        if not file.is_relative_to(folder) or file.suffix not in {
            ".woff2",
            ".svg",
            ".webp",
        }:
            raise ValueError("Unexpected resource")
        return "data:" + mime + ";base64," + b64(file.read_bytes())

    art = {
        name: inline("assets/" + name, "image/svg+xml" if name.endswith(".svg") else "image/webp")
        for name in (
            "mark.svg",
            "descent.webp",
            *sorted(i.name for i in (folder / "assets").glob("demo-*.webp")),
        )
    }
    document = document.replace('data-mode="public"', 'data-mode="owner"')
    document = document.replace('href="assets/mark.svg"', 'href="' + art["mark.svg"] + '"')

    def css(match):
        sheet = (folder / match.group(1)).read_text(encoding="utf-8")
        sheet = re.sub(
            r"""url\(['"]?(fonts/[\w-]+\.woff2)['"]?\)""",
            lambda token: 'url("' + inline(token.group(1), "font/woff2") + '")',
            sheet,
        )
        return '<style data-sheet="' + match.group(1) + '">' + sheet + "</style>"

    document = re.sub(r'<link rel="stylesheet" href="([\w/-]+\.css)">', css, document)
    scripts = re.findall(r'<script defer src="([\w./-]+\.js)"></script>', document)
    if not scripts or scripts[-1] != "ui/app.js":
        raise ValueError("Missing application entry")
    document = re.sub(r' *<script defer src="[\w./-]+\.js"></script>\n?', "", document)
    if re.search(r"<script\b|<link\b[^>]*\bstylesheet\b", document, re.IGNORECASE):
        raise ValueError("Unbundled offline resource")
    codes = ["globalThis.DiveArtwork=Object.freeze(" + build.js(art) + ");"]
    scripts = ["vendor/three.min.js", "vendor/OrbitControls.js", *scripts]
    for script in scripts:
        source = (folder / script).resolve()
        if not source.is_relative_to(folder):
            raise ValueError("Unexpected script")
        code = source.read_text(encoding="utf-8")
        codes.append(re.sub(r"</script", r"<\\/script", code, flags=re.IGNORECASE))
    hashes = " ".join("'sha256-" + b64(hashlib.sha256(c.encode()).digest()) + "'" for c in codes)
    policy = (
        "default-src 'none'; script-src " + hashes + "; style-src 'unsafe-inline'; "
        "font-src data:; img-src data: blob:; media-src blob:; base-uri 'none'; "
        "object-src 'none'; frame-src 'none'; connect-src 'none'; form-action 'none'; worker-src 'none'"
    )
    document = re.sub(
        r'<meta http-equiv="Content-Security-Policy" content="[^"]*">',
        '<meta http-equiv="Content-Security-Policy" content="' + policy + '">',
        document,
    )
    document = document.replace("DiveSlate · Dashboard", "DiveSlate · Locked")
    block = '<script id="sealed" type="application/json">' + build.js(envelope) + "</script>\n"
    block += "\n".join(
        '<script data-bundled data-module="' + name + '">' + code + "</script>"
        for name, code in zip(["illustrations", *scripts], codes, strict=True)
    )
    return document.replace("</body>", block + "\n</body>").encode("utf-8")


def prepare(inputs, output, selected, phrase=None):
    """Publish one self-contained owner file, preserving its key and checking the prior revision."""
    if phrase is not None and (
        not isinstance(phrase, bytes)
        or not 16 <= len(phrase.decode()) <= 1024
        or b"\r" in phrase
        or b"\n" in phrase
    ):
        raise ValueError("Use one line of 16 to 1,024 characters.")
    if inputs.resolve() == output.resolve():
        raise ValueError("Keep export and input directories separate")
    with ExitStack() as stack:
        selected = list(dict.fromkeys(selected))
        versions = {}
        needs_sources = any(
            kind in selected and os.path.lexists(inputs / INPUTS[kind][0])
            for kind in ("library", "decks")
        )
        if needs_sources:
            stack.enter_context(store.locked(store.owner_dir(inputs.parent / "sources")))
        source = stack.enter_context(store.locked(inputs))
        folder = stack.enter_context(store.locked(output))
        plain, available = payload(source, selected, versions=versions)
        if not needs_sources and ({"library", "decks"} & set(available)):
            raise ValueError("Teaching material appeared during preparation. Retry.")
        if not available:
            raise ValueError("No normalized local inputs")
        path = folder / ("DiveSlate-Phone.html" if phrase is not None else "DiveSlate.html")
        prior = store.previous(path)
        key_path = folder / "DiveSlate.key"
        key = store.previous(key_path) if phrase is None else None
        if phrase is None and key is not None and len(key) != 32:
            raise ValueError("Unexpected key")
        old = None
        if prior is not None:
            match = re.search(rb'<script id="sealed" type="application/json">([^<]+)</script>', prior)
            if not match or (key is None and phrase is None):
                raise ValueError("Earlier output has no recognized key")
            old = json.loads(match.group(1))
            earlier = unlock(old, key, phrase)
            if earlier != plain:
                if "schedule" in available:
                    compare_schedule(earlier, plain)
                old = None
        if key is None and phrase is None:
            key = os.urandom(32)
            store.replace(key_path, key)
        envelope = old or protect(plain, key, phrase)
        with tempfile.TemporaryDirectory(prefix="diveslate-public-") as temp:
            tree = Path(temp).resolve()
            build.assemble(tree, version_dashboard=False)
            document = embed(tree, envelope)

        def ready():
            if phrase is None and store.read(key_path) != key:
                raise ValueError("The workspace key changed during preparation.")
            recheck(source, versions)

        if document != prior:
            store.replace(path, document, expected=prior, before_commit=ready)
        else:
            ready()
            if store.read(path) != prior:
                raise ValueError("The workspace changed during preparation.")
        return {
            "edition": "passphrase" if phrase else "key file",
            "sections": available,
            "result": "verified" if document == prior else "saved",
        }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inputs", type=Path, default=store.HOME / "inputs")
    parser.add_argument("--output", type=Path, default=DEFAULT)
    parser.add_argument("--only", choices=list(INPUTS), nargs="+", default=list(INPUTS))
    parser.add_argument(
        "--phone",
        action="store_true",
        help="Make a separate passphrase edition. Requires a terminal.",
    )
    args = parser.parse_args()
    phrase = None
    if args.phone:
        if not sys.stdin.isatty():
            parser.exit(1, "Use an interactive terminal for a passphrase.\n")
        a = getpass.getpass("Private passphrase (16 to 1,024 characters): ")
        b = getpass.getpass("Repeat passphrase: ")
        if not 16 <= len(a) <= 1024 or a != b:
            parser.exit(1, "Passphrases must match and have 16 to 1,024 characters.\n")
        phrase = a.encode()
    try:
        print(json.dumps(prepare(args.inputs, args.output, args.only, phrase)))
    except (
        OSError,
        ValueError,
        KeyError,
        TypeError,
        AttributeError,
        EOFError,
        InvalidTag,
        subprocess.SubprocessError,
    ):
        parser.exit(
            1,
            "No confirmed update. Check private inputs, folder ownership, existing key or passphrase and concurrent writers.\n",
        )
