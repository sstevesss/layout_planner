"""Edit site: the one mode in which buildings, zones and bays can be moved, turned and resized (28g-edit-site.js)."""
from turned import MK, pixel, pull

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


SITE = """()=>{const s=blankState();s.name='Works';s.grid=makeRectArea(80,60,1,2,false);
  s.traffic=fullTraffic({areas:[{id:'shed',kind:'building',name:'Shed',x:12,y:12,w:16,h:12},{id:'park',kind:'parkcar',name:'Cars',x:40,y:12,w:14,h:8},{id:'rock',kind:'solid',name:'Tank',x:40,y:36,w:6,h:6}]});
  showState(s,true);goLayout();closeSide();fitZoom();document.querySelector('#toast').classList.remove('show');}"""
BOX = "id=>{const a=siteState().traffic.areas.find(a=>a.id===id);return a&&[a.x,a.y,a.w,a.h,a.turn||0]}"
STATE = "[es.on,es.auto,editShown(),document.body.classList.contains('ns-edit')]"


def site(t, thing=False):
    p = t.page(width=1366, height=768)
    p.evaluate(SITE)
    if thing:
        p.evaluate("()=>{pushUndo();(" + MK + ")();document.querySelector('#toast').classList.remove('show');}")
    p.wait_for_timeout(300)
    return p


@check
def edit_site_new_one_starts_open_and_locks(t):
    p = site(t)
    t.same(p.evaluate(STATE), [True, True, True, True], "a new site is open for editing")
    t.ok("Editing the site" in p.inner_text("#selTools"), "and the bar says so: " + p.inner_text("#selTools"))
    pull(p, (20, 18), (26, 21))
    t.same(p.evaluate(BOX, "shed"), [18, 15, 16, 12, 0], "a building is dragged straight away")
    p.evaluate(MK)
    t.same(p.evaluate(STATE), [False, False, False, False], "the first thing on the floor locks it")
    t.ok("locked" in p.inner_text("#toast"), "and that is said: " + p.inner_text("#toast"))
    pull(p, (26, 21), (36, 30))
    t.same(p.evaluate(BOX, "shed"), [18, 15, 16, 12, 0], "now a drag leaves it where it is")
    # opened again it is locked from the start
    p.evaluate("()=>{const o=JSON.parse(JSON.stringify(serializeProject()));showState(deserialize(o),true);}")
    t.same(p.evaluate(STATE), [False, False, False, False], "a plan with things in it opens locked")
    # a workshop with nothing big in it yet is left in peace
    p.evaluate("()=>{const s=blankState();s.grid=makeRectArea(12,8,.5,2,true);showState(s,true);}")
    t.same(p.evaluate("[es.on,editShown()]"), [True, False], "an empty floor says nothing about it")
    t.same(p.errors, [], "no errors")


@check
def edit_site_moves_turns_and_resizes_anything(t):
    p = site(t, thing=True)
    t.same(p.evaluate(STATE)[0], False, "locked, as there is a thing on the floor")
    p.click('#strip [data-tool3="edit"]')
    t.same(p.evaluate(STATE), [True, False, True, True], "the tool opens it")
    steps = p.evaluate("undoStack.length")
    for kind, at, to, want in (("park", (47, 16), (52, 20), [45, 16, 14, 8, 0]), ("rock", (43, 39), (33, 44), [30, 41, 6, 6, 0]), ("shed", (20, 18), (22, 21), [14, 15, 16, 12, 0])):
        pull(p, at, to)
        t.same(p.evaluate(BOX, kind), want, f"{kind} is dragged without choosing it first")
    t.same(p.evaluate("undoStack.length"), steps + 3, "one Undo for each")
    # the building chosen: its handles
    pull(p, p.evaluate("bayKnob(buildingPicked())"), (22 + 12, 21 - 12))
    t.same(p.evaluate(BOX, "shed"), [14, 15, 16, 12, 45], "the round handle turns it")
    p.keyboard.press("r")
    t.same(p.evaluate(BOX, "shed")[4] in (-45, 135), True, f"R turns it a quarter: {p.evaluate(BOX, 'shed')}")
    p.evaluate("()=>{undo();undo();}")
    p.mouse.click(*pixel(p, 52, 20))
    pull(p, (59, 24), (63, 27))
    t.same(p.evaluate(BOX, "park"), [45, 16, 18, 11, 0], "a corner pulls a zone bigger")
    p.mouse.click(*pixel(p, 22, 21))
    pull(p, (30, 27), (34, 30))
    t.same(p.evaluate(BOX, "shed"), [14, 15, 20, 15, 0], "and a building nobody has been in")
    p.evaluate("()=>{placeMade(areaHere('shed'));}")
    pull(p, (34, 30), (38, 33))
    t.same(p.evaluate(BOX, "shed"), [14, 15, 24, 18, 0], "and one with an inside")
    # things can't be picked up by accident
    was = p.evaluate("()=>{putAtAngle(state.instances[0],60.6,50.6,0);refreshAll();return [state.instances[0].x,state.instances[0].y]}")
    pull(p, (60.6, 50.6), (66, 54))
    t.same(p.evaluate("[state.instances[0].x,state.instances[0].y,selection.size]"), was + [0], "a thing is left alone")
    # Esc in the middle of a drag, then Esc to let go, then Esc to end
    p.mouse.move(*pixel(p, 22, 21))
    p.mouse.down()
    p.mouse.move(*pixel(p, 30, 25))
    p.keyboard.press("Escape")
    p.mouse.up()
    t.same(p.evaluate(BOX, "shed"), [14, 15, 24, 18, 0], "Esc leaves it where it was")
    p.keyboard.press("Escape")
    p.keyboard.press("Escape")
    t.same(p.evaluate(STATE)[0], False, "and Esc with nothing chosen ends it")
    t.same(p.errors, [], "no errors")


@check
def edit_site_bays_and_the_way_in(t):
    p = site(t, thing=True)
    p.evaluate("()=>{const sq=[];for(let y=44;y<52;y++)for(let x=54;x<64;x++)sq.push([x,y]);addBay(sq,'Bay 1');closeBayCard();}")
    where = "()=>{const b=bayShape(state.zones[0].id);return [b.x,b.y,b.w,b.h]}"
    p.mouse.click(*pixel(p, 60, 49))
    t.ok(p.is_visible('#bayCard [data-b="edit"]'), "a bay is locked: its card offers to unlock")
    pull(p, (60, 49), (64, 51))
    t.same(p.evaluate(where), [54, 44, 10, 8], "a drag does not move it")
    p.mouse.click(*pixel(p, 60, 49))
    p.click('#bayCard [data-b="edit"]')
    pull(p, (60, 49), (64, 51))
    t.same(p.evaluate(where), [58, 46, 10, 8], "now it does")
    p.click('#selTools [data-ed="done"]')
    t.same(p.evaluate("[es.on,bay.id]"), [False, None], "Done locks it")
    # from a building that is chosen
    p.mouse.click(*pixel(p, 20, 18))
    p.wait_for_timeout(300)
    p.click('#selTools [data-b="move"]')
    t.same(p.evaluate("[es.on,ui.building]"), [True, "shed"], "Move or turn opens the mode, with it chosen")
    p.click('#selTools [data-ed="turn"]')
    t.same(p.evaluate(BOX, "shed")[4], 15, "Turn on the bar")
    p.click('#selTools [data-ed="delete"]')
    t.same(p.evaluate(BOX, "shed"), None, "Take away")
    p.evaluate("undo()")
    t.same(p.evaluate(BOX, "shed")[4], 15, "and Undo")
    # choosing another tool pauses it, Choose ends it
    p.click('#strip [data-tool3="measure"]')
    t.same(p.evaluate(STATE), [True, False, False, False], "paused while measuring")
    p.click('#strip [data-tool3="edit"]')
    t.same(p.evaluate(STATE)[2], True, "back in it")
    p.click('#strip [data-tool3="choose"]')
    t.same(p.evaluate(STATE)[0], False, "Choose ends it")
    t.same(p.errors, [], "no errors")


@check
def edit_site_in_traffic(t):
    p = site(t, thing=True)
    p.evaluate("()=>{goTraffic(3);setTool('select');fitZoom();}")
    p.wait_for_timeout(300)
    pull(p, (47, 16), (52, 20))
    t.same(p.evaluate(BOX, "park"), [40, 12, 14, 8, 0], "a zone is locked in Traffic too")
    p.click('#nearBar [data-t="editThis"]')
    t.same(p.evaluate("[editShown(),selThing().id]"), [True, "park"], "Move or turn unlocks it")
    pull(p, (47, 16), (52, 20))
    t.same(p.evaluate(BOX, "park"), [45, 16, 14, 8, 0], "and it moves")
    pull(p, (20, 18), (22, 21))
    t.same(p.evaluate(BOX, "shed"), [14, 15, 16, 12, 0], "so does a building")
    pull(p, p.evaluate("bayKnob(selThing())"), (22 + 12, 21 - 12))
    t.same(p.evaluate(BOX, "shed")[4], 45, "and turns")
    p.click('#selTools [data-ed="done"]')
    t.same(p.evaluate(STATE)[0], False, "Done locks them")
    # one just drawn can be put right at once
    p.evaluate("()=>{setTool('area');ui.traffic.area='parkcar';}")
    pull(p, (50, 40), (59, 47))
    a = p.evaluate("trafficNow().areas.at(-1)")
    pull(p, (55, 44), (58, 46))
    b = p.evaluate("trafficNow().areas.at(-1)")
    t.same([b["x"] - a["x"], b["y"] - a["y"]], [3, 2], "one just drawn can still be moved")
    p.evaluate("()=>{selectThing(null);}")
    pull(p, (58, 46), (62, 48))
    t.same(p.evaluate("trafficNow().areas.at(-1).x"), b["x"], "until it is let go of")
    t.same(p.errors, [], "no errors")
