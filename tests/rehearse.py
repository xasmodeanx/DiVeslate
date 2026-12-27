"""DS-V3/4/7/9. Isolated human rehearsal with invented records that live for one terminal session."""

import json
import os
import sys
import tempfile
from contextlib import contextmanager
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from owner_browser import collection, prepare
from test_references import example, record, write


@contextmanager
def room():
    """Create an owner-only temporary copy. Never consult or write the owner's real collection."""
    with tempfile.TemporaryDirectory(prefix="diveslate-rehearsal-") as temp:
        base = Path(temp).resolve()
        folder = prepare(base, rehearsal=True)
        for variant in ("course", "dispute"):
            source = base / variant
            source.mkdir(mode=0o700)
            plan = example(source)
            if variant == "dispute":
                sources = source / "sources"
                plan["sources"].append(
                    record(
                        sources,
                        "alternate",
                        "standards",
                        "Workshop rules",
                        "alternate.txt",
                        "During the Lantern exercise, choose the ribbon marked with a square before collecting a paper sail.",
                        edition="Practice 4",
                    )
                )
                write(sources / "sources.json", json.dumps(plan))
            collection.ingest(source)
        yield folder


def main():
    """Print only paths to synthetic materials. Remove the directory on normal exit or interrupt."""
    if not sys.stdin.isatty():
        raise SystemExit("Use an interactive terminal. Keep it open throughout rehearsal.")
    os.umask(0o077)
    try:
        with room() as folder:
            print("Practice only. All people, readings and teaching references are invented.")
            print("Open this local copy and select the adjacent DiveSlate.key file.")
            print((folder / "DiveSlate.html").as_uri())
            print("Practice collection for --home", folder.parent / "course")
            print("Conflicting collection for --home", folder.parent / "dispute")
            input("Close every rehearsal tab, then press Enter here to remove these copies. ")
    except (KeyboardInterrupt, EOFError):
        pass
    print("Rehearsal folder removed.")


if __name__ == "__main__":
    main()
