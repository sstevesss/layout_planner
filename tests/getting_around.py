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
    w = p.evaluate("(w=>{lookTo(300+w.clientWidth/2,200+w.clientHeight/2);const r=w.getBoundingClientRect();return [r.left+r.width*.7,r.top+r.height*.3]})($('#canvasWrap'))")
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
    p.evaluate("()=>{ui.px=20;sizeCanvas();(w=>lookTo(200+w.clientWidth/2,150+w.clientHeight/2))($('#canvasWrap'));}")
    mid = p.evaluate("(w=>{const r=w.getBoundingClientRect();return [r.left+w.clientWidth/2,r.top+w.clientHeight/2]})($('#canvasWrap'))")
    was = p.evaluate(UNDER, mid)
    p.click("#zoomIn")
    now = p.evaluate(UNDER, mid)
    t.ok(max(abs(a - b) for a, b in zip(was, now)) < .15, "the buttons keep the middle of the view")
    t.same(p.errors, [], "no errors")


@check
def getting_around_middle_button(t):
    p = floor(t, "60,40")
    p.evaluate("()=>{ui.px=24;sizeCanvas();(w=>lookTo(0+w.clientWidth/2,0+w.clientHeight/2))($('#canvasWrap'));}")
    x, y = p.evaluate(AT, [12, 11])   # on a bench
    kept = p.evaluate("JSON.stringify(serializeProject().instances)")
    for mode in ("arrange", "paint", "measure", "traffic"):
        p.evaluate("m=>setMode(m)", mode)
        p.wait_for_timeout(100)   # the bar for measuring is taller, and the view follows a frame later
        p.evaluate("()=>{(w=>lookTo(100+w.clientWidth/2,100+w.clientHeight/2))($('#canvasWrap'));}")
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
    p.evaluate("()=>{(w=>lookTo(0+w.clientWidth/2,0+w.clientHeight/2))($('#canvasWrap'));}")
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


@check
def getting_around_pan_when_all_is_in_view(t):
    """The owner: zoomed out far enough to see it all, the floor should still move when it is pulled"""
    p = t.page()
    p.evaluate("async k=>{closeModals();await loadExample(k);}", "workshop")
    spot = "()=>{const r=cv.getBoundingClientRect(),v=document.querySelector('#canvasWrap').getBoundingClientRect();return [Math.round(r.left+r.width/2-v.left-v.width/2),Math.round(r.top+r.height/2-v.top-v.height/2)]}"
    p.evaluate("()=>{goStep(3);fitZoom();}")
    near = lambda a, b: abs(a[0] - b[0]) <= 2 and abs(a[1] - b[1]) <= 2
    t.ok(near(p.evaluate(spot), [0, 0]), "it starts in the middle")
    box = p.locator("#canvasWrap").bounding_box()
    mid = (box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    for zoomed in (False, True):
        if zoomed:
            p.evaluate("()=>{ui.px=4;sizeCanvas();lookTo(state.grid.cols*2,state.grid.rows*2);}")
        for dx, dy in ((180, 90), (-180, -90)):
            was = p.evaluate(spot)
            p.mouse.move(*mid)
            p.mouse.down(button="middle")
            p.mouse.move(mid[0] + dx, mid[1] + dy, steps=6)
            p.mouse.up(button="middle")
            t.ok(near(p.evaluate(spot), [was[0] + dx, was[1] + dy]), f"it follows the pointer by {dx}, {dy}{' when far out' if zoomed else ''}")
    # never lost: however far it is pulled some of it is in view, and Fit brings it back
    p.evaluate("fitZoom()")
    for _ in range(5):
        p.mouse.move(*mid)
        p.mouse.down(button="middle")
        p.mouse.move(mid[0] + 400, mid[1] + 200, steps=4)
        p.mouse.up(button="middle")
    t.ok(p.evaluate("()=>{const r=cv.getBoundingClientRect(),v=document.querySelector('#canvasWrap').getBoundingClientRect();return r.left<v.right-60&&r.top<v.bottom-40}"), "some of the floor stays in view")
    p.evaluate("fitZoom()")
    t.ok(near(p.evaluate(spot), [0, 0]), "Fit brings it back to the middle")
    # the window changing size keeps the same spot in the middle
    p.set_viewport_size({"width": 1100, "height": 640})
    p.wait_for_timeout(200)
    t.ok(near(p.evaluate(spot), [0, 0]), "and it stays there when the window changes")
    t.same(p.errors, [], "no errors")


@check
def getting_shown_a_spot(t):
    """Being shown a problem or a thing brings it into view, and leaves the floor still when it can be seen already"""
    p = t.page()
    p.evaluate("()=>{const s=blankState();s.grid=makeRectArea(60,40,0.5,1,true);showState(s,true);goStep(3);fitZoom();}")
    where = "([x,y])=>{const v=$('#canvasWrap').getBoundingClientRect(),r=cv.getBoundingClientRect();return [r.left+(x+.5)*ui.px-v.left,r.top+(y+.5)*ui.px-v.top,v.width,v.height]}"
    was = p.evaluate(where, [0, 0])
    p.evaluate("()=>pointAt([[30,20]])")
    t.same(p.evaluate(where, [0, 0]), was, "in view already: nothing moves")
    p.evaluate("()=>{zoomAt(40);lookTo(0,0);}")
    for c in ([100, 60], [5, 70], [110, 4]):
        p.evaluate("c=>pointAt([c])", c)
        x, y, w, h = p.evaluate(where, c)
        t.ok(abs(x - w / 2) < 12 and abs(y - h / 2) < 12, f"{c} is brought to the middle: {x:.0f},{y:.0f} of {w:.0f},{h:.0f}")
