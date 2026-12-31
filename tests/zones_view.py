"""Deselecting, the switches for each kind of zone, and making room for things that need a wall."""
from common import *

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


PIXELS = "()=>{render();return cv.toDataURL();}"
ALL = "()=>JSON.stringify({...serialize(true),savedAt:0})"


@check
def deselect_every_way(t):
    p = t.page()
    p.evaluate("async()=>{await loadExample('workshop');goStep(3);}")
    p.wait_for_timeout(300)
    pick = "(n)=>{const a=state.instances.filter(i=>i.placed).slice(0,n);selection=new Set(a.map(i=>i.id));ui.selected=a[0].id;updateSelTools();render();}"
    none = "ui.selected===null&&selection.size===0"
    before = p.evaluate(ALL)
    for n in (1, 3):
        p.evaluate(pick, n)
        p.click("#selTools [data-a=deselect]")
        t.ok(p.evaluate(none), f"the button, with {n} selected")
        p.evaluate(pick, n)
        p.keyboard.press("Escape")
        t.ok(p.evaluate(none), f"Esc, with {n} selected")
        p.evaluate(pick, n)
        wrap = p.locator("#canvasWrap").bounding_box()
        p.mouse.click(wrap["x"] + 6, wrap["y"] + 40)
        t.ok(p.evaluate(none), f"a click beside the drawing, with {n} selected")
        p.evaluate(pick, n)
        at = p.evaluate("""()=>{const r=cv.getBoundingClientRect(),g=state.grid;for(let k=0;k<g.cells.length;k++){const x=k%g.cols,y=(k-x)/g.cols;
          if(g.cells[k]===1&&!instanceAt({x,y}))return [r.left+(x+.5)*ui.px,r.top+(y+.5)*ui.px];}}""")
        p.mouse.click(*at)
        t.ok(p.evaluate(none), f"a click on empty floor, with {n} selected")
    t.same(p.evaluate(ALL), before, "nothing in the project changed")


@check
def zone_switches(t):
    p = t.page()
    p.evaluate("""async()=>{await loadExample('workshop');const w=typeOf(state.instances.find(i=>i.placed&&typeOf(i).name==='Workbench'));w.clear={front:1};w.rev=(w.rev||0)+1;refreshAll();
      evalNow();ui.selected=null;selection.clear();goStep(3);}""")
    p.wait_for_timeout(300)
    first, figures = p.evaluate(PIXELS), p.inner_text("#scoreStrip")
    saved, sheet = p.evaluate(ALL), "()=>composeExport({main:'current',before:null,title:'x',legend:true,grid:true,zones:true,paths:true}).toDataURL()"
    printed = p.evaluate(sheet)
    p.click("#btnView")
    for box in ("optZones", "optSpaces", "optWalk", "optKeep", "optDanger", "optNarrow", "optAccess", "optRoom"):
        p.click("#" + box)
        t.ok(p.evaluate(PIXELS) != first, f"{box} changes the drawing")
        t.same(p.evaluate(sheet) == printed, True, f"{box} leaves the sheet alone")
        shown = box in ("optAccess", "optRoom")
        t.same(p.inner_text("#btnView").strip(), "View" if shown else "View · 1 hidden", f"{box}: View says so")
        p.click("#" + box)
        t.ok(p.evaluate(PIXELS) == first, f"{box} and back")
    for box in ("optWalk", "optDanger", "optKeep"):
        p.click("#" + box)
    t.same(p.inner_text("#btnView").strip(), "View · 3 hidden", "counts them")
    t.same(p.inner_text("#scoreStrip"), figures, "the figures are the same")
    # painting shows what is painted
    hidden = p.evaluate(PIXELS)
    p.evaluate("setMode('paint')")
    t.ok(p.evaluate(PIXELS) != hidden, "walkways come back while painting")
    p.evaluate("setMode('arrange')")
    t.ok(p.evaluate(PIXELS) == hidden, "and go again")
    # one that is selected always shows its own
    p.evaluate("()=>{const i=state.instances.find(i=>i.placed&&(typeOf(i).danger||[]).length);window.dz=0;const was=drawDanger;drawDanger=(...a)=>{dz++;return was(...a);};ui.selected=i.id;render();}")
    t.ok(p.evaluate("dz>=1"), "the exclusion zone of the selected object is drawn")
    p.evaluate("()=>{ui.selected=null;render();}")
    p.wait_for_timeout(200)
    p.reload()
    p.wait_for_function("typeof state!=='undefined'&&!!state")
    t.same(p.evaluate("[ui.showWalk,ui.showDanger,ui.showKeep,ui.showNarrow]"), [False, False, False, True], "remembered in this browser")
    p.click("#btnView")
    p.click("#viewAll")
    t.same(p.evaluate("[ui.showWalk,ui.showDanger,ui.showKeep,hiddenZones().length]"), [True, True, True, 0], "Show the hidden zones")
    t.same(p.inner_text("#btnView").strip(), "View", "and View is plain again")
    t.ok("showWalk" not in saved and "optWalk" not in saved, "not in the project")


GARAGE = """()=>{state.types=[];state.instances=[];state.jobs=[];state.rules=[];state.zones=[];state.snapshots=[];state.grid=makeRectArea(6.2,4.1,.1,4,true);rotCache.clear();ui.selected=null;ui.askedBefore=true;
  for(const [k,w,d,n] of [['tablesaw',1,.8],['bench',1.8,.7],['bandsaw'],['drill'],['planer',1,.6],['extractor',.6,.6],['bicycle',0,0,2],['ext'],['chest']]){
    const q=LIBRARY.find(q=>q.key===k),t=libType(q,w||q.w,d||q.d,n||1,q.name);state.types.push(t);syncInstances(t);}refreshAll();goStep(2);}"""


@check
def room_can_be_made_at_a_full_wall(t):
    p = t.page()
    p.evaluate(GARAGE)
    p.wait_for_timeout(300)
    waiting = p.evaluate("state.instances.filter(i=>!i.placed).map(i=>typeOf(i).name)")
    t.ok("Fire extinguisher" in waiting or len(waiting) > 0, f"the garage has things waiting: {waiting}")
    t.ok("no free stretch of wall left" in p.inner_text("#placeNote"), "the note says the walls are full: " + p.inner_text("#placeNote"))
    before = p.evaluate(ALL)
    where = p.evaluate("Object.fromEntries(state.instances.filter(i=>i.placed).map(i=>[i.id,[i.x,i.y,i.r].join()]))")
    wrong = p.evaluate("errorsOf(checkLayout()).length")
    p.click("#placeRoom")
    p.wait_for_timeout(200)
    left = p.evaluate("state.instances.filter(i=>!i.placed).map(i=>typeOf(i).name)")
    t.ok(len(left) < len(waiting), f"at least one went in: {waiting} then {left}")
    t.ok(p.evaluate("errorsOf(checkLayout()).length") <= wrong, "nothing new to fix")
    now = p.evaluate("Object.fromEntries(state.instances.filter(i=>i.placed).map(i=>[i.id,[i.x,i.y,i.r].join()]))")
    moved = p.evaluate("ids=>ids.map(id=>nameOf(instById(id)))", [k for k in where if now[k] != where[k]])
    said = p.inner_text("#toast")
    t.ok(0 < len(moved) <= 2 * (len(waiting) - len(left)) and all(m in said for m in moved), f"it says what it moved: {moved}: {said}")
    t.ok("no free stretch of wall" not in p.inner_text("#starterNote"), "the old message is gone from the panel")
    p.click("#toast button")
    p.wait_for_timeout(200)
    t.same(p.evaluate(ALL), before, "one Undo puts everything back")


@check
def making_room_leaves_pinned_things(t):
    p = t.page()
    p.evaluate(GARAGE)
    p.evaluate("()=>{state.instances.forEach(i=>{if(i.placed)i.pinned=true;});refreshAll();}")
    before = p.evaluate("JSON.stringify(state.instances)")
    p.click("#placeRoom")
    p.wait_for_timeout(200)
    t.same(p.evaluate("JSON.stringify(state.instances)"), before, "nothing pinned is moved")
    t.ok("No room could be made" in p.inner_text("#toast"), "and it says so")


@check
def what_the_second_garage_found(t):
    p = t.page()
    p.evaluate(GARAGE)
    words = """()=>{const out=[],f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(s,...r){out.push(String(s));return f.call(this,s,...r);};
      try{%s}finally{CanvasRenderingContext2D.prototype.fillText=f;}return out;}"""
    label = p.evaluate(words % "ui.selected=state.instances[0].id;render();")
    t.ok(any("5.6" in w and "with the space it needs" in w for w in label), f"the saw's label counts the 2.4 m each side: {[w for w in label if ' m' in w]}")
    foot = p.evaluate(words % "composeExport({main:'current',before:null,title:'x',legend:true,grid:true});")
    left = p.evaluate("listNames(state.instances.filter(i=>!i.placed))")
    t.ok(left and any("put aside: " + left in w for w in foot), f"the sheet names what is left out: {foot[-2:]}")
    t.ok(not any(w.startswith("Everything fits") for w in foot), "and doesn't say everything fits")
    for key, name in (("firstaid", "First aid kit"), ("sink", "Sink")):
        t.ok(p.evaluate("k=>{const q=LIBRARY.find(q=>q.key===k),d=libType(q,q.w,q.d,1,q.name);return d.wall.length>0&&d.access.length>0;}", key), f"{name} is in the library, against a wall")
    for size in ((1440, 640), (390, 700)):
        p.set_viewport_size({"width": size[0], "height": size[1]})
        p.evaluate("pick([]);updateSelTools();render();document.querySelector('#btnView').scrollIntoView({block:'end'})")
        p.wait_for_timeout(200)
        p.click("#btnView")
        box = p.locator("#btnView + .dd").bounding_box()
        t.ok(box["y"] >= 0, f"{size}: the View menu stays on the screen, top at {box['y']}")
        p.keyboard.press("Escape")


@check
def new_things_keep_off_vehicle_routes(t):
    p = t.page()
    p.evaluate("""()=>{state.types=[];state.instances=[];state.jobs=[];state.rules=[];state.zones=[];state.snapshots=[];state.grid=makeRectArea(10,8,.5,2,true);rotCache.clear();ui.askedBefore=true;
      state.traffic={routes:[{id:'r1',name:'In',vehicle:'forklift',width:3,twoWay:false,pts:[[4,5],[21,5]]}]};refreshAll();goStep(2);}""")
    add = """([key,n])=>{const q=LIBRARY.find(q=>q.key===key),t=libType(q,q.w,q.d,n,q.name);state.types.push(t);syncInstances(t);refreshAll();
      return [state.instances.filter(i=>i.placed).length,leftOnRoutes(Object.fromEntries(state.instances.filter(i=>i.placed).map(i=>[i.id,i]))).length];}"""
    n = 0
    for key, k in (("bench", 3), ("cab", 3), ("bin", 2)):
        n += k
        t.same(p.evaluate(add, [key, k]), [n, 0], f"{key} × {k} go on the floor, none on the route")
    # when the route takes all the floor there is, things still go down rather than vanish
    p.evaluate("()=>{state.traffic.routes[0].width=20;state.types=[];state.instances=[];refreshAll();}")
    t.same(p.evaluate(add, ["bin", 1])[0], 1, "with nowhere else, it is put on the route")


@check
def zones_space_objects_need(t):
    """The space each object needs lies faintly on the floor, so that free floor can be seen"""
    p = t.page(width=1366, height=768)
    p.evaluate("""()=>{closeModals();chooseScreen(true);const s=blankState();s.grid=makeRectArea(20,12,1,0,false);
      const ty={id:'b',name:'Bench',color:'#d97706',qty:2,rotate:true,cells:[[0,0],[1,0]],access:[[0,1],[1,1]],wall:[],danger:[],rev:0,placement:'floor'};
      s.types.push(ty);showState(s,true);syncInstances(state.types[0],false);
      Object.assign(state.instances[0],{x:4,y:3,placed:true});ui.showGrid=false;refreshAll();goLayout();fitZoom();}""")
    p.wait_for_timeout(300)
    # how dark the middle of a square is: 255 is bare floor
    dark = "([x,y])=>{const k=cv.width/(state.grid.cols*ui.px),d=mainG.getImageData(Math.round((x+.5)*ui.px*k),Math.round((y+.5)*ui.px*k),1,1).data;return d[0]}"
    bare, one = p.evaluate(dark, [12, 8]), p.evaluate(dark, [4, 4])
    t.ok(bare == 255 and 215 < one < 245, f"faint where someone stands, bare where it is free: {one}, {bare}")
    # a second bench across the aisle shares the space: no darker
    p.evaluate("()=>{Object.assign(state.instances[1],{x:4,y:5,r:2,placed:true});refreshAll();}")
    t.same(p.evaluate("cellsOf(state.instances[1],'access').some(([x,y])=>x===4&&y===4)"), True, "both need that square")
    t.same(p.evaluate(dark, [4, 4]), one, "two spaces on one square are no darker")
    p.evaluate("()=>{state.instances[1].placed=false;refreshAll();}")
    x, y, m = p.evaluate("()=>{const r=cv.getBoundingClientRect();return [r.left,r.top,ui.px]}")
    p.evaluate("()=>{Object.assign(state.instances[1],{x:14,y:3,r:0,placed:true});refreshAll();}")
    p.mouse.move(x + 14.5 * m, y + 3.5 * m)
    p.mouse.down()
    p.mouse.move(x + 13 * m, y + 6 * m)
    p.mouse.move(x + 12.5 * m, y + 7.5 * m)
    p.wait_for_timeout(150)
    t.ok(p.evaluate(dark, [4, 4]) < one - 20, "stronger while something is carried")
    t.same(p.evaluate(dark, [14, 4]), 255, "none where the one being carried came from")
    p.mouse.up()
    p.keyboard.press("Escape")
    p.wait_for_timeout(150)
    p.evaluate("()=>{document.querySelector('#optSpaces').click();}")
    t.same(p.evaluate(dark, [4, 4]), 255, "View takes it away")
    t.same(p.errors, [], "no errors")
