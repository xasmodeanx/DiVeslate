"""DS-T001/012/014. Changing scene declarations must not poison the last usable build."""

import json
import re
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import build  # noqa: E402


class SceneBuild(unittest.TestCase):
    def test_reject_bad_scene_declarations_before_replacing_output(self):
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "public"
            build.build(target)
            before = (target / "manifest.json").read_bytes()
            original = build.build_site

            def altered(row, path):
                original(row, path)
                if row["id"] != "juniper":
                    return
                home = path / "index.html"
                source = home.read_text(encoding="utf-8")
                match = re.search(
                    r'<script id="scene-modules" type="application/json">([^<]+)</script>', source
                )
                self.assertIsNotNone(match)
                existing = json.loads(match[1])
                entries = {
                    "missing declaration": "",
                    "repeated declaration": match[0] * 2,
                    "missing factory": match[0].replace(
                        match[1], json.dumps([x for x in existing if x != "scene"])
                    ),
                }
                for name in ["config", "app", "scene", "field", "gate", "../outside", None]:
                    entries[name] = match[0].replace(match[1], json.dumps([*existing, name]))
                home.write_text(source.replace(match[0], entries[case]), encoding="utf-8")

            with patch.object(build, "build_site", side_effect=altered):
                for case in [
                    "missing declaration",
                    "repeated declaration",
                    "missing factory",
                    "config",
                    "app",
                    "scene",
                    "field",
                    "gate",
                    "../outside",
                    None,
                ]:
                    with self.subTest(case=case), self.assertRaisesRegex(ValueError, "scene"):
                        build.build(target)
                    self.assertEqual((target / "manifest.json").read_bytes(), before)
                    self.assertEqual(build.digest(target), json.loads(before)["files"])
