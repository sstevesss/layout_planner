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
    t.ok("Demolition" in p.inner_text("#tpLook"), "it is in the list, with nothing drawn for traffic in here")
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
    t.same(p.evaluate("kinds()"), sorted(["crane", "lift", "nogo", "danger", "testing", "loading", "dock", "plantwork", "plantonly", "reversing"]), "with a doorway there")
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
