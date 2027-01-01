"""On a truck route, the ground the truck covers and what is in its way (25e-truck-room.js). The sums have checks of their own in swept_path.py"""
import re

from places import SITE
from traffic import build, plan, route
from traffic_site import at
from using import settle

CHECKS = []
SAYS = "()=>[...document.querySelectorAll('#tpRoomSays p')].map(e=>e.textContent)"
HITS = "()=>{const r=shownRoom();return r?truckRoom(r).hits.map(o=>o.said):null;}"
NEAR = "()=>truckRoom(shownRoom()).near.map(o=>o.said)"
PICK = "([n,on])=>{setMode('traffic');selectThing('route',trafficNow().routes[n].id);ui.truckRoom.on=on;trafficChanged();}"


def check(fn):
    CHECKS.append(fn)
    return fn


def yard(t, boxes=(), put=(), vehicle="semi", pts=((8, 100), (80, 100), (80, 8)), two=False, L=60, W=60):
    """A floor 60 x 60 m on half metre squares, and a truck that goes along the bottom and turns left up the right-hand side"""
    p = build(t, boxes, put, L=L, W=W)
    route(p, [list(q) for q in pts], width=4, two=two, vehicle=vehicle)
    settle(p)
    return p


def says(p):
    settle(p, 100)
    return p.evaluate(SAYS)


@check
def truck_room_from_the_button_to_the_words(t):
    # the bench is 5 m in from both roads: clear of them, and under the trailer as it cuts in
    p = yard(t, [["Bench 2", 2, 2, 1]], [["Bench 2", 66, 86]])
    saved = plan(p)
    p.evaluate(PICK, [0, False])
    t.same(p.evaluate(HITS), None, "nothing until it is asked for")
    p.click("#nearBar [data-t=room]")
    settle(p, 100)
    t.same(p.get_attribute("#nearBar [data-t=room]", "aria-pressed"), "true", "the button shows it is on")
    words = says(p)
    t.same(words[0], "The semi-trailer cuts the corner and hits ‘Bench 2’.", "one line, in plain words")
    t.ok("sharper than it can steer" in words[1], "a square corner is sharper than it can steer, and that is said")
    t.ok(words[-1].startswith("A guide, from typical sizes: a semi-trailer, 20 m long."), "called a guide: " + words[-1])
    t.ok(not re.search("safe|complian|standard", " ".join(words).lower()), "promises nothing")
    t.same(plan(p), saved, "the plan is as it was")
    # a small truck gets round the same corner
    p.evaluate("changeThing(r=>r.vehicle='van')")
    t.ok(says(p)[0].startswith("Nothing found in its way"), "a van gets round: " + says(p)[0])
    t.ok("we do not have this vehicle’s own, so it is worked out as a small rigid truck, 6.4 m" in says(p)[-1], "the nearest we know, and it says so")
    p.evaluate("changeThing(r=>r.vehicle='forklift')")
    t.same([p.locator("#nearBar [data-t=room]:not([aria-disabled])").count(), p.evaluate(HITS), p.evaluate("$('#tpRoomRow').classList.contains('hidden')")], [0, None, True], "not offered for a forklift")


@check
def truck_room_to_spare_and_both_ways(t):
    # a straight road: the truck is 2.5 m wide, its side 1.25 m from the line. The box starts 1.5 m from it
    p = yard(t, [["Box", 2, 2, 1]], [["Box", 48, 101]], pts=((8, 100), (100, 100)))
    p.evaluate(PICK, [0, True])
    t.same([p.evaluate(HITS), p.evaluate(NEAR)], [[], ["‘Box’"]], "a quarter of a metre off it")
    t.same(says(p)[0], "The semi-trailer comes closer than 0.5 m to ‘Box’.", "said as that")
    p.evaluate("()=>{const e=$('#tpRoomGap');e.value='0.2';e.onchange({target:e});}")
    t.same(says(p)[0], "Nothing found in its way, with 0.2 m to spare.", "with less to spare it is clear")
    # both ways along a bend it cuts in further along on the way back as well
    p.evaluate("()=>{const r=trafficEdit().routes[0];r.pts=[[8,100],[80,100],[80,8]];refreshAll();}")
    area = "()=>{const r=truckRoom(shownRoom());return r.drives.length;}"
    one = p.evaluate(area)
    p.evaluate("changeThing(r=>r.twoWay=true)")
    t.same([one, p.evaluate(area)], [1, 2], "two-way is driven both ways")
    p.evaluate("changeThing(r=>r.reverse=true)")
    t.ok(any("Backing in takes more room" in s for s in says(p)), "backing in is not worked out, and that is said")


@check
def truck_room_by_true_shapes(t):
    """Walls as lines, a fence, doors in them, a thing at an angle and a barrier"""
    p = yard(t, [["Box", 8, 1, 1]], pts=((8, 60), (110, 60)))
    p.evaluate(PICK, [0, True])
    wall = "([a,b,f])=>{state.grid.lines=[{id:'w',a,b,t:.2,...(f?{fence:true}:{})}];wallsChanged();refreshAll();}"
    # the road is at 30 m down. A wall that ends 1.3 m from its middle is missed, one that ends at 1.2 m is hit: the same squares
    p.evaluate("ui.truckRoom.gap=0")
    for end, want in ((28.7, []), (28.8, ["a wall"])):
        p.evaluate(wall, [[30.1, 10], [30.1, end], False])
        settle(p)
        t.same(p.evaluate(HITS), want, f"a wall that ends at {end} m")
    p.evaluate(wall, [[30, 10], [36, 50], True])
    settle(p)
    t.same(says(p)[0], "The semi-trailer hits a fence.", "a fence across it")
    for wide, want in ((4, []), (2, ["a wall"])):
        p.evaluate(wall, [[30, 10], [30, 50], False])
        p.evaluate("""w=>{state.types=state.types.filter(x=>x.placement!=='wall');state.instances=state.instances.filter(i=>state.types.some(x=>x.id===i.typeId));
          const k=LIBRARY.find(l=>l.key==='roller'),q=libType(k,w,k.d,1,'Door '+w);state.types.push(q);syncInstances(q,false);const i=state.instances.find(i=>i.typeId===q.id);i.placed=true;putAtAngle(i,30,30,90,true);refreshAll();}""", wide)
        settle(p)
        t.ok(p.evaluate("!!lineOf(state.instances.find(i=>typeOf(i).placement==='wall'))"), "the door is in the wall")
        t.same(p.evaluate(HITS), want, f"through a door {wide} m wide")
    p.evaluate("()=>{state.grid.lines=[];wallsChanged();const i=state.instances.find(i=>i.label==='Box'||typeOf(i).name==='Box');i.placed=true;putAtAngle(i,40,27.5,0);refreshAll();}")
    settle(p)
    t.same(p.evaluate(HITS), [], "a long box beside the road")
    p.evaluate("()=>{const i=state.instances.find(i=>typeOf(i).name==='Box');putAtAngle(i,40,27.5,45);refreshAll();}")
    settle(p)
    t.same(p.evaluate(HITS), ["‘Box’"], "turned 45 degrees its end is in the road")
    p.evaluate("()=>{state.instances.forEach(i=>i.placed=false);trafficEdit().barriers.push({id:'b',pts:[[70,50],[70,58]]});refreshAll();}")
    settle(p)
    t.same(p.evaluate(HITS), ["‘Barrier 1’"], "a barrier")


@check
def truck_room_sees_past_the_open_floor(t):
    """The shed is 10 to 40 m across and 10 to 30 m down the site"""
    p = t.page()
    p.evaluate(SITE)
    # nothing inside has been drawn: all of the building is solid. Gone into, it has walls and a floor, and its walls are what is hit
    shut = "()=>solidsAround().list.map(o=>o.said).filter(s=>/Shed/.test(s))"
    t.same(p.evaluate(shut), ["‘Shed’"], "a building with no inside is solid")
    p.evaluate("()=>{openPlace('shed');endZoom();backToSite();endZoom();}")
    p.evaluate("""()=>{pushUndo();const cs=state.grid.cellSize,k=v=>v/cs;trafficEdit().routes.push({id:'by',name:'By',vehicle:'semi',width:4,twoWay:false,pts:[[k(2),k(20)],[k(50),k(20)]]});
      trafficEdit().areas.push({id:'tank',kind:'solid',name:'Tank',x:k(44),y:k(19),w:k(2),h:k(2)});refreshAll();}""")
    settle(p)
    p.evaluate(PICK, [0, True])
    got = p.evaluate(HITS)
    t.ok("‘Tank’" in got and any(re.fullmatch("a wall of .+", s) for s in got), f"out on the site it finds the walls inside: {got}")
    p.evaluate("()=>{openPlace('shed');endZoom();}")
    settle(p)
    p.evaluate("()=>{const g=state.grid,cs=g.cellSize,f=floorsAround().here,y=(f.oy+10)/cs;trafficEdit().routes.push({id:'out',name:'Out',vehicle:'semi',width:4,twoWay:false,pts:[[(f.ox+2)/cs,y],[g.cols,y]]});refreshAll();}")
    settle(p)
    p.evaluate("()=>{setMode('traffic');selectThing('route','out');ui.truckRoom.on=true;trafficChanged();}")
    got = p.evaluate(HITS)
    t.ok("a wall" in got, f"from inside, its own wall: {got}")
    t.ok(p.evaluate("solidsAround().list.some(o=>o.said==='‘Tank’ out on the site')"), "what stands outside is known inside, and where it is")
    where = p.evaluate("()=>{const f=groundFloors(),h=f.find(q=>q.s===state),o=solidsAround().list.find(o=>/Tank/.test(o.said)).box;return h.site(...h.back(o.x0,o.y0)).map(v=>Math.round(v*100)/100);}")
    t.same(where, [44, 19], "in its true place")


@check
def truck_room_keeps_up_with_a_drag(t):
    boxes = [[f"B{i}", 2, 1, 1] for i in range(40)]
    p = yard(t, boxes, [[f"B{i}", 4 + i % 10 * 7, 4 + i // 10 * 18] for i in range(40)], vehicle="roadtrain", two=True, pts=((8, 100), (80, 100), (80, 8)))
    p.evaluate(PICK, [0, True])
    settle(p, 100)
    was = says(p)[0]
    spent = p.evaluate("()=>{const r=selThing(),l=[];for(let i=0;i<30;i++){r.pts[1]=[80-i,100-i];solidsAround();const a=performance.now();truckRoom(r);l.push(performance.now()-a);}r.pts[1]=[80,100];return l.sort((a,b)=>a-b)[15];}")
    t.ok(spent < 60, f"a step of the drag takes {spent:.0f} ms")
    # by the mouse: the words follow before the point is let go
    p.mouse.move(*at(p, 80, 100))
    p.mouse.down()
    p.mouse.move(*at(p, 60, 70), steps=4)
    settle(p, 150)
    now = p.evaluate(SAYS)[0]
    t.ok(now != was and "hits" in now, f"the words change as it is dragged: {was} / {now}")
    p.mouse.up()
    settle(p, 200)
    t.same(says(p)[0], now, "and stay when it is let go")


@check
def truck_room_knows_the_newer_kinds(t):
    """Medium and heavy rigid trucks and road trains have keys of their own once the kinds are split"""
    p = yard(t)
    for key, name, long in (("mediumrigid", "Medium rigid truck", 8.8), ("heavyrigid", "Heavy rigid truck", 12.5), ("roadtrain2", "Road train, two trailers", 36.5), ("roadtrain3", "Road train, three trailers", 53.5)):
        p.evaluate("([k,name])=>{VEHICLES[k]=VEHICLES[k]||{...VEHICLES.semi,name};setMode('traffic');selectThing('route',trafficNow().routes[0].id);ui.truckRoom.on=true;changeThing(r=>r.vehicle=k);}", [key, name])
        got = says(p)
        t.ok(f"{long:g} m long" in got[-1] and "nearest" not in got[-1] and "do not have" not in got[-1], f"{name}: {got[-1]}")
    t.same(p.evaluate("Object.keys(VEHICLES).filter(k=>VEHICLES[k].heavy&&!ROUTE_TRUCKS[k])"), [], "every truck has sizes to go by")
