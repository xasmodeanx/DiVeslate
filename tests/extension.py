"""DS-T014. Exercise a fourth guide in a disposable product tree. Never edit the checkout."""

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = "lake-4"
FIXTURE = ROOT / "tests/fixtures" / SITE


def put(path, data):
    path.parent.mkdir(exist_ok=True, parents=True)
    path.write_text(json.dumps(data, ensure_ascii=True) + "\n", encoding="utf-8")


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def checkout(target):
    inventory = ROOT / "tools/public-files.txt"
    files = [
        *inventory.read_text(encoding="utf-8").splitlines(),
        "tools/build.py",
        "tools/check-grid.cjs",
        "tools/browser.cjs",
        "tools/calculate.cjs",
        "tools/study-text.cjs",
        "tools/public-files.txt",
        "tests/planners.test.cjs",
        "tests/physics.test.cjs",
        "tests/original-invitations.json",
        "tests/qa-browser/integrated/fixture.cjs",
        "tests/qa-browser/integrated/outing.test.cjs",
        "tests/qa-browser/integrated/plan.cjs",
        "tests/qa-browser/integrated/extension.cjs",
    ]
    for file in files:
        path = target / file
        path.parent.mkdir(exist_ok=True, parents=True)
        shutil.copyfile(ROOT / file, path)


def add(target):
    entry = load(FIXTURE / "catalog-entry.json")
    path = target / "planners/catalog.json"
    if any(s["id"] == entry["id"] for s in load(path)):
        raise ValueError("The synthetic site identifier is in use")
    put(path, [*load(path), entry])
    model = target / f"planners/sites/{SITE}/guide.json"
    put(model, load(FIXTURE / "guide.json"))
    # Exercise a separate catalog image path with test artwork already in the project.
    art = target / "web/assets" / entry["cover"]
    shutil.copyfile(target / "web/assets/descent.webp", art)
    inventory = target / "tools/public-files.txt"
    with inventory.open("a", encoding="utf-8") as handle:
        for path in [model, art]:
            handle.write(path.relative_to(target).as_posix() + "\n")


def remove(target):
    for file in ["tools/public-files.txt", "planners/catalog.json"]:
        shutil.copyfile(ROOT / file, target / file)
    (target / f"planners/sites/{SITE}/guide.json").unlink()
    (target / f"web/assets/{SITE}.webp").unlink()


def build(target, *, invalid=False):
    result = subprocess.run(
        [sys.executable, "-IB", "tools/build.py"], cwd=target, capture_output=True, text=True
    )
    if invalid:
        if result.returncode == 0 or "ValueError:" not in result.stderr:
            raise ValueError("Invalid extension must be rejected explicitly")
    elif result.returncode != 0:
        raise RuntimeError(result.stderr[-900:])
    return load(target / "dist/manifest.json")["files"]


def bad_inputs(target, reference):
    path = target / "planners/catalog.json"
    table = load(path)
    model = target / f"planners/sites/{SITE}/guide.json"
    guide = load(model)
    entry = table[-1]
    for changed in [
        {k: v for k, v in entry.items() if k not in ("timing", "invitation")},
        {**entry, "timing": None},
        {**entry, "linkFormat": "juniper"},
        {**entry, "invitation": {**entry["invitation"], "id": "trinidad-co"}},
        {**entry, "timing": {**entry["timing"], "destination": "elsewhere"}},
        {**entry, "invitation": {**entry["invitation"], "legacy": False}},
        {**entry, "timing": {**entry["timing"], "sample": [10] * 10}},
        {**entry, "stationBar": 0.1},
        {**entry, "timeZone": "UTC"},
        {**entry, "id": "sea"},
        {**entry, "access": ["unknown"]},
        {**entry, "landmark": "Made up address"},
    ]:
        put(path, [*table[:-1], changed])
        if build(target, invalid=True) != reference:
            raise ValueError("A rejection changed the build")
    put(path, table)
    for patch in [
        {"id": "juniper"},
        {"edition": guide["edition"] + 1},
        {"destination": "trinidad-co"},
        {"depthsM": [[1, 2], [3, None]]},
        {"date": "2027-02-29"},
        {"spacingM": True},
        {"stops": [{**guide["stops"][0], "cell": [5, 2]}, *guide["stops"][1:]]},
    ]:
        put(model, {**guide, **patch})
        if build(target, invalid=True) != reference:
            raise ValueError("A rejection changed the build")
    put(model, guide)


def check(target, *tests):
    env = os.environ.copy()
    env["NODE_PATH"] = os.pathsep.join(filter(None, [str(ROOT / "node_modules"), env.get("NODE_PATH")]))
    subprocess.run(["node", "--test", "--test-concurrency=1", *tests], cwd=target, check=True, env=env)


def dashboard(target, files):
    """A new catalog changes exactly its own startup URL in the dashboard."""
    value = (target / "dist/index.html").read_bytes()
    key = b'"config.js?ds=' + files["config.js"][:16].encode() + b'"'
    if value.count(key) != 1:
        raise ValueError("Catalog cache key missing or repeated")
    return value.replace(key, b'"config.js"')


def exercise(target, browser):
    checkout(target)
    baseline = None
    for phase in ("before", "with", "after"):
        if phase == "with":
            add(target)
        if phase == "after":
            remove(target)
        print("Catalog phase", phase, flush=True)
        files = build(target)
        if phase == "before":
            baseline = files
            original = dashboard(target, files)
        elif phase == "with":
            changed = {k for k, v in baseline.items() if files.get(k) != v}
            if changed != {"config.js", "index.html"} or dashboard(target, files) != original:
                raise ValueError("Another site changed")
            if not all(
                k.startswith(f"sites/{SITE}/") or k == f"assets/{SITE}.webp"
                for k in files.keys() - baseline.keys()
            ):
                raise ValueError("Unexpected extension output")
            bad_inputs(target, files)
        elif baseline != files:
            raise ValueError("Baseline did not recover")
        check(target, "tests/planners.test.cjs", "tests/physics.test.cjs")
        if browser:
            check(target, "tests/qa-browser/integrated/outing.test.cjs")
            if phase == "with":
                check(target, "tests/qa-browser/integrated/extension.cjs")
    print("All original public file hashes restored.", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", action="store_true")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="diveslate-grid-") as folder:
        exercise(Path(folder), args.browser)
