"""Checks for saved layouts that keep everything (see "Second and third try-outs" in PLAN.md, findings X, Y, AA, AE).

Where v8.1 had the fault too, the same steps run on reference/v8.1.html and v8.1 must show it.
"""
import json
import random
import re

from using import STEP, click_cell, drag_cells, settle, undo

CHECKS = []
OLD = "reference/v8.1.html"
LOAD = """async kind=>{reseed(7);state.types=[];state.instances=[];state.jobs=[];state.rules=[];state.snapshots=[];await loadExample(kind);}"""
# everything about the project that Undo and Restore are about: not the saved layouts, the times or which tool is in hand
PROJECT = """()=>{const o=serialize();delete o.savedAt;delete o.version;delete o.snapshots;delete o.settings.uiMode;delete o.settings.starterCreated;return JSON.parse(JSON.stringify(o));}"""
# the floor on screen with nothing selected or hovered
SCREEN = """()=>{ui.selected=ui.hoverId=null;if(typeof selection!=="undefined")selection.clear();markBase();render();return cv.toDataURL();}"""
# the part of a one-picture sheet that is the drawing
DRAWING = """key=>{const c=composeExportBase({main:key,before:null,title:'T',paths:true,zones:true,grid:true,plan:false,legend:false,clear:false,sizes:false,gaps:true});
  const d=document.createElement('canvas');d.width=c.width;d.height=c.height-108-72-40-34;d.getContext('2d').drawImage(c,0,-180);return d.toDataURL();}"""
WORDS = """o=>{const say=[],f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(s,...r){say.push(String(s));return f.call(this,s,...r);};
  try{composeExport({...exportOpts(),...o});}finally{CanvasRenderingContext2D.prototype.fillText=f;}return say;}"""


def check(fn):
    CHECKS.append(fn)
    return fn


def yard(t, path="index.html", kind="yard"):
    p = t.page(path)
    p.evaluate(LOAD, kind)
    p.evaluate("()=>{state.snapshots=[];openSide(3);refreshAll();evalNow();}")
    settle(p, 200)
    return p


def figures(p):
    return p.evaluate("""()=>{evalNow();const e=ui.lastEval;return {total:e.total,off:e.offTotal,dang:e.dangTotal,clear:e.space.largest,dead:e.space.dead,walk:document.querySelector('#mWalk').textContent,
      area:document.querySelector('#mClear').textContent,placed:document.querySelector('#mPlaced').textContent};}""")


def row(p, k=0):
    return p.locator("#snapList .snap").nth(k)


def look(p, k=0):
    p.evaluate("openSide(5)")
    row(p, k).locator("[data-a=view]").click()
    settle(p, 200)


# what the newcomer did after saving: widen a lane, patch a corner, lose a rack, add a machine and a job
def mess_about(p):
    p.evaluate("openSide(1)")
    p.evaluate("()=>{setMode('paint');ui.paintLayer='cells';ui.paintVal=3;ui.paintShape='rect';}")
    drag_cells(p, (3, 13), (20, 14))
    drag_cells(p, (26, 3), (29, 6))
    p.evaluate("openSide(3)")
    p.evaluate("""()=>{setMode('arrange');const i=state.instances.filter(i=>i.placed&&typeOf(i).placement!=='wall')[0];pick([i.id]);deleteItem(i.id);}""")
    settle(p)
    if p.is_visible("#dlgOk"):
        p.click("#dlgOk")
    p.evaluate("""()=>{pushUndo();const q=LIBRARY.find(q=>q.key==='bench'),ty=libType(q,1.8,1.2,1,'Baler');state.types.push(ty);syncInstances(ty,false);
      autoPlace(state.instances.at(-1).id);const first=state.types[0].id;
      // and one thing moved, to a spot where it still fits
      const m=state.instances.find(i=>i.placed&&!i.pinned&&typeOf(i).placement!=='wall'&&i.typeId!==ty.id);
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[2,0],[0,2]])if(canPlace(m.id,m.x+dx,m.y+dy,m.r)){m.x+=dx;m.y+=dy;break;}
      state.jobs.push({id:'jobx',name:'Bale up',color:'#2563eb',freq:8,loop:false,visible:true,steps:[ty.id,first]});refreshAll();}""")
    settle(p, 200)


@check
def saved_before_stays_as_it_was(t):
    for path in (OLD, "index.html"):
        p = yard(t, path)
        start = p.evaluate(SCREEN)
        if path == OLD:
            p.evaluate("()=>saveSnapshot('Current state (before)',true)")
            snap = p.evaluate("state.snapshots.at(-1).id")
        else:
            p.click("#btnSaveBefore")
            said = p.inner_text("#toast")
            t.ok("Saved as “Current state (before)”" in said and "Saved layouts" in said and "keeps the floor, objects and jobs as they are now" in said, "the message says what was kept: " + said)
            then, sheet, names = figures(p), p.evaluate(DRAWING, "current"), p.evaluate(PROJECT)
            listed = row(p).locator(".small").first.text_content()
        if path == OLD:   # v8.1 has other tools: paint the same squares directly
            p.evaluate("()=>{for(let y=8;y<=10;y++)for(let x=3;x<=20;x++)state.grid.cells[y*state.grid.cols+x]=3;markBase();refreshAll();}")
        else:
            mess_about(p)
        if path == OLD:
            p.evaluate("id=>previewSnapshot(id)", snap)
            settle(p, 200)
            t.ok(p.evaluate(SCREEN) != start, "v8.1: its Before changed with the floor")
            continue
        t.ok(p.evaluate(SCREEN) != start, "the floor on screen has changed")
        now = figures(p)
        look(p)
        t.ok(p.evaluate(SCREEN) == start, "looking at the Before shows the same picture, pixel for pixel")
        t.ok(p.evaluate(DRAWING, "snap:" + p.evaluate("state.snapshots[0].id")) == sheet, "and the sheet draws it the same, pixel for pixel")
        t.same(figures(p), then, "with the figures it had then")
        t.same(row(p).locator(".small").first.text_content().replace(" · same as current", ""), listed.replace(" · same as current", ""), "the list's figures are the same too")
        said = p.inner_text("#previewBanner") + p.inner_text("#pvChanges")
        for words in ("Changed since then", "Taken away:", "Added: Baler", "Keep clear:", "New jobs: Bale up"):
            t.ok(words in said, f"the banner says {words!r}: {said}")
        t.ok("jobs differ" in said and "jobs differ" in row(p).inner_text(), "and that the walking totals aren't like for like")
        t.ok("▼" not in row(p).inner_text() and "▲" not in row(p).inner_text(), "with no bare percentage")
        # nothing can be edited while looking
        before = p.evaluate(PROJECT)
        click_cell(p, 10, 10)
        p.keyboard.press("Delete")
        p.keyboard.press("Control+a")
        p.keyboard.press("ArrowRight")
        p.click("#warnBtn")
        t.same(p.locator("#reviewList button").count(), 0, "the check list offers nothing to do")
        p.evaluate("closeModals()")
        t.same(p.evaluate(PROJECT), before, "nothing changed")
        p.click("#pvExit")
        t.same(figures(p), now, "Back to mine brings today's figures back")
        # the sheet, both sides at one scale
        p.click("#btnExportImg")
        p.wait_for_selector("#exPng", state="visible")
        settle(p, 300)
        t.same(p.evaluate("document.querySelector('#exBefore').selectedOptions[0].textContent"), "Saved: Current state (before)", "the Before is offered")
        words = p.evaluate(WORDS, {})
        for w in ("WHAT CHANGED (Before → After)", "The jobs differ, so the walking totals aren’t like for like."):
            t.ok(any(w in s for s in words), f"the sheet says {w!r}")
        t.ok(any(w.startswith("• Added: Baler") for w in words) and not any(re.match(r"Walking [▼▲]", w) for w in words), "lists the baler and gives no percentage")
        t.ok(any(w.startswith("SIZES AND NUMBERS (Before:") for w in words), "sizes for both sides")
        p.uncheck("#exChanges")
        t.ok("WHAT CHANGED (Before → After)" not in p.evaluate(WORDS, {}), "the list can be switched off")
        p.check("#exChanges")
        p.click("#expModal .mf [data-close]")
        # restore: ask first, everything back in one step
        row(p).locator("[data-a=restore]").click()
        msg = p.inner_text("#dlgMsg")
        t.ok("Added: Baler" in msg and "these changes go" in msg, "asks in plain words: " + msg)
        t.ok(p.is_visible("#dlgOther"), "offers to only move things back")
        p.click("#dlgCancel")
        t.same(p.evaluate(PROJECT), before, "Cancel changes nothing")
        row(p).locator("[data-a=restore]").click()
        p.click("#dlgOk")
        settle(p, 200)
        t.same(p.evaluate(PROJECT), names, "Restore brings everything back as it was")
        t.ok(p.evaluate(SCREEN) == start, "and looks the same")
        t.ok("same as current" in row(p).inner_text() and "like for like" not in row(p).inner_text(), "the list says it is the same")
        undo(p)
        t.same(p.evaluate(PROJECT), before, "one Undo brings today back")
        row(p).locator("[data-a=restore]").click()
        p.click("#dlgOther")
        settle(p, 200)
        t.same(p.evaluate("[state.types.some(t=>t.name==='Baler'),state.jobs.some(j=>j.name==='Bale up')]"), [True, True], "Just move things back keeps what was added")
        t.same(p.evaluate("()=>{const sn=state.snapshots[0];return state.instances.filter(i=>sn.pos[i.id]).every(i=>i.x===sn.pos[i.id].x&&i.y===sn.pos[i.id].y);}"), True, "and moves the rest back")
        # it survives a reload
        p.wait_for_timeout(900)
        p.reload()
        p.wait_for_function("state&&state.snapshots.length")
        p.evaluate("closeModals()")
        p.add_script_tag(content="const pick=ids=>{selection=new Set(ids);ui.selected=ids.at(-1)||null;};")
        look(p)
        t.ok(p.evaluate(SCREEN) == start, "after a reload it still looks the same")


@check
def saved_positions_only_restore_as_before(t):
    """When only positions differ nothing is asked."""
    p = yard(t)
    p.click("#btnSaveBefore")
    was = p.evaluate(PROJECT)
    p.evaluate("()=>{const i=state.instances.find(i=>i.placed&&!i.pinned);pushUndo();i.x+=1;refreshAll();}")
    p.evaluate("openSide(5)")
    row(p).locator("[data-a=restore]").click()
    settle(p)
    t.ok(not p.is_visible("#dlgOk"), "no question")
    t.same(p.evaluate(PROJECT), was, "and it is back")


@check
def saved_undo_never_touches_saved_layouts(t):
    for path in (OLD, "index.html"):
        p = yard(t, path)
        p.evaluate("()=>{undoStack.length=0;const i=state.instances.find(i=>i.placed&&!i.pinned);pushUndo();i.x+=1;refreshAll();saveSnapshot('Before',false);}")
        p.evaluate("()=>{for(let n=0;n<5&&undoStack.length;n++)undo();}")
        left = p.evaluate("state.snapshots.length")
        if path == OLD:
            t.same(left, 0, "v8.1: undo removed the saved layout")
            continue
        t.same(left, 1, "undo to the start keeps it")
        p.evaluate("redo()")
        t.same(p.evaluate("state.snapshots.length"), 1, "redo doesn't double it")
        p.evaluate("openSide(5)")
        steps = p.evaluate("undoStack.length")
        row(p).locator("input").fill("Agreed")
        row(p).locator("input").press("Enter")
        t.same(p.evaluate("[state.snapshots[0].name,undoStack.length]"), ["Agreed", steps], "renaming is not an undo step")
        p.click("#btnSnap")
        p.fill("#dlgInput", "Draft two")
        p.keyboard.press("Enter")
        t.same(p.evaluate("state.snapshots.map(s=>s.name)"), ["Agreed", "Draft two"], "a name is asked for, and Enter saves once")
        p.locator("#toast button", has_text="Rename").click()
        p.fill("#dlgInput", "Second")
        p.click("#dlgOk")
        t.same(p.evaluate("state.snapshots.map(s=>s.name)"), ["Agreed", "Second"], "the message's Rename button")
        row(p).locator("[data-a=del]").click()
        t.ok("Delete saved layout “Agreed”?" in p.inner_text("#dlgMsg"), "asks first")
        p.click("#dlgOk")
        settle(p)
        t.same(p.evaluate("[state.snapshots.map(s=>s.name),undoStack.length]"), [["Second"], steps], "deleted, and not an undo step")
        p.locator("#toast button", has_text="Bring it back").focus()
        p.keyboard.press("Enter")
        t.same(p.evaluate("state.snapshots.map(s=>s.name)"), ["Agreed", "Second"], "brought back in its place, by keyboard")
        t.ok(p.evaluate("undoStack.every(s=>!s.includes('\"kept\"'))"), "undo entries carry no saved layouts")


@check
def saved_example_into_empty_project_can_be_undone(t):
    p = t.page()
    p.evaluate("loadExample('workshop')")
    settle(p, 200)
    t.same(p.evaluate("state.snapshots.length"), 1, "the example brings its own Before")
    p.click("#btnUndo")
    t.same(p.evaluate("[state.snapshots.length,state.types.length]"), [0, 0], "undoing the example takes what came with it")
    p.click("#btnRedo")
    t.same(p.evaluate("[state.snapshots.length,state.types.length>0]"), [1, True], "redo brings both back")
    p.evaluate("()=>saveSnapshot('Mine',false)")
    p.click("#btnUndo")
    t.same(p.evaluate("state.snapshots.map(s=>s.name)"), ["Mine"], "one saved here is never taken away")
    p.click("#btnRedo")
    t.same(sorted(p.evaluate("state.snapshots.map(s=>s.name)")), ["Current state (before 5S)", "Mine"], "both again")


@check
def saved_old_saves_open_and_files_go_back(t):
    old = yard(t, OLD)
    old.evaluate("()=>{saveSnapshot('Before',true);const i=state.instances.find(i=>i.placed&&!i.pinned);i.x+=1;saveSnapshot('Later',true);}")
    text = old.evaluate("JSON.stringify(serialize())")
    want = json.loads(text)["snapshots"]
    p = t.page()
    p.evaluate("s=>loadState(deserialize(JSON.parse(s)),{fit:true})", text)
    p.evaluate("openSide(5)")
    settle(p, 200)
    t.same(p.evaluate("state.snapshots.map(s=>[s.id,s.name,s.created,s.pos,s.v8meta,!!s.kept])"), [[s["id"], s["name"], s["created"], s["pos"], s["v8meta"], False] for s in want], "nothing lost")
    said = row(p).inner_text()
    t.ok("Positions only" in said and "not the floor or jobs" in said, "labelled, and explained: " + said)
    look(p)
    t.ok("positions only" in p.inner_text("#previewBanner"), "the banner says so")
    p.click("#pvApply")
    settle(p)
    t.same(p.evaluate("()=>mapKey(currentMap())===mapKey(posIn(state.snapshots[0]))"), True, "restores as it used to")
    # a file saved here, opened by the version before
    p.evaluate("()=>saveSnapshot('New one',false)")
    mine = p.evaluate("JSON.stringify(serialize())")
    old.evaluate("s=>loadState(deserialize(JSON.parse(s)),{fit:true})", mine)
    t.same(old.evaluate("state.snapshots.map(s=>[s.name,s.pos])"), [[s["name"], s["pos"]] for s in json.loads(mine)["snapshots"]], "it opens there with every saved layout")
    t.same(old.evaluate("[state.instances.length,state.jobs.length]"), p.evaluate("[state.instances.length,state.jobs.length]"), "and the project")


@check
def saved_damaged_data_falls_back(t):
    p = yard(t)
    p.click("#btnSaveBefore")
    text = p.evaluate("JSON.stringify(serialize())")
    breaks = {
        "floor cut short": "k.f=k.f.slice(0,3)", "floor a huge run": "k.f='~1zzzzzzzz.'", "no types": "delete k.types", "types not a list": "k.types=7",
        "silly size": "k.g=[1e9,1e9,.5]", "a shape a huge run": "k.types[0].cells=[[0,0,99999999]]", "jobs damaged": "k.jobs=[{steps:5}]",
        "kept not an object": "o.snapshots[0].kept='x'", "kept null": "o.snapshots[0].kept=null", "bad turn": "o.snapshots[0].pos[Object.keys(o.snapshots[0].pos)[0]].r='a'",
    }
    for what, code in breaks.items():
        got = p.evaluate("""([s,code])=>{const o=JSON.parse(s),k=o.snapshots[0].kept;eval(code);try{const n=deserialize(o);return {kept:!!n.snapshots[0].kept,name:n.snapshots[0].name,
          objects:n.instances.length};}catch(e){return e.message;}}""", [text, code])
        if what == "bad turn":
            t.same(got["kept"], False, what)
            continue
        t.same(got, {"kept": False, "name": "Current state (before)", "objects": json.loads(text) and len(json.loads(text)["instances"])}, f"{what}: the project opens, that layout is positions only")
    t.ok(p.evaluate("s=>!!deserialize(JSON.parse(s)).snapshots[0].kept", text), "an undamaged one is kept")


@check
def saved_twenty_on_the_largest_floor(t):
    p = t.page()
    p.set_default_timeout(20000)   # the heaviest page there is: a busy computer needs longer to answer
    sizes = {}
    for cs, L in ((0.5, 106), (0.1, 21.4)):
        got = p.evaluate("""([cs,L])=>{reseed(5);state.snapshots=[];state.jobs=[];state.rules=[];state.zones=[];state.grid=makeRectArea(L,L,cs,2,true);const g=state.grid;
          for(let n=0;n<300;n++){const x=4+Math.floor(Math.random()*(g.cols-20)),y=4+Math.floor(Math.random()*(g.rows-20)),v=1+Math.floor(Math.random()*4);
            for(let a=0;a<9;a++)for(let b=0;b<3;b++)g.cells[(y+b)*g.cols+x+a]=v;}
          const q=LIBRARY.find(q=>q.key==='bench');state.types=[];state.instances=[];
          for(let k=0;k<30;k++){const ty=libType(q,2,1,4,'Bench '+k,cs);state.types.push(ty);syncInstances(ty,false);}
          state.instances.forEach((i,n)=>Object.assign(i,{x:3+(n%12)*Math.ceil(2.2/cs),y:3+Math.floor(n/12)*Math.ceil(1.3/cs),placed:true}));
          for(let k=0;k<20;k++)saveSnapshot('Layout '+k,true);
          const o=serialize(),all=JSON.stringify(o).length,without=JSON.stringify({...o,snapshots:[]}).length;
          const s0=o.snapshots[0],n=x=>JSON.stringify(x).length;
          return {cols:g.cols,all,without,one:n(s0),kept:n(s0.kept),v8meta:n(s0.v8meta),same:(()=>{const n=deserialize(JSON.parse(JSON.stringify(o))).snapshots[19];
            const s=openKept(n.kept,n.pos);return s.grid.cells.join()===g.cells.join()&&JSON.stringify(s.types.map(t=>[t.cells,t.access,t.wall]))===JSON.stringify(state.types.map(t=>[t.cells,t.access,t.wall]));})()};}""", [cs, L])
        sizes[cs] = got
        t.ok(got["same"], f"{cs} m: floor and shapes come back exactly")
        # v8meta is as earlier versions wrote it, and is most of the size: what is new has to stay small
        t.ok(got["kept"] < 40_000 and got["all"] < 4_900_000, f"{cs} m: 20 saved layouts fit: {got}")
        p.evaluate("()=>{refreshAll();saveNow();}")
        t.same(p.inner_text("#stSave").split(" at ")[0], "Saved in this browser", f"{cs} m: the browser holds it")
    print(f"     note: 20 saved layouts, characters stored: {sizes}", flush=True)
    # no room left: say so, and lose nothing
    p.evaluate("""()=>{let n=0;for(const size of [1e6,1e5,1e4,1e3,100]){const s='x'.repeat(size);try{for(;;)localStorage.setItem('fill'+(n++),s);}catch(e){}}}""")
    p.evaluate("()=>{saveSnapshot('One too many',false);saveSnapshot('And another',false);saveNow();}")
    t.ok(p.inner_text("#stSave").startswith("Not saved"), "the usual message: " + p.inner_text("#stSave"))
    t.same(p.evaluate("[state.snapshots.length,state.snapshots.every(s=>s.kept)]"), [22, True], "everything is still here")


def counted(line):
    """How many objects a line such as 'Moved: 2 × Bin, Press and 6 more moved' stands for."""
    body = line.split(": ", 1)[1]
    more = re.search(r" and (\d+) more [a-z ]+$", body)
    if more:
        body = body[:more.start()]
    return sum(int(m.group(1)) if (m := re.match(r"(\d+) × ", part)) else 1 for part in body.split(", ")) + (int(more.group(1)) if more else 0)


@check
def saved_change_list_matches_changes_made_at_random(t):
    p = yard(t, kind="workshop")
    for seed in range(12):
        rnd = random.Random(seed)
        p.evaluate(LOAD, "workshop")
        p.evaluate("()=>{state.snapshots=[];state.zones=[];saveSnapshot('Before',true);}")
        start = p.evaluate("()=>({cells:[...state.grid.cells],cols:state.grid.cols,rows:state.grid.rows,ids:state.instances.filter(i=>i.placed).map(i=>i.id)})")
        ids = start["ids"][:]
        rnd.shuffle(ids)
        n = len(ids)
        gone = ids[: rnd.randint(0, n // 3)]
        moved = ids[len(gone): len(gone) + rnd.randint(0, n - len(gone))]
        added = rnd.randint(0, 6)
        cells, cols = start["cells"][:], start["cols"]
        for _ in range(rnd.randint(0, 3)):
            v, x, y = rnd.choice([1, 3, 4]), rnd.randrange(2, cols - 6), rnd.randrange(2, start["rows"] - 6)
            for a in range(4):
                for b in range(3):
                    if cells[(y + b) * cols + x + a] in (1, 3, 4):
                        cells[(y + b) * cols + x + a] = v
        p.evaluate("""([gone,moved,added,cells])=>{for(const id of gone){const i=instById(id);if(id.length%2)i.placed=false;else state.instances=state.instances.filter(x=>x!==i);}
          for(const id of moved)instById(id).x+=3;
          for(let k=0;k<added;k++)state.instances.push({id:'new'+k,typeId:state.types[k%state.types.length].id,x:3+k,y:3,r:0,placed:true,pinned:false});
          state.grid.cells.set(cells);refreshAll();}""", [gone, moved, added, cells])
        lines = p.evaluate("changeLines('snap:'+state.snapshots[0].id,'current')")

        def total(head):
            return sum(counted(x) for x in lines if x.startswith(head + ": "))

        t.same([total("Added"), total("Taken away"), total("Moved")], [added, len(gone), len(moved)], f"seed {seed}: objects {lines}")
        cs = 0.5
        for name, vals in (("Green walkway", (4,)), ("Keep clear", (3,)), ("Floor inside the room", (1, 3, 4))):
            a, b = (sum(c in vals for c in floor) * cs * cs for floor in (start["cells"], cells))
            said = [x for x in lines if x.startswith(name + ":")]
            if a != b:
                t.same(said, [f"{name}: {a:g} → {b:g} m²"], f"seed {seed}: {name}")
            elif any((c in vals) != (d in vals) for c, d in zip(start["cells"], cells)) and name != "Floor inside the room":
                t.same(said, [f"{name}: moved, still {a:g} m²"], f"seed {seed}: {name} moved")
            else:
                t.same(said, [], f"seed {seed}: {name} untouched")
        if not (gone or moved or added or cells != start["cells"]):
            t.same(lines, ["Nothing has changed."], f"seed {seed}")
    p.evaluate("()=>{state.instances.forEach(i=>{i.x+=1;});refreshAll();}")
    lines = p.evaluate("changeLines('snap:'+state.snapshots[0].id,'current')")
    t.ok(any(re.search(r" and \d+ more moved$", x) for x in lines), f"a long list is cut off and says so: {lines}")


@check
def saved_change_list_other_kinds(t):
    p = yard(t, kind="workshop")
    p.evaluate("()=>{state.snapshots=[];saveSnapshot('Before',true);}")
    saved = p.evaluate(PROJECT)
    lines = p.evaluate("""()=>{const i=state.instances.find(i=>i.placed&&typeOf(i).placement!=='wall');i.label='Big one';i.r=(i.r+1)%4;
      state.jobs[0].freq+=1;state.jobs.splice(1,1);state.settings.aisle=1.5;state.rules.push({id:'r',a:state.types[0].id,b:state.types[1].id,kind:'near',dist:2});
      state.zones.push({id:'z',name:'Wet bay',color:'#0ea5e9'});for(let k=0;k<8;k++)state.grid.zones[state.grid.cols*3+3+k]=state.zones.length;refreshAll();
      return changeLines('snap:'+state.snapshots[0].id,'current');}""")
    text = "\n".join(lines)
    for words in ("Named area added: Wet bay (2 m²)", "Turned: Big one", "is now Big one", "Jobs changed:", "how often", "Jobs taken away:", "Placement rules changed", "Walking settings changed"):
        t.ok(words in text, f"says {words!r}: {text}")
    # a new floor with other squares, compared and restored
    p.evaluate("()=>{pushUndo();resizeTypes(0.25);state.grid=makeRectArea(9,7,0.25,1,true);state.instances.forEach(i=>i.placed=false);refreshAll();evalNow();}")
    text = "\n".join(p.evaluate("changeLines('snap:'+state.snapshots[0].id,'current')"))
    t.ok("Grid squares: 0.5 m → 0.25 m" in text and "Room: " in text and "Taken away:" in text, text)
    look(p)
    t.ok(p.evaluate("cv.style.width") == p.evaluate("openKept(state.snapshots[0].kept,state.snapshots[0].pos).grid.cols*ui.px+'px'"), "drawn at its own size")
    p.click("#pvExit")
    t.same(p.evaluate("cv.style.width===state.grid.cols*ui.px+'px'"), True, "and back to today's")
    words = p.evaluate("""()=>composeExport({title:'T',main:'current',before:'snap:'+state.snapshots[0].id,paths:true,zones:true,grid:true,plan:false,legend:true,clear:true,sizes:true,gaps:true,changes:true}).width""")
    t.ok(words >= 1100, "the two floors go on one sheet")
    p.click("#pvExit") if p.is_visible("#pvExit") else None
    row(p).locator("[data-a=restore]").click()
    p.click("#dlgOk")
    settle(p, 200)
    t.same(p.evaluate(PROJECT), saved, "restored: the squares, floor and all")


@check
def saved_two_tabs(t):
    a = yard(t)
    a.click("#btnSaveBefore")
    # wait for the save itself: it can take longer than any set time on a busy computer
    a.wait_for_function("Object.entries(localStorage).some(([k,v])=>k.startsWith('5s-layout-project-')&&v.includes('Current state (before)'))", timeout=20000)
    b = a.context.new_page()
    b.errors = []
    b.on("pageerror", lambda e: b.errors.append(str(e)))
    b.goto(a.url)
    b.wait_for_function("state&&state.snapshots.length")
    b.evaluate("closeModals()")
    t.same(b.evaluate("!!state.snapshots[0].kept"), True, "the other tab reads it whole")
    b.wait_for_timeout(900)
    t.ok(not a.is_visible("#tabBar") and not b.is_visible("#tabBar"), "opening it twice is no change")
    b.evaluate("openSide(5)")
    b.click("#btnSnap")
    b.click("#dlgOk")
    a.wait_for_selector("#tabBar", state="visible", timeout=20000)
    t.ok(a.is_visible("#tabBar"), "saving a layout in one tab warns the other")
    a.click("#tabUse")
    a.wait_for_timeout(300)
    if a.is_visible("#dlgOk"):
        a.click("#dlgOk")
    t.same(a.evaluate("state.snapshots.length"), 2, "and it can take that version")
    t.same(b.errors, [], "no errors in the second tab")


@check
def saved_layout_in_a_lesson(t):
    p = yard(t)
    p.evaluate("()=>saveSnapshot('Mine',false)")
    p.evaluate("()=>{tutStart('space');}")
    p.evaluate("()=>{openSide(3);const q=LIBRARY.find(q=>q.key==='bench'),ty=libType(q,2,1,1,'Bench');state.types.push(ty);syncInstances(ty,false);Object.assign(state.instances.at(-1),{x:8,y:8,placed:true});refreshAll();}")
    p.click("#btnSaveBefore")
    t.same(p.evaluate("state.snapshots.map(s=>!!s.kept)"), [True], "the lesson's Before keeps everything")
    p.evaluate("tutEnd(true)")
    t.same(p.evaluate("state.snapshots.map(s=>[s.name,!!s.kept])"), [["Mine", True]], "your own project comes back with its layouts")


@check
def saved_rough_sheet_does_not_say_no_jobs(t):
    p = t.page()
    p.evaluate("async()=>{await loadExample('workshop');}")
    said = """()=>{const out=[],f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(s,...r){out.push(String(s));return f.call(this,s,...r);};
      try{const o=exportOpts();composeExport({...o,main:'current',before:''});}finally{CanvasRenderingContext2D.prototype.fillText=f;}return out;}"""
    put = "()=>{const [a,b]=state.instances.filter(i=>i.placed&&typeOf(i).placement!=='wall');Object.assign(a,{x:b.x,y:b.y});refreshAll();}"
    p.evaluate(put)
    words = p.evaluate(said)
    t.ok(any("Draft" in w for w in words), "it is a rough draft")
    t.ok("No jobs" not in words and any(w.startswith("Walking figures left out") for w in words), f"says they are left out: {words[:6]}")
    p.evaluate("()=>{state.jobs=[];refreshAll();}")
    words = p.evaluate(said)
    t.ok(not any("alking" in w for w in words) and any(w.startswith("Draft") for w in words), f"and with no jobs there is no talk of walking: {words[:6]}")
