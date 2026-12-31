"""Buildings that are turned (24d-turned.js): what is true of one does not change with the way it faces."""
import math

from places import DOOR, PUT, SITE

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


IN, OUT = "()=>{openPlace('shed');endZoom();}", "()=>{backToSite();endZoom();}"
TURN = "d=>{const a=siteState().traffic.areas.find(a=>a.id==='shed');if(d)a.turn=d;else delete a.turn;refreshAll();}"
SHED = "()=>JSON.stringify(Object.entries(areaOnSite('shed')).sort())"
CODES = "()=>checkLayout().map(i=>i.code.split(':')[0]).filter(c=>c.startsWith('reach')).sort()"
ACROSS = "()=>acrossIssues().map(i=>[i.key.split(':')[0],i.mark]).sort()"


def start(t):
    """The shed is 10 to 40 m across and 10 to 30 m down before it is turned, with a 4 m door in its left wall, 17 to 21 m down"""
    p = t.page(width=1366, height=768)
    p.evaluate(SITE)
    p.evaluate("()=>{const t=state.traffic;t.areas=t.areas.filter(a=>a.id==='shed');Object.assign(t.areas[0],{x:25,y:20});refreshAll();}")
    p.evaluate(IN)
    p.evaluate("a=>(" + DOOR + ")(a)", 9)
    return p


def spot(p, x, y):
    """a place beside the shed as it was first drawn, wherever it is now"""
    return p.evaluate("([x,y])=>turnedWith(areaOnSite('shed'),[x,y])", [x, y])


@check
def turned_reaches_the_same_through_its_door(t):
    p = start(t)
    p.evaluate("a=>(" + PUT + ")(...a)", ["Press", 3, 10, 3])
    p.evaluate(OUT)
    p.evaluate(MK)
    got = {}
    for deg in (0, 37, 90, 180, -120):
        p.evaluate(TURN, deg)
        seen = []
        for x, y in ((23.6, 29), (23.6, 23.5), (21, 29)):   # just outside the door, beside the door, and further off
            p.evaluate("([[x,y],d])=>{const i=state.instances[0];putAtAngle(i,x,y,d);refreshAll();}", [spot(p, x, y), deg])
            out = p.evaluate(CODES)
            p.evaluate(IN)
            seen.append([out, p.evaluate(CODES)])
            p.evaluate(OUT)
        got[deg] = seen
        t.same(seen, [[["reach-in"], ["reach-out"]], [[], []], [[], []]], f"at {deg} degrees: only what is in front of the door, said on both sides")
    t.same(p.errors, [], "no errors")


MK = """()=>{const p=LIBRARY.find(l=>l.key==='pallet'),t=libType(p,1,1,1,'Skip');state.types.push(t);
  const it={id:'skip',typeId:t.id,x:0,y:0,r:0,placed:true,pinned:false};state.instances.push(it);putAtAngle(it,5,5,0);refreshAll();}"""


@check
def turned_areas_and_routes_agree_from_both_sides(t):
    p = start(t)
    p.evaluate(OUT)
    said = {}
    for deg in (0, 90, 41):
        p.evaluate(TURN, deg)
        ends = [spot(p, 15, 29), spot(p, 25, 29)]
        p.evaluate("([a,b])=>{const t=trafficEdit();t.routes=[{id:'r',name:'Truck run',vehicle:'van',width:3.5,twoWay:true,pts:[a,b]}];refreshAll();}", ends)
        t.same(p.evaluate("routesAtDoors('shed').length"), 1, f"at {deg} degrees the route comes to its door")
        t.ok(not p.evaluate("trafficIssues(ui.lastEval).some(i=>i.key.startsWith('solid'))"), f"{deg}: and does not run into the building: " + str(p.evaluate("trafficIssues(ui.lastEval).map(i=>i.text)")))
        p.evaluate(IN)
        p.evaluate("()=>{state.instances=state.instances.filter(i=>i.typeId==='door');state.types=state.types.filter(q=>q.id==='door');}")
        p.evaluate("a=>(" + PUT + ")(...a)", ["Crate", 3.5, 10])
        inside = p.evaluate(ACROSS)
        p.evaluate(OUT)
        outside = p.evaluate(ACROSS)
        t.same([k for k, _ in inside], ["into"], f"{deg}: a crate just inside is in its way")
        t.same(inside, outside, f"{deg}: said the same from both sides")
        said[deg] = [k for k, _ in inside]
        # an area over a corner of it, by 3 m, reaches in; by the edge it doesn't
        p.evaluate("()=>{withFloor(placeOf('shed').storeys[0].s,()=>{for(let y=4;y<44;y++)for(let x=6;x<60;x++)state.grid.cells[y*state.grid.cols+x]=4;});trafficEdit().routes=[];}")
        r = p.evaluate("areaRound(areaOnSite('shed'))")
        for lap, n in ((8, 1), (0, 0)):
            p.evaluate("([x,y,w,h])=>{const t=trafficEdit();t.areas=t.areas.filter(a=>a.id!=='ng').concat({id:'ng',kind:'nogo',name:'Dig',x,y,w,h});refreshAll();}",
                       [max(0, math.floor(r["x"]) - 8 + 0), math.floor(r["y"]), 8 + (lap + 6 if lap and deg % 90 else lap), math.ceil(r["h"])])
            a, b = p.evaluate(ACROSS), (p.evaluate(IN), p.evaluate(ACROSS), p.evaluate(OUT))[1]
            t.same([len(a), a], [n, b], f"{deg}: no go over it by {lap} m, the same from both sides")
        p.evaluate("()=>{const t=trafficEdit();t.areas=t.areas.filter(a=>a.id!=='ng');withFloor(placeOf('shed').storeys[0].s,()=>{state.grid.cells=state.grid.cells.map(v=>v===4?1:v);});refreshAll();}")
    t.same(p.errors, [], "no errors")


@check
def turned_by_hand_and_kept(t):
    p = start(t)
    p.evaluate(OUT)
    p.evaluate("()=>{chooseScreen(true);goLayout();fitZoom();}")
    p.wait_for_timeout(400)
    x, y, m = p.evaluate("()=>{const r=cv.getBoundingClientRect();return [r.left,r.top,ui.px]}")
    p.mouse.click(x + 40 * m, y + 30 * m)
    p.wait_for_timeout(350)
    was = p.evaluate(SHED)
    inside = p.evaluate("JSON.stringify(withFloor(placeOf('shed').storeys[0].s,()=>serialize().instances))")
    p.click('#selTools [data-b="move"]')
    for _ in range(2):
        p.click('#selTools [data-b="right"]')
    t.ok("Turned 30° right" in p.inner_text("#selTools"), "said as it turns: " + p.inner_text("#selTools"))
    t.same(p.evaluate(SHED), was, "nothing changes until it is put down")
    p.click('#selTools [data-b="put"]')
    p.wait_for_timeout(200)
    a = p.evaluate("areaOnSite('shed')")
    t.same([a["turn"], a["x"], a["y"], a["w"], a["h"]], [30, 25, 20, 30, 20], "turned about its middle, the same size")
    t.same(p.evaluate("JSON.stringify(withFloor(placeOf('shed').storeys[0].s,()=>serialize().instances))"), inside, "nothing inside has changed")
    t.ok("turned" in p.inner_text("#toast"), p.inner_text("#toast"))
    # squares under it: as many as its size, within its edge
    n = p.evaluate("areaSquares(areaOnSite('shed')).length")
    t.ok(abs(n - 600) < 15, f"it takes 600 m²: {n}")
    # saved, read back, and refused by a version that would put it square
    q = p.evaluate("()=>{const o=JSON.parse(JSON.stringify(serializeProject()));const s=deserialize(o);return [o.needs,s.traffic.areas.find(a=>a.id==='shed').turn]}")
    t.same(q, [3, 30], "it is kept in the file, which says what it needs")
    p.evaluate("()=>openPlace('shed')")
    p.wait_for_timeout(900)
    t.ok(p.evaluate("!!site.at && !document.querySelector('#zoomOver')"), "going in works, and the movement ends")
    p.evaluate("()=>backToSite()")
    p.wait_for_timeout(900)
    p.evaluate("()=>{undo();}")
    t.same(p.evaluate(SHED), was, "one Undo puts it back")
    # a quarter turn lies on the grid
    p.evaluate("()=>{pickUpBuilding(areaOnSite('shed'));}")
    p.keyboard.press("r")
    p.keyboard.press("Enter")
    p.wait_for_timeout(200)
    r = p.evaluate("areaRound(areaOnSite('shed'))")
    t.ok([r["w"], r["h"]] == [20, 30] and r["x"] % 1 == 0 and r["y"] % 1 == 0, f"R turns it a quarter, on the grid: {r}")
    t.same(p.errors, [], "no errors")
