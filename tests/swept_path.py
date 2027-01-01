"""The ground a truck covers: the sums (24c-swept-path.js) against the swept circles of the standard, and against workings of our own here."""
import math

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


# how far the outline gets from the middle of a circle driven again and again at the tightest turn: the furthest, and the nearest once it has settled
CIRCLE = """key=>{const k=TRUCKS[key],R=tightestTurn(k),pts=pathPoints([0,0],0,[[R*Math.PI*12,1/R]]);let far=0,near=1e9;
  const steps=driveTruck(k,pts);for(const [n,t] of steps.entries())if(n>steps.length*.5)t.at.forEach((p,i)=>{const P=partOutline(k,i,p);for(const q of P)far=Math.max(far,Math.hypot(q[0],q[1]-R));
    if(n>steps.length*.8&&i===k.parts.length-1)near=Math.min(near,onSeg(0,R,P[1],P[2]).d,onSeg(0,R,P[3],P[0]).d);});return[far*2,near,R];}"""
# how far the last axles get off the way of the front axle, round a bend of so many degrees at the tightest turn
BEND = """([key,deg])=>{const k=TRUCKS[key],R=tightestTurn(k),pts=pathPoints([-30,0],0,[[30,0],[R*deg*Math.PI/180,1/R],[60,0]]),n=k.parts.length-1;let m=0;
  for(const t of driveTruck(k,pts)){if(t.s<29)continue;const [x,y,h]=t.at[n],a=k.parts[n].axle;m=Math.max(m,offLine(pts,[x-a*Math.cos(h),y-a*Math.sin(h)]));}return m;}"""


@check
def swept_path_circles_of_the_standard(t):
    p = t.page()
    for key, want in {"small": 15.3, "medium": 21.6, "heavy": 27.8, "semi": 26.6}.items():
        got = p.evaluate(CIRCLE, key)
        t.ok(abs(got[0] - want) <= 0.2, f"{key}: swept circle {got[0]:.2f} m, the standard has {want}")
    # the inside of an endless circle, by Pythagoras from one axle to the next
    for key, parts in {"medium": [(5, 0)], "heavy": [(6.85, 0)], "semi": [(5.4, 0), (9.5, .2)]}.items():
        got = p.evaluate(CIRCLE, key)
        r2 = got[2] ** 2
        for axle, hitch in parts:
            r2 += hitch ** 2 - axle ** 2
        t.ok(abs(got[1] - (math.sqrt(r2) - 1.25)) < 0.05, f"{key}: inside {got[1]:.2f} m, by hand {math.sqrt(r2) - 1.25:.2f}")
    # the lengths of the parts come to the length of the truck
    t.same(p.evaluate("""Object.values(TRUCKS).filter(k=>Math.abs(k.front+k.parts.reduce((s,q)=>s+q.axle-(q.hitch||0),0)+k.parts.at(-1).rear-k.long)>1e-9).map(k=>k.name)"""), [], "the parts add up")


@check
def swept_path_straight_line_is_its_own_width(t):
    p = t.page()
    for key in p.evaluate("Object.keys(TRUCKS)"):
        got = p.evaluate("""key=>{const k=TRUCKS[key],a=.5,u=[Math.cos(a),Math.sin(a)],d=driveLine(k,[[3,4],[3+80*u[0],4+80*u[1]]]);let w=0,lo=1e9,hi=-1e9;
          for(const t of d.steps)t.at.forEach((p,i)=>{if(t.on[i])for(const [x,y] of partOutline(k,i,p)){w=Math.max(w,Math.abs((y-4)*u[0]-(x-3)*u[1]));const s=(x-3)*u[0]+(y-4)*u[1];lo=Math.min(lo,s);hi=Math.max(hi,s);}});
          return[w*2,k.wide,lo,hi,d.cut.some(Boolean),d.folds];}""", key)
        t.ok(abs(got[0] - got[1]) < 1e-6, f"{key}: {got[0]} wide on a straight line, the truck is {got[1]}")
        t.ok(-0.26 <= got[2] <= 0.26 and 79.7 <= got[3] <= 80.001, f"{key}: from the start of the line to its end, not past: {got[2]:.2f} to {got[3]:.2f}")
        t.same(got[4:], [False, False], f"{key}: nothing to say")


@check
def swept_path_a_bend_by_hand(t):
    p = t.page()
    # pulled off square to the side, a trailer of length L comes round by tan(h/2) = e^(-s/L): worked out by hand, no steps
    got = p.evaluate("""()=>{const k={wide:2.5,front:1,parts:[{axle:5,rear:1}]},pts=pathPoints([0,0],0,[[.2,0]]).concat(pathPoints([.2,0],Math.PI/2,[[20,0]]).slice(1));
      return driveTruck(k,pts).map(t=>[t.s-.2,t.at[0][2]]);}""")
    for s, h in got:
        if s > 0.1:
            want = math.pi / 2 - 2 * math.atan(math.exp(-s / 5))
            t.ok(abs(h - want) < 0.003, f"{s:.2f} m on it has come round {math.degrees(h):.2f} degrees, by hand {math.degrees(want):.2f}")
    # a right angle at the tightest turn, against our own separate working with steps of 5 cm
    for key, want in {"small": 1.08, "medium": 1.32, "heavy": 1.91, "semi": 4.22, "bdouble": 5.61}.items():
        m = p.evaluate(BEND, [key, 90])
        t.ok(abs(m - want) < 0.05, f"{key}: cuts in {m:.2f} m round a right angle, {want} expected")
    t.ok(p.evaluate(BEND, ["train2", 90]) > 5.6, "a road train cuts in more than a B-double")


# the tightest bend anywhere on a path, as a radius, and whether it goes without a jump
TIGHTEST = """([line,key])=>{const R=tightestTurn(TRUCKS[key]),{pts,cut}=steeredPath(line,R);let most=0,gap=0;
  for(let i=1;i<pts.length;i++)gap=Math.max(gap,Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  for(let i=8;i<pts.length-8;i+=1){const [a,b,c]=[pts[i-8],pts[i],pts[i+8]],u=Math.hypot(b[0]-a[0],b[1]-a[1]),v=Math.hypot(c[0]-b[0],c[1]-b[1]),w=Math.hypot(c[0]-a[0],c[1]-a[1]),area=Math.abs((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]))/2;most=Math.max(most,4*area/(u*v*w));}
  return{R,least:1/most,gap,cut,ends:[pts[0],pts.at(-1)],off:Math.max(...pts.map(q=>offLine(line,q)))};}"""


@check
def swept_path_never_steers_tighter_than_it_can(t):
    p = t.page()
    lines = {
        "a right angle": [[0, 0], [40, 0], [40, 40]],
        "an S with no room between": [[0, 0], [30, 0], [34, 8], [70, 8]],
        "a hairpin": [[0, 0], [40, 0], [40, 6], [0, 6]],
        "a short last leg": [[0, 0], [40, 0], [40, 4]],
        "a short first leg": [[0, 0], [0, 4], [40, 4]],
        "right back": [[0, 0], [40, 0], [5, 0.5]],
        "a curve drawn by hand": [[0, 0]] + [[30 + 20 * math.sin(a / 8 * math.pi / 2), 20 - 20 * math.cos(a / 8 * math.pi / 2)] for a in range(9)] + [[50, 60]],
    }
    for name, line in lines.items():
        for key in ("small", "semi", "train3"):
            got = p.evaluate(TIGHTEST, [line, key])
            t.ok(got["least"] > got["R"] * 0.97, f"{name}, {key}: turns at {got['least']:.2f} m, {got['R']:.2f} is the tightest")
            t.ok(got["gap"] < 0.2501, f"{name}, {key}: no jump ({got['gap']:.2f})")
            t.ok(got["off"] < 2.5 * got["R"], f"{name}, {key}: not far off what was drawn ({got['off']:.1f} m)")
    got = p.evaluate(TIGHTEST, [lines["a right angle"], "semi"])
    t.ok(abs(got["cut"][1] - got["R"] * (math.sqrt(2) - 1)) < 1e-6, "how far it stays off a square corner, by hand")
    t.same(got["ends"], [[0, 0], [40, 40]], "from end to end")
    t.ok(max(p.evaluate(TIGHTEST, [lines["a curve drawn by hand"], "semi"])["cut"]) < 0.5, "a gentle curve is driven as drawn")
