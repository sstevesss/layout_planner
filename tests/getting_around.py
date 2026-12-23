"""The mouse wheel zooms towards the pointer, and holding the middle button moves the view.

    python tests/check.py getting_around
"""
from dragging import AT, SPOTS, floor

CHECKS = []
UNDER = "([x,y])=>{const r=cv.getBoundingClientRect();return [(x-r.left)/ui.px,(y-r.top)/ui.px]}"
VIEW = "(w=>[w.scrollLeft,w.scrollTop])($('#canvasWrap'))"


def check(fn):
    CHECKS.append(fn)
    return fn


def turn(p, by):
    p.mouse.wheel(0, by)
    p.wait_for_timeout(120)


@check
def getting_around_wheel(t):
    p = floor(t, "60,40")
    spot = p.evaluate(AT, [60, 40])
    p.mouse.move(*spot)
    p.evaluate("()=>{ui.px=14;sizeCanvas();}")
    w = p.evaluate("(w=>{w.scrollLeft=300;w.scrollTop=200;const r=w.getBoundingClientRect();return [r.left+r.width*.7,r.top+r.height*.3]})($('#canvasWrap'))")
    p.mouse.move(*w)
    was, px = p.evaluate(UNDER, w), p.evaluate("ui.px")
    for k in range(4):
        turn(p, -100)
    now = p.evaluate(UNDER, w)
    t.ok(p.evaluate("ui.px") > px * 1.5, f"four clicks of the wheel come closer: {px} to {p.evaluate('ui.px')}")
    t.ok(max(abs(a - b) for a, b in zip(was, now)) < .15, f"and what is under the pointer stays there: {was} {now}")
    seen = []
    for k in range(30):
        turn(p, 100)
        seen.append(p.evaluate("ui.px"))
    t.same([seen[-1], all(b < a or a == 2 for a, b in zip(seen, seen[1:]))], [2, True], "every click back goes further out, down to the least")
    turn(p, -100)
    t.ok(p.evaluate("ui.px") > 2, "and it can come back from there")
    for k in range(12):
        p.mouse.wheel(0, -4)
        p.wait_for_timeout(16)
    p.wait_for_timeout(100)
    p.evaluate("()=>{ui.px=20;sizeCanvas();}")
    p.wait_for_timeout(350)
    for k in range(12):
        p.mouse.wheel(0, -8)
        p.wait_for_timeout(16)
    p.wait_for_timeout(100)
    t.ok(21 <= p.evaluate("ui.px") <= 25, f"a touchpad's small turns add up: {p.evaluate('ui.px')}")
    for k in range(30):
        p.mouse.wheel(0, -300)
        p.wait_for_timeout(20)
    p.wait_for_timeout(300)
    t.same(p.evaluate("[stretching===null,cv.width===Math.round(state.grid.cols*ui.px*devicePixelRatio)]"), [True, True], "and drawn sharp once the wheel rests")
    t.same(p.evaluate("ui.px<=mostPx()&&cv.width<=16000&&cv.width*cv.height<=65e6"), True, "never larger than a browser can draw")
    p.click("#zoomFit")
    p.evaluate("()=>{ui.px=20;sizeCanvas();$('#canvasWrap').scrollLeft=200;$('#canvasWrap').scrollTop=150;}")
    mid = p.evaluate("(w=>{const r=w.getBoundingClientRect();return [r.left+w.clientWidth/2,r.top+w.clientHeight/2]})($('#canvasWrap'))")
    was = p.evaluate(UNDER, mid)
    p.click("#zoomIn")
    now = p.evaluate(UNDER, mid)
    t.ok(max(abs(a - b) for a, b in zip(was, now)) < .15, "the buttons keep the middle of the view")
    t.same(p.errors, [], "no errors")


@check
def getting_around_middle_button(t):
    p = floor(t, "60,40")
    p.evaluate("()=>{ui.px=24;sizeCanvas();$('#canvasWrap').scrollLeft=0;$('#canvasWrap').scrollTop=0;}")
    x, y = p.evaluate(AT, [12, 11])   # on a bench
    kept = p.evaluate("JSON.stringify(serializeProject().instances)")
    for mode in ("arrange", "paint", "measure", "traffic"):
        p.evaluate("m=>{setMode(m);$('#canvasWrap').scrollLeft=100;$('#canvasWrap').scrollTop=100;}", mode)
        a = p.evaluate(VIEW)
        p.mouse.move(x, y)
        p.mouse.down(button="middle")
        p.mouse.move(x - 80, y - 60, steps=5)
        t.same(p.evaluate("[$('#canvasWrap').classList.contains('panning'),!!ui.drag,!!ui.painting]"), [True, False, False], f"{mode}: the floor is held, nothing else")
        p.mouse.up(button="middle")
        b = p.evaluate(VIEW)
        t.same([b[0] - a[0], b[1] - a[1]], [80, 60], f"{mode}: it moves with the pointer")
        p.mouse.move(x, y)
        t.same(p.evaluate(VIEW), b, f"{mode}: and stops when let go")
    p.evaluate("setMode('arrange')")
    t.same(p.evaluate("JSON.stringify(serializeProject().instances)"), kept, "nothing in the project has changed")
    # half way through a drag, zooming keeps hold of the object
    p.evaluate("()=>{$('#canvasWrap').scrollLeft=0;$('#canvasWrap').scrollTop=0;}")
    a = p.evaluate(AT, [12, 11])
    p.mouse.move(*a)
    p.mouse.down()
    p.mouse.move(a[0] + 100, a[1] + 50, steps=4)
    turn(p, 100)
    p.mouse.move(a[0] + 101, a[1] + 50)
    under = p.evaluate(UNDER, [a[0] + 101, a[1] + 50])
    p.mouse.up()
    got = p.evaluate(SPOTS)[0]
    t.ok(abs(got[0] + 2 - under[0]) <= 1 and abs(got[1] + 1 - under[1]) <= 1, f"zooming while dragging keeps hold: {got} under {under}")
    t.same(p.errors, [], "no errors")
