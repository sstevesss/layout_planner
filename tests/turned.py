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
    p.evaluate("()=>{goLayout();fitZoom();}")
    p.wait_for_timeout(400)
    x, y, m = p.evaluate("()=>{const r=cv.getBoundingClientRect();return [r.left,r.top,ui.px]}")
    p.mouse.click(x + 40 * m, y + 30 * m)
    p.wait_for_timeout(350)
    was = p.evaluate(SHED)
    inside = p.evaluate("JSON.stringify(withFloor(placeOf('shed').storeys[0].s,()=>serialize().instances))")
    p.evaluate("()=>{pickUpBuilding(areaOnSite('shed'));turnBuilding(30);}")
    t.ok("Turned 30° right" in p.inner_text("#selTools"), "said as it turns: " + p.inner_text("#selTools"))
    t.same(p.evaluate(SHED), was, "nothing changes until it is put down")
    p.keyboard.press("Enter")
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

BAY = """()=>{const s=blankState();s.name='Bays';s.grid=makeRectArea(60,40,.5,2,true);showState(s,true);goLayout();closeSide();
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
    t.ok([p.input_value('#bayCard [data-n=w]'), p.input_value('#bayCard [data-n=h]')] == ['6', '6'] and "30°" in p.inner_text("#bayCard"), "the card says so: " + p.inner_text("#bayCard"))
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


# ---------- the other areas ----------

YARD = """()=>{const s=blankState();s.name='Yard';s.grid=makeRectArea(80,60,1,2,false);
  s.traffic=fullTraffic({areas:[{id:'load',kind:'loading',name:'Loading',x:30,y:24,w:14,h:6,truck:'rigid'},{id:'see',kind:'driver',name:'Drivers',x:34,y:36,w:3,h:3}]});
  showState(s,true);goTraffic(3);fitZoom();}"""
AREA_OF = "id=>{const a=trafficNow().areas.find(a=>a.id===id);return a&&{...a}}"


def yard(t):
    p = t.page(width=1366, height=768)
    p.evaluate(YARD)
    p.wait_for_timeout(300)
    return p


@check
def turned_areas_see_the_same(t):
    """The loading area, the drivers and what stands between them, all turned together about one point: the view is the same"""
    p = yard(t)
    ok = "()=>sightLines().map(s=>[s.ok,s.views[0].count/s.views[0].seen.length])[0]"
    whole = """([deg,wall])=>{const c=[37,30],put=(id,kind,x,y,w,h,more)=>{const [mx,my]=turnPoint([x+w/2,y+h/2],c,deg);return {id,kind,x:mx-w/2,y:my-h/2,w,h,...(deg?{turn:deg}:{}),...more};};
      trafficEdit().areas=[put('load','loading',30,24,14,6,{truck:'rigid'}),put('see','driver',34,36,3,3),...(wall?[put('rack','racking',wall[0],32,wall[1],2,{tall:true})]:[])];refreshAll();}"""
    for name, wall, sees in (("nothing between", None, True), ("tall racking all along", [26, 22], False), ("tall racking past one end", [43, 8], True)):
        for deg in (0, 15, 45, -30, 90):
            p.evaluate(whole, [deg, wall])
            got = p.evaluate(ok)
            t.same(got[0], sees, f"{name}, at {deg} degrees: {got}")
            if wall is None:
                t.same(got[1], 1, f"{deg}: all of it is seen")
    # half hidden is about as much hidden at any angle
    part = []
    for deg in (0, 30, 45):
        p.evaluate(whole, [deg, [37, 12]])
        part.append(p.evaluate(ok)[1])
        t.ok(p.evaluate("()=>{const a=trafficNow().areas[0],v=sightLines()[0].views[0],h=hiddenSquares(a,v).length/areaSquares(a).length;return Math.abs(h-(1-v.count/v.seen.length))<.12}"), f"{deg}: what is drawn as hidden is what is hidden")
    t.ok(max(part) - min(part) < 0.2, f"part of it hidden, by 1 m squares: {part}")
    t.same(p.errors, [], "no errors")


@check
def turned_areas_by_hand(t):
    p = yard(t)
    p.mouse.click(*pixel(p, 32, 25.5))
    p.wait_for_timeout(150)
    t.ok(p.is_visible('#nearBar [data-t="turnArea"]') and not p.is_visible('#selTools [data-t="turnArea"]'), "Turn is beside it, and once")
    for _ in range(2):
        p.click('#nearBar [data-t="turnArea"]')
    a = p.evaluate(AREA_OF, "load")
    t.same([a["turn"], a["w"], a["h"], a["x"], a["y"]], [30, 14, 6, 30, 24], "two clicks are 30 degrees, about its middle")
    q = p.evaluate("()=>{const o=JSON.parse(JSON.stringify(serializeProject()));return [o.needs,deserialize(o).traffic.areas[0].turn]}")
    t.same(q, [4, 30], "it is saved, and says an older version can't show it")
    pull(p, p.evaluate("bayKnob(selThing())"), (37 + 9, 27 - 9))   # the handle, to 45 degrees up on the right
    t.same(p.evaluate(AREA_OF, "load")["turn"], 45, "the round handle turns it, by 15 degrees at a time")
    # beside a turned building it goes the way the building does
    p.evaluate("()=>{trafficEdit().areas.push({id:'b',kind:'building',x:48,y:22,w:10,h:8,turn:22});refreshAll();}")
    t.same(p.evaluate("bayAngle(24,selThing(),false)"), 22, "lined up with a turned building beside it")
    p.evaluate("undo()")
    t.same(p.evaluate(AREA_OF, "load")["turn"], 30, "Undo goes back")
    p.mouse.click(*pixel(p, 37, 27))
    p.keyboard.press("r")
    t.same(p.evaluate(AREA_OF, "load")["turn"], -60, "R turns it a quarter")
    p.click('#selTools [data-t="areaAngle"]')
    p.fill("#dlgInput", "90")
    p.click("#dlgOk")
    p.wait_for_timeout(150)
    a = p.evaluate(AREA_OF, "load")
    t.same([a.get("turn"), a["w"], a["h"]], [None, 6, 14], "at 90 degrees it is the box the other way round")
    p.evaluate("()=>{trafficEdit().areas.push({id:'b',kind:'building',x:48,y:22,w:10,h:8});refreshAll();selectThing('area','b');}")
    p.wait_for_timeout(150)
    t.ok(p.is_visible('#nearBar [data-t="turnArea"]'), "a building too, while the site is being edited")
    p.evaluate("setEditing(false)")
    t.ok(not p.is_visible('#nearBar [data-t="turnArea"]'), "and not once it is locked")
    t.same(p.errors, [], "no errors")


@check
def turned_areas_count_the_same(t):
    """Routes into them, over them and past them, and areas that reach through a wall or a door"""
    p = yard(t)
    said = "()=>trafficIssues(ui.lastEval).map(i=>i.key.split(':')[0]).filter(k=>['workthrough','unreached','parked','spark','small'].includes(k)).sort()"
    go = """([deg,kind,pts,more])=>{const c=[37,27],on=pts.map(q=>turnPoint(q,c,deg));const t=trafficEdit();
      t.areas=[{id:'load',kind,x:30,y:24,w:14,h:6,...(deg?{turn:deg}:{})},...(more||[]).map(([k,x,y,w,h],n)=>{const [mx,my]=turnPoint([x+w/2,y+h/2],c,deg);return {id:'m'+n,kind:k,x:mx-w/2,y:my-h/2,w,h,...(deg?{turn:deg}:{})};})];
      t.routes=[{id:'r',name:'Run',vehicle:'rigid',width:3,twoWay:true,pts:on}];refreshAll();}"""
    for name, kind, pts, more, want in (
            ("into it", "loading", [[15, 27], [32, 27]], None, []),
            ("through it", "loading", [[15, 27], [60, 27]], None, ["workthrough"]),
            ("past it", "loading", [[15, 38], [60, 38]], None, ["unreached"]),
            ("through parking", "parkcar", [[15, 27], [60, 27]], None, ["parked"]),
            ("hot work beside fuel", "hotwork", [[15, 38], [60, 38]], [["danger", 44, 24, 5, 6]], ["spark"]),
            ("hot work clear of fuel", "hotwork", [[15, 38], [60, 38]], [["danger", 46, 24, 5, 6]], [])):
        for deg in (0, 45, 20):
            p.evaluate(go, [deg, kind, pts, more])
            t.same(p.evaluate(said), want, f"{name}, at {deg} degrees")
    # an area that is turned, and a building
    p = start(t)
    p.evaluate(OUT)
    p.evaluate("()=>withFloor(placeOf('shed').storeys[0].s,()=>{for(let y=4;y<44;y++)for(let x=6;x<60;x++)state.grid.cells[y*state.grid.cols+x]=4;})")
    for name, area, n in (("no go over a corner", {"kind": "nogo", "x": 17, "y": 14, "w": 14, "h": 10, "turn": 45}, 1), ("no go only near it", {"kind": "nogo", "x": 10, "y": 8, "w": 14, "h": 6, "turn": -40}, 0),
                          ("plant working at the door", {"kind": "plantwork", "x": 16, "y": 25, "w": 12, "h": 8, "turn": 30}, 1), ("plant working at a wall", {"kind": "plantwork", "x": 36, "y": 12, "w": 12, "h": 9, "turn": 30}, 0)):
        p.evaluate("a=>{const t=trafficEdit();t.areas=t.areas.filter(a=>a.id==='shed').concat({id:'ng',name:'Dig',...a});refreshAll();}", area)
        a, b = p.evaluate(ACROSS), (p.evaluate(IN), p.evaluate(ACROSS), p.evaluate(OUT))[1]
        t.same([len(a), a], [n, b], f"{name}: the same from both sides")
    t.same(p.errors, [], "no errors")


@check
def turned_bay_keeps_what_is_by_its_edge(t):
    """Two of round 8's testers: Set angle did nothing, and things by the edge stayed behind as the bay was turned"""
    from angles import MAKE
    p = t.page(width=1366, height=768)
    p.evaluate("()=>{closeModals();const s=blankState();s.grid=makeRectArea(30,16,0.5,0,false);showState(s,true);}")
    p.evaluate(MAKE)
    p.evaluate("""()=>{state.zones.push({id:'z1',name:'Bay 1',color:'#0ea5e9'});layBay('z1',{x:8,y:8,w:14,h:12},boxSquares({x:8,y:8,w:14,h:12}));
      mk('bench',7,7,0);[4.6,6.6,8.6,10.6].forEach(x=>mk('shelf',x,9.75,0));fitZoom();refreshAll();openBayCard('z1',false,false);}""")
    where = """()=>state.instances.map(i=>{const [x,y]=unturned(state.zones[0].box||bayShape('z1'),middleOf(i).map(v=>v/.5)),b=state.zones[0].box||bayShape('z1');return [+((x-b.x)*.5).toFixed(2),+((y-b.y)*.5).toFixed(2)]})"""
    was = p.evaluate(where)
    for deg in range(15, 90, 15):
        p.click('#bayCard [data-b="right"]')
        now = p.evaluate(where)
        t.same([p.evaluate("state.zones[0].box.turn"), p.evaluate("bayThings('z1').length")], [deg, 5], f"all of it is in the bay at {deg} degrees")
        t.ok(all(abs(a - b) < 0.02 for g, w in zip(now, was) for a, b in zip(g, w)), f"each where it was in the bay at {deg} degrees: {now} {was}")
    p.click('#bayCard [data-b="right"]')
    t.same(p.evaluate("[state.zones[0].box||null,bayThings('z1').length]"), [None, 5], "and all the way round")
    # typed, with the button and not only with Enter
    for _ in range(6):
        p.evaluate("undo()")
    p.evaluate("()=>openBayCard('z1',false,false)")
    p.click('#bayCard [data-b="angle"]')
    p.fill("#dlgInput", "20")
    p.click("#dlgOk")
    p.wait_for_timeout(150)
    t.same([p.evaluate("state.zones[0].box&&state.zones[0].box.turn"), p.is_visible("#bayCard")], [20, True], "the Set angle button turns it, and its card stays")
    p.click('#bayCard [data-b="del"]')
    t.ok("bay" in p.inner_text("#dlgMsg") and "stays" in p.inner_text("#dlgMsg"), "says what goes and what stays: " + p.inner_text("#dlgMsg"))
    p.click("#dlgOk")
    p.wait_for_timeout(400)
    t.same(p.evaluate("[state.zones.length,state.instances.length]"), [0, 5], "the bay goes, the things stay")
    p.click("#toast button")
    p.wait_for_timeout(150)
    t.same(p.evaluate("[state.zones.length,state.zones[0]?.box?.turn]"), [1, 20], "Undo is right there in the message")
    t.same(p.errors, [], "no errors")
