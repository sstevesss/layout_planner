"""Making things bigger and smaller by hand: pulling an edge or corner, or typing a size.

    python tests/check.py resizing
"""
from dragging import AT, floor

CHECKS = []
BOX = "(i=>{const r=getRots(typeOf(i))[i.r];return [i.x,i.y,r.w,r.h]})(state.instances[0])"


def check(fn):
    CHECKS.append(fn)
    return fn


def pick(p, k=0):
    p.evaluate("k=>{ui.selected=state.instances[k].id;selection=new Set([ui.selected]);updateSelTools();render();}", k)


def pull(p, hx, hy, by, drop=True):
    """Take hold of a handle (left, middle or right; top, middle or bottom) and move it by so many squares."""
    p.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")   # what is under the floor may have changed height: it settles a frame later
    h = p.evaluate("([hx,hy])=>{const h=handlesOf(instById(ui.selected)).find(h=>h.hx===hx&&h.hy===hy);return h&&[h.x/ui.px,h.y/ui.px]}", [hx, hy])
    a, b = p.evaluate(AT, h), p.evaluate(AT, [h[0] + by[0], h[1] + by[1]])
    p.mouse.move(*a)
    p.mouse.down()
    p.mouse.move(*b, steps=5)
    if drop:
        p.mouse.up()


@check
def resizing_by_edges_and_corners(t):
    p = floor(t)
    p.evaluate("()=>{ui.px=20;sizeCanvas();}")
    p.mouse.click(*p.evaluate(AT, [12, 11]))
    for hx, hy, by, box in ((1, 1, (2, 1), [10, 10, 6, 3]), (1, 0, (3, 2), [10, 10, 9, 3]), (0, -1, (1, -2), [10, 8, 9, 5]), (-1, -1, (2, 1), [12, 9, 7, 4]), (-1, 1, (-1.2, .8), [11, 9, 8, 5]), (1, 0, (-30, 0), [11, 9, 1, 5])):
        pull(p, hx, hy, by)
        t.same(p.evaluate(BOX), box, f"pulled {hx, hy} by {by}: the other side stays where it is")
    p.keyboard.press("Control+z")
    t.same(p.evaluate(BOX), [11, 9, 8, 5], "one undo for each pull")
    t.same(p.evaluate("[ui.selected===state.instances[0].id,selection.size]"), [True, 1], "which leaves it selected")
    t.same(p.evaluate("state.instances.map(i=>typeOf(i).qty)"), [1, 1], "only the one that was pulled")
    t.same(p.evaluate("(r=>[r.w,r.h])(getRots(typeOf(state.instances[1]))[0])"), [4, 2], "the other bench is as it was")
    t.ok("4 × 2.5 m" in p.inner_text("#selTools"), "its size is in the bar")
    t.same(p.evaluate("state.types.length"), 2, "and it does not leave a trail of kinds behind")
    pull(p, 1, 1, (2, 2), drop=False)
    t.same(p.evaluate("[ui.resize.box.w,itemsFor(null,true).length]"), [10, 1], "the new shape is drawn as it is pulled")
    inked = p.evaluate("""()=>{const b=ui.resize.box,dpr=devicePixelRatio||1,at=(x,y)=>{const d=cv.getContext('2d').getImageData(x*ui.px*dpr,y*ui.px*dpr,1,1).data;return d[2]-d[0]>40};
      return [at(b.x+.6,b.y+.6),at(b.x+b.w-.6,b.y+b.h-.6),at(b.x+b.w+1.5,b.y+b.h+1.5)]}""")
    t.same(inked, [True, True, False], "on the squares it will take, no more")
    p.keyboard.press("Escape")
    p.mouse.up()
    t.same(p.evaluate(BOX), [11, 9, 8, 5], "Esc leaves it as it was")
    p.mouse.move(*p.evaluate(AT, [13, 11]))
    p.mouse.down()
    p.mouse.move(*p.evaluate(AT, [15, 11]), steps=4)
    p.mouse.up()
    t.same(p.evaluate(BOX), [13, 9, 8, 5], "taken by the middle it still moves")
    t.same(p.errors, [], "no errors")


@check
def resizing_turned_and_with_space(t):
    """Working space, wall side and turn are kept."""
    p = floor(t)
    p.evaluate("()=>{const a=state.types[0];Object.assign(a,{access:[[0,-1],[1,-1],[2,-1],[3,-1]],wall:[[0,2],[1,2],[2,2],[3,2]],rev:9});state.instances[0].r=1;refreshAll();}")
    pick(p)
    t.same(p.evaluate(BOX), [10, 10, 2, 4], "standing on end")
    pull(p, 1, 1, (0, 2))
    t.same(p.evaluate(BOX), [10, 10, 2, 6], "pulled longer")
    t.same(p.evaluate("(t=>[t.access.length,t.wall.length,t.access.every(c=>c[1]===-1),t.wall.every(c=>c[1]===2),t.size.w,t.size.d])(typeOf(state.instances[0]))"), [6, 6, True, True, 3, 1], "space and wall side run the whole new length, no deeper")
    p.evaluate("()=>{const a=typeOf(state.instances[1]);Object.assign(a,{cells:[[0,0],[1,0],[2,0],[3,0],[0,1],[1,1]],rev:20});refreshAll();}")
    pick(p, 1)
    pull(p, 1, 1, (4, 2))
    t.same(p.evaluate("typeOf(state.instances[1]).cells.length"), 24, "an L shape stays an L, twice the size")
    saved = p.evaluate("JSON.stringify(serializeProject().instances.map(i=>[i.x,i.y,i.r]))")
    p.evaluate("()=>showState(deserialize(JSON.parse(JSON.stringify(serializeProject()))),true)")
    t.same(p.evaluate("JSON.stringify(state.instances.map(i=>[i.x,i.y,i.r]))"), saved, "saved and opened again")
    t.same(p.evaluate(BOX), [10, 10, 2, 6], "with its size")
    t.same(p.errors, [], "no errors")


@check
def resizing_by_typing(t):
    p = floor(t)
    p.mouse.click(*p.evaluate(AT, [12, 11]))
    p.click("#selTools [data-a=size]")
    t.same(p.evaluate("[document.activeElement.id,$('#szA').value,$('#szB').value]"), ["szA", "2", "1"], "ready to type over")
    p.keyboard.type("2.3")
    t.same(p.inner_text("#szTakes"), "Takes 2.5 × 1 m on the 0.5 m grid", "says what the grid takes")
    p.keyboard.press("Enter")
    t.same(p.evaluate(BOX), [10, 10, 5, 2], "Enter sets it")
    t.ok("2.3 × 1 m" in p.inner_text("#selTools"), "the exact size is kept")
    pull(p, 0, 1, (0, 1)) if p.evaluate("handlesOf(instById(ui.selected)).some(h=>!h.hx&&h.hy===1)") else pull(p, 1, 1, (0, 1))
    t.same(p.evaluate("typeOf(state.instances[0]).size"), {"w": 2.3, "d": 1.5}, "also when the other side is pulled")
    p.evaluate("()=>{Object.assign(state.instances[0],{typeId:state.instances[1].typeId});state.types=state.types.filter(t=>(t.qty=state.instances.filter(i=>i.typeId===t.id).length));refreshAll();}")
    pick(p)
    p.click("#selTools [data-a=size]")
    p.fill("#szA", "3")
    p.check("#szAll")
    p.click("#szSave")
    t.same(p.evaluate("state.instances.map(i=>getRots(typeOf(i))[i.r].w)"), [6, 6], "all of them when asked")
    # two made the same size are one kind again
    p.evaluate("()=>{const i=state.instances;setItemSize(i[0],8,2,i[0].x,i[0].y);refreshAll();}")
    n = p.evaluate("state.types.length")
    p.evaluate("()=>{add('table',2,1,3,'tb');const i=state.instances.filter(i=>i.typeId==='tb');i.forEach((q,k)=>Object.assign(q,{x:10,y:20+k*4,r:0,placed:true}));setItemSize(i[0],8,2,10,20);setItemSize(i[1],8,2,10,24);refreshAll();}")
    t.same(p.evaluate("state.types.length"), n + 2, "two pulled to the same size are one new kind, not two")
    t.same(p.evaluate("state.types.every(t=>t.qty===state.instances.filter(i=>i.typeId===t.id).length)"), True, "and the counts are right")
    t.same(p.errors, [], "no errors")


@check
def resizing_doors_and_edges(t):
    p = floor(t)
    p.evaluate("()=>{const t=libType(LIBRARY.find(l=>l.key==='roller'||l.name==='Roller door'),4,.5,1,'Way in');state.types.push(t);syncInstances(t);refreshAll();placeInWall(t.id);}")
    wall = p.evaluate("(()=>{for(let y=0;y<state.grid.rows;y++)if(state.grid.cells[y*state.grid.cols+20]===2)return y})()")
    p.mouse.click(*p.evaluate(AT, [20, wall + .5]))
    p.evaluate("()=>{const i=state.instances[2];ui.selected=i.id;selection=new Set([i.id]);updateSelTools();render();}")
    x, y = p.evaluate("(i=>[i.x,i.y])(state.instances[2])")
    t.same(p.evaluate("handlesOf(state.instances[2]).map(h=>[h.hx,h.hy])"), [[1, 0], [-1, 0]], "a door is only pulled along its wall")
    pull(p, 1, 0, (2, 3))
    t.same(p.evaluate("(i=>{const r=getRots(typeOf(i))[i.r];return [i.x,i.y,r.w,r.h,errorsOf(checkLayout()).some(e=>e.ids.includes(i.id))]})(state.instances[2])"), [x, y, 10, 1, False], "wider, still in the wall")
    pick(p)
    pull(p, 1, 1, (200, 200))
    b = p.evaluate(BOX)
    t.same([b[0] + b[2], b[1] + b[3]], p.evaluate("[state.grid.cols,state.grid.rows]"), "never off the drawing")
    p.keyboard.press("Control+z")
    p.evaluate("()=>{state.settings.strictDrops=true;}")
    was = p.evaluate("JSON.stringify([state.instances,state.types.length])")
    pick(p)
    pull(p, -1, -1, (-20, 0))
    t.same(p.evaluate("JSON.stringify([state.instances,state.types.length])"), was, "with only drops that fit allowed, a size that does not fit is not taken")
    t.same(p.errors, [], "no errors")


@check
def resizing_small_things_by_typing_or_zooming(t):
    p = floor(t)
    p.evaluate("()=>{add('ext',.5,.5,1,'ex');Object.assign(state.instances[2],{x:20,y:5,r:0,placed:true});ui.px=12;sizeCanvas();refreshAll();}")
    pick(p, 2)
    t.same(p.evaluate("handlesOf(instById(ui.selected)).length"), 0, "no squares on a thing a few pixels across")
    p.click("#selTools [data-a=size]")
    p.fill("#szA", "1.5")
    p.click("#szSave")
    t.same(p.evaluate("(r=>[r.w,r.h])(getRots(typeOf(state.instances[2]))[0])"), [3, 1], "its size can still be typed")
    p.evaluate("()=>{setItemSize(state.instances[2],1,1,20,5);ui.px=40;sizeCanvas();refreshAll();}")
    t.ok(p.evaluate("handlesOf(instById(ui.selected)).length") >= 4, "and they come back on zooming in")
    t.same(p.errors, [], "no errors")
