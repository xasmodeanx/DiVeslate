"""DS-T002/003/033/034/041/080. Construct a disposable owner workspace and project only test pages."""

import copy
import gzip
import json
import os
import subprocess
import sys
import tempfile
from datetime import UTC, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tests"))
from test_decks import collection, decks, fixture, workspace  # noqa: E402
from test_recovery import agenda  # noqa: E402
from test_references import write  # noqa: E402
from test_workspace import practice  # noqa: E402


def prepare(root, *, rehearsal=False):
    _, inputs, _ = fixture(root)
    decks.ingest(root)
    collection.ingest(root)
    logs = practice()
    logs["dives"][0]["meta"]["site_name"] = "HISTORY_PRIVATE_TEST"
    logs["dives"][0]["details"] = {"summary": {"tank_pressure_data": [123, None, 0]}}
    other = copy.deepcopy(logs["dives"][0])
    other["meta"].update(dive_number=2, site_name="OTHER_HISTORY_PRIVATE_TEST")
    for sample in other["rows"]:
        sample[0] = 2
    other["details"] = {}
    logs["dives"].append(other)
    write(inputs / "history.json.gz", gzip.compress(json.dumps(logs).encode(), mtime=0))
    classes = agenda()
    now = datetime.now(UTC)
    classes["checkedAt"] = now.isoformat(timespec="seconds").replace("+00:00", "Z")
    zone = ZoneInfo(classes["timeZone"])
    tomorrow = now.astimezone(zone) + timedelta(days=1)
    end = tomorrow + timedelta(days=len(classes["events"]) - 1)
    # All cards should be visible in one month even on a month boundary.
    first_day = tomorrow if tomorrow.month == end.month else end.replace(day=1)
    for offset, event in enumerate(classes["events"]):
        day = first_day + timedelta(days=0 if rehearsal and offset == 1 else offset)
        for field in ("start", "end"):
            hour = datetime.fromisoformat(event[field]).hour
            event[field] = day.replace(hour=hour, minute=0, second=0, microsecond=0).isoformat()
    first = classes["events"][0]["start"][:10]
    classes["courses"][0].update(first=first, last=first)
    classes["courses"][0]["names"] = ["ROSTER_PRIVATE_TEST"]
    write(inputs / "classes.json", json.dumps(classes))
    out = root / "projection"
    workspace.prepare(inputs, out, ["schedule", "history", "library", "decks"])
    # A supplementary character occupies two UTF-16 units in an HTML password field.
    workspace.prepare(inputs, out, ["history"], ("\U0001f30a" * 1024).encode())
    # A silent moving test pattern makes the clip boundary test reproducible.
    # No camera, personal file or external video service is involved.
    subprocess.run(
        [
            "gst-launch-1.0",
            "-q",
            "videotestsrc",
            "pattern=ball",
            "num-buffers=120",
            "!",
            "video/x-raw,width=320,height=180,framerate=12/1",
            "!",
            "vp8enc",
            "deadline=1",
            "keyframe-max-dist=12",
            "!",
            "webmmux",
            "!",
            "filesink",
            "location=" + str(out / "practice-movie.webm"),
        ],
        check=True,
        timeout=40,
    )
    return out


def run():
    with tempfile.TemporaryDirectory(prefix="diveslate-browser-") as temp:
        folder = prepare(Path(temp))
        subprocess.run(
            ["node", "--test", "tests/qa-browser/integrated/owner.cjs"],
            cwd=ROOT,
            check=True,
            env={**os.environ, "DIVESLATE_SYNTHETIC": str(folder)},
        )


if __name__ == "__main__":
    run()
