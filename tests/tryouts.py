"""What people trying the planner for the first time ran into, so that it stays fixed.

    python tests/check.py tryouts
"""
from places import SITE

CHECKS = []
ADD = "(key,w,d,qty,id)=>{const t=libType(LIBRARY.find(p=>p.key===key),w,d,qty,LIBRARY.find(p=>p.key===key).name);t.id=id;state.types.push(t);syncInstances(t,false);return state.instances.filter(i=>i.typeId===id);}"
FLOOR = "()=>{const s=blankState();s.grid=makeRectArea(%s,0.5,2,true);showState(s,true);window.add=" + ADD + ";openSide(3);}"


def check(fn):
    CHECKS.append(fn)
    return fn


@check
def tryouts_freestanding_rack(t):
    p = t.page()
    p.evaluate(FLOOR % "12,10")
    p.evaluate("()=>{const [a,b]=add('rack',3,1,2,'rk');smartPlace(a.id);Object.assign(b,{x:12,y:12,placed:true});refreshAll();evalNow();}")
    t.ok(p.evaluate("!!document.querySelector('#standFree')"), "a rack in the middle offers to stand on its own")
    p.evaluate("document.querySelector('#standFree').click()")
    p.evaluate("evalNow()")
    t.same(p.evaluate("[errorsOf(checkLayout()).length,state.types.map(x=>[x.qty,x.wall.length>0])]"), [0, [[1, True], [1, False]]], "nothing left to fix, and the other rack still goes against a wall")
    p.evaluate("undo()")
    t.same(p.evaluate("state.types.length"), 1, "undo takes it back")
    t.same(p.errors, [], "no errors")


@check
def tryouts_turning_stays_inside(t):
    p = t.page()
    p.evaluate(FLOOR % "6,5")
    # 4.5 x 2 m, lying along the bottom wall: turned where it is, it would go through
    at = p.evaluate("()=>{const [a]=add('ute',4.5,2,1,'car');Object.assign(a,{x:4,y:9,placed:true});ui.selected=a.id;refreshAll();const was=errorsOf(checkLayout()).length;rotateSelected();return [was,errorsOf(checkLayout()).length,a.r];}")
    t.same(at, [0, 0, 1], "a car turned beside a wall stays on the floor")


@check
def tryouts_finishing_a_route_stays_outside(t):
    p = t.page()
    p.evaluate(SITE)
    p.evaluate("setTool('route')")
    t.ok(not p.is_visible("#tpName") and p.is_visible("#tpVehicle"), "the next route has no name box without its label")
    at = p.evaluate("()=>{const r=cv.getBoundingClientRect();return [[r.left+25*ui.px,r.top+50*ui.px],[r.left+25*ui.px,r.top+20*ui.px]]}")
    p.mouse.click(*at[0])
    p.mouse.dblclick(*at[1])
    t.same(p.evaluate("[site.at,state.traffic.routes.length]"), [None, 1], "a double click ends the route and does not go into the building")


@check
def tryouts_auto_goal_follows_jobs(t):
    p = t.page()
    p.evaluate("loadExample('workshop')")
    p.evaluate("()=>{pushUndo();state.settings.goal='auto';window.jobs=state.jobs;state.jobs=[];refreshAll();evalNow();}")
    t.ok("no jobs" in p.evaluate("$('#goalNote').textContent"), "no jobs yet")
    p.evaluate("()=>{state.jobs=window.jobs;scheduleEval();}")
    p.wait_for_timeout(200)
    t.ok("you have jobs" in p.evaluate("$('#goalNote').textContent"), "says so as soon as there are some")


@check
def tryouts_before_uses_later_jobs(t):
    p = t.page()
    p.evaluate("loadExample('workshop')")
    got = p.evaluate("""()=>{pushUndo();const jobs=state.jobs;state.jobs=[];refreshAll();saveSnapshot('Before');evalNow();
      const sn=state.snapshots.find(s=>s.name==='Before'),none=figuresFor(sn).total;state.jobs=jobs;refreshAll();evalNow();return [none,figuresFor(sn).total,ui.currentTotal];}""")
    t.ok(not got[0] and got[1] and abs(got[1] - got[2]) < 1e-6, f"a layout saved before the jobs is measured with them: {got}")


@check
def tryouts_number_boxes_and_building(t):
    p = t.page()
    p.evaluate("openQuickAdd()")
    p.click("#qw")
    p.keyboard.type("6")
    t.same(p.input_value("#qw"), "6", "typing replaces the number")
    p.evaluate("closeModals()")
    p.evaluate(SITE)
    p.evaluate("goTraffic(1)")
    p.click("#btnDrawBuilding")
    t.same(p.evaluate("[ui.traffic.tool,ui.traffic.area]"), ["area", "building"], "a building can be drawn from the first step")
    p.evaluate("goLayout()")
    p.evaluate("goStep(1)")
    t.ok(not p.is_visible("#btnDrawBuilding"), "not offered when laying out one floor")
    t.same(p.errors, [], "no errors")


@check
def tryouts_service_bay_keeps_its_way_in(t):
    p = t.page()
    p.evaluate(FLOOR % "20,20")
    t.same(p.evaluate("()=>{const [a]=add('servicebay',5,10,1,'sb');return roomCells(typeOf(a).cells,typeOf(a).clear,0.5).length>=10*12}"), True, "a service bay keeps the way in clear")


BAYS = """()=>{const [d]=add('roller',4,0.5,1,'rd'),b=nearestWall(typeOf(d),28,51,0);Object.assign(d,{x:b.x,y:b.y,r:b.r,placed:true,pinned:true});
  add('servicebay',5,10,3,'sb');add('rack',3,1,4,'rk');add('bench',2,1,3,'wb');
  state.jobs=[{id:'j',name:'Service',color:'#2563eb',freq:20,steps:['sb','rk','sb']}];state.instances.filter(i=>!i.placed).forEach(i=>smartPlace(i.id));
  refreshAll();evalNow();openSide(5);if(dlgOpen())dlgDone(false);}"""
# the least clear distance, in squares, from any bench or bay to anything else on the floor
CLOSEST = """k=>{const map=resultMap(k),its=itemsFor(map,false).filter(o=>o.t.placement!=='wall');let least=99;
  for(const a of its)if(wantsGap(a.t))for(const b of its)if(a!==b&&![a,b].every(o=>o.it.placed&&o.x===o.it.x&&o.y===o.it.y))for(const [x,y] of a.ro.cells)for(const [u,v] of b.ro.cells)
    least=Math.min(least,Math.max(Math.abs(a.x+x-b.x-u),Math.abs(a.y+y-b.y-v))-1);return least;}"""


def search(p):
    p.evaluate("()=>{ui.results=null;startOptimise();if(dlgOpen())dlgDone(false);}")
    p.wait_for_function("()=>{if(dlgOpen())dlgDone(false);return !!ui.results&&!ui.worker;}", timeout=45000)


@check
def tryouts_suggestions_leave_room(t):
    p = t.page()
    p.evaluate(FLOOR % "30,24")
    p.evaluate(BAYS)
    search(p)
    gaps = p.evaluate("ui.results.list.map((_,k)=>(%s)(k))" % CLOSEST)
    t.ok(gaps and min(gaps) >= 2, f"every option leaves 1 m (2 squares) round the benches and bays it moves: {gaps}")
    cut = p.evaluate("ui.results.list.map((_,k)=>cutOff(resultMap(k)).length)")
    t.same(cut, sorted(cut), "the ones you can drive to come first")
    said = p.inner_text("#results")
    t.ok("leave 1 m round" in said, "it says what it assumed")
    t.ok("100%" not in said, "no walking at all is not called a 100% saving")
    p.click("#tryFew")
    t.same(p.evaluate("ui.mayMove"), 2, "one click looks for a small change")
    t.same(p.errors, [], "no errors")


@check
def tryouts_no_room_for_gaps(t):
    p = t.page()
    p.evaluate(FLOOR % "4,3")
    p.evaluate("()=>{add('bench',1.5,1,3,'wb');state.instances.forEach(i=>smartPlace(i.id));state.settings.goal='space';refreshAll();goStep(5);if(dlgOpen())dlgDone(false);}")
    search(p)
    t.ok(p.evaluate("ui.results.list.length") > 0 and p.evaluate("ui.results.gapsDropped"), "a small room still gets options")
    t.ok("no room to leave" in p.inner_text("#results"), "and says the gaps were left out")


@check
def tryouts_way_to_a_bay(t):
    p = t.page()
    p.evaluate(FLOOR % "30,24")
    got = p.evaluate("""()=>{const [d]=add('roller',4,0.5,1,'rd'),b=nearestWall(typeOf(d),28,51,0);Object.assign(d,{x:b.x,y:b.y,r:b.r,placed:true,pinned:true});
      const [s]=add('servicebay',5,10,1,'sb');Object.assign(s,{x:10,y:8,placed:true});const open=cutOff().length;
      const row=add('rack',3,1,10,'rk');row.forEach((i,k)=>Object.assign(i,{x:4+k*6,y:36,placed:true}));const shut=cutOff().length;
      state.instances=state.instances.filter(i=>i.id!==d.id);return [open,shut,cutOff()];}""")
    t.same(got, [0, 1, None], "a bay can be driven to, or not with racks across the way; with no door there is nothing to judge")


@check
def tryouts_gap_choice_is_kept(t):
    p = t.page()
    p.evaluate("loadExample('workshop')")
    p.evaluate("()=>{openSide(5);if(dlgOpen())dlgDone(false);}")
    p.click("#keepGaps")
    t.same(p.evaluate("deserialize(serializeProject()).settings.gaps"), False, "turned off, it stays off in the file")
    p.click("#keepGaps")
    t.same(p.evaluate("'gaps' in serializeProject().settings"), False, "on is the usual, and adds nothing to the file")


@check
def tryouts_goods_near_a_door(t):
    p = t.page()
    p.evaluate(FLOOR % "30,24")
    p.evaluate(BAYS)
    t.ok(p.is_visible("#goodsHint"), "a floor with a roller door and nowhere for goods says so")
    p.click("#addGoods")
    t.same(p.input_value("#libName"), "Goods in", "one click opens the library there")
    p.evaluate("closeModals()")
    # as far from the door as it goes
    p.evaluate("()=>{const [a]=add('goodsin',3,3,1,'gi'),[b]=add('goodsout',3,3,1,'go');for(const i of [a,b]){let best=null;for(let y=0;y<30;y++)for(let x=0;x<60;x++)if(!best&&canPlace(i.id,x,y,0))best=[x,y];Object.assign(i,{x:best[0],y:best[1],placed:true});}refreshAll();evalNow();}")
    t.ok(not p.is_visible("#goodsHint"), "not once there is some")
    far = """k=>{const map=k<0?null:resultMap(k),its=itemsFor(map,false),d=its.find(o=>o.t.id==='rd'),cs=state.grid.cellSize;return its.filter(o=>GOODS.includes(o.t.libraryKey)).map(o=>
      Math.round(Math.hypot(Math.max(0,d.x-o.x-o.ro.w,o.x-d.x-d.ro.w),Math.max(0,d.y-o.y-o.ro.h))*cs*10)/10);}"""
    before = p.evaluate(far, -1)
    search(p)
    after = p.evaluate("ui.results.list.map((_,k)=>(%s)(k))" % far)
    t.ok(max(after[0]) <= 8 and max(after[0]) < min(before), f"moved from {before} m to {after} m from the door")
    # the way in stays open: 4 m wide and 4 m deep
    t.same(p.evaluate("""ui.results.list.map((_,k)=>{const its=itemsFor(resultMap(k),false),d=its.find(o=>o.t.id==='rd');
      const way=new Set(wayIn(d.ro).map(([x,y])=>(d.x+x)+','+(d.y+y)));return its.filter(o=>o!==d&&o.ro.cells.some(([x,y])=>way.has((o.x+x)+','+(o.y+y)))).length;})"""), [0] * len(after), "nothing is put in front of the door")
    t.ok("not met" not in p.inner_text("#results"), "the pull is not reported as a rule")
    t.same(p.errors, [], "no errors")


@check
def tryouts_anything_beats_two_things(t):
    """Two newcomers found "Anything" worse than "At most 2 things", and different each time."""
    p = t.page()
    p.evaluate(FLOOR % "12,8")
    p.evaluate("""()=>{const [d]=add('roller',2.5,0.5,1,'rd');const b=nearestWall(typeOf(d),12,19,0);Object.assign(d,{x:b.x,y:b.y,r:b.r,placed:true,pinned:true});
      add('goodsin',2,2,1,'gi');add('goodsout',2,2,1,'go');add('rack',2,1,2,'rk');add('bench',2,1,1,'wb');add('lathe',1.5,0.5,1,'pr');add('drill',0.5,0.5,1,'dr');
      state.instances.filter(i=>!i.placed).forEach(i=>smartPlace(i.id));
      state.jobs=[{id:'a',name:'Brackets',color:'#2563eb',freq:20,steps:['gi','rk','pr','wb','go']},{id:'b',name:'Shafts',color:'#dc2626',freq:12,steps:['gi','dr','wb','go']}];
      refreshAll();evalNow();goStep(5);if(dlgOpen())dlgDone(false);}""")
    walk = "Math.min(...ui.results.list.map(r=>r.cost))*state.grid.cellSize"
    p.evaluate("ui.mayMove=2")
    search(p)
    two = p.evaluate("ui.results.list.length?%s:1e9" % walk)
    p.evaluate("ui.mayMove=0")
    search(p)
    first = p.evaluate(walk)
    lead = p.evaluate("ui.results.list[0].cost*state.grid.cellSize")
    search(p)
    second = p.evaluate("ui.results.list[0].cost*state.grid.cellSize")
    t.ok(first <= two + 0.01, f"anything {first:.0f} m, two things {two:.0f} m")
    t.ok(second <= lead + 0.01, f"pressed again: {lead:.0f} m, then {second:.0f} m")
    t.same(p.errors, [], "no errors")


@check
def tryouts_draw_whats_outside(t):
    """A newcomer drew the hall first and could not put it on a site."""
    p = t.page()
    p.evaluate(FLOOR % "15,9")
    p.evaluate("""()=>{add('roller',4,0.5,1,'rd');const [d]=state.instances,b=nearestWall(typeOf(d),14,20,0);Object.assign(d,{x:b.x,y:b.y,r:b.r,placed:true,pinned:true});
      add('table',2,1,1,'tb');smartPlace(state.instances[1].id);refreshAll();openSide(1);pushUndo();state.instances[1].x+=1;refreshAll();}""")
    spots = "JSON.stringify(state.instances.map(i=>[i.id,i.x,i.y,i.r,i.placed]))"
    was = p.evaluate(spots)
    p.click("#btnOutside")
    p.fill("#bdL", "10")
    p.click("#bdOk")
    t.ok("bigger" in p.inner_text("#bdWarn"), "a site smaller than the floor is refused")
    p.fill("#bdL", "60")
    p.fill("#bdName", "Community hall")
    p.click("#bdOk")
    t.same(p.evaluate("[!!site.at, trafficNow().areas.map(a=>[a.kind,a.name]), allSiteDoors().length, state.instances.length]"),
           [False, [["building", "Community hall"]], 1, 0], "the floor is a building on the site, with its door")
    t.ok(p.evaluate("listProjects().some(q=>/copy/.test(q.name))"), "a copy of the project before is kept")
    saved = p.evaluate("JSON.stringify(serializeProject())")
    p.evaluate("s=>showState(deserialize(JSON.parse(s)),true)", saved)
    t.ok(p.is_hidden("#btnOutside"), "not offered twice")
    p.evaluate("()=>{const a=trafficNow().areas[0];goFloor({area:a.id,storey:placeOf(a.id).storeys[0].id});}")
    t.same(p.evaluate(spots), was, "everything inside is as it was, saved and opened again")
    t.same(p.errors, [], "no errors")


@check
def tryouts_undo_after_outside(t):
    p = t.page()
    p.evaluate(FLOOR % "10,8")
    p.evaluate("()=>{add('table',2,1,1,'tb');smartPlace(state.instances[0].id);refreshAll();pushUndo();state.instances[0].x+=1;refreshAll();window.x0=state.instances[0].x;drawOutside(60,40,'');undo();}")
    t.same(p.evaluate("[!!site.at, state.instances[0].x - x0]"), [True, -1], "a step from before goes back inside the building")
    p.evaluate("redo()")
    t.same(p.evaluate("[!!site.at, state.instances[0].x - x0]"), [True, 0], "and redo")


@check
def tryouts_add_a_building_from_layout(t):
    p = t.page()
    p.evaluate(FLOOR % "50,40")
    p.evaluate("openSide(2);openLibrary()")
    p.fill("#libSearch", "shed")
    t.ok(p.is_visible("#libBuilding"), "searching for a shed says how to add a building")
    p.click("#libBuildingAdd")
    p.fill("#bdStoreys", "2")
    p.click("#bdOk")
    t.same(p.evaluate("[trafficNow().areas[0].kind, state.places[0].storeys.map(s=>s.name)]"), ["building", ["Ground", "Level 1"]], "a two-storey building")
    t.same([p.evaluate("[ui.mode,!!buildingPicked(),editing()]"), p.is_visible("#toast button")], [["arrange", True, True], True], "the layout stays, with the building chosen and a way inside in the message")
    p.evaluate("askBuilding('add')")
    p.fill("#bdL", "90")
    p.click("#bdOk")
    t.ok("no clear space" in p.inner_text("#bdWarn"), "one that does not fit is explained")
    t.same(p.errors, [], "no errors")


@check
def tryouts_indoors_stays_indoors(t):
    """A supervisor painted a shed in a yard, and better layouts put the bays out in the yard."""
    p = t.page()
    p.evaluate(FLOOR % "10,10")
    p.evaluate("""()=>{const s=blankState();s.grid=makeRectArea(40,30,.5,2,false);const g=s.grid;for(let y=10;y<=40;y++)for(let x=10;x<=48;x++)if(y==10||y==40||x==10||x==48)g.cells[y*g.cols+x]=2;showState(s,true);
      add('roller',4,.5,1,'rd');const d=state.instances[0],b=nearestWall(typeOf(d),25,40,0);Object.assign(d,{x:b.x,y:b.y,r:b.r,placed:true,pinned:true});add('servicebay',4,7,2,'b');add('bench',2,1,2,'wb');
      for(const i of state.instances)if(!i.placed)for(let y=12;y<38&&!i.placed;y++)for(let x=12;x<46&&!i.placed;x++)if(canPlace(i.id,x,y,0))Object.assign(i,{x,y,r:0,placed:true});refreshAll();evalNow();goStep(5);}""")
    search(p)
    rooms = p.evaluate("ui.results.list.map((r,k)=>{const m=resultMap(k),w=walledRooms();return state.instances.slice(1).map(i=>w[m[i.id].y*state.grid.cols+m[i.id].x])})")
    t.ok(rooms and all(v == 1 for r in rooms for v in r), f"all still in the shed: {rooms}")
    t.ok("same room" in p.inner_text("#assumed"), "and it says so")


@check
def tryouts_small_finds(t):
    p = t.page()
    p.evaluate(FLOOR % "10,8")
    p.evaluate("()=>{add('table',2,1,1,'tb');refreshAll();deleteItem(state.instances[0].id);}")
    t.same(p.evaluate("state.types.length"), 0, "deleting the last one takes its card away")
    p.evaluate("undo()")
    t.same(p.evaluate("[state.types.length,state.instances.length]"), [1, 1], "undo brings both back")
    p.evaluate("goStep(2);openLibrary()")
    p.fill("#libSearch", "goods out")
    t.same(p.evaluate("libSel.key"), "goodsout", "what was typed is what is chosen")
    p.evaluate("closeModals();openExport()")
    t.ok(p.locator("#exBefore option[value=current]").count() == 0, "a layout is not compared with itself")
    t.same(p.errors, [], "no errors")


@check
def tryouts_rows(t):
    """The testers' word for the first suggestions was "scattered"."""
    p = t.page()
    p.evaluate(FLOOR % "30,24")
    p.evaluate(BAYS)
    t.ok(p.is_visible("#rowRow") and p.is_checked("#keepRows"), "lining up is offered, and on")
    rows = """k=>{const P=prepareSearch(buildP(),false);addRowRules(P);return P.rules.filter(r=>r.kind==='row').map(r=>{const m=resultMap(k),ids=P.ids.flatMap((id,i)=>r.of.includes(P.instances[i].t)&&m[id]?[i]:[]);
      return core.rowCount({X:P.ids.map(i=>m[i]?.x),Y:P.ids.map(i=>m[i]?.y),rotOf:i=>P.types[P.instances[i].t].rots[m[P.ids[i]].r]},ids,r.gap);});}"""
    search(p)
    first = p.evaluate(rows, 0)
    t.ok(sum(first) <= 6 and max(first) <= 3, f"10 things of three kinds stand in {first} rows")
    t.ok("lined up" in p.inner_text("#assumed"), "and it says so")
    t.ok("not met" not in p.inner_text("#results"), "a row is not reported as a rule")
    p.uncheck("#keepRows")
    saved = p.evaluate("JSON.stringify(serializeProject())")
    p.evaluate("s=>showState(deserialize(JSON.parse(s)),true)", saved)
    t.same(p.evaluate("[rowsOn(),(()=>{const P=buildP();addRowRules(P);return P.rules.length;})()]"), [False, 0], "turned off, and that is kept")
    t.same(p.errors, [], "no errors")


@check
def tryouts_racks_back_to_back(t):
    """Racking that stands on its own could not be put side by side."""
    p = t.page()
    p.evaluate(FLOOR % "24,16")
    p.evaluate("""()=>{const [d]=add('roller',4,.5,1,'rd'),b=nearestWall(typeOf(d),2,14,1);Object.assign(d,{x:b.x,y:b.y,r:b.r,placed:true,pinned:true});add('rack',3,1,6,'rk');typeById('rk').wall=[];typeById('rk').rev=1;
      let n=0;for(const i of state.instances)if(!i.placed){const at=[[8,6],[20,10],[32,5],[10,20],[24,24],[38,18]][n++];Object.assign(i,{x:at[0],y:at[1],r:n%2,placed:true});}refreshAll();evalNow();goStep(5);}""")
    search(p)
    n = p.evaluate("""()=>{const P=prepareSearch(buildP(),false);addGaps(P);return ui.results.list.map(r=>extraRows(P,r)+1);}""")
    t.ok(n[0] <= 3, f"six scattered racks end up in {n} rows")
    # an aisle as wide as the walkways in front of every rack
    t.ok(p.evaluate("""()=>{const its=itemsFor(resultMap(0),false),racks=its.filter(o=>o.t.id==='rk'),on=new Set(its.flatMap(o=>o.ro.cells.map(([x,y])=>(o.x+x)+','+(o.y+y))));
      return racks.every(o=>aisleOf(o.ro,facing(o.t,o.ro),walkK()).every(([x,y])=>!on.has((o.x+x)+','+(o.y+y))));}"""), "with an aisle in front of each")
    t.same(p.errors, [], "no errors")


def near(t, got, want, by, what):
    t.ok(abs(got - want) <= by, f"{what}: {got} and {want}")


@check
def tryouts_shared_stop(t):
    """The business tester's saving rested on one rack: "Any racking" is only ever the nearest."""
    p = t.page()
    p.evaluate(FLOOR % "20,12")
    p.evaluate("""()=>{add('bench',2,1,1,'wb');add('rack',3,1,3,'rk');typeById('rk').wall=[];const at={wb:[[4,4]],rk:[[10,4],[20,10],[30,18]]},n={};
      for(const i of state.instances){const [x,y]=at[i.typeId][n[i.typeId]=(n[i.typeId]??-1)+1];Object.assign(i,{x,y,r:0,placed:true});}
      state.jobs=[{id:'j',name:'Pick',color:'#2563eb',freq:30,loop:false,visible:true,steps:['wb','rk']}];refreshAll();evalNow();openSide(4);if(dlgOpen())dlgDone(false);}""")
    total = "()=>{evalNow();return ui.currentTotal;}"
    t.ok(p.evaluate("buildP().jobOf===undefined"), "a job with nothing shared is measured as it always was")
    nearest = p.evaluate(total)
    each = p.evaluate("""()=>{const j=state.jobs[0],out=[];for(const i of state.instances.filter(i=>i.typeId==='rk')){j.steps=['wb','@'+i.id];evalNow();out.push(ui.currentTotal);}j.steps=['wb','rk'];evalNow();return out;}""")
    near(t, nearest, min(each), 0.01, "nearest is the shortest of the three")
    t.ok("nearest" in p.inner_text(".jobodd"), "the job says it only counts the nearest")
    p.click(".jobodd [data-a=share]")
    shared = p.evaluate(total)
    near(t, shared, sum(each) / 3, 0.01, "shared evenly is the average of going to each")
    t.ok("All" in p.inner_text(".chip[data-k='1']"), "the stop is called All")
    legs = p.evaluate("jobLegs(ui.lastEval,0).reduce((s,l)=>s+l.m,0)*30/state.grid.cellSize")
    near(t, legs, shared, shared * 0.02, "leg by leg adds up to it")
    saved = p.evaluate("JSON.stringify(serializeProject())")
    p.evaluate("s=>{showState(deserialize(JSON.parse(s)),true);openSide(4);if(dlgOpen())dlgDone(false);}", saved)
    near(t, p.evaluate(total), shared, 0.01, "kept when saved and opened again")
    # one rack put aside: shared over the two that are left
    p.evaluate("()=>{state.instances.filter(i=>i.typeId==='rk')[2].placed=false;refreshAll();}")
    near(t, p.evaluate(total), sum(each[:2]) / 2, 0.01, "a rack put aside is not counted")
    p.evaluate("()=>{state.instances.filter(i=>i.typeId==='rk')[2].placed=true;refreshAll();}")
    p.click(".chip[data-k='1']")
    p.click(".stepbar [data-a=share]")
    near(t, p.evaluate(total), nearest, 0.01, "and back to the nearest")
    p.evaluate("undo()")
    near(t, p.evaluate(total), shared, 0.01, "undo")
    p.select_option("#jobs select[data-a=add]", "*rk")
    t.same(p.evaluate("[state.jobs[0].steps,state.jobs[0].spread]"), [["wb", "rk", "rk"], ["rk"]], "chosen from the list")
    t.same(p.errors, [], "no errors")


@check
def tryouts_shared_stop_in_a_search(t):
    p = t.page()
    p.evaluate(FLOOR % "20,12")
    p.evaluate("""()=>{add('bench',2,1,1,'wb');add('shelf',2,.5,1,'sh');add('rack',3,1,4,'rk');for(const id of ['rk','sh'])typeById(id).wall=[];let n=0;
      for(const i of state.instances){const [x,y]=[[4,4],[36,4],[10,4],[20,10],[30,18],[6,20]][n++];Object.assign(i,{x,y,r:0,placed:true});}
      state.instances[5].placed=false;state.jobs=[{id:'a',name:'Pick',color:'#2563eb',freq:30,loop:true,visible:true,steps:['wb','rk'],spread:['rk']},{id:'b',name:'Other',color:'#dc2626',freq:5,visible:true,steps:['wb','sh']}];refreshAll();evalNow();goStep(5);}""")
    for few in (0, 2):
        p.evaluate("n=>{ui.mayMove=n;}", few)
        search(p)
        got = p.evaluate("ui.results.list.map((r,k)=>[r.cost,evalFor(resultMap(k)).total,evalFor(resultMap(k)).jobs.length])")
        t.ok(got and all(abs(a - b) < 0.05 and n == 2 for a, b, n in got), f"the option's figure is the measured one, with a rack that was waiting: {got}")
    t.same(p.errors, [], "no errors")


@check
def tryouts_shared_stop_many(t):
    """More ways to go than are worth measuring: every object still counts, evenly, and the card says so."""
    p = t.page()
    p.evaluate(FLOOR % "40,30")
    p.evaluate("""()=>{add('rack',2,1,30,'rk');add('bench',1,1,20,'wb');for(const id of ['rk','wb'])typeById(id).wall=[];let r=0,b=0;
      for(const i of state.instances)Object.assign(i,i.typeId==='rk'?{x:4+(r%10)*6,y:6+Math.floor(r++/10)*6,r:0,placed:true}:{x:4+(b%10)*6,y:30+Math.floor(b++/10)*6,r:0,placed:true});
      state.jobs=[{id:'j',name:'Pick',color:'#2563eb',freq:30,visible:true,steps:['rk','wb'],spread:['rk','wb']}];refreshAll();evalNow();goStep(4);if(dlgOpen())dlgDone(false);}""")
    got = p.evaluate("""()=>{const P=buildP(),n=[{},{}];P.jobs.forEach(j=>j.steps.forEach((s,i)=>n[i][s]=(n[i][s]||0)+1));
      return [P.jobs.length,Object.keys(n[0]).length,Object.keys(n[1]).length,new Set(Object.values(n[0])).size,new Set(Object.values(n[1])).size,Math.round(P.jobs.reduce((s,j)=>s+j.freq,0)),new Set(P.jobs.map(j=>j.steps.join())).size];}""")
    t.same(got, [240, 30, 20, 1, 1, 30, 240], "240 different ways, all 30 racks and 20 benches used equally, the same trips in all")
    t.ok("240 of the 600 ways" in p.inner_text(".jobodd"), "the card says it")
    t.same(p.errors, [], "no errors")


CREW = """()=>{const Real=Worker;window.made=[];window.how=[];
  Worker=function(u){const w=new Real(u),n=made.length,how=window.how[n%Math.max(1,window.how.length)];made.push(w);w.stopped=false;
    const end=w.terminate.bind(w);w.terminate=()=>{w.stopped=true;end();};
    if(how==='none')throw new Error('no workers');
    if(how==='hang')w.postMessage=()=>{};
    if(how==='break')w.postMessage=()=>setTimeout(()=>w.onmessage({data:{type:'error',message:'broke'}}),20);
    return w;};
  window.cores=n=>Object.defineProperty(navigator,'hardwareConcurrency',{value:n,configurable:true});}"""


@check
def tryouts_several_searches(t):
    """Several searches at once: how many, Cancel, one that breaks or hangs, and a browser that has none."""
    p = t.page()
    p.evaluate(CREW)
    t.same(p.evaluate("[1,2,4,8,16,64,undefined].map(n=>{cores(n);return crewSize();})"), [1, 1, 2, 4, 6, 6, 1], "about half of what the computer has, six at most")
    p.evaluate(FLOOR % "12,8")
    p.evaluate("""()=>{cores(8);add('bench',2,1,2,'wb');add('rack',3,1,3,'rk');let n=0;for(const i of state.instances){Object.assign(i,{x:4+(n%3)*7,y:5+Math.floor(n/3)*5,r:0,placed:true});n++;}
      state.jobs=[{id:'j',name:'Pick',color:'#2563eb',freq:30,visible:true,steps:['wb','rk']}];refreshAll();evalNow();goStep(5);}""")
    p.evaluate("()=>{startOptimise();if(dlgOpen())dlgDone(false);}")
    t.same(p.evaluate("made.length"), 4, "four at once here")
    p.evaluate("stopWorker()")
    t.same(p.evaluate("[made.every(w=>w.stopped),!!ui.worker,ui.results]"), [True, False, None], "Cancel stops all of them")
    p.wait_for_timeout(700)
    t.same(p.evaluate("[!!ui.worker,ui.results]"), [False, None], "and nothing turns up later")
    for how, words in (([""], "one at a time, on a small computer"), (["", "break", "", ""], "one breaks"), (["", "", "", "hang"], "one hangs"), (["none"], "no background searches at all")):
        p.evaluate("h=>{cores(h.length===1&&!h[0]?2:8);made.length=0;how=h;ui.results=null;lastFound=null;}", how)
        search(p)
        got = p.evaluate("ui.results.list.map((r,k)=>[r.cost,evalFor(resultMap(k)).total])")
        t.ok(1 <= len(got) <= 3 and all(abs(a - b) < 0.05 for a, b in got), f"{words}: options all the same {got}")
        t.same(p.evaluate("made.every(w=>w.stopped)||how[0]==='none'"), True, f"{words}: nothing left running")
    p.evaluate("()=>{made.length=0;how=['break'];ui.results=null;lastFound=null;startOptimise();if(dlgOpen())dlgDone(false);}")
    p.wait_for_function("!ui.worker")
    t.ok("The search stopped" in p.inner_text("body"), "all of them break: it says so")
    t.same(p.errors, [], "no errors")


@check
def tryouts_pick_charges_for_goods(t):
    """An option is not thrown away for goods a little further from the door, nor does moving them hide walking."""
    p = t.page()
    p.evaluate(FLOOR % "30,20")
    got = p.evaluate("""()=>{const way=goodsWay,rows=extraRows,cut=cutOffCount;goodsWay=r=>r.way;extraRows=()=>0;cutOffCount=()=>0;
      const o=(cost,way)=>({cost,way,X:[cost],Y:[way],R:[0],space:{largest:{area:1}}}),P={},f=l=>bestOf(l,'walk',[],0,P,400).map(r=>[r.cost,r.way]);
      const out=[f([o(1458,7.5),o(1062,11)]),f([o(1000,2),o(700,20)])];goodsWay=way;extraRows=rows;cutOffCount=cut;return out;}""")
    t.same(got[0][0], [1062, 11], "far less walking wins over 3.5 m")
    t.same(got[1][0], [1000, 2], "walking hidden by moving the goods 18 m does not")
    # pressed again: 1 is neater but walks more, 2 walks less, "was" is what was found before
    got = p.evaluate("""()=>{const way=goodsWay,rows=extraRows,cut=cutOffCount;goodsWay=()=>0;extraRows=(P,r)=>r.rows;cutOffCount=r=>r.cut||0;
      const o=(cost,rows,cut)=>({cost,rows,cut,X:[cost],Y:[rows],R:[0],space:{largest:{area:1}}}),was=o(312,2),f=(l,b)=>bestOf([...l,was],'walk',[],0,{},400,3,b)[0].cost;
      const out=[f([o(404,0)]),f([o(404,0)],was),f([o(404,0),o(300,2)],was),f([o(404,0)],o(1,1)),f([o(404,0)],{...was}),bestOf([o(404,0),{...was,cut:0}],'walk',[],0,{},400,3,null).length];
      const shut=o(312,2,1);out.push(bestOf([shut,o(404,0)],'walk',[],0,{},400,3,shut)[0].cost);goodsWay=way;extraRows=rows;cutOffCount=cut;return out;}""")
    t.same(got, [404, 312, 300, 404, 404, 2, 404], "pressed again, only less walking or a better fit takes first place")


@check
def tryouts_nothing_left_out(t):
    """A supervisor was offered layouts with a truck bay missing, because the floor was clearer without it."""
    p = t.page()
    p.evaluate(FLOOR % "30,20")
    got = p.evaluate("""()=>{const way=goodsWay,rows=extraRows,cut=cutOffCount;goodsWay=()=>0;extraRows=()=>0;cutOffCount=r=>r.cut;
      const o=(area,PL,cut)=>({cut,cost:0,PL,X:[area],Y:[0],R:[0],space:{largest:{area}}}),P={instances:[{},{},{optional:true}]},f=l=>bestOf(l,'space',[],0,P,1).map(r=>r.space.largest.area);
      const out=[f([o(400,[1,0,0],0),o(200,[1,1,0],1),o(210,[1,1,1],1)]),f([o(400,[1,0,0],0),o(300,[1,0,1],0)])];goodsWay=way;extraRows=rows;cutOffCount=cut;return out;}""")
    t.same(got, [[210, 200], [400, 300]], "one with a thing missing is not offered beside ones with everything in")
    p.evaluate("""()=>{add('servicebay',5,8,3,'sb');add('bench',2,1,3,'wb');let n=0;for(const i of state.instances)if(n++<2)Object.assign(i,{x:4+n*12,y:4,r:0,placed:true});refreshAll();evalNow();goStep(5);}""")
    search(p)
    t.same(p.evaluate("ui.results.list.map((r,k)=>Object.keys(resultMap(k)).length)"), [6] * p.evaluate("ui.results.list.length"), "all six in every option, with four that were waiting")
    said = p.evaluate("()=>{const f=ui.results.fails;ui.results.fails=['Service bay'];renderResults();const a=$('#results').innerText;ui.results.list[0].PL[0]=0;ui.results.shown=null;renderResults();const b=$('#results').innerText;ui.results.fails=f;return [a.includes('have everything in'),b.includes('have everything in'),b.includes('Some of these leave things out')];}")
    t.same(said, [True, False, True], "and it only says so when it is true")
    t.same(p.errors, [], "no errors")


@check
def tryouts_warehouse_things_line_up(t):
    p = t.page()
    p.evaluate(FLOOR % "24,16")
    got = p.evaluate("""()=>['palletrack','packbench','weld','hoist','rack','bench'].map(k=>{state.types.length=state.instances.length=0;state.types.push({id:'a',name:'Thing',libraryKey:k,cells:[[0,0],[1,0]],access:[],wall:[],danger:[],qty:2,placement:'floor',rotate:true});
      state.instances.push({id:'1',typeId:'a'},{id:'2',typeId:'a'});return rowFamilies().length;})""")
    t.same(got, [1] * 6, "pallet racking, packing and welding benches and hoists line up as racking and benches do")


@check
def tryouts_freestanding_is_one_kind(t):
    """Eight racks became three kinds, and sharing the trips over all of them counted three."""
    p = t.page()
    p.evaluate(FLOOR % "30,20")
    p.evaluate("""()=>{add('bench',2,1,1,'wb');add('rack',3,1,6,'rk');typeById('rk').wall=[[0,-1]];const its=state.instances.filter(i=>i.typeId==='rk');Object.assign(state.instances[0],{x:20,y:20,r:0,placed:true});
      its.forEach((i,k)=>Object.assign(i,{x:4+k*8,y:k<3?10:3,r:0,placed:true}));window.its=its.map(i=>i.id);refreshAll();}""")
    p.evaluate("()=>{standFree([its[0]]);standFree([its[1],its[2]]);}")
    t.same(p.evaluate("state.types.filter(x=>x.id!=='wb').map(x=>[x.name,x.qty,state.instances.filter(i=>i.typeId===x.id).length])"), [["Racking", 3, 3], ["Racking (freestanding)", 3, 3]] if p.evaluate("typeById('rk').name") == "Racking" else p.evaluate("[[typeById('rk').name,3,3],[typeById('rk').name+' (freestanding)',3,3]]"), "one free-standing kind, not two")
    p.evaluate("()=>{state.jobs=[{id:'j',name:'Pick',color:'#2563eb',freq:30,visible:true,steps:['wb','@'+its[0]]}];refreshAll();evalNow();openSide(4);if(dlgOpen())dlgDone(false);}")
    t.ok("over all 6" in p.inner_text(".jobodd"), "it offers all six")
    p.click(".jobodd [data-a=share]")
    t.same(p.evaluate("(evalNow(),[buildP().jobs.length,ui.lastEval.jobs[0].parts.length])"), [6, 6], "and all six are counted")
    t.ok("freestanding" not in p.inner_text(".chip[data-k='1']"), "under the plain name")
    t.same(p.evaluate("[...document.querySelectorAll('#jobs select[data-a=add] option')].filter(o=>o.value.startsWith('*')).length"), 1, "once in the list")
    t.same(p.errors, [], "no errors")


@check
def tryouts_project_counts_inside(t):
    p = t.page()
    p.evaluate(FLOOR % "15,9")
    got = p.evaluate("""()=>{const f=n=>({instances:Array(n).fill({})});return [objectsIn(f(2)),objectsIn({...f(1),places:[{storeys:[{floor:f(3)},{floor:f(4)}]},{storeys:[{s:f(5)}]}]}),objectsIn({})];}""")
    t.same(got, [2, 13, 0], "objects inside buildings and upstairs are counted")
