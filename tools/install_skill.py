"""DS-REQ-023/041. Install a standalone reviewed copy of SSI Oracle without overwriting local edits."""

import argparse
import hashlib
import os
import tempfile
from pathlib import Path

SOURCE = Path(__file__).resolve().parents[1] / ".agents/skills/ssi-oracle"
FILES = (
    "SKILL.md",
    "agents/openai.yaml",
    "references/collection.md",
    "scripts/private_store.py",
    "scripts/collection.py",
    "scripts/reference.js",
    "scripts/readers.py",
    "scripts/oracle.py",
)


def inspect(root):
    """Require the reviewed file set, no links and no unknown extensions or private inputs."""
    if root.resolve() != root or any(p.is_symlink() for p in root.rglob("*")):
        raise ValueError("Unexpected link")
    actual = {p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file()}
    if actual != set(FILES):
        raise ValueError("Unexpected files")
    return {name: hashlib.sha256((root / name).read_bytes()).hexdigest() for name in FILES}


def install(parent):
    """Prepare a verified sibling and move it into place only on first installation."""
    parent = parent.expanduser().absolute()
    if parent != parent.resolve():
        raise ValueError("Linked skills folder")
    parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    if parent.stat().st_uid != os.getuid():
        raise ValueError("Unexpected skills owner")
    source = inspect(SOURCE)
    target = parent / "ssi-oracle"
    if os.path.lexists(target):
        if inspect(target) != source:
            raise ValueError("Different version")
        return "verified"
    with tempfile.TemporaryDirectory(prefix=".ssi-", dir=parent) as temp:
        stage = Path(temp) / "ssi-oracle"
        for name in FILES:
            out = stage / name
            out.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            out.write_bytes((SOURCE / name).read_bytes())
            out.chmod(0o600)
        if inspect(stage) != source or os.path.lexists(target):
            raise ValueError("Concurrent change")
        stage.rename(target)
        if inspect(target) != source:
            raise ValueError("Verification failed")
    return "installed"


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--skills", type=Path, default=Path.home() / ".codex/skills")
    try:
        print("SSI Oracle", install(cli.parse_args().skills))
    except (OSError, ValueError):
        cli.exit(
            1,
            "Installation unconfirmed. Check folder permissions, links and existing skill versions. Compare any local changes before replacing a skill.\n",
        )
