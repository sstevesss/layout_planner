"""Typed sizes against the grid: nothing may look like it fits when it would not.

    python tests/check.py sizes
"""
import json, pathlib, tempfile

from using import SAVED, STEP, by_id, click_cell, example, inst, menu, select, settle, undo
from common import more

CHECKS = []


def check(fn):
    fn.__name__ = "sizes_" + fn.__name__
    CHECKS.append(fn)
    return fn


# type name, cells across and deep, real size
TYPES = """()=>state.types.map(t=>[t.name,Math.max(...t.cells.map(c=>c[0]))+1,Math.max(...t.cells.map(c=>c[1]))+1,t.size?[t.size.w,t.size.d]:null])"""


def library(p, w, d, key="bench", add=True):
    p.click("#btnLib" if p.is_visible("#btnLib") else "#shelfMore")
    p.click(f'#libGrid [data-k="{key}"]')
    p.fill("#libW", str(w))
    p.fill("#libD", str(d))
    if add:
        p.click("#libAdd")
        if p.is_visible("#libClose"):   # v8.1 shuts the library itself
            p.click("#libClose")
        settle(p)


def box(p, name, w, d):
    p.click("#simple")
    p.fill("#qname", name)
    p.fill("#qw", str(w))
    p.fill("#qd", str(d))
    p.click("#qadd")
    settle(p)


def new_floor(p, length, width, cs, create=True):
    p.evaluate("n=>openSide(n)", 1)
    p.click("#btnNewArea")
    p.select_option("#naCS", cs)
    p.fill("#naL", str(length))
    p.fill("#naW", str(width))
    note = p.inner_text("#naNote")
    if create:
        p.click("#naCreate")
        settle(p)
    return note


def fresh(t):
    p = t.page()
    p.evaluate("n=>openSide(n)", 2)
    return p


@check
def too_small_in_v81_and_not_here(t):
    got = {}
    for path in ("reference/v8.1.html", "index.html"):
        p = t.page(path)
        p.evaluate("goStep(2)")
        library(p, 1.2, 0.7)
        got[path] = p.evaluate("()=>{const t=state.types[0],cs=state.grid.cellSize;return [cs,(Math.max(...t.cells.map(c=>c[0]))+1)*cs,(Math.max(...t.cells.map(c=>c[1]))+1)*cs];}")
    t.same(got["reference/v8.1.html"], [0.5, 1, 0.5], "v8.1 draws 1.2 x 0.7 m as 1 x 0.5 m: the fault")
    t.same(got["index.html"], [0.5, 1.5, 1], "here it takes 1.5 x 1 m")


@check
def every_library_item_is_big_enough(t):
    p = t.page()
    sizes = p.evaluate("$$('#naCS option').map(o=>+o.value)")
    t.same(sizes, [0.1, 0.25, 0.5, 1], "cell sizes offered")
    bad = p.evaluate("""sizes=>{const bad=[];for(const cs of sizes)for(const p of LIBRARY){const t=libType(p,p.w,p.d,1,p.name,cs);
      const w=(Math.max(...t.cells.map(c=>c[0]))+1)*cs,d=(Math.max(...t.cells.map(c=>c[1]))+1)*cs,at=p.name+' at '+cs;
      if(p.placement==='wall'){if(w!==Math.max(1,Math.round(p.w/cs))*cs||d!==cs)bad.push(at+': opening');}   // one square deep, as walls are
      else if(w<p.w-1e-9||d<p.d-1e-9)bad.push(at+': body');
      if(p.op&&t.access.length){const deep=(Math.max(...t.access.map(c=>c[1]))+1)*cs-d;if(deep<p.op-1e-9)bad.push(at+': operator space '+deep);}
      if(p.op&&p.key!=='window'&&!t.access.length)bad.push(at+': no operator space');
      if(p.ex){const back=-Math.min(...t.danger.map(c=>c[1]))*cs,side=-Math.min(...t.danger.map(c=>c[0]))*cs;if(back<p.ex-1e-9||side<p.ex-1e-9)bad.push(at+': exclusion zone');}}
      return bad;}""", sizes)
    t.same(bad, [], "nothing in the library is smaller than it says")
    # stated spaces that are not whole cells still round up
    got = p.evaluate("""()=>{const t=libType({key:'x',op:1.1,ex:0.6},1,1,1,'x',0.5);
      return [Math.max(...t.access.map(c=>c[1]))-1,-Math.min(...t.danger.map(c=>c[0]))];}""")
    t.same(got, [3, 2], "1.1 m of operator space is 3 cells, 0.6 m of exclusion zone is 2")


@check
def exact_sizes_stay_exact_and_floors_never_grow(t):
    p = t.page()
    t.same(p.evaluate("[cellsUp(1.5,0.5),cellsUp(0.3,0.1),cellsUp(0.7,0.1),cellsDown(0.3,0.1),cellsDown(0.7,0.1),cellsUp(1.2,0.5),cellsDown(7.3,0.5)]"),
           [3, 3, 7, 3, 7, 3, 14], "floating point does not add or lose a cell")
    bad = p.evaluate("""()=>{const bad=[];for(const cs of [0.1,0.25,0.5,1]){for(let k=1;k<=400;k++){const m=+(k*cs).toFixed(4);if(cellsUp(m,cs)!==k||cellsDown(m,cs)!==k)bad.push([m,cs]);}
      for(let mm=1000;mm<=30000;mm+=37){const m=mm/1000;if(cellsUp(m,cs)*cs<m-1e-9||cellsDown(m,cs)*cs>m+1e-9)bad.push(['odd',m,cs]);}}return bad.slice(0,5);}""")
    t.same(bad, [], "objects never smaller and floors never larger than typed")


@check
def new_floor_rounds_down_and_says_so(t):
    p = t.page()
    inside = "()=>{const c=state.grid.cells,n=state.grid.cols;const x=[],y=[];c.forEach((v,i)=>{if(v===1){x.push(i%n);y.push(Math.floor(i/n));}});return [Math.max(...x)-Math.min(...x)+1,Math.max(...y)-Math.min(...y)+1];}"
    note = new_floor(p, 7.3, 5.2, "0.5")
    t.ok("7.3 m is drawn as 7 m and 5.2 m as 5 m, so nothing looks like it fits when it doesn’t." in note, "says what is drawn: " + note)
    t.ok("Smaller squares follow real sizes more closely." in note, "points to smaller squares")
    t.same(p.evaluate(inside), [14, 10], "14 x 10 cells inside the walls")
    t.ok("7 × 5 m" in p.inner_text("body"), "the message gives the drawn size")
    note = new_floor(p, 7, 5, "0.25")
    t.ok("is drawn as" not in note and "Smaller squares" not in note, "nothing to say for an exact size on the finest grid: " + note)
    t.same(p.evaluate(inside), [28, 20], "exact size stays exact")
    new_floor(p, 0.6, 5, "1", create=False)
    p.click("#naCreate")
    settle(p)
    t.ok(p.locator("#areaModal").is_visible() and p.evaluate("state.grid.cellSize") == 0.25, "a floor under one square is refused")


@check
def card_label_and_live_lines(t):
    p = fresh(t)
    library(p, 1.2, 0.7, add=False)
    t.same(p.inner_text("#libTakes"), "Takes 1.5 × 1 m on the 0.5 m grid", "library line while typing")
    p.fill("#libW", "1.5")
    p.fill("#libD", "1")
    t.ok(not p.locator("#libTakes").is_visible(), "no line when the grid takes exactly that")
    p.click('#libGrid [data-k="pallet"]')
    t.same(p.inner_text("#libTakes"), "Takes 1.5 × 1.5 m on the 0.5 m grid", "the pallet's own size says so at once")
    p.fill("#libW", "")
    t.ok(not p.locator("#libTakes").is_visible(), "no line for an empty field")
    p.click("#libModal [data-close] >> nth=0")

    p.click("#simple")
    t.ok(not p.locator("#qTakes").is_visible(), "no line for the 2 x 1 m start")
    p.fill("#qw", "1.2")
    p.fill("#qd", "0.7")
    t.same(p.inner_text("#qTakes"), "Takes 1.5 × 1 m on the 0.5 m grid", "simple box line")
    p.fill("#qname", "Trolley")
    p.click("#qadd")
    settle(p)
    box(p, "Square box", 1, 0.5)
    cards = p.evaluate("$$('#bank .objsize').map(e=>e.textContent)")
    t.same(cards, ["1.2 × 0.7 m, takes 1.5 × 1 m on the grid, plus working space", "1 × 0.5 m plus working space"], "object cards")

    p.evaluate("n=>openSide(n)", 3)
    p.evaluate("()=>{const f=sizeLabel;window.labels=[];sizeLabel=(s,...a)=>{labels.push(s);f(s,...a);};}")
    a = select(p, "Trolley")
    t.ok("1.2 × 0.7 m" in p.evaluate("labels"), "the selected object's label gives the real size")
    p.evaluate("labels.length=0")
    p.keyboard.press("r")
    settle(p)
    t.ok(inst(p, "Trolley")["r"] != a["r"], "turned")
    want = "0.7 × 1.2 m" if inst(p, "Trolley")["r"] % 2 != a["r"] % 2 else "1.2 × 0.7 m"
    t.ok(want in p.evaluate("labels"), f"after turning the label reads {want}: {p.evaluate('labels')[-2:]}")


def paint(p, x, y):
    """Click one square of the editor, counted from the body's top-left."""
    ox, oy = p.evaluate("()=>{const s=[...ed.body].map(unkey);return [Math.min(...s.map(c=>c[0])),Math.min(...s.map(c=>c[1]))];}")
    b, epx = p.locator("#edCanvas").bounding_box(), p.evaluate("ed.epx")
    p.mouse.click(b["x"] + (ox + x + 0.5) * epx, b["y"] + (oy + y + 0.5) * epx)


@check
def editing_drops_or_sets_the_size(t):
    p = fresh(t)
    box(p, "Trolley", 1.2, 0.7)
    p.click("#bank [data-a=edit]")
    t.ok("real size 1.2 × 0.7 m" in p.inner_text("#edInfo"), "the editor shows the real size")
    p.fill("#edName", "Cart")
    p.click("#edSave")
    settle(p)
    t.same(p.evaluate(TYPES), [["Cart", 3, 2, [1.2, 0.7]]], "saving without redrawing keeps it")
    p.click("#bank [data-a=edit]")
    paint(p, 3, 0)
    t.ok("real size" not in p.inner_text("#edInfo"), "gone as soon as the shape is redrawn")
    p.click("#edSave")
    settle(p)
    t.same(p.evaluate(TYPES), [["Cart", 4, 2, None]], "a redrawn shape has no real size")
    p.click("#bank [data-a=edit]")
    p.fill("#edW", "0.9")
    p.fill("#edD", "0.6")
    p.click("#edFill")
    p.click("#edSave")
    settle(p)
    t.same(p.evaluate(TYPES), [["Cart", 2, 2, [0.9, 0.6]]], "the quick rectangle rounds up and remembers")
    undo(p)
    t.same(p.evaluate(TYPES), [["Cart", 4, 2, None]], "undo")
    undo(p)
    t.same(p.evaluate(TYPES), [["Cart", 3, 2, [1.2, 0.7]]], "undo brings the real size back")


@check
def size_survives_save_open_reload_copy_and_edit_one(t):
    p = fresh(t)
    library(p, 1.2, 0.7, add=False)
    p.fill("#libQty", "2")
    p.click("#libAdd")
    p.click("#libClose")
    settle(p)
    p.click("#bank [data-a=dup]")
    settle(p)
    want = [["Workbench", 3, 2, [1.2, 0.7]], ["Workbench (copy)", 3, 2, [1.2, 0.7]]]
    t.same(p.evaluate(TYPES), want, "a copy keeps it")
    p.click("#bank [data-a=del] >> nth=1")
    if p.locator("#dlgOk").is_visible():
        p.click("#dlgOk")
    undo(p)
    t.same(p.evaluate(TYPES), want, "delete and undo keeps it")
    with tempfile.TemporaryDirectory() as tmp:
        path = pathlib.Path(tmp) / "project.json"
        with p.expect_download() as dl:
            menu(p, "#btnExport")
        dl.value.save_as(path)
        data = json.loads(path.read_text(encoding="utf-8"))
        t.same([x.get("size") for x in data["types"]], [{"w": 1.2, "d": 0.7}] * 2, "written to the file")
        other = t.page()
        with other.expect_file_chooser() as fc:
            menu(other, "#btnImport")
        fc.value.set_files(str(path))
        settle(other, 300)
        t.same(other.evaluate(TYPES), want, "read back from the file")
        # sizes that cannot be true are left out
        for wrong in ({"w": 3, "d": 0.7}, {"w": -1.2, "d": 0.7}, {"w": "1.2", "d": 0.7}, {"w": 1.2}, {"w": 0.2, "d": 0.7}, 5):
            data["types"][0]["size"] = wrong
            got = other.evaluate("o=>deserialize(o).types.map(t=>t.size||null)", data)
            t.same(got, [None, {"w": 1.2, "d": 0.7}], f"a size of {wrong} is dropped")
    p.wait_for_timeout(900)
    p.reload()
    p.wait_for_timeout(500)
    t.same(p.evaluate(TYPES), want, "still there after a reload")
    p.evaluate("n=>openSide(n)", 3)
    select(p, "Workbench", 0)
    more(p, "[data-a=edit]")
    p.click("#dlgOk")
    p.fill("#edName", "Just this one")
    p.click("#edSave")
    settle(p)
    t.same(p.evaluate(TYPES)[-1], ["Just this one", 3, 2, [1.2, 0.7]], "edit just this one keeps it")


@check
def old_projects_are_unchanged(t):
    """A v8.1 project has no sizes, keeps its cells, and its saved Before is still comparable."""
    old = t.page("reference/v8.1.html")
    old.evaluate("""async()=>{await loadExample('workshop');goStep(2);}""")
    library(old, 1.2, 0.7)
    old.evaluate("()=>{state.instances.filter(i=>!i.placed).forEach(i=>autoPlace(i.id));saveSnapshot('Before',false);}")
    text = old.evaluate("JSON.stringify(serialize())")
    before = old.evaluate(SAVED)
    matches = "state.snapshots.map(s=>!!s.v8meta&&s.v8meta.fingerprint===fingerprint())"
    was = old.evaluate(matches.replace("fingerprint()", "v8Fingerprint()"))
    t.same(was[-1], True, "the Before just saved matches in v8.1")
    new = t.page()
    new.evaluate("s=>loadState(deserialize(JSON.parse(s)),{fit:true})", text)
    settle(new, 400)
    t.same(new.evaluate(SAVED), before, "the project is as it was, rounded-down bench included")
    t.ok('"size"' not in new.evaluate("JSON.stringify(serialize())"), "no sizes are made up")
    t.same(new.evaluate(matches), was, "saved layouts are marked as changed no more than in v8.1")
    # adding the field to a type must not change the fingerprint either
    new.evaluate("state.types.at(-1).size={w:1,d:0.5}")
    t.same(new.evaluate(matches), was, "size is not part of the fingerprint")


@check
def changing_cell_size(t):
    p = fresh(t)
    library(p, 1.2, 0.7)
    library(p, 1, 1, key="press")
    library(p, 1.2, 0.5, key="pedestrian")
    box(p, "Trolley", 1.2, 0.7)
    box(p, "Odd one", 1.2, 0.7)
    p.click("#bank .card.obj:has-text('Odd one') [data-a=edit]")
    p.click("[data-side='-1,0']")
    p.click("#edSave")
    settle(p)
    odd = p.evaluate("JSON.stringify([state.types[4].cells,state.types[4].access])")
    # (a door is one square deep, to match the wall, so it can be put in one on every grid)
    for cs, cells in (("1", [[2, 1], [1, 1], [1, 1], [2, 1]]), ("0.25", [[5, 3], [4, 4], [5, 1], [5, 3]]), ("0.5", [[3, 2], [2, 2], [2, 1], [3, 2]])):
        note = new_floor(p, 12, 8, cs)
        got = p.evaluate(TYPES)
        t.same([g[1:3] for g in got[:4]], cells, f"at {cs} m the measured ones are redrawn from their real size")
        t.same([g[3] for g in got[:4]], [[1.2, 0.7], [1, 1], [1.2, 0.5], [1.2, 0.7]], f"at {cs} m they keep the real size")
        same = p.evaluate("""cs=>[['bench',1.2,0.7],['press',1,1],['pedestrian',1.2,0.5]].every(([k,w,d],i)=>{const n=libType(LIBRARY.find(p=>p.key===k),w,d,1,'',cs),x=state.types[i];
          return ['cells','access','wall','danger'].every(f=>JSON.stringify(x[f]||[])===JSON.stringify(n[f]||[]));})""", float(cs))
        t.ok(same, f"at {cs} m: body, operator space and exclusion zone as if newly made")
        t.same(got[4][3], None, "a shape changed by hand keeps its cells and loses the real size")
        t.same(p.evaluate("JSON.stringify([state.types[4].cells,state.types[4].access])"), odd, "its cells are left alone")
        if cs == "1":
            t.ok("redrawn for the new cell size" in note and "The others are drawn in cells" in note, "the warning covers both: " + note)
    undo(p)
    t.same([p.evaluate("state.grid.cellSize"), p.evaluate(TYPES)[0]], [0.25, ["Workbench", 5, 3, [1.2, 0.7]]], "undo puts cells and sizes back")
