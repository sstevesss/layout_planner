"""What the testers of round 6 ran into, each as they did it."""
import math

from angles import MAKE, floor
from tryout4 import settle

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


AT = "k=>{const i=state.instances[k];return [...middleOf(i),angleOf(i)].map(v=>+v.toFixed(3))}"
CODES = "()=>checkLayout().filter(i=>errorsOf([i]).length).map(i=>i.code)"


def screen(p):
    x, y, m = p.evaluate("()=>{const r=cv.getBoundingClientRect();return [r.left,r.top,ui.px/state.grid.cellSize]}")
    return lambda a, b: (x + a * m, y + b * m)


def drag(p, a, b):
    p.mouse.move(*a)
    p.mouse.down()
    p.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    p.mouse.move(*b)
    p.mouse.up()
    settle(p, 200)


def crooked(t, js="", width=1440):
    """A 20 x 12 m shell in painted walls whose right-hand wall leans in, with floor outside it on every side"""
    p = t.page(width=width, height=850)
    p.evaluate("""()=>{closeModals();const s=blankState(),g=s.grid=makeRectArea(24,16,.5,0,false);
      for(let y=0;y<g.rows;y++)for(let x=0;x<g.cols;x++){const out=x<4||y<4||x>=44||y>=28,wall=!out&&(x===4||y===4||x===43||y===27);g.cells[y*g.cols+x]=out?0:wall?2:1;}
      showState(s,true);paintedToLines();}""")
    p.evaluate(MAKE)
    p.evaluate("()=>{" + js + "refreshAll();fitZoom();}")
    settle(p, 400)
    return p, screen(p)


def lean(p, at, by=3):
    """pull the bottom corner of the right-hand wall in"""
    p.mouse.click(*at(21.75, 4))
    settle(p)
    drag(p, at(21.75, 13.75), at(21.75 - by, 13.75))


RIGHT = "()=>wallLines().find(l=>Math.min(l.a[0],l.b[0])>12)"


@check
def round6_floor_goes_with_a_wall_pulled_in(t):
    p, at = crooked(t)
    area = "()=>state.grid.cells.filter((v,k)=>floorUnder(k)===1).length*.25"
    was = p.evaluate(area)
    lean(p, at)
    p.keyboard.press("Escape")
    now = p.evaluate(area)
    t.ok(17 < was - now < 24, f"the 20 or so m² under and outside it are no longer floor: {was} then {now}")
    t.same(p.evaluate("()=>{const g=state.grid;return floorUnder(26*g.cols+42)}"), 0, "nothing white is left outside the bottom corner")
    t.same(p.evaluate("()=>{const g=state.grid;return [40,42,43].map(x=>g.cells[27*g.cols+x])}"), [0, 0, 0], "nor where the bottom wall was")
    p.evaluate("undo()")
    t.same(p.evaluate(area), was, "Undo brings the floor back")
    # a wall inside a room has floor on both sides and takes none of it
    p.evaluate("()=>{state.grid.lines.push({id:'in',a:[10,2.25],b:[10,8],t:.2});wallsChanged();}")
    was = p.evaluate(area)
    p.evaluate("()=>changeWall(lineById('in'),'b',[10,2.25],[13,8])")
    t.same(p.evaluate(area), was, "a wall with floor on both sides leaves it alone")
    t.same(p.errors, [], "no errors")


@check
def round6_things_come_with_their_wall(t):
    p, at = crooked(t, "putAtAngle(mk('bench',0,0,90),21.05,6,90);mk('table',10,8,0);")
    p.evaluate("()=>{const l=(" + RIGHT + ")(),b=state.instances[0];putPlace(b,placeAtAngle(b,21.75-l.t/2-typeOf(b).size.d/2,6,90));refreshAll();}")
    was = [p.evaluate(AT, k) for k in (0, 1)]
    t.same(p.evaluate("()=>standingBy((" + RIGHT + ")()).length"), 1, "the bench stands by the wall and the table doesn't")
    lean(p, at)
    t.same(p.evaluate(AT, 0), was[0], "it is not moved without asking")
    t.ok("Bring it along" in p.inner_text("#toast"), "but offered: " + p.inner_text("#toast"))
    p.click("#toast button")
    settle(p)
    now = p.evaluate(AT, 0)
    leans = p.evaluate("()=>wallDegrees((" + RIGHT + ")())")
    t.ok(abs((now[2] - leans + 45) % 90 - 45) < 0.2, f"it turned with the wall: {now} beside {leans}")
    t.ok(math.dist(now[:2], was[0][:2]) > 0.3, "and moved with it")
    t.same(p.evaluate("()=>standingBy((" + RIGHT + ")()).length"), 1, "still against it")
    t.same(p.evaluate(AT, 1), was[1], "the table stayed")
    t.same(p.evaluate(CODES), [], "nothing is wrong")
    p.evaluate("undo()")
    t.same(p.evaluate(AT, 0), was[0], "Undo takes that back alone")
    t.same(p.errors, [], "no errors")


@check
def round6_a_whole_crooked_wall_drags(t):
    p, at = crooked(t)
    lean(p, at)
    was = p.evaluate(RIGHT)
    mid = [(was["a"][k] + was["b"][k]) / 2 for k in (0, 1)]
    p.keyboard.press("Escape")
    settle(p)
    drag(p, at(*mid), at(mid[0] - 2, mid[1]))
    t.same(p.evaluate(RIGHT), was, "not before it is chosen")
    t.ok("click it first" in p.inner_text("#toast"), "and that is said: " + p.inner_text("#toast"))
    p.mouse.click(*at(*mid))
    settle(p, 350)
    drag(p, at(*mid), at(mid[0] - 2, mid[1]))
    now = p.evaluate(RIGHT)
    moved = [now[e][0] - was[e][0] for e in "ab"]
    t.ok(all(-2.2 < m < -1.8 for m in moved), f"both ends went about 2 m in: {moved}")
    t.ok(all(abs(now[e][1] - was[e][1]) < 1e-3 for e in "ab"), "along the walls they join, which stay straight")
    t.same(p.evaluate("()=>wallLines().filter(l=>Math.abs(((lineAngle(l)%90)+135)%90-45)>.05).length"), 1, "and no other wall leans")
    t.same(p.errors, [], "no errors")


@check
def round6_doors_open_from_the_room(t):
    p, at = crooked(t)
    lean(p, at)
    p.keyboard.press("Escape")
    got = p.evaluate("""()=>{const l=(""" + RIGHT + """)(),m=pointAlong(l,lineLong(l)/2),t=libType(LIBRARY.find(q=>q.key==='pedestrian'),1,.5,1,'Way out');state.types.push(t);
      const it={id:'d',typeId:t.id,x:0,y:0,r:0,placed:true,pinned:false};state.instances.push(it);
      return [-.3,.3].map(off=>{const p=placeInLine(it,{x:(m[0]+off)/.5,y:m[1]/.5});putPlace(it,p);refreshAll();return [angleOf(it),checkLayout().filter(i=>i.ids.includes('d')).map(i=>i.code)];});}""")
    t.same(got[0], got[1], "the same way round from either side of the wall")
    t.same(got[0][1], [], "used from inside, with nothing wrong")
    t.same(p.errors, [], "no errors")


@check
def round6_things_line_up_with_walls(t):
    p, at = crooked(t, "mk('bench',10,8,0);mk('shelf',10,11,0);")
    size = p.evaluate("()=>state.instances.map(i=>[typeOf(i).size.w,typeOf(i).size.d])")
    t.ok(size[0][0] > size[0][1], f"the bench is longer than deep: {size}")
    # shelves to a straight wall: their back goes to it
    x, y, _ = p.evaluate(AT, 1)
    drag(p, at(x, y), at(3.2, 9))
    t.same(p.evaluate(CODES), [], f"shelves let go near the left-hand wall have their back to it: {p.evaluate(AT, 1)}")
    drag(p, at(*p.evaluate(AT, 1)[:2]), at(12, 3.2))
    t.same(p.evaluate(CODES), [], f"and to the top wall: {p.evaluate(AT, 1)}")
    drag(p, at(*p.evaluate(AT, 1)[:2]), at(12, 12.8))
    t.same(p.evaluate(CODES), [], f"and to the bottom wall: {p.evaluate(AT, 1)}")
    # a bench by a crooked wall goes along it
    lean(p, at)
    p.keyboard.press("Escape")
    x, y, _ = p.evaluate(AT, 0)
    l = p.evaluate(RIGHT)
    mid = [(l["a"][k] + l["b"][k]) / 2 for k in (0, 1)]
    drag(p, at(x, y), at(mid[0] - .7, mid[1]))
    now, deg = p.evaluate(AT, 0), p.evaluate("()=>wallDegrees((" + RIGHT + ")())")
    t.ok(abs((now[2] - deg + 90) % 180 - 90) < 0.2, f"along it, not end-on: {now[2]} beside {deg}")
    t.same(p.evaluate("()=>standingBy((" + RIGHT + ")()).length"), 1, "and touching it")
    t.same(p.evaluate(CODES), [], "worked at from the room")
    t.same(p.errors, [], "no errors")


@check
def round6_bays_by_their_floor_and_together(t):
    p = t.page(width=1440, height=850)
    p.evaluate("()=>{closeModals();const s=blankState();s.grid=makeRectArea(24,12,.5,0,false);showState(s,true);fitZoom();}")
    p.evaluate(MAKE)
    p.evaluate("""()=>{const sq=(x0)=>{const z=[];for(let y=4;y<12;y++)for(let x=x0;x<x0+8;x++)z.push([x,y]);return z;};
      mk('bench',4,4,0);mk('bench',9,4,0);refreshAll();addBay(sq(4),'Bay 1');addBay(sq(14),'Bay 2');}""")
    p.keyboard.press("Escape")
    settle(p, 400)
    at = screen(p)
    box = "()=>state.zones.map(z=>{const b=bayBoxOf({kind:'zone',id:z.id});return [b.x,b.y]})"
    p.mouse.click(*at(5, 5.4))
    settle(p)
    t.ok(p.evaluate("bay.id===state.zones[0].id"), "a click on its floor chooses a bay")
    t.ok(p.evaluate("document.activeElement.tagName") != "INPUT", "without the keys going into its name")
    p.keyboard.press("Escape")
    settle(p)
    drag(p, at(1, 7), at(11.6, 1.4))
    t.same(p.evaluate("selection.size"), 2, "a box round both chooses what is in them")
    t.ok("2 bays" in p.inner_text("#selTools"), "and says the bays come too: " + p.inner_text("#selTools"))
    was, things = p.evaluate(box), [p.evaluate(AT, k) for k in (0, 1)]
    drag(p, at(4, 4), at(8, 5))
    t.same(p.evaluate(box), [[x + 8, y + 2] for x, y in was], "both bays went 4 m across and 1 m down")
    t.same([p.evaluate(AT, k) for k in (0, 1)], [[x + 4, y + 1, a] for x, y, a in things], "with the things in them")
    p.evaluate("undo()")
    t.same([p.evaluate(box), p.evaluate(AT, 0)], [was, things[0]], "one Undo for all of it")
    p.mouse.click(*at(20, 9))
    settle(p)
    p.mouse.click(*at(4, 4))
    settle(p)
    drag(p, at(4, 4), at(5, 4))
    t.same(p.evaluate(box), was, "one thing by itself leaves the bay where it is")
    t.same(p.errors, [], "no errors")


@check
def round6_walking_shows_off_the_wall(t):
    p = floor(t, 20, 14)
    p.evaluate("()=>{mk('bench',4,4,0);mk('shelf',12,8,0);state.jobs=[{id:'j1',name:'Fetch',color:'#e11d48',freq:10,loop:false,visible:true,steps:state.instances.map(i=>i.typeId)}];refreshAll();evalNow();}")
    t.same(p.evaluate(CODES), ["wall-side"], "the shelves stand away from any wall, and that is still said")
    got = p.evaluate("()=>[ui.lastEval.isDraft||false,measurable(ui.lastEval),+(ui.lastEval.jobs[0].total*state.grid.cellSize).toFixed(1),ui.lastEval.paths.length]")
    t.ok(got[0] is False and got[1] and got[2] > 40 and got[3] == 1, f"the walk is measured and drawn: {got}")
    p.evaluate("()=>{putAtAngle(state.instances[1],4.2,4.1,0);refreshAll();evalNow();}")
    t.ok(p.evaluate("ui.lastEval.isDraft"), "but not when one thing stands in another")
    t.same(p.errors, [], "no errors")


@check
def round6_the_bar_and_the_strip(t):
    p, at = crooked(t, "mk('bench',10,8,354);", width=1280)
    t.ok(p.is_visible("#strip [data-tool3=guide]"), "a guide line is on the strip")
    p.click("#strip [data-tool3=guide]")
    settle(p)
    t.same(p.evaluate("[...document.querySelectorAll('#strip .tool.on')].map(b=>b.dataset.tool3||'room')"), ["guide"], "and shown as in use")
    p.keyboard.press("Escape")
    p.click("#strip [data-tool3=choose]")
    p.mouse.click(*at(21.75, 8))
    settle(p, 350)
    t.ok(p.evaluate("!!ui.wall"), "a wall is chosen")
    p.mouse.click(*at(10, 8))
    settle(p, 350)
    t.ok(p.evaluate("!ui.wall && selection.size===1"), "until a thing is")
    words = p.inner_text("#selTools")
    t.ok("\u22126°" in words and "354" not in words, "its angle in plain figures: " + words)
    fits = p.evaluate("()=>{const b=document.querySelector('#selTools [data-a=deselect]').getBoundingClientRect(),q=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);return !!q&&!!q.closest('[data-a=deselect]')}")
    t.ok(fits, "Deselect is not behind anything at 1280 wide")
    p.keyboard.press("Escape")
    if not p.evaluate("document.body.classList.contains('ns-list')"):
        p.click("#strip [data-tool3=things]")
    settle(p, 350)
    p.focus("#shelfFind")
    p.keyboard.press("Escape")
    settle(p)
    t.ok(p.evaluate("document.body.classList.contains('ns-list')"), "Escape leaves the list of things open")
    t.same(p.errors, [], "no errors")


@check
def round6_a_site_can_be_saved(t):
    p = t.page(width=1366, height=768)
    p.evaluate("async()=>{closeModals();await loadExampleSite();closeModals();goLayout();fitZoom();}")
    settle(p, 600)
    shed = "()=>{const a=siteState().traffic.areas.find(a=>a.name==='Store shed');return a&&[a.x,a.y]}"
    was = p.evaluate(shed)
    n = p.evaluate("state.snapshots.length")
    p.evaluate("()=>{state.instances.forEach(i=>{i.placed=false;});refreshAll();}")
    p.evaluate("()=>{void saveSnapshot();}")
    settle(p, 300)
    if p.evaluate("dlgOpen()"):
        t.ok("not what is inside" in p.inner_text("dialog[open], .modal.show, #dlg"), "what is left out is said")
        p.evaluate("()=>dlgDone(true)")
    settle(p, 400)
    t.same(p.evaluate("state.snapshots.length"), n + 1, "a site with nothing loose on it is saved")
    # a building named from Traffic
    p.evaluate("()=>{goTraffic(2);setTool('select');const a=siteState().traffic.areas.find(a=>a.name==='Store shed');ui.traffic.sel={kind:'area',id:a.id};refreshAll();updateSelTools();}")
    settle(p, 400)
    p.evaluate("()=>{void nameBuilding(siteState().traffic.areas.find(a=>a.name==='Store shed'));}")
    settle(p, 300)
    p.evaluate("()=>{const i=document.querySelector('#dlgInput');i.value='Cold store';dlgDone(true);}")
    settle(p, 300)
    t.ok(p.evaluate("siteState().traffic.areas.some(a=>a.name==='Cold store')"), "and named")
    t.same(p.errors, [], "no errors")


@check
def round7_walking_is_rough_not_gone(t):
    p = floor(t, 20, 14)
    p.evaluate("()=>{mk('bench',4,4,0);mk('shelf',12,8,0);mk('bench',6,10,0);state.jobs=[0,1].map(k=>({id:'j'+k,name:'Job '+k,color:'#e11d48',freq:10,loop:false,visible:true,steps:[state.instances[k].typeId,state.instances[k+1].typeId]}));putAtAngle(state.instances[1],4.4,4.6,0);refreshAll();evalNow();}")
    got = p.evaluate("()=>[!!ui.lastEval.isDraft,measurable(ui.lastEval),ui.lastEval.jobs.every(j=>j.total>=0),ui.lastEval.paths.length,$('#stats').innerText.includes('Rough')]")
    t.same(got, [True, False, True, 2, True], "one thing in another: the walks still show, said to be rough, and are not compared with")
    drawn = p.evaluate("()=>{let drawn=0;const f=drawPaths;drawPaths=(...a)=>{drawn+=a[0].length;return f(...a);};composeExport({...exportOpts(),paths:true});drawPaths=f;return drawn;}")   # in one go, or a redraw of the screen is counted too
    t.same(drawn, 0, "and are left off the sheet")
    p.evaluate("()=>{state.jobs=[];refreshAll();evalNow();$('#scorePop').classList.remove('hidden');}")
    p.click("#stats [data-addjob]")
    settle(p)
    t.same(p.evaluate("state.jobs.length"), 1, "no jobs yet: one can be added from the figures")
    t.same(p.errors, [], "no errors")


@check
def round7_routes_say_where(t):
    p = floor(t, 40, 20)
    says = "()=>trafficIssues().filter(i=>/^(off|wall):/.test(i.key)).map(i=>i.text)"
    p.evaluate("""()=>{const g=state.grid;window.R=(pts,width=3)=>{state.traffic=fullTraffic({...state.traffic,routes:[{id:'r',name:'Truck',vehicle:'other',width,twoWay:false,pts:pts.map(q=>q.map(v=>v/g.cellSize))}]});refreshAll();};
      window.X0=g.cells.indexOf(1)%g.cols*g.cellSize;}""")
    p.evaluate("()=>{const g=state.grid,y=Math.floor(10/g.cellSize);for(let x=0;x<g.cols;x++)if(Math.abs(x*g.cellSize-20)<.01)for(let k=0;k<g.rows;k++)if(g.cells[k*g.cols+x]===1)g.cells[k*g.cols+x]=2;R([[X0+3,10],[X0+30,10]]);}")
    t.ok(p.evaluate(says) and "m from its start." in p.evaluate(says)[0], f"where along it: {p.evaluate(says)}")
    p.evaluate("()=>{const g=state.grid;g.cells.forEach((v,k)=>{if(v===2)g.cells[k]=1;});R([[X0-1.5,10],[X0+20,10]]);}")
    off = p.evaluate(says)
    p.evaluate("()=>{const g=state.grid;trafficEdit().signs.push({id:'g',type:'gatein',x:(X0+1)/g.cellSize,y:10/g.cellSize});refreshAll();}")
    t.same([len(off), p.evaluate(says)], [1, []], f"off the floor at its start is said, but not where the way in is marked: {off}")
    t.same(p.errors, [], "no errors")
