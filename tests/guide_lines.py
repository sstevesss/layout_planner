"""Guide lines, and things that line up with them or with a crooked wall."""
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


ROOM = """()=>{closeModals();chooseScreen(true);const s=blankState();s.grid=makeRectArea(20,12,.5,4,true);showState(s,true);}"""
THINGS = "()=>{mk('bench',8,6,0);mk('table',8,9,0).placed=false;mk('rack',8,11,0);refreshAll();fitZoom();}"


def room(t):
    p = t.page()
    p.evaluate(ROOM)
    p.evaluate(MAKE)
    p.evaluate(THINGS)
    settle(p, 400)
    x, y, m = p.evaluate("()=>{const r=cv.getBoundingClientRect();return [r.left,r.top,ui.px/state.grid.cellSize]}")
    return p, lambda a, b: (x + a * m, y + b * m)


@check
def guides_are_counted_from_what_they_start_on(t):
    p, at = room(t)
    p.evaluate("()=>{const b=state.instances[0];putPlace(b,placeAtAngle(b,8,6,20));refreshAll();}")
    c = p.evaluate("()=>{const c=outlineNow(state.instances[0])[1];return c.map(v=>v*state.grid.cellSize)}")
    p.click('#strip [data-tool3="room"]')
    p.click("#roomGuide")
    # 30 degrees from the bench, which is at 20: 50 on the page
    way = lambda d, n, o: (o[0] + n * math.cos(math.radians(d)), o[1] + n * math.sin(math.radians(d)))
    e = way(51, 4.03, c)
    p.mouse.click(*at(c[0] + .05, c[1] - .05))
    p.mouse.click(*at(*e))
    settle(p)
    g = p.evaluate("guides().map(l=>({a:l.a,b:l.b,from:l.from,n:lineLong(l),deg:guideTurn(l),page:lineAngle(l)}))")
    t.ok(len(g) == 1 and math.dist(g[0]["a"], c) < 1e-3, f"it starts at the corner: {g}")
    t.ok(g and abs(g[0]["page"] - 50) < 0.01 and g[0]["deg"] == 30 and abs(g[0]["n"] - 4) < 0.01, f"4 m, 30 degrees from the bench: {g}")
    # carries on from the end, square to the first
    f = way(-40, 3, g[0]["b"])
    p.mouse.click(*at(*f))
    settle(p)
    h = p.evaluate("guides().map(l=>({a:l.a,deg:guideTurn(l),n:lineLong(l)}))")
    t.ok(len(h) == 2 and math.dist(h[1]["a"], g[0]["b"]) < 1e-3 and h[1]["deg"] == 270 and abs(h[1]["n"] - 3) < 0.01, f"the next one, from its end and counted from it: {h}")
    p.keyboard.press("Escape")
    p.keyboard.press("Escape")
    settle(p)
    t.same(p.evaluate("[wt.on,guides().length]"), [False, 2], "Esc stops drawing")
    was = p.evaluate("JSON.stringify(guides())")
    p.evaluate("()=>{const b=state.instances[0];pushUndo();putPlace(b,placeAtAngle(b,14,9,0));refreshAll();}")
    t.same(p.evaluate("JSON.stringify(guides())"), was, "it stays when the bench goes")
    t.same(p.errors, [], "no errors")


@check
def guides_turn_and_hold_things(t):
    p, at = room(t)
    p.evaluate("()=>{addGuide([12,4],[12+8*Math.cos(Math.PI/6),8],0);ui.guide=null;updateSelTools();render();}")
    bench = "()=>{const i=state.instances[0];return [angleOf(i),middleOf(i)]}"
    side = "()=>{const l=guides()[0],i=state.instances[0];return Math.min(...outlineNow(i).map(q=>Math.abs(alongLine(l,q.map(v=>v*state.grid.cellSize)).side)))}"
    near = (12 + 4 * math.cos(math.radians(30)) + .7 * math.sin(math.radians(30)), 4 + 2 - .7 * math.cos(math.radians(30)))
    drag(p, at(8, 6), at(*near))
    t.same(p.evaluate(bench)[0], 30, "it turned to match")
    t.ok(p.evaluate(side) < 1e-3, "and its side is on the line")
    t.same(p.evaluate("checkLayout().filter(i=>i.level==='error').length"), 0, "nothing is wrong with that")
    p.keyboard.press("Control+z")
    settle(p)
    p.keyboard.down("Alt")
    drag(p, at(8, 6), at(*near))
    p.keyboard.up("Alt")
    t.same(p.evaluate(bench)[0], 0, "with Alt it does not")
    p.keyboard.press("Control+z")
    settle(p)
    # put down new
    p.evaluate("()=>{startPlacing(state.instances[1].typeId)}")
    p.mouse.move(*at(near[0] - .1, near[1]))
    p.mouse.move(*at(*near))
    p.mouse.click(*at(*near))
    settle(p)
    t.same(p.evaluate("angleOf(state.instances[1])"), 30, "one being put down turns too")
    # hidden, it holds nothing
    p.evaluate("()=>{const b=state.instances[1];b.placed=false;$('#optGuides').checked=false;$('#optGuides').dispatchEvent(new Event('change'));refreshAll();}")
    drag(p, at(8, 6), at(*near))
    t.same(p.evaluate(bench)[0], 0, "a hidden line holds nothing")
    t.same(p.errors, [], "no errors")


@check
def guides_a_bench_matches_a_crooked_wall(t):
    p, at = room(t)
    p.evaluate("()=>{addWallLine([12,4],[12+8*Math.cos(Math.PI/6),8],.2);ui.wall=null;updateSelTools();render();}")
    near = (12 + 4 * math.cos(math.radians(30)) + .9 * math.sin(math.radians(30)), 4 + 2 - .9 * math.cos(math.radians(30)))
    drag(p, at(8, 6), at(*near))
    got = p.evaluate("()=>{const l=wallLines().at(-1),i=state.instances[0];return [angleOf(i),Math.min(...outlineNow(i).map(q=>Math.abs(alongLine(l,q.map(v=>v*state.grid.cellSize)).side))),checkLayout().filter(x=>x.level==='error').map(x=>x.text)]}")
    t.ok(got[0] % 180 == 30 and abs(got[1] - .1) < 1e-3, f"flat against its face: {got}")
    t.same(got[2], [], "and that is allowed")
    t.same(p.errors, [], "no errors")


@check
def guides_are_not_part_of_the_plan(t):
    p, at = room(t)
    look = "()=>JSON.stringify([[...state.grid.cells],checkLayout().map(i=>i.text),evalFor(null).total||0])"
    was = p.evaluate(look)
    p.evaluate("()=>{addGuide([6,4],[16,12],0);}")
    t.same(p.evaluate(look) == was, True, "nothing is blocked, said or counted")
    p.evaluate("()=>{const o=JSON.parse(JSON.stringify(serialize()));window.back=deserialize(o).guides;}")
    t.same(p.evaluate("JSON.stringify(back)===JSON.stringify(readGuides(guides()))"), True, "saved and opened")
    t.same(p.evaluate("readGuides([{a:[1,2]},{a:[1,'x'],b:[2,2]},null,{a:[1,1],b:[1,1]}]).length"), 0, "damaged ones are left out")
    # chosen, dragged by its end, typed, taken away
    p.mouse.click(*at(12.25, 9))
    settle(p)
    t.ok("Guide line" in p.inner_text("#selTools"), "a click chooses it: " + p.inner_text("#selTools"))
    drag(p, at(16, 12), at(16, 4))
    g = p.evaluate("[guides()[0].a,guides()[0].b]")
    t.ok(g[0] == [6, 4] and math.dist(g[1], [16, 4]) < 0.01, f"dragged by its end: {g}")
    p.click('#selTools [data-g="length"]')
    p.fill("#dlgInput", "5")
    p.keyboard.press("Enter")
    settle(p)
    p.click('#selTools [data-g="angle"]')
    p.fill("#dlgInput", "37")
    p.keyboard.press("Enter")
    settle(p)
    t.same(p.evaluate("[+lineLong(guides()[0]).toFixed(4),guideTurn(guides()[0])]"), [5, 37], "typed")
    ink = "o=>{const c=document.createElement('canvas');c.width=900;c.height=600;drawScene(c.getContext('2d'),20,{items:itemsFor(null,false),...o});const d=c.getContext('2d').getImageData(0,0,900,600).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]===124&&d[i+1]===58&&d[i+2]===237)n++;return n;}"
    n = [p.evaluate(ink, {}), p.evaluate(ink, {"guides": True})]
    t.ok(n[0] == 0 and n[1] > 20, f"on the sheet only when asked for: {n}")
    t.same(p.evaluate("[exportOpts().guides,$('#exGuides').checked]"), [False, False], "and that is off to begin with")
    p.keyboard.press("Delete")
    settle(p)
    t.same(p.evaluate("guides().length"), 0, "Delete takes it away")
    p.keyboard.press("Control+z")
    settle(p)
    t.same(p.evaluate("guides().length"), 1, "Undo brings it back")
    t.same(p.errors, [], "no errors")
