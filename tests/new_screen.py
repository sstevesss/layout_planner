"""The screen's frame: a tool strip, a list, a bar along the bottom, and the floor in all the rest.

    python tests/check.py new_screen
"""
import hashlib, re

from tryout4 import settle
from dragging import AT
from screens import CONTRAST, LOAD as LOAD_AGAIN, NAMES, SELECT, SIDEWAYS, workshop
from common import row

CHECKS = []
PROJECT = "JSON.stringify([(o=>{delete o.savedAt;return o})(serializeProject()),undoStack.length,redoStack.length])"
SAVED = "JSON.stringify(Object.keys(localStorage).filter(k=>k.startsWith('5s-layout-project')).sort().map(k=>[k,localStorage[k]]))"
FLOOR = "()=>{const r=$('#canvasWrap').getBoundingClientRect();return r.width*r.height/innerWidth/innerHeight}"
# parts of the floor under something else (the small bar beside what is chosen is allowed: near_bar.py), and parts of the frame that lie over each other or off the screen
OVER = """()=>{const bad=[],box=s=>[s,$(s).getBoundingClientRect()],w=$('#canvasWrap'),r=w.getBoundingClientRect();
  for(let i=0;i<=8;i++)for(let j=0;j<=8;j++){const e=document.elementFromPoint(r.left+3+(r.width-6)*i/8,r.top+3+(r.height-6)*j/8);if(e!==w&&e!==$('#grid')&&!e?.closest('#nearBar'))bad.push('floor under '+(e&&(e.id||e.className)));}
  const parts=['#strip','header','#canvasWrap','footer','#shelf','aside.left','#nsNotes'].map(box).filter(p=>p[1].width&&p[1].height);
  for(const [n,a] of parts){if(a.left<-1||a.top<-1||a.right>innerWidth+1||a.bottom>innerHeight+1)bad.push(n+' off the screen');
    for(const [m,b] of parts)if(n<m&&Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)bad.push(n+' over '+m);}
  for(const s of ['#btnUndo','#projMenu > button','#btnExportImg','#zoomFit','#pickDone','#pickUndo','#pickArea','#pvApply','#pvExit'])for(const e of [$(s)]){if(!e.getClientRects().length)continue;
    const q=e.getBoundingClientRect(),t=document.elementFromPoint(q.left+q.width/2,q.top+q.height/2);if(!e.contains(t))bad.push(s+' is under '+(t&&(t.id||t.className)));}
  return [...new Set(bad)].slice(0,6);}"""
TOOL = "#strip [data-tool3=%s]"


def check(fn):
    CHECKS.append(fn)
    return fn


def new(t, width=1366, height=768, look="light"):
    p = workshop(t, width, height, look)
    p.wait_for_timeout(80)
    return p


def tool(p, name):
    p.click(TOOL % name)
    p.wait_for_timeout(60)


def menu(p, item):
    p.click("#projMenu > button")
    p.click(item)
    p.wait_for_timeout(60)


@check
def new_screen_for_everyone(t):
    p = t.page(width=1366, height=768)
    t.ok(p.is_visible("#strip"), "it is there from the start")
    # someone who had gone back to the old one, or never tried the new
    p.evaluate("()=>localStorage.setItem('layout-planner-screen-v1','old')")
    p.reload()
    p.wait_for_function("typeof state!=='undefined'&&!!state")
    t.ok(p.is_visible("#strip"), "whatever was chosen before")
    t.same(p.evaluate("!!document.querySelector('#btnScreen')"), False, "and the Menu has no switch")
    t.same(p.errors, [], "no errors")


@check
def new_screen_frame(t):
    for w, h, look in ((1366, 768, "light"), (1920, 960, "dark"), (1024, 700, "light"), (390, 844, "light")):
        p = workshop(t, w, h, look)
        p.evaluate("goStep(2)")
        if w > 760:
            sizes = p.evaluate("['#strip','#shelf','header','footer'].map(s=>$(s).getBoundingClientRect()).map((r,i)=>i<2?r.width:r.height)")
            want = [92, 252, 105.6 if w == 1024 else 56, 56]
            # a row for the trail is as high as its lettering, which differs from one computer to the next
            t.ok(all(abs(a - b) <= (3 if b > 100 and b < 200 else 1.5) for a, b in zip(sizes, want)), f"{sizes} for {want}: {w}: strip, list, top bar (with a row for the trail where it is narrow) and bottom bar")
        if (w, h) == (1366, 768):
            t.ok(p.evaluate(FLOOR) > .6, "well over half of a laptop's screen with the list open")
        states = [("as it opens", "()=>{}"), ("one chosen", f"()=>({SELECT})(1)"), ("several", f"()=>({SELECT})(3)"), ("painting", "()=>openSide(1)"),
                  ("measuring", "()=>{closeSide();$('[data-tool3=measure]').click()}"), ("jobs, clicking stops", "()=>{openSide(4);$('#btnNewJob').click();}"),
                  ("a saved layout", "()=>{endPicking();closeSide();saveSnapshot('Before',false);state.instances[2].x++;refreshAll();previewSnapshot(state.snapshots.at(-1).id);}"),
                  ("better layouts", "()=>{exitPreview();openSide(5);}"), 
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
            t.ok(p.evaluate("(()=>{const q=$('#toast').getBoundingClientRect(),w=$('#canvasWrap').getBoundingClientRect();return !['#shelf','aside.left'].some(s=>$(s).getClientRects().length)||q.bottom<=w.top||q.top>=w.bottom-1||q.right<=w.left})()"), f"{w}: a message is not over the floor")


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
           ["Choose", "Things", "Walls and doors", "Bay", "Walkway", "Buildings", "Floor", "Ground", "Measure", "Mark up"], "the tools, in words")
    t.same(p.evaluate(on), ["Choose"], "Choose to begin with")
    wide = p.evaluate("$('#canvasWrap').clientWidth")
    tool(p, "things")
    t.same([p.is_visible("#shelf"), p.evaluate("$('#canvasWrap').clientWidth") - wide, p.get_attribute(TOOL % "things", "aria-expanded")], [False, 252, "false"], "Things shuts the list, and the floor gets its room")
    tool(p, "things")
    t.ok(p.is_visible("#shelf"), "and opens it")
    p.click("#shelfClose")
    t.ok(not p.is_visible("#shelf"), "it has a way to shut of its own")

    n = p.evaluate("state.instances.length")
    tool(p, "walls")
    p.click("#wallDoors .shelfitem, #wallDoors button")
    t.ok(p.evaluate("!!ui.placing"), "a door clicked in Walls and doors is in hand")
    spot = p.evaluate("""()=>{const {cols,cells}=state.grid,full=new Set(state.instances.filter(i=>i.placed).flatMap(i=>cellsOf(i).map(String)));
      for(let k=0;k<cells.length;k++){const x=k%cols,y=(k-x)/cols;if([0,1,2,3].every(d=>cells[k+d]===2&&!full.has(String([x+d,y])))&&cells[k+cols+1]===1)return [x+1.5,y+.5];}}""")
    p.mouse.click(*p.evaluate(AT, spot))
    t.same(p.evaluate("[state.instances.length,typeOf(state.instances.at(-1)).libraryKey,state.instances.at(-1).placed]"), [n + 1, "pedestrian", True], "a click on a wall puts it in")
    t.same([p.evaluate(on), p.evaluate("ui.mode")], [["Walls and doors"], "arrange"], "its panel stays for the next one")

    tool(p, "measure")
    t.same([p.evaluate("ui.mode"), p.evaluate(on), p.is_visible("#selTools select")], ["measure", ["Measure"], True], "Measure")
    tool(p, "floor")
    p.click("#paintTypes [data-v='3']")
    t.same([p.evaluate("ui.mode"), p.evaluate(on), p.is_visible("#paintTypes")], ["paint", ["Floor"], True], "Floor has what it is painted with in the panel")
    t.ok("step" not in p.inner_text("#paintBadge"), f"no steps are named: {p.inner_text('#paintBadge')}")
    p.click("#sideClose")
    t.same(p.evaluate("ui.mode"), "paint", "painting goes on with the panel shut")
    tool(p, "choose")
    t.same(p.evaluate("ui.mode"), "arrange", "Choose ends it")

    tool(p, "walls")
    row(p, "#roomWalls")
    a, b = p.evaluate(AT, [1, 1]), p.evaluate(AT, [4, 3])
    before = p.evaluate("state.grid.cells.filter(v=>v===2).length")
    p.mouse.move(*a); p.mouse.down(); p.mouse.move(*b, steps=4); p.mouse.up()
    t.ok(p.evaluate("state.grid.cells.filter(v=>v===2).length") > before, "a room is walls dragged out")
    zones = p.evaluate("state.zones.length")
    tool(p, "bay")
    x, y = p.evaluate("()=>{for(let y=1;y<state.grid.rows-3;y++)for(let x=1;x<state.grid.cols-3;x++)if([0,1,2].every(i=>[0,1,2].every(j=>bayFree(x+i,y+j))))return [x,y];}")
    a, b = p.evaluate(AT, [x, y]), p.evaluate(AT, [x + 2, y + 2])
    p.mouse.move(*a); p.mouse.down(); p.mouse.move(*b, steps=4); p.mouse.up()
    t.same([p.evaluate("state.zones.length"), p.is_visible("#bayCard input")], [zones + 1, True], "one click and a drag: a bay, named on the spot")
    p.keyboard.press("Enter")
    tool(p, "buildings")
    row(p, "#roomBuilding")
    t.ok(p.is_visible("#buildModal"), "a building asks its size")
    p.keyboard.press("Escape")


@check
def new_screen_ways_in(t):
    """Everything that was behind the six steps."""
    p = new(t)
    for name, row, title, inside in (("floor", "", "Floor", ["#btnPlanLoad", "#btnNewArea", "#paintTypes", "#rsCols"]), ("things", "#shelfHere", "On this plan", ["#btnLib", "#simple", "#btnNewObj", "#bank", "#stage"]),
                                     ("measure", "#measJobs", "Jobs and walking", ["#btnNewJob", "#walkLevel", "details.finer"])):
        if name != "things" or not p.is_visible("#shelf"):
            tool(p, name)
        if row:
            p.click(row)
        t.same([p.inner_text("#sideTitle"), p.evaluate("s=>s.filter(x=>!$(x).getClientRects().length)", inside)], [title, []], f"{title}: all there")
        t.ok(not p.is_visible("#shelf"), "in the list's place")
        p.click("#sideClose")
    p.click("#versMenu > button")
    t.ok(p.is_visible("#snapList") and p.evaluate("$('#snapList').textContent.length>0"), "the versions")
    p.click("#versMenu [data-side='5']")
    t.ok(p.is_visible("#btnOptimise") and p.is_visible("#goal"), "and a layout suggested")
    p.click("#sideClose")
    t.same(p.evaluate("ui.step"), 2, "no step's marks are left on the floor")
    p.click("#warnBtn")
    t.ok(p.is_visible("#reviewList") and "to look at" in p.evaluate("$('#warnBtn').textContent"), "N to look at opens the one list")
    t.ok(p.is_visible("#safeDock [data-do]"), "with one safety idea at the foot of it")
    ideas = p.evaluate("$('#warnBtn .ideas').textContent")
    p.click("#safeDock [data-later]")
    t.ok(p.is_visible("#safeDock") and p.evaluate("$('#warnBtn .ideas')?.textContent||''") != ideas, "dealt with in the same place, and counted on the button")
    p.keyboard.press("Escape")
    tool(p, "measure")
    p.click("#btnScore")
    t.ok(p.is_visible("#scorePop"), "the figures")
    p.keyboard.press("Escape")
    p.click("#btnExportImg")
    t.ok(p.is_visible("#expModal"), "sharing")
    p.keyboard.press("Escape")
    p.click("#helpMenu > button")
    p.click("#menuHelp")
    t.ok(p.is_visible("#helpModal"), "and help")
    p.keyboard.press("Escape")
    p.evaluate("()=>{state.instances[1].placed=false;refreshAll();}")
    p.click("#warnBtn")
    p.click("#reviewList .d-issue:has-text('not on the floor') button")
    t.ok(p.is_visible("#stage"), "what is waiting, from the list")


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
           ["Choose", "Route", "Area", "Walkway", "Crossing", "Sign", "Barrier", "Ground", "Measure", "Mark up"], "the traffic tools are in the strip")
    p.evaluate("()=>showBuilding(state.traffic.areas.find(a=>a.kind==='building').id)")
    p.wait_for_timeout(60)
    p.click("#nearBar [data-m=more]")
    t.ok(p.input_value("#tpArea_name") == "Workshop" and p.is_visible("#tpArea_name"), "More has its name to type")
    t.same([p.inner_text("#sideTitle"), p.is_visible("#tpDrawn")], ["Workshop", False], "and is only about that")
    p.click("#sideClose")
    p.click("#trafficTools [data-tool=sign]")
    t.same([p.evaluate("ui.traffic.tool"), p.is_visible("#tpSignType")], ["sign", True], "a tool brings the kinds to choose from")
    p.click("#btnExportImg")
    p.click("#exWrittenGo")
    t.ok(p.is_visible("#tpInfo") and p.is_visible("#tpCheck"), "the written plan and checklist")
    p.click("#btnLayout")
    t.same([p.evaluate("ui.view"), p.is_visible("#shelf")], ["layout", True], "Layout goes back to the layout and its list")
    p.click("#btnTraffic")
    p.wait_for_timeout(60)
    t.ok(p.is_visible("#trafficTools"), "Traffic is one click away")


@check
def new_screen_keyboard(t):
    p = new(t)
    p.focus(TOOL % "choose")
    seen, plain = ["choose"], []
    for _ in range(110):
        p.keyboard.press("Tab")
        got = p.evaluate("()=>{const e=document.activeElement,s=getComputedStyle(e);return e===document.body?null:[e.id||e.dataset.tool3||e.className,s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>0]}")
        if got:
            seen.append(got[0])
            plain += [got[0]] * (not got[1])
    t.same(plain, [], "all with a ring round them")
    order = [seen.index(x) if x in seen else -1 for x in ("choose", "things", "measure", "projName", "btnUndo", "btnExportImg", "shelfFind", "warnBtn", "zoomFit")]
    t.ok(-1 not in order and order == sorted(order), f"strip, top bar, list, bottom bar: {order}")
    p.focus(TOOL % "floor")
    p.keyboard.press("Enter")
    t.same(p.evaluate("document.activeElement.id"), "sideClose", "a panel takes the focus")
    p.keyboard.press("Escape")
    t.same([p.is_visible("aside.left"), p.evaluate("document.activeElement.dataset.tool3")], [False, "floor"], "Esc shuts it and goes back to its button")
    p.focus(TOOL % "things")
    p.keyboard.press("Enter")
    p.keyboard.press("Enter")
    t.same(p.evaluate("document.activeElement.id"), "shelfFind", "the list opens ready to type in")
    p.keyboard.press("Escape")
    t.same([p.is_visible("#shelf"), p.evaluate("document.activeElement.dataset.tool3")], [True, "things"], "Esc leaves the list open and goes back to its button")


# what a message lies over that it must not: any button of the bars, the tools, and all of the floor but its edge
UNDER_MESSAGE = """()=>{const t=$('#toast').getBoundingClientRect(),bad=[],on=r=>r.width&&Math.min(r.right,t.right)-Math.max(r.left,t.left)>1&&Math.min(r.bottom,t.bottom)-Math.max(r.top,t.top)>1;
  if(!$('#toast').classList.contains('show')||!t.width)return ['no message'];
  for(const e of document.querySelectorAll('header button,header select,footer button,footer select,footer input,#pickText,#previewText,#strip'))if(!e.closest('.dd')&&e.getClientRects().length&&on(e.getBoundingClientRect()))bad.push(e.id||e.className||e.textContent);
  const w=$('#canvasWrap').getBoundingClientRect(),edge=innerWidth>760?0:100;
  if(['#shelf','aside.left'].some(s=>$(s).getClientRects().length)&&on(new DOMRect(w.x,w.y+edge,w.width,w.height-2*edge)))bad.push('the floor');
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
      state.types=[];state.instances=[];state.jobs=[];refreshAll();startOptimise();await wait();note();return out;}"""
    words = p.evaluate(said)
    t.ok(all(words) and "Saved as" in words[0] and "On this plan" in words[1] and "Add some objects" in words[3], f"what is said: {words}")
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
        for way in ("()=>closeSide()", "()=>{openSide(trafficView()?'t2':5);$('#zoomIn').click();}"):   # what is open beside the floor, and how close, make no difference
            p.evaluate("closeModals()")
            p.evaluate(way)
            p.wait_for_timeout(200)
            p.click("#btnExportImg")
            p.evaluate("s=>{$('#exSheet').value=s==='traffic'?'traffic':'layout';$('#exSheet').dispatchEvent(new Event('change',{bubbles:true}));if(s==='before'){const b=$('#exBefore');b.value=b.options[b.options.length-1].value;b.dispatchEvent(new Event('change',{bubbles:true}));}}", sheet)
            p.evaluate("()=>{window.done=(" + PRINTED + ")();}")
            p.click("#exPrint")
            images = p.evaluate("()=>window.done")
            got.append((images, *pages(p)))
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
        for name, code in (("list", "()=>{}"), ("chosen", f"()=>({SELECT})(1)"), ("panel", "()=>openSide(5)"), ("walls", "()=>openPanel('walls')"), ("checks", "()=>openCheck()"),
                           ("menu", "()=>{closeMenus();$('#projMenu > button').click()}"), ("traffic", "async()=>{closeMenus();await loadExampleSite();$('#trafficTools [data-tool=area]').click()}")):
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
    p.evaluate("()=>{loadState(exampleSite(),{fit:true});goTraffic(2);}")
    names = "[...document.querySelector('#bayGo').options].map(o=>o.text)"
    got = p.evaluate(names)
    t.ok(p.is_visible("#bayGo") and got[0] == "Go to a building or area" and "Workshop" in got and "Goods in and out" in got, "the buildings and areas are in the trail")
    t.ok(not p.is_visible("#placeBack"), "there is nowhere further up")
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
    t.same(p.errors, [], "no errors")


@check
def new_screen_layout_and_traffic_keep_steady(t):
    """Round 7 of the testers: tools and panels changed by themselves, and Escape left the building."""
    p = new(t)
    p.evaluate("()=>{const s=blankState();s.grid=makeRectArea(40,30,1,2,false);showState(s,true);goLayout();closeSide();addBuilding(12,8,1,'Shed');}")
    settle(p, 300)
    t.same(p.evaluate("[ui.mode,buildingPicked()?.name,editing()]"), ["arrange", "Shed", True], "a building added in the layout is chosen there, unlocked")
    p.click("#btnTraffic")
    p.click("#trafficTools [data-tool=route]")
    settle(p)
    p.click("#btnLayout")
    settle(p)
    t.same([p.evaluate("[ui.mode,ns.side]"), p.is_visible("#shelf")], [["arrange", None], True], "back in the layout, the list of things is there again")
    middle = p.evaluate("(a=>{const r=cv.getBoundingClientRect();return [r.left+(a.x+a.w/2)*ui.px,r.top+(a.y+a.h/2)*ui.px]})(trafficNow().areas[0])")
    p.evaluate("()=>{setEditing(false);goTraffic(2);}")
    settle(p)
    p.mouse.dblclick(*middle)
    settle(p, 900)
    t.same(p.evaluate("[!!site.at,siteState().grid.cells.includes(4)||[...siteState().grid.cells].filter(v=>v>1&&v!==2).length]"), [True, 0], "two clicks on a roof go inside, and paint nothing")
    p.evaluate("()=>{endZoom();goLayout();closeSide();}")
    tool(p, "bay")
    x, y = p.evaluate("()=>{for(let y=1;y<state.grid.rows-3;y++)for(let x=1;x<state.grid.cols-3;x++)if([0,1,2].every(i=>[0,1,2].every(j=>bayFree(x+i,y+j))))return [x,y];}")
    a, b = p.evaluate(AT, [x, y]), p.evaluate(AT, [x + 2, y + 2])
    p.mouse.move(*a); p.mouse.down(); p.mouse.move(*b, steps=4); p.mouse.up()
    p.keyboard.press("Enter")
    p.keyboard.press("Escape")
    settle(p)
    t.same(p.evaluate("!!site.at"), True, "Escape after naming a bay stays in the building")
    p.keyboard.press("Escape")
    settle(p, 900)
    t.same(p.evaluate("!!site.at"), False, "and the next one leaves it")
    t.same(p.errors, [], "no errors")


@check
def new_screen_press_again_shuts(t):
    """The button that opened a panel shuts it, whichever it is, and its tool goes with it"""
    p = new(t, 1366, 768)
    shut = "[!ns.side,ui.mode,wt.on,bay.on,$('#strip [data-tool3=choose]').classList.contains('on')]"
    for k in ("walls", "bay", "walkway", "buildings", "floor", "measure", "markup"):
        p.click(f"#strip [data-tool3={k}]")
        t.ok(p.evaluate("!!ns.side"), f"{k}: opens")
        p.click(f"#strip [data-tool3={k}]")
        t.same(p.evaluate(shut), [True, "arrange", False, False, True], f"{k}: pressed again, it is shut and the tool put away")
        p.click(f"#strip [data-tool3={k}]")
        t.ok(p.evaluate("!!ns.side"), f"{k}: and opens again")
    p.evaluate("()=>{loadState(exampleSite(),{fit:true});closeSide();goTraffic(2);}")
    for s in ("[data-tool=route]", "[data-tool=area]", "[data-tool=crossing]", "[data-tool=sign]", "[data-tool=barrier]", "[data-tool3=measure]", "[data-tool3=markup]"):
        p.click("#strip " + s)
        t.ok(p.evaluate("!!ns.side"), f"traffic {s}: opens")
        p.click("#strip " + s)
        p.wait_for_timeout(60)
        t.same(p.evaluate("[!ns.side,ui.mode,ui.traffic.tool]"), [True, "traffic", "select"], f"traffic {s}: pressed again, it is shut")
    t.same(p.errors, [], "no errors")
