"""True positions, step by step (PLAN.md, e0 to e7): a project from a newer version is left alone.

    python tests/check.py true_place
"""
import json
import re

from common import ROOT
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
    return {**p.evaluate("()=>serializeProject()"), "name": name, "needs": 9, **more}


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
    for what, data in (("a usual one", newer_data(t)), ("one with parts this version can't know", {"app": "5S Layout Planner", "name": "From next year", "needs": 9, "places": {"a": 1}, "instances": 5}),
                       ("one that says so on a floor inside it", newer_data(t, needs=None, places=[{"area": "a", "storeys": [{"id": "g", "floor": {"needs": 9}}]}]))):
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
    kept = entry({**a.evaluate("()=>serializeProject()"), "name": "Moved on", "needs": 9})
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
    p.evaluate("()=>{const o=JSON.parse(sessionStorage.getItem(LESSON_RECOVERY));o.needs=9;sessionStorage.setItem(LESSON_RECOVERY,JSON.stringify(o));}")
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
    t.same(p.evaluate("[0,1,2,null,undefined,3,8,9,8.5,'9','x',NaN,1e9].map(tooNew)"), [False] * 7 + [True] * 6, "anything else in its place is not guessed at")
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


# ---------- e2: one way to change where a thing stands ----------
# Writes to an x, y or r, and Object.assign to something, that are not to a thing on the floor: (file, what is written to): why.
# A new line here needs a reason of its own. Anything that stands on the floor goes through putAt() in 02d-true-place.js
TRAFFIC = "a sign, area, route or crossing of the traffic plan"
NOT_THINGS = {
    ("02d-true-place.js", "it"): "putAt itself",
    ("07-canvas-pointer.js", "state.bg"): "the site plan picture", ("14-saved-layouts.js", "{ ...bg }"): "the site plan picture", ("12-site-plan.js", "bg"): "the site plan picture",
    ("07-canvas-pointer.js", "d"): "a drag under way: where it would go", ("07-canvas-pointer.js", "p"): "a thing in the hand: where it would go",
    ("16-interface.js", "ui.drag"): "a drag under way", ("28m-small-screens.js", "p"): "a thing in the hand", ("15-export.js", "{ ...box }"): "a bay's box", ("27d-shelf.js", "p"): "a thing in the hand",
    ("22b-resize.js", "h"): "a handle, in pixels", ("22c-free-place.js", "d"): "a drag under way", ("22c-free-place.js", "p"): "a thing in the hand",
    ("10-object-editor.js", "span"): "the left and right edge of a shape", ("19-lessons.js", "p"): "confetti",
    ("25-traffic.js", "o"): TRAFFIC, ("25-traffic.js", "live"): TRAFFIC, ("25-traffic.js", "q"): TRAFFIC, ("24b-traffic-data.js", "o"): TRAFFIC,
    ("24b-traffic-data.js", "a"): TRAFFIC,
    ("22e-turn-here.js", "{ ...onDrawing }"): "a spot to turn to, given to putAt after", ("14-saved-layouts.js", "{ ...i }"): "a saved layout, read as a project is",
    ("13b-fine-walking.js", "q"): "a place in the problem being measured, never on the floor",
    ("20f-path-joins.js", "o"): "a walkway, put back as it was", ("28m-path-tool.js", "o"): "a walkway, put back as it was", ("28n-near-apart.js", "na"): "the near and apart tool",
    ("04-save-and-load.js", "o.grid"): "the floor of a file being written", ("28d-wall-tool.js", "wt"): "the wall tool",
    ("27g-favourites.js", "p"): "a set still held", ("27g-favourites.js", "b.box"): "a bay of a set, in metres", ("28i-building-files.js", "{ ...clone(a) }"): "a building", ("28i-building-files.js", "{ ...rest }"): "a building", ("28i-building-files.js", "{ ...a }"): "a building", ("28i-building-files.js", "{ ...made.a }"): "a building",
    ("28f-move-building.js", "mv"): "the move under way", ("28g-edit-site.js", "mv"): "the same, begun in Edit site", ("28g-edit-site.js", "live"): "a building given another shape", ("24g-reshape.js", "{ ...z.box }"): "a bay's box", ("24g-reshape.js", "{ ...state.bg }"): "the site plan picture", ("24g-reshape.js", "{ ...p }"): "a saved layout or a traffic plan, copied with its floor", ("24g-reshape.js", "{ ...p.m }"): "the same", ("24g-reshape.js", "{ ...sn }"): "the same", ("28f-move-building.js", "{ ...a }"): "the building as it would be", ("24d-turned.js", "{ ...a }"): "a building's box on the site",
    ("20b-whole-site.js", "f"): "where a floor is on the site", ("20b-whole-site.js", "{ ...f }"): "the same",     ("28m-bay-numbers.js", "{ ...at.b }"): "a bay's box", ("28m-bay-numbers.js", "{ ...o.it }"): "a copy to ask which bay it is in", ("28c-bay-tool.js", "{ ...b }"): "a bay's box", ("28c-bay-tool.js", "{ ...to }"): "a bay's box", ("28c-bay-tool.js", "{ ...q }"): "a bay's box", ("28c-bay-tool.js", "{ ...s }"): "a bay's box",
    ("28e-guides.js", "wt"): "the same, drawing guide lines", ("28e-guides.js", "{ ...it }"): "a copy to try a place beside a line with",
    ("04-save-and-load.js", "o"): "the file being written: its guide lines",
    ("20c-wall-lines.js", "{ ...it }"): "a copy to try a place in a wall with", ("22c-free-place.js", "{ ...it }"): "the same",
    ("26-traffic-written.js", "f"): "how far down a printed page",
    ("04-save-and-load.js", "i"): "words and true place, onto a copy to be saved or a thing being read",
    ("16b-measure.js", "rule"): "a rule about distance", ("18-library.js", "doorPreset"): "an entry in the library",
}
# whatever the file: a kind of thing, the open project, how something looks, the tools
NEVER_THINGS = r"t|proj|spot\.style|c\.style|box\.style|ui\.traffic|ui\.traffic\.next|ui\.picking\.box|document\.createElement.*|new Error.*|sheetPanel.*|putAt\(.*"
# the search has positions of its own, and only its answers are put on the floor
SEARCH = ("01-optimiser-core.js", "01-spots.js", "09-optimise.js", "09b-nofit.js", "09c-few.js", "09d-believable.js", "20-checks.js", "13b-fine-walking.js")


def first_part(text, at):
    """What stands before the first comma of the brackets that open just before `at`, and all of what is in them."""
    depth, first = 0, None
    for k in range(at, len(text)):
        c = text[k]
        if c in "([{":
            depth += 1
        elif c in ")]}":
            if not depth:
                return (text[at:k] if first is None else first).strip(), text[at:k]
            depth -= 1
        elif c == "," and not depth and first is None:
            first = text[at:k]
    return "", ""


def writes(name, text):
    """[(line, what is written to, how)] for everything in a file of src/js that may change where a thing stands."""
    text = re.sub(r"/\*.*?\*/", lambda m: "\n" * m.group().count("\n"), text, flags=re.S)
    text = re.sub(r"(^|\s)//[^\n]*", r"\1", text)
    found = []
    def add(at, target, how):
        if (name, target) not in NOT_THINGS and not re.fullmatch(NEVER_THINGS, target, re.S):
            found.append((text.count("\n", 0, at) + 1, target, how))
    chain = r"((?:[\w$]+(?:\([^()]*\)|\[[^\[\]]*\])?\??\.)*[\w$]+(?:\([^()]*\)|\[[^\[\]]*\])?)"
    for m in re.finditer(chain + r"(?:\.([xyr])|\[\s*['\"`]([xyr])['\"`]\s*\])\s*(=(?![=>])|(?:\*\*|<<|>>>?|&&|\|\||\?\?|[-+*/%&|^])=|\+\+|--)", text):
        add(m.start(), m.group(1), "sets " + (m.group(2) or m.group(3)))
    for m in re.finditer(r"(?:\+\+|--)\s*" + chain + r"\.([xyr])\b", text):
        add(m.start(), m.group(1), "steps " + m.group(2))
    # [i.x, i.y] = ...   and   ({ x: i.x } = ...)
    for m in re.finditer(r"(?<![\w$)\]])[\[{][^\[\]{}\n]*?([\w$]+)\.([xyr])\b[^\[\]{}\n]*[\]}]\s*=(?![=>])", text):
        add(m.start(), m.group(1), "unpacks into " + m.group(2))
    for m in re.finditer(r"\b(?:Object\.assign|Object\.definePropert(?:y|ies)|Reflect\.set)\(", text):
        add(m.start(), first_part(text, m.end())[0], m.group()[:-1])
    if name not in SEARCH:   # a copy of a thing given another place
        for m in re.finditer(r"\{(?=\s*\.\.\.)", text):
            body = first_part(text, m.end())[1]
            of = re.match(r"\s*\.\.\.\s*([\w$.]+(?:\([^()]*\))?)", body)
            if of and re.search(r"(?:^|,)\s*[xyr]\s*(?::|,|$)", body):
                add(m.start(), "{ ..." + of.group(1) + " }", "a copy put elsewhere")
    return found


@check
def true_place_every_change_goes_through_putAt(t):
    files = {f.name: f.read_text(encoding="utf-8") for f in sorted((ROOT / "src" / "js").glob("*.js"))}
    for name, text in files.items():
        t.same(writes(name, text), [], f"{name}: nothing changes where a thing stands but putAt()")
    # the list is no longer than it has to be
    unused = []
    for key in list(NOT_THINGS):
        kept = NOT_THINGS.pop(key)
        if not any(w[1] == key[1] for w in writes(key[0], files[key[0]])):
            unused.append(key)
        NOT_THINGS[key] = kept
    t.same(unused, [], "everything on the list of others is still there")
    # and it does see the ways it was done before
    for bad in ("it.x = 3;", "i.y += dy;", "instById(id).r = 0;", "i.r %= n;", "its[0].r = d.r;", "i.x++;", "--i.y;", "it['x'] = 1;", "[i.x, i.y, i.r] = was[k];", "Object.assign(it, to);",
                "Object.assign(instById(id), at, { placed: true });", "const n = { ...it, id: uid(), x: 1, y };", "const n = { ...clone(it), r: 0 };", "state.instances.find(i => i.id === id).x = 2;"):
        t.ok(len(writes("99-new.js", bad)) >= 1, f"it would see {bad}")
    t.same(writes("99-new.js", "if (it.x === 3 || it.y >= 2) go({ x: it.x, y: 1 }); const f = i => i.x; // it.x = 3"), [], "and does not mind reading")


# x, y and r of everything on the floor can only be changed by putAt: anything else that tries is written down
TRAPS = """()=>{window.slips=[];let open=0;const real=putAt;
  putAt=(...a)=>{open++;try{return real(...a);}finally{open--;}};
  window.trap=()=>state.instances.forEach(i=>{if(i.trapped)return;const v={x:i.x,y:i.y,r:i.r};Object.defineProperty(i,'trapped',{value:true});
    for(const k of 'xyr')Object.defineProperty(i,k,{enumerable:true,configurable:true,get:()=>v[k],set:n=>{if(!open)slips.push(k+' '+new Error().stack.split('\\n')[2]);v[k]=n;}});});trap();}"""


@check
def true_place_nothing_slips_past_putAt(t):
    """The same, seen from the running app: every way of moving a thing, with a guard on the things themselves."""
    p = t.page()
    p.evaluate("loadExample('workshop')")
    p.wait_for_function("state.instances.length>5")
    p.evaluate(TRAPS)
    did = p.evaluate("""()=>{const did=[],one=()=>state.instances.find(i=>i.placed&&!byHand(i)&&canResize(i)&&getRots(typeOf(i)).length>1&&typeOf(i).qty>1),pos=()=>state.instances.map(i=>[i.x,i.y,i.r,i.placed].join()).join('|');
      const act=(k,fn)=>{trap();const i=one();pick([i.id]);const a=pos();fn(i);if(pos()!==a)did.push(k);trap();};
      saveSnapshot('first',true);
      act('nudge',()=>nudge(1,1));act('turn',rotateSelected);act('drag',i=>commitDraftDrag({id:i.id,x:i.x+2,y:i.y+1,r:i.r}));act('copy',duplicateSelected);
      act('paste',()=>{copySelected(true);pasteCopied();});act('size',i=>{setItemSize(i,3,3,i.x+1,i.y,{all:true});});
      act('put aside, then a free spot',i=>{removeSelected();autoPlace(i.id);});act('a sensible spot',i=>{i.placed=false;smartPlace(i.id);});
      act('by hand',i=>{i.placed=false;startPlacing(i.typeId);Object.assign(ui.placing,{x:9,y:9,hasPos:true,ok:true});dropPlacing();});
      act('back to a saved layout',()=>restorePositions(state.snapshots[0]));act('nudge again',()=>nudge(1,0));act('things back',()=>moveBack(state.snapshots[0]));
      const i=one(),was=pos();placeReason(i.id,1,1,0);whyHere(i.id,1,1,0);dragFits({id:i.id,x:2,y:2,r:0},2,2);did.push(pos()===was?'trying changes nothing':'TRYING MOVED IT');return did;}""")
    t.same(did, ["nudge", "turn", "drag", "copy", "paste", "size", "put aside, then a free spot", "a sensible spot", "by hand", "back to a saved layout", "nudge again", "things back", "trying changes nothing"], "each of them moved something")
    t.same(p.evaluate("slips"), [], "and all of it by putAt()")
    p.evaluate("()=>{state.instances[0].x=1;}")
    t.same(p.evaluate("slips.length"), 1, "the guard does notice")


@check
def true_place_when_moved(t):
    p = t.page()
    p.evaluate(BENCH)
    got = p.evaluate("""()=>{const out={},it=()=>state.instances[0],raw=()=>JSON.stringify(it().m),a=raw();pick([it().id]);
      placeReason(it().id,1,1,1);whyHere(it().id,1,1,0);dragFits({id:it().id,x:9,y:9,r:1},9,9);out.tried=raw()===a;
      nudge(3,-1);nudge(-1,0);out.nudged=off();commitDraftDrag({id:it().id,x:12,y:10,r:0});out.dragged=off();
      for(let k=0;k<40;k++)nudge(k%2?1:-1,0);out.tidy=raw().length<90;
      rotateSelected();{const a=middleOf(it());out.turned=!!it().m&&it().r===1&&(rotateSelected(),rotateSelected(),rotateSelected(),it().r===0)&&Math.hypot(...middleOf(it()).map((v,k)=>v-a[k]))<1e-4;}undo();undo();undo();undo();out.back=off();
      pick([it().id]);setItemSize(it(),4,2,it().x,it().y);out.resized=[off(),!!it().m];return out;}""")
    t.same(got, {"tried": True, "nudged": OFF, "dragged": OFF, "tidy": True, "turned": True, "back": OFF, "resized": [None, False]},
           "whole squares carry it along, trying a spot leaves it alone, a turn is about its own middle, and another size drops it")
