"""Checks for the drawing half of the traffic plan: areas, points, walkways and the longer list of things to look at."""
from projects import screen_at
from traffic import build, plan, route, texts
from using import settle

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


def at(p, x, y, dx=0, dy=0):
    """The screen place of a point of the drawing, in squares."""
    px, py = screen_at(p, x - .5, y - .5)
    return px + dx, py + dy


def drag(p, a, b):
    p.mouse.move(*a)
    p.mouse.down()
    p.mouse.move(*b, steps=5)
    p.mouse.up()
    settle(p, 60)


def box(a):
    return [a["x"], a["y"], a["w"], a["h"]]


def add(p, areas=(), signs=()):
    p.evaluate("""([a,s])=>{pushUndo();const t=trafficEdit();a.forEach(([kind,x,y,w,h,name])=>t.areas.push({id:uid(),kind,x,y,w,h,...(name?{name}:{})}));
      s.forEach(([type,x,y])=>t.signs.push({id:uid(),type,x,y}));refreshAll();}""", [list(areas), list(signs)])
    settle(p)


@check
def traffic_site_areas_by_mouse(t):
    p = build(t)
    p.click("#btnTraffic")
    p.click("#trafficTools [data-tool=area]")
    t.same([p.is_visible("#tpArea"), p.is_visible("#tpArea_name"), p.evaluate("$('#tpAreaKind').querySelectorAll('optgroup').length")], [True, False, 8], "choose the kind first, grouped")
    drag(p, at(p, 4.5, 4.5), at(p, 13.5, 9.5))
    a = plan(p)["areas"][0]
    t.same([a["kind"], box(a), p.evaluate("ui.traffic.tool"), p.evaluate("ui.traffic.sel.kind")], ["loading", [4, 4, 10, 6], "select", "area"], "dragged out, then picked")
    t.ok(p.is_visible("#tpArea_how") and p.is_visible("#tpArea_what"), "loading has its own fields")
    p.select_option("#tpArea_how", "crane")
    for f, v in (("name", "Goods in"), ("what", "Steel"), ("who", "Loader driver"), ("hours", "7 to 3"), ("note", "Gate end")):
        p.fill("#tpArea_" + f, v)
        p.press("#tpArea_" + f, "Tab")
    a = plan(p)["areas"][0]
    t.same([a.get(k) for k in ("how", "name", "what", "who", "hours", "note")], ["crane", "Goods in", "Steel", "Loader driver", "7 to 3", "Gate end"], "the words are saved")
    p.fill("#tpArea_w", "6")
    p.press("#tpArea_w", "Tab")
    t.same(box(plan(p)["areas"][0]), [4, 4, 12, 6], "size typed in metres")
    drag(p, at(p, 6, 8), at(p, 9, 10))
    t.same(box(plan(p)["areas"][0]), [7, 6, 12, 6], "moved by whole squares")
    drag(p, at(p, 19, 12), at(p, 23, 15))
    t.same(box(plan(p)["areas"][0]), [7, 6, 16, 9], "resized by a corner")
    drag(p, at(p, 7, 6), at(p, 5, 5))
    t.same(box(plan(p)["areas"][0]), [5, 5, 18, 10], "and by the opposite one")
    p.keyboard.press("Control+z")
    t.same(box(plan(p)["areas"][0]), [7, 6, 16, 9], "Undo")
    p.select_option("#tpAreaKind", "nogo")
    a = plan(p)["areas"][0]
    t.same([a["kind"], "how" in a, p.is_visible("#tpArea_how")], ["nogo", False, False], "another kind shows only what fits it")
    p.click("#nearBar [data-t=delete]")
    t.same(plan(p), None, "deleted")
    p.keyboard.press("Control+z")
    t.same(len(plan(p)["areas"]), 1, "and back")
    # two clicks do as well as a drag
    p.click("#trafficTools [data-tool=area]")
    p.mouse.click(*at(p, 30.5, 20.5))
    p.mouse.click(*at(p, 35.5, 23.5))
    t.same(box(plan(p)["areas"][1]), [30, 20, 6, 4], "two opposite corners")


@check
def traffic_site_areas_by_keyboard(t):
    p = build(t)
    p.click("#btnTraffic")
    p.click("#trafficTools [data-tool=area]")
    p.evaluate("document.activeElement.blur()")
    for key in ["ArrowRight", "Space", "Shift+ArrowRight", "ArrowDown", "Space"]:
        p.keyboard.press(key)
    a = plan(p)["areas"][0]
    t.same([a["w"], a["h"]], [6, 2], "arrows and Space draw a box")
    p.keyboard.press("ArrowRight")
    t.same(plan(p)["areas"][0]["x"], a["x"] + 1, "arrows move it")
    p.keyboard.press("Delete")
    t.same(plan(p), None, "Delete")


@check
def traffic_site_touch(t):
    p = build(t, width=390, height=780, has_touch=True, is_mobile=True)
    p.evaluate("enterTraffic()")
    p.tap("#trafficTools [data-tool=area]")
    p.select_option("#selTools select", "parkcar")
    p.locator("#canvasWrap").scroll_into_view_if_needed()
    for q in ((6, 6), (16, 14)):
        p.touchscreen.tap(*screen_at(p, *q))
        settle(p, 300)
    a = plan(p)["areas"][0]
    t.same([a["kind"], a["w"] > 8, a["h"] > 6], ["parkcar", True, True], "the kind chosen above the floor, drawn by tapping")
    for tool in ("select", "area", "walkway", "sign"):
        p.tap("#strip [data-tool3=choose]" if tool == "select" else f"#trafficTools [data-tool={tool}]")
        over = p.evaluate("()=>[document.documentElement.scrollWidth-innerWidth,$('#toolbar').scrollWidth-$('#toolbar').clientWidth]")
        t.ok(max(over) <= 0, f"{tool}: nothing sideways on a phone {over}")


@check
def traffic_site_walkways(t):
    p = build(t, [["Cage", 4, 4, 1]], [["Cage", 20, 10]])
    p.click("#btnTraffic")
    p.click("#tpPaint")
    t.same([p.evaluate("ui.mode"), p.evaluate("ui.traffic.tool")], ["traffic", "walkway"], "stays in the plan")
    where = p.evaluate("[state.instances[0].x,state.instances[0].placed]")
    green = lambda: p.evaluate("state.grid.cells.reduce((n,v)=>n+(v===4),0)")
    drag(p, at(p, 4.5, 11.5), at(p, 34.5, 11.5))
    n = green()
    t.ok(n > 40, f"painted {n}")
    t.same(p.evaluate("cellsOf(state.instances[0]).filter(([x,y])=>state.grid.cells[y*state.grid.cols+x]===4).length"), 0, "not under objects")
    t.same(p.evaluate("[state.instances[0].x,state.instances[0].placed]"), where, "which stay put")
    p.click("#tpWalk [data-rub='1']")
    drag(p, at(p, 4.5, 11.5), at(p, 12.5, 11.5))
    t.ok(0 < green() < n, "rubbed out")
    p.keyboard.press("Control+z")
    t.same(green(), n, "one stroke, one Undo")
    p.keyboard.press("Control+z")
    t.same(green(), 0, "and the painting")
    t.same(p.evaluate("state.grid.cells[0]+state.grid.cells[state.grid.cols+1]"), 2, "walls and outside are left alone")
    p.click("#tpWalk [data-rub='0']")
    p.evaluate("document.activeElement.blur()")
    for key in ["Space", "Shift+ArrowRight", "Shift+ArrowRight", "Space"]:
        p.keyboard.press(key)
    t.ok(green() >= 20, f"a stretch from the keyboard {green()}")


@check
def traffic_site_points_on_top_of_each_other(t):
    p = build(t)
    p.click("#btnTraffic")
    add(p, signs=[["hump", 20, 12], ["boomgate", 20, 12]])
    t.same([[s["x"], s["y"]] for s in plan(p)["signs"]], [[20, 12], [20, 12]], "both stay where they are in the plan")
    spots = p.evaluate("signSpots(trafficNow().signs,ui.px)")
    t.ok(spots[0] == [20, 12] and spots[1] != spots[0], f"the later one is drawn beside {spots}")
    for spot, kind in zip(spots, ("hump", "boomgate")):
        p.mouse.click(*at(p, *spot))
        t.same(p.evaluate("selThing().type"), kind, f"{kind} can be picked")


@check
def traffic_site_points_routes_and_list(t):
    p = build(t)
    p.click("#btnTraffic")
    p.click("#trafficTools [data-tool=sign]")
    t.same(p.evaluate("[...$('#tpSignType').querySelectorAll('optgroup')].map(g=>[g.label,g.children.length])"), [["Points on the site", 12], ["Road signs", 10]], "points and signs apart")
    p.select_option("#tpSignType", "speed")
    t.same(p.input_value("#tpSpeedUnit"), "kmh", "km/h to start")
    p.select_option("#tpSignType", "gatein")
    p.mouse.click(*at(p, 8, 8))
    t.same(plan(p)["signs"][0]["type"], "gatein", "a point placed")
    # every face is drawn, each its own
    faces = p.evaluate("""()=>Object.keys(SIGN_TYPES).map(type=>{const c=document.createElement('canvas');c.width=c.height=40;const G=c.getContext('2d');G.translate(20,20);
      drawSignFace(G,{type,value:10,dir:0},32);return c.toDataURL();})""")
    t.same(len(set(faces)), len(faces), "no two signs look the same")
    route(p, [[4, 20], [38, 20]], 4.5, "Run")
    p.click("#strip [data-tool3=choose]")
    p.click("#tpDrawn button:has-text('Run')")
    t.ok("Measure your own" in p.inner_text("#tpRoute"), "widths are examples")
    t.same(p.evaluate("$('#tpVehicle').querySelectorAll('optgroup').length"), 4, "vehicles grouped")
    before = p.evaluate("cv.toDataURL()")
    p.fill("#tpOften", "12")
    p.press("#tpOften", "Tab")
    p.check("#tpReverse")
    r = plan(p)["routes"][0]
    t.same([r["often"], r["reverse"]], [12, True], "saved on the route")
    settle(p)
    t.ok(p.evaluate("cv.toDataURL()") != before, "a reversing route looks different")
    p.uncheck("#tpReverse")
    p.fill("#tpOften", "")
    p.press("#tpOften", "Tab")
    r = plan(p)["routes"][0]
    t.ok("often" not in r and "reverse" not in r, "left out when empty")
    # sixty things stay easy to find
    add(p, [["goods", 2 + i, 24, 1, 2] for i in range(30)], [["stop", 2 + i, 5] for i in range(30)])
    p.evaluate("()=>{ui.traffic.sel=null;renderTraffic();}")
    t.same(p.evaluate("[...$$('#tpDrawn details')].map(d=>[d.dataset.g,d.open])"), [["Routes", True], ["Areas", False], ["Points", True], ["Signs", False]], "grouped, long groups folded")
    p.click("#tpDrawn summary:has-text('Areas')")
    p.click("#tpDrawn button:has-text('Goods or stockpile 7')")
    t.same([p.evaluate("ui.traffic.sel.kind"), p.evaluate("$('#tpDrawn details[data-g=Areas]').open")], ["area", True], "picked from its group")


@check
def traffic_site_things_to_look_at(t):
    p = build(t)
    p.evaluate("()=>{trafficEdit().info.site='Yard';refreshAll();}")
    t.same(texts(p), [], "words alone are not a plan")
    add(p, [["loading", 20, 4, 8, 6, "Bay"]])
    for want in ("There is no driver safety zone for ‘Bay’.", "No vehicle route reaches ‘Bay’.", "No vehicle entry is marked.", "No entry for people is marked.", "No emergency assembly area is marked."):
        t.ok(want in texts(p), f"with no route: {want} {texts(p)}")
    add(p, [["driver", 25, 6, 4, 4], ["muster", 36, 24, 4, 4], ["peopleonly", 4, 24, 6, 4, "Office"], ["parkcar", 14, 24, 6, 4], ["parkheavy", 18, 25, 6, 4]],
        [["gatein", 2, 14], ["gatepeople", 3, 28], ["hump", 12, 14]])
    p.evaluate("()=>{const c=state.grid.cells;for(let x=20;x<28;x++)c[5*state.grid.cols+x]=4;refreshAll();}")
    route(p, [[2, 14], [34, 14]], 1, "Run")
    got = texts(p)
    for want in ("‘Driver safety zone’ overlaps ‘Bay’", "A green walkway goes through ‘Bay’", "overlaps parking for heavy vehicles", "‘Run’ is 1 m wide", "Good practice: no speed humps",
                 "‘Run’ ends inside the site with nowhere to turn", "No vehicle route reaches ‘Bay’"):
        t.ok(any(want in x for x in got), f"{want}: {got}")
    t.ok(got[-1] == "There is no speed limit sign anywhere." and "green walkway" in got[0], f"the most serious first {got}")
    p.evaluate("()=>{state.traffic.routes[0].pts=[[2,26],[12,26]];state.traffic.routes[0].reverse=true;refreshAll();}")
    got = texts(p)
    t.ok("‘Run’ goes through ‘Office’ (people only)." in got and any("reverse along ‘Run’" in x for x in got), f"through a people area, reversing {got}")
    # parking a route goes to is not in its way; parking it passes through is
    p.evaluate("()=>{state.traffic.routes[0].pts=[[2,26],[16,26]];refreshAll();}")
    t.ok(not any("park or wait" in x for x in texts(p)), "going into a car park")
    p.evaluate("()=>{state.traffic.routes[0].pts=[[2,26],[34,26]];refreshAll();}")
    t.ok(any("park or wait" in x for x in texts(p)), "going through one")
    p.evaluate("()=>{state.traffic.areas.push({id:'po',kind:'plantonly',x:10,y:24,w:2,h:4});state.traffic.routes[0].vehicle='car';refreshAll();}")
    t.ok(any("is not for mobile plant" in x for x in texts(p)), "a car through plant only")
    keys = p.evaluate("trafficIssues().map(i=>i.key)")
    t.same(len(set(keys)), len(keys), f"each with a key of its own {keys}")


@check
def traffic_site_fix_buttons_and_joined_lines(t):
    p = build(t)
    route(p, [[2, 14], [43, 14]], 2, "Goods in", vehicle="other")
    p.evaluate("()=>{const c=state.grid.cells,n=state.grid.cols;for(const x of [8,9,20,21,32,33])for(let y=2;y<30;y++)c[y*n+x]=4;enterTraffic();refreshAll();}")
    said = "‘Goods in’ crosses a green walkway in 3 places with no crossing there."
    t.ok(said in texts(p), f"one line for three places {texts(p)}")
    p.click("#tpLook button:has-text('Add 3 crossings')")
    t.same([len(plan(p)["crossings"]), said in texts(p)], [3, False], "all added")
    p.keyboard.press("Control+z")
    t.same("crossings" in plan(p), False, "in one Undo step")
    t.ok("assembly" not in p.inner_text("#tpLook"), "safety is not in the main list")
    p.click("#safeDock [data-all]")
    p.click("#safeDock button:has-text('Draw the assembly area')")
    t.same(p.evaluate("[ui.traffic.tool,ui.traffic.area]"), ["area", "muster"], "the tool with its kind")
    p.click("#tpLook button:has-text('Mark the vehicle entry')")
    t.same([p.evaluate("ui.traffic.tool"), p.input_value("#tpSignType")], ["sign", "gatein"], "and for a point")


@check
def traffic_site_areas_saved_searched_and_switched(t):
    p = build(t, [["Cage", 2, 2, 1]], [["Cage", 4, 4]])
    problem = "()=>{const P=prepareSearch(buildP());return P.cells.reduce((n,v)=>n+(v===3),0);}"
    t.same(p.evaluate(problem), 0, "nothing kept clear")
    add(p, [["loading", 10, 10, 4, 4], ["goods", 16, 10, 4, 4]])
    t.same(p.evaluate(problem), 0, "loading and goods areas do not count")
    add(p, [["nogo", 10, 18, 4, 3], ["parkheavy", 20, 18, 5, 2]])
    t.same(p.evaluate(problem), 22, "no go and parking are kept clear")
    t.same(p.evaluate("state.grid.cells.filter(v=>v===3).length"), 0, "the floor itself is untouched")
    whole = plan(p)
    p.evaluate("flushSave()")
    text = p.evaluate("JSON.stringify(serialize())")
    p.evaluate("s=>loadState(deserialize(JSON.parse(s)),{fit:true})", text)
    t.same(plan(p), whole, "areas in a project file")
    p.evaluate("()=>{saveSnapshot('With areas',true);pushUndo();state.traffic.areas.pop();refreshAll();}")
    t.same(p.evaluate("changeLines('snap:'+state.snapshots[0].id,'current')"), ["Areas taken away: Parking: heavy vehicles"], "what changed")
    t.same(p.evaluate("inLayout(state.snapshots[0],()=>trafficSaved().areas.length)"), 4, "looking at the saved layout")
    t.same(len(plan(p)["areas"]), 3, "changes nothing")
    damaged = p.evaluate("""()=>cleanTraffic({areas:[null,{kind:'x',x:1,y:1,w:2,h:2},{kind:'nogo',x:'1',y:1,w:2,h:2},{kind:'nogo',x:-5,y:2,w:900,h:2,how:'crane',name:7}]},44,32)""")
    t.same([box(a) for a in damaged["areas"]], [[0, 2, 44, 2]], "damaged areas are dropped or kept on the drawing")
    settle(p)
    shown = p.evaluate("cv.toDataURL()")
    p.click("footer .menu>button")
    t.ok("Signs, areas and barriers" in p.inner_text("footer .menu .dd"), "the switch says so")
    p.uncheck("#optSigns")
    settle(p)
    t.ok(p.evaluate("cv.toDataURL()") != shown, "and switches areas off")


@check
def cranes_and_bays(t):
    p = t.page()
    p.evaluate("()=>loadExampleSite()")
    p.wait_for_function("state.name==='Example workshop site'")
    t.same(p.evaluate("()=>{state.traffic.areas.push({id:'zz',kind:'lift',x:78,y:50,w:12,h:6});refreshAll();return trafficIssues().some(i=>/goes through/.test(i.text)&&/Lifting area/.test(i.text));}"), True,
           "a route through a lifting area is pointed out")
    t.same(p.evaluate("()=>{state.traffic.areas.pop();state.traffic.areas.push({id:'zz',kind:'crane',x:55,y:50,w:6,h:6});refreshAll();return trafficIssues().some(i=>/green walkway goes under/.test(i.text));}"), True,
           "a walkway under a crane is pointed out")
    t.same(p.evaluate("Object.keys(AREA_KINDS).filter(k=>!AREA_SHOWS[k])"), [], "every kind of area has its own boxes to fill in")


# an open yard 40 x 30 m on 0.5 m squares: loading on the left (20 x 6 m), the driver on the right
SIGHT = """extra=>{state.types=[];state.instances=[];state.jobs=[];state.grid=makeRectArea(40,30,0.5,0,false);state.grid.cells.fill(1);
  state.traffic={areas:[{id:'load',kind:'loading',x:4,y:20,w:40,h:12,truck:'semi'},{id:'drv',kind:'driver',x:66,y:22,w:6,h:6},...extra]};rotCache.clear();refreshAll();enterTraffic();
  return trafficIssues().filter(i=>i.key.startsWith('sight:')).map(i=>[i.text,i.cells.length]);}"""


@check
def driver_sees_the_load(t):
    p = t.page()
    t.same(p.evaluate(SIGHT, []), [], "nothing in the way")
    got = p.evaluate(SIGHT, [{"id": "b", "kind": "building", "x": 50, "y": 10, "w": 6, "h": 36}])
    t.ok(len(got) == 1 and "can’t load" in got[0][0] and got[0][1] == 480, f"a building between hides all of it: {got}")
    p.evaluate("selectThing('area','load')")
    t.ok("can’t see it" in p.inner_text("#tpAreaSight"), "the panel says so for the loading area")
    p.evaluate("selectThing('area','drv')")
    t.ok("can’t see enough" in p.inner_text("#tpAreaSight"), "and for the driver safety zone")
    t.same(p.evaluate(SIGHT, [{"id": "b", "kind": "solid", "x": 50, "y": 10, "w": 4, "h": 14}]), [], "part of it hidden is fine while a truck's room can be seen")
    goods = {"id": "g", "kind": "goods", "x": 50, "y": 10, "w": 6, "h": 36}
    t.same(p.evaluate(SIGHT, [goods]), [], "low goods can be seen over")
    p.evaluate("selectThing('area','g')")
    p.evaluate("openSide('t3')")
    p.check("#tpArea_tall")
    t.same(p.evaluate("trafficIssues().some(i=>i.key==='sight:load')"), True, "ticked too tall to see over, they block the view")
    t.same(p.evaluate("()=>{const a=trafficSaved(deserialize(JSON.parse(JSON.stringify(serialize())))).areas;return [a[0].truck,a[2].tall];}"), ["semi", True], "both are saved")
    t.same(p.evaluate(SIGHT, [{**goods, "tall": True}, {"id": "d2", "kind": "driver", "x": 20, "y": 40, "w": 6, "h": 6}]), [], "a second zone that can see it is enough")
    wall = "()=>{" + "for(let y=0;y<60;y++)state.grid.cells[y*80+50]=2;"
    p.evaluate(SIGHT, [])
    t.same(p.evaluate(wall + "refreshAll();return trafficIssues().some(i=>i.key==='sight:load');}"), True, "a wall blocks the view")
    t.same(p.evaluate("""()=>{const q=LIBRARY.find(q=>q.key==='window'),ty=libType(q,16,.5,1,'Window');state.types.push(ty);syncInstances(ty,false);const i=state.instances.at(-1);
      Object.assign(i,{x:50,y:14,r:getRots(ty).findIndex(r=>r.w===1),placed:true});refreshAll();return trafficIssues().some(i=>i.key==='sight:load');}"""), False, "a window in it does not")
    ms = p.evaluate("""()=>{state.types=[];state.instances=[];state.grid=makeRectArea(40,30,0.1,0,false);state.grid.cells.fill(1);
      state.traffic={areas:[{id:'load',kind:'loading',x:20,y:100,w:200,h:60},{id:'drv',kind:'driver',x:330,y:110,w:30,h:30},{id:'b',kind:'building',x:250,y:50,w:30,h:180}]};const a=performance.now();trafficIssues();return performance.now()-a;}""")
    t.ok(ms < 1500, f"quick on a very fine grid: {ms:.0f} ms")


@check
def buildings_are_solid(t):
    p = t.page()
    p.evaluate(SIGHT, [])
    before = p.evaluate("fingerprint()")
    b = {"id": "b", "kind": "building", "name": "Office block", "x": 50, "y": 10, "w": 10, "h": 10}
    p.evaluate(SIGHT, [b])
    t.ok(p.evaluate("fingerprint()") != before and p.evaluate("()=>{state.traffic.areas.pop();return fingerprint();}") == before, "a layout with no building is worked out as before")
    p.evaluate(SIGHT, [b])
    t.ok(p.evaluate("()=>{state.traffic.routes=[{id:'r',name:'Run',vehicle:'forklift',width:3,twoWay:false,pts:[[0,15],[80,15]]}];refreshAll();return trafficIssues()[0].text;}").startswith("‘Run’ runs into ‘Office block’"),
         "a route through it comes first in the list")
    got = p.evaluate("""()=>{const q=LIBRARY.find(q=>q.key==='bin'),ty=libType(q,1,1,1,'Bin');state.types.push(ty);syncInstances(ty,false);const i=state.instances.at(-1);Object.assign(i,{x:52,y:12,r:0,placed:true});
      refreshAll();return [checkLayout().some(c=>c.severity==='error'&&c.ids.includes(i.id)),placeReason(i.id,52,12,0),placeReason(i.id,62,12,0)];}""")
    t.same([got[0], bool(got[1]), bool(got[2])], [True, True, False], "nothing can stand on it in the layout either")
    t.same(p.evaluate("()=>{state.traffic.areas[0].kind='goods';return trafficSaved().areas[0].truck===undefined;}"), True, "a truck belongs to loading only")


RULES = """a=>{state.types=[];state.instances=[];state.grid=makeRectArea(80,60,1,0,false);state.grid.cells.fill(1);
  for(const [x0,y0,x1,y1] of a.green||[])for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)state.grid.cells[y*80+x]=a.paint||4;
  state.traffic=cleanTraffic({routes:(a.routes||[]).map((r,i)=>({id:'r'+i,name:'Run',vehicle:'forklift',width:4,twoWay:true,pts:[[0,20],[80,20]],...r})),
    areas:(a.areas||[]).map((q,i)=>({id:'a'+i,...q})),crossings:a.crossings||[],signs:[],barriers:a.barriers||[]},80,60)||undefined;
  enterTraffic();refreshAll();return trafficIssues().map(i=>i.key);}"""


@check
def zone_rules(t):
    p = t.page()

    def has(key, **a):
        return any(k.startswith(key) for k in p.evaluate(RULES, a))

    A = lambda kind, x, y, w, h, **m: {"kind": kind, "x": x, "y": y, "w": w, "h": h, **m}
    run, beside = [{}], [[10, 22, 60, 23]]
    t.ok(has("beside:", routes=run, green=beside), "a walkway along a forklift route, nothing between")
    t.ok(not has("beside:", routes=run, green=[[10, 26, 60, 27]]), "not when it is further off")
    t.ok(not has("beside:", routes=[{"vehicle": "car"}], green=beside), "plant and trucks only")
    t.ok(not has("beside:", routes=run, green=[[30, 0, 31, 59]]), "a walkway straight across is a crossing, not beside")
    t.ok(not has("beside:", routes=run, green=beside, barriers=[{"id": "b", "pts": [[5, 22], [65, 22]]}]), "a barrier between settles it")
    t.ok(has("beside:", routes=run, green=beside, barriers=[{"id": "b", "pts": [[5, 22], [30, 22]]}]), "half a barrier does not")
    t.ok(has("beside:", routes=run, areas=[A("driver", 30, 22, 8, 6)]), "a driver safety zone on the edge")

    t.ok(has("workthrough:", routes=run, areas=[A("loading", 30, 14, 20, 12)]), "driving through a loading area")
    t.ok(not has("workthrough:", routes=[{"pts": [[0, 20], [40, 20]]}], areas=[A("loading", 30, 14, 20, 12)]), "stopping there is its job")
    t.ok(has("workthrough:", routes=run, areas=[A("danger", 30, 14, 20, 12)]), "through dangerous goods")
    t.ok(has("undercrane:", routes=run, areas=[A("crane", 30, 14, 20, 12)]), "through under a crane")
    t.ok(has("overhead:", routes=run, areas=[A("overhead", 30, 14, 20, 12, clear="4.2 m")]), "a mast under an overhead hazard, even with a height typed")
    t.ok(not has("overhead:", routes=[{"vehicle": "car"}], areas=[A("overhead", 30, 14, 20, 12)]), "not a car")

    t.ok(has("small:", areas=[A("loading", 30, 14, 8, 8, truck="semi")]), "too small for a semi")
    t.ok(has("sight:", areas=[A("loading", 30, 14, 8, 8, truck="semi"), A("driver", 10, 14, 6, 6)]) or has("small:", areas=[A("loading", 30, 14, 8, 8, truck="semi"), A("driver", 10, 14, 6, 6)]), "and it does not slip past")
    t.ok(not has("small:", areas=[A("loading", 30, 14, 24, 8, truck="semi")]), "long enough")
    load, zone = A("loading", 30, 2, 24, 8), A("driver", 30, 40, 6, 6)
    t.ok(has("walkto:", routes=run, areas=[load, zone]), "the driver has to cross the forklifts")
    t.ok(not has("walkto:", routes=run, areas=[load, zone], crossings=[{"id": "c", "x": 32, "y": 20, "width": 3}]), "a crossing gives a way over")
    t.ok(not has("walkto:", routes=run, areas=[load, A("driver", 60, 2, 6, 6)]), "a zone on the same side")
    t.ok(has("backwalk:", routes=[{"reverse": True}], green=[[30, 0, 31, 59]]), "reversing over a walkway")
    t.ok(has("deadend", routes=[{"vehicle": "semi", "pts": [[0, 20], [40, 20]]}], areas=[A("loading", 38, 10, 24, 20)]), "a loading area is no place for a truck to turn")
    t.ok(has("spark:", areas=[A("hotwork", 10, 10, 6, 6), A("danger", 16, 10, 6, 6)]), "hot work touching dangerous goods")
    t.ok(not has("spark:", areas=[A("hotwork", 10, 10, 6, 6), A("danger", 40, 10, 6, 6)]), "not across the site")
    t.ok(has("keepclear", routes=run, green=[[30, 18, 34, 22]], paint=3), "a route over floor marked keep clear")
    t.ok(has("inside:", areas=[A("building", 10, 10, 40, 40), A("staging", 15, 15, 8, 8)]), "a building people work in")
    t.ok(has("through:", routes=run, areas=[A("picking", 30, 14, 20, 12)]) and not has("through:", routes=[{"vehicle": "picker"}], areas=[A("picking", 30, 14, 20, 12)]), "order pickers belong in picking, forklifts do not")
    # what stands inside the loading area hides the load too
    inside = [A("loading", 30, 10, 24, 6, truck="semi"), A("driver", 5, 10, 6, 6), A("solid", 31, 9, 2, 8)]
    t.ok(has("sight:", areas=inside), "a wall just inside the loading area blocks the view")


@check
def accepted_with_a_reason(t):
    p = t.page()
    p.evaluate(RULES, {"routes": [{}], "green": [[10, 22, 60, 23]]})
    n = p.evaluate("safetyNotes().length")
    p.evaluate("openSide('safe')")
    p.click("#safeDock [data-accept='beside:r0']")
    p.click("#safeDock form [type=submit]")
    t.same(p.evaluate("trafficNow().accepted.length"), 0, "it needs a reason")
    p.fill("#safeDock [name=why]", "Moving <b>next month</b>")
    p.evaluate("refreshAll()")
    t.same(p.input_value("#safeDock [name=why]"), "Moving <b>next month</b>", "typing is kept when the panel redraws")
    p.fill("#safeDock [name=who]", "Site manager")
    # a redraw between press and release must not lose the click
    b = p.locator("#safeDock form [type=submit]").bounding_box()
    p.mouse.move(b["x"] + 8, b["y"] + 8)
    p.mouse.down()
    p.evaluate("()=>{safety.html='';renderSafety();}")
    p.mouse.up()
    p.wait_for_timeout(100)
    t.same(p.evaluate("safetyNotes().length"), n - 1, "off the list")
    p.evaluate("openSide('t2')")
    p.click("#tpLook [data-fold=accepted] summary")
    t.ok("Moving <b>next month</b> (Site manager" in p.inner_text("#tpLook [data-fold=accepted]"), "still there with its reason, as typed")
    t.ok("Reason: Moving" in p.evaluate("acceptedLines()[0]"), "and in the printed plan")
    t.same(p.evaluate("trafficSaved(deserialize(JSON.parse(JSON.stringify(serialize())))).accepted.length"), 1, "saved")
    p.evaluate("()=>{state.traffic.routes[0].pts=[[0,20],[50,20]];refreshAll();}")
    t.same(p.evaluate("trafficIssues().some(i=>i.key==='beside:r0')"), True, "it comes back when the drawing changes there")
    p.evaluate("()=>{state.traffic.routes[0].pts=[[0,20],[80,20]];refreshAll();}")
    p.click("#tpLook [data-reopen]")
    t.same([p.evaluate("trafficNow().accepted.length"), p.evaluate("safetyNotes().length")], [0, n], "put back by hand")
    p.click("#btnUndo")
    t.same(p.evaluate("trafficNow().accepted.length"), 1, "Undo")
    p.evaluate("openSide('safe')")
    p.click("#safeDock [data-all]")
    t.ok("Blind corners" in p.inner_text("#safeDock"), "what was not checked is listed")



@check
def placing_a_driver_zone_shows_the_view(t):
    p = t.page()
    p.evaluate(RULES, {"areas": [{"kind": "loading", "name": "Bay", "x": 40, "y": 5, "w": 24, "h": 10}, {"kind": "building", "x": 30, "y": 0, "w": 4, "h": 40}]})
    p.evaluate("()=>{window.said=[];const was=textPlate;textPlate=(...a)=>{said.push(a[1]);return was(...a);};startTool('area','driver');fitZoom();}")
    settle(p)
    box = p.locator("#cv").bounding_box() if p.locator("#cv").count() else p.evaluate("()=>{const r=cv.getBoundingClientRect();return {x:r.x,y:r.y};}")
    px = p.evaluate("ui.px")

    def over(x, y):
        p.evaluate("said.length=0")
        p.mouse.move(box["x"] + (x + .5) * px, box["y"] + (y + .5) * px)
        return p.evaluate("said.filter(s=>/View/.test(s))")
    t.same(over(10, 10)[-1:], ["View blocked: Bay"], "behind the building, before anything is placed")
    t.same(over(50, 25)[-1:], ["View open: Bay"], "and out in the open")
    t.same(p.evaluate("trafficNow().areas.length"), 2, "only looking adds nothing")
    p.mouse.down()
    p.mouse.move(box["x"] + 54.5 * px, box["y"] + 29.5 * px, steps=4)
    p.mouse.up()
    said = p.inner_text("#tpAreaSight")
    t.ok("someone else loads the parked truck" in said and "Nothing drawn hides a truck at ‘Bay’" in said, f"placed, the panel says what it is for: {said}")


@check
def safety_is_an_add_on_with_hard_rules(t):
    p = t.page()
    p.evaluate(RULES, {"routes": [{}], "areas": [{"kind": "peopleonly", "name": "Office", "x": 30, "y": 14, "w": 10, "h": 12}]})
    p.evaluate("openSide('t2')")
    t.ok(p.is_visible("#tpLook [data-accept='through:r0']") and "Office" not in p.inner_text("#safeDock"), "a route through a people area is in the main list")
    t.ok(p.evaluate("acceptIssue('through:r0','Closed to people at night','Yard manager')"), "a reason can be given")
    got = p.inner_text("#tpLook > .tpissue")
    t.ok("goes through ‘Office’" in got and "Closed to people at night" in got, f"and the line stays, with it: {got}")
    t.same(p.evaluate("()=>[SAFETY_CHECKS,HARD_RULES].flat().length===new Set([...SAFETY_CHECKS,...HARD_RULES]).size"), True, "nothing is both")
    p.evaluate("openSide('safe')")
    p.click("#safeDock [data-all]")
    p.click("#safeDock [data-add=area][data-kind=driver]")
    t.same(p.evaluate("[ui.traffic.tool,ui.traffic.area]"), ["area", "driver"], "add a driver safety zone")
    p.evaluate("openSide('safe')")
    p.click("#safeDock [data-all]")
    p.click("#safeDock [data-add=barrier]")
    t.same(p.evaluate("ui.traffic.tool"), "barrier", "and a barrier")


@check
def safety_strip_on_every_step(t):
    p = t.page()
    p.evaluate(RULES, {"routes": [{}], "green": [[10, 22, 60, 23]], "areas": [{"kind": "loading", "name": "Bay", "x": 30, "y": 2, "w": 24, "h": 8}]})
    shown = lambda: p.inner_text("#safeDock .snote")
    for n, want in ((2, "right beside"), (3, "driver safety zone"), (4, "No entry for people")):
        p.evaluate(f"toStep({n})")
        t.ok(p.is_visible("#safeDock") and want in shown(), f"step {n} shows its own kind first: {shown()}")
    t.same(p.locator("#safeDock .snote").count(), 1, "one at a time")
    p.evaluate("toStep(2)")
    p.evaluate("selectThing('area','a0')")
    t.ok("Bay" in shown(), "what is picked comes first")
    p.evaluate("selectThing(null)")
    p.click("#safeDock .where")
    t.same(p.evaluate("ui.traffic.look"), "beside:r0", "a click on the words shows where")
    n = p.evaluate("safetyNotes().length")
    for _ in range(n):
        p.click("#safeDock [data-later]")
    t.ok(f"{n} left for later" in p.inner_text("#safeDock") and not p.locator("#safeDock .snote").count(), "all put off: one quiet line")
    p.evaluate("toStep(3)")
    t.same(p.locator("#safeDock .snote").count(), 0, "and it stays quiet on the way")
    p.evaluate("toStep(6)")
    t.same(p.locator("#safeDock .snote").count(), 1, "until the last step")
    t.same(p.evaluate("()=>{const a=document.querySelector('#safeDock').getBoundingClientRect(),b=document.querySelector('#canvasWrap').getBoundingClientRect();return a.right<=b.left||a.top>=b.bottom;}"), True, "never over the floor")


@check
def safety_strip_in_the_layout(t):
    p = t.page()
    t.same(p.is_visible("#safeDock"), False, "an empty project is left alone")
    p.evaluate("async()=>{closeModals();await loadExample('workshop');openSide(3);refreshAll();}")
    settle(p)
    keys = p.evaluate("safetyNotes().map(n=>n.key)")
    t.ok(p.evaluate("state.instances.filter(i=>i.placed).length>=3") and p.is_visible("#safeDock"), f"there once things are placed {keys}")
    p.evaluate("()=>{for(let k=0;k<state.grid.cells.length;k++)if(state.grid.cells[k]===3)state.grid.cells[k]=1;state.types=state.types.filter(t=>!['ext','firstaid'].includes(t.libraryKey));state.instances=state.instances.filter(i=>state.types.some(t=>t.id===i.typeId));refreshAll();}")
    t.same(p.evaluate("safetyNotes().map(n=>n.key)"), ["lay-clear", "lay-ext", "lay-aid"], "what a floor usually needs")
    p.wait_for_selector("#safeDock [data-later='lay-clear']")   # the strip is drawn again a moment after a change
    p.click("#safeDock [data-later]")
    p.click("#safeDock [data-do='lay-ext']")
    t.same([p.is_visible("#libModal"), p.input_value("#libName")], [True, "Fire extinguisher"], "one click to the right thing in the library")
    p.click("#libAdd")
    p.click("#libClose")
    t.same(p.evaluate("safetyNotes().map(n=>n.key)"), ["lay-clear", "lay-aid"], "and it is dealt with")
    p.click("#safeDock [data-skip='lay-aid']")
    t.same(p.evaluate("[safetyNotes().map(n=>n.key),deserialize(JSON.parse(JSON.stringify(serialize()))).settings.safeSkip]"), [["lay-clear"], ["lay-aid"]], "not needed is remembered with the project")
    p.click("#btnUndo")
    t.ok("lay-aid" in p.evaluate("safetyNotes().map(n=>n.key)"), "Undo brings it back")
    p.evaluate("()=>{safety.later.clear();renderSafety();}")
    p.click("#safeDock [data-do='lay-clear']")
    t.same(p.evaluate("[ui.step,ui.mode,ui.paintVal]"), [1, "paint", 3], "ready to paint keep clear")
