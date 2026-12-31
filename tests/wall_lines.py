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
    p.evaluate("()=>{fitZoom();}")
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
    p.click("#wallMenu > button")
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
    t.ok(p.evaluate("fmtM(wallLong(state.grid.lines[0]))+' m long'") in p.inner_text("#nearBar"), p.inner_text("#nearBar"))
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
    p.click(":is(#selTools,#nearBar) [data-w=length]:visible")
    p.fill("#dlgInput", "6")
    p.keyboard.press("Enter")
    settle(p)
    t.ok(abs(p.evaluate("wallLong(state.grid.lines[0])") - 6) < 0.001, "a length is typed")
    p.click(":is(#selTools,#nearBar) [data-w=angle]:visible")
    p.fill("#dlgInput", "15")
    p.keyboard.press("Enter")
    settle(p)
    t.ok(abs(p.evaluate("wallDegrees(state.grid.lines[0])") - 15) < 0.06, "and an angle")
    p.click(":is(#selTools,#nearBar) [data-w=thick]:visible")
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
    p.evaluate("()=>{closeModals();}")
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
    t.ok("6 m long" in p.inner_text("#nearBar"), "as a tape inside the room has it: " + p.inner_text("#nearBar"))
    t.ok("Wall" in p.inner_text("#selTools") and p.evaluate("wallLines().length") == 4, "a click on a painted wall chooses it")
    drag(p, at(w, mid), at(w + 2, mid))
    got = p.evaluate(floor_)
    t.ok(abs(got - was - 2 * 6) < 0.6, f"pulled out 2 m, the room is 12 m² bigger: {was} to {got}")
    t.same(p.evaluate("wallRooms(readWalls(state.grid)).length"), 1, "and still closed")
    p.keyboard.press("Control+z")
    settle(p)
    t.same(p.evaluate(floor_), was, "Undo puts it all back")
    t.same(p.errors, [], "no errors")


ENDS = "wallLines().map(l=>[l.a,l.b])"
PLUS = "()=>{const q=plusAt(wallPicked()),r=cv.getBoundingClientRect();return [r.left+q[0]*ui.px,r.top+q[1]*ui.px]}"


def pick_tool(p, which):
    p.click("#wallMenu > button")
    p.click(which)


@check
def walls_have_corners_and_angles(t):
    p, at = new_screen(t)
    pick_tool(p, "#roomWalls")
    drag(p, at(3, 2), at(11, 8))
    room = [[[3, 2], [11, 2]], [[11, 2], [11, 8]], [[11, 8], [3, 8]], [[3, 8], [3, 2]]]
    t.same([p.evaluate(ENDS), p.evaluate("wt.on")], [room, False], "a room dragged out is four walls joined at the corners")
    p.mouse.click(*at(5, 2))
    settle(p)
    angles = "wallAngles(wallPicked()).map(a=>+a.deg.toFixed(1)).sort((a,b)=>a-b)"
    t.same(p.evaluate(angles), [90, 90], "a wall says the angle to each it meets")
    # the + pulled out: a corner, with doors staying in their own part
    p.evaluate("()=>{takeFromShelf('pedestrian');freePlacing(ui.placing,{x:18,y:4},false);dropPlacing();stopPlacing();deselect();}")
    p.mouse.click(*at(5, 2))
    settle(p)
    drag(p, p.evaluate(PLUS), at(7, 0.5))
    t.same(p.evaluate(ENDS)[:2], [[[3, 2], [7, 0.5]], [[7, 0.5], [11, 2]]], "the + pulled puts a corner there")
    t.same(p.evaluate("[state.instances.length,state.instances.every(i=>i.placed&&!!lineOf(i))]"), [1, True], "the door is still in its wall")
    p.keyboard.press("Control+z")
    settle(p)
    t.same(p.evaluate(ENDS), room, "one Undo takes it back")
    p.mouse.click(*at(5, 2))
    settle(p)
    p.click(":is(#selTools,#nearBar) [data-w=corner]:visible")
    settle(p)
    t.same([p.evaluate("wallLines().length"), p.evaluate("!!cornerPicked()")], [5, True], "Add corner does the same, and it is chosen")
    p.click(":is(#selTools,#nearBar) [data-w=uncorner]:visible")
    settle(p)
    t.same([p.evaluate("wallLines().length"), p.evaluate("state.instances.every(i=>i.placed&&!!lineOf(i))")], [4, True], "Remove corner makes one wall again, door and all")
    # right click: on the wall puts one in, on a corner takes it out
    p.mouse.click(*at(4.5, 2), button="right")
    settle(p)
    t.ok([4.5, 2] in [w[1] for w in p.evaluate(ENDS)], f"a right click on the wall puts one in: {p.evaluate(ENDS)}")
    p.mouse.click(*at(4.5, 2), button="right")
    settle(p)
    t.same(p.evaluate("wallLines().length"), 4, "and one on the corner takes it out")
    # a corner of a wall that is only joined to the chosen one
    drag(p, at(11, 8), at(13, 9))
    t.same(p.evaluate("wallLines().filter(l=>[l.a,l.b].some(q=>q[0]===13&&q[1]===9)).length"), 2, "any corner of the room can be pulled, and both its walls go")
    t.same(p.errors, [], "no errors")


@check
def wall_angle_typed_at_a_corner_and_at_a_t(t):
    p, at = new_screen(t)
    p.evaluate(WALLS, [[[3, 3], [9, 3]], [[9, 3], [9, 8]], [[6, 3], [5, 7]]])
    p.mouse.click(*at(4, 3))
    settle(p)
    t.same(p.evaluate("wallAngles(wallPicked()).map(a=>[+a.deg.toFixed(1),a.at])"), [[90, [9, 3]], [76, [6, 3]]], "the corner, and the wall that ends part way along it")

    def type_angle(k, v):
        x, y = p.evaluate("k=>{const a=wallAngles(wallPicked())[k],n=wallLabels.length-wallAngles(wallPicked()).length+k,b=wallLabels[n],r=cv.getBoundingClientRect(),z=ui.px/PX;return [r.left+(b.x+b.w/2)*z,r.top+(b.y+b.h/2)*z]}", k)
        p.mouse.click(x, y)
        p.wait_for_selector("#dlgModal:not(.hidden)")
        p.fill("#dlgInput", v)
        p.keyboard.press("Enter")
        settle(p)

    type_angle(1, "60")
    a = p.evaluate("wallLines().map(l=>[l.a,l.b])")
    t.same(a[0], [[3, 3], [9, 3]], "at a T the wall clicked stays")
    t.ok(abs(p.evaluate("wallAngles(wallLines()[0])[1].deg") - 60) < 0.01 and a[2][0] == [6, 3], f"and the one that ends at it turns: {a[2]}")
    p.mouse.click(*at(4, 3))
    settle(p)
    type_angle(0, "120")
    t.ok(abs(p.evaluate("wallAngles(wallLines()[0])[0].deg") - 120) < 0.01 and p.evaluate("wallLines()[0].b") == [9, 3], "at a corner the chosen wall turns about it")
    t.same(p.errors, [], "no errors")


@check
def walls_drawn_corner_by_corner_close(t):
    p, at = new_screen(t)
    pick_tool(p, "#roomLine")
    for c in ((3, 2), (9, 2), (11, 6), (3, 8), (3, 2)):
        p.mouse.click(*at(*c))
        settle(p, 80)
    t.same([p.evaluate("wallLines().length"), p.evaluate("wt.from")], [4, None], "a click on the first corner closes it")
    p.keyboard.press("Escape")
    pick_tool(p, "#roomBlock")
    drag(p, at(13, 4), at(14, 6))
    t.same(p.evaluate("(l=>[l.t,lineLong(l)])(wallLines().at(-1))"), [1, 2], "a solid block is as big as it was dragged")
    t.ok("Block" in p.inner_text("#selTools"), p.inner_text("#selTools"))
    t.same(p.evaluate("[...document.querySelectorAll('#paintTypes button')].map(b=>b.dataset.v).includes('2')"), False, "walls are not painted any more")
    t.same(p.errors, [], "no errors")


@check
def a_painted_lump_is_not_made_into_strips(t):
    """The owner's video of 31 December: a lump painted under a shed came apart into strips, and pulling them left holes."""
    p = t.page(width=1366, height=768)
    p.evaluate("""()=>{const s=blankState();s.grid=makeRectArea(8,8,.5,12,true);const g=s.grid,R=window.R=Math.floor([...g.cells].lastIndexOf(2)/g.cols);
      for(const [y,a,b] of [[1,14,20],[2,12,18],[3,13,17]])for(let x=a;x<b;x++)g.cells[(R+y)*g.cols+x]=2;showState(s,true);goLayout();closeSide();fitZoom();}""")
    settle(p, 300)
    R, at = p.evaluate("R"), lambda x, y: p.evaluate("([x,y])=>{const r=cv.getBoundingClientRect();return [r.left+x*ui.px,r.top+y*ui.px]}", [x, y])
    cells = "[...state.grid.cells].join('')"
    was = p.evaluate(cells)
    p.mouse.click(*at(15.5, R + 2.5))
    settle(p)
    t.same([p.evaluate("wallLines().length"), p.evaluate(cells) == was, p.evaluate("ui.wall")], [4, True, None], "only the shed's own walls are lines, and no square changed")
    p.click("#toast button")
    settle(p)
    t.same(p.evaluate("R=>[...state.grid.cells.slice((R+1)*state.grid.cols)].filter(v=>v).length", R), 0, "taken away, the ground outside is as it was")
    p.keyboard.press("Control+z")
    settle(p)
    t.same(p.evaluate(cells), was, "Undo brings it back")
    p.mouse.click(*at(25, R + 0.5))
    settle(p)
    drag(p, at(25, R + 0.5), at(25, R + 4.5))
    drag(p, at(25, R + 4.5), at(25, R + 0.5))
    t.same(p.evaluate("R=>[...state.grid.cells.slice((R+1)*state.grid.cols)].filter(v=>v===1).length", R), 0, "a wall pulled out and pushed back leaves no floor outside")
    t.same(p.errors, [], "no errors")


@check
def walls_are_there_after_a_reload(t):
    p = t.page()
    p.evaluate("()=>{const s=blankState();s.grid=makeRectArea(10,8,.5,2,false);s.name='Mine';showState(s,true);}")
    p.evaluate(WALLS, [[[3, 3], [6, 3]], [[6, 3], [7, 6]]])
    settle(p, 1200)
    p.reload()
    settle(p, 900)
    t.same(p.evaluate("[state.name,wallLines().length]"), ["Mine", 2], "the project opens again with its walls")


@check
def fences_are_walls_that_are_seen_through(t):
    p, at = new_screen(t)
    pick_tool(p, "#roomFence")
    drag(p, at(3, 4), at(11, 4))
    p.keyboard.press("Escape")
    p.keyboard.press("Escape")
    t.same(p.evaluate("wallLines().map(l=>[l.fence,l.t])"), [[True, 0.1]], "a fence is drawn as a wall is")
    look = "()=>{const k=Math.floor(4/state.grid.cellSize)*state.grid.cols+Math.floor(6/state.grid.cellSize);return [state.grid.cells[k],sightBlocks(trafficNow())[k]]}"
    t.same(p.evaluate(look), [2, 0], "nothing gets through it, and a driver sees through it")
    t.same(p.evaluate("()=>{const o=JSON.parse(JSON.stringify(serializeProject()));return [o.needs,deserialize(o).grid.lines[0].fence]}"), [6, True], "it is saved, and the file says what it needs")
    p.mouse.click(*at(5, 4))
    settle(p)
    t.ok("Fence" in p.inner_text("#selTools"), p.inner_text("#selTools"))
    drag(p, p.evaluate(PLUS), at(7, 7))
    t.same(p.evaluate("wallLines().map(l=>l.fence)"), [True, True], "with a corner in it, both parts are fence")
    p.click(":is(#selTools,#nearBar) [data-w=kind]:visible")
    settle(p)
    t.same(p.evaluate("[wallPicked().fence,wallPicked().t]"), [None, 0.2], "a part can be made a wall")
    t.same(p.evaluate("()=>{state.grid.lines.forEach(l=>delete l.fence);return serializeProject().needs||0}"), 0, "without a fence the file is as it was")
    p.keyboard.press("Escape")
    pick_tool(p, "#roomBarrier")
    t.same(p.evaluate("[ui.mode,ui.traffic.tool]"), ["traffic", "barrier"], "a barrier is drawn on the traffic plan")
    t.same(p.errors, [], "no errors")


NEAR = ":is(#selTools,#nearBar) [data-w=%s]:visible"
WAY = "wallLines().map(l=>[l.a,l.b])"


@check
def walls_come_apart_with_detach_or_ctrl(t):
    """The owner, 31 December: dropping corners together joins walls, and there was no way to part them. The one that is chosen comes off."""
    p, at = new_screen(t)
    pick_tool(p, "#roomWalls")
    drag(p, at(3, 2), at(11, 8))
    was, floor_was = p.evaluate(WAY), p.evaluate("state.grid.cells.filter(v=>v===1).length")
    p.mouse.click(*at(7, 2))
    settle(p)
    mine = p.evaluate("wallLines().findIndex(l=>l.id===ui.wall)")
    p.mouse.click(*at(11, 2))
    settle(p)
    t.ok(p.locator("#nearBar button").count() <= 4, "four buttons at most")
    p.click(NEAR % "detach")
    settle(p)
    now = p.evaluate(WAY)
    t.same(p.evaluate("[...document.querySelectorAll('#nearBar button')].map(b=>b.dataset.w)"), ["length", "corner", "door", "delete"], "a second click by habit does not take the wall away")
    t.same([w for i, w in enumerate(now) if i != mine], [w for i, w in enumerate(was) if i != mine], "the others stay where they were")
    t.same([now[mine][0], now[mine][1][0] < 10.8, now[mine][1][1]], [[3, 2], True, 2], "the chosen one is off, and still in line")
    t.ok(p.evaluate("state.grid.cells.filter(v=>v===1).length") >= floor_was, "the floor stays")
    drag(p, at(*now[mine][1]), at(9, 4))
    t.same([p.evaluate(WAY)[mine][1], p.evaluate(WAY)[(mine + 1) % 4 if mine < 3 else 0] in was], [[9, 4], True], "its end goes by itself")
    drag(p, at(9, 4), at(11, 2))
    t.same(p.evaluate(WAY), was, "dropped on the corner it is joined again")
    drag(p, at(11, 2), at(9, 4), "Control")
    t.same(p.evaluate(WAY)[mine], [[3, 2], [9, 4]], "Ctrl takes the end off")
    p.keyboard.press("Control+z")
    settle(p)
    t.same(p.evaluate(WAY), was, "Undo")
    p.mouse.click(*at(7, 2))
    settle(p)
    drag(p, at(6, 2), at(6, 4), "Control")
    now = p.evaluate(WAY)
    t.same([now[mine], [w for i, w in enumerate(now) if i != mine]], [[[3, 4], [11, 4]], [w for i, w in enumerate(was) if i != mine]], "and a whole wall comes away from both")
    t.same(p.errors, [], "no errors")


@check
def walls_say_inside_and_outside(t):
    p, at = new_screen(t)
    pick_tool(p, "#roomLine")
    p.mouse.click(*at(3, 2))
    p.mouse.move(*at(5, 2))
    p.keyboard.type("8")
    p.keyboard.press("Enter")
    settle(p)
    t.same(p.evaluate(WAY), [[[3, 2], [11, 2]]], "a length typed while drawing")
    for c in ((11, 8), (3, 8), (3, 2)):
        p.mouse.click(*at(*c))
        settle(p, 80)
    p.keyboard.press("Escape")
    p.mouse.click(*at(7, 2))
    settle(p)
    s = p.evaluate("(s=>[s.faces.map(v=>+v.toFixed(3)).sort(),+s.faces[s.inner].toFixed(3)])(wallSizes(wallPicked()))")
    t.same(s, [[7.8, 8.2], 7.8], "inside and outside of 0.2 m walls")
    t.same(p.evaluate("wallLabels.length"), 4, "both lengths and two angles can be clicked")
    p.evaluate("void WALL_ACTS.length(1-wallSizes(wallPicked()).inner)")
    settle(p)
    t.ok("outside" in p.inner_text(".modal:visible, #dlg:visible, [role=dialog]:visible"), "it says which")
    p.keyboard.press("Control+a")
    p.keyboard.type("9.2")
    p.keyboard.press("Enter")
    settle(p)
    t.same(p.evaluate("(s=>+s.faces[1-s.inner].toFixed(3))(wallSizes(wallPicked()))"), 9.2, "typed 9.2 m outside, it is that outside")
    t.same(p.errors, [], "no errors")


@check
def walls_of_a_room_built_on_go_together(t):
    p, at = new_screen(t)
    p.evaluate("()=>{const s=blankState();s.grid=makeRectArea(5,4,.5,8,true);showState(s,true);goLayout();closeSide();fitZoom();}")
    settle(p, 300)
    x, y, m = p.evaluate("()=>{const r=cv.getBoundingClientRect();return [r.left,r.top,ui.px/state.grid.cellSize]}")
    at = lambda a, b: (x + a * m, y + b * m)
    pick_tool(p, "#roomWalls")
    drag(p, at(6.75, 2.5), at(9.75, 4.25))
    t.same(p.evaluate("state.grid.cells[Math.floor(3.3/.5)*state.grid.cols+Math.floor(8.3/.5)]"), 1, "a room drawn on to another has a floor")
    p.keyboard.press("Escape")
    p.mouse.click(*at(9.75, 6.5))
    settle(p)
    drag(p, at(9.75, 6.5), at(10.75, 6.5))
    t.same(p.evaluate("wallLines().every(l=>l.a[0]===l.b[0]||l.a[1]===l.b[1])"), True, "pulled out, both rooms stay square")
    t.same(p.evaluate("(e=>[e.narrow.length,(e.walkNarrow||[]).length])(evalFor(null))"), [0, 0], "no hatching beside a thin wall")
    pick_tool(p, "#roomBlock")
    drag(p, at(5.5, 5.5), at(6, 6))
    t.same(p.evaluate("[wt.on,!!wt.box]"), [True, True], "the tool stays for the next pillar")
    p.keyboard.press("Escape")
    p.mouse.click(*at(5.75, 5.75))
    settle(p)
    n = p.evaluate("wallLines().length")
    p.click(NEAR % "copy")
    p.keyboard.press("Control+c")
    p.keyboard.press("Control+v")
    settle(p)
    t.same(p.evaluate("wallLines().length"), n + 2, "Copy, and Ctrl+C and Ctrl+V")
    t.same(p.errors, [], "no errors")


@check
def walls_and_bays_on_the_printed_pages(t):
    p = t.page()
    p.evaluate("""()=>{const s=blankState();s.grid=makeRectArea(80,50,1,4,false);showState(s,true);const g=state.grid,k=g.cells.indexOf(1),x=k%g.cols,y=Math.floor(k/g.cols);
      g.lines=[[x,y,x+80,y],[x+80,y,x+80,y+50],[x+80,y+50,x,y+50],[x,y+50,x,y]].map(([a,b,c,d],i)=>({id:'f'+i,a:[a,b],b:[c,d],t:.1,fence:true}));wallsChanged();}""")
    t.same(p.evaluate("(r=>[r.x1-r.x0+1,r.y1-r.y0+1])(roomBox())"), [80, 50], "a yard fenced at 80 by 50 m is that")
    said = """o=>{const out=[],f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(s,...r){out.push(String(s));return f.call(this,s,...r);};
      try{composeExport({...exportOpts(),...o});}finally{CanvasRenderingContext2D.prototype.fillText=f;}return out;}"""
    words = p.evaluate(said, {"legend": True})
    t.ok("Fence" in words, "the key has fences")
    t.ok(not any("5S" in w or "floor used 0%" in w for w in words), f"{[w for w in words if 'ayout' in w or 'used' in w]}")
    p.evaluate("()=>{state.zones=[{id:'z',name:'Bay 7',color:'#2563eb'}];for(let y=10;y<20;y++)for(let x=10;x<25;x++)state.grid.zones[y*state.grid.cols+x]=1;state.traffic=fullTraffic({});refreshAll();}")
    t.ok("BAY 7" in p.evaluate(said, {"sheet": "traffic"}), "bays are named on the traffic drawing")
    t.same(p.errors, [], "no errors")
