"""Moving things by hand: they follow the pointer and land where they are dropped.

    python tests/check.py dragging
"""
from tryouts import FLOOR

CHECKS = []
AT = "([x,y])=>{const r=cv.getBoundingClientRect();return [r.left+x*ui.px,r.top+y*ui.px]}"
SPOTS = "state.instances.map(i=>[i.x,i.y])"


def check(fn):
    CHECKS.append(fn)
    return fn


def floor(t, size="30,20"):
    """Two benches on an empty floor. The first is 4 × 2 squares at 10,10."""
    p = t.page()
    p.evaluate(FLOOR % size)
    p.evaluate("""()=>{add('bench',2,1,2,'wb');state.instances.forEach((i,k)=>Object.assign(i,{x:10+k*14,y:10+k*4,r:0,placed:true}));refreshAll();goStep(3);if(dlgOpen())dlgDone(false);}""")
    p.wait_for_timeout(200)
    return p


def hold(p, at, by, steps=6):
    """Press at a place in squares and move by so many squares, still holding."""
    a, b = p.evaluate(AT, at), p.evaluate(AT, [at[0] + by[0], at[1] + by[1]])
    p.mouse.move(*a)
    p.mouse.down()
    p.mouse.move(*b, steps=steps)


@check
def dragging_lands_where_dropped(t):
    p = floor(t)
    for by, lands in (((0.3, 0), (0, 0)), ((0.7, 0), (1, 0)), ((-1, 0), (-1, 0)), ((0, 1), (0, 1)), ((0, -1), (0, -1)), ((1, 1), (1, 1)), ((3, 2), (3, 2)), ((12, 3), (12, 3)), ((-15, -5), (-15, -5))):
        x, y = p.evaluate(SPOTS)[0]
        hold(p, [x + 1.4, y + 1.2], by)
        p.mouse.up()
        now = p.evaluate(SPOTS)[0]
        t.same([now[0] - x, now[1] - y], list(lands), f"dragged {by} squares")
    t.same(p.inner_text("#toast").startswith("Not moved"), False, "and nothing is refused")
    x, y = p.evaluate(AT, [p.evaluate(SPOTS)[0][0] + 1, p.evaluate(SPOTS)[0][1] + 1])
    was = p.evaluate("[undoStack.length,JSON.stringify(state.instances)]") if p.evaluate("typeof undoStack!=='undefined'") else None
    p.mouse.move(x, y)
    p.mouse.down()
    p.mouse.move(x + 2, y + 1)
    p.mouse.up()
    if was:
        t.same(p.evaluate("[undoStack.length,JSON.stringify(state.instances)]"), was, "an unsteady click moves nothing")
    t.same(p.errors, [], "no errors")


@check
def dragging_follows_the_pointer(t):
    p = floor(t)
    hold(p, [11, 11], (2.4, 1.3))
    got = p.evaluate("[ui.drag.atX,ui.drag.atY,ui.drag.x,ui.drag.y]")
    t.ok(abs(got[0] - 12.4) < .1 and abs(got[1] - 11.3) < .1, f"it is drawn under the pointer: {got}")
    t.same(got[2:], [12, 11], "and says which squares it will land on")
    p.keyboard.press("Escape")
    p.mouse.up()
    t.same(p.evaluate(SPOTS)[0], [10, 10], "Esc puts it back")
    hold(p, [11, 11], (-40, 0))
    t.ok(p.evaluate("ui.drag.atX") >= 0, "it stops at the edge of the drawing")
    p.mouse.up()
    p.keyboard.press("Control+z")
    t.same(p.evaluate(SPOTS)[0], [10, 10], "one undo brings it back")
    t.same(p.errors, [], "no errors")


@check
def dragging_several_together(t):
    p = floor(t)
    p.evaluate("()=>{selection=new Set(state.instances.map(i=>i.id));ui.selected=state.instances[0].id;render();}")
    hold(p, [11, 11], (2, 1))
    t.same(p.evaluate("[dragged(ui.drag).length,itemsFor(null,true).length]"), [2, 0], "both are drawn moving, neither is left behind")
    p.mouse.up()
    t.same(p.evaluate(SPOTS), [[12, 11], [26, 15]], "and both land")
    # side by side, moved one square along: each lands where the other was, which is no clash
    p.evaluate("()=>{state.settings.strictDrops=true;Object.assign(state.instances[1],{x:16,y:11});refreshAll();}")
    hold(p, [13, 12], (4, 0))
    t.ok(p.evaluate("ui.drag.ok"), "things moved together are not in each other's way")
    p.mouse.up()
    t.same(p.evaluate(SPOTS), [[16, 11], [20, 11]], "also when only drops that fit are allowed")
    t.same(p.errors, [], "no errors")


@check
def dragging_doors_and_far_out(t):
    p = floor(t)
    p.evaluate("()=>{const t=libType(LIBRARY.find(l=>l.key==='roller'||l.name==='Roller door'),4,.5,1,'Way in');state.types.push(t);syncInstances(t);refreshAll();placeInWall(t.id);}")
    wall = p.evaluate("(()=>{for(let y=0;y<state.grid.rows;y++)if(state.grid.cells[y*state.grid.cols+20]===2)return y})()")
    p.mouse.click(*p.evaluate(AT, [20, wall + .5]))
    x, y = p.evaluate("(i=>[i.x,i.y])(state.instances[2])")
    hold(p, [x + 4, y + .5], (6, 1))
    p.mouse.up()
    now = p.evaluate("(i=>[i.x,i.y,i.placed])(state.instances[2])")
    t.ok(now[1] == y and 5 <= now[0] - x <= 7, f"a door slides along its wall: {[x, y]} to {now}")
    # far out, where a square is a few pixels, edges still catch, but one never goes back to where it was
    p.evaluate("()=>{ui.px=4;sizeCanvas();Object.assign(state.instances[1],{x:10,y:20});refreshAll();}")
    for by in ((1, 0), (0, 1), (-1, 0)):
        a = p.evaluate(SPOTS)[0]
        hold(p, [a[0] + 2, a[1] + 1], by)
        p.mouse.up()
        t.ok(p.evaluate(SPOTS)[0] != a, f"moved by {by} at 4 pixels a square")
    t.same(p.errors, [], "no errors")
