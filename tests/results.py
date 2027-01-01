"""Checks that results can be trusted: exclusion zones over walkways, and options that have gone out of date.

Where a check shows a fault in v8.1, the same probe runs on both pages and v8.1 must show the fault.
"""
from using import STEP, click_cell, drag_cells, inst, settle, undo

CHECKS = []
OLD = "reference/v8.1.html"
LOAD = """async kind=>{reseed(7);state.types=[];state.instances=[];state.jobs=[];state.rules=[];state.snapshots=[];await loadExample(kind);}"""


def check(fn):
    CHECKS.append(fn)
    return fn


def example(t, path="index.html", kind="workshop", step=5):
    p = t.page(path)
    p.evaluate(LOAD, kind)
    p.evaluate("n=>openSide(n)", step)
    settle(p)
    return p


# Which objects in a set of positions have an exclusion zone on a walkway (4) or keep-clear area (3).
# Worked out from the floor itself, so it means the same on both pages. `movable` leaves out pinned and wall objects.
OVER = """([map,movable])=>{const g=state.grid,out=[];for(const i of state.instances){const t=typeById(i.typeId),at=map?map[i.id]:i.placed&&i;
  if(!at||(movable&&(i.pinned||t.placement==='wall')))continue;
  if(getRots(t)[at.r].danger.some(([dx,dy])=>{const x=at.x+dx,y=at.y+dy;return x>=0&&y>=0&&x<g.cols&&y<g.rows&&(g.cells[y*g.cols+x]===3||g.cells[y*g.cols+x]===4);}))out.push(t.name);}
  return out;}"""
MAPS = """()=>ui.results.list.map(r=>Object.fromEntries(ui.results.ids.map((id,k)=>[id,r.PL[k]?{x:r.X[k],y:r.Y[k],r:r.R[k]}:null])))"""
# Searches run in the page itself, not in the background, so that the seeded random numbers apply to them
INLINE = "()=>{window.Worker=function(){throw 0;};}"


def search(p, seed=None):
    if seed is not None:
        p.evaluate("s=>{reseed(s);ui.results=null;}", seed)
    p.click("#btnOptimise", timeout=20000)   # searches in other checks keep the computer busy; this is not about how fast a click is
    p.wait_for_function("ui.results&&!ui.worker", timeout=60000)
    settle(p)


def review(p, old=False):
    """The words in the list of things to fix."""
    if old:
        p.evaluate("()=>v8Review()")
        text = p.inner_text("#v8ReviewList")
    else:
        p.click("#warnBtn")
        text = p.inner_text("#reviewList")
    p.evaluate("closeModals()")
    return text


def sheet(p, before=False):
    """Every line written on the picture that Share makes."""
    p.click("#btnExportImg")
    p.wait_for_selector("#exPng", state="visible")
    # nothing is compared unless it is chosen, so choose the last saved layout when one is wanted
    p.select_option("#exBefore", p.evaluate("()=>[...document.querySelector('#exBefore').options].map(o=>o.value).filter(Boolean).pop()") if before else "")
    settle(p, 200)
    words = p.evaluate("""()=>{const out=[],f=CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText=function(s,...r){out.push(String(s));return f.call(this,s,...r);};
      try{composeExport(exportOpts());}finally{CanvasRenderingContext2D.prototype.fillText=f;}return out;}""")
    p.click("#expModal .mf [data-close]")
    return "\n".join(words)


# ---------- exclusion zones over walkways ----------
@check
def zone_over_walkway_is_reported_and_figures_stay(t):
    for kind, name in (("workshop", "Hydraulic press"), ("yard", "Forklift charging bay")):
        old, new = example(t, OLD, kind, 3), example(t, "index.html", kind, 3)
        for p in (old, new):
            t.same(p.evaluate(OVER, [None, False]), [name], f"{kind}: the floor really has this zone on a walkway or keep-clear area")
        said = f"{name}'s exclusion zone covers"
        t.ok("No modelled conflicts found" in review(old, True) and old.evaluate("document.querySelector('#v8IssueCount').textContent") == "No geometric conflicts", f"{kind}: v8.1 reports nothing wrong")
        t.ok(said in review(new), f"{kind}: the check list names it")
        t.same(new.inner_text("#warnBtn").split("\n")[0].strip(), "1 to look at", f"{kind}: the check button counts it")
        t.ok(new.evaluate("document.querySelector('#warnBtn').classList.contains('warnOn')"), f"{kind}: the button is amber")
        t.ok(new.evaluate("evalNow(),measurable(ui.lastEval)&&ui.lastEval.space.largest.area>0"), f"{kind}: walking and clear area stay")
        t.ok(new.evaluate("ui.currentTotal>0&&ui.lastEval.paths.length>0&&!ui.lastEval.isDraft"), f"{kind}: not a rough draft")
        snap = new.inner_text("#snapList") if new.evaluate("goStep(5)") is None else ""
        t.ok("Can’t be compared" not in snap, f"{kind}: the saved layout can still be compared")
        # the amber outline: the drawing differs from one where this warning is left out
        a = new.evaluate("()=>{render();return cv.toDataURL();}")
        b = new.evaluate("()=>{const all=checkLayout;checkLayout=m=>all(m).filter(i=>i.code!=='danger-walk');render();const s=cv.toDataURL();checkLayout=all;render();return s;}")
        t.ok(a != b, f"{kind}: the object is outlined on the floor")
    p = example(t, step=3)
    text = sheet(p)
    t.ok("1 exclusion zone covers a walkway or keep-clear area." in text, "the picture's bottom line says so")
    t.ok("m walking per shift" in text and "Draft" not in text and "Everything fits" not in text, "and it keeps the walking figures")
    bin = inst(p, "Waste bin")
    click_cell(p, *bin["grab"])
    p.keyboard.press("ArrowLeft")   # so there is a saved layout to compare with that differs
    settle(p)
    text = sheet(p, before=True)
    t.ok("Before: 1 exclusion zone covers" in text and "After: 1 exclusion zone covers" in text and "Walking" in text, f"before and after: {text[-300:]!r}")


@check
def zone_wording_and_drafts(t):
    p = example(t, step=3)
    said = """v=>{const press=state.instances.find(i=>typeById(i.typeId).name==='Hydraulic press'),g=state.grid,ro=getRots(typeById(press.typeId))[press.r];
      ro.danger.forEach(([x,y],k)=>g.cells[(press.y+y)*g.cols+press.x+x]=v[k%v.length]);refreshAll();return checkLayout().filter(i=>i.code==='danger-walk').map(i=>[i.text,i.severity]);}"""
    for values, words in (([4], "a walkway"), ([3], "a keep-clear area"), ([3, 4], "a walkway and a keep-clear area")):
        t.same(p.evaluate(said, values), [[f"Hydraulic press's exclusion zone covers {words}.", "warning"]], words)
    t.same(p.evaluate(said, [1]), [], "nothing on plain floor")
    # a real fault as well as a warning: both counted, and now the figures are held back
    p.evaluate(said, [4])
    p.evaluate("()=>{const b=state.instances.filter(i=>typeById(i.typeId).name==='Workbench');b[1].x=b[0].x;b[1].y=b[0].y;refreshAll();}")
    settle(p)
    t.ok(p.evaluate("errorsOf(checkLayout()).length>0"), "the benches overlap")
    t.same(p.evaluate("measurable(ui.lastEval)"), False, "figures held back for a real fault")
    n = p.evaluate("checkLayout().length")
    t.same(p.inner_text("#warnBtn").split("\n")[0].strip(), f"{n} to look at", "the button counts both kinds")
    t.ok(f"Draft · {n} things to fix" in sheet(p), "the picture is a rough draft")


def ten_searches(t, path, kind):
    """The number of options with a movable zone on a walkway or keep-clear area, in 10 seeded searches."""
    p, bad = example(t, path, kind), 0
    p.evaluate(INLINE)
    for seed in range(1, 11):
        search(p, seed)
        maps = p.evaluate(MAPS)
        t.ok(len(maps) > 0, f"{kind} {path} seed {seed}: options found")
        bad += sum(bool(p.evaluate(OVER, [m, True])) for m in maps)
        if seed < 10:
            p.evaluate("exitPreview()")
    return p, bad


def keeps_clear(t, kind):
    p, bad = ten_searches(t, "index.html", kind)
    t.same(bad, 0, f"{kind}: options with a movable zone on a walkway, in 10 searches")
    t.ok("No layout keeps" not in p.inner_text("#results"), f"{kind}: no need to give up the rule")


# one check each, so they can run side by side
@check
def zone_searches_workshop(t):
    keeps_clear(t, "workshop")


@check
def zone_searches_yard(t):
    keeps_clear(t, "yard")


@check
def zone_searches_v81_workshop(t):
    t.ok(ten_searches(t, OLD, "workshop")[1] > 0, "v8.1 suggests zones on walkways in the workshop")


@check
def zone_searches_v81_yard(t):
    t.ok(ten_searches(t, OLD, "yard")[1] > 0, "v8.1 suggests zones on walkways in the yard")


@check
def zone_search_in_the_background(t):
    """The real button and the background worker, which gets the rule from the core's own source."""
    p = example(t)
    search(p)
    t.same([p.evaluate(OVER, [m, True]) for m in p.evaluate(MAPS)], [[]] * p.evaluate("ui.results.list.length"), "no zone on a walkway")
    p.click("#pvApply")
    settle(p, 400)
    t.same(p.evaluate("checkLayout().length"), 0, "nothing to fix after applying")


@check
def zone_pinned_object_still_gets_results(t):
    p = example(t, step=3)
    press = inst(p, "Hydraulic press")
    click_cell(p, *press["grab"])
    p.keyboard.press("p")
    settle(p)
    p.evaluate("openSide(5)")
    search(p)
    t.ok(p.evaluate("ui.results.list.length>0&&!ui.results.walksUnmet"), "a pinned object on a walkway doesn't stop the search")
    now = inst(p, "Hydraulic press")
    for m in p.evaluate(MAPS):
        t.same([m[press["id"]][k] for k in "xyr"], [now[k] for k in "xyr"], "the pinned press stays")
        t.same(p.evaluate(OVER, [m, True]), [], "the rest keep clear of walkways")
    t.ok("1 to fix" in p.inner_text("#results"), "the card says there is still something to fix")


# a floor where the only square patch a press can stand on is surrounded by walkway
TIGHT = """()=>{const s=blankState();s.grid=makeRectArea(6,4,0.5,1,true);s.grid.cells.forEach((v,i)=>{if(v===1)s.grid.cells[i]=4;});
  const g=s.grid;for(let y=4;y<6;y++)for(let x=4;x<6;x++)g.cells[y*g.cols+x]=1;
  s.types.push({id:'press',name:'Press',color:'#3d9eaa',qty:1,rotate:false,cells:[[0,0],[1,0],[0,1],[1,1]],access:[],wall:[],danger:[[-1,0],[-1,1],[2,0],[2,1]],rev:0});
  s.instances.push({id:'one',typeId:'press',x:0,y:0,r:0,placed:false,pinned:false});loadState(s,{fit:true});openSide(5);}"""


@check
def zone_search_says_when_it_cannot_keep_them_off(t):
    p = t.page()
    p.evaluate(TIGHT)
    search(p)
    words = p.inner_text("#results")
    t.ok("No layout keeps every exclusion zone off the walkways, so check these." in words, f"says so: {words[:200]!r}")
    t.ok("1 to fix" in words, "and the card counts it")
    p.click("#pvApply")
    settle(p, 300)
    t.same(p.evaluate("checkLayout().map(i=>i.code)"), ["danger-walk"], "the option can still be applied")


# ---------- out-of-date options ----------
STATE = """()=>({note:!!document.querySelector('#staleNote'),
  off:[...document.querySelectorAll('#results [data-pv],#results [data-ap]')].map(b=>b.disabled),
  shared:exportSources().filter(o=>o.key.startsWith('opt:')).length,cards:document.querySelectorAll('#results .res').length})"""


def current(t, p, what):
    s = p.evaluate(STATE)
    t.ok(s["cards"] > 0 and not s["note"] and not any(s["off"]) and s["shared"] == s["cards"], f"{what}: the options are still current {s}")


def out_of_date(t, p, what):
    s = p.evaluate(STATE)
    t.ok(s["cards"] > 0 and s["note"] and s["off"] and all(s["off"]) and s["shared"] == 0, f"{what}: the options are marked out of date {s}")


@check
def stale_job_and_wall_changes(t):
    """The two changes from the review, the same probe on both pages."""
    for path in (OLD, "index.html"):
        for what, change in (
            ("a job's frequency", "()=>{const e=document.querySelector('#jobs [data-a=freq]');e.value=25;e.dispatchEvent(new Event('change'));}"),
            ("a new wall", "()=>{const g=state.grid;pushUndo();for(let y=13;y<19;y++)g.cells[y*g.cols+24]=2;afterPaint();}"),
        ):
            p = example(t, path)
            search(p)
            p.evaluate("exitPreview()")
            p.evaluate(change)
            settle(p, 300)
            on = p.evaluate("[...document.querySelectorAll('#results [data-ap]')].some(b=>!b.disabled)")
            words = p.inner_text("#results")
            if path == OLD:
                t.ok(on and "has changed" not in words and "vs current" in words, f"v8.1 after {what}: old options still offered as current")
            else:
                out_of_date(t, p, what)
                t.ok("Something has changed since this search" in words, f"{what}: says why")
                t.ok("vs current" not in words and "compared with before the search" in words, "says what the figures compare with")


@check
def stale_by_hand_and_back_again(t):
    p = example(t)
    search(p)
    current(t, p, "a new search")

    # looking at an option while something changes: it closes
    p.click("#results [data-pv='1']")
    t.ok(p.is_visible("#previewBanner"), "looking at option 2")
    p.evaluate("n=>toStep(n)", 4)
    p.locator("#jobs [data-a=freq]").first.fill("25")
    p.locator("#jobs [data-a=freq]").first.press("Tab")
    settle(p)
    t.ok(not p.is_visible("#previewBanner") and p.evaluate("!ui.preview"), "the option being looked at is closed")
    p.evaluate("n=>toStep(n)", 5)
    out_of_date(t, p, "job frequency")
    p.click("#btnExportImg")
    t.same(p.evaluate("[...document.querySelectorAll('#exMain option')].filter(o=>o.value.startsWith('opt:')).length"), 0, "not offered in Share")
    p.click("#expModal .mf [data-close]")
    undo(p)
    current(t, p, "job frequency undone")

    # painting: real brush strokes, and the options are redrawn once, not on every mouse move
    p.evaluate("n=>toStep(n)", 1)
    p.click('#paintTypes button[data-v="3"]')
    p.click("#paintShapes button[data-s=brush]")
    p.evaluate("()=>{window.redraws=0;new MutationObserver(()=>window.redraws++).observe(document.querySelector('#results'),{childList:true});}")
    drag_cells(p, (24, 13), (24, 18))
    out_of_date(t, p, "painting keep clear")
    t.same(p.evaluate("window.redraws"), 1, "redraws of the options during one stroke")
    undo(p)
    current(t, p, "painting undone")

    p.evaluate("n=>toStep(n)", 3)
    bench = inst(p, "Workbench")
    click_cell(p, *bench["grab"])
    p.keyboard.press("ArrowLeft")
    settle(p)
    current(t, p, "moving an object that may move")
    p.keyboard.press("p")
    settle(p)
    out_of_date(t, p, "pinning")
    p.keyboard.press("p")
    settle(p)
    current(t, p, "unpinned again")
    door = inst(p, "Door")
    click_cell(p, *door["grab"])
    p.keyboard.press("ArrowLeft")
    settle(p)
    out_of_date(t, p, "moving an object in a wall")
    undo(p)
    current(t, p, "door put back")

    # settings, each by its real control: the simple walkway choice, then the ones in Advanced
    p.evaluate("n=>toStep(n)", 4)
    p.evaluate("document.querySelector('details.finer').open=true")
    p.select_option("#walkLevel", "5")
    out_of_date(t, p, "green walkways")
    p.select_option("#walkLevel", "1")
    current(t, p, "green walkways back")
    p.select_option("#aisle", index=p.evaluate("document.querySelector('#aisle').selectedIndex") + 1)
    out_of_date(t, p, "minimum walkway")
    undo(p)
    current(t, p, "walkway width undone")
    p.click("#diag")
    out_of_date(t, p, "diagonal walking")
    p.click("#diag")
    current(t, p, "diagonal walking back")
    p.select_option("#walkLevel", "3")
    out_of_date(t, p, "walkway rule")
    p.select_option("#walkLevel", "1")
    current(t, p, "walkway rule back")
    p.evaluate("n=>toStep(n)", 5)
    p.evaluate("()=>document.querySelectorAll('aside.left details').forEach(d=>d.open=true)")
    p.select_option("#goal", "space")
    out_of_date(t, p, "goal")
    p.select_option("#goal", "auto")
    current(t, p, "goal back")
    p.select_option("#moveWeight", "20")
    out_of_date(t, p, "move preference")
    p.select_option("#moveWeight", "0")
    current(t, p, "move preference back")
    p.click("#includeStaged")
    out_of_date(t, p, "leaving out put-aside objects")
    p.click("#includeStaged")
    current(t, p, "put-aside objects back in")


@check
def stale_every_kind_of_change(t):
    p = example(t)
    search(p)
    p.evaluate("exitPreview()")
    bench = "state.types.find(t=>t.name==='Workbench')"
    for what, code in (
        ("a shape", f"{bench}.cells.push([4,0])"),
        ("an operator space", f"{bench}.access.pop()"),
        ("a quantity", f"const t={bench};t.qty++;syncInstances(t)"),
        ("turning allowed", f"{bench}.rotate=false"),
        ("an area rule", f"{bench}.zoneId=state.zones[0].id"),
        ("must stay inside", "const t=state.types.find(t=>t.name==='Parts washer');t.zoneStrict=false"),
        ("in a wall", f"{bench}.placement='wall'"),
        ("a building part", f"{bench}.layer='building'"),
        ("a way through", f"{bench}.passage=true"),
        ("a job's steps", "state.jobs[1].steps.pop()"),
        ("a job's return trip", "state.jobs[0].loop=true"),
        ("a placement rule", "state.rules[0].dist=9"),
        ("a named area", "state.zones.push({id:'z9',name:'Bay',color:'#000000'})"),
        ("a removed object", "state.instances.pop()"),
    ):
        p.evaluate("code=>{pushUndo();eval(code);refreshAll();}", code)
        out_of_date(t, p, what)
        p.evaluate("undo()")
        current(t, p, what + " undone")
    p.evaluate("()=>{pushUndo();const g=state.grid;g.zones[5*g.cols+5]=2;afterPaint();}")
    out_of_date(t, p, "painting a named area")
    p.evaluate("undo()")
    current(t, p, "area paint undone")
    for what, code in (("a job's name", "state.jobs[0].name='Other'"), ("an object's label", "state.instances[1].label='Mine'"),
                       ("a saved layout", "saveSnapshot('x',true)"), ("an area's colour", "state.zones[0].color='#123456'")):
        p.evaluate("code=>{eval(code);refreshAll();}", code)
        current(t, p, what + " changes nothing")
    ms = p.evaluate("""()=>{state.grid=makeRectArea(108,108,0.5,1,true);const t0=performance.now();for(let i=0;i<20;i++)searchStamp();return (performance.now()-t0)/20;}""")
    t.ok(ms < 20, f"stamp on a {p.evaluate('state.grid.cols')} square floor takes {ms:.1f} ms")


@check
def stale_search_again_and_during_a_search(t):
    p = example(t)
    search(p)
    p.evaluate("()=>{exitPreview();pushUndo();state.jobs[0].freq=30;refreshAll();}")
    p.click("#searchAgain")
    p.wait_for_function("ui.results&&!ui.worker&&!ui.results.stale", timeout=60000)
    settle(p)
    current(t, p, "after Search again")
    p.evaluate("()=>{exitPreview();startOptimise();state.jobs[0].freq=2;refreshAll();}")
    p.wait_for_function("!ui.worker", timeout=60000)
    settle(p)
    out_of_date(t, p, "a change made while searching")
    t.ok(p.evaluate("!ui.preview"), "and no option is opened")


@check
def stale_not_after_applying(t):
    p = example(t)
    search(p)
    p.click("#pvApply")
    settle(p, 300)
    current(t, p, "after applying option 1")
    second = p.evaluate(MAPS)[1]
    p.click("#results [data-pv='1']")
    t.ok("option 2" in p.inner_text("#previewText"), "option 2 can be looked at")
    p.click("#pvApply")
    settle(p, 300)
    got = p.evaluate("Object.fromEntries(state.instances.map(i=>[i.id,{x:i.x,y:i.y,r:i.r}]))")
    t.same(got, second, "and applied")
    undo(p)
    current(t, p, "after undoing")


@check
def results_open_space_never_shrinks(t):
    """Maximise open space used to offer less than there already was: the search never looked at the largest clear area."""
    p = example(t, kind="yard")
    p.evaluate(INLINE)
    p.select_option("#goal", "space")
    for seed in (1, 2, 3):
        search(p, seed)
        now, best = p.evaluate("[ui.results.baseline.clear,ui.results.list[0].space.largest.area]")
        t.ok(best >= now, f"seed {seed}: {best} squares clear, {now} before")
    t.ok(all("walking" in c for c in p.evaluate("resultCards(ui.results).cards.map(c=>c.lines.join())")), "each card says what happens to walking too")


@check
def results_compare_on_the_same_floor(t):
    """Where vehicles go is kept clear in the search, so it does not count as open space before it either."""
    p = example(t, kind="yard")
    p.evaluate(INLINE)
    p.evaluate("()=>{const g=state.grid;trafficEdit().routes.push({id:'r',name:'Way through',vehicle:'forklift',width:6,twoWay:false,pts:[[0,g.rows/2],[g.cols,g.rows/2]]});refreshAll();}")
    p.select_option("#goal", "space")
    search(p, 4)
    got = p.evaluate("()=>ui.results.list.map((r,k)=>[r.space.largest.area,openSpace(resultMap(k)).largest.area])")
    t.ok(got and all(a == b for a, b in got), f"the search and the page measure an option alike: {got}")
    # one pinned on the route stays put, and must count as being there both before and after
    on = p.evaluate("()=>{const s=openSpace(),all=core.evaluate(buildP()).space;return [ui.results.baseline.clear===s.largest.area,s.largest.area<all.largest.area,core.evaluate(buildP()).invalid.length];}")
    t.same(on, [True, True, 0], "before the search: everything on the floor, routes not counted as open")


@check
def results_walk_round_exclusion_zones(t):
    """The quick estimate charged the whole depth of a zone, though people walk round. The yard's best was rarely found."""
    p = example(t, kind="yard")
    p.evaluate("state.settings.gaps=false")   # this is about the estimate; walking room makes the searches vary more
    p.evaluate(INLINE)
    p.select_option("#goal", "walk")
    found = []
    for seed in (1, 2, 3):
        search(p, seed)
        found.append(p.evaluate("ui.results.list[0].cost*state.grid.cellSize"))
    t.ok(max(found) - min(found) < 5, f"three searches agree: {[round(x, 1) for x in found]} m")


@check
def results_balanced_keeps_things_in_their_areas(t):
    """More open space is not bought by moving things out of the areas they belong in."""
    p = example(t, kind="workshop")
    p.evaluate(INLINE)
    p.select_option("#goal", "balanced")
    for seed in (1, 2, 3):
        search(p, seed)
        t.same(p.evaluate("ui.results.list[0].outside"), 0, f"seed {seed}: nothing outside its area")
