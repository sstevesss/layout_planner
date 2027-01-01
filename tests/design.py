"""The look keeps to small sets of sizes (DESIGN.md, rule 27). Until the sets are chosen, no new value may be added: lower these when some go.

    python tests/check.py design
"""
import re

from common import ROOT

CHECKS = []
MOST = {"text sizes": 14, "weights": 5, "corners": 18, "spaces": 22}


def check(fn):
    fn.__name__ = "design_" + fn.__name__
    CHECKS.append(fn)
    return fn


def used():
    css = re.sub(r"/\*.*?\*/", "", (ROOT / "src/style.css").read_text(encoding="utf-8"), flags=re.S)
    of = lambda what: {v.strip() for v in re.findall(what + r":([^;}]+)", css)}
    spaces = {n for v in of(r"(?:padding|margin|gap)[a-z-]*") for n in re.findall(r"\b\d*\.?\d+px", v)}
    return {"text sizes": of("font-size") - {"0"}, "weights": of("font-weight"), "corners": of("border-radius"), "spaces": spaces}


@check
def no_new_sizes(t):
    for name, found in used().items():
        t.ok(len(found) <= MOST[name], f"{name}: {len(found)} different, at most {MOST[name]}. Use one that is there (DESIGN.md, rule 27): {sorted(found)}")
