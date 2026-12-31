"""Sets of things and whole bays kept as favourites, and dragged out again in any project."""
from angles import MAKE, floor
from tryout4 import settle

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


SET = """()=>{mk('bench',4,4,0);mk('shelf',6.2,6.1,30);state.instances[0].label='Weld bench';
  const g=state.grid,cs=g.cellSize,sq=(x,y)=>[Math.round(x/cs),Math.round(y/cs)];
  state.zones.push({id:'z1',name:'Bay 1',color:'#0ea5e9'});const [a,b]=sq(2,2),[c,d]=sq(9,8);layBay('z1',tidyBox({x:a,y:b,w:c-a,h:d-b}));markBase();renderZones();refreshAll();}"""
SHAPE = """ids=>{const its=ids.map(instById),cs=state.grid.cellSize,[a,b]=middleOf(its[0]);return its.map(i=>[...middleOf(i).map((v,k)=>+(v-[a,b][k]).toFixed(3)),angleOf(i),i.label||'',typeOf(i).name.replace(/ \\d+$/,'')])}"""


def screen(p):
    x, y, m = p.evaluate("()=>{const r=cv.getBoundingClientRect();return [r.left,r.top,ui.px/state.grid.cellSize]}")
    return lambda a, b: (x + a * m, y + b * m)


def save(p, name):
    p.wait_for_selector("#dlgInput", state="visible")
    p.fill("#dlgInput", name)
    p.keyboard.press("Enter")
    settle(p)


def drag_out(p, name, x, y, turns=0):
    b = p.locator("#favList .shelfitem", has_text=name).bounding_box()
    p.mouse.move(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2)
    p.mouse.down()
    to = screen(p)(x, y)
    p.mouse.move(to[0] - 30, to[1] - 20, steps=4)
    p.mouse.move(*to, steps=2)
    for _ in range(turns):
        p.keyboard.press("r")
    p.mouse.move(to[0] + 1, to[1])
    p.mouse.up()
    settle(p)


@check
def favourites_a_bay_and_its_things(t):
    p = floor(t, 30, 16)
    p.evaluate(SET)
    p.evaluate("openBayCard('z1',false,false)")
    p.click('#bayCard [data-b="fav"]')
    t.ok("2 things and a bay" in p.inner_text("#dlgMsg"), "it says what is saved: " + p.inner_text("#dlgMsg"))
    save(p, "Service bay")
    t.ok(p.locator("#favList .shelfitem", has_text="Service bay").is_visible(), "first in the list of things")
    was = p.evaluate(SHAPE, p.evaluate("state.instances.map(i=>i.id)"))
    undo, box = p.evaluate("[undoStack.length,bayShape('z1')]")
    drag_out(p, "Service bay", 20, 8)
    got = p.evaluate("()=>({n:state.instances.filter(i=>i.placed).length,z:state.zones.map(z=>z.name),undo:undoStack.length,ids:state.instances.slice(2).map(i=>i.id),box:bayShape(state.zones.at(-1).id),kinds:state.types.length,qty:state.types.map(t=>t.qty),wrong:errorsOf(checkLayout()).filter(i=>i.code!=='wall-side').map(i=>i.code)})")
    t.same([got["n"], got["z"], got["undo"] - undo], [4, ["Bay 1", "Bay 2"], 1], "two more things, a second bay, one step")
    t.same(p.evaluate(SHAPE, got["ids"]), was, "the same spacing, angles and names")
    t.same([got["box"]["w"], got["box"]["h"]], [box["w"], box["h"]], "the bay is the same size")
    t.same([got["kinds"], got["qty"], got["wrong"]], [2, [2, 2], []], "they join their kinds, and nothing is wrong there")
    p.evaluate("()=>{const i=state.instances[2];pushUndo();putPlace(i,shiftedBy(i,2,0));refreshAll();undo();undo();}")
    t.same(p.evaluate("[state.instances.filter(i=>i.placed).length,state.zones.length,state.types.map(t=>t.qty)]"), [2, 1, [1, 1]], "one Undo takes all of it away")
    p.evaluate("()=>{for(const i of state.instances)i.placed=false;state.zones=[];state.grid.zones.fill(0);refreshAll();}")
    drag_out(p, "Service bay", 15, 8, turns=1)
    q = p.evaluate("bayShape(state.zones[0].id)")
    t.same([q["w"], q["h"]], [box["h"], box["w"]], "R turns all of it a quarter")
    new = p.evaluate("state.instances.slice(-2).map(i=>i.id)")
    turned = [[round(-y, 3) + 0, round(x, 3) + 0, (a + 90) % 360] for x, y, a, *_ in was]
    t.ok(all(abs(u - v) < 2e-3 for A, B in zip([r[:3] for r in p.evaluate(SHAPE, new)], turned) for u, v in zip(A, B)), f"and the things go round with it: {p.evaluate(SHAPE, new)} {turned}")
    t.same(p.errors, [], "no errors")


@check
def favourites_go_to_other_projects_and_files(t):
    p = floor(t, 30, 16)
    p.evaluate(SET)
    p.evaluate("()=>{selection=new Set(state.instances.map(i=>i.id));ui.selected=state.instances[1].id;updateSelTools();render();}")
    p.click('#selTools [data-a="favourite"]')
    save(p, "Weld corner")
    was = p.evaluate(SHAPE, p.evaluate("state.instances.map(i=>i.id)"))
    p.evaluate("localStorage.setItem('fav-was',localStorage.getItem(FAVS_KEY))")
    # another project, with finer squares
    p.evaluate("()=>{const s=blankState();s.grid=makeRectArea(20,12,0.25,2,true);showState(s,true);setMode('arrange');}")
    settle(p)
    drag_out(p, "Weld corner", 10, 6)
    t.same(p.evaluate(SHAPE, p.evaluate("state.instances.map(i=>i.id)")), was, "the same set on a floor with smaller squares")
    p.reload()
    p.wait_for_function("state&&favs.length===1")
    t.ok(True, "still there after a reload")
    # let go outside the floor, or Esc: as if it was never picked up
    p.evaluate("()=>{takeFromShelf('fav:'+favs[0].id);stopPlacing();}")
    t.same(p.evaluate("[state.instances.length,state.types.map(t=>t.qty)]"), [2, [1, 1]], "Esc puts it back on the list")
    # by keyboard
    p.locator("#favList .shelfitem").focus()
    p.keyboard.press("Enter")
    settle(p)
    t.same(p.evaluate("[state.instances.filter(i=>i.placed).length,errorsOf(checkLayout()).filter(i=>i.code!=='wall-side').length]"), [4, 0], "Enter puts it in a free spot")
    # renamed, taken off, and back from a file
    p.click("#favList [data-fav]")
    save(p, "Welding")
    t.same(p.evaluate("favs.map(f=>f.name)"), ["Welding"], "renamed")
    with p.expect_download() as d:
        p.click("#favFile")
    path = d.value.path()
    p.click("#favList [data-fav]")
    p.click("#dlgOther")
    settle(p)
    t.same(p.evaluate("[favs.length,state.instances.filter(i=>i.placed).length]"), [0, 4], "off the list, and what was put down stays")
    p.set_input_files("#fileInput", path)
    p.wait_for_function("favs.length===1")
    t.same(p.evaluate("[favs[0].name,favs[0].things.length,state.instances.length]"), ["Welding", 2, 4], "a file brings them to another computer, and leaves the project alone")
    p.set_input_files("#fileInput", path)
    settle(p)
    t.same(p.evaluate("favs.length"), 1, "the same file twice adds nothing")
    # one that this version can't read is kept
    p.evaluate("()=>{const o=JSON.parse(localStorage.getItem(FAVS_KEY));o.list.push({id:'odd',name:'<img src=x onerror=alert(1)>',future:1});localStorage.setItem(FAVS_KEY,JSON.stringify(o));readFavs();changeFavs(l=>l);}")
    t.same(p.evaluate("[favs.length,JSON.parse(localStorage.getItem(FAVS_KEY)).list.length]"), [1, 2], "one that can't be read is left out but not lost")
    t.same(p.errors, [], "no errors")


@check
def favourites_where_there_is_no_room(t):
    p = floor(t, 12, 9)
    p.evaluate(SET)
    p.evaluate("()=>{const f=favOf('Bay set',state.instances.slice(),['z1']);changeFavs(l=>[...l,f]);}")
    drag_out(p, "Bay set", 6, 5)
    t.same(p.evaluate("state.instances.filter(i=>i.placed).length"), 4, "it still goes down")
    t.ok("only the free floor" in p.inner_text("#toast") or "left out" in p.inner_text("#toast"), "and says what became of the bay: " + p.inner_text("#toast"))
    t.same(p.errors, [], "no errors")
