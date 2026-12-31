"""Checks for the traffic management plan: drawing, things to look at, saving, saved layouts, the search and the sheet.

Which squares a route covers is worked out here from distances and compared with what the planner says.
"""
import json, math, random, re

from projects import screen_at
from search import PUT, SETUP
from using import settle

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


def build(t, boxes=(), put=(), L=20, W=14, cs=.5, path="index.html", **kw):
    """A walled floor 20 x 14 m: squares 2..41 across and 2..29 down are open."""
    p = t.page(path, **kw)
    p.evaluate(SETUP, {"L": L, "W": W, "cs": cs, "boxes": list(boxes)})
    for spot in put:
        p.evaluate(PUT, list(spot) + [False, 0][len(spot) - 3:])
    p.evaluate("()=>{openSide(3);setMode('arrange');}")
    settle(p)
    return p


def route(p, pts, width=2, name="A", two=False, vehicle="forklift"):
    p.evaluate("""r=>{pushUndo();trafficEdit().routes.push({id:uid(),name:r.name,vehicle:r.vehicle,width:r.width,twoWay:r.two,pts:r.pts});refreshAll();}""",
               {"pts": pts, "width": width, "name": name, "two": two, "vehicle": vehicle})


def texts(p):
    settle(p)
    return p.evaluate("trafficIssues().map(i=>i.text)")


def listed(p, part):
    return [x for x in texts(p) if part in x]


def plan(p):
    return p.evaluate("JSON.parse(JSON.stringify(trafficSaved()||null))")


def inside_band(x, y, pts, hw):
    """Is the point within the route: beside a stretch, or in the rounded outside of a corner? Returns how deep."""
    best = -1e9
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        dx, dy = bx - ax, by - ay
        n = math.hypot(dx, dy)
        along = ((x - ax) * dx + (y - ay) * dy) / n
        across = abs((x - ax) * dy - (y - ay) * dx) / n
        best = max(best, min(hw - across, along, n - along))
    for cx, cy in pts[1:-1]:
        best = max(best, hw - math.hypot(x - cx, y - cy))
    return best


def covered(pts, hw, x, y, steps=24):
    """The deepest any point of square x,y is inside the band, from a fine grid of points in it."""
    return max(inside_band(x + i / steps, y + j / steps, pts, hw) for i in range(steps + 1) for j in range(steps + 1))


@check
def traffic_band_against_an_independent_calculation(t):
    p = build(t)
    rnd = random.Random(5)
    seen = {"wall": [0, 0], "walk": [0, 0], "object": [0, 0]}
    for n in range(40):
        pts = [[rnd.randrange(4, 80) / 2, rnd.randrange(4, 56) / 2]]
        while len(pts) < rnd.choice([2, 2, 3, 4]):
            q = [rnd.randrange(2, 86) / 2, rnd.randrange(2, 62) / 2]
            if math.dist(q, pts[-1]) > 6:
                pts.append(q)
        width = rnd.choice([1, 1.8, 3, 4.5])
        hw = width / .5 / 2
        got = {tuple(c) for c in p.evaluate("r=>routeSquares(r)", {"pts": pts, "width": width})}
        xs, ys = [q[0] for q in pts], [q[1] for q in pts]
        near = [(x, y) for x in range(int(min(xs) - hw) - 2, int(max(xs) + hw) + 3) for y in range(int(min(ys) - hw) - 2, int(max(ys) + hw) + 3)]
        depth = {c: covered(pts, hw, *c) for c in near}
        missed = [c for c, d in depth.items() if d > .02 and c not in got]
        extra = [c for c in got if depth.get(c, -9) < -.06]
        t.ok(not missed and not extra, f"route {n} {pts} {width} m: missed {missed[:4]} extra {extra[:4]}")
        # what is listed follows: a wall, a walkway patch and an object, each somewhere at random
        wx, wy = rnd.randrange(8, 36), rnd.randrange(8, 24)
        for kind, v in (("wall", 2), ("walk", 4)):
            p.evaluate("""([x,y,v,r])=>{const c=state.grid.cells,n=state.grid.cols;c.forEach((q,k)=>{if(q>1){const X=k%n,Y=(k-X)/n;if(X>1&&X<42&&Y>1&&Y<30)c[k]=1;}});
              for(let j=0;j<2;j++)for(let i=0;i<2;i++)c[(y+j)*n+x+i]=v;state.traffic={routes:[r]};refreshAll();}""",
                       [wx, wy, v, {"id": "r", "name": "A", "vehicle": "other", "width": width, "twoWay": False, "pts": pts}])
            said = bool(p.evaluate("k=>trafficIssues().some(i=>i.key.startsWith(k))", "walk:" if kind == "walk" else "wall:"))
            squares = [(wx + i, wy + j) for i in range(2) for j in range(2)]
            deep = max(covered(pts, hw, *c) for c in squares)
            if kind == "wall":   # the outer walls of the room count too
                walls = [(x, y) for x, y in got if 0 <= x < 44 and 0 <= y < 32 and (x in (1, 42) and 1 <= y <= 30 or y in (1, 30) and 1 <= x <= 42)]
                if walls:
                    t.ok(said, f"route {n}: over the outer wall, and listed")
                    continue
            # a walkway the route only just clips at the very edge need not be listed
            sure = deep > (.02 if kind == "wall" else 1.6)
            if sure or deep < -.06:
                seen[kind][sure] += 1
                t.same(said, sure, f"route {n} {pts} {width} m: {kind} at {wx},{wy} (depth {deep:.2f})")
        p.evaluate("""([x,y])=>{const c=state.grid.cells;c.forEach((q,k)=>{if(q===4)c[k]=1;});state.types=[{id:'b',name:'Box',color:'#4f86c6',qty:1,cells:[[0,0],[1,0],[0,1],[1,1]],access:[],wall:[],danger:[],rotate:false}];
          state.instances=[{id:'i',typeId:'b',x,y,r:0,placed:true,pinned:false}];rotCache.clear();refreshAll();}""", [wx, wy])
        said = bool(p.evaluate("trafficIssues().some(i=>i.key.startsWith('into:'))"))
        deep = max(covered(pts, hw, wx + i, wy + j) for i in range(2) for j in range(2))
        if deep > .02 or deep < -.06:
            seen["object"][deep > .02] += 1
            t.same(said, deep > .02, f"route {n}: object at {wx},{wy} (depth {deep:.2f})")
        p.evaluate("()=>{state.types=[];state.instances=[];}")
    t.ok(all(min(v) > 2 for v in seen.values()), f"both answers were tried for each: {seen}")


@check
def traffic_things_to_look_at_come_and_go(t):
    p = build(t, [["Bench", 4, 2, 1, {"access": [[0, 2], [1, 2], [2, 2], [3, 2]]}]], [["Bench", 10, 2]])
    t.same(texts(p), [], "no routes, nothing to say")
    # what every plan is asked for, so that only the thing under test is listed (checked in traffic_site.py)
    p.evaluate("""()=>{const t=trafficEdit();t.areas.push({id:'turn',kind:'turning',x:0,y:0,w:state.grid.cols,h:state.grid.rows},{id:'mu',kind:'muster',x:36,y:25,w:4,h:3});
      t.signs.push({id:'gi',type:'gatein',x:3,y:28},{id:'gp',type:'gatepeople',x:6,y:28});refreshAll();}""")
    route(p, [[4, 20], [38, 20]], 2, "Goods in", vehicle="other")
    t.same(texts(p), ["There is no speed limit sign anywhere."], "a clear route")
    p.evaluate("()=>{trafficEdit().signs.push({id:'sp',type:'speed',x:4,y:25,value:5,unit:'mph'});refreshAll();}")
    t.same(texts(p), [], "speed sign added")

    def move(pts):
        p.evaluate("pts=>{state.traffic.routes[0].pts=pts;refreshAll();}", pts)

    move([[4, 20], [43, 20]])
    t.same(texts(p), ["‘Goods in’ runs into a wall at its end."], "into the wall")
    move([[4, 20], [44, 20]])
    t.same(sorted(texts(p)), ["‘Goods in’ runs into a wall at its end.", "‘Goods in’ runs off the floor at its end."], "and off the floor")
    move([[4, 5], [38, 5]])
    t.same(texts(p), ["‘Goods in’ runs into Bench."], "into an object, named")
    move([[4, 8], [38, 8]])
    t.same(texts(p), ["‘Goods in’ runs into the working space of Bench."], "into its working space")
    move([[4, 20], [38, 20]])

    # a walkway across the route, then the button that adds the crossing
    p.evaluate("()=>{for(let y=2;y<30;y++)for(let x=20;x<22;x++)state.grid.cells[y*state.grid.cols+x]=4;enterTraffic();refreshAll();}")
    said = "‘Goods in’ crosses a green walkway with no crossing there."
    t.same(texts(p), [said], "over a walkway")
    p.click("#tpLook button[data-fix]")
    t.same([texts(p), len(plan(p)["crossings"])], [[], 1], "Add a crossing here puts it right")
    c = plan(p)["crossings"][0]
    t.ok(abs(c["x"] - 21) < .6 and c["y"] == 20, f"on the route, over the walkway {c}")
    p.keyboard.press("Control+z")
    t.same(texts(p), [said], "and Undo takes it away")
    # running along a walkway needs a long one
    p.evaluate("()=>{for(let x=4;x<38;x++)state.grid.cells[20*state.grid.cols+x]=4;refreshAll();}")
    t.same([texts(p), p.locator("#tpLook button[data-fix]").count()], [["‘Goods in’ runs along a green walkway."], 0], "along a walkway: no crossing is offered")
    p.evaluate("()=>{state.grid.cells.forEach((v,k)=>{if(v===4)state.grid.cells[k]=1;});state.traffic.crossings=[];refreshAll();}")

    route(p, [[30, 10], [30, 28]], 2, "Vans", vehicle="van")
    said = "‘Goods in’ and ‘Vans’ cross with no Stop or Give way sign near."
    t.same(texts(p), [said], "two routes cross")
    p.evaluate("()=>{state.traffic.signs.push({id:'far',type:'stop',x:6,y:10});refreshAll();}")
    t.same(texts(p), [said], "a sign far away does not count")
    p.evaluate("()=>{state.traffic.signs.push({id:'st',type:'giveway',x:26,y:24});refreshAll();}")
    t.same(texts(p), [], "one near does")
    # a route ending on another is a meeting too
    p.evaluate("()=>{state.traffic.signs=state.traffic.signs.filter(s=>s.type!=='stop'&&s.type!=='giveway');state.traffic.routes[1].pts=[[30,10],[30,20]];refreshAll();}")
    t.same(texts(p), [said], "a T junction")
    t.ok(not re.search(r"\bsafe\b", p.inner_text("#trafficPanel").lower()) and "complian" not in p.inner_text("#trafficPanel").lower(), "never says safe or compliant")
    before = p.evaluate("[errorsOf(checkLayout()).length,checkLayout().length,$('#warnBtn').textContent]")
    p.evaluate("()=>{delete state.traffic;refreshAll();}")
    settle(p)
    t.same(p.evaluate("[errorsOf(checkLayout()).length,checkLayout().length,$('#warnBtn').textContent]"), before, "none of it is in the check list or its count")


@check
def traffic_walking_paths_across_a_route(t):
    p = build(t, [["Cage", 2, 2, 1], ["Charger", 2, 2, 1]], [["Cage", 2, 12], ["Charger", 30, 12]])
    p.evaluate("""()=>{const [a,b]=state.types;state.jobs=[{id:'j',name:'Carry',color:'#e11d48',freq:2,loop:false,visible:true,steps:[a.id,b.id]}];refreshAll();}""")
    route(p, [[20, 2], [20, 30]], 2, "Goods in")
    said = "The walking path for ‘Carry’ crosses ‘Goods in’ away from a crossing."
    settle(p, 300)
    t.ok(said in texts(p), f"listed {texts(p)}")
    y = p.evaluate("()=>{const l=ui.lastEval.paths[0].legs[0];return l.reduce((a,q)=>Math.abs(q[0]-20)<Math.abs(a[0]-20)?q:a)[1];}")
    p.evaluate("y=>{state.traffic.crossings=[{id:'c',x:20,y,width:3}];refreshAll();}", y)
    settle(p, 300)
    t.ok(said not in texts(p), f"gone with a crossing where they walk {texts(p)}")


@check
def traffic_draw_with_the_mouse(t):
    p = build(t, [["Cage", 2, 2, 1]], [["Cage", 4, 4]])
    p.click("#btnTraffic")
    t.same([p.evaluate("ui.mode"), p.is_visible("#trafficPanel"), p.is_visible("#strip [data-tool3=paint]"), p.is_visible("#trafficTools")], ["traffic", True, False, True], "the traffic tools take the place of the layout ones, beside the panel that was open")
    p.click("#trafficTools [data-tool=route]")

    def at(x, y, dx=0, dy=0):
        px, py = screen_at(p, x - .5, y - .5)
        return px + dx, py + dy

    p.mouse.click(*at(10, 24, 3, 2))       # snaps to the half square
    p.mouse.click(*at(20, 24, 2, 7))       # and to a straight line
    p.mouse.click(*at(26, 18, 4, 1))       # and to 45 degrees
    p.mouse.dblclick(*at(26, 12))
    got = plan(p)["routes"]
    t.same([got[0]["pts"], got[0]["width"], got[0]["twoWay"], got[0]["name"], got[0]["vehicle"]], [[[10, 24], [20, 24], [26, 18], [26, 12]], 4.5, True, "Route 1", "forklift"], "points snapped, double-click ends it")
    t.same([p.evaluate("ui.traffic.tool"), p.evaluate("ui.traffic.sel.kind"), p.input_value("#tpName")], ["select", "route", "Route 1"], "and it is picked, ready to change")
    p.click("#trafficTools [data-tool=route]")
    p.mouse.click(*at(10, 8))
    p.keyboard.down("Alt")
    p.mouse.click(*at(20, 10, 3, 0))
    p.keyboard.up("Alt")
    p.click("#selTools [data-t=finish]")
    q = plan(p)["routes"][1]["pts"][1]
    t.ok(q[1] == 10 and q[0] != 20, f"Alt ignores the snapping {q}")

    # fields, one undo step each
    p.fill("#tpName", "Goods in")
    p.press("#tpName", "Tab")
    p.select_option("#tpVehicle", "van")
    t.same(plan(p)["routes"][1]["width"], 5.5, "an example width follows the vehicle")
    p.fill("#tpWidth", "2.5")
    p.press("#tpWidth", "Tab")
    p.select_option("#tpWay", "1")
    r = plan(p)["routes"][1]
    t.same([r["name"], r["vehicle"], r["width"], r["twoWay"]], ["Goods in", "van", 2.5, False], "a typed width stays")

    # move a point, add one, remove one, move the whole route
    p.click("#tpDrawn button:has-text('Route 1')")

    def drag(a, b):
        p.mouse.move(*a)
        p.mouse.down()
        p.mouse.move(*b, steps=5)
        p.mouse.up()
        settle(p, 60)

    first = lambda: plan(p)["routes"][0]["pts"]
    drag(at(10, 24), at(11, 26))
    t.same(first()[0], [11, 26], "a dragged point goes where it is dragged")
    drag(at(*first()[0]), at(8, 24))
    t.same(first()[0], [8, 24], "moved")
    drag(at(14, 24), at(14, 26))
    t.same(len(first()), 5, "dragging the + between two points adds one")
    p.click("#selTools [data-t=removePoint]")
    t.same(len(first()), 4, "Remove point")
    p.mouse.click(*at(14, 24))
    t.same(len(first()), 5, "clicking the + adds a point")
    p.keyboard.press("Delete")
    t.same(len(first()), 4, "Delete removes the picked point")
    before = first()
    p.click("#selTools [data-t=deselect]")
    t.same(p.evaluate("ui.traffic.sel"), None, "Deselect")
    drag(at(17, 24, 0, 5), at(17, 27, 0, 5))
    t.same(first(), [[x, y + 3] for x, y in before], "the whole route moves")
    p.keyboard.press("Escape")
    t.same([p.evaluate("ui.traffic.sel"), p.evaluate("ui.mode")], [None, "traffic"], "Esc deselects and stays")

    # crossing, sign, barrier
    p.click("#trafficTools [data-tool=crossing]")
    p.mouse.click(*at(14, 28))
    c = plan(p)["crossings"][0]
    t.ok(c["y"] == 27 and abs(c["x"] - 14) < .2, f"a crossing goes on the route {c}")
    p.mouse.click(*at(36, 6))
    t.same(len(plan(p)["crossings"]), 1, "not away from a route")
    p.click("#trafficTools [data-tool=sign]")
    p.select_option("#tpSignType", "speed")
    p.fill("#tpSpeedValue", "8")
    p.press("#tpSpeedValue", "Tab")
    p.select_option("#tpSpeedUnit", "kmh")
    p.mouse.click(*at(32, 8))
    p.select_option("#tpSignType", "oneway")
    p.click("#tpTurnBtn")
    p.click("#trafficTools [data-tool=sign]")
    p.mouse.click(*at(32, 16))
    s = plan(p)["signs"]
    t.same([[x["type"], x["x"], x["y"]] for x in s], [["speed", 32, 8], ["oneway", 32, 16]], "signs where clicked")
    t.same([s[0]["value"], s[0]["unit"]], [8, "kmh"], "with its speed")
    p.click("#tpTurnBtn")
    t.same(plan(p)["signs"][1]["dir"] - s[1]["dir"], 1, "turned")
    drag(at(32, 16), at(36, 20))
    t.same([plan(p)["signs"][1]["x"], plan(p)["signs"][1]["y"]], [36, 20], "dragged")
    p.click("#trafficTools [data-tool=barrier]")
    for q in ((30, 24), (36, 24), (36, 28)):
        p.mouse.click(*at(*q))
    p.keyboard.press("Enter")
    t.same(plan(p)["barriers"][0]["pts"], [[30, 24], [36, 24], [36, 28]], "barrier, ended with Enter")
    p.keyboard.press("Delete")
    t.same("barriers" in plan(p), False, "deleted")

    # objects stay put
    p.click("#strip [data-tool3=choose]")
    where = p.evaluate("[state.instances[0].x,state.instances[0].y]")
    drag(at(7, 7), at(12, 12))
    p.keyboard.press("ArrowRight")
    p.keyboard.press("r")
    p.keyboard.press("Control+a")
    t.same([p.evaluate("[state.instances[0].x,state.instances[0].y]"), p.evaluate("ui.mode"), p.evaluate("ui.selected")], [where, "traffic", None], "objects can't be dragged or moved by accident")
    p.wait_for_timeout(400)   # the arrow key also scrolls the floor, and the browser takes a moment over it
    p.click("#btnLayout")
    t.same([p.evaluate("ui.mode"), p.is_visible("#strip [data-tool3=paint]")], ["arrange", True], "Back to layout")
    drag(at(7, 7), at(12, 7))
    t.same(p.evaluate("state.instances[0].x"), where[0] + 5, "and objects drag again")
    p.click("#btnTraffic")
    p.click("#tpPaint")
    t.same([p.evaluate("ui.mode"), p.evaluate("ui.traffic.tool"), p.is_visible("#tpWalk")], ["traffic", "walkway", True], "Paint green walkways, without leaving the plan")


@check
def traffic_entering_leaves_other_tools(t):
    p = build(t, [["Cage", 2, 2, 2]], [["Cage", 4, 4]])
    p.click("#strip [data-tool3=measure]")
    p.mouse.click(*screen_at(p, 10, 10))
    p.click("#btnTraffic")
    t.same(p.evaluate("ui.measure"), None, "measuring")
    p.click("#btnLayout")
    p.evaluate("startPlacing(state.types[0].id)")
    p.click("#btnTraffic")
    t.same(p.evaluate("ui.placing"), None, "placing")
    p.click("#btnLayout")
    p.evaluate("()=>{saveSnapshot('One',false);previewSnapshot(state.snapshots[0].id);}")
    p.click("#btnTraffic")
    t.same([p.evaluate("ui.preview"), p.is_visible("#previewBanner")], [None, False], "a preview")
    p.click("#btnLayout")
    t.same([p.evaluate("ui.mode"), p.is_visible("#trafficPanel")], ["arrange", False], "the Layout button leaves")
    p.click("#btnTraffic")
    p.click("#btnTraffic")
    t.same(p.evaluate("ui.mode"), "traffic", "pressing Traffic again changes nothing")


@check
def traffic_keyboard(t):
    p = build(t)
    p.focus("#btnTraffic")
    p.keyboard.press("Enter")
    p.focus("#trafficTools [data-tool=route]")
    p.keyboard.press("Enter")
    p.evaluate("document.activeElement.blur()")
    for key in ["ArrowRight", "Space", "Shift+ArrowRight", "Shift+ArrowRight", "Space", "Shift+ArrowDown", "Space", "ArrowDown", "Space", "Backspace"]:
        p.keyboard.press(key)
    p.focus("#selTools [data-t=finish]")
    p.keyboard.press("Enter")
    t.same(plan(p)["routes"][0]["pts"], [[23, 16], [33, 16], [33, 21]], "arrows move a mark, Space puts a point, the Finish button ends it")
    p.focus("#tpDrawn button[data-kind=route]")
    p.keyboard.press("Enter")
    p.keyboard.press("ArrowDown")
    p.keyboard.press("ArrowDown")
    t.same(plan(p)["routes"][0]["pts"][0], [23, 18], "arrows move what is picked")
    p.keyboard.press("Control+z")
    t.same(plan(p)["routes"][0]["pts"][0], [23, 16], "as one undo step")
    p.focus("#tpAddPoint")
    p.keyboard.press("Enter")
    t.same(len(plan(p)["routes"][0]["pts"]), 4, "Add a point button")
    p.focus("#tpDelete")
    p.keyboard.press("Enter")
    t.same(plan(p), None, "Delete button")


@check
def traffic_touch(t):
    p = build(t, width=390, height=780, has_touch=True, is_mobile=True)
    t.ok(not p.is_visible("#btnTraffic"), "no room in the top bar")
    p.click("header .menu>button")
    p.tap("#menuTraffic")
    p.tap("#trafficTools [data-tool=route]")
    p.locator("#canvasWrap").scroll_into_view_if_needed()
    for q in ((6, 16), (20, 16), (20, 26)):
        p.touchscreen.tap(*screen_at(p, q[0] - .5, q[1] - .5))
        settle(p, 400)
    p.tap("#selTools [data-t=finish]")
    pts = plan(p)["routes"][0]["pts"]
    t.ok(len(pts) == 3 and pts[0][1] == pts[1][1] and pts[1][0] == pts[2][0], f"drawn by tapping {pts}")
    p.tap("#selTools [data-t=deselect]")
    p.tap("#trafficTools [data-tool=sign]")
    p.locator("#canvasWrap").scroll_into_view_if_needed()
    p.touchscreen.tap(*screen_at(p, 30, 8))
    t.same(len(plan(p)["signs"]), 1, "a sign by tapping")
    over = p.evaluate("()=>document.documentElement.scrollWidth-innerWidth")
    t.ok(over <= 0, f"nothing sideways on a phone ({over})")


FULL = """()=>{state.traffic={routes:[{id:'r1',name:'Goods <in>',vehicle:'pallet',width:2,twoWay:true,pts:[[4,20],[30,20],[30,28]]}],crossings:[{id:'c1',x:10,y:20,width:2}],
  signs:[{id:'s1',type:'speed',x:6,y:24,value:5,unit:'mph'},{id:'s2',type:'oneway',x:8,y:24,dir:3}],barriers:[{id:'b1',pts:[[4,4],[12,4]]}],info:{site:'Yard',notes:'Line one\\nLine two'}};refreshAll();}"""


@check
def traffic_undo_save_reload_and_damage(t):
    p = build(t, [["Cage", 2, 2, 1]], [["Cage", 4, 4]])
    plain = p.evaluate("()=>{const o=serialize();delete o.savedAt;return JSON.stringify(o);}")
    t.ok('"traffic"' not in plain, "nothing extra is saved without a plan")
    p.evaluate("()=>{pushUndo();}")
    p.evaluate(FULL)
    whole = plan(p)
    p.evaluate("undo()")
    t.same(plan(p), None, "Undo")
    p.evaluate("redo()")
    t.same(plan(p), whole, "Redo")
    p.click("#btnTraffic")
    p.evaluate("toStep(5)")
    p.fill("#tpInfo_by", "A person")
    p.press("#tpInfo_by", "Tab")
    t.same(plan(p)["info"]["by"], "A person", "typed lines are saved")
    p.click("#btnUndo")
    t.same([plan(p), p.input_value("#tpInfo_by")], [whole, ""], "and undone")
    p.evaluate("flushSave()")
    p.reload()
    settle(p, 600)
    t.same(plan(p), whole, "a reload")
    text = p.evaluate("JSON.stringify(serialize())")
    q = t.page()
    q.evaluate("s=>loadState(deserialize(JSON.parse(s)),{fit:true})", text)
    t.same(plan(q), whole, "a project file")
    t.same(q.evaluate("projectEmpty()"), False, "and it is not an empty project")
    bad = {"routes": [None, 5, {"pts": "x"}, {"pts": [[1, 1]]}, {"name": {"a": 1}, "vehicle": "__proto__", "width": "wide", "pts": [[-50, 3], [1e9, 3], ["a", 2], [None, 1]]}],
           "crossings": [{"x": "1", "y": 2}, {"x": 3, "y": 3, "width": -4}], "signs": [{"type": "constructor", "x": 1, "y": 1}, {"type": "speed", "x": 2, "y": 2, "value": 1e9, "unit": 7}],
           "barriers": {"length": 3}, "info": {"site": 5, "notes": "n" * 5000}}
    for damaged in (bad, "traffic", 7, [1, 2], {"routes": "none"}):
        got = q.evaluate("([s,d])=>{const o=JSON.parse(s);o.traffic=d;loadState(deserialize(o),{fit:true});enterTraffic();return trafficSaved()||null;}", [text, damaged])
        if damaged is bad:
            r = got["routes"]
            t.same([len(r), r[0]["name"], r[0]["vehicle"], r[0]["width"], r[0]["pts"]], [1, "Route", "other", 3, [[0, 3], [44, 3]]], "damaged route")
            t.same([got["crossings"][0]["width"], got["signs"][0]["value"], got["signs"][0]["unit"], len(got["signs"]), len(got["info"]["notes"]), "barriers" in got], [2, 99, "kmh", 1, 1000, False], "damaged values")
        else:
            t.same(got, None, f"damaged plan {damaged!r} is ignored")
    many = {"routes": [{"pts": [[i % 40, j % 2] for i in range(500) for j in (0,)]} for _ in range(100)], "signs": [{"type": "stop", "x": 1, "y": 1}] * 1000}
    got = q.evaluate("([s,d])=>{const o=JSON.parse(s);o.traffic=d;const x=deserialize(o).traffic;return [x.routes.length,x.routes[0].pts.length,x.signs.length,new Set(x.signs.map(s=>s.id)).size];}", [text, many])
    t.same(got, [40, 100, 300, 300], "counts are limited")


@check
def traffic_follows_the_drawing(t):
    p = build(t)
    p.evaluate(FULL)
    p.evaluate("()=>{pushUndo();resizeGrid(60,50);}")
    t.same(plan(p)["routes"][0]["pts"], [[4, 20], [30, 20], [30, 28]], "a bigger drawing leaves it")
    p.evaluate("()=>{pushUndo();resizeGrid(20,22);}")
    t.same(plan(p)["routes"][0]["pts"], [[4, 20], [20, 20], [20, 22]], "a smaller one keeps it on the drawing")
    p.evaluate("()=>{pushUndo();resizeGrid(20,5);}")
    t.same("barriers" in plan(p), True, "what still fits stays")
    p.evaluate("()=>{undo();undo();}")
    t.same(plan(p)["routes"][0]["pts"], [[4, 20], [30, 20], [30, 28]], "Undo brings it back")
    # a new floor with squares half the size: the same distances from the corner
    p.evaluate("openSide(1)")
    p.click("#btnNewArea2")
    p.fill("#naL", "20")
    p.fill("#naW", "14")
    p.select_option("#naCS", "0.25")
    p.fill("#naM", "4")
    t.ok("traffic plan is kept" in p.inner_text("#naNote"), "said before")
    p.click("#naCreate")
    got = plan(p)
    t.same([got["routes"][0]["pts"][0], got["signs"][0]["x"], got["routes"][0]["width"]], [[8, 40], 12, 2], "positions scale with the square size, widths are metres")


@check
def traffic_and_saved_layouts(t):
    p = build(t, [["Cage", 2, 2, 1]], [["Cage", 4, 4]])
    p.evaluate("()=>{saveSnapshot('Before any plan',true);refreshAll();}")
    p.evaluate(FULL)
    p.evaluate("()=>{saveSnapshot('With plan',true);refreshAll();}")
    whole = plan(p)
    old, new = p.evaluate("state.snapshots.map(s=>s.id)")
    t.same(p.evaluate("state.snapshots.map(s=>!!s.kept.traffic)"), [False, True], "kept with the layout")
    p.evaluate("()=>{pushUndo();state.traffic.routes[0].name='Renamed';state.traffic.routes.push({id:'r2',name:'Vans',vehicle:'van',width:3,twoWay:false,pts:[[2,10],[9,10]]});delete state.traffic.signs;refreshAll();}")
    lines = p.evaluate("id=>changeLines('snap:'+id,'current')", new)
    t.same(lines, ["Vehicle routes added: Vans", "Vehicle routes changed: Renamed", "Signs taken away: Speed limit, One way"], "what changed")
    t.same(p.evaluate("id=>changeLines('snap:'+id,'current')", old), ["Nothing has changed."], "a layout with no plan says nothing about it")
    now = plan(p)
    p.evaluate("id=>previewSnapshot(id)", old)
    t.same(p.evaluate("id=>inLayout(state.snapshots.find(s=>s.id===id),()=>trafficSaved())", old), now, "looking at it shows the present plan")
    p.evaluate("id=>previewSnapshot(id)", new)
    t.same(p.evaluate("id=>inLayout(state.snapshots.find(s=>s.id===id),()=>trafficSaved())", new), whole, "looking at the other shows its own")
    t.same(plan(p), now, "looking changes nothing")
    p.evaluate("exitPreview()")
    # restoring the old one never takes the plan away
    p.evaluate("()=>{pushUndo();state.instances[0].x=20;refreshAll();}")
    p.evaluate("id=>{restoreSnapshot(id);}", old)
    settle(p)
    if p.is_visible("#dlgModal"):
        p.click("#dlgOk")
    settle(p)
    t.same([plan(p), p.evaluate("state.instances[0].x")], [now, 6], "restoring a layout with no plan keeps the present one")
    p.evaluate("id=>{restoreSnapshot(id);}", new)
    settle(p)
    t.ok(p.is_visible("#dlgModal") and "Vehicle routes added: Vans" in p.inner_text("#dlgMsg"), "says what would go")
    p.click("#dlgOk")
    settle(p)
    t.same(plan(p), whole, "restored as it was")
    p.evaluate("undo()")
    t.same(plan(p), now, "Undo")
    text = p.evaluate("JSON.stringify(serialize())")
    p.evaluate("s=>loadState(deserialize(JSON.parse(s)),{fit:true})", text)
    t.same(p.evaluate("!!state.snapshots[1].kept.traffic"), True, "saved in the file")


SEARCH = """async([may,plan])=>{reseed(5);ui.results=null;if(plan)state.traffic=plan;else delete state.traffic;refreshAll();ui.mayMove=may;renderOptSummary();startOptimise();
  await new Promise(r=>{const tick=()=>ui.worker?setTimeout(tick,100):r();tick();});
  if(!ui.results)return null;const covered=new Set(trafficNow().routes.flatMap(routeSquares).map(String));
  return ui.results.list.map((r,k)=>{const m=resultMap(k);return {map:mapKey(m),on:state.instances.filter(i=>m[i.id]&&!i.pinned&&typeOf(i).placement!=='wall'&&cellsOf(i,'cells',m).some(c=>covered.has(String(c))))
    .map(i=>({name:nameOf(i),moved:!i.placed||m[i.id].x!==i.x||m[i.id].y!==i.y||m[i.id].r!==i.r}))};});}"""


@check
def traffic_search_keeps_off_routes(t):
    p = t.page()
    p.evaluate("async()=>{await loadExample('workshop');closeModals();}")
    across = {"routes": [{"id": "r", "name": "A", "vehicle": "pallet", "width": 2, "twoWay": False, "pts": [[4, 12], [32, 12]]}]}
    standing = p.evaluate("""r=>{const s=new Set(routeSquares(r).map(String));return state.instances.filter(i=>i.placed&&!i.pinned&&cellsOf(i).some(c=>s.has(String(c)))).length;}""", across["routes"][0])
    t.ok(standing > 0, "objects already stand on the route")
    got = p.evaluate(SEARCH, [0, across])
    t.ok(got and all(not r["on"] for r in got), f"no option puts an object on it: {got and [r['on'] for r in got]}")
    few = p.evaluate(SEARCH, [2, across])
    t.ok(few is not None and all(not o["moved"] for r in few for o in r["on"]), f"moving a few things: none is moved onto it {few and [r['on'] for r in few]}")
    t.ok(few and any(len(r["on"]) < standing for r in few), "and things are moved off it")
    # the floor the person sees is not changed
    t.same(p.evaluate("state.grid.cells.filter(v=>v===3).length"), p.evaluate("()=>{delete state.traffic;return state.grid.cells.filter(v=>v===3).length;}"), "painting untouched")
    pinned = p.evaluate("""r=>{state.traffic=r;const i=state.instances.find(i=>i.placed&&!i.pinned&&typeOf(i).placement!=='wall');i.pinned=true;
      const c=cellsOf(i)[0];state.traffic.routes[0].pts=[[4,c[1]+.5],[32,c[1]+.5]];return JSON.parse(JSON.stringify(state.traffic));}""", across)
    got = p.evaluate(SEARCH, [0, pinned])
    t.ok(got, "it still works with a pinned object on a route")


@check
def traffic_search_without_routes_is_as_before(t):
    """A plan with signs and barriers only, or none, leaves the search's own copy of the floor as it was."""
    p = t.page()
    p.evaluate("async()=>{await loadExample('workshop');closeModals();}")
    problem = "()=>{const P=prepareSearch(buildP());return JSON.stringify([[...P.cells],[...P.baseCells],P.instances,P.ids,P.types,P.jobs]);}"
    was = p.evaluate(problem)
    p.evaluate("()=>{state.traffic={signs:[{id:'s',type:'stop',x:8,y:8}],barriers:[{id:'b',pts:[[5,5],[20,5]]}],info:{site:'x'}};}")
    t.same(p.evaluate(problem), was, "signs and barriers do not count")
    p.evaluate("()=>{state.traffic.routes=[{id:'r',name:'A',vehicle:'van',width:2,twoWay:false,pts:[[4,12],[32,12]]}];}")
    t.ok(p.evaluate(problem) != was, "a route does")


SHEET = """o=>{const c=composeExport({main:'current',before:o.before?'snap:'+state.snapshots[0].id:null,title:'T',paths:true,zones:true,grid:true,plan:false,legend:true,clear:false,sizes:true,gaps:false,changes:true,sheet:o.sheet,routes:!!o.routes});return c.toDataURL();}"""


@check
def traffic_sheets(t):
    p = t.page()
    p.evaluate("async()=>{await loadExample('yard');closeModals();}")
    p.click("#btnExportImg")
    t.ok(not p.is_visible("#exSheet") and not p.is_visible("#exRoutes"), "not offered without a plan")
    p.keyboard.press("Escape")
    plain = p.evaluate(SHEET, {"before": True, "sheet": "layout"})
    p.evaluate(FULL)
    t.ok(p.evaluate(SHEET, {"before": True, "sheet": "layout"}) == plain, "the ordinary sheet leaves the plan off, to the pixel")
    t.ok(p.evaluate(SHEET, {"before": True, "sheet": "layout", "routes": True}) != plain, "unless asked")
    p.click("#btnExportImg")
    t.same([p.is_visible("#exSheet"), p.input_value("#exSheet"), p.is_checked("#exRoutes")], [True, "layout", True], "offered, layout first, with the routes that are on the screen")
    p.keyboard.press("Escape")
    p.click("#btnTraffic")
    p.evaluate("toStep(6)")
    p.click("#tpPrint")
    settle(p, 500)
    t.same([p.input_value("#exSheet"), p.is_visible("#exMain"), p.is_visible("#exGrid")], ["traffic", False, True], "chosen from the traffic panel")
    words = p.evaluate("""()=>{const said=[],f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(s,...a){said.push(String(s));return f.call(this,s,...a);};
      try{composeExport(exportOpts());}finally{CanvasRenderingContext2D.prototype.fillText=f;}return said;}""")
    for want in ("KEY", "VEHICLE ROUTES", "Goods <in>", "Pallet truck", "2 m", "Two-way", "SPEED LIMITS", "5 mph (1 sign)", "THINGS TO LOOK AT", "SITE", "Yard", "PREPARED BY",
                 "DATE", "REVIEW DATE", "NOTES", "Line one", "Line two", "A planning aid. Check it against your own risk assessment and site rules."):
        t.ok(want in words, f"the sheet says {want!r}")
    t.ok(any("walkway with no crossing" in w or "no crossing there" in w for w in words), "with the things to look at")
    # "safety zone" and "SafeWork NSW" are names of things; the pages never call a plan safe
    t.ok(not any(re.search(r"\bsafe\b|complian|complies", w.lower()) for w in words), "never says safe")
    size = p.evaluate("[ui.lastExport.width,ui.lastExport.height]")
    t.ok(size[0] > size[1], f"landscape {size}")


@check
def traffic_view_switches(t):
    p = build(t)
    pixels = "()=>cv.toDataURL()"
    bare = p.evaluate(pixels)
    p.evaluate(FULL)
    settle(p)
    faint = p.evaluate(pixels)
    t.ok(faint != bare, "drawn faintly in the ordinary layout")
    p.click("footer .menu>button")
    p.uncheck("#optRoutes")
    p.uncheck("#optSigns")
    settle(p)
    t.ok(p.evaluate(pixels) == bare, "both switched off")
    p.reload()
    settle(p, 500)
    t.same([p.evaluate("ui.showRoutes"), p.evaluate("ui.showSigns")], [False, False], "remembered")
    p.evaluate("closeModals();enterTraffic()")
    p.click("#trafficTools [data-tool=route]")
    t.same(p.evaluate("ui.showRoutes"), True, "drawing a route shows routes")
