"""Uses the planner the way a person does: real mouse, keyboard, touch and file actions.

    python tests/using.py            everything
    python tests/using.py drag       only checks with that word in their name

The app's `state` is only read, to see what happened. The two export comparisons build their example
by calling into the page (both pages have to start identical), then click the real Share buttons.
Their pictures are kept in the folder named by USING_OUT, or layout-planner-exports in the temp folder.
"""
import base64, os, pathlib, struct, sys, tempfile, time, zlib
from concurrent.futures import ProcessPoolExecutor
from common import more

CHECKS = []
OUT = pathlib.Path(os.environ.get("USING_OUT") or pathlib.Path(tempfile.gettempdir()) / "layout-planner-exports")


def check(fn):
    CHECKS.append(fn)
    return fn


# everything saved except the times
SAVED = """()=>{const o=serialize();delete o.savedAt;delete o.version;o.snapshots.forEach(s=>delete s.created);return JSON.parse(JSON.stringify(o));}"""
STEP = '#steps .step[data-step="%d"]'


# ---------- helpers: each one does what a hand would ----------
def settle(p, ms=150):
    p.wait_for_timeout(ms)


def menu(p, item):
    p.click(f".menu:has({item}) > button")
    p.click(item)


def example(p, kind="workshop", step=3):
    menu(p, f".dd [data-example={kind}]")
    p.wait_for_function("state.types.length>0")
    p.evaluate("n=>toStep(n)", step)
    settle(p)


def xy(p, x, y):
    """Where on the page the middle of floor square x,y is. Fails if something else is on top of it."""
    box, px = p.locator("#grid").bounding_box(), p.evaluate("ui.px")
    at = (box["x"] + (x + 0.5) * px, box["y"] + (y + 0.5) * px)
    top = p.evaluate("([x,y])=>{const e=document.elementFromPoint(x,y);return e?(e.id||e.className||e.tagName):'off the page';}", list(at))
    if top != "grid":
        raise AssertionError(f"floor square {x},{y} is covered or out of view: {top!r} is there")
    return at


def click_cell(p, x, y, shift=False):
    at = xy(p, x, y)
    if shift:
        p.keyboard.down("Shift")
    p.mouse.click(*at)
    if shift:
        p.keyboard.up("Shift")


def drag_cells(p, a, b, hold=None):
    """Press on square a, move to square b, do `hold` with the button still down, let go."""
    start, end = xy(p, *a), xy(p, *b)
    p.mouse.move(*start)
    p.mouse.down()
    p.mouse.move(*end, steps=8)
    if hold:
        hold()
    p.mouse.up()
    settle(p)


def inst(p, type_name, k=0):
    """An object by its type name: id, place, turn, and the square a hand would grab."""
    return p.evaluate("""([n,k])=>{const t=state.types.find(t=>t.name===n),i=state.instances.filter(i=>i.typeId===t.id)[k];if(!i)return null;
      const ro=getRots(t)[i.r],c=ro.cells[0];return {id:i.id,typeId:t.id,x:i.x,y:i.y,r:i.r,placed:i.placed,pinned:i.pinned,group:i.group||null,
      label:i.label||'',grab:[i.x+c[0],i.y+c[1]],off:c,turns:getRots(t).length};}""", [type_name, k])


def by_id(p, iid):
    return p.evaluate("id=>{const i=instById(id);return i?{x:i.x,y:i.y,r:i.r,placed:i.placed,pinned:i.pinned,group:i.group||null,typeId:i.typeId}:null;}", iid)


def select(p, type_name, k=0):
    i = inst(p, type_name, k)
    click_cell(p, *i["grab"])
    settle(p, 60)
    return inst(p, type_name, k)


def free_spot(p, iid, others=()):
    """A square the object fits in, well away from where it is, where snapping leaves it alone."""
    s = p.evaluate("""([id,others])=>{const it=instById(id);for(let y=state.grid.rows-1;y>=0;y--)for(let x=state.grid.cols-1;x>=0;x--){
      if(Math.abs(x-it.x)+Math.abs(y-it.y)<4||!canPlace(id,x,y,it.r))continue;const s=snapDraft(id,x,y,it.r);
      if(s.x!==x||s.y!==y)continue;
      if(others.some(o=>{const j=instById(o),dx=x-it.x,dy=y-it.y;return !canPlace(o,j.x+dx,j.y+dy,j.r);}))continue;
      return [x,y];}return null;}""", [iid, list(others)])
    if s is None:
        raise AssertionError("no free spot found")
    return s


def undo(p):
    p.click("#btnUndo")
    settle(p)


def count(p):
    return p.evaluate("state.instances.length")


def png(width, height):
    """A plain picture with a black border, made without any library."""
    rows = b""
    for y in range(height):
        edge = y < 4 or y >= height - 4
        rows += b"\0" + b"".join(b"\0\0\0" if edge or x < 4 or x >= width - 4 else b"\xee\xee\xee" for x in range(width))

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")


def png_size(data):
    ok = data[:8] == b"\x89PNG\r\n\x1a\n" and data[12:16] == b"IHDR" and data[-8:-4] == b"IEND"
    return struct.unpack(">II", data[16:24]) if ok else None


# ---------- moving things ----------
@check
def drag_to_a_free_spot_and_turn(t):
    p = t.page()
    example(p)
    before = p.evaluate(SAVED)
    a = inst(p, "Workbench")
    spot = free_spot(p, a["id"])
    drag_cells(p, a["grab"], (spot[0] + a["off"][0], spot[1] + a["off"][1]))
    now = by_id(p, a["id"])
    t.same([now["x"], now["y"], now["r"]], [spot[0], spot[1], a["r"]], "dragged object lands where dropped")
    undo(p)
    t.same(p.evaluate(SAVED), before, "one Undo puts a dragged object back")
    # R while the button is still down
    drag_cells(p, a["grab"], (spot[0] + a["off"][0], spot[1] + a["off"][1]), hold=lambda: p.keyboard.press("r"))
    t.same(by_id(p, a["id"])["r"], (a["r"] + 1) % a["turns"], "R turns the object during a drag")
    undo(p)
    t.same(p.evaluate(SAVED), before, "one Undo takes back a drag with a turn")


@check
def group_two_and_drag(t):
    p = t.page()
    example(p)
    a, b = select(p, "Workbench", 0), inst(p, "Waste bin", 0)
    click_cell(p, *b["grab"], shift=True)
    settle(p)
    t.same(sorted(p.evaluate("[...selection]")), sorted([a["id"], b["id"]]), "shift-click selects two")
    more(p, "[data-a=group]")
    settle(p)
    ga, gb = by_id(p, a["id"])["group"], by_id(p, b["id"])["group"]
    t.ok(ga and ga == gb, f"Group gives both the same group: {ga} {gb}")
    p.keyboard.press("Escape")
    t.same(p.evaluate("selection.size"), 0, "Escape clears the selection")
    grouped = p.evaluate(SAVED)
    spot = free_spot(p, a["id"], others=[b["id"]])
    drag_cells(p, a["grab"], (spot[0] + a["off"][0], spot[1] + a["off"][1]))
    na, nb = by_id(p, a["id"]), by_id(p, b["id"])
    t.same([na["x"], na["y"]], spot, "the dragged one of a group lands where dropped")
    t.same([nb["x"] - b["x"], nb["y"] - b["y"]], [spot[0] - a["x"], spot[1] - a["y"]], "the other one moves by the same amount")
    undo(p)
    t.same(p.evaluate(SAVED), grouped, "one Undo returns both")


@check
def drag_onto_put_aside_and_piles(t):
    p = t.page()
    example(p)
    before = p.evaluate(SAVED)
    for step in (3, 2):
        p.evaluate("n=>toStep(n)", step)
        p.locator("#stage").scroll_into_view_if_needed()
        a = inst(p, "Waste bin")
        start, box = xy(p, *a["grab"]), p.locator("#stage").bounding_box()
        p.mouse.move(*start)
        p.mouse.down()
        p.mouse.move(box["x"] + box["width"] / 2, box["y"] + 20, steps=10)
        p.mouse.up()
        settle(p)
        t.same(by_id(p, a["id"])["placed"], False, f"step {step}: dragging onto Put aside puts it aside")
        t.same(p.locator("#stageCount").inner_text(), "1", f"step {step}: it is listed there")
        undo(p)
        t.same(p.evaluate(SAVED), before, f"step {step}: one Undo returns it to the floor")
    # a pile: drop one bin on another, then double-click it
    a, b = inst(p, "Waste bin", 0), inst(p, "Spill kit", 0)
    if p.get_attribute("#btnSnapTo", "aria-pressed") == "true":
        p.click("#btnSnapTo")
    drag_cells(p, a["grab"], b["grab"])
    t.same([by_id(p, a["id"])["x"], by_id(p, a["id"])["y"]], [b["x"], b["y"]], "a draft allows one thing on top of another")
    p.mouse.dblclick(*xy(p, *b["grab"]))
    t.ok(p.locator("#stackModal").is_visible(), "double-clicking a pile asks which one")
    t.same(sorted(p.locator("#stackList button").all_inner_texts()), ["Spill kit", "Waste bin 1"], "both are offered")
    p.click("#stackList button:has-text('Waste bin')")
    settle(p)
    t.same(p.evaluate("[...selection]"), [a["id"]], "choosing one selects it")


# ---------- painting ----------
@check
def paint_and_undo(t):
    p = t.page()
    p.evaluate("n=>toStep(n)", 1)
    settle(p)
    cells = "()=>Array.from(state.grid.cells)"
    cols = p.evaluate("state.grid.cols")
    at = lambda grid, x, y: grid[y * cols + x]
    for value, name, start in ((1, "floor", 0), (3, "keep clear", 2)):
        p.click(f'#paintTypes button[data-v="{value}"]')
        for shape in ("brush", "fill"):
            p.click(f"#paintShapes button[data-s={shape}]")
            before = p.evaluate(cells)
            # floor is painted outside the room (square 1), the rest inside it
            if value == 1:
                a, b = ((1, 6), (1, 12)) if shape == "brush" else ((1, 14), (2, 17))
            else:
                a, b = ((8, 8 + start), (16, 8 + start)) if shape == "brush" else ((18, 6 + start), (21, 7 + start))
            drag_cells(p, a, b)
            after = p.evaluate(cells)
            want = list(before)
            for y in range(a[1], b[1] + 1):
                for x in range(a[0], b[0] + 1):
                    want[y * cols + x] = value
            t.ok(at(before, *a) != value, f"{name} {shape}: the squares were something else before")
            t.same(after, want, f"{name} {shape}: exactly those squares are painted")
            undo(p)
            t.same(p.evaluate(cells), before, f"{name} {shape}: one Undo takes it off")
    p.click('#paintTypes button[data-v="3"]')
    p.click("#paintShapes button[data-s=outline]")
    before = p.evaluate(cells)
    drag_cells(p, (8, 8), (12, 12))
    after = p.evaluate(cells)
    t.same([at(after, 8, 10), at(after, 10, 8), at(after, 10, 10)], [3, 3, at(before, 10, 10)], "outline paints the edge only")


# ---------- the selected-object toolbar and the keyboard ----------
@check
def toolbar_actions(t):
    p = t.page()
    example(p)
    start = p.evaluate(SAVED)
    press = lambda a: (p.click(f"#nearBar [data-a={a}]") if a in ("rotate", "duplicate", "delete") else more(p, f"[data-a={a}]"), settle(p))
    a = select(p, "Workbench")
    press("rotate")
    t.same(by_id(p, a["id"])["r"], (a["r"] + 1) % a["turns"], "Turn")
    undo(p)
    select(p, "Workbench")
    press("pin")
    t.same(by_id(p, a["id"])["pinned"], True, "Pin")
    t.same(p.get_attribute("#morePanel [data-a=pin]", "aria-pressed"), "true", "Pin shows as on")
    press("pin")
    t.same(by_id(p, a["id"])["pinned"], False, "Unpin")
    n = count(p)
    press("duplicate")
    t.same(count(p), n + 1, "Copy adds one")
    undo(p)
    t.same(count(p), n, "Undo removes the copy")
    select(p, "Workbench")
    press("details")
    p.fill("#instanceName", "Bench by the door")
    p.fill("#instanceNote", "Vice on the left")
    p.click("#saveMeta")
    settle(p)
    t.same(p.evaluate("id=>[instById(id).label,instById(id).note]", a["id"]), ["Bench by the door", "Vice on the left"], "Name")
    t.same(p.locator("#nearBar .cname").inner_text(), "Bench by the door", "the new name shows in the toolbar")
    b = inst(p, "Waste bin")
    click_cell(p, *b["grab"], shift=True)
    settle(p)
    press("group")
    t.ok(by_id(p, a["id"])["group"] and by_id(p, a["id"])["group"] == by_id(p, b["id"])["group"], "Group")
    press("ungroup")
    t.same([by_id(p, a["id"])["group"], by_id(p, b["id"])["group"]], [None, None], "Ungroup")
    p.keyboard.press("Escape")
    select(p, "Workbench")
    press("aside")
    t.same(by_id(p, a["id"])["placed"], False, "Put aside")
    undo(p)
    select(p, "Waste bin")
    press("delete")
    t.same([by_id(p, b["id"]), count(p)], [None, n - 1], "Delete removes it from the project")
    undo(p)
    t.same(count(p), n, "Undo brings a deleted object back")
    select(p, "Workbench")
    press("edit")
    t.ok(p.locator("#dlgModal").is_visible(), "Edit asks: this one or all of them")
    p.click("#dlgCancel")
    t.ok(p.locator("#objModal").is_visible(), "'All' opens the editor")
    p.click("#objModal .mf [data-close]")
    # something that needs attention puts a flag in the toolbar
    a = select(p, "Workbench")
    for _ in range(30):
        p.keyboard.press("Shift+ArrowUp")
        if p.locator("#nearBar .cflag").count():
            break
    settle(p)
    p.click("#nearBar .cflag")
    settle(p)
    t.ok(p.locator("#checkPop").is_visible() and p.locator("#reviewList .d-issue").count() > 0, "the flag opens the list of things to fix")
    t.ok(len(start["instances"]) == n, "object count unchanged by the whole run")


@check
def keyboard(t):
    p = t.page()
    example(p)
    a = select(p, "Workbench")
    start = p.evaluate(SAVED)
    where = lambda: [by_id(p, a["id"])[k] for k in ("x", "y")]
    for key, dx, dy in (("ArrowRight", 1, 0), ("ArrowDown", 0, 1), ("ArrowLeft", -1, 0), ("ArrowUp", 0, -1),
                        ("Shift+ArrowLeft", -5, 0), ("Shift+ArrowRight", 5, 0)):
        x, y = where()
        p.keyboard.press(key)
        t.same(where(), [x + dx, y + dy], f"{key} moves it")
    p.keyboard.press("ArrowRight")
    moved = p.evaluate(SAVED)
    p.keyboard.press("Control+z")
    t.same(where(), [a["x"], a["y"]], "Ctrl+Z undoes the last move")
    p.keyboard.press("Control+y")
    t.same(p.evaluate(SAVED), moved, "Ctrl+Y redoes it")
    select(p, "Workbench")                        # Undo and Redo let go of the selection
    p.keyboard.press("r")
    t.same(by_id(p, a["id"])["r"], (a["r"] + 1) % a["turns"], "R turns it")
    p.keyboard.press("p")
    t.same(by_id(p, a["id"])["pinned"], True, "P pins it")
    p.keyboard.press("p")
    t.same(by_id(p, a["id"])["pinned"], False, "P again unpins it")
    n = count(p)
    p.keyboard.press("Control+d")
    t.same(count(p), n + 1, "Ctrl+D copies it")
    p.keyboard.press("b")
    t.same(p.evaluate("state.instances.filter(i=>!i.placed).length"), 1, "B puts the selected copy aside")
    p.keyboard.press("Control+z")
    p.keyboard.press("Control+z")
    t.same(count(p), n, "Ctrl+Z twice removes the copy")
    select(p, "Workbench")
    p.keyboard.press("Escape")
    t.same([p.evaluate("selection.size"), p.evaluate("ui.selected")], [0, None], "Escape lets go of the selection")
    spot = p.evaluate(SAVED)
    p.keyboard.press("ArrowRight")
    t.same(p.evaluate(SAVED), spot, "arrows do nothing with nothing selected")


# ---------- adding and shaping objects ----------
@check
def add_from_library_and_simple_box(t):
    p = t.page()
    p.evaluate("n=>toStep(n)", 2)
    p.click("#btnLib")
    p.click('#libGrid [data-k="bench"]')
    p.fill("#libQty", "2")
    p.click("#libAdd")
    p.click("#libClose")
    settle(p)
    got = p.evaluate("()=>[state.types.map(t=>[t.name,t.qty]),state.instances.filter(i=>i.placed).length]")
    t.same(got, [[["Workbench", 2]], 2], "two benches from the library, on the floor")
    p.click("#simple")
    p.fill("#qname", "Parts trolley")
    p.fill("#qw", "1")
    p.fill("#qd", "0.5")
    p.fill("#qqty", "1")
    p.click("#qadd")
    settle(p)
    got = p.evaluate("()=>{const t=state.types[1];return t&&[t.name,t.qty,t.cells.length,t.access.length];}")
    t.same(got, ["Parts trolley", 1, 2, 4], "simple box: 1 x 0.5 m with 1 m clear in front")
    undo(p)
    t.same(p.evaluate("state.types.map(t=>t.name)"), ["Workbench"], "Undo takes the box back")


def paint_editor(p, squares):
    """Click squares of the editor's drawing board, given relative to the body's top-left."""
    ox, oy = p.evaluate("()=>{const s=[...ed.body].map(unkey);return [Math.min(...s.map(c=>c[0])),Math.min(...s.map(c=>c[1]))];}") \
        if p.evaluate("ed.body.size") else (4, 4)
    for x, y in squares:
        box, epx = p.locator("#edCanvas").bounding_box(), p.evaluate("ed.epx")
        p.mouse.click(box["x"] + (ox + x + 0.5) * epx, box["y"] + (oy + y + 0.5) * epx)


@check
def draw_and_edit_a_shape(t):
    p = t.page()
    p.evaluate("n=>toStep(n)", 2)
    p.click("#btnNewObj")
    p.fill("#edName", "Corner bench")
    p.fill("#edQty", "2")
    p.click("#edClear")
    paint_editor(p, [(0, 0), (1, 0), (2, 0), (0, 1)])
    p.click("#edTools [data-t=access]")
    paint_editor(p, [(1, 1), (2, 1)])
    p.click("#edSave")
    settle(p)
    shape = "()=>state.types.map(t=>[t.name,t.qty,t.cells.map(String).sort(),t.access.map(String).sort()])"
    t.same(p.evaluate(shape), [["Corner bench", 2, ["0,0", "0,1", "1,0", "2,0"], ["1,1", "2,1"]]], "an L shape is saved as drawn")
    t.same(p.evaluate("state.instances.filter(i=>i.placed).length"), 2, "both go on the floor")
    p.click("#bank [data-a=edit]")
    paint_editor(p, [(3, 0)])
    p.click("#edTools [data-t=erase]")
    paint_editor(p, [(0, 1)])
    p.click("#edSave")
    settle(p)
    t.same(p.evaluate(shape)[0][2], ["0,0", "1,0", "2,0", "3,0"], "editing: one square added, one erased")


@check
def edit_just_one_of_several(t):
    p = t.page()
    example(p)
    before = p.evaluate(SAVED)
    a = select(p, "Workbench", 1)
    more(p, "[data-a=edit]")
    p.click("#dlgOk")
    p.fill("#edName", "Low bench")
    p.click("#edSave")
    settle(p)
    names = p.evaluate("state.types.map(t=>[t.name,t.qty]).filter(x=>/bench/i.test(x[0]))")
    t.same(names, [["Workbench", 2], ["Low bench", 1]], "only the chosen one becomes a new object")
    now = by_id(p, a["id"])
    t.same([now["x"], now["y"], now["r"]], [a["x"], a["y"], a["r"]], "it stays where it was")
    t.ok(now["typeId"] != a["typeId"], "and it is the one that was chosen")
    undo(p)
    t.same(p.evaluate(SAVED), before, "one Undo puts it back with the others")


# ---------- jobs ----------
@check
def jobs_add_reorder_remove(t):
    p = t.page()
    example(p, "storage", step=4)
    p.click("#btnNewJob")
    card = p.locator("#jobs .card.job").last
    for name in ("Door", "Shelving", "Spill kit"):
        value = p.evaluate("n=>state.types.find(t=>t.name===n).id", name)
        card.locator("[data-a=add]").select_option(value)
        settle(p, 80)
    steps = "()=>state.jobs.length?state.jobs[0].steps.map(s=>typeById(s).name):null"
    t.same(p.evaluate(steps), ["Door", "Shelving", "Spill kit"], "three steps, in order")
    # a click on a step shows its buttons under the steps
    def press_on_step(k, action):
        card.locator(".chip").nth(k).click()
        card.locator(f".stepbar [data-a={action}]").click()
        settle(p)

    press_on_step(2, "earlier")
    t.same(p.evaluate(steps), ["Door", "Spill kit", "Shelving"], "a step moves earlier")
    press_on_step(0, "later")
    t.same(p.evaluate(steps), ["Spill kit", "Door", "Shelving"], "a step moves later")
    card.locator(".chip").nth(1).click()
    if card.locator(".chip").nth(1).get_attribute("aria-pressed") != "true":
        card.locator(".chip").nth(1).click()
    card.locator(".stepbar [data-a=remove]").click()
    settle(p)
    t.same(p.evaluate(steps), ["Spill kit", "Shelving"], "a step is removed")
    card.locator("[data-a=freq]").fill("7")
    card.locator("[data-a=freq]").press("Tab")
    settle(p)
    t.same(p.evaluate("state.jobs[0].freq"), 7, "times a shift")
    card.locator("[data-a=del]").click()
    p.click("#dlgOk")
    settle(p)
    t.same(p.evaluate("state.jobs.length"), 0, "the job is removed")
    undo(p)
    t.same(p.evaluate(steps), ["Spill kit", "Shelving"], "Undo brings the job back")


# ---------- project files ----------
@check
def save_and_open_a_project_file(t):
    p = t.page()
    example(p)
    select(p, "Workbench")
    more(p, "[data-a=details]")
    p.fill("#instanceName", "Named bench")
    p.fill("#instanceNote", "A note")
    p.click("#saveMeta")
    b = inst(p, "Waste bin")
    click_cell(p, *b["grab"], shift=True)
    more(p, "[data-a=group]")
    p.fill("#projName", "Bay for the file test")
    p.press("#projName", "Tab")
    settle(p)
    with tempfile.TemporaryDirectory() as tmp:
        tmp = pathlib.Path(tmp)
        with p.expect_download() as dl:
            menu(p, "#btnExport")
        t.ok(dl.value.suggested_filename.startswith("Bay_for_the_file_test_"), "the file is named after the project: " + dl.value.suggested_filename)
        saved_file = tmp / "project.json"
        dl.value.save_as(saved_file)
        want = p.evaluate(SAVED)

        fresh = t.page()

        def open_file(page, path):
            with page.expect_file_chooser() as fc:
                menu(page, "#btnImport")
            fc.value.set_files(str(path))
            settle(page, 300)

        open_file(fresh, saved_file)
        t.same(fresh.evaluate(SAVED), want, "the opened project is identical")

        text = saved_file.read_text(encoding="utf-8")
        bad = {"broken file": text[: len(text) // 2], "not a project": '{"hello": "world"}', "not even text": "\x00\x01PK\x03\x04"}
        for what, content in bad.items():
            path = tmp / "bad.json"
            path.write_text(content, encoding="utf-8")
            open_file(fresh, path)
            t.ok(fresh.locator("#dlgModal").is_visible(), f"{what}: a message appears")
            msg = fresh.locator("#dlgMsg").inner_text() if fresh.locator("#dlgModal").is_visible() else ""
            technical = [w for w in ("JSON", "token", "position", "Unterminated", "Expected", "undefined") if w in msg]
            t.ok(msg and not technical, f"{what}: the message is in plain words, got {msg!r}")
            if fresh.locator("#dlgModal").is_visible():
                fresh.click("#dlgOk")
            t.same(fresh.evaluate(SAVED), want, f"{what}: the project is left alone")


# ---------- site plan ----------
@check
def site_plan_and_scale(t):
    p = t.page()
    p.evaluate("n=>toStep(n)", 1)
    with tempfile.TemporaryDirectory() as tmp:
        path = pathlib.Path(tmp) / "plan.png"
        path.write_bytes(png(400, 300))
        with p.expect_file_chooser() as fc:
            p.click("#btnPlanLoad")
        fc.value.set_files(str(path))
        p.wait_for_function("state.bg&&ui.bgTool==='cal'")
        settle(p, 300)
    old = p.evaluate("({mpp:state.bg.mpp,cs:state.grid.cellSize,w:state.bg.w,h:state.bg.h})")
    t.same([old["w"], old["h"]], [400, 300], "the picture is loaded at its own size")
    p.mouse.click(*xy(p, 4, 8))
    p.mouse.click(*xy(p, 14, 8))
    p.wait_for_selector("#dlgInput", state="visible")
    p.fill("#dlgInput", "20")
    p.press("#dlgInput", "Enter")
    settle(p, 300)
    bg = p.evaluate("state.bg")
    pixels = 10 * old["cs"] / old["mpp"]          # picture pixels between the two clicks
    t.ok(abs(bg["mpp"] * pixels - 20) < 0.2, f"the two points are now 20 m apart: {bg['mpp'] * pixels:.2f} m")
    t.same(p.evaluate("ui.bgTool"), None, "the scale tool closes")


# ---------- view switches ----------
@check
def view_switches_and_look(t):
    p = t.page()
    example(p)
    shot = lambda: (settle(p), p.evaluate("cv.toDataURL().split(',')[1]"))[1]
    # count pixels: the dashes round an exclusion zone can shift a little from one redraw to the next
    changed = lambda a, b: p.evaluate(DIFF, [a, b])["n"]
    with tempfile.TemporaryDirectory() as tmp:
        path = pathlib.Path(tmp) / "plan.png"
        path.write_bytes(png(300, 200))
        p.evaluate("n=>toStep(n)", 1)
        with p.expect_file_chooser() as fc:
            p.click("#btnPlanLoad")
        fc.value.set_files(str(path))
        p.wait_for_function("state.bg&&ui.bgTool==='cal'")
        p.keyboard.press("Escape")
        p.evaluate("n=>toStep(n)", 3)
    settle(p, 400)
    t.same(p.evaluate("errorsOf(checkLayout()).length"), 0, "the layout used here has no conflicts (they hide the paths)")
    p.click("#btnView")
    for box, what in (("#optPaths", "Walking paths"), ("#optZones", "Bays"), ("#optPlan", "Site plan picture"),
                      ("#optAccess", "Operator spaces"), ("#optClear", "Largest clear area"), ("#optGrid", "Grid")):
        was = shot()
        p.click(box)
        t.ok(changed(was, shot()) > 2000, f"View > {what} changes the drawing")
        p.click(box)
        t.ok(changed(was, shot()) < 2000, f"View > {what} switched back gives the drawing as before")
    was = shot()
    p.select_option("#gridDensity", "5")
    t.ok(changed(was, shot()) > 2000, "View > Grid lines changes the drawing")
    p.click("#btnView")

    bright = "()=>getComputedStyle(document.body).backgroundColor"
    first = p.evaluate(bright)
    p.click("#btnView")
    p.click("#lookSeg [data-look=dark]")
    dark = p.evaluate(bright)
    p.reload()
    settle(p, 600)
    t.same([p.evaluate("document.documentElement.dataset.look"), p.evaluate(bright)], ["dark", dark], "dark survives a reload")
    p.keyboard.press("Escape")
    p.click("#btnView")
    p.click("#lookSeg [data-look=light]")
    p.reload()
    settle(p, 600)
    t.same([p.evaluate("document.documentElement.dataset.look"), p.evaluate(bright)], ["light", first], "light survives a reload")


# ---------- the picture ----------
# v8.1 wrote a small arrow or square on doors and windows. Leave it out (and note where it was).
# v8.1 with the wording and text colours that were changed on purpose, so everything else can be compared exactly
NEW_WORDS = """text=>{const f=CanvasRenderingContext2D.prototype.fillText,say={
"No modelled geometric conflicts. Verify real dimensions and site requirements.":"Everything fits on the drawing. Check real sizes and site rules.",
"Planning aid only. Not a safety certification. Staged objects are not on the floor.":"A planning aid, not a safety check. Objects that are put aside are not shown."};
CanvasRenderingContext2D.prototype.fillText=function(s,...r){const d=/^DRAFT \u00b7 (\\d+) unresolved/.exec(s);
  if(d)s=`Draft \u00b7 ${d[1]} thing${d[1]>1?'s':''} to fix, so the walking figures are left out.`;
  return f.call(this,say[s]||s,...r);};textOn=(0,eval)("("+text+")");}"""
NO_SYMBOLS = """()=>{window.symbols=[];const f=CanvasRenderingContext2D.prototype.fillText;
CanvasRenderingContext2D.prototype.fillText=function(s,x,y,...r){
  if(s==='\\u2194'||s==='\\u25a7'){const q=this.getTransform().transformPoint({x,y});if(this.canvas.id!=='grid')window.symbols.push([s,q.x,q.y]);return;}
  return f.call(this,s,x,y,...r);};}"""
# v8.1 kept shapes from the example before, and drew and measured with those: rotCache.clear() is what a fresh page does
BUILD = """async([kind,openings])=>{rotCache.clear();reseed(7);state.types=[];state.instances=[];state.jobs=[];state.rules=[];state.snapshots=[];await loadExample(kind);
  if(openings){reseed(21);for(const [key,x,y,r] of openings){const q=LIBRARY.find(p=>p.key===key),ty=libType(q,q.w,q.d,1,q.name);state.types.push(ty);
    syncInstances(ty,false);Object.assign(state.instances[state.instances.length-1],{x,y,r,placed:true,pinned:true});}refreshAll();}}"""
DIFF = """async([a,b])=>{const load=async s=>{const i=new Image();i.src='data:image/png;base64,'+s;await i.decode();return i;};
  const A=await load(a),B=await load(b);if(A.width!==B.width||A.height!==B.height)return {size:[[A.width,A.height],[B.width,B.height]]};
  const px=i=>{const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const g=c.getContext('2d');g.drawImage(i,0,0);return g.getImageData(0,0,i.width,i.height).data;};
  const x=px(A),y=px(B),out=[];for(let k=0;k<x.length;k+=4)if(x[k]!==y[k]||x[k+1]!==y[k+1]||x[k+2]!==y[k+2])out.push(k/4);
  return {size:null,n:out.length,at:out.slice(0,20000).map(i=>[i%A.width,Math.floor(i/A.width)])};}"""


def download_picture(p, before, name):
    p.click("#btnExportImg")
    p.wait_for_selector("#exPng", state="visible")
    if p.locator("#exSizes").count():   # new on purpose, and checked in library.py: v8.1 has no sizes on its sheet
        p.uncheck("#exSizes")
    if before:
        value = p.evaluate("()=>[...document.querySelector('#exBefore').options].map(o=>o.value).filter(Boolean).pop()||''")
        p.select_option("#exBefore", value)
        if p.locator("#exChanges").count():   # also new, and checked in saved.py
            settle(p, 150)
            p.uncheck("#exChanges")
    else:
        p.select_option("#exBefore", "")
    settle(p, 250)
    p.evaluate("window.symbols=[]")                   # only those in the downloaded picture, not the preview's
    with p.expect_download(timeout=20000) as dl:      # a big picture is slow on a busy computer
        p.click("#exPng")
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / name
    dl.value.save_as(path)
    p.click("#expModal .mf [data-close]")
    return path.read_bytes()


# Some things on the sheet are worded differently on purpose. For the comparison only, they are drawn in v8.1's
# words, and what was put back is noted, so everything else must still match to the pixel
OLD_WORDS = """()=>{window.reworded=new Set();const now=new Date(),date=now.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
  const swaps=[['Layout \u00b7 ','5S layout \u00b7 ','name'],['Made with the Layout Planner.','Generated with the 5S Layout Planner.','made with'],[date,now.toLocaleDateString(),'date'],['1 grid square =','1 grid cell =','grid square'],['gaps too narrow to use','dead space'],['between working spaces and round the things in the way','between operator spaces','working spaces']];
  const C=CanvasRenderingContext2D.prototype,back=s=>{s=String(s);for(const [a,b,name] of swaps)if(s.includes(a)){s=s.split(a).join(b);reworded.add(name||a);}return s;};
  for(const f of ['fillText','measureText']){const was=C[f];C[f]=function(s,...r){return was.call(this,back(s),...r);};}}"""


def compare_exports(t, cases, openings=None):
    old, new = t.page("reference/v8.1.html"), t.page()
    old.evaluate(NO_SYMBOLS)
    # new on purpose, and checked in results.py: exclusion zones over walkways (outlined, and said on the bottom line)
    new.evaluate("()=>{const all=checkLayout;checkLayout=m=>all(m).filter(i=>i.code!=='danger-walk');otherProblems=()=>'';}")   # the last is checked in newcomer.py
    old.evaluate(NEW_WORDS, new.evaluate("textOn.toString()"))
    # v8.1's big headline said which way one figure went. There is none now: the person says what the sheet is for (case_sheet.py)
    old.evaluate("()=>{const C=CanvasRenderingContext2D.prototype,was=C.fillText;C.fillText=function(s,x,y,...r){if(this.textAlign==='right'&&(y===42||y===68))return;return was.call(this,s,x,y,...r);};}")
    new.evaluate("()=>{ONE_DOOR.on=false;}")   # and a door is one piece (case_sheet.py)
    new.evaluate(OLD_WORDS)
    new.evaluate("()=>{noWalkWords=()=>false;}")   # new on purpose, and checked in saved.py: with no jobs, no words about walking
    new.evaluate("()=>{core.TRIP.apart=true;}")   # and walking counted leg by leg, as v8.1 did
    new.evaluate("()=>{NAME_FIT.on=false;}")   # long names on two lines are new on purpose (wall_lines.py has the printed pages)
    new.evaluate("()=>{FINE.on=false;}")   # and measured on the grid, as v8.1 did
    for kind, before in cases:
        name = f"{kind}{'-openings' if openings else ''}{'-before-after' if before else ''}"
        pics = []
        for p, who in ((old, "v8.1"), (new, "new")):
            p.evaluate(BUILD, [kind, openings])
            settle(p, 300)
            pics.append(download_picture(p, before, f"{name}-{who}.png"))
        said = new.evaluate("()=>{const s=[...reworded];reworded.clear();return s.sort();}")
        t.same(said, ["date", "gaps too narrow to use", "grid square", "made with", "name", "working spaces"], f"{name}: the new words are on it")
        size = png_size(pics[1])
        t.ok(size and size[0] >= 1100 and 500 <= size[1] <= 4000 and len(pics[1]) > 20000, f"{name}: a PNG of sensible size, {size}, {len(pics[1])} bytes")
        d = new.evaluate(DIFF, [base64.b64encode(x).decode() for x in pics])
        if d["size"]:
            t.ok(False, f"{name}: picture sizes differ (v8.1, new) {d['size']}; see {OUT}")
            continue
        extra = d["at"]
        if openings:
            # New on purpose: a window has a line of glass along it.
            # Anything that changed outside those openings is a failure.
            cell = new.evaluate("n=>{const b=contentBBox();return Math.max(6,Math.min(40,Math.floor((n>1?820:1400)/(b.x1-b.x0+1))));}", 2 if before else 1)
            wide = new.evaluate("()=>state.instances.filter(i=>typeOf(i).placement==='wall'&&!typeOf(i).passage).map(i=>getRots(typeOf(i))[i.r].w)")
            # v8.1 wrote its square 2 across and a little below each opening's top-left corner
            marks = sorted({(round(x - 2), round(y - min(cell - 2, 13))) for s, x, y in old.evaluate("window.symbols") if s == "\u25a7"})
            t.same(len(marks), len(wide), f"{name}: found the window and the roller door in the v8.1 picture")
            boxes = [(x, y, x + max(wide) * cell, y + cell) for x, y in marks]
            stray = [(x, y) for x, y in extra if not any(a - 2 <= x <= c + 2 and b - 2 <= y <= d_ + 2 for a, b, c, d_ in boxes)]
            t.ok(d["n"] < 20000 and not stray, f"{name}: nothing differs outside the window and roller door: {len(stray)} pixels, first {stray[:3]}; see {OUT}")
            print(f"     note: {name}: {d['n']} pixels differ from v8.1, all in the window and roller door; see {OUT}", flush=True)
        else:
            where = f", inside x {min(x for x, _ in extra)}-{max(x for x, _ in extra)}, y {min(y for _, y in extra)}-{max(y for _, y in extra)}" if extra else ""
            t.same(d["n"], 0, f"{name}: pixels that differ from v8.1's picture{where}; see {OUT}")


@check
def share_matches_v81(t):
    compare_exports(t, [("workshop", False), ("workshop", True), ("yard", False), ("yard", True), ("storage", False), ("storage", True)])


@check
def share_doors_and_windows(t):
    # a window, a door and a roller door in the walls of the workshop bay
    compare_exports(t, [("workshop", False)], openings=[["window", 22, 3, 0], ["pedestrian", 27, 3, 0], ["roller", 20, 20, 2]])


# ---------- touch ----------
@check
def touch_tap_and_drag(t):
    p = t.page(has_touch=True)
    example(p)
    touch = p.context.new_cdp_session(p)
    a = inst(p, "Workbench")
    p.touchscreen.tap(*xy(p, *a["grab"]))
    settle(p)
    t.same(p.evaluate("[...selection]"), [a["id"]], "a tap selects")
    before = p.evaluate(SAVED)
    spot = free_spot(p, a["id"])
    (x0, y0), (x1, y1) = xy(p, *a["grab"]), xy(p, spot[0] + a["off"][0], spot[1] + a["off"][1])

    def send(kind, x=None, y=None):
        touch.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [] if x is None else [{"x": x, "y": y}]})

    send("touchStart", x0, y0)
    for i in range(1, 11):
        send("touchMove", x0 + (x1 - x0) * i / 10, y0 + (y1 - y0) * i / 10)
    send("touchEnd")
    settle(p)
    now = by_id(p, a["id"])
    t.same([now["x"], now["y"]], spot, "a finger drag moves it to where the finger lifts")
    p.tap("#zoomFit")                              # Chromium drops the first tap after a scripted touch drag
    p.tap("#btnUndo")
    settle(p)
    t.same(p.evaluate(SAVED), before, "tapping Undo returns it")
    p.touchscreen.tap(*xy(p, *spot))
    settle(p)
    t.same(p.evaluate("selection.size"), 0, "a tap on empty floor lets go")


# ---------- running this file on its own ----------
def run_one(name):
    """One check in its own process, with its own browser."""
    from check import Tester
    from common import server
    from playwright.sync_api import sync_playwright
    fn = next(f for f in CHECKS if f.__name__ == name)
    t0 = time.time()
    with server() as base, sync_playwright() as pw:
        browser = pw.chromium.launch()
        t = Tester(browser, base)
        try:
            fn(t)
        except Exception as e:
            t.ok(False, "stopped: " + str(e)[:600])
        for p in t.pages:
            t.ok(not p.errors, f"no errors in the page: {p.errors[:2]}")
        browser.close()
    return name, t.good, t.bad, time.time() - t0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    word = "_".join(sys.argv[1:]).lower()
    names = [f.__name__ for f in CHECKS if word in f.__name__]
    good, bad, began = 0, 0, time.time()
    with ProcessPoolExecutor(max_workers=3) as pool:
        for name, g, b, secs in pool.map(run_one, names):
            good, bad = good + g, bad + len(b)
            print(f"{'FAIL' if b else 'ok  '} {name.replace('_', ' ')}  ({g} checks, {secs:.1f}s)")
            for what in b:
                print("     -", what)
    print(f"\n{good} checks pass" + (f", {bad} FAIL" if bad else "") + f"  in {time.time() - began:.0f}s")
    sys.exit(1 if bad or not names else 0)
