"""What round 9 of the testers ran into: sending from Share, names that go along, buildings one can see into, free-standing shelving, locks."""
import json

from angles import floor
from building_files import saved
from edit_site import SITE
from favourites import SET, drag_out
from tryout4 import settle
from written_site import AREA, start

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


CATCH = "()=>{window.copied='';copyWords=async t=>{window.copied=t;return true};}"
ISSUES = "()=>checkLayout().map(i=>[i.code,i.severity])"


def copied(p):
    p.evaluate("window.copied=''")
    p.click("#sendCopy")
    p.wait_for_function("window.copied")
    return json.loads(p.evaluate("window.copied"))


@check
def round9_share_sends_what_was_chosen(t):
    p = floor(t, 30, 16)
    p.evaluate(SET)
    p.evaluate(CATCH)
    p.click("#btnExportImg")
    t.same(p.eval_on_selector_all("#sendWhat option", "l=>l.map(o=>o.textContent)"), ["Bay: Bay 1, with what is in it", "The whole plan"], "nothing chosen: the bay by name, and the whole plan")
    t.same(p.evaluate("$('#sendWhat').selectedOptions[0].textContent"), "The whole plan", "the whole plan to begin with")
    t.ok(not p.is_visible("#sendCopy"), "which goes as a file")
    path = saved(p, lambda: p.click("#sendFile"))
    t.same(len(json.load(open(path, encoding="utf-8"))["instances"]), 2, "and it is the project")
    p.select_option("#sendWhat", label="Bay: Bay 1, with what is in it")
    got = copied(p)
    t.same([got["kind"], got["list"][0]["name"], len(got["list"][0]["things"]), len(got["list"][0]["bays"])], ["favourites", "Bay 1", 2, 1], "a bay, with what is in it")
    t.ok("Add something sent to you" in p.inner_text("#sendSays"), "and what the other person does")
    p.keyboard.press("Escape")
    p.evaluate("()=>{selection=new Set(state.instances.map(i=>i.id));ui.selected=state.instances[1].id;updateSelTools();render();}")
    p.click("#btnExportImg")
    t.same(p.evaluate("$('#sendWhat').selectedOptions[0].textContent"), "What you chose: 2 things", "with things chosen, those come first")
    got = copied(p)
    t.same(len(got["list"][0]["things"]), 2, "both go")
    t.same(p.evaluate("t=>keepShared(whatCame(readShared(t)))", json.dumps(got)).split(" is in")[0], "Set of 2", "and can be taken in")
    p.keyboard.press("Escape")
    # and from the bay itself
    p.evaluate("()=>{deselect();openBayCard('z1',false,false);}")
    p.click("#bayCard [data-b=send]")
    t.ok(p.is_visible("#shareModal") and "Bay 1" in p.inner_text("#shareModal .mh"), "Send on the bay's card")
    p.evaluate("window.copied=''")
    p.click("#shCopy")
    p.wait_for_function("window.copied")
    t.same(json.loads(p.evaluate("window.copied"))["list"][0]["name"], "Bay 1", "sends that bay")
    for w, h in ((1280, 720), (1366, 768)):
        p.set_viewport_size({"width": w, "height": h})
        p.wait_for_timeout(150)
        p.evaluate("()=>{closeModals();openExport();}")
        t.ok(p.evaluate("()=>{const r=$('#exPng').getBoundingClientRect();return r.bottom<=innerHeight&&$('#sendFile').getBoundingClientRect().top>0}"), f"all of the window is on the screen at {w}")
    t.same(p.errors, [], "no errors")


@check
def round9_share_sends_a_building(t):
    p = start(t)
    p.evaluate(CATCH)
    wid = p.evaluate(AREA, "Workshop")
    p.evaluate("id=>{goLayout();setMode('arrange');setEditing(false);deselect();ui.building=id;updateSelTools();}", wid)
    p.click("#btnExportImg")
    t.ok(p.evaluate("$('#sendWhat').selectedOptions[0].textContent").startswith("Building: Workshop"), "the one chosen is offered first")
    got = copied(p)
    t.same([a["name"] for a in got["traffic"]["areas"]], ["Workshop"], "it goes by itself, with its inside")
    t.ok(got["places"][0]["storeys"][0]["floor"]["instances"], "which has things in it")
    # the sheet has its own say about insides
    p.wait_for_selector("#exWithin")   # the choices are filled in a moment after the window opens
    t.ok(p.is_visible("#exWithin") and p.is_checked("#exWithin"), "what is inside is on the sheet to begin with")
    pic = "()=>composeExport({...exportOpts(),sheet:'layout'}).toDataURL()"
    full = p.evaluate(pic)
    p.evaluate("()=>{ui.showInside=false;}")
    t.ok(p.evaluate(pic) == full, "a View switch does not change the sheet")
    p.uncheck("#exWithin")
    bare = p.evaluate(pic)
    t.ok(bare != full, "the sheet's own does")
    p.evaluate("()=>{ui.showInside=true;}")
    t.ok(p.evaluate(pic) == bare, "and View still does not")
    t.same(p.errors, [], "no errors")


@check
def round9_the_name_goes_along(t):
    p = floor(t, 30, 16)
    p.evaluate(SET)
    p.evaluate("()=>{const f=(n,ids,b)=>favOf(n,ids.map(instById),b),i=state.instances.map(i=>i.id);state.instances[0].label='';changeFavs(l=>[...l,f('Good solid bench',[i[0]],[]),f('Std bay v2',i,['z1']),f(nameOf(state.instances[0]),[i[0]],[])]);}")
    settle(p)
    n = p.evaluate("state.instances.length")
    drag_out(p, "Good solid bench", 14, 4)
    drag_out(p, "Good solid bench", 14, 8)
    t.same(p.evaluate("n=>state.instances.slice(n).map(nameOf)", n), ["Good solid bench", "Good solid bench 2"], "the name it was sent under, told apart when there are two")
    drag_out(p, "Std bay v2", 22, 8)
    t.ok("Std bay v2" in p.evaluate("state.zones.map(z=>z.name)"), "and a bay's")
    n = p.evaluate("state.instances.length")
    p.evaluate("()=>{takeFromShelf('fav:'+favs[2].id);dropFavAnywhere(ui.placing);}")
    t.same(p.evaluate("n=>state.instances[n].label", n), "", "one never given a name stays a plain bench")
    t.same(p.errors, [], "no errors")


@check
def round9_shelving_may_stand_free(t):
    p = floor(t, 20, 14)
    for key in ("shelf", "cab", "cupboard", "lathe", "mitre"):
        p.evaluate("k=>{state.instances=[];state.types=[];mk(k,10,7,0);refreshAll();}", key)
        t.same(p.evaluate(ISSUES), [], f"{key}: nothing to say about it")
    t.ok(p.evaluate("()=>{const i=state.instances[0];return fitsHere(i.id,i.x+2,i.y,i.r)}"), "and no red while it is dragged")
    p.evaluate("()=>{state.instances=[];state.types=[];mk('rack',10,7,0);refreshAll();}")
    t.same(p.evaluate(ISSUES), [["wall-side", "warning"]], "tall racking: a note, not a fault")
    p.wait_for_function("document.querySelector('footer').innerText.includes('1 note')")
    t.ok(True, "said quietly")
    p.evaluate("()=>{state.instances=[];state.types=[];mk('ext',10,7,0);refreshAll();}")
    t.same(p.evaluate(ISSUES), [["wall-side", "error"]], "a fire extinguisher does need one")
    p.evaluate("()=>{state.instances=[];state.types=[];mk('shelf',10,7,0);mk('bench',10.2,7,0);refreshAll();}")
    t.ok(p.evaluate(ISSUES), "one thing in another is still said")
    t.same(p.errors, [], "no errors")


@check
def round9_going_in_ends_edit_site(t):
    p = start(t)
    wid = p.evaluate(AREA, "Workshop")
    p.evaluate("id=>{goLayout();setMode('arrange');setEditing(true);openPlace(id);}", wid)
    settle(p, 700)
    t.same(p.evaluate("[!!site.at,editing(),document.body.classList.contains('ns-edit')]"), [True, False, False], "inside it is things that are moved")
    t.same(p.errors, [], "no errors")


@check
def round9_a_padlock_before_the_drag(t):
    p = t.page(width=1366, height=768)
    p.evaluate(SITE)
    p.evaluate("()=>{refreshAll();setMode('arrange');setEditing(false);fitZoom();deselect();}")
    p.wait_for_timeout(300)
    at = p.evaluate("()=>{const a=trafficNow().areas.find(a=>a.kind==='building'),r=cv.getBoundingClientRect();return [r.left+(a.x+a.w*.3)*ui.px,r.top+(a.y+a.h*.6)*ui.px,a.id]}")
    p.mouse.move(at[0], at[1])
    p.wait_for_timeout(80)
    t.same(p.evaluate("es.lock"), at[2], "a padlock on the one under the pointer")
    p.mouse.down()
    p.mouse.move(at[0] + 40, at[1] + 20, steps=4)
    p.mouse.up()
    p.wait_for_timeout(200)
    b = p.locator("#toast button").bounding_box()
    t.ok(abs(b["x"] - at[0]) < 420 and abs(b["y"] - at[1]) < 160, f"the button to unlock is by the hand: {b}")
    p.mouse.click(at[0] + 200, at[1] + 60)
    t.ok(not p.evaluate("$('#toast').classList.contains('show')"), "it is out of the way of the next press")
    p.mouse.move(at[0], at[1])
    p.mouse.down()
    p.mouse.move(at[0] + 40, at[1] + 20, steps=4)
    p.mouse.up()
    p.wait_for_timeout(200)
    p.click("#toast button")
    p.mouse.move(at[0] + 5, at[1] + 5)
    p.wait_for_timeout(80)
    t.same(p.evaluate("[editing(),es.lock]"), [True, None], "and no padlock once it is unlocked")
    p.evaluate("()=>{setEditing(false);toast('Something else');}")
    t.ok(p.evaluate("$('#toast').style.maxWidth") != "330px", "the next message is back in its own place")
    t.same(p.errors, [], "no errors")
