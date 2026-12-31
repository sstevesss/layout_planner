"""Things are drawn, picked and printed at their true size, not rounded up to squares.

    python tests/check.py drawn true
"""
CHECKS = []

# An empty floor of half-metre squares, 24 x 14 inside its walls. T makes a kind from its size in metres, P puts one down
SCENE = """()=>{const s=blankState();s.grid=makeRectArea(12,7,0.5,2,true);showState(s,true);openSide(3);if(dlgOpen())dlgDone(false);
  window.T=(name,color,w,d,o={})=>{const c=state.grid.cellSize,f=o.place?cellsNear:cellsUp,W=f(w,c),D=o.place?1:f(d,c),t={id:uid(),name,color,qty:0,rotate:true,cells:o.cells||rectCells(W,D),access:o.op?frontCells(W,D,o.op):[],
    wall:o.wall?backCells(W):[],danger:o.danger?dangerRing(W,D,o.danger,'noFront'):[],fill:false,zoneId:null,zoneStrict:false,rev:0,...(o.cells?{}:{size:{w,d}}),...(o.clear?{clear:o.clear}:{}),...(o.place?{placement:o.place,passage:true}:{})};
    state.types.push(t);return t;};
  window.P=(t,x,y,r=0)=>{t.qty++;const i={id:uid(),typeId:t.id,x,y,r,placed:true,pinned:false};state.instances.push(i);return i;};
  window.done=()=>{refreshAll();evalNow();};
  // the box round everything of one colour on a drawing at `k` points for each square, in squares
  window.inked=(paint,k,hex)=>{const c=document.createElement('canvas');c.width=state.grid.cols*k;c.height=state.grid.rows*k;paint(c.getContext('2d',{willReadFrequently:true}),k);return inkOf(c,hex).map(v=>v/k);};
  window.inkOf=(c,hex)=>{const [r,g,b]=hexToRgb(hex),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,o=[1e9,1e9,-1,-1];
    for(let i=0;i<d.length;i+=4)if(Math.abs(d[i]-r)+Math.abs(d[i+1]-g)+Math.abs(d[i+2]-b)<4){const x=i/4%c.width,y=Math.floor(i/4/c.width);o[0]=Math.min(o[0],x);o[1]=Math.min(o[1],y);o[2]=Math.max(o[2],x+1);o[3]=Math.max(o[3],y+1);}return o;};
  window.scene=(G,k)=>drawScene(G,k,{items:itemsFor(null,false),narrow:false});}"""
AT = "([x,y])=>{const r=cv.getBoundingClientRect();return [r.left+x*ui.px,r.top+y*ui.px]}"
BLUE, RED = "#4f86c6", "#e07a5f"


def check(fn):
    CHECKS.append(fn)
    return fn


def scene(t, **kw):
    p = t.page(**kw)
    p.evaluate(SCENE)
    return p


def near(got, want, by):
    return len(got) == len(want) and all(abs(a - b) <= by for a, b in zip(got, want))


@check
def drawn_true_on_the_floor_and_in_print(t):
    """A 3.2 x 0.75 m bench is 3.2 x 0.75 m on the drawing, its back where the back of its squares is, whichever way it is turned."""
    p = scene(t)
    p.evaluate("()=>{window.A=P(T('B','%s',3.2,.75,{op:2}),6,6);done();}" % BLUE)
    # in half-metre squares: 6.4 x 1.5 in the middle of 7 x 2. The outline covers a point or so
    want = [[6.3, 6, 12.7, 7.5], [6.5, 6.3, 8, 12.7], [6.3, 6.5, 12.7, 8], [6, 6.3, 7.5, 12.7]]
    for r, box in enumerate(want):
        for k in (20, 40):
            got = p.evaluate("([r,k])=>{A.r=r;return inked(scene,k,'%s');}" % BLUE, [r, k])
            t.ok(near(got, box, 1.6 / k), f"turned {r}, {k} points a square: {got}, not {box}")
    got = p.evaluate("""()=>{A.r=0;const c=composeExportBase({main:'current',before:null,title:'',legend:false,sizes:false,grid:false,zones:false,paths:false});const o=inkOf(c,'%s');return (o[2]-o[0])/(o[3]-o[1]);}""" % BLUE)
    t.ok(abs(got - 3.2 / .75) < .12, f"the same on the sheet: {got:.2f} times as wide as deep (its squares are 3.5)")
    # drawn square by square: as it was
    p.evaluate("()=>{state.instances=[];P(T('L','%s',0,0,{cells:[[0,0],[1,0],[2,0],[0,1]]}),6,6);done();}" % RED)
    got = p.evaluate("()=>inked(scene,40,'%s')" % RED)
    t.ok(near(got, [6, 6, 9, 8], .05), f"a shape drawn square by square stays as it is: {got}")
    # a door 0.9 m wide goes right through its wall
    p.evaluate("()=>{state.instances=[];P(T('D','#6b7280',.9,.1,{place:'wall'}),10,2);done();}")
    got = p.evaluate("()=>inked(scene,40,'#dbeafe')")
    t.ok(near(got, [10.1, 2, 11.9, 3], .08), f"a door is as wide as it is, and as deep as its wall: {got}")
    p.evaluate("()=>{setTrueAt(state.instances[0]=P(T('M','%s',.8,.8),6,6),3.25,3.1);state.instances.length=1;done();}" % BLUE)
    got = p.evaluate("()=>inked(scene,40,'%s')" % BLUE)
    t.ok(near(got, [6.5, 6.2, 8.1, 7.8], .05), f"one with a true place of its own is drawn there: {got}")


@check
def drawn_true_what_lies_round_it(t):
    """Working space, exclusion zone and space to keep clear start at the body and keep their depth."""
    p = scene(t)
    got = p.evaluate("""()=>{const r=v=>Math.round(v*1e4)/1e4,round=l=>[0,1].map(k=>r(Math.min(...l.map(b=>b[k])))).concat([2,3].map(k=>r(Math.max(...l.map(b=>b[k]))))),out={};
      const t=T('S','#4f86c6',1.2,1.1,{op:2,danger:2}),u=T('U','#4f86c6',2.2,.7,{clear:{front:.6,left:1.3}});
      const all=(t,n,k)=>{const ro=getRots(t)[n],sh=trueShape(t,ro);return round((k==='room'?hugRoom:(s,o,l)=>hug(s,o,l))(sh,ro,boxesOf(ro[k])));};
      out.op=all(t,0,'access');out.zone=all(t,0,'danger');out.turned=all(t,1,'access');out.room=all(u,0,'room');out.roomTurned=all(u,1,'room');
      const own=T('L','#4f86c6',0,0,{cells:[[0,0],[1,0],[0,1]],op:0}),ro=getRots(own)[0],l=boxesOf(ro.access);out.own=hug(trueShape(own,ro),ro,l)===l;return out;}""")
    # 1.2 x 1.1 m takes 3 x 3 squares: the body is from 0.3 to 2.7 across and 0 to 2.2 down
    t.same(got["op"], [0.3, 2.2, 2.7, 4.2], "1 m in front of the thing itself, as wide as it is")
    t.same(got["zone"], [-1.7, -2, 4.7, 2.2], "an exclusion zone 1 m from it on each side but the front")
    t.same(got["turned"], [-1.2, 0.3, 0.8, 2.7], "and when it is turned")
    # 2.2 x 0.7 m takes 5 x 2 squares: the body is from 0.3 to 4.7 across and 0 to 1.4 down
    t.same(got["room"], [-2.3, 0, 4.7, 2.6], "space to keep clear is as deep as it was typed: 0.6 m in front, 1.3 m to the left")
    t.same(got["roomTurned"], [-0.6, -2.3, 2, 4.7], "also turned")
    t.ok(got["own"], "round a shape drawn square by square nothing changes")


@check
def drawn_true_picking(t):
    p = scene(t)
    # back to the top at row 6, and back to the bottom at row 7: they share row 7, bare from 7.1 to 7.9
    p.evaluate("()=>{const k=T('K','#4f86c6',1,.55);k.access=[[0,2]];k.rev++;window.A=P(k,6,6);window.B=P(k,6,7,2);done();ui.px=20;sizeCanvas();}")
    pick = "([x,y])=>{const r=cv.getBoundingClientRect(),id=instanceAt(cellAt({clientX:r.left+x*ui.px,clientY:r.top+y*ui.px}));return id===A.id?'A':id===B.id?'B':id}"
    t.same([p.evaluate(pick, [7, y]) for y in (6.5, 7.3, 7.45, 7.55, 7.7, 8.5)], ["A", "A", "A", "B", "B", "B"], "in the gap between two that share a square it is the nearer one")
    for y, want in ((7.3, "A"), (7.7, "B")):
        p.mouse.click(*p.evaluate(AT, [7, y]))
        t.same(p.evaluate("ui.selected===A.id?'A':ui.selected===B.id?'B':null"), want, f"and that is what a click at {y} chooses")
    # over the whole floor, zoomed out: wherever a thing's squares were clicked, something is still chosen
    p.evaluate("""()=>{reseed(5);state.instances=[];const kinds=[[.4,.2],[.55,.55],[3.2,.75],[1.2,1.1],[2.05,.6]].map(([w,d],k)=>T('R'+k,'#4f86c6',w,d));
      for(let n=0;n<30;n++){const t=kinds[n%5];P(t,3+Math.floor(Math.random()*16),3+Math.floor(Math.random()*10),Math.floor(Math.random()*getRots(t).length));}done();}""")
    lost = """px=>{ui.px=px;sizeCanvas();let n=0,none=0,wrong=0;const items=itemsFor(null,false);
      for(let y=.05;y<state.grid.rows;y+=.21)for(let x=.05;x<state.grid.cols;x+=.21){const k=[Math.floor(x),Math.floor(y)],on=items.some(o=>o.ro.set.has((k[0]-o.x)+','+(k[1]-o.y))),id=instanceAt({x:k[0],y:k[1],fx:x,fy:y});
        if(on){n++;if(!id)none++;}else if(id)wrong++;}return [n>500,none,wrong];}"""
    for px in (2, 4, 7, 10):
        t.same(p.evaluate(lost, px), [True, 0, 0], f"at {px} pixels a square nothing is harder to click than its squares were, and nothing else is caught")
    # right in close, bare floor is bare floor
    p.evaluate("()=>{state.instances=[];window.B={};window.A=P(T('E','#4f86c6',.4,.2),6,6);done();ui.px=40;sizeCanvas();}")
    t.same([p.evaluate(pick, at) for at in ([6.5, 6.2], [6.5, 6.6], [6.5, 6.95])], ["A", "A", None], "zoomed in, only on it or within 10 pixels")
    t.same(p.evaluate("instanceAt({x:6,y:6})===A.id"), True, "asked about a whole square, it is what stands in it")


@check
def drawn_true_outline_handles_and_labels(t):
    p = scene(t)
    p.evaluate("()=>{window.A=P(T('B','#4f86c6',3.2,.75,{op:2}),6,6);done();ui.px=20;sizeCanvas();window.said=[];const was=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(s,...a){said.push(s);return was.call(this,s,...a);};}")
    p.mouse.click(*p.evaluate(AT, [9, 6.7]))
    t.same(p.evaluate("handlesOf(A).filter(h=>h.hx&&h.hy).map(h=>[h.x,h.y].map(Math.round))"), [[120, 114], [260, 114], [260, 156], [120, 156]], "the corners are taken hold of 6 pixels outside the bench itself")
    said = p.evaluate("()=>{said.length=0;render();return said}")
    t.ok("3.2 × 0.75 m" in said and "3.2 × 1.75 m with access" in said, f"its size, and its size with the space in front: {said}")
    # the bar under it is within its squares: it can still be taken hold of
    a, b = p.evaluate(AT, [13, 7.8]), p.evaluate(AT, [15, 7.8])
    p.mouse.move(*a)
    p.mouse.down()
    p.mouse.move(*b, steps=5)
    said = p.evaluate("()=>{said.length=0;render();return said}")
    t.ok("4.5 × 0.75 m" in said, f"while it is pulled the depth keeps its exact length: {said}")
    p.mouse.up()
    t.same(p.evaluate("typeOf(A).size"), {"w": 4.5, "d": .75}, "which is what it gets")
    p.mouse.move(*p.evaluate(AT, [9, 7]))
    p.mouse.down()
    p.mouse.move(*p.evaluate(AT, [10, 8]), steps=5)
    p.mouse.up()
    t.same(p.evaluate("[A.x,A.y,typeOf(A).size.w]"), [7, 7, 4.5], "taken by the body it moves, by whole squares")
    # a line shows where true edges are level: not where only the squares are
    lines = """w=>{state.instances=[];const a=P(T('A','#4f86c6',1,1),6,6),b=P(T('B','#4f86c6',w,1),6,10);done();setMode('arrange');selection=new Set([a.id]);ui.drag={id:a.id,r:0,x:6,y:6,atX:6,atY:6,moved:true,ok:true};
      let n=0;const was=g.moveTo;ui.showDragGaps=false;mainG.moveTo=function(x,y){if(this.strokeStyle==='#0891b2'&&Math.abs(x-6*ui.px)<.01)n++;return was.call(this,x,y);};renderGuides();delete mainG.moveTo;ui.drag=null;return n;}"""
    t.same([p.evaluate(lines, 1.5) > 0, p.evaluate(lines, 1.3) > 0], [True, False], "guides follow the things themselves")
