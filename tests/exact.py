"""True positions, step by step (PLAN.md, e0 to e7): a project from a newer version is left alone.

    python tests/check.py true_place
"""
import json

from projects import (OLD_KEY, PREFIX, bar, example, menu, names, note, open_list, profile, ready, reload, rename, row_button,
                      settle, start_lesson, tab, two_tabs)

CHECKS = []
SAYS = "Made with a newer version. Update to open it."
NEWER_KEY = PREFIX + "newer"


def check(fn):
    CHECKS.append(fn)
    return fn


# ---------- e0: made with a newer version ----------
def newer_data(t, name="From next year", **more):
    p = t.page()
    example(p)
    return {**p.evaluate("()=>serializeProject()"), "name": name, "needs": 2, **more}


def entry(data, changed=4102444800000):
    """As it is kept in the browser, changed later than anything else here."""
    return json.dumps({"rev": "theirs", "changed": changed, "data": data}, separators=(",", ":"))


def raw(p, key=NEWER_KEY):
    return p.evaluate("k=>localStorage.getItem(k)", key)


def dialog_words(p):
    p.wait_for_selector("#dlgModal:not(.hidden)")
    return p.inner_text("#dlgModal")


@check
def true_place_newer_project_is_left_alone(t):
    """On start, from the list and by copying: said plainly each time, and not a byte of it changes."""
    for what, data in (("a usual one", newer_data(t)), ("one with parts this version can't know", {"app": "5S Layout Planner", "name": "From next year", "needs": 2, "places": {"a": 1}, "instances": 5}),
                       ("one that says so on a floor inside it", newer_data(t, needs=None, places=[{"area": "a", "storeys": [{"id": "g", "floor": {"needs": 7}}]}]))):
        kept = entry(data)
        p = tab(t, profile(t, {NEWER_KEY: kept}), wait=False)
        ready(p, shut=False)
        words = dialog_words(p)
        t.ok(SAYS in words and "“From next year” has been left as it is" in words, f"{what}: said on start: {words!r}")
        p.click("#dlgOk")
        t.same([p.evaluate("state.name"), p.evaluate("state.instances.length")], ["Untitled work area", 0], f"{what}: an empty floor opens instead")
        rename(p, "Mine")
        settle(p)
        t.ok(note(p).startswith("Saved in this browser at"), f"{what}: work here is saved: {note(p)}")
        row = next(r for r in open_list(p) if r["name"] == "From next year")
        t.ok(SAYS in row["text"] and row["buttons"] == ["Delete"], f"{what}: the list says so and offers no Open or Copy: {row}")
        p.evaluate("()=>{openProject('newer');}")
        p.wait_for_function("w=>document.querySelector('#toast').textContent===w", arg=SAYS)
        p.evaluate("copyProject('newer')")
        t.same(p.evaluate("storeProject('newer',serializeProject()).status"), "fail", f"{what}: even a save sent straight at it is refused")
        p.evaluate("held.clear()")
        p.keyboard.press("Escape")
        rename(p, "Mine again")
        settle(p)
        t.same([p.evaluate("state.name"), raw(p) == kept, names(p) if "grid" in data else 0], ["Mine again", True, ["From next year", "Mine again"] if "grid" in data else 0], f"{what}: unchanged, and there is no copy")
        # with this tab's own project to go back to there is nothing to say; a new tab meets the newer one first again
        reload(p)
        t.same([p.evaluate("state.name"), p.is_visible("#dlgModal")], ["Mine again", False], f"{what}: this tab comes back to its own")
        q = tab(t, p.context, wait=False)
        ready(q, shut=False)
        t.ok(SAYS in dialog_words(q) and "“Mine again” is open instead" in q.inner_text("#dlgModal"), f"{what}: said when another one opens instead")
        settle(q)
        t.same(raw(q), kept, f"{what}: still unchanged")
        # an older version's list knows nothing about this
        q.evaluate("k=>{const o=JSON.parse(localStorage.getItem(k));o.projects.forEach(x=>delete x.newer);localStorage.setItem(k,JSON.stringify(o));}", "5s-layout-projects")
        t.ok(q.evaluate("listProjects().find(x=>x.id==='newer').newer"), f"{what}: a list written by an older version is not believed")


@check
def true_place_newer_project_from_another_tab(t):
    """The open project is saved by a newer version in another tab: this tab stops, and can only keep its own as a copy."""
    ctx, a, b = two_tabs(t)
    key = a.evaluate("PROJECT_PREFIX+proj.id")
    kept = entry({**a.evaluate("()=>serializeProject()"), "name": "Moved on", "needs": 2})
    rename(b, "Typed here")   # waiting to be saved as the other one lands
    a.evaluate("([k,v])=>localStorage.setItem(k,v)", [key, kept])
    settle(b)
    t.same([bar(b), raw(b, key) == kept], [True, True], "it stops saving")
    t.ok(b.inner_text("#tabText").endswith(SAYS) and not b.is_visible("#tabUse") and b.is_visible("#tabCopy"), f"says why, with one way on: {b.inner_text('#tabBar')}")
    b.evaluate("()=>{useOtherVersion();}")   # not waited for: it asks first
    if b.is_visible("#dlgModal"):
        b.click("#dlgOk")
    rename(b, "Typed again")
    settle(b)
    t.same([raw(b, key) == kept, bar(b), b.evaluate("state.name")], [True, True, "Typed again"], "asking for that version all the same changes nothing")
    b.click("#tabCopy")
    settle(b)
    t.same([raw(b, key) == kept, bar(b), names(b)], [True, False, ["Moved on", "Typed again (copy)"]], "its own work is kept as a project of its own")
    # one that is only damaged is not taken on either: the tab used to go on and save over it
    ctx, a, b = two_tabs(t)
    key = a.evaluate("PROJECT_PREFIX+proj.id")
    hurt = entry({"app": "5S Layout Planner", "name": "Hurt", "grid": {}})
    a.evaluate("([k,v])=>localStorage.setItem(k,v)", [key, hurt])
    b.wait_for_selector("#tabUse")
    b.click("#tabUse")
    settle(b)
    rename(b, "After")
    settle(b)
    t.same([raw(b, key) == hurt, bar(b)], [True, True], "a damaged version from another tab is not saved over")


@check
def true_place_newer_file_old_save_and_lesson_copy(t):
    data = newer_data(t)
    p = tab(t, profile(t))
    example(p, "yard")
    before = p.evaluate("()=>contentOf(serializeProject())")
    p.set_input_files("#fileInput", {"name": "next.json", "mimeType": "application/json", "buffer": json.dumps(data).encode()})
    t.ok(SAYS in dialog_words(p), "a file says so")
    p.click("#dlgOk")
    settle(p)
    t.same([p.evaluate("()=>contentOf(serializeProject())") == before, len(names(p))], [True, 1], "and the open project stays as it was")
    # the single save of earlier versions, should a newer one ever write there
    old = json.dumps(data)
    q = tab(t, profile(t, {OLD_KEY: old}), wait=False)
    ready(q, shut=False)
    t.ok(SAYS in dialog_words(q), "the old single save says so")
    q.click("#dlgOk")
    rename(q, "New work")
    settle(q)
    t.same([raw(q, OLD_KEY) == old, names(q)], [True, ["New work"]], "and is neither changed nor copied")
    t.same([r["buttons"] for r in open_list(q) if r["name"] == "From next year"], [[]], "the list offers nothing for it")
    # the copy put by for a lesson
    start_lesson(p)
    p.evaluate("()=>{const o=JSON.parse(sessionStorage.getItem(LESSON_RECOVERY));o.needs=2;sessionStorage.setItem(LESSON_RECOVERY,JSON.stringify(o));}")
    reload(p)
    p.click("button:has-text('Bring back the project you had before the lesson')")
    p.wait_for_function("w=>document.querySelector('#toast').textContent===w", arg=SAYS)
    settle(p)
    t.same([len(names(p)), p.evaluate("()=>contentOf(serializeProject())") == before], [1, True], "the copy put by for a lesson says so, and nothing is made of it")


@check
def true_place_what_this_version_understands_opens(t):
    kept = entry(newer_data(t, "This year", needs=1))
    p = tab(t, profile(t, {NEWER_KEY: kept}))
    t.same([p.evaluate("state.name"), p.evaluate("state.instances.length>0")], ["This year", True], "a number this version knows opens as usual")
    t.same(p.evaluate("[0,1,null,undefined,2,1.5,'2','x',NaN].map(tooNew)"), [False, False, False, False, True, True, True, True, True], "anything else in its place is not guessed at")
    t.same(p.evaluate("()=>'needs' in serializeProject()"), False, "and it is not written yet")


# ---------- e1: a true place beside the squares ----------
# one bench 1.2 x 0.6 m on half-metre squares, 13 cm right of and 7 cm below where its squares would put it
BENCH = """()=>{state.types=[];state.instances=[];state.jobs=[];state.snapshots=[];state.grid=makeRectArea(12,8,0.5,4,true);
  const t=libType(LIBRARY.find(l=>l.key==='bench'),1.2,0.6,1,'Bench');state.types.push(t);syncInstances(t,false);
  const it=state.instances[0];Object.assign(it,{x:8,y:8,r:0,placed:true});const b=trueBoxes(t,it,0.5)[0];
  window.off=(i=state.instances[0])=>{const m=trueAt(i);if(!m)return null;const b=trueBoxes(typeOf(i),i,state.grid.cellSize)[0];return [m.x-b.x0,m.y-b.y0].map(v=>Math.round(v*1e4)/1e4);};
  setTrueAt(it,b.x0+0.13,b.y0+0.07);refreshAll();return off();}"""
OFF = [0.13, 0.07]


@check
def true_place_is_carried(t):
    p = tab(t, profile(t))
    t.same(p.evaluate(BENCH), OFF, "a thing can have a true place")
    settle(p)
    reload_off = "()=>{const i=state.instances[0],m=trueAt(i);if(!m)return null;const b=trueBoxes(typeOf(i),i,state.grid.cellSize)[0];return [m.x-b.x0,m.y-b.y0].map(v=>Math.round(v*1e4)/1e4);}"
    saved = p.evaluate("()=>contentOf(serializeProject())")
    t.ok('"m":{"x":' in saved, "it is in what is saved")
    reload(p)
    t.same([p.evaluate(reload_off), p.evaluate("()=>contentOf(serializeProject())") == saved], [OFF, True], "and there after opening it again, with nothing else changed")
    p.evaluate(BENCH)
    got = p.evaluate("""()=>{const out={},it=()=>state.instances[0];
      saveSnapshot('Kept',true);const sn=state.snapshots[0];out.kept=!!sn.pos[it().id].m;
      pushUndo();it().x+=3;refreshAll();out.moved=[off(),'m' in serialize().instances[0]];
      undo();out.undone=off();redo();out.redone=off();
      restorePositions(sn);out.back=off();it().x+=2;moveBack(sn);out.moveBack=off();
      loadState(openKept(sn.kept,sn.pos),{same:true});out.whole=off();
      it().placed=false;out.aside=[off(),'m' in serialize().instances[0]];return out;}""")
    t.same(got, {"kept": True, "moved": [None, False], "undone": OFF, "redone": None, "back": OFF, "moveBack": OFF, "whole": OFF, "aside": [None, False]},
           "kept by saved layouts and undo, and left out once the squares are others")
    got = p.evaluate(BENCH) and p.evaluate("""()=>{pick([state.instances[0].id]);duplicateSelected();const a=off(state.instances[1]);
      pick([state.instances[0].id]);copySelected();pasteCopied();const b=off(state.instances[2]),p=state.instances.map(i=>[i.x,i.y].join());return [a,b,new Set(p).size];}""")
    t.same(got, [OFF, OFF, 3], "copies stand as far off their squares as the first one")


@check
def true_place_gives_way_to_the_squares(t):
    p = t.page()
    p.evaluate(BENCH)
    got = p.evaluate("""()=>{const good=JSON.stringify(serialize()),out={},read=(k,fn)=>{const o=JSON.parse(good);fn(o,o.instances[0]);const i=deserialize(o).instances[0];out[k]=!!i.m;};
      read('as saved',()=>{});read('moved by an older version',(o,i)=>i.x++);read('turned',(o,i)=>i.r=1);read('put aside',(o,i)=>i.placed=false);
      read('other squares',o=>o.grid.cellSize=0.25);read('another shape',o=>o.types[0].cells.push([9,0]));
      read('not a number',(o,i)=>i.m.x='a');read('miles off',(o,i)=>i.m.y+=40);read('no squares',(o,i)=>delete i.m.from);read('nonsense',(o,i)=>i.m=7);return out;}""")
    t.same(got, {k: k == "as saved" for k in got}, "anything that does not go with the squares is dropped")
    t.same(len(got), 10, "all ten were tried")
    # one put in a building with stairs goes up with them, though the storeys are measured from corners of their own
    got = p.evaluate("""()=>{const s=(cs,ox)=>{const s=blankState();s.grid=makeRectArea(12,8,cs,4,true);return {s,ox,oy:ox};},a=s(0.5,2),b=s(0.5,3),c=s(0.25,1);
      const t=libType(LIBRARY.find(l=>l.key==='stairs'),1.2,2.6,1,'Stairs',0.5);const i={id:'i1',typeId:t.id,x:9,y:9,r:0,placed:true,pinned:false};
      a.s.types.push(t);a.s.instances.push(i);const q=trueBoxes(t,i,0.5)[0];if(!setTrueAt(i,q.x0+0.1,q.y0+0.05,t,0.5))return 'no';
      passJoiners(a,b);passJoiners(a,c);
      return [b,c].map(f=>{const n=f.s.instances[0],m=trueAt(n,f.s.types[0],f.s.grid.cellSize);return m&&[m.x-f.ox-(i.m.x-a.ox),m.y-f.oy-(i.m.y-a.oy)].map(v=>Math.abs(v)<1e-5);});}""")
    t.same(got, [[True, True], [True, True]], "stairs are in the same true spot of the building on every storey")


@check
def true_place_is_in_nobodys_project_yet(t):
    p = t.page()
    for kind in ("workshop", "yard", "storage", "site"):
        got = p.evaluate("""async k=>{await (k==='site'?loadExampleSite():loadExample(k));const a=contentOf(serializeProject()),s=deserialize(JSON.parse(a));
          showState(s);const b=contentOf(serializeProject());return [/"m":|"needs":/.test(a),a.replace(/"openPlace".*/,'')===b.replace(/"openPlace".*/,'')];}""", kind)
        t.same(got, [False, True], f"{kind}: saved with no true places, and the same after opening it again")
