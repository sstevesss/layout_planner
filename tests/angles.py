"""Any place and any angle (PLAN.md, e5): how it is kept, what the checks make of it, and doing it by mouse."""
import json
import math

from tryout4 import settle, spot

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


MAKE = """()=>{window.mk=(key,x,y,deg,o={})=>{const p=LIBRARY.find(l=>l.key===key),t=libType(p,o.w||p.w,o.d||p.d,1,uniqueName(p.name));
  state.types.push(t);const it={id:t.id+'i',typeId:t.id,x:0,y:0,r:0,placed:true,pinned:false};state.instances.push(it);putAtAngle(it,x,y,deg);return it;};}"""
WHERE = "k=>{const i=state.instances[k];return [...middleOf(i).map(v=>Math.round(v*1000)/1000),Math.round(angleOf(i)*100)/100]}"
TEXTS = "()=>checkLayout().map(i=>i.text)"


def floor(t, w=20, d=14, cs=0.5):
    p = t.page(width=1366, height=768)
    p.evaluate("([w,d,cs])=>{closeModals();const s=blankState();s.grid=makeRectArea(w,d,cs,0,false);showState(s,true);}", [w, d, cs])
    p.evaluate(MAKE)
    p.evaluate("fitZoom()")
    settle(p)
    return p


def put(p, *things):
    p.evaluate("l=>{l.forEach(a=>mk(...a));refreshAll();}", [list(a) for a in things])
    settle(p)


def metres(p, x, y):
    cs = p.evaluate("state.grid.cellSize")
    return spot(p, x / cs, y / cs)


def pull(p, a, b, alt=False, keep=False):
    p.mouse.move(*a); p.mouse.down()
    if alt: p.keyboard.down("Alt")
    p.mouse.move(*b, steps=6)
    if not keep:
        p.mouse.up()
        if alt: p.keyboard.up("Alt")
        settle(p, 80)


@check
def angles_kept_and_opened_again(t):
    p = floor(t)
    put(p, ["ute", 5, 5, 33], ["bench", 12, 5, 0])
    a = p.evaluate("""()=>{const o=serializeProject(),before=state.instances.map(i=>[i.x,i.y,i.r,i.m]);showState(deserialize(JSON.parse(JSON.stringify(o))),true);
      return [o.needs,o.instances.map(i=>i.m?i.m.a:null),JSON.stringify(before)===JSON.stringify(state.instances.map(i=>[i.x,i.y,i.r,i.m]))];}""")
    t.same(a, [2, [33, None], True], "the angle is saved, says what it needs, and comes back the same")
    t.same(p.evaluate(WHERE, 0), [5, 5, 33], "about the same middle")
    p.evaluate("()=>{const i=state.instances[0];putAtAngle(i,5,5,0);}")
    t.same(p.evaluate("[serializeProject().needs===undefined||serializeProject().needs===1,!!(state.instances[0].m&&state.instances[0].m.a)]"), [True, False], "square again, nothing about angles is left")
    t.same(p.evaluate("[0,44,45,46,90,100,135,136,180,-10,359.5].map(d=>{const q=turnAndTilt(d);return ((q.r*90+q.a)%360+360)%360===((d%360)+360)%360&&Math.abs(q.a)<=45})").count(True), 11, "every angle splits into a quarter turn and a tilt")


@check
def angles_checks_go_by_the_outline(t):
    p = floor(t)
    # two utes side by side at 45 degrees, 0.3 m apart: their squares meet, they do not
    put(p, ["ute", 6, 6, 45], ["ute", 6 + 2.3 * 0.7071, 6 - 2.3 * 0.7071, 45])
    t.same(p.evaluate(TEXTS), [], "nothing is wrong with a row at an angle")
    t.ok(p.evaluate("checkLayout(null,true).length") > 0, "though by whole squares they would meet")
    p.evaluate("()=>{putAtAngle(state.instances[1],6+1.9*.7071,6-1.9*.7071,45);refreshAll();}")
    t.ok(any("overlaps" in x for x in p.evaluate(TEXTS)), "0.1 m into each other is said")
    gap = p.evaluate("()=>{const [a,b]=state.instances;putAtAngle(b,6+3*.7071,6-3*.7071,45);return apartBy(...itemsFor(null,false)).d*state.grid.cellSize}")
    t.ok(abs(gap - 1) < 0.002, f"and the gap between them is measured at the angle: {gap}")


@check
def angles_room_and_zones_turn_too(t):
    p = floor(t, 24, 20)
    put(p, ["servicebay", 7, 7, 30, {"w": 3, "d": 5}])
    front = p.evaluate("()=>{const i=state.instances[0],s=shapeOf(i),q=s.polys.room.map(P=>shiftPoly(P,i.x,i.y)).flat();return Math.max(...q.map(c=>c[1]))*state.grid.cellSize}")
    t.ok(front > 7 + 2.5, f"room to drive in goes out from the bay's front at its angle: {front}")
    p.evaluate("()=>{const [x,y]=turnPoint([7,11],[7,7],30);mk('pallet',x,y,10);refreshAll();}")
    t.ok(any("needs kept clear" in x for x in p.evaluate(TEXTS)), "a pallet in front of it is in the way")
    p.evaluate("()=>{const [x,y]=turnPoint([10.8,7],[7,7],30);putAtAngle(state.instances[1],x,y,30);refreshAll();}")
    t.same(p.evaluate(TEXTS), [], "and one beside it, past the room it needs, is not")


@check
def angles_searches_leave_them_alone(t):
    p = floor(t)
    put(p, ["ute", 5, 5, 20], ["bench", 12, 6, 0], ["bench", 15, 9, 0])
    got = p.evaluate("""()=>{const P=buildP(),i=P.instances[0];return [i.pinned,P.instances[1].pinned,P.types[i.t].turns<P.types[i.t].rots.length,JSON.stringify(foundAt(P.stood,P.ids[0],i.x,i.y,i.r).m)===JSON.stringify(state.instances[0].m)]}""")
    t.same(got, [True, False, True, True], "one at an angle is held where it is, and comes back with its angle")
    p.evaluate("()=>{state.jobs=[{id:'j',name:'Job',color:'#123456',freq:5,steps:state.types.map(t=>t.id)}];refreshAll();startOptimise();}")
    p.wait_for_function("ui.results&&ui.results.list.length&&!ui.worker", timeout=60000)
    t.same(p.evaluate("()=>ui.results.list.map((r,k)=>resultMap(k)[state.instances[0].id].m?.a)")[0], 20, "each better layout has it at its angle")
    was = p.evaluate(WHERE, 0)
    p.evaluate("applyResult(0)")
    settle(p)
    t.same([p.evaluate(WHERE, 0), p.errors], [was, []], "using one leaves it there")


@check
def angles_turn_handle(t):
    p = floor(t)
    put(p, ["ute", 8, 6, 0])
    p.mouse.click(*metres(p, 8, 6)); settle(p)
    knob = lambda: p.evaluate("()=>{const h=turnHandle(state.instances[0]),r=cv.getBoundingClientRect();return [r.left+h.x,r.top+h.y]}")
    k = knob()
    mid = metres(p, 8, 6)
    at = lambda deg: (mid[0] + 150 * __import__("math").cos(deg * 0.0174533), mid[1] + 150 * __import__("math").sin(deg * 0.0174533))
    pull(p, k, at(32))
    t.same(p.evaluate(WHERE, 0), [8, 6, 30], "it turns about its middle, 15 degrees at a time")
    p.evaluate("()=>{undo();ui.selected=state.instances[0].id;selection=new Set([ui.selected]);updateSelTools();render();}"); settle(p)
    t.same(p.evaluate(WHERE, 0), [8, 6, 0], "one Undo puts it back")
    pull(p, knob(), at(33.5), alt=True)
    q = p.evaluate(WHERE, 0)
    t.ok(q[:2] == [8, 6] and abs(q[2] - 33.5) <= 1, f"with Alt it is any angle: {q}")
    pull(p, knob(), at(80), keep=True); p.keyboard.press("Escape"); p.mouse.up(); settle(p)
    t.same(p.evaluate(WHERE, 0), q, "Esc leaves it as it was")
    p.keyboard.press("r"); settle(p)
    t.same(p.evaluate(WHERE, 0), [8, 6, q[2] + 90], "R is still a quarter turn, about its middle")
    p.evaluate("()=>{mk('table',8,9.5,0);refreshAll();ui.selected=state.instances[1].id;selection=new Set([ui.selected]);updateSelTools();render();}"); settle(p)
    h = p.evaluate("()=>{const h=turnHandle(state.instances[1]),r=cv.getBoundingClientRect();return [r.left+h.x,r.top+h.y]}")
    m2 = metres(p, 8, 9.5)
    pull(p, h, (m2[0] + 150 * 0.8387, m2[1] + 150 * 0.5446))   # 33 degrees
    t.same(p.evaluate(WHERE, 1)[2] % 90, q[2] % 90, "and it falls in line with what is near it")
    t.same(p.errors, [], "no errors")


@check
def angles_drag_free_and_back_on_the_grid(t):
    p = floor(t)
    put(p, ["table", 5, 5, 0], ["table", 12, 9, 0])
    a = p.evaluate(WHERE, 0)
    px = p.evaluate("ui.px/state.grid.cellSize")
    s = metres(p, 5, 5)
    pull(p, s, (s[0] + 1.23 * px, s[1] + 0.61 * px), alt=True)
    b = p.evaluate(WHERE, 0)
    t.ok(abs(b[0] - a[0] - 1.23) < 0.04 and abs(b[1] - a[1] - 0.61) < 0.04, f"with Alt it goes exactly where it is let go: {a} {b}")
    s = metres(p, *b[:2])
    pull(p, s, (s[0] + 1 * px, s[1]))
    c = p.evaluate("()=>offSquares(state.instances[0],typeOf(state.instances[0]))")
    t.same([round(abs(v), 4) for v in c], [0, 0], "dragged again without it, it is back on the grid")
    p.click("#btnSnapTo"); settle(p)
    t.same([p.get_attribute("#btnSnapTo", "aria-pressed"), p.is_checked("#snap"), p.evaluate("state.settings.snap")], ["false", False, False], "the switch below the floor turns snapping off")
    b = p.evaluate(WHERE, 0); s = metres(p, *b[:2])
    pull(p, s, (s[0] + 0.37 * px, s[1]))
    t.ok(abs(p.evaluate(WHERE, 0)[0] - b[0] - 0.37) < 0.04, "and then no key is needed")
    p.click("#btnSnapTo")
    # several together keep their arrangement
    p.evaluate("()=>{putAtAngle(state.instances[1],10,5,25);refreshAll();selection=new Set(state.instances.map(i=>i.id));ui.selected=state.instances[0].id;updateSelTools();render();}")
    a, b = p.evaluate(WHERE, 0), p.evaluate(WHERE, 1)
    s = metres(p, *b[:2])
    pull(p, s, (s[0] + 1.4 * px, s[1] + 2.2 * px))
    a2, b2 = p.evaluate(WHERE, 0), p.evaluate(WHERE, 1)
    t.ok(all(abs((b[k] - a[k]) - (b2[k] - a2[k])) < 0.002 for k in (0, 1)) and b2[2] == 25 and a2 != a, f"a group keeps its shape: {a} {b} {a2} {b2}")
    p.evaluate("undo()")
    t.same([p.evaluate(WHERE, 0), p.evaluate(WHERE, 1)], [a, b], "one Undo for all of it")
    t.same(p.errors, [], "no errors")


@check
def angles_put_down_exactly(t):
    """Something new, from the list, with Alt held."""
    p = floor(t)
    b = p.locator("#shelfList .shelfitem:has-text('Table')").first.bounding_box()
    at = metres(p, 7.13, 5.27)
    p.keyboard.down("Alt")
    pull(p, (b["x"] + 20, b["y"] + 15), at)
    p.keyboard.up("Alt")
    q = p.evaluate(WHERE, 0)
    t.ok(abs(q[0] - 7.13) < 0.05 and abs(q[1] - 5.27) < 0.05, f"it lands with its middle where it is let go: {q}")
    p.evaluate("undo()")
    t.same([p.evaluate("state.instances.length"), p.errors], [0, []], "one Undo takes it away")


@check
def angles_line_up_with_each_other(t):
    p = floor(t)
    put(p, ["ute", 6, 6, 40], ["ute", 12, 9, 40])
    # to beside the first, 0.1 m off touching
    to = p.evaluate("turnPoint([6.05,8.1],[6,6],40)")
    pull(p, metres(p, 12, 9), metres(p, *to))
    q = p.evaluate("([x,y])=>turnPoint([x,y],[6,6],-40)", p.evaluate(WHERE, 1)[:2])
    t.ok(abs(q[0] - 6) < 0.01 and abs(q[1] - 8) < 0.01, f"it slides in flush beside the other, ends level: {q}")
    t.same(p.evaluate(TEXTS), [], "touching, not overlapping")


@check
def angles_picking_and_stretching(t):
    p = floor(t)
    put(p, ["ute", 8, 6, 30])
    corner = p.evaluate("()=>{const i=state.instances[0],r=roundOfItem(i);return [r[0]+.4,r[3]-.4]}")   # bare floor within the box round it
    p.mouse.click(*spot(p, *corner)); settle(p)
    t.same(p.evaluate("selection.size"), 0, "the bare corner beside it is not it")
    p.mouse.click(*metres(p, 8, 6)); settle(p)
    t.same(p.evaluate("selection.size"), 1, "it is picked by its body")
    side = lambda: p.evaluate("()=>{const h=handlesOf(state.instances[0]).find(h=>h.hx===-1&&!h.hy),r=cv.getBoundingClientRect();return [r.left+h.x,r.top+h.y]}")
    fixed = "()=>{const i=state.instances[0],b=squareBox(i),m=[(b[0]+b[2])/2,(b[1]+b[3])/2];return turnPoint([b[2],m[1]],m,tiltOf(i))}"
    was, s, px = p.evaluate(fixed), side(), p.evaluate("ui.px")
    pull(p, s, (s[0] - 2 * px * 0.866, s[1] - 2 * px * 0.5))
    now = p.evaluate(fixed)
    t.ok(max(abs(was[k] - now[k]) for k in (0, 1)) < 0.01, f"the other end stays where it was: {was} {now}")
    t.same([p.evaluate("realSize(typeOf(state.instances[0]))")["w"], p.evaluate(WHERE, 0)[2]], [6.5, 30], "it is 1 m longer, at the same angle")
    p.evaluate("openSize()")
    p.fill("#szAngle", "72.5"); p.press("#szAngle", "Enter"); settle(p)
    t.same(p.evaluate(WHERE, 0)[2], 72.5, "the angle can be typed with the size")
    t.same(p.errors, [], "no errors")


@check
def angles_older_copy(t):
    from projects import open_list
    p = floor(t)
    put(p, ["ute", 7.75, 6, 0])
    p.evaluate("flushSave()")
    t.ok(not any("Copy from before anything was at an angle" in b for r in open_list(p) for b in r["buttons"]), "not offered before it is needed")
    p.keyboard.press("Escape")
    p.evaluate("()=>{putAtAngle(state.instances[0],8,6,15);refreshAll();flushSave();putAtAngle(state.instances[0],8,6,50);refreshAll();flushSave();}")
    row = open_list(p)[0]
    t.ok("Copy from before anything was at an angle" in row["buttons"], f"then it is: {row}")
    p.click("[data-a=older]")
    settle(p)
    t.same(p.evaluate("()=>{const e=getEntry(listProjects().find(x=>x.name.endsWith('(before angles)')).id);return [e.data.needs||0,e.data.instances[0].m||null]}"), [0, None], "and it is as it was, square")


@check
def angles_on_the_sheet(t):
    """One thing over the edge and two close together at an angle: the sheet counts the one that is wrong."""
    p = floor(t)
    put(p, ["ute", 6, 6, 45], ["ute", 6 + 2.3 * 0.7071, 6 - 2.3 * 0.7071, 45], ["table", 19.7, 12, 0])
    p.evaluate("()=>{window.said=[];const f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(w,...a){said.push(String(w));return f.call(this,w,...a);};}")
    p.locator("button:visible", has_text="Share").first.click()
    p.wait_for_function("said.some(w=>w.includes('Largest clear area'))")
    line = p.evaluate("said.filter(w=>w.includes('Largest clear area')).pop()")
    t.ok("1 thing does not fit" in line, f"one, not three: {line}")
    t.same(p.errors, [], "no errors")


ROW = "()=>state.instances.filter(i=>i.placed).map(i=>[...middleOf(i).map(v=>Math.round(v*1000)/1000),Math.round(angleOf(i)*100)/100])"
GAPS = "()=>state.instances.slice(1).map((i,k)=>Math.round(measured({id:state.instances[k].id},{id:i.id}).d*state.grid.cellSize*1000)/1000)"


def fill(p, **said):
    for k, v in said.items():
        (p.select_option if k == "Way" else p.fill)("#row" + k, str(v))


@check
def angles_row_made_and_changed(t):
    p = floor(t, 24, 14)
    put(p, ["ute", 4, 6, 0])
    p.evaluate("()=>{ui.selected=state.instances[0].id;selection=new Set([ui.selected]);updateSelTools();render();}")
    p.click(":is(#selTools,#nearBar) [data-a=row]:visible")
    fill(p, N=4, Angle=60, Gap=0.9, Way=0)
    t.ok("m of floor" in p.inner_text("#rowSay"), "it says how much floor that takes")
    p.click("#rowSave")
    row = p.evaluate(ROW)
    t.same([len(row), {r[2] for r in row}, row[0][:2], {r[1] for r in row}], [4, {60}, [4, 6], {6}], "four at 60 degrees, the first where it was")
    t.same(p.evaluate(GAPS), [0.9] * 3, "0.9 m between each")
    t.same(p.evaluate("[new Set(state.instances.map(i=>i.group)).size,!!state.instances[0].group,state.types[0].qty]"), [1, True, 4], "kept together, and counted")
    # changed later: what it is now is read back
    p.click(":is(#selTools,#nearBar) [data-a=row]:visible")
    t.same([p.input_value("#rowN"), p.input_value("#rowAngle"), p.input_value("#rowGap"), p.input_value("#rowWay")], ["4", "60", "0.9", "0"], "as it stands")
    fill(p, Angle=45, Gap=1.2)
    p.keyboard.press("Enter")
    t.same([{r[2] for r in p.evaluate(ROW)}, p.evaluate(GAPS)], [{45}, [1.2] * 3], "all four slanted another way, 1.2 m apart")
    p.click(":is(#selTools,#nearBar) [data-a=row]:visible")
    fill(p, N=40)
    t.same([p.is_disabled("#rowSave"), "longer than the drawing" in p.inner_text("#rowSay")], [True, True], "forty do not go")
    fill(p, N=2)
    t.ok(p.is_disabled("#rowSave"), "and it never takes any away")
    p.keyboard.press("Escape")
    p.evaluate("undo()")
    p.evaluate("undo()")
    t.same([p.evaluate(ROW), p.evaluate("state.types[0].qty"), p.errors], [[[4, 6, 0]], 1, []], "two Undos and there is one again")


@check
def angles_several_turn_as_one(t):
    p = floor(t, 24, 14)
    put(p, ["ute", 7.75, 5, 0], ["ute", 7.75, 8, 0], ["ute", 13.75, 6, 0])
    p.evaluate("()=>{selection=new Set(state.instances.map(i=>i.id));ui.selected=state.instances[0].id;updateSelTools();render();}")
    far = "()=>state.instances.map(a=>state.instances.map(b=>Math.round(Math.hypot(middleOf(a)[0]-middleOf(b)[0],middleOf(a)[1]-middleOf(b)[1])*1000)))"
    was, before = p.evaluate(far), p.evaluate(ROW)
    p.keyboard.press("r")
    t.same([p.evaluate(far), [r[2] for r in p.evaluate(ROW)], p.evaluate("state.instances.length")], [was, [90, 90, 90], 3], "a quarter turn keeps them as they were to each other")
    t.same(p.evaluate(TEXTS), [], "and none in another")
    p.evaluate("undo()")
    t.same(p.evaluate(ROW), before, "one Undo")
    p.evaluate("()=>{selection=new Set(state.instances.map(i=>i.id));ui.selected=state.instances[0].id;updateSelTools();render();}")
    h, c = p.evaluate("()=>{const h=turnHandle(...turnTogether()),r=cv.getBoundingClientRect(),b=roundAll(turnTogether());return [[h.x+r.left,h.y+r.top],[(b[0]+b[2])/2*ui.px+r.left,(b[1]+b[3])/2*ui.px+r.top]];}")
    a = math.radians(30)
    to = (c[0] + (h[0] - c[0]) * math.cos(a) - (h[1] - c[1]) * math.sin(a), c[1] + (h[0] - c[0]) * math.sin(a) + (h[1] - c[1]) * math.cos(a))
    pull(p, h, to)
    got = p.evaluate(far)
    t.same([r[2] for r in p.evaluate(ROW)], [30, 30, 30], "the handle turns them all")
    t.ok(all(abs(x - y) <= 1 for a, b in zip(got, was) for x, y in zip(a, b)), "still as they were to each other")
    t.same(p.errors, [], "no errors")


@check
def angles_typed_distance_and_small_steps(t):
    p = floor(t)
    put(p, ["ute", 6, 6, 30], ["table", 12, 6, 0])
    p.evaluate("()=>{const [a,b]=state.instances;setMode('measure');ui.measure={a:{id:b.id},b:{id:a.id}};updateSelTools();render();}")
    stays = p.evaluate(WHERE, 0)
    p.click("#selTools [data-a=distance]")
    p.fill("#dlgInput", "1.2")
    p.keyboard.press("Enter")
    p.wait_for_function("()=>{const [a,b]=state.instances;return Math.abs(measured({id:a.id},{id:b.id}).d*state.grid.cellSize-1.2)<1e-3}")
    t.same(p.evaluate(WHERE, 0), stays, "the one measured to stays")
    t.ok("1.2 m apart" in p.inner_text("#mSay"), "and the bar says so: " + p.inner_text("#mSay"))
    t.ok(p.evaluate("()=>{const r=e=>e.getBoundingClientRect().right,all=[...document.querySelectorAll('#selTools .b')];return Math.max(...all.map(r))<=r(document.getElementById('toolbar'))+1;}"), "every button of the bar is in view")
    # arrow keys: a square, or 5 cm with Snap off
    p.evaluate("()=>{setMode('arrange');const i=state.instances[0];ui.selected=i.id;selection=new Set([i.id]);setSnap(false);refreshAll();}")
    p.keyboard.press("ArrowRight")
    p.keyboard.press("ArrowRight")
    p.keyboard.press("Shift+ArrowDown")
    t.same(p.evaluate(WHERE, 0), [6.1, 6.5, 30], "5 cm a press, half a metre with Shift")
    t.ok("30°" in p.inner_text("#selTools .size"), "the bar gives the angle")
    p.evaluate("undo()")
    t.same([p.evaluate(WHERE, 0), p.errors], [[6, 6, 30], []], "presses close together are one Undo")


@check
def angles_none_no_change(t):
    """A plan with nothing at an angle: nothing about them is saved, and it draws as it did."""
    p = t.page()
    p.evaluate("loadState(exampleSite(),{fit:true})")
    settle(p)
    t.same(p.evaluate("[serializeProject().needs===undefined,JSON.stringify(serializeProject()).includes('\"m\":')]"), [True, False], "nothing is added")
