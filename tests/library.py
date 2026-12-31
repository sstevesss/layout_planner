"""The library, doors and windows, exact room sizes, and what the printed sheet says.

    python tests/check.py library
"""
import re

from using import STEP, example, settle

CHECKS = []


def check(fn):
    fn.__name__ = "library_" + fn.__name__
    CHECKS.append(fn)
    return fn


# key: width, depth, against a wall, exclusion zone, extra room for long material
NEW = {
    "tablesaw": (1, 1, False, 0, {"front": 2.4, "back": 2.4}),
    "bandsaw": (1, 1, False, 0, {"front": 1.5, "back": 1.5}),
    "drill": (0.5, 0.5, False, 0, None),
    "lathe": (1.5, 0.5, True, 0, None),
    "mitre": (1.5, 0.5, True, 0, {"left": 2, "right": 2}),
    "planer": (1, 0.5, False, 0, {"left": 2, "right": 2}),
    "extractor": (0.5, 0.5, False, 0, None),
    "compressor": (1, 0.5, False, 0, None),
    "timber": (2.5, 0.5, True, 0, None),
    "chest": (1, 0.5, False, 0, None),
    "bicycle": (2, 0.5, False, 0, None),
    "weld": (1.5, 1, False, 1, None),
}
SQUARES = [0.1, 0.25, 0.5, 1]
FLOOR = """([L,W,cs,m])=>{state.types=[];state.instances=[];state.jobs=[];state.rules=[];state.snapshots=[];state.grid=makeRectArea(L,W,cs,m,true);
  rotCache.clear();fitZoom();refreshAll();}"""
# where an object is, and what its squares are on
PLACED = """()=>state.instances.map(i=>{const t=typeOf(i),ro=getRots(t)[i.r],g=state.grid,at=([dx,dy])=>{const x=i.x+dx,y=i.y+dy;return x<0||y<0||x>=g.cols||y>=g.rows?0:g.cells[y*g.cols+x];};
  return {name:t.name,placed:i.placed,x:i.x,y:i.y,w:ro.w,h:ro.h,body:[...new Set(ro.cells.map(at))],access:t.access.length?[...new Set(ro.access.map(at))]:[],
    issues:checkLayout().filter(c=>c.ids.includes(i.id)).map(c=>c.code)};})"""
# every line written while the sheet is made
WORDS = """extra=>{const out=[],f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(s,...r){out.push(String(s));return f.call(this,s,...r);};
  try{composeExport({...exportOpts(),...extra});}finally{CanvasRenderingContext2D.prototype.fillText=f;}return out;}"""


def add(p, key, qty=1, w=None, d=None):
    p.click(f'#libGrid [data-k="{key}"]')
    if w:
        p.fill("#libW", str(w))
        p.fill("#libD", str(d))
    p.fill("#libQty", str(qty))
    p.click("#libAdd")


def shown(p):
    return p.eval_on_selector_all("#libGrid .libitem:not(.hidden)", "els=>els.map(e=>e.dataset.k)")


@check
def new_entries_at_every_square_size(t):
    p = t.page()
    for key, (w, d, wall, ex, clear) in NEW.items():
        e = p.evaluate("k=>LIBRARY.find(p=>p.key===k)||null", key)
        t.ok(e is not None, f"{key} is in the library")
        t.same([e["w"], e["d"], bool(e.get("wall")), e.get("ex", 0), e.get("clear")], [w, d, wall, ex, clear], f"{key}: size, wall, exclusion zone, long material")
        t.ok(e["desc"] and e["desc"].endswith(".") and "!" not in e["desc"], f"{key}: described plainly")
        for cs in SQUARES:
            got = p.evaluate("""([k,cs])=>{const p=LIBRARY.find(p=>p.key===k),t=libType(p,p.w,p.d,1,p.name,cs),span=(a,i)=>a.length?(Math.max(...a.map(c=>c[i]))-Math.min(...a.map(c=>c[i]))+1)*cs:0;
              return {w:span(t.cells,0),d:span(t.cells,1),front:t.access.length?(Math.max(...t.access.map(c=>c[1]))+1)*cs-span(t.cells,1):0,wall:(t.wall||[]).length,
                back:t.danger.length?-Math.min(...t.danger.map(c=>c[1]))*cs:0};}""", [key, cs])
            t.ok(got["w"] >= w - 1e-9 and got["d"] >= d - 1e-9 and got["w"] < w + cs and got["d"] < d + cs, f"{key} at {cs}: never smaller than {w} x {d}, got {got}")
            t.ok((got["front"] >= 1 - 1e-9) == bool(e["op"]) and bool(got["wall"]) == wall and got["back"] >= ex - 1e-9, f"{key} at {cs}: spaces {got}")


@check
def groups_and_search(t):
    p = t.page()
    p.evaluate("n=>openSide(n)", 2)
    p.click("#btnLib")
    t.same(p.eval_on_selector_all("#libGrid .libgroup", "els=>els.map(e=>e.textContent)"),
           ["Benches and storage", "Machines", "Vehicles and lifting", "Warehouse", "Safety and waste", "Doors and windows", "Goods in and out", "Between storeys", "Other"], "the groups")
    every = p.evaluate("LIBRARY.map(p=>p.key)")
    t.same(sorted(shown(p)), sorted(every), "everything is listed once")
    for words, want in (("saw", {"tablesaw", "bandsaw", "mitre"}), ("BIKE", {"bicycle"}), ("thickness", {"planer"}), ("door", {"door", "pedestrian", "doubleDoor", "roller", "window", "gate", "vehicleGate"}),
                        ("table saw", {"tablesaw"})):
        p.fill("#libSearch", words)
        t.same(set(shown(p)), want, f"search for {words}")
        t.ok(p.evaluate("libSel.key") in want, f"{words}: what is chosen is in view")
    t.same(p.eval_on_selector_all("#libGrid .libgroup:not(.hidden)", "els=>els.map(e=>e.textContent)"), ["Machines"], "empty headings are hidden")
    p.fill("#libSearch", "zzz")
    t.ok(not shown(p) and p.is_visible("#libNone") and p.is_disabled("#libAdd") and p.is_disabled("#libCustom"), "says nothing matches, and can't add")
    p.fill("#libSearch", "")
    t.same(len(shown(p)), len(every), "all back")
    p.fill("#libSearch", "lathe")
    p.press("#libSearch", "Enter")
    p.keyboard.press("Tab")
    t.same(p.evaluate("libSel.key"), "lathe", "Enter chooses the first match")
    p.keyboard.press("Escape")
    t.ok(not p.is_visible("#libModal"), "Escape closes")
    p.click("#btnLib")
    t.same(p.input_value("#libSearch"), "", "a fresh search next time")


@check
def one_that_does_not_fit_says_so(t):
    p = t.page()
    p.evaluate(FLOOR, [2, 2, 0.5, 1])
    p.evaluate("n=>openSide(n)", 2)
    p.click("#btnLib")
    add(p, "tablesaw")
    said = p.inner_text("#libAdded")
    t.ok("nowhere on this floor with room for Table saw and the space to keep clear" in said, f"says why: {said!r}")
    t.ok("amber" in p.get_attribute("#libAdded", "class"), "in amber")
    p.click("#libClose")
    t.ok("Table saw did not fit on the floor" in p.inner_text("#placeNote"), "and above the floor afterwards")


@check
def saws_come_with_their_space(t):
    p = t.page()
    p.evaluate("n=>openSide(n)", 2)
    p.click("#btnLib")
    for k, want in (("tablesaw", "Keeps 2.4 m clear in front and behind."), ("bandsaw", "Keeps 1.5 m clear in front and behind."),
                    ("mitre", "Keeps 2 m clear to the left and to the right."), ("planer", "Keeps 2 m clear to the left and to the right.")):
        p.click(f"#libGrid [data-k={k}]")
        t.ok(want in p.inner_text("#lib-room-says"), f"{k}: {p.inner_text('#lib-room-says')!r}")
        p.click("#libAdd")
    p.click("#libClose")
    t.same(p.evaluate("state.types.map(t=>t.clear)"), [{"front": 2.4, "back": 2.4}, {"front": 1.5, "back": 1.5}, {"left": 2, "right": 2}, {"left": 2, "right": 2}], "added with it")
    t.same(p.evaluate("checkLayout().filter(i=>i.code.startsWith('room')).map(i=>i.text)"), [], "nothing is in the way of them")


@check
def several_in_a_row(t):
    p = t.page()
    p.evaluate("n=>openSide(n)", 2)
    p.click("#btnLib")
    t.same(p.inner_text("#libClose"), "Cancel", "nothing added yet")
    add(p, "drill")
    t.ok(p.is_visible("#libModal"), "stays open")
    t.same(p.inner_text("#libAdded"), "Pillar drill added in the top left corner. Drag it to move it.", "says what was added, and where")
    t.ok("amber" not in p.get_attribute("#libAdded", "class"), "nothing to attend to")
    t.same(p.inner_text("#libClose"), "Done", "the way out is Done")
    add(p, "chest", 2)
    p.click("#libAdd")   # the same again, under a name of its own
    add(p, "pedestrian")
    t.same(p.inner_text("#libAdded"), "Added 1 × Pedestrian door. Click Done, then Place, then a wall.", "a door says what to do next")
    p.click("#libClose")
    t.ok(not p.is_visible("#libModal"), "Done closes")
    t.same(p.evaluate("state.types.map(t=>[t.name,t.qty])"), [["Pillar drill", 1], ["Tool chest", 2], ["Tool chest 2", 1], ["Pedestrian door", 1]], "all four added")
    p.click("#btnUndo")
    t.same(p.evaluate("state.types.length"), 3, "each is one undo")


def click_square(p, x, y):
    """Clicks the middle of a square of the floor with the mouse."""
    p.evaluate("([x,y])=>{lookTo(x*ui.px,y*ui.px);}", [x, y])
    box = p.locator("#grid").bounding_box()
    px = p.evaluate("ui.px")
    p.mouse.click(box["x"] + (x + 0.5) * px, box["y"] + (y + 0.5) * px)


@check
def doors_and_windows_on_all_four_walls(t):
    p = t.page()
    for cs in SQUARES:
        for key, button, width in (("door", "#btnAddDoor", 1), ("window", "#btnAddWindow", 2)):
            p.evaluate(FLOOR, [6, 5, cs, 3])
            p.evaluate("n=>openSide(n)", 1)
            p.click(button)
            t.same(p.evaluate("libSel.key"), key, f"{button} opens the library at it")
            t.ok(p.evaluate("(()=>{const l=document.querySelector('#libGrid').getBoundingClientRect(),b=document.querySelector('#libGrid .libitem.on').getBoundingClientRect();return b.top>=l.top-1&&b.bottom<=l.bottom+1;})()"),
                   "and it is in view")
            add(p, key, 4)
            t.ok(not p.is_visible("#libModal") and p.evaluate("!!ui.placing"), f"{key} at {cs}: ready to click a wall")
            n, m = p.evaluate("state.grid.cols"), p.evaluate("state.grid.rows")
            click_square(p, n // 2, m // 2)
            t.same(p.evaluate("state.instances.filter(i=>i.placed).length"), 0, f"{key} at {cs}: the middle of the room is not a wall")
            near = max(1, round(0.3 / cs))   # a click a little inside each wall
            for x, y in ((n // 2, 3 + near), (n - 4 - near, m // 2), (n // 2, m - 4 - near), (3 + near, m // 2)):
                click_square(p, x, y)
            got = p.evaluate(PLACED)
            t.same([g["placed"] for g in got], [True] * 4, f"{key} at {cs}: four in, one after another")
            long = max(1, round(width / cs))
            t.same([(g["w"], g["h"]) for g in got], [(long, 1), (1, long), (long, 1), (1, long)], f"{key} at {cs}: turned to suit each wall, one square deep")
            t.same([g["body"] for g in got], [[2]] * 4, f"{key} at {cs}: wholly in the wall")
            t.same([g["access"] for g in got], [[1] if key == "door" else []] * 4, f"{key} at {cs}: used from inside")
            t.same([g["issues"] for g in got], [[]] * 4, f"{key} at {cs}: nothing to fix")
            t.ok(not p.evaluate("!!ui.placing"), f"{key} at {cs}: finished")


@check
def doors_drag_along_and_round_a_corner(t):
    p = t.page()
    p.evaluate(FLOOR, [6, 5, 0.1, 3])
    p.evaluate("n=>openSide(n)", 1)
    p.click("#btnAddDoor")
    p.click("#libAdd")
    click_square(p, 34, 4)
    px, box = p.evaluate("ui.px"), p.locator("#grid").bounding_box()
    at = lambda x, y: (box["x"] + (x + 0.5) * px, box["y"] + (y + 0.5) * px)
    p.mouse.move(*at(34, 3))
    p.mouse.down()
    p.mouse.move(*at(34, 8))
    p.mouse.move(*at(8, 28), steps=12)
    p.mouse.up()
    g = p.evaluate(PLACED)[0]
    t.same([g["x"], g["w"], g["h"], g["body"], g["access"]], [3, 1, 10, [2], [1]], "dragged to the left wall, it turns and stays under the pointer")
    t.ok(abs(g["y"] + 5 - 28) <= 1, f"held by its middle: {g}")


@check
def doors_by_touch(t):
    p = t.page(has_touch=True)
    p.evaluate(FLOOR, [6, 5, 0.25, 3])
    p.evaluate("n=>openSide(n)", 1)
    p.click("#btnAddDoor")
    p.click("#libAdd")
    px, box = p.evaluate("ui.px"), p.locator("#grid").bounding_box()
    n, m = p.evaluate("state.grid.cols"), p.evaluate("state.grid.rows")
    p.touchscreen.tap(box["x"] + (n / 2) * px, box["y"] + (m - 5) * px)
    settle(p)
    g = p.evaluate(PLACED)[0]
    t.same([g["placed"], g["body"], g["access"]], [True, [2], [1]], "a tap near the bottom wall puts it in, facing inside")


@check
def thicker_openings_and_saved_deep_ones(t):
    p = t.page()
    p.evaluate(FLOOR, [6, 5, 0.25, 3])
    got = p.evaluate("""()=>{const d=LIBRARY.find(p=>p.key==='pedestrian'),deep=t=>Math.max(...t.cells.map(c=>c[1]))+1;
      return [deep(libType(d,1,0.5,1,'d',0.25)),deep(libType(d,1,1,1,'d',0.25))];}""")
    t.same(got, [1, 4], "one square deep, or as deep as typed for a thicker wall")
    # a door saved when they were two squares deep keeps its real size through a change of square size
    got = p.evaluate("""()=>{const d=LIBRARY.find(p=>p.key==='pedestrian'),old=libType({...d,d:0},1,0.5,1,'Old door',0.25);state.types.push(old);
      const before=[realSize(old)!==null,Math.max(...old.cells.map(c=>c[1]))+1];resizeTypes(0.5);return [before,old.size||null,old.cells.length];}""")
    t.same(got, [[True, 2], {"w": 1, "d": 0.5}, 2], "old doors are redrawn, not treated as changed by hand")


INSIDE = "()=>{const r=roomBox();return [r.x1-r.x0+1,r.y1-r.y0+1,state.grid.cellSize,state.grid.cols,state.grid.rows];}"


def floor_window(p, length, width, cs="0.5"):
    p.evaluate("n=>toStep(n)", 1)
    p.click("#btnNewArea2")
    p.select_option("#naCS", cs)
    p.fill("#naL", str(length))
    p.fill("#naW", str(width))


@check
def exact_room_sizes(t):
    p = t.page()
    floor_window(p, 6.2, 4.1)
    t.same(p.inner_text("#naExact").strip(), "Use 0.1 m squares: exact", "points to the squares that fit")
    p.click("#naUseExact")
    t.same([p.input_value("#naCS"), p.input_value("#naM"), p.inner_text("#naExact")], ["0.1", "10", ""], "chosen, with a metre of spare margin")
    t.ok("slower" in p.inner_text("#naNote"), "says it is slower")
    p.click("#naCreate")
    settle(p)
    t.same(p.evaluate(INSIDE), [62, 41, 0.1, 84, 63], "6.2 x 4.1 m as typed")
    floor_window(p, 7.25, 5)
    t.same(p.inner_text("#naExact").strip(), "Use 0.25 m squares: exact", "the largest that fits, not the finest")
    for length, width in ((6.23, 4.1), (7, 5)):
        p.fill("#naL", str(length))
        p.fill("#naW", str(width))
        t.same(p.inner_text("#naExact"), "", f"{length} x {width}: nothing to offer")
    p.select_option("#naCS", "1")
    p.fill("#naL", "7.5")
    p.fill("#naW", "5")
    t.same(p.inner_text("#naExact").strip(), "Use 0.5 m squares: exact", "0.5 for halves")
    # the drawing stops at 220 squares
    off = "document.querySelector('#naCS option[value=\"0.1\"]').disabled"
    p.fill("#naL", "30")
    p.fill("#naW", "10.3")
    t.same([p.evaluate(off), p.inner_text("#naExact")], [True, ""], "0.1 m is not offered for a 30 m floor")
    p.fill("#naL", "21.8")
    p.select_option("#naCS", "0.1")
    t.same([p.evaluate(off), p.input_value("#naM")], [False, "0"], "the largest floor it holds, with no spare margin")
    p.click("#naCreate")
    settle(p)
    t.same(p.evaluate(INSIDE), [218, 103, 0.1, 220, 105], "fits exactly")
    floor_window(p, 6, 4)
    p.fill("#naM", "7")
    p.select_option("#naCS", "0.1")
    t.same(p.input_value("#naM"), "7", "a margin someone typed is left alone")


@check
def fine_squares_elsewhere(t):
    p = t.page()
    p.evaluate(FLOOR, [6.2, 4.1, 0.1, 10])
    p.evaluate("n=>openSide(n)", 1)
    t.same(p.eval_on_selector("#brushSize option:nth-child(3)", "e=>e.textContent"), "3 squares (0.3 m)", "brushes say how wide")
    t.same(p.eval_on_selector_all("#brushSize option", "els=>els.map(e=>+e.value)"), [1, 2, 3, 5, 10, 20], "wider brushes")
    p.evaluate("n=>openSide(n)", 2)
    p.click("#btnNewObj")
    t.same(p.eval_on_selector_all("#edDepth option", "els=>els.map(e=>[e.textContent,+e.value])"), [["0.5 m", 5], ["1 m", 10], ["1.5 m", 15]], "operator space in metres")
    p.evaluate("closeModals()")
    p.click("#btnLib")
    add(p, "bench")
    p.click("#libClose")
    p.click("#zoomFit")
    settle(p)
    t.ok(p.evaluate("(()=>{const c=document.querySelector('#grid').getBoundingClientRect(),w=document.querySelector('#canvasWrap').getBoundingClientRect();return c.width<=w.width&&c.height<=w.height;})()"), "Fit fits")
    p.evaluate("n=>openSide(n)", 3)
    p.evaluate("()=>{const i=state.instances[0];pick([i.id]);updateSelTools();render();}")
    x = p.evaluate("state.instances[0].x")
    p.keyboard.press("Shift+ArrowRight")
    t.same(p.evaluate("state.instances[0].x"), x + 5, "Shift nudges five squares")


def sheet_layout(p, things, L=8, W=6, cs=0.5):
    """A floor with things at given squares. things: (library key, x, y, turn)."""
    p.evaluate(FLOOR, [L, W, cs, 2])
    p.evaluate("""things=>{for(const [key,x,y,r] of things){const q=LIBRARY.find(p=>p.key===key),ty=libType(q,q.w,q.d,1,uniqueName(q.name));state.types.push(ty);
      syncInstances(ty,false);Object.assign(state.instances[state.instances.length-1],{x,y,r,placed:true});}refreshAll();}""", things)


@check
def sizes_on_the_sheet(t):
    p = t.page()
    p.evaluate(FLOOR, [6.2, 4.1, 0.1, 10])
    p.evaluate("n=>openSide(n)", 2)
    p.click("#btnLib")
    add(p, "bench", 2, 1.2, 0.7)
    add(p, "bicycle", 2)
    add(p, "pedestrian")
    p.click("#libClose")
    p.evaluate("()=>{const i=state.instances.find(i=>typeOf(i).name==='Bicycle');i.placed=false;refreshAll();}")
    p.click("#btnExportImg")
    t.same([p.is_checked("#exSizes"), p.is_checked("#exGaps")], [True, False], "sizes on, gaps off")
    settle(p, 250)
    words = p.evaluate(WORDS, {})
    on = lambda name: p.evaluate("n=>[state.instances.filter(i=>typeOf(i).name===n&&i.placed).length,state.instances.filter(i=>typeOf(i).name===n&&!i.placed).length]", name)
    for name, size in (("Workbench", "1.2 × 0.7 m"), ("Bicycle", "2 × 0.5 m"), ("Pedestrian door", "1 m wide")):
        a, b = on(name)
        k = words.index("SIZES AND NUMBERS")
        row = words[words.index(name, k):][:3]
        t.same(row, [name, size, f"×{a}" + (f" (+{b} put aside)" if b else "")], f"row for {name}")
    t.same(on("Bicycle"), [1, 1], "one bicycle drawn and one put aside")
    t.ok("6.2 m" in words and "4.1 m" in words, "the room's length and width")
    bare = p.evaluate(WORDS, {"sizes": False})
    t.ok("SIZES AND NUMBERS" not in bare and "6.2 m" not in bare, "switched off, neither is there")
    a, b = p.evaluate("()=>[composeExport(exportOpts()).height,composeExport({...exportOpts(),sizes:false}).height]")
    t.ok(a > b, "they have their own room on the sheet")
    # one page of A4 landscape, however tall the sheet
    p.evaluate("()=>new Promise(done=>{const i=document.querySelector('#printImg');i.onload=done;i.src=composeExport(exportOpts()).toDataURL();})")
    pdf = p.pdf(prefer_css_page_size=True)
    t.same(len(re.findall(rb"/Type\s*/Page[^s]", pdf)), 1, "prints on one page")


# what the sheet draws: the gaps, and for each, the squares of it and what is at either end, found without findGaps
GAPS = """()=>{const c=document.createElement('canvas');c.width=state.grid.cols*40;c.height=state.grid.rows*40;
  return drawGaps(c.getContext('2d'),40,itemsFor(null,false)).map(g=>({across:g.across,from:g.from,n:g.n,text:g.text,line:g.lines[0],box:[g.box.x/40,g.box.y/40,g.box.w/40,g.box.h/40]}));}"""
FLOOR_MAP = """()=>{const g=state.grid,m=[];for(let y=0;y<g.rows;y++){m.push([]);for(let x=0;x<g.cols;x++)m[y].push(g.cells[y*g.cols+x]===1?'.':'#');}
  state.instances.filter(i=>i.placed&&typeOf(i).placement!=='wall').forEach((i,k)=>getRots(typeOf(i))[i.r].cells.forEach(([dx,dy])=>{m[i.y+dy][i.x+dx]=String.fromCharCode(65+k);}));return m;}"""


@check
def gaps_on_the_sheet(t):
    p = t.page()
    # an 8 x 6 m room of 0.5 m squares; inside the walls is x 3 to 18, y 3 to 14.  Bins are one square.
    sheet_layout(p, [["bin", 5, 8, 0], ["bin", 9, 8, 0], ["bin", 17, 3, 0]])
    got = {(g["across"], g["from"], g["line"], g["text"]) for g in p.evaluate(GAPS)}
    want = {
        # first bin: left wall 2 squares, the second bin 3, wall above 5 squares; below is 6 squares, 3 m: not shown
        (True, 3, 8, "1 m"), (True, 6, 8, "1.5 m"), (False, 3, 5, "2.5 m"),
        # second bin: above 5 squares; to the right 9 squares and below 6: 3 m or more, not shown
        (False, 3, 9, "2.5 m"),
        # third bin, in the corner but one square off the right wall
        (True, 18, 3, "0.5 m"),
    }
    t.same(sorted(got), sorted(want), "gaps worked out by hand")
    # and on a busier floor, every gap drawn is checked square by square
    for cs, floor in ((0.5, (8, 6)), (0.1, (6.2, 4.1))):
        p.evaluate(FLOOR, [*floor, cs, 2])
        p.evaluate("""()=>{reseed(3);for(const [k,q] of [['bench',1],['shelf',1],['cab',1],['tablesaw',1],['drill',1],['bin',2],['bicycle',2],['lathe',1]]){
          const p=LIBRARY.find(p=>p.key===k),t=libType(p,p.w,p.d,q,p.name);state.types.push(t);syncInstances(t);}
          state.instances.forEach(i=>{i.placed=false;});state.instances.forEach(i=>autoPlace(i.id));refreshAll();}""")   # first free spots: less tidy, so more gaps
        grid, gaps = p.evaluate(FLOOR_MAP), p.evaluate(GAPS)
        t.ok(len(gaps) >= 5, f"{cs}: {len(gaps)} gaps drawn")
        for g in gaps:
            at = lambda k: grid[g["line"]][k] if g["across"] else grid[k][g["line"]]
            run, ends = [at(k) for k in range(g["from"], g["from"] + g["n"])], (at(g["from"] - 1), at(g["from"] + g["n"]))
            t.ok(set(run) == {"."} and "." not in ends and any(e != "#" for e in ends), f"{cs}: {g['text']} runs between an object and something: {run} {ends}")
            t.ok(float(g["text"][:-2]) == round(g["n"] * cs, 3) and g["n"] * cs < 3, f"{cs}: {g['text']} is {g['n']} squares")
            x, y, w, h = g["box"]
            under = {grid[j][i] for j in range(int(y + 0.03), int(y + h - 0.03) + 1) for i in range(int(x + 0.03), int(x + w - 0.03) + 1)}
            t.same(under, {"."}, f"{cs}: the number for {g['text']} is on clear floor")
        over = [(a["text"], b["text"]) for i, a in enumerate(gaps) for b in gaps[i + 1:]
                if a["box"][0] < b["box"][0] + b["box"][2] - 0.01 and b["box"][0] < a["box"][0] + a["box"][2] - 0.01
                and a["box"][1] < b["box"][1] + b["box"][3] - 0.01 and b["box"][1] < a["box"][1] + a["box"][3] - 0.01]
        t.same(over, [], f"{cs}: no two numbers overlap")
    p.click("#btnExportImg")
    p.check("#exGaps")
    settle(p, 250)
    words = p.evaluate(WORDS, {})
    t.ok(any(re.fullmatch(r"[\d.]+ m", w) for w in words) and any("Gaps are measured" in w for w in words), "switched on in the window")


def compare(p):
    return p.evaluate("[document.querySelector('#exBefore').value,document.querySelector('#exBefore').selectedOptions[0].textContent]")


def share(p):
    p.click("#btnExportImg")
    p.wait_for_selector("#exPng", state="visible")
    settle(p, 200)


@check
def only_compared_with_what_was_chosen(t):
    for kind in ("workshop", "yard", "storage"):
        p = t.page()
        example(p, kind)
        share(p)
        t.same(compare(p), ["", "Nothing (single layout)"], f"{kind}: the example's own saved layout is not chosen for you")
    # a layout the planner saved by itself
    p = t.page()
    sheet_layout(p, [["bin", 5, 8, 0], ["bench", 9, 8, 0]])
    p.evaluate("""()=>{state.instances[0].x=6;saveSnapshot('Before optimise 09:15',true);state.instances[0].x=5;refreshAll();}""")
    share(p)
    t.same(compare(p)[0], "", "not chosen")
    options = p.eval_on_selector_all("#exBefore option", "els=>els.map(e=>e.textContent)")
    t.ok(any(re.fullmatch(r"Saved by the planner before a change, \d{1,2} \w{3,4}, \d\d:\d\d", o) for o in options), f"offered with a name and time that says so: {options}")
    t.same(p.inner_text("#exWarn"), "", "nothing to warn about")
    p.click("#expModal .mf [data-close]")
    # their own Before, with something wrong in it
    p.evaluate("()=>{state.instances[0].x=9;state.instances[0].y=8;refreshAll();}")
    p.evaluate("n=>openSide(n)", 3)
    p.click("#btnSaveBefore")
    p.evaluate("()=>{state.instances[0].x=5;refreshAll();}")
    share(p)
    t.same(compare(p)[1], "Saved: Current state (before)", "a Before they saved is compared")
    t.ok(p.inner_text("#exWarn").startswith("The ‘Before’ has") and "rough draft" in p.inner_text("#exWarn"), "says the Before has things to fix: " + p.inner_text("#exWarn"))
    t.ok(any(w.startswith("Draft") for w in p.evaluate(WORDS, {})), "as the sheet does")
    p.select_option("#exBefore", "")
    settle(p, 200)
    t.same(p.inner_text("#exWarn"), "", "without it, no warning")


@check
def old_projects_and_their_befores(t):
    old = t.page("reference/v8.1.html")
    old.evaluate("""async()=>{reseed(7);state.types=[];state.instances=[];state.snapshots=[];await loadExample('workshop');state.snapshots=[];saveSnapshot('Before',true);
      const i=state.instances.find(i=>i.placed&&!i.pinned);i.placed=false;}""")
    text = old.evaluate("JSON.stringify(serialize())")
    p = t.page()
    p.evaluate("s=>loadState(deserialize(JSON.parse(s)),{fit:true})", text)
    share(p)
    t.same(compare(p)[1], "Saved: Before", "a Before saved in v8.1 is still theirs")
    words = p.evaluate(WORDS, {"gaps": True})
    t.ok("SIZES AND NUMBERS (Current layout)" in words and any("× " in w for w in words), "an old project gets sizes from its squares")
