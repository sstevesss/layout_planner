"""Walking and "too narrow" on fine squares, and walks as smooth lines (13b-fine-walking.js)."""
import math
from angles import MAKE, floor, put
from tryout4 import settle

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


NARROW = "()=>{const e=evalFor(null),cs=state.grid.cellSize;return Math.round(e.narrowBoxes.reduce((s,b)=>s+(b[2]-b[0])*(b[3]-b[1]),0)*cs*cs*100)/100}"
JOB = """()=>{state.jobs=[{id:'j1',name:'Fetch',color:'#e11d48',freq:10,loop:false,visible:true,steps:state.instances.map(i=>i.typeId)}];refreshAll();evalNow();}"""
FACTS = """()=>{const e=ui.lastEval,cs=state.grid.cellSize,j=e.jobs[0],long=p=>p.reduce((s,q,i)=>i?s+Math.hypot(q[0]-p[i-1][0],q[1]-p[i-1][1]):0,0);
  return {cost:j.cost*cs,drawn:e.paths[0].legs.reduce((s,l)=>s+long(l),0)*cs,total:e.total*cs,legs:(jobLegs(e,0)||[]).reduce((s,l)=>s+l.m,0),
    bend:Math.max(...e.paths[0].legs.map(l=>Math.max(0,...l.slice(1,-1).map((q,i)=>{const a=l[i],b=l[i+2],t=Math.abs(Math.atan2(b[1]-q[1],b[0]-q[0])-Math.atan2(q[1]-a[1],q[0]-a[0]));return Math.min(t,2*Math.PI-t)*180/Math.PI;}))))};}"""


@check
def fine_gap_is_as_wide_at_any_angle(t):
    p = floor(t, 24, 14)
    for deg in (0, 15, 30, 45, 60, 75, 90):
        for gap, narrow in ((1, False), (0.8, True)):
            p.evaluate("()=>{state.instances=[];state.types=[];}")
            put(p, ["ute", 9.03, 7.08, deg])
            p.evaluate("([deg,gap])=>{const i=state.instances[0],P=rowPlaces([i,{...i,id:'two'}],{angle:deg,gap,way:deg<45?90:0});state.instances.push({...i,id:'two'});typeOf(i).qty=2;P.forEach(([q,at])=>putPlace(instById(q.id),at));refreshAll();}", [deg, gap])
            got = p.evaluate(NARROW)
            t.ok(got > 1 if narrow else got < 0.35, f"{gap} m apart at {deg} degrees: {got} m² too narrow")
    t.same(p.errors, [], "no errors")


@check
def fine_walk_is_smooth_and_as_long_as_it_says(t):
    p = floor(t, 20, 14)
    put(p, ["table", 3, 4, 0], ["ute", 9, 6.5, 70], ["table", 16, 9, 0])
    p.evaluate("()=>{const [a,b,c]=state.instances;state.instances=[a,c,b];}")
    p.evaluate("()=>{state.jobs=[{id:'j1',name:'Fetch',color:'#e11d48',freq:10,loop:false,visible:true,steps:[state.instances[0].typeId,state.instances[1].typeId]}];refreshAll();evalNow();}")
    f = p.evaluate(FACTS)
    t.ok(abs(f["cost"] - f["drawn"]) < 1e-6 and abs(f["total"] - 10 * f["cost"]) < 1e-6 and abs(f["legs"] - f["cost"]) < 1e-6, f"the line, the job, the shift and the legs agree: {f}")
    t.ok(f["bend"] <= 30, f"no sharp corners: the sharpest turns {f['bend']:.0f} degrees at a time")
    # never through a thing
    hit = p.evaluate("()=>{const o=outlineNow(state.instances[2]);return ui.lastEval.paths[0].legs.some(l=>l.some(q=>fromPolys([o],q[0],q[1])<=0.4/state.grid.cellSize));}")
    t.same(hit, False, "it goes round the ute, not through it")
    # small moves count
    was = f["cost"]
    p.evaluate("()=>{const i=state.instances[1];const [x,y]=middleOf(i);putAtAngle(i,x+0.2,y,0);refreshAll();evalNow();}")
    now = p.evaluate(FACTS)["cost"]
    t.ok(0.02 < now - was < 0.35, f"20 cm further away is a little further to walk: {was:.2f} to {now:.2f} m")
    t.same(p.errors, [], "no errors")


@check
def fine_figures_stay_when_an_option_is_applied(t):
    for few in (0, 2):
        option_keeps_its_figure(t, few)


def option_keeps_its_figure(t, few):
    p = t.page()
    p.evaluate("async n=>{await loadExample('workshop');ui.mayMove=n;startOptimise();}", few)
    p.wait_for_function("ui.results&&ui.results.list.length", timeout=60000)
    settle(p, 300)
    said = p.evaluate("ui.results.list[0].cost*state.grid.cellSize")
    p.evaluate("applyResult(0)")
    settle(p, 400)
    now = p.evaluate("()=>{evalNow();return ui.lastEval.total*state.grid.cellSize;}")
    t.ok(abs(said - now) < 0.01, f"{said:.1f} m on the card, {now:.1f} m once applied")
    t.same(p.errors, [], "no errors")


@check
def fine_figures_when_fitting_as_many_as_possible(t):
    """The search adds things of its own then, which are not in the project until an option is applied."""
    p = t.page()
    p.evaluate("async()=>{await loadExample('storage');ui.askedBefore=true;ui.mayMove=0;startOptimise();}")
    p.wait_for_function("!ui.worker&&(ui.results||ui.none)", timeout=60000)
    settle(p, 400)
    t.ok(p.evaluate("ui.results.temp.length") > 0, "it did add some")
    n = p.evaluate("ui.results.list.length")
    t.same(p.evaluate("document.querySelectorAll('#results [data-ap]').length"), n, "each option has its card")
    said = p.evaluate("openSpace(resultMap(0)).largest.area")
    t.ok(abs(said - p.evaluate("ui.results.list[0].space.largest.area")) < 1e-6, "with the clear floor measured the same way")
    p.evaluate("applyResult(0)")
    settle(p, 400)
    t.ok(abs(said - p.evaluate("openSpace().largest.area")) < 1e-6, "and it is the same once applied")
    t.same(p.errors, [], "no errors")


@check
def fine_figures_pressed_again_never_give_less(t):
    p = t.page()
    p.evaluate("async()=>{await loadExample('workshop');ui.askedBefore=true;ui.mayMove=0;startOptimise();}")
    p.wait_for_function("!ui.worker&&ui.results&&ui.results.list.length", timeout=60000)
    settle(p, 300)
    got = p.evaluate("""()=>{const R=ui.results,a=R.list[0],worse={...a,X:Array.from(a.X).map(v=>v+1),cost:a.cost+5},better={...worse,cost:a.cost-5},run=(first,goal='walk')=>{const q={...R,goal,list:[first,...R.list.slice(1)]};keepBefore(q,a,1);return [q.list[0]===a,q.list.length<=3,q.list.filter(r=>r===a).length];};
      return [run(worse),run(better),run(a),run({...worse,space:{...a.space,largest:{...a.space.largest,area:a.space.largest.area-1}}},'space'),lastFound.shown===a&&lastFound.list.length===R.list.length&&lastFound.list.every(r=>!r.raw)];}""")
    t.same(got, [[True, True, 1], [False, True, 0], [True, True, 1], [True, True, 1], True], "what was first stays first unless the new one is as good by the figures shown")
    t.same(p.errors, [], "no errors")
