"""The new screen, behind its switch in the Menu: a tool strip, a list, a bar along the bottom, and the floor in all the rest.

    python tests/check.py new_screen
"""
import hashlib, re

from dragging import AT
from screens import CONTRAST, LOAD as LOAD_AGAIN, NAMES, SELECT, SIDEWAYS, workshop

CHECKS = []
ON = "()=>chooseScreen(true)"
PROJECT = "JSON.stringify([(o=>{delete o.savedAt;return o})(serializeProject()),undoStack.length,redoStack.length])"
SAVED = "JSON.stringify(Object.keys(localStorage).filter(k=>k.startsWith('5s-layout-project')).sort().map(k=>[k,localStorage[k]]))"
# every element of the page in order, with what it is inside
TREE = "[...document.querySelectorAll('body *')].filter(e=>!e.closest('svg,script')).map(e=>e.tagName+'#'+e.id+'<'+e.parentElement.tagName+'#'+e.parentElement.id).join()"
PLACES = "JSON.stringify(['header','#steps','aside.left','#scoreStrip','#toolbar','#shelf','#canvasWrap','footer','#btnView'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [s,r.x,r.y,r.width,r.height]}))"
FLOOR = "()=>{const r=$('#canvasWrap').getBoundingClientRect();return r.width*r.height/innerWidth/innerHeight}"
# parts of the floor under something else (the small bar beside what is chosen is allowed: near_bar.py), and parts of the frame that lie over each other or off the screen
OVER = """()=>{const bad=[],box=s=>[s,$(s).getBoundingClientRect()],w=$('#canvasWrap'),r=w.getBoundingClientRect();
  for(let i=0;i<=8;i++)for(let j=0;j<=8;j++){const e=document.elementFromPoint(r.left+3+(r.width-6)*i/8,r.top+3+(r.height-6)*j/8);if(e!==w&&e!==$('#grid')&&!e?.closest('#nearBar'))bad.push('floor under '+(e&&(e.id||e.className)));}
  const parts=['#strip','header','#canvasWrap','footer','#shelf','aside.left','#nsNotes'].map(box).filter(p=>p[1].width&&p[1].height);
  for(const [n,a] of parts){if(a.left<-1||a.top<-1||a.right>innerWidth+1||a.bottom>innerHeight+1)bad.push(n+' off the screen');
    for(const [m,b] of parts)if(n<m&&Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)bad.push(n+' over '+m);}
  for(const s of ['#btnUndo','header .menu>button','#btnExportImg','#zoomFit','#pickDone','#pickUndo','#pickArea','#pvApply','#pvExit','#btnDetails'])for(const e of [$(s)]){if(!e.getClientRects().length)continue;
    const q=e.getBoundingClientRect(),t=document.elementFromPoint(q.left+q.width/2,q.top+q.height/2);if(!e.contains(t))bad.push(s+' is under '+(t&&(t.id||t.className)));}
  return [...new Set(bad)].slice(0,6);}"""
TOOL = "#strip [data-tool3=%s]"


def check(fn):
    CHECKS.append(fn)
    return fn


def new(t, width=1366, height=768, look="light"):
    p = workshop(t, width, height, look)
    p.evaluate(ON)
    p.wait_for_timeout(80)
    return p


def tool(p, name):
    p.click(TOOL % name)
    p.wait_for_timeout(60)


def menu(p, item):
    p.click("header .menu>button")
    p.click(item)
    p.wait_for_timeout(60)


@check
def new_screen_switch(t):
    p = workshop(t, 1366, 768)
    p.evaluate("()=>{goStep(2);flushSave();$('#toast').classList.remove('show');}")
    p.wait_for_timeout(100)
    look = [p.evaluate(x) for x in (TREE, PLACES, PROJECT, SAVED)]
    t.same(p.evaluate("[document.body.classList.contains('new-screen'),localStorage.getItem('layout-planner-screen-v1')]"), [False, None], "today's screen unless asked")
    t.ok(not p.is_visible("#strip"), "and nothing of the new one in it")
    menu(p, "text=Try the new screen")
    t.ok(p.evaluate("document.body.classList.contains('new-screen')") and p.is_visible("#strip"), "the Menu turns it on")
    p.wait_for_timeout(500)
    t.same([p.evaluate(x) for x in (PROJECT, SAVED)], look[2:], "the project and its saved copy are not touched")
    p.evaluate("evalNow()")
    t.ok(p.is_visible("#placeBar"), "the site has a trail here")
    menu(p, "text=Back to the old screen")
    t.ok(not p.is_visible("#placeBar"), "and it is gone at once on the way back")
    p.evaluate("()=>{flushSave();$('#toast').classList.remove('show');}")
    p.wait_for_timeout(500)
    for what, was, x in zip(("every part back where it was", "at the same size", "the project the same", "and its saved copy"), look, (TREE, PLACES, PROJECT, SAVED)):
        t.same(p.evaluate(x), was, what)
    t.same(p.evaluate("$('#warnBtn').textContent"), "1 to fix", "with its own words")
    p.evaluate(ON)
    p.reload()
    p.wait_for_function("state&&document.body.classList.contains('new-screen')")
    t.ok(p.is_visible("#strip") and not p.is_visible("#steps"), "it is remembered")
    p.evaluate("()=>chooseScreen(false)")
    p.reload()
    p.wait_for_function("!!state")
    t.ok(p.is_visible("#steps") and not p.is_visible("#strip"), "and so is going back")


@check
def new_screen_frame(t):
    for w, h, look in ((1366, 768, "light"), (1920, 960, "dark"), (1024, 700, "light"), (390, 844, "light")):
        p = workshop(t, w, h, look)
        p.evaluate("goStep(2)")
        was = p.evaluate(FLOOR)
        p.evaluate(ON)
        if w > 760:
            sizes = p.evaluate("['#strip','#shelf','header','footer'].map(s=>$(s).getBoundingClientRect()).map((r,i)=>i<2?r.width:r.height)")
            want = [84, 248, 99 if w == 1024 else 52, 60]
            t.ok(all(abs(a - b) <= 1.5 for a, b in zip(sizes, want)), f"{sizes} for {want}: {w}: strip, list, top bar (with a row for the trail where it is narrow) and bottom bar")
        t.ok(p.evaluate(FLOOR) > was * 1.25, f"{w}: more floor than today: {was:.3f} then {p.evaluate(FLOOR):.3f}")
        if (w, h) == (1366, 768):
            t.ok(p.evaluate(FLOOR) > .64, "about two thirds of a laptop's screen with the list open")
        states = [("as it opens", "()=>{}"), ("one chosen", f"()=>({SELECT})(1)"), ("several", f"()=>({SELECT})(3)"), ("painting", "()=>$('[data-tool3=paint]').click()"),
                  ("measuring", "()=>{closeSide();$('[data-tool3=measure]').click()}"), ("jobs, clicking stops", "()=>{openSide(4);$('#btnNewJob').click();}"),
                  ("a saved layout", "()=>{endPicking();closeSide();saveSnapshot('Before',false);state.instances[2].x++;refreshAll();previewSnapshot(state.snapshots.at(-1).id);}"),
                  ("better layouts", "()=>{exitPreview();openSide(5);}"), ("safety", "()=>openSide('safe')"),
                  ("something waiting", "()=>{closeSide();const i=state.instances[1];i.placed=false;ui.addNote={ids:[i.id]};refreshAll();renderPlaceNote();}"),
                  ("a site", "async()=>{await loadExampleSite();}"), ("a building on it", "()=>showBuilding(state.traffic.areas.find(a=>a.kind==='building').id)"),
                  ("inside it", "()=>openPlace(state.traffic.areas.find(a=>a.kind==='building').id)")]
        for name, code in states:
            p.evaluate(code)
            p.wait_for_timeout(450 if name == "inside it" else 120)
            p.evaluate("$('#toast').classList.remove('show')")
            p.wait_for_timeout(300)
            t.same(p.evaluate(OVER), [], f"{w}: {name}")
            t.ok(p.evaluate("document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight"), f"{w}: {name}: the page does not scroll")
        if w > 760:
            p.evaluate("()=>toast('Placed 3 objects. Drag things to tidy up. Something else worth saying at length, so that it takes two lines of this.')")
            p.wait_for_timeout(300)
            t.ok(p.evaluate("$('#toast').getBoundingClientRect().bottom<=$('#canvasWrap').getBoundingClientRect().top"), f"{w}: a message is not over the floor")


# a trail as long as it gets: the site, a building among others and a bay in it
LONG_TRAIL = """()=>{$('#placeWhere').classList.add('hidden');const g=$('#placeGo');g.classList.remove('hidden');g.innerHTML='<option>Fabrication workshop</option>';
  $('#bayStep')?.remove();const s=document.createElement('span');s.id='bayStep';s.innerHTML='<select aria-label="Bay"><option>Welding bay 1</option></select>';$('#trail').append(s);
  const n=document.createElement('span');n.textContent='2 here, 1 elsewhere';$('#trail').after(n);}"""


@check
def new_screen_long_trail(t):
    for w, h in ((1366, 768), (1920, 960), (1024, 700)):
        p = new(t, w, h)
        p.evaluate("async()=>{await loadExampleSite();openPlace(state.traffic.areas.find(a=>a.kind==='building').id);}")
        p.wait_for_timeout(700)
        p.evaluate(LONG_TRAIL)
        p.wait_for_timeout(400)
        p.evaluate("$('#toast').classList.remove('show')")
        t.ok(p.evaluate("$('#placeBar').scrollWidth<=$('#placeBar').clientWidth+1"), f"{w}: three steps and their note, none cut off")
        t.same(p.evaluate(OVER), [], f"{w}: and nothing over anything else")


@check
def new_screen_tools(t):
    p = new(t)
    on = "[...document.querySelectorAll('#strip .on')].map(b=>b.textContent.trim())"
    t.same(p.evaluate("[...document.querySelectorAll('#strip .tool')].filter(b=>b.getClientRects().length).map(b=>b.textContent.trim())"),
           ["Things", "Choose", "Move about", "Edit site", "Room or bay", "Door", "Route or arrow", "Paint floor", "Measure", "Guide line", "Safety"], "the tools, in words")
    t.same(p.evaluate(on), ["Choose"], "Choose to begin with")
    wide = p.evaluate("$('#canvasWrap').clientWidth")
    tool(p, "things")
    t.same([p.is_visible("#shelf"), p.evaluate("$('#canvasWrap').clientWidth") - wide, p.get_attribute(TOOL % "things", "aria-expanded")], [False, 248, "false"], "Things shuts the list, and the floor gets its room")
    tool(p, "things")
    t.ok(p.is_visible("#shelf"), "and opens it")
    p.click("#shelfClose")
    t.ok(not p.is_visible("#shelf"), "it has a way to shut of its own")

    n = p.evaluate("state.instances.length")
    tool(p, "door")
    t.same([p.evaluate(on), p.evaluate("!!ui.placing")], [["Door"], True], "Door puts a door in hand")
    spot = p.evaluate("""()=>{const {cols,cells}=state.grid,full=new Set(state.instances.filter(i=>i.placed).flatMap(i=>cellsOf(i).map(String)));
      for(let k=0;k<cells.length;k++){const x=k%cols,y=(k-x)/cols;if([0,1,2,3].every(d=>cells[k+d]===2&&!full.has(String([x+d,y])))&&cells[k+cols+1]===1)return [x+1.5,y+.5];}}""")
    p.mouse.click(*p.evaluate(AT, spot))
    t.same(p.evaluate("[state.instances.length,typeOf(state.instances.at(-1)).libraryKey,state.instances.at(-1).placed]"), [n + 1, "pedestrian", True], "a click on a wall puts it in")
    t.same(p.evaluate(on), ["Choose"], "and Choose is back")

    tool(p, "measure")
    t.same([p.evaluate("ui.mode"), p.evaluate(on), p.is_visible("#selTools select")], ["measure", ["Measure"], True], "Measure")
    tool(p, "paint")
    t.same([p.evaluate("ui.mode"), p.evaluate(on), p.is_visible("#paintTypes")], ["paint", ["Paint floor"], True], "Paint floor, with its colours in the panel")
    t.ok("step" not in p.inner_text("#paintBadge"), f"no steps are named: {p.inner_text('#paintBadge')}")
    p.click("#sideClose")
    t.same(p.evaluate("ui.mode"), "paint", "painting goes on with the panel shut")
    tool(p, "choose")
    t.same(p.evaluate("ui.mode"), "arrange", "Choose ends it")

    p.click(TOOL % "room")
    t.same(p.evaluate("[...document.querySelectorAll('#roomMenu .dd button')].filter(b=>b.getClientRects().length).length"), 5, "Room or bay asks which")
    p.click("#roomWalls")
    a, b = p.evaluate(AT, [1, 1]), p.evaluate(AT, [4, 3])
    before = p.evaluate("state.grid.cells.filter(v=>v===2).length")
    p.mouse.move(*a); p.mouse.down(); p.mouse.move(*b, steps=4); p.mouse.up()
    t.ok(p.evaluate("state.grid.cells.filter(v=>v===2).length") > before, "a room is walls dragged out")
    zones = p.evaluate("state.zones.length")
    p.click(TOOL % "room")
    p.click("#roomBay")
    x, y = p.evaluate("()=>{for(let y=1;y<state.grid.rows-3;y++)for(let x=1;x<state.grid.cols-3;x++)if([0,1,2].every(i=>[0,1,2].every(j=>bayFree(x+i,y+j))))return [x,y];}")
    a, b = p.evaluate(AT, [x, y]), p.evaluate(AT, [x + 2, y + 2])
    p.mouse.move(*a); p.mouse.down(); p.mouse.move(*b, steps=4); p.mouse.up()
    t.same([p.evaluate("state.zones.length"), p.is_visible("#bayCard input"), p.is_visible("#zoneList")], [zones + 1, True, False], "a bay is dragged out and named on the spot, with no panel")
    p.keyboard.press("Enter")
    p.click(TOOL % "room")
    p.click("#roomBuilding")
    t.ok(p.is_visible("#buildModal"), "a building asks its size")
    p.keyboard.press("Escape")

    tool(p, "route")
    t.same([p.evaluate("[ui.mode,ui.traffic.tool]"), p.is_visible("#tpVehicle")], [["traffic", "route"], True], "Route or arrow draws a vehicle route, with its kind in the panel")


@check
def new_screen_move_about(t):
    p = new(t)
    p.evaluate("()=>{zoomAt(40);$('#canvasWrap').scrollTo(200,100);}")
    was = p.evaluate(PROJECT)
    tool(p, "hand")
    t.same(p.get_attribute(TOOL % "hand", "aria-pressed"), "true", "Move about is on")
    r = p.evaluate("(r=>[r.left+r.width/2,r.top+r.height/2])($('#canvasWrap').getBoundingClientRect())")
    p.mouse.move(*r); p.mouse.down(); p.mouse.move(r[0] - 70, r[1] - 40, steps=5); p.mouse.up()
    t.same(p.evaluate("[$('#canvasWrap').scrollLeft,$('#canvasWrap').scrollTop]"), [270, 140], "the floor goes with the pointer")
    p.keyboard.press("ArrowRight")
    t.same(p.evaluate("$('#canvasWrap').scrollLeft"), 330, "or with the arrow keys")
    p.mouse.click(*r)
    t.same([p.evaluate("ui.selected"), p.evaluate(PROJECT) == was], [None, True], "nothing is chosen or changed")
    p.keyboard.press("Escape")
    t.same([p.get_attribute(TOOL % "hand", "aria-pressed"), p.get_attribute(TOOL % "choose", "aria-pressed")], ["false", "true"], "Esc goes back to Choose")
    tool(p, "hand")
    tool(p, "measure")
    t.same([p.evaluate("ns.hand"), p.evaluate("ui.mode")], [False, "measure"], "another tool puts it away")
    # a click with it, inside a building, does not go up a step as a click of the wheel does
    p.evaluate("async()=>{await loadExampleSite();openPlace(state.traffic.areas.find(a=>a.kind==='building').id);}")
    p.wait_for_timeout(900)
    tool(p, "hand")
    p.mouse.click(*r)
    p.wait_for_timeout(100)
    t.ok(p.evaluate("!!site.at"), "a click with it stays in the building")


@check
def new_screen_ways_in(t):
    """Everything that was behind the six steps."""
    p = new(t)
    for item, title, inside in ((1, "Floor and site plan", ["#btnPlanLoad", "#btnNewArea2", "#walkSimple", "#btnNewZone"]), (3, "Things on the plan", ["#btnPlaceAll", "#btnSaveBefore", "#btnLib", "#simple", "#bank", "#stage"]),
                                (4, "Jobs and walking", ["#btnNewJob"]), (6, "Saved layouts", ["#btnSnap", "#btnExport2", "#btnExportImg2"]), (5, "Better layouts (experimental)", ["#btnOptimise", "#goal"])):
        menu(p, f"header [data-side='{item}']")
        if p.evaluate("dlgOpen()"):
            p.click("#dlgCancel")
        t.same([p.inner_text("#sideTitle"), p.evaluate("s=>s.filter(x=>!$(x).getClientRects().length)", inside)], [title, []], f"{title}: all there")
        t.ok(not p.is_visible("#shelf"), "in the list's place")
        p.click("#sideClose")
        t.ok(not p.is_visible("aside.left") and p.is_visible("#shelf"), "and the list comes back")
    t.same(p.evaluate("ui.step"), 2, "no step's marks are left on the floor")
    tool(p, "safe")
    t.ok(p.is_visible("#safeDock [data-do]") and not p.is_visible(".pbody"), "the safety suggestion by itself")
    p.evaluate("()=>{for(const b of [1,2,3])$('#safeDock [data-later]')?.click();}")
    t.ok(p.is_visible("#safeDock"), "dealt with in the same place")
    p.click("#sideClose")
    p.click("#warnBtn")
    t.ok(p.is_visible("#reviewModal") and "to look at" in p.evaluate("$('#warnBtn').textContent"), "N to look at opens the list there is")
    p.keyboard.press("Escape")
    p.click("#btnScore")
    t.ok(p.is_visible("#scorePop"), "the figures")
    p.keyboard.press("Escape")
    p.click("#btnExportImg")
    t.ok(p.is_visible("#expModal"), "sharing")
    p.keyboard.press("Escape")
    menu(p, "#menuHelp")
    t.ok(p.is_visible("#helpModal"), "and help")
    p.keyboard.press("Escape")
    p.evaluate("()=>{state.instances[1].placed=false;refreshAll();}")
    p.wait_for_function("!$('#mPlacedBtn').disabled")
    p.click("#mPlacedBtn")
    t.ok(p.is_visible("#stage"), "what is waiting, from the bar")


@check
def new_screen_view_kept(t):
    p = new(t, 1024, 900)   # narrow enough for the list's width to matter to the fit
    p.evaluate("fitZoom()")
    fit = p.evaluate("ui.px")
    tool(p, "things")
    wide = p.evaluate("ui.px")
    t.same(wide, fit, "the list shuts and the floor stays as it is")
    p.click("#zoomFit")
    big = p.evaluate("ui.px")
    t.ok(big > fit, f"Fit uses the room: {fit} then {big}")
    tool(p, "things")
    r = p.evaluate("()=>{const r=cv.getBoundingClientRect(),v=$('#canvasWrap').getBoundingClientRect();return r.left>=v.left&&r.right<=v.right}")
    t.ok(r, "with the list back, all of it is still in view")
    tool(p, "things")
    t.same(p.evaluate("ui.px"), big, "and the list shut again, it is as it was")
    tool(p, "things")
    p.evaluate("()=>zoomAt(37)")
    tool(p, "things")
    t.same(p.evaluate("ui.px"), 37, "a view someone zoomed to is left alone")


@check
def new_screen_traffic(t):
    p = new(t)
    p.evaluate("async()=>{await loadExampleSite();}")
    t.same(p.evaluate("[...document.querySelectorAll('#strip button')].filter(b=>b.getClientRects().length).map(b=>b.textContent.trim())"),
           ["Things", "Choose", "Move about", "Edit site", "Route", "Area", "Walkway", "Crossing", "Sign", "Barrier", "Safety"], "the traffic tools are in the strip")
    p.evaluate("()=>showBuilding(state.traffic.areas.find(a=>a.kind==='building').id)")
    p.wait_for_timeout(60)
    p.click("#btnDetails")
    t.ok(p.is_visible("#tpOpen") and p.input_value("#tpArea_name") == "Workshop", "Details has its name and the way in")
    p.click("#sideClose")
    p.click("#trafficTools [data-tool=sign]")
    t.same([p.evaluate("ui.traffic.tool"), p.is_visible("#tpSignType")], ["sign", True], "a tool brings the kinds to choose from")
    menu(p, "header [data-side=t5]")
    t.ok(p.is_visible("#tpInfo") and p.is_visible("#tpCheck"), "the written plan and checklist")
    menu(p, "header [data-side=t6]")
    t.ok(p.is_visible("#tpPrint"), "and printing")
    tool(p, "things")
    t.same([p.evaluate("ui.view"), p.is_visible("#shelf")], ["layout", True], "Things goes back to the layout and its list")
    p.click("#btnTraffic")
    p.wait_for_timeout(60)
    t.ok(p.is_visible("#trafficTools"), "Traffic is one click away")


@check
def new_screen_keyboard(t):
    p = new(t)
    p.focus(TOOL % "things")
    seen, plain = ["things"], []
    for _ in range(110):
        p.keyboard.press("Tab")
        got = p.evaluate("()=>{const e=document.activeElement,s=getComputedStyle(e);return e===document.body?null:[e.id||e.dataset.tool3||e.className,s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>0]}")
        if got:
            seen.append(got[0])
            plain += [got[0]] * (not got[1])
    t.same(plain, [], "all with a ring round them")
    order = [seen.index(x) if x in seen else -1 for x in ("things", "choose", "measure", "projName", "btnUndo", "btnExportImg", "shelfFind", "warnBtn", "zoomFit")]
    t.ok(-1 not in order and order == sorted(order), f"strip, top bar, list, bottom bar: {order}")
    p.focus(TOOL % "safe")
    p.keyboard.press("Enter")
    t.same(p.evaluate("document.activeElement.id"), "sideClose", "a panel takes the focus")
    p.keyboard.press("Escape")
    t.same([p.is_visible("aside.left"), p.evaluate("document.activeElement.dataset.tool3")], [False, "safe"], "Esc shuts it and goes back to its button")
    p.focus(TOOL % "things")
    p.keyboard.press("Enter")
    p.keyboard.press("Enter")
    t.same(p.evaluate("document.activeElement.id"), "shelfFind", "the list opens ready to type in")
    p.keyboard.press("Escape")
    t.same([p.is_visible("#shelf"), p.evaluate("document.activeElement.dataset.tool3")], [True, "things"], "Esc leaves the list open and goes back to its button")
    p.focus(TOOL % "room")
    p.keyboard.press("Enter")
    p.focus("#roomBay")
    p.keyboard.press("Escape")
    t.same([p.is_visible("#roomBay"), p.evaluate("document.activeElement.dataset.tool3")], [False, "room"], "so do the choices of Room or bay")


# what a message lies over that it must not: any button of the bars, the tools, and all of the floor but its edge
UNDER_MESSAGE = """()=>{const t=$('#toast').getBoundingClientRect(),bad=[],on=r=>r.width&&Math.min(r.right,t.right)-Math.max(r.left,t.left)>1&&Math.min(r.bottom,t.bottom)-Math.max(r.top,t.top)>1;
  if(!$('#toast').classList.contains('show')||!t.width)return ['no message'];
  for(const e of document.querySelectorAll('header button,header select,footer button,footer select,footer input,#pickText,#previewText,#strip'))if(!e.closest('.dd')&&e.getClientRects().length&&on(e.getBoundingClientRect()))bad.push(e.id||e.className||e.textContent);
  const w=$('#canvasWrap').getBoundingClientRect(),edge=innerWidth>760?0:70;
  if(on(new DOMRect(w.x,w.y+edge,w.width,w.height-2*edge)))bad.push('the floor');
  if(t.left<0||t.top<0||t.right>innerWidth||t.bottom>innerHeight)bad.push('off the screen');
  if($('#toast').scrollHeight>$('#toast').clientHeight+1||$('#toast').scrollWidth>$('#toast').clientWidth+1)bad.push('cut off');
  return bad;}"""
SAY = ["Undone", "Placed 3 objects. Drag things to tidy up. Something else worth saying at length, so that it takes two lines of this."]


@check
def new_screen_messages(t):
    for w, h in ((1366, 768), (1920, 960), (1024, 700), (390, 844)):
        p = new(t, w, h)
        for name, code in (("the list", "()=>{}"), ("one chosen", f"()=>({SELECT})(1)"), ("a panel", "()=>openSide(1)"), ("clicking stops", "()=>{openSide(4);$('#btnNewJob').click();}"),
                           ("a saved layout", "()=>{endPicking();closeSide();saveSnapshot('Before',false);previewSnapshot(state.snapshots.at(-1).id);}"),
                           ("a site", "async()=>{exitPreview();await loadExampleSite();}"),
                           ("inside", "()=>openPlace(state.traffic.areas.find(a=>a.kind==='building').id)")):
            p.evaluate(code)
            p.wait_for_timeout(700 if name == "inside" else 150)
            # beside a list or a panel there is always room. With neither, and the bars full, only the floor is left
            for words in SAY:
                for act in ("", ",{label:'Undo',run(){}}"):
                    p.evaluate(f"m=>toast(m{act})", words)
                    p.wait_for_timeout(30)
                    t.same(p.evaluate(UNDER_MESSAGE), [], f"{w}, {name}: {words[:9]}{' with a button' if act else ''}")
    # said first, and the bar filled up after it by the same click
    p = new(t)
    p.evaluate(f"()=>{{toast('Selected: the first of several things on this floor');({SELECT})(2);}}")
    p.wait_for_timeout(100)
    t.same(p.evaluate(UNDER_MESSAGE), [], "it moves when the bar under it changes")
    p.evaluate("()=>{chooseScreen(false);toast('Undone');}")
    p.wait_for_timeout(100)
    t.ok(p.evaluate("$('#toast').getBoundingClientRect().top>=$('#canvasWrap').getBoundingClientRect().bottom"), "the old screen has it under the floor, as before")


@check
def new_screen_project_name(t):
    cut = "$('#projName').scrollWidth>$('#projName').clientWidth"
    for w, h in ((1366, 768), (1920, 960)):
        p = new(t, w, h)
        name = p.input_value("#projName")
        t.ok(not p.evaluate(cut), f"{w}: {name!r} in full")
        p.fill("#projName", "Main workshop, north end")
        t.ok(not p.evaluate(cut), f"{w}: and a longer one, as it is typed")
        p.fill("#projName", "A name far too long for any bar at the top of any screen, " * 5)
        p.keyboard.press("Tab")
        t.same(p.evaluate(OVER), [], f"{w}: one that is too long pushes nothing off")
        t.ok(p.evaluate("$('#placeBar').scrollWidth<=$('#placeBar').clientWidth+1"), f"{w}: nor the trail")


@check
def new_screen_restore_on_a_phone(t):
    p = new(t, 390, 844)
    p.evaluate("()=>{saveSnapshot('Before',false);state.instances[2].x++;refreshAll();previewSnapshot(state.snapshots.at(-1).id);}")
    p.wait_for_timeout(100)
    t.same(p.inner_text("#pvApply").strip(), "Restore this layout", "the words")
    t.ok(p.evaluate("""()=>{const b=$('#previewBanner').getBoundingClientRect();return ['#pvExit','#pvApply'].every(s=>{const e=$(s),r=e.getBoundingClientRect();
      return r.left>=b.left&&r.right<=b.right&&r.top>=b.top&&r.bottom<=b.bottom&&e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1;})}"""), "all of both buttons is in the bar")


STEP_WORDS = r"\bsteps? [1-6]\b|step bar|above the floor|[Cc]urrent layout step|on step"


@check
def new_screen_words(t):
    """Nothing a person can read there names a step, or a place, of the old screen"""
    p = new(t)
    found = "s=>{const r=new RegExp(s),e=[...document.querySelectorAll('body *')].filter(e=>!e.closest('script,style,svg,#paintBadge.hidden'));return [...new Set(e.flatMap(x=>[...x.childNodes].filter(n=>n.nodeType===3).map(n=>n.data).concat(x.title||'',x.placeholder||'',x.getAttribute('aria-label')||'')).filter(w=>r.test(w)))].slice(0,5)}"
    t.same(p.evaluate(found, STEP_WORDS), [], "the page, its windows and help")
    said = """async()=>{const out=[],note=()=>out.push($('#toast').textContent),wait=()=>new Promise(r=>setTimeout(r,20));
      saveSnapshot('Before',false);await wait();note();
      const it=state.instances.find(i=>i.placed&&typeOf(i).layer!=='building');it.placed=false;refreshAll();focusItem(it.id);await wait();note();
      setMode('paint');await wait();out.push($('#paintBadge').textContent);setMode('arrange');
      state.types=[];state.instances=[];state.jobs=[];refreshAll();startOptimise();await wait();note();openSide(4);$('#btnNewRule').click();await wait();note();return out;}"""
    words = p.evaluate(said)
    t.ok(all(words) and "Saved layouts" in words[0] and "Put aside" in words[1] and "Add some objects" in words[3], f"what is said: {words}")
    t.same([w for w in words if re.search(STEP_WORDS, w)], [], "and none of it names a step")


PRINTED = """async()=>{const n=window.printed;for(let i=0;i<200&&window.printed===n;i++)await new Promise(r=>setTimeout(r,50));
  return [...document.querySelectorAll('#printArea img')].filter(i=>i.src).map(i=>i.src)}"""


def pages(p):
    """The pages as the printer gets them, without the time they were made"""
    raw = p.pdf(prefer_css_page_size=True)
    return len(re.findall(rb"/Type\s*/Page\b", raw)), [m.decode() for m in re.findall(rb"/MediaBox\s*\[[^\]]*\]", raw)], hashlib.sha256(re.sub(rb"\(D:[^)]*\)|/ID\s*\[[^\]]*\]", b"", raw)).hexdigest()


@check
def new_screen_prints_the_same(t):
    p = workshop(t, 1366, 768)
    p.evaluate("()=>{window.printed=0;window.print=()=>window.printed++;const D=Date,at=D.now();window.Date=class extends D{constructor(...a){super(...(a.length?a:[at]));}static now(){return at;}};}")
    for what, load, sheet in (("a layout", LOAD_AGAIN, "layout"), ("a layout with its Before", LOAD_AGAIN, "before"), ("a traffic plan", "async()=>{await loadExampleSite();}", "traffic"),
                              ("one building", "async()=>{await loadExampleSite();openPlace(state.traffic.areas.find(a=>a.kind==='building').id);endZoom();}", "traffic")):
        p.evaluate(load)
        p.wait_for_timeout(300)
        got = []
        for on in (False, True):
            p.evaluate("on=>{closeModals();chooseScreen(on);}", on)
            p.wait_for_timeout(200)
            p.click("#btnExportImg")
            p.evaluate("s=>{$('#exSheet').value=s==='traffic'?'traffic':'layout';$('#exSheet').dispatchEvent(new Event('change',{bubbles:true}));if(s==='before'){const b=$('#exBefore');b.value=b.options[b.options.length-1].value;b.dispatchEvent(new Event('change',{bubbles:true}));}}", sheet)
            p.evaluate("()=>{window.done=(" + PRINTED + ")();}")
            p.click("#exPrint")
            images = p.evaluate("()=>window.done")
            got.append((images, *pages(p)))
            t.ok(p.evaluate("ns.on") == on, f"{what}: from the {'new' if on else 'old'} screen")
        old, now = got
        t.ok(old[0] and all(len(i) > 5000 for i in old[0]), f"{what}: {len(old[0])} pictures, {old[1]} pages")
        t.ok(old[0] == now[0], f"{what}: the same pictures")
        t.same(now[1:3], old[1:3], f"{what}: as many pages, of the same sizes")
        t.ok(now[3] == old[3], f"{what}: and the pages the same throughout")
    p.evaluate("closeModals()")


@check
def new_screen_names_and_contrast(t):
    for look in ("light", "dark"):
        p = new(t, look=look)
        for name, code in (("list", "()=>{}"), ("chosen", f"()=>({SELECT})(1)"), ("panel", "()=>openSide(5)"), ("room", "()=>{closeSide();$('#roomMenu>button').click()}"),
                           ("menu", "()=>{closeMenus();$('header .menu>button').click()}"), ("traffic", "async()=>{closeMenus();await loadExampleSite();$('#trafficTools [data-tool=area]').click()}")):
            p.evaluate(code)
            p.wait_for_timeout(100)
            t.same(p.evaluate(NAMES), [], f"{look}, {name}: names")
            t.same(p.evaluate(CONTRAST, "#strip,header,main")["bad"], [], f"{look}, {name}: contrast")
    p = new(t, 390, 844)
    t.same(p.evaluate(SIDEWAYS, "header"), [], "phone: nothing off the side of the top bar")


@check
def new_screen_trail_on_the_site(t):
    """From the site the trail goes to any building or area, and follows what is drawn"""
    p = new(t)
    p.evaluate("()=>{chooseScreen(true);loadState(exampleSite(),{fit:true});goTraffic(2);}")
    names = "[...document.querySelector('#bayGo').options].map(o=>o.text)"
    got = p.evaluate(names)
    t.ok(p.is_visible("#bayGo") and got[0] == "Go to a building or area" and "Workshop" in got and "Goods in and out" in got, "the buildings and areas are in the trail")
    t.ok(p.is_disabled("#placeBack"), "there is nowhere further up")
    p.evaluate("()=>openSide('t2')")
    p.select_option("#bayGo", label="Workshop")
    p.evaluate("endZoom()")
    t.same(p.evaluate("[placeName(areaOnSite(site.at.area)),ns.side]"), ["Workshop", None], "straight in, with the panel out of the way")
    p.evaluate("()=>{backToSite();endZoom();}")
    p.select_option("#bayGo", label="Goods in and out")
    p.evaluate("endZoom()")
    t.same(p.evaluate("[!!ui.focus,site.at]"), [True, None], "an area is looked at closer")
    p.click("#placeBack")
    t.same(p.evaluate("ui.focus"), None, "and Site comes back out")
    p.evaluate("()=>{endZoom();trafficEdit().areas.find(a=>a.name==='Store shed').name='Paint shed';trafficChanged();}")
    p.wait_for_function("[...document.querySelector('#bayGo').options].some(o=>o.text==='Paint shed')")
    p.evaluate("()=>{endZoom();chooseScreen(false);renderPlaceBar();}")
    t.ok(not p.is_visible("#placeBar"), "the old screen's site has no trail, as before")
    t.same(p.errors, [], "no errors")
