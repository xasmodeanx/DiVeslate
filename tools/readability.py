"""DS-REQ-002/050. One preflight against the same JavaScript readers used in the owner file."""

import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def check_readable(data):
    """Reject an unusable edition before changing the previous file or its key."""
    program = """
    const check=require('./web/core/workspace.js');
    const data=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
    check(data,{
      history:require('./web/core/history.js').validate,
      schedule:require('./web/core/classes.js').validate,
      library:require('./.agents/skills/ssi-oracle/scripts/reference.js').validate,
      decks:require('./web/core/lessons.js').validateDecks
    });
    """
    try:
        subprocess.run(
            ["node", "-e", program],
            input=data,
            cwd=ROOT,
            check=True,
            timeout=60,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    except subprocess.SubprocessError:
        raise ValueError("Check the normalized inputs with the intended workspace readers.") from None
