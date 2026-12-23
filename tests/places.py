"""A site with places inside it: saving, opening, coming back and undo.

    python tests/check.py places
"""
from projects import CONTENT, profile, ready, settle, tab

CHECKS = []
WHOLE = "()=>{const o=serializeProject();delete o.savedAt;return JSON.stringify(o);}"
# a yard with a building, a repair bay and a solid obstacle on it
SITE = """()=>{const s=blankState();s.name='Works';s.grid=makeRectArea(80,60,1,2,false);
  s.traffic=fullTraffic({areas:[{id:'shed',kind:'building',name:'Shed',x:10,y:10,w:30,h:20},{id:'bay',kind:'bay',x:50,y:10,w:12,h:8},{id:'rock',kind:'solid',x:50,y:40,w:5,h:5}]});
  showState(s,true);goTraffic(3);}"""
BENCH = "()=>{pushUndo();const t={id:'bench',name:'Bench',color:'#4f86c6',qty:1,rotate:true,cells:[[0,0],[1,0]],access:[],wall:[],danger:[],rev:0};state.types.push(t);syncInstances(t,false);Object.assign(state.instances[0],{x:8,y:8,placed:true});refreshAll();}"
WHERE = "()=>[site.at&&site.at.area,state.grid.cellSize,state.instances.length,document.querySelector('#placeBar').classList.contains('hidden')]"


def check(fn):
    CHECKS.append(fn)
    return fn


@check
def places_open_and_come_back(t):
    p = t.page()
    p.evaluate(SITE)
    p.evaluate("()=>{ui.traffic.sel={kind:'area',id:'shed'};renderTraffic();}")
    p.click("#tpOpen")
    t.same(p.evaluate(WHERE), ["shed", 0.5, 0, False], "the shed is open, on finer squares, with a way back")
    t.same(p.inner_text("#placeWhere"), "Shed", "it says where you are")
    # 30 x 20 m outside with a 0.5 m wall all round
    t.same(p.evaluate("[state.grid.cells.filter(v=>v===1).length/4,state.grid.cells.filter(v=>v===2).length]"), [29 * 19, 2 * 60 + 2 * 38], "its floor and walls match its size on the site")
    t.same(p.evaluate("ui.view"), "traffic", "still working on traffic")
    p.evaluate(BENCH)
    p.click("#placeBack")
    t.same(p.evaluate(WHERE), [None, 1, 0, True], "back on the site, which has no bench")
    p.evaluate("()=>{ui.traffic.sel={kind:'area',id:'rock'};renderTraffic();}")
    t.ok(not p.is_visible("#tpOpen"), "a solid obstacle can't be opened")
    p.evaluate("openPlace('shed')")
    t.same(p.evaluate(WHERE), ["shed", 0.5, 1, False], "the bench is still there")
    t.ok(not p.evaluate("openPlace('bay')"), "no places inside places")
    p.evaluate("backToSite();openPlace('bay')")
    t.same(p.evaluate("[state.grid.cells.includes(2),state.instances.length]"), [False, 0], "an open bay has no walls, and a floor of its own")
    t.same(p.errors, [], "no errors")


@check
def places_are_saved(t):
    ctx = profile(t)
    p = tab(t, ctx)
    p.evaluate(SITE)
    p.evaluate("openPlace('shed')")
    p.evaluate(BENCH)
    p.fill("#projName", "Renamed inside")
    p.keyboard.press("Tab")
    settle(p)
    before = p.evaluate(WHOLE)
    p.reload()
    ready(p)
    t.same(p.evaluate(WHERE), ["shed", 0.5, 1, False], "opens in the place it was left in")
    t.same(p.evaluate(WHOLE), before, "nothing lost or changed")
    t.ok(p.evaluate("()=>{const o=JSON.parse(JSON.stringify(serializeProject()));showState(deserialize(o),true);backToSite();return true;}"), "a file opens")
    t.same(p.evaluate("[state.name,state.traffic.areas.length,state.places[0].storeys[0].s.instances.length]"), ["Renamed inside", 3, 1], "the site has the new name and the bench is inside")
    t.same(p.evaluate("()=>{const o=JSON.parse(JSON.stringify(serializeProject()));o.places.push({area:'bay',storeys:[{floor:{app:'x'}}]},null,{area:3});return deserialize(o).places.length;}"), 1, "damaged insides don't stop the rest")
    t.same(p.errors, [], "no errors")


@check
def places_leave_other_projects_alone(t):
    p = t.page()
    for kind in ("workshop", "yard", "storage"):
        p.evaluate("k=>loadExample(k)", kind)
        p.wait_for_function("state.instances.length>0")
        t.same(p.evaluate(WHOLE), p.evaluate(CONTENT), f"{kind}: saved exactly as one floor")
        t.ok("places" not in p.evaluate(WHOLE) and not p.is_visible("#placeBar"), f"{kind}: no sign of places")


@check
def places_undo_goes_to_the_right_floor(t):
    p = t.page()
    p.evaluate(SITE)
    p.evaluate("openPlace('shed')")
    p.evaluate(BENCH)
    p.evaluate("()=>{backToSite();pushUndo();trafficEdit().areas.find(a=>a.id==='rock').x=60;refreshAll();}")
    end = p.evaluate(WHOLE)
    p.evaluate("undo()")
    t.same(p.evaluate("[site.at,state.traffic.areas.find(a=>a.id==='rock').x,storeyAt({area:'shed',storey:state.places[0].storeys[0].id}).s.instances.length]"), [None, 50, 1], "undo on the site leaves the inside alone")
    p.evaluate("undo()")
    t.same(p.evaluate(WHERE), ["shed", 0.5, 0, False], "the next undo goes inside to take the bench away")
    t.same(p.evaluate("site.root.traffic.areas.length"), 3, "the site is untouched")
    p.evaluate("redo()")
    t.same(p.evaluate(WHERE), ["shed", 0.5, 1, False], "redo puts it back")
    p.evaluate("redo()")
    t.same(p.evaluate(WHOLE), end, "and all of it is as it was")
    # a building deleted and brought back still has its inside
    p.evaluate("()=>{pushUndo();const T=trafficEdit();T.areas=T.areas.filter(a=>a.id!=='shed');refreshAll();}")
    t.ok("places" not in p.evaluate("Object.keys(serializeProject())"), "a building that is gone is not saved")
    p.evaluate("undo()")
    t.same(p.evaluate(WHOLE), end, "undo brings the building and its inside back")
    t.same(p.errors, [], "no errors")


@check
def places_lessons_give_the_place_back(t):
    p = t.page()
    p.evaluate(SITE)
    p.evaluate("openPlace('shed')")
    p.evaluate(BENCH)
    before = p.evaluate(WHOLE)
    p.evaluate("tutStart('space')")
    t.ok(p.evaluate("site.at===null&&site.root===null") and not p.is_visible("#placeBar"), "a lesson has a floor of its own")
    p.evaluate("tutEndBase(true)")
    t.same(p.evaluate(WHOLE), before, "the project comes back, in the same place")
    t.same(p.errors, [], "no errors")


@check
def places_optimiser_sees_only_the_open_one(t):
    p = t.page()
    p.evaluate(SITE)
    p.evaluate("openPlace('shed')")
    p.evaluate(BENCH)
    t.same(p.evaluate("(()=>{const P=prepareSearch(buildP());return [P.cols,P.rows,P.instances.length,P.jobs.length];})()"), p.evaluate("[state.grid.cols,state.grid.rows,1,0]"), "only this place's floor and objects")
    p.evaluate("backToSite()")
    t.same(p.evaluate("prepareSearch(buildP()).instances.length"), 0, "and the site has none of them")


def on_shed(p):
    return p.evaluate("()=>{const r=cv.getBoundingClientRect();return [r.left+25*ui.px,r.top+20*ui.px]}")


@check
def places_zoom_in_and_out(t):
    p = t.page()
    p.evaluate(SITE)
    p.wait_for_timeout(200)
    p.mouse.dblclick(*on_shed(p))
    t.same(p.evaluate("[site.at&&site.at.area,!!document.querySelector('#zoomOver')]"), ["shed", True], "a double click goes in, with the movement playing")
    p.wait_for_function("!document.querySelector('#zoomOver')")
    p.keyboard.press("Escape")
    t.same(p.evaluate("[site.at,!!document.querySelector('#zoomOver')]"), [None, True], "Escape comes back out")
    p.wait_for_function("!document.querySelector('#zoomOver')")
    # in the layout view too, and Escape first lets go of what is selected
    p.evaluate("goLayout()")
    p.evaluate("goStep(3)")
    p.wait_for_timeout(200)
    p.mouse.dblclick(*on_shed(p))
    t.same(p.evaluate("site.at&&site.at.area"), "shed", "the same in the layout view")
    p.wait_for_function("!document.querySelector('#zoomOver')")
    p.evaluate(BENCH)
    p.evaluate("()=>{goStep(3);ui.selected=state.instances[0].id;selection=new Set([ui.selected]);render();}")
    p.keyboard.press("Escape")
    t.same(p.evaluate("[!!site.at,ui.selected]"), [True, None], "Escape lets go of the bench first")
    p.keyboard.press("Escape")
    t.same(p.evaluate("site.at"), None, "then goes back to the site")
    # a bay that was never opened is not opened by accident
    p.wait_for_function("!document.querySelector('#zoomOver')")
    p.mouse.dblclick(*p.evaluate("()=>{const r=cv.getBoundingClientRect();return [r.left+56*ui.px,r.top+14*ui.px]}"))
    t.same(p.evaluate("[site.at,state.places.length]"), [None, 1], "a bay needs its button the first time")
    t.same(p.errors, [], "no errors")


@check
def places_no_movement_if_asked(t):
    p = t.page()
    p.emulate_media(reduced_motion="reduce")
    p.evaluate(SITE)
    p.evaluate("openPlace('shed')")
    t.same(p.evaluate("[site.at.area,!!document.querySelector('#zoomOver')]"), ["shed", False], "it jumps straight in")


@check
def places_roofs_and_insides(t):
    p = t.page()
    p.evaluate("loadExample('workshop')")
    p.click("#btnView")
    t.ok(not p.is_visible("#optRoofs"), "no roof switch without a building")
    p.keyboard.press("Escape")
    p.evaluate(SITE)
    p.evaluate("openPlace('shed')")
    p.evaluate(BENCH)
    p.evaluate("()=>{endZoom();backToSite();endZoom();}")
    # the colour in the middle of the bench, which is at 8,8 on 0.5 m squares: 2 m in from the corner of the shed
    see = "()=>{const d=devicePixelRatio||1;render();return [...mainG.getImageData(Math.round((10+2.25)*ui.px*d),Math.round((10+2.25)*ui.px*d),1,1).data].slice(0,3);}"
    roof = p.evaluate(see)
    p.click("#btnView")
    p.click("#optRoofs")
    bare = p.evaluate(see)
    t.ok(min(bare) > 200, f"roof off: plain floor {bare}")
    p.click("#optInside")
    inside = p.evaluate(see)
    t.ok(inside != bare and inside != roof, f"and what is inside: the bench {inside}")
    p.click("#optRoofs")
    t.ok(p.evaluate(see) not in (roof, inside), "with the roof on, it shows through")
    p.evaluate("openPlace('shed')")
    p.evaluate("()=>{endZoom();pushUndo();state.instances[0].x=30;refreshAll();backToSite();endZoom();}")
    p.click("#optRoofs")
    t.ok(p.evaluate(see) != inside, "the picture keeps up with changes made inside")
    t.same(p.errors, [], "no errors")
