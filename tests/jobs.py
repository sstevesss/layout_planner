"""Checks on the Jobs step: clicking the stops on the floor, plain names, changing the order, following one job,
legs, how often, and clicks that must not be lost. Real clicks, drags, keys and touch; `state` is mostly only read.

JOBS_OUT names a folder to keep pictures of the screens in.
"""
import json, os, pathlib, re

from using import SAVED, STEP, click_cell, drag_cells, settle, undo, xy

CHECKS = []
OUT = os.environ.get("JOBS_OUT")
LOAD = """async kind=>{reseed(7);state.types=[];state.instances=[];state.jobs=[];state.rules=[];state.snapshots=[];await loadExample(kind);}"""
NINE = [("Door", 0), ("Parts rack", 0), ("Workbench", 0), ("Hydraulic press", 0), ("Workbench", 0),
        ("Parts washer", 0), ("Workbench", 1), ("Parts rack", 1), ("Door", 0)]


def check(fn):
    CHECKS.append(fn)
    return fn


def redo(p):
    p.click("#btnRedo")
    settle(p)


def shot(p, name):
    if OUT:
        pathlib.Path(OUT).mkdir(parents=True, exist_ok=True)
        p.screenshot(path=str(pathlib.Path(OUT) / f"{name}.png"))


def workshop(t, **kw):
    """The workshop example with two racks, three benches and no jobs, on the Jobs step."""
    p = t.page(**kw)
    p.evaluate(LOAD, "workshop")
    p.evaluate("()=>{state.jobs=[];state.rules=[];refreshAll();openSide(4);closeModals();}")
    p.evaluate("()=>{window.presses=0;window.addEventListener('pointerdown',()=>window.presses++,true);}")
    settle(p)
    return p


def cell_of(p, name, k=0):
    """A square of that object a hand could press, as floor coordinates."""
    return p.evaluate("""([n,k])=>{const t=state.types.find(t=>t.name===n),i=state.instances.filter(i=>i.typeId===t.id)[k],ro=getRots(t)[i.r];
      const c=ro.cells[Math.floor(ro.cells.length/2)];return [i.x+c[0],i.y+c[1]];}""", [name, k])


def floor(p, name, k=0, tap=False):
    at = xy(p, *cell_of(p, name, k))
    p.touchscreen.tap(*at) if tap else p.mouse.click(*at)
    settle(p, 60)


STEPS = "(k=0)=>state.jobs[k]?state.jobs[k].steps.map(s=>stopInfo(s).label):null"


def stops(p, k=0):
    return p.evaluate(STEPS, k)


def card(p, k=0):
    return p.locator("#jobs .card.job").nth(k)


def chip(p, step, job=0):
    return card(p, job).locator(".chip").nth(step)


def bar(p, what, job=0):
    return card(p, job).locator(f".stepbar [data-a={what}]")


def job_of(p, names, **kw):
    """A job made by clicking these on the floor."""
    p.click("#btnNewJob")
    for n in names:
        floor(p, *n, **kw)
    p.click("#pickDone")
    settle(p)


DRAWN = """()=>{const out=[],f=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText=function(s,...r){out.push(String(s));return f.call(this,s,...r);};
  try{render();}finally{CanvasRenderingContext2D.prototype.fillText=f;}return out;}"""


def on_screen(p):
    """Every word the page shows, with its tooltips and lists."""
    return p.evaluate("""()=>document.body.innerText+[...document.querySelectorAll('option,[title],[aria-label]')]
      .map(e=>' '+(e.tagName==='OPTION'?e.textContent:(e.title||'')+' '+(e.getAttribute('aria-label')||''))).join('')""")


# ---------- clicking the stops ----------
@check
def jobs_nine_stops_in_twelve_clicks(t):
    p = workshop(t)
    canvas = p.locator("#grid").bounding_box()
    p.click("#btnNewJob")
    settle(p)
    t.same(p.evaluate("document.activeElement.dataset.a"), "name", "the new job's name is ready to type")
    t.ok(p.is_visible("#pickBar") and not p.is_visible("#toolbar"), "the toolbar's place says what to do")
    now = p.locator("#grid").bounding_box()
    t.ok(all(abs(now[k] - canvas[k]) < 1 for k in canvas), f"and the floor does not move: {canvas} then {now}")
    t.ok("Job 1: click each stop in order. 0 stops" in p.inner_text("#pickBar"), p.inner_text("#pickBar"))
    for n in NINE:
        floor(p, *n)
    shot(p, "picking")
    t.ok("9 stops" in p.inner_text("#pickBar"), "the stops are counted")
    p.click("#pickDone")
    settle(p)
    clicks = p.evaluate("window.presses")
    print(f"     note: a nine-stop job from nothing took {clicks} clicks", flush=True)
    t.ok(clicks <= 12, f"{clicks} clicks for nine stops")
    t.same(stops(p), ["Door", "Parts rack 1", "Workbench 1", "Hydraulic press", "Workbench 1", "Parts washer", "Workbench 2", "Parts rack 2", "Door"], "the very objects clicked")
    t.ok(p.is_visible("#toolbar") and not p.is_visible("#pickBar"), "Done brings the toolbar back")
    t.ok(p.evaluate("state.jobs[0].steps.every(s=>s.startsWith('@'))"), "each is that very object")
    t.ok(" m per job" in card(p).locator(".jobdist").inner_text(), "and it is measured")
    shot(p, "job")


@check
def jobs_picking_rules(t):
    p = workshop(t)
    p.click("#btnNewJob")
    before = p.evaluate(SAVED)["instances"]
    floor(p, "Door")
    floor(p, "Door")
    p.mouse.dblclick(*xy(p, *cell_of(p, "Parts rack")))
    settle(p)
    t.same(stops(p), ["Door", "Parts rack 1"], "a second click on the same object right after is ignored")
    a = cell_of(p, "Workbench")
    drag_cells(p, a, (a[0] + 3, a[1] + 2))
    t.same(p.evaluate(SAVED)["instances"], before, "objects can't be dragged while picking")
    t.same(len(stops(p)), 3, "the press still counts as a stop")
    for key in ("ArrowLeft", "Delete", "r", "p", "Control+a"):
        p.keyboard.press(key)
    settle(p)
    t.same(p.evaluate(SAVED)["instances"], before, "nor moved by the keys")
    name = card(p).locator("[data-a=name]")
    name.click()
    name.fill("Brake overhaul")
    t.ok(p.is_visible("#pickBar"), "typing the name does not end it")
    floor(p, "Parts washer")
    t.same([p.evaluate("state.jobs[0].name"), len(stops(p))], ["Brake overhaul", 4], "clicking the floor keeps the name and adds the stop")
    t.ok("Brake overhaul: click each stop in order. 4 stops" in p.inner_text("#pickBar"), p.inner_text("#pickBar"))
    p.click("#pickUndo")
    settle(p)
    t.same(len(stops(p)), 3, "Undo last takes the last stop off")
    undo(p)
    t.same(len(stops(p)), 4, "and that is one undo step")
    redo(p)
    t.same(len(stops(p)), 3, "redo")
    undo(p)
    undo(p)
    t.same(len(stops(p)), 3, "each stop is one undo step")
    t.ok(p.is_visible("#pickBar"), "undo does not end it")
    floor(p, "Waste bin")
    t.same(stops(p)[-1], "Waste bin 1", "and stops still go on the end")
    card(p).locator("[data-a=name]").click()
    p.keyboard.press("Escape")
    t.ok(not p.is_visible("#pickBar"), "Esc ends it, from the name box too")
    floor(p, "Door")
    t.same(len(stops(p)), 4, "a click on the floor then adds nothing")
    card(p).locator("[data-a=pick]").click()
    t.same(card(p).locator("[data-a=pick]").get_attribute("aria-pressed"), "true", "the button shows it is on")
    t.ok(p.locator("#pickUndo").is_disabled(), "nothing of this run to undo yet")
    floor(p, "Door")
    p.evaluate("n=>toStep(n)", 3)
    settle(p)
    t.ok(not p.is_visible("#pickBar") and p.is_visible("#toolbar"), "leaving the step ends it")
    t.same(len(stops(p)), 5, "the stop added first is kept")


@check
def jobs_from_the_list(t):
    p = workshop(t)
    p.click("#btnNewJob")
    p.click("#pickDone")
    add = card(p).locator("[data-a=add]")
    words = add.locator("option").all_inner_texts()
    t.ok("Any Workbench" in words and "Workbench 3" in words and "Parts rack 2" in words, f"{words}")
    ids = p.evaluate("state.instances.map(i=>i.id)")
    t.ok(not [i for i in ids if i in on_screen(p)], "no codes anywhere on screen")
    add.select_option(label="Any Workbench")
    add.select_option(label="Parts rack 2")
    settle(p)
    t.same(stops(p), ["Any Workbench", "Parts rack 2"], "either way of choosing")


# ---------- names ----------
@check
def jobs_plain_names(t):
    p = workshop(t)
    words = p.evaluate(DRAWN)
    t.ok(any(w.endswith(" 1") for w in words) and any(w.endswith(" 2") for w in words), f"numbers on the drawing in the Jobs step: {words[:12]}")
    p.evaluate("n=>toStep(n)", 3)
    settle(p)
    t.ok(not any(w[-2:] in (" 1", " 2", " 3") for w in p.evaluate(DRAWN)), "elsewhere the drawing keeps the type name")
    bench = p.evaluate("()=>state.instances.filter(i=>typeOf(i).name==='Workbench').map(i=>i.id)")
    names = "ids=>ids.map(id=>instById(id)&&nameOf(instById(id)))"
    t.same(p.evaluate(names, bench), ["Workbench 1", "Workbench 2", "Workbench 3"], "numbered as added")
    p.evaluate("id=>deleteItem(id)", bench[0])
    t.same(p.evaluate(names, bench[1:]), ["Workbench 2", "Workbench 3"], "removing one leaves the others' numbers")
    undo(p)
    t.same(p.evaluate(names, bench), ["Workbench 1", "Workbench 2", "Workbench 3"], "Undo brings it back with its own")

    # a given name, typed and saved with Enter
    at = cell_of(p, "Workbench", 1)
    click_cell(p, *at)
    p.click("#selTools [data-a=details]")
    t.same(p.get_attribute("#instanceName", "placeholder"), "Workbench 2", "the box says what it is called now")
    p.fill("#instanceName", "Vice bench")
    p.press("#instanceName", "Enter")
    settle(p)
    t.ok(p.locator("#metaModal").is_hidden(), "Enter saves and shuts the window")
    t.same(p.evaluate(names, bench), ["Workbench 1", "Vice bench", "Workbench 3"], "a given name wins")
    t.ok("Vice bench" in " ".join(p.evaluate(DRAWN)) or "Vice" in " ".join(p.evaluate(DRAWN)), "and shows on the drawing outside the Jobs step")
    t.ok("Vice" in p.inner_text("#selTools"), "and in the toolbar")
    p.evaluate("n=>toStep(n)", 6)
    p.click("#btnExportImg2")
    p.wait_for_selector("#exPng", state="visible")
    sheet = p.evaluate("""()=>{const out=[],f=CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText=function(s,...r){out.push(String(s));return f.call(this,s,...r);};
      try{composeExport(exportOpts());}finally{CanvasRenderingContext2D.prototype.fillText=f;}return out;}""")
    t.ok(any(w.startswith("Vice") for w in sheet), "the printed sheet shows given names")
    t.ok(not any(re.fullmatch(r"Workbench \d+", w) for w in sheet), "and no numbers")
    p.keyboard.press("Escape")

    # the check list and the Which one? window
    p.evaluate("""()=>{const b=state.instances.filter(i=>typeOf(i).name==='Workbench');b[2].x=b[0].x;b[2].y=b[0].y;b[2].r=b[0].r;refreshAll();openSide(3);}""")
    settle(p)
    p.click("#warnBtn")
    text = p.inner_text("#reviewList")
    t.ok("Workbench 1" in text and "Workbench 3" in text, f"the check list: {text[:200]}")
    p.keyboard.press("Escape")
    p.mouse.dblclick(*xy(p, *cell_of(p, "Workbench", 0)))
    settle(p)
    t.same(sorted(p.locator("#stackList button").all_inner_texts()), ["Workbench 1", "Workbench 3"], "Which one?")


# ---------- changing the order ----------
@check
def jobs_forgotten_and_moved_steps(t):
    p = workshop(t)
    job_of(p, [("Door",), ("Parts rack",), ("Workbench",), ("Parts washer",), ("Door",)])
    start = stops(p)

    p.evaluate("window.presses=0")
    chip(p, 2).click()
    bar(p, "after").click()
    floor(p, "Hydraulic press")
    clicks = p.evaluate("window.presses")
    print(f"     note: a forgotten step took {clicks} clicks, then Done or Esc", flush=True)
    t.ok(clicks <= 3, f"{clicks} clicks for a forgotten step")
    added = start[:3] + ["Hydraulic press"] + start[3:]
    t.same(stops(p), added, "it goes in after the chosen step")
    t.ok("after stop 3" in p.inner_text("#pickBar"), p.inner_text("#pickBar"))
    floor(p, "Waste bin")
    t.same(stops(p)[3:5], ["Hydraulic press", "Waste bin 1"], "and the next one after that")
    p.keyboard.press("Escape")
    undo(p)
    t.same(stops(p), added, "each is one undo step")
    redo(p)
    undo(p)
    undo(p)
    t.same(stops(p), start, "undone")

    p.evaluate("window.presses=0")
    chip(p, 3).click()
    t.ok(bar(p, "earlier").is_visible(), "a click on a step shows its buttons")
    boxes = lambda: (bar(p, "earlier").bounding_box(), card(p).locator("[data-a=freq]").bounding_box())
    seq = card(p).locator(".seq").bounding_box()
    under = bar(p, "earlier").bounding_box()["y"] >= seq["y"] + seq["height"] - 1
    t.ok(under, "under the steps, not over them")
    at = boxes()
    bar(p, "earlier").click()
    bar(p, "earlier").click()
    clicks = p.evaluate("window.presses")
    print(f"     note: moving a step two places took {clicks} clicks", flush=True)
    t.ok(clicks <= 3, f"{clicks} clicks to move two places")
    t.same(stops(p), ["Door", "Parts washer", "Parts rack 1", "Workbench 1", "Door"], "moved two earlier")
    t.same([chip(p, 1).get_attribute("aria-pressed"), boxes()], ["true", at], "the same step stays selected, and nothing moves under the mouse")
    shot(p, "step-selected")
    bar(p, "later").click()
    t.same(stops(p), ["Door", "Parts rack 1", "Parts washer", "Workbench 1", "Door"], "Later")
    for _ in range(3):
        undo(p)
    t.same(stops(p), start, "three moves, three undos")
    for _ in range(3):
        redo(p)

    # remove: the bar stays put and takes the next step
    chip(p, 1).click() if chip(p, 1).get_attribute("aria-pressed") != "true" else None
    at = (bar(p, "remove").bounding_box(), card(p).locator("[data-a=freq]").bounding_box())
    bar(p, "remove").click()
    settle(p)
    t.same(len(stops(p)), 4, "removed")
    t.same((bar(p, "remove").bounding_box(), card(p).locator("[data-a=freq]").bounding_box()), at, "Remove and the controls below stay where they were")
    undo(p)
    t.same(len(stops(p)), 5, "one undo step")
    redo(p)
    t.same(len(stops(p)), 4, "redo")

    # change
    chip(p, 1).click() if chip(p, 1).get_attribute("aria-pressed") != "true" else None
    old = stops(p)
    bar(p, "change").click()
    t.ok("use for stop 2" in p.inner_text("#pickBar"), p.inner_text("#pickBar"))
    floor(p, "Waste bin")
    t.same(stops(p), [old[0], "Waste bin 1"] + old[2:], "Change takes one click and ends")
    t.ok(not p.is_visible("#pickBar"), "picking has ended")
    undo(p)
    t.same(stops(p), old, "one undo step")
    redo(p)
    chip(p, 1).click() if chip(p, 1).get_attribute("aria-pressed") != "true" else None
    bar(p, "before").click()
    floor(p, "Workbench", 2)
    p.click("#pickDone")
    t.same(stops(p)[:3], [old[0], "Workbench 3", "Waste bin 1"], "Add before")


@check
def jobs_drag_and_arrows(t):
    p = workshop(t)
    job_of(p, [("Door",), ("Parts rack",), ("Workbench",), ("Parts washer",)])
    start = stops(p)

    def drag(a, b, side, check_mark=False):
        x, y = chip(p, a).bounding_box(), chip(p, b).bounding_box()
        p.mouse.move(x["x"] + x["width"] / 2, x["y"] + x["height"] / 2)
        p.mouse.down()
        p.mouse.move(y["x"] + y["width"] * side, y["y"] + y["height"] / 2, steps=6)
        if check_mark:
            t.same(p.locator("#jobs .dropbefore,#jobs .dropafter").count(), 1, "a mark shows where it will land")
            shot(p, "dragging")
        p.mouse.up()
        settle(p)

    drag(3, 1, 0.2, True)
    t.same(stops(p), [start[0], start[3], start[1], start[2]], "dragged two places earlier in one go")
    t.same(chip(p, 1).get_attribute("aria-pressed"), "true", "and stays selected")
    t.same(p.locator("#jobs .dropbefore,#jobs .dropafter").count(), 0, "the mark goes")
    undo(p)
    t.same(stops(p), start, "one undo step")
    redo(p)
    t.same(stops(p)[1], start[3], "redo")
    undo(p)
    drag(0, 3, 0.9)
    t.same(stops(p), start[1:] + start[:1], "dragged to the end")
    undo(p)
    # away from the steps it goes back
    x = chip(p, 0).bounding_box()
    p.mouse.move(x["x"] + 5, x["y"] + 5)
    p.mouse.down()
    p.mouse.move(800, 400, steps=5)
    p.mouse.up()
    t.same(stops(p), start, "dropped away from the steps, nothing changes")

    chip(p, 2).focus()
    p.keyboard.press("Enter")
    p.keyboard.press("ArrowLeft")
    p.keyboard.press("ArrowLeft")
    settle(p)
    t.same(stops(p), [start[2], start[0], start[1], start[3]], "arrow keys move the selected step")
    t.same(p.evaluate("[document.activeElement.dataset.k,document.activeElement.getAttribute('aria-pressed')]"), ["0", "true"], "focus goes with it")
    p.keyboard.press("ArrowRight")
    settle(p)
    t.same(stops(p)[1], start[2], "and right")
    undo(p)
    t.same(stops(p)[0], start[2], "each press is one undo step")


# ---------- one job at a time ----------
@check
def jobs_follow_one(t):
    p = workshop(t)
    job_of(p, [("Door",), ("Parts rack",), ("Workbench",)])
    job_of(p, [("Door",), ("Parts washer",), ("Waste bin",)])
    p.mouse.move(700, 800)
    p.locator("#sideTitle").click()
    settle(p)
    followed = "()=>followedJob()?.name||null"
    t.same(p.evaluate(followed), None, "nothing followed: every job's line shows")
    every = p.evaluate("cv.toDataURL()")
    card(p, 0).locator(".jobdist").hover()
    settle(p)
    t.same(p.evaluate(followed), "Job 1", "pointing at a card follows it")
    t.ok(p.evaluate("cv.toDataURL()") != every, "the drawing changes")
    words = p.evaluate(DRAWN)
    t.ok({"1", "2", "3"} <= set(words), f"stops are numbered on the drawing: {words[-6:]}")
    t.same([m["stand"] for m in p.evaluate("ui.followMarks")], [True] * 3, "with a mark where the person stands")
    shot(p, "follow")
    p.mouse.move(700, 800)
    settle(p)
    t.same(p.evaluate(followed), None, "moving away goes back")
    chip(p, 0, 1).click()
    p.mouse.move(700, 800)
    t.same(p.evaluate(followed), "Job 2", "a selected step keeps its job followed")
    p.keyboard.press("Escape")
    p.locator("#sideTitle").click()
    card(p, 1).locator("[data-a=freq]").focus()
    t.same(p.evaluate(followed), "Job 2", "so does focus")
    card(p, 1).locator("[data-a=only]").click()
    card(p, 0).locator(".jobdist").hover()
    t.same(p.evaluate(followed), "Job 2", "Show only this job holds")
    p.locator("#sideTitle").click()
    p.mouse.move(700, 800)
    t.same([p.evaluate(followed), card(p, 1).locator("[data-a=only]").get_attribute("aria-pressed")], ["Job 2", "true"], "until switched off")
    card(p, 1).locator("[data-a=vis]").click()
    t.same([p.evaluate("state.jobs[1].visible"), p.evaluate(followed)], [False, "Job 2"], "the eye button still hides the path")
    card(p, 1).locator("[data-a=only]").click()
    p.locator("#sideTitle").click()
    p.mouse.move(700, 800)
    t.same(p.evaluate(followed), None, "off again")

    colours = "state.jobs.map(j=>j.color)"
    card(p, 0).locator("[data-a=dup]").click()
    settle(p)
    got = p.evaluate(colours)
    t.same(len(set(got)), 3, f"a copy gets its own colour: {got}")
    t.ok(p.evaluate("document.activeElement.value==='Job 1 copy'&&document.activeElement.dataset.a==='name'"), "the copy has focus")
    t.ok(p.evaluate("()=>{const r=document.activeElement.getBoundingClientRect(),b=document.querySelector('.pbody').getBoundingClientRect();return r.top>=b.top&&r.bottom<=b.bottom;}"), "and is in view")
    undo(p)
    t.same(p.evaluate("state.jobs.length"), 2, "copy is one undo step")
    redo(p)
    t.same(p.evaluate(colours), got, "redo")
    for _ in range(3):
        p.click("#btnNewJob")
        p.click("#pickDone")
    t.same(len(set(p.evaluate(colours))), 6, "new jobs take unused colours")
    t.ok(p.evaluate("()=>{const c=[...document.querySelectorAll('#jobs .card.job')].pop().querySelector('[data-a=name]').getBoundingClientRect(),b=document.querySelector('.pbody').getBoundingClientRect();return c.top>=b.top&&c.bottom<=b.bottom;}"), "a new job is in view")


# ---------- what looks odd ----------
@check
def jobs_legs_and_same_spot(t):
    p = workshop(t)
    p.click("#btnNewJob")
    floor(p, "Door")
    floor(p, "Parts washer")
    p.click("#pickDone")
    settle(p)
    # put the bin where it is used from the same spot as the washer
    pair = p.evaluate("""()=>{const w=state.instances.find(i=>typeOf(i).name==='Parts washer');
      const b=state.instances.find(i=>typeOf(i).name==='Waste bin'),was={x:b.x,y:b.y,r:b.r};
      state.jobs.push({id:'x',name:'x',color:'#000000',freq:1,loop:false,steps:[...state.jobs[0].steps,'@'+b.id]});
      for(let r=0;r<getRots(typeOf(b)).length;r++)for(let y=0;y<state.grid.rows;y++)for(let x=0;x<state.grid.cols;x++){
        if(Math.abs(x-w.x)>8||Math.abs(y-w.y)>8)continue;Object.assign(b,{x,y,r});
        if(!errorsOf(checkLayout()).length&&core.evaluate(buildP()).jobs.at(-1).walks?.at(-1).length===1){state.jobs.pop();refreshAll();return nameOf(b);}}
      state.jobs.pop();Object.assign(b,was);return null;}""")
    t.ok(pair, "the washer and the bin are used from the same spot")
    card(p).locator("[data-a=add]").select_option(label=pair)
    settle(p)
    said = card(p).locator(".jobodd").inner_text()
    t.ok("used from the same spot, so there is nothing to walk between them" in said and "Parts washer" in said and pair in said, f"said: {said!r}")
    card(p).locator("[data-a=add]").select_option(label="Parts rack 2")
    settle(p)
    legs = card(p).locator(".legs")
    legs.locator("summary").click()
    rows = legs.locator("li button")
    metres = [float(b.inner_text().replace("\n", " ").split()[-2].replace(",", "")) for b in rows.all()]
    t.same(metres, sorted(metres, reverse=True), "longest first")
    t.ok("longest" in rows.first.inner_text() and "longest" not in rows.nth(1).inner_text(), "and marked")
    total = p.evaluate("ui.lastEval.jobs[0].cost*state.grid.cellSize")
    t.ok(abs(sum(metres) - total) < 0.16, f"the legs add up to the job: {metres} and {total}")
    t.ok("Door to Parts washer" in legs.inner_text(), legs.inner_text())
    a = p.evaluate("cv.toDataURL()")
    rows.first.hover()
    settle(p)
    b = p.evaluate("cv.toDataURL()")
    t.ok(p.evaluate("ui.leg") and a != b, "pointing at a leg highlights it")
    shot(p, "legs")
    rows.nth(1).hover()
    t.ok(p.evaluate("cv.toDataURL()") != b, "each its own")
    rows.first.focus()
    t.ok(legs.locator("ol").is_visible(), "the list stays open after a redraw")


# ---------- how often ----------
@check
def jobs_how_often(t):
    p = workshop(t)
    job_of(p, [("Door",), ("Parts rack",), ("Workbench",)])
    plain = p.evaluate(SAVED)["jobs"][0]
    print_of = "fingerprint()"
    before = p.evaluate(print_of)
    t.ok("often" not in plain, "a job a shift saves as it always did")
    per = card(p).locator("[data-a=per]")
    often = "[state.jobs[0].freq,state.jobs[0].often||null]"
    total = lambda: p.evaluate("ui.lastEval.jobs[0].total/ui.lastEval.jobs[0].cost")
    per.select_option("week")
    settle(p)
    t.same(p.evaluate(often), [0.2, {"n": 1, "per": "week", "shifts": 5}], "once a week, five shifts")
    t.ok(abs(total() - 0.2) < 1e-9, "worked out per shift")
    t.same(card(p).locator("[data-a=shifts]").input_value(), "5", "shifts a week is asked for")
    card(p).locator("[data-a=shifts]").fill("10")
    card(p).locator("[data-a=shifts]").press("Tab")
    settle(p)
    t.same(p.evaluate("state.jobs[0].freq"), 0.1, "ten shifts a week")
    per.select_option("day")
    settle(p)
    t.same(p.evaluate(often), [1, {"n": 1, "per": "day", "shifts": 1}], "a day is one shift unless said")
    card(p).locator("[data-a=freq]").fill("6")
    card(p).locator("[data-a=shifts]").fill("2")
    card(p).locator("[data-a=shifts]").press("Tab")
    settle(p)
    t.same(p.evaluate(often), [3, {"n": 6, "per": "day", "shifts": 2}], "six a day over two shifts")
    undo(p)
    t.same(p.evaluate(often), [6, {"n": 6, "per": "day", "shifts": 1}], "one undo step")
    redo(p)
    t.same(p.evaluate("state.jobs[0].freq"), 3, "redo")
    per.select_option("week")
    card(p).locator("[data-a=freq]").fill("1")
    card(p).locator("[data-a=freq]").press("Tab")
    settle(p)
    saved = p.evaluate(SAVED)
    text = p.evaluate("JSON.stringify(serialize())")
    p.wait_for_timeout(900)
    p.reload()
    p.wait_for_function("state.jobs.length")
    settle(p, 600)
    t.same(p.evaluate(SAVED)["jobs"], saved["jobs"], "kept over a reload")
    old = t.page("reference/v8.1.html")
    old.evaluate("s=>loadState(deserialize(JSON.parse(s)),{fit:true})", text)
    t.same(old.evaluate("state.jobs[0].freq"), 0.2, "v8.1 reads the figure per shift")
    for bad in ({"n": "1", "per": "week", "shifts": 5}, {"n": 1, "per": "year", "shifts": 5}, {"n": 1, "per": "week", "shifts": 0}, {"n": 9, "per": "week", "shifts": 5}, "weekly"):
        got = p.evaluate("([s,o])=>{const f=JSON.parse(s);f.jobs[0].often=o;const j=deserialize(f).jobs[0];return [j.freq,'often' in j];}", [text, bad])
        t.same(got, [0.2, False], f"a damaged entry is left out: {bad}")
    t.same(p.evaluate("s=>{const f=JSON.parse(s);f.jobs[0].freq=0;delete f.jobs[0].often;return deserialize(f).jobs[0].freq;}", text), 0, "never stays never")
    p.evaluate("()=>{openSide(4);}")
    card(p).locator("[data-a=per]").select_option("shift")
    card(p).locator("[data-a=freq]").fill("1")
    card(p).locator("[data-a=freq]").press("Tab")
    settle(p)
    t.same(p.evaluate(SAVED)["jobs"][0], plain, "back to a shift, the job is exactly as it was")
    t.same(p.evaluate(print_of), before, "and so is its fingerprint")
    t.same(p.evaluate("[oftenWords({freq:2}),oftenWords({freq:0.2,often:{n:1,per:'week',shifts:5}})]"), ["×2/shift", "×1/week"], "the sheet's words")


# ---------- clicks that must not be lost ----------
@check
def jobs_no_lost_clicks(t):
    p = workshop(t)
    job_of(p, [("Door",), ("Parts rack",), ("Workbench",)])
    for target, was, now in (("[data-a=loop]", "state.jobs[0].loop", True), ("[data-a=only]", "!!ui.only", True), ("[data-a=vis]", "state.jobs[0].visible!==false", False)):
        freq = card(p).locator("[data-a=freq]")
        freq.click()
        p.keyboard.press("Control+a")
        p.keyboard.type(str(len(target)))
        card(p).locator(target).click()   # one click, while the number is still being typed
        settle(p)
        t.same([p.evaluate("state.jobs[0].freq"), p.evaluate(was)], [len(target), now], f"one click on {target} after typing a number")
    card(p).locator("[data-a=freq]").click()
    p.keyboard.press("Control+a")
    p.keyboard.type("4")
    name = card(p).locator("[data-a=name]")
    name.click()
    t.ok(p.evaluate("document.activeElement.dataset.a==='name'"), "one click puts the cursor in the name")
    p.keyboard.press("End")
    p.keyboard.type(" check")
    chip(p, 1).click()
    settle(p)
    t.same([p.evaluate("state.jobs[0].name"), chip(p, 1).get_attribute("aria-pressed")], ["Job 1 check", "true"], "and one click on a step after typing a name")


# ---------- put aside, deleted, saved layouts, old files ----------
@check
def jobs_put_aside_and_deleted(t):
    p = workshop(t)
    job_of(p, [("Door",), ("Parts rack", 1), ("Workbench", 1)])
    p.evaluate("n=>toStep(n)", 3)
    settle(p)
    click_cell(p, *cell_of(p, "Parts rack", 1))
    p.click("#selTools [data-a=aside]")
    p.evaluate("n=>toStep(n)", 4)
    settle(p)
    t.same(chip(p, 1).inner_text().replace("\n", " "), "2 Parts rack 2 (put aside)", "the step says so")
    t.ok("Put Parts rack 2 back on the floor" in card(p).locator(".jobdist").inner_text(), card(p).locator(".jobdist").inner_text())
    t.ok(card(p).locator(".legs").is_hidden(), "no legs without it")
    card(p).locator(".jobdist").hover()
    p.evaluate("document.querySelector('#btnScore').click()")
    t.ok("needs Parts rack 2, which isn’t placed" in p.inner_text("#warns"), p.inner_text("#warns"))
    p.evaluate("document.querySelector('#btnScore').click()")
    undo(p)
    t.same(chip(p, 1).inner_text().replace("\n", " "), "2 Parts rack 2", "Undo puts it back")
    bench = p.evaluate("state.jobs[0].steps[2].slice(1)")
    p.evaluate("id=>deleteItem(id)", bench)
    settle(p)
    t.same(stops(p), ["Door", "Parts rack 2"], "a deleted object leaves its jobs")
    undo(p)
    t.same(stops(p), ["Door", "Parts rack 2", "Workbench 2"], "Undo brings the step back")
    p.evaluate("n=>toStep(n)", 2)
    settle(p)
    # fewer of a type takes the steps of the ones that go, not leaving nameless ones behind
    p.locator("#bank .card.obj", has_text="Parts rack").locator("[data-a=dec]").click()
    settle(p)
    left = stops(p)
    t.ok("Removed object" not in left and "Object" not in left and len(left) >= 2, f"{left}")
    t.ok(p.evaluate("state.jobs[0].steps.every(s=>instById(s.slice(1)))"), "no step points at nothing")


@check
def jobs_saved_layouts_and_old_files(t):
    p = workshop(t)
    job_of(p, [("Door",), ("Parts rack",), ("Workbench",), ("Door",)])
    total = p.evaluate("ui.currentTotal")
    p.evaluate("n=>toStep(n)", 5)
    p.click("#btnSnap")
    settle(p)
    if p.locator("#dlgModal").is_visible():
        p.click("#dlgOk")
    settle(p)
    t.same(p.evaluate("ui.snapStats[state.snapshots.at(-1).id].total"), total, "a saved layout measures clicked stops the same")
    t.ok("Can’t be compared" not in p.locator("#snapList .snap").last.inner_text(), "and can be compared")
    t.same(p.evaluate("resolveGoal()"), "walk", "a job of clicked stops counts when looking for better layouts")

    # the same job picked as one in particular in v8.1 gives the same figures, both ways
    old = t.page("reference/v8.1.html")
    text = p.evaluate("JSON.stringify(serialize())")
    old.evaluate("s=>loadState(deserialize(JSON.parse(s)),{fit:true})", text)
    figures = "(()=>{const e=core.evaluate(buildP());return [e.total,e.jobs.map(j=>j.cost)];})()"
    t.same(p.evaluate(figures), old.evaluate(figures), "figures as v8.1 works them out")
    again = t.page()
    again.evaluate("s=>loadState(deserialize(JSON.parse(s)),{fit:true})", old.evaluate("JSON.stringify(serialize())"))
    t.same(again.evaluate(SAVED)["jobs"], p.evaluate(SAVED)["jobs"], "and the jobs survive the round trip")


# ---------- keyboard only ----------
@check
def jobs_keyboard(t):
    p = workshop(t)
    p.focus("#btnNewJob")
    p.keyboard.press("Enter")
    settle(p)
    t.same(p.evaluate("document.activeElement.value"), "Job 1", "focus is on the new name")
    p.keyboard.type("Bearings")

    def tab_to(test):
        for _ in range(60):
            p.keyboard.press("Tab")
            if p.evaluate(test):
                return True
        return False

    add = "document.activeElement.dataset.a==='add'"
    for word in ("Door", "Parts rack 2", "Workbench 3"):
        t.ok(tab_to(add) if word == "Door" else (p.evaluate(add) or tab_to(add)), "Tab reaches the list")
        p.locator("#jobs [data-a=add]").select_option(label=word)
        settle(p)
        t.ok(p.evaluate(add), "focus stays in the list after choosing")
    p.keyboard.press("Escape")
    t.ok(not p.is_visible("#pickBar"), "Esc ends the floor clicking")
    t.same([p.evaluate("state.jobs[0].name"), stops(p)], ["Bearings", ["Door", "Parts rack 2", "Workbench 3"]], "typed and chosen")
    t.ok(tab_to("document.activeElement.classList.contains('chip')&&document.activeElement.dataset.k==='2'") or
         chip(p, 2).focus() is None, "Tab reaches a step")
    p.keyboard.press("Enter")
    p.keyboard.press("ArrowLeft")
    t.same(stops(p), ["Door", "Workbench 3", "Parts rack 2"], "Enter selects, arrow moves")
    t.ok(tab_to("document.activeElement.dataset.a==='later'"), "Tab reaches the buttons")
    p.keyboard.press("Enter")
    t.same(stops(p), ["Door", "Parts rack 2", "Workbench 3"], "Later from the keyboard")
    t.same(p.evaluate("document.activeElement.dataset.a"), "later", "and focus stays on the button")
    chip(p, 2).focus()
    p.keyboard.press("Delete")
    t.same(stops(p), ["Door", "Parts rack 2"], "Delete removes the step")
    t.same(p.evaluate("state.instances.filter(i=>i.placed).length"), 12, "and no object")
    p.keyboard.press("Escape")
    t.same(p.locator("#jobs .stepbar").count(), 0, "Esc lets go of the step")


# ---------- touch and small screens ----------
@check
def jobs_touch(t):
    p = workshop(t, width=390, height=844, has_touch=True, reduced_motion="reduce")
    p.tap("#btnNewJob")
    settle(p, 300)
    t.ok(p.is_visible("#pickBar"), "picking starts")
    t.ok(p.evaluate("()=>{const c=document.querySelector('#canvasWrap').getBoundingClientRect();return c.top>=0&&c.bottom<=innerHeight;}"), "the floor is in view")
    t.ok(p.evaluate("document.activeElement.tagName!=='INPUT'"), "no keyboard pops up over the floor")
    for n in ("Door", "Parts rack", "Workbench"):
        floor(p, n, tap=True)
    shot(p, "phone-picking")
    t.same(len(stops(p)), 3, "taps add stops")
    p.tap("#pickDone")
    settle(p)
    start = stops(p)
    chip(p, 2).scroll_into_view_if_needed()
    a, b = chip(p, 2).bounding_box(), chip(p, 0).bounding_box()
    touch = p.context.new_cdp_session(p)

    def send(kind, x=None, y=None):
        touch.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [] if x is None else [{"x": x, "y": y}]})

    x0, y0 = a["x"] + a["width"] / 2, a["y"] + a["height"] / 2
    x1, y1 = b["x"] + 4, b["y"] + b["height"] / 2
    send("touchStart", x0, y0)
    for i in range(1, 9):
        send("touchMove", x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * i / 8)
    send("touchEnd")
    settle(p, 300)
    t.same(stops(p), [start[2], start[0], start[1]], "a finger drags a step")
    shot(p, "phone-job")
    p.tap("#sideTitle")   # Chromium drops the first tap after a scripted touch drag
    chip(p, 1).tap()
    bar(p, "later").tap()
    settle(p)
    t.same(stops(p), [start[2], start[1], start[0]], "taps work the buttons")


@check
def jobs_screens(t):
    for look, w, h in (("light", 1440, 850), ("dark", 1440, 850), ("light", 768, 1024), ("dark", 390, 844)):
        p = workshop(t, width=w, height=h, color_scheme=look, reduced_motion="reduce")
        p.click("#btnNewJob")
        for n in ("Door", "Parts rack", "Workbench", "Parts washer"):
            floor(p, n)
        shot(p, f"{look}-{w}-picking")
        t.ok(p.evaluate("()=>{const b=document.querySelector('#pickBar');return b.scrollWidth<=b.clientWidth+1&&[...b.querySelectorAll('button:not(.hidden)')].every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;});}"), f"{w}: the bar fits")
        p.click("#pickDone")
        chip(p, 2).click()
        card(p).locator("[data-a=per]").select_option("week")
        settle(p)
        card(p).locator(".legs summary").click()
        settle(p)
        t.ok(p.evaluate("()=>{const c=document.querySelector('#jobs .card');return [...c.querySelectorAll('*')].every(e=>{const r=e.getBoundingClientRect(),b=c.getBoundingClientRect();return !r.width||r.right<=b.right+1;});}"), f"{w}: nothing sticks out of the card")
        shot(p, f"{look}-{w}-job")
