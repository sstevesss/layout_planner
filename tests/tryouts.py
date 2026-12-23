"""What people trying the planner for the first time ran into, so that it stays fixed.

    python tests/check.py tryouts
"""
from places import SITE

CHECKS = []
ADD = "(key,w,d,qty,id)=>{const t=libType(LIBRARY.find(p=>p.key===key),w,d,qty,LIBRARY.find(p=>p.key===key).name);t.id=id;state.types.push(t);syncInstances(t,false);return state.instances.filter(i=>i.typeId===id);}"
FLOOR = "()=>{const s=blankState();s.grid=makeRectArea(%s,0.5,2,true);showState(s,true);window.add=" + ADD + ";goStep(3);}"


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
