"""Doors shared between a building and the site, and routes that go through them.

    python tests/check.py doors
"""
from places import SITE

CHECKS = []
SPOT = "([x,y])=>{const r=cv.getBoundingClientRect();return [r.left+x*ui.px,r.top+y*ui.px]}"
ISSUES = "allTrafficIssues().map(i=>i.key.split(':')[0])"


def check(fn):
    CHECKS.append(fn)
    return fn


def with_door(t):
    p = t.page()
    p.evaluate(SITE)
    p.evaluate("()=>{ui.traffic.sel={kind:'area',id:'shed'};renderTraffic();}")
    p.evaluate("openSide('t3')")
    p.click("#tpDoor")
    p.click("#dlgOk")   # a roller door
    p.mouse.click(*p.evaluate(SPOT, [25, 29.4]))   # just inside the bottom edge, which is at 30
    return p


@check
def doors_line_up(t):
    p = with_door(t)
    d = p.evaluate("allSiteDoors().map(d=>[d.side,d.wide,Math.abs(d.mid[0]-25)<=0.5,d.mid[1]])")
    t.same(d, [["bottom", 4, True, 30]], "the door is where it was clicked, 4 m wide, on the edge")
    p.evaluate("()=>{openPlace('shed');endZoom();}")
    t.same(p.evaluate("()=>{const i=state.instances[0],ro=getRots(typeOf(i))[i.r];return [i.placed,ro.cells.every(([x,y])=>state.grid.cells[(i.y+y)*state.grid.cols+i.x+x]===2),errorsOf(checkLayout()).length]}"), [True, True, 0], "inside it is in the wall, with nothing to fix")
    p.evaluate("()=>{pushUndo();state.instances[0].x+=10;refreshAll();backToSite();endZoom();}")
    t.ok(29.5 <= p.evaluate("allSiteDoors()[0].mid[0]") <= 30.5, "moved 5 m inside, it moves 5 m on the site")
    p.evaluate("()=>{undo();endZoom();undo();endZoom();}")
    t.same(p.evaluate("state.instances.length"), 0, "undo takes the door away again")
    t.same(p.errors, [], "no errors")


@check
def doors_let_routes_in(t):
    p = with_door(t)
    p.evaluate("()=>{pushUndo();trafficEdit().routes.push({id:'q',name:'Forklift',vehicle:'forklift',width:2,twoWay:true,often:20,pts:[[25,62],[25,30]]});refreshAll();}")
    got = p.evaluate(ISSUES)
    t.ok("solid" not in got and "deadend" not in got, f"a route may end at the door: {got}")
    p.evaluate("()=>{state.traffic.routes[0].pts[1]=[25,25];refreshAll();}")
    t.ok("deadend" not in p.evaluate(ISSUES), "nor is one drawn a little further in told it has nowhere to turn")
    p.evaluate("()=>{state.traffic.routes[0].pts[1]=[25,20];refreshAll();}")
    t.ok("solid" in p.evaluate(ISSUES), "but not drive on through the building")
    p.evaluate("()=>{state.traffic.routes[0].pts=[[35,62],[35,30]];refreshAll();}")
    t.ok("solid" in p.evaluate(ISSUES) or "deadend" in p.evaluate(ISSUES), "nor end at the wall beside it")
    p.evaluate("()=>{state.traffic.routes[0].pts=[[25,62],[25,30]];refreshAll();openPlace('shed');endZoom();}")
    t.ok("carry" in p.evaluate(ISSUES), "inside, it offers to carry the route on")
    p.evaluate("allTrafficIssues().find(i=>i.key.startsWith('carry')).fix.run()")
    p.evaluate("()=>{ui.traffic.draft.pts.push([20,20]);finishDraft();}")
    t.same(p.evaluate("(r=>[r.name,r.vehicle,r.twoWay,r.often,r.from])(state.traffic.routes[0])"), ["Forklift", "forklift", True, 20, "q"], "the same route, the same trips")
    got = p.evaluate(ISSUES)
    t.ok("carry" not in got and "wall" not in got, f"it is carried on, through the open door: {got}")
    # trips changed on either side are changed on both
    p.evaluate("()=>{pushUndo();state.traffic.routes[0].often=35;refreshAll();backToSite();endZoom();}")
    t.same(p.evaluate("state.traffic.routes[0].often"), 35, "changed inside, changed on the site")
    p.evaluate("()=>{pushUndo();state.traffic.routes[0].often=12;refreshAll();const o=serializeProject();showState(deserialize(JSON.parse(JSON.stringify(o))),true);openPlace('shed');endZoom();}")
    t.same(p.evaluate("[state.traffic.routes[0].often,state.traffic.routes[0].from]"), [12, "q"], "and the other way, also after saving and opening")
    p.evaluate("()=>{backToSite();endZoom();pushUndo();state.traffic.routes=[];refreshAll();openPlace('shed');endZoom();}")
    t.same(p.evaluate("[state.traffic.routes.length,state.traffic.routes[0].from===undefined]"), [1, True], "without the site route, the one inside stays on its own")
    t.same(p.errors, [], "no errors")


@check
def doors_one_way_out(t):
    p = with_door(t)
    p.evaluate("()=>{pushUndo();trafficEdit().routes.push({id:'q',name:'Out',vehicle:'forklift',width:2,twoWay:false,pts:[[25,30],[25,62]]});refreshAll();openPlace('shed');endZoom();}")
    p.evaluate("allTrafficIssues().find(i=>i.key.startsWith('carry')).fix.run()")
    p.evaluate("()=>{window.door=ui.traffic.draft.pts[0].join();ui.traffic.draft.pts.push([20,20]);finishDraft();}")
    t.same(p.evaluate("state.traffic.routes[0].pts[1].join()===door"), True, "one-way out: it is driven towards the door")
