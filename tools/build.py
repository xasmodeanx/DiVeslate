"""DS-REQ-001/003/014/020. Build the public tree from reviewed source folders only."""

import argparse
import hashlib
import html
import json
import posixpath
import re
import shutil
import subprocess
import tempfile
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
PLANNERS = ROOT / "planners"
SHARED = PLANNERS / "shared"
SUFFIXES = {".js", ".css", ".html", ".svg", ".webp", ".woff2", ".glb", ".bin"}
SHARED_MODELS = (
    "gas",
    "profile",
    "estimates",
    "nitrogen",
    "limits",
    "team",
    "budget",
    "exposure",
    "intervals",
    "planning",
    "road",
    "toolbox",
)
SIGNATURE = "diveslate-public-v1"
SEARCH = Path(".agents/skills/ssi-oracle/scripts/reference.js")


def review_inputs(root=ROOT):
    """DS-REQ-003. Refuse unreviewed file names and all linked public inputs."""
    inventory = root / "tools/public-files.txt"
    if inventory.is_symlink() or inventory.resolve() != inventory or not inventory.is_file():
        raise ValueError("No trusted public file list")
    approved = inventory.read_text(encoding="utf-8").splitlines()
    actual = []
    for item in [root / "LICENSE", root / "planners", root / "web", root / SEARCH]:
        if item.is_symlink() or item.resolve() != item:
            raise ValueError("Linked public input")
        for file in [item] if item.is_file() else item.rglob("*"):
            if file.is_symlink() or file.resolve() != file:
                raise ValueError("Linked public input")
            if file.is_dir():
                continue
            if not file.is_file() or file.stat().st_nlink != 1:
                raise ValueError("Unsupported public input")
            actual.append(file.relative_to(root).as_posix())
    if sorted(actual) != sorted(approved) or len(set(approved)) != len(approved):
        raise ValueError(
            "Source file set differs from tools/public-files.txt. Inspect additions before listing them."
        )


def label(value):
    """Require explicit display copy. Site data cannot silently inherit another guide's labels."""
    return isinstance(value, str) and value.strip() == value and bool(value) and value.isprintable()


def names(values, count=None):
    return (
        isinstance(values, list)
        and (count is None or len(values) == count)
        and all(label(value) for value in values)
    )


def identifier(value):
    return isinstance(value, str) and bool(re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", value))


def validate_route(site, destinations):
    """Only the original locations may claim a pre-catalog invitation format."""
    key = site["id"]
    fmt = site.get("linkFormat")
    if fmt != (key if key in ("juniper", "blue-hole") else "tagged"):
        raise ValueError("Choose the site's own invitation format")
    if fmt != "tagged":
        if "invitation" in site or "timing" in site:
            raise ValueError("Ambiguous original invitation format")
        return

    invitation = site.get("invitation")
    timing = site.get("timing")
    if not isinstance(invitation, dict) or not isinstance(timing, dict):
        raise ValueError("Tagged invitations need a destination, local goals and a timed route")
    wire = invitation.get("id")
    goals = invitation.get("goals")
    illustrated = invitation.get("illustrated", [])
    if (
        not identifier(wire)
        or wire in destinations
        or (wire == "trinidad-co") != (key == "trinidad")
        or not invitation.keys() <= {"id", "goals", "illustrated"}
        or not names(goals)
        or len(goals) < 2
        or len(goals) != len(set(goals))
        or not names(illustrated)
        or not set(illustrated).issubset(goals)
        or timing.get("destination") != wire
        or type(timing.get("terrainEdition")) is not int
        or timing["terrainEdition"] < 1
        or not names(timing.get("levels"), 3)
        or not names(timing.get("names"), 8)
        or not label(timing.get("hint"))
        or not label(timing.get("depthError"))
        or not isinstance(timing.get("sample"), list)
        or len(timing["sample"]) != 10
        or not all(type(n) is int and n > 0 for n in timing["sample"])
    ):
        raise ValueError("Use a unique destination and explicit local route details")
    destinations.add(wire)


def rules_for(site, root):
    """Bind only the access rules selected by a site contributor."""
    groups = json.loads((root / "access.json").read_text(encoding="utf-8"))
    keys = site.get("access")
    if not names(keys) or len(keys) != len(set(keys)) or not set(keys).issubset(groups):
        raise ValueError("List the applicable access references")
    rules = [groups[key] for key in keys]
    for group in rules:
        entries = group["links"].copy()
        if "pass" in group:
            entries.append(group["pass"])
        if any(
            not label(item.get("title")) or not item.get("href", "").startswith("https://")
            for item in entries
        ):
            raise ValueError("Use named HTTPS references for site access")
    return rules


def bounded(value, low, high):
    return type(value) in (int, float) and low <= value <= high


def grid_guide(site, root):
    """Read a self-contained freshwater depth grid, with identity and edition checks."""
    source = root / "sites" / site["id"] / "guide.json"
    if not source.is_file():
        raise ValueError("Missing grid and local directions")
    data = json.loads(source.read_text(encoding="utf-8"))
    if (
        not isinstance(data, dict)
        or data.get("id") != site["id"]
        or data.get("destination") != site["invitation"]["id"]
        or type(data.get("edition")) is not int
        or data["edition"] != site["timing"]["terrainEdition"]
        or not all(
            label(data.get(k))
            for k in (
                "meeting",
                "entry",
                "conditions",
                "safety",
                "emergency",
                "evidence",
                "source",
                "date",
            )
        )
        or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", data["date"])
        or not names(data.get("objectives"), len(site["invitation"]["goals"]))
        or not bounded(data.get("spacingM"), 0.05, 1000)
    ):
        raise ValueError("The guide needs its own route, evidence and terrain reference")
    date.fromisoformat(data["date"])
    values = data.get("depthsM")
    if (
        not isinstance(values, list)
        or not 2 <= len(values) <= 256
        or not isinstance(values[0], list)
        or not 2 <= len(values[0]) <= 256
        or any(
            not isinstance(row, list)
            or len(row) != len(values[0])
            or any(z is not None and not bounded(z, 0, 500) for z in row)
            for row in values
        )
    ):
        raise ValueError("Use a rectangular grid of depths in metres with null for unknown values")
    covered = set()
    for row in range(len(values) - 1):
        for col in range(len(values[0]) - 1):
            corners = ((row, col), (row + 1, col), (row + 1, col + 1), (row, col + 1))
            if all(values[r][c] is not None for r, c in corners):
                covered.update(corners)
    points = data.get("stops")
    if not isinstance(points, list) or not 2 <= len(points) <= 40:
        raise ValueError("Include at least two mapped landmarks")
    used = set()
    for point in points:
        cell = point.get("cell") if isinstance(point, dict) else None
        if (
            not isinstance(cell, list)
            or len(cell) != 2
            or not all(type(n) is int for n in cell)
            or tuple(cell) not in covered
            or tuple(cell) in used
            or not all(label(point.get(k)) for k in ("name", "description"))
        ):
            raise ValueError("Choose distinct landmarks on known terrain")
        used.add(tuple(cell))
    if site["landmark"] not in [point["name"] for point in points]:
        raise ValueError("Catalog landmark is missing from the guide")
    if "siteCode" in data and (
        not re.fullmatch(r"[0-9]{1,16}", str(data["siteCode"])) or not label(data.get("listing"))
    ):
        raise ValueError("The optional public dive site code needs a listing name")
    return data


def sites(root=PLANNERS):
    """Validate metadata, distinct paths and wire IDs before assembling a guide."""
    rows = json.loads((root / "catalog.json").read_text(encoding="utf-8"))
    if not isinstance(rows, list) or not rows:
        raise ValueError("Empty site catalog")
    keys = {"sea", "custom", "reference"}
    destinations = {"juniper", "blue-hole", "sea", "custom", "reference"}
    for site in rows:
        key = site.get("id")
        if (
            not identifier(key)
            or key in keys
            or not all(
                label(site.get(k))
                for k in ("name", "location", "kind", "intro", "landmark", "meetingHint")
            )
            or not re.fullmatch(r"[a-z0-9-]+\.webp", site.get("cover", ""))
            or not (WEB / "assets" / site["cover"]).is_file()
            or type(site.get("stationBar")) not in (int, float)
            or not 0.65 <= site["stationBar"] <= 1.1
            or type(site.get("altitudeFt")) is not int
            or not 0 <= site["altitudeFt"] < 10_000_000
            or site.get("timeZone") != "America/Denver"
        ):
            raise ValueError("Invalid or duplicate site configuration")
        keys.add(key)
        family = site.get("family")
        if family is not None and (not identifier(family) or not (root / "families" / family).is_dir()):
            raise ValueError("Unknown guide family")
        validate_route(site, destinations)
        rules_for(site, root)
        if family == "grid":
            if site["linkFormat"] != "tagged" or key == "trinidad":
                raise ValueError("Grid guides require a new site identifier")
            grid_guide(site, root)
            continue
        home = root / "sites" / key / "index.html"
        if not home.is_file() or not re.search(
            rf'<html\b[^>]*\bdata-site="{re.escape(key)}"', home.read_text(encoding="utf-8")
        ):
            raise ValueError("Guide identity disagrees with catalog")
    return rows


def copy_public(source, target, *, skip=()):
    """Copy web assets without following links, private inputs or dotfiles."""
    if source.is_symlink() or not source.is_dir():
        raise ValueError("Missing or linked asset directory")
    for path in sorted(source.rglob("*")):
        rel = path.relative_to(source)
        if path.is_symlink() or any(
            part.startswith(".") or part.lower() in {"private", "personal", "secret", "captures"}
            for part in rel.parts
        ):
            raise ValueError("Unexpected entry in the public source tree")
        if path.is_dir() or rel.as_posix() in skip:
            continue
        if not path.is_file() or not (path.suffix in SUFFIXES or path.name.endswith("-LICENSE.txt")):
            raise ValueError("Unexpected public file type")
        out = target / rel
        if out.exists():
            raise ValueError(f"Overlapping public file {rel}")
        out.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, out)


def js(value):
    """Serialize literal data for an external JavaScript resource."""
    return json.dumps(value, allow_nan=False, ensure_ascii=True, separators=(",", ":")).replace(
        "<", "\\u003c"
    )


def build_site(row, path, root=PLANNERS):
    """Combine one site's assets and the common runtime without mutating either."""
    path.mkdir(parents=True)
    copy_public(
        root / "shared",
        path,
        skip={
            "src/config.js",
            "src/exposure.js",
            "src/intervals.js",
            "src/planning.js",
            "src/road.js",
            "src/toolbox.js",
        },
    )
    if "family" in row:
        copy_public(root / "families" / row["family"], path)
    data = {}
    if row.get("family") == "grid":
        data["guide"] = grid_guide(row, root)
    else:
        copy_public(root / "sites" / row["id"], path)
    copy_public(WEB / "vendor", path / "vendor")
    home = path / "index.html"
    page = home.read_text(encoding="utf-8")
    if row.get("family") == "grid":
        page = re.sub(
            r"\{\{(id|name|location|cover|intro)\}\}",
            lambda m: html.escape(row[m.group(1)], quote=True),
            page,
        )
    slot = "    <!-- DiveSlate plan editor -->\n"
    template = (root / "templates/organizer.html").read_text(encoding="utf-8")
    if page.count(slot) != 1 or template.count("{{meetingHint}}") != 1:
        raise ValueError("A guide needs exactly one plan editor")
    editor = template.replace("{{meetingHint}}", html.escape(row["meetingHint"], quote=True))
    home.write_text(page.replace(slot, editor), encoding="utf-8")
    marker = {"juniper": "Shore1", "trinidad": "Trinidad4", "blue-hole": "Plan4a"}.get(
        row["id"], row["id"]
    )
    if row.get("family") == "lake":
        # The original site is also a self-contained reader for local rules.
        # Keep its API available even when the guide is missing or out of date.
        details = path / "src" / (row["id"] + ".js")
        block = "  /* DiveSlate lake flag */"
        source = details.read_text(encoding="utf-8")
        if source.count(block) != 1:
            raise ValueError("Expected one lake rules placeholder")
        flag = (root / "templates/lake-flag.js").read_text(encoding="utf-8")
        details.write_text(source.replace(block, flag), encoding="utf-8")
        guide = path / "src/guide.js"
        guide.write_text(
            guide.read_text(encoding="utf-8").replace(
                "'assets/lake.svg'", f"'assets/lake.svg?v={marker}'"
            ),
            encoding="utf-8",
        )
    style = path / "style.css"
    style.write_text(
        style.read_text(encoding="utf-8").replace(
            "assets/bubbles.webp'", f"assets/bubbles.webp?v={marker}'"
        ),
        encoding="utf-8",
    )
    metadata = {**row, **data, "localRules": rules_for(row, root)}
    (path / "src/config.js").write_text(
        "((site) => { if (typeof module !== 'undefined') module.exports = site; "
        "else if (typeof document === 'undefined' || !document.documentElement || document.documentElement.dataset.site === site.id) "
        "globalThis.DiveSiteConfig = site; })(Object.freeze(" + js(metadata) + "));\n",
        encoding="utf-8",
    )
    if row.get("family") == "grid":
        check = subprocess.run(
            ["node", str(ROOT / "tools/check-grid.cjs"), str(path.resolve())],
            capture_output=True,
            check=False,
        )
        if check.returncode:
            raise ValueError("The grid example must pass the route, invitation and dive checks")
    if row["id"] == "blue-hole":
        # The historical focused map uses the same model and binaries.
        (path / "terrain").mkdir()
        (path / "terrain" / "index.html").write_text(
            '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=../terrain.html"><title>Blue Hole</title><a href="../terrain.html">Open terrain</a>',
            encoding="utf-8",
        )
    shutil.copyfile(ROOT / "LICENSE", path / "LICENSE")


def digest(tree):
    """Map public paths to content hashes. Reject links even during a rebuild."""
    files = {}
    for file in sorted(tree.rglob("*")):
        if file.is_symlink():
            raise ValueError("Unexpected link in build folder")
        if file.is_file() and file != tree / "manifest.json":
            files[file.relative_to(tree).as_posix()] = hashlib.sha256(file.read_bytes()).hexdigest()
    return files


STARTUP_ASSET = re.compile(
    r'(?P<tag><(?:script(?: defer| async)?(?: id="buddy-art")? src|link rel="(?:stylesheet|icon)" href)=")'
    r'(?P<path>[a-zA-Z0-9./_-]+\.(?:js|css|svg))(?P<query>\?[^"]*)?"'
)
RENDERER = ("vendor/OrbitControls.js", "vendor/three.min.js")


def runtime_keys(files, folder="", modules=()):
    """Resolve late-loaded files relative to the document that requests them."""
    keys = {
        path: sha[:16]
        for path, sha in files.items()
        if not folder and re.fullmatch(r"assets/[a-z0-9-]+\.(svg|webp)", path)
    }
    for path in (*RENDERER, *modules):
        keys[path] = files[posixpath.join(folder, path)][:16]
    return "globalThis.DiveAssetVersions = Object.freeze(" + js(keys) + ");\n"


def version_startup(tree, files, rows, *, version_dashboard):
    """Give startup scripts, stylesheets and the dashboard icon byte-derived cache keys.

    A fourth site must not invalidate another site's dependencies. Only
    already inventoried paths are eligible. Keep legacy edition parameters.
    """
    folders = [""] if version_dashboard else []
    folders.extend("sites/" + row["id"] for row in rows)
    for base in folders:

        def stamp(match, folder=base):
            if folder and 'rel="icon"' in match["tag"]:
                return match[0]
            source = match["path"]
            target = posixpath.normpath(posixpath.join(folder, source))
            if target not in files or "ds=" in (match["query"] or ""):
                raise ValueError("Unexpected startup dependency")
            join = match["query"] + "&amp;" if match["query"] else "?"
            return match["tag"] + source + join + "ds=" + files[target][:16] + '"'

        for home in (tree / base).glob("*.html"):
            name = home.relative_to(tree).as_posix()
            html_text = STARTUP_ASSET.sub(stamp, home.read_text(encoding="utf-8"))
            home.write_text(html_text, encoding="utf-8")
            files[name] = hashlib.sha256(home.read_bytes()).hexdigest()


def scene_keys(tree, files, folder, *, lake):
    """Pin only the late-bound scene code and its optional reading aids."""
    source = (tree / folder / "index.html").read_text(encoding="utf-8")
    names = re.findall(r'<script id="scene-modules" type="application/json">([^<]+)</script>', source)
    if len(names) != int(lake) or source.count('id="scene-modules"') != int(lake):
        raise ValueError("Unexpected scene manifest count")
    modules = []
    if lake:
        declared = json.loads(names[0])
        # The lake may retry conditions if its startup request failed. Other
        # startup files, generated configuration and common scripts are never
        # lazy scene inputs. Field guide and relief have separate entry points.
        startup = {
            Path(match["path"]).stem
            for match in STARTUP_ASSET.finditer(source)
            if match["path"].startswith("src/")
        }
        local = {p.stem for p in (PLANNERS / folder / "src").glob("*.js")}
        reading = local & {"field", "relief"}
        expected = local - (startup - {"conditions"}) - reading
        if (
            not isinstance(declared, list)
            or not all(isinstance(name, str) and re.fullmatch("[a-z-]+", name) for name in declared)
            or len(declared) != len(expected)
            or set(declared) != expected
            or not {"grid", "geography", "terrain", "scene"}.issubset(expected)
        ):
            raise ValueError("Unexpected scene modules")
        modules = ["src/" + name + ".js" for name in (*declared, *sorted(reading))]
    return runtime_keys(files, folder, modules) + (PLANNERS / "templates/site-file.js").read_text(
        encoding="utf-8"
    )


def assemble(tree, *, version_dashboard=True):
    """Build a public tree. The offline bundler needs the original dashboard
    paths for inlining. Both paths enforce identical input and manifest checks.
    """
    review_inputs()
    rows = sites()
    copy_public(WEB, tree)
    shutil.copyfile(ROOT / "LICENSE", tree / "LICENSE")
    (tree / ".nojekyll").touch()
    for row in rows:
        build_site(row, tree / "sites" / row["id"])
    for name in SHARED_MODELS:
        (tree / "core").mkdir(exist_ok=True)
        shutil.copyfile(SHARED / "src" / (name + ".js"), tree / "core" / (name + ".js"))
    if (tree / "core/reference.js").exists():
        raise ValueError("Duplicate reference search")
    shutil.copyfile(ROOT / SEARCH, tree / "core/reference.js")
    (tree / "core/config.js").write_text("module.exports = {stationBar:1.01325};\n", encoding="utf-8")
    files = digest(tree)
    # The browser chooses artwork and the 3D renderer after startup. Give
    # those URLs the same keys without adding public paths to offline files.
    runtime = runtime_keys(files) if version_dashboard else ""
    for row in rows:
        # A grid uses the dashboard renderer with its own base URL, never the dashboard catalog.
        folder = "sites/" + row["id"]
        name = folder + "/src/config.js"
        generated = (
            runtime_keys(files, folder)
            if row.get("family") == "grid"
            else scene_keys(tree, files, folder, lake=row.get("family") == "lake")
        )
        with (tree / name).open("a", encoding="utf-8") as target:
            target.write(generated)
        files[name] = hashlib.sha256((tree / name).read_bytes()).hexdigest()
    config = tree / "config.js"
    config.write_text(
        "globalThis.DiveCatalog = Object.freeze("
        + js(rows)
        + ");\n"
        + runtime
        + "globalThis.DiveSiteConfig = Object.freeze({stationBar:1.01325});\n"
        "if (typeof module !== 'undefined') module.exports = globalThis.DiveSiteConfig;\n",
        encoding="utf-8",
    )
    files["config.js"] = hashlib.sha256(config.read_bytes()).hexdigest()
    version_startup(tree, files, rows, version_dashboard=version_dashboard)
    (tree / "manifest.json").write_text(
        json.dumps({"format": SIGNATURE, "files": files}, indent=2) + "\n",
        encoding="utf-8",
    )
    return len(files)


def build(target):
    """Safely replace only an empty folder or a previously verified output tree."""
    if target.is_symlink():
        raise ValueError("Choose a separate output folder")
    target = target.resolve()
    if (
        target == ROOT
        or ROOT.is_relative_to(target)
        or (target.is_relative_to(ROOT) and target != ROOT / "dist")
    ):
        raise ValueError("Use dist or an output directory outside the project")
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent, prefix=".diveslate-build-") as temp:
        tmp = Path(temp)
        result = tmp / "site"
        result.mkdir()
        count = assemble(result)
        if target.exists():
            if any(target.iterdir()):
                receipt = target / "manifest.json"
                if (
                    receipt.is_symlink()
                    or not receipt.is_file()
                    or json.loads(receipt.read_text(encoding="utf-8"))
                    != {"format": SIGNATURE, "files": digest(target)}
                ):
                    raise ValueError("Output contains other files or changes. Use a new directory.")
            target.rename(tmp / "previous")
        try:
            result.rename(target)
        except OSError:
            if (tmp / "previous").exists() and not target.exists():
                (tmp / "previous").rename(target)
            raise
    return count


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, default=ROOT / "dist", nargs="?")
    args = parser.parse_args()
    print(f"Built {build(args.output)} public files plus manifest.")
