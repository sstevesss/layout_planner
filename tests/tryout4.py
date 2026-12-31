"""Checks for what the fourth round of new people ran into on the new screen."""
from using import settle

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


def start(t):
    p = t.page(width=1366, height=768)
    p.evaluate("()=>{closeModals();const s=blankState();s.grid=makeRectArea(40,30,1,0,false);showState(s,true);goTraffic(2);fitZoom();}")
    settle(p)
    return p


def spot(p, x, y):
    r = p.evaluate("()=>{const r=cv.getBoundingClientRect();return [r.left,r.top,ui.px]}")
    return r[0] + x * r[2], r[1] + y * r[2]


def drag(p, a, b):
    p.mouse.move(*spot(p, *a)); p.mouse.down(); p.mouse.move(*spot(p, *b), steps=6); p.mouse.up(); settle(p, 60)


ROUTE = "pts=>{state.traffic=cleanTraffic({routes:[{id:'r',vehicle:'truck',name:'Trucks',width:3,pts}]},state.grid.cols,state.grid.rows);refreshAll();selectThing('route','r');}"
PTS = "()=>state.traffic.routes[0].pts"


@check
def tryout_route_points_go_where_dragged(t):
    p = start(t)
    p.evaluate(ROUTE, [[4, 20], [20, 20], [20, 8]])
    settle(p)
    drag(p, (20, 20), (24, 14))
    t.same(p.evaluate(PTS)[1], [24, 14], "a corner goes up and across")
    drag(p, (20, 8), (30, 5))
    t.same(p.evaluate(PTS)[2], [30, 5], "an end goes anywhere")
    drag(p, (24, 14), (30.2, 19.8))
    t.same(p.evaluate(PTS)[1], [30, 20], "and it still lines up square with the points beside it")
    t.same(p.errors, [], "no errors")


@check
def tryout_route_too_wide_for_its_door(t):
    p = start(t)
    p.evaluate("""()=>{loadState(exampleSite(),{fit:true});goTraffic(2);const r=trafficEdit().routes.find(r=>r.name==='Forklift run'),a=siteState().traffic.areas.find(a=>a.name==='Workshop'),d=siteDoors(a)[0];
      r.width=d.wide*state.grid.cellSize+3;r.pts=[[d.mid[0]-1,d.mid[1]],...r.pts.slice(1)];refreshAll();}""")
    said = p.evaluate("allTrafficIssues().filter(i=>i.key.startsWith('solid')).map(i=>i.text)")
    t.ok(len(said) == 1 and "m wide and does not fit through Roller door" in said[0] and "Nothing can drive" not in said[0], f"it says the door is too narrow: {said}")


@check
def tryout_marked_words_do_not_stop_a_drag(t):
    p = start(t)
    p.evaluate("()=>goLayout()")
    p.evaluate("()=>getSelection().selectAllChildren(document.querySelector('#shelfList'))")
    b = p.locator("#shelfList .shelfitem:has-text('Workbench')").first
    b.scroll_into_view_if_needed()
    q = b.bounding_box()
    p.mouse.move(q["x"] + 40, q["y"] + 15); p.mouse.down(); p.mouse.move(*spot(p, 10, 10), steps=8); p.mouse.up(); settle(p)
    t.same(p.evaluate("state.instances.filter(i=>i.placed).length"), 1, "it lands on the floor")
    t.same(p.evaluate("getComputedStyle(document.querySelector('#nearBar')).userSelect"), "none", "words on the bars cannot be marked")


@check
def tryout_make_your_own(t):
    p = start(t)
    p.evaluate("()=>goLayout()")
    p.fill("#shelfFind", "chair")
    p.click("#shelfOwn")
    t.same(p.input_value("#qname"), "Chair", "the word looked for is its name")
    p.evaluate("closeModals()")
    p.click("#shelfMore")
    p.fill("#libSearch", "chair")
    p.click("#libNone button")
    t.ok(p.is_visible("#quickModal") and p.input_value("#qname") == "Chair", "and from the library")
    p.evaluate("()=>{closeModals();loadState(exampleSite(),{fit:true});goLayout();}")
    p.fill("#shelfFind", "zzz")
    p.evaluate("()=>{openPlace(siteState().traffic.areas.find(a=>a.name==='Workshop').id);endZoom();}")
    t.ok(p.input_value("#shelfFind") == "" and p.is_visible("#shelfList .shelfitem"), "going in empties the search")


@check
def tryout_blocked_route_is_said_everywhere(t):
    p = start(t)
    p.evaluate("""()=>{goLayout();const ty={id:'k',name:'Racking',color:'#d97706',qty:1,rotate:true,cells:[[0,0],[1,0],[2,0]],access:[],wall:[],danger:[],rev:0,placement:'floor'};
      state.types.push(ty);syncInstances(ty,false);Object.assign(state.instances[0],{x:10,y:19,placed:true});
      state.traffic=cleanTraffic({routes:[{id:'r',vehicle:'forklift',name:'Forklift',width:3,pts:[[4,20],[30,20]]}]},40,30);refreshAll();}""")
    p.wait_for_function("document.querySelector('#warnBtn').textContent.includes('blocked')")
    t.ok("Everything fits" not in p.inner_text("#warnBtn"), "no green tick over a route that cannot be driven")
    words = """()=>{const said=[],was=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(s,...a){said.push(String(s));return was.call(this,s,...a);};
      try{composeExportBase({main:'current',title:'x',legend:false,routes:true});}finally{CanvasRenderingContext2D.prototype.fillText=was;}return said.join('\\n');}"""
    got = p.evaluate(words)
    t.ok("To sort out first: ‘Forklift’ runs into Racking" in got, "the printed sheet says so")
    p.click("#warnBtn")
    settle(p)
    box = p.evaluate("()=>{const r=$('#tpLook').getBoundingClientRect(),v=$('#trafficPanel .pbody').getBoundingClientRect();return [r.top>=v.top-2,r.top<v.top+v.height*0.6,r.height>0]}")
    t.same(box, [True, True, True], "and the click brings the list into view")
    p.evaluate("()=>{putAt(state.instances[0],10,3,0);refreshAll();goLayout();}")
    p.wait_for_function("document.querySelector('#warnBtn').textContent.includes('blocked')===false")
    t.ok("blocked" not in p.inner_text("#warnBtn") and "To sort out" not in p.evaluate(words), f"clear again once it is moved: {p.inner_text('#warnBtn')} {p.evaluate(words)[-900:]}")


@check
def tryout_right_click_takes_a_point_out(t):
    p = start(t)
    for kind, lst in (("barrier", "barriers"), ("route", "routes")):
        extra = "vehicle:'truck',name:'Trucks',width:3," if kind == "route" else ""
        p.evaluate("([l,x])=>{state.traffic=cleanTraffic({[l]:[Object.assign({id:'b',pts:[[4,20],[12,12],[20,20]]},x)]},40,30);selectThing(null);refreshAll();}",
                   [lst, {"vehicle": "truck", "name": "Trucks", "width": 3} if extra else {}])
        settle(p)
        pts = f"state.traffic.{lst}[0].pts"
        p.mouse.click(*spot(p, 8, 16), button="right")
        t.same(len(p.evaluate(pts)), 3, f"{kind}: on the line between points it does nothing")
        p.mouse.click(*spot(p, 12, 12), button="right"); settle(p, 60)
        t.same(p.evaluate(pts), [[4, 20], [20, 20]], f"{kind}: the point is gone, without choosing the line first")
        p.mouse.click(*spot(p, 4, 20), button="right"); settle(p, 60)
        t.same(len(p.evaluate(pts)), 2, f"{kind}: a line keeps two points")
        t.ok("needs two points" in p.inner_text("#toast"), "and it says so")
        p.keyboard.press("Control+z"); settle(p, 60)
        t.same(len(p.evaluate(pts)), 3, f"{kind}: undo brings it back")
    p.evaluate("()=>{state.traffic=undefined;selectThing(null);refreshAll();setTool('barrier');}")
    for q in ((5, 5), (10, 5), (10, 10)):
        p.mouse.click(*spot(p, *q))
    p.mouse.click(*spot(p, 10, 5), button="right")
    t.same(p.evaluate("ui.traffic.draft.pts"), [[5, 5], [10, 10]], "and on a line still being drawn")
    t.same(p.errors, [], "no errors")


@check
def tryout_floor_stays_put_when_panels_open(t):
    p = start(t)
    at = "()=>{const r=cv.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),ui.px]}"
    seen = "()=>{const r=cv.getBoundingClientRect(),v=$('#canvasWrap').getBoundingClientRect();return r.left>=v.left&&r.right<=v.right&&r.top>=v.top&&r.bottom<=v.bottom}"

    def close(a, b, why):
        t.ok(a[2] == b[2] and abs(a[0] - b[0]) < 2 and abs(a[1] - b[1]) < 2, f"{why}: {a} {b}")

    p.evaluate("()=>{goLayout();ns.side=null;ns.list=false;drawFrame();}"); settle(p)
    p.evaluate("()=>{ui.px=12;sizeCanvas();lookTo(20*12+40,15*12);}"); settle(p)      # small enough to clear the panel once moved over
    first = p.evaluate(at)
    p.evaluate("()=>LAY_TOOLS.things()"); settle(p)
    t.ok(p.evaluate(at)[2] == first[2] and p.evaluate(seen), f"the list opens: same size, all of it in view {first} {p.evaluate(at)}")
    p.evaluate("()=>LAY_TOOLS.things()"); settle(p)
    close(p.evaluate(at), first, "and shuts: it is back where it was")
    p.evaluate("()=>fitZoom()"); settle(p)
    full = p.evaluate(at)
    p.evaluate("()=>openSide(4)"); settle(p)
    t.ok(p.evaluate(seen), "a panel with no room beside the floor: it is made smaller, and all in view")
    p.evaluate("()=>closeSide()"); settle(p)
    close(p.evaluate(at), full, "shut again, it is just as it was")
    p.evaluate("()=>{ui.px=40;sizeCanvas();lookTo(800,600);}"); settle(p)
    near = p.evaluate(at)
    for go in ("openSide(4)", "closeSide()", "LAY_TOOLS.things()", "goTraffic(2)", "goLayout()"):
        p.evaluate(f"()=>{{{go}}}"); settle(p)
        close(p.evaluate(at), near, f"zoomed in, {go} does not move it")
    t.same(p.errors, [], "no errors")


@check
def tryout_bays_by_hand(t):
    p = start(t)
    p.evaluate("()=>{goLayout();ns.list=false;drawFrame();fitZoom();}"); settle(p)
    names = "()=>state.zones.map(z=>z.name)"
    size = "()=>state.zones.map(z=>{const b=bayBoxOf({kind:'zone',id:z.id});return [b.x,b.y,b.w,b.h]})"
    p.click("#strip [data-tool3=room]"); p.click("#roomBay")
    drag(p, (4.2, 3.8), (9.8, 10.2))
    t.same([p.evaluate(names), p.evaluate(size)], [["Bay 1"], [[4, 4, 6, 6]]], "the box is the bay")
    t.ok([p.input_value("#bayCard [data-n=w]"), p.input_value("#bayCard [data-n=h]")] == ["6", "6"] and p.evaluate("document.activeElement===$('#bayCard input')"), "its size, and its name ready to type over")
    p.keyboard.type("Truck bay 1")
    for _ in range(3):
        p.click("#bayCard [data-b=more]"); settle(p, 60)
    t.same(p.evaluate(names), ["Truck bay 1", "Truck bay 2", "Truck bay 3", "Truck bay 4"], "another the same counts on")
    t.same(p.evaluate(size), [[4, 4, 6, 6], [10, 4, 6, 6], [16, 4, 6, 6], [22, 4, 6, 6]], "side by side")
    p.keyboard.press("Enter")
    t.ok(not p.is_visible("#bayCard"), "Enter is Done")
    p.keyboard.press("Control+z"); settle(p, 60)
    t.same(len(p.evaluate(names)), 3, "undo takes one back")
    n = p.evaluate("ui.bayNames[1]")
    r = p.evaluate("()=>{const r=cv.getBoundingClientRect();return [r.left,r.top]}")
    p.mouse.click(r[0] + n["x"] + 5, r[1] + n["y"] + 5); settle(p, 60)
    t.same(p.input_value("#bayCard input"), "Truck bay 2", "a click on its name opens it again")
    p.keyboard.press("Control+a"); p.keyboard.type("Wash"); p.keyboard.press("Escape")
    t.same(p.evaluate(names)[1], "Wash", "renamed")
    p.click("#strip [data-tool3=room]"); p.click("#roomBay"); p.keyboard.press("Escape")
    drag(p, (4.5, 15.5), (9.5, 20.5))
    t.same(len(p.evaluate(names)), 3, "Esc stops: a drag is a drag again")
    p.click("#strip [data-tool3=room]"); p.click("#roomBay")
    drag(p, (2.5, 8.5), (11.5, 12.5))
    t.same([p.evaluate(size)[0], p.evaluate("state.grid.zones.filter(v=>v===1).length")], [[4, 4, 6, 6], 36], "a bay drawn over another leaves it whole")
    t.same(p.errors, [], "no errors")


@check
def tryout_turn_stays_out_of_walls(t):
    p = start(t)
    p.evaluate("""()=>{goLayout();for(let x=0;x<40;x++)state.grid.cells[5*40+x]=2;
      const ty={id:'k',name:'Shelves',color:'#d97706',qty:2,rotate:true,cells:[[0,0],[1,0],[2,0],[3,0]],access:[],wall:[[0,-1],[1,-1],[2,-1],[3,-1]],danger:[],rev:0,placement:'floor'};
      state.types.push(ty);syncInstances(ty,false);Object.assign(state.instances[0],{x:10,y:6,placed:true});Object.assign(state.instances[1],{x:20,y:6,placed:true});refreshAll();}""")
    hit = "()=>state.instances.filter(i=>i.placed&&cellsOf(i).some(([x,y])=>state.grid.cells[y*40+x]===2)).length"
    for n in range(4):
        p.evaluate("()=>{selection=new Set([state.instances[0].id]);ui.selected=state.instances[0].id;rotateSelected();}")
        t.same([p.evaluate(hit), p.evaluate("state.instances[0].r")], [0, (n + 1) % 4], "turned, and not in the wall")
    t.ok(p.evaluate("Math.abs(state.instances[0].x-10)+Math.abs(state.instances[0].y-6)<=8"), "and not far off")


@check
def tryout_small_things(t):
    p = start(t)
    p.evaluate("()=>{goLayout();openLibrary();}")
    p.fill("#libSearch", "zzz")
    t.same([p.is_visible("#libAbout"), p.is_disabled("#libAdd")], [False, True], "nothing found: nothing shown beside it, nothing to add")
    p.fill("#libSearch", "tool chest")
    t.same([p.is_visible("#libAbout"), p.input_value("#libName"), p.evaluate("!!libSel.wall")], [True, "Tool chest", False], "a tool chest is back, and needs no wall")
    p.evaluate("()=>{closeModals();addBuilding(12,8,1,'Shed');}")
    settle(p)
    p.click("#toast button")
    p.evaluate("endZoom()"); settle(p)
    t.ok(p.evaluate("!!site.at"), "a new building can be gone into from the message")
    t.same(p.errors, [], "no errors")


@check
def tryout_bays_moved_and_stretched(t):
    p = start(t)
    p.evaluate("()=>{goLayout();ns.list=false;drawFrame();fitZoom();}"); settle(p)
    size = "()=>state.zones.map(z=>{const b=bayBoxOf({kind:'zone',id:z.id});return [b.x,b.y,b.w,b.h]})"
    p.click("#strip [data-tool3=room]"); p.click("#roomBay")
    drag(p, (4.2, 3.8), (9.8, 10.2))
    drag(p, (7.5, 7.5), (13.5, 9.5))
    t.same(p.evaluate(size), [[10, 6, 6, 6]], "dragged by its middle")
    drag(p, (16, 12), (20, 14))
    t.same(p.evaluate(size), [[10, 6, 10, 8]], "a corner pulled")
    drag(p, (10, 9.5), (8, 9.5))
    t.same([p.evaluate(size), p.is_visible("#bayCard")], [[[8, 6, 12, 8]], True], "a side pulled, and the card is still there")
    p.click("#bayCard [data-b=more]"); settle(p, 60)
    drag(p, (25.5, 9.5), (15.5, 9.5))
    t.same(p.evaluate(size), [[8, 6, 12, 8], [20, 6, 12, 8]], "not onto another bay")
    p.click("#bayCard [data-b=done]")
    p.keyboard.press("Control+z"); p.keyboard.press("Control+z"); settle(p, 60)
    t.same(p.evaluate(size), [[10, 6, 10, 8]], "undo goes back a step at a time")
    p.evaluate("setEditing(false)")   # a new site is open for editing (edit_site.py)
    drag(p, (12.5, 9.5), (14.5, 11.5))
    t.same(p.evaluate(size), [[10, 6, 10, 8]], "with its card shut, a drag chooses things and the bay stays")
    t.same(p.errors, [], "no errors")


@check
def tryout_menu_and_hatching(t):
    p = start(t)
    p.evaluate("()=>{goLayout();closeSide();document.querySelector('header [data-side=\"4\"]').click();}")
    t.ok("Paint the body" not in p.inner_text("#toast") and p.evaluate("ns.side") == "step", "the Menu opens a panel and nothing else")
    p.evaluate("()=>{closeSide();}")
    p.evaluate("""()=>{const ty={id:'k',name:'Grinder',color:'#d97706',qty:1,rotate:true,cells:[[0,0]],access:[],wall:[],danger:[[1,0],[2,0]],rev:0,placement:'floor'};
      state.types.push(ty);syncInstances(ty,false);Object.assign(state.instances[0],{x:10,y:10,placed:true});refreshAll();fitZoom();}""")
    settle(p)
    p.mouse.move(*spot(p, 11.5, 10.5)); settle(p, 60)
    t.ok("exclusion zone of Grinder" in p.inner_text("#selTools"), "the red is explained under the mouse")
    p.mouse.move(*spot(p, 20.5, 20.5)); settle(p, 60)
    t.ok("Red" not in p.inner_text("#selTools") + p.evaluate("cv.title"), "and nothing is said over plain floor")
    p.evaluate("()=>{addBuilding(8,6,1,'Shed');}"); settle(p)
    t.same(p.evaluate("[ui.mode,editing(),!!buildingPicked()]"), ["arrange", True, True], "a new building is chosen and unlocked, and the layout stays")
    p.mouse.click(*spot(p, 38.5, 28.5)); settle(p, 60)
    t.same([p.evaluate("ui.mode"), p.evaluate("ns.side")], ["arrange", None], "and it still is after a click elsewhere")
    t.same(p.errors, [], "no errors")
