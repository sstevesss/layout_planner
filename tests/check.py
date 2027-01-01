"""Checks for the planner.   python tests/check.py          everything
                            python tests/check.py save     only checks with that word in their name

Needs Python with Playwright (pip install playwright, playwright install chromium).
"""
import hashlib, importlib, json, os, pathlib, re, sys, time
from concurrent.futures import ProcessPoolExecutor
from playwright.sync_api import sync_playwright
from common import ROOT, open_page, server
import build as builder

CHECKS = []
STORE = ROOT / "tests" / "optimiser_results.json"
STORED = json.loads(STORE.read_text(encoding="utf-8")) if STORE.exists() else {}


def check(fn):
    CHECKS.append(fn)
    return fn


# what matters about a project: everything saved except the times
SAVED = """()=>{const o=serialize();delete o.savedAt;delete o.version;o.snapshots.forEach(s=>delete s.created);return JSON.parse(JSON.stringify(o));}"""
LOAD = """async kind=>{reseed(7);state.types=[];state.instances=[];state.jobs=[];state.rules=[];state.snapshots=[];await loadExample(kind);}"""
EXAMPLES = ["workshop", "yard", "storage"]


@check
def built_page_has_each_name_once(t):
    """All of src/js shares one scope: a second function of the same name silently takes the place of the first"""
    names = re.findall(r"^(?:async )?(?:function\*?|const|let|class) (\w+)", "\n".join(f.read_text(encoding="utf-8") for f in sorted((ROOT / "src/js").glob("*.js"))), re.M)
    t.ok(len(names) > 500, "the names are found")
    t.same(sorted({n for n in names if names.count(n) > 1}), [], "names used twice")


@check
def built_page_matches_source(t):
    t.same((ROOT / "index.html").read_bytes().decode("utf-8"), builder.build(), "index.html is a fresh build of src/")


@check
def same_as_v81_examples(t):
    """The three examples load, and measure exactly as they did in v8.1, and optimise as they did last time."""
    old, new = t.page("reference/v8.1.html"), t.page()
    for kind in EXAMPLES:
        got = []
        for p in (old, new):
            p.evaluate("rotCache.clear()")   # v8.1 kept shapes from the example before (see newcomer.py), and measured with those
            p.evaluate(LOAD, kind)
            saved = p.evaluate(SAVED)
            for s in saved["snapshots"]:
                s.pop("kept", None)   # new on purpose: the floor, objects and jobs a saved layout keeps (checked in saved.py)
            # v8.1 counted each leg by itself; walking round a thing between legs counts since 30 December 2026 (see trips.py)
            measured = p.evaluate("""()=>{if(core.TRIP)core.TRIP.apart=true;const e=core.evaluate(buildP());return {total:e.total,off:e.offTotal,dang:e.dangTotal,clear:e.space.largest,dead:e.space.dead,
              unreachable:e.unreachable,apart:core.TRIP&&(core.TRIP.apart=false),checks:checkLayout().filter(i=>i.code!=='danger-walk').map(i=>[i.code,i.text])};}""")
            best = p.evaluate("""()=>{const now=performance.now;performance.now=()=>0;try{reseed(3);const P=prepare();P.keepWalksClear=false;P.goal=resolveGoal();
              const f=P.jobs.reduce((s,j)=>s+j.freq,0);P.params={moveWeight:0,...EFFORT.quick,fromCurrent:true,zoneW:f*4/state.grid.cellSize,ruleW:f*10,tidyW:.05*f,lambda:.5*f};
              return core.optimise(P,null).results.map(r=>[[...r.X],[...r.Y],[...r.R],[...r.PL]]);}finally{performance.now=now;}}""")
            measured.pop("apart", None)
            got.append((saved, measured, best))
        for i, what in enumerate(("saved project", "measurements")):
            t.same(got[1][i], got[0][i], f"{kind}: {what}")
        # The search has been better than v8.1's on purpose since 23 December 2026, so its results are held to stored ones.
        # A change here means the optimiser behaves differently: if that was meant, run this check once with STORE_RESULTS=1 set
        found = hashlib.sha256(json.dumps(got[1][2]).encode()).hexdigest()[:16]
        if os.environ.get("STORE_RESULTS"):
            STORED[kind] = found
            STORE.write_text(json.dumps(STORED, indent=1) + "\n", encoding="utf-8")
        t.same(found, STORED.get(kind), f"{kind}: optimiser results are the stored ones")
        t.ok(len(got[1][2]) > 0, f"{kind}: the optimiser found something to compare")


FLOOR_SAYS = r"(overlaps a wall|stands on the painted keep-clear area|stands on a green walkway|is partly outside the floor)"


def old_words(line):
    """A conflict as v8.1 worded it."""
    if line.startswith("floor:"):
        return re.sub(r" %s[ ,.].*$" % FLOOR_SAYS, " overlaps a wall, keep-clear area or outside floor.", line)
    if line.startswith("zone:"):
        return line.replace("is outside its bay, where it has to stay.", "is outside its required named area.")
    if line.startswith("access:"):
        return re.sub(r"'s [a-z ]+\.$", "'s working/access space.", line)
    if line.startswith("access-outside:"):
        return line.replace("'s working space ", "'s operator space ")
    if line.startswith("access-wall:"):
        line = line.replace("'s working space ", "'s operator space ")
        return re.sub(r" (runs into a wall|runs outside the floor)\. Turn it or move it\.$", " is blocked by a wall or outside floor.", line)
    return line


@check
def same_as_v81_draft_checks(t):
    """Forty scrambled layouts get the same list of conflicts as in v8.1."""
    lists = []
    # the last one is as people get it. The one before has walls no longer stopping exclusion zones, as in v8.1
    for path, through in (("reference/v8.1.html", False), ("index.html", True), ("index.html", False)):
        p = t.page(path)
        p.evaluate(LOAD, "workshop")
        if through:
            p.evaluate("()=>{core.clipReach=ro=>ro.danger;}")
        names = p.evaluate("state.types.map(t=>t.name)")
        lists.append(p.evaluate("""()=>{reseed(11);const out=[];for(let n=0;n<40;n++){state.instances.forEach(i=>{i.x=Math.floor(Math.random()*30);i.y=Math.floor(Math.random()*20);
          i.r=Math.floor(Math.random()*getRots(typeById(i.typeId)).length);i.placed=true;});out.push(checkLayout().filter(i=>i.code!=='danger-walk').map(i=>i.code+':'+i.text));}return out;}"""))
    # one thing changed on purpose: objects that share a type are now numbered. Take only those numbers off
    plain = [[re.sub(r"\b(%s) \d+" % "|".join(map(re.escape, names)), r"\1", line) for line in one] for one in lists[1]]
    t.ok(plain != lists[1], "objects that share a type are numbered")
    # and the messages that listed alternatives now say which. Put each back into the old words
    plain = [[old_words(line) for line in one] for one in plain]
    t.same(plain, lists[0], "conflict lists")
    gone = [line for was, now in zip(lists[1], lists[2]) for line in was if line not in now]
    t.ok(gone and all(line.startswith(("danger:", "danger-access:")) for line in gone), f"walls take away only exclusion zone conflicts ({len(gone)})")
    t.ok(all(set(now) <= set(was) for was, now in zip(lists[1], lists[2])), "and add none")
    t.ok(sum(map(len, lists[0])) > 100, f"{sum(map(len, lists[0]))} conflicts compared")


@check
def old_projects_open(t):
    """A project saved by v8.1 opens here with nothing lost, and a second save is identical."""
    old = t.page("reference/v8.1.html")
    for kind in EXAMPLES:
        old.evaluate(LOAD, kind)
        old.evaluate("""()=>{const i=state.instances[0];i.label='Named';i.note='A note';i.group='g1';state.types[0].note='Type note';
          if(state.jobs[0])state.jobs[0].steps.push('@'+i.id);state.settings.strictDrops=true;state.settings.moveWeight=20;}""")
        text = old.evaluate("JSON.stringify(serialize())")
        before = old.evaluate(SAVED)
        new = t.page()
        new.evaluate("s=>loadState(deserialize(JSON.parse(s)),{fit:true})", text)
        t.same(new.evaluate(SAVED), before, f"{kind}: project from v8.1")
        t.same(new.evaluate("()=>[state.instances[0].label,state.instances[0].note,state.instances[0].group]"), ["Named", "A note", "g1"], f"{kind}: names, notes, groups")


@check
def editing_and_undo(t):
    p = t.page()
    p.evaluate(LOAD, "workshop")
    start = p.evaluate(SAVED)
    p.evaluate("()=>{const i=state.instances.find(i=>typeById(i.typeId).name==='Workbench');setMode('arrange');pick([i.id]);rotateSelected();duplicateSelected();nudge(1,0);}")
    t.same(p.evaluate("()=>state.instances.length"), len(start["instances"]) + 1, "duplicate adds one object")
    for _ in range(3):
        p.evaluate("undo()")
    t.same(p.evaluate(SAVED), start, "three undos bring the project back")
    p.evaluate("()=>{redo();redo();redo();}")
    t.same(p.evaluate("()=>state.instances.length"), len(start["instances"]) + 1, "redo works too")
    p.evaluate("()=>{const i=state.instances.find(i=>i.placed&&!i.pinned);pick([i.id]);removeSelected();}")
    t.same(p.evaluate("()=>state.instances.filter(i=>!i.placed).length"), 1, "put aside keeps the object")


@check
def optimise_apply_and_reload(t):
    """The real button, the real background worker, then a page reload."""
    p = t.page()
    p.evaluate(LOAD, "workshop")
    p.evaluate("evalNow()")
    before = p.evaluate("ui.currentTotal") or 0
    p.evaluate("()=>{openSide(5);}")
    p.click("#btnOptimise")
    p.wait_for_function("ui.results&&!ui.worker", timeout=30000)
    p.click("#pvApply")
    p.wait_for_timeout(300)
    after = p.evaluate("ui.currentTotal")
    t.ok(0 < after < before / 2, f"walking falls from {before / 2:.0f} m to {after / 2:.0f} m")
    t.same(p.evaluate("checkLayout().length"), 0, "no conflicts after applying")
    p.wait_for_timeout(900)
    saved = p.evaluate(SAVED)
    p.reload()
    p.wait_for_timeout(500)
    t.same(p.evaluate(SAVED), saved, "a reload brings the same project back")


class Tester:
    def __init__(self, browser, base):
        self.browser, self.base, self.good, self.bad, self.pages = browser, base, 0, [], []

    def page(self, path="index.html", **kw):
        p = open_page(self.browser, self.base, path, **kw)
        p.evaluate("window.prepare=" + ("()=>v8PrepareSearch(buildP())" if "v8.1" in path else "()=>prepareSearch(buildP())"))
        self.pages.append(p)
        return p

    def ok(self, passed, what):
        if passed:
            self.good += 1
        else:
            self.bad.append(what)

    def same(self, got, want, what):
        if got != want:
            a, b = (x if isinstance(x, str) else json.dumps(x, sort_keys=True) for x in (got, want))
            i = next((k for k, (x, y) in enumerate(zip(a, b)) if x != y), min(len(a), len(b)))
            what += f"\n      got  ...{a[max(0, i - 60):i + 60]!r}\n      want ...{b[max(0, i - 60):i + 60]!r}"
        self.ok(got == want, what)


# Opening one at the start is not the same as with another open: there is no `state` yet. Walls did not come back for that reason
OPENS_AGAIN = """()=>{if(typeof serializeProject!=='function'||typeof state==='undefined'||!state)return '';const was=state;
  try{const d=JSON.parse(JSON.stringify(serializeProject()));state=null;deserialize(d);return '';}catch(e){return String(e.stack||e).slice(0,600);}finally{state=was;}}"""


def run_one(name):
    """One check in its own process, with its own browser. Returns what to print."""
    fn = next(f for f in CHECKS if f.__name__ == name)
    t0 = time.time()
    with server() as base, sync_playwright() as pw:
        browser = pw.chromium.launch()
        t = Tester(browser, base)
        try:
            fn(t)
        except Exception as e:
            t.ok(False, "stopped: " + str(e)[:600])
        for p in t.pages:
            t.ok(not p.errors, f"no errors in the page: {p.errors[:2]}")
            if not p.is_closed():
                p.wait_for_load_state()   # a check may end while its page is still reloading
                try:
                    why = p.evaluate(OPENS_AGAIN)
                except Exception as e:
                    if 'context was destroyed' not in str(e):
                        raise
                    p.wait_for_load_state()
                    why = p.evaluate(OPENS_AGAIN)
                if why:
                    t.ok(False, f"the project on the screen opens again after a reload: {why}")
        browser.close()
    return name, t.good, t.bad, time.time() - t0


# the longer checks live in files of their own
for _file in sorted(p.stem for p in (ROOT / "tests").glob("*.py") if p.stem not in ("check", "common")):
    CHECKS += importlib.import_module(_file).CHECKS


# the checks that take ten seconds or more, longest first (timed 23 December 2026)
SLOW = """zone_searches_yard share_matches_v81 zone_searches_v81_yard lesson_space zone_searches_workshop few_examples_in_time_with_waiting
zone_searches_v81_workshop lesson_walk space_searches_easy screens_no_sideways_scrolling search_full_garage lesson_areas lesson_building
lesson_draft search_new_objects_go_somewhere_sensible screens_nothing_covers_the_floor_or_buttons tabs_same_project view_switches_and_look
stale_job_and_wall_changes search_blocked_by_a_setting lesson_plan space_searches_tight""".split()


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    # "part 2/4" runs the second of four shares: GitHub runs the shares side by side on machines of their own
    args, share = sys.argv[1:], (1, 1)
    if "part" in args:
        at = args.index("part")
        share = tuple(int(n) for n in args[at + 1].split("/"))
        del args[at:at + 2]
        if not 1 <= share[0] <= share[1]:
            sys.exit("part needs a share such as 2/4")
    word = "_".join(args).lower()
    # the longest first, so that none is left running alone at the end. SLOW holds those that take the longest
    names = [f.__name__ for f in CHECKS if word in f.__name__]
    names.sort(key=lambda n: SLOW.index(n) if n in SLOW else len(SLOW))
    names = names[share[0] - 1::share[1]]
    good, bad = 0, 0
    # a few at a time: quick, without swamping the computer
    with ProcessPoolExecutor(max_workers=max(1, min(8, (os.cpu_count() or 2) // 2))) as pool:
        for name, g, b, secs in pool.map(run_one, names):
            good, bad = good + g, bad + len(b)
            print(f"{'FAIL' if b else 'ok  '} {name.replace('_', ' ')}  ({g} checks, {secs:.1f}s)", flush=True)
            for what in b:
                print("     -", what)
                if os.environ.get("GITHUB_ACTIONS"):   # shows on the run's page, without opening the log
                    note = f"{name}: {what}"[:900].replace("%", "%25").replace("\r", "").replace("\n", "%0A")
                    print(f"::error::{note}")
    print(f"\n{good} checks pass" + (f", {bad} FAIL" if bad else ""))
    sys.exit(1 if bad or not names else 0)
