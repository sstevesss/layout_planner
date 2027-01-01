"""Gates in fences, and the small things put right with them: angles said one way, the X on the measuring bar, names on small
things, and what the red stripes are."""
import json

from angles import floor, metres
from tryout4 import settle

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


# walls [id, x0, y0, x1, y1, fence?] in metres
LINES = """l=>{state.grid.lines=l.map(([id,a,b,c,d,f])=>({id,a:[a,b],b:[c,d],t:f?.1:.2,...(f?{fence:true}:{})}));wallsChanged();}"""
IN = "k=>{const i=state.instances[k],d=lineOf(i);return d&&[d.l.id,Math.round(d.s*100)/100]}"
SAYS = "()=>checkLayout().map(i=>i.text)"
TOAST = "()=>document.querySelector('#toast').classList.contains('show')?document.querySelector('#toast').textContent:''"
KIND = "k=>typeOf(state.instances[k]).libraryKey"


def fenced(t, lines, **kw):
    p = floor(t, 24, 14)
    p.evaluate(LINES, lines)
    settle(p)
    return p


def from_list(p, key, x, y):
    """Dragged off the list beside the floor and let go at x, y in metres"""
    b = p.locator(f"#shelfList [data-k={key}]")
    b.scroll_into_view_if_needed()
    r = b.bounding_box()
    p.mouse.move(r["x"] + 20, r["y"] + r["height"] / 2)
    p.mouse.down()
    for q in ((x + 1, y + 1), (x + .2, y + .2), (x, y)):
        p.mouse.move(*metres(p, *q), steps=3)
    p.mouse.up()
    settle(p)


@check
def gates_snap_into_a_fence_and_go_with_it(t):
    p = fenced(t, [["f", 3, 5, 15, 5, 1], ["s", 17, 3, 21, 10, 1]])
    from_list(p, "gate", 6, 5.4)
    t.same(p.evaluate(IN, 0)[0], "f", "let go near a fence, it is in it")
    t.same(p.evaluate(SAYS), [], "and nothing is wrong")
    t.same(p.evaluate(TOAST), "", "nor said")
    from_list(p, "vehicleGate", 19, 6.5)
    t.same(p.evaluate(IN, 1)[0], "s", "a vehicle gate in a fence at a slant")
    t.same(p.evaluate("[0,1].map(k=>Math.round(2*halfOpening(state.instances[k])*10)/10)"), [1.2, 4], "at their true widths")
    was = p.evaluate(IN, 1)
    turn = p.evaluate("angleOf(state.instances[1])")
    p.evaluate("()=>{const l=lineById('s');ui.wall='s';changeWall(l,'b',l.a.slice(),[17,11]);}")
    t.same(p.evaluate(IN, 1), was, "the fence turned: it is where it was along it")
    t.ok(abs(p.evaluate("angleOf(state.instances[1])") - turn) > 5, "and turned with it")
    p.evaluate("()=>{ui.wall='f';const l=lineById('f');changeWall(l,'b',[3,8],[15,8]);}")
    t.ok(p.evaluate("lineOf(state.instances[0])") is not None or p.evaluate(SAYS), "moved as doors are")
    p.evaluate("()=>{ui.wall='s';WALL_ACTS.delete();}")
    t.ok("Fence taken away" in p.evaluate(TOAST) and not p.evaluate("state.instances[1].placed"), "taken away, its gate is put aside: " + p.evaluate(TOAST))
    t.same(p.errors, [], "no errors")


@check
def gates_let_people_and_vehicles_through(t):
    """A yard cut in two by a fence. Walking from one side to the other, and a route"""
    p = fenced(t, [["f", 12, -.1, 12, 14.1, 1]])
    p.evaluate("()=>{mk('bin',4,7,0);mk('bin',20,7,0);const [a,b]=state.types.map(t=>t.id);state.jobs=[{id:'j',name:'Go',color:'#2563eb',freq:1,loop:false,visible:true,steps:[a,b]}];refreshAll();}")
    shut = p.evaluate("()=>{const e=evalFor(null);return [e.total,JSON.stringify(e.unreachable||null)]}")
    p.evaluate("()=>{const it=mk('vehicleGate',12,7,90);putPlace(it,placeInLine(it,{x:24,y:14}));refreshAll();}")
    t.same(p.evaluate(IN, 2)[0], "f", "a gate in it")
    t.same(p.evaluate(SAYS), [], "nothing wrong")
    opened = p.evaluate("()=>{const e=evalFor(null);return [e.total,JSON.stringify(e.unreachable||null)]}")
    t.ok(shut != opened and opened[0] > 0, f"no way across until there is a gate: {shut} then {opened}")
    issues = "w=>{state.traffic={routes:[{id:'r',name:'R',vehicle:'forklift',width:w,twoWay:false,pts:[[6,14],[42,14]]}]};refreshAll();return trafficIssues(evalFor(null)).map(i=>i.text).filter(s=>/wall|fit/.test(s));}"
    t.same(p.evaluate(issues, 3), [], "a route 3 m wide goes through it")
    t.same(p.evaluate("()=>{mk('servicebay',4,7,0);refreshAll();return (cutOff(null)||[]).length}"), 0, "and there is a way to drive in by it")
    p.evaluate("()=>{state.instances.pop();state.types.pop();refreshAll();}")
    wide = p.evaluate(issues, 6)
    t.ok(wide and "gate wider" in wide[0], f"one 6 m wide does not, and it is called a gate: {wide}")
    t.same(p.errors, [], "no errors")


@check
def gates_and_doors_in_the_other_place(t):
    p = fenced(t, [["f", 3, 4, 13, 4, 1], ["w", 3, 9, 13, 9, 0]])
    from_list(p, "pedestrian", 6, 4.2)
    t.same(p.evaluate(IN, 0)[0], "f", "a door goes in a fence")
    t.ok("in a fence" in p.evaluate(TOAST), "and it is said: " + p.evaluate(TOAST))
    was = p.evaluate("(i=>[...middleOf(i),angleOf(i)])(state.instances[0])")
    p.click("#toast button")
    settle(p)
    now = p.evaluate("(i=>[...middleOf(i),angleOf(i)])(state.instances[0])")
    t.same([p.evaluate(KIND, 0), p.evaluate("nameOf(state.instances[0])")], ["gate", "Pedestrian gate"], "one click makes it a gate")
    t.ok(all(abs(a - b) < .01 for a, b in zip(was, now)), f"in the same place: {was} {now}")
    p.click("#btnUndo")
    t.same(p.evaluate(KIND, 0), "pedestrian", "and Undo a door")
    from_list(p, "vehicleGate", 8, 9.2)
    t.same(p.evaluate(IN, 1)[0], "w", "a gate goes in a wall")
    t.ok("in a wall" in p.evaluate(TOAST), "said too: " + p.evaluate(TOAST))
    t.same(p.evaluate(SAYS), [], "neither is a fault")
    p.click("#toast button")
    settle(p)
    t.same(p.evaluate(KIND, 1), "roller", "4 m wide: a roller door")
    p.evaluate("()=>{ui.wall='w';WALL_ACTS.kind();}")
    t.ok("in a fence" in p.evaluate(TOAST), "a wall made a fence, with a door in it: " + p.evaluate(TOAST))
    # near both, a gate goes to the fence and a door to the wall
    p.evaluate(LINES, [["f", 3, 4, 13, 4, 1], ["w", 3, 4.5, 13, 4.5, 0]])
    t.same(p.evaluate("['gate','pedestrian'].map(k=>{const it=mk(k,20,12,0);putPlace(it,placeInLine(it,{x:16,y:8.5}));return lineOf(it).l.id})"), ["f", "w"], "each to its own")
    t.same(p.errors, [], "no errors")


@check
def gates_from_the_fence_that_is_chosen(t):
    p = fenced(t, [["f", 3, 5, 15, 5, 1]])
    p.mouse.click(*metres(p, 5, 5))
    settle(p)
    p.click("#nearBar [data-w=door]")
    settle(p)
    t.ok("fence" in p.inner_text("#selTools"), p.inner_text("#selTools"))
    p.mouse.click(*metres(p, 10, 5))
    settle(p)
    t.same([p.evaluate(KIND, 0), p.evaluate(IN, 0)[0]], ["gate", "f"], "Add a gate, then a click on the fence")
    t.same(p.errors, [], "no errors")


@check
def gates_are_saved_and_older_versions_can_show_them(t):
    p = fenced(t, [["f", 3, 5, 15, 5, 1]])
    p.evaluate("()=>{const it=mk('gate',6,5,0);putPlace(it,placeInLine(it,{x:12,y:10}));refreshAll();}")
    o = p.evaluate("()=>JSON.parse(JSON.stringify(serializeProject()))")
    t.same(o["needs"], 6, "a gate asks for nothing more than its fence does")
    t.same([o["types"][0]["placement"], o["types"][0]["passage"]], ["wall", True], "it is an opening like any other")
    # as a version that has never heard of gates would open it
    p.evaluate("()=>{for(const k of GATES)LIBRARY.splice(LIBRARY.findIndex(q=>q.key===k),1);GATES.length=0;}")
    p.evaluate("s=>loadState(deserialize(JSON.parse(s)),{fit:true})", json.dumps(o))
    settle(p)
    t.same([p.evaluate(SAYS), p.evaluate(IN, 0)[0], p.evaluate("isDoor(state.types[0])")], [[], "f", True], "a door in the fence, with nothing wrong")
    again = p.evaluate("()=>JSON.parse(JSON.stringify(serializeProject()))")
    t.same(again["types"], o["types"], "and saved again nothing is lost")
    t.same(p.errors, [], "no errors")


@check
def gates_angles_are_said_one_way(t):
    p = floor(t, 24, 14)
    p.evaluate("()=>{mk('bench',10,7,210);refreshAll();pick([state.instances[0].id]);updateSelTools();}")
    words = p.inner_text("#nearBar .csize, #nearBar .csaid")
    t.ok("210°" in words and "\u2212" not in words, "on the bar: " + words)
    p.click("#nearBar [data-m=more]")
    t.same(p.input_value("#morePanel [data-n='2']"), "210", "and as it is typed")
    t.same(p.evaluate("[-150,-6,0,359.9,360,15.3].map(tiltWords)"), ["210°", "354°", "0°", "0°", "0°", "15.5°"], "never below 0, nor 360")
    t.same(p.errors, [], "no errors")


@check
def gates_measure_x_puts_the_tool_away(t):
    p = floor(t, 24, 14)
    p.evaluate("()=>{mk('bench',6,7,0);mk('bench',12,7,0);refreshAll();}")
    p.click("#strip [data-tool3=measure]")
    t.ok(p.is_visible("#selTools [data-a=unmeasure]"), "the X is there from the start")
    p.mouse.click(*metres(p, 6, 7))
    p.mouse.click(*metres(p, 12, 7))
    p.click("#selTools [data-a=unmeasure]")
    settle(p)
    t.same(p.evaluate("[ui.mode,ui.measure]"), ["arrange", None], "one press and Measure is off")
    t.same(p.errors, [], "no errors")


@check
def gates_names_fit_before_they_are_cut(t):
    p = floor(t, 24, 14)
    drawn = """([key,deg,mp])=>{const it=mk(key,10,7,deg),t=typeOf(it),said=[],f=g.fillText;state.instances=[it];
      g.fillText=function(s){said.push(String(s));};const was=PX;PX=mp*state.grid.cellSize;
      try{drawShape(t,shapeOf(it,it),it.x,it.y,{name:t.name});}finally{PX=was;g.fillText=f;}return said;}"""
    t.same(p.evaluate(drawn, ["cab", 0, 40]), ["Tool", "cabinet"], "a cabinet 1 x 0.5 m, 40 points to the metre")
    t.same(p.evaluate(drawn, ["cab", 90, 40]), ["Tool", "cabinet 2"], "and turned a quarter")
    t.same(p.evaluate(drawn, ["bench", 90, 40]), ["Workbench"], "a bench on end: up it, in one line")
    cut = p.evaluate(drawn, ["drill", 0, 25])
    t.ok(len(cut) == 1 and cut[0].startswith("P"), f"where nothing does it is still cut: {cut}")
    t.same(p.errors, [], "no errors")


@check
def gates_red_stripes_say_what_they_are(t):
    p = floor(t, 24, 14)
    p.evaluate("()=>{mk('grinder',12,7,0);refreshAll();deselect();}")
    settle(p)
    idle = p.inner_text("#selTools")
    p.mouse.move(*metres(p, 12, 6))
    settle(p)
    t.ok(p.inner_text("#selTools").startswith("Red stripes: the exclusion zone of Bench grinder"), p.inner_text("#selTools"))
    p.mouse.move(*metres(p, 4, 3))
    settle(p)
    t.same(p.inner_text("#selTools"), idle, "and away from them it is as it was")
    p.evaluate("()=>{pick([state.instances[0].id]);updateSelTools();render();}")
    p.mouse.move(*metres(p, 12, 6))
    settle(p)
    t.ok("Red stripes" in p.inner_text("#selTools") and p.is_visible("#nearBar .csize, #nearBar .csaid"), "with something chosen its card stays, and the line says so as well")
    p.evaluate("()=>{deselect();state.traffic={areas:[{id:'n',kind:'nogo',x:4,y:4,w:8,h:6}]};refreshAll();}")
    p.mouse.move(*metres(p, 3.3, 3.3))
    p.mouse.move(*metres(p, 3.6, 3.6))
    settle(p)
    t.ok("Red stripes" in p.inner_text("#selTools") and "traffic plan" in p.inner_text("#selTools"), "an area marked no-go: " + p.inner_text("#selTools"))
    t.same(p.errors, [], "no errors")


@check
def gates_and_walls_are_found_by_name(t):
    p = floor(t, 24, 14)
    seen = "()=>$$('#shelfList :is(.shelfitem,.shelftool):not(.hidden)').map(b=>b.dataset.k||b.dataset.start)"
    p.evaluate("()=>{if(!ns.list)LAY_TOOLS.things()}")
    p.fill("#shelfFind", "gate")
    t.same(p.evaluate(seen), ["gate", "vehicleGate"], "gates")
    p.fill("#shelfFind", "wall")
    t.ok(p.is_visible(".shelftool[data-start='#roomLine']") and p.is_hidden("#shelfNone"), "walls")
    p.fill("#shelfFind", "fence")
    t.same(p.evaluate(seen), ["#roomFence", "gate", "vehicleGate"], "a fence to draw, and its gates")
    p.click(".shelftool[data-start='#roomFence']")
    settle(p)
    t.same(p.evaluate("[wt.on,wt.fence]"), [True, True], "a click starts the tool")
    p.keyboard.press("Escape")
    p.evaluate("()=>{closeSide();if(!ns.list)LAY_TOOLS.things()}")
    p.fill("#shelfFind", "")
    t.ok(p.locator(".shelftool:visible").count() == 0, "with nothing typed the list is as ever")
    t.same(p.errors, [], "no errors")


@check
def gates_onto_bare_ground_are_no_fault(t):
    """A yard fenced off outside the painted floor, as a tester drew it: a door in that fence was said to run outside the floor"""
    p = fenced(t, [["f", 3, 10, 15, 10, 1], ["w", 3, 5, 15, 5, 0]])
    p.evaluate("()=>{const g=state.grid;for(let y=10;y<g.rows*g.cellSize;y+=g.cellSize)for(let x=0;x<g.cols;x++){const k=y/g.cellSize*g.cols+x;if(g.under&&k in g.under)g.under[k]=0;else g.cells[k]=0;}markBase();refreshAll();}")
    for k, key in enumerate(("gate", "vehicleGate", "pedestrian")):
        p.evaluate("([key,x])=>{const it=mk(key,20,2,0);putPlace(it,placeInLine(it,{x:x*2,y:20.2}));refreshAll();}", [key, 5 + 3.5 * k])
    t.same(p.evaluate("[0,1,2].map(k=>lineOf(state.instances[k])?.l.id)"), ["f", "f", "f"], "all three in the fence")
    p.evaluate("()=>{const l=lineById('f');for(const i of state.instances){const [x,y]=middleOf(i);putAtAngle(i,x,y,0,true);}refreshAll();}")
    t.same(p.evaluate(SAYS), [], "facing the bare ground, and nothing is said")
    p.evaluate("()=>{for(const i of state.instances){const [x,y]=middleOf(i);putAtAngle(i,x,y,180,true);}refreshAll();}")
    t.same(p.evaluate(SAYS), [], "nor the other way")
    t.same(p.errors, [], "no errors")


@check
def gates_a_length_is_typed_by_clicking_it(t):
    """The labels were only found where they would be at one zoom"""
    p = fenced(t, [["w", 3, 5, 15, 5, 0]])
    for px in (13, 22, 31):
        p.evaluate("px=>{zoomAt(px);ui.wall='w';updateSelTools();render();const b=wallLabels[0];showSpot(b.x,b.y);}", px)
        settle(p)
        x, y = p.evaluate("()=>{const b=wallLabels[0],r=cv.getBoundingClientRect();return [r.left+b.x+b.w/2,r.top+b.y+b.h/2]}")
        p.mouse.move(x, y)
        t.same(p.evaluate("cv.style.cursor"), "pointer", f"{px}: it looks as if it can be clicked")
        p.mouse.click(x, y)
        settle(p)
        t.ok(p.evaluate("dlgOpen()&&!!ui.wall"), f"{px}: and it can be typed")
        p.keyboard.press("Escape")
        settle(p)
    p.evaluate("void WALL_ACTS.length()")
    p.fill("#dlgInput", "30")
    p.keyboard.press("Enter")
    settle(p)
    t.ok("past the edge" in p.evaluate(TOAST), p.evaluate(TOAST))
    wide = p.evaluate("state.grid.cols")
    p.click("#toast button")
    settle(p)
    t.same(p.evaluate("(l=>[l.a,l.b])(lineById('w'))"), [[3, 5], [33, 5]], "the drawing made bigger, and the wall as long as was typed")
    t.ok(p.evaluate("state.grid.cols") > wide, "to the right")
    p.click("#btnUndo")
    t.same(p.evaluate("[state.grid.cols,lineById('w').b[0]]"), [wide, 15], "one Undo takes both back")
    t.same(p.errors, [], "no errors")
