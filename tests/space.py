"""Space to keep clear (long boards, doors, lifting), the exclusion zone buttons, and "where does it go?"."""
import json

from results import INLINE, LOAD, MAPS, search
from using import SAVED, STEP, settle, undo

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


CODES = ("room", "room-wall", "room-outside")
# what the check list says about space to keep clear, for the floor as it is or for a set of positions
SAID = """map=>checkLayout(map).filter(i=>i.code==='room'||i.code.startsWith('room-')).map(i=>i.text)"""
# The saw's strips worked out here from where its body is and which way it is turned, not from the app's own cells:
# the front is below the unturned body, and each quarter turn takes it below -> left -> above -> right.
STRIPS = """([map,name,front,back])=>{const g=state.grid,cs=g.cellSize,out=[];
  const at=i=>map?map[i.id]:i.placed&&i;
  const body=i=>{const p=at(i);return getRots(typeById(i.typeId))[p.r].cells.map(([x,y])=>[p.x+x,p.y+y]);};
  const saw=state.instances.find(i=>typeById(i.typeId).name===name);if(!at(saw))return ['not placed'];
  const b=body(saw),xs=b.map(c=>c[0]),ys=b.map(c=>c[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const DIR=[[0,1],[-1,0],[0,-1],[1,0]],r=at(saw).r;
  for(const [m,turn] of [[front,0],[back,2]]){const [dx,dy]=DIR[(r+turn)%4],n=Math.ceil(m/cs-1e-9);
    for(const [x,y] of b)for(let d=1;d<=n;d++){const a=x+dx*d,c=y+dy*d;if(a>=x0&&a<=x1&&c>=y0&&c<=y1)continue;
      const v=a>=0&&c>=0&&a<g.cols&&c<g.rows?g.cells[c*g.cols+a]:0;
      if(v!==1&&v!==3&&v!==4)out.push('not floor '+a+','+c);
      for(const o of state.instances)if(o!==saw&&at(o)&&typeById(o.typeId).placement!=='wall'&&body(o).some(([p,q])=>p===a&&q===c))out.push(typeById(o.typeId).name+' in it');}}
  return out;}"""


def floor(p, length, width, cs="0.5"):
    """A walled floor made in the New floor window."""
    p.evaluate("n=>openSide(n)", 1)
    p.click("#btnNewArea2")
    p.fill("#naL", str(length))
    p.fill("#naW", str(width))
    p.select_option("#naCS", cs)
    p.fill("#naM", "1")
    p.click("#naCreate")
    settle(p)
    p.evaluate("n=>openSide(n)", 2)


def box(p, name, w, d, qty=1, front=None, back=None, left=None, right=None, wall=False, near=None, within=None, used="front", add=True):
    """Fill in the Simple box as a person would."""
    p.click("#simple")
    p.fill("#qname", name)
    p.fill("#qw", str(w))
    p.fill("#qd", str(d))
    p.fill("#qqty", str(qty))
    p.select_option("#qside", used)
    if wall:
        p.select_option("#qwhere", "wall")
    if near:
        p.select_option("#qnear", label=near)
        if within is not None:
            p.fill("#qndist", str(within))
    sides = {"front": front, "back": back, "left": left, "right": right}
    if any(v is not None for v in sides.values()):
        p.click("#qRoom summary")
        for side, v in sides.items():
            if v is not None:
                p.fill(f"#q-room-{side}", str(v))
    if add:
        p.click("#qadd")
        settle(p)


def one(p, name):
    return p.evaluate("""n=>{const t=state.types.find(t=>t.name===n),i=state.instances.find(i=>i.typeId===t.id);
      return {id:i.id,type:t.id,x:i.x,y:i.y,r:i.r,placed:i.placed,clear:t.clear||null};}""", name)


def put(p, name, x, y, r=None):
    p.evaluate("""([n,x,y,r])=>{const t=state.types.find(t=>t.name===n),i=state.instances.find(i=>i.typeId===t.id);
      Object.assign(i,{x,y,placed:true});if(r!==null)i.r=r;refreshAll();}""", [name, x, y, r])
    settle(p, 100)


@check
def space_newcomers_saw(t):
    """A table saw needing 2.4 m in front and behind for long boards, in a 6 x 4 m room."""
    p = t.page()
    floor(p, 6, 4)
    box(p, "Table saw", 1.2, 0.8, front=2.4, back=2.4, add=False)
    said = p.inner_text("#q-room-says")
    t.ok("Keeps 2.4 m clear in front and behind." in said and "Takes 2.5 m" in said, f"the sentence under the fields: {said!r}")
    p.click("#qadd")
    settle(p)
    saw = one(p, "Table saw")
    t.same(saw["clear"], {"front": 2.4, "back": 2.4}, "kept in metres")
    t.ok(saw["placed"] and saw["r"] % 2 == 1, f"it is placed, turned so the boards run along the 6 m: {saw}")
    t.same(p.evaluate(SAID, None), [], "nothing to fix")
    t.same(p.evaluate(STRIPS, [None, "Table saw", 2.4, 2.4]), [], "the strips really are clear floor")
    t.ok("keep clear: 2.4 m in front and behind" in p.inner_text("#bank"), "the card says so")
    # it turns with the object
    shapes = p.evaluate("""()=>getRots(state.types[0]).map(r=>{const xs=r.room.map(c=>c[0]),ys=r.room.map(c=>c[1]);
      return [Math.max(...xs)-Math.min(...xs)+1,Math.max(...ys)-Math.min(...ys)+1,r.room.length];})""")
    t.same(shapes, [[3, 12, 30], [12, 3, 30]] * 2, "5 squares each side, as wide as the saw, turning with it")
    # turned the wrong way it cannot fit, and both kinds of fault are named
    put(p, "Table saw", saw["x"], saw["y"], 0)
    t.ok("Table saw's space to keep clear runs into a wall." in p.evaluate(SAID, None), "into a wall")
    put(p, "Table saw", 4, 0, 0)
    t.ok("Table saw's space to keep clear runs outside the room." in p.evaluate(SAID, None), "off the drawing")
    t.ok(p.evaluate("errorsOf(checkLayout()).some(i=>i.code==='room-outside')"), "it counts as something to fix, not a warning")
    p.click("#warnBtn")
    t.ok("runs outside the room" in p.inner_text("#reviewList"), "and the check list shows it")


@check
def space_allows_overlap_but_not_bodies(t):
    p = t.page()
    floor(p, 10, 8)
    box(p, "Saw", 1, 1, front=2, used="front")
    box(p, "Bench", 2, 1, front=1.5)
    box(p, "Crate", 0.5, 0.5, used="any")
    put(p, "Saw", 4, 4, 0)      # body 4-5 x 4-5, keeps y 6-9 clear
    put(p, "Bench", 12, 4, 0)
    put(p, "Crate", 18, 14)
    t.same(p.evaluate("errorsOf(checkLayout()).map(i=>i.text)"), [], "apart, all is well")
    # the other's clear space, its operator space, a walkway and keep-clear paint may all overlap
    p.evaluate("""()=>{const g=state.grid;g.cells[7*g.cols+4]=3;g.cells[7*g.cols+5]=4;refreshAll();}""")
    put(p, "Bench", 4, 10, 2)    # turned round: its front (3 squares) is y 7-9, over the saw's
    t.same(p.evaluate("errorsOf(checkLayout()).map(i=>i.text)"), [], "clear space over clear space, a walkway and keep-clear is allowed")
    t.same(p.evaluate("id=>placeReason(id,4,10,2)", one(p, "Bench")["id"]), "", "and the drop is allowed")
    put(p, "Crate", 5, 9)
    said = p.evaluate(SAID, None)
    t.ok("Crate is in the space Saw needs kept clear." in said and "Crate is in the space Bench needs kept clear." in said, f"a body in it is not: {said}")
    put(p, "Crate", 18, 14)
    t.same(p.evaluate("id=>placeReason(id,5,8,0)", one(p, "Crate")["id"]), "room", "dropping there is refused when only drops that fit are allowed")
    # a door in the wall counts as floor, a window does not
    p.click("#btnLib")
    p.click('#libGrid [data-k=pedestrian]')
    p.click("#libAdd")
    door = p.evaluate("()=>{const t=state.types.find(t=>t.libraryKey==='pedestrian');return t.name;}")
    put(p, door, 4, 18, 2)
    put(p, "Saw", 4, 13, 0)      # keeps y 15-18: the last row is the wall, where the door is
    t.same(p.evaluate(SAID, None), [], "clear space may go through a doorway")
    p.evaluate("()=>{state.types.find(t=>t.libraryKey==='pedestrian').passage=false;refreshAll();}")
    t.same(p.evaluate(SAID, None), ["Saw's space to keep clear runs into a wall."], "but not through a window or shut door")


def searched(t, size, things, label):
    p = t.page()
    floor(p, *size)
    for args in things:
        box(p, *args[:3], **args[3])
    p.evaluate(INLINE)
    p.evaluate("n=>openSide(n)", 5)
    found = 0
    for seed in range(1, 11):
        search(p, seed)
        maps = p.evaluate(MAPS)
        found += bool(maps)
        for m in maps:
            t.same(p.evaluate(STRIPS, [m, "Table saw", 2.4, 2.4]), [], f"{label} seed {seed}: the saw's space")
            t.same(p.evaluate(SAID, m), [], f"{label} seed {seed}: every object's space")
        p.evaluate("exitPreview()")
    t.same(found, 10, f"{label}: searches that found a layout")


SAW = ("Table saw", 1.2, 0.8, {"front": 2.4, "back": 2.4})


@check
def space_searches_easy(t):
    searched(t, (10, 8), [SAW, ("Bench", 2, 1, {"left": 1}), ("Rack", 2, 0.5, {"wall": True}), ("Crate", 1, 1, {"used": "any"})], "easy room")


@check
def space_searches_tight(t):
    searched(t, (6, 4), [SAW, ("Bench", 2, 1, {}), ("Rack", 2, 0.5, {"wall": True}), ("Drill", 0.5, 0.5, {"left": 0.5}),
                         ("Crate", 1, 1, {"used": "any"})], "tight room")


@check
def space_pinned_and_walking(t):
    p = t.page()
    floor(p, 10, 8)
    box(p, "Table saw", 1.2, 0.8, front=2.4, back=2.4)
    box(p, "Bench", 2, 1)
    box(p, "Crate", 1, 1, used="any")
    put(p, "Table saw", 9, 7, 0)
    put(p, "Bench", 2, 7, 0)
    put(p, "Crate", 18, 7)
    p.evaluate("""()=>{const [a,b,c]=state.instances;state.jobs=[{id:'j',name:'Cut',color:'#e11d48',freq:5,loop:true,visible:true,
      steps:[b.typeId,c.typeId]}];refreshAll();}""")
    settle(p, 200)
    walk = "()=>{const e=core.evaluate(buildP());return [e.total,e.unreachable.length,e.invalid.length];}"
    with_space = p.evaluate(walk)
    path = p.evaluate("""()=>{const saw=state.instances[0],ro=getRots(typeById(saw.typeId))[saw.r],set=new Set(ro.room.map(([x,y])=>(saw.x+x)+','+(saw.y+y)));
      const on=(a,b)=>Array.from({length:101},(_,n)=>n/100).some(f=>set.has(Math.floor(a[0]+(b[0]-a[0])*f)+','+Math.floor(a[1]+(b[1]-a[1])*f)));
      return evalFor(null).paths.some(p=>p.legs.some(l=>l.some((q,i)=>i>0&&on(l[i-1],q))));}""")
    t.ok(path, "people walk through the space")
    p.evaluate("()=>{window.kept=state.types[0].clear;delete state.types[0].clear;}")
    t.same(p.evaluate(walk), with_space, "walking is the same with and without it")
    p.evaluate("()=>{state.types[0].clear=kept;refreshAll();}")
    # a pinned saw whose space is good stays put, and nothing is moved into it
    p.evaluate("()=>{state.instances[0].pinned=true;refreshAll();}")
    p.evaluate(INLINE)
    p.evaluate("n=>openSide(n)", 5)
    search(p, 3)
    saw = one(p, "Table saw")
    for m in p.evaluate(MAPS):
        t.same([m[saw["id"]][k] for k in "xyr"], [9, 7, 0], "the pinned saw stays")
        t.same(p.evaluate(SAID, m), [], "and is kept clear")
    p.evaluate("exitPreview()")
    # pinned where its space runs into a wall: said before searching, as for any pinned fault
    p.evaluate("()=>{ui.results=null;}")
    put(p, "Table saw", 9, 2, 0)
    p.click("#btnOptimise")
    settle(p)
    t.ok(p.is_visible("#reviewModal") and "runs into a wall" in p.inner_text("#reviewList"), "the list opens and says why")
    t.ok(p.evaluate("!ui.results"), "no options that keep the fault")


@check
def space_saved_copied_and_resized(t):
    p = t.page()
    floor(p, 8, 6)
    box(p, "Saw", 1.2, 0.8, qty=2, front=2.4, left=0.7)
    want = {"front": 2.4, "left": 0.7}
    saw = one(p, "Saw")
    t.same(saw["clear"], want, "set")
    text = p.evaluate("JSON.stringify(serialize())")
    t.same(json.loads(text)["types"][0]["clear"], want, "written to the file")
    q = t.page()
    q.evaluate("s=>loadState(deserialize(JSON.parse(s)),{fit:true})", text)
    t.same(q.evaluate(SAVED), p.evaluate(SAVED), "opening it brings it back")
    bad = json.loads(text)
    bad["types"][0]["clear"] = {"front": -1, "back": 99, "left": "2", "right": 10}
    q.evaluate("s=>loadState(deserialize(JSON.parse(s)),{fit:true})", json.dumps(bad))
    t.same(q.evaluate("state.types[0].clear"), {"right": 10}, "only finite distances up to 10 m are taken from a file")
    p.wait_for_timeout(900)
    p.reload()
    p.wait_for_timeout(600)
    p.evaluate("closeModals()")
    t.same(one(p, "Saw")["clear"], want, "a reload keeps it")
    p.evaluate("n=>openSide(n)", 2)
    # the card's Edit: change it, then Undo
    p.click("#bank [data-a=edit]")
    t.same(p.input_value("#ed-room-front"), "2.4", "the editor shows it")
    p.fill("#ed-room-front", "1")
    p.click("#edSave")
    settle(p)
    t.same(one(p, "Saw")["clear"], {"front": 1, "left": 0.7}, "changed")
    undo(p)
    t.same(one(p, "Saw")["clear"], want, "undone")
    t.same(p.evaluate("getRots(state.types[0])[0].room.filter(c=>c[1]>=2).length"), 15, "and the squares are the old ones again")
    # more than 10 m is refused
    p.click("#bank [data-a=edit]")
    p.fill("#ed-room-back", "11")
    p.click("#edSave")
    t.ok(p.is_visible("#objModal") and "0 to 10" in p.inner_text("#toast"), "11 m is refused, with the reason")
    p.click("#objModal [data-close] >> nth=0")
    # copy
    p.click("#bank [data-a=dup]")
    settle(p)
    t.same(p.evaluate("state.types.map(t=>t.clear)"), [want, want], "a copy keeps it")
    undo(p)
    # just this one
    p.evaluate("id=>{editScope(id);}", saw["id"])
    p.click("#dlgOk")
    p.fill("#ed-room-left", "")
    p.click("#edSave")
    settle(p)
    t.same(p.evaluate("state.types.map(t=>t.clear)"), [want, {"front": 2.4}], "changing just one leaves the other")
    # a finer grid: the same metres, more squares
    floor(p, 8, 6, "0.25")
    t.same(p.evaluate("state.types.map(t=>t.clear)"), [want, {"front": 2.4}], "a new cell size keeps the metres")
    t.same(p.evaluate("()=>{const r=getRots(state.types[0])[0].room;return [Math.max(...r.map(c=>c[1]))-3,-Math.min(...r.map(c=>c[0]))];}"),
           [10, 3], "2.4 m is 10 quarter-metre squares, 0.7 m is 3")


@check
def space_in_the_library(t):
    p = t.page()
    floor(p, 10, 8)
    p.click("#btnLib")
    p.click("#libGrid [data-k=bench]")
    t.ok(not p.is_visible("#lib-room-front"), "folded away when the item needs none")
    p.click("#libRoom summary")
    p.fill("#lib-room-front", "1.5")
    p.fill("#lib-room-back", "1.5")
    t.same(p.inner_text("#lib-room-says"), "Keeps 1.5 m clear in front and behind.", "in words")
    p.click("#libAdd")
    settle(p)
    t.same(p.evaluate("state.types[0].clear"), {"front": 1.5, "back": 1.5}, "added with it")
    # an entry that comes with one
    p.evaluate("()=>{LIBRARY.find(p=>p.key==='bench').clear={left:1,right:1,front:1,back:1};openLibrary();}")
    p.click("#libGrid [data-k=bench]")
    t.ok(p.is_visible("#lib-room-front") and p.input_value("#lib-room-left") == "1", "shown, filled in")
    t.same(p.inner_text("#lib-room-says"), "Keeps 1 m clear all round.", "in words")
    p.click("#libAdd")
    settle(p)
    t.same(p.evaluate("state.types[1].clear"), {"front": 1, "back": 1, "left": 1, "right": 1}, "libType copies it")


@check
def space_drawn_when_it_should_be(t):
    p = t.page()
    floor(p, 8, 6)
    box(p, "Saw", 1, 1, front=2)
    put(p, "Saw", 4, 4, 0)
    p.evaluate("n=>openSide(n)", 3)
    blue = """()=>{render();const x=cv.getContext('2d'),dpr=window.devicePixelRatio||1,d=x.getImageData((4.5)*ui.px*dpr,(9.5)*ui.px*dpr,1,1).data;return d[2]>d[0]+8;}"""
    p.evaluate("()=>{ui.selected=null;selection.clear();ui.showAccess=false;ui.showSpaces=false;}")
    t.ok(not p.evaluate(blue), "not drawn when nothing is selected")
    p.evaluate("()=>{ui.selected=state.instances[0].id;}")
    t.ok(p.evaluate(blue), "drawn for the selected object")
    p.evaluate("()=>{ui.selected=null;}")
    p.click("footer .menu > button")
    p.click("#optRoom")
    t.ok(p.evaluate(blue), "drawn with View, Space to keep clear")
    words = p.evaluate("""()=>{const out=[],f=CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText=function(s,...r){out.push(String(s));return f.call(this,s,...r);};
      try{composeExport({main:'current',before:null,title:'x',legend:true,grid:true});}finally{CanvasRenderingContext2D.prototype.fillText=f;}return out;}""")
    t.ok("Space to keep clear" in words, "the printed sheet's key names it")


@check
def space_exclusion_zone_buttons_set_and_clear(t):
    p = t.page()
    floor(p, 8, 6)
    p.click("#btnNewObj")
    p.fill("#edName", "Press")
    back = """()=>[...ed.danger].length"""
    body = p.evaluate("new Set([...ed.body].map(k=>k.split(',')[0])).size")
    for metres, squares in ((1, 2), (2, 4), (0.5, 1), (1.5, 3)):
        p.fill("#edDDepth", str(metres))
        p.click('#objModal [data-danger="0,-1"]')
        t.same(p.evaluate(back), squares * body, f"Back at {metres} m sets the back to {metres} m, whatever it was")
        t.same(p.get_attribute('#objModal [data-danger="0,-1"]', "aria-pressed"), "true", "and the button shows it")
    p.click('#objModal [data-danger="0,-1"]')
    t.same(p.evaluate(back), 0, "pressed again at the same distance, it clears")
    t.same(p.get_attribute("#edDDepth", "type"), "number", "the distance is typed")
    p.fill("#edDDepth", "")
    p.click('#objModal [data-danger="0,-1"]')
    t.same(p.evaluate(back), 0, "no distance, nothing added")


@check
def space_against_a_wall_and_near(t):
    p = t.page()
    floor(p, 8, 6)
    p.click("#simple")
    t.ok(not p.is_visible("#qnear") and not p.is_visible("#q-room-front"), "nothing to be near yet, and extra space is folded away")
    p.click("#quickModal [data-close]")
    box(p, "Bench", 2, 1)
    box(p, "Rack", 2, 0.5, wall=True, near="Bench", within=1)
    t.same(p.evaluate("state.types[1].placement"), "attached", "attached to a wall, like library racking")
    t.same(p.evaluate("state.types[1].wall"), p.evaluate("backCells(4)"), "its back is the wall side")
    t.ok(one(p, "Rack")["placed"] and not p.evaluate("checkLayout().some(i=>i.code==='wall-side')"), "placed against a wall")
    t.same(p.evaluate("state.rules.map(r=>[r.a===state.types[1].id,r.b===state.types[0].id,r.kind,r.dist])"), [[True, True, "near", 1]], "a normal near rule")
    card = p.inner_text("#bank .card >> nth=1")
    t.ok("against a wall" in card and "within 1 m of Bench" in card, f"the card says both: {card!r}")
    t.same(p.evaluate("state.settings.uiMode"), "simple", "in Simple mode")
    p.evaluate("n=>openSide(n)", 3)
    p.click("#bank [data-a=rule]")
    t.ok(not p.is_visible("#dlgModal"), "no other question gets in the way")
    t.ok(p.is_visible("#rules [data-a=dist]") and p.input_value("#rules [data-a=dist]") == "1", "the tag takes you to the rule")
    p.fill("#rules [data-a=dist]", "0.5")
    p.press("#rules [data-a=dist]", "Tab")
    t.same(p.evaluate("state.rules[0].dist"), 0.5, "it can be changed")
    # honoured by the search
    p.evaluate(INLINE)
    p.evaluate("n=>openSide(n)", 5)
    for seed in (1, 2, 3):
        search(p, seed)
        met = p.evaluate("()=>{const P=buildP(ui.preview.map);return core.evaluate(P).rulesBroken;}")
        t.same(met, 0, f"seed {seed}: the rule is met")
        p.evaluate("exitPreview()")
    p.evaluate("n=>openSide(n)", 4)
    p.click("#rules [data-a=del]")
    settle(p)
    t.same(p.evaluate("state.rules.length"), 0, "it can be removed")
    t.ok(not p.is_visible("#btnNewRule") and "within" not in p.inner_text("#bank"), "and the rules leave Simple mode again")
    # through "Change the shape"
    p.evaluate("n=>openSide(n)", 2)
    box(p, "Stool", 0.5, 0.5, wall=True, near="Bench", front=1, add=False)
    p.click("#qcustom")
    t.same(p.input_value("#ed-room-front"), "1", "the editor has the space")
    t.same(p.input_value("#placement"), "attached", "and where it goes")
    p.click("#edSave")
    settle(p)
    t.same(p.evaluate("[state.rules.length,state.types[2].clear,state.types[2].wall.length>0]"), [1, {"front": 1}, True], "all kept")


@check
def space_leaves_old_work_alone(t):
    """Without any space to keep clear, files and fingerprints read exactly as before."""
    old, p = t.page("reference/v8.1.html"), t.page()
    old.evaluate(LOAD, "workshop")
    text = old.evaluate("JSON.stringify(serialize())")
    p.evaluate("s=>loadState(deserialize(JSON.parse(s)),{fit:true})", text)
    t.same(p.evaluate(SAVED), old.evaluate(SAVED), "a v8.1 file is unchanged")
    t.ok('"clear"' not in p.evaluate("JSON.stringify(serialize())") + p.evaluate("fingerprint()"), "nothing new is written")
    t.same(p.evaluate("state.types.map(t=>Object.keys(extraProps(t)))[0]"),
           ["layer", "placement", "passage", "defaultFixed", "clearancePurpose", "note"], "the fingerprinted properties are the old ones")


# ---------- together with "what is in the way" and where new objects go ----------
def find(p):
    p.evaluate("ui.askedBefore=true")
    p.evaluate("n=>openSide(n)", 5)
    p.click("#btnOptimise")
    p.wait_for_function("!ui.worker&&(!!ui.results||!!ui.none)", timeout=60000)
    settle(p)


def free_of(p, name, sides):
    """Take the space away with the button offered, by typing."""
    p.click(f"#persistent button:text-is('Change the space {name} needs')")
    for s in sides:
        p.fill(f"#ed-room-{s}", "")
    p.click("#edSave")
    settle(p)


@check
def space_is_named_when_it_is_in_the_way(t):
    # nowhere on an empty floor
    p = t.page()
    floor(p, 4, 3)
    box(p, "Table saw", 1, 1, front=2.4, back=2.4)
    box(p, "Bin", .5, .5)
    t.ok(p.is_visible("#placeNote") and "Table saw" in p.inner_text("#placeNote"), "a saw with nowhere to go is said to be waiting")
    find(p)
    said = p.inner_text("#persistent")
    t.ok("There is nowhere Table saw can go with 2.4 m in front and behind kept clear." in said, f"the space is the reason: {said!r}")
    t.ok("Without the space to keep clear around Table saw, there is a spot for it. A smaller space may be enough." in said, "and what would help")
    free_of(p, "Table saw", ("front", "back"))
    find(p)
    t.ok(p.evaluate("!!ui.results&&!ui.none"), "with less space there are options, so the reason was true")
    # room for each on its own, but the bench fills one half and the saw's space the other, so the chest has nowhere
    p = t.page()
    floor(p, 5, 2)
    box(p, "Bench", 5, 1, used="any")
    box(p, "Table saw", 1, 1, front=2, back=2, used="any")
    box(p, "Chest", 1, 1, used="any")
    find(p)
    said = p.inner_text("#persistent")
    t.ok("The best try got 2 of 3 in." in said, f"together: {said!r}")
    t.ok("Without the space to keep clear around Table saw, a layout with everything in was found." in said, "together: the space is the reason")
    free_of(p, "Table saw", ("front", "back"))
    find(p)
    t.ok(p.evaluate("!!ui.results&&!ui.none"), "together: options once it needs none")


@check
def space_new_objects_respect_it(t):
    p = t.page()
    floor(p, 6, 4)
    box(p, "Table saw", 1, 1, front=2, back=2)
    for k in range(6):
        box(p, f"Box {k}", 1, .5)
    t.same(p.evaluate(SAID), [], "nothing was put in the saw's space")
    t.same(p.evaluate(STRIPS, [None, "Table saw", 2, 2]), [], "worked out separately too")
