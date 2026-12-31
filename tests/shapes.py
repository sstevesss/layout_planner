"""Buildings in an L, a T or another shape (24f-shapes.js): drawn in Edit site, and true to their shape everywhere else."""
from edit_site import site
from places import PUT
from turned import ACROSS, CODES, IN, MK, OUT, TURN, pull

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


SHED = "(({x,y,w,h,cut})=>[x,y,w,h,cut||null])(siteState().traffic.areas.find(a=>a.id==='shed'))"


def said(p):
    return p.inner_text("#toast")


@check
def shapes_the_arithmetic_holds(t):
    p = site(t)
    # any mix of boxes, against counting squares one at a time
    bad = p.evaluate("""()=>{let seed=7;const r=n=>(seed=(seed*16807)%2147483647)%n,out=[];
      for(let k=0;k<400;k++){const box=()=>[r(12),r(12),1+r(8),1+r(8)],plus=[box(),box(),box()].slice(0,1+r(3)),minus=[box(),box()].slice(0,r(3));
        const s=shapeFrom(plus,minus);if(!s)continue;
        const holds=(b,x,y)=>x>=b[0]&&y>=b[1]&&x<b[0]+b[2]&&y<b[1]+b[3],want=[];
        for(let y=0;y<24;y++)for(let x=0;x<24;x++)if(plus.some(b=>holds(b,x,y))&&!minus.some(b=>holds(b,x,y)))want.push(x+','+y);
        const got=areaSquares(s).map(String).sort(),parts=partsOf(s).reduce((n,[, ,w,h])=>n+w*h,0),round=readCut(s.cut,s.w,s.h).cut;
        const edges=areaEdges(s).reduce((n,{a,b})=>n+a[0]*b[1]-b[0]*a[1],0)/2;
        if(String(got)!==String(want.sort())||parts!==got.length||edges!==got.length||JSON.stringify(round)!==JSON.stringify(s.cut))out.push([plus,minus,got.length,want.length,parts,edges]);}
      return out;}""")
    t.same(bad, [], "squares, pieces, edges and what is saved all agree")
    t.same(p.evaluate("[shapeFrom([[0,0,4,4],[6,0,4,4]]),shapeFrom([[0,0,4,4],[4,4,4,4]]),shapeFrom([[0,0,4,4]],[[0,0,9,9]])]"), [None, None, None], "two pieces apart, two that only share a corner, and nothing at all are refused")
    # a file that was tampered with
    for cut in ("[[0,0,16,12]]", "[[4,0,2,12]]", "[[0,0,4,12]]", "[[1.5,0,2,2]]", "[[14,0,4,4]]", "'x'", "[null]"):
        t.same(p.evaluate("c=>readCut(eval(c),16,12)", cut), {}, "not taken from a file: " + cut)


@check
def shapes_made_by_hand(t):
    p = site(t)
    pull(p, (14, 14), (14, 14))
    p.click('#selTools [data-ed="cut"]')
    t.ok("take out" in p.inner_text("#selTools"), "it says what to do: " + p.inner_text("#selTools"))
    pull(p, (20, 18), (30, 26))
    t.same(p.evaluate(SHED), [12, 12, 16, 12, [[8, 6, 8, 6]]], "a corner cut out makes an L")
    p.click('#selTools [data-ed="add"]')
    pull(p, (12, 12), (16, 8))
    t.same(p.evaluate(SHED), [12, 8, 16, 16, [[4, 0, 12, 4], [8, 10, 8, 6]]], "a piece added makes it bigger")
    p.keyboard.press("Control+z")
    t.same(p.evaluate(SHED), [12, 12, 16, 12, [[8, 6, 8, 6]]], "Undo takes one piece off")
    p.evaluate("()=>{ui.building='shed';updateSelTools();}")
    # what can't be is said, and nothing changes
    for kind, a, b, word in (("add", (32, 30), (36, 34), "touch"), ("cut", (10, 10), (30, 26), "nothing"), ("cut", (15, 10), (17, 26), "in two"), ("cut", (22, 20), (26, 23), "nothing there"), ("add", (13, 13), (16, 16), "already")):
        p.click(f'#selTools [data-ed="{kind}"]')
        pull(p, a, b)
        t.ok(word in said(p), f"{kind} {a}: {said(p)}")
        t.same(p.evaluate(SHED), [12, 12, 16, 12, [[8, 6, 8, 6]]], "and it is as it was")
        p.keyboard.press("Escape")
        t.same(p.evaluate("[es.piece,ui.building,es.on]"), [None, "shed", True], "Escape only puts the tool down")
    # the missing corner is not the building
    t.same(p.evaluate("[buildingAt([26,21]),buildingAt([14,21]).id,buildingAt([26,14]).id]"), [None, "shed", "shed"], "a click in the notch is not on it")
    pull(p, (26, 21), (26, 21))
    t.same(p.evaluate("ui.building"), None, "so it lets go")
    pull(p, (14, 14), (17, 15))
    t.same(p.evaluate(SHED), [15, 13, 16, 12, [[8, 6, 8, 6]]], "moved it keeps its shape")
    pull(p, (31, 25), (35, 27))
    t.same(p.evaluate(SHED), [15, 13, 20, 14, [[12, 8, 8, 6]]], "pulled by a corner the notch stays in its corner")
    p.evaluate("turnHere(30)")
    t.same(p.evaluate("[siteState().traffic.areas[0].turn,siteState().traffic.areas[0].cut]"), [30, [[12, 8, 8, 6]]], "and it turns")
    q = p.evaluate("()=>{const o=JSON.parse(JSON.stringify(serializeProject())),a=deserialize(o).traffic.areas[0];return [o.needs,a.cut,a.turn]}")
    t.same(q, [5, [[12, 8, 8, 6]], 30], "it is saved, and the file says it needs this version")
    t.same(p.evaluate("()=>{const s=siteState();delete s.traffic.areas[0].cut;delete s.traffic.areas[0].turn;return serializeProject().needs||0}"), 0, "a plain one is saved as it always was")
    t.same(p.errors, [], "no errors")


@check
def shapes_have_their_own_walls_and_doors(t):
    p = site(t)
    p.evaluate("()=>{Object.assign(siteState().traffic.areas[0],{cut:[[8,6,8,6]]});refreshAll();}")
    # a click in the notch puts the door in the wall beside it
    p.evaluate("()=>{addSiteDoor('shed',24,19,'pedestrian');addSiteDoor('shed',21,21,'pedestrian');}")
    t.same(p.evaluate("siteDoors(siteState().traffic.areas[0]).map(d=>[d.side,d.mid.map(Math.round)])"), [["bottom", [24, 18]], ["right", [20, 21]]], "doors stand in the walls of the notch")
    p.evaluate(IN)
    n = p.evaluate("""()=>{const f=storeyAt(site.at),{cols,rows,cells,cellSize:c}=state.grid,n=[0,0,0];
      for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)n[cells[y*cols+x]]++;
      const at=(x,y)=>cells[Math.floor((f.oy+y)/c)*cols+Math.floor((f.ox+x)/c)];
      return {floor:(n[1]+n[2])*c*c,notch:at(12,9),leg:at(4,9),arm:at(12,3),corner:at(7.75,5.75)}}""")
    t.same(n, {"floor": 144, "notch": 0, "leg": 1, "arm": 1, "corner": 2}, "the inside is the same L, walls all round")
    t.ok(p.evaluate("()=>{const f=makeStorey(areaOnSite('shed'),'Level 1');return f.s.grid.cells.filter(Boolean).length*f.s.grid.cellSize**2}") == 144, "and so is a storey above")
    t.same(p.errors, [], "no errors")


@check
def shapes_reach_the_same_from_both_sides(t):
    """A door in the wall of a notch: what goes on in front of it is as with any other door, for the building's box is no wall"""
    got = {}
    for name, area in (("plain", {"x": 20, "y": 12, "w": 16, "h": 12}), ("notched", {"x": 12, "y": 12, "w": 24, "h": 20, "cut": [[0, 0, 8, 12]]})):
        for deg in (0, 40, 90):
            p = site(t)
            p.evaluate("a=>{siteState().traffic.areas=siteState().traffic.areas.filter(b=>b.id==='shed');Object.assign(siteState().traffic.areas[0],a);refreshAll();addSiteDoor('shed',20,18,'roller');}", area)
            p.evaluate(IN)
            # a press just inside the door that keeps 3 m clear all round
            at = p.evaluate("()=>{const f=storeyAt(site.at),q=siteDoors(areaOnSite('shed'))[0],a=areaOnSite('shed');return [f.ox+q.at[0]-a.x+1,f.oy+q.at[1]-a.y-1]}")
            p.evaluate("a=>(" + PUT + ")(...a)", ["Press", *at, 3])
            p.evaluate(OUT)
            p.evaluate(MK)
            p.evaluate(TURN, deg)
            t.same(p.evaluate("siteDoors(areaOnSite('shed'))[0].side"), "left", f"{name}: the door is in the left wall")
            res = []
            # something just outside the door, then further off
            for off in (1.4, 5):
                p.evaluate("([o,d])=>{const q=siteDoors(areaOnSite('shed'))[0],[x,y]=turnedWith(areaOnSite('shed'),[q.at[0]-o,q.at[1]]);putAtAngle(state.instances[0],x,y,d);refreshAll();}", [off, deg])
                out = p.evaluate(CODES)
                p.evaluate(IN)
                res.append([out, p.evaluate(CODES)])
                p.evaluate(OUT)
            p.evaluate("()=>{state.instances=[];state.types=[];state.grid.cells=state.grid.cells.map(v=>v===1?4:v);refreshAll();}")
            # a no go area marked inside, out through the wall by 4 m, over the walkway outside
            p.evaluate(IN)
            p.evaluate("()=>{const f=storeyAt(site.at),q=siteDoors(areaOnSite('shed'))[0],a=areaOnSite('shed'),c=state.grid.cellSize;const x=f.ox+q.at[0]-a.x,y=f.oy+q.at[1]-a.y;trafficEdit().areas=[{id:'ng',kind:'nogo',name:'Dig',x:Math.round((x-4)/c),y:Math.round((y-2)/c),w:Math.round(8/c),h:Math.round(4/c)}];refreshAll();}")
            a = p.evaluate(ACROSS)
            p.evaluate(OUT)
            t.same(a, p.evaluate(ACROSS), f"{name} at {deg}: the no go area is said the same from both sides")
            res.append([k for k, _ in a])
            got[name, deg] = res
            t.same(p.errors, [], "no errors")
        t.same(got[name, 0][:2], [[["reach-in"], ["reach-out"]], [[], []]], f"{name}: only what is right in front of the door is said")
        t.same(len(got[name, 0][2]), 1, f"{name}: and the no go area reaches the walkway: {got[name, 0][2]}")
    for deg in (0, 40, 90):
        t.same(got["notched", deg], got["plain", deg], f"at {deg} degrees a door in a notch is a door like any other")


DOORS = "()=>siteDoors(areaOnSite('shed')).map(d=>[d.side,d.at.map(v=>Math.round(v*100)/100)]).sort()"
# where the press stands on the site, on every storey that has one, and in each saved layout of the ground floor
PRESS = """()=>{const a=areaOnSite('shed'),f=placeOf('shed').storeys[0],c=f.s.grid.cellSize,at=p=>[a.x+p.x*c-f.ox,a.y+p.y*c-f.oy];
  const i=f.s.instances.find(i=>i.typeId==='Press');return [at(i),...f.s.snapshots.map(sn=>at(sn.pos[i.id]))];}"""
# every storey's floor is the building's own shape, with a wall all round and none left inside
TRUE = """()=>{const a=areaOnSite('shed'),m=siteState().grid.cellSize;return placeOf('shed').storeys.map(f=>{const g=f.s.grid,c=g.cellSize,k=shapeKinds(a,f,c);let bad=0;
  for(let y=0;y<g.rows;y++)for(let x=0;x<g.cols;x++)bad+=g.cells[y*g.cols+x]!==[0,1,2][k(x,y)];return bad;});}"""
ALL = "()=>JSON.stringify(serializeProject(),(k,v)=>['savedAt','openPlace'].includes(k)?undefined:v)"


def lived_in(t):
    """the shed with a roller door on the right, a pedestrian door on the left, a press, a saved layout and a level above"""
    p = site(t)
    p.evaluate("()=>{addSiteDoor('shed',28,18,'roller');addSiteDoor('shed',12,18,'pedestrian');}")
    p.evaluate(IN)
    p.evaluate("a=>(" + PUT + ")(...a)", ["Press", 8, 8, 0])
    p.evaluate("()=>{const k=placeOf('shed');saveSnapshot('First');k.storeys.push(makeStorey(areaOnSite('shed'),'Level 1'));}")
    p.wait_for_timeout(300)
    p.evaluate(OUT)
    p.wait_for_timeout(300)
    p.evaluate("()=>{setEditing(true);ui.building='shed';updateSelTools();render();}")
    return p


@check
def shapes_with_an_inside_take_it_along(t):
    p = lived_in(t)
    t.same([p.evaluate(TRUE), p.evaluate(DOORS), p.evaluate(PRESS)], [[0, 0], [["left", [12, 18]], ["right", [28, 18]]], [[18, 18], [18, 18]]], "as it starts")
    seen = [p.evaluate(ALL)]
    for what, a, b, doors in (
        ("pulled by its right corner", (28, 24), (33, 27), [["left", [12, 18]], ["right", [33, 18]]]),
        ("pulled by its left corner", (12, 12), (6, 9), [["left", [6, 18]], ["right", [33, 18]]]),
    ):
        pull(p, a, b)
        t.same([p.evaluate(TRUE), p.evaluate(DOORS), p.evaluate(PRESS)], [[0, 0], doors, [[18, 18], [18, 18]]], what + ": walls and doors go with it, and the press stays, in the saved layout too")
        seen.append(p.evaluate(ALL))
    p.click('#selTools [data-ed="cut"]')
    pull(p, (24, 9), (33, 20))
    t.same([p.evaluate(TRUE), p.evaluate(DOORS), p.evaluate(PRESS)], [[0, 0], [["left", [6, 18]], ["right", [33, 22.5]]], [[18, 18], [18, 18]]], "a corner cut out: the door slides along to where there is wall")
    seen.append(p.evaluate(ALL))
    p.click('#selTools [data-ed="add"]')
    pull(p, (2, 14), (6, 26))
    t.same([p.evaluate(TRUE), p.evaluate(DOORS)[0], p.evaluate(PRESS)[0]], [[0, 0], ["left", [2, 18]], [18, 18]], "a piece added over a door: the door goes to the new outside wall")
    seen.append(p.evaluate(ALL))
    for k in range(3, -1, -1):
        p.keyboard.press("Control+z")
        t.ok(p.evaluate(ALL) == seen[k], f"Undo {4 - k}: exactly as it was, inside and out")
    for k in range(1, 5):
        p.keyboard.press("Control+y")
        t.ok(p.evaluate(ALL) == seen[k], f"Redo {k}: exactly as it was made")
    # kept and opened again
    t.ok(p.evaluate("()=>{const o=JSON.parse(JSON.stringify(serializeProject())),s=deserialize(o);return JSON.stringify(s.traffic.areas[0].cut)===JSON.stringify(areaOnSite('shed').cut)&&readPlaces(o.places)[0].storeys.length===2}"), "it is saved and opens")
    # the saved layout is of the building as it is now
    p.evaluate(IN)
    t.same(p.evaluate("()=>state.snapshots[0].kept.g.slice(0,2).join()===state.grid.cols+','+state.grid.rows"), True, "the saved layout has the new walls")
    t.same(p.errors, [], "no errors")


@check
def shapes_say_what_has_no_room(t):
    p = lived_in(t)
    pull(p, (28, 24), (28, 15))   # 3 m deep: the press is outside it, and no wall on the right is long enough for the 4 m door
    t.ok("1 thing inside is now outside its walls" in said(p) and "1 door or window has no wall" in said(p), "what no longer fits is said: " + said(p))
    p.evaluate(IN)
    codes = p.evaluate("[...new Set(checkLayout().filter(i=>i.severity==='error').map(i=>i.code.split(':')[0]))].sort()")
    t.ok({"floor", "wall-opening"} <= set(codes), "and marked inside: " + str(codes))
    t.same(p.evaluate("state.instances.filter(i=>i.placed).length"), 3, "nothing is taken away")
    p.evaluate(OUT)
    p.keyboard.press("Control+z")
    t.same([p.evaluate(TRUE), p.evaluate(DOORS)], [[0, 0], [["left", [12, 18]], ["right", [28, 18]]]], "Undo puts it back")
    # a layout saved inside after a change is still there once the change is undone
    p.evaluate("()=>{setEditing(true);ui.building='shed';updateSelTools();render();}")
    pull(p, (12, 12), (8, 10))
    p.evaluate(IN)
    p.evaluate("()=>saveSnapshot('Second')")
    p.wait_for_timeout(200)
    p.evaluate(OUT)
    p.keyboard.press("Control+z")
    t.same(p.evaluate("placeOf('shed').storeys[0].s.snapshots.map(s=>s.name)"), ["First", "Second"], "a layout saved since is kept")
    t.same(p.evaluate(PRESS), [[18, 18]] * 3, "with everything in its place on the site")
    t.same(p.errors, [], "no errors")


@check
def shapes_with_an_inside_turned_and_in_traffic(t):
    p = lived_in(t)
    p.evaluate("turnHere(30)")
    mids = "()=>siteDoors(areaOnSite('shed')).map(d=>d.mid.map(v=>Math.round(v*10)/10)).sort()"
    press = "()=>{const a=areaOnSite('shed'),f=placeOf('shed').storeys[0],i=f.s.instances.find(i=>i.typeId==='Press'),c=f.s.grid.cellSize;return turnedWith(a,[a.x+i.x*c-f.ox,a.y+i.y*c-f.oy]).map(v=>Math.round(v*10)/10)}"
    at = p.evaluate(press)
    k = p.evaluate("areaOutline(areaOnSite('shed'))[0]")
    pull(p, k, (k[0] - 5, k[1] - 4))
    a = p.evaluate("areaOnSite('shed')")
    t.ok(a["w"] > 16 and a["h"] >= 12, f"turned, it is pulled bigger: {a['w']} x {a['h']}")
    now = p.evaluate(press)
    t.ok(abs(now[0] - at[0]) < 0.15 and abs(now[1] - at[1]) < 0.15 and p.evaluate(TRUE) == [0, 0], f"and the press stays where it stood: {at} {now}")
    p.keyboard.press("Control+z")
    p.keyboard.press("Control+z")
    # with Traffic's own handles
    was = p.evaluate(ALL)
    p.evaluate("()=>{goTraffic(3);setTool('select');fitZoom();setEditing(true);selectThing('area','shed');}")
    p.wait_for_timeout(300)
    pull(p, (28, 24), (33, 27))
    t.same([p.evaluate(TRUE), p.evaluate(DOORS), p.evaluate(PRESS)[0]], [[0, 0], [["left", [12, 18]], ["right", [33, 18]]], [18, 18]], "pulled in Traffic its inside goes with it as well")
    p.keyboard.press("Control+z")
    t.same([p.evaluate(TRUE), p.evaluate(DOORS)], [[0, 0], [["left", [12, 18]], ["right", [28, 18]]]], "and Undo there puts both back")
    t.same(p.errors, [], "no errors")


@check
def shapes_of_a_floor_drawn_first(t):
    """10.5 by 7.5 m of floor and its walls take 12 by 9 m of the site: the walls stand in from the edge, and still go with it"""
    p = t.page(width=1366, height=768)
    p.evaluate("()=>{const s=blankState();s.name='Works';s.grid=makeRectArea(10.5,7.5,.5,4,true);showState(s,true);drawOutside(60,40,'Shed');}")
    p.wait_for_timeout(300)
    p.evaluate("()=>{if(site.at)backToSite();endZoom();}")
    wall = """()=>{const a=trafficNow().areas[0],f=placeOf(a.id).storeys[0],g=f.s.grid,n=[0,0,0];let x0=1e9,x1=0;g.cells.forEach((v,i)=>{n[v]++;if(v===2){x0=Math.min(x0,i%g.cols);x1=Math.max(x1,i%g.cols);}});
      const y=Math.floor(g.rows/2),row=[...g.cells.slice(y*g.cols,(y+1)*g.cols)].filter(v=>v===2).length;return [a.w,a.h,n[2],row,(x1+1-x0)*g.cellSize];}"""
    was = p.evaluate(wall)
    t.same(was, [12, 9, 76, 2, 11.5], "as it starts")
    ok = p.evaluate("()=>{const a=trafficNow().areas[0],to={...a,w:a.w+4},l=insideMade(a,to);pushUndo();takeInside(a.id,l);trafficEdit();areaHere(a.id).w+=4;refreshAll();return l.length}")
    t.same([ok, p.evaluate(wall)], [1, [16, 9, 92, 2, 15.5]], "4 m wider: one wall each side, none left in the middle")
    p.keyboard.press("Control+z")
    t.same(p.evaluate(wall), was, "and back")
    t.same(p.errors, [], "no errors")
