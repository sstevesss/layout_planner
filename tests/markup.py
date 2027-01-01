"""Markup: notes drawn over the plan (src/js/03c-markup.js). They are never part of it, and they go with the file.

    python tests/check.py markup
"""
from tryout4 import settle

CHECKS = []


def check(fn):
    fn.__name__ = "markup_" + fn.__name__
    CHECKS.append(fn)
    return fn


def page(t, **kw):
    p = t.page(**{"width": 1366, "height": 768, **kw})
    p.evaluate("async()=>{closeModals();await loadExample('workshop');closeModals();}")
    settle(p, 300)
    return p


def drag(p, a, b, n=10):
    """a and b as parts of the floor's width and height"""
    r = p.evaluate("(()=>{const r=cv.getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()")
    at = lambda q: (r[0] + r[2] * q[0], r[1] + r[3] * q[1])
    p.mouse.move(*at(a)); p.mouse.down()
    for i in range(1, n + 1):
        p.mouse.move(*at([a[k] + (b[k] - a[k]) * i / n for k in (0, 1)]))
    p.mouse.up()
    return at


KINDS = "marks().map(m=>m.kind)"


@check
def every_tool_draws(t):
    p = page(t)
    plan = "(()=>{const o=JSON.parse(JSON.stringify(serialize()));delete o.marks;delete o.savedAt;return JSON.stringify(o)})()"
    was, found = p.evaluate(plan), p.evaluate("checkLayout().length")
    p.click("#strip [data-tool3=markup]")
    for k in ("pen", "high", "line", "arrow", "box", "oval"):
        p.click(f"#markPanel [data-draw={k}]")
        drag(p, (.3, .3), (.5, .5))
    p.click("#markPanel [data-draw=label]")
    at = drag(p, (.6, .6), (.6, .6))
    p.wait_for_selector("#markWords:focus")
    p.keyboard.type("Move this <b>here</b>")
    p.keyboard.press("Enter")
    t.same(p.evaluate(KINDS), ["pen", "high", "line", "arrow", "box", "oval", "label"], "one of each")
    t.same([p.evaluate(plan) == was, p.evaluate("checkLayout().length")], [True, found], "the plan and what is wrong with it are as they were")
    t.same(p.evaluate("marks()[2].len"), True, "the ruler line says how long it is")
    n = p.evaluate("undoStack.length")
    p.keyboard.press("Control+z")
    t.same([len(p.evaluate(KINDS)), p.evaluate("ui.mode")], [6, "markup"], "each is one step of Undo, and the tool stays")
    p.keyboard.press("Control+y")
    t.same([len(p.evaluate(KINDS)), p.evaluate("undoStack.length")], [7, n], "and comes back")
    # chosen, moved, changed, taken away
    p.click("#markPanel [data-draw=pick]")
    x = p.evaluate("marks()[6].pts[0]")
    drag(p, (.62, .61), (.7, .7))
    t.ok(p.evaluate("marks()[6].pts[0]") != x, "dragged to another place")
    p.click('#markPanel [data-ink="#16a34a"]')
    t.same(p.evaluate("marks()[6].color"), "#16a34a", "a colour pressed changes the one chosen")
    p.click("#selTools [data-mark=words]")
    p.wait_for_selector("#markWords:focus")
    p.keyboard.type("Other words")
    p.keyboard.press("Escape")
    t.same(p.evaluate("marks()[6].text"), "Move this <b>here</b>", "Escape leaves the words as they were")
    drag(p, (.69, .7), (.69, .7))
    p.keyboard.press("Delete")
    t.same([len(p.evaluate(KINDS)), p.evaluate("state.instances.filter(i=>i.placed).length") > 5], [6, True], "Delete takes the markup, and nothing of the plan")
    p.click("#markPanel [data-draw=rub]")
    drag(p, (.3, .3), (.3, .3))
    t.same(len(p.evaluate(KINDS)), 5, "the rubber takes what it is pressed on")
    p.keyboard.press("Escape")
    t.same([p.evaluate("ui.mode"), p.evaluate("!!ns.side")], ["arrange", False], "Escape puts the pens away")
    t.same(p.errors, [], "no errors")


@check
def goes_with_the_file(t):
    p = page(t)
    t.same(p.evaluate("'marks' in serialize()"), False, "a plan with none says nothing of them")
    p.click("#strip [data-tool3=markup]")
    drag(p, (.3, .3), (.5, .4))
    got = p.evaluate("serializeProject()")
    t.same([got["needs"], len(got["marks"])], [9, 1], "in the file, which asks for a version that knows them")
    t.same(p.evaluate("o=>deserialize(o).marks", got), got["marks"], "opened again as they were")
    bad = {**got, "marks": got["marks"] + [None, {}, {"kind": "pen", "pts": [["a", 1]]}, {"kind": "label", "pts": [[1, 1]]}, {"kind": "box", "pts": [[1, 1]]}, {"kind": "other", "pts": [[1, 1]]}]}
    t.same(p.evaluate("o=>deserialize(o).marks.length", bad), 1, "what cannot be read is left out, and the rest opens")
    # other floors with some are named, with the way there
    p.evaluate("()=>{loadState(exampleSite(),{fit:true});goLayout();}")
    p.evaluate("()=>{placeOf(state.traffic.areas[0].id).storeys[0].s.marks=[{id:'q',kind:'pen',color:'#dc2626',w:.1,pts:[[1,1],[2,2]]}];closeSide();}")
    p.click("#strip [data-tool3=markup]")
    t.same(p.inner_text("#markElse button").split("\n"), ["Workshop", "1 piece"], "markup inside a building is said on the site")
    p.click("#markElse button")
    settle(p, 600)
    t.same(p.evaluate("[!!site.at,marks().length]"), [True, 1], "and one click goes there")


@check
def traffic_sheet_and_show(t):
    p = page(t)
    p.evaluate("()=>{loadState(exampleSite(),{fit:true});goTraffic(2);}")
    settle(p, 300)
    p.click("#strip [data-tool3=markup]")
    p.click("#markPanel [data-draw=box]")
    drag(p, (.4, .4), (.6, .6))
    t.same([p.evaluate(KINDS), p.evaluate("trafficView()")], [["box"], True], "drawn in the traffic plan too")
    p.keyboard.press("Escape")
    settle(p, 100)
    t.same(p.evaluate("ui.mode"), "traffic", "which has its own tools back")
    look = "(()=>{render();return $('#ink').classList.contains('hidden')})()"
    shown = p.evaluate(look)
    p.evaluate("()=>{$('#optMarks').checked=false;$('#optMarks').dispatchEvent(new Event('change'))}")
    t.same([shown, p.evaluate(look)], [False, True], "Show can hide it")
    for sheet in ("traffic", "layout"):
        p.evaluate("()=>{window.n=0;const was=window.dm||drawMarksOnSheet;window.dm=was;drawMarksOnSheet=(...a)=>{n++;was(...a)};openExport();}")
        p.select_option("#exSheet", sheet)
        p.wait_for_function("n>0")
        t.ok(p.is_visible("#exMarks"), f"{sheet}: Markup is offered")
        settle(p, 400)
        p.evaluate("()=>{n=0}")
        p.uncheck("#exMarks")
        settle(p, 900)
        t.same(p.evaluate("n"), 0, f"{sheet}: and left off when unticked")
        p.check("#exMarks")
        p.evaluate("closeModals()")
    t.same(p.errors, [], "no errors")


@check
def on_a_phone(t):
    p = page(t, width=390, height=844)
    p.click("#strip [data-tool3=markup]")
    settle(p, 200)
    p.click("#markPanel [data-draw=pen]")
    settle(p, 300)
    t.ok(not p.is_visible("#markPanel") and p.evaluate("ui.mode") == "markup", "the floor gets the room once a pen is picked")
    drag(p, (.3, .3), (.5, .5))
    t.same(p.evaluate(KINDS), ["pen"], "and it draws")


# how many points of ink stand one above the other at this spot of the floor, in metres
THICK = """([x,y])=>{const k=ui.px/state.grid.cellSize,f=cv.getBoundingClientRect(),c=$('#ink'),r=c.getBoundingClientRect(),d=c.width/r.width;
  const at=c.getContext('2d').getImageData(Math.round((f.left+x*k-r.left)*d),Math.round((f.top+y*k-40-r.top)*d),1,Math.round(80*d)).data;let n=0,mid=0;
  for(let i=3;i<at.length;i+=4){n+=at[i]/255;mid+=at[i]/255*((i-3)/4+.5);}return [Math.round(n/d),Math.round(mid/n/d)];}"""


@check
def as_wide_at_every_zoom(t):
    p = page(t)
    p.click("#strip [data-tool3=markup]")
    p.evaluate("()=>{state.marks=[{id:'a',kind:'pen',color:'#dc2626',px:6,pts:[[4,6],[8,6],[12,6]]}];render();}")
    for z in (6, 11, 17, 30, 44):
        p.evaluate("z=>{zoomAt(z);lookTo(8/state.grid.cellSize*ui.px,6/state.grid.cellSize*ui.px);}", z)
        settle(p, 60)
        t.same(p.evaluate(THICK, [8, 6]), [6, 40], f"6 pixels, in its place on the floor, at {z}")
    # while the floor's picture is only stretched, and when it is moved about
    t.same(p.evaluate("()=>{drawCost=99;const r=$('#canvasWrap').getBoundingClientRect();zoomAt(25,r.left+300,r.top+300,true);return !!stretching;}"), True, "the floor is stretched for now")
    t.same(p.evaluate(THICK, [8, 6]), [6, 40], "the ink is not")
    settle(p, 300)
    p.evaluate("()=>{const w=$('#canvasWrap');w.scrollLeft+=260;w.scrollTop-=120;}")
    settle(p, 60)
    t.same(p.evaluate(THICK, [8, 6]), [6, 40], "moved with the floor")
    # the slider
    p.click("#markPanel [data-draw=pen]")
    p.focus("#markWide")
    for _ in range(3):
        p.keyboard.press("ArrowRight")
    t.same([p.inner_text("#markWideSays"), p.evaluate("pens.px.line")], ["7 px", 7], "the slider says how wide, in pixels")
    drag(p, (.3, .3), (.5, .5))
    t.same(p.evaluate("marks()[1].px"), 7, "and that is how wide it draws")
    p.click("#markPanel [data-draw=label]")
    t.same([p.inner_text("#markWideName"), p.inner_text("#markWideSays")], ["Letter height", "18 px"], "for a label, how tall the letters are")
    p.click("#markPanel [data-draw=pick]")
    t.same(p.is_visible("#markWideRow"), False, "nothing to set with nothing chosen")
    drag(p, (.4, .4), (.4, .4))
    n = p.evaluate("undoStack.length")
    p.evaluate("()=>{const s=$('#markWide');for(const v of [9,14,20]){s.value=v;s.dispatchEvent(new Event('input'));}s.dispatchEvent(new Event('change'));}")
    t.same([p.evaluate("marks()[1].px"), p.evaluate("undoStack.length") - n], [20, 1], "the one chosen is changed, as one step of Undo")
    p.keyboard.press("Control+z")
    t.same(p.evaluate("marks()[1].px"), 7, "and back")
    t.same(p.errors, [], "no errors")


@check
def smooth(t):
    """A line drawn with the whole floor in view has no steps or corners when looked at closely, and drawing never draws the floor"""
    p = page(t)
    p.evaluate("zoomAt(6)")
    p.click("#strip [data-tool3=markup]")
    got = p.evaluate("""async()=>{const r=cv.getBoundingClientRect(),o={pointerId:1,button:0,buttons:1,bubbles:true,pointerType:'mouse'},X=r.left+r.width/2,Y=r.top+r.height/2;
      const at=a=>({clientX:Math.round(X+50*Math.cos(a)),clientY:Math.round(Y+50*Math.sin(a))});let floors=0;const was=renderFloor;
      cv.dispatchEvent(new PointerEvent('pointerdown',{...o,...at(0)}));renderFloor=()=>{floors++;was();};
      for(let a=0;a<6;a+=.02){window.dispatchEvent(new PointerEvent('pointermove',{...o,...at(a)}));if(Math.random()<.1)await new Promise(requestAnimationFrame);}
      const during=JSON.stringify(pens.now.pts);renderFloor=was;
      window.dispatchEvent(new PointerEvent('pointerup',{...o,...at(6)}));
      const P=marks()[0].pts,k=ui.px/state.grid.cellSize,c=[X-r.left,Y-r.top];let bend=0,off=0;
      P.forEach((p,i)=>{off=Math.max(off,Math.abs(Math.hypot(p[0]*k-c[0],p[1]*k-c[1])-50));if(i>1&&i<P.length-2){const g=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0]);let d=Math.abs(g(P[i-1],p)-g(p,P[i+1]));if(d>Math.PI)d=2*Math.PI-d;bend=Math.max(bend,d*180/Math.PI);}});
      return {floors,same:Math.abs(JSON.parse(during).length-P.length)<2,bend,off,n:P.length};}""")
    t.same([got["floors"], got["same"]], [0, True], "only the ink is drawn, and it keeps its shape when let go")
    t.ok(got["bend"] < 14 and got["off"] < 1.2, f"round where a hand went round: {got}")
    t.ok(p.evaluate("inkLine(Array.from({length:30000},(_,i)=>[i,Math.sin(i/50)*40]),1).length") <= 1500, "a very long line has room")
    t.same(p.evaluate("inkLine([[3,4]],1)"), [[3, 4]], "a dot is a dot")


LABELS = """()=>{const cs=state.grid.cellSize;state.marks=[{id:'s',kind:'label',color:'#dc2626',px:18,pts:[[5,5]],text:'Wash bay'},
  {id:'l',kind:'label',color:'#2563eb',px:18,pts:[[9,7]],text:'This end is for machines waiting on parts, and the far end is for hire'}];render();}"""
SPOT = "([x,y])=>{const r=cv.getBoundingClientRect(),k=ui.px/state.grid.cellSize;return [r.left+x*k+13,r.top+y*k+13]}"


@check
def labels_open_when_pointed_at(t):
    p = page(t)
    p.evaluate(LABELS)
    shown = "marks().map(m=>!labelShown(m,ui.px/state.grid.cellSize).sign)"
    s, far = p.evaluate(SPOT, [5, 5]), p.evaluate(SPOT, [7, 9])
    p.mouse.move(*far)
    t.same(p.evaluate(shown), [False, False], "signs, until pointed at")
    was = p.evaluate("[JSON.stringify(state.instances),undoStack.length]")
    p.mouse.move(*s)
    t.same(p.evaluate(shown), [True, False], "open under the pointer")
    p.mouse.click(*s)
    p.mouse.move(*far)
    t.same(p.evaluate(shown), [True, False], "a click pins it open")
    t.same([p.evaluate("serializeProject().marks.map(m=>!!m.open)"), p.evaluate("deserialize(serializeProject()).marks.map(m=>!!m.open)")], [[True, False]] * 2, "which goes with the file")
    t.same([p.evaluate("[JSON.stringify(state.instances),undoStack.length]"), p.evaluate("[ui.selected,ui.building,ui.mode]")], [was, [None, None, "arrange"]], "and nothing under it was touched")
    p.mouse.click(*s)
    p.mouse.move(*far)
    t.same(p.evaluate(shown), [False, False], "a second click folds it")
    # near the edge of the view it opens to the left, whole
    p.evaluate("()=>{const w=$('#canvasWrap'),r=cv.getBoundingClientRect(),v=w.getBoundingClientRect();marks()[1].pts=[[(v.right-60-r.left)/ui.px*state.grid.cellSize,7]];render();}")
    p.mouse.move(*p.evaluate(SPOT, p.evaluate("marks()[1].pts[0]")))
    t.ok(p.evaluate("(()=>{const q=labelShown(marks()[1],ui.px/state.grid.cellSize),r=cv.getBoundingClientRect();return [!q.sign,q.rows?.length>1,r.left+q.x+q.w<=$('#canvasWrap').getBoundingClientRect().right]})()") == [True] * 3, "opens inside the view, in lines")
    # in Mark up: Move chooses it, and the bar pins it
    p.evaluate(LABELS)
    p.click("#strip [data-tool3=markup]")
    p.click("#markPanel [data-draw=pick]")
    p.mouse.click(*p.evaluate(SPOT, [5, 5]))
    p.click("#selTools [data-mark=pin]")
    t.same([p.evaluate("marks().map(m=>!!m.open)"), p.inner_text("#selTools [data-mark=pin]")], [[True, False], "Fold up"], "the bar says which it is")
    # over a building, with the site unlocked
    p.evaluate("()=>{loadState(exampleSite(),{fit:true});goLayout();closeSide();setEditing(true);const a=state.traffic.areas[0],cs=state.grid.cellSize;state.marks=[{id:'b',kind:'label',color:'#dc2626',px:18,pts:[[(a.x+a.w/2)*cs,(a.y+a.h/2)*cs]],text:'Here'}];render();}")
    settle(p, 300)
    p.mouse.click(*p.evaluate(SPOT, p.evaluate("marks()[0].pts[0]")))
    t.same(p.evaluate("[!!marks()[0].open,ui.building]"), [True, None], "a label over a building is what the press is for")
    t.same(p.errors, [], "no errors")


@check
def long_labels_go_under_the_drawing(t):
    p = page(t)
    p.evaluate("()=>{loadState(exampleSite(),{fit:true});goLayout();}")
    p.evaluate(LABELS)
    p.evaluate("()=>{window.said=[];const was=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(s,...a){said.push(String(s));return was.call(this,s,...a)};openExport();}")
    for sheet in ("layout", "traffic"):
        p.select_option("#exSheet", sheet)
        settle(p, 900)
        p.evaluate("()=>{said.length=0;updateExportPreview();}")
        settle(p, 900)
        said = p.evaluate("said")
        t.ok("Wash bay" in said, f"{sheet}: a short label is written where it is")
        t.ok(said.count("A") >= 2 and "This end is for machines waiting on parts, and the far end is for hire" in said, f"{sheet}: a long one is a letter there, and its words are beside the same letter below")
        t.ok(any(s.lower() == "notes on the drawing" for s in said), f"{sheet}: under a heading")
    t.same(p.evaluate("[0,25,26,27,52].map(letterFor)"), ["A", "Z", "AA", "AB", "BA"], "letters go on after Z")
    t.same(p.evaluate("markNotes({x0:0,y0:0,x1:3,y1:3}).length"), 0, "one off the sheet is not in its list")
    t.same(p.errors, [], "no errors")


@check
def free_text(t):
    p = page(t)
    p.click("#strip [data-tool3=markup]")
    p.click("#markPanel [data-draw=text]")
    t.same([p.inner_text("#markWideName"), p.inner_text("#markWideSays")], ["Letter height", "16 px"], "the slider is for its letters")
    drag(p, (.3, .4), (.3, .4))
    p.wait_for_selector("#markWords:focus")
    p.keyboard.type("Move the racks")
    p.keyboard.press("Enter")
    p.keyboard.type("before the floor is done")
    drag(p, (.7, .8), (.7, .8))
    t.same(p.evaluate("marks().map(m=>[m.kind,m.text])"), [["text", "Move the racks\nbefore the floor is done"]], "typed in lines, kept by a click away")
    t.same(p.evaluate("deserialize(serializeProject()).marks"), p.evaluate("marks()"), "goes with the file")
    clear = p.evaluate("""()=>{drawInk();const b=textBox(mainG,marks()[0],ui.px/state.grid.cellSize),f=cv.getBoundingClientRect(),c=$('#ink'),r=c.getBoundingClientRect(),d=c.width/r.width;
      const a=c.getContext('2d').getImageData((f.left+b.x-r.left)*d,(f.top+b.y-r.top)*d,b.w*d,b.h*d).data;let on=0;for(let i=3;i<a.length;i+=4)on+=a[i]>0;return on/(a.length/4);}""")
    t.ok(.03 < clear < .5, f"only letters, with the plan showing between them: {clear}")
    p.click("#markPanel [data-draw=pick]")
    drag(p, (.31, .41), (.31, .41))
    p.click("#selTools [data-mark=words]")
    p.wait_for_selector("#markWords:focus")
    p.keyboard.press("Control+a")
    p.keyboard.type("Later")
    p.keyboard.press("Escape")
    t.same([p.evaluate("marks()[0].text"), p.evaluate("ui.mode")], ["Later", "markup"], "Escape keeps what was typed, and stays in Mark up")
    t.same(p.evaluate("markNotes({x0:0,y0:0,x1:999,y1:999}).length"), 0, "on paper it is written where it is")
    t.same(p.errors, [], "no errors")
