"""Checks of walking counted as one trip: getting from where one leg ends to where the next begins counts too."""
from using import settle

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


# a long bench that can be used from any side, with something beyond each end
SET = """([jobs,wide])=>{closeModals();const s=blankState();s.grid=makeRectArea(40,30,1,0,false);showState(s,true);
  const box=(id,name,w,access)=>({id,name,color:'#d97706',qty:1,rotate:true,cells:Array.from({length:w},(_,i)=>[i,0]),access,wall:[],danger:[],rev:0,placement:'floor'});
  state.types.push(box('m','Bench',10,[]),box('a','Left',1,[[1,0]]),box('b','Right',1,[[-1,0]]));
  state.types.forEach(t=>syncInstances(t,false));
  [['m',15,10],['a',5,10],['b',34,10]].forEach(([k,x,y])=>Object.assign(state.instances.find(i=>i.typeId===k),{x,y,placed:true}));
  state.settings.walkWidth=1;state.jobs=jobs.map((j,i)=>({id:'j'+i,name:'Job '+i,color:'#2563eb',freq:1,visible:true,loop:false,...j}));refreshAll();}"""
COST = "()=>evalForBase(null).jobs.map(j=>+j.cost.toFixed(2))"


@check
def trips_count_walking_round(t):
    p = t.page()
    p.evaluate(SET, [[{"steps": ["a", "m", "b"]}, {"steps": ["a", "m"], "loop": True}, {"steps": ["a", "m", "b"], "loop": True}], 0])
    p.evaluate("FINE.on=false")   # on the grid, where the distances are whole squares
    settle(p)
    one, there, loop = p.evaluate(COST)
    p.evaluate("core.TRIP.apart=true")
    legs = p.evaluate(COST)
    p.evaluate("core.TRIP.apart=false")
    t.same(legs[0], 16, "leg by leg, the ten squares past the bench are missed")
    # from 6 to 33 along the row, round the bench: 27 across, a step out and a step back at an angle
    t.same(one, 27.8, "as one trip they count")
    t.same([there, legs[1]], [16, 16], "there and back to the same end is no longer than before")
    t.ok(abs(loop - 55.6) < .01, f"a loop ends where it began: {loop}")
    p.evaluate("FINE.on=true")
    fine = p.evaluate(COST)
    t.ok(all(-1.6 < a - b <= 0 for a, b in zip(fine, [27.8, 16])) and -3.2 < fine[2] - 55.6 <= 0, f"on fine squares it is a little shorter, cut across the corners: {fine}")
    sums = p.evaluate("""()=>{const ev=evalForBase(null);return ev.jobs.map((r,k)=>[r.cost,jobLegs(ev,k).reduce((s,l)=>s+l.m,0)/state.grid.cellSize]);}""")
    t.ok(all(abs(a - b) < .01 for a, b in sums), f"the legs in the job's card add up to its distance: {sums}")
    joined = p.evaluate("()=>evalForBase(null).paths.every(q=>q.legs.every((l,i)=>!i||l[0].slice(0,2).join()===q.legs[i-1].at(-1).slice(0,2).join()))")
    t.ok(joined, "and the line drawn has no gap in it")
    t.same(p.errors, [], "no errors")


@check
def trips_are_never_shorter_than_their_legs(t):
    p = t.page()
    for kind in ("workshop", "yard"):
        p.evaluate("async k=>{reseed(7);await loadExample(k);}", kind)
        got = p.evaluate("""()=>{const run=a=>{core.TRIP.apart=a;const j=evalForBase(null).jobs.map(j=>[j.cost,j.wcost]);core.TRIP.apart=false;return j;};return [run(true),run(false)];}""")
        t.ok(all(b[1] >= a[1] - 1e-9 and b[1] < a[1] * 1.5 for a, b in zip(*got)), f"{kind}: {got}")


@check
def trips_through_a_hatch(t):
    """A wall from top to bottom with the bench in it: used from both sides, and no way round. Things are handed through."""
    p = t.page()
    p.evaluate(SET, [[{"steps": ["a", "m", "b"]}], 0])
    p.evaluate("()=>{for(let y=0;y<30;y++)if(y!==10)state.grid.cells[y*40+20]=2;refreshAll();}")
    p.evaluate("FINE.on=false")
    settle(p)
    t.same(p.evaluate(COST), [16], "each leg by itself")
    t.same(p.evaluate("jobLegs(evalForBase(null),0).map(l=>l.m)"), [8, 8], "and in the job's card")
    p.evaluate("FINE.on=true")
    legs = p.evaluate("jobLegs(evalForBase(null),0).map(l=>l.m)")
    t.ok(len(legs) == 2 and all(7 < m <= 8 for m in legs), f"and handed through on fine squares too: {legs}")
    t.same(p.errors, [], "no errors")


@check
def ruler_shows_the_scale(t):
    p = t.page(width=1366, height=768)
    p.evaluate("()=>{closeModals();const s=blankState();s.grid=makeRectArea(40,30,.5,0,false);showState(s,true);fitZoom();}")
    settle(p)
    for _ in range(4):
        got = p.evaluate("()=>{const r=$('#ruler i').getBoundingClientRect();return [parseFloat($('#ruler b').textContent),r.width-1,ui.px/state.grid.cellSize,r.height>0&&r.right<=innerWidth]}")
        t.ok(abs(got[0] * got[2] - got[1]) < .6 and got[1] <= 97 and got[3], f"as long as it says, and on the screen: {got}")
        p.click("#zoomIn")
        settle(p, 250)
    t.ok("One grid square is 0.5 m" in p.get_attribute("#ruler", "title"), "and it says what a square is")


@check
def grid_lines_follow_the_zoom(t):
    p = t.page(width=1366, height=768)
    p.evaluate("()=>{closeModals();const s=blankState();s.grid=makeRectArea(300,200,.5,0,false);showState(s,true);}")
    got = p.evaluate("[30,16,8,3,1.5,.5].map(px=>gridSteps(px).map(n=>n*.5))")
    t.same(got, [[.5, 1], [.5, 1], [1, 5], [5, 10], [10, 50], [50, 100]], "wider lines further out, light and strong")
    odd = p.evaluate("""()=>{const bad=[];for(const cs of [.05,.1,.2,.25,.3,.4,.5,.75,1,1.5,2,2.5,5])for(const e of [1,2,5]){let was=0;
      for(let m=200;m>.2;m*=.9){const [a,b]=gridSteps(m*cs,e,16,cs);if(was&&a%was||b%a||a<was||(a*m*cs<16&&a*cs<400))bad.push([cs,e,m,a,b]);was=a;}}return bad;}""")
    t.same(odd, [], "on any size of square no line moves when others go, and none are crowded")
    # the lines there are on the screen, along one row between two lines across
    count = """()=>{const c=baseCanvas,G=c.getContext('2d'),d=c.width/(state.grid.cols*ui.px),s=gridSteps(ui.px)[0]*ui.px*d,y=Math.round(s*20.5);
      const a=G.getImageData(Math.round(s*20.5),y,Math.round(s*10),1).data;let n=0,was=false;for(let i=0;i<a.length;i+=4){const on=a[i]<250;if(on&&!was)n++;was=on;}return n;}"""
    for px in (16, 4):
        p.evaluate("px=>{ui.px=px;sizeCanvas();render();}", px)
        settle(p, 200)
        t.same(p.evaluate(count), 10, f"ten lines in ten of them at {px} px a square")
        t.ok(f"the lines shown are {.5 if px == 16 else 5} m apart" in (p.evaluate("drawRuler()") or p.get_attribute("#ruler", "title")), "and the ruler says how far apart they are")
    before = p.evaluate("[state.grid.cellSize,ui.snap]")
    p.evaluate("()=>{ui.px=1;sizeCanvas();render();}")
    t.same(p.evaluate("[state.grid.cellSize,ui.snap]"), before, "the squares to snap to stay as they are")
    t.same(p.errors, [], "no errors")
