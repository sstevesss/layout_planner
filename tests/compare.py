"""Comparing two bays: what fits, the way in, the walks, all from true sizes. The sums are done by hand here."""
from angles import floor
from common import more

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


# a bay at x, y of w by h metres, on 0.5 m squares, at an angle
BAY = "([n,x,y,w,h,turn])=>{const q=tidyBox({x:x*2,y:y*2,w:w*2,h:h*2,turn:turn||0});addBay(boxSquares(q),n,[],null,q);closeBayCard();return state.zones[state.zones.length-1].id;}"
OF = "([id,o])=>{const r=measureBay(id,o||{});return r;}"


def near(a, b, by=0.11):
    return abs(a - b) <= by


@check
def compare_the_biggest_that_fits(t):
    p = floor(t, 30, 20)
    a = p.evaluate(BAY, ["Bay 1", 5, 5, 8, 6, 0])
    r = p.evaluate(OF, [a, None])
    t.ok(near(r["most"]["size"][0], 8) and near(r["most"]["size"][1], 6), f"empty, all of it: the walk round goes over the line: {r['most']['size']}")
    t.ok(near(r["clear"], 48, 0.1) and near(r["area"], 48, 0.1), "all of it clear")
    # a box 1 x 1 m with no working space, its middle at 5.5, 8: the machine has to stay 1 m off it
    p.evaluate("()=>{mk('bin',5.5,8,0,{w:1,d:1});refreshAll();}")
    r = p.evaluate(OF, [a, None])
    t.ok(near(r["clear"], 47, 0.1), f"less what stands on it: {r['clear']}")
    t.ok(near(r["most"]["size"][0], 6) and near(r["most"]["size"][1], 6), f"8 less 1 and 1 to walk: {r['most']['size']}")
    r = p.evaluate(OF, [a, {"round": 0}])
    t.ok(near(r["most"]["size"][0], 7) and near(r["most"]["size"][1], 6), f"with no room to walk: {r['most']['size']}")
    # outside the line it counts as well: the 1 m reaches it
    p.evaluate("()=>{putAtAngle(state.instances[0],4.5,8,0);refreshAll();}")
    r = p.evaluate(OF, [a, None])
    t.ok(near(max(r["most"]["size"]), 7) or near(min(r["most"]["size"]), 6), f"a bin just outside: {r['most']['size']}")
    t.same(p.errors, [], "no errors")


@check
def compare_a_machine_in_mind(t):
    p = floor(t, 30, 20)
    a = p.evaluate(BAY, ["Bay 1", 5, 5, 8, 6, 0])
    p.evaluate("()=>{mk('bin',5.5,8,0,{w:1,d:1});refreshAll();}")
    t.ok(p.evaluate(OF, [a, {"size": [6, 3]}])["fit"]["ok"], "6 x 3 fits in 6 x 6")
    t.ok(p.evaluate(OF, [a, {"size": [3, 5.9]}])["fit"]["ok"], "either way round")
    r = p.evaluate(OF, [a, {"size": [7, 5]}])["fit"]
    t.ok(not r["ok"] and near(r["short"]["long"], 1), f"7 x 5 is 1 m too long: {r}")
    t.same(p.evaluate("l=>l.map(i=>nameOf(instById(i)))", r["inWay"]), ["Waste bin"], "and the bin is what is in the way")
    p.evaluate("()=>{mk('ute',9,8,0);refreshAll();}")
    got = p.evaluate("a=>measureBay(a,{machine:state.instances[1].id})", a)
    t.ok(got["fit"]["ok"], f"one on the plan is not in its own way: {got['fit']}")
    t.same(p.errors, [], "no errors")


@check
def compare_a_turned_bay_is_the_same(t):
    p = floor(t, 30, 20)
    p.evaluate("()=>{ui.snapOff=true;}")
    a = p.evaluate(BAY, ["Bay 1", 11, 7, 8, 6, 0])
    p.evaluate("()=>{mk('bench',12.5,8,0);mk('cab',18,12.5,180);refreshAll();}")
    was = p.evaluate(OF, [a, None])
    p.evaluate("()=>{const c=[15,10],l=state.instances.map(i=>[i,middleOf(i),angleOf(i)]);layBay(state.zones[0].id,tidyBox({...bayShape(state.zones[0].id),turn:30}));for(const [i,m,g] of l){const q=turnPoint(m,c,30);putAtAngle(i,q[0],q[1],g+30);}refreshAll();}")
    r = p.evaluate(OF, [a, None])
    t.ok(near(r["clear"], was["clear"], 0.5), f"clear floor: {was['clear']} {r['clear']}")
    t.ok(all(near(x, y, 0.22) for x, y in zip(r["most"]["size"], was["most"]["size"])), f"the same machine: {was['most']['size']} {r['most']['size']}")
    t.same(p.errors, [], "no errors")


@check
def compare_the_way_in(t):
    p = floor(t, 30, 20)
    p.evaluate("()=>{const l=(a,b)=>({id:uid(),a,b,t:.2});state.grid.lines=[l([4,4],[16,4]),l([16,4],[16,12]),l([16,12],[4,12]),l([4,12],[4,4])];layWalls();markBase();refreshAll();}")
    a = p.evaluate(BAY, ["Bay 1", 6, 6, 6, 4, 0])
    r = p.evaluate(OF, [a, {"size": [5, 2]}])
    t.ok(r["fit"]["ok"] and "way" not in r, f"walls all round: none found: {r.get('way')}")
    p.evaluate("()=>{mk('roller',16,8,90);refreshAll();}")
    r = p.evaluate(OF, [a, {"size": [5, 2]}])
    t.ok(r.get("way") and near(r["way"]["wide"], 4, 0.25), f"through a 4 m roller door: {r.get('way')}")
    t.ok("oller" in p.evaluate("i=>nameOf(instById(i))", r["way"]["door"]), "which is named")
    p.evaluate("()=>{mk('bin',14,8,0,{w:1,d:1});refreshAll();}")
    t.ok("way" not in p.evaluate(OF, [a, {"size": [5, 2]}]), "not with a bin in the middle of it")
    t.same(p.errors, [], "no errors")


@check
def compare_the_walks_and_what_reaches_in(t):
    p = floor(t, 30, 20)
    a = p.evaluate(BAY, ["Bay 1", 5, 5, 8, 6, 0])
    # a bench straight to the right, its front to the bay: the front of its working space is 1 m nearer
    p.evaluate("()=>{mk('bench',18,8,90);refreshAll();}")
    r = p.evaluate(OF, [a, {"size": [8, 6]}])
    front = p.evaluate("()=>{const i=state.instances[0],u=takenUp({t:typeOf(i),ro:shapeOf(i),x:i.x,y:i.y,off:offSquares(i,typeOf(i))},wallStops());return Math.min(...partPolys(u.access).flat().map(q=>q[0]))*.5}")
    t.ok(r["walks"]["bench"] and near(r["walks"]["bench"]["long"], front - 12.5, 0.4), f"from the side of the machine to where you stand at the bench, {front - 12.5} m: {r['walks']['bench']}")
    t.same(r["walks"]["tools"], None, "no tools on the plan")
    t.same(r["reaching"], [], "nothing reaches in")
    p.evaluate("()=>{mk('grinder',9,12,180);const t=state.types[1];t.danger=getRots(t)[0].cells.flatMap(([x,y])=>[-1,-2,-3,-4].map(k=>[x,y+k]).concat([1,2,3,4].map(k=>[x,y+k])));t.rev=(t.rev||0)+1;refreshAll();}")
    r = p.evaluate(OF, [a, None])
    t.same(p.evaluate("l=>l.map(i=>nameOf(instById(i)))", r["reaching"]), ["Bench grinder"], "a zone from outside does")
    took = p.evaluate("a=>{const t=performance.now();measureBay(a);return performance.now()-t}", a)
    t.ok(took < 1500, f"{took:.0f} ms")
    t.same(p.errors, [], "no errors")


TWO = """()=>{const l=(a,b)=>({id:uid(),a,b,t:.2});state.grid.lines=[l([1,1],[29,1]),l([29,1],[29,15]),l([29,15],[1,15]),l([1,15],[1,1])];layWalls();markBase();refreshAll();}"""


@check
def compare_panel(t):
    p = floor(t, 30, 16)
    p.evaluate(TWO)
    a = p.evaluate(BAY, ["Bay 1", 3, 3, 9, 7, 0])
    p.evaluate("a=>openCompare(a)", a)
    t.ok("nothing to compare" in p.inner_text("#toast") and not p.is_visible("#cmpDock"), "one bay by itself: says so")
    b = p.evaluate(BAY, ["Bay 2", 16, 3, 10, 8, 0])
    p.evaluate("()=>{mk('bench',4.2,5,270);mk('roller',7.5,15,180);mk('roller',22,15,180);mk('cab',27.6,8,90);mk('pallet',17,9.5,0);mk('ute',7.5,7,90);refreshAll();fitZoom();}")
    before = p.evaluate("[undoStack.length,JSON.stringify(serialize().instances)]")
    p.evaluate("a=>openBayCard(a,false,false)", a)
    more(p, "[data-y=compare]")
    said = p.inner_text("#cmpDock")
    t.ok("Biggest machine that fits" in said and "Up to about" in said, "what fits in each")
    t.ok("For one up to 4 m wide:" in said and "from Roller door 2" in said, "the way in to the bigger bay: " + said)
    t.ok("winner" not in said.lower() and "better" not in said.lower() and "are not checked" in said, "no winner, and what it leaves out")
    for k in ("way", "clear", "bench", "tools", "fit"):
        was = p.evaluate("()=>{render();return mainG.canvas.toDataURL()}")
        p.click(f"#cmp_{k}")
        t.ok(p.evaluate("()=>{render();return mainG.canvas.toDataURL()}") != was, k + ": drawn on the floor")
    p.select_option("#cmpMachine", index=2)
    p.wait_for_timeout(120)
    t.same(p.eval_on_selector_all("#cmp_fit span", "l=>l.map(e=>e.innerText)"), ["Fits", "Fits"], "one that is on the plan")
    p.select_option("#cmpMachine", "size")
    p.wait_for_selector("#cmpLong")
    p.fill("#cmpLong", "8")
    p.press("#cmpLong", "Tab")
    p.wait_for_timeout(120)
    t.same(p.evaluate("document.activeElement.id"), "cmpWide", "Tab goes on to the width")
    p.fill("#cmpLong", "8.1")
    p.click("#cmp_clear")
    p.wait_for_timeout(120)
    t.same([p.evaluate("cmp.line"), p.evaluate("cmp.size[0]")], ["clear", 8.1], "a line pressed straight after typing is not lost")
    t.ok("Fits" in p.inner_text("#cmp_fit") and "Ute or van" not in p.inner_text("#cmp_fit"), "what to move: " + p.inner_text("#cmp_fit"))
    p.fill("#cmpLong", "12")
    p.press("#cmpLong", "Tab")
    p.wait_for_timeout(120)
    t.ok("m too long" in p.inner_text("#cmp_fit"), "or how much too long: " + p.inner_text("#cmp_fit"))
    t.same(p.evaluate("[undoStack.length,JSON.stringify(serialize().instances)]"), before, "looking changes nothing")
    # it follows what is moved
    p.evaluate("()=>{mk('press',7.5,7,0,{w:2,d:2});refreshAll();}")
    p.wait_for_function("$('#cmp_fit span').innerText!=='Fits'")
    p.fill("#cmpLong", "8")
    p.press("#cmpLong", "Tab")
    p.wait_for_timeout(120)
    p.evaluate("()=>{const u=state.instances.find(i=>typeOf(i).libraryKey==='press');pushUndo();putAtAngle(u,14,12.5,0);refreshAll();}")
    p.wait_for_function("$('#cmp_fit span').innerText==='Fits'")
    t.ok(True, "and follows when it is moved")
    for w, h in ((1280, 720), (1366, 768)):
        p.set_viewport_size({"width": w, "height": h})
        p.wait_for_timeout(100)
        t.ok(p.evaluate("()=>{const d=$('#cmpDock');return d.scrollWidth<=d.clientWidth}"), f"nothing runs off the side at {w}")
    p.evaluate("()=>{deleteZone(0);}")
    p.wait_for_timeout(300)
    if p.is_visible("#dlgOk"):
        p.click("#dlgOk")
    p.wait_for_function("!document.body.classList.contains('ns-cmp')")
    t.ok(True, "it shuts when its bay is taken away")
    t.same(p.errors, [], "no errors")


@check
def compare_with_a_saved_layout(t):
    p = floor(t, 30, 16)
    a = p.evaluate(BAY, ["Bay 1", 3, 3, 9, 7, 0])
    p.evaluate("()=>{mk('bin',7.5,6.5,0,{w:1,d:1});refreshAll();saveSnapshot('Before',true);const i=state.instances[0];putAtAngle(i,3.5,3.5,0);refreshAll();}")
    p.evaluate("a=>openCompare(a)", a)
    t.ok("as saved in" in p.inner_text("#cmpWith"), "offered by its name")
    now, was = p.evaluate("cmp.got.map(r=>r.most.size[0]*r.most.size[1])")
    t.ok(now > was + 5, f"more fits with the bin in the corner than in the middle: {was} {now}")
    t.same(p.evaluate("middleOf(state.instances[0])"), [3.5, 3.5], "and the floor is as it was")
    t.same(p.errors, [], "no errors")


@check
def compare_sheet_for_the_boss(t):
    p = floor(t, 30, 16)
    p.evaluate(TWO)
    a = p.evaluate(BAY, ["Bay 1", 3, 3, 9, 7, 0])
    p.evaluate(BAY, ["Bay 2", 16, 3, 10, 8, 20])
    p.evaluate("()=>{mk('bench',4.2,5,270);mk('roller',7.5,15,180);mk('cab',11.4,8,90);refreshAll();saveSnapshot('Before',true);}")
    p.evaluate("a=>openCompare(a)", a)
    p.click("#cmpSheet")
    pic = "()=>{const w=[],o=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(s,...r){w.push(String(s));return o.call(this,s,...r)};let c;try{c=composeCompare()}finally{CanvasRenderingContext2D.prototype.fillText=o}return [c.toDataURL(),w.join(' | '),c.width,c.height]}"
    img, said, w, h = p.evaluate(pic)
    for x in ("Bay 1 and Bay 2", "Straight way in", "Clear floor", "Machine to a bench", "The difference", "Which would you use, and why?", "are not checked", "1 m to walk round it"):
        t.ok(x in said, "on the sheet: " + x)
    t.ok("safe" not in said.lower() and "complian" not in said.lower() and "winner" not in said.lower(), "nothing claimed")
    t.ok(p.evaluate("()=>$('#cmpPrev').width") == w and w / h > 1.1, f"shown, and wider than tall: {w} x {h}")
    p.fill("#cmpWhy", "Bay 1. The door is right there <b>and</b> the bench is close.")
    t.ok("<b>and</b>" in p.evaluate(pic)[1], "their own words, as typed")
    view = "()=>{ui.showInside=!ui.showInside;ui.showZones=!ui.showZones;ui.showAccess=!ui.showAccess;}"
    was = p.evaluate(pic)[0]
    p.evaluate(view)
    t.ok(p.evaluate(pic)[0] == was, "View does not change it")
    p.evaluate(view)
    p.evaluate("()=>{window.printed=0;window.print=()=>{window.printed++};}")
    p.click("#cmpPrint")
    p.wait_for_function("window.printed===1")
    t.ok(p.evaluate("$('#printImg').src.length>1000"), "it prints")
    p.keyboard.press("Escape")
    p.select_option("#cmpWith", index=1)
    p.wait_for_timeout(120)
    p.click("#cmpSheet")
    t.same(p.input_value("#cmpWhy"), "", "another pair has its own reason")
    t.ok("as saved in" in p.evaluate(pic)[1], "and a saved layout is named")
    t.same(p.errors, [], "no errors")


@check
def compare_the_job_is_treated_the_same(t):
    """Round 10, the supervisor: one ute was put aside and the other was not"""
    p = floor(t, 30, 20)
    a = p.evaluate(BAY, ["A", 2, 2, 8, 10, 0])
    b = p.evaluate(BAY, ["B", 16, 2, 8, 10, 0])
    p.evaluate("()=>{mk('ute',6,7,90);mk('ute',20,7,90);mk('cab',9.7,7,90);refreshAll();}")
    x, y = p.evaluate("([a,b])=>[a,b].map(i=>measureBay(i,{machine:state.instances[0].id}))", [a, b])
    t.ok(near(y["clear"], 80, 0.1) and x["clear"] > 79, f"neither ute is on the clear floor: {x['clear']} {y['clear']}")
    side = p.evaluate("()=>{const [a,,c]=squareBox(state.instances[0]);return c*.5}")
    r = p.evaluate(OF, [a, None])
    t.ok(near(r["walks"]["tools"]["long"], 8.45 - side, 0.5) and r["walks"]["tools"]["long"] > 0, f"walks start from the one parked, whose side is at {side}: {r['walks']['tools']}")
    t.same(p.errors, [], "no errors")


@check
def compare_long_ones_go_in_by_an_end(t):
    """Round 10, the supervisor: nobody drives 9.5 m in sideways"""
    p = floor(t, 30, 20)
    p.evaluate("()=>{const l=(a,b)=>({id:uid(),a,b,t:.2});state.grid.lines=[l([1,1],[29,1]),l([29,1],[29,19]),l([29,19],[1,19]),l([1,19],[1,1])];layWalls();markBase();refreshAll();mk('roller',15,19,180,{w:6});refreshAll();}")
    a = p.evaluate(BAY, ["B", 10, 4, 10, 3, 0])
    r = p.evaluate(OF, [a, {"size": [5, 2]}])
    t.ok(r["fit"]["ok"] and "way" not in r, f"5 m long in a bay 3 m deep, the door at its side: {r.get('way')}")
    c = p.evaluate(BAY, ["C", 10, 9, 10, 7, 0])
    r = p.evaluate(OF, [c, {"size": [5, 2]}])
    t.ok(r.get("way") and near(r["way"]["drive"], 19 - max(q[1] for q in r["spot"]["outline"]) * 0.5, 0.35), f"nose first where it is deep enough, and how far: {r.get('way')}")
    t.same(p.errors, [], "no errors")


LINES = "(l)=>{state.grid.lines=l.map(([a,b,t])=>({id:uid(),a,b,t:t||.2}));layWalls();markBase();refreshAll();}"
BOX = lambda x0, y0, x1, y1: [[[x0, y0], [x1, y0]], [[x1, y0], [x1, y1]], [[x1, y1], [x0, y1]], [[x0, y1], [x0, y0]]]


@check
def compare_never_a_wrong_yes(t):
    """From a review of the code, 1 January: each of these once said yes, or a better figure than is so"""
    # a door narrower than the machine
    p = floor(t, 30, 20)
    p.evaluate(LINES, BOX(4, 4, 16, 14))
    p.evaluate("()=>{mk('roller',9.05,14,0,{w:3});refreshAll();}")
    a = p.evaluate(BAY, ["A", 5, 5, 8, 6, 0])
    for wide, ok in ((2.9, True), (3.1, False)):
        r = p.evaluate(OF, [a, {"size": [5, wide]}])
        t.ok(r["fit"]["ok"] and ("way" in r) == ok, f"{wide} m wide, a door of 3 m: {r.get('way')}")
        if ok:
            t.ok(r["way"]["wide"] <= 3.001, f"no wider than the door: {r['way']['wide']}")
    # a route beside the lane is not the end of it
    p = floor(t, 30, 20)
    a = p.evaluate(BAY, ["A", 5, 5, 8, 6, 0])
    p.evaluate("()=>{state.traffic=cleanTraffic({routes:[{id:'r',name:'R',who:'forklift',kind:'vehicle',width:2,pts:[[0,8],[60,8]]}]},60,40);refreshAll();}")
    r = p.evaluate(OF, [a, {"size": [6, 2.5]}])
    t.ok(r["way"]["drive"] > 1, f"it goes past the route, not into it: {r['way']['drive']} m")
    # a door into a closed room
    p = floor(t, 30, 20)
    p.evaluate(LINES, BOX(4, 4, 16, 14) + BOX(16, 6, 24, 12))
    p.evaluate("()=>{mk('roller',16,9,90,{w:4});refreshAll();}")
    a = p.evaluate(BAY, ["A", 5, 5, 8, 6, 0])
    r = p.evaluate(OF, [a, {"size": [5, 2]}])
    t.ok("way" not in r, f"the store is no way out: {r.get('way')}")
    p.evaluate("()=>{mk('roller',24,9,90,{w:4});refreshAll();}")
    r = p.evaluate(OF, [a, {"size": [5, 2]}])
    t.ok("way" in r, "until the store has a door of its own")
    # no reaching a bench through a wall
    p = floor(t, 30, 20)
    p.evaluate(LINES, [[[12, 0], [12, 20]]])
    p.evaluate("()=>{mk('bench',12.7,8,90);refreshAll();}")
    a = p.evaluate(BAY, ["A", 5, 5, 6, 6, 0])
    for turn in (90, 270):
        p.evaluate("d=>{const i=state.instances[0];putAtAngle(i,12.7,8,d);refreshAll();}", turn)
        r = p.evaluate(OF, [a, {"size": [4, 2]}])
        t.ok(not r["walks"]["bench"], f"a bench behind a wall, turned {turn}: {r['walks']['bench']}")
    t.same(p.errors, [], "no errors")


@check
def compare_moving_it_has_to_help(t):
    """'Fits if you move the bin' is only said when it then fits"""
    p = floor(t, 30, 20)
    a = p.evaluate(BAY, ["A", 5, 5, 8, 6, 0])
    p.evaluate("()=>{mk('bin',6,10,0);refreshAll();}")
    r = p.evaluate(OF, [a, {"size": [7, 5]}])
    t.ok(not r["fit"]["ok"] and len(r["fit"]["inWay"]) == 1, "the bin alone is in the way")
    p.evaluate("()=>{state.traffic=cleanTraffic({areas:[{id:'n',kind:'nogo',name:'Keep out',x:14,y:10,w:12,h:4}]},60,40);refreshAll();}")
    r = p.evaluate(OF, [a, {"size": [7, 5]}])
    t.ok(not r["fit"]["ok"] and not r["fit"].get("inWay"), f"with a no-go area there too, moving the bin is not enough: {r['fit']}")
    # an empty box is not nought
    p.evaluate("a=>{openBayCard(a,false,false);mk('ute',20,14,0);refreshAll();}", a)
    p.evaluate(BAY, ["B", 18, 5, 8, 6, 0])
    p.evaluate("a=>{openCompare(a);}", a)
    p.fill("#cmpRound", "")
    p.press("#cmpRound", "Tab")
    p.wait_for_timeout(150)
    t.same(p.evaluate("cmp.round"), 1, "cleared, the room to walk round stays")
    t.same(p.errors, [], "no errors")


@check
def compare_a_tight_fit_is_a_fit(t):
    """A metre round is a metre, though the mesh is a little finer than 0.1 m"""
    p = floor(t, 30, 20)
    p.evaluate("()=>{state.grid=makeRectArea(30,20,.25,0,false);refreshAll();}")
    p.evaluate(LINES, [[[3.9, 2], [3.9, 18], 0.2], [[11.35, 2], [11.35, 18], 0.2]])
    a = p.evaluate(BAY.replace("*2", "*4"), ["A", 5, 5, 5.25, 8, 0])
    r = p.evaluate(OF, [a, {"size": [8, 5.25]}])
    t.ok(r["fit"]["ok"], f"walls exactly 1 m off each side: {r['fit']}")
    t.same(p.errors, [], "no errors")


@check
def compare_a_no_go_on_the_site_counts_inside(t):
    """One plan, many views: a no-go area drawn on the site over a building is no-go in its bays"""
    p = floor(t, 30, 20)
    p.evaluate("()=>{const s=blankState();s.name='W';s.grid=makeRectArea(80,60,1,2,false);s.traffic=fullTraffic({areas:[{id:'shed',kind:'building',name:'Shed',x:10,y:10,w:30,h:20},{id:'ng',kind:'nogo',name:'Demolition',x:5,y:15,w:15,h:10}],routes:[]});closeModals();showState(s,true);ui.snapOff=true;}")
    ox, oy, cs = p.evaluate("()=>{openPlace('shed');endZoom();const st=storeyAt(site.at);return [st.ox,st.oy,state.grid.cellSize]}")
    # inside, the no-go runs from the left wall to 10 m, and from 5 to 15 m down; the bay from 2 and 4 m
    a = p.evaluate(BAY.replace("*2", f"*{1 / cs}"), ["Bay", ox + 2, oy + 4, 10, 8, 0])
    r = p.evaluate(OF, [a, {"size": [6, 3]}])
    t.ok(not r["fit"]["ok"], f"1 m of the bay is clear above it: {r['spot'] and r['spot']['outline']}")
    big = p.evaluate(OF, [a, None])
    t.ok(not big.get("most") or big["most"]["size"][0] * big["most"]["size"][1] < 15, f"nowhere near all of the bay: {big.get('most')}")
    t.same(p.errors, [], "no errors")
