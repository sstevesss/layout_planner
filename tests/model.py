"""docs/app-model.md and docs/features.json name only files, functions, ids and attributes that are still there.

    python tests/check.py model
"""
import re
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


@check
def no_name_twice(t):
    """All of src/js is one scope, so a second function of a name takes the place of the first without a word"""
    seen, twice = {}, []
    for f in sorted((ROOT / "src/js").glob("*.js")):
        for line in f.read_text(encoding="utf-8").splitlines():
            m = re.match(r"(?:async )?function\*? ([\w$]+)|(?:const|let|var|class) ([\w$]+)", line)
            name = m and (m[1] or m[2])
            if name in seen:
                twice.append(f"{name} in {seen[name]} and {f.name}")
            elif name:
                seen[name] = f.name
    t.same(twice, [], "each name is given once")
