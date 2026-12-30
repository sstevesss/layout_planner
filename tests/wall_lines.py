"""Walls as lines at any angle (20c-wall-lines.js) and the tool that draws them (28d-wall-tool.js)."""
import math
from angles import MAKE, floor, put
from tryout4 import settle

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


WALLS = """ws=>{const g=state.grid;g.lines=ws.map(([a,b,t],i)=>({id:'w'+i,a,b,t:t||.2}));wallsChanged();}"""
SAYS = "()=>checkLayout().map(i=>i.code)"


def new_screen(t, w=16, d=10):
    p = floor(t, w, d)
    p.evaluate("()=>{chooseScreen(true);fitZoom();}")
    settle(p, 300)
    x, y, m = p.evaluate("()=>{const r=cv.getBoundingClientRect();return [r.left,r.top,ui.px/state.grid.cellSize]}")
    return p, lambda a, b: (x + a * m, y + b * m)


def drag(p, a, b, key=None):
    if key:
        p.keyboard.down(key)
    p.mouse.move(*a)
    p.mouse.down()
    p.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    p.mouse.move(*b)
    p.mouse.up()
    if key:
        p.keyboard.up(key)
    settle(p, 150)


@check
def walls_by_outline_not_by_square(t):
    p = floor(t, 16, 10)
    put(p, ["table", 8, 5, 30])
    n = [math.sin(math.radians(30)), -math.cos(math.radians(30))]   # out of the long side of the table
    for gap, codes in ((0.05, []), (-0.05, ["floor"])):
        d = 0.5 + gap + 0.1
        mid = [8 + n[0] * d, 5 + n[1] * d]
        u = [math.cos(math.radians(30)) * 3, math.sin(math.radians(30)) * 3]
        p.evaluate(WALLS, [[[mid[0] - u[0], mid[1] - u[1]], [mid[0] + u[0], mid[1] + u[1]]]])
        t.same(p.evaluate(SAYS), codes, f"a wall {gap} m from the side of a table at the same angle")
    t.same(p.errors, [], "no errors")


@check
def walls_give_back_the_floor_under_them(t):
    p = floor(t, 16, 10)
    was = p.evaluate("()=>{const g=state.grid;for(let x=4;x<12;x++)g.cells[8*g.cols+x]=4;for(let y=0;y<20;y++)g.cells[y*g.cols+20]=2;return [...g.cells].join('');}")
    p.evaluate(WALLS, [[[2, 2], [12, 7]], [[12, 7], [12, 9]]])
    t.ok(p.evaluate("[...state.grid.cells].join('')") != was, "the squares under it are walls")
    p.evaluate(WALLS, [[[3, 8], [9, 3]]])
    p.evaluate("()=>{pushUndo();state.grid.lines=[];wallsChanged();}")
    t.same(p.evaluate("[...state.grid.cells].join('')"), was, "the walkway and the painted wall under them are as they were")
    t.same(p.evaluate("[state.grid.lines,state.grid.under]"), [None, None], "and nothing is left of them")
    p.evaluate("undo()")
    settle(p)
    t.same(p.evaluate("state.grid.lines.length"), 1, "Undo brings it back")
    # painting over one changes what is under it, not the wall
    p.evaluate("()=>{state.grid.cells.fill(3);afterPaint();}")
    t.ok(p.evaluate("()=>{const g=state.grid;return Object.values(g.under).every(v=>v===3)&&Object.keys(g.under).every(k=>g.cells[k]===2);}"), "painted over, the wall stays")
    t.same(p.errors, [], "no errors")


@check
def walls_are_saved_and_opened(t):
    p = floor(t, 16, 10)
    p.evaluate(WALLS, [[[2, 2], [12, 7]], [[12, 7], [12, 9], 0.3]])
    a, b = p.evaluate("()=>{const f=()=>JSON.stringify([linesSaved(),[...state.grid.cells]]),a=f();showState(deserialize(JSON.parse(JSON.stringify(serialize()))),true);return [a,f()];}")
    t.same(a, b, "the same after saving and opening")
    put(p, ["table", 3, 8, 0])
    p.evaluate("()=>{saveSnapshot('One',true);state.grid.lines=[];wallsChanged();}")
    t.same(p.evaluate("inLayout(state.snapshots[0],()=>wallLines().length)"), 2, "a saved layout keeps its walls")
    # an earlier version opens the file: it has the squares, and passes over the rest
    old = p.evaluate("()=>{const o=serialize();return o.grid.data.length>0;}")
    t.ok(old, "with the squares for versions that know only those")
    p.evaluate(WALLS, [[[2, 2], [12, 7]]])
    p.evaluate("()=>{resizeGrid(40,24);}")
    t.ok(p.evaluate("()=>{const g=state.grid;return g.lines.length===1&&outlineSquares(lineOutline(g.lines[0]),g).every(k=>g.cells[k]===2)&&g.cells.filter(v=>v===2).length===Object.keys(g.under).length;}"), "and it is in place on a bigger drawing")
    bad = p.evaluate("()=>{const o=JSON.parse(JSON.stringify(serialize()));o.grid.lines=[null,{a:[1],b:2,t:1},{a:[1,1],b:[1,1],t:.2},{a:[1,1],b:[3,2],t:'x'},{a:[1,1],b:[4,2],t:.2}];o.grid.under={x:1,'-3':1,5:9};return deserialize(o).grid.lines.length;}")
    t.same(bad, 1, "a damaged list is read as far as it makes sense")
    t.same(p.errors, [], "no errors")


@check
def walls_are_walked_round_and_doors_walked_through(t):
    p = floor(t, 16, 10)
    put(p, ["table", 3, 7, 0], ["ute", 12, 3, 0])
    p.evaluate("()=>{state.jobs=[{id:'j1',name:'Fetch',color:'#e11d48',freq:1,loop:false,visible:true,steps:state.instances.map(i=>i.typeId)}];refreshAll();}")
    cost = "()=>{evalNow();const e=ui.lastEval;return e.unreachable.length||e.blocked?null:e.total*state.grid.cellSize;}"
    free = p.evaluate(cost)
    p.evaluate(WALLS, [[[4, 2], [12, 8]]])
    round_ = p.evaluate(cost)
    t.ok(round_ > free + 1, f"walked round: {free} then {round_} m")
    p.evaluate(WALLS, [[[0, 0], [16, 10]]])
    t.same(p.evaluate(cost), None, "a wall right across, thinner than a square, lets nobody through")
    p.evaluate("""()=>{takeFromShelf('pedestrian');const q=ui.placing,ok=freePlacing(q,{x:16,y:10.4},false);dropPlacing();stopPlacing();}""")
    settle(p)
    t.same(p.evaluate("[state.instances.filter(i=>i.placed&&lineOf(i)).length,checkLayout().map(i=>i.code)]"), [1, []], "a door goes into it at its angle, with nothing wrong")
    through = p.evaluate(cost)
    t.ok(through is not None and through < free + 1.5, f"and is walked through: {through} m")
    p.evaluate("()=>{const d=state.instances.find(i=>lineOf(i));d.placed=false;refreshAll();}")
    t.same(p.evaluate(cost), None, "shut again without it")
    t.same(p.errors, [], "no errors")


@check
def walls_drawn_moved_and_typed(t):
    p, at = new_screen(t)
    p.click("#roomMenu > button")
    p.click("#roomLine")
    drag(p, at(3, 2), at(11, 5))
    drag(p, at(11.05, 5.05), at(9, 9))
    for c in ((3, 2), (2, 7), (5, 8)):   # corner after corner, by clicks
        p.mouse.click(*at(*c))
        settle(p, 80)
    p.keyboard.press("Escape")
    p.keyboard.press("Escape")
    ends = "state.grid.lines.map(l=>[l.a,l.b])"
    t.same(p.evaluate(ends), [[[3, 2], [11, 5]], [[11, 5], [9, 9]], [[3, 2], [2, 7]], [[2, 7], [5, 8]]], "dragged and clicked, with the ends joined")
    t.same(p.evaluate("wt.on"), False, "Esc puts the tool away")
    # a drag does not shift a wall that is not chosen
    drag(p, at(7, 3.5), at(7, 4.5))
    t.same(p.evaluate(ends)[0], [[3, 2], [11, 5]], "one that is not chosen is not dragged")
    p.mouse.click(*at(7, 3.5))
    settle(p)
    t.ok(p.evaluate("fmtM(wallLong(state.grid.lines[0]))+' m long'") in p.inner_text("#selTools"), p.inner_text("#selTools"))
    p.evaluate("()=>{takeFromShelf('pedestrian');freePlacing(ui.placing,{x:16,y:8.2},false);dropPlacing();stopPlacing();deselect();}")
    p.mouse.click(*at(4.5, 2.56))
    drag(p, at(4.5, 2.56), at(4.5, 3.56))
    now, turn = p.evaluate(ends)[:3], lambda l: math.degrees(math.atan2(l[1][1] - l[0][1], l[1][0] - l[0][0]))
    was = [[[3, 2], [11, 5]], [[11, 5], [9, 9]], [[3, 2], [2, 7]]]
    t.ok(now[0][0] == now[2][0] and now[0][1] == now[1][0] and 0.8 < now[0][0][1] - 2 < 1, f"chosen, it moves and the joined ends go with it: {now}")
    t.ok(all(abs(turn(a) - turn(b)) < 0.01 for a, b in zip(now, was)), "and all three keep the way they went")
    t.same(p.evaluate("[state.instances.every(i=>!!lineOf(i)),checkLayout().length]"), [True, 0], "and so does its door")
    p.keyboard.press("Control+z")
    settle(p)
    t.same(p.evaluate(ends)[0], [[3, 2], [11, 5]], "one Undo puts it back")
    t.same(p.evaluate("state.instances.every(i=>!!lineOf(i))"), True, "with the door")
    p.mouse.click(*at(4.5, 2.56))
    drag(p, at(3, 2), at(3.52, 1.23), key="Alt")
    a = p.evaluate(ends)
    t.ok(math.dist(a[0][0], [3.52, 1.23]) < 0.03 and a[2][0] == a[0][0], f"an end goes anywhere with Alt, and the wall joined there with it: {a[0][0]}")
    p.click("#selTools [data-w=length]")
    p.fill("#dlgInput", "6")
    p.keyboard.press("Enter")
    settle(p)
    t.ok(abs(p.evaluate("wallLong(state.grid.lines[0])") - 6) < 0.001, "a length is typed")
    p.click("#selTools [data-w=angle]")
    p.fill("#dlgInput", "15")
    p.keyboard.press("Enter")
    settle(p)
    t.ok(abs(p.evaluate("wallDegrees(state.grid.lines[0])") - 15) < 0.06, "and an angle")
    p.click("#selTools [data-w=thick]")
    p.fill("#dlgInput", "0,3")
    p.keyboard.press("Enter")
    settle(p)
    t.same(p.evaluate("state.grid.lines[0].t"), 0.3, "and a thickness")
    p.keyboard.press("Delete")
    settle(p)
    t.same(p.evaluate("[state.grid.lines.length,state.instances.filter(i=>i.placed).length]"), [3, 0], "Delete takes it away, and its door waits under Put aside")
    t.same(p.errors, [], "no errors")


@check
def walls_too_short_for_their_door_say_so(t):
    p = floor(t, 16, 10)
    p.evaluate(WALLS, [[[3, 3], [10, 5]]])
    p.evaluate("()=>{takeFromShelf('roller');freePlacing(ui.placing,{x:13,y:8},false);dropPlacing();stopPlacing();}")
    t.same(p.evaluate(SAYS), [], "a roller door fits in 7 m")
    turn = "()=>{const i=state.instances[0];return [angleOf(i),!!lineOf(i),...middleOf(i)];}"
    a = p.evaluate(turn)
    p.evaluate("()=>{selection=new Set([state.instances[0].id]);ui.selected=state.instances[0].id;rotateSelected();}")
    b = p.evaluate(turn)
    t.ok(abs(abs(a[0] - b[0]) - 180) < 0.05 and b[1] and math.dist(a[2:], b[2:]) < 0.01, f"Turn has it open to the other side, still in its wall: {a} {b}")
    p.evaluate("()=>{const l=state.grid.lines[0];changeWall(l,'b',l.a.slice(),pointAlong(l,3));}")
    t.ok("wall-opening" in p.evaluate(SAYS) and p.evaluate("state.instances[0].placed"), "in 3 m it does not: it is said, and the door is not lost")
    t.same(p.errors, [], "no errors")


@check
def walls_painted_become_lines_when_clicked(t):
    p = t.page()
    p.evaluate("()=>{closeModals();chooseScreen(true);}")
    for kind in ("workshop", "yard", "storage"):
        p.evaluate("async k=>{await loadExample(k);}", kind)
        settle(p, 400)
        look = "()=>{const e=evalFor(null);return JSON.stringify([[...state.grid.cells],checkLayout().map(i=>i.text).sort(),e.total&&+e.total.toFixed(3),+e.space.largest.area.toFixed(3)]);}"
        a = p.evaluate(look)
        n = p.evaluate("paintedToLines()")
        t.ok(n >= 4, f"{kind}: {n} walls")
        t.same(p.evaluate(look) == a, True, f"{kind}: the same squares, checks and figures as lines")
        t.ok(p.evaluate("state.instances.filter(i=>i.placed&&typeOf(i).placement==='wall').every(i=>!!lineOf(i))"), f"{kind}: its doors are in them")
    # by hand: the right wall of a room, 2 m further out
    p.evaluate("()=>{const s=blankState();s.grid=makeRectArea(10,6,.5,8,true);showState(s,true);fitZoom();}")
    settle(p, 400)
    x, y, m = p.evaluate("()=>{const r=cv.getBoundingClientRect();return [r.left,r.top,ui.px/state.grid.cellSize]}")
    w = p.evaluate("()=>{const g=state.grid,c=g.cells;let b=0;c.forEach((v,k)=>{if(v===2)b=Math.max(b,k%g.cols);});return (b+.5)*g.cellSize;}")
    mid = p.evaluate("state.grid.rows/2*state.grid.cellSize") + 0.1
    at = lambda a, b: (x + a * m, y + b * m)
    floor_ = "()=>state.grid.cells.filter(v=>v===1).length*state.grid.cellSize**2"
    was = p.evaluate(floor_)
    t.same(p.evaluate("wallLines().length"), 0, "painted until it is clicked")
    p.mouse.click(*at(w, mid))
    settle(p)
    t.ok("6 m long" in p.inner_text("#selTools"), "as a tape inside the room has it: " + p.inner_text("#selTools"))
    t.ok("Wall" in p.inner_text("#selTools") and p.evaluate("wallLines().length") == 4, "a click on a painted wall chooses it")
    drag(p, at(w, mid), at(w + 2, mid))
    got = p.evaluate(floor_)
    t.ok(abs(got - was - 2 * 6) < 0.6, f"pulled out 2 m, the room is 12 m² bigger: {was} to {got}")
    t.same(p.evaluate("wallRooms(readWalls(state.grid)).length"), 1, "and still closed")
    p.keyboard.press("Control+z")
    settle(p)
    t.same(p.evaluate(floor_), was, "Undo puts it all back")
    t.same(p.errors, [], "no errors")
