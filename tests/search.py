"""Checks for finding room: where new objects go, what is said when a search finds nothing, and staying put.

A garage like the newcomer's is used throughout: 6 x 4 m on the 0.25 m grid.
Set-ups that would take long by hand are built in the page; what is being checked is done with real clicks.
"""
from common import HELD_SEARCHES, HOLD_SEARCHES, LET_SEARCHES_GO
from using import STEP, settle, undo

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


# name, width, depth (m), used from
GARAGE = [("Table saw", 1.5, 1, "front"), ("Bench", 2, .75, "front"), ("Timber rack", 2.5, .5, "front"), ("Bandsaw", .75, .75, "front"),
          ("Pillar drill", .5, .75, "front"), ("Lathe", 1.5, .5, "front"), ("Extractor", .75, .75, "front"), ("Tool chest", 1, .5, "front"),
          ("Shelving", 2, .5, "front"), ("Freezer", 1.25, .75, "front")]

# A walled floor of L x W metres with boxes of cells [name, across, down, quantity, extras]. Nothing is placed.
SETUP = """o=>{const cs=o.cs||.5;state.types=[];state.instances=[];state.jobs=[];state.rules=[];state.snapshots=[];state.zones=[];
  state.grid=makeRectArea(o.L,o.W,cs,1,true);state.settings.aisle=o.aisle??1;state.settings.uiMode='simple';delete state.settings.leftOut;
  for(const [name,w,d,qty,x] of o.boxes){const e=x||{},cells=[];for(let j=0;j<d;j++)for(let i=0;i<w;i++)cells.push([i,j]);
    const t={id:uid(),name,color:'#4f86c6',qty,cells,access:e.access||[],wall:e.wall||[],danger:[],rotate:e.rotate!==false,fill:false,zoneId:null,zoneStrict:false,libraryKey:null};
    state.types.push(t);for(let k=0;k<qty;k++)state.instances.push({id:uid(),typeId:t.id,x:0,y:0,r:0,placed:false,pinned:false});}
  rotCache.clear();applyUiMode();refreshAll();fitZoom();}"""
# (things that are alike are numbered by nameOf, so look by kind)
# put one object at a square of the floor inside the walls (0,0 = the top left corner of the floor)
PUT = """([name,x,y,pinned,r])=>{const i=state.instances.find(i=>(i.label||typeOf(i).name)===name&&!i.placed);Object.assign(i,{x:x+2,y:y+2,r:r||0,placed:true,pinned:!!pinned});refreshAll();}"""
WAITING = "()=>state.instances.filter(i=>!i.placed).map(nameOf)"
WHERE = "()=>state.instances.filter(i=>i.placed).map(i=>[i.id,i.x,i.y,i.r])"
ERRORS = "()=>errorsOf(checkLayout()).map(i=>i.text)"
# with nothing else there, is there any square this object could go on? Worked out the long way
ANYWHERE = """name=>{const i=state.instances.find(i=>nameOf(i)===name),t=typeOf(i);
  for(let r=0;r<getRots(t).length;r++)for(let y=0;y<state.grid.rows;y++)for(let x=0;x<state.grid.cols;x++)if(canPlace(i.id,x,y,r))return true;return false;}"""


def floor(p, length, width, cs="0.25"):
    p.evaluate("n=>toStep(n)", 1)
    p.click("#btnNewArea2")
    p.fill("#naL", str(length))
    p.fill("#naW", str(width))
    p.select_option("#naCS", cs)
    p.click("#naCreate")
    settle(p)


def add_box(p, name, w, d, side="front", qty=1):
    p.evaluate("n=>toStep(n)", 2)
    p.click("#simple")
    p.fill("#qname", name)
    p.fill("#qw", str(w))
    p.fill("#qd", str(d))
    p.fill("#qqty", str(qty))
    p.select_option("#qside", side)
    p.click("#qadd")
    settle(p, 60)


def garage(t, extra=(), **kw):
    p = t.page(**kw)
    floor(p, 6, 4)
    for name, w, d, side in GARAGE:
        add_box(p, name, w, d, side)
    for name, w, d, side, qty in extra:
        add_box(p, name, w, d, side, qty)
    return p


def step_five(p):
    p.evaluate("ui.askedBefore=true")
    p.evaluate("n=>toStep(n)", 5)
    settle(p)


def find(p):
    p.click("#btnOptimise")
    p.wait_for_function("!ui.worker&&(!!ui.results||!!ui.none)", timeout=60000)
    settle(p)


def made(t, boxes, L, W, **kw):
    p = t.page()
    p.evaluate(SETUP, {"boxes": boxes, "L": L, "W": W, **kw})
    step_five(p)
    return p


def panel(p):
    return p.inner_text("#persistent") if p.is_visible("#persistent") else ""


def press(p, label):
    p.click(f"#persistent button:text-is('{label}')")


def buttons(p):
    return p.locator("#persistent button").all_inner_texts()


# ---------- where new objects go ----------
@check
def search_new_objects_go_somewhere_sensible(t):
    p = garage(t)
    t.same(p.evaluate(WAITING), [], "ten machines all find room")
    t.same(p.evaluate(ERRORS), [], "and nothing is wrong with where they are")
    t.ok(p.evaluate("!core.evaluate(buildP()).unreachable.length"), "all can be walked to")
    at_wall = p.evaluate("""()=>state.instances.filter(i=>{const w=spotWords(i);return /wall|corner/.test(w);}).length""")
    t.ok(at_wall >= 8, f"{at_wall} of 10 are against a wall or in a corner")
    # the operator space faces into the room, so nothing turns its back on the middle
    backs = p.evaluate("""()=>state.instances.filter(i=>{const ro=getRots(typeOf(i))[i.r],g=state.grid;
      return ro.access.some(([x,y])=>g.cells[(i.y+y)*g.cols+i.x+x]!==1);}).map(nameOf)""")
    t.same(backs, [], "every operator space is on the floor")
    # the same again gives the same answer, and adding moves nothing already there
    t.same(garage(t).evaluate("()=>state.instances.map(i=>[i.x,i.y,i.r])"), p.evaluate("()=>state.instances.map(i=>[i.x,i.y,i.r])"), "same answer every time")
    before = p.evaluate(WHERE)
    add_box(p, "Stool", .5, .5, "any")
    t.same(p.evaluate(WHERE)[:len(before)], before, "nothing already on the floor moves")
    t.same(p.evaluate("()=>[ui.selected===state.instances.at(-1).id,ui.flash.length]"), [True, 1], "the new one is selected and lit up")
    said = p.inner_text("#toast")
    t.ok(said.startswith("Stool added ") and said.endswith("Drag it to move it."), f"says where: {said!r}")
    p.wait_for_function("!ui.flash", timeout=5000)


@check
def search_keeps_doorways_and_rules(t):
    p = t.page()
    p.evaluate(SETUP, {"boxes": [["Bin", 2, 2, 8]], "L": 6, "W": 4})
    p.evaluate("n=>toStep(n)", 2)
    # a door from the library in the middle of the left wall, and a gap painted in the right wall
    p.evaluate("""()=>{const q=LIBRARY.find(x=>x.key==='pedestrian');}""")
    p.click("#btnLib")
    p.click("#libModal .libitem:has-text('Pedestrian door')")
    p.click("#libAdd")
    p.click("#libClose")
    said = p.inner_text("#placeNoteText")
    t.ok("Pedestrian door is waiting under Put aside: you place doors" in said, f"doors are left to the person: {said!r}")
    p.evaluate("""()=>{const d=state.instances.find(i=>nameOf(i)==='Pedestrian door'),g=state.grid,ro=getRots(typeOf(d));
      for(let r=0;r<ro.length;r++){Object.assign(d,{x:1,y:5,r,placed:true,pinned:true});if(!errorsOf(checkLayout()).length)break;}
      g.cells[5*g.cols+g.cols-2]=1;refreshAll();}""")
    t.same(p.evaluate(ERRORS), [], "the door is in the wall")
    p.evaluate("n=>toStep(n)", 3)
    p.click("#btnPlaceAll")
    settle(p)
    t.same(p.evaluate(ERRORS), [], "placing all is legal")
    near = p.evaluate("""()=>{const g=state.grid,d=state.instances.find(i=>nameOf(i)==='Pedestrian door');
      const doors=cellsOf(d).concat([[g.cols-2,5]]);
      return state.instances.filter(i=>i.placed&&nameOf(i)==='Bin').flatMap(i=>cellsOf(i)).filter(([x,y])=>doors.some(([a,b])=>Math.max(Math.abs(x-a),Math.abs(y-b))<=2)).length;}""")
    t.same(near, 0, "nothing stands within 1 m of the door or the gap")
    # keep near
    p.evaluate(SETUP, {"boxes": [["Saw", 2, 2, 1], ["Rack", 4, 1, 1]], "L": 6, "W": 4})
    p.evaluate(PUT, ["Saw", 10, 6])
    p.evaluate("()=>{state.rules=[{id:uid(),a:state.types[1].id,b:state.types[0].id,kind:'near',dist:.5}];smartPlace(state.instances[1].id);refreshAll();}")
    t.same(p.evaluate("()=>core.evaluate(buildP()).rulesBroken"), 0, "a 'near' rule is honoured")
    # something already boxed in must not send every new object to Put aside
    p.evaluate(SETUP, {"boxes": [["Saw", 2, 2, 1, {"access": [[0, 2], [1, 2]]}], ["Lid", 2, 1, 1], ["Box", 2, 2, 1]], "L": 6, "W": 4})
    p.evaluate(PUT, ["Saw", 0, 0])
    p.evaluate(PUT, ["Lid", 0, 2])
    t.ok(p.evaluate("()=>smartPlace(state.instances[2].id)"), "a new object still goes on a floor where another is blocked")


@check
def search_placing_is_quick(t):
    p = t.page()
    p.evaluate(SETUP, {"boxes": [["Thing", 4, 2, 40, {"access": [[0, 2], [1, 2], [2, 2], [3, 2]]}]], "L": 14, "W": 14, "cs": .25})
    t.ok(p.evaluate("()=>state.grid.cols>=60&&state.grid.rows>=60"), "a floor of 60 x 60 squares")
    times = p.evaluate("""()=>state.instances.map(i=>{const t=performance.now();smartPlace(i.id);return performance.now()-t;})""")
    t.same(p.evaluate(WAITING), [], "forty objects placed")
    t.ok(sorted(times)[len(times) // 2] < 100, f"typically {sorted(times)[len(times) // 2]:.0f} ms each, worst {max(times):.0f} ms")


@check
def search_waiting_is_said_and_reachable(t):
    p = garage(t, extra=[("Car", 4, 1.75, "any", 1)])
    note = p.inner_text("#placeNoteText")
    t.same(note, "Car did not fit on the floor, so it is waiting under Put aside.", "said in the amber note")
    t.ok(p.is_visible("#placeNote") and p.is_visible("#placeByHand"), "with a button to place it by hand")
    t.ok("Car did not fit" in p.inner_text("#toast"), "and in the message")
    add_box(p, "Stool", .5, .5, "any")
    t.ok(p.is_visible("#placeNote") and "Car" in p.inner_text("#placeNoteText"), "it stays while the car is still waiting")
    p.evaluate("n=>openSide(n)", 5) if p.evaluate("(ui.askedBefore=true)") else None
    settle(p)
    t.same(p.inner_text("#mPlaced"), "11 of 12", "the count")
    t.same(p.get_attribute("#mPlacedBtn", "aria-label"), "Objects placed 11 of 12. Show the 1 waiting", "named for a screen reader")
    p.evaluate("()=>{pick([]);updateSelTools();render();}")   # it makes way while something is chosen
    p.focus("#mPlacedBtn")
    p.keyboard.press("Enter")
    settle(p)
    t.same(p.evaluate("[ui.step,ns.side]"), [3, "step"], "the count leads to the waiting ones")
    t.ok(p.evaluate("!!document.activeElement.closest('#stage')"), "with the keyboard on them")
    p.click("#placeByHand")
    t.ok(p.evaluate("!!ui.placing&&nameOf(instById(ui.placing.id))==='Car'"), "Place it by hand picks it up")
    p.keyboard.press("Escape")
    p.click("#placeNoteClose")
    t.ok(not p.is_visible("#placeNote"), "the note can be closed")


# ---------- when a search finds nothing ----------
@check
def search_full_garage(t):
    p = garage(t, extra=[("Car", 4, 1.75, "any", 1), ("Bike", 1.75, .5, "any", 2)])
    step_five(p)
    before = p.evaluate(WHERE)
    p.evaluate("""()=>{window.t0=0;window.t1=0;new MutationObserver(()=>{if(!t0&&/in the way/.test(document.querySelector('#optMsg').textContent))t0=performance.now();
      if(!t1&&ui.none)t1=performance.now();}).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true});}""")
    find(p)
    spent = p.evaluate("t1-t0")
    t.ok(0 < spent < 3500, f"working out why took {spent / 1000:.1f} s")
    words = panel(p)
    left = p.evaluate("ui.none.best.left.map(id=>nameOf(instById(id)))")
    total = p.evaluate("ui.none.best.total")
    t.same(total, 13, "thirteen to get in")
    t.ok(f"The best try got {total - len(left)} of 13 in. It could not fit: " in words and "Car" in words, f"names what is left out: {words!r}")
    t.ok("Not finding a layout is not proof that there is none." in words, "does not claim there is none")
    t.ok("Try a longer search" not in words and p.evaluate("!document.querySelector('.adv #persistent')"), "no setting hidden in Advanced is mentioned")
    t.ok("Try for longer" in buttons(p) and "Leave out Car" in buttons(p), f"buttons: {buttons(p)}")
    t.same(p.evaluate(WHERE), before, "the floor is as it was")
    # look at the one with nearly everything
    look = f"Look at the one with {total - len(left)} of 13"
    press(p, look)
    settle(p)
    banner = p.inner_text("#previewBanner")
    t.ok(f"leaves things out: {total - len(left)} of 13 placed. Left out: " in banner and "Car" in banner, f"marked as leaving things out: {banner!r}")
    t.same(p.inner_text("#mPlaced"), f"{total - len(left)} of 13", "and the count agrees")
    t.same(p.evaluate("()=>[errorsOf(checkLayout(ui.preview.map)).length,core.evaluate(buildP(ui.preview.map)).unreachable.length]"), [0, 0], "what is shown is legal")
    p.click("#pvExit")
    t.same(p.evaluate(WHERE), before, "Back to mine changes nothing")
    t.ok("No layout found" in panel(p), "and the panel is still there")
    press(p, look)
    p.click("#pvApply")
    settle(p)
    t.same(sorted(p.evaluate(WAITING)), sorted(left), "using it puts the others aside")
    t.same(p.evaluate(ERRORS), [], "and is legal")
    t.ok("Car" in p.inner_text("#placeNoteText"), "and says which are waiting")
    undo(p)
    settle(p)
    t.same(p.evaluate(WHERE), before, "Undo brings the old layout back")
    # leave out
    find(p)
    now = p.evaluate("ui.none?'nothing found':ui.results?'found '+ui.results.list.map((r,k)=>r.PL.filter(x=>x).length+' in, '+errorsOf(checkLayout(resultMap(k))).length+' errors').join('; '):'neither'")
    t.ok("Leave out Car" in buttons(p), f"the second search ends the same way ({now}): {panel(p)!r} {buttons(p)}")
    press(p, "Leave out Car")
    p.wait_for_function("!ui.worker&&(!!ui.results||!!ui.none)", timeout=60000)
    settle(p)
    t.same(p.evaluate("leftOut().map(id=>nameOf(instById(id)))"), ["Car"], "the car is left out")
    t.ok(p.evaluate("!(ui.results?ui.results.ids:ui.none.ids).some(id=>nameOf(instById(id))==='Car')"), "and searched without")
    t.ok("left out of searches" in p.inner_text("#optCounts"), "which the step says")
    p.evaluate("n=>toStep(n)", 3)
    t.ok("Car (left out of searches)" in p.inner_text("#stageList"), "and so does Put aside")
    kept = p.evaluate("()=>deserialize(serialize()).settings.leftOut")
    t.same(len(kept), 1, "it is saved with the project")
    undo(p)
    settle(p)
    t.same(p.evaluate("leftOut()"), [], "Undo brings it back into searches")
    t.ok(p.evaluate("!('leftOut' in serialize().settings)"), "and nothing extra is saved then")


@check
def search_newcomers_garage(t):
    """Twelve things that do fit, though not by chance: the search alone gives up, the second look gets them in."""
    p = garage(t, extra=[("Bike", 1.75, .5, "any", 2)])
    step_five(p)
    find(p)
    t.ok(p.evaluate("!!ui.results&&ui.results.list.length>0"), f"there are options to choose from: {panel(p)!r}")
    p.click("#results [data-ap]")
    settle(p)
    t.same([p.evaluate(WAITING), p.evaluate(ERRORS)], [[], []], "applying one gets everything in, legally")


@check
def search_fine_garage_has_no_panel(t):
    p = garage(t)
    step_five(p)
    find(p)
    t.ok(p.evaluate("!!ui.results&&!ui.none") and not p.is_visible("#persistent"), "options, and nothing about what is in the way")


@check
def search_object_that_cannot_stand(t):
    wall = {"wall": [[0, -1], [1, -1], [0, 2], [1, 2]]}   # a wall in front of it and behind it
    for boxes, size, name, words in (
            ([["Gantry", 14, 3, 1], ["Box", 2, 2, 1]], (6, 4), "Gantry", "Gantry is 7 × 1.5 m, which is bigger than the floor either way round."),
            ([["Bay rack", 2, 2, 1, wall], ["Box", 2, 2, 1]], (4, 3), "Bay rack", "Bay rack must have one side against a wall, and no stretch of wall has room for it."),
            ([["Slab", 8, 4, 1], ["Box", 2, 2, 1]], (4, 2), "Slab", "There is nowhere Slab can go with room left for its working space.")):
        p = made(t, boxes, *size)
        t.ok(not p.evaluate(ANYWHERE, name), f"{name}: there really is nowhere")
        find(p)
        said = panel(p)
        t.ok(words in said, f"{name}: {said!r}")
        t.ok("Trying longer will not help with this." in said and "Try for longer" not in buttons(p), f"{name}: no pointless longer try")
        t.same(buttons(p), [f"Leave out {name}", f"Change {name}"], f"{name}: only what applies")
        press(p, f"Change {name}")
        t.ok(p.is_visible("#objModal") and p.input_value("#edName") == name, f"{name}: Change opens it")
        p.keyboard.press("Escape")
        press(p, f"Leave out {name}")
        p.wait_for_function("!ui.worker&&!!ui.results", timeout=60000)
        t.ok(not p.is_visible("#persistent"), f"{name}: without it there are options")


@check
def search_blocked_by_a_setting(t):
    """Each claimed reason is checked by taking it away with the button offered."""
    def removed(p, button, what):
        press(p, button)
        p.wait_for_function("!ui.worker&&(!!ui.results||!!ui.none)", timeout=60000)
        t.ok(p.evaluate("!!ui.results&&!ui.none"), f"{what}: with that changed there are options: {panel(p)!r}")

    # two long benches along the walls leave half a metre between them
    p = made(t, [["Bench", 6, 1, 2]], 3, 1.5)
    find(p)
    said = panel(p)
    t.ok("With a walkway width of 0.9 m instead of 1 m, a layout" in said or "With a walkway width of 0.5 m instead of 1 m" in said, f"walkway: {said!r}")
    removed(p, next(b for b in buttons(p) if b.startswith("Use ")), "walkway")
    t.ok(p.evaluate("state.settings.aisle<1"), "walkway: the width was changed")
    undo(p)
    t.same(p.evaluate("state.settings.aisle"), 1, "walkway: Undo puts it back")
    # one object that nobody could get to at all
    p = made(t, [["Bench", 6, 2, 1]], 3, 1.5)
    find(p)
    t.ok("Nobody could get to Bench: there is no way to it at least 1 m wide." in panel(p), f"no way in: {panel(p)!r}")
    removed(p, next(b for b in buttons(p) if b.startswith("Use ")), "no way in")
    # a pinned post in the middle
    p = made(t, [["Post", 1, 1, 1], ["Stage", 6, 3, 1]], 4, 2)
    p.evaluate(PUT, ["Post", 3, 1, True])
    find(p)
    said = panel(p)
    t.ok("Pinned objects and building parts take up every spot where Stage could go. With Post unpinned, there is a spot for it." in said, f"pin: {said!r}")
    removed(p, "Unpin Post and search again", "pin")
    # painted keep clear
    p = made(t, [["Stage", 6, 3, 1]], 4, 2)
    p.evaluate("()=>{const g=state.grid;for(let y=0;y<g.rows;y++){const k=y*g.cols+5;if(g.cells[k]===1)g.cells[k]=3;}refreshAll();}")
    find(p)
    said = panel(p)
    t.ok("floor painted keep clear, there is a spot for it." in said, f"keep clear: {said!r}")
    press(p, "Go to the floor painting")
    t.same(p.evaluate("ui.step"), 1, "keep clear: to the floor step")
    p.evaluate("()=>{pushUndo();state.grid.cells=state.grid.cells.map(v=>v===3?1:v);refreshAll();}")
    t.ok(not p.is_visible("#persistent"), "keep clear: the panel goes once something changes")
    step_five(p)
    find(p)
    t.ok(p.evaluate("!!ui.results&&!ui.none"), "keep clear: without the paint there are options")
    # must stay inside an area that is too small
    p = made(t, [["Rack", 6, 2, 1], ["Box", 2, 2, 1]], 4, 3)
    p.evaluate("""()=>{const g=state.grid,z=uid();state.zones=[{id:z,name:'Bay',color:'#0ea5e9'}];for(let x=2;x<5;x++)for(let y=2;y<4;y++)g.zones[y*g.cols+x]=1;
      Object.assign(state.types[0],{zoneId:z,zoneStrict:true,rev:1});refreshAll();}""")
    find(p)
    said = panel(p)
    t.ok("Rack must stay inside ‘Bay’, and there is no room for it there. If Rack may go outside ‘Bay’, there is a spot for it." in said, f"area: {said!r}")
    t.ok("Show Rack" not in buttons(p), "area: no Show for something that is not on the floor")
    removed(p, "Let Rack go outside and search again", "area")
    # no false reasons when the floor is just too small for both
    p = made(t, [["Stage", 6, 3, 2]], 4, 2)
    find(p)
    said = panel(p)
    t.ok("It could not fit: Stage." in said and "With " not in said and "If " not in said, f"just too full: {said!r}")
    t.same([b for b in buttons(p) if "search again" in b], [], "just too full: no setting to blame")
    # Show selects the one that was left out if it is on the floor
    p = made(t, [["Stage", 6, 3, 2]], 4, 2)
    p.evaluate(PUT, ["Stage", 0, 0])
    find(p)
    if "Show Stage" in buttons(p):
        press(p, "Show Stage")
        t.same(p.evaluate("[ui.step,!!ui.selected]"), [5, True], "Show selects it and stays on the step")
    p.evaluate(HOLD_SEARCHES, "m=>true")   # or it may be over before it is looked for
    press(p, "Try for longer")
    p.wait_for_function("heldSearches.length>0")
    t.ok(p.is_visible("#optRun"), "Try for longer searches again")
    p.evaluate(LET_SEARCHES_GO)
    p.wait_for_function("!ui.worker&&!!ui.none", timeout=60000)
    t.same(p.evaluate("[ui.none.effort,document.querySelector('#effort').value,state.settings.uiMode]"), ["thorough", "standard", "simple"], "the longest try, without Advanced")
    t.ok("Try for longer" not in buttons(p), "which is not offered twice")


@check
def search_cancel(t):
    p = made(t, [["Stage", 6, 3, 2]], 4, 2)
    # the search is held, so that it cannot end before Cancel is clicked however busy the computer is
    p.evaluate(HOLD_SEARCHES, "m=>true")
    p.click("#btnOptimise")
    p.wait_for_function("heldSearches.length>0")
    p.click("#btnCancelOpt")
    n, running = p.evaluate(HELD_SEARCHES)
    t.ok(n > 0 and running == 0, f"Cancel stops every search that was running: {running} of {n} left")
    p.evaluate(LET_SEARCHES_GO)
    p.wait_for_timeout(1500)
    t.ok(not p.is_visible("#persistent") and p.evaluate("!ui.worker&&!ui.none&&!ui.results"), "Cancel during the search leaves nothing behind")
    # the first search runs, and the one that works out why is held
    p.evaluate(HOLD_SEARCHES, "m=>!!m.explain")
    p.click("#btnOptimise")
    p.wait_for_function("heldSearches.length>0&&/in the way/.test(document.querySelector('#optMsg').textContent)", timeout=60000)
    p.click("#btnCancelOpt")
    n, running = p.evaluate(HELD_SEARCHES)
    t.ok(n == 1 and running == 0, f"Cancel stops the search for the cause: {running} of {n} left")
    p.evaluate(LET_SEARCHES_GO)
    p.wait_for_timeout(3000)
    t.ok(not p.is_visible("#persistent") and p.evaluate("!ui.worker&&!ui.none"), "nor while working out why")
    t.ok(p.is_enabled("#btnOptimise") and not p.is_visible("#optRun"), "and it can be run again")


# ---------- staying put ----------
@check
def search_check_list_stays_on_the_step(t):
    p = made(t, [["Saw", 2, 2, 1], ["Bench", 2, 2, 1]], 6, 4)
    p.evaluate(PUT, ["Saw", 0, 0])
    p.evaluate(PUT, ["Bench", 1, 0])
    for step in (5, 2):
        p.evaluate("n=>openSide(n)", step)
        p.click("#warnBtn")
        p.click("#reviewList button:text-is('Show Saw')")
        t.same(p.evaluate("[ui.step,!!ui.selected]"), [step, True], f"Show stays on step {step}")
    p.evaluate("n=>openSide(n)", 5)
    p.click("#warnBtn")
    p.click("#reviewList button:text-matches('^Put aside ') >> nth=0")
    settle(p)
    t.same([p.evaluate("ui.step"), len(p.evaluate(WAITING))], [5, 1], "Put aside stays on the step")
    t.ok("listed in the Menu, Things on the plan" in p.inner_text("#toast"), "and says where it went")


@check
def search_walkway_words_are_true(t):
    # a bench across the middle of the floor with a 0.5 m way past it
    for aisle, words in ((1, "there is no way to it at least 1 m wide. The walkway width is set with the floor, under Walking, once Advanced is chosen in the Menu."), (1.5, "at least 1.5 m wide.")):
        p = made(t, [["Wall unit", 7, 1, 1], ["Saw", 2, 2, 1], ["Vice", 2, 2, 1]], 4, 4, aisle=aisle)
        p.evaluate(PUT, ["Saw", 0, 0])
        p.evaluate(PUT, ["Wall unit", 0, 3])
        p.evaluate(PUT, ["Vice", 0, 5])
        settle(p, 300)
        p.click("#warnBtn")
        said = p.inner_text("#reviewList")
        t.ok(words in said and "you chose" not in said, f"{aisle} m: {said!r}")
        p.keyboard.press("Escape")
    p.evaluate("n=>openSide(n)", 1)
    p.click(".menu:has(#btnImport) > button")
    p.click("#uiModeSeg button[data-ui=advanced]")
    t.ok(p.is_visible("#aisle"), "the width really is there")


@check
def search_view_switches_survive_a_reload(t):
    p = made(t, [["Saw", 2, 2, 1]], 4, 3)
    menu = "footer .menu > button"
    p.click(menu)
    for box in ("#optAccess", "#optClear", "#optGrid", "#optPaths"):
        p.click(box)
    p.select_option("#gridDensity", "2")
    keys = p.evaluate("Object.keys(localStorage).sort()")
    t.ok("layout-planner-view-v1" in keys, f"kept in the browser: {keys}")
    t.ok(p.evaluate("!/showAccess|optAccess/.test(JSON.stringify(serialize()))"), "not in the project")
    p.wait_for_timeout(900)
    p.reload()
    p.wait_for_function("typeof state!=='undefined'&&!!state")
    settle(p, 500)
    got = p.evaluate("""()=>['optAccess','optClear','optGrid','optPaths','optZones'].map(i=>document.getElementById(i).checked)
      .concat([ui.showAccess,ui.showClear,ui.showGrid,ui.showPaths,ui.gridEvery,document.querySelector('#gridDensity').value])""")
    t.same(got, [True, True, False, False, True, True, True, False, False, 2, "2"], "as they were left")


@check
def search_words_count_things_of_a_kind(t):
    """Things that are alike have numbers of their own, but the messages say how many of the kind."""
    p = made(t, [["Bike", 4, 2, 3]], 3, 2)
    find(p)
    said = panel(p)
    t.ok("Bike 1" not in said and "Bike" in said, f"no numbers in the reasons: {said!r}")
    t.ok("Leave out one Bike" in buttons(p) and len([b for b in buttons(p) if b.startswith("Leave out")]) == 1, f"one button for the kind: {buttons(p)}")
