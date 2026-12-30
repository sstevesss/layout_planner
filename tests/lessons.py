"""Plays all six lessons with real clicks, doing only what each step says, on the old screen and on the new one.

    python tests/lessons.py            all of them, two at a time
    python tests/lessons.py walk       only those with that word in their name

check.py can run these too: every function in CHECKS takes its Tester.
"""
import base64, re, struct, sys, time, zlib
from concurrent.futures import ProcessPoolExecutor

# what must come back exactly when the user chooses "Restore my project"
PROJECT = """()=>{const o=serialize();delete o.savedAt;
  return JSON.parse(JSON.stringify({o,step:ui.step,undo:undoStack.length,redo:redoStack.length,access:ui.showAccess,clear:ui.showClear,name:document.querySelector('#projName').value}));}"""

ON_SCREEN = """name=>{const norm=s=>s.replace(/\\s+/g,' ').trim();
  return [...document.querySelectorAll('button,label,h2,h3,summary,option,span,div')].some(e=>{
    if(e.closest('#tutCoach,#toast,.hidden'))return false;
    const s=norm(e.textContent);if(s.length>90||!s.includes(name))return false;
    const b=e.tagName==='OPTION'?e.parentElement:e;return b.getClientRects().length>0&&getComputedStyle(b).visibility!=='hidden';});}"""

# where the highlight and the guide are, compared with the thing the step is about
LOOK = """sel=>{const box=e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom];};
  const spot=document.querySelector('#tutSpot'),coach=box(document.querySelector('#tutCoach'));
  const el=document.querySelector(sel);if(!el||!el.getClientRects().length)return {missing:true};
  const r=box(el),s=box(spot),over=Math.max(0,Math.min(r[2],coach[2])-Math.max(r[0],coach[0]))*Math.max(0,Math.min(r[3],coach[3])-Math.max(r[1],coach[1]));
  const hit=document.elementFromPoint((r[0]+r[2])/2,(r[1]+r[3])/2);
  return {shown:!spot.classList.contains('hidden'),off:Math.max(Math.abs(s[0]+5-r[0]),Math.abs(s[1]+5-r[1]),Math.abs(s[2]-5-r[2]),Math.abs(s[3]-5-r[3])),
    over,hit:!!hit&&(el===hit||el.contains(hit)),
    screen:r[0]>=-1&&r[1]>=-1&&r[2]<=innerWidth+1&&r[3]<=innerHeight+1,
    coachIn:coach[0]>=0&&coach[1]>=0&&coach[2]<=innerWidth&&coach[3]<=innerHeight};}"""

# screen position of the middle of a floor cell, and whether a click there reaches the floor
CELL = """([x,y])=>{const c=document.querySelector('#grid'),r=c.getBoundingClientRect();
  const px=r.left+(x+.5)*ui.px,py=r.top+(y+.5)*ui.px,hit=document.elementFromPoint(px,py);
  return {x:px,y:py,free:hit===c,hit:hit?(hit.closest('[id]')||hit).id:''};}"""

ITEM = """name=>state.instances.filter(i=>i.placed&&typeById(i.typeId).name===name).map(i=>{const r=getRots(typeById(i.typeId))[i.r];
  return {id:i.id,x:i.x,y:i.y,w:r.w,h:r.h};})"""


class Lesson:
    def __init__(self, t, course, project="workshop", new=False):
        self.t, self.course, self.n, self.new = t, course, 0, new
        p = self.p = t.page(width=1366, height=768) if new else t.page()
        if new:
            p.evaluate("()=>chooseScreen(true)")
        # a real project of the user's own, to be set aside and brought back
        p.evaluate("async k=>{reseed(7);await loadExample(k);}", project)
        p.evaluate("()=>{goStep(2);}")
        p.wait_for_timeout(700)
        self.before = p.evaluate(PROJECT)
        p.click("header .menu > button")
        p.click("#btnTutMenu")
        p.click(f"[data-lesson={course}]")

    def ok(self, passed, what):
        self.t.ok(passed, f"{self.course} step {self.n} ({getattr(self, 'title', '')}): {what}")

    def text(self):
        return self.p.inner_text("#tutMain .ttext")

    def step(self, title, names=(), spot=None, canvas=False):
        """Waits for the step, then: the words it names are on screen, and the highlight is on the right thing."""
        p = self.p
        self.n += 1
        self.title = title
        p.wait_for_function("s=>document.querySelector('#tutMain .ttitle')?.textContent===s", arg=title)
        p.wait_for_timeout(300)
        count = p.inner_text("#tutCount")
        self.ok(count.startswith(f"{self.n} of "), f"counter reads {count}")
        self.ok(p.evaluate("document.body.classList.contains('new-screen')") == self.new, "the screen is the one the person was on")
        self.ok(not re.search(r"step \d|above the floor|step bar", self.text()), f"no step or place of one screen is named: {self.text()}")
        self.names(*names)
        if spot:
            self.spot(spot, canvas)

    def names(self, *names):
        for _ in range(20):  # the words follow what was just done, a moment later on a slow machine
            said = " ".join(self.text().split())
            if all(name in said for name in names):
                break
            self.p.wait_for_timeout(100)
        for name in names:
            self.ok(name in said, f"the text mentions “{name}”: {said}")
            self.ok(self.p.evaluate(ON_SCREEN, name), f"“{name}” is on screen")

    def spot(self, sel, canvas=False):
        self.p.wait_for_timeout(300)
        s = self.p.evaluate(LOOK, sel)
        if s.get("missing"):
            return self.ok(False, f"{sel} is not on screen")
        self.ok(s["shown"] and s["off"] < 8, f"highlight is on {sel} (out by {s.get('off')})")
        self.ok(s["coachIn"], "the guide is inside the window")
        if not canvas:  # the floor is too big to keep clear of; clicks on it are checked one by one
            self.ok(s["screen"], f"{sel} is fully in the window")
            self.ok(s["over"] == 0, f"the guide covers {sel}")
            self.ok(s["hit"], f"{sel} can be clicked")

    def next(self):
        b = "#tutCoach [data-t=next]"
        try:
            self.p.wait_for_selector(b + ":not([disabled])", timeout=4000)
            self.ok(True, "Next is available")
        except Exception:
            self.ok(False, "Next never became available: " + self.text())
            raise
        self.p.click(b)

    def waiting(self):
        self.ok(self.p.is_disabled("#tutCoach [data-t=next]"), "Next waits until the thing is done")

    def cell(self, x, y):
        c = self.p.evaluate(CELL, [x, y])
        self.ok(c["free"], f"floor square {x},{y} is covered by {c['hit']}")
        return c

    def click_cell(self, x, y, **kw):
        c = self.cell(x, y)
        self.p.mouse.click(c["x"], c["y"], **kw)

    def drag(self, a, b):
        p, s, e = self.p, self.cell(*a), self.cell(*b)
        p.mouse.move(s["x"], s["y"])
        p.mouse.down()
        p.mouse.move((s["x"] + e["x"]) / 2, (s["y"] + e["y"]) / 2, steps=4)
        p.mouse.move(e["x"], e["y"], steps=4)
        p.mouse.up()

    def items(self, name):
        return self.p.evaluate(ITEM, name)

    def fit_spot(self, item_id, not_at=None):
        """A square where this object fits, so the test can click it as a person would by eye."""
        return self.p.evaluate("""([id,not])=>{const it=instById(id);for(let y=2;y<state.grid.rows-2;y++)for(let x=2;x<state.grid.cols-2;x++)
          if((!not||Math.abs(x-not[0])+Math.abs(y-not[1])>3)&&canPlace(id,x,y,it.r))return [x,y];return null;}""", [item_id, not_at])

    # ---- steps several lessons share
    def library(self, title, key, name, qty=1):
        words, way = ("More…", "#shelfMore") if self.new else ("From library", "#btnLib")
        self.step(title, [words], way)
        self.waiting()
        self.p.click(way)
        item = f'.libitem[data-k="{key}"]'
        self.p.wait_for_timeout(300)
        if "Choose" in self.text():
            self.names(name)
            self.spot(item)
            self.p.click(item)
            self.p.wait_for_timeout(300)
        if qty > 1:
            self.names("Quantity")
            self.spot("#libQty")
            self.p.fill("#libQty", str(qty))
            self.p.wait_for_timeout(300)
        self.names("Add to my objects")
        self.spot("#libAdd")
        self.p.click("#libAdd")
        self.p.wait_for_timeout(300)
        self.names("Done")
        self.spot("#libClose")
        self.p.click("#libClose")

    def aside(self):
        """A click on nothing in particular, which shuts a menu or ends typing."""
        self.p.click("#sideTitle" if self.new else "#stepTitle")

    def finish(self, title, restore):
        p = self.p
        self.step(title, [])
        self.ok(self.n == int(p.inner_text("#tutCount").split()[-1]), "this is the last step")
        for words in ("Restore my project", "Keep practice"):
            self.ok(words in self.text() and p.is_visible(f"#tutCoach button:has-text('{words}')"), f"“{words}” is offered")
        practice = p.evaluate("state.name")
        p.click(f"#tutCoach [data-t={'home' if restore else 'keep'}]")
        p.wait_for_timeout(800)
        self.ok(not p.is_visible("#tutCoach") and not p.is_visible("#tutSpot"), "the guide has gone")
        if restore:
            self.t.same(p.evaluate(PROJECT), self.before, f"{self.course}: your own project comes back the same")
        else:
            self.t.same(p.evaluate("state.name"), practice.replace(" (tutorial)", ""), f"{self.course}: practice project is kept")
            p.reload()
            p.wait_for_timeout(600)
            self.t.same(p.evaluate("state.name"), practice.replace(" (tutorial)", ""), f"{self.course}: and is still there after a reload")

    def ending(self):
        """Goal, search, look, apply, picture: the second half of the first two lessons."""
        p = self.p
        goal = "Maximise open space" if self.course == "space" else "Minimise walking"
        self.step("Choose " + goal, [goal, "Goal"], "#goal")
        p.select_option("#goal", label=goal)
        self.next()
        self.step("Find better layouts", ["Find better layouts"], "#btnOptimise")
        self.waiting()
        p.click("#btnOptimise")
        p.wait_for_function("ui.results&&!ui.worker", timeout=60000)
        self.next()
        self.step("Look at an option", ["Look"], "#results [data-pv]")
        self.waiting()
        p.click("#results [data-pv]")
        self.next()
        self.step("Apply the one you like", ["Apply this layout", "Saved layouts"], "#pvApply")
        self.waiting()
        p.click("#pvApply")
        self.next()
        words, way = ("Share", "#btnExportImg") if self.new else ("Picture or print…", "#btnExportImg2")
        self.step("Make a before-and-after picture", [words], way)
        self.waiting()
        p.click(way)
        p.wait_for_timeout(400)
        self.names("Compare with", "Download picture", "Print")
        self.spot("#exBefore")
        self.ok("before" in p.evaluate("document.querySelector('#exBefore').selectedOptions[0].textContent").lower(), "Compare with shows the Before layout")
        for button in ("#exPng", "#exPrint"):
            p.click(button, trial=True)  # nothing is in the way
        self.next()


def lesson_space(t, restore=True, new=False):
    L = Lesson(t, "space", new=new)
    p = L.p
    L.step("Lesson 1 · Make more usable space")
    L.next()
    L.step("Create the practice floor", ["From measurements…"], "#btnNewArea2")
    L.waiting()
    p.click("#btnNewArea2")
    p.wait_for_timeout(300)
    L.names("Create floor")
    L.spot("#naCreate")
    t.same([p.input_value(i) for i in ("#naL", "#naW", "#naCS")], ["10", "7", "0.5"], "space: the floor size is filled in")
    p.click("#naCreate")
    L.next()
    L.library("Add 2 workbenches", "bench", "Workbench", 2)
    L.next()
    L.library("Add racking", "rack", "Racking")
    L.next()
    L.library("Add a waste bin", "bin", "Waste bin")
    L.next()

    L.step("Put something aside", ["Put aside"])
    L.waiting()
    b = L.items("Workbench")[0]
    L.click_cell(b["x"], b["y"])
    L.names("Put aside")
    L.spot("#selTools [data-a=aside]")
    p.click("#selTools [data-a=aside]")
    L.next()

    L.step("Put it back as a rough draft", ["Place", "Put aside"], "#stage")
    L.waiting()
    p.click("#stageList button:has-text('Place')")
    L.spot("#canvasWrap", canvas=True)
    x, y = L.fit_spot(p.evaluate("ui.placing.id"))
    c = L.cell(x + 1, y + 1)
    p.mouse.move(c["x"], c["y"])
    p.mouse.click(c["x"], c["y"])
    L.next()

    L.step("See what needs attention", [], "#warnBtn")
    words = p.inner_text("#warnBtn")
    L.ok(any(w in words for w in ("Everything fits", "to look at" if new else "to fix", "note")), f"check button reads {words}")
    p.click("#warnBtn")
    p.wait_for_timeout(300)
    if p.is_visible("#reviewModal"):
        L.spot("#reviewModal .modal")
        p.click("#reviewModal [data-close]")
    else:
        L.spot("#scorePop")
    L.next()

    L.step("Notice the working space", [], "#canvasWrap", canvas=True)
    L.ok(p.evaluate("ui.showAccess"), "operator spaces are drawn")
    L.next()

    L.step("Move an object")
    L.ok(p.is_visible("#tutSpot"), "a bench is highlighted")
    b = L.items("Workbench")[0]
    to = L.fit_spot(b["id"], [b["x"], b["y"]])
    L.drag((b["x"], b["y"]), to)
    L.next()

    L.step("Save your Before layout", ["Save as ‘Before’"], "#btnSaveBefore")
    L.waiting()
    p.click("#btnSaveBefore")
    L.next()
    L.ending()
    L.finish("Lesson complete", restore)


def lesson_walk(t, restore=False, new=False):
    L = Lesson(t, "walk", "storage", new=new)
    p = L.p
    L.step("Lesson 2 · Cut the walking")
    L.next()
    L.step("Add a job", ["+ New job"], "#btnNewJob")
    L.waiting()
    p.click("#btnNewJob")
    L.next()
    for k, name in enumerate(["Door", "Racking", "Workbench", "Door"]):
        L.step(f"Visit {k + 1} · {name}")
        L.ok(f"Click the {name}" in " ".join(L.text().split()), "the text says what to click")
        L.ok(p.is_visible("#tutSpot") and p.is_visible("#pickBar"), "the thing to click is highlighted, and stops are being clicked")
        L.waiting()
        it = L.items(name)[0]
        L.click_cell(it["x"], it["y"])
        L.next()
    freq = "#jobs input[data-a=freq]"
    L.step("Set how often the job happens", ["Done", "times a shift", "Walking per shift"][:2 if new else 3], "#pickDone")
    L.waiting()
    p.click("#pickDone")
    L.spot(freq)
    p.click(freq)
    if new:
        L.names("Figures")   # there the walking is under that button
    p.fill(freq, "10")
    L.aside()
    L.next()
    L.step("Save your Before layout", ["Save as ‘Before’"], "#btnSaveBefore")
    p.click("#btnSaveBefore")
    L.next()
    L.ending()
    L.finish("Lesson complete", restore)


def lesson_building(t, restore=True, new=False):
    L = Lesson(t, "building", new=new)
    p = L.p
    L.step("Lesson 3 · Doors and windows")
    L.next()
    if new:
        L.step("Put a door in a wall", ["Door"], "#strip [data-tool3=door]")
        L.waiting()
        p.click("#strip [data-tool3=door]")
    else:
        L.library("Add a pedestrian door", "pedestrian", "Pedestrian door")
        L.next()
        L.step("Put the door in a wall", ["Place", "Put aside"], "#stage")
        L.waiting()
        p.click("#stageList button:has-text('Place')")
    L.spot("#canvasWrap", canvas=True)
    c = L.cell(12, 2)  # the top wall
    p.mouse.move(c["x"], c["y"])
    p.mouse.click(c["x"], c["y"])
    L.next()

    L.step("Look at the door’s settings", ["Edit"])
    door = L.items("Pedestrian door")[0]
    p.keyboard.press("Escape")
    p.wait_for_timeout(300)
    L.click_cell(door["x"], door["y"])
    L.spot("#selTools [data-a=edit]")
    p.click("#selTools [data-a=edit]")
    p.wait_for_timeout(400)
    L.names("Sits", "People can walk through it", "Cancel")
    L.spot("#objModal .modal", canvas=True)
    p.click("#objModal .mf [data-close]")
    L.next()

    L.step("Move or put it aside", ["Put aside"] if p.evaluate("!!ui.selected") else [], "#canvasWrap", canvas=True)
    L.click_cell(door["x"], door["y"])
    L.names("Put aside")
    L.drag((door["x"], door["y"]), (door["x"] + 4, door["y"]))
    L.ok(L.items("Pedestrian door")[0]["x"] != door["x"], "the door moves along the wall")
    p.click("#selTools [data-a=aside]")
    L.ok(p.evaluate("state.grid.cells[2*state.grid.cols+12]===2"), "the wall is still there")
    L.next()
    L.finish("Practice complete", restore)


def lesson_draft(t, restore=False, new=False):
    L = Lesson(t, "draft", new=new)
    p = L.p
    L.step("Lesson 4 · Rough drafts and groups")
    L.next()
    L.library("Add 2 workbenches", "bench", "Workbench", 2)
    L.next()

    L.step("Overlap two benches")
    a, b = L.items("Workbench")[:2]
    L.drag((a["x"], a["y"]), (b["x"] + 1, b["y"]))
    L.ok(p.evaluate("checkLayout().length") > 0, "the benches overlap")
    c = L.cell(b["x"] + 1, b["y"])
    p.mouse.dblclick(c["x"], c["y"])
    p.wait_for_timeout(300)
    L.ok(p.is_visible("#stackModal"), "double-click offers the objects in the pile")
    p.keyboard.press("Escape")
    L.next()

    L.step("Check what needs attention", [], "#warnBtn")
    L.ok(("to look at" if new else "to fix") in p.inner_text("#warnBtn"), "the check button counts things to fix")
    p.click("#warnBtn")
    p.wait_for_timeout(300)
    L.names("Show", "Edit it", "Put aside")
    L.spot("#reviewModal .modal", canvas=True)
    p.click("#reviewModal [data-close]")
    L.next()

    L.step("Copy and group")
    L.ok(p.is_visible("#tutSpot"), "something is highlighted")
    p.keyboard.press("Escape")
    p.wait_for_timeout(300)
    a = L.items("Workbench")[0]
    L.click_cell(a["x"], a["y"])
    L.names("Copy")
    where = "#nearBar" if p.is_visible("#nearBar") else "#selTools"   # beside the thing on the new screen
    L.spot(where, canvas=True)
    p.click(where + " [data-a=duplicate]")
    L.ok(len(L.items("Workbench")) == 3, "Copy makes another bench")
    # shift-click a square of another bench, one the new copy does not cover
    at = p.evaluate("""()=>{const has=(i,x,y)=>cellsOf(i).some(c=>c[0]===x&&c[1]===y),on=state.instances.filter(i=>i.placed);
      for(const i of on)if(!selection.has(i.id))for(const [x,y] of cellsOf(i))if(!on.some(o=>selection.has(o.id)&&has(o,x,y)))return [x,y];}""")
    p.keyboard.down("Shift")
    L.click_cell(*at)
    p.keyboard.up("Shift")
    L.names("Group")
    L.spot("#selTools", canvas=True)
    p.click("#selTools [data-a=group]")
    L.ok(p.evaluate("state.instances.filter(i=>i.group).length>=2"), "Group keeps them together")
    L.next()
    L.finish("Practice complete", restore)


def lesson_areas(t, restore=True, new=False):
    L = Lesson(t, "areas", new=new)
    p = L.p
    L.step("Lesson 5 · Named areas and rules")
    L.next()
    L.step("Create a named area", ["+ Add area"], "#btnNewZone")
    L.waiting()
    p.click("#btnNewZone")
    L.spot("#zoneList")
    p.fill("#zoneList input[type=text]", "Storage")
    p.press("#zoneList input[type=text]", "Tab")
    L.next()
    L.step("Paint the area", ["Fill rect", "Paint"], "#canvasWrap", canvas=True)
    p.click("#paintShapes [data-s=rect]") if p.query_selector("#paintShapes [data-s=rect]") else p.click("#paintShapes button:has-text('Fill rect')")
    L.drag((4, 4), (9, 7))
    L.ok(p.evaluate("state.grid.zones.some(v=>v===1)"), "dragging paints the area")
    L.next()
    L.library("Add a workbench", "bench", "Workbench")
    L.next()
    edit = "#bank [data-a=edit]"
    L.step("Give the workbench an area", ["Edit"], edit)
    p.click(edit)
    p.wait_for_timeout(500)
    L.names("Named area", "Save")
    L.spot("#edZone")
    p.select_option("#edZone", label="Storage")
    p.click("#edSave")
    L.next()
    L.step("Near and apart rules", ["Menu"], "header .menu > button")
    p.click("header .menu > button")
    L.names("Advanced")
    L.spot("#uiModeSeg [data-ui=advanced]")
    p.click("#uiModeSeg [data-ui=advanced]")
    p.wait_for_timeout(400)
    if p.is_visible("#uiModeSeg"):
        L.aside()
    L.names("+ New rule")
    L.spot("#btnNewRule")
    p.click("#btnNewRule")
    L.ok(p.evaluate("state.rules.length") == 1, "a rule is added")
    L.next()
    L.finish("Practice complete", restore)


def plan_picture(path):
    """A small floor plan drawn by hand: white, with a black rectangle for the walls."""
    w, h = 240, 180
    rows = b"".join(b"\0" + bytes(0 if (x in range(20, 221) and y in (20, 160)) or (y in range(20, 161) and x in (20, 220)) else 255
                                  for x in range(w)) for y in range(h))
    chunk = lambda kind, data: struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    return {"name": path, "mimeType": "image/png",
            "buffer": b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 0, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")}


def lesson_plan(t, restore=False, new=False):
    L = Lesson(t, "plan", new=new)
    p = L.p
    L.step("Lesson 6 · Trace a site plan")
    L.next()
    L.step("Load your plan", ["Load image…"], "#btnPlanLoad")
    L.waiting()
    with p.expect_file_chooser() as chooser:
        p.click("#btnPlanLoad")
    chooser.value.set_files(plan_picture("plan.png"))
    p.wait_for_function("state.bg&&state.bg.src")
    L.next()
    L.step("Set its scale", ["Set scale"], "#canvasWrap", canvas=True)
    L.ok(p.evaluate("ui.bgTool") == "cal", "Set scale is switched on")
    L.click_cell(4, 4)
    L.click_cell(16, 4)
    p.wait_for_selector("#dlgModal:not(.hidden)")
    L.spot("#dlgModal .modal", canvas=True)
    p.fill("#dlgInput", "6")
    p.click("#dlgOk")
    p.wait_for_timeout(300)
    L.ok(p.is_visible("#planInfo"), "the plan size is shown")
    L.next()
    L.step("Paint over the plan", ["Fade", "Floor", "Wall / blocked"], "#paintTypes")
    p.click("#paintTypes button:has-text('Wall / blocked')")
    L.drag((6, 6), (8, 6))
    L.ok(p.evaluate("state.grid.cells[6*state.grid.cols+7]===2"), "painting walls works over the plan")
    L.next()
    L.step("Check before you rely on it", ["Menu"], "#warnBtn")
    p.click("header .menu > button")
    L.names("Save a project file")
    L.aside()
    L.next()
    L.finish("Practice complete", restore)


# the same on the new screen, each ending the other way
def new_lesson_space(t):
    lesson_space(t, False, True)


def new_lesson_walk(t):
    lesson_walk(t, True, True)


def new_lesson_building(t):
    lesson_building(t, False, True)


def new_lesson_draft(t):
    lesson_draft(t, True, True)


def new_lesson_areas(t):
    lesson_areas(t, False, True)


def new_lesson_plan(t):
    lesson_plan(t, True, True)


def new_lesson_way_back(t):
    """A panel shut, or another view opened, in the middle of a step"""
    L = Lesson(t, "areas", new=True)
    p = L.p
    L.next()
    L.step = None
    p.wait_for_timeout(400)
    L.names("+ Add area", "Floor and site plan")
    p.click("#sideClose")
    L.names("Menu")
    L.spot("header .menu > button")
    p.click("header .menu > button")
    L.names("Floor and site plan")
    L.spot("header [data-side='1']")
    p.click("header [data-side='1']")
    L.names("+ Add area")
    L.spot("#btnNewZone")
    p.click("#btnTraffic")
    L.names("Layout")
    L.spot("#btnLayout")
    p.click("#btnLayout")
    p.wait_for_timeout(300)
    p.click("header .menu > button")
    p.click("#btnScreen")
    p.wait_for_timeout(300)   # the message fades in
    t.ok(p.evaluate("ns.on&&!!tut") and "Finish or leave the lesson" in p.inner_text("#toast"), "the screen is not changed in the middle of a lesson")
    p.keyboard.press("Escape")
    p.evaluate("tutGo(3)")
    p.wait_for_timeout(300)
    L.names("More…")
    p.click("#shelfClose")
    L.names("Things")
    L.spot("#strip [data-tool3=things]")
    p.click("#strip [data-tool3=things]")
    L.names("More…")
    p.click("#tutX")
    p.click("#tutCoach [data-t=home]")
    p.wait_for_timeout(500)
    t.same(p.evaluate(PROJECT), L.before, "your own project comes back the same")
    t.same(p.evaluate("[ns.on,ns.side,ns.list,localStorage.getItem('layout-planner-screen-v1')]"), [True, None, True, "new"], "on the new screen, as it was left")


def new_lesson_on_a_phone(t):
    """Every step of every lesson: what it points at is on the screen, and the guide is not over it"""
    p = t.page(width=390, height=844, has_touch=True)
    p.evaluate("()=>chooseScreen(true)")
    for course in ("space", "walk", "building", "draft", "areas", "plan"):
        p.evaluate("c=>tutStart(c)", course)
        for i in range(p.evaluate("TUT.length")):
            p.evaluate("i=>tutGo(i)", i)
            p.wait_for_timeout(450)
            got = p.evaluate("""()=>{const s=TUT[tut.i],back=wayBack(s),e=back?back.target:s.target?s.target():null;if(!e)return [s.title,'',''];
              if(e.cell||e.id==='canvasWrap')return [s.title,'',back?back.text:''];const r=e.getBoundingClientRect(),h=document.elementFromPoint(r.left+r.width/2,r.top+Math.min(r.height/2,30));
              return [s.title,r.width&&h&&e.contains(h)?'':(e.id||e.className)+' is under '+(h&&(h.id||h.className||h.outerHTML.slice(0,80))),back?back.text:''];}""")
            t.ok(not got[1] and not got[2], f"{course}, {got[0]}: {got[1]} {got[2]}")
            p.evaluate("()=>{const s=TUT[tut.i];if(s.doit&&s.title!=='Find better layouts')s.doit();}")
            if got[0] == "Load your plan":
                p.set_input_files("#planFile", plan_picture("plan.png"))
                p.wait_for_function("state.bg&&state.bg.src")
            if got[0] == "Find better layouts":
                p.evaluate("()=>{$('#effort').value='quick';startOptimise();}")
                p.wait_for_function("ui.results&&!ui.worker", timeout=60000)
        p.evaluate("tutEnd(true)")


CHECKS = [lesson_space, lesson_walk, lesson_building, lesson_draft, lesson_areas, lesson_plan, new_lesson_on_a_phone,
          new_lesson_space, new_lesson_walk, new_lesson_building, new_lesson_draft, new_lesson_areas, new_lesson_plan, new_lesson_way_back]


def _run(name):
    """One lesson in its own process, the same way check.py runs a check."""
    from playwright.sync_api import sync_playwright
    from check import Tester
    from common import server
    fn = next(f for f in CHECKS if f.__name__ == name)
    t0 = time.time()
    with server() as base, sync_playwright() as pw:
        browser = pw.chromium.launch()
        t = Tester(browser, base)
        try:
            fn(t)
        except Exception as e:
            t.ok(False, "stopped: " + str(e)[:900])
        for p in t.pages:
            t.ok(not p.errors, f"no errors in the page: {p.errors[:2]}")
        browser.close()
    return name, t.good, t.bad, time.time() - t0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    word = "_".join(sys.argv[1:]).lower()
    names = [f.__name__ for f in CHECKS if word in f.__name__]
    good, bad, t0 = 0, 0, time.time()
    with ProcessPoolExecutor(max_workers=2) as pool:
        for name, g, b, secs in pool.map(_run, names):
            good, bad = good + g, bad + len(b)
            print(f"{'FAIL' if b else 'ok  '} {name.replace('_', ' ')}  ({g} checks, {secs:.1f}s)")
            for what in b:
                print("     -", what)
    print(f"\n{good} checks pass" + (f", {bad} FAIL" if bad else "") + f"  in {time.time() - t0:.0f}s")
    sys.exit(1 if bad or not names else 0)
