"""One building with everything inside it, saved as a file and brought into another site."""
import json

from tryout4 import settle
from written_site import AREA, FLOOR, UPPER, start

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


# what is inside a building, by the building's id, with nothing in it that is only an id of the site
INSIDE = """id=>placeOf(id).storeys.map(f=>withFloor(f.s,()=>{const o=serialize();delete o.savedAt;delete o.name;delete o.settings;delete o.needs;for(const r of o.traffic?.routes||[]){delete r.from;delete r.fromEnd;}return [f.name,JSON.stringify(o)]}))"""
SITE = "()=>(state.traffic?.areas||[]).filter(a=>a.kind==='building').map(a=>[a.name,a.w*state.grid.cellSize,a.h*state.grid.cellSize])"
BLANK = "([l,w,cs])=>{const s=blankState();s.grid=makeRectArea(l,w,cs,2,false);showState(s,true);setMode('arrange');}"


def saved(p, press):
    with p.expect_download() as d:
        press()
    return d.value.path()


def spot(p, x, y):
    a, b, m = p.evaluate("()=>{const r=cv.getBoundingClientRect();return [r.left,r.top,ui.px/state.grid.cellSize]}")
    return a + x * m, b + y * m


def put(p, x, y):
    p.mouse.move(*spot(p, x - 2, y - 2))
    p.mouse.move(*spot(p, x, y), steps=3)
    p.mouse.click(*spot(p, x, y))
    settle(p)


@check
def building_file_goes_to_another_site(t):
    p = start(t)
    p.evaluate(UPPER)
    wid = p.evaluate(AREA, "Workshop")
    was, size = p.evaluate(INSIDE, wid), [q for q in p.evaluate(SITE) if q[0] == "Workshop"][0]
    p.evaluate("id=>{goLayout();setMode('arrange');setEditing(false);deselect();ui.building=id;updateSelTools();}", wid)
    path = saved(p, lambda: (p.click('#selTools [data-b="file"]'), p.click("#shFile")))
    p.click("#shDone")
    p.evaluate("id=>openPlace(id)", wid)
    settle(p, 600)
    p.evaluate("()=>{$('#menuBuilding').closest('.menu').classList.add('open');}")
    again = saved(p, lambda: p.click("#menuBuilding"))
    a, b = [json.load(open(f, encoding="utf-8")) for f in (path, again)]
    t.same([a["places"][0]["storeys"][0]["floor"]["instances"], a["traffic"]["areas"][0]["name"]], [b["places"][0]["storeys"][0]["floor"]["instances"], "Workshop"], "the same from the site and from inside")
    # by itself: an ordinary project with one building
    p.evaluate("o=>showState(deserialize(o),true)", a)
    settle(p)
    t.same([p.evaluate(SITE), p.evaluate(INSIDE, p.evaluate(AREA, "Workshop"))], [[size], was], "it opens by itself with everything in it")
    # into another site, twice
    p.evaluate(BLANK, [90, 60, 0.5])
    settle(p)
    undo = p.evaluate("undoStack.length")
    p.click("#strip [data-tool3=room]")
    t.ok(p.is_visible("#roomFile"), "under Bay or building")
    with p.expect_file_chooser() as c:
        p.click("#roomFile")
    c.value.set_files(path)
    p.wait_for_function("moving()")
    t.same(p.evaluate("[undoStack.length,state.traffic?.areas?.length||0]"), [undo, 0], "in the hand, and not on the site yet")
    p.keyboard.press("Escape")
    t.same(p.evaluate("[!!moving(),(state.places||[]).length]"), [False, 0], "Esc leaves it out")
    p.set_input_files("#buildingFile", path)
    p.wait_for_function("moving()")
    put(p, 30, 25)
    got = p.evaluate("()=>[undoStack.length,state.traffic.areas[0].id===ui.building,editing()]")
    t.same([got, p.evaluate(SITE)], [[undo + 1, True, True], [size]], "a click puts it down, chosen and unlocked, the same size on other squares")
    one = p.evaluate("ui.building")
    t.same(p.evaluate(INSIDE, one), was, "everything inside, on both storeys")
    mid = p.evaluate("()=>midOf(areaHere(ui.building)).map(v=>v*state.grid.cellSize)")
    t.ok(max(abs(mid[0] - 30), abs(mid[1] - 25)) < 0.51, f"where it was clicked: {mid}")
    p.set_input_files("#buildingFile", path)
    p.click("#brOk")
    p.wait_for_function("moving()")
    put(p, 68, 40)
    t.same([q[0] for q in p.evaluate(SITE)], ["Workshop", "Workshop 2"], "the same file again is another building")
    p.evaluate("id=>placeOf(id).storeys[0].s.instances.forEach(i=>i.placed=false)", p.evaluate("ui.building"))
    t.same(p.evaluate(INSIDE, one), was, "and changing one leaves the other")
    p.evaluate("()=>{undo();undo();}")
    t.same(p.evaluate(SITE), [], "Undo takes them away")
    p.evaluate("()=>{redo();saveNow();}")
    p.reload()
    p.wait_for_function("state&&state.places")
    t.same(p.evaluate(INSIDE, one), was, "Redo brings it back with its inside, and it is there after a reload")
    t.same(p.errors, [], "no errors")


@check
def building_file_in_place_of_another(t):
    p = start(t)
    wid, n = p.evaluate(AREA, "Workshop"), p.evaluate("listProjects().length")
    p.evaluate("id=>{window.keep=buildingProject(id);goLayout();setMode('arrange');ui.building=id;}", wid)
    was, mid = p.evaluate(INSIDE, wid), p.evaluate("id=>midOf(areaHere(id))", wid)
    p.evaluate("()=>{const o=JSON.parse(JSON.stringify(keep));o.traffic.areas[0].name='New workshop';askWhere(buildingsIn(o));}")
    t.same(p.evaluate("$('#brWhere').value"), "", "somewhere new, unless another is picked")
    p.select_option("#brWhere", wid)
    t.ok("copy of the project" in p.inner_text("#brSays"), "it says a copy is kept")
    p.click("#brOk")
    settle(p)
    got = p.evaluate("()=>({names:state.traffic.areas.filter(a=>a.kind==='building').map(a=>a.name),id:ui.building,n:listProjects().length})")
    t.ok("New workshop" in got["names"] and "Workshop" not in got["names"] and got["n"] == n + 1, f"swapped, with a copy kept: {got}")
    t.same([p.evaluate("id=>midOf(areaHere(id))", got["id"]), p.evaluate(INSIDE, got["id"])], [mid, was], "on the same spot, with its own inside")
    t.ok("no longer" not in p.inner_text("#toast"), "its doors are where they were, so every route still reaches it: " + p.inner_text("#toast"))
    p.evaluate("()=>undo()")
    t.same(p.evaluate(INSIDE, p.evaluate(AREA, "Workshop")), was, "Undo puts the old one back, inside and all")
    t.same(p.errors, [], "no errors")


@check
def building_file_from_any_project(t):
    p = start(t)
    # a floor with no site is a building too
    p.evaluate("()=>{const s=blankState();s.name='Shed';s.grid=makeRectArea(9.5,6,0.5,2,true);window.shed=withFloor(s,()=>serialize());window.site3=JSON.parse(JSON.stringify(serializeProject()));}")
    p.evaluate(BLANK, [60, 40, 1])
    p.evaluate("()=>askWhere(buildingsIn(shed))")
    put(p, 20, 20)
    t.same(p.evaluate(SITE), [["Shed", 11, 7]], "one floor comes in as a building, to whole squares of the site")
    f = p.evaluate("()=>{const f=state.places[0].storeys[0];return [f.ox,f.oy]}")
    t.same(f, [1 - 0.25, 1], "with what is left over shared between two sides")
    # one of several
    p.evaluate("()=>askWhere(buildingsIn(site3))")
    t.ok(p.is_visible("#brWhich") and p.locator("#brWhich option").count() > 1, "a site with several: which one is asked")
    p.keyboard.press("Escape")
    # not a file of ours, and one too big for here
    p.set_input_files("#buildingFile", files=[{"name": "x.json", "mimeType": "application/json", "buffer": b"{oops"}])
    p.wait_for_selector("#dlgOk", state="visible")
    t.ok("damaged" in p.inner_text("#dlgMsg"), "a damaged file is said to be")
    p.click("#dlgOk")
    p.evaluate(BLANK, [6, 5, 0.5])
    p.evaluate("()=>askWhere(buildingsIn(shed))")
    settle(p)
    t.ok("bigger than this whole drawing" in p.inner_text("#toast") and not p.evaluate("!!moving()"), "too big for here is said: " + p.inner_text("#toast"))
    t.same(p.errors, [], "no errors")
