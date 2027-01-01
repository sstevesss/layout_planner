"""Things turn where they sit: about their own middle, several about the middle of them all, and four quarter turns are none.

    python tests/check.py turning_
"""
from angles import WHERE, floor, metres, pull, put
from tryout4 import settle
from wall_lines import WALLS

CHECKS = []
CHOOSE = "l=>{pick(l.map(k=>state.instances[k].id));updateSelTools();render();}"
RAW = "()=>JSON.stringify(state.instances.map(i=>[i.x,i.y,i.r,i.m||null]))"
SAID = "$('#toast').classList.contains('show')?$('#toast').textContent:''"
HUSH = "()=>$('#toast').classList.remove('show')"


def check(fn):
    CHECKS.append(fn)
    return fn


def near(a, b, by=0.002):
    return all(abs(x - y) <= by for x, y in zip(a, b))


@check
def turning_one_about_its_middle(t):
    p = floor(t)
    # an odd number of squares one way and an even number the other; on the grid, off it, and at an angle
    put(p, ["bench", 5.25, 5.5, 0, {"w": 2.5, "d": 1}], ["table", 10.13, 5.07, 0, {"w": 1.8, "d": 0.75}], ["ute", 14, 9, 20])
    for k in range(3):
        p.evaluate(CHOOSE, [k])
        was, at = p.evaluate(RAW), p.evaluate(WHERE, k)
        for n in range(1, 5):
            p.keyboard.press("r")
            now = p.evaluate(WHERE, k)
            t.ok(near(now[:2], at[:2]) and abs((now[2] - at[2] - n * 90 + 90) % 180 - 90) < 0.01, f"thing {k}, turn {n}: {at} {now}")
        t.same(p.evaluate(RAW), was, f"thing {k}: four turns and it is exactly as it was")
        t.same(p.evaluate(SAID), "", "and nothing to say")
    # the button beside it does the same
    p.evaluate(CHOOSE, [0]); settle(p)
    at = p.evaluate(WHERE, 0)
    p.click("#nearBar [data-a=rotate]"); settle(p)
    t.ok(near(p.evaluate(WHERE, 0)[:2], at[:2]), "Turn, too")
    p.evaluate("undo()")
    t.same(p.evaluate(WHERE, 0), at, "one Undo")
    t.same(p.errors, [], "no errors")


@check
def turning_several_about_their_middle(t):
    p = floor(t, 24, 16)
    put(p, ["bench", 8.25, 6.5, 0, {"w": 2.5, "d": 1}], ["table", 11.13, 8.07, 0, {"w": 1.8, "d": 0.75}], ["ute", 14, 6, 20])
    p.evaluate(CHOOSE, [0, 1, 2])
    mid = "()=>centreOf(state.instances)"
    far = "()=>state.instances.flatMap(a=>state.instances.map(b=>Math.hypot(middleOf(a)[0]-middleOf(b)[0],middleOf(a)[1]-middleOf(b)[1])))"
    was, at, gaps = p.evaluate(RAW), p.evaluate(mid), p.evaluate(far)
    for n in range(1, 5):
        p.keyboard.press("r")
        t.ok(near(p.evaluate(mid), at) and near(p.evaluate(far), gaps), f"turn {n}: about the middle of them all, as they were to each other")
    t.same(p.evaluate(RAW), was, "four turns and all are exactly as they were")
    t.same(p.errors, [], "no errors")


@check
def turning_beside_a_wall_or_edge(t):
    p = floor(t, 20, 14)
    p.evaluate("()=>{for(let x=0;x<40;x++)state.grid.cells[5*40+x]=2;markBase();}")
    put(p, ["bench", 5, 3.5, 0, {"w": 3, "d": 1}], ["table", 18.5, 10.5, 90, {"w": 3, "d": 1}], ["bench", 10, 10, 0, {"w": 3, "d": 1}], ["table", 10, 11.5, 0, {"w": 3, "d": 1}])
    p.evaluate("()=>{putAtAngle(state.instances[1],19.5,10.5,90);refreshAll();}")
    p.evaluate(HUSH)
    was = p.evaluate(RAW)
    p.evaluate(CHOOSE, [0])
    p.keyboard.press("r")
    t.ok(near(p.evaluate(WHERE, 0), [5, 4.5, 90]), f"just clear of the wall, no further: {p.evaluate(WHERE, 0)}")
    t.ok("moved 1 m to keep clear of the wall" in p.evaluate(SAID), p.evaluate(SAID))
    for _ in range(3):
        p.keyboard.press("r")
    t.same(p.evaluate(RAW), was, "four turns bring it back to the wall")
    p.evaluate(CHOOSE, [1]); p.keyboard.press("r")
    t.ok(near(p.evaluate(WHERE, 1), [18.5, 10.5, 0]) and "moved 1 m to stay on the drawing" in p.evaluate(SAID), f"at the edge: {p.evaluate(WHERE, 1)} {p.evaluate(SAID)}")
    # something else in the way: it turns where it is, and that is said
    p.evaluate(HUSH); p.evaluate(CHOOSE, [2]); p.keyboard.press("r")
    t.ok(near(p.evaluate(WHERE, 2), [10, 10, 90]) and "overlaps" in p.evaluate(SAID), f"not shoved aside: {p.evaluate(WHERE, 2)} {p.evaluate(SAID)}")
    t.same(p.errors, [], "no errors")


@check
def turning_beside_a_wall_line(t):
    p = floor(t, 20, 14)
    p.evaluate(WALLS, [[[2, 5], [18, 5]]])
    put(p, ["bench", 10, 5.6, 0, {"w": 3, "d": 1}])
    p.evaluate(CHOOSE, [0]); p.keyboard.press("r")
    t.ok(near(p.evaluate(WHERE, 0), [10, 6.6, 90], 0.01), f"flush with the side of the wall: {p.evaluate(WHERE, 0)} {p.evaluate(SAID)}")


@check
def turning_while_dragged(t):
    p = floor(t, 20, 14)
    put(p, ["bench", 6, 4, 0, {"w": 4, "d": 1}])
    pull(p, metres(p, 6, 4), metres(p, 11, 8), keep=True)
    p.keyboard.press("r"); p.mouse.up(); settle(p)
    got = p.evaluate(WHERE, 0)
    t.ok(got[2] == 90 and near(got[:2], [11, 8], 0.26), f"R in the middle of a drag: still held by its middle: {got}")


@check
def turning_shows_its_middle(t):
    """A cross at what it turns about, while the round handle is pulled and not after"""
    p = floor(t, 20, 14)
    put(p, ["bench", 6, 5, 0, {"w": 3, "d": 1}], ["ute", 12, 5, 0])
    p.evaluate("()=>{window.marks=[];const f=drawPivot;drawPivot=(G,x,y)=>{marks.push([x/PX*state.grid.cellSize,y/PX*state.grid.cellSize]);f(G,x,y);};}")
    for who, want in (([0], [6, 5]), ([0, 1], None)):
        p.evaluate(CHOOSE, who); settle(p)
        want = want or p.evaluate("centreOf(state.instances).map(v=>v*state.grid.cellSize)")
        h = p.evaluate("()=>{const h=turnHandle(...(turnTogether()||[instById(ui.selected)])),r=cv.getBoundingClientRect();return [r.left+h.x,r.top+h.y]}")
        p.evaluate("marks.length=0")
        pull(p, h, (h[0] - 40, h[1] + 90), keep=True)
        got = p.evaluate("marks.at(-1)")
        t.ok(got and near(got, want, 0.01), f"{len(who)} turned: marked at {got}, not {want}")
        p.mouse.up(); settle(p)
        p.evaluate("()=>{marks.length=0;render();}")
        t.same(p.evaluate("marks.length"), 0, "gone once it is let go")


@check
def turning_bays_and_buildings_do_not_creep(t):
    p = floor(t, 24, 16)
    got = p.evaluate("""()=>{const out=[];for(const [w,h] of [[5,4],[4,5],[7,2]])for(const building of [false,true]){
      let a={id:'a',kind:'zone',x:10,y:9,w,h};const box=()=>{const r=areaRound(a);return [r.x,r.y,r.w,r.h].map(v=>Math.round(v*1e6)/1e6).join();},was=box(),m=midOf(a);let off=0;
      for(let n=1;n<=8;n++){if(building)a=onGridTurned({...a,turn:cleanTurn(n*90)});else turnedTo(a,{...a},90,true);
        off=Math.max(off,...midOf(a).map((v,k)=>Math.abs(v-m[k])));if(!(n%4))out.push(box()===was&&off<=0.5);}}return out;}""")
    t.same(got, [True] * 12, "never more than half a square off, and back where it was")
