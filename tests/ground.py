"""Ground: what a yard is made of (src/js/03d-ground.js). It lies under everything, takes up no room, and goes with the file.

    python tests/check.py ground
"""
from tryout4 import settle

CHECKS = []


def check(fn):
    fn.__name__ = "ground_" + fn.__name__
    CHECKS.append(fn)
    return fn


def page(t, **kw):
    p = t.page(**{"width": 1366, "height": 768, **kw})
    p.evaluate("()=>{closeModals();goLayout();fitZoom()}")
    settle(p, 200)
    p.click("#strip [data-tool3=ground]")
    settle(p, 200)
    return p


def at(p, x, y):
    """a place in metres, on the screen"""
    return p.evaluate("([x,y])=>{const r=cv.getBoundingClientRect(),k=ui.px/state.grid.cellSize;return [r.left+x*k,r.top+y*k]}", [x, y])


def drag(p, a, b):
    p.mouse.move(*at(p, *a)); p.mouse.down(); p.mouse.move(*at(p, *b), steps=6); p.mouse.up()


PTS = "state.ground.map(q=>q.pts)"
PLAN = "(()=>{const o=JSON.parse(JSON.stringify(serializeProject()));delete o.ground;delete o.needs;delete o.savedAt;return JSON.stringify(o)})()"


@check
def drawn_moved_and_taken_away(t):
    p = page(t)
    was = p.evaluate(PLAN)
    p.click("[data-kind=gravel]")
    drag(p, (3, 3), (7, 6))
    t.same(p.evaluate("state.ground.map(q=>[q.kind,q.pts])"), [["gravel", [[3, 3], [7, 3], [7, 6], [3, 6]]]], "a box is dragged out, in metres")
    drag(p, (7, 6), (8, 7))
    t.same(p.evaluate(PTS), [[[3, 3], [7, 3], [8, 7], [3, 6]]], "a corner is pulled by itself")
    drag(p, (5, 3), (5, 2))
    t.same(p.evaluate(PTS), [[[3, 3], [5, 2], [7, 3], [8, 7], [3, 6]]], "a side is pulled out into a new corner")
    p.mouse.click(*at(p, 5, 2), button="right")
    t.same(p.evaluate(PTS), [[[3, 3], [7, 3], [8, 7], [3, 6]]], "a right-click takes a corner out")
    p.click("#groundPick")
    drag(p, (5, 4), (6, 5))
    t.same(p.evaluate(PTS), [[[4, 4], [8, 4], [9, 8], [4, 7]]], "picked up in the middle, all of it moves")
    p.click("[data-kind=earth]")
    t.same(p.evaluate("state.ground[0].kind"), "earth", "and it can be made something else")
    p.keyboard.press("Control+z"); p.keyboard.press("Control+z")
    t.same(p.evaluate("[state.ground[0].kind,state.ground[0].pts[0]]"), ["gravel", [3, 3]], "Undo, one step at a time")
    p.keyboard.press("Control+y")
    p.mouse.click(*at(p, 6, 5)); p.keyboard.press("Delete")
    t.same(p.evaluate("[state.ground,serializeProject().needs>=10]"), [None, False], "Delete takes it away, and older versions can open the file again")
    t.same(p.evaluate(PLAN), was, "nothing else on the plan changed")


@check
def a_road_point_by_point(t):
    p = page(t)
    p.click("[data-kind=road]"); p.click("[data-strip='1']")
    p.fill("#groundWide", "2"); p.keyboard.press("Tab")
    for x, y in ((3, 8), (8, 8), (8, 4), (12, 4), (12, 4)):
        p.mouse.click(*at(p, x, y)); settle(p, 40)
    t.same(p.evaluate("state.ground.map(({id,...q})=>q)"), [{"kind": "road", "pts": [[3, 8], [8, 8], [8, 4], [12, 4]], "w": 2, "soft": True}], "clicked point by point, and the last twice ends it")
    t.same(p.evaluate("[[5,8.9],[5,9.2],[12.5,4]].map(q=>onGround(state.ground[0],q))"), [True, False, False], "as wide as was said")
    p.fill("#groundWide", "3"); p.keyboard.press("Tab")
    t.same(p.evaluate("state.ground[0].w"), 3, "made wider")
    p.keyboard.press("Escape")
    p.click("[data-strip='0']"); p.click("[data-kind=grass]")
    for x, y in ((3, 3), (6, 3), (6, 5)):
        p.mouse.click(*at(p, x, y)); settle(p, 40)
    p.keyboard.press("Escape")
    t.same(p.evaluate("[state.ground.length,grounding(),gt.draft]"), [1, True, None], "Escape drops what is half drawn and keeps the tool")
    for x, y in ((3, 3), (6, 3), (6, 5), (3, 3)):
        p.mouse.click(*at(p, x, y)); settle(p, 40)
    t.same(p.evaluate("state.ground[1].pts.length"), 3, "a click on the first corner closes an area")


@check
def goes_with_the_file_and_the_floor(t):
    p = page(t)
    p.evaluate("()=>{state.ground=readGround([{kind:'hard',pts:[[2,2],[6,2],[6,5]],soft:1},{kind:'road',pts:[[1,1],[9,1]],w:3},{kind:'lava',pts:[[2,2],[6,2],[6,5]]},{kind:'grass',pts:[[2,2],[6,2]]},{kind:'grass',pts:[[2,'a'],[6,2],[3,3]]}]);groundChanged()}")
    t.same(p.evaluate("state.ground.map(q=>q.kind)"), ["hard", "road"], "what is damaged or not known is left out")
    t.same(p.evaluate("(()=>{const o=JSON.parse(JSON.stringify(serializeProject())),s=deserialize(o);return [o.needs,JSON.stringify(s.ground)===JSON.stringify(state.ground)]})()"), [10, True], "the same out of a file, which older versions refuse")
    t.ok(p.evaluate("!projectEmpty()"), "a project with only ground in it is not an empty one")
    # a version kept and put back
    p.evaluate("()=>{state.traffic=cleanTraffic({routes:[{id:'r1',vehicle:'car',pts:[[2,2],[9,2]]}]},state.grid.cols,state.grid.rows);saveSnapshot('A',true);state.traffic=undefined}")
    p.evaluate("()=>{restoreSnapshot(state.snapshots[0].id)}"); settle(p, 200)
    if p.evaluate("dlgOpen()"):
        p.click("#dlgOk"); settle(p, 200)
    t.same(p.evaluate("[state.traffic.routes.length,state.ground.map(q=>q.kind)]"), [1, ["hard", "road"]], "a version put back leaves the ground as it is")


@check
def only_a_look_until_something_drives_on_it(t):
    p = page(t)
    dot = "(()=>{const c=baseCanvas.getContext('2d'),k=baseCanvas.width/(state.grid.cols*state.grid.cellSize);return [...c.getImageData(Math.round(6.27*k),Math.round(5.27*k),1,1).data].slice(0,3)})()"
    p.evaluate("()=>{state.ground=readGround([{kind:'grass',pts:[[2,2],[12,2],[12,10],[2,10]]}]);ui.showGrid=false;groundChanged()}")
    settle(p, 60)
    usual = p.evaluate(dot)
    p.evaluate("()=>{const r=$('#groundShow');r.value=100;r.dispatchEvent(new Event('input'))}"); settle(p, 60)
    full = p.evaluate(dot)
    t.ok(sum(full) < sum(usual) < 760, f"stronger when slid up: {usual} then {full}")
    p.evaluate("()=>{const r=$('#optGround');r.checked=false;r.dispatchEvent(new Event('change'))}"); settle(p, 60)
    t.same(p.evaluate(dot), [255, 255, 255], "switched off, the floor is plain white")
    says = "trafficIssues().filter(i=>/^(soft|water)/.test(i.key)).map(i=>i.text)"
    route = "(v)=>{state.traffic=cleanTraffic({routes:[{id:'r1',name:'Way',vehicle:v,width:2,twoWay:false,pts:[[4,12],[20,12]]}]},state.grid.cols,state.grid.rows)}"
    for kind, vehicle, words in (("grass", "forklift", ["‘Way’ goes over grass."]), ("gravel", "forklift", ["‘Way’ goes over gravel."]), ("gravel", "semi", []), ("earth", "semi", ["‘Way’ goes over bare earth."]),
                                 ("hard", "forklift", []), ("grass", "car", []), ("water", "car", ["‘Way’ goes through water."])):
        p.evaluate(route, vehicle); p.evaluate("k=>{state.ground[0].kind=k}", kind)
        t.same(p.evaluate(says), words, f"{vehicle} on {kind}, with the ground not even shown")
    p.evaluate("()=>{state.ground=readGround([{kind:'grass',pts:[[2,2],[12,2],[12,10],[2,10]]},{kind:'road',pts:[[1,6],[12,6]],w:3}])}"); p.evaluate(route, "forklift")
    t.same(p.evaluate(says), [], "a road laid over the grass carries it")


@check
def the_same_tool_in_the_traffic_plan(t):
    p = page(t)
    p.click("#btnTraffic"); settle(p, 200)
    p.click("[data-kind=hard]"); drag(p, (3, 3), (7, 6))
    t.same(p.evaluate("[state.ground.length,trafficView()]"), [1, True], "drawn without leaving the traffic plan")
    p.keyboard.press("Escape"); p.keyboard.press("Escape"); settle(p, 200)
    p.click("#strip [data-tool3=ground]"); settle(p, 200)
    t.ok(p.evaluate("grounding()&&!$('#groundPanel').classList.contains('hidden')"), "and it starts from there as well")
    p.keyboard.press("Escape"); settle(p, 200)
    t.same(p.evaluate("ui.mode"), "traffic", "and Escape goes back to it")
    t.ok(p.evaluate("keyEntries(fullTraffic(state.traffic),[]).some(k=>k[0]==='Hardstand')"), "it is in the key of the printed plan")
    t.ok(p.evaluate("[...document.querySelectorAll('#groundPanel button,#groundPanel input,#groundShow')].every(e=>(e.textContent||e.getAttribute('aria-label')||e.labels?.[0]?.textContent||'').trim())"), "everything in the panel has a name")
