"""The before-and-after sheet lets the person make their case, a sheet can be of one bay, and storeys come and go with Undo (try-outs round 10)."""
from angles import floor

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


# what is written on the sheet: [words, size of the lettering, colour]
SAID = """o=>{const out=[],C=CanvasRenderingContext2D.prototype,f=C.fillText;C.fillText=function(s,...r){out.push([String(s),parseFloat(this.font.replace(/^[^\\d]*(\\d+ )?/,'')),this.fillStyle]);return f.call(this,s,...r);};
  try{composeExport({...exportOpts(),sheet:'layout',...o});}finally{C.fillText=f;}return out;}"""
# a closed room 6 x 6 m of painted walls with a roller door and a bench, saved, and then the bench moved
ROOM = """name=>{const s=blankProject();s.grid=makeRectArea(6,6,.5,4,true);showState(s,true);
  const add=(k,x,y)=>{const q=LIBRARY.find(p=>p.key===k),t=libType(q,q.w,q.d,1,q.name);state.types.push(t);syncInstances(t,false);const i=state.instances.at(-1);i.placed=true;putAt(i,x,y,0);};
  add('roller',6,17);add('bench',5,5);refreshAll();saveSnapshot(name,true);putAt(state.instances[1],9,5,0);refreshAll();return 'snap:'+state.snapshots[0].id;}"""
# into the workshop of the example site, as it was saved, with two racks more in the bay for parts
SHOP = """async()=>{await loadExampleSite();openPlace(state.traffic.areas.find(a=>a.kind==='building').id);endZoom();setMode('arrange');ui.view='layout';saveSnapshot('Before the racks',true);
  const r=state.instances.filter(i=>/Rack/.test(typeOf(i).name)),t=typeOf(r[0]);t.qty+=2;syncInstances(t,false);
  state.instances.filter(i=>i.typeId===t.id&&!i.placed).forEach((i,k)=>{i.placed=true;putAt(i,r[k].x,r[0].y-8,r[0].r);});refreshAll();}"""
RACKS = "()=>{goBay(baysHere().find(b=>/racks/i.test(b.box.name)).ref);endZoom();}"
STOREYS = "()=>[placeOf(site.at.area).storeys.map(f=>f.name),storeyAt(site.at).name,state.instances.length,ui.focus&&bayBox().name]"


@check
def case_sheet_leads_with_what_the_person_says(t):
    p = t.page()
    was = p.evaluate(ROOM, "Before")
    p.evaluate("openExport()")
    said = p.evaluate(SAID, {"before": was})
    t.same([s for s in said if s[1] > 18 and s[0] != "Untitled work area"], [], "nothing typed: nothing in large type but the title")
    t.ok(not any(s[2] in ("#86efac", "#fca5a5", "#fcd34d") for s in said), "and nothing in green, red or amber at the top")
    t.ok(any("Largest clear area: 24 m², the same" in s[0] for s in said), f"the figures are in the list: {[s[0] for s in said if 'clear area' in s[0]]}")
    high = "o=>composeExport({...exportOpts(),...o}).height"
    plain = p.evaluate(high, {"before": was})
    p.fill("#exSay", "The bench is out of the way of the car")
    t.ok(any(s[0] == "The bench is out of the way of the car" and s[1] == 24 for s in p.evaluate(SAID, {"before": was})), "their own line, large")
    t.ok(p.evaluate(high, {"before": was}) > plain, "it has a place of its own")
    p.evaluate("()=>{closeModals();openExport();}")
    t.same(p.input_value("#exSay"), "The bench is out of the way of the car", "still there the next time")
    p.evaluate("()=>{closeModals();freshProject();showState(blankProject(),true);openExport();}")
    t.same(p.input_value("#exSay"), "", "but not in another project")


@check
def case_sheet_calls_the_sides_by_their_names(t):
    p = t.page()
    sides = "([a,b])=>sheetSides(a,b).map(s=>s.full)"
    was = p.evaluate(ROOM, "Bench at back")
    t.same(p.evaluate(sides, [was, "current"]), ["Bench at back", "Current layout"], "two choices")
    p.evaluate("openExport()")
    said = [s[0] for s in p.evaluate(SAID, {"before": was})]
    t.ok("WHAT CHANGED (Bench at back → Current layout)" in said and not any("Before" in s or "After" in s for s in said), "no Before and After anywhere")
    p.evaluate("()=>saveSnapshot('Bench at side',true)")
    other = "snap:" + p.evaluate("state.snapshots[1].id")
    t.same(p.evaluate(sides, [was, other]), ["Bench at back", "Bench at side"], "two saved ones")
    for name, want in (("Before", ["Before", "After: Current layout"]), ("Layout 1", ["Before: Layout 1", "After: Current layout"]), ("Before the racks", ["Before: Before the racks", "After: Current layout"])):
        p.evaluate("n=>{state.snapshots[0].name=n;}", name)
        t.same(p.evaluate(sides, [was, "current"]), want, name)
    p.evaluate("()=>{state.snapshots[0].name='Before';}")
    t.same(p.evaluate(sides, [was, other]), ["Before", "Bench at side"], "a before, and a choice with a name")


@check
def case_sheet_counts_walls_and_fences_as_they_are(t):
    p = t.page()
    was = p.evaluate(ROOM, "Bench at back")
    lines = "k=>changeLines(k,'current')"
    t.ok(p.evaluate("()=>paintedToLines()") > 0, "the painted walls become lines, as when the wall tool is used")
    t.same(p.evaluate(lines, was), ["Moved: Workbench (2 m)"], "which changes nothing")
    p.evaluate("()=>{const l=(a,b)=>state.grid.lines.push({id:uid(),a,b,t:.1,fence:true});l([2,9],[2,10.5]);l([2,10.5],[9,10.5]);l([9,10.5],[9,9]);layWalls();markBase();refreshAll();}")
    got = p.evaluate(lines, was)
    t.same(got, ["Walls and blocked: 13 → 14 m²", "Moved: Workbench (2 m)"], "10 m of fence 0.1 m thick is 1 m², not every square it touches")
    # over floor, at an angle: what the wall gains, the floor loses
    p.evaluate("()=>{state.grid.lines.push({id:uid(),a:[3,5],b:[6,8],t:.2});layWalls();markBase();}")
    a = p.evaluate("()=>floorKinds()")
    t.ok(abs(a["1"] - (36 - 3 * 2 ** 0.5 * 0.2)) < 1e-6, f"a slanting wall: {a}")
    # two across each other count once where they cross
    bare = p.evaluate("()=>{state.grid.lines=[];layWalls();markBase();return floorKinds()[1];}")
    p.evaluate("()=>{state.grid.lines=[{id:'a',a:[3,5],b:[6,5],t:.2},{id:'b',a:[4.5,3.5],b:[4.5,6.5],t:.2}];layWalls();markBase();}")
    t.ok(abs(bare - p.evaluate("()=>floorKinds()[1]") - (3 * 0.2 * 2 - 0.04)) < 1e-6, "crossing walls")
    t.same(p.errors, [], "no errors")


@check
def case_sheet_draws_a_door_one_way(t):
    p = t.page()
    p.evaluate(ROOM, "Painted")
    # how many edges are drawn across the door between its two ends
    panes = """()=>{const c=document.createElement('canvas'),px=20;c.width=state.grid.cols*px;c.height=state.grid.rows*px;const G=c.getContext('2d');G.fillStyle='#fff';G.fillRect(0,0,c.width,c.height);
      drawOpenings(G,px,{items:itemsFor(null,false)});const d=G.getImageData(6*px+6,Math.round(17.5*px),8*px-12,1).data;let n=0;for(let i=4;i<d.length;i+=4)if(Math.abs(d[i]-d[i-4])>8)n++;return n;}"""
    painted = p.evaluate(panes)
    p.evaluate("()=>{paintedToLines();refreshAll();}")
    t.same([painted, p.evaluate(panes)], [0, 0], "one piece in a painted wall, and in the same wall as a line")


@check
def case_sheet_names_and_triangles(t):
    p = t.page(width=1280, height=720)
    p.evaluate(SHOP)
    over = """()=>{const got=[],was=textPlate;let left;textPlate=(G,s,x,y,...r)=>{if(s==='Parts racks'){G.font='700 11px Segoe UI, Arial, sans-serif';const w=G.measureText(s).width+8;got.push([x-w/2,y-8,x+w/2,y+8]);}return was(G,s,x,y,...r);};
      const c=document.createElement('canvas'),px=16,items=itemsFor(null,false);c.width=c.height=1500;try{drawScene(c.getContext('2d'),px,{items,traffic:'full',zones:true});}finally{textPlate=was;}
      return [got.length,items.filter(i=>{const b=bodyRound(i).map(v=>v*px),q=got[0];return q[0]<b[2]&&q[2]>b[0]&&q[1]<b[3]&&q[3]>b[1];}).length];}"""
    t.same(p.evaluate(over), [1, 0], "the bay's name is written once, and over nothing")
    p.evaluate("openExport()")
    said = [s[0] for s in p.evaluate(SAID, {})]
    t.ok("Something to look at" in said and "MARKED WITH A TRIANGLE" in said and any("stands away from any wall" in s for s in said), "the triangle is in the key, and what it is about is written out")
    p.evaluate("()=>{closeModals();state.instances=state.instances.filter(i=>!/Rack/.test(typeOf(i).name));refreshAll();openExport();}")
    t.ok("Something to look at" not in [s[0] for s in p.evaluate(SAID, {"before": None})], "with no triangle, neither is there")


@check
def case_sheet_of_one_bay(t):
    p = t.page(width=1280, height=720)
    p.evaluate(SHOP)
    p.evaluate("openExport()")
    t.same([p.input_value("#exPart"), p.evaluate("$('#sendWhat').selectedOptions[0].text")], ["", "The whole plan"], "no bay open: all of it")
    p.evaluate("closeModals()")
    p.evaluate(RACKS)
    p.evaluate("()=>{openExport();$('#exSheet').value='layout';}")
    t.same(p.evaluate("['#exPart','#sendWhat'].map(q=>$(q).selectedOptions[0].text)"), ["This bay: Parts racks", "This bay: Parts racks, with what is in it"], "a bay open: that one")
    said = [s[0] for s in p.evaluate(SAID, {})]
    for words in ("Parts racks only, part of Workshop", "Parts racks 10 × 5 m · 3 things in it", "Parts racks 10 × 5 m · 5 things in it", "• Things in it: 3 → 5", "• Added: 2 × Racking", "Racking ×3 → ×5"):
        t.ok(words in said, f"{words}: {said[:12]}")
    t.ok(not any("Ute in for service" in s and "×" in s for s in said), "the list has only what is in the bay")
    # a change elsewhere is owned up to
    p.evaluate("()=>{state.instances.find(i=>/Ute/.test(typeOf(i).name)).x-=1;refreshAll();}")
    t.ok(any("other changes on the plan" in s[0] for s in p.evaluate(SAID, {})), "changes outside it are said to be there")
    # sent and taken in: a bay with its name and the five racks, where they were in it
    got = p.evaluate("()=>{const f=whatCame(readShared(JSON.stringify(shareData(packed(sendList[+$('#sendWhat').value]))))).list[0];return [f.name,f.bays.map(b=>[b.name,b.box.w,b.box.h]),f.things.map(q=>q.m)];}")
    t.same(got, ["Parts racks", [["Parts racks", 10, 5]], [[-3.5, 2], [-0.5, 2], [2.5, 2], [-3.5, -2], [-0.5, -2]]], "sent as a bay")
    t.same(p.errors, [], "no errors")


@check
def case_sheet_of_a_painted_or_turned_bay(t):
    p = floor(t, 30, 20)
    p.evaluate("()=>{mk('bin',7,7,0,{w:1,d:1});mk('bin',20,15,0,{w:1,d:1});refreshAll();saveSnapshot('Bins only',true);}")
    bay = "([n,x,y,w,h,turn])=>{const q=tidyBox({x:x*2,y:y*2,w:w*2,h:h*2,turn});addBay(boxSquares(q),n,[],null,q);closeBayCard();return state.zones.at(-1).id;}"
    for name, x, turn in (("Straight", 5, 0), ("Turned", 17, 30)):
        z = p.evaluate(bay, [name, x, 5 if not turn else 12, 6, 5, turn])
        p.evaluate("z=>{goBay({kind:'zone',id:z});endZoom();openExport();}", z)
        said = [s[0] for s in p.evaluate(SAID, {"before": p.evaluate("'snap:'+state.snapshots[0].id")})]
        t.ok(f"{name} 6 × 5 m · 1 thing in it" in said and f"{name} 6 × 5 m · 1 thing in it · not marked out as a bay in this layout" in said, f"{name}: both sides, one from before it was marked out: {said[:10]}")
        p.evaluate("()=>{closeModals();lookCloser(null);endZoom();}")
    t.same(p.errors, [], "no errors")


@check
def case_storey_buttons_can_be_reached(t):
    for w, h in ((1280, 720), (1366, 768), (1920, 960), (390, 844)):
        p = t.page(width=w, height=h)
        p.evaluate(SHOP)
        p.wait_for_timeout(200)
        t.same(p.inner_text("#storeyAdd").strip(), "Add a storey", f"{w}: said in words")
        p.click("#storeyAdd")
        p.wait_for_timeout(500)
        cut = "()=>['#storeyName','#storeyDrop','#storeyAdd'].filter(q=>{const b=$(q),r=b.getBoundingClientRect(),e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !r.width||r.right>innerWidth||!b.contains(e);})"
        t.same(p.evaluate(cut), [], f"{w}: on the new storey, all three are there and on top")
        t.same(p.inner_text("#storeyDrop").strip(), "Remove Level 1", f"{w}: it says which goes")
        p.click("#storeySeg button:first-child")
        p.wait_for_timeout(500)
        t.same([p.is_visible("#storeyDrop"), p.is_visible("#storeyName")], [False, True], f"{w}: the ground floor, in use, is not offered for removal")
        t.same(p.evaluate("()=>removeStorey().then(()=>placeOf(site.at.area).storeys.length)"), 2, f"{w}: nor taken any other way")


@check
def case_storey_undo(t):
    p = t.page(width=1280, height=720)
    p.evaluate(SHOP)
    p.evaluate(RACKS)
    n = p.evaluate("undoStack.length")
    start = p.evaluate(STOREYS)
    p.click("#storeyAdd")
    p.wait_for_timeout(400)
    t.same([p.evaluate("undoStack.length"), p.evaluate(STOREYS)], [n + 1, [["Ground", "Level 1"], "Level 1", 0, None]], "added, in one step")
    p.click("#btnUndo")
    t.same(p.evaluate(STOREYS), start, "Undo takes it away, back in the bay")
    p.click("#btnRedo")
    t.same(p.evaluate(STOREYS), [["Ground", "Level 1"], "Level 1", 0, None], "and Redo brings it again")
    # something put on it, then the storey removed: all of it comes back, and the step before still works
    p.evaluate("()=>{pushUndo();const q=LIBRARY.find(k=>k.key==='bench'),y=libType(q,q.w,q.d,1,q.name);state.types.push(y);syncInstances(y,false);const i=state.instances.at(-1);i.placed=true;putAt(i,10,10,0);refreshAll();}")
    p.click("#storeyDrop")
    t.ok("1 object" in p.inner_text("#dlgMsg"), "it asks when there is something on it")
    p.click("#dlgOk")
    p.wait_for_function("placeOf(site.at.area).storeys.length===1")
    p.click("#btnUndo")
    t.same(p.evaluate(STOREYS), [["Ground", "Level 1"], "Level 1", 1, None], "back with what was on it")
    p.click("#btnRedo")
    t.same(p.evaluate(STOREYS)[0], ["Ground"], "Redo removes it")
    p.click("#btnUndo")
    p.click("#btnUndo")
    t.same(p.evaluate(STOREYS), [["Ground", "Level 1"], "Level 1", 0, None], "the bench goes, a step of its own")
    p.click("#btnUndo")
    t.same(p.evaluate(STOREYS)[:3], start[:3], "then the storey")
    # from the site as well
    p.evaluate("()=>{redo();endZoom();backToSite();endZoom();undo();}")
    t.same(p.evaluate(STOREYS)[:2], [["Ground"], "Ground"], "undone from the site, it goes there")
    p.evaluate("()=>{dropHistory();}")
    t.same(p.evaluate("storeySteps.size"), 0, "nothing is kept that no step names")
    t.same(p.errors, [], "no errors")


@check
def case_saved_layout_is_not_taken_for_the_present(t):
    p = t.page(width=1280, height=720)
    p.evaluate(ROOM, "Current state")
    p.evaluate("()=>previewSnapshot(state.snapshots[0].id)")
    p.wait_for_timeout(200)
    t.ok(p.inner_text("#previewText").startswith("Saved copy, not your plan now"), p.inner_text("#previewText"))
    t.ok("“Current state”, saved" in p.inner_text("#pvChanges"), "its name in full above the floor")
