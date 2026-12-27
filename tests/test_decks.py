"""DS-REQ-003/033/034. Only selected, display-cleared page images reach the presenter."""

import gzip
import json
import sys
import tempfile
import unittest
from datetime import date, timedelta
from pathlib import Path
from unittest.mock import patch

from test_references import collection, package, pdf, record, store, write

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import decks
import presentation_pdf
import workspace


def fixture(home):
    sources, inputs = collection.home_dirs(home)
    store.owner_dir(sources, create=True)
    store.owner_dir(inputs, create=True)
    today = date.today()
    rows = [
        record(
            sources,
            "practice",
            "peg",
            "Studio workshop",
            "pages.pdf",
            pdf(["First question", "Second question", "", "Fourth question"]),
            uses=["copy", "display"],
        ),
        record(
            sources,
            "prompts",
            "instructor",
            "Owner prompts",
            "private.pdf",
            pdf(["PRIVATE_PROMPT_MARKER_9138", "Second private question"]),
        ),
        record(
            sources,
            "second",
            "peg",
            "Spare workshop",
            "second.pdf",
            pdf(["Separate example"]),
            uses=["copy", "display"],
        ),
    ]
    manifest = {
        "format": collection.INVENTORY,
        "programs": ["Paper Harbor"],
        "scopeChecked": False,
        "reviewed": today.isoformat(),
        "reviewBy": (today + timedelta(days=7)).isoformat(),
        "sources": rows,
    }
    write(sources / "sources.json", json.dumps(manifest))
    return sources, inputs, manifest


class Decks(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.home = Path(scratch.name)
        self.sources, self.inputs, self.manifest = fixture(self.home)
        self.path = self.inputs / "decks.json.gz"

    def test_separate_permissions_and_blank_pages(self):
        first = decks.ingest(self.home)
        self.assertEqual((first["decks"], first["pages"], first["notIncluded"]), (2, 5, 1))
        self.assertEqual(decks.ingest(self.home)["result"], "verified")
        value = decks.check(self.sources, json.loads(gzip.decompress(self.path.read_bytes())))
        self.assertEqual([row["id"] for row in value["decks"]], ["practice", "second"])
        self.assertEqual(len(set(value["decks"][0]["pages"])), 4)
        self.assertNotIn("PRIVATE_PROMPT", str(value))
        self.assertNotIn("permission", str(value))
        collection.ingest(self.home)
        self.assertEqual([row["id"] for row in collection.current(self.home)["documents"]], ["prompts"])
        self.assertEqual(decks.ingest(self.home, ["practice"])["pages"], 4)

    def test_interrupted_or_invalid_deck_cannot_replace(self):
        decks.ingest(self.home)
        prior = self.path.read_bytes()
        with (
            patch.object(decks, "picture", side_effect=[decks.picture(pdf(["test"]), 1), ValueError()]),
            self.assertRaises(ValueError),
        ):
            decks.ingest(self.home)
        for names in [["prompts"], ["practice", "practice"], ["missing"]]:
            with self.assertRaises(ValueError):
                decks.ingest(self.home, names)
        self.assertEqual(self.path.read_bytes(), prior)

    def test_revocation_rejected_before_new_workspace(self):
        decks.ingest(self.home)
        workspace.payload(self.inputs, ["decks"])
        self.manifest["sources"][0]["uses"] = ["copy"]
        write(self.sources / "sources.json", json.dumps(self.manifest))
        with self.assertRaises(ValueError):
            workspace.payload(self.inputs, ["decks"])
        self.assertEqual(decks.ingest(self.home)["pages"], 1)

    def test_stale_review_rejected(self):
        decks.ingest(self.home)
        past = (date.today() - timedelta(days=1)).isoformat()
        self.manifest.update(reviewBy=past, reviewed=past)
        write(self.sources / "sources.json", json.dumps(self.manifest))
        with self.assertRaises(ValueError):
            decks.ingest(self.home)

    def test_changed_source_and_changed_image_are_rejected(self):
        decks.ingest(self.home)
        result = json.loads(gzip.decompress(self.path.read_bytes()))
        result["decks"][0]["pages"].reverse()
        with self.assertRaises(ValueError):
            decks.check(self.sources, result)
        write(self.sources / "pages.pdf", pdf(["changed"]))
        with self.assertRaises(ValueError):
            workspace.payload(self.inputs, ["decks"])

    def test_preflight_rejects_active_hidden_and_linked_slides(self):
        base = {"ppt/presentation.xml": "<p><sldIdLst><sldId/></sldIdLst></p>"}
        for name, body in [
            ("ppt/slides/slide1.xml", '<slide show="0"/>'),
            ("ppt/vbaProject.bin", b""),
            ("ppt/embeddings/object.bin", b""),
            ("ppt/_rels/presentation.xml.rels", '<rel><r TargetMode="External"/></rel>'),
            ("ppt/slides/slide1.xml", "<!DOCTYPE foo><slide/>"),
        ]:
            with self.subTest(name=name), self.assertRaises(ValueError):
                presentation_pdf.slides(package({**base, name: body}))


if __name__ == "__main__":
    unittest.main()
