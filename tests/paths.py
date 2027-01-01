"""Walkways as lines with a width (20e-paths.js) and the tool that draws them (28m-path-tool.js). Outlines and squares are worked out by hand."""
import json
import math
from angles import floor, put
from tryout4 import settle
from wall_lines import drag, new_screen
from written_site import AREA, start

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


# walkways put straight in: [[points, width, more], ...]
LAY = """ps=>{state.grid.paths=ps.map(([pts,w,o],i)=>({id:'p'+i,pts,w:w||1,...(o||{})}));wallsChanged();}"""
PATHS = "walkPaths().map(p=>[p.pts,p.w])"
CELLS = "[...state.grid.cells].join('')"
WALKED = "state.grid.cells.filter(v=>v===4).length"
# is a point, in metres, in the outline of any walkway
IN = "([x,y])=>walkPaths().some(p=>pathPieces(p).some(P=>inShape(P,x/state.grid.cellSize,y/state.grid.cellSize)))"
# what colour the floor is drawn at a point, on a drawing of its own at 40 points to the metre
COLOUR = """([x,y,o])=>{const c=document.createElement('canvas'),s=40*state.grid.cellSize;c.width=state.grid.cols*s;c.height=state.grid.rows*s;const G=c.getContext('2d');
  drawScene(G,s,{items:[],grid:false,zones:false,W:c.width,H:c.height,...(o||{})});return [...G.getImageData(Math.round(x*40),Math.round(y*40),1,1).data].slice(0,3).join();}"""
GREEN, WHITE, WALL = "187,247,208", "255,255,255", "75,85,99"
NEAR = "#nearBar [data-k=%s]"


def draw_path(p, at, *points, end="double"):
    p.click("#strip [data-tool3=paint]")
    settle(p, 250)
    p.click("#drawPath")
    settle(p, 250)
    for q in points[:-1]:
        p.mouse.move(*at(*q))
        p.mouse.click(*at(*q))
        settle(p, 40)
    p.mouse.move(*at(*points[-1]))
    if end == "double":
        p.mouse.dblclick(*at(*points[-1]))
    else:
        p.mouse.click(*at(*points[-1]))
        if end:
            p.keyboard.press(end)
    settle(p, 250)


@check
def paths_lie_on_the_squares_with_their_middle_inside(t):
    p = floor(t, 16, 10)
    was = p.evaluate(CELLS)
    p.evaluate(LAY, [[[[2, 3], [10, 3]], 1]])
    t.same(p.evaluate("state.grid.cells.reduce((l,v,k)=>v===4?[...l,k%state.grid.cols+','+Math.floor(k/state.grid.cols)]:l,[]).length"), 32, "8 m by 1 m is 32 half-metre squares")
    t.same(p.evaluate("[5,6].map(y=>[3,4,19,20].map(x=>state.grid.cells[y*state.grid.cols+x]))"), [[1, 4, 4, 1]] * 2, "from 2 to 10 m, and from 2.5 to 3.5 m down")
    p.evaluate(LAY, [[[[2, 3.25], [10, 3.25]], 1]])
    t.same(p.evaluate(WALKED), 32, "a metre is two squares wherever it lies")
    # keep-clear floor under it stays keep clear, and all of it comes back
    p.evaluate("()=>{state.grid.paths=[];wallsChanged();const g=state.grid;g.cells[6*g.cols+8]=3;}")
    had = p.evaluate(CELLS)
    p.evaluate(LAY, [[[[2, 3], [10, 3]], 1], [[[5, 1], [5, 8]], 2]])
    t.same(p.evaluate("state.grid.cells[6*state.grid.cols+8]"), 3, "only plain floor is laid")
    p.evaluate("()=>{state.grid.lines=[{id:'w',a:[4,0],b:[4,9],t:.2}];layWalls();state.grid.paths=[];layWalls();state.grid.lines=[];wallsChanged();}")
    t.same(p.evaluate(CELLS), had, "walkways and a wall over them taken away, in any order: the floor as it was")
    t.same(p.evaluate("['paths','pathUnder','lines','under'].filter(k=>k in state.grid)"), [], "and nothing left behind")
    t.ok(was != had, "one square was painted")
    t.same(p.errors, [], "no errors")


@check
def paths_are_drawn_to_their_outline(t):
    p = floor(t, 16, 10)
    a, b = [3, 2], [9, 8]   # at 45 degrees, 1 m wide: 0.5 m to each side is 0.354 m across and down
    p.evaluate(LAY, [[[a, b], 1]])
    for off, what in ((0, GREEN), (0.3, GREEN), (0.4, WHITE)):
        for s in (-1, 1):
            t.same(p.evaluate(COLOUR, [6 + s * off, 5 - s * off]), what, f"{off * math.sqrt(2):.2f} m from the middle")
    t.same([p.evaluate(COLOUR, [6, 5, {"walk": False}]), p.evaluate(COLOUR, [6, 5, {}])], [WHITE, GREEN], "the View switch hides it")
    p.evaluate(LAY, [[[a, b], 1], [[[2, 5], [12, 5]], 1]])
    t.same([p.evaluate(COLOUR, [x, y]) for x, y in ((5.5, 4.5), (6.5, 5.5), (6, 5))], [GREEN] * 3, "where two cross there is no line between")
    p.evaluate("()=>{const g=state.grid;for(let y=8;y<12;y++)for(let x=4;x<8;x++)g.cells[y*g.cols+x]===1||paintedOver(y*g.cols+x);for(let y=8;y<12;y++)for(let x=4;x<8;x++){g.cells[y*g.cols+x]=4;paintedOver(y*g.cols+x);}wallsChanged();}")
    t.same([p.evaluate(COLOUR, [x, y]) for x, y in ((3, 4.5), (3, 5.5), (3, 4.2))], [GREEN] * 3, "nor between one and a painted walkway")
    p.evaluate("()=>{state.grid.lines=[{id:'w',a:[8,1],b:[8,9],t:.2}];wallsChanged();}")
    t.same(p.evaluate(COLOUR, [8, 5]), WALL, "a wall stands on it")
    t.same(p.errors, [], "no errors")


@check
def paths_are_drawn_point_by_point(t):
    p, at = new_screen(t)
    draw_path(p, at, (3, 3), (9, 3), (9, 7))
    t.same(p.evaluate(PATHS), [[[[3, 3], [9, 3], [9, 7]], 1]], "a click for each turn and two at the end")
    t.same(p.evaluate("[wt.on,!!pathPicked(),undoStack.length]"), [False, True, 1], "it is chosen, the tool is away, and it is one step")
    t.ok(p.locator("#nearBar button").count() <= 4, "four buttons at most")
    p.keyboard.press("Control+z")
    settle(p)
    t.same(p.evaluate(PATHS), [], "Undo takes it away")
    p.keyboard.press("Control+y")
    settle(p)
    t.same(p.evaluate(PATHS), [[[[3, 3], [9, 3], [9, 7]], 1]], "Redo brings it back")
    draw_path(p, at, (3, 9), (8, 9), end="Enter")
    t.same(p.evaluate("walkPaths().length"), 2, "Enter finishes")
    draw_path(p, at, (12, 2), (12, 5), end=None)
    p.click("#selTools [data-k=done]")
    settle(p)
    t.same(p.evaluate("walkPaths().length"), 3, "so does Done")
    draw_path(p, at, (14, 2), (14, 5), end="Escape")
    t.same(p.evaluate("[walkPaths().length,wt.on]"), [3, False], "Esc leaves it out")
    p.click("#toast button")
    settle(p)
    t.same(p.evaluate("walkPaths()[3].pts"), [[14, 2], [14, 5]], "and it can still be kept")
    t.same(p.errors, [], "no errors")


@check
def paths_take_a_typed_length_and_a_drag(t):
    p, at = new_screen(t)
    p.click("#strip [data-tool3=paint]")
    settle(p, 250)
    p.click("#drawPath")
    settle(p, 250)
    p.mouse.click(*at(2, 2))
    p.mouse.move(*at(5, 2))
    p.keyboard.type("6.3")
    p.keyboard.press("Enter")
    p.mouse.move(*at(8.3, 5))
    p.keyboard.press("Enter")
    settle(p)
    t.same(p.evaluate(PATHS), [[[[2, 2], [8.3, 2]], 1]], "6.3 m, the way the pointer was")
    p.click("#strip [data-tool3=paint]")
    settle(p, 250)
    p.click("#drawPath")
    settle(p, 250)
    drag(p, at(2, 6), at(9, 6))
    t.same(p.evaluate("[walkPaths()[1].pts,wt.on]"), [[[2, 6], [9, 6]], False], "dragged out it is one run")
    t.same(p.errors, [], "no errors")


@check
def paths_points_are_pulled_added_and_taken_away(t):
    p, at = new_screen(t)
    draw_path(p, at, (3, 3), (9, 3), (9, 7))
    drag(p, at(9, 3), at(11, 2))
    t.same(p.evaluate("walkPaths()[0].pts"), [[3, 3], [11, 2], [9, 7]], "a point goes where it is dragged")
    p.keyboard.press("Control+z")
    settle(p)
    t.same(p.evaluate("[walkPaths()[0].pts,!!pathPicked()]"), [[[3, 3], [9, 3], [9, 7]], True], "one step, and it is still chosen")
    drag(p, at(6, 3), at(6, 5))
    t.same(p.evaluate("walkPaths()[0].pts"), [[3, 3], [6, 5], [9, 3], [9, 7]], "the faint point midway puts in another")
    p.mouse.click(*at(6, 5), button="right")
    settle(p)
    t.same(p.evaluate("walkPaths()[0].pts"), [[3, 3], [9, 3], [9, 7]], "a right click takes it away")
    p.mouse.click(*at(9, 3))
    settle(p)
    p.click(NEAR % "unpoint")
    settle(p)
    t.same(p.evaluate("walkPaths()[0].pts"), [[3, 3], [9, 7]], "so does Remove point")
    p.mouse.click(*at(3, 3), button="right")
    settle(p)
    t.same(p.evaluate("walkPaths()[0].pts.length"), 2, "the last two stay")
    drag(p, at(4.5, 4), at(6.5, 4))
    t.same(p.evaluate("walkPaths()[0].pts"), [[5, 3], [11, 7]], "pulled anywhere else, all of it goes")
    p.keyboard.down("Alt")
    drag(p, at(11, 7), at(11.13, 7.21))
    p.keyboard.up("Alt")
    got = p.evaluate("walkPaths()[0].pts[1]")
    t.ok(abs(got[0] - 11.13) < 0.03 and abs(got[1] - 7.21) < 0.03, f"Alt puts it anywhere: {got}")
    p.keyboard.press("Escape")
    p.keyboard.press("Escape")
    p.keyboard.press("Escape")
    p.mouse.click(*at(8, 5.05))
    settle(p)
    t.same(p.evaluate("!!pathPicked()"), True, "a click on it chooses it")
    p.keyboard.press("Delete")
    settle(p)
    t.same([p.evaluate(PATHS), p.evaluate(WALKED)], [[], 0], "Delete takes it away, and the floor is back")
    t.same(p.errors, [], "no errors")


@check
def paths_have_a_typed_width(t):
    p, at = new_screen(t)
    draw_path(p, at, (3, 5), (11, 5))
    p.click(NEAR % "width")
    p.fill("#dlgInput", "1.4")
    p.keyboard.press("Enter")
    settle(p)
    t.same(p.evaluate("walkPaths()[0].w"), 1.4, "typed")
    t.same([p.evaluate(IN, [7, 5 + d]) for d in (-0.72, -0.68, 0.68, 0.72)], [False, True, True, False], "0.7 m to each side")
    t.ok("1.4 m wide" in p.inner_text("#selTools"), p.inner_text("#selTools"))
    p.keyboard.press("Control+z")
    settle(p)
    t.same(p.evaluate("walkPaths()[0].w"), 1, "one step")
    t.same(p.errors, [], "no errors")


@check
def paths_catch_on_walls_and_each_other(t):
    p, at = new_screen(t)
    p.evaluate("()=>{state.grid.lines=[{id:'a',a:[2,2],b:[12,2],t:.2},{id:'b',a:[2,2],b:[2,9],t:.2}];wallsChanged();}")
    draw_path(p, at, (2.55, 2.65), (9, 2.65))
    t.same(p.evaluate("walkPaths()[0].pts"), [[2.6, 2.6], [9.1, 2.6]], "its side along the face of the wall, 0.1 and 0.5 m from the middle of it")
    draw_path(p, at, (6, 7), (6, 2.7))
    t.same(p.evaluate("walkPaths()[1].pts[1]"), [6, 2.6], "and an end on the middle of another walkway")
    t.same(p.errors, [], "no errors")


@check
def paths_are_saved_and_opened_again(t):
    p = floor(t, 16, 10)
    p.evaluate("()=>{state.grid.lines=[{id:'w',a:[6,0.5],b:[6,9],t:.2}];}")
    p.evaluate(LAY, [[[[2, 3], [10, 3], [12, 7]], 1.2]])
    r = p.evaluate("""()=>{const o=JSON.parse(JSON.stringify(serializeProject())),s=deserialize(o);
      return [o.needs,JSON.stringify(s.grid.paths)===JSON.stringify(state.grid.paths),[...s.grid.cells].join('')===[...state.grid.cells].join(''),JSON.stringify(s.grid.pathUnder)===JSON.stringify(state.grid.pathUnder)];}""")
    t.same(r, [7, True, True, True], "a file says what it needs, and opens with the walkway and the same squares")
    p.evaluate("()=>{state.name='Mine';refreshAll();}")
    settle(p, 1200)
    p.reload()
    settle(p, 900)
    t.same(p.evaluate("[state.name,walkPaths().length,walkPaths()[0].w]"), ["Mine", 1, 1.2], "and it is there after a reload")
    got = p.evaluate("""()=>{const o=JSON.parse(JSON.stringify(serializeProject()));o.grid.paths.push({id:'x',pts:[[1,1]],w:1},{id:'y',pts:[[1,1],[1,'a']],w:1},{id:'z',pts:[[1,1],[4,1]],w:-1},null,7);o.grid.pathUnder.zz=9;return deserialize(o).grid.paths.length;}""")
    t.same(got, 1, "damaged ones are left out")
    p.evaluate("()=>{state.grid.paths=[];state.grid.lines=[];wallsChanged();}")
    t.same(p.evaluate("()=>{const o=serializeProject();return [o.needs||0,'paths' in o.grid,'pathUnder' in o.grid];}"), [0, False, False], "without one the file is as it was")


@check
def paths_leave_an_ordinary_file_alone(t):
    p = t.page()
    for kind in ("workshop", "yard"):
        p.evaluate("k=>loadExample(k)", kind)
        settle(p, 300)
        r = p.evaluate("""()=>{const a=JSON.stringify(contentOf(serializeProject()));const s=deserialize(JSON.parse(JSON.stringify(serializeProject())));const c=[...state.grid.cells].join('');layWalls();
          return [/paths|pathUnder|"needs"/.test(a),[...s.grid.cells].join('')===c,[...state.grid.cells].join('')===c,Object.keys(state.grid).sort().join()];}""")
        t.same(r, [False, True, True, "cellSize,cells,cols,rows,zones"], f"{kind}: as it was, painted walkways and all")


@check
def paths_are_in_saved_layouts(t):
    p = floor(t, 16, 10)
    put(p, ["bench", 4, 8, 0])
    p.evaluate(LAY, [[[[2, 3], [10, 3]], 1]])
    p.evaluate("()=>{saveSnapshot('First',true);state.grid.paths[0].pts[1]=[10,3.1];wallsChanged();}")
    r = p.evaluate("()=>{const sn=state.snapshots[0];return [inLayout(sn,()=>JSON.stringify(walkPaths()[0].pts)),sameAsNow(sn),needsOf(serializeProject())]}")
    t.same(r, ["[[2,3],[10,3]]", False, 7], "it keeps the walkway it was saved with, and knows that this one has moved")
    p.evaluate("()=>{state.grid.paths[0].pts[1]=[10,3];wallsChanged();}")
    t.same(p.evaluate("sameAsNow(state.snapshots[0])"), True, "put back, it is the same")
    p.evaluate("()=>{state.grid.paths=[];wallsChanged();}")
    t.same(p.evaluate("serializeProject().needs"), 7, "a project with one only in a saved layout still says so")
    t.same(p.errors, [], "no errors")


@check
def paths_go_with_the_drawing_when_it_changes_size(t):
    p = floor(t, 16, 10)
    p.evaluate(LAY, [[[[2, 3], [10, 3]], 1], [[[13, 8], [15, 8]], 1]])
    p.evaluate("resizeGrid(24,20)")
    t.same([p.evaluate(PATHS), p.evaluate(WALKED)], [[[[[2, 3], [10, 3]], 1]], 32], "one that is off a smaller drawing goes, the other stays")
    p.evaluate("floorMoved(4,2,40,30,(x,y,v)=>v)")
    t.same([p.evaluate(PATHS), p.evaluate(WALKED)], [[[[[4, 4], [12, 4]], 1]], 32], "all of the floor moved 2 m across and 1 m down")
    t.same(p.errors, [], "no errors")


@check
def paths_are_taken_whole_by_the_rubber(t):
    p, at = new_screen(t)
    p.evaluate(LAY, [[[[2, 3], [10, 3]], 1], [[[2, 7], [10, 7]], 1]])
    p.evaluate("()=>{setMode('paint');ui.paintVal=1;ui.paintShape='brush';ui.brush=1;}")
    drag(p, at(5.25, 2.75), at(6.25, 2.75))
    t.same([p.evaluate(PATHS), p.evaluate(WALKED)], [[[[[2, 7], [10, 7]], 1]], 32], "floor painted on one takes it, not the other")
    p.keyboard.press("Control+z")
    settle(p)
    t.same(p.evaluate("walkPaths().length"), 2, "one step")
    p.evaluate("()=>{goTraffic(2);setTool('walkway');ui.traffic.rub=true;fitZoom();}")
    settle(p, 300)
    x, y, m = p.evaluate("()=>{const r=cv.getBoundingClientRect();return [r.left,r.top,ui.px/state.grid.cellSize]}")
    drag(p, (x + 5.25 * m, y + 7 * m), (x + 6.25 * m, y + 7 * m))
    t.same(p.evaluate(PATHS), [[[[2, 3], [10, 3]], 1]], "and so does the rubber in the traffic plan")
    p.evaluate("()=>{goLayout();setMode('paint');ui.paintVal=4;}")
    settle(p, 300)
    p.evaluate("()=>{const g=state.grid;for(let x=6;x<14;x++)setCell(x,5);afterPaint();state.grid.paths=[];wallsChanged();}")
    t.same(p.evaluate(WALKED), 8, "painted green on top, those squares stay when the line goes")
    t.same(p.errors, [], "no errors")


@check
def paths_corners_are_parts_of_a_circle(t):
    p = floor(t, 16, 10)
    p.evaluate(LAY, [[[[3, 3], [9, 3], [9, 7]], 1]])
    # 1.5 m to the middle line, so about 7.5, 4.5: from 1 m to 2 m of that is walkway. d along the slant is d / 1.4142 across and up
    on = lambda d: p.evaluate(IN, [7.5 + d / math.sqrt(2), 4.5 - d / math.sqrt(2)])
    t.same([on(d) for d in (0.98, 1.02, 1.98, 2.02)], [False, True, True, False], "a metre wide all the way round")
    t.same([p.evaluate(COLOUR, [7.5 + d / math.sqrt(2), 4.5 - d / math.sqrt(2)]) for d in (0.95, 1.5, 2.05)], [WHITE, GREEN, WHITE], "and drawn so")
    radii = "[...pathCorners(walkPaths()[0]).values()].map(q=>Math.round(q.bend*1000)/1000)"
    for pts, w, r, why in (
        ([[3, 3], [9, 3], [9, 7]], 2, [3], "wider bends wider"),
        ([[3, 3], [4.2, 3], [4.2, 7]], 1, [1.2], "a short run at an end is all there is room for"),
        ([[3, 3], [6, 3], [6, 4.6], [9, 4.6]], 1, [0.8, 0.8], "one between two corners is shared"),
        ([[3, 3], [6, 3], [6, 3.8], [9, 3.8]], 1, [0, 0], "less than half a width and the inner side would fold: then it is square"),
        ([[3, 3], [9, 3], [3, 3.5]], 1, [0], "nor is there a bend straight back"),
        ([[3, 3], [6, 3], [9, 3]], 1, [], "straight on is no corner"),
    ):
        p.evaluate(LAY, [[pts, w]])
        t.same(p.evaluate(radii), r, why)
    p.evaluate(LAY, [[[[3, 3], [9, 3], [9, 7]], 1, {"sharp": [1]}]])
    t.same([p.evaluate(IN, q) for q in ([9.45, 2.55], [8.45, 3.55], [9.55, 2.5])], [True, False, False], "a sharp one is square")
    # a loop has a corner where it closes
    p.evaluate(LAY, [[[[3, 3], [9, 3], [9, 8], [3, 8], [3, 3]], 1]])
    t.same([p.evaluate(IN, q) for q in ([2.55, 2.55], [3.45, 3.45], [6, 3], [3, 5])], [False, True, True, True], "round there too")
    t.same(p.errors, [], "no errors")


@check
def paths_corners_are_made_sharp_and_round(t):
    p, at = new_screen(t)
    draw_path(p, at, (2, 3), (7, 3), (7, 7), (12, 7))
    p.mouse.click(*at(7, 7))
    settle(p)
    t.same(p.evaluate("[...document.querySelectorAll('#nearBar button')].map(b=>b.dataset.k)"), ["width", "sharp", "unpoint", "delete"], "four buttons at most")
    p.click(NEAR % "sharp")
    settle(p)
    t.same(p.evaluate("walkPaths()[0].sharp"), [2], "the corner chosen, not the other")
    t.ok("Round corner" in p.inner_text("#selTools").replace("\n", " "), p.inner_text("#selTools"))
    drag(p, at(4.5, 3), at(4.5, 5))
    t.same(p.evaluate("walkPaths()[0].sharp"), [3], "a point put in before it: it is still the same corner")
    t.same(p.evaluate("()=>JSON.stringify(deserialize(JSON.parse(JSON.stringify(serializeProject()))).grid.paths)===JSON.stringify(state.grid.paths)"), True, "it is saved")
    p.mouse.click(*at(4.5, 5), button="right")
    settle(p)
    t.same(p.evaluate("walkPaths()[0].sharp"), [2], "and taken out again")
    p.keyboard.press("Escape")
    p.mouse.click(*at(5, 3))
    settle(p)
    p.click(NEAR % "sharp")
    settle(p)
    t.same(p.evaluate("walkPaths()[0].sharp"), [1, 2], "with no corner chosen, all of them")
    p.click(NEAR % "sharp")
    settle(p)
    t.same(p.evaluate("walkPaths()[0].sharp||null"), None, "and round again")
    p.keyboard.press("Control+z")
    settle(p)
    t.same(p.evaluate("walkPaths()[0].sharp"), [1, 2], "one step each")
    draw_path(p, at, (9, 1), (13, 1), (13, 4), (9, 4), (9, 1), end=None)
    t.same(p.evaluate("[wt.on,pathLoops(walkPaths()[1])]"), [False, True], "a click on the first point closes a loop")
    drag(p, at(9, 1), at(8, 1))
    t.same(p.evaluate("walkPaths()[1].pts"), [[8, 1], [13, 1], [13, 4], [9, 4], [8, 1]], "which stays closed")
    p.mouse.click(*at(8, 1), button="right")
    settle(p)
    t.same(p.evaluate("walkPaths()[1].pts"), [[13, 1], [13, 4], [9, 4], [13, 1]], "also when that corner goes")
    t.same(p.errors, [], "no errors")


SAID = "()=>checkLayout(currentMap()).map(i=>i.text).filter(m=>/walkway/i.test(m))"


@check
def paths_are_stood_on_only_by_their_outline(t):
    p = floor(t, 16, 10)
    # at 45 degrees through 6,5, 1 m wide. The nearest corner of a 1 by 1 m bin is d from its middle line
    p.evaluate(LAY, [[[[3, 2], [9, 8]], 1]])
    for d, on in ((0.56, False), (0.44, True)):
        x, y = 6 + d / math.sqrt(2), 5 - d / math.sqrt(2)   # its bottom left corner
        p.evaluate("([x,y])=>{state.instances=[];mk('bin',x+.5,y-.5,0,{w:1,d:1});refreshAll();}", [x, y])
        b = p.evaluate("(m=>[m.x,m.y+1])(trueAt(state.instances[0]))")
        t.ok(abs(b[0] - x) + abs(b[1] - y) < 0.002, f"it stands where it was put: {b}")
        t.same(bool(p.evaluate(SAID)), on, f"a corner {d} m from the middle of a walkway 0.5 m to each side")
    t.ok("0.9 m of its 1 m is left there" in p.evaluate(SAID)[0], f"and how much is left: {p.evaluate(SAID)}")
    t.same(p.errors, [], "no errors")


@check
def paths_say_how_much_is_left(t):
    p = floor(t, 16, 10)
    p.evaluate(LAY, [[[[2, 5], [12, 5]], 1.5]])   # from 4.25 to 5.75
    left = "P=>{const l=pathLeft([P.map(q=>q.map(v=>v/state.grid.cellSize))]);return l&&Math.round(l.left*100)/100;}"
    box = lambda x0, y0, x1, y1: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
    t.same(p.evaluate(left, box(5, 3, 7, 4.75)), 1, "half a metre taken from one side of 1.5")
    t.same(p.evaluate(left, box(5, 4.6, 7, 5.2)), 0.55, "in the middle: the wider of the two sides, 0.35 and 0.55")
    t.same(p.evaluate(left, box(5, 4, 7, 6)), 0, "right across")
    t.same(p.evaluate(left, box(5, 2, 7, 4.2)), None, "beside it")
    p.evaluate(LAY, [[[[3, 2], [9, 8]], 1]])
    c, h = [6.5, 4.5], 0.4 * math.sqrt(2)   # a square turned 45 degrees, its near side 0.707 - 0.4 = 0.307 from the middle line
    t.same(p.evaluate(left, [[c[0], c[1] - h], [c[0] + h, c[1]], [c[0], c[1] + h], [c[0] - h, c[1]]]), 0.81, "on the slant: 0.5 and 0.307")
    t.same(p.errors, [], "no errors")


@check
def paths_are_walked_by_their_outline(t):
    p = floor(t, 20, 12)
    for deg in (0, 17, 30, 45, 63):
        c, s = 4.5 * math.cos(math.radians(deg)), 4.5 * math.sin(math.radians(deg))
        p.evaluate(LAY, [[[[10 - c, 6 - s], [10 + c, 6 + s]], 1]])
        r = p.evaluate("""()=>{const ev=evalFor(currentMap());return [ev.hasWalk,ev.fine>1,ev.walkNarrow.length];}""")
        t.same(r, [True, True, 0], f"{deg} degrees: a walkway, on fine squares, and a metre of it is not too narrow")
    t.same(p.errors, [], "no errors")


@check
def paths_are_in_the_print_and_what_changed_is_said(t):
    p = floor(t, 16, 10)
    p.evaluate(LAY, [[[[3, 2], [9, 8]], 1]])
    put(p, ["bench", 2, 8, 0])
    p.evaluate("()=>{const b=$('#optWalk');b.checked=false;b.dispatchEvent(new Event('change'));}")
    t.same(p.evaluate(COLOUR, [6, 5, {}]), GREEN, "a sheet shows it whatever View says")
    p.evaluate("()=>{saveSnapshot('One',true);state.grid.paths[0].w=1.02;wallsChanged();saveSnapshot('Two',true);}")
    t.same(p.evaluate("sameAsNow(state.snapshots[1])&&!sameAsNow(state.snapshots[0])"), True, "a width changed by 2 cm is a change")
    t.same(p.errors, [], "no errors")


@check
def paths_go_with_a_building(t):
    p = start(t)
    wid = p.evaluate(AREA, "Workshop")
    p.evaluate("id=>openPlace(id)", wid)
    settle(p, 500)
    p.evaluate("()=>{const g=state.grid,c=g.cellSize;const k=g.cells.indexOf(1),x=k%g.cols*c,y=Math.floor(k/g.cols)*c;g.paths=[{id:'in',pts:[[x+1,y+1],[x+6,y+1],[x+6,y+5]],w:1}];wallsChanged();}")
    pts = p.evaluate("walkPaths()[0].pts")
    r = p.evaluate("""id=>{const o=JSON.parse(JSON.stringify(buildingProject(id))),s=deserialize(o),g=s.places[0].storeys[0].s.grid;return [o.needs,g.paths,s.grid.paths||null];}""", wid)
    t.same(r, [7, [{"id": "in", "pts": pts, "w": 1}], None], "in the file of the building, on the floor it is on, and the file says what it needs")
    p.evaluate("()=>backToSite()")
    settle(p, 500)
    t.same(p.evaluate("[walkPaths().length,needsOf(serializeProject())]"), [0, 7], "not on the site outside, but the project knows")
    p.evaluate("id=>openPlace(id)", wid)
    settle(p, 500)
    t.same(p.evaluate("walkPaths()[0].pts"), pts, "and there on going in again")
    t.same(p.errors, [], "no errors")


@check
def paths_corner_button_shows_what_it_does(t):
    """Asked for by the owner: a small green path, sharp or bent, beside the corner that was clicked"""
    p = floor(t, 30, 20)
    p.evaluate("()=>{state.grid.paths=[{id:'w',pts:[[3,14.5],[12,14.5],[12,6],[23,6]],w:1.2}];layWalls();markBase();refreshAll();}")
    left, top, z = p.evaluate("()=>{const c=mainG.canvas.getBoundingClientRect();return [c.left,c.top,c.width/state.grid.cols/state.grid.cellSize]}")
    at = lambda x, y: (left + x * z, top + y * z)
    p.mouse.click(*at(7, 14.5))
    p.wait_for_timeout(250)
    for x, y in ((12, 14.5), (12, 6)):
        p.mouse.click(*at(x, y))
        p.wait_for_timeout(300)
        b = p.locator(".arc [data-k=sharp]").bounding_box()
        cx, cy = at(x, y)
        far = ((b["x"] + b["width"] / 2 - cx) ** 2 + (b["y"] + b["height"] / 2 - cy) ** 2) ** 0.5
        t.ok(far < 150, f"it is by the corner clicked, {far:.0f} points off")
        icon = lambda: p.eval_on_selector(".arc [data-k=sharp] use", "e=>e.getAttribute('href')")
        t.same(icon(), "#i-waysharp", "a round corner offers a sharp one")
        p.locator(".arc [data-k=sharp]").click()
        p.wait_for_timeout(250)
        t.same(icon(), "#i-waybend", "and a sharp one a bend")
    t.same(p.evaluate("state.grid.paths[0].sharp.slice().sort()"), [1, 2], "both are sharp now")
    t.same(p.errors, [], "no errors")


# one run each, by what they are: main along the top, a branch down from it
MAIN, BRANCH = [[[3, 3], [13, 3]], 1], [[[8, 3], [8, 8]], 1]
PTS = "walkPaths().map(p=>p.pts.map(q=>q.map(v=>Math.round(v*1000)/1000)))"


@check
def paths_joins_are_one_surface(t):
    p = floor(t, 20, 14)
    say = lambda *at: [p.evaluate(COLOUR, q) for q in at]
    edge = "22,163,74"
    p.evaluate(LAY, [MAIN, BRANCH])
    t.same(say([8, 3], [8, 3.47], [8, 3.52], [7.51, 5], [6, 3.48]), [GREEN] * 3 + [edge] * 2, "a T: no line across where the branch comes in, and the sides have theirs")
    p.evaluate(LAY, [[[[3, 3], [8, 3]], 1], [[[8, 3], [13, 3]], 2]])
    t.same(say([7.98, 3], [8.02, 3], [8.02, 3.75], [8.02, 2.25]), [GREEN, GREEN, edge, edge], "end to end and wider: no line across, and the shoulders are drawn")
    p.evaluate(LAY, [[[[3, 3], [8, 3]], 2], [[[8, 3], [8, 9]], 1]])
    t.same([p.evaluate(IN, q) for q in ([8.45, 2.05], [8.55, 2.05], [8.45, 3.5])], [True, False, True], "a corner of two widths is filled, square")
    # 2.4 m wide at a slant on to one of 1 m: 1.2 * sin would come out past its far side, at 3.5
    p.evaluate(LAY, [[[[2, 3], [14, 3]], 1], [[[8, 3], [11, 8]], 2.4]])
    t.same(p.evaluate("walkPaths().some(w=>pathPieces(w).some(P=>P.some(q=>q[1]*state.grid.cellSize<2.499)))"), False, "a wide one at a slant does not come out on the far side")
    t.same(p.evaluate("()=>surfaceEdges(walkPaths().flatMap(w=>pathPieces(w))).length"), 8, "eight sides in all: four of the main one, in five parts, and three of the other")
    t.same(p.errors, [], "no errors")


@check
def paths_joined_stay_together(t):
    p, at = new_screen(t, 20, 12)
    p.evaluate(LAY, [MAIN, BRANCH])
    p.mouse.click(*at(5, 3))
    settle(p)
    drag(p, at(5, 3), at(5, 5))
    t.same(p.evaluate(PTS), [[[3, 5], [13, 5]], [[8, 5], [8, 8]]], "the main one moved down: the branch is shorter")
    p.keyboard.press("Control+z")
    settle(p)
    t.same(p.evaluate(PTS), [MAIN[0], BRANCH[0]], "one step for both")
    drag(p, at(13, 3), at(13, 7))
    t.same(p.evaluate(PTS)[1], [[8, 5], [8, 8]], "its far end pulled down 4 m: halfway along, the branch is 2 m lower")
    p.keyboard.press("Control+z")
    settle(p)
    p.keyboard.press("Escape")
    p.mouse.click(*at(8, 6))
    settle(p)
    drag(p, at(8, 6), at(10, 6))
    t.same(p.evaluate(PTS), [MAIN[0], [[10, 3], [10, 8]]], "the branch slides along")
    drag(p, at(10, 6), at(10, 7))
    t.same(p.evaluate(PTS)[1], [[10, 3], [10, 9]], "pulled away it is longer, and joined still")
    drag(p, at(10, 5), at(11, 7), key="Control")
    t.same(p.evaluate(PTS)[1], [[11, 5], [11, 11]], "with Ctrl it comes off")
    drag(p, at(11, 5), at(9, 3.2))
    t.same(p.evaluate(PTS)[1], [[9, 3], [11, 11]], "its end dropped on the other joins it again")
    drag(p, at(9, 3), at(9, 6))
    t.same(p.evaluate(PTS), [MAIN[0], [[9, 6], [11, 11]]], "and dragged off it is off, and the other stays")
    t.same(p.errors, [], "no errors")


@check
def paths_that_share_an_end(t):
    p, at = new_screen(t, 20, 12)
    p.evaluate(LAY, [[[[3, 3], [8, 3]], 1], [[[8, 3], [8, 8]], 1]])
    p.mouse.click(*at(5, 3))
    settle(p)
    drag(p, at(8, 3), at(10, 4))
    t.same(p.evaluate(PTS), [[[3, 3], [10, 4]], [[10, 4], [8, 8]]], "the end they share goes for both")
    p.keyboard.press("Control+z")
    settle(p)
    drag(p, at(8, 3), at(6, 3), key="Control")
    t.same(p.evaluate(PTS), [[[3, 3], [6, 3]], [[8, 3], [8, 8]]], "with Ctrl only the one chosen")
    drag(p, at(6, 3), at(8, 3))
    p.mouse.click(*at(8, 3))
    settle(p)
    t.same(p.evaluate("[...document.querySelectorAll('#nearBar button')].map(b=>b.dataset.k)"), ["width", "detach", "unpoint", "delete"], "a joined end offers Detach")
    t.same(p.evaluate("()=>pathActs(pathPicked()).filter(a=>a[4]).map(a=>a[0])"), ["unpoint"], "Remove point keeps its place, grey, with only two ends")
    p.click(NEAR % "detach")
    settle(p)
    a, b = p.evaluate(PTS)
    t.ok(a[1][0] < 7.45 and a[1][1] == 3 and b == [[8, 3], [8, 8]], f"clear of the other, with a gap: {a}")
    t.same(p.evaluate("joinedHere(walkPaths()[0],1).length"), 0, "and not joined")
    t.same(p.errors, [], "no errors")


@check
def paths_join_on_a_bend(t):
    p, at = new_screen(t, 20, 12)
    p.evaluate(LAY, [[[[3, 3], [9, 3], [9, 9]], 1]])
    draw_path(p, at, (14, 3), (8.65, 3.45))
    # the bend is 1.5 m about 7.5, 4.5
    q = p.evaluate("walkPaths()[1].pts[1]")
    t.ok(abs(math.hypot(q[0] - 7.5, q[1] - 4.5) - 1.5) < 0.002, f"near a round corner it goes on the bend, not the point, which is off it: {q}")
    p.evaluate("()=>{ui.wall='p0';pathTool.at=1;PATH_ACTS.sharp();}")
    t.same(p.evaluate(PTS)[1][1], [9, 3], "made sharp: on its corner")
    p.evaluate("()=>{ui.wall='p0';pathTool.at=null;changePath(pathById('p0'),()=>dropPathRow(pathById('p0'),1),true);wallsChanged();}")
    q = p.evaluate("walkPaths()[1].pts[1]")
    t.same([round(v, 2) for v in q], [6, 6], "the corner taken away: at the nearest place on what is left")
    # a ring of three, each joined to the next: all of it holds
    p.evaluate(LAY, [MAIN, [[[3, 3], [3, 9]], 1], [[[3, 7], [10, 3]], 1]])
    p.evaluate("()=>changePath(pathById('p0'),()=>{pathById('p0').pts=[[3,4],[13,4]];})")
    t.same(p.evaluate(PTS), [[[3, 4], [13, 4]], [[3, 4], [3, 9]], [[3, 7.333], [10, 4]]], "a link between two that both change")
    t.same(p.evaluate("needsOf(serializeProject())"), 7, "a file with joins needs no newer version")
    t.same(p.errors, [], "no errors")


# a wall across at 6 m down with a 1 m door in it, its middle at 8 m, and the floor on both sides
DOOR = """(deg)=>{const a=(deg||0)*Math.PI/180,c=[8,6],u=[Math.cos(a),Math.sin(a)];state.grid.lines=[{id:'w',a:[c[0]-5*u[0],c[1]-5*u[1]],b:[c[0]+5*u[0],c[1]+5*u[1]],t:.2}];wallsChanged();
  window.door=mk('pedestrian',8,6,deg||0,{});putAtAngle(door,8,6,deg||0,true);refreshAll();}"""
SLIDE = "([x,y,deg])=>{pushUndo();putAtAngle(door,x,y,deg||0,true);refreshAll();}"


@check
def paths_end_at_a_door(t):
    p, at = new_screen(t, 20, 12)
    p.evaluate(DOOR)
    draw_path(p, at, (8, 10), (8.3, 6.2))
    t.same(p.evaluate(PTS), [[[8, 10], [8, 6]]], "let go near a door it goes to the middle of it")
    t.same(p.evaluate("[COLOUR]".replace("COLOUR", "doorSlivers().length")), [1], "and no line is drawn across it there")
    p.keyboard.press("Control+z")
    settle(p)
    draw_path(p, at, (12, 10), (8, 6.1))
    t.same(p.evaluate(PTS), [[[12, 10], [8, 7.5], [8, 6]]], "from the side: a point in front of the door, so that it comes in square")
    p.keyboard.press("Control+z")
    settle(p)
    draw_path(p, at, (12, 7.5), (8, 6.1))
    t.same(p.evaluate(PTS), [[[12, 7.5], [8, 7.5], [8, 6]]], "one right angle when that is all it needs")
    p.keyboard.press("Control+z")
    settle(p)
    draw_path(p, at, (8, 2), (8, 10))
    t.same(p.evaluate(PTS), [[[8, 2], [8, 10]]], "one drawn through a door is left as it is")
    t.same(p.errors, [], "no errors")


@check
def paths_follow_a_door(t):
    p, at = new_screen(t, 20, 12)
    p.evaluate(DOOR)
    p.evaluate(LAY, [[[[12, 9], [8, 9], [8, 6]], 1], [[[2, 2], [8, 2], [8, 6]], 1]])
    p.evaluate(SLIDE, [6.5, 6])
    t.same(p.evaluate(PTS), [[[12, 9], [6.5, 9], [6.5, 6]], [[2, 2], [6.5, 2], [6.5, 6]]], "the door slides 1.5 m: both sides follow, still square")
    p.keyboard.press("Control+z")
    settle(p)
    t.same(p.evaluate(PTS), [[[12, 9], [8, 9], [8, 6]], [[2, 2], [8, 2], [8, 6]]], "one step back for all")
    p.keyboard.press("Control+y")
    settle(p)
    t.same(p.evaluate(PTS)[0], [[12, 9], [6.5, 9], [6.5, 6]], "and on again")
    # two points only: one more is put in, and goes again when all is in line
    p.evaluate("()=>{putAtAngle(door=state.instances[0],8,6,0,true);refreshAll();}")
    p.evaluate(LAY, [[[[8, 11], [8, 6]], 1]])
    p.evaluate(SLIDE, [10, 6])
    t.same(p.evaluate(PTS), [[[8, 11], [10, 7.5], [10, 6]]], "the far end stays where it is")
    p.evaluate(SLIDE, [8, 6])
    t.same(p.evaluate(PTS), [[[8, 11], [8, 6]]], "slid back it is as it was")
    # the wall goes with the door in it
    p.evaluate("()=>{pushUndo();const h=wallGrip(lineById('w'),'all');wallGripTo(h,[3,7],[13,7]);wallGripDone(h);wallsChanged();}")
    t.same(p.evaluate(PTS), [[[8, 11], [8, 7]]], "a wall moved 1 m: the walkway is 1 m shorter")
    p.evaluate("()=>{state.grid.lines=[...state.grid.lines,{id:'v',a:[15,1],b:[15,11],t:.2}];wallsChanged();}")
    p.evaluate(SLIDE, [15, 5, 90])
    t.same(p.evaluate(PTS), [[[8, 11], [8, 7]]], "a door put in another wall, facing another way, leaves it where it is")
    t.same(p.errors, [], "no errors")


@check
def paths_square_to_a_slanted_door(t):
    p, at = new_screen(t, 20, 12)
    p.evaluate(DOOR, 30)
    n = [-math.sin(math.radians(30)), math.cos(math.radians(30))]
    draw_path(p, at, (12, 10.5), (8, 6.1))
    (_, k, e) = p.evaluate("walkPaths()[0].pts")
    t.ok(math.hypot(e[0] - 8, e[1] - 6) < 1e-5, f"at its middle: {e}")
    s = math.hypot(k[0] - 8, k[1] - 6)
    t.ok(abs((k[0] - 8) / s - n[0]) < 1e-4 and abs((k[1] - 6) / s - n[1]) < 1e-4, f"square to a wall at 30 degrees: {k}")
    t.same(p.errors, [], "no errors")


@check
def paths_follow_a_gate_dragged_by_mouse(t):
    p, at = new_screen(t, 20, 12)
    p.evaluate("""()=>{state.grid.lines=[{id:'f',a:[2,6],b:[16,6],t:.1,fence:true}];wallsChanged();window.door=mk('gate',8,6,0,{});putAtAngle(door,8,6,0,true);refreshAll();}""")
    draw_path(p, at, (8, 10), (8, 6.1))
    p.keyboard.press("Escape")
    drag(p, at(8, 6), at(11, 6))
    x = round(p.evaluate("middleOf(door)[0]"), 3)
    t.ok(x > 10, f"the gate slid along: {x}")
    t.same([p.evaluate(PTS)[0][0], p.evaluate(PTS)[0][-1]], [[8, 10], [x, 6]], "its walkway ends there now")
    p.keyboard.press("Control+z")
    settle(p)
    t.same(p.evaluate(PTS), [[[8, 10], [8, 6]]], "one Undo for the two")
    t.same(p.evaluate("needsOf(serializeProject())"), 7, "nothing more is kept in the file")
    t.same(p.errors, [], "no errors")


# the way through a door of the workshop, out to the site, in metres on the site: [its middle, one step out], and the same inside
DOORWAY = """id=>{const d=doorSpots(siteState()).find(d=>d.key.startsWith(id)&&d.wide<2),m=siteState().grid.cellSize,mid=midOf(areaOnSite(id)).map(v=>v*m),s=Math.sign((d.at[0]-mid[0])*d.n[0]+(d.at[1]-mid[1])*d.n[1]),e=doorSpots(placeOf(id).storeys[0].s).find(q=>q.key===d.key.split('/')[1]);
  return {at:d.at,out:d.n.map(v=>v*s),inn:e.at,into:e.n.map(v=>-v*s),key:e.key};}"""
# both walkways as they are, on the site: [[out of doors], [inside]]
BOTH = """id=>{const f=groundFloors(siteState()).find(f=>f.area&&f.area.id===id),r=q=>q.map(v=>Math.round(v*1000)/1000);return [walkPaths(siteState().grid).map(p=>p.pts.map(r)),walkPaths(f.s.grid).map(p=>p.pts.map(q=>r(f.site(...q))))];}"""


def spot_at(p, q):
    return p.evaluate("([x,y])=>{const r=cv.getBoundingClientRect(),m=ui.px/state.grid.cellSize;return [r.left+x*m,r.top+y*m]}", q)


@check
def paths_from_the_yard_into_a_building(t):
    p = start(t)
    p.evaluate("()=>{goLayout();fitZoom();}")
    settle(p, 400)
    wid = p.evaluate(AREA, "Workshop")
    w = p.evaluate(DOORWAY, wid)
    far = [w["at"][k] + w["out"][k] * 6 for k in (0, 1)]
    draw_path(p, lambda *q: spot_at(p, q), far, [w["at"][k] + w["out"][k] * 0.3 for k in (0, 1)])
    out = p.evaluate(BOTH, wid)[0]
    t.same([round(v, 3) for v in w["at"]], out[0][-1], "on the site it goes to the middle of the building's door")
    t.same(p.evaluate("undoStack.length>0&&!/no floor/.test(document.querySelector('#toast.show')?.textContent||'')"), True, "with nothing said about there being no floor")
    p.evaluate("id=>openPlace(id)", wid)
    settle(p, 1200)
    draw_path(p, lambda *q: spot_at(p, q), [w["inn"][k] + w["into"][k] * 0.3 for k in (0, 1)], [w["inn"][k] + w["into"][k] * 5 for k in (0, 1)])
    was = p.evaluate(BOTH, wid)
    t.same(was[1][0][0], was[0][0][-1], "the one inside starts where the one outside ends")
    # the door slides 1 m, from inside: both go with it
    along = [abs(w["into"][1]), abs(w["into"][0])]
    p.evaluate("([id,d])=>{pushUndo();const i=state.instances.find(i=>i.id===id),[x,y]=middleOf(i);putAtAngle(i,x-d[0],y-d[1],angleOf(i));refreshAll();}", [w["key"], along])
    now = p.evaluate(BOTH, wid)
    t.same(now[0][0][-1], [round(was[0][0][-1][k] - along[k], 3) for k in (0, 1)], "the one in the yard follows while the building is open")
    t.same(now[1][0][0], now[0][0][-1], "and they still meet")
    p.keyboard.press("Control+z")
    settle(p, 300)
    t.same(p.evaluate(BOTH, wid), was, "Undo in the building puts both back")
    p.evaluate("()=>backToSite()")
    settle(p, 1200)
    t.same(p.evaluate(BOTH, wid), was, "the same from the site")
    # the building is moved on the site
    p.evaluate("id=>{pushUndo();const a=state.traffic.areas.find(a=>a.id===id);a.y-=2;refreshAll();}", wid)
    now = p.evaluate(BOTH, wid)
    t.same([now[0][0][-1], now[0][0][0]], [now[1][0][0], was[0][0][0]], "a building moved: the yard's walkway reaches its door, from where it started")
    t.ok(now[0][0][-1] != was[0][0][-1], "which is somewhere else")
    p.keyboard.press("Control+z")
    settle(p, 300)
    t.same(p.evaluate(BOTH, wid), was, "one Undo")
    t.same(p.errors, [], "no errors")


@check
def paths_into_a_building_that_is_turned(t):
    p = start(t)
    wid = p.evaluate(AREA, "Store shed")
    p.evaluate("id=>{goLayout();state.traffic.areas.find(a=>a.id===id).turn=20;refreshAll();}", wid)
    r = p.evaluate("""id=>{const d=doorSpots().find(d=>d.key.startsWith(id)),s=siteDoors(areaOnSite(id))[0],m=state.grid.cellSize,f=groundFloors().find(f=>f.area&&f.area.id===id);
      const e=doorSpots(f.s).find(q=>d.key.endsWith(q.key));
      return [farApart(d.at,s.mid.map(v=>v*m)),farApart(f.site(...e.at),d.at),d.t,Math.round(Math.atan2(d.n[1],d.n[0])*180/Math.PI*10)/10];}""", wid)
    t.ok(r[0] <= r[2] / 2 + 0.01 and r[1] < 1e-9, f"the middle of the door, half a wall in from the edge: {r}")
    t.same(r[3] % 180, 20, "and the way through it is turned with the building")
    p.evaluate("""id=>{const d=doorSpots().find(d=>d.key.startsWith(id));state.grid.paths=[squareEnds({id:'o',pts:[[d.at[0]-6,d.at[1]],d.at.slice()],w:1})];wallsChanged();}""", wid)
    q = p.evaluate("walkPaths()[0].pts")
    t.same(len(q), 3, "it turns in front of the door")
    p.evaluate("id=>{pushUndo();state.traffic.areas.find(a=>a.id===id).turn=35;refreshAll();}", wid)
    r = p.evaluate("id=>{const d=doorSpots().find(d=>d.key.startsWith(id)),q=walkPaths()[0].pts,n=q.length-1,v=[q[n-1][0]-q[n][0],q[n-1][1]-q[n][1]];return [farApart(q[n],d.at),Math.abs(v[0]*d.n[1]-v[1]*d.n[0])];}", wid)
    t.ok(max(r) < 1e-4, f"turned 15 degrees more, it is at the door and square to it still: {r}")
    t.same(p.errors, [], "no errors")
