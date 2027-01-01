"""A site with places inside it: saving, opening, coming back and undo.

    python tests/check.py places
"""
from projects import CONTENT, profile, ready, settle, tab

CHECKS = []
WHOLE = "()=>{const o=serializeProject();delete o.savedAt;return JSON.stringify(o);}"
# a yard with a building, a repair bay and a solid obstacle on it
SITE = """()=>{const s=blankState();s.name='Works';s.grid=makeRectArea(80,60,1,2,false);
  s.traffic=fullTraffic({areas:[{id:'shed',kind:'building',name:'Shed',x:10,y:10,w:30,h:20},{id:'bay',kind:'bay',x:50,y:10,w:12,h:8},{id:'rock',kind:'solid',x:50,y:40,w:5,h:5}]});
  showState(s,true);openSide(`t3`);}"""
BENCH = "()=>{pushUndo();const t={id:'bench',name:'Bench',color:'#4f86c6',qty:1,rotate:true,cells:[[0,0],[1,0]],access:[],wall:[],danger:[],rev:0};state.types.push(t);syncInstances(t,false);Object.assign(state.instances[0],{x:8,y:8,placed:true});refreshAll();}"
WHERE = "()=>[site.at&&site.at.area,state.grid.cellSize,state.instances.length]"


def check(fn):
    CHECKS.append(fn)
    return fn


@check
def places_open_and_come_back(t):
    p = t.page()
    p.evaluate(SITE)
    p.evaluate("()=>{ui.traffic.sel={kind:'area',id:'shed'};renderTraffic();}")
    p.evaluate("openSide('t3')")
    p.click("#nearBar [data-t=goIn]")
    t.same(p.evaluate(WHERE), ["shed", 0.5, 0], "the shed is open, on finer squares, with a way back")
    t.same(p.inner_text("#placeWhere"), "Shed", "it says where you are")
    # 30 x 20 m outside with a 0.5 m wall all round
    t.same(p.evaluate("[state.grid.cells.filter(v=>v===1).length/4,state.grid.cells.filter(v=>v===2).length]"), [29 * 19, 2 * 60 + 2 * 38], "its floor and walls match its size on the site")
    t.same(p.evaluate("ui.view"), "traffic", "still working on traffic")
    p.evaluate(BENCH)
    p.click("#placeBack")
    t.same(p.evaluate(WHERE), [None, 1, 0], "back on the site, which has no bench")
    p.evaluate("()=>{ui.traffic.sel={kind:'area',id:'rock'};renderTraffic();}")
    t.ok(not p.is_visible("#tpOpen"), "a solid obstacle can't be opened")
    p.evaluate("openPlace('shed')")
    t.same(p.evaluate(WHERE), ["shed", 0.5, 1], "the bench is still there")
    t.ok(not p.evaluate("openPlace('bay')"), "no places inside places")
    p.evaluate("backToSite();openPlace('bay')")
    t.same(p.evaluate("[site.at,ui.focus.id,!!state.places.find(p=>p.area==='bay')]"), [None, "bay", False], "a bay is a closer look at the site, not a floor of its own")
    t.same(p.errors, [], "no errors")


@check
def places_are_saved(t):
    ctx = profile(t)
    p = tab(t, ctx)
    p.evaluate(SITE)
    p.evaluate("openPlace('shed')")
    p.evaluate(BENCH)
    p.fill("#projName", "Renamed inside")
    p.keyboard.press("Tab")
    settle(p)
    before = p.evaluate(WHOLE)
    p.reload()
    ready(p)
    t.same(p.evaluate(WHERE), ["shed", 0.5, 1], "opens in the place it was left in")
    t.same(p.evaluate(WHOLE), before, "nothing lost or changed")
    t.ok(p.evaluate("()=>{const o=JSON.parse(JSON.stringify(serializeProject()));showState(deserialize(o),true);backToSite();return true;}"), "a file opens")
    t.same(p.evaluate("[state.name,state.traffic.areas.length,state.places[0].storeys[0].s.instances.length]"), ["Renamed inside", 3, 1], "the site has the new name and the bench is inside")
    t.same(p.evaluate("()=>{const o=JSON.parse(JSON.stringify(serializeProject()));o.places.push({area:'bay',storeys:[{floor:{app:'x'}}]},null,{area:3});return deserialize(o).places.length;}"), 1, "damaged insides don't stop the rest")
    t.same(p.errors, [], "no errors")


@check
def places_leave_other_projects_alone(t):
    p = t.page()
    for kind in ("workshop", "yard", "storage"):
        p.evaluate("k=>loadExample(k)", kind)
        p.wait_for_function("state.instances.length>0")
        t.same(p.evaluate(WHOLE), p.evaluate(CONTENT), f"{kind}: saved exactly as one floor")
        t.ok("places" not in p.evaluate(WHOLE), f"{kind}: nothing of places in the file")


@check
def places_undo_goes_to_the_right_floor(t):
    p = t.page()
    p.evaluate(SITE)
    p.evaluate("openPlace('shed')")
    p.evaluate(BENCH)
    p.evaluate("()=>{backToSite();pushUndo();trafficEdit().areas.find(a=>a.id==='rock').x=60;refreshAll();}")
    end = p.evaluate(WHOLE)
    p.evaluate("undo()")
    t.same(p.evaluate("[site.at,state.traffic.areas.find(a=>a.id==='rock').x,storeyAt({area:'shed',storey:state.places[0].storeys[0].id}).s.instances.length]"), [None, 50, 1], "undo on the site leaves the inside alone")
    p.evaluate("undo()")
    t.same(p.evaluate(WHERE), ["shed", 0.5, 0], "the next undo goes inside to take the bench away")
    t.same(p.evaluate("site.root.traffic.areas.length"), 3, "the site is untouched")
    p.evaluate("redo()")
    t.same(p.evaluate(WHERE), ["shed", 0.5, 1], "redo puts it back")
    p.evaluate("redo()")
    t.same(p.evaluate(WHOLE), end, "and all of it is as it was")
    # a building deleted and brought back still has its inside
    p.evaluate("()=>{pushUndo();const T=trafficEdit();T.areas=T.areas.filter(a=>a.id!=='shed');refreshAll();}")
    t.ok("places" not in p.evaluate("Object.keys(serializeProject())"), "a building that is gone is not saved")
    p.evaluate("undo()")
    t.same(p.evaluate(WHOLE), end, "undo brings the building and its inside back")
    t.same(p.errors, [], "no errors")


@check
def places_lessons_give_the_place_back(t):
    p = t.page()
    p.evaluate(SITE)
    p.evaluate("openPlace('shed')")
    p.evaluate(BENCH)
    before = p.evaluate(WHOLE)
    p.evaluate("tutStart('space')")
    t.ok(p.evaluate("site.at===null&&site.root===null") and not p.is_visible("#placeBar"), "a lesson has a floor of its own")
    p.evaluate("tutEndBase(true)")
    t.same(p.evaluate(WHOLE), before, "the project comes back, in the same place")
    t.same(p.errors, [], "no errors")


@check
def places_optimiser_sees_only_the_open_one(t):
    p = t.page()
    p.evaluate(SITE)
    p.evaluate("openPlace('shed')")
    p.evaluate(BENCH)
    t.same(p.evaluate("(()=>{const P=prepareSearch(buildP());return [P.cols,P.rows,P.instances.length,P.jobs.length];})()"), p.evaluate("[state.grid.cols,state.grid.rows,1,0]"), "only this place's floor and objects")
    p.evaluate("backToSite()")
    t.same(p.evaluate("prepareSearch(buildP()).instances.length"), 0, "and the site has none of them")


def on_shed(p):
    return p.evaluate("()=>{const r=cv.getBoundingClientRect();return [r.left+25*ui.px,r.top+20*ui.px]}")


@check
def places_zoom_in_and_out(t):
    p = t.page()
    p.evaluate(SITE)
    p.wait_for_timeout(200)
    # the movement lasts half a second and can be over before a busy computer looks, so count it as it starts
    p.evaluate("""()=>{window.played=0;new MutationObserver(l=>l.forEach(m=>m.addedNodes.forEach(n=>{if(n.id==='zoomOver')played++;}))).observe(document.body,{childList:true});}""")
    p.mouse.dblclick(*on_shed(p))
    t.same(p.evaluate("[site.at&&site.at.area,played]"), ["shed", 1], "a double click goes in, with the movement playing")
    p.wait_for_function("!document.querySelector('#zoomOver')")
    p.keyboard.press("Escape")
    t.same(p.evaluate("[site.at,played]"), [None, 2], "Escape comes back out")
    p.wait_for_function("!document.querySelector('#zoomOver')")
    # in the layout view too, and Escape first lets go of what is selected
    p.evaluate("goLayout()")
    p.evaluate("goStep(3)")
    p.wait_for_timeout(200)
    p.mouse.dblclick(*on_shed(p))
    t.same(p.evaluate("site.at&&site.at.area"), "shed", "the same in the layout view")
    p.wait_for_function("!document.querySelector('#zoomOver')")
    p.evaluate(BENCH)
    p.evaluate("()=>{goStep(3);ui.selected=state.instances[0].id;selection=new Set([ui.selected]);render();}")
    p.keyboard.press("Escape")
    t.same(p.evaluate("[!!site.at,ui.selected]"), [True, None], "Escape lets go of the bench first")
    p.keyboard.press("Escape")
    t.same(p.evaluate("site.at"), None, "then goes back to the site")
    # a bay that was never opened is not opened by accident
    p.wait_for_function("!document.querySelector('#zoomOver')")
    p.mouse.dblclick(*p.evaluate("()=>{const r=cv.getBoundingClientRect();return [r.left+56*ui.px,r.top+14*ui.px]}"))
    t.same(p.evaluate("[site.at,state.places.length]"), [None, 1], "a bay needs its button the first time")
    t.same(p.errors, [], "no errors")


@check
def places_no_movement_if_asked(t):
    p = t.page()
    p.emulate_media(reduced_motion="reduce")
    p.evaluate(SITE)
    p.evaluate("openPlace('shed')")
    t.same(p.evaluate("[site.at.area,!!document.querySelector('#zoomOver')]"), ["shed", False], "it jumps straight in")


@check
def places_roofs_and_insides(t):
    p = t.page()
    p.evaluate("loadExample('workshop')")
    p.click("#btnView")
    t.ok(not p.is_visible("#optRoofs"), "no roof switch without a building")
    p.keyboard.press("Escape")
    p.evaluate(SITE)
    p.evaluate("openPlace('shed')")
    p.evaluate(BENCH)
    p.evaluate("()=>{endZoom();backToSite();endZoom();}")
    # the colour in the middle of the bench, which is at 8,8 on 0.5 m squares: 2 m in from the corner of the shed
    see = "()=>{const d=devicePixelRatio||1;render();return [...mainG.getImageData(Math.round((10+2.25)*ui.px*d),Math.round((10+2.25)*ui.px*d),1,1).data].slice(0,3);}"
    through = p.evaluate(see)
    p.click("#btnView")
    t.ok(p.is_checked("#optInside"), "one can see in to begin with")
    p.click("#optInside")
    roof = p.evaluate(see)
    t.ok(through != roof, f"the bench, faintly, or a roof: {through} {roof}")
    p.click("#optRoofs")
    bare = p.evaluate(see)
    t.ok(min(bare) > 200, f"roof off: plain floor {bare}")
    p.click("#optInside")
    inside = p.evaluate(see)
    t.ok(inside != bare and inside != roof, f"and what is inside: the bench {inside}")
    p.click("#optRoofs")
    t.ok(p.evaluate(see) not in (roof, inside), "with the roof on, it shows through")
    p.evaluate("openPlace('shed')")
    p.evaluate("()=>{endZoom();pushUndo();state.instances[0].x=30;refreshAll();backToSite();endZoom();}")
    p.click("#optRoofs")
    t.ok(p.evaluate(see) != inside, "the picture keeps up with changes made inside")
    t.same(p.errors, [], "no errors")


STAIRS = """()=>{pushUndo();const t=libType(LIBRARY.find(p=>p.key==='stairs'),1,4,1,'Stairs');t.id='st';state.types.push(t);syncInstances(t,false);
  Object.assign(state.instances.find(i=>i.typeId==='st'),{x:20,y:10,placed:true,pinned:true});refreshAll();}"""


@check
def places_storeys(t):
    p = t.page()
    p.evaluate(SITE)
    p.evaluate("()=>{openPlace('bay');endZoom();}")
    t.ok(not p.is_visible("#storeyAdd"), "a bay has no storeys")
    p.evaluate("()=>{backToSite();openPlace('shed');endZoom();}")
    p.evaluate(BENCH)
    p.evaluate(STAIRS)
    t.ok(p.is_visible("#storeyAdd") and not p.is_visible("#storeySeg"), "one storey: only the button to add another")
    p.click("#storeyAdd")
    t.same(p.evaluate("[...document.querySelectorAll('#storeySeg button')].map(b=>b.textContent+(b.classList.contains('on')?'*':''))"), ["Ground", "Level 1*"], "the new storey is open")
    has = "()=>state.instances.map(i=>[i.typeId,i.x,i.y,i.placed])"
    t.same(p.evaluate(has), [["st", 20, 10, True]], "the stairs come up, the bench does not")
    # moved upstairs, they move downstairs
    p.evaluate("()=>{pushUndo();state.instances[0].x=30;refreshAll();}")
    p.keyboard.press("PageDown")
    t.same(p.evaluate(has), [["bench", 8, 8, True], ["st", 30, 10, True]], "Page Down goes down, and the stairs moved there too")
    # saved and opened again
    whole = p.evaluate(WHOLE)
    p.evaluate("o=>showState(deserialize(JSON.parse(o)),true)", whole)
    t.same(p.evaluate("()=>{const f=state.places?.[0]||placeOf('shed');return placeOf('shed').storeys.map(f=>f.name)}"), ["Ground", "Level 1"], "both storeys are kept in the file")
    p.evaluate("()=>{if(!site.at)openPlace('shed');endZoom();}")
    # taken away on one, gone from the other, with any job step that went there
    p.evaluate("()=>{const f=placeOf('shed').storeys[1].s;f.jobs.push({id:'j',name:'Up',color:'#123456',freq:1,steps:['st']});pushUndo();dropType(state,'st');refreshAll();stepStorey(1);}")
    t.same(p.evaluate("()=>[state.types.length,state.jobs[0].steps.length]"), [0, 0], "stairs taken away go from every storey")
    p.click("#storeyDrop")   # nothing on it, so nothing is asked
    p.wait_for_function("placeOf('shed').storeys.length===1")
    t.same(p.evaluate(has), [["bench", 8, 8, True]], "removing a storey goes down to the one below")
    t.same(p.errors, [], "no errors")


@check
def places_storeys_with_other_squares(t):
    p = t.page()
    p.evaluate(SITE)
    p.evaluate("()=>{openPlace('shed');endZoom();}")
    p.evaluate(STAIRS)
    # the upper storey is drawn on 1 m squares, with a wider strip outside
    p.evaluate("()=>{addStorey();endZoom();stepStorey(-1);endZoom();const f=placeOf('shed').storeys[1];f.s.grid=makeRectArea(28,18,1,3,true);f.ox=f.oy=3;stepStorey(1);endZoom();}")
    ground = [(20 * 0.5 - 2), (10 * 0.5 - 2)]
    t.same(p.evaluate("()=>{const i=state.instances[0],f=storeyAt(site.at);return [i.x-f.ox,i.y-f.oy,typeOf(i).cells.length]}"), [ground[0], ground[1], 4], "same spot in the building, sized on its own squares")


# a 2 m machine with a 3 m exclusion zone all round it, and a small bench. Squares are given in metres from the corner of the floor
PUT = """(k,x,y,reach)=>{const m=1/state.grid.cellSize,n=2*m,r=(reach||0)*m,cells=[],danger=[];
  for(let j=-r;j<n+r;j++)for(let i=-r;i<n+r;i++)(i>=0&&j>=0&&i<n&&j<n?cells:danger).push([i,j]);
  const t={id:k,name:k,color:'#4f86c6',qty:1,rotate:true,cells,access:[],wall:[],danger,rev:0};pushUndo();state.types.push(t);syncInstances(t,false);
  Object.assign(state.instances.find(i=>i.typeId===k),{x:x*m,y:y*m,placed:true});refreshAll();}"""
SAID = "()=>checkLayout().map(i=>[i.code.split(':')[0],i.severity,i.text,i.cells.length>0])"


# a doorway through the left wall of the shed, 4 m wide, and the edge of the drawing of the shed
DOOR = """(y)=>{const m=2,t={id:'door',name:'Roller door',color:'#94a3b8',qty:1,rotate:true,cells:[],access:[],wall:[],danger:[],rev:0,placement:'wall',passage:true};
  for(let j=0;j<4*m;j++)t.cells.push([0,j]);pushUndo();state.types.push(t);syncInstances(t,false);
  Object.assign(state.instances.find(i=>i.typeId==='door'),{x:storeyAt(site.at).ox*m,y:y*m,placed:true});refreshAll();}"""


@check
def places_walls_stop_exclusion_zones(t):
    """A wall between them means it can't be affected. Through an open doorway it can, whichever floor is open"""
    p = t.page()
    p.evaluate(SITE)
    put = lambda *a: p.evaluate("a=>(" + PUT + ")(...a)", list(a))
    said = lambda: [i for i in p.evaluate(SAID) if i[0] not in ("wall-opening", "reach-door")]
    # the shed is 10 to 40 m across and 10 to 30 m down. The crusher stands 1 m to its left
    put("Crusher", 7, 18, 3)
    p.evaluate("()=>{openPlace('shed');endZoom();}")
    ox, oy = p.evaluate("[storeyAt(site.at).ox,storeyAt(site.at).oy]")
    put("Bench", ox + 1, oy + 8)
    t.same(said(), [], "a wall is between them: nothing is said")
    t.ok(p.evaluate("()=>{const i=state.instances[0];return canPlace(i.id,i.x,i.y,i.r)}"), "and it may be put there automatically")
    p.evaluate("a=>(" + DOOR + ")(a)", oy + 7)
    t.same([i[:2] + i[3:] for i in said()], [["reach-in", "error", True]], "with a doorway there, it reaches in")
    t.ok("Bench is inside the exclusion zone of Crusher, out on the site" in said()[0][2], "it says whose zone, and where")
    t.same([i[:2] for i in p.evaluate(SAID) if i[0] == "reach-door"], [["reach-door", "warning"]], "the door opening into it is a note")
    t.ok(not p.evaluate("()=>{const i=state.instances[0];return canPlace(i.id,i.x,i.y,i.r)}"), "automatic placing keeps off it")
    p.evaluate("()=>{backToSite();endZoom();}")
    t.same([i[0] for i in said()], ["reach-out"], "it is said outside as well")
    p.evaluate("()=>{openPlace('shed');endZoom();state.instances.find(i=>i.typeId==='Bench').x+=10;refreshAll();}")
    t.same(said(), [], "clear of it, nothing is said")
    # a machine inside reaches out through the doorway, not through the wall beside it
    p.evaluate("()=>{const q=siteState();q.instances.forEach(i=>i.placed=false);}")
    put("Press", ox + 1, oy + 8, 3)
    p.evaluate("()=>{backToSite();endZoom();}")
    put("Skip", 8, 18)
    t.ok([i[0] for i in said()] == ["reach-in"] and "Press, in Shed" in said()[0][2], "a skip outside the doorway is in reach of the machine inside")
    p.evaluate("()=>{openPlace('shed');endZoom();state.instances.find(i=>i.typeId==='door').y+=20;refreshAll();backToSite();endZoom();}")
    t.same(said(), [], "with the door further along, the wall is in the way")
    p.evaluate("()=>{openPlace('shed');endZoom();state.instances.find(i=>i.typeId==='door').y-=20;addStorey();endZoom();}")
    t.same(said(), [], "nothing is said a storey up")
    # one floor by itself: an inner wall between two things
    p.evaluate("()=>{const s=blankState();s.grid=makeRectArea(20,20,1,2,true);showState(s,true);}")
    put("Saw", 6, 8, 3)
    put("Desk", 10, 8)
    t.same([i[0] for i in said()], ["danger"], "in reach on open floor")
    engine = "()=>{const i=state.instances.find(i=>i.typeId==='Desk');const P=buildP(),n=P.ids.indexOf(i.id);P.instances[n].placed=false;return core.makeCtx(P).fitsReason(n,i.x,i.y,i.r)}"
    t.same(p.evaluate(engine), "danger", "better layouts would not put it there")
    p.evaluate("()=>{const g=state.grid;for(let y=0;y<g.rows;y++)g.cells[y*g.cols+9]=2;refreshAll();}")
    t.same(said(), [], "an inner wall stops it")
    t.same(p.evaluate(engine), "", "and better layouts know that")
    t.same(p.errors, [], "no errors")


@check
def places_reach_into_an_open_bay(t):
    """A bay that an earlier version gave a floor of its own, with things on it, still opens that way and sees what is round it"""
    p = t.page()
    p.evaluate(SITE)
    put = lambda *a: p.evaluate("a=>(" + PUT + ")(...a)", list(a))
    put("Crusher", 46, 12, 3)      # the bay is 50 to 62 m across
    put("Pallet", 58, 14)
    p.evaluate("()=>{const f=placeMade(areaOnSite('bay')).storeys[0];goFloor({area:'bay',storey:f.id});}")
    edge = p.evaluate("[storeyAt(site.at).ox,storeyAt(site.at).oy]")
    picture = """on=>{const c=document.createElement('canvas'),w=state.grid.cols*8,h=state.grid.rows*8;c.width=w;c.height=h;
      drawObjects(c.getContext('2d'),8,{items:[],danger:on,W:w,H:h,ev:null});return c.toDataURL();}"""
    drawn = p.evaluate(picture, True) != p.evaluate(picture, False)
    put("Bench", edge[0], edge[1] + 2)
    put("Trolley", edge[0] + 8, edge[1] + 4)
    t.same(sorted(i[0] for i in p.evaluate(SAID)), ["reach-in", "reach-on"], "in the reach of the machine next door, and on a spot already taken")
    t.ok(drawn, "the zone from outside is drawn on this floor")
    p.evaluate("()=>{backToSite();endZoom();const o=JSON.parse(JSON.stringify(serializeProject()));loadState(deserialize(o),{fit:true});openPlace('bay');endZoom();}")
    t.same(p.evaluate("[site.at&&site.at.area,state.instances.length,ui.focus]"), ["bay", 2, None], "saved and opened again, its things are still there")
    p.evaluate("()=>{backToSite();endZoom();}")
    # a plan of one floor is untouched
    p.evaluate("()=>{const s=blankState();s.grid=makeRectArea(20,20,1,2,true);showState(s,true);}")
    t.ok(p.evaluate("floorsAround()===null"), "one floor has nothing around it")
    t.same(p.errors, [], "no errors")


@check
def places_trail_and_going_up(t):
    """The trail names where you are, goes straight to another building, and every way up is the same"""
    p = t.page()
    p.evaluate(SITE)
    p.evaluate("()=>{fullTraffic(state.traffic).areas.push({...state.traffic.areas.find(a=>a.id==='shed'),id:'store',name:'Store',x:50,y:42,w:12,h:10});openPlace('shed');endZoom();}")
    t.same(p.evaluate("[...document.querySelector('#placeGo').options].map(o=>[o.text,o.selected])"), [["Shed", True], ["Store", False]], "the other building is in the list")
    p.evaluate(BENCH)
    p.select_option("#placeGo", "store")
    t.same(p.evaluate("[site.at.area,state.instances.length,site.root.places.length]"), ["store", 0, 2], "straight there, onto its own floor")
    p.select_option("#placeGo", "shed")
    t.same(p.evaluate("[site.at.area,state.instances.length]"), ["shed", 1], "and back, with the bench where it was")
    box = p.locator("#canvasWrap").bounding_box()
    mid = (box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    at = lambda: p.evaluate("site.at&&site.at.area")
    enter = lambda: p.evaluate("()=>{endZoom();if(!site.at)openPlace('shed');endZoom();goTraffic(3);setTool('select');}")
    enter()
    p.mouse.move(*mid)
    p.evaluate("setTool('route')")
    p.mouse.click(*mid, button="middle")
    t.same([at(), p.evaluate("ui.traffic.tool")], ["shed", "select"], "the first click of the wheel puts the tool down")
    p.mouse.down(button="middle")
    p.mouse.move(mid[0] + 40, mid[1] + 20, steps=4)
    p.mouse.up(button="middle")
    t.same(at(), "shed", "holding and dragging only moves the view")
    p.mouse.click(*mid, button="middle")
    t.same(at(), None, "with nothing in hand it goes up")
    enter()
    p.mouse.dblclick(*mid)
    t.same(at(), "shed", "a double-click on the floor stays")
    p.mouse.dblclick(box["x"] + 12, box["y"] + 12)
    t.same(at(), None, "one outside goes up")
    p.mouse.click(*mid, button="middle")
    t.same([at(), p.errors], [None, []], "on the site a click of the wheel changes nothing")


@check
def places_double_click_goes_in_and_stays(t):
    """One double-click anywhere on a building goes in, and is not taken for one outside the walls as well"""
    p = t.page()
    p.evaluate(SITE)
    p.evaluate("()=>{fullTraffic(state.traffic).areas.push({...state.traffic.areas.find(a=>a.id==='shed'),id:'store',name:'Store',x:70,y:20,w:7,h:8});goTraffic(3);setTool('select');}")
    for area in ("store", "shed"):
        for fx, fy in ((0.1, 0.1), (0.5, 0.5), (0.9, 0.5), (0.9, 0.9), (0.1, 0.9)):
            p.evaluate("()=>{endZoom();if(site.at)backToSite();endZoom();setTool('select');fitZoom();}")
            p.wait_for_timeout(60)
            x, y = p.evaluate("([id,fx,fy])=>{const a=areaOnSite(id),r=cv.getBoundingClientRect();return [r.left+(a.x+a.w*fx)*ui.px,r.top+(a.y+a.h*fy)*ui.px]}", [area, fx, fy])
            p.mouse.dblclick(x, y)
            p.wait_for_timeout(60)
            t.same(p.evaluate("site.at&&site.at.area"), area, f"{area}, {fx} across and {fy} down")
    t.same(p.errors, [], "no errors")


BAYS = """()=>{const s=blankState();s.name='Works';s.grid=makeRectArea(40,30,0.5,2,true);
  s.traffic=fullTraffic({areas:[{id:'b1',kind:'bay',name:'Bay 1',x:12,y:10,w:12,h:16},{id:'b2',kind:'bay',name:'Bay 2',x:60,y:40,w:20,h:18}]});
  s.zones=[{id:'z1',name:'Welding',color:'#0ea5e9'}];for(let y=40;y<50;y++)for(let x=10;x<30;x++)s.grid.zones[y*s.grid.cols+x]=1;
  showState(s,true);goLayout();openSide(3);}"""
SEEN = """b=>{const v=document.querySelector('#canvasWrap').getBoundingClientRect(),r=cv.getBoundingClientRect(),o=bayBoxOf(b);
  const x=r.left+(o.x+o.w/2)*ui.px,y=r.top+(o.y+o.h/2)*ui.px;
  return [Math.abs(x-v.left-v.width/2)<12&&Math.abs(y-v.top-v.height/2)<12,o.w*ui.px<v.width&&o.h*ui.px<v.height&&Math.max(o.w*ui.px/v.width,o.h*ui.px/v.height)>.5]}"""


@check
def places_bay_is_only_a_view(t):
    """The owner's example: a machine with an exclusion zone beside a bay. Inside the bay the zone still counts"""
    p = t.page()
    p.evaluate(BAYS)
    put = lambda *a: p.evaluate("a=>(" + PUT + ")(...a)", list(a))
    put("Crusher", 1.5, 8, 4)      # stands left of bay 1, which starts at 6 m, and reaches 1.5 m into it
    before = p.evaluate("JSON.stringify(serializeProject().grid)")
    p.evaluate("()=>{goBay({kind:'area',id:'b1'});endZoom();}")
    t.same(p.evaluate(SEEN, {"kind": "area", "id": "b1"}), [True, True], "the bay is in the middle and fills the view")
    put("Bench", 6.5, 8.5)
    t.same([i[0] for i in p.evaluate(SAID)], ["danger"], "a bench in the bay, in reach of the machine outside it, is pointed out")
    settle(p)   # the note follows a moment later
    t.ok("1 to look at here" in p.inner_text("#bayNote"), "and the bay says so")
    t.ok(not p.evaluate("()=>{const i=state.instances.find(i=>i.typeId==='Bench');return canPlace(i.id,i.x,i.y,i.r)}"), "nothing is put there by itself")
    p.evaluate("()=>{state.instances.find(i=>i.typeId==='Bench').x+=4;refreshAll();}")
    t.same(p.evaluate(SAID), [], "clear of it, nothing is said")
    p.wait_for_function("document.querySelector('#bayNote').textContent.startsWith('Nothing listed')")
    # nothing about the plan has changed, and it is not saved as a place
    t.same(p.evaluate("JSON.stringify(serializeProject().grid)"), before, "the floor is the same floor")
    t.ok(p.evaluate("()=>{const o=serializeProject();return !o.places&&!o.openPlace&&!JSON.stringify(o).includes('focus')}"), "looking closer is not saved")
    # the machine that reaches in stays clear, a thing that does not is faded
    put("Rack", 30, 8)
    clear = """id=>{const i=state.instances.find(i=>i.typeId===id),d=window.devicePixelRatio||1,at=()=>[...g.getImageData(Math.round((i.x+.5)*ui.px*d),Math.round((i.y+3.5)*ui.px*d),1,1).data].join();
      render();const a=at(),was=ui.focus;ui.focus=null;renderFloor();const b=at();ui.focus=was;render();return a===b}"""
    t.same([p.evaluate(clear, "Crusher"), p.evaluate(clear, "Rack")], [True, False], "what reaches in is drawn in full, the rest is faded")
    # elsewhere is counted apart
    put("Trolley", 30.5, 8.5)
    p.wait_for_function("/^Nothing to look at here, \\d elsewhere$/.test(document.querySelector('#bayNote').textContent)")
    p.evaluate("selectAll()")
    t.same(p.evaluate("[...selection].map(i=>instById(i).typeId)"), ["Bench"], "Select all takes what is in the bay")
    t.same(p.errors, [], "no errors")


@check
def places_bays_in_and_out(t):
    """Double-click in, and Esc, the wheel, a double-click outside or the list to come out, one step at a time"""
    p = t.page()
    p.evaluate(BAYS)
    at = lambda: p.evaluate("ui.focus&&ui.focus.id")
    centre = lambda ref: p.evaluate("ref=>{const b=bayBoxOf(ref),r=cv.getBoundingClientRect();return [r.left+(b.x+b.w/2)*ui.px,r.top+(b.y+b.h/2)*ui.px]}", ref)
    outside = lambda: p.evaluate("()=>{const r=document.querySelector('#canvasWrap').getBoundingClientRect();return [r.left+15,r.top+15]}")
    for ref in ({"kind": "area", "id": "b1"}, {"kind": "area", "id": "b2"}, {"kind": "zone", "id": "z1"}):
        p.mouse.dblclick(*centre(ref))
        t.same(at(), ref["id"], f"a double-click goes into {ref['id']}")
        p.wait_for_function("!document.querySelector('#zoomOver')")
        t.same(p.evaluate(SEEN, ref), [True, True], "it is in the middle")
        p.mouse.dblclick(*centre(ref))
        t.same(at(), ref["id"], "one inside it stays")
        p.mouse.dblclick(*outside())
        t.same(at(), None, "one outside comes out")
        p.wait_for_function("!document.querySelector('#zoomOver')")
    p.evaluate("()=>{goBay({kind:'area',id:'b1'});endZoom();}")
    t.same(p.evaluate("[...document.querySelector('#bayGo').options].map(o=>o.text)"), ["The whole site", "Bay 1", "Bay 2", "Welding"], "the list has the bays and the painted areas")
    p.select_option("#bayGo", "area:b2")
    t.same(at(), "b2", "straight to the next one")
    p.evaluate("endZoom()")
    p.mouse.click(*centre({"kind": "area", "id": "b2"}), button="middle")
    t.same(at(), None, "a click of the wheel comes out")
    # inside a building it is one step at a time
    p.evaluate(SITE)
    p.evaluate("()=>{openPlace('shed');endZoom();trafficEdit().areas.push({id:'in',kind:'bay',name:'Bay 1',x:20,y:14,w:14,h:12});goLayout();goStep(3);}")
    p.evaluate("renderPlaceBar()")
    t.ok(p.is_visible("#bayGo"), "a building with a bay in it offers it in the trail")
    p.select_option("#bayGo", "area:in")
    p.evaluate("()=>{endZoom();document.activeElement.blur();}")
    p.keyboard.press("Escape")
    t.same([at(), p.evaluate("site.at.area")], [None, "shed"], "Escape goes up to the building")
    p.keyboard.press("Escape")
    t.same(p.evaluate("site.at"), None, "then to the site")
    # what goes away while it is looked at
    p.evaluate(BAYS)
    p.evaluate("()=>{goBay({kind:'area',id:'b1'});endZoom();state.traffic.areas.shift();refreshAll();renderPlaceBar();}")
    t.same([at(), p.errors], [None, []], "a bay that is taken away is not looked at any more")


@check
def places_new_things_land_in_the_bay(t):
    p = t.page()
    p.evaluate(BAYS)
    p.evaluate("()=>{goBay({kind:'area',id:'b2'});endZoom();}")
    p.evaluate("()=>{const c=[];for(let y=0;y<2;y++)for(let x=0;x<4;x++)c.push([x,y]);const t={id:'new',name:'Bench',color:'#4f86c6',qty:3,rotate:true,cells:c,access:[],wall:[],danger:[],rev:0};state.types.push(t);syncInstances(t,false);state.instances.forEach(i=>smartPlace(i.id));refreshAll();}")
    t.same(p.evaluate("state.instances.map(i=>i.placed&&cellsOf(i).every(([x,y])=>inArea(bayBox(),x,y)))"), [True] * 3, "a thing given a spot by itself is put in the bay")


@check
def places_any_door_lets_a_zone_through(t):
    """The library's roller door is not for walking through, but it may be open. A window stops a zone as a wall does"""
    p = t.page()
    put = lambda *a: p.evaluate("a=>(" + PUT + ")(...a)", list(a))
    for key, codes in (("rollerdoor", ["danger"]), ("window", [])):
        p.evaluate("()=>{const s=blankState();s.grid=makeRectArea(20,20,0.5,2,true);for(let y=0;y<s.grid.rows;y++)s.grid.cells[y*s.grid.cols+20]=2;showState(s,true);}")
        p.evaluate("""key=>{const t={id:'open',name:key,color:'#94a3b8',qty:1,rotate:true,cells:[],access:[],wall:[],danger:[],rev:0,placement:'wall',passage:false,libraryKey:key==='window'?'window':'roller'};
          for(let j=0;j<8;j++)t.cells.push([0,j]);state.types.push(t);syncInstances(t,false);Object.assign(state.instances[0],{x:20,y:16,placed:true});refreshAll();}""", key)
        put("Saw", 7, 9, 3)
        put("Desk", 11, 9)
        t.same([i[0] for i in p.evaluate(SAID) if i[0] == "danger" and "Desk" in i[2]], codes, f"through a {key}")
        t.same(p.evaluate("()=>{const i=state.instances.find(i=>i.typeId==='Desk'),P=buildP(),n=P.ids.indexOf(i.id);P.instances[n].placed=false;return core.makeCtx(P).fitsReason(n,i.x,i.y,i.r)}"), codes[0] if codes else "", "better layouts agree")
