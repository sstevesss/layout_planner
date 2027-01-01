"""Turn, Copy and Take away beside what is chosen (new screen), and what belongs to a bay or is inside a building.

    python tests/check.py near_bar
    python tests/check.py inside_counts
"""
from dragging import AT, floor
from places import BAYS, DOOR, PUT, SITE
from new_screen import TOOL

CHECKS = []
WORDS = "[...document.querySelectorAll('#nearBar button')].filter(b=>b.getClientRects().length).map(b=>b.textContent.trim())"
BELOW = "[...document.querySelectorAll('#selTools .b')].filter(b=>b.getClientRects().length).map(b=>b.getAttribute('aria-label'))"
BAR = "(r=>[r.left,r.top,r.right,r.bottom])($('#nearBar').getBoundingClientRect())"
# what is wrong with where the bar is: outside the floor's view, or over something chosen or one of its handles
WRONG = """()=>{const q=$('#nearBar').getBoundingClientRect(),w=$('#canvasWrap'),v=w.getBoundingClientRect(),r=cv.getBoundingClientRect(),bad=[],px=ui.px;
  if(!q.width)return ['not there'];
  if(q.left<v.left||q.top<v.top||q.right>v.left+w.clientWidth||q.bottom>v.top+w.clientHeight)bad.push('outside the view');
  const over=(x0,y0,x1,y1)=>q.left<r.left+x1&&q.right>r.left+x0&&q.top<r.top+y1&&q.bottom>r.top+y0;
  if(ui.mode==='arrange'){for(const i of chosen()){for(const [x,y] of cellsOf(i))if(over(x*px,y*px,(x+1)*px,(y+1)*px)){bad.push('over '+nameOf(i));break;}}
    const h=handleItem();if(h)for(const k of handlesOf(h))if(over(k.x-5,k.y-5,k.x+5,k.y+5))bad.push('over a handle');}
  else{const s=ui.traffic.sel;for(let y=q.top;y<=q.bottom;y+=4)for(let x=q.left;x<=q.right;x+=4){const h=thingAt({x:(x-r.left)/px,y:(y-r.top)/px});
    if(h&&h.id===s.id){bad.push('over '+h.kind+' '+h.part);return bad;}}}
  return bad;}"""
NEIGHBOURS = """()=>{const q=$('#nearBar').getBoundingClientRect(),r=cv.getBoundingClientRect(),on=new Set(chosen().map(i=>i.id));
  return state.instances.filter(i=>i.placed&&!on.has(i.id)&&cellsOf(i).some(([x,y])=>q.left<r.left+(x+1)*ui.px&&q.right>r.left+x*ui.px&&q.top<r.top+(y+1)*ui.px&&q.bottom>r.top+y*ui.px)).map(nameOf)}"""


def check(fn):
    CHECKS.append(fn)
    return fn


def settle(p, ms=120):
    p.wait_for_timeout(ms)


def benches(t, size="30,20"):
    """Two benches, 4 x 2 squares, at 10,10 and 24,14, on the new screen."""
    p = floor(t, size)
    settle(p, 250)
    return p


def click(p, at, **kw):
    p.mouse.click(*p.evaluate(AT, at), **kw)
    settle(p)


@check
def near_bar_beside_the_thing(t):
    p = benches(t)
    t.ok(not p.is_visible("#nearBar"), "nothing chosen, no bar")
    click(p, [11, 11])
    t.same(p.evaluate(WORDS), ["Turn", "Copy", "Row…", "Take away"], "four actions, in words")
    t.same([p.evaluate(WRONG), p.evaluate(NEIGHBOURS)], [[], []], "beside it, over nothing")
    below = p.evaluate(BELOW)
    t.ok(not {"Turn", "Copy", "Row…", "Delete"} & set(below) and {"Pin", "Edit", "Put aside", "Deselect"} <= set(below), f"the bar at the bottom has the rest: {below}")
    # the same actions, one step of undo each
    n = p.evaluate("undoStack.length")
    p.click("#nearBar [data-a=rotate]")
    settle(p)
    t.same(p.evaluate("[state.instances[0].r,undoStack.length]"), [1, n + 1], "Turn turns it")
    t.same(p.evaluate(WRONG), [], "and the bar is still clear of it")
    for _ in range(3):
        p.mouse.down(); p.mouse.up()
        settle(p, 60)
    t.same(p.evaluate("[state.instances[0].r,undoStack.length]"), [0, n + 4], "pressed again and again without moving the mouse")
    p.click("#nearBar [data-a=duplicate]")
    settle(p)
    t.same(p.evaluate("[state.instances.filter(i=>i.placed).length,chosen()[0]===state.instances.at(-1)]"), [3, True], "Copy makes another, which is chosen")
    t.same(p.evaluate(WRONG), [], "with the bar beside that one")
    p.click("#nearBar [data-a=delete]")
    settle(p)
    t.same([p.evaluate("state.instances.filter(i=>i.placed).length"), p.is_visible("#nearBar")], [2, False], "Take away takes it away, and the bar goes")
    # every thing on a full floor
    p.evaluate("async()=>{await loadExample('workshop');}")
    settle(p, 200)
    for i in range(p.evaluate("state.instances.length")):
        if p.evaluate("i=>state.instances[i].placed", i):
            p.evaluate("i=>{pick([state.instances[i].id]);updateSelTools();render();}", i)
            settle(p, 40)
            t.same([p.evaluate(WRONG), p.evaluate(NEIGHBOURS)], [[], []], f"clear of {p.evaluate('i=>nameOf(state.instances[i])', i)} and its neighbours")


@check
def near_bar_goes_with_the_view(t):
    p = benches(t)
    click(p, [11, 11])
    p.evaluate("()=>{zoomAt(30);const v=$('#canvasWrap').getBoundingClientRect(),r=cv.getBoundingClientRect();$('#canvasWrap').scrollBy(r.left+12*30-v.left-v.width/2,r.top+11*30-v.top-v.height/2);}")
    settle(p)
    a, was = p.evaluate(BAR), p.evaluate(AT, [10, 10])
    p.evaluate("()=>$('#canvasWrap').scrollBy(40,25)")
    settle(p)
    b, now = p.evaluate(BAR), p.evaluate(AT, [10, 10])
    t.ok(abs((b[0] - a[0]) - (now[0] - was[0])) <= 1 and abs((b[1] - a[1]) - (now[1] - was[1])) <= 1 and now != was, f"it goes with the floor: {a} {b}")
    p.mouse.move(*p.evaluate(AT, [12, 11]))
    for by in (-100, -100, 100, 100, 100):
        p.mouse.wheel(0, by)
        settle(p, 200)
        t.same(p.evaluate(WRONG), [], f"still beside it at {p.evaluate('ui.px')} points a square")
    p.mouse.move(*p.evaluate("(r=>[(r.left+r.right)/2,(r.top+r.bottom)/2])($('#nearBar').getBoundingClientRect())"))
    px = p.evaluate("ui.px")
    p.mouse.wheel(0, -100)
    settle(p, 200)
    t.ok(p.evaluate("ui.px") > px, "the wheel zooms with the mouse over the bar too")
    # pushed to each edge of the view in turn
    for name, x, y in (("left", "v.left+20", "v.top+v.height/2"), ("right", "v.right-90", "v.top+v.height/2"), ("top", "v.left+v.width/2", "v.top+12"), ("bottom", "v.left+v.width/2", "v.bottom-60")):
        p.evaluate("()=>{const w=$('#canvasWrap'),v=w.getBoundingClientRect(),r=cv.getBoundingClientRect();w.scrollBy(r.left+10*ui.px-(%s),r.top+10*ui.px-(%s));}" % (x, y))
        settle(p)
        t.same(p.evaluate(WRONG), [], f"at the {name} edge it stays in view")
    # out of sight, or so close there is no floor left beside it: the bar at the bottom has them
    p.evaluate("()=>{zoomAt(40);$('#canvasWrap').scrollTo(0,0);}")
    settle(p)
    t.same([p.is_visible("#nearBar"), {"Turn", "Copy", "Delete"} <= set(p.evaluate(BELOW))], [False, True], "with the thing out of sight they are at the bottom")
    p.evaluate("()=>fitZoom()")
    settle(p)
    t.same([p.evaluate(WRONG), "Turn" in p.evaluate(BELOW)], [[], False], "and beside it again after")


@check
def near_bar_away_while_dragging(t):
    p = benches(t)
    a, b = p.evaluate(AT, [11.5, 11]), p.evaluate(AT, [15.5, 13])
    p.mouse.move(*a)
    p.mouse.down()
    settle(p, 60)
    t.ok(not p.is_visible("#nearBar"), "not while the button is still down")
    p.mouse.move(*b, steps=4)
    settle(p, 60)
    t.same([p.is_visible("#nearBar"), "Turn" in p.evaluate(BELOW)], [False, False], "away while dragging, and the bottom bar keeps still")
    p.mouse.up()
    settle(p)
    t.same([p.evaluate("[state.instances[0].x,state.instances[0].y]"), p.evaluate(WRONG)], [[14, 12], []], "beside it where it landed")
    h = p.evaluate("(()=>{const h=handlesOf(handleItem())[2],r=cv.getBoundingClientRect();return [r.left+h.x,r.top+h.y]})()")
    p.mouse.move(*h)
    p.mouse.down()
    p.mouse.move(h[0] + 40, h[1] + 30, steps=4)
    settle(p, 60)
    t.ok(p.evaluate("!!ui.resize") and not p.is_visible("#nearBar"), "away while it is pulled larger")
    p.mouse.up()
    settle(p)
    t.same(p.evaluate(WRONG), [], "and back")
    c, d = p.evaluate(AT, [4, 5]), p.evaluate(AT, [30, 20])
    p.mouse.move(*c)
    p.mouse.down()
    p.mouse.move(*d, steps=5)
    settle(p, 60)
    t.same([p.evaluate("chosen().length"), p.is_visible("#nearBar")], [2, False], "away while a box is drawn")
    p.mouse.up()
    settle(p)
    t.same([p.evaluate(WORDS), p.evaluate(WRONG)], [["Turn", "Copy", "Row…", "Take away"], []], "one bar for both, over neither")
    p.click("#nearBar [data-a=duplicate]")
    settle(p)
    t.same(p.evaluate("[state.instances.filter(i=>i.placed).length,chosen().length]"), [4, 2], "Copy copies both")
    p.click("#nearBar [data-a=delete]")
    settle(p)
    t.same(p.evaluate("state.instances.filter(i=>i.placed).length"), 2, "Take away takes both")


@check
def near_bar_traffic(t):
    p = t.page(width=1366, height=768)
    p.evaluate("async()=>{await loadExampleSite();closeModals();}")
    settle(p, 300)
    for kind, many in (("route", "routes"), ("area", "areas"), ("sign", "signs"), ("barrier", "barriers")):
        for n in range(p.evaluate(f"trafficNow().{many}.length")):
            p.evaluate(f"n=>selectThing('{kind}',trafficNow().{many}[n].id)", n)
            settle(p, 40)
            t.same([p.evaluate(WORDS), p.evaluate(WRONG)], [{"area": ["Go in", "Move or turn", "Take away"], "sign": ["Turn", "Take away"]}.get(kind, ["Take away"]), []], f"{kind} {n + 1}")
            if kind == "area":
                t.same(p.evaluate("!$('#nearBar [data-t=goIn]').getAttribute('aria-disabled')===goesIn(selThing())"), True, f"{kind} {n + 1}: Go in is grey where there is no inside")
            t.ok("Delete" not in p.evaluate(BELOW), f"{kind} {n + 1}: not at the bottom as well")
    p.evaluate("()=>{trafficEdit().signs[4].type='oneway';selectThing('sign',trafficNow().signs[4].id);}")
    settle(p)
    t.same(p.evaluate(WORDS), ["Turn", "Take away"], "a one-way arrow can be turned")
    p.click('#nearBar button:has-text("Turn")')
    t.same(p.evaluate("trafficNow().signs[4].dir"), 1, "and turns")
    n = p.evaluate("trafficNow().signs.length")
    p.click('#nearBar button:has-text("Take away")')
    settle(p)
    t.same([p.evaluate("trafficNow().signs.length"), p.is_visible("#nearBar")], [n - 1, False], "Take away takes it away")
    p.click("#trafficTools [data-tool=route]")
    p.mouse.click(*p.evaluate(AT, [30, 50]))
    settle(p)
    t.ok(not p.is_visible("#nearBar"), "not while a route is drawn")


@check
def near_bar_by_keyboard(t):
    p = benches(t)
    click(p, [11, 11])
    p.focus("#selTools .size")
    for _ in range(12):
        p.keyboard.press("Shift+Tab")
        if p.evaluate("!!document.activeElement.closest('#nearBar')"):
            break
    t.same(p.evaluate("document.activeElement.textContent.trim()"), "Take away", "Tab gets to it, just before the bar at the bottom")
    t.ok(p.evaluate("(s=>s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>0)(getComputedStyle(document.activeElement))"), "with a ring round it")
    t.same(p.evaluate("[$('#nearBar').getAttribute('role'),!!$('#nearBar').getAttribute('aria-label')]"), ["toolbar", True], "it has a name")
    for _ in range(3):
        p.keyboard.press("Shift+Tab")
    p.keyboard.press("Enter")
    settle(p)
    t.same([p.evaluate("state.instances[0].r"), p.evaluate("document.activeElement.textContent.trim()")], [1, "Turn"], "Enter turns it, and the focus stays")
    p.keyboard.press("Escape")
    settle(p)
    t.same([p.is_visible("#nearBar"), p.evaluate("document.activeElement.dataset.tool3")], [False, "choose"], "Esc lets go, and the focus is not lost")
    p.keyboard.press("Tab")


@check
def near_bar_box_keeps_to_the_bay(t):
    """A box drawn round things while looking closer at a bay takes what is in the bay, as Select everything does"""
    p = t.page()
    p.evaluate(BAYS)
    for a in (["In", 7, 6], ["Edge", 11, 9], ["Out", 13.5, 6], ["Pair", 14, 10]):
        p.evaluate("a=>(" + PUT + ")(...a)", a)
    p.evaluate("()=>{for(const i of state.instances)if(['In','Pair'].includes(i.typeId))i.group='g';goBay({kind:'area',id:'b1'});endZoom();}")
    settle(p)
    a, b = p.evaluate(AT, [12.5, 10.5]), p.evaluate(AT, [33, 25])
    box = "[...selection].map(i=>instById(i).typeId).sort()"
    def draw():
        p.mouse.move(*a); p.mouse.down(); p.mouse.move(*b, steps=6); p.mouse.up()
        settle(p)
        return p.evaluate(box)
    t.same(draw(), ["Edge", "In"], "only what is in the bay, wholly or partly")
    p.evaluate("()=>{deselect();selectAll();}")
    t.same(p.evaluate(box), ["Edge", "In"], "the same as Select everything")
    p.evaluate("()=>{deselect();const at=cv.getBoundingClientRect();lookCloser(null);endZoom();}")
    settle(p)
    a, b = p.evaluate(AT, [12.5, 10.5]), p.evaluate(AT, [33, 25])
    t.same(draw(), ["Edge", "In", "Out", "Pair"], "outside the bay a box takes everything it touches")


@check
def inside_counts_what_does_not_fit(t):
    """From the site, the layout's button and list count what is inside the buildings, say where, and go there"""
    p = t.page()
    p.evaluate(SITE)
    put = lambda *a: p.evaluate("a=>(" + PUT + ")(...a)", list(a))
    words = lambda: p.inner_text("#warnBtn").strip()
    p.evaluate("()=>{goLayout();openPlace('shed');endZoom();}")
    put("Bench", 8, 8)
    p.evaluate("()=>{backToSite();endZoom();}")
    settle(p, 400)
    t.same([words(), p.evaluate("ui.view")], ["Everything fits", "layout"], "nothing wrong anywhere")
    p.click("#warnBtn")
    t.ok("Everything fits." in p.inner_text("#reviewList"), "and the list says so")
    p.evaluate("()=>{closeModals();openPlace('shed');endZoom();}")
    put("Press", 9, 8)
    p.evaluate("()=>{backToSite();endZoom();}")
    p.wait_for_function("$('#warnBtn').textContent.includes('to look at')&&($('#warnBtn').title||'').includes('inside Shed')")
    t.same([words(), p.evaluate("$('#warnBtn').classList.contains('warnOn')")], ["1 to look at", True], "two things overlap in the shed: counted on the site")
    t.ok("inside Shed" in p.get_attribute("#warnBtn", "title"), "the button says where")
    p.click("#warnBtn")
    said = p.inner_text("#reviewList")
    t.ok("Inside Shed" in said and "overlaps" in said and "Everything fits" not in said, f"so does the list: {said!r}")
    p.click("#reviewList >> text=Go in and look")
    p.evaluate("endZoom()")
    settle(p, 200)
    t.same(p.evaluate("[site.at&&site.at.area,ui.view,['Bench','Press'].includes(instById(ui.selected)?.typeId),ui.pointed.length>0,$('#reviewModal').classList.contains('hidden')]"), ["shed", "layout", True, True, True], "in it goes, with the thing chosen and the squares marked")
    t.same(words(), "1 to look at", "the shed says the same")
    p.evaluate("()=>{state.instances.find(i=>i.typeId==='Press').x+=10;refreshAll();backToSite();endZoom();}")
    p.wait_for_function("$('#warnBtn').textContent.includes('Everything fits')")
    # a zone through the doorway is said on both floors, but is one thing to fix
    p.evaluate("()=>{openPlace('shed');endZoom();}")
    p.evaluate(DOOR, 10)
    put("Trolley", 3, 11)
    p.evaluate("()=>{backToSite();endZoom();}")
    put("Crusher", 7, 19, 3)
    settle(p, 400)
    t.same(p.evaluate("[checkLayout().map(i=>i.text),fitsInside().map(i=>i.text)]"), [["Trolley, in Shed, is inside Crusher's exclusion zone."], ["Roller door opens into the exclusion zone of Crusher, out on the site."]], "the trolley in the zone is said once, from the site")
    t.same(words(), "2 to look at", "that and the door")
    # looking closer at a bay of the site
    p.evaluate("()=>{goBay({kind:'area',id:'bay'});endZoom();bayStatus();}")
    t.same(p.inner_text("#bayNote"), "Nothing to look at here, 2 elsewhere", "a bay of the site")


@check
def inside_counts_routes_areas_signs(t):
    p = t.page()
    p.evaluate("async()=>{await loadExampleSite();closeModals();}")
    settle(p, 200)
    got = p.evaluate("['#tmRoutes','#tmAreas','#tmSigns'].map(s=>+$(s).textContent)")
    whole = p.evaluate("""()=>{const all=[trafficNow(),...state.places.flatMap(q=>q.storeys.map(f=>fullTraffic(f.s.traffic)))];
      return [all.flatMap(q=>q.routes.filter(r=>!r.from)).length,all.flatMap(q=>q.areas).length,all.flatMap(q=>q.signs).length]}""")
    own = p.evaluate("(q=>[q.routes.length,q.areas.length,q.signs.length])(trafficNow())")
    t.ok(got == whole and got != own, f"the whole site is counted: {got}, {own} of them outside")
    t.ok("inside its buildings" in p.evaluate("$('#tmSigns').parentElement.title"), "and it says how many are inside")
    p.evaluate("()=>{openPlace(trafficNow().areas.find(a=>a.name==='Workshop').id);endZoom();}")
    settle(p, 200)
    t.same(p.evaluate("[+$('#tmSigns').textContent,$('#tmSigns').parentElement.title]"), [p.evaluate("trafficNow().signs.length"), ""], "inside a building, that floor's")


LABEL = "(b=>{const s=b.querySelector('span'),r=s.getBoundingClientRect(),q=b.getBoundingClientRect();return {seen:getComputedStyle(s).opacity==='1',inside:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,off:r.right<=q.left||r.left>=q.right||r.bottom<=q.top||r.top>=q.bottom}})"


@check
def near_bar_half_circle_of_symbols(t):
    p = benches(t)
    click(p, [11, 11])
    at = p.evaluate("[...$('#nearBar').children].map(b=>b.getBoundingClientRect()).map(r=>[r.left+r.width/2,r.top+r.height/2,r.width])")
    (ax, ay, w), (bx, by, _), (cx, cy, _) = at[0], at[1], at[-1]
    t.ok(w <= 40 and abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) > 50, f"small symbols on a curve, not in a line: {at}")
    t.ok(p.evaluate("[...$('#nearBar').children].every(b=>getComputedStyle(b.querySelector('span')).opacity==='0'&&b.textContent.trim()&&b.getAttribute('aria-description')&&!b.title)"), "no words until they are asked for, but each has a name")
    p.hover("#nearBar [data-a=delete]"); settle(p)
    t.same(p.evaluate(LABEL + "($('#nearBar [data-a=delete]'))"), {"seen": True, "inside": True, "off": True}, "the name shows on hover, beside the symbol")
    # pressed again and again without the mouse moving, and still there on the way to the next one
    p.click("#nearBar [data-a=rotate]"); settle(p)
    was = p.evaluate(BAR)
    a, b = [p.evaluate(f"(r=>[r.left+r.width/2,r.top+r.height/2])($('#nearBar [data-a={k}]').getBoundingClientRect())") for k in ("rotate", "duplicate")]
    for k in range(1, 9):
        p.mouse.move(a[0] + (b[0] - a[0]) * k / 8, a[1] + (b[1] - a[1]) * k / 8)
    settle(p)
    t.same(p.evaluate(BAR), was, "it does not jump away between two symbols")
    # against every edge of the view the names can still be read
    for name, x, y in (("left", "v.left+20", "v.top+v.height/2"), ("right", "v.right-90", "v.top+v.height/2"), ("top", "v.left+v.width/2", "v.top+12"), ("bottom", "v.left+v.width/2", "v.bottom-60")):
        p.mouse.move(5, 5)
        p.evaluate("()=>{const w=$('#canvasWrap'),v=w.getBoundingClientRect(),r=cv.getBoundingClientRect();w.scrollBy(r.left+10*ui.px-(%s),r.top+10*ui.px-(%s));}" % (x, y)); settle(p)
        for k in ("rotate", "duplicate", "delete"):
            p.hover(f"#nearBar [data-a={k}]"); settle(p, 40)
            t.same(p.evaluate(LABEL + f"($('#nearBar [data-a={k}]'))"), {"seen": True, "inside": True, "off": True}, f"{k} can be read at the {name} edge")


@check
def near_bar_words_on_a_touch_screen(t):
    p = floor(t, "30,20", has_touch=True, is_mobile=True)
    settle(p, 250)
    t.ok(p.evaluate("matchMedia('(hover:none)').matches"), "nothing to hover with")
    click(p, [11, 11])
    t.same(p.evaluate("[$('#nearBar').classList.contains('arc'),...[...$('#nearBar').children].map(b=>getComputedStyle(b.querySelector('span')).opacity)]"), [False, "1", "1", "1", "1"], "a row with its words showing")
    t.same(p.evaluate(WRONG), [], "and it is in the right place")


PLACES = "s=>[...document.querySelectorAll(s+' .b')].filter(b=>b.getClientRects().length).map(b=>b.textContent.trim().replace('Ungroup','Group'))"
LEFTS = "()=>[...document.querySelectorAll('#selTools .b')].filter(b=>b.getClientRects().length).map(b=>Math.round(b.getBoundingClientRect().left))"


@check
def near_bar_buttons_keep_their_places(t):
    """The same buttons in the same order whatever is chosen. What can't be used is grey and says why, and does nothing"""
    p = benches(t)
    p.evaluate("""()=>{const add=(id,w,h,x,y,o={})=>{const ty={id,name:o.name||id,color:'#64748b',qty:1,cells:rectCells(w,h),access:[],wall:[],danger:[],rev:0,rotate:true,...o};state.types.push(ty);syncInstances(ty,false);
      Object.assign(state.instances.find(i=>i.typeId===id),{x,y,placed:true});};
      add('box',2,2,4,15);add('fixed',3,1,16,16,{rotate:false,name:'A very long name for one thing that is fixed'});refreshAll();}""")
    settle(p)
    choose = "l=>{pick(l.map(k=>state.instances[k].id));updateSelTools();render();}"
    grey = "s=>[...document.querySelectorAll(s+' .b[aria-disabled]')].filter(b=>b.getClientRects().length).map(b=>b.textContent.trim())"
    seen = []
    for who, near, below in (([0], [], ["Group"]), ([2], ["Turn"], ["Group"]), ([3], ["Turn", "Row…"], ["Group"]), ([0, 1], [], ["Edit", "Name", "Distance to…"]), ([0, 3], ["Row…"], ["Edit", "Name", "Distance to…"])):
        p.evaluate(choose, who)
        settle(p)
        t.same(p.evaluate(PLACES, "#nearBar"), ["Turn", "Copy", "Row…", "Take away"], f"{who}: the same four beside it")
        t.same([p.evaluate(grey, "#nearBar"), p.evaluate(grey, "#selTools")], [near, below], f"{who}: what is grey")
        seen.append([p.evaluate(PLACES, "#selTools"), p.evaluate(LEFTS)])
    t.ok(all(s == seen[0] for s in seen), f"and along the bottom each stays where it was: {seen}")
    # a grey one says why, on hover and when pressed
    p.evaluate(choose, [2])
    settle(p)
    n, raw = p.evaluate("undoStack.length"), p.evaluate("JSON.stringify(state.instances)")
    p.hover("#nearBar [data-a=rotate]")
    settle(p)
    t.same(p.evaluate(LABEL + "($('#nearBar [data-a=rotate]'))")["seen"], True, "its name shows")
    t.ok("square" in p.evaluate("$('#nearBar [data-a=rotate] span').dataset.tip"), "with the reason")
    p.click("#nearBar [data-a=rotate]", force=True)
    t.ok("square" in p.text_content("#toast"), p.text_content("#toast"))
    p.click("#selTools [data-a=group]", force=True)
    t.ok("two or more" in p.text_content("#toast"), p.text_content("#toast"))
    t.same([p.evaluate("undoStack.length"), p.evaluate("JSON.stringify(state.instances)")], [n, raw], "and nothing is changed")
    # the right-click menu has only what can be done
    t.same(p.evaluate("menuItems(chosen()).filter(Boolean).map(m=>m[1]).filter(w=>/^Group|^Ungroup/.test(w))"), [], "the menu leaves it out")
