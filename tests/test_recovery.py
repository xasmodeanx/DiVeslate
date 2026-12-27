"""DS-REQ-002/040/050/081. Recover a first save, reject a stale roster and preserve the last usable copy."""

import csv
import io
import json
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

from test_references import collection, example, store, write

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import dive_import as importer  # noqa: E402
import workspace as vault  # noqa: E402


def csv_file(row):
    target = io.StringIO()
    writer = csv.DictWriter(target, fieldnames=row.keys())
    writer.writeheader()
    writer.writerow(row)
    return target.getvalue().encode()


def synthetic(root, oxygen=21, helium=0, *, details=None, calculated_id=1):
    """One invented depth record. Both digests agree even for a physically impossible mix."""
    (root / "samples").mkdir(exist_ok=True)
    (root / "archive").mkdir(exist_ok=True)
    records = {i: bytearray([i] + [0] * 31) for i in [0x10, 0x11, 0x13, 0x15, 0x20, 0x01]}

    def big(value, size=2):
        return value.to_bytes(size, "big")

    records[0x10][8] = 1
    records[0x10][4:6] = [30, 70]
    records[0x11][16:18] = big(1000)
    records[0x13][3:5] = big(1000)
    records[0x15][23:25] = big(2000)
    records[0x20][4:6] = big(100)
    records[0x20][6:9] = big(2, 3)
    sample = records[1]
    sample[1:3] = big(100)
    sample[14], sample[8], sample[9] = 68, oxygen, helium
    payload = b"".join(records.values())
    record = {
        "dive_number": 1,
        "interval_ms": 2000,
        "pnf_sha256": importer.digest(payload),
        "samples": 1,
        "duration_sec": 2,
        "max_ft_device": 10,
        "density_setting_kg_m3": 1000,
        "atmosphere_mbar": 1000,
        "gf_low": 30,
        "gf_high": 70,
        "sample_bytes_sha256": importer.digest(sample),
        "tank0_readings": 0,
        "tank1_readings": 0,
        "max_ft_sampled": 10,
        "min_f_sampled": 68,
        "max_f_sampled": 68,
        "event_records": 0,
        "tissue_sets": 0,
    }
    index = {**record, "samples_path": "samples/001.csv", "last_sample_s": 0}
    row = [1, 0, 5, 0, 10, 3.048, 68, 20, oxygen, helium, None, None, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    write(root / "index.csv", csv_file(index))
    write(root / "samples/001.csv", csv_file(dict(zip(importer.COLUMNS, row, strict=True))))
    with zipfile.ZipFile(root / "archive/Dive-History.zip", "w") as archive:
        archive.writestr("dives.csv", csv_file(record))
        archive.writestr("pnf/001.pnf", payload)
        for key, data in {
            "dive_details": details if details is not None else [{"id": 1, "dive_number": 1}],
            "calculated_dive_log_samples": [{"id": calculated_id, "duration_sec": 2}],
            "geo_site": {},
            "gear_item": {},
            "dive_buddy": {},
        }.items():
            archive.writestr("tables/" + key + ".jsonl", "\n".join(map(json.dumps, data)))


def agenda():
    return json.loads(
        subprocess.check_output(
            [
                "node",
                "-e",
                "process.stdout.write(JSON.stringify(require('./web/core/classes.js').sample()))",
            ],
            cwd=ROOT,
            timeout=10,
        )
    )


class RecoveryTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.inputs = store.owner_dir(self.root / "inputs", create=True)
        self.output = self.root / "edition"
        self.page = self.output / "DiveSlate.html"

    def test_interrupted_first_creation(self):
        """A process dying immediately after the first rename cannot leave a hard link to a final file."""
        target = self.inputs / "first"
        program = """
import os,sys
from pathlib import Path
sys.path.insert(0,sys.argv[1])
import private_store as store
publish=store.rename_new
def crash(source,destination):
    publish(source,destination)
    os._exit(72)
store.rename_new=crash
path=Path(sys.argv[2])
with store.locked(path.parent):
    store.replace(path,b'first')
"""
        child = subprocess.run(
            [sys.executable, "-IB", "-c", program, str(Path(store.__file__).parent), target],
            timeout=10,
            check=False,
        )
        self.assertEqual(child.returncode, 72)
        with store.locked(self.inputs):
            self.assertEqual(store.previous(target), b"first")
            self.assertEqual(target.lstat().st_nlink, 1)
            self.assertFalse(any(self.inputs.glob(".pending-*")))
            with self.assertRaises(FileExistsError):
                store.replace(target, b"second")
            self.assertEqual(store.previous(target), b"first")

    def test_duplicate_numbers_never_overwrite_a_dive_in_either_order(self):
        history = self.inputs / "history.json.gz"
        first = {"id": 1, "dive_number": 1.0}
        duplicate = {"id": 2, "dive_number": 1, "notes": "Duplicate number"}
        empty = {"id": 2, "dive_number": 0.0}
        synthetic(self.root, details=[first, empty])
        self.assertEqual(importer.run(self.root, self.inputs)["dives"], 1)
        prior = store.read(history)
        for details, key in [
            ([duplicate, first], 1),
            ([first, duplicate], 1),
            ([first, empty], 2),
            ([{"id": 1, "dive_number": 1.25}], 1),
            ([{"id": 1, "dive_number": True}], 1),
        ]:
            synthetic(self.root, 32, details=details, calculated_id=key)
            with self.subTest(details=details, key=key), self.assertRaises(ValueError):
                importer.run(self.root, self.inputs)
            self.assertEqual(prior, store.read(history))
        synthetic(self.root, details=[empty, first])
        self.assertEqual(importer.run(self.root, self.inputs)["result"], "verified")

    def test_last_readable_history(self):
        synthetic(self.root)
        history = self.inputs / "history.json.gz"
        self.assertEqual(importer.run(self.root, self.inputs)["result"], "saved")
        saved = store.read(history)
        self.assertEqual(vault.prepare(self.inputs, self.output, ["history"])["result"], "saved")
        synthetic(self.root, 95, 10)
        for _ in range(2):
            with self.assertRaises(ValueError):
                importer.run(self.root, self.inputs)
            self.assertEqual(store.read(history), saved)
        synthetic(self.root)
        self.assertEqual(importer.run(self.root, self.inputs)["result"], "verified")
        # The underlying export changes after validation but before committing the normalized copy.
        synthetic(self.root, 32)
        check = importer.check_readable

        def edit(data):
            check(data)
            write(self.root / "samples/001.csv", "unusable\n")

        with patch.object(importer, "check_readable", side_effect=edit), self.assertRaises(ValueError):
            importer.run(self.root, self.inputs)
        self.assertEqual(saved, store.read(history))

    def test_cannot_restore_older_roster(self):
        old = agenda()
        old["checkedAt"] = "2023-01-02T20:00:00Z"
        current = agenda()
        current["checkedAt"] = "2023-01-03T20:00:00Z"
        course = current["courses"][0]
        course["match"] = "denied"
        for key in ["role", "status", "access", "booked", "space", "available", "names"]:
            del course[key]
        other = store.owner_dir(self.root / "older", create=True)
        write(self.inputs / "classes.json", json.dumps(current))
        vault.prepare(self.inputs, self.output, ["schedule"])
        before = store.read(self.page)
        for checked in [old["checkedAt"], current["checkedAt"]]:
            old["checkedAt"] = checked
            write(other / "classes.json", json.dumps(old))
            with self.assertRaises((ValueError, subprocess.CalledProcessError)):
                vault.prepare(other, self.output, ["schedule"])
            self.assertEqual(store.read(self.page), before)
        self.assertEqual(vault.prepare(self.inputs, self.output, ["schedule"])["result"], "verified")

    def test_inventory_change_during_packaging(self):
        plan = example(self.root)
        collection.ingest(self.root)
        vault.prepare(self.inputs, self.output, ["library"])
        before = store.read(self.page)
        renderer = vault.embed

        def revoke(folder, packet):
            result = renderer(folder, packet)
            plan["sources"][0]["uses"] = ["copy"]
            write(self.root / "sources/sources.json", json.dumps(plan))
            return result

        with patch.object(vault, "embed", side_effect=revoke), self.assertRaises(ValueError):
            vault.prepare(self.inputs, self.output, ["library"])
        self.assertEqual(store.read(self.page), before)
        collection.ingest(self.root)
        with store.locked(self.root / "sources"), self.assertRaises(BlockingIOError):
            vault.prepare(self.inputs, self.output, ["library"])
        self.assertEqual(vault.prepare(self.inputs, self.output, ["library"])["result"], "saved")
        self.assertNotEqual(store.read(self.page), before)


if __name__ == "__main__":
    unittest.main()
