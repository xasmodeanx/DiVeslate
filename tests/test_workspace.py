"""DS-REQ-002/003/050. Verify the real packager with invented inputs in an isolated directory."""

import base64
import gzip
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import workspace as vault  # noqa: E402

store = vault.store


def practice():
    """Use only the public demonstration. The tests never consult existing owner inputs."""
    return json.loads(
        subprocess.check_output(
            [
                "node",
                "-e",
                "process.stdout.write(JSON.stringify(require('./web/core/history.js').demo()))",
            ],
            cwd=ROOT,
            timeout=10,
        )
    )


class OwnerTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.source = store.owner_dir(self.root / "inputs", create=True)
        self.output = self.root / "output"
        self.history = self.source / "history.json.gz"
        self.document = self.output / "DiveSlate.html"
        self.key = self.output / "DiveSlate.key"
        self.fixture = practice()
        self.marker = "GLASS_PALETTE_PRIVATE_TEST"
        self.fixture["dives"][0]["meta"]["site_name"] = self.marker
        self.commit(self.fixture)

    def commit(self, data):
        store.replace(
            self.history,
            gzip.compress(json.dumps(data).encode(), mtime=0),
            expected=store.previous(self.history),
        )

    def pack(self, phrase=None):
        return vault.prepare(self.source, self.output, ["history"], phrase)

    def fingerprint(self):
        return [hashlib.sha256(store.read(file)).digest() for file in [self.document, self.key]]

    def test_preserves_last_readable_export(self):
        self.pack()
        saved = self.fingerprint()
        self.commit({"format": "diveslate-history-1", "dives": [], "columns": []})
        with self.assertRaises(ValueError):
            self.pack()
        self.assertEqual(saved, self.fingerprint())
        self.commit(self.fixture)
        self.assertEqual(self.pack()["result"], "verified")

    def test_both_editions(self):
        self.assertEqual(self.pack()["result"], "saved")
        prior = self.fingerprint()
        secret = os.urandom(48).hex().encode()
        with self.assertRaises(ValueError):
            self.pack(b"")
        for bad in [b"a" * 1025, b"a" * 20 + b"\r", b"\n" + b"b" * 23]:
            with self.assertRaises(ValueError):
                self.pack(bad)
        self.assertEqual(self.pack(secret)["result"], "saved")
        self.assertEqual(self.pack(secret)["result"], "verified")
        key = store.read(self.key)
        for page, k, phrase in [
            (self.document, key, None),
            (self.output / "DiveSlate-Phone.html", None, secret),
        ]:
            content = store.read(page)
            self.assertNotIn(self.marker.encode(), content)
            self.assertIn(b"connect-src 'none'", content)
            self.assertNotIn(key, content)
            self.assertNotIn(secret, content)
            head = content.split(b"</head>", 1)[0]
            self.assertNotRegex(head, rb"<script\b|<link[^>]+stylesheet|\?ds=")
            scripts = re.findall(
                rb'<script data-bundled data-module="([^"]+)">(.*?)</script>', content, re.DOTALL
            )
            self.assertEqual(scripts[-1][0], b"ui/app.js")
            expected = re.findall(
                rb'<script defer src="([^"]+)"', (ROOT / "web/index.html").read_bytes()
            )
            self.assertEqual([name for name, _ in scripts][3:], expected)
            self.assertEqual(
                re.findall(rb'<style data-sheet="([^"]+)">', head),
                re.findall(
                    rb'<link rel="stylesheet" href="([^"]+)"', (ROOT / "web/index.html").read_bytes()
                ),
            )
            self.assertEqual(
                re.findall(rb"'sha256-([^']+)'", head),
                [base64.b64encode(hashlib.sha256(body).digest()) for _, body in scripts],
            )
            packet = json.loads(
                re.search(rb'<script id="sealed" type="application/json">([^<]+)</script>', content)[1]
            )
            self.assertEqual(
                json.loads(gzip.decompress(vault.unlock(packet, k, phrase)))["history"], self.fixture
            )
            with self.assertRaises((ValueError, vault.InvalidTag)):
                vault.unlock(packet, os.urandom(32) if k else None, os.urandom(48) if phrase else None)
        self.assertEqual(prior, self.fingerprint())
        self.assertEqual(self.document.stat().st_mode & 0o777, 0o600)
        self.assertEqual(self.key.stat().st_mode & 0o777, 0o600)

    def test_incomplete_or_versioned_startup_keeps_last_export(self):
        self.pack()
        saved = self.fingerprint()
        assemble = vault.build.assemble
        for bad in [
            b"ui/scene.js?ds=0000000000000000",
            b"missing.js",
            b"../outside.js",
            b"classroom.css?ds=0000000000000000",
            b"missing.css",
            b"",
        ]:
            original = b"classroom.css" if b".css" in bad else b"ui/scene.js"

            def tamper(tree, *, needle=original, value=bad, **options):
                assemble(tree, **options)
                home = tree / "index.html"
                home.write_bytes(home.read_bytes().replace(needle, value))

            with patch.object(vault.build, "assemble", tamper), self.assertRaises(ValueError):
                self.pack()
            self.assertEqual(self.fingerprint(), saved)
        self.assertEqual(self.pack()["result"], "verified")

    def test_interruption_and_concurrent_writer(self):
        self.pack()
        prior = self.fingerprint()
        self.fixture["dives"][0]["meta"]["site_name"] += "2"
        self.commit(self.fixture)
        with (
            patch.object(vault, "embed", side_effect=OSError("interrupted")),
            self.assertRaises(OSError),
        ):
            self.pack()
        with store.locked(self.output), self.assertRaises(BlockingIOError):
            self.pack()
        self.assertEqual(self.fingerprint(), prior)
        self.assertEqual(self.pack()["result"], "saved")
        self.assertEqual(self.fingerprint()[1], prior[1])
        self.assertEqual(self.pack()["result"], "verified")

    def test_detached_public_trees(self):
        for markers in [(".git",), ("tools/public-files.txt",), ("index.html", "manifest.json")]:
            with self.subTest(markers), tempfile.TemporaryDirectory() as folder:
                tree = Path(folder).resolve()
                self.assertEqual(tree, store.owner_dir(tree))
                for marker in markers:
                    file = tree / marker
                    file.parent.mkdir(exist_ok=True)
                    file.touch()
                dest = tree / "unused"
                with self.assertRaises(ValueError):
                    store.owner_dir(dest, create=True)
                self.assertFalse(dest.exists())

    def test_unsafe_input_and_output(self):
        with self.assertRaises(ValueError):
            vault.prepare(self.source, self.source, ["history"])
        with self.assertRaises(ValueError):
            store.owner_dir(ROOT)
        self.history.chmod(0o640)
        with self.assertRaises(ValueError):
            self.pack()
        self.history.chmod(0o600)
        self.pack()
        prior = self.fingerprint()
        moved = self.root / "previous"
        self.key.rename(moved)
        self.key.symlink_to(moved)
        with self.assertRaises(ValueError):
            self.pack()
        self.key.unlink()
        with self.assertRaises(ValueError):
            self.pack()
        moved.rename(self.key)
        self.assertEqual(prior, self.fingerprint())


if __name__ == "__main__":
    unittest.main()
