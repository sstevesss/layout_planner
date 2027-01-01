"""docs/app-model.md and docs/features.json name only files, functions, ids and attributes that are still there.

    python tests/check.py model
"""
import subprocess
import sys

from common import ROOT

CHECKS = []


def check(fn):
    fn.__name__ = "model_" + fn.__name__
    CHECKS.append(fn)
    return fn


@check
def names_what_is_there(t):
    r = subprocess.run([sys.executable, str(ROOT / "docs/check-map.py"), str(ROOT)], capture_output=True, text=True, encoding="utf-8", errors="replace")
    t.ok(r.returncode == 0, "bring docs/ up to date with the code:\n" + (r.stdout + r.stderr)[-1500:])
