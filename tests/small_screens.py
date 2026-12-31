"""The bars on small and narrow screens: nothing cut off, nothing over anything else, and no key named where there is no keyboard.

    python tests/check.py small_screens
"""
from angles import MAKE
from tryout4 import settle

CHECKS = []
SIZES = [(360, 740), (390, 844), (768, 1024), (1280, 720), (1366, 768)]


def check(fn):
    CHECKS.append(fn)
    return fn


# every control and every piece of writing in the bars, as boxes: outside its bar, over another, or with its words cut
BOXES = r"""()=>{const bad=[],name=e=>e.id||Object.values(e.dataset)[0]||(e.textContent||e.className).trim().slice(0,30);
  const seen=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden'};
  const out=(r,b)=>r.left<b.left-1||r.right>b.right+1||r.top<b.top-1||r.bottom>b.bottom+1;
  for(const s of ['footer','header','#nearBar','#bayCard','#shelf']){const bar=$(s);if(!seen(bar))continue;
    const all=[...bar.querySelectorAll('button,select,input,.hint,.name,#mSay,#ruler,.mpick,#paintBadge,.muted')].filter(e=>seen(e)&&!e.closest('.dd,#scorePop,#shelfList'));
    all.forEach((e,k)=>{const r=e.getBoundingClientRect(),tools=e.closest('#toolbar');
      if(out(r,bar.getBoundingClientRect())||tools&&out(r,tools.getBoundingClientRect())||r.left<-1||r.right>innerWidth+1)bad.push(s+': '+name(e)+' is cut by the bar');
      // the words of these are shown on hover, and wait outside the button
      if(!e.matches('select,input,.mpick,#nearBar.arc .b,#bayCard .baytools .b')&&(e.clientWidth&&e.scrollWidth>e.clientWidth+1||e.clientHeight&&e.scrollHeight>e.clientHeight+2))bad.push(s+': the words of '+name(e)+' are cut');
      if(e.matches('select')&&r.width<58)bad.push(name(e)+' is too narrow to read');
      for(const f of all.slice(k+1)){if(e.contains(f)||f.contains(e))continue;const q=f.getBoundingClientRect();
        if(Math.min(r.right,q.right)-Math.max(r.left,q.left)>1&&Math.min(r.bottom,q.bottom)-Math.max(r.top,q.top)>1)bad.push(s+': '+name(e)+' is over '+name(f));}});}
  return bad;}"""
FLOOR = """()=>{closeModals();const s=blankState();s.grid=makeRectArea(12,9,.5,0,false);showState(s,true);const l=(a,b)=>({id:uid(),a,b,t:.2});
  state.grid.lines=[l([1,1],[11,1]),l([11,1],[11,8]),l([11,8],[1,8]),l([1,8],[1,1])];layWalls();markBase();mk('bench',3,3,0);mk('cab',7,5,0);mk('ute',5,5,90);refreshAll();fitZoom();}"""
SITE = "async()=>{closeModals();await loadExampleSite();closeModals();%s;fitZoom();}"
PICK = "setMode('arrange');selection=new Set([state.instances[0].id]);ui.selected=state.instances[0].id;updateSelTools();render();"
PAIR = "LAY_TOOLS.measure();ui.measure={a:{id:state.instances[0].id},b:{id:state.instances[1].id}};updateSelTools();render();"
SHOP = "state.traffic.areas.find(a=>a.name==='Workshop').id"
AWAY = "()=>{closeMenus();closeSide();stopWall();if(ui.placing)stopPlacing();closeBayCard();ui.wall=ui.building=null;ns.list=!onPhone();$('#toast').classList.remove('show');}"


def page(t, w, h):
    p = t.page(width=w, height=h, **({"has_touch": True, "is_mobile": True} if w < 700 else {}))
    p.evaluate(MAKE)
    return p


def look(t, p, what, code):
    p.evaluate(code)
    settle(p, 200)
    t.same(p.evaluate(BOXES), [], what)


def everywhere(t, load, states):
    for w, h in SIZES:
        p = page(t, w, h)
        for name, code in states:
            p.evaluate(AWAY)
            p.evaluate(load)
            look(t, p, f"{w}x{h}, {name}", "()=>{" + code + "}")


@check
def small_screens_chosen(t):
    """A thing, a wall and a bay, with a panel open and without"""
    everywhere(t, FLOOR, [("a thing", PICK), ("a thing and Saved layouts", "openSide(6,false);" + PICK), ("a wall", "ui.wall=state.grid.lines[0].id;updateSelTools();render();"),
                          ("a bay", "const b=tidyBox({x:12,y:10,w:7,h:5,turn:0});addBay(boxSquares(b),'Bay 1',[],null,b);")])


@check
def small_screens_measuring(t):
    everywhere(t, FLOOR, [("measuring", "LAY_TOOLS.measure()"), ("and Jobs opened", "LAY_TOOLS.measure();openSide(4,false)"), ("measured", PAIR), ("measured, with Saved layouts", "openSide(6,false);" + PAIR)])
    p = page(t, 390, 844)
    p.evaluate(FLOOR)
    p.evaluate("()=>{" + PAIR + "}")
    settle(p, 200)
    t.ok("2.79 m apart" in p.inner_text("#mSay"), "the answer is there to read: " + p.inner_text("#mSay"))
    # names too long for any bar: the distance is still said in full
    p.evaluate("()=>{state.instances[0].label='The long workbench by the northern roller door';state.instances[1].label='Tool cabinet with the measuring instruments in it';" + PAIR + "}")
    settle(p, 200)
    t.same([p.evaluate(BOXES), "2.79 m apart" in p.inner_text("#mSay")], [[], True], "with long names")


@check
def small_screens_instructions(t):
    """What a tool says to do can be read to its end"""
    everywhere(t, FLOOR, [("drawing a wall", "$('#roomLine').click()"), ("a fence", "$('#roomFence').click()"), ("a room", "$('#roomWalls').click()"), ("a guide line", "LAY_TOOLS.guide()"),
                          ("a bay to be drawn", "$('#roomBay').click();$('#toast').classList.remove('show')"), ("placing", "takeFromShelf('bench')"), ("a door", "takeFromShelf('pedestrian')"), ("the list open", "if(!ns.list)LAY_TOOLS.things()")])


@check
def small_screens_buildings(t):
    everywhere(t, SITE % "goLayout()", [("a building", f"ui.building={SHOP};updateSelTools();render();"), ("in Edit site", f"editThis({SHOP})")])
    everywhere(t, SITE % "goTraffic(2)", [("a building in Traffic", f"closeSide();selectThing('area',{SHOP})")])


@check
def small_screens_go_in(t):
    for how in ("goLayout()", "goTraffic(2)"):
        p = page(t, 390, 844)
        p.evaluate(SITE % how)
        settle(p, 400)
        p.touchscreen.tap(*p.evaluate("()=>{const [x,y]=midOf(state.traffic.areas.find(a=>a.name==='Workshop')),r=cv.getBoundingClientRect();return [r.left+x*ui.px,r.top+y*ui.px]}"))
        settle(p, 400)
        words = p.evaluate("[...$('#nearBar').children].map(b=>b.textContent)")
        t.ok(p.is_visible("#nearBar") and words[:2] == ["Go in", "Move or turn"] and len(words) <= 4, f"{how}: one tap offers the way in: {words}")
        p.tap('#nearBar button:has-text("Go in")')
        p.evaluate("endZoom()")
        t.same(p.evaluate("site.at&&placeName(areaOnSite(site.at.area))"), "Workshop", f"{how}: and it goes in")
        t.same(p.errors, [], "no errors")


@check
def small_screens_things(t):
    for w, h in SIZES[:2]:
        p = page(t, w, h)
        p.evaluate(FLOOR)
        p.tap("#strip [data-tool3=things]")
        settle(p, 200)
        got = p.evaluate("""()=>{const b=$('#shelfList').getBoundingClientRect(),all=[...document.querySelectorAll('#shelfList .shelfitem')].filter(e=>{const r=e.getBoundingClientRect();return r.left>=b.left-1&&r.right<=b.right+1&&r.top>=b.top-1&&r.bottom<=b.bottom+1});
          return {whole:all.length,cut:all.filter(e=>e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1).length,floor:$('#canvasWrap').getBoundingClientRect().height/innerHeight,wide:$('#shelfFind').offsetWidth}}""")
        t.ok(got["whole"] >= 6 and not got["cut"], f"{w}: things to choose from, each to be read: {got}")
        t.ok(got["floor"] > 0.3 and got["wide"] > 80, f"{w}: and floor to put them on: {got}")


@check
def small_screens_turn_without_keys(t):
    p = page(t, 390, 844)
    p.evaluate(FLOOR)
    p.tap("#strip [data-tool3=things]")
    settle(p, 200)
    p.tap("#shelfList [data-k=bench]")
    settle(p, 200)
    said = "()=>$('#selTools').innerText+' '+$('#toast').textContent"
    t.ok(not any(w in p.evaluate(said) for w in ("R turns", "Esc", "Click", "click")), "no key is named: " + p.evaluate(said))
    p.tap('#selTools [data-hold="turn"]')
    settle(p, 100)
    t.ok("turned 90°" in p.inner_text("#selTools"), "it says that it is turned: " + p.inner_text("#selTools"))
    p.touchscreen.tap(*p.evaluate("()=>{const r=cv.getBoundingClientRect();return [r.left+17*ui.px,r.top+13*ui.px]}"))
    settle(p, 200)
    t.same(p.evaluate("[state.instances.length,state.instances[3].placed,angleOf(state.instances[3])]"), [4, True, 90], "and goes down turned")
    p.evaluate("()=>takeFromShelf('bench')")
    p.tap('#selTools [data-hold="stop"]')
    t.same(p.evaluate("[state.instances.length,ui.placing]"), [4, None], "Put back")
    # with a mouse and keyboard it is as it was
    p = page(t, 1366, 768)
    p.evaluate(FLOOR)
    p.evaluate("()=>takeFromShelf('bench')")
    t.ok("R turns it" in p.inner_text("#selTools"), p.inner_text("#selTools"))
    p.keyboard.press("r")
    t.same(p.evaluate("ui.placing.r"), 1, "R turns it")


@check
def small_screens_more_to_the_side(t):
    for w, h in SIZES[:2]:
        p = page(t, w, h)
        p.evaluate(FLOOR)
        settle(p, 200)
        got = p.evaluate("""()=>{const s=$('#strip'),W=s.clientWidth,b=[...s.querySelectorAll('.tool')].filter(e=>e.offsetWidth).map(e=>[e.dataset.tool3,e.getBoundingClientRect()]).sort((p,q)=>p[1].left-q[1].left);
          const at=b.find(([,r])=>r.left<W&&r.right>W);return {names:b.map(q=>q[0]),part:at?(W-at[1].left)/at[1].width:0,soft:s.className}}""")
        t.ok(0.25 < got["part"] < 0.8 and "more-right" in got["soft"], f"{w}: part of a button at the edge, which is soft: {got}")
        t.same(got["names"].index("door"), got["names"].index("wall") + 1, f"{w}: Door is next to Walls")
        p.evaluate("$('#strip').scrollLeft=9999")
        settle(p, 200)
        t.same(p.evaluate("[$('#strip').classList.contains('more-left'),$('#strip').classList.contains('more-right')]"), [True, False], f"{w}: at the end it is soft on the other side")


@check
def small_screens_after_a_bay(t):
    """The first bay on an empty site and the next one end the same way, and what to do is no longer said"""
    p = t.page(width=1366, height=768)
    p.evaluate("()=>{const s=blankState();s.grid=makeRectArea(20,14,.5,0,false);loadState(s,{fit:true});}")
    settle(p, 300)
    for n, (x, y) in enumerate(((4, 4), (20, 4))):
        p.click("#roomMenu > button")
        p.click("#roomBay")
        t.ok("Drag a box" in p.inner_text("#selTools"), "it says what to do: " + p.inner_text("#selTools"))
        a, b = (p.evaluate("([x,y])=>{const r=cv.getBoundingClientRect();return [r.left+x*ui.px,r.top+y*ui.px]}", q) for q in ([x + .5, y + .5], [x + 9.5, y + 9.5]))
        p.mouse.move(*a)
        p.mouse.down()
        p.mouse.move(*b, steps=4)
        p.mouse.up()
        settle(p, 100)
        t.same(p.evaluate("[state.zones.length,$('#toast').classList.contains('show'),es.on,document.body.classList.contains('ns-edit'),$('#strip [data-tool3=choose]').classList.contains('on')]"), [n + 1, False, False, False, True], f"bay {n + 1}: there, nothing more said, and Choose")
        p.click("#bayCard [data-b=done]")
    t.same(p.errors, [], "no errors")
