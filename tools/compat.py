"""DS-REQ-010/011/012/013/021. Optional cross-check against pinned public planner tests.

Only committed reference revisions are read. All changes to harness paths and
imports happen under a disposable directory. No reference file ships in the app.
"""

import argparse
import io
import re
import shutil
import subprocess
import tarfile
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
SOURCES = {
    "juniper": "862aa74551da86f7d2a1ff5e0586e819c8754c17",
    "trinidad": "d186a708829f8eb947a031d0c414b48b77fb07b6",
    "blue-hole": "28b85f9ed6d8312777b30d739d72d914dd650401",
}


def reference(folder, revision, output):
    """Read a specific Git tree into a clean scratch directory, excluding working copies."""
    data = subprocess.check_output(
        [
            "git",
            "--no-replace-objects",
            "-C",
            str(folder.resolve(strict=True)),
            "archive",
            "--format=tar",
            revision,
        ]
    )
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:") as archive:
        if any(not (item.isdir() or item.isfile()) for item in archive):
            raise ValueError("Unexpected entry in pinned public source")
        archive.extractall(output, filter="data")


def adapt(path, before, after):
    """Fail visibly if the test entry point has drifted."""
    source = path.read_text(encoding="utf-8")
    if before not in source:
        raise ValueError(f"Unexpected {path.name} harness")
    path.write_text(source.replace(before, after), encoding="utf-8")


def overlay(site, key):
    """Test the integrated guide with the original fixtures and independent utilities."""
    shutil.copytree(DIST / "sites" / key, site, dirs_exist_ok=True)
    # Legacy tests compare literal URLs in a file tree. Remove only the
    # additional cache keys in this temporary copy. The integrated Node and
    # browser suites check the actual queries and serve the untouched build.
    home = site / "index.html"
    original = home.read_text(encoding="utf-8")
    adapted = re.sub(r'(?:\?|&amp;)ds=[a-f0-9]{16}(?=")', "", original)
    if adapted == original:
        raise ValueError("Expected versioned dependencies in the integrated guide")
    home.write_text(adapted, encoding="utf-8")
    if key == "blue-hole":
        adapt(
            site / "tests/blue-hole-planner.test.cjs",
            "const scripts = ['src/itinerary.js'",
            "const scripts = ['src/config.js','src/guest-plan.js','src/itinerary.js'",
        )
        # Supply the real browser dependencies before the original stale-model
        # check. Leave its fake fetch, mount sentinel and assertions intact.
        entry = "runInNewContext(readFileSync(join(__dirname,'../explore/controller.js'),'utf8'),ctx);"
        adapt(
            site / "tests/blue-hole-wall.test.cjs",
            entry,
            "for(const dependency of ['core/camera.js','ui/map-controls.js']) "
            "runInNewContext(readFileSync(join(__dirname,'../../../'+dependency),'utf8'),ctx);\n"
            + entry,
        )
        # The upstream project also contains historical tests for other site editions.
        return sorted((site / "tests").glob("blue-hole*.test.cjs"))
    test = site / "tests/domain.test.cjs"
    old = "else if (!file.startsWith('https:')) assert.ok(read(file.replace"
    adapt(
        test,
        old,
        """else if (file.startsWith('../../#')) {
      assert.ok(['../../#sites','../../#tools'].includes(file));
      assert.ok(read('../../index.html').includes('DiveSlate'));
    }
    """
        + old,
    )
    if key == "trinidad":
        for case, entry in ((test, "site"), (site / "tests/trinidad.test.cjs", "outing")):
            adapt(
                case,
                f"vm.runInNewContext(read('src/{entry}.js')",
                f"vm.runInNewContext(read('src/config.js')+read('src/{entry}.js')",
            )
    return sorted((site / "tests").glob("*.test.cjs"))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for key in SOURCES:
        parser.add_argument(
            "--" + key, required=True, dest=key, type=Path, help="Local reference repository"
        )
    options = vars(parser.parse_args())
    if not (DIST / "manifest.json").is_file():
        parser.error("Run tools/build.py first")
    with tempfile.TemporaryDirectory(prefix="diveslate-compat-") as temp:
        root = Path(temp)
        for name in ("index.html", "dive.css", "plot.css", "map-controls.css"):
            shutil.copyfile(DIST / name, root / name)
        shutil.copytree(DIST / "core", root / "core")
        (root / "ui").mkdir()
        shutil.copyfile(DIST / "ui/map-controls.js", root / "ui/map-controls.js")
        tests = []
        for key, revision in SOURCES.items():
            site = root / "sites" / key
            reference(options[key], revision, site)
            cases = overlay(site, key)
            if not cases:
                raise ValueError(f"No comparison cases for {key}")
            tests.extend(str(test.relative_to(root / "sites")) for test in cases)
        subprocess.run(
            ["node", "--test", "--test-concurrency=4", *tests], cwd=root / "sites", check=True
        )


if __name__ == "__main__":
    main()
