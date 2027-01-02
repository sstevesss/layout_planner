"""Copy and paste, a box round several, Backspace and the right-click menu.

    python tests/check.py copying
"""
from dragging import AT
from shelf import drag, empty

CHECKS = []
AT_ALL = "state.instances.filter(i=>i.placed).map(i=>[typeOf(i).name.replace(/ \\d+$/,''),i.x,i.y])"
BAD = "errorsOf(checkLayout()).length"
SEL = "[...selection].map(id=>typeOf(instById(id)).name).sort()"


def check(fn):
    CHECKS.append(fn)
    return fn


def to(p, x, y):
    p.mouse.move(*p.evaluate(AT, [x, y]))


def click(p, x, y, **how):
    p.mouse.click(*p.evaluate(AT, [x, y]), **how)


def box(p, a, b, drop=True):
    to(p, *a)
    p.mouse.down()
    p.mouse.move(*p.evaluate(AT, b), steps=6)
    if drop:
        p.mouse.up()


def menu(p, word):
    p.locator("#ctxMenu button", has_text=word).first.click()


@check
def copying_beside_and_in_step(t):
    p = empty(t, "40,24")
    drag(p, "servicebay", [12, 16])
    p.click("#nearBar [data-a=duplicate]")
    a, b = p.evaluate(AT_ALL)
    t.ok(b[1] >= a[1] + 10 and b[2] == a[2], f"Copy puts another beside it, in line: {a} {b}")
    t.same(p.evaluate(BAD), 0, "where it fits")
    # move the copy, and the next one keeps that spacing
    to(p, b[1] + 5, b[2] + 10)
    p.mouse.down()
    p.mouse.move(*p.evaluate(AT, [b[1] + 8, b[2] + 10]), steps=5)
    p.mouse.up()
    b = p.evaluate(AT_ALL)[1]
    p.keyboard.press("Control+d")
    c = p.evaluate(AT_ALL)[2]
    t.same([c[1] - b[1], c[2] - b[2]], [b[1] - a[1], b[2] - a[2]], "the next copy keeps the spacing you gave the last")
    t.same(p.evaluate("state.types.map(t=>t.qty)"), [3], "all one kind")
    p.keyboard.press("Control+z")
    t.same(len(p.evaluate(AT_ALL)), 2, "one undo, one copy")
    t.same(p.errors, [], "no errors")


@check
def copying_paste(t):
    p = empty(t, "40,24")
    n = p.evaluate("undoStack.length")
    p.keyboard.press("Control+v")
    t.same(p.evaluate("undoStack.length"), n, "nothing copied, nothing happens")
    drag(p, "bench", [12, 12])
    p.keyboard.press("Control+c")
    to(p, 40, 30)
    p.keyboard.press("Control+v")
    got = p.evaluate(AT_ALL)[1]
    t.ok(abs(got[1] + 2 - 40) <= 1 and abs(got[2] + 1 - 30) <= 1, f"pasted where the mouse is: {got}")
    p.keyboard.press("Control+v")
    t.same([len(p.evaluate(AT_ALL)), p.evaluate(BAD)], [3, 0], "again without moving: beside the last, not on top of it")
    p.keyboard.press("Backspace")
    t.same(len(p.evaluate(AT_ALL)), 2, "Backspace deletes")
    n = p.evaluate("undoStack.length")
    p.focus("#shelfFind")
    p.keyboard.type("ab")
    p.keyboard.press("Backspace")
    p.keyboard.press("Control+v")
    t.same([len(p.evaluate(AT_ALL)), p.evaluate("undoStack.length")], [2, n], "in a box for typing the keys are for typing")
    p.fill("#shelfFind", "")
    click(p, 12.5, 12.5)
    p.keyboard.press("Control+x")
    t.same(len(p.evaluate(AT_ALL)), 1, "Ctrl+X takes it off")
    p.mouse.move(5, 5)
    p.keyboard.press("Control+v")
    t.same(p.evaluate("state.instances.filter(i=>i.placed&&i.y<16).length"), 1, "and Ctrl+V with the mouse elsewhere puts it back where it was")
    p.evaluate("setMode('traffic')")
    p.keyboard.press("Control+v")
    t.same(len(p.evaluate(AT_ALL)), 2, "nothing is pasted in the traffic plan")
    t.same(p.errors, [], "no errors")


@check
def copying_to_another_drawing(t):
    p = empty(t, "40,24")
    drag(p, "bench", [12, 12])
    drag(p, "table", [20, 12])
    p.keyboard.press("Control+a")
    p.keyboard.press("Control+c")
    p.evaluate("()=>{state.types=[];state.instances=[];refreshAll();}")
    p.mouse.move(5, 5)
    p.keyboard.press("Control+v")
    t.same(sorted(x[0] for x in p.evaluate(AT_ALL)), ["Table", "Workbench"], "both arrive with their kinds, where there were none")
    t.same(p.evaluate("state.types.map(t=>t.qty)"), [1, 1], "one of each")
    p.evaluate("()=>{state.grid.cellSize=1;refreshAll();}")
    p.keyboard.press("Control+v")
    t.same(len(p.evaluate(AT_ALL)), 2, "but not onto squares of another size, where it would change size")
    t.same(p.errors, [], "no errors")


@check
def copying_box_round_several(t):
    p = empty(t, "40,24")
    for at in ([12, 14], [22, 14], [50, 34]):
        drag(p, "bench", at)
    wall = p.evaluate("(()=>{for(let y=0;y<state.grid.rows;y++)if(state.grid.cells[y*state.grid.cols+20]===2)return y})()")
    drag(p, "roller", [16, wall + .5])
    p.keyboard.press("Escape")
    n = p.evaluate("undoStack.length")
    box(p, [7, 8], [30, 20], drop=False)
    t.same(p.evaluate(SEL), ["Workbench", "Workbench"], "chosen as the box grows")
    p.mouse.up()
    t.same([p.evaluate(SEL), p.evaluate("ui.band"), p.evaluate("undoStack.length")], [["Workbench", "Workbench"], None, n], "and still when it is let go, with nothing changed")
    p.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")   # the bar is drawn with the next frame
    t.ok("2 things" in p.inner_text("#nearBar"), "the bar offers what can be done with both")
    p.keyboard.down("Shift")
    box(p, [45, 28], [56, 40])
    p.keyboard.up("Shift")
    t.same(len(p.evaluate(SEL)), 3, "Shift adds to them")
    box(p, [45, 28], [56, 40], drop=False)
    p.keyboard.press("Escape")
    p.mouse.up()
    t.same([p.evaluate("ui.band"), len(p.evaluate(SEL))], [None, 0], "Esc drops the box")
    # from outside the walls, over the door as well: the things, not the door
    box(p, [2, 1], [30, 20])
    t.same(p.evaluate(SEL), ["Workbench", "Workbench"], "a door is left where it is")
    was = p.evaluate(AT_ALL)
    p.keyboard.press("Control+d")
    t.same([len(p.evaluate(AT_ALL)), p.evaluate(BAD)], [6, 0], "both are copied together, where both fit")
    now = p.evaluate(AT_ALL)[-2:]
    t.same([now[1][1] - now[0][1], now[1][2] - now[0][2]], [was[1][1] - was[0][1], was[1][2] - was[0][2]], "keeping their arrangement")
    click(p, 60, 24)
    t.same(p.evaluate(SEL), [], "a click on empty floor chooses nothing")
    t.same(p.errors, [], "no errors")


@check
def copying_right_click(t):
    p = empty(t, "40,24")
    drag(p, "bench", [12, 12])
    p.keyboard.press("Escape")
    click(p, 12.5, 12.5, button="right")
    t.ok(p.is_visible("#ctxMenu") and p.evaluate(SEL) == ["Workbench"], "right-click chooses it and opens the menu")
    words = p.inner_text("#ctxMenu")
    t.ok(all(w in words for w in ("Copy", "Paste here", "Turn", "Pin", "Put aside", "Remove")), f"what can be done: {words!r}")
    t.ok(p.locator("#ctxMenu [data-m=paste]").is_disabled(), "nothing to paste yet")
    menu(p, "Copy")
    t.ok(not p.is_visible("#ctxMenu"), "choosing closes it")
    click(p, 60, 36, button="right")
    t.same(p.evaluate(SEL), [], "on empty floor nothing is chosen")
    menu(p, "Paste here")
    got = p.evaluate(AT_ALL)[1]
    t.ok(abs(got[1] + 2 - 60) <= 1 and abs(got[2] + 1 - 36) <= 1, f"pasted where the menu was opened: {got}")
    # keys, and staying on the screen
    r = p.evaluate(AT, [78, 46])
    p.mouse.click(*r, button="right")
    q = p.locator("#ctxMenu").bounding_box()
    t.ok(q["x"] + q["width"] <= p.viewport_size["width"] and q["y"] + q["height"] <= p.viewport_size["height"], "stays on the screen in a corner")
    p.keyboard.press("Escape")
    t.ok(not p.is_visible("#ctxMenu"), "Esc closes it")
    click(p, 12.5, 12.5)
    p.keyboard.press("Shift+F10")
    t.ok(p.is_visible("#ctxMenu"), "the keyboard opens it for what is chosen")
    p.keyboard.press("End")
    p.keyboard.press("Enter")
    t.same([len(p.evaluate(AT_ALL)), p.is_visible("#ctxMenu")], [1, False], "the last one is Delete, and Enter does it once")
    click(p, 40, 24, button="right")
    p.mouse.click(5, 5)
    t.ok(not p.is_visible("#ctxMenu"), "a click elsewhere closes it")
    p.evaluate("setMode('paint')")
    click(p, 40, 24, button="right")
    t.ok(not p.is_visible("#ctxMenu"), "no menu while painting")
    t.same(p.errors, [], "no errors")


@check
def copying_stays_in_the_room_and_says_when_full(t):
    p = empty(t, "20,10")
    # a wall right across, a bench at the left of it
    mid, y = p.evaluate("""()=>{const g=state.grid,f=g.cells.indexOf(1),x0=f%g.cols,y0=(f/g.cols)|0,mid=x0+12;for(let y=0;y<g.rows;y++)if(g.cells[y*g.cols+mid]===1)g.cells[y*g.cols+mid]=2;
      const t=libType(LIBRARY.find(l=>l.key==='bench'),2,1,1,'Bench');state.types.push(t);syncInstances(t);Object.assign(state.instances[0],{x:x0+1,y:y0+1,r:0,placed:true});refreshAll();return [mid,y0+1]}""")
    said = ""
    for _ in range(60):
        p.evaluate("()=>{pick([state.instances[0].id]);updateSelTools();}")
        p.keyboard.press("Control+d")
        said = p.inner_text("#toast")
        if "no free spot" in said:
            break
        t.same(p.evaluate("state.instances.every(i=>cellsOf(i).every(([x])=>x<%d))" % mid), True, "never through the wall")
    t.ok(len(p.evaluate(AT_ALL)) > 4, "it fills the room first, not only the row")
    t.ok("no free spot" in said, f"and says so when there is none: {said!r}")
    t.same(p.errors, [], "no errors")


@check
def copying_paste_on_a_crowded_spot_moves_over(t):
    p = empty(t, "40,24")
    drag(p, "bench", [20, 20])
    p.keyboard.press("Control+c")
    at = p.evaluate("(i=>[i.x,i.y])(state.instances[0])")
    click(p, at[0] + 4.5, at[1] + 1, button="right")
    p.keyboard.press("Escape")
    p.evaluate("c=>pasteCopied(c)", {"x": at[0] + 3, "y": at[1] + 1})
    got = p.evaluate(AT_ALL)[1]
    t.same(p.evaluate(BAD), 0, "pasted over something: it takes the free place closest by")
    t.ok(abs(got[1] - at[0]) <= 8 and abs(got[2] - at[1]) <= 6, f"close to where it was asked for: {at} {got}")
    t.same(p.errors, [], "no errors")


@check
def copying_says_when_only_a_poor_spot_is_left(t):
    p = empty(t, "20,10")
    # all the open floor but the bench's own patch is walkway
    p.evaluate("""()=>{const t=libType(LIBRARY.find(l=>l.key==='bench'),2,1,1,'Bench');state.types.push(t);syncInstances(t);const g=state.grid,f=g.cells.indexOf(1),x=f%g.cols,y=(f/g.cols)|0;
      Object.assign(state.instances[0],{x:x+1,y:y+1,r:0,placed:true});g.cells.forEach((v,k)=>{if(v===1)g.cells[k]=4;});for(const [a,b] of cellsOf(state.instances[0]))g.cells[b*g.cols+a]=1;refreshAll();pick([state.instances[0].id]);updateSelTools();}""")
    p.keyboard.press("Control+d")
    p.wait_for_selector("#toast.show")   # it fades in: unread until then
    t.ok("has a problem" in p.inner_text("#toast"), p.inner_text("#toast"))
    t.same(p.evaluate("errorsOf(checkLayout()).some(e=>e.code==='overlap')"), False, "still on top of nothing")
    t.same(p.errors, [], "no errors")
