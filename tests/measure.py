"""Checks for measuring a distance, moving only a few things, and saying which problem it is.

Gaps and best single moves are worked out here (or the long way in the page) and compared with what the planner says.
"""
from common import HELD_SEARCHES, HOLD_SEARCHES, LET_SEARCHES_GO
from search import PUT, SETUP
from projects import screen_at
from using import settle

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


def build(t, boxes, put, L=8, W=6, cs=.5, **kw):
    """A walled floor. `put` holds [name, across, down] in squares from the inside top left corner."""
    p = t.page(**kw)
    p.evaluate(SETUP, {"L": L, "W": W, "cs": cs, "boxes": boxes})
    for spot in put:
        p.evaluate(PUT, spot + [False, 0][len(spot) - 3:])
    p.evaluate("()=>{openSide(3);setMode('arrange');}")
    settle(p)
    return p


def at(p, x, y):
    """The screen point in the middle of inside square x,y."""
    return screen_at(p, x + 2, y + 2)


def ids(p, name):
    return p.evaluate("n=>state.instances.filter(i=>typeOf(i).name===n).map(i=>i.id)", name)


def words(p):
    return p.inner_text("#mSay").strip()


def metres(v):
    return f"{round(v, 3):g}"


def apart(a, b):
    """Clear gap in squares between two rectangles [x, y, w, d], worked out from their edges."""
    dx = max(0, b[0] - (a[0] + a[2]), a[0] - (b[0] + b[2]))
    dy = max(0, b[1] - (a[1] + a[3]), a[1] - (b[1] + b[3]))
    return (dx * dx + dy * dy) ** .5


def floored(v):
    return int(v * 100 + 1e-6) / 100


@check
def measure_gaps_at_every_square_size(t):
    for cs in (1, .5, .25, .1):
        cage, charger, bench = [1, 1, 2, 2], [9, 2, 3, 2], [8, 9, 2, 1]
        boxes = [["Cage", 2, 2, 1], ["Charger", 3, 2, 1], ["Bench", 2, 1, 1], ["Post", 1, 1, 1]]
        p = build(t, boxes, [["Cage", 1, 1], ["Charger", 9, 2], ["Bench", 8, 9], ["Post", 4, 1]], L=14 * cs, W=12 * cs, cs=cs)
        p.click("#strip [data-tool3=measure]")
        for (a, an), (b, bn) in (((cage, "Cage"), (charger, "Charger")), ((cage, "Cage"), (bench, "Bench"))):
            p.mouse.click(*at(p, a[0], a[1]))
            p.mouse.click(*at(p, b[0], b[1]))
            want = f"{an} to {bn}: {metres(floored(apart(a, b) * cs))} m apart"
            t.same(words(p), want, f"{cs} m squares, click and click")
            p.keyboard.press("Escape")
        # drag from the object to the left wall: one square of floor between them
        p.mouse.move(*at(p, 1, 1))
        p.mouse.down()
        p.mouse.move(*screen_at(p, 1, 3), steps=6)
        p.mouse.up()
        t.same(words(p), f"Cage to the wall: {metres(cs)} m apart", f"{cs} m squares, dragged to a wall")
        p.keyboard.press("Escape")
        # two points on empty floor, snapped to half squares
        p.mouse.click(*at(p, 4, 5))
        p.mouse.click(*at(p, 7, 9))
        t.same(words(p), f"Between the two points: {metres(floored(5 * cs))} m", f"{cs} m squares, point to point")
        p.keyboard.press("Escape")
        # the sheet's gaps and the tool agree: every gap the sheet finds between two objects is what the tool says
        pairs = p.evaluate("""()=>{const items=itemsFor(null,false),out=[];
          for(const g of findGaps(items)){const at=(n,line)=>g.across?[n,line]:[line,n];
            const who=n=>{const [x,y]=at(n,g.lines[0]);return items.find(o=>o.ro.set.has((x-o.x)+','+(y-o.y)));};
            const a=who(g.from-1),b=who(g.from+g.n);if(a&&b)out.push([g.m,measured({id:a.it.id},{id:b.it.id}).m]);}
          return out;}""")
        t.ok(pairs and all(abs(a - b) < .011 for a, b in pairs), f"{cs} m squares: the sheet and the tool agree {pairs}")


@check
def measure_keyboard_clear_and_leave(t):
    p = build(t, [["Cage", 2, 2, 1], ["Charger", 2, 2, 1]], [["Cage", 0, 0], ["Charger", 6, 0]])
    cage, charger = ids(p, "Cage")[0], ids(p, "Charger")[0]
    p.mouse.click(*at(p, 0, 0))
    p.focus("#selTools [data-a=measure]")
    p.keyboard.press("Enter")
    t.same([p.evaluate("ui.mode"), p.evaluate("document.activeElement.id"), p.input_value("#mFrom")], ["measure", "mTo", cage], "Distance to… starts from the selected object")
    p.keyboard.press("C")
    p.keyboard.press("h")
    p.keyboard.press("a")
    p.keyboard.press("r")
    if p.input_value("#mTo") != charger:
        p.select_option("#mTo", charger)
    t.same(words(p), "Cage to Charger: 2 m apart", "chosen from the list")
    # it follows the object
    p.evaluate("id=>{pushUndo();instById(id).x+=2;refreshAll();}", charger)
    t.same(words(p), "Cage to Charger: 3 m apart", "updates when the object moves")
    p.click("#btnUndo")
    t.same(words(p), "Cage to Charger: 2 m apart", "and after Undo")
    p.focus("#mTo")
    p.keyboard.press("Escape")
    t.same([p.evaluate("ui.mode"), words(p)], ["measure", "Click two points, or drag from one to the other."], "Esc clears first")
    p.keyboard.press("Escape")
    t.same([p.evaluate("ui.mode"), p.evaluate("ui.measure")], ["arrange", None], "then leaves")


@check
def measure_touch(t):
    p = build(t, [["Cage", 2, 2, 1], ["Charger", 2, 2, 1]], [["Cage", 0, 0], ["Charger", 8, 0]], width=390, height=780, has_touch=True, is_mobile=True)
    p.tap("#strip [data-tool3=measure]")
    p.locator("#canvasWrap").scroll_into_view_if_needed()
    p.touchscreen.tap(*at(p, 0, 0))
    p.touchscreen.tap(*at(p, 9, 1))
    t.same(words(p), "Cage to Charger: 3 m apart", "two taps")
    over = p.evaluate("()=>document.documentElement.scrollWidth-innerWidth")
    t.ok(over <= 0, f"nothing sideways on a phone ({over})")


@check
def measure_real_size_and_keep_apart(t):
    p = build(t, [["Cage", 2, 2, 1], ["Charger", 2, 2, 1]], [["Cage", 0, 0], ["Charger", 6, 0]])
    p.evaluate("()=>{state.types[0].size={w:.8,d:.8};refreshAll();}")
    p.click("#strip [data-tool3=measure]")
    p.mouse.click(*at(p, 0, 0))
    p.mouse.click(*at(p, 6, 0))
    t.same(words(p), "Cage to Charger: 2.1 m apart", "a thing smaller than its squares, from its own edge")
    p.click("#selTools [data-a=keep]")
    p.fill("#dlgInput", "3")
    p.click("#dlgOk")
    settle(p)
    t.same(p.evaluate("state.rules.map(r=>[r.kind,r.dist])"), [["apart", 3]], "an ordinary 'at least' rule")
    t.same(p.inner_text("#warnBtn").strip(), "1 to look at", "counted while it is broken")
    p.click("#warnBtn")
    t.ok("Cage and Charger are 2.1 m apart. Keep at least 3 m apart." in p.inner_text("#reviewList"), "the check list says so")
    p.click("#reviewModal .mh [data-close]")
    t.same(p.evaluate("deserialize(JSON.parse(JSON.stringify(serialize()))).rules.map(r=>r.keep)"), [True], "kept in the project file")
    p.evaluate("id=>{instById(id).x+=4;refreshAll();}", ids(p, "Charger")[0])
    settle(p)
    t.same(p.inner_text("#warnBtn").strip(), "Everything fits", "and not once they are apart")


@check
def measure_gaps_while_dragging(t):
    p = build(t, [["Bench", 2, 2, 1], ["Rack", 2, 2, 1]], [["Bench", 0, 0], ["Rack", 8, 3]])
    p.mouse.move(*at(p, 0, 0))
    p.mouse.down()
    p.mouse.move(*at(p, 4, 3), steps=8)
    settle(p)
    got = sorted((q["across"], q["way"], q["m"]) for q in p.evaluate("ui.dragGaps"))
    # inside is 16 x 12 squares of 0.5 m. Bench at 4,3; rack at 8,3
    want = {(True, -1): 4 * .5, (True, 1): (8 - 6) * .5, (False, -1): 3 * .5}
    t.same({(a, w): m for a, w, m in got}, want, "gap on each side, nothing shown for 3 m or more")
    p.mouse.up()
    t.same(p.evaluate("ui.dragGaps.length"), 0, "gone when let go")
    p.click("footer .menu > button")
    p.click("#optGaps")
    p.keyboard.press("Escape")
    p.mouse.move(*at(p, 4, 3))
    p.mouse.down()
    p.mouse.move(*at(p, 4, 5), steps=4)
    t.same(p.evaluate("ui.dragGaps.length"), 0, "the View switch turns them off")
    p.mouse.up()


# ---------- which problem it is ----------
@check
def problem_named_and_pointed_to(t):
    p = build(t, [["Skip", 2, 2, 1]], [["Skip", 3, 3]])
    cell = "([x,y,v])=>{state.grid.cells[(y+2)*state.grid.cols+x+2]=v;refreshAll();}"
    for v, say in ((2, "Skip overlaps a wall. Move it clear of the wall."),
                   (3, "Skip stands on the painted keep-clear area. Move it off the hatched squares."),
                   (4, "Skip stands on a green walkway. Move it off the walkway."),
                   (0, "Skip is partly outside the floor. Move it back inside.")):
        p.evaluate(cell, [3, 3, v])
        t.same(p.evaluate("errorsOf(checkLayout()).filter(i=>i.code==='floor').map(i=>i.text)"), [say], f"floor paint {v}")
    p.evaluate(cell, [4, 3, 3])
    t.same(p.evaluate("errorsOf(checkLayout()).filter(i=>i.code==='floor').map(i=>i.text)"),
           ["Skip stands on the painted keep-clear area and is partly outside the floor. Move it onto open floor."], "two at once, both said")
    p.click("#warnBtn")
    p.click("#reviewList .d-where >> nth=0")
    t.same(sorted(p.evaluate("ui.pointed")), [[5, 5], [6, 5]], "clicking the message points at the squares")
    p.mouse.click(*at(p, 10, 8))
    t.same(p.evaluate("ui.pointed"), None, "until the floor is clicked")


@check
def problem_paint_over_walkway_and_area(t):
    p = build(t, [["Skip", 2, 2, 1]], [])
    p.evaluate("""()=>{const g=state.grid;for(let x=2;x<14;x++)g.cells[6*g.cols+x]=4;state.zones=[{id:'z',name:'Wash bay',color:'#22c55e'},{id:'y',name:'Stores',color:'#a855f7'}];
      for(let x=2;x<6;x++)g.zones[9*g.cols+x]=1;refreshAll();goStep(1);usePaint('cells',3);ui.paintShape='brush';ui.brush=1;}""")

    def stroke(a, b):
        p.mouse.move(*at(p, *a))
        p.mouse.down()
        p.mouse.move(*at(p, *b), steps=8)
        p.mouse.up()
        settle(p)
        return p.inner_text("#toast") if p.evaluate("document.querySelector('#toast').classList.contains('show')") else ""

    t.same(stroke((0, 4), (11, 4)), "This covered 3 m² of green walkway. Undo brings it back.", "walls of paint across the walkway")
    p.evaluate("()=>{document.querySelector('#toast').classList.remove('show');usePaint('zone',2);}")
    t.same(stroke((0, 7), (3, 7)), "This covered 1 m² of the area ‘Wash bay’. Undo brings it back.", "one area painted over another")


@check
def delete_means_delete(t):
    p = build(t, [["Skip", 2, 2, 3]], [["Skip", 0, 0], ["Skip", 4, 0], ["Skip", 8, 0]])
    n = "state.instances.length"
    p.mouse.click(*at(p, 0, 0))
    p.keyboard.press("b")
    t.same([p.evaluate(n), p.evaluate("state.instances.filter(i=>!i.placed).length")], [3, 1], "B puts aside")
    p.mouse.click(*at(p, 4, 0))
    p.keyboard.press("Delete")
    t.same(p.evaluate(n), 2, "the Delete key removes")
    settle(p)
    said = p.inner_text("#toast")
    t.ok(said.startswith("Deleted Skip") and "Undo brings it back." in said, f"and says so: {said!r}")
    p.click("#toast button")
    t.same(p.evaluate(n), 3, "Undo in the message brings it back")
    # something a job uses: asked first
    p.evaluate("""()=>{const ids=state.instances.map(i=>'@'+i.id);state.jobs=[{id:'j1',name:'One',color:'#e11d48',freq:1,loop:false,visible:true,steps:[ids[1],ids[2]]},
      {id:'j2',name:'Two',color:'#2563eb',freq:1,loop:false,visible:true,steps:[ids[2],ids[1]]}];refreshAll();setMode('arrange');}""")
    p.mouse.click(*at(p, 4, 0))
    p.click("#nearBar [data-a=delete]")
    t.ok("2 jobs stop there." in p.inner_text("#dlgModal"), "says which jobs lose it")
    p.click("#dlgCancel")
    t.same(p.evaluate(n), 3, "Cancel keeps it")
    p.click("#nearBar [data-a=delete]")
    p.click("#dlgOk")
    t.same(p.evaluate(n), 2, "and goes when confirmed")


@check
def small_drag_then_arrow_keys(t):
    p = build(t, [["Skip", 2, 2, 1]], [["Skip", 5, 5]])
    where = "[state.instances[0].x,state.instances[0].y]"
    was = p.evaluate(where)
    x, y = at(p, 5, 5)
    px = p.evaluate("ui.px")
    p.mouse.move(x, y)
    p.mouse.down()
    p.mouse.move(x + px * .4, y, steps=4)
    p.mouse.up()
    t.same(p.evaluate(where), was, "less than half a square moves nothing")
    p.keyboard.press("ArrowRight")
    t.same(p.evaluate(where), [was[0] + 1, was[1]], "arrow keys as before")


# ---------- moving only a few things ----------
# every legal single move, measured the long way with the planner's own figures
BEST_ONE = """()=>{const P0=buildP(),out={best:Infinity};const jobsum=ev=>ev.wtotal;
  const base=core.evaluate(buildP());out.now=base.total;
  for(const it of state.instances){if(!it.placed||it.pinned)continue;const old=[it.x,it.y,it.r];
    for(let r=0;r<getRots(typeOf(it)).length;r++)for(let y=0;y<state.grid.rows;y++)for(let x=0;x<state.grid.cols;x++){
      if(!canPlace(it.id,x,y,r))continue;Object.assign(it,{x,y,r});
      if(!errorsOf(checkLayout()).length){const ev=core.evaluate(buildP());if(!ev.blocked&&!ev.unreachable.length&&ev.total<out.best)out.best=ev.total;}
      [it.x,it.y,it.r]=old;}}
  return out;}"""
BOXES = [["Door", 1, 1, 1], ["Bench", 3, 2, 1], ["Saw", 2, 2, 1], ["Rack", 4, 1, 1], ["Bin", 1, 1, 1]]
SPOTS = [["Door", 0, 9], ["Bench", 9, 0], ["Saw", 9, 7], ["Rack", 0, 0], ["Bin", 4, 4]]
JOB = """()=>{const id=n=>state.types.find(t=>t.name===n).id;state.instances.find(i=>typeOf(i).name==='Door').pinned=true;
  state.jobs=[{id:'j',name:'Cut',color:'#e11d48',freq:8,loop:true,visible:true,steps:['Door','Rack','Saw','Bench'].map(id)}];state.settings.walkwayLevel=0;refreshAll();ui.askedBefore=true;openSide(5);}"""


def few(p, limit):
    p.select_option("#mayMove", str(limit))
    p.evaluate("ui.results=null")
    p.click("#btnOptimise")
    p.wait_for_function("ui.results&&!ui.worker", timeout=30000)
    settle(p)
    return p.evaluate("""()=>ui.results.list.map((r,k)=>{const m=resultMap(k);return {cost:r.cost,moved:fewChanges(m).moved.length,errors:errorsOf(checkLayout(m)).length,words:fewWords(m),wrong:r.wrong};})""")


@check
def few_one_move_matches_trying_them_all(t):
    for spots in (SPOTS, [["Door", 0, 9], ["Bench", 0, 3], ["Saw", 9, 0], ["Rack", 6, 9], ["Bin", 1, 1]]):
        p = build(t, BOXES, spots, L=6, W=5)
        p.evaluate(JOB)
        best = p.evaluate(BEST_ONE)
        got = few(p, 1)
        t.ok(got and got[0]["moved"] == 1 and got[0]["errors"] == 0, f"one thing moves, with nothing to fix {got[:1]}")
        t.ok(got and got[0]["cost"] <= best["best"] * 1.01 + 1e-6, f"as good as the best single move: {got and got[0]['cost']:.1f} against {best['best']:.1f}, from {best['now']:.1f}")


@check
def few_limits_words_and_marks(t):
    p = build(t, BOXES, SPOTS, L=6, W=5)
    p.evaluate(JOB)
    before = p.evaluate("state.instances.map(i=>[i.x,i.y,i.r])")
    last = None
    for limit in (1, 2, 3, 5):
        got = few(p, limit)
        t.ok(got and all(0 < g["moved"] <= limit and not g["errors"] for g in got), f"at most {limit}: {[g['moved'] for g in got]}")
        t.ok(got and all(g["words"].startswith("Moves ") for g in got), "every option says what moves")
        if last is not None:
            t.ok(got[0]["cost"] <= last * 1.02, f"a higher limit is no worse: {got[0]['cost']:.1f} after {last:.1f}")
        last = got[0]["cost"]
    t.same(p.evaluate("state.instances.map(i=>[i.x,i.y,i.r])"), before, "searching moves nothing")
    t.ok("Moves " in p.inner_text("#results"), "shown on the cards")
    a = p.evaluate("()=>{render();return cv.toDataURL();}")
    b = p.evaluate("()=>{const f=ui.results.few;delete ui.results.few;render();const s=cv.toDataURL();ui.results.few=f;render();return s;}")
    t.ok(a != b, "where things were is marked on the drawing")
    p.click("#pvApply")
    settle(p, 300)
    t.ok(p.is_visible("#staleNote"), "applying one puts the other options out of date")
    # applying the best and searching again finds nothing more for one thing, or something real
    few(p, 1)
    text = p.inner_text("#results")
    t.ok("Nothing better found by moving 1 thing." in text or "Moves " in text, "says which")
    t.ok("No layout found" not in text, "never 'No layout found'")


@check
def few_nothing_better_fixes_and_cancel(t):
    p = build(t, [["Bench", 2, 2, 1]], [["Bench", 0, 0]], L=4, W=3)
    p.evaluate("()=>{ui.askedBefore=true;openSide(5);}")
    few(p, 1)
    t.ok("Nothing better found by moving 1 thing." in p.inner_text("#results"), "a tidy floor: nothing to move")
    # two things on top of each other: one move is enough, and is preferred
    p = build(t, BOXES, [["Door", 0, 9], ["Bench", 3, 3], ["Saw", 4, 3], ["Rack", 0, 0], ["Bin", 8, 8]], L=6, W=5)
    p.evaluate(JOB)
    got = few(p, 1)
    t.ok(got and got[0]["errors"] == 0 and got[0]["wrong"] == 0, f"fixes the overlap {got[:1]}")
    # two separate overlaps cannot both be fixed by one move
    p = build(t, BOXES, [["Door", 0, 9], ["Bench", 1, 1], ["Saw", 2, 1], ["Rack", 7, 6], ["Bin", 8, 6]], L=6, W=5)
    p.evaluate(JOB)
    got = few(p, 1)
    t.ok("try a higher limit" in p.inner_text("#results").lower(), "says the limit is too low")
    got = few(p, 2)
    t.ok(got and got[0]["errors"] == 0, "two moves fix both")
    p.evaluate("()=>{ui.results=null;renderResults();exitPreview();}")
    p.select_option("#mayMove", "5")
    p.evaluate(HOLD_SEARCHES, "m=>true")   # or it may end before Cancel is clicked
    p.click("#btnOptimise")
    p.wait_for_function("heldSearches.length>0")
    p.click("#btnCancelOpt")
    t.same(p.evaluate(HELD_SEARCHES)[1], 0, "Cancel stops the search that was running")
    p.evaluate(LET_SEARCHES_GO)
    settle(p, 400)
    t.same(p.evaluate("[!!ui.worker,ui.results]"), [False, None], "Cancel stops it")


@check
def few_examples_in_time_with_waiting(t):
    """The three examples: the worker answers in about five seconds and keeps to the limit."""
    p = t.page()
    for kind in ("workshop", "yard", "storage"):
        p.evaluate("async k=>{reseed(7);await loadExample(k);openSide(5);}", kind)
        settle(p, 300)
        got = few(p, 3)
        secs = float(p.evaluate("ui.results.secs"))
        t.ok(secs < 7, f"{kind}: {secs}s")
        t.ok(got and all(g["moved"] <= 3 and not g["errors"] for g in got), f"{kind}: {got[:1]}")
        p.evaluate("exitPreview()")
    p.evaluate("()=>{const i=state.instances.find(i=>i.placed&&!i.pinned&&typeOf(i).placement!=='wall');pick([i.id]);removeSelected();}")
    got = few(p, 1)
    t.ok(got and "puts out" in got[0]["words"] and got[0]["moved"] <= 1, f"putting out a waiting object does not count: {got[:1]}")


@check
def measure_a_saved_layout_on_its_own_floor(t):
    """Looking at a saved layout: distances are those of its objects where they stood, not today's."""
    p = t.page()
    p.evaluate("async()=>{await loadExample('workshop');saveSnapshot('Then',true);refreshAll();}")
    two = "()=>state.instances.filter(i=>i.placed&&typeOf(i).placement!=='wall').slice(0,2).map(i=>i.id)"
    a, b = p.evaluate(two)
    gap = "([a,b])=>measured({id:a},{id:b}).words"
    was = p.evaluate(gap, [a, b])
    p.evaluate("([a])=>{const id=state.snapshots[state.snapshots.length-1].id;state.types.push(libType(LIBRARY[0],1,1,1,'New'));state.instances=state.instances.filter(i=>i.id!==a);refreshAll();previewSnapshot(id);}", [a])
    p.evaluate("setMode('measure')")
    if not p.is_visible("#mFrom"):
        t.ok(not p.evaluate("!!(ui.measure&&ui.measure.a)"), "no measuring bar while looking, and nothing half done")
    else:
        p.select_option("#mFrom", a)
        p.select_option("#mTo", b)
        t.same(p.inner_text("#mSay"), was, "the distance it was, though one of them has since been deleted")
        t.same(p.locator("#toolbar [data-a=keep]").count(), 0, "no rule is offered from a layout that is only looked at")
    before = p.evaluate("JSON.stringify({...serialize(true),savedAt:0})")
    box = p.locator("#grid").bounding_box()
    for f in (.3, .6):
        p.mouse.click(box["x"] + box["width"] * f, box["y"] + box["height"] * f)
    t.same(p.evaluate("JSON.stringify({...serialize(true),savedAt:0})"), before, "clicking on it changes nothing")
