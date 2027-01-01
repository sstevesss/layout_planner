"""Handling bays by their numbers: gaps while one is dragged, the gap to a copy, a typed size, and what hangs over the line."""
import os

from angles import floor, metres, pull, settle
from common import more

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


# a bay at x, y of w by h metres, on 0.5 m squares, at an angle. Its card stays open
BAY = "([n,x,y,w,h,turn])=>{const q=tidyBox({x:x*2,y:y*2,w:w*2,h:h*2,turn:turn||0});addBay(boxSquares(q),n,[],null,q);return state.zones[state.zones.length-1].id;}"
OPEN = "k=>openBayCard(state.zones[k].id,true,false)"
BOX = "k=>{const b=bayShape(state.zones[k].id);return [b.x,b.y,b.w,b.h].map(v=>Math.round(v/2*1000)/1000)}"
MID = "k=>middleOf(state.instances[k]).map(v=>Math.round(v*1000)/1000)"
GAPS = "()=>Object.fromEntries(bay.gaps.map(q=>[q.side,[q.what,Math.round(q.m*100)/100]]))"
STEPS = "undoStack.length"
TOAST = "$('#toast').textContent"


def shot(p, name):
    """With SHOTS=a folder set, pictures to look at, at both of the usual sizes"""
    if not os.environ.get("SHOTS"):
        return
    for w, h in ((1366, 768), (1280, 720)):
        p.set_viewport_size({"width": w, "height": h})
        p.wait_for_timeout(200)
        p.evaluate("()=>{placeBayCard();render();}")
        p.screenshot(path=os.path.join(os.environ["SHOTS"], f"{name}_{w}.png"))
    p.set_viewport_size({"width": 1366, "height": 768})
    p.wait_for_timeout(200)


def typed(p, box, value, key="Enter"):
    p.fill(f"#bayCard [data-n={box}]", str(value))
    if key:
        p.keyboard.press(key)
        settle(p, 80)


@check
def bay_handling_gaps_while_dragged(t):
    p = floor(t, 24, 14)
    p.evaluate("()=>{mk('bin',6,10.5,0,{w:1,d:1});mk('bin',5,5,0,{w:1,d:1});refreshAll();}")
    p.evaluate(BAY, ["Bay 1", 11, 3, 4, 4, 0])
    p.evaluate(BAY, ["Bay 2", 4, 3, 4, 4, 0])
    pull(p, metres(p, 7, 4), metres(p, 8, 5), keep=True)
    t.same(p.evaluate("[bay.to.x/2,bay.to.y/2]"), [5, 4], "on its way, a metre across and down, on the grid as ever")
    got = p.evaluate(GAPS)
    t.same([got.get("right"), (got.get("bottom") or [0, 0])[1], "wall" in got.get("bottom", [])], [["Bay 1", 2], 2, False], f"the bay on the right and the bin below: {got}")
    t.ok("left" not in got and "top" not in got, f"nothing within 3 m on the others, and what goes with it is no gap: {got}")
    if os.environ.get("SHOTS"):
        p.screenshot(path=os.path.join(os.environ["SHOTS"], "drag_1366.png"))
        p.set_viewport_size({"width": 1280, "height": 720}); p.wait_for_timeout(200)
        p.screenshot(path=os.path.join(os.environ["SHOTS"], "drag_1280.png"))
        p.set_viewport_size({"width": 1366, "height": 768}); p.wait_for_timeout(200)
    t.same(p.evaluate("getComputedStyle(bay.el).opacity"), "0", "its card is out of the way meanwhile")
    p.evaluate("()=>{ui.showDragGaps=false;render();}")
    t.same(p.evaluate("bay.gaps.length"), 0, "the View switch for gaps goes for a bay too")
    p.evaluate("()=>{ui.showDragGaps=true;render();}")
    p.mouse.up(); settle(p, 80)
    t.same([p.evaluate(BOX, 1), p.evaluate("bay.grip")], [[5, 4, 4, 4], None], "let go there, and the gaps are done with")
    t.same(p.evaluate("getComputedStyle(bay.el).opacity"), "1", "and the card is back")
    # a side pulled: the bin in it, and the gap that is left
    pull(p, metres(p, 9, 6), metres(p, 10, 6), keep=True)
    got = p.evaluate(GAPS)
    t.same(got.get("right"), ["Bay 1", 1], f"pulled wider, 1 m is left: {got}")
    p.mouse.up(); settle(p, 80)
    t.same(p.errors, [], "no errors")


@check
def bay_handling_gaps_at_an_angle_and_walls(t):
    p = floor(t, 24, 16)
    # a wall line up the page at x = 3, 0.2 thick: its face is at 3.1
    p.evaluate("()=>{state.grid.lines=[{id:'w',a:[3,1],b:[3,15],t:.2}];layWalls();refreshAll();}")
    a = p.evaluate(BAY, ["Bay 1", 4.35, 4.25, 4, 4, 0])
    got = p.evaluate("id=>gapsRoundBay(bayShape(id),id).map(q=>[q.side,q.what,q.m])", a)
    t.ok(["left", "wall", 1.25] in got, f"to the wall's face, off the grid: {got}")
    # two bays turned 30 degrees, the second 1.5 m off along the first one's own side
    p.evaluate("()=>{state.zones=[];state.grid.zones.fill(0);refreshAll();}")
    p.evaluate("""()=>{const a=tidyBox({x:16,y:12,w:8,h:8,turn:30}),[dx,dy]=turnPoint([11,0],[0,0],30),b=tidyBox({...a,x:a.x+dx,y:a.y+dy});
      addBay(boxSquares(a),'A',[],null,a);addBay(boxSquares(b),'B',[],null,b);}""")
    got = p.evaluate("()=>gapsRoundBay(bayShape(state.zones[0].id),state.zones[0].id).filter(q=>q.what==='B').map(q=>[q.side,Math.round(q.m*1000)/1000,Math.round(Math.hypot(q.b[0]-q.a[0],q.b[1]-q.a[1])/2*1000)/1000])")
    t.same(got, [["right", 1.5, 1.5]], "straight out from its own side")
    t.same(p.errors, [], "no errors")


@check
def bay_handling_gap_to_a_copy(t):
    p = floor(t, 30, 14)
    p.evaluate("()=>{mk('bin',3,5,0,{w:1,d:1});refreshAll();}")
    p.evaluate(BAY, ["Bay 1", 2, 4, 4, 4, 0])
    t.ok(not p.is_visible("#bayCard .baygap"), "no gap to type on a bay that is no copy")
    p.click("#bayCard [data-y=more]"); settle(p, 80)
    t.same([p.inner_text("#bayCard .baygap b"), p.input_value("#bayCard [data-n=gap]")], ["Bay 1", "0"], "a copy says how far it is from the first")
    n = p.evaluate(STEPS)
    typed(p, "gap", "1,2")
    t.same([p.evaluate(BOX, 1), p.evaluate(MID, 1), p.evaluate(STEPS) - n], [[7.2, 4, 4, 4], [8.2, 5], 1], "1.2 m off, with what is in it, in one step")
    t.same([p.evaluate(BOX, 0), p.evaluate(MID, 0)], [[2, 4, 4, 4], [3, 5]], "the first stays")
    shot(p, "copy")
    p.click("#bayCard [data-y=more]"); settle(p, 80)
    t.same([p.evaluate(BOX, 2), p.evaluate(MID, 2), p.input_value("#bayCard [data-n=gap]")], [[12.4, 4, 4, 4], [13.4, 5], "1.2"], "a copy of the copy has the same gap")
    typed(p, "gap", "40")
    t.ok("no room for a gap of 40 m" in p.evaluate(TOAST), "too far is said: " + p.evaluate(TOAST))
    t.same([p.evaluate(BOX, 2), p.input_value("#bayCard [data-n=gap]")], [[12.4, 4, 4, 4], "1.2"], "and nothing moves")
    p.evaluate("()=>{undo();undo();}")
    t.same([p.evaluate("state.zones.length"), p.evaluate(BOX, 1), p.evaluate(MID, 1)], [2, [6, 4, 4, 4], [7, 5]], "Undo takes the gap back by itself")
    # empty copy of a turned bay: the gap is along its own side
    p.evaluate("()=>{state.zones=[];state.instances=[];state.types=[];state.grid.zones.fill(0);refreshAll();}")
    p.evaluate(BAY, ["Bay 1", 8, 5, 4, 4, 30])
    p.evaluate("anotherBay(true)"); settle(p, 80)
    typed(p, "gap", "2")
    gap = p.evaluate("()=>{const [a,b]=state.zones.map(z=>areaOutline(bayShape(z.id)));return Math.round(polyGap(a,b).gap/2*1000)/1000}")
    t.same([gap, p.input_value("#bayCard [data-n=gap]")], [2, "2"], "2 m between two that are turned")
    t.same(p.errors, [], "no errors")


@check
def bay_handling_typed_size(t):
    p = floor(t, 24, 14)
    p.evaluate("()=>{mk('bin',5,5,0,{w:1,d:1});refreshAll();}")
    p.evaluate(BAY, ["Bay 1", 4, 4, 4, 4, 0])
    p.evaluate(BAY, ["Bay 2", 12, 4, 4, 4, 0])
    p.evaluate(OPEN, 0)
    n = p.evaluate(STEPS)
    p.fill("#bayCard [data-n=w]", "5.3"); p.keyboard.press("Tab")
    t.same([p.evaluate(STEPS) - n, p.evaluate("document.activeElement.dataset.n")], [0, "h"], "nothing yet between the two numbers")
    typed(p, "h", "6")
    t.same([p.evaluate(BOX, 0), p.evaluate(STEPS) - n, p.evaluate(MID, 0)], [[4, 4, 5.3, 6], 1, [5, 5]], "both in one step, and what is in it stays")
    typed(p, "w", "9")
    t.ok("can’t be 9 × 6 m: Bay 2 is in the way" in p.evaluate(TOAST), "another bay is named: " + p.evaluate(TOAST))
    t.same([p.evaluate(BOX, 0), p.input_value("#bayCard [data-n=w]")], [[4, 4, 5.3, 6], "5.3"], "and it is as it was")
    typed(p, "w", "8.1")
    t.ok("Bay 2 is in the way" in p.evaluate(TOAST), "by a tenth of a metre too, though no square is shared")
    typed(p, "w", "wide")
    t.ok("Type the size in metres" in p.evaluate(TOAST), "words are no size")
    typed(p, "h", "20")
    t.ok("over the edge" in p.evaluate(TOAST), "nor over the edge: " + p.evaluate(TOAST))
    p.evaluate("()=>{state.grid.lines=[{id:'w',a:[2,11.5],b:[20,11.5],t:.2}];layWalls();refreshAll();}")
    typed(p, "h", "8")
    t.ok("a wall is in the way" in p.evaluate(TOAST), "nor through a wall: " + p.evaluate(TOAST))
    t.same(p.evaluate(STEPS) - n, 1, "none of those is a step")
    # typed, and then a click elsewhere: it is kept
    typed(p, "w", "6", key=None)
    p.mouse.click(*metres(p, 20, 9)); settle(p, 80)
    t.same([p.evaluate(BOX, 0), p.is_visible("#bayCard")], [[4, 4, 6, 6], False], "a click away keeps what was typed")
    p.evaluate("undo()")
    t.same(p.evaluate(BOX, 0), [4, 4, 5.3, 6], "one Undo")
    # typed, and then a button of the card
    p.evaluate(OPEN, 0)
    typed(p, "w", "4", key=None)
    more(p, "[data-y=bare]"); settle(p, 80)
    t.same([p.evaluate(BOX, 0)[2], p.evaluate(BOX, 2)[2]], [4, 4], "the copy has the size just typed")
    # turned: its own left and top corner stays where it is
    p.evaluate("()=>{state.grid.lines=[];layWalls();state.zones=[];state.grid.zones.fill(0);refreshAll();}")
    p.evaluate(BAY, ["Bay 1", 8, 4, 4, 4, 30])
    corner = "()=>areaOutline(bayShape(bay.id))[0].map(v=>Math.round(v*1000)/1000)"
    was = p.evaluate(corner)
    typed(p, "w", "6")
    t.same([p.evaluate(corner), p.evaluate(BOX, 0)[2:]], [was, [6, 4]], "at 30 degrees too")
    t.same(p.errors, [], "no errors")


@check
def bay_handling_over_the_line(t):
    p = floor(t, 24, 14)
    p.evaluate("()=>{mk('bin',7.9,6,0,{w:1,d:1});mk('bin',5,6,0,{w:1,d:1});refreshAll();}")
    p.evaluate(BAY, ["Bay 1", 4, 4, 4, 4, 0])
    p.keyboard.press("Escape"); settle(p, 200)
    t.same(p.evaluate("overBayLine().map(o=>[o.it.id===state.instances[0].id,o.zone.name])"), [[True, "Bay 1"]], "the one over the line, and not the other")
    t.same(p.evaluate("checkLayout().length"), 0, "nothing is wrong with it")
    p.wait_for_function("$('#warns').textContent.includes('hangs over the line of Bay 1')")
    t.ok("Fits, 1 note" in p.inner_text("#warnBtn"), "a note, not something to fix: " + p.inner_text("#warnBtn"))
    p.evaluate("()=>{putAtAngle(state.instances[0],7.5,6,0);refreshAll();}")
    t.same(p.evaluate("overBayLine().length"), 0, "right up to the line is in it")
    p.evaluate("()=>{putAtAngle(state.instances[0],8.3,6,0);refreshAll();}")
    t.same(p.evaluate("overBayLine().length"), 0, "one that is mostly outside is not the bay's")
    t.same(p.errors, [], "no errors")


@check
def bay_handling_row_stays_in(t):
    p = floor(t, 24, 14)
    p.evaluate("()=>{mk('bin',8,6,0,{w:1,d:1});refreshAll();}")
    p.evaluate(BAY, ["Bay 1", 4, 4, 6, 4, 0])
    p.keyboard.press("Escape")
    choose = "()=>{selection=new Set(state.instances.map(i=>i.id));ui.selected=state.instances[0].id;updateSelTools();render();openRow();}"
    p.evaluate(choose)
    t.same(p.input_value("#rowN"), "3", "three with 1 m between is what the bay has room for")
    t.ok("stay inside Bay 1" in p.inner_text("#rowSay"), "it says that the row moves: " + p.inner_text("#rowSay"))
    p.fill("#rowN", "5")
    t.same([p.is_disabled("#rowSave"), "longer than Bay 1" in p.inner_text("#rowSay")], [True, True], "five do not go")
    p.fill("#rowGap", "0.2")
    t.ok(not p.is_disabled("#rowSave"), "closer together they do")
    p.click("#rowSave"); settle(p, 200)
    t.same([p.evaluate("state.instances.length"), p.evaluate("bayThings(state.zones[0].id).length"), p.evaluate("overBayLine().length")], [5, 5, 0], "all five in it, none over the line")
    # changed later to a longer one, in a bay that is turned
    p.evaluate("()=>{state.zones=[];state.instances=[];state.types=[];state.grid.zones.fill(0);refreshAll();}")
    p.evaluate("()=>{mk('bin',11,6,30,{w:1,d:1});refreshAll();}")
    p.evaluate(BAY, ["Bay 1", 7, 4, 6, 4, 30])
    p.keyboard.press("Escape")
    p.evaluate(choose)
    p.fill("#rowGap", "0.3"); p.fill("#rowN", "3")
    t.ok(not p.is_disabled("#rowSave"), "three across a turned bay: " + p.inner_text("#rowSay"))
    p.click("#rowSave"); settle(p, 200)
    t.same([p.evaluate("bayThings(state.zones[0].id).length"), p.evaluate("overBayLine().length")], [3, 0], "in it by its own sides")
    t.same(p.errors, [], "no errors")


@check
def bay_handling_drawn_at_the_size_dragged(t):
    p = floor(t, 24, 14)
    draw = "()=>startBay()"
    p.evaluate(draw)
    pull(p, metres(p, 2, 2), metres(p, 7, 10), keep=True)
    t.same(p.evaluate("ui.band.words"), "5 × 8 m", "from corner to corner, the size is said while it is dragged")
    p.mouse.up(); settle(p, 80)
    t.same([p.evaluate(BOX, 0), p.input_value("#bayCard [data-n=w]"), p.input_value("#bayCard [data-n=h]")], [[2, 2, 5, 8], "5", "8"], "and is the size made")
    p.keyboard.press("Escape")
    p.evaluate(draw)
    pull(p, metres(p, 14.1, 10.1), metres(p, 9.9, 3.9))
    t.same(p.evaluate(BOX, 1), [10, 4, 4, 6], "the other way, and a little off the lines: the nearest ones")
    p.keyboard.press("Escape")
    p.evaluate(draw)
    pull(p, metres(p, 16, 5.1), metres(p, 20, 5.2))
    t.same(p.evaluate(BOX, 2), [16, 5, 4, 0.5], "a flat one is one row of squares")
    t.same(p.errors, [], "no errors")


@check
def bay_handling_dropped_where_let_go(t):
    p = floor(t, 24, 14)
    p.evaluate("()=>{ns.list=true;drawFrame();fitZoom();}"); settle(p, 200)
    for key, x, y in (("bench", 9, 6), ("bench", 12.1, 8.1), ("cab", 5, 5.25)):
        a = p.evaluate("k=>{const e=$(`#shelfList [data-k=${k}]`);e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.left+20,r.top+r.height/2]}", key)
        pull(p, a, metres(p, x, y))
        got = p.evaluate("middleOf(state.instances.at(-1))")
        t.ok(abs(got[0] - x) <= 0.26 and abs(got[1] - y) <= 0.26, f"{key} let go at {x}, {y}: its middle is at {got}")
    t.same(p.errors, [], "no errors")
