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


# ---------- bays ----------

BAY = """()=>{const s=blankState();s.name='Bays';s.grid=makeRectArea(60,40,.5,2,true);showState(s,true);chooseScreen(true);goLayout();closeSide();
  const p=LIBRARY.find(l=>l.key==='bench')||LIBRARY[0],t=libType(p,1,1,2,'Bench');state.types.push(t);
  [['b1',7,6],['b2',9,8]].forEach(([id,x,y],n)=>{const it={id,typeId:t.id,x:0,y:0,r:0,placed:true,pinned:false};state.instances.push(it);putAtAngle(it,x,y,0);});
  const sq=[];for(let y=8;y<20;y++)for(let x=10;x<22;x++)sq.push([x,y]);addBay(sq,'Bay 1');fitZoom();}"""
MIDS = "()=>state.instances.map(i=>[...middleOf(i),angleOf(i)].map(v=>Math.round(v*100)/100))"
BOX = "()=>state.zones.map(z=>z.box||null)"
COUNT = "()=>baySquares(state.zones[0].id).length"


def bays(t):
    p = t.page(width=1366, height=768)
    p.evaluate(BAY)
    p.wait_for_timeout(250)
    return p


def pixel(p, x, y):
    """a point of the floor, in squares, on the screen"""
    return p.evaluate("([x,y])=>{const r=cv.getBoundingClientRect();return [r.left+x*ui.px,r.top+y*ui.px]}", [x, y])


def pull(p, a, b, alt=False):
    p.mouse.move(*pixel(p, *a))
    p.mouse.down()
    if alt:
        p.keyboard.down("Alt")
    p.mouse.move(*pixel(p, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2), steps=3)
    p.mouse.move(*pixel(p, *b), steps=3)
    p.mouse.up()
    if alt:
        p.keyboard.up("Alt")
    p.wait_for_timeout(80)


@check
def turned_bay_with_what_is_in_it(t):
    p = bays(t)
    was, before = p.evaluate(MIDS), p.evaluate("JSON.stringify(serializeProject().zones)")
    t.ok("box" not in before and p.evaluate("serializeProject().needs||0") < 3, "a bay on the grid is saved as it always was")
    for _ in range(2):
        p.click('#bayCard [data-b="right"]')
    # the middle of the bay is at 8, 7 m
    c, s = math.cos(math.pi / 6), math.sin(math.pi / 6)
    want = [[round(8 + (x - 8) * c - (y - 7) * s, 2), round(7 + (x - 8) * s + (y - 7) * c, 2), 30] for x, y, _ in was]
    got = p.evaluate(MIDS)
    t.ok(all(abs(a - b) < 0.02 for g, w in zip(got, want) for a, b in zip(g, w)), f"what stands in it turned about the middle of the bay: {got} {want}")
    t.same(p.evaluate(BOX), [{"x": 10, "y": 8, "w": 12, "h": 12, "turn": 30}], "its box is the same size, turned")
    t.ok(abs(p.evaluate(COUNT) - 144) <= 4, f"it is as many squares as it was, near enough: {p.evaluate(COUNT)}")
    t.ok("6 × 6 m" in p.inner_text("#bayCard") and "30°" in p.inner_text("#bayCard"), "the card says so: " + p.inner_text("#bayCard"))
    q = p.evaluate("()=>{const o=JSON.parse(JSON.stringify(serializeProject()));const s=deserialize(o);return [o.needs,s.zones[0].box.turn,s.grid.zones.filter(Boolean).length===state.grid.zones.filter(Boolean).length]}")
    t.same(q, [3, 30, True], "saved and read back")
    p.click('#bayCard [data-b="more"]')
    boxes = p.evaluate(BOX)
    t.ok(len(boxes) == 2 and boxes[1]["turn"] == 30 and abs(math.hypot(boxes[1]["x"] - 10, boxes[1]["y"] - 8) - 12) < 0.001, f"another the same goes right beside it: {boxes}")
    t.same(p.evaluate("state.instances.filter(i=>i.placed).length"), 4, "with the same things")
    t.ok(p.evaluate("!checkLayout().some(i=>i.severity==='error')"), "and nothing is wrong with it")
    for _ in range(3):
        p.evaluate("undo()")
    t.same([p.evaluate(MIDS), p.evaluate("JSON.stringify(serializeProject().zones)")], [was, before], "Undo takes each step back")
    # all the way round comes back to squares
    p.evaluate("()=>openBayCard(state.zones[0].id,false,false)")
    for _ in range(6):
        p.click('#bayCard [data-b="right"]')
    t.same([p.evaluate(BOX), p.evaluate(COUNT)], [[None], 144], "a quarter turn is squares again")
    t.same(p.errors, [], "no errors")


@check
def turned_bay_pulled_moved_and_drawn_exactly(t):
    p = bays(t)
    knob = p.evaluate("bayKnob(bayShape(bay.id))")
    pull(p, knob, (21.5, 7.5))   # from straight up to up and to the right
    a = p.evaluate(BOX)[0]
    t.ok(a and a["turn"] == 45, f"the round handle turns it, by 15 degrees at a time: {a}")
    # the right hand side, 2 m out: the other side stays
    side = lambda x: p.evaluate("x=>{const b=bayShape(bay.id);return turnedWith(b,[x<0?b.x:b.x+b.w,b.y+b.h/2])}", x)
    left, right = side(-1), side(1)
    pull(p, right, (right[0] + 4 * math.cos(math.pi / 4), right[1] + 4 * math.sin(math.pi / 4)))
    b = p.evaluate(BOX)[0]
    t.same([round(b["w"], 3), round(b["h"], 3), b["turn"]], [16, 12, 45], "pulled 2 m wider")
    t.ok(math.dist(left, side(-1)) < 0.001, "and the other side has not moved")
    # exactly, with Alt
    free = p.evaluate("()=>{const b=bayShape(bay.id);return turnedWith(b,[b.x+b.w-1.5,b.y+b.h-1.5])}")
    pull(p, free, (free[0] + 1.3, free[1] + 0.7), alt=True)
    c = p.evaluate(BOX)[0]
    t.ok(abs(c["x"] - b["x"] - 1.3) < 0.12 and abs(c["y"] - b["y"] - 0.7) < 0.12, f"with Alt it goes exactly there: {b} {c}")
    p.evaluate("()=>{closeBayCard();setSnap(false);}")
    p.evaluate("startBay()")
    pull(p, (38.3, 10.4), (50.7, 18.8))
    d = p.evaluate(BOX)[1]
    t.ok(d and abs(d["w"] - 12.4) < 0.15 and abs(d["h"] - 8.4) < 0.15 and "turn" not in d, f"with Snap off a bay is exactly the box drawn: {d}")
    # painting on it makes it squares
    p.evaluate("()=>{closeBayCard();const k=state.grid.zones.indexOf(2),was=state.grid.zones.slice();state.grid.zones[k]=0;baysPainted(was);refreshAll();}")
    t.same(p.evaluate("[!!state.zones[0].box,!!state.zones[1].box]"), [True, False], "painted on, it is its squares, and the other is left")
    t.same(p.errors, [], "no errors")


@check
def turned_bay_along_a_crooked_wall(t):
    p = bays(t)
    # a wall at 20 degrees below the bay
    p.evaluate("()=>{const g=state.grid,a=20*Math.PI/180;g.lines=[{id:'w',a:[4,12],b:[4+14*Math.cos(a),12+14*Math.sin(a)],t:.2}];layWalls();refreshAll();}")
    t.same(p.evaluate("bayAngle(22,bayShape(state.zones[0].id),false)"), 20, "near the way a wall goes, it goes that way")
    p.evaluate("()=>{openBayCard(state.zones[0].id,false,false);turnBay(20);}")
    # flush with the wall: its lower side 10 cm off the middle line of the wall
    on = p.evaluate("""()=>{const b=bayShape(bay.id),l=state.grid.lines[0],low=turnedWith(b,[b.x+b.w/2,b.y+b.h]).map(v=>v*.5),d=alongLine(l,low).side;
      const a=20*Math.PI/180;const go=s=>({...b,x:b.x-Math.sin(a)*s/.5,y:b.y+Math.cos(a)*s/.5});const off=Math.abs(d)-.1;return [boxFits(go(off),new Set([1])),boxFits(go(off+.05),new Set([1])),off>0,bayTo(b,b,go(off),true,true)];}""")
    t.same(on, [True, False, True, True], "it goes right up to the wall and no further")
    # what must stay in the bay, flush in its corner: by the outline, not by squares
    p.evaluate("""()=>{const z=state.zones[0],b=z.box,t0=state.types[0];t0.zoneId=z.id;t0.zoneStrict=true;const it=state.instances[0],q=typeOf(it),r=trueShape(q,getRots(q)[0]).box,w=(r[2]-r[0])/2,h=(r[3]-r[1])/2;
      const at=turnedWith(b,[b.x+w,b.y+h]).map(v=>v*.5);putAtAngle(it,at[0],at[1],b.turn);refreshAll();}""")
    zone = "()=>checkLayout().filter(i=>i.code==='zone').length"
    t.same(p.evaluate(zone), 0, "a bench flush in a corner of the bay is in it")
    p.evaluate("()=>{const it=state.instances[0],m=middleOf(it);putAtAngle(it,m[0]-.3,m[1]-.3,angleOf(it));refreshAll();}")
    t.same(p.evaluate(zone), 1, "one 30 cm out is not")
    p.evaluate("()=>{closeBayCard();goBay({kind:'zone',id:state.zones[0].id});}")
    p.wait_for_timeout(900)
    t.ok(p.evaluate("ui.focus && inBay(state.instances[1])"), "going into it works")
    t.same(p.errors, [], "no errors")
