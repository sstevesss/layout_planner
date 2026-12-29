"""What reaches from one floor of a site to another: marked areas, room to work, routes through doors, and accepting a warning once.

    python tests/check.py whole
"""
from places import DOOR, PUT, SAID, SITE

CHECKS = []
SHOWN = "a=>acrossIssues().map(i=>[i.key.split(':')[0],i.text])"
AREA = "a=>{pushUndo();trafficEdit().areas.push(a);refreshAll();}"
WALK = "([x,y,w])=>{for(let i=0;i<w;i++)state.grid.cells[y*state.grid.cols+x+i]=4;refreshAll();}"
IN, OUT = "()=>{openPlace('shed');endZoom();}", "()=>{backToSite();endZoom();}"


def check(fn):
    CHECKS.append(fn)
    return fn


def start(t):
    """The shed is 10 to 40 m across and 10 to 30 m down, on half metre squares inside. A square inside is 2*(metres - 10) + 4"""
    p = t.page()
    p.evaluate(SITE)
    return p


@check
def whole_site_no_go_covers_a_building(t):
    p = start(t)
    p.evaluate(AREA, {"id": "ng", "kind": "nogo", "name": "Demolition", "x": 5, "y": 15, "w": 15, "h": 10})
    p.evaluate(IN)
    t.same(p.evaluate(SHOWN), [], "nothing there to warn about")
    kept = p.evaluate("new Set(keptSquares().map(String)).size")
    t.ok(300 < kept <= 400, f"better layouts keep off the part inside: {kept} squares")
    p.evaluate(WALK, [8, 20, 30])
    said = p.evaluate(SHOWN)
    t.same(said, [["walkarea", "A green walkway goes through ‘Demolition’ (no go), out on the site."]], "said inside, though a wall is between")
    p.evaluate("()=>{goTraffic(3);evalNow();}")
    t.ok("Demolition" in p.evaluate("document.querySelector('#tpLook').textContent"), "it is in the list, with nothing drawn for traffic in here")
    p.evaluate("()=>{pushUndo();trafficEdit().routes.push({id:'q',name:'Tug',vehicle:'tug',width:2,twoWay:true,pts:[[10,24],[50,24]]});refreshAll();}")
    t.same([k for k, _ in p.evaluate(SHOWN)], ["through", "walkarea"], "a route through it as well")
    p.evaluate(OUT)
    t.same(p.evaluate(SHOWN), [["through", "‘Tug’ in Shed goes through ‘Demolition’ (no go)."], ["walkarea", "A green walkway in Shed goes through ‘Demolition’ (no go)."]], "the same two, said outside")
    p.evaluate("()=>{const a=state.traffic.areas.find(a=>a.id==='ng');a.x=0;a.w=11;refreshAll();}")
    t.same(p.evaluate(SHOWN), [], "lapping over the wall by a square is not meant for the inside")
    # one storey up nothing is said
    p.evaluate("()=>{const a=state.traffic.areas.find(a=>a.id==='ng');a.w=20;refreshAll();openPlace('shed');endZoom();addStorey();endZoom();}")
    t.same(p.evaluate(SHOWN), [], "nothing a storey up")
    # a plan with no buildings
    p.evaluate("()=>{const s=blankState();s.grid=makeRectArea(20,20,1,2,true);showState(s,true);}")
    t.same(p.evaluate("[acrossIssues().length,keptAcross().length]"), [0, 0], "one floor has nothing across it")


@check
def whole_site_walls_stop_some_areas(t):
    """What spreads over the floor stops at a wall and goes through a doorway. A crane goes over the roof, but not out from under it"""
    p = start(t)
    p.evaluate(IN)
    p.evaluate(WALK, [6, 20, 30])
    oy = p.evaluate("storeyAt(site.at).oy")
    p.evaluate(OUT)
    p.evaluate("""()=>{window.kinds=()=>Object.keys(AREA_KINDS).filter(k=>{state.traffic.areas=state.traffic.areas.filter(a=>a.id!=='z');
      state.traffic.areas.push({id:'z',kind:k,x:4,y:15,w:10,h:8});return acrossIssues().length>0;}).sort();}""")
    t.same(p.evaluate("kinds()"), ["crane", "lift", "nogo"], "through a wall")
    p.evaluate(IN)
    p.evaluate("a=>(" + DOOR + ")(a)", oy + 7)
    p.evaluate(OUT)
    t.same(p.evaluate("kinds()"), sorted(["crane", "lift", "nogo", "testing", "loading", "dock", "plantwork", "plantonly", "reversing"]), "with a doorway there. Dangerous goods say nothing about a walkway, on one floor or two")
    # from inside out: a jib crane and a lifting area need the doorway too. The walkway is outside now
    p.evaluate("()=>{state.traffic.areas=state.traffic.areas.filter(a=>a.id!=='z');for(let y=15;y<23;y++)state.grid.cells[y*state.grid.cols+9]=4;refreshAll();openPlace('shed');endZoom();}")
    p.evaluate(AREA, {"id": "jib", "kind": "crane", "x": 0, "y": 16, "w": 14, "h": 12})
    t.same(p.evaluate(SHOWN), [["walkcrane", "A green walkway out on the site goes under ‘Overhead or jib crane’. Keep people out while it lifts."]], "a crane inside reaches out through the doorway")
    p.evaluate("()=>{state.instances.find(i=>i.typeId==='door').y+=20;refreshAll();}")
    t.same(p.evaluate(SHOWN), [], "but not through the wall")


@check
def whole_site_sparks_said_once(t):
    p = start(t)
    p.evaluate(AREA, {"id": "gas", "kind": "danger", "name": "Gas store", "x": 5, "y": 14, "w": 8, "h": 8})
    p.evaluate(IN)
    oy = p.evaluate("storeyAt(site.at).oy")
    p.evaluate("a=>(" + DOOR + ")(a)", oy + 7)
    p.evaluate(AREA, {"id": "weld", "kind": "hotwork", "name": "Welding", "x": 1, "y": 18, "w": 14, "h": 10})
    want = "is in reach of"
    inside = p.evaluate(SHOWN)
    p.evaluate(OUT)
    outside = p.evaluate(SHOWN)
    t.ok([len(inside), len(outside)] == [1, 1] and want in inside[0][1] and want in outside[0][1], f"one line on each side: {inside} {outside}")


@check
def whole_site_areas_are_drawn_inside(t):
    p = start(t)
    p.evaluate(IN)
    shot = "()=>{render();return cv.toDataURL();}"
    before = p.evaluate(shot)
    p.evaluate("()=>{siteState().traffic.areas.push({id:'ng',kind:'nogo',x:5,y:15,w:15,h:10});}")
    t.ok(p.evaluate(shot) != before, "a no go area over the building shows inside it")
    before = p.evaluate(shot)
    p.evaluate("()=>{siteState().traffic.areas.find(a=>a.id==='ng').kind='parkcar';}")
    t.ok(p.evaluate(shot) != before, "parking on the other side of the wall does not")


BODY = """()=>acrossIssues().filter(i=>i.key.startsWith('into:')).map(i=>i.text)"""


@check
def whole_site_routes_meet_what_is_inside_the_door(t):
    p = start(t)
    put = lambda *a: p.evaluate("a=>(" + PUT + ")(...a)", list(a))
    t.ok(p.evaluate("addSiteDoor('shed',10,20,'roller')"), "a roller door in the left wall, 18 to 22 m down")
    p.evaluate("()=>{trafficEdit().routes.push({id:'q',name:'Forklift',vehicle:'forklift',width:3,twoWay:true,pts:[[2,20],[10,20]]});refreshAll();}")
    t.same(p.evaluate(BODY), [], "nothing in the way")
    p.evaluate(IN)
    ox, oy = p.evaluate("[storeyAt(site.at).ox,storeyAt(site.at).oy]")
    put("Bench", ox + 2, oy + 9)
    t.same(p.evaluate(BODY), ["‘Forklift’ out on the site goes through Roller door, and Bench is in its way just inside."], "said inside, where the bench is")
    t.ok(p.evaluate("()=>{const s=new Set(keptSquares().map(String));return s.size>0&&cellsOf(state.instances.find(i=>i.typeId==='Bench')).some(c=>s.has(String(c)))}"), "better layouts keep that spot free")
    p.evaluate(OUT)
    t.same(p.evaluate(BODY), ["‘Forklift’ goes through Roller door, and Bench is in its way just inside, in Shed."], "and outside, where the route is")
    p.evaluate("()=>{openPlace('shed');endZoom();state.instances.find(i=>i.typeId==='Bench').y+=10;refreshAll();}")
    t.same(p.evaluate(BODY), [], "beside the way in it is not in the way")
    # carried on inside, the route there is looked at as any other
    p.evaluate("()=>{state.instances.find(i=>i.typeId==='Bench').y-=10;trafficEdit().routes.push({id:'r',name:'Forklift',vehicle:'forklift',width:3,twoWay:true,from:'q',fromEnd:1,pts:[[4.5,24],[40,24]]});refreshAll();}")
    t.same([p.evaluate(BODY), p.evaluate("allTrafficIssues().filter(i=>i.key==='into:r').length")], [[], 1], "one line, from the route inside")
    # the other way: a route inside that nothing carries on from outside
    p.evaluate("()=>{delete state.traffic.routes[0].from;state.instances.find(i=>i.typeId==='Bench').placed=false;siteState().traffic.routes=[];refreshAll();backToSite();endZoom();}")
    put("Skip", 7, 19)
    t.same(p.evaluate(BODY), ["‘Forklift’ in Shed goes through Roller door, and Skip is in its way just outside."], "a skip outside the door")
    p.evaluate(IN)
    t.same(p.evaluate(BODY), ["‘Forklift’ goes through Roller door, and Skip is in its way just outside."], "said inside as well")


@check
def whole_site_room_to_work_through_a_doorway(t):
    p = start(t)
    put = lambda *a: p.evaluate("a=>(" + PUT + ")(...a)", list(a))
    room = "()=>checkLayout().filter(i=>/room|need/.test(i.code)).map(i=>[i.code.split(':')[0],i.severity,i.text])"
    p.evaluate(IN)
    ox, oy = p.evaluate("[storeyAt(site.at).ox,storeyAt(site.at).oy]")
    put("Saw", ox + 1, oy + 8)
    p.evaluate("()=>{const t=state.types.find(t=>t.id==='Saw');t.clear={left:4};t.rev++;refreshAll();}")
    t.same(sorted({k for k, _, _ in p.evaluate(room)}), ["room-wall"], "against a wall, it has no room")
    p.evaluate("a=>(" + DOOR + ")(a)", oy + 7)
    t.same(p.evaluate(room), [], "out through the doorway it has")
    p.evaluate("()=>{goTraffic(3);evalNow();}")
    t.same(p.evaluate("ui.lastEval.invalid.length"), 0, "and it counts as standing there in the figures")
    p.evaluate(OUT)
    put("Skip", 7, 18)
    t.same(p.evaluate(room), [["reach-room", "error", "Skip is in the space Saw, in Shed, needs kept clear."]], "something out there is in its way")
    p.evaluate(IN)
    t.same(p.evaluate(room), [["reach-need", "error", "Skip, out on the site, is in the space Saw needs kept clear."]], "said inside as well")
    p.evaluate("()=>{siteState().instances.find(i=>i.typeId==='Skip').y+=6;refreshAll();}")
    t.same(p.evaluate(room), [], "moved along, it is not")


@check
def whole_site_accepted_once(t):
    p = start(t)
    p.evaluate(AREA, {"id": "ng", "kind": "crane", "name": "Yard crane", "x": 5, "y": 15, "w": 15, "h": 10})
    p.evaluate(IN)
    p.evaluate(WALK, [8, 20, 30])
    open_ = "()=>trafficIssues().filter(i=>i.wide).length"
    done = "()=>acceptedIssues().filter(i=>i.wide).map(i=>i.by.why)"
    key = p.evaluate("trafficIssues().find(i=>i.wide).key")
    t.ok(p.evaluate("k=>acceptIssue(k,'Never used in work hours','Site manager')", key), "accepted inside")
    t.same([p.evaluate(open_), p.evaluate(done)], [0, ["Never used in work hours"]], "gone from the list inside")
    p.evaluate(OUT)
    t.same([p.evaluate(open_), p.evaluate(done)], [0, ["Never used in work hours"]], "and out on the site, with the reason")
    p.evaluate("()=>{const o=serializeProject();showState(deserialize(JSON.parse(JSON.stringify(o))),true);}")
    t.same(p.evaluate(open_), 0, "kept in the file")
    # either side moving asks again, and moving back is as it was
    p.evaluate("()=>{state.traffic.areas.find(a=>a.id==='ng').x+=1;refreshAll();}")
    t.same(p.evaluate(open_), 1, "the crane moved: asked again")
    p.evaluate("()=>{state.traffic.areas.find(a=>a.id==='ng').x-=1;refreshAll();openPlace('shed');endZoom();}")
    t.same(p.evaluate(open_), 0, "moved back")
    p.evaluate(WALK, [8, 21, 30])
    t.same(p.evaluate(open_), 1, "the walkway changed: asked again")
    p.evaluate("()=>{for(let i=0;i<30;i++)state.grid.cells[21*state.grid.cols+8+i]=1;refreshAll();backToSite();endZoom();}")
    # taken off from the other side, and Undo brings it back
    p.evaluate("k=>reopenIssue(k)", key)
    t.same(p.evaluate(open_), 1, "the reason is taken off from outside")
    p.evaluate("()=>{undo();endZoom();}")
    t.same([p.evaluate("site.at&&site.at.area"), p.evaluate(open_)], ["shed", 0], "Undo goes to where it was kept and puts it back")


@check
def whole_site_needs_one_assembly_area(t):
    """What a site needs one of is asked for once, and reasons saved on one floor by earlier versions count for all"""
    p = start(t)
    asked = "()=>trafficIssues().map(i=>i.key).filter(k=>['nomuster','noentrance','nopeopleentry'].includes(k)).sort()"
    every = ["noentrance", "nomuster", "nopeopleentry"]
    p.evaluate(IN)
    p.evaluate(AREA, {"id": "park", "kind": "parkplant", "x": 8, "y": 8, "w": 6, "h": 6})
    t.same(p.evaluate(asked), every, "asked for inside while the site has none")
    # as earlier versions kept it: the key, and a number made from the words and squares
    p.evaluate("()=>{const i=allTrafficIssues().find(i=>i.key==='nomuster');let h=7;for(const c of i.text+JSON.stringify(i.cells))h=(Math.imul(h,31)+c.charCodeAt(0))|0;state.traffic.accepted.push({key:'nomuster',mark:(h>>>0).toString(36),why:'On the street',who:'Owner',when:'1 June'});refreshAll();}")
    t.same(p.evaluate(asked), ["noentrance", "nopeopleentry"], "an earlier reason still counts")
    p.evaluate(OUT)
    t.same(p.evaluate(asked), ["noentrance", "nopeopleentry"], "for the whole site")
    p.evaluate("()=>{trafficEdit().signs.push({id:'g',type:'gatein',x:3,y:3});refreshAll();openPlace('shed');endZoom();}")
    t.same(p.evaluate(asked), ["nopeopleentry"], "an entry on the site is enough")
