"""Groundwork for true measurements: drawing that does not follow the size of a square, walls as lines, true sizes and gaps.

python tests/true_size.py    lists the functions in src/js that work in squares, for the move to true positions
"""
import re

from common import ROOT

CHECKS = []
PROPS = (ROOT / "tests" / "walls_props.js").read_text(encoding="utf-8")
EXAMPLES = ["workshop", "yard", "storage"]
LOAD = """async kind=>{reseed(7);state.types=[];state.instances=[];state.jobs=[];state.rules=[];state.snapshots=[];await loadExample(kind);}"""


def check(fn):
    CHECKS.append(fn)
    return fn


# the open plan drawn at `px` points for each half metre, and the same plan with every square cut into n x n.
# Left out: working spaces, whose standing spot is placed more exactly on fine squares
CUT_AND_COMPARE = """([px,n])=>{
  const draw=k=>{const g=state.grid,c=document.createElement('canvas');c.width=g.cols*k;c.height=g.rows*k;rotCache.clear();
    const G=c.getContext('2d',{willReadFrequently:true});
    drawScene(G,k,{items:itemsFor(null,false),grid:true,zones:true,room:true});drawPaths([{slot:0,nVis:1,freq:4,color:'#e11d48',legs:[[[g.cols*.2,g.rows*.3,0],[g.cols*.7,g.rows*.3,0]]]}],null);
    return [c.width,c.height,G.getImageData(0,0,c.width,c.height).data];};
  const a=draw(px),g=state.grid,kept={grid:g,types:state.types,instances:state.instances},cols=g.cols*n,rows=g.rows*n,cells=new Uint8Array(cols*rows),zones=new Uint8Array(cols*rows);
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const k=Math.floor(y/n)*g.cols+Math.floor(x/n);cells[y*cols+x]=g.cells[k];zones[y*cols+x]=g.zones[k];}
  const cut=l=>(l||[]).flatMap(([x,y])=>Array.from({length:n*n},(_,k)=>[x*n+k%n,y*n+Math.floor(k/n)]));
  let b;
  try{
    state.grid={cols,rows,cellSize:g.cellSize/n,cells,zones};
    state.types=kept.types.map(t=>({...t,cells:cut(t.cells),access:cut(t.access),danger:cut(t.danger),wall:cut(t.wall).filter(c=>c[1]===-1)}));
    state.instances=kept.instances.map(i=>({...i,x:i.x*n,y:i.y*n}));
    b=draw(px/n);
  }finally{Object.assign(state,kept);rotCache.clear();}
  let far=0,ink=0;for(let i=0;i<a[2].length;i+=4){const d=Math.max(...[0,1,2].map(k=>Math.abs(a[2][i+k]-b[2][i+k])));if(d>40)far++;if(a[2][i]<200)ink++;}
  return {size:[a[0]-b[0],a[1]-b[1]],far,ink};}"""


@check
def true_size_drawing_does_not_follow_the_squares(t):
    """The same plan on 0.5, 0.25 and 0.1 m squares looks the same at the same scale: lettering, lines, dashes, hatching, marks."""
    p = t.page()
    for kind in EXAMPLES:
        p.evaluate(LOAD, kind)
        # one of each mark: space to keep clear, a door in a wall, a pin
        p.evaluate("()=>{state.types[1].clear={front:1,back:0,left:0,right:0};state.instances.filter(i=>i.placed)[1].pinned=true;state.types[0].placement='wall';state.types[0].passage=true;rotCache.clear();}")
        for px in (10, 20):
            for n in (2, 5):
                got = p.evaluate(CUT_AND_COMPARE, [px, n])
                t.same(got["size"], [0, 0], f"{kind}: same size of picture")
                t.ok(got["ink"] > 1000 and got["far"] <= 12, f"{kind} at {px} points for 0.5 m, squares cut in {n}: {got['far']} points differ")
    t.same(p.evaluate("[markPx(16,.5),markPx(16,1),markPx(3.2,.1),markN(1),markN(.5),markN(.25),markN(.1)]"), [16, 16, 16, 1, 1, 2, 5], "half-metre squares and larger are drawn as before")


@check
def true_size_walls_read_from_examples(t):
    """The painted walls of the examples become a few straight walls, their rooms have the right sizes, and they paint back exactly."""
    p = t.page()
    want = {"workshop": [14, 8], "yard": [30, 20], "storage": [12, 8]}
    for kind in EXAMPLES:
        p.evaluate(LOAD, kind)
        got = p.evaluate("""()=>{const g=state.grid,plan=readWalls(g),m=paintWalls(plan,g),r=wallRooms(plan);
          return {squares:g.cells.filter(v=>v===2).length,walls:plan.walls.length,blocks:plan.blocks.length,free:plan.walls.flatMap(w=>w.ends).filter(e=>e.wall===undefined).length,
            exact:m.every((v,i)=>v===(g.cells[i]===2?1:0)),faults:wallFaults(plan),rooms:r.map(q=>[q.w,q.d,q.plain])};}""")
        print("   ", kind, {k: got[k] for k in ("squares", "walls", "blocks", "free", "rooms")})
        t.ok(got["exact"] and not got["faults"], f"{kind}: painted again exactly")
        t.same([got["walls"], got["free"]], [4, 0], f"{kind}: four walls, joined at every corner")
        t.same(got["rooms"], [want[kind] + [True]], f"{kind}: one room, with its inside size")


@check
def true_size_walls_by_hand(t):
    """Two rooms side by side, worked out by hand: moving the wall between them changes both, and a typed length is the inside one."""
    p = t.page()
    got = p.evaluate("""()=>{
      // 10.2 x 6 m inside, all lines drawn to the middle of the walls they meet, walls 0.2 m, a wall between at 4 m, a doorway in it
      const make=()=>{const plan={blocks:[],walls:[{id:'T',flat:true,at:0,t:.2,ends:[{at:0},{at:10.4}],gaps:[]},{id:'B',flat:true,at:6.2,t:.2,ends:[{at:0},{at:10.4}],gaps:[]},
        {id:'L',flat:false,at:0,t:.2,ends:[{at:0},{at:6.2}],gaps:[]},{id:'R',flat:false,at:10.4,t:.2,ends:[{at:0},{at:6.2}],gaps:[]},{id:'M',flat:false,at:4.2,t:.2,ends:[{at:0},{at:6.2}],gaps:[{from:2,to:3}]}]};
        joinEnds(plan);return plan;};
      const r=v=>Math.round(v*1000)/1000,size=p=>wallRooms(p).map(q=>[r(q.w),r(q.d)]),out={};
      let p=make();out.free=p.walls.flatMap(w=>w.ends).filter(e=>e.wall===undefined).length;out.start=size(p);
      out.shows=wallsChangedBy(p,'R').sort();out.m=moveWall(p,'M',5.2);out.both=size(p);
      out.past=moveWall(p,'M',40);out.pastRooms=size(p);
      p=make();out.right=moveWall(p,'R',12.4).changed.sort();out.wider=size(p);
      p=make();const l=setWallLength(p,'T',12.35);out.len=[r(l.length),l.moved,l.stop];out.lenRooms=size(p);
      p=make();const d=moveWall(p,'B',2);out.door=[r(d.at),d.stop];
      p=make();const s=setWallLength(p,'M',7,0);out.up=[r(s.length),s.moved,size(p)];
      p=make();takeWall(p,'M');out.one=size(p);out.left=wallFaults(p);
      p=make();p.blocks=[{x:6,y:2,w:.5,d:.5}];const b=moveWall(p,'M',9);out.block=[r(b.at),b.stop===p.blocks[0]];out.pillar=wallRooms(p).map(q=>[r(q.area),q.plain]);
      out.thin=(()=>{const q=make(),g={cols:22,rows:14,cellSize:.5},m=paintWalls(q,g);return m.filter(v=>v).length;})();
      return out;}""")
    t.same(got["free"], 0, "every end belongs to a wall")
    t.same(got["start"], [[4, 6], [6, 6]], "two rooms, measured inside")
    t.same(got["both"], [[5, 6], [5, 6]], "the wall between moved a metre: one room larger, the other smaller")
    t.same([got["m"]["changed"], got["shows"]], [[], ["B", "T"]], "it says which walls get longer: none for a wall between, two for an outside one")
    t.same([got["past"]["stop"], got["pastRooms"]], ["R", [[9.7, 6], [0.3, 6]]], "it stops short of the next wall, and says which")
    t.same([got["right"], got["wider"]], [["B", "T"], [[4, 6], [8, 6]]], "an outside wall changes only its own side")
    t.same([got["len"], got["lenRooms"]], [[12.35, "R", None], [[4, 6], [8.15, 6]]], "a typed length is the inside length, to the centimetre")
    t.same(got["door"], [3.1, "M"], "a wall stops at a doorway in the wall it would shorten")
    t.same(got["up"], [7, "T", [[4, 7], [6, 7]]], "the other end can be the one that moves")
    t.same([got["one"], got["left"]], [[[10.2, 6]], []], "without the wall between there is one room")
    t.same(got["block"], [5.6, True], "a pillar in the way stops it, and is named")
    t.same([p2 for _, p2 in got["pillar"]], [True, True], "a room with a pillar is still a plain room")
    t.ok(got["thin"] > 50, "thin walls are not lost on half-metre squares")


@check
def true_size_walls_hold_together(t):
    """Random floors read and painted again, then random moves and lengths: exact, no join lost, no NaN, no wall without length."""
    p = t.page()
    p.add_script_tag(content=PROPS)
    for seed in (11, 12):
        got = p.evaluate("s=>wallProps(s,350)", seed)
        t.same(got["bad"], [], f"nothing broke, seed {seed}")
        t.ok(got["did"]["moved"] > 1000 and got["did"]["exact lengths"] > 300 and got["did"]["rooms"] > 500, f"enough was tried: {got['did']}")


@check
def true_size_gaps_are_exact(t):
    """True sizes take the squares they take now, and gaps between things and to walls are exact."""
    p = t.page()
    p.add_script_tag(content=PROPS)
    got = p.evaluate("()=>trueSizeProps(5,4000)")
    t.same(got["bad"], [], "random things")
    t.ok(got["did"]["typed"] > 2000 and got["did"]["drawn"] > 2000 and got["did"]["overlaps"] > 100, f"enough was tried: {got['did']}")
    got = p.evaluate("""()=>{const r=v=>Math.round(v*1e6)/1e6,cs=.5,rect=(w,h)=>Array.from({length:w*h},(_,k)=>[k%w,Math.floor(k/w)]),bench={cells:rect(7,2),access:[],size:{w:3.2,d:.8}},out={};
      out.size=trueSize(bench,cs);out.back=[0,1,2,3].map(n=>{const b=trueBoxes(bench,{x:2,y:2,r:n},cs)[0];return [b.x0,b.y0,b.x1,b.y1].map(r);});
      out.gap=r(thingGap(bench,{x:0,y:0,r:0},bench,{x:7,y:0,r:0},cs).gap);
      out.corner=r(boxGap({x0:0,y0:0,x1:1,y1:1},{x0:4,y0:5,x1:6,y1:6}).gap);out.over=r(boxGap({x0:0,y0:0,x1:2,y1:2},{x0:1.7,y0:0,x1:3,y1:2}).gap);
      const plan={blocks:[],walls:[{id:'a',flat:true,at:0,t:.2,ends:[{at:0},{at:16}],gaps:[{from:5,to:6}]}]},box=[{x0:5.25,y0:1,x1:5.75,y1:2}];
      out.wall=[r(gapToWall([{x0:1,y0:1,x1:2,y1:2}],plan,plan.walls[0]).gap),r(gapToWall(box,plan,plan.walls[0]).gap)];
      const five=Array.from({length:5},(_,k)=>[{x0:k*3.2,y0:0,x1:(k+1)*3.2,y1:.8}]);
      out.five=[five.some((a,i)=>five.some((b,j)=>i<j&&boxesOverlap(a,b))),r(five[4][0].x1),Math.floor(16/(7*cs))];
      const g=gapsAround([{x0:1,y0:1,x1:2,y1:2}],[{what:'a',boxes:[{x0:3.25,y0:0,x1:4,y1:5}]},{what:'b',boxes:[{x0:0,y0:4,x1:1.5,y1:5}]},{what:'c',boxes:[{x0:2.5,y0:3,x1:3,y1:4}]}]);
      out.around=[g.left,g.right,g.up,g.down];return out;}""")
    t.same(got["size"], {"w": 3.2, "d": 0.8, "typed": True}, "a bench has the size it was given")
    t.same(got["back"], [[1.15, 1, 4.35, 1.8], [1.2, 1.15, 2, 4.35], [1.15, 1.2, 4.35, 2], [1, 1.15, 1.8, 4.35]], "its back stays against the back of its squares, whichever way it is turned")
    t.same([got["gap"], got["corner"], got["over"]], [0.3, 5, -0.3], "side by side, corner to corner, and overlapping")
    t.same(got["wall"], [0.9, round((0.25 ** 2 + 0.9 ** 2) ** 0.5, 6)], "to the face of a wall, and to the sides of a doorway in it")
    t.same(got["five"], [False, 16, 4], "five 3.2 m benches fit along 16 m; whole squares say four")
    t.same(got["around"], [None, {"gap": 1.25, "what": "a"}, None, {"gap": 2, "what": "b"}], "the nearest thing straight out from each side")


# ---------- which functions work in squares today ----------
SIGNS = {
    "position": r"\b(?:it|i|p|d|gh|o|m|inst|old|a|b|was|src)\.(?:x|y)\b|\bputAt\(|\.x \+ |\.y \+ ",
    "shape": r"\.(?:cells|access|danger|room|wallEdges|dangerEdges|roomEdges|dbox)\b|\bcellsOf\(|\bgetRots\(|\bro\.(?:w|h|set|wall)\b",
    "floor": r"\bgrid\.(?:cells|cols|rows|cellSize)\b|\bcellSize\b|\bcols\b",
}


def functions_in_squares():
    """{ file: [(function, what it leans on)] } for functions that use a thing's place or shape in squares."""
    found = {}
    for f in sorted((ROOT / "src" / "js").glob("*.js")):
        if f.name.startswith(("02b", "02c", "02d")):
            continue
        text = f.read_text(encoding="utf-8")
        starts = [(m.start(), m.group(1) or m.group(2)) for m in re.finditer(r"^ {0,4}(?:async )?function (\w+)|^const (\w+) = (?:async )?(?:\([^)]*\)|\w+) =>", text, re.M)]
        for (at, name), (end, _) in zip(starts, starts[1:] + [(len(text), "")]):
            body = text[at:end]
            has = [k for k, rx in SIGNS.items() if re.search(rx, body)]
            if "shape" in has or ("position" in has and "floor" in has):
                found.setdefault(f.name, []).append((name, "+".join(has)))
    return found


@check
def true_size_list_of_functions_in_squares(t):
    """The list for the switch to true positions finds the ones known to matter."""
    names = {n for l in functions_in_squares().values() for n, _ in l}
    t.same(sorted({"cellsOf", "autoPlace", "buildPBase", "drawShape", "drawConflicts", "footprints", "getRots"} - names), [], "known ones are in it")


if __name__ == "__main__":
    total = 0
    for name, l in functions_in_squares().items():
        total += len(l)
        print(f"{name} ({len(l)}): " + ", ".join(n for n, _ in l))
    print(total, "functions")
