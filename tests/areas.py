"""Checks for job stops at named areas (where the work itself is).

Distances are worked out here, the long way, and compared with what the planner says. Choosing stops and drawing a new
area are done with real clicks, drags, keys and touch.

AREAS_OUT names a folder to keep pictures of the screens in.
"""
import heapq, json, os, pathlib, random

import math
from search import PUT, SETUP
from jobs import redo
from using import SAVED, drag_cells, settle, undo, xy

CHECKS = []
OUT = os.environ.get("AREAS_OUT")


def check(fn):
    CHECKS.append(fn)
    return fn


def shot(p, name):
    if OUT:
        pathlib.Path(OUT).mkdir(parents=True, exist_ok=True)
        p.screenshot(path=str(pathlib.Path(OUT) / f"{name}.png"))


# areas: [name, [[x, y], ...]] in floor squares. jobs: [name, [stop, ...], loop]; a stop is "#Area", "@Object" or "Type"
MAKE = """o=>{
  for(const [name,squares] of o.areas||[]){const z={id:uid(),name,color:ZONE_COLOURS[state.zones.length%8]};state.zones.push(z);
    for(const [x,y] of squares)state.grid.zones[y*state.grid.cols+x]=state.zones.length;}
  for(const [x,y] of o.walls||[])state.grid.cells[y*state.grid.cols+x]=2;
  const step=s=>s[0]==='#'?'#'+state.zones.find(z=>z.name===s.slice(1)).id:s[0]==='@'?'@'+state.instances.find(i=>nameOf(i)===s.slice(1)).id:state.types.find(t=>t.name===s).id;
  for(const [name,steps,loop] of o.jobs||[])state.jobs.push({id:uid(),name,color:JOB_COLOURS[state.jobs.length%8],freq:1,loop:!!loop,visible:true,steps:steps.map(step)});
  if(o.diag!==undefined)state.settings.diagonal=o.diag;
  markBase();refreshAll();}"""


def rect(x, y, w, h):
    return [[x + i, y + j] for j in range(h) for i in range(w)]


def build(t, boxes=(), put=(), L=8, W=6, cs=.5, aisle=0, step=4, **kw):
    """A walled floor. Squares 2,2 is the top left one inside the walls."""
    p = t.page(**{k: v for k, v in kw.items() if k in ("width", "height", "has_touch", "is_mobile")})
    p.evaluate(SETUP, {"L": L, "W": W, "cs": cs, "boxes": list(boxes), "aisle": aisle})
    for spot in put:
        p.evaluate(PUT, list(spot) + [False, 0])
    p.evaluate(MAKE, {k: kw[k] for k in ("areas", "walls", "jobs", "diag") if k in kw})
    p.evaluate("n=>{goStep(n);closeModals();}", step)
    settle(p)
    return p


MEASURE = """()=>{const e=core.evaluate(buildP());return {jobs:e.jobs.map(j=>j.cost===undefined?null:j.cost*state.grid.cellSize),
  lost:e.lostAreas.map(a=>[a.name,a.full]),far:e.unreachable.length};}"""


def measure(p):
    return p.evaluate(MEASURE)


GRID = """()=>{const g=state.grid,occ=[];for(const i of state.instances)if(i.placed)for(const [x,y] of getRots(typeOf(i))[i.r].cells)occ.push((i.y+y)*g.cols+i.x+x);
  return {cols:g.cols,rows:g.rows,cells:[...g.cells],zones:[...g.zones],occ,names:state.zones.map(z=>z.name),cs:g.cellSize,
    k:walkK(),diag:!!state.settings.diagonal};}"""


def stand(g, name):
    """The free square of the area nearest the middle of its floor, or None."""
    z = g["names"].index(name) + 1
    floor = [c for c in range(g["cols"] * g["rows"]) if g["zones"][c] == z and g["cells"][c] in (1, 3, 4)]
    if not floor:
        return None
    mx = sum(c % g["cols"] for c in floor) / len(floor)
    my = sum(c // g["cols"] for c in floor) / len(floor)
    occ = set(g["occ"])
    free = [c for c in floor if c not in occ]
    return min(free, key=lambda c: (round((c % g["cols"] - mx) ** 2 + (c // g["cols"] - my) ** 2, 6), c)) if free else None


def shortest(g, a, b):
    """Metres from square a to square b for a walker k squares wide, by a search written here. None if no way."""
    cols, rows, k, occ = g["cols"], g["rows"], g["k"], set(g["occ"])

    def valid(x, y):
        return 0 <= x and 0 <= y and x + k <= cols and y + k <= rows and all(
            g["cells"][(y + j) * cols + x + i] in (1, 3, 4) and (y + j) * cols + x + i not in occ for i in range(k) for j in range(k))

    def covers(c):
        x, y = c % cols, c // cols
        return [(x - i, y - j) for i in range(k) for j in range(k) if valid(x - i, y - j)]

    if a is None or b is None:
        return None
    goal, best = set(covers(b)), {q: 0 for q in covers(a)}
    heap = [(0, q) for q in best]
    heapq.heapify(heap)
    while heap:
        d, (x, y) = heapq.heappop(heap)
        if (x, y) in goal:
            return d / 20 * g["cs"]
        if d > best[(x, y)]:
            continue
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                if not (dx or dy) or (dx and dy and not (g["diag"] and valid(x + dx, y) and valid(x, y + dy))):
                    continue
                q = (x + dx, y + dy)
                if valid(*q) and d + (28 if dx and dy else 20) < best.get(q, 10 ** 9):
                    best[q] = d + (28 if dx and dy else 20)
                    heapq.heappush(heap, (best[q], q))
    return None


@check
def areas_distances_worked_out_the_long_way(t):
    measured = blocked = 0
    for seed in range(14):
        r = random.Random(seed)
        aisle, diag = (0 if seed % 3 else 1), bool(seed % 2)   # walker one or two squares wide
        inside = rect(2, 2, 16, 12)
        walls = r.sample(inside, 22)
        # two areas, one of them L-shaped, so its middle is not on it
        ax, ay, bx, by = r.randrange(2, 7), r.randrange(2, 7), r.randrange(11, 13), r.randrange(5, 8)
        first = rect(ax, ay, 2, 7) + rect(ax + 2, ay + 5, 4, 2)
        second = rect(bx, by, r.randrange(2, 6), r.randrange(2, 6))
        walls = [w for w in walls if w not in first[:3]]
        p = build(t, [["Box", 1, 1, 6]], areas=[["Bay", first], ["Frame", second]], walls=walls,
                  jobs=[["J", ["#Bay", "#Frame"], False]], aisle=aisle, diag=diag)
        # boxes on free squares, one of them on the middle of the second area
        g = p.evaluate(GRID)
        free = [s for s in inside if s not in walls]
        mid = stand(g, "Frame")
        spots = ([[mid % g["cols"], mid // g["cols"]]] if mid is not None else []) + r.sample(free, 6)
        spots = list({tuple(s): s for s in spots}.values())[:6]
        p.evaluate("s=>{s.forEach(([x,y],k)=>Object.assign(state.instances[k],{x,y,placed:true}));refreshAll();}", spots)
        g = p.evaluate(GRID)
        want = shortest(g, stand(g, "Bay"), stand(g, "Frame"))
        got = measure(p)["jobs"][0]
        if want is None:
            blocked += 1
            t.same(got, None, f"floor {seed}: no way there")
        else:
            measured += 1
            t.ok(got is not None and abs(got - want) < 1e-6, f"floor {seed} (walker {g['k']}, diagonal {diag}): {got} m, worked out {want} m")
        p.context.close()
        t.pages.remove(p)
    t.ok(measured >= 8, f"enough floors measured ({measured} measured, {blocked} blocked)")


@check
def areas_middle_moves_and_blocked_areas_are_said(t):
    p = build(t, [["Bench", 1, 1, 1], ["Lump", 3, 3, 1]], [["Bench", 0, 0]], areas=[["Car bay", rect(9, 5, 5, 3)]],
              jobs=[["Service", ["Bench", "#Car bay"], False]])
    g = p.evaluate(GRID)
    t.same([stand(g, "Car bay") % g["cols"], stand(g, "Car bay") // g["cols"]], [11, 6], "the middle square of the area")
    before = measure(p)["jobs"][0]
    path = p.evaluate("()=>{const e=ui.lastEval;return e.paths[0].legs[0].slice(-1)[0].slice(0,2);}")
    t.ok(math.dist(path, [11.5, 6.5]) < 1, f"the walk ends where a person reaches the middle of the area: {path}")
    # a 3 x 3 lump over the middle: people stand at the nearest square of the area still free
    p.evaluate(PUT, ["Lump", 8, 3, False, 0])
    settle(p)
    path = p.evaluate("()=>{const e=ui.lastEval;return e.paths[0].legs[0].slice(-1)[0].slice(0,2);}")
    t.ok(9 <= path[0] <= 9.75 and 5 <= path[1] <= 8, f"the stand square moved off the lump {path}")
    t.ok(measure(p)["jobs"][0] != before, "and the walk changed with it")
    # two stops in a row at the same area are no distance
    p.evaluate("()=>{const j=state.jobs[0];j.steps=[j.steps[1],j.steps[1]];refreshAll();}")
    t.same(measure(p)["jobs"][0], 0, "area to the same area is 0 m")
    p.evaluate("()=>{const j=state.jobs[0];j.steps=[state.types[0].id,j.steps[0]];refreshAll();}")

    def said(what, full, words):
        settle(p, 250)
        got = measure(p)
        t.same([got["jobs"][0], got["lost"]], [None, [["Car bay", full]]], what)
        t.ok("No walkable path" in p.inner_text(".jobdist") and words in p.inner_text(".jobdist"), f"{what}: the job says {p.inner_text('.jobdist')!r}")
        t.ok("to fix" in p.inner_text("#warnBtn"), f"{what}: counted as something to fix {p.inner_text('#warnBtn')!r}")
        p.click("#warnBtn")
        t.ok(words in p.inner_text("#reviewList"), f"{what}: the check list says so {p.inner_text('#reviewList')!r}")
        p.click("#reviewList button.d-where")
        t.ok(p.evaluate("!!ui.pointed") or full, f"{what}: and shows the squares")
        p.keyboard.press("Escape")

    # walled off
    p.evaluate("()=>{const g=state.grid;for(let x=8;x<=14;x++)for(const y of [4,8])g.cells[y*g.cols+x]=2;for(let y=4;y<=8;y++)for(const x of [8,14])g.cells[y*g.cols+x]=2;state.instances[1].placed=false;markBase();refreshAll();}")
    said("walled off", False, "The middle of ‘Car bay’ can’t be reached")
    shot(p, "blocked")
    # nothing of the area left to stand on: erased, then built on
    p.evaluate("()=>{state.grid.zones.fill(0);markBase();refreshAll();}")
    settle(p, 250)
    got = measure(p)
    t.same([got["jobs"][0], got["lost"]], [None, [["Car bay", True]]], "an area with no floor")
    t.ok("no free floor to stand on in ‘Car bay’" in p.inner_text(".jobdist"), f"erased: {p.inner_text('.jobdist')!r}")


def pick_setup(t, **kw):
    p = build(t, [["Bench", 2, 1, 2], ["Press", 2, 2, 1]], [["Bench", 0, 0], ["Press", 12, 8]],
              areas=[["Paint bay", rect(9, 3, 4, 3)]], jobs=[], **kw)
    p.click("#btnNewJob")
    settle(p)
    return p


STOPS = "()=>state.jobs[0].steps.map(s=>stopInfo(s).label)"
ZONES = "()=>state.zones.map(z=>[z.name,state.grid.zones.reduce((n,v)=>n+(state.zones[v-1]===z),0)])"


def click(p, x, y):
    p.mouse.click(*xy(p, x, y))
    settle(p, 60)


@check
def areas_chosen_by_clicking_and_from_the_list(t):
    p = pick_setup(t)
    click(p, 2, 2)
    click(p, 10, 4)
    click(p, 11, 5)   # the same area again: not a second stop
    t.same(p.evaluate(STOPS), ["Bench 1", "Paint bay"], "an object, then the floor of an area")
    click(p, 6, 9)
    t.ok("floor inside a named area" in p.inner_text("#toast"), f"bare floor outside an area: {p.inner_text('#toast')!r}")
    t.same(p.evaluate(STOPS), ["Bench 1", "Paint bay"], "and it is not a stop")
    # an object standing in the area wins over the area
    p.evaluate(PUT, ["Bench", 8, 2, False, 0])
    click(p, 10, 4)
    t.same(p.evaluate(STOPS)[-1], "Bench 2", "the object, not the area under it")
    click(p, 9, 3)
    t.same(p.evaluate(STOPS)[-1], "Paint bay", "the floor beside it is still the area")
    p.click("#pickUndo")
    settle(p)
    t.same(p.evaluate(STOPS), ["Bench 1", "Paint bay", "Bench 2"], "Undo last takes the area stop off")
    p.click("#pickDone")
    p.select_option("#jobs select[data-a=add]", label="Paint bay")
    settle(p)
    t.same(p.evaluate(STOPS)[-1], "Paint bay", "from the list")
    t.ok("Paint bay" in p.inner_text("#jobs .seq"), "a chip with the area's name")
    t.same(p.evaluate("usableJobs().length"), 1, "the job counts")
    t.ok(" m" in p.inner_text(".jobdist"), f"and is measured {p.inner_text('.jobdist')!r}")
    p.hover("#jobs [data-job]")
    settle(p)
    t.same(p.evaluate("ui.followMarks.flatMap(m=>m.nums).sort()"), [1, 2, 3, 4], "a number for every stop on the floor")
    p.click("#jobs .chip[data-k='1']")
    p.click("#jobs [data-a=change]")
    click(p, 14, 10)
    t.same(p.evaluate(STOPS)[1], "Press", "an area stop changed for an object")


@check
def areas_new_work_area_by_mouse_and_keys(t):
    p = pick_setup(t)
    click(p, 2, 2)
    had = p.evaluate(ZONES)
    p.click("#pickArea")
    t.ok("drag a box" in p.inner_text("#pickText"), f"the bar says what to do {p.inner_text('#pickText')!r}")
    p.keyboard.press("Escape")
    t.same([p.evaluate("!!ui.picking"), p.evaluate("!!ui.picking.box")], [True, False], "Esc cancels only the box")
    p.click("#pickArea")
    steps = p.evaluate("undoStack.length")
    drag_cells(p, (4, 6), (7, 8), hold=lambda: shot(p, "box-being-drawn"))
    settle(p)
    t.same(p.evaluate(ZONES), had + [["Work area 1", 12]], "a box becomes a named area")
    t.same(p.evaluate(STOPS), ["Bench 1", "Work area 1"], "and the stop")
    t.same(p.evaluate("undoStack.length"), steps + 1, "one undo step")
    t.same(p.evaluate("[!!ui.picking,!!ui.picking.box]"), [True, False], "choosing carries on")
    click(p, 14, 10)
    t.same(p.evaluate(STOPS)[-1], "Press", "the next click is a stop")
    shot(p, "new-area")
    undo(p)
    undo(p)
    t.same([p.evaluate(ZONES), p.evaluate(STOPS)], [had, ["Bench 1"]], "Undo takes the area and its stop together")
    redo(p)
    t.same([p.evaluate(ZONES), p.evaluate(STOPS)], [had + [["Work area 1", 12]], ["Bench 1", "Work area 1"]], "Redo brings both back")
    # Undo last straight after drawing takes the area as well
    p.click("#pickArea")
    drag_cells(p, (4, 10), (5, 11))
    settle(p)
    t.same(p.evaluate(ZONES)[-1], ["Work area 2", 4], "the next free number")
    p.click("#pickUndo")
    settle(p)
    t.same([p.evaluate(ZONES), p.evaluate(STOPS)], [had + [["Work area 1", 12]], ["Bench 1", "Work area 1"]], "Undo last takes a new area with it")
    # a single click is not a box
    p.click("#pickArea")
    click(p, 4, 10)
    t.same(len(p.evaluate(ZONES)), 2, "one click makes no area")
    # over another area: said, and Undo brings it back. Walls are not painted
    p.evaluate("()=>{const t=state.types.find(t=>t.name==='Press');t.zoneId=state.zones[0].id;t.zoneStrict=true;refreshAll();}")
    p.evaluate("()=>{const i=state.instances[2];Object.assign(i,{x:9,y:3});refreshAll();}")
    drag_cells(p, (8, 1), (12, 4))
    settle(p)
    said = p.inner_text("#toast")
    t.ok("covered" in said and "Paint bay" in said, f"covering another area is said: {said!r}")
    t.ok("Press must stay inside an area and is now outside it" in said, f"and what it puts outside its area: {said!r}")
    t.same(p.evaluate("[0,1,2,3,4,5,6,7,8,9,10,11,12,13].map(x=>state.grid.zones[state.grid.cols+x]).some(v=>v)"), False, "the wall is not painted")
    undo(p)
    t.same(p.evaluate(ZONES)[0], ["Paint bay", 12], "Undo gives the other area its squares back")
    # keyboard: arrows move the box, Shift sizes it, Enter makes it
    p.focus("#pickArea")
    p.keyboard.press("Enter")
    p.keyboard.press("ArrowDown")
    p.keyboard.press("ArrowDown")
    p.keyboard.press("Shift+ArrowRight")
    p.keyboard.press("Enter")
    settle(p)
    t.same([p.evaluate(ZONES)[-1], p.evaluate(STOPS)[-1]], [["Work area 2", 12], "Work area 2"], "made with the keyboard")


@check
def areas_renamed_and_deleted(t):
    p = build(t, [["Bench", 1, 1, 1]], [["Bench", 0, 0]], areas=[["Bay", rect(9, 5, 3, 3)], ["Frame", rect(4, 8, 2, 2)]],
              jobs=[["A", ["Bench", "#Bay", "#Frame", "#Bay"], True], ["B", ["#Bay", "Bench"], False]], step=1)
    p.fill("#zoneList input[type=text] >> nth=0", "Car bay")
    p.press("#zoneList input[type=text] >> nth=0", "Tab")
    p.click("#steps .step[data-step='4']")
    settle(p)
    t.same(p.evaluate(STOPS), ["Any Bench", "Car bay", "Frame", "Car bay"], "renamed everywhere")
    p.evaluate("$('#jobs .legs').open=true")
    t.ok("Car bay" in p.inner_text("#jobs .seq >> nth=0") and "Car bay" in p.inner_text("#jobs .legs >> nth=0"), "the chips and the legs use the new name")
    before = p.evaluate(SAVED)
    p.click("#steps .step[data-step='1']")
    p.click("#zoneList [data-a=del] >> nth=0")
    t.ok("3 job stops there will be taken out" in p.inner_text("#dlgModal"), f"asked first {p.inner_text('#dlgModal')!r}")
    p.click("#dlgOk")
    settle(p)
    t.same(p.evaluate("state.jobs.map(j=>j.steps.map(s=>stopInfo(s).label))"), [["Any Bench", "Frame"], ["Any Bench"]], "its stops went with it")
    t.ok("3 job stops there taken out" in p.inner_text("#toast"), f"and it says so {p.inner_text('#toast')!r}")
    undo(p)
    t.same(p.evaluate(SAVED), before, "one Undo brings the area and the stops back")
    redo(p)
    t.same(p.evaluate("state.jobs.map(j=>j.steps.length)"), [2, 1], "Redo")


@check
def areas_save_reload_files_and_damage(t):
    p = build(t, [["Bench", 1, 1, 1]], [["Bench", 0, 0]], areas=[["Bay", rect(9, 5, 3, 3)]], jobs=[["A", ["Bench", "#Bay"], True]])
    saved, walk = p.evaluate(SAVED), measure(p)["jobs"]
    t.ok(saved["jobs"][0]["steps"][1] == "#" + saved["zones"][0]["id"], "saved as # and the area's id")
    settle(p, 1500)
    p.reload()
    p.wait_for_function("!!state && state.jobs.length === 1")
    p.evaluate("closeModals()")
    t.same([p.evaluate(SAVED), measure(p)["jobs"]], [saved, walk], "after a reload")
    p.evaluate("o=>{const s=deserialize(JSON.parse(JSON.stringify(o)));loadState(s);}", saved)
    t.same([p.evaluate(SAVED), measure(p)["jobs"]], [saved, walk], "through a file")
    # stops at areas that are not there, and odd values, are dropped and nothing breaks
    odd = json.loads(json.dumps(saved))
    odd["jobs"][0]["steps"] += ["#nothere", "#", "##" + saved["zones"][0]["id"], 7, None, {}]
    got = p.evaluate("o=>deserialize(o).jobs[0].steps", odd)
    t.same(got, saved["jobs"][0]["steps"], "damaged stops are dropped")
    # a type whose id happens to start with # is still a type
    odd = json.loads(json.dumps(saved))
    zid, tid = odd["zones"][0]["id"], odd["types"][0]["id"]
    text = json.dumps(odd).replace(f'"{tid}"', f'"#{zid}"')
    got = p.evaluate("o=>{loadState(deserialize(JSON.parse(o)));return state.jobs[0].steps.map(s=>stopInfo(s).label);}", text)
    t.same(got, ["Any Bench", "Any Bench"], "no clash between a type id and an area stop")


@check
def areas_saved_layouts_and_what_changed(t):
    p = build(t, [["Bench", 1, 1, 1]], [["Bench", 0, 0]], areas=[["Bay", rect(9, 5, 3, 3)]], jobs=[["A", ["Bench", "#Bay"], False]], step=3)
    p.evaluate("()=>{saveSnapshot('Then');}")
    settle(p, 300)
    then = p.evaluate("ui.snapStats[state.snapshots[0].id].total")
    t.ok(then and then > 0, "the saved layout is measured")
    p.evaluate("()=>{pushUndo();state.zones[0].name='Car bay';state.jobs[0].steps=[state.types[0].id];refreshAll();}")
    settle(p, 300)
    lines = p.evaluate("changeLines('snap:'+state.snapshots[0].id,'current')")
    t.ok("Named area Bay is now Car bay" in lines and "Jobs changed: A (stops)" in lines, f"what changed {lines}")
    p.evaluate("previewSnapshot(state.snapshots[0].id)")
    settle(p, 300)
    t.same(p.evaluate("inLayout(looking(),()=>state.jobs[0].steps.map(s=>stopInfo(s).label))"), ["Any Bench", "Bay"], "looking at it: the area as it was")
    t.same(p.evaluate("ui.lastEval.total"), then, "and measured the same")
    shot(p, "looking-at-saved")
    p.evaluate("exitPreview()")
    p.evaluate("()=>{restoreSnapshot(state.snapshots[0].id);}")
    p.click("#dlgOk")
    settle(p, 300)
    t.same(p.evaluate(STOPS), ["Any Bench", "Bay"], "restored")


SEARCH = """([limit,seed])=>{const now=performance.now;performance.now=()=>0;try{reseed(seed);const P=prepare();P.goal='walk';
  const f=P.jobs.reduce((s,j)=>s+j.freq,0);
  P.params={moveWeight:0,...EFFORT.quick,fromCurrent:true,zoneW:f*4/state.grid.cellSize,ruleW:f*10,tidyW:.05*f,lambda:.5*f,limit,goal:'walk',ms:1e9};
  const r=(limit?few().search(P,null):core.optimise(P,null)).results[0];
  const map={};P.ids.forEach((id,k)=>{if(r.PL[k])map[id]={x:r.X[k],y:r.Y[k],r:r.R[k]};});
  return {map,total:r.cost*state.grid.cellSize,unreach:r.unreach};}finally{performance.now=now;}}"""


@check
def areas_search_brings_tools_to_the_work(t):
    for limit in (0, 1):
        p = build(t, [["Trolley", 1, 1, 1], ["Bin", 2, 2, 1]], [["Trolley", 0, 0], ["Bin", 4, 8]],
                  areas=[["Bay", rect(12, 7, 3, 3)]], jobs=[["A", ["Trolley", "#Bay"], True]])
        before = measure(p)["jobs"][0]
        found = p.evaluate(SEARCH, [limit, 3])
        p.evaluate("m=>{state.instances.forEach(i=>Object.assign(i,m[i.id]));refreshAll();}", found["map"])
        after = measure(p)
        what = f"moving at most {limit}" if limit else "the ordinary search"
        t.ok(found["unreach"] == 0 and after["jobs"][0] < before / 3, f"{what}: the tool went to the work ({before} -> {after['jobs'][0]} m)")
        t.ok(abs(found["total"] - after["jobs"][0]) < 1e-6, f"{what}: the figure offered is the measured one {found['total']} {after['jobs'][0]}")
        # nothing is stood on the work to move where people stand
        covered = p.evaluate("""()=>{const z=state.grid.zones,c=state.grid.cols,[x,y]=[13,8];
          return state.instances.some(i=>getRots(typeOf(i))[i.r].cells.some(([dx,dy])=>i.x+dx===x&&i.y+dy===y));}""")
        t.ok(not covered, f"{what}: the middle of the area is left free")
    # through the page, with the worker, and with a limit
    p = build(t, [["Trolley", 1, 1, 1], ["Bin", 2, 2, 1]], [["Trolley", 0, 0], ["Bin", 4, 8]],
              areas=[["Bay", rect(12, 7, 3, 3)]], jobs=[["A", ["Trolley", "#Bay"], True]], step=5)
    for limit in ("1", "0"):
        p.select_option("#mayMove", limit)
        p.click("#btnOptimise")
        p.wait_for_function("!ui.worker && !!ui.results && !ui.results.stale", timeout=120000)
        t.ok(p.evaluate("ui.results.list.length>0 && ui.results.list[0].blocked===0"), f"limit {limit}: found through the page")


@check
def areas_on_the_sheet(t):
    p = build(t, [["Bench", 1, 1, 1]], [["Bench", 0, 0]], areas=[["Car bay", rect(9, 5, 3, 3)]], jobs=[["Service", ["Bench", "#Car bay"], True]])
    got = p.evaluate("""()=>{const texts=[],f=CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText=function(s,...a){texts.push(String(s));return f.call(this,s,...a);};
      const o={main:'current',before:null,title:'T',paths:true,zones:true,grid:true,plan:false,legend:true,clear:false,sizes:false,gaps:false,changes:false};
      try{const c=composeExport(o);return {texts,url:c.toDataURL()};}finally{CanvasRenderingContext2D.prototype.fillText=f;}}""")
    words = " | ".join(got["texts"])
    t.ok("Car bay" in words and "Service" in words and "m walking per shift" in words, f"the sheet names the area and gives the walk {words[:300]}")
    if OUT:
        import base64
        pathlib.Path(OUT, "sheet.png").write_bytes(base64.b64decode(got["url"].split(",")[1]))


@check
def areas_new_work_area_by_touch_on_a_phone(t):
    p = build(t, [["Bench", 2, 1, 1]], [["Bench", 0, 0]], L=6, W=8, width=390, height=844, has_touch=True, is_mobile=True, jobs=[])
    p.tap("#btnNewJob")
    settle(p, 300)
    p.locator("#grid").scroll_into_view_if_needed()
    p.tap("#pickArea")
    settle(p, 300)
    shot(p, "phone-box-ready")
    a, b = xy(p, 4, 6), xy(p, 8, 10)
    cdp = p.context.new_cdp_session(p)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": a[0], "y": a[1]}]})
    for k in range(1, 9):
        cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": a[0] + (b[0] - a[0]) * k / 8, "y": a[1] + (b[1] - a[1]) * k / 8}]})
    shot(p, "phone-box-drawing")
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    settle(p, 300)
    t.same(p.evaluate(ZONES), [["Work area 1", 25]], "a finger drags the box")
    t.same(p.evaluate(STOPS), ["Work area 1"], "and it is the stop")
    p.touchscreen.tap(*xy(p, 2, 2))
    settle(p, 300)
    t.same(p.evaluate(STOPS), ["Work area 1", "Bench"], "choosing carries on by touch")
    wide = p.evaluate("[document.documentElement.scrollWidth,...[...document.querySelectorAll('#pickBar button')].map(b=>b.getBoundingClientRect().right)]")
    t.ok(max(wide) <= 390, f"the bar fits the phone {wide}")
    shot(p, "phone")


@check
def areas_screens_light_and_dark(t):
    for width, look in ((1440, "light"), (1440, "dark"), (1024, "light"), (1024, "dark"), (390, "dark")):
        p = build(t, [["Bench", 2, 1, 1], ["Press", 2, 2, 1]], [["Bench", 0, 0], ["Press", 12, 8]], width=width,
                  height=844 if width == 390 else 800, areas=[["Car bay", rect(8, 4, 5, 4)]],
                  jobs=[["Service", ["Bench", "#Car bay", "Press"], True]])
        p.evaluate("l=>{document.documentElement.dataset.look=l;markBase();showLook();}", look)
        p.click("#jobs [data-a=pick]")
        settle(p, 300)
        shot(p, f"{look}-{width}-picking")
        over = p.evaluate("""()=>{const bar=$('#pickBar').getBoundingClientRect();
          return [...$$('#pickBar button')].filter(b=>b.offsetParent).filter(b=>{const r=b.getBoundingClientRect();return r.right>bar.right+1||r.bottom>bar.bottom+1;}).length;}""")
        t.same(over, 0, f"{width} {look}: the buttons stay inside the bar")
        p.click("#pickArea")
        settle(p)
        shot(p, f"{look}-{width}-box")


@check
def areas_old_project_opens_and_measures_the_same(t):
    old, new = t.page("reference/v8.1.html"), t.page()
    for kind in ("workshop", "yard"):
        old.evaluate("async k=>{reseed(7);state.types=[];state.instances=[];state.jobs=[];state.rules=[];state.snapshots=[];await loadExample(k);rotCache.clear();}", kind)
        saved = old.evaluate(SAVED)
        got = "()=>{if(core.TRIP)core.TRIP.apart=true;   /* leg by leg, as v8.1 did */ const e=core.evaluate(buildP());return [e.total,e.jobs.map(j=>j.cost)];}"
        want = old.evaluate(got)
        new.evaluate("o=>{loadState(deserialize(o));}", saved)
        t.same(new.evaluate(got), want, f"{kind}: a file from the earlier version measures the same")
        t.same(new.evaluate("state.jobs.map(j=>j.steps)"), [j["steps"] for j in saved["jobs"]], f"{kind}: with the same stops")
