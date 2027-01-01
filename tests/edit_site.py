"""Edit site: the one mode in which buildings, zones and bays can be moved, turned and resized (28g-edit-site.js)."""
from turned import MK, pixel, pull
from common import row, more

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
    t.ok("unlocked" in p.inner_text("#selTools"), "and the bar says so: " + p.inner_text("#selTools"))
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
    row(p, "#btnMoveSite")
    t.same(p.evaluate(STATE), [True, False, True, True], "the tool opens it")
    steps = p.evaluate("undoStack.length")
    p.click("#sideClose")
    for kind, at, to, want in (("park", (47, 16), (52, 20), [45, 16, 14, 8, 0]), ("rock", (43, 39), (33, 44), [30, 41, 6, 6, 0]), ("shed", (20, 18), (22, 21), [14, 15, 16, 12, 0])):
        pull(p, at, to)
        p.evaluate("BUILDING_ACTS.deselect()")   # its card may lie over the next one
        t.same(p.evaluate(BOX, kind), want, f"{kind} is dragged without choosing it first")
    t.same(p.evaluate("undoStack.length"), steps + 3, "one Undo for each")
    # the building chosen: its handles
    p.mouse.click(*pixel(p, 22, 21))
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
    p.click("#bayCard [data-m=more]")
    t.ok(p.is_visible('#morePanel [data-y=edit]'), "a bay is locked: its card offers to unlock, under More")
    p.keyboard.press("Escape")
    p.keyboard.press("Escape")
    pull(p, (60, 49), (64, 51))
    t.same(p.evaluate(where), [54, 44, 10, 8], "a drag does not move it")
    p.mouse.click(*pixel(p, 60, 49))
    more(p, "[data-y=edit]")
    pull(p, (60, 49), (64, 51))
    t.same(p.evaluate(where), [58, 46, 10, 8], "now it does")
    p.click('#selTools [data-ed="done"]')
    t.same(p.evaluate("[es.on,bay.id]"), [False, None], "Done locks it")
    # from a building that is chosen
    p.mouse.click(*pixel(p, 20, 18))
    p.wait_for_timeout(300)
    p.click('#nearBar [data-b="move"]')
    t.same(p.evaluate("[es.on,ui.building]"), [True, "shed"], "Move or turn opens the mode, with it chosen")
    p.click("#nearBar [data-ed=turn]")
    t.same(p.evaluate(BOX, "shed")[4], 15, "Turn on the bar")
    p.click("#nearBar [data-ed=delete]")
    t.same(p.evaluate(BOX, "shed"), None, "Take away")
    p.evaluate("undo()")
    t.same(p.evaluate(BOX, "shed")[4], 15, "and Undo")
    # choosing another tool ends it
    p.click('#strip [data-tool3="measure"]')
    t.same(p.evaluate(STATE), [False, False, False, False], "over when measuring")
    row(p, "#btnMoveSite")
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


@check
def edit_site_locked_says_so(t):
    """Round 8: something locked and dragged stayed put with no word why. And the bar at the bottom had its last button under the X"""
    for mode in ("arrange", "traffic"):
        p = t.page(width=1366, height=768)
        p.evaluate(SITE)
        p.evaluate("m=>{refreshAll();setEditing(false);setMode(m);if(m==='traffic')setTool('select');fitZoom();deselect();}", mode)
        p.wait_for_timeout(400)
        a = p.evaluate("(a=>[a.id,a.x,a.y,a.w,a.h,placeName(a)])(trafficNow().areas.find(a=>a.kind==='building'))")
        x, y, m = p.evaluate("()=>{const r=cv.getBoundingClientRect();return [r.left,r.top,ui.px]}")
        at = [x + (a[1] + a[3] * .3) * m, y + (a[2] + a[4] * .3) * m]
        p.mouse.move(*at); p.mouse.down(); p.mouse.move(at[0] + 40, at[1] + 25, steps=5); p.mouse.up()
        p.wait_for_timeout(150)
        t.ok(f"{a[5]} stays put" in p.inner_text("#toast"), f"{mode}: why it stayed: " + p.inner_text("#toast"))
        t.same(p.evaluate("i=>(a=>[a.x,a.y])(trafficNow().areas.find(a=>a.id===i))", a[0]), a[1:3], f"{mode}: and it did stay")
        p.click("#toast button")
        p.wait_for_timeout(200)
        t.same(p.evaluate("[editing(),ui.building||ui.traffic.sel?.id]"), [True, a[0]], f"{mode}: one click unlocks it, with it chosen")
        t.same(p.errors, [], "no errors")
        p.evaluate("()=>{setEditing(false);$('#toast').classList.remove('show');}")
        p.mouse.click(*at)
        p.wait_for_timeout(200)
        t.ok("stays put" not in p.inner_text("#toast"), f"{mode}: a click alone says nothing")


@check
def edit_site_bar_has_room(t):
    IN = """()=>{const b=$('#selTools'),r=b.getBoundingClientRect(),k=[...b.children].filter(e=>e.getClientRects().length).map(e=>[e.textContent.trim(),e.getBoundingClientRect()]);
      return {over:k.filter(([,q],i)=>k[i+1]&&k[i+1][1].left<q.right-1).map(q=>q[0]),out:k.filter(([,q])=>q.right>r.right+1||q.height>58||q.width<8).map(q=>q[0])}}"""
    for w, h in ((1280, 720), (1366, 768), (1440, 850)):
        p = t.page(width=w, height=h)
        p.evaluate(SITE)
        p.evaluate("()=>{setMode('arrange');refreshAll();setEditing(true);ui.building=trafficNow().areas.find(a=>a.kind==='building').id;updateSelTools();render();}")
        p.wait_for_timeout(300)
        t.same(p.evaluate(IN), {"over": [], "out": []}, f"a building chosen, {w} wide")
        p.evaluate("()=>{setEditing(false);const s=blankState();s.grid=makeRectArea(12,8,.5,4,true);showState(s,true);const t=libType(LIBRARY.find(l=>l.key==='bench'),2,1,1,'Bench');state.types.push(t);syncInstances(t);Object.assign(state.instances[0],{x:10,y:10,r:0,placed:true});refreshAll();pick([state.instances[0].id]);updateSelTools();}")
        p.wait_for_timeout(300)
        t.same(p.evaluate(IN), {"over": [], "out": []}, f"a thing chosen, {w} wide")


@check
def edit_site_ends_with_done_on_a_bay(t):
    p = t.page(width=1366, height=768)
    p.evaluate("()=>{const s=blankState();s.grid=makeRectArea(24,15,.5,2,true);showState(s,true);setMode('arrange');addBay(boxSquares({x:6,y:6,w:10,h:8}),'Bay 1');}")
    p.wait_for_timeout(200)
    p.keyboard.press("Enter")
    p.click("#selTools [data-ed=done]")
    p.wait_for_timeout(200)
    t.same(p.evaluate("[editing(),document.body.classList.contains('ns-edit')]"), [False, False], "Done is done with editing too")


@check
def edit_site_no_note_for_what_is_in_the_hand(t):
    p = t.page(width=1366, height=768)
    p.evaluate("""()=>{const s=blankState();s.grid=makeRectArea(12,8,.5,2,true);showState(s,true);const t=libType(LIBRARY.find(l=>l.name==='Roller door'||l.key==='roller'),4,.5,1,'Way in');
      state.types.push(t);syncInstances(t);ui.addNote={ids:[state.instances[0].id]};refreshAll();}""")
    t.ok(p.is_visible("#placeNote"), "one that is waiting is said to be")
    p.evaluate("()=>placeInWall(state.types[0].id)")
    t.ok(not p.is_visible("#placeNote"), "not while it is in the hand")
    p.keyboard.press("Escape")
    p.wait_for_timeout(150)
    t.ok(p.is_visible("#placeNote"), "and again when it is put back")
