"""DS-REQ-080/081/082. Verify or atomically refresh a private, minimized class snapshot."""

import argparse
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".agents/skills/ssi-oracle/scripts"))
import private_store as store  # noqa: E402

LIMIT = 2_000_000


def check(next_snapshot, prior=None):
    """Use the same source, staff, status, date and permission rules as the browser."""
    code = """
    const classes=require('./web/core/classes.js');
    const [current,next]=JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
    if(current)classes.validate(current);
    const verified=classes.replace(current,next);
    const agenda=classes.agenda(verified);
    // A file must not carry booking identities that the workspace must hide.
    for(const course of verified.courses){
      if(!course.names?.length)continue;
      const accepted=agenda.some(row=>row.names.length===course.names.length&&row.event.type===course.type&&
          row.event.courseRef===course.courseRef&&row.event.start.slice(0,16)===course.first+'T'+course.at);
      if(!accepted)throw Error('Withheld identity');
    }
    process.stdout.write(JSON.stringify({sessions:agenda.length, courses:verified.courses.length}));
    """
    if len(next_snapshot) > LIMIT or (prior and len(prior) > LIMIT):
        raise ValueError("Oversize snapshot")
    checked = subprocess.run(
        ["node", "-e", code],
        cwd=ROOT,
        input=b"[" + (prior or b"null") + b"," + next_snapshot + b"]",
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        timeout=30,
        check=True,
    )
    return json.loads(checked.stdout)


def refresh(source, directory):
    """Only replace from a separately prepared owner file. Never persist raw calendar or portal data."""
    incoming = store.read(source, LIMIT)
    # Re-encode before validating. Additional top-level values or trailing text are never admitted.
    clean = (
        json.dumps(json.loads(incoming), allow_nan=False, ensure_ascii=False, indent=2).encode() + b"\n"
    )
    with store.locked(directory) as target:
        path = target / "classes.json"
        prior = store.previous(path)
        stats = check(clean, prior)

        def still_current():
            if store.read(source, LIMIT) != incoming:
                raise ValueError("The source changed during the update.")

        if prior is None or json.loads(prior) != json.loads(clean):
            store.replace(path, clean, expected=prior, before_commit=still_current)
        else:
            still_current()
        return stats


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--inputs", type=Path, default=store.HOME / "inputs")
    cli.add_argument(
        "--replace-from",
        type=Path,
        help="Install a complete checked snapshot. Omit to validate only.",
    )
    args = cli.parse_args()
    try:
        if args.replace_from:
            result = refresh(args.replace_from, args.inputs)
        else:
            result = check(store.read(args.inputs / "classes.json", LIMIT))
        print(json.dumps(result))
    except (ValueError, OSError, subprocess.SubprocessError, RecursionError):
        cli.exit(
            1,
            "Snapshot not confirmed. Check the private location, times, staff match and permissions.\n",
        )
