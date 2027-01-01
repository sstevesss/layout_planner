"""The first question, the Layout and Traffic switch, and the steps that go with each."""
from common import *

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


TRAFFIC = ["Floor", "Routes and walkways", "Areas", "Signs", "Written plan", "Print or share"]   # what each panel is called
SHOWN = "id=>!document.querySelector(id).classList.contains('hidden')"


@check
def start_question(t):
    p = t.page()
    p.evaluate("askStart()")
    t.same([p.evaluate(SHOWN, i) for i in ("#startAsk", "#startLayout", "#startTraffic", "#startFoot")], [True, False, False, False], "asks first")
    t.same(p.evaluate("document.activeElement.id"), "wqLayout", "ready for the keyboard")
    p.click("#wqLayout")
    t.ok(p.is_visible("#wcMeasure") and not p.is_visible("#wtMeasure"), "ways to start a layout")
    p.click("#startBack")
    t.ok(p.is_visible("#wqTraffic"), "back to the question")
    p.click("#wqTraffic")
    t.ok(p.is_visible("#wtMeasure") and not p.is_visible("#wcMeasure"), "ways to start a traffic plan")
    p.click("#wtMeasure")
    t.same([p.input_value(i) for i in ("#naL", "#naW", "#naCS")], ["60", "40", "1"], "the size of a site, in metre squares")
    p.click("#naCreate")
    p.wait_for_timeout(300)
    TOOLS = "[ui.view,ui.tstep,ui.mode,ns.side,$('#trafficTools').getClientRects().length>0]"
    t.same([p.evaluate(TOOLS), p.evaluate("state.grid.cellSize")], [["traffic", 2, "traffic", None, True], 1], "straight on to the traffic tools")
    # back to the floor, and on again: by closing its panel, or by Traffic
    for way in ("#sideClose", "#btnTraffic"):
        p.evaluate("openSide('t1')")
        p.wait_for_timeout(150)
        t.same(p.evaluate("[ui.tstep,ns.side]"), [1, "step"], "the floor panel")
        p.click(way)
        p.wait_for_timeout(300)
        t.same(p.evaluate(TOOLS), ["traffic", 2, "traffic", None, True], f"{way} goes on to the traffic tools")


@check
def start_steps_and_switch(t):
    p = t.page()
    p.evaluate("()=>{loadExample('yard');}")
    p.wait_for_function("state.instances.length>3")
    p.evaluate("()=>{closeModals();goStep(4);}")
    p.click("#btnTraffic")
    t.same([p.evaluate("ui.tstep"), p.is_visible("#trafficTools"), p.is_visible("#strip [data-tool3=walkway]")], [2, True, False], "the traffic tools are in the strip")
    for n, title in enumerate(TRAFFIC, 1):
        p.evaluate("n=>openSide('t'+n)", n)
        t.same(p.inner_text("#sideTitle"), title, f"panel {n}")
    t.ok(p.is_visible("#tpPrint"), "print in the last")
    t.ok(not p.is_visible("#tpInfo"), "without the other panels' boxes")
    p.click("#btnExportImg")
    t.ok("Optional" in p.inner_text("#exWritten") and "You can share without it" in p.inner_text("#exWritten"), "Print or share says there is a written plan, and that it need not be done")
    t.ok(p.is_enabled("#exPng") and p.is_enabled("#sendFile"), "nothing waits for it")
    p.click("#exWrittenGo")
    t.ok(p.is_visible("#tpInfo") and not p.is_visible("#tpPrint") and not p.is_visible("#expModal"), "its button opens the form beside the drawing")
    p.fill("#tpInfo_site", "North yard")
    p.click("#tpShare")
    t.ok(p.is_visible("#expModal") and "1 of " in p.inner_text("#exWrittenSays"), "the way back, where it says how much is done")
    p.evaluate("closeModals()")
    p.evaluate("()=>{state.traffic={routes:[{id:'r',name:'In',vehicle:'van',width:3,pts:[[3,3],[30,3]]}]};refreshAll();}")
    t.ok("to look at" in p.inner_text("#warnBtn"), "kept up to date")
    p.click("#warnBtn")
    t.same(p.is_visible("#tpLook"), True, "and the list opens")
    p.click("#btnLayout")
    t.ok(p.is_visible("#checkMenu"), "the check button is there in both")
    t.same([p.evaluate("ui.mode"), p.is_visible("#strip [data-tool3=walkway]"), p.is_visible("#trafficTools")], ["arrange", True, False], "back to the layout")


@check
def start_view_kept_with_the_project(t):
    p = t.page()
    plain = p.evaluate("()=>JSON.stringify(serialize().settings)")
    t.ok("view" not in plain, "nothing new saved for a layout")
    p.evaluate("()=>{state.traffic={routes:[{id:'r',name:'In',vehicle:'van',width:3,pts:[[3,3],[9,3]]}]};refreshAll();}")
    p.click("#btnTraffic")
    p.evaluate("saveNow()")
    p.reload()
    p.wait_for_function("ui.view==='traffic'")
    t.same(p.evaluate("[ui.tstep,ui.mode]"), [2, "traffic"], "opens in the traffic plan again")
    p.click("#btnLayout")
    t.ok("view" not in p.evaluate("()=>JSON.stringify(serialize().settings)"), "until the layout is chosen")
    t.same(p.evaluate("()=>{const o=serialize();o.settings.view='rubbish';return deserialize(JSON.parse(JSON.stringify(o))).settings.view===undefined;}"), True, "a damaged value is ignored")


@check
def start_new_project_asks(t):
    p = t.page()
    p.evaluate("()=>{loadExample('workshop');}")
    p.wait_for_function("state.instances.length>3")
    p.evaluate("()=>newProject()")
    p.wait_for_function(SHOWN, arg="#welcomeModal")
    t.ok(p.is_visible("#wqTraffic"), "a new project asks what it is for")
    p.click("#wqTraffic")
    p.click("#startClose")
    t.same(p.evaluate("[ui.view,ui.tstep]"), ["traffic", 1], "and starts on that")


@check
def start_fits_a_phone(t):
    for w, h in ((1440, 850), (1024, 700), (390, 844)):
        p = t.page(width=w, height=h)
        for which in ("null", "'layout'", "'traffic'"):
            p.evaluate(f"()=>{{askStart();showStart({which});}}")
            t.ok(p.evaluate("()=>{const m=document.querySelector('#welcomeModal .modal');return m.scrollWidth<=m.clientWidth+1&&m.getBoundingClientRect().right<=innerWidth;}"), f"{w} wide, {which}: fits")


@check
def start_workshop_site_example(t):
    p = t.page()
    p.evaluate("askStart()")
    p.click("#wqTraffic")
    p.click("#wtExample")
    p.wait_for_function("state.name==='Example workshop site'")
    got = p.evaluate("""()=>{const s=trafficNow(),again=trafficSaved(deserialize(JSON.parse(JSON.stringify(serialize()))));
      return [s.routes.length,s.areas.length,s.signs.length,ui.view,trafficKey(again)===trafficKey(trafficSaved()),!!s.info.drivers&&!!s.info.signin];}""")
    t.same(got, [2, 8, 9, "traffic", True, True], "opens whole, in the traffic plan, and saves unchanged")
    t.same(p.evaluate("trafficIssues().map(i=>i.key.split(':')[0])"), ["walk", "deadend", "nomuster"], "the two on the truck route to look at, and one safety suggestion")
    # the workshop and the shed are buildings, each with its own inside
    t.same(p.evaluate("()=>serializeProject().places.map(q=>[areaOnSite(q.area).name,q.storeys[0].floor.instances.length])"), [["Workshop", 15], ["Store shed", 5]], "both buildings have things inside")
    whole = "()=>{const o=serializeProject();delete o.savedAt;return JSON.stringify(o);}"
    t.ok(p.evaluate(f"()=>{{const a=({whole})();showState(deserialize(JSON.parse(a)),true);return a===({whole})();}}"), "saving and opening gives the same, insides and all")
    p.evaluate("()=>{goTraffic(2);fitZoom();}")
    p.mouse.dblclick(*p.evaluate("()=>{const r=cv.getBoundingClientRect();return [r.left+25*ui.px,r.top+20*ui.px]}"))
    p.wait_for_function("!!site.at&&!zooming")
    t.same(p.evaluate("[areaOnSite(site.at.area).name,state.traffic.areas.map(a=>a.name),state.traffic.routes[0].name,state.traffic.routes[0].from]"),
           ["Workshop", ["Office", "Overhead crane", "Service bays", "Parts racks"], "Forklift run", "er2"], "a double click goes into the workshop, where the forklift carries on")
    for name in ("Workshop", "Store shed"):
        p.evaluate("n=>{if(site.at)backToSite();endZoom();openPlace(siteState().traffic.areas.find(a=>a.name===n).id);endZoom();}", name)
        t.same(p.evaluate("[trafficIssues().filter(i=>!isSafety(i)).map(i=>i.text),checkLayout().map(i=>i.text)]"), [[], []], f"nothing amiss inside the {name}")
    p.evaluate("()=>{backToSite();endZoom();}")
    p.click("#btnLayout")
    t.same(p.evaluate("ui.mode"), "arrange", "and it is an ordinary project")


@check
def start_printed_names(t):
    p = t.page()
    p.evaluate("()=>loadExampleSite()")
    p.wait_for_function("state.name==='Example workshop site'")
    words = """k=>{const seen=[],C=CanvasRenderingContext2D.prototype,was=C.fillText;C.fillText=function(s,...a){seen.push(s);return was.call(this,s,...a);};
      try{composeTraffic({...exportOpts(),pages:{[k]:true},title:'T',grid:true});}finally{C.fillText=was;}return seen;}"""
    seen = p.evaluate(words, "draw")
    for name in ("Goods in and out", "Workshop", "Store shed", "Turning area", "Driver safety zone", "Trucks wait here", "Staff and visitor cars"):
        t.ok(seen.count(name) >= 2, f"{name}: on the drawing as well as in the table or key ({seen.count(name)})")
    p.evaluate("()=>{openPlace('ea1');endZoom();}")
    inside = p.evaluate(words, "draw")
    for name in ("Office", "Overhead crane", "Service bays", "Parts racks"):
        t.ok(inside.count(name) >= 2, f"{name}: on the workshop's drawing as well as in the table or key ({inside.count(name)})")
    p.evaluate("()=>{backToSite();endZoom();}")
    seen = [w.lower() for w in p.evaluate(words, "driver")]
    for name in ("way in", "way out", "sign in", "wait here", "drivers stand here"):
        t.ok(name in seen, f"the driver's sheet marks: {name}")
    q = t.page(width=390, height=844)
    q.evaluate("()=>loadExampleSite()")
    q.wait_for_function("state.name==='Example workshop site'")
    t.ok(q.evaluate("()=>cv.offsetWidth<=$('#canvasWrap').clientWidth"), "the whole yard fits on a phone")


@check
def start_warehouse_example(t):
    p = t.page()
    p.evaluate("askStart()")
    p.click("#wqTraffic")
    p.click("#wtWarehouse")
    p.wait_for_function("state.name==='Example warehouse'")
    t.same(p.evaluate("""()=>{const s=trafficNow(),again=trafficSaved(deserialize(JSON.parse(JSON.stringify(serialize()))));
      return [s.routes.length,s.areas.length,s.signs.length,trafficKey(again)===trafficKey(trafficSaved()),s.areas.find(a=>a.kind==='dock').how];}"""),
           [3, 8, 8, True, "dock"], "opens whole and saves unchanged")
    n = p.evaluate("trafficIssues().map(i=>i.text)")
    t.ok(1 <= len(n) <= 5 and any("driver safety zone" in x for x in n), f"docks need a driver safety zone like any loading: {n}")
