"""Ways of losing work: things leaving the drawing, undo, several projects and two tabs.

    python tests/check.py word     runs the checks with that word in their name

Where a fault was in v8.1, the same steps are run on reference/v8.1.html and must still show it there.
"""
import os, json

from common import NEW_NAMES, SEED, more
from using import png

CHECKS = []
OLD_KEY, INDEX, PREFIX = "5s-layout-planner-autosave-v1", "5s-layout-projects", "5s-layout-project-"
BLANK_PAGE = "tools/shared_icons.svg"   # same address, no app: somewhere to set storage up


def check(fn):
    CHECKS.append(fn)
    return fn


# ---------- helpers ----------
def settle(p, ms=900):
    """Longer than the wait before saving."""
    p.wait_for_timeout(ms)


def tab(t, ctx, setup=None, wait=True):
    """Another tab in the same browser profile, so it shares storage."""
    p = ctx.new_page()
    p.set_default_timeout(5000)
    p.errors = []
    p.on("pageerror", lambda e: p.errors.append(str(e)))
    p.on("dialog", lambda d: d.accept())   # the browser's own "leave this page?"
    p.add_init_script(SEED)
    if setup:
        p.add_init_script(setup)
    t.pages.append(p)
    p.goto(f"{t.base}/index.html")
    if wait:
        ready(p)
    return p


# started: the welcome window, a message about an unreadable save, or "welcome back"
STARTED = """()=>!document.querySelector('#welcomeModal').classList.contains('hidden')||!document.querySelector('#dlgModal').classList.contains('hidden')
  ||document.querySelector('#toast').textContent.startsWith('Welcome back')"""


def ready(p, shut=True):
    p.wait_for_function(STARTED)
    p.add_script_tag(content=NEW_NAMES)
    if shut:
        p.evaluate("closeModals()")


def profile(t, storage=None):
    """A new browser profile, with these things already in its storage."""
    ctx = t.browser.new_context(viewport={"width": 1440, "height": 850})
    if storage:
        p = ctx.new_page()
        p.goto(f"{t.base}/{BLANK_PAGE}")
        p.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k]);}", storage)
        p.close()
    return ctx


def reload(p):
    p.reload()
    ready(p)


def menu(p, item):
    p.click(".menu:has(#btnImport) > button")
    p.click(item)
    # a new project asks what is being planned: close the question to carry on
    if item == "#btnNewProject":
        p.wait_for_timeout(200)
        if p.is_visible("#welcomeModal"):
            p.keyboard.press("Escape")
            p.wait_for_selector("#welcomeModal", state="hidden")


def example(p, kind="workshop"):
    menu(p, f".dd [data-example={kind}]")
    p.wait_for_function("state.types.length>0")
    settle(p)


def rename(p, name):
    p.fill("#projName", name)
    p.press("#projName", "Enter")
    p.evaluate("document.activeElement.blur()")


def stored(p):
    """Every stored project, by name."""
    return p.evaluate("""pre=>Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith(pre)).map(k=>{const e=JSON.parse(localStorage.getItem(k));return [e.data.name,e.data];}))""", PREFIX)


def names(p):
    return sorted(stored(p))


def rows(p):
    return p.evaluate("""()=>[...document.querySelectorAll('#projList .proj')].map(r=>({name:r.querySelector('.pname b').textContent,
      open:r.classList.contains('on'),text:r.innerText,buttons:[...r.querySelectorAll('button')].map(b=>b.textContent.trim())}))""")


def open_list(p):
    menu(p, "#btnProjects")
    p.wait_for_selector("#projList .proj")
    return rows(p)


def row_button(p, words, name):
    p.click(f'#projList button[aria-label="{words} {name}"]')


def switch_to(p, name):
    open_list(p)
    row_button(p, "Open", name)
    p.wait_for_function("n=>state.name===n", arg=name)


def old_save(t, kind="workshop", name="My old bay"):
    """What earlier versions left in storage."""
    p = t.page()
    example(p, kind)
    return p.evaluate("n=>{const o=serialize();o.name=n;return JSON.stringify(o);}", name)


def bar(p):
    return p.is_visible("#tabBar")


def note(p):
    return p.inner_text("#stSave")


def placed_boxes(p, ids):
    """Each body square of these objects, and how many are off the drawing."""
    return p.evaluate("""ids=>{const all=ids.map(instById).map(i=>({x:i.x,y:i.y,r:i.r,cells:cellsOf(i)}));
      return {at:all.map(a=>[a.x,a.y]),off:all.flatMap(a=>a.cells).filter(([x,y])=>x<0||y<0||x>=state.grid.cols||y>=state.grid.rows).length};}""", ids)


def the(p, type_name, k=0):
    return p.evaluate("([n,k])=>{const t=state.types.find(t=>t.name===n);return state.instances.filter(i=>i.typeId===t.id)[k].id;}", [type_name, k])


def screen_at(p, x, y):
    """Page position of the middle of floor square x,y, even one outside the drawing."""
    box, px = p.locator("#grid").bounding_box(), p.evaluate("ui.px")
    return box["x"] + (x + 0.5) * px, box["y"] + (y + 0.5) * px


def grab(p, iid):
    return p.evaluate("id=>{const i=instById(id),c=cellsOf(i)[0];return c;}", iid)


def drag(p, a, b):
    p.mouse.move(*screen_at(p, *a))
    p.mouse.down()
    p.mouse.move(*screen_at(p, *b), steps=10)
    p.mouse.up()
    p.wait_for_timeout(150)


def press(p, key, times):
    for _ in range(times):
        p.keyboard.press(key)


def steps(p):
    return p.evaluate("undoStack.length")


def arrange(p, ids):
    p.evaluate("openSide(3)")
    p.evaluate("ids=>{setMode('arrange');pick(ids);updateSelTools();render();document.activeElement.blur();}", ids)


def load(p, kind="workshop"):
    p.evaluate("async k=>{reseed(7);await loadExample(k);}", kind)
    p.wait_for_timeout(100)


def add_plan(p, width, height):
    p.set_input_files("#planFile", files=[{"name": "plan.png", "mimeType": "image/png", "buffer": png(width, height)}])
    p.wait_for_function("w=>state.bg&&state.bg.w===w&&ui.bgTool==='cal'", arg=width)
    p.keyboard.press("Escape")


def picture(p):
    return p.evaluate("state.bg&&state.bg.src?[state.bg.w,state.bg.h,state.bg.src.length]:null")


# ---------- staying on the drawing (finding 4) ----------
def push_right(t, path):
    p = t.page(path)
    load(p)
    bench = the(p, "Workbench")
    p.evaluate("id=>{setMode('arrange');pick([id]);document.activeElement.blur();}", bench)
    press(p, "Shift+ArrowRight", 25)
    return p, bench


@check
def edge_arrows_stop_at_the_drawing(t):
    old, bench = push_right(t, "reference/v8.1.html")
    t.ok(placed_boxes(old, [bench])["off"] > 0, "v8.1 lets the arrow keys take a bench off the drawing")
    p, bench = push_right(t, "index.html")
    for key in ("Shift+ArrowDown", "Shift+ArrowLeft", "Shift+ArrowUp", "Shift+ArrowRight"):
        press(p, key, 25)
        t.same(placed_boxes(p, [bench])["off"], 0, f"{key}: the bench stays on the drawing")
    before, at = steps(p), placed_boxes(p, [bench])["at"]
    press(p, "ArrowRight", 4)
    t.same([steps(p), placed_boxes(p, [bench])["at"]], [before, at], "a nudge against the edge does nothing and uses no undo step")


@check
def edge_group_keeps_its_shape(t):
    p = t.page()
    load(p)
    ids = [the(p, "Workbench"), the(p, "Workbench", 1)]
    arrange(p, ids)
    more(p, "[data-a=group]")

    def gap():
        a, b = placed_boxes(p, ids)["at"]
        return [b[0] - a[0], b[1] - a[1]]

    shape = gap()
    p.evaluate("document.activeElement.blur()")
    for key in ("Shift+ArrowLeft", "Shift+ArrowUp", "Shift+ArrowRight", "Shift+ArrowDown"):
        press(p, key, 25)
        t.same([placed_boxes(p, ids)["off"], gap()], [0, shape], f"group {key}: all on, same shape")
    # drag the group far past each side of the drawing
    for far in ((-8, 5), (50, 5), (8, -8), (8, 35)):
        drag(p, grab(p, ids[0]), far)
        t.same([placed_boxes(p, ids)["off"], gap()], [0, shape], f"group dragged towards {far}: all on, same shape")
    before = steps(p)
    drag(p, grab(p, ids[0]), (8, 40))
    t.same(steps(p), before, "dragging further into the edge it is already on uses no undo step")
    # copies of a group in the corner land on the drawing, together
    press(p, "Shift+ArrowRight", 20)
    press(p, "Shift+ArrowDown", 20)
    p.keyboard.press("Control+d")
    copies = p.evaluate("[...selection]")
    a, b = placed_boxes(p, copies)["at"]
    t.same([placed_boxes(p, copies)["off"], [b[0] - a[0], b[1] - a[1]]], [0, shape], "copies of a group at the corner")


@check
def edge_drag_turn_and_place(t):
    old = t.page("reference/v8.1.html")
    load(old)
    bench = the(old, "Workbench")
    old.evaluate("id=>{setMode('arrange');pick([id]);const i=instById(id);commitDraftDrag({id,x:state.grid.cols-1,y:i.y,r:i.r});}", bench)
    t.ok(placed_boxes(old, [bench])["off"] > 0, "v8.1 lets a drop hang off the drawing")

    p = t.page()
    load(p)
    bench = the(p, "Workbench")
    arrange(p, [])
    drag(p, grab(p, bench), (60, 4))
    got = placed_boxes(p, [bench])
    t.same(got["off"], 0, "dragged far right, it stays on")
    t.ok(got["at"][0][0] > 20, "and goes right up to the edge")
    # turning at each side
    for key in ("Shift+ArrowRight", "Shift+ArrowDown", "Shift+ArrowLeft", "Shift+ArrowUp"):
        arrange(p, [bench])
        press(p, key, 25)
        for n in range(4):
            p.keyboard.press("r")
            t.same(placed_boxes(p, [bench])["off"], 0, f"after {key}, turn {n + 1} stays on")
    # turning while dragging
    arrange(p, [bench])
    p.mouse.move(*screen_at(p, *grab(p, bench)))
    p.mouse.down()
    p.mouse.move(*screen_at(p, 60, 60), steps=8)
    p.keyboard.press("r")
    p.mouse.up()
    t.same(placed_boxes(p, [bench])["off"], 0, "turned while being dragged past the corner")
    # placing: put it aside, then place it on the last square
    arrange(p, [bench])
    p.keyboard.press("b")
    p.locator("#stageList .stage-item button", has_text="Place").first.click()
    last = p.evaluate("[state.grid.cols-1,state.grid.rows-1]")
    p.mouse.click(*screen_at(p, *last))
    p.wait_for_timeout(150)
    t.same([p.evaluate("id=>instById(id).placed", bench), placed_boxes(p, [bench])["off"]], [True, 0], "placed on the corner square, wholly on")


@check
def edge_old_file_with_something_outside(t):
    p = t.page()
    load(p)
    bench = the(p, "Workbench")
    text = p.evaluate("id=>{const o=serialize();o.instances.find(i=>i.id===id).x=60;o.name='Outside';return JSON.stringify(o);}", bench)
    p.set_input_files("#fileInput", files=[{"name": "old.json", "mimeType": "application/json", "buffer": text.encode()}])
    p.wait_for_function("state.name==='Outside'")
    t.same(p.evaluate("id=>instById(id).x", bench), 60, "it opens where the file has it")
    t.ok(p.evaluate("id=>checkLayout().some(i=>i.ids.includes(id))", bench), "and is flagged")
    arrange(p, [bench])
    press(p, "ArrowRight", 3)
    t.same(p.evaluate("id=>instById(id).x", bench), 60, "it can't be pushed further out")
    press(p, "Shift+ArrowLeft", 10)
    t.same(p.evaluate("id=>instById(id).x", bench), 10, "and can be brought back in")
    press(p, "Shift+ArrowRight", 20)
    t.same(placed_boxes(p, [bench])["off"], 0, "after which it stays in")


# ---------- undo (findings 5 and 6) ----------
def remove_plan(t, path):
    p = t.page(path)
    if "v8.1" not in path:
        p.evaluate("openSide(1)")
    add_plan(p, 320, 200)
    had = picture(p)
    p.click("#btnPlanDel")
    p.click("#dlgOk")
    p.wait_for_timeout(150)
    p.click("#btnUndo")
    p.wait_for_timeout(300)
    return p, had


@check
def undo_brings_the_site_plan_back(t):
    old, had = remove_plan(t, "reference/v8.1.html")
    t.ok(had and picture(old) is None, "v8.1 loses the picture when its removal is undone")
    p, first = remove_plan(t, "index.html")
    t.same(picture(p), first, "undo after removing brings the picture back")
    p.click("#btnRedo")
    t.same(picture(p), None, "redo removes it again")
    p.click("#btnUndo")
    add_plan(p, 200, 120)
    second = picture(p)
    p.click("#btnUndo")
    t.same(picture(p), first, "undo after replacing brings the first picture back")
    p.click("#btnRedo")
    t.same(picture(p), second, "redo brings the new one")
    t.ok(p.evaluate("[...undoStack,...redoStack].every(s=>!s.includes('data:image'))"), "undo entries hold no picture")
    p.evaluate("pushUndo()")
    p.evaluate("pushUndo()")
    t.same(p.evaluate("pictures.size"), 2, "each picture is kept once, however many entries use it")
    t.same(p.evaluate("serialize(true).sitePlan"), p.evaluate("(()=>{const s=serialize().sitePlan;s.src=null;return s;})()"), "the copy without a picture carries no number")
    # a picture that no entry names any more is let go
    p.evaluate("()=>{for(let i=0;i<61;i++)pushUndo();}")
    t.same([p.evaluate("pictures.size"), steps(p), p.evaluate("[...pictures.values()][0]===state.bg.src")], [1, 60, True], "pictures that nothing refers to are dropped")


def twenty_nudges(t, path):
    p = t.page(path)
    load(p)
    bench = the(p, "Workbench")
    p.evaluate("id=>{setMode('arrange');pick([id]);document.activeElement.blur();}", bench)
    p.keyboard.press("r")
    turned = placed_boxes(p, [bench])["at"]
    before = steps(p)
    for _ in range(10):
        p.keyboard.press("ArrowDown")
        p.keyboard.press("ArrowUp")
    p.keyboard.press("ArrowUp")
    return p, bench, turned, steps(p) - before


@check
def undo_one_step_for_a_run_of_arrows(t):
    old = twenty_nudges(t, "reference/v8.1.html")[3]
    t.same(old, 21, "v8.1 uses an undo step for every arrow press")
    p, bench, turned, used = twenty_nudges(t, "index.html")
    t.same(used, 1, "here a run of presses is one step")
    p.click("#btnUndo")
    t.same(placed_boxes(p, [bench])["at"], turned, "one undo takes back the whole run")
    arrange(p, [bench])
    n = steps(p)
    press(p, "ArrowDown", 2)
    p.wait_for_timeout(1700)
    press(p, "ArrowDown", 2)
    t.same(steps(p) - n, 2, "a pause of over 1.5 s starts another step")
    p.mouse.click(*screen_at(p, *grab(p, bench)))
    press(p, "ArrowUp", 2)
    t.same(steps(p) - n, 3, "a click in between ends the run")
    arrange(p, [the(p, "Workbench", 1)])
    press(p, "ArrowLeft", 2)
    t.same(steps(p) - n, 4, "so does choosing something else")
    p.keyboard.press("p")
    press(p, "ArrowLeft", 1)
    t.same(steps(p) - n, 6, "and any other key: pin, then a new run")


# ---------- the earlier autosave ----------
@check
def projects_import_the_old_autosave(t):
    raw = old_save(t)
    ctx = profile(t, {OLD_KEY: raw})
    p = tab(t, ctx)
    t.same([p.evaluate("state.name"), p.evaluate("state.instances.length")], ["My old bay", len(json.loads(raw)["instances"])], "the old project opens")
    t.same(names(p), ["My old bay"], "as the first project")
    rename(p, "Renamed since")
    settle(p)
    reload(p)
    t.same(names(p), ["Renamed since"], "changes go to the new entry, and it is not copied in again")
    t.same(p.evaluate("k=>localStorage.getItem(k)", OLD_KEY), raw, "the old autosave is left exactly as it was")
    row = open_list(p)[0]
    t.ok(f"{len(json.loads(raw)['instances'])} objects" in row["text"] and "Changed " in row["text"], f"the list says when and how many: {row['text']}")
    # deleting the copy must not bring it back from the old key
    row_button(p, "Delete", "Renamed since")
    p.click("#dlgOk")
    p.wait_for_timeout(300)
    reload(p)
    t.same([p.evaluate("state.instances.length"), p.evaluate("k=>localStorage.getItem(k)", OLD_KEY) == raw], [0, True], "a deleted project stays deleted; the old key stays")


@check
def projects_corrupt_old_autosave(t):
    ctx = profile(t, {OLD_KEY: '{"app":"5S Layout Pla'})
    p = tab(t, ctx, wait=False)
    ready(p, shut=False)
    p.wait_for_selector("#dlgModal:not(.hidden)")
    t.ok("could not be read" in p.inner_text("#dlgTitle"), "it says so")
    p.click("#dlgOk")
    rename(p, "Started again")
    settle(p)
    reload(p)
    t.same([p.evaluate("state.name"), names(p)], ["Started again", ["Started again"]], "new work is kept separately")
    t.same(p.evaluate("k=>localStorage.getItem(k)", OLD_KEY), '{"app":"5S Layout Pla', "and the unreadable save is not touched")


NO_NEW_ENTRIES = """const set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
  if(k.startsWith('5s-layout-project-')&&!window.name)throw new DOMException('full','QuotaExceededError');return set.call(this,k,v);};"""


@check
def projects_import_fails_so_old_save_is_used(t):
    raw = old_save(t)
    ctx = profile(t, {OLD_KEY: raw})
    p = tab(t, ctx, NO_NEW_ENTRIES)
    t.same([p.evaluate("state.name"), names(p)], ["My old bay", []], "no room to copy it: it opens from the old key")
    rename(p, "Carried on")
    settle(p)
    t.same(json.loads(p.evaluate("k=>localStorage.getItem(k)", OLD_KEY))["name"], "Carried on", "and keeps saving there, as before")
    t.ok(note(p).startswith("Saved at"), note(p))
    t.same([r["buttons"] for r in open_list(p)], [["Copy"]], "it can't be deleted from the list")
    p.keyboard.press("Escape")
    p.evaluate("window.name='room'")   # room again
    reload(p)
    t.same([names(p), p.evaluate("state.name")], [["Carried on"], "Carried on"], "it is copied across the next time")


# ---------- storage full or missing ----------
FULL = """const set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
  if(window.full&&(window.full==='all'||v.includes('data:image')))throw new DOMException('full','QuotaExceededError');return set.call(this,k,v);};"""


@check
def projects_storage_full(t):
    ctx = profile(t)
    p = tab(t, ctx, FULL)
    rename(p, "With a plan")
    p.evaluate("window.full='pictures'")
    p.evaluate("openSide(1)")
    add_plan(p, 320, 200)
    settle(p)
    had = picture(p)
    t.ok(note(p).startswith("Saved at") and note(p).endswith("but not the site plan picture"), f"says the picture was left out: {note(p)}")
    t.same([stored(p)["With a plan"]["sitePlan"]["src"], "pic" in stored(p)["With a plan"]["sitePlan"]], [None, False], "stored without it, and without a number")
    menu(p, "#btnNewProject")
    switch_to(p, "With a plan")
    t.same(picture(p), had, "the picture is still there after going away and back, in this tab")
    t.ok("Saved without the site plan picture" in open_list(p)[[r["name"] for r in rows(p)].index("With a plan")]["text"], "the list says so too")
    p.keyboard.press("Escape")
    p.evaluate("window.full='all'")
    rename(p, "Nothing fits")
    settle(p)
    t.same(note(p), "Not saved. Use Projects, Save a backup file", "says nothing was saved")
    menu(p, "#btnNewProject")
    rename(p, "Second")
    settle(p)
    listed = {r["name"]: r["text"] for r in open_list(p)}
    t.ok("Not saved in this browser" in listed.get("Nothing fits", "") and "Not saved in this browser" in listed.get("Second", ""), f"both are listed as not saved: {list(listed)}")
    row_button(p, "Open", "Nothing fits")
    p.wait_for_function("state.name==='Nothing fits'")
    t.same(picture(p), had, "and nothing was lost by switching")
    p.evaluate("window.full=''")
    rename(p, "Room again")
    settle(p)
    t.ok(note(p).startswith("Saved at") and stored(p)["Room again"]["sitePlan"]["src"], "once there is room it is saved whole")


NO_STORAGE = """for(const k of ['localStorage','sessionStorage'])Object.defineProperty(window,k,{get(){throw new DOMException('no','SecurityError');}});"""


@check
def projects_storage_unavailable(t):
    p = tab(t, profile(t), NO_STORAGE)
    example(p)
    rename(p, "One")
    t.same(note(p), "Not saved. Use Projects, Save a backup file", "says it is not saved")
    t.same(p.evaluate("state.instances.length>0"), True, "the planner still works")
    menu(p, "#btnNewProject")
    rename(p, "Two")
    settle(p)
    t.same(sorted(r["name"] for r in open_list(p)), ["One", "Two"], "projects can still be kept while the tab is open")
    row_button(p, "Open", "One")
    p.wait_for_function("state.name==='One'")
    t.ok(p.evaluate("state.instances.length>0"), "and come back whole")


# ---------- the list ----------
@check
def projects_window_open_copy_delete(t):
    p = tab(t, profile(t))
    menu(p, "#btnNewProject")
    t.same(len(open_list(p)), 1, "New project on an empty one leaves no spare empties")
    p.keyboard.press("Escape")
    rename(p, "Bay one")
    example(p, "workshop")
    t.same([len(open_list(p)), p.is_visible("#dlgModal")], [1, False], "an example goes into an empty project without asking")
    p.keyboard.press("Escape")
    first = p.evaluate("serialize().instances")
    example(p, "yard")
    t.same(p.is_visible("#dlgModal"), False, "no warning about replacing")
    got = open_list(p)
    t.same([len(got), sum(r["open"] for r in got)], [2, 1], "the second example is a new project, and one is marked open")
    t.same([r["buttons"] for r in got if r["open"]], [["Copy", "Delete"]], "the open one needs no Open button")
    t.ok("Open now" in [r for r in got if r["open"]][0]["text"], "and says so")
    other = [r for r in got if not r["open"]][0]["name"]
    row_button(p, "Open", other)
    p.wait_for_timeout(300)
    t.same([p.evaluate("serialize().instances"), steps(p), p.is_visible("#projModal")], [first, 0, False], "Open brings the first back whole, with its own undo")
    open_list(p)
    row_button(p, "Copy", other)
    got = {r["name"]: r for r in rows(p)}
    t.same([len(got), f"{other} (copy)" in got, got[other]["open"]], [3, True, True], "Copy adds one and stays put")
    t.same(stored(p)[f"{other} (copy)"]["instances"], first, "the copy has the same objects")
    row_button(p, "Delete", f"{other} (copy)")
    t.ok(f"{other} (copy)" in p.inner_text("#dlgModal") and "cannot be undone" in p.inner_text("#dlgModal"), "Delete names it and says it can't be undone")
    p.keyboard.press("Escape")
    t.same([len(rows(p)), p.is_visible("#projModal")], [3, True], "Escape cancels the delete and keeps the window")
    row_button(p, "Delete", f"{other} (copy)")
    p.click("#dlgOk")
    p.wait_for_timeout(200)
    t.same(len(rows(p)), 2, "deleted")
    row_button(p, "Delete", other)
    p.click("#dlgOk")
    p.wait_for_timeout(300)
    t.same([len(rows(p)), p.evaluate("state.name") != other, [r["open"] for r in rows(p)]], [1, True, [True]], "deleting the open one shows another")
    left = rows(p)[0]["name"]
    row_button(p, "Delete", left)
    p.click("#dlgOk")
    p.wait_for_timeout(300)
    t.same([p.evaluate("state.instances.length"), len(rows(p))], [0, 1], "deleting the last leaves an empty one")
    # keyboard: every control named, Tab stays in, Escape shuts
    t.same(p.evaluate("()=>[...document.querySelectorAll('#projModal button')].filter(b=>!(b.getAttribute('aria-label')||b.textContent.trim())).length"), 0, "all named")
    out = 0
    for _ in range(12):
        p.keyboard.press("Tab")
        out += not p.evaluate("!!document.activeElement.closest('#projModal')")
    t.same(out, 0, "Tab stays in the window")
    p.keyboard.press("Escape")
    t.same([p.is_visible("#projModal"), p.evaluate("document.activeElement===document.querySelector('#projMenu > button')")], [False, True], "Escape shuts it")


@check
def projects_opening_a_file_starts_a_new_one(t):
    p = tab(t, profile(t))
    load(p)
    rename(p, "Mine")
    text = p.evaluate("()=>{const o=serialize();o.name='From a file';o.instances.pop();return JSON.stringify(o);}")
    p.set_input_files("#fileInput", files=[{"name": "f.json", "mimeType": "application/json", "buffer": text.encode()}])
    p.wait_for_function("state.name==='From a file'")
    settle(p)
    t.same(names(p), ["From a file", "Mine"], "both are kept")
    t.same(len(stored(p)["Mine"]["instances"]), len(json.loads(text)["instances"]) + 1, "the one before is as it was")


@check
def projects_list_survives_a_stale_index(t):
    p = tab(t, profile(t))
    rename(p, "Kept")
    example(p)
    rename(p, "Kept")
    settle(p)
    # as after a crash between writing a project and writing the list
    p.evaluate("""([i,pre])=>{const id=Object.keys(localStorage).find(k=>k.startsWith(pre)),e=JSON.parse(localStorage.getItem(id));
      e.data.name='Written last';e.rev='zzz';localStorage.setItem(id,JSON.stringify(e));localStorage.setItem(pre+'extra',JSON.stringify({...e,rev:'yyy',data:{...e.data,name:'Not listed yet'}}));}""", [INDEX, PREFIX])
    reload(p)
    t.same(sorted(r["name"] for r in open_list(p)), ["Not listed yet", "Written last"], "the list is made again from the projects")
    p.evaluate("k=>localStorage.setItem(k,'{broken')", INDEX)
    reload(p)
    t.same(len(open_list(p)), 2, "and again if the list itself is damaged")


@check
def projects_delayed_save_goes_to_the_right_one(t):
    p = tab(t, profile(t))
    example(p, "workshop")
    rename(p, "First")
    example(p, "yard")
    rename(p, "Second")
    settle(p)
    second = stored(p)["Second"]
    switch_to(p, "First")
    rename(p, "First, edited")
    open_list(p)                       # straight away, inside the wait before saving
    row_button(p, "Open", "Second")
    settle(p)
    got = stored(p)
    t.same(names(p), ["First, edited", "Second"], "the waiting change went to the project it was made in")
    t.same(got["Second"]["instances"], second["instances"], "and not into the one opened next")
    rename(p, "Typed just before leaving")
    p.goto(f"{t.base}/{BLANK_PAGE}")
    t.ok("Typed just before leaving" in names(p), "leaving the page saves what was still waiting")


# ---------- two tabs ----------
def two_tabs(t):
    ctx = profile(t)
    a = tab(t, ctx)
    example(a)
    rename(a, "Shared")
    settle(a)
    b = tab(t, ctx)
    settle(b)
    return ctx, a, b


@check
def tabs_v81_overwrites_without_a_word(t):
    a = t.page("reference/v8.1.html")
    load(a)
    settle(a)
    b = a.context.new_page()
    b.goto(f"{t.base}/reference/v8.1.html")
    b.wait_for_timeout(400)
    b.evaluate("closeModals()")
    rename(a, "Work from tab A")
    settle(a)
    rename(b, "Work from tab B")
    settle(b)
    a.reload()
    a.wait_for_timeout(400)
    t.same(a.evaluate("state.name"), "Work from tab B", "v8.1: the second tab silently overwrites the first")


@check
def tabs_same_project(t):
    ctx, a, b = two_tabs(t)
    t.same([bar(a), bar(b), b.evaluate("state.name")], [False, False, "Shared"], "opening it twice changes nothing")
    rename(a, "Changed in A")
    settle(a)
    t.same([bar(b), bar(a)], [True, False], "the other tab is told")
    t.ok("changed in another tab" in b.inner_text("#tabText"), b.inner_text("#tabText"))
    t.same(b.evaluate("""()=>{const x=document.querySelector('#tabBar').getBoundingClientRect(),f=document.querySelector('#canvasWrap').getBoundingClientRect();
      return x.bottom<=f.top+1;}"""), True, "the bar is above the floor, not over it")
    rename(b, "B carries on")
    settle(b)
    t.same([names(a), note(b)], [["Changed in A"], "Not saved: changed in another tab"], "it stops saving")
    b.click("#tabUse")
    t.ok("will be lost" in b.inner_text("#dlgModal"), "it asks before dropping unsaved changes")
    b.click("#dlgCancel")
    t.same([b.evaluate("state.name"), bar(b)], ["B carries on", True], "Cancel keeps everything")
    b.click("#tabUse")
    b.click("#dlgOk")
    b.wait_for_timeout(300)
    t.same([b.evaluate("state.name"), bar(b), steps(b)], ["Changed in A", False, 0], "Use that version shows the other one")
    # now the other way round, keeping a copy
    rename(b, "Changed in B")
    settle(b)
    t.same(bar(a), True, "A is told in turn")
    a.click("#tabCopy")
    settle(a)
    t.same([a.evaluate("state.name"), bar(a), names(a)], ["Changed in A (copy)", False, ["Changed in A (copy)", "Changed in B"]], "both are kept")
    rename(a, "A on its own")
    settle(a)
    t.same([bar(a), bar(b), names(a)], [False, False, ["A on its own", "Changed in B"]], "different projects don't disturb each other")
    reload(a)
    reload(b)
    t.same([a.evaluate("state.name"), b.evaluate("state.name")], ["A on its own", "Changed in B"], "each tab comes back to its own")
    c = tab(t, ctx)
    t.same(c.evaluate("state.name"), "A on its own", "a new tab opens the one changed last")


@check
def tabs_both_edit_before_either_saves(t):
    ctx, a, b = two_tabs(t)
    rename(a, "Quick A")
    rename(b, "Quick B")
    settle(a)
    settle(b)
    t.same(sorted([bar(a), bar(b)]), [False, True], "exactly one tab is told")
    loser = a if bar(a) else b
    kept = loser.evaluate("state.name")
    loser.click("#tabCopy")
    settle(loser)
    t.same(sorted(names(a)), sorted([f"{kept} (copy)", "Quick B" if kept == "Quick A" else "Quick A"]), "and both versions can be kept")


@check
def tabs_switching_away_and_deleted(t):
    ctx, a, b = two_tabs(t)
    rename(a, "A moved on")
    settle(a)
    rename(b, "B not saved")
    open_list(b)
    b.click("#projNew")
    t.ok("have not been saved" in b.inner_text("#dlgModal"), "leaving unsaved changes asks first")
    b.click("#dlgCancel")
    t.same([b.evaluate("state.name"), bar(b)], ["B not saved", True], "and Cancel stays")
    b.click("#tabCopy")
    settle(b)
    open_list(b)
    row_button(b, "Delete", "A moved on")
    b.click("#dlgOk")
    settle(b)
    t.ok(bar(a) and "deleted in another tab" in a.inner_text("#tabText"), "deleting it elsewhere is said")
    rename(a, "Still here")
    settle(a)
    t.same(names(a), ["B not saved (copy)"], "and it is not quietly brought back")
    a.click("#tabCopy")
    settle(a)
    t.same(names(a), ["B not saved (copy)", "Still here (copy)"], "unless kept on purpose")


@check
def tabs_opened_at_once(t):
    for stored_before in (None, {OLD_KEY: old_save(t)}):
        ctx = profile(t, stored_before)
        a, b = tab(t, ctx, wait=False), tab(t, ctx, wait=False)
        ready(a)
        ready(b)
        settle(a)
        t.same([len(names(a)), bar(a), bar(b)], [1, False, False], f"two tabs at once make one project ({'old save' if stored_before else 'new browser'})")


# ---------- lessons ----------
def start_lesson(p):
    (p.click("#helpMenu > button"), p.click("#btnTutMenu"))
    p.click("[data-lesson=space]")
    p.wait_for_selector("#tutCoach:not(.hidden)")


def leave_lesson(p, keep):
    p.click("#tutX")
    p.click(f"#tutCoach [data-t={'keep' if keep else 'home'}]")
    settle(p)


CONTENT = "()=>{const o=serialize();delete o.savedAt;return JSON.stringify(o);}"


@check
def projects_lesson_endings(t):
    p = tab(t, profile(t))
    load(p)
    rename(p, "Real work")
    settle(p)
    mine, content = stored(p)["Real work"], p.evaluate(CONTENT)
    start_lesson(p)
    leave_lesson(p, keep=False)
    t.same([p.evaluate(CONTENT) == content, names(p)], [True, ["Real work"]], "Restore my project brings it back exactly")
    start_lesson(p)
    leave_lesson(p, keep=True)
    t.same([p.evaluate("state.name"), names(p)], ["Space practice", ["Real work", "Space practice"]], "Keep practice makes a new project")
    t.same({**stored(p)["Real work"], "savedAt": 0}, {**mine, "savedAt": 0}, "and leaves your own as it was")
    t.same(steps(p), 0, "with no undo back into your own")

    q = tab(t, profile(t))
    start_lesson(q)
    leave_lesson(q, keep=True)
    t.same(names(q), ["Space practice"], "an empty project is reused")


@check
def projects_lesson_interrupted(t):
    p = tab(t, profile(t))
    load(p)
    rename(p, "Real work")
    settle(p)
    content = p.evaluate(CONTENT)
    button = "button:has-text('Bring back the project you had before the lesson')"
    start_lesson(p)
    reload(p)
    t.same(p.evaluate("state.name"), "Real work", "after a reload in a lesson your project is open")
    p.click(button)
    settle(p)
    t.same([p.evaluate(CONTENT) == content, names(p), p.locator(button).count()], [True, ["Real work"], 0], "bringing it back adds nothing")
    start_lesson(p)
    reload(p)
    menu(p, "#btnNewProject")
    load(p, "yard")
    rename(p, "Something else")
    p.click(button)
    settle(p)
    t.same([p.evaluate("state.name"), names(p)], ["Real work", ["Real work", "Real work", "Something else"][1:]], "it never takes the place of another project")
    t.same(len(p.evaluate("pre=>Object.keys(localStorage).filter(k=>k.startsWith(pre))", PREFIX)), 3, "it opens as its own")


@check
def tabs_delete_while_changed_elsewhere(t):
    ctx, a, b = two_tabs(t)
    rename(a, "A moved on")
    settle(a)
    rename(b, "Only in B")
    open_list(b)
    row_button(b, "Delete", "A moved on")
    t.ok("A moved on" in b.inner_text("#dlgModal"), "the confirm names the version being deleted")
    b.click("#dlgOk")
    settle(b)
    t.same([b.evaluate("state.name"), bar(b)], ["Only in B", True], "this tab keeps what it has on screen")
    b.keyboard.press("Escape")
    b.click("#tabCopy")
    settle(b)
    t.same(names(b), ["Only in B (copy)"], "and can still save it")


@check
def projects_tab_closed_before_saving(t):
    ctx = profile(t)
    a = tab(t, ctx)
    rename(a, "Named")
    settle(a)
    rename(a, "Renamed and shut at once")
    a.close(run_before_unload=True)
    if not a.is_closed():
        a.wait_for_event("close")
    b = tab(t, ctx)
    t.same(b.evaluate("state.name"), "Renamed and shut at once", "the waiting change was saved as the tab closed")
    t.pages.remove(a)


@check
def projects_menu_fits_a_short_screen(t):
    for w, h in ((1366, 600), (844, 390), (390, 844)):
        p = t.page(width=w, height=h)
        p.click(".menu:has(#btnImport) > button")
        t.ok(p.evaluate("document.querySelector('header .dd').getBoundingClientRect().bottom<=innerHeight"), f"{w}x{h}: the Menu ends on the screen")
        p.keyboard.press("Escape")
        p.click("#btnView")
        p.click("#lookSeg button[data-look=dark]")
        t.same(p.evaluate("document.documentElement.dataset.look"), "dark", f"{w}x{h}: its last control can be used")


@check
def new_floor_asks_for_a_name(t):
    p = t.page()
    p.evaluate("()=>{showState(blankState(),true);$('#btnNewArea').click();}")
    t.same([p.is_visible("#naName"), p.evaluate("document.activeElement.id")], [True, "naName"], "a project with no name of its own is asked for one")
    p.keyboard.type("North depot")
    p.click("#naCreate")
    p.wait_for_timeout(200)
    t.same(p.evaluate("[state.name,$('#projName').value]"), ["North depot"] * 2, "and has it from then on")
    p.evaluate("()=>$('#btnNewArea').click()")
    t.ok(not p.is_visible("#naName"), "not asked twice")
    p.evaluate("()=>{closeModals();showState(blankState(),true);$('#btnNewArea').click();}")
    p.click("#naCreate")
    p.wait_for_timeout(200)
    t.same(p.evaluate("[state.name,state.grid.cells.includes(1)]"), ["Untitled work area", True], "it can be left empty")
    t.same(p.errors, [], "no errors")
