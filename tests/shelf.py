"""The list beside the floor: drag a thing onto the floor and it is there.

    python tests/check.py shelf
"""
from dragging import AT
from tryouts import FLOOR

CHECKS = []
HAVE = "state.instances.map(i=>[typeOf(i).name,i.placed])"
KINDS = "state.types.map(t=>[t.name,t.qty])"


def check(fn):
    CHECKS.append(fn)
    return fn


def empty(t, size="30,20", **how):
    p = t.page(**how)
    p.evaluate(FLOOR % size)
    p.evaluate("()=>{goStep(2);refreshAll();closeSide();}")   # a panel takes the place of the list
    p.wait_for_timeout(150)
    return p


def tile(p, key):
    b = p.locator(f"#shelfList .shelfitem[data-k={key}]")
    b.scroll_into_view_if_needed()
    q = b.bounding_box()
    return [q["x"] + q["width"] / 2, q["y"] + q["height"] / 2]


def drag(p, key, to, drop=True):
    a, b = tile(p, key), p.evaluate(AT, to)
    p.mouse.move(*a)
    p.mouse.down()
    p.mouse.move(a[0] + 12, a[1] + 4, steps=2)
    p.mouse.move(*b, steps=8)
    if drop:
        p.mouse.up()


@check
def shelf_drag_lands_there(t):
    p = empty(t)
    t.ok("Drag something from the list" in p.inner_text("#selTools"), "an empty floor says what to do")
    for k in range(3):
        drag(p, "servicebay", [12 + k * 14, 16])
    t.same(p.evaluate(HAVE), [["Service bay", True]] * 3, "three bays, dragged one by one")
    t.same(p.evaluate(KINDS), [["Service bay", 3]], "are one kind of three")
    got = p.evaluate("state.instances.map(i=>{const r=getRots(typeOf(i))[i.r];return [i.x+r.w/2,i.y+r.h/2]})")
    t.ok(all(abs(x - 12 - k * 14) <= 1 and abs(y - 16) <= 1 for k, (x, y) in enumerate(got)), f"each where it was let go: {got}")
    t.same(p.evaluate("ui.selected===state.instances[2].id"), True, "the last one is selected, ready to turn or resize")
    p.keyboard.press("Control+z")
    t.same(p.evaluate(KINDS), [["Service bay", 2]], "one undo takes one away")
    p.keyboard.press("Control+y")
    t.same(p.evaluate(HAVE), [["Service bay", True]] * 3, "and redo brings it back")
    t.same(p.errors, [], "no errors")


@check
def shelf_let_go_elsewhere(t):
    p = empty(t)
    now = "[undoStack.length,JSON.stringify(serializeProject().instances),JSON.stringify(serializeProject().types)]"
    was = p.evaluate(now)
    a = tile(p, "bench")
    p.mouse.move(*a)
    p.mouse.down()
    p.mouse.move(a[0] + 40, a[1] + 5, steps=4)
    p.mouse.move(120, 300, steps=5)
    t.ok(p.is_visible("#shelfChip"), "it is under the pointer all the way")
    p.mouse.up()
    t.same([p.evaluate(now), p.is_visible("#shelfChip")], [was, False], "let go off the floor, nothing has happened")
    drag(p, "bench", [20, 20], drop=False)
    t.ok(p.evaluate("ui.placing.hasPos") and not p.is_visible("#shelfChip"), "over the floor it is drawn on it, to scale")
    t.ok("Let go to put it here" in p.inner_text("#selTools"), "the bar says to let go")
    p.mouse.move(*p.evaluate(AT, [20, 4]), steps=4)
    p.mouse.move(*p.evaluate(AT, [20, .5]), steps=2)   # off the floor: partly in the wall would sit flush
    p.wait_for_timeout(250)
    t.ok(not p.evaluate("ui.placing.ok") and "Let go" not in p.inner_text("#selTools"), f"where it can't go the bar says why: {p.inner_text('#selTools')}")
    p.keyboard.press("Escape")
    p.mouse.up()
    t.same(p.evaluate(now), was, "Esc puts it back")
    p.click("#shelfList .shelfitem[data-k=bench]")
    p.evaluate("()=>{setMode('paint');refreshAll();}")
    p.evaluate("()=>{setMode('arrange');stopPlacing();}")
    t.same(p.evaluate(now), was, "doing something else puts it back too")
    t.same(p.errors, [], "no errors")


@check
def shelf_doors_click_and_keys(t):
    p = empty(t)
    wall = p.evaluate("(()=>{for(let y=0;y<state.grid.rows;y++)if(state.grid.cells[y*state.grid.cols+20]===2)return y})()")
    drag(p, "roller", [20, wall + .5])
    t.same(p.evaluate("state.instances.map(i=>[typeOf(i).name,i.placed,i.y])"), [["Roller door", True, wall]], "a door dropped on a wall is in it")
    drag(p, "window", [30, wall + 40 / p.evaluate("ui.px")])
    t.same(p.evaluate("state.instances.filter(i=>typeOf(i).name==='Window').map(i=>[i.placed,i.y])"), [[True, wall]], "a little short of the wall it still catches")
    p.keyboard.press("Control+z")
    drag(p, "roller", [30, 24])
    t.same(p.evaluate("[!!ui.placing,state.instances.filter(i=>i.placed).length]"), [True, 1], "let go in the open it stays in hand")
    p.mouse.click(*p.evaluate(AT, [36, wall + .5]))
    t.same(p.evaluate("[!!ui.placing,!!carried,state.instances.filter(i=>i.placed).length]"), [False, False, 2], "and the next click on a wall puts it in")
    p.click("#shelfList .shelfitem[data-k=table]")
    p.mouse.move(*p.evaluate(AT, [20, 20]))
    p.mouse.click(*p.evaluate(AT, [20, 20]))
    t.same(p.evaluate("state.instances.filter(i=>typeOf(i).name==='Table').map(i=>i.placed)"), [True], "click, then click the floor, does the same")
    p.focus("#shelfFind")
    p.keyboard.type("pack")
    t.same(p.evaluate("$$('#shelfList .shelfitem:not(.hidden)').map(b=>b.dataset.k)"), ["packbench"], "typing finds it")
    p.keyboard.press("Enter")
    p.keyboard.press("Enter")
    t.same(p.evaluate("state.instances.filter(i=>i.placed&&typeOf(i).name==='Packing bench').length"), 1, "and with the keyboard alone it goes on the floor")
    x = p.evaluate("instById(ui.selected).x")
    p.keyboard.press("ArrowRight")
    t.same(p.evaluate("instById(ui.selected).x"), x + 1, "where the arrow keys move it")
    p.fill("#shelfFind", "chair lift xyz")
    t.ok(p.is_visible("#shelfNone"), "and it says when there is no such thing")
    t.same(p.errors, [], "no errors")


@check
def shelf_by_touch(t):
    p = empty(t, width=390, height=844, has_touch=True, is_mobile=True)
    p.tap("#strip [data-tool3=things]")
    p.wait_for_timeout(300)
    a, b = tile(p, "bench"), p.evaluate(AT, [16, 16])
    cdp = p.context.new_cdp_session(p)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": a[0], "y": a[1]}]})
    for k in range(1, 9):
        cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": a[0] + (b[0] - a[0]) * k / 8, "y": a[1] + (b[1] - a[1]) * k / 8}]})
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    p.wait_for_timeout(100)
    t.same(p.evaluate(HAVE), [["Workbench", True]], "dragged down onto the floor with a finger")
    x = p.evaluate("$('#shelfList').scrollLeft")
    a = tile(p, "table")
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": a[0], "y": a[1]}]})
    for k in range(1, 9):
        cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": a[0] - 12 * k, "y": a[1]}]})
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    p.wait_for_timeout(300)
    t.same([p.evaluate(HAVE), p.evaluate("!!carried||!!ui.placing")], [[["Workbench", True]], False], "sliding along the list adds nothing")
    t.ok(p.evaluate("$('#shelfList').scrollLeft") > x, "it moves the list")
    t.same(p.errors, [], "no errors")


@check
def shelf_in_sight(t):
    p = empty(t)
    for n in range(1, 7):
        p.evaluate("n=>{goStep(n);if(dlgOpen())dlgDone(false);}", n)
        t.ok(p.is_visible("#shelf"), f"in sight at step {n}")
    p.evaluate("goTraffic(2)")
    t.ok(not p.is_visible("#shelf"), "traffic has its own tools")
    p.evaluate("()=>{setMode('arrange');goStep(2);}")
    p.set_viewport_size({"width": 390, "height": 800})
    p.wait_for_timeout(200)
    t.ok(p.is_visible("#shelf") and p.evaluate("document.documentElement.scrollWidth<=innerWidth"), "and on a phone, without scrolling the page sideways")
    t.same(p.errors, [], "no errors")
