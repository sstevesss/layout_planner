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
    t.same([p.is_visible("#tpArea"), p.is_visible("#tpArea_name"), p.evaluate("$('#tpAreaKind').querySelectorAll('optgroup').length")], [True, False, 7], "choose the kind first, grouped")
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
    p.click("#selTools [data-t=delete]")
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
        p.tap(f"#trafficTools [data-tool={tool}]")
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
    p.click("#trafficTools [data-tool=select]")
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
    p.click("#tpLook button:has-text('Draw the assembly area')")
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
    t.same(p.evaluate("()=>{state.traffic.areas.pop();state.traffic.areas.push({id:'zz',kind:'crane',x:55,y:50,w:6,h:6});refreshAll();return trafficIssues().some(i=>/green walkway goes through/.test(i.text));}"), True,
           "a walkway under a crane is pointed out")
    t.same(p.evaluate("Object.keys(AREA_KINDS).filter(k=>!AREA_SHOWS[k])"), [], "every kind of area has its own boxes to fill in")
