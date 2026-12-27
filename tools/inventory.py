"""Reconcile a Syft scan with the scripts, fonts and selected icons served by the public host."""

import argparse
import hashlib
import json
import re
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import quote

from jsonschema import Draft7Validator
from referencing import Registry, Resource

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "dist"
# Relative filenames on the site map to an installed package file or an SVG subset.
PACKAGES = {
    "three": (
        "0.128.0",
        "MIT",
        {
            "vendor/three.min.js": "build/three.min.js",
            "vendor/OrbitControls.js": "examples/js/controls/OrbitControls.js",
            "vendor/three-LICENSE.txt": "LICENSE",
        },
    ),
    "jsqr": (
        "1.4.0",
        "Apache-2.0",
        {"vendor/jsQR.js": "dist/jsQR.js", "vendor/jsQR-LICENSE.txt": "LICENSE"},
    ),
    "qrcode-generator": (
        "1.4.4",
        "MIT",
        {"vendor/qrcode.js": "qrcode.js", "vendor/qrcode-LICENSE.txt": "notice"},
    ),
    "lucide-static": (
        "0.577.0",
        "ISC AND MIT",
        {"ui/glyphs.js": "icons", "vendor/lucide-static-LICENSE.txt": "LICENSE"},
    ),
    "planner-shapes": (
        "1.8.0",
        "ISC AND MIT",
        {"vendor/icons.js": "icons", "vendor/lucide-LICENSE.txt": "LICENSE"},
    ),
    "@fontsource-variable/manrope": (
        "5.3.2",
        "OFL-1.1",
        {
            "fonts/manrope.woff2": "files/manrope-latin-wght-normal.woff2",
            "fonts/manrope-LICENSE.txt": "LICENSE",
        },
    ),
    "@fontsource-variable/space-grotesk": (
        "5.3.1",
        "OFL-1.1",
        {
            "fonts/space-grotesk.woff2": "files/space-grotesk-latin-wght-normal.woff2",
            "fonts/space-grotesk-LICENSE.txt": "LICENSE",
        },
    ),
    "@fontsource/ibm-plex-mono": (
        "5.3.2",
        "OFL-1.1",
        {
            "fonts/ibm-plex-mono.woff2": "files/ibm-plex-mono-latin-500-normal.woff2",
            "fonts/ibm-plex-mono-LICENSE.txt": "LICENSE",
        },
    ),
}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def shapes(file, icons):
    """Compare the selected paths, element order and attributes without running a script."""
    source = file.read_text(encoding="utf-8")
    subset = json.loads(source[source.index("{") : source.index("}")].rstrip().rstrip(",") + "}")

    def nodes(g):
        return [(e.tag.split("}")[-1], e.attrib) for e in g]

    for key, body in subset.items():
        name = re.sub("(?<=[a-z])(?=[A-Z0-9])", "-", key).lower()
        require(
            nodes(ET.fromstring("<g>" + body + "</g>"))
            == nodes(ET.parse(icons / (name + ".svg")).getroot()),
            "Unknown icon " + key,
        )
    return len(subset)


def inspect(file, upstream, role):
    if role == "icons":
        return str(shapes(file, upstream)) + " selected icons"
    if role == "notice":
        source = (upstream.parent / "qrcode.js").read_text()
        notice = file.read_text()
        require(
            "MIT license" in source
            and "MIT License" in notice
            and all("Copyright (c) 2009 Kazuhiko Arase" in row for row in [source, notice]),
            "Check QR notice",
        )
        return "Author notice and MIT license"
    if role == "LICENSE":
        require(
            file.read_text().strip().lower() == upstream.read_text().strip().lower(),
            "Review license " + file.name,
        )
    else:
        require(sha(file) == sha(upstream), "Different artifact " + file.name)
    return role


def inventory(folder, syft):
    manifest = SITE / "manifest.json"
    data = load(manifest)
    require(data["format"] == "diveslate-public-v1", "Build the public app first.")
    files = data["files"]
    require(
        set(files)
        == {p.relative_to(SITE).as_posix() for p in SITE.rglob("*") if p.is_file() and p != manifest},
        "File set changed",
    )
    for name, digest in files.items():
        path = SITE / name
        require(
            path.resolve() == path and path.stat().st_nlink == 1 and sha(path) == digest,
            "Unverified public file " + name,
        )
    revision = sha(manifest)
    raw = subprocess.check_output(
        [
            syft,
            "scan",
            "dir:dist",
            "--source-name",
            "diveslate",
            "--source-version",
            revision,
            "-q",
            "-o",
            "cyclonedx-json",
        ],
        cwd=ROOT,
    )
    bom = json.loads(raw)
    require(bom["specVersion"] == "1.7", "Expected CycloneDX 1.7")
    require(
        not bom.get("components") and not bom.get("vulnerabilities"),
        "Reconcile new detections before updating the inventory",
    )
    # A direct static tree contains no package manager metadata. Keep tool attribution
    # and use reproducible identities instead of a per-execution UUID or timestamp.
    bom.pop("serialNumber", None)
    meta = bom["metadata"]
    meta.pop("timestamp", None)
    meta["component"] = {
        "type": "application",
        "name": "DiveSlate",
        "version": revision,
        "bom-ref": "diveslate",
        "licenses": [{"license": {"id": "GPL-3.0-only"}}],
        "properties": [{"name": "diveslate:manifest:sha256", "value": revision}],
    }
    components = []
    seen = set()
    required = {
        name for name in files if "vendor/" in name or "fonts/" in name or name == "ui/glyphs.js"
    }
    for alias, (version, license_id, parts) in PACKAGES.items():
        package = folder / alias
        name = "lucide-static" if alias == "planner-shapes" else alias
        info = load(package / "package.json")
        require(
            info["name"] == name
            and info["version"] == version
            and info["license"] in license_id.split(" AND "),
            "Verify " + alias,
        )
        require(
            not info.get("dependencies") and not info.get("optionalDependencies"),
            "Check runtime dependencies for " + alias,
        )
        purl = "pkg:npm/" + quote(name, safe="/") + "@" + version
        locations = []
        properties = []
        for part, role in parts.items():
            evidence = inspect(SITE / part, package / role, role)
            copies = sorted(f for f in required if f == part or f.endswith("/" + part))
            require(
                part in copies and all(files[f] == files[part] and f not in seen for f in copies),
                "Unverified copies of " + part,
            )
            seen.update(copies)
            locations.extend({"location": f} for f in copies)
            properties.extend(
                [
                    {"name": "diveslate:sha256:" + part, "value": files[part]},
                    {"name": "diveslate:source:" + part, "value": evidence},
                ]
            )
        components.append(
            {
                "type": "library",
                "name": name,
                "version": version,
                "bom-ref": purl,
                "purl": purl,
                "licenses": [{"expression": license_id}],
                "evidence": {"occurrences": locations},
                "properties": properties,
            }
        )
    require(seen == required, "Unaccounted public dependencies")
    bom["components"] = components
    refs = [row["bom-ref"] for row in components]
    bom["dependencies"] = [{"ref": "diveslate", "dependsOn": refs}] + [
        {"ref": ref, "dependsOn": []} for ref in refs
    ]
    return bom


def validate(bom, folder):
    """Resolve only local schema files. Never send the inventory for verification."""
    registry = Registry()
    for name in ["spdx", "jsf-0.82", "cryptography-defs", "bom-1.7"]:
        schema = load(folder / (name + ".schema.json"))
        registry = registry.with_resource(schema["$id"], Resource.from_contents(schema))
    Draft7Validator(load(folder / "bom-1.7.schema.json"), registry=registry).validate(bom)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sources", type=Path, required=True, help="Isolated reference node_modules")
    parser.add_argument(
        "--schemas", type=Path, required=True, help="Local CycloneDX 1.7 schema directory"
    )
    parser.add_argument("--syft", default="syft")
    args = parser.parse_args()
    document = inventory(args.sources, args.syft)
    validate(document, args.schemas)
    print(json.dumps(document, indent=2, ensure_ascii=True))
