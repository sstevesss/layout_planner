"""One favourite (a thing, a set, a bay, a building) sent to someone else and taken in there: as a file and as pasted text, and what is refused."""
import json

from building_files import BLANK, INSIDE, SITE, saved
from angles import floor
from favourites import SET, drag_out
from tryout4 import settle
from written_site import AREA, UPPER, start
from common import more

CHECKS = []
EVIL = '"><img src=x onerror="window.pwned=1"><b x="'


def check(fn):
    CHECKS.append(fn)
    return fn


KEEP = "([name,ids,bays])=>{const f=favOf(name,ids.map(instById),bays);changeFavs(l=>[...l,f]);}"


def paste(p, text):
    """What it says after: in the window when refused, below when it is in"""
    p.evaluate("()=>{closeModals();$('#toast').classList.remove('show');}")
    p.click("#favAdd")
    p.fill("#adText", text)
    p.click("#adOk")
    p.wait_for_timeout(120)
    return p.inner_text("#adSays") if p.is_visible("#addModal") else "in: " + p.inner_text("#toast")


def sent(p, name):
    """The text that Copy puts on the clipboard"""
    p.evaluate("()=>{closeModals();closeSide();window.copied='';copyWords=async t=>{window.copied=t;return true};}")
    p.locator("#favList .favrow", has_text=name).locator("[data-fav]").click()
    p.click("#shCopy")
    p.wait_for_function("window.copied")
    said = p.inner_text("#shSays")
    p.click("#shDone")
    return p.evaluate("window.copied"), said


@check
def sharing_a_thing_a_set_and_a_bay(t):
    p = floor(t, 30, 16)
    p.evaluate(SET)
    ids = p.evaluate("state.instances.map(i=>i.id)")
    for one in (["Bench alone", ids[:1], []], ["Weld corner", ids, []], ["Whole bay", ids, ["z1"]]):
        p.evaluate(KEEP, one)
    settle(p)
    texts = {}
    for name in ("Bench alone", "Weld corner", "Whole bay"):
        texts[name], said = sent(p, name)
        t.ok("Add something sent to you" in said, name + ": says what the other person does")
        t.same(len(json.loads(texts[name])["list"]), 1, name + ": only that one is sent")
    p.locator("#favList .favrow", has_text="Whole bay").locator("[data-fav]").click()
    p.fill("#shName", "Our bay")
    path = saved(p, lambda: p.click("#shFile"))
    t.same(json.load(open(path, encoding="utf-8"))["list"][0]["name"], "Our bay", "sent under the name just typed")
    # someone else, on squares of another size
    q = floor(t, 30, 16)
    q.evaluate("()=>{localStorage.removeItem(FAVS_KEY);readFavs();renderFavs();}")
    t.ok(q.is_visible("#favAdd"), "the button is there with no favourites yet")
    for name, text in texts.items():
        t.same(paste(q, text), f"in: {name} is in your Favourites, ready to drag onto the floor.", name)
    t.same(paste(q, texts["Weld corner"]), "in: Weld corner is in your Favourites already.", "twice adds nothing")
    q.click("#favAdd")
    with q.expect_file_chooser() as c:
        q.click("#adPick")
    c.value.set_files(path)
    q.wait_for_function("favs.length===4")
    t.ok(True, "and by file")
    # the same one changed since: both are kept
    o = json.loads(texts["Bench alone"])
    o["list"][0]["things"][0]["label"] = "New label"
    paste(q, json.dumps(o))
    t.same(q.evaluate("[favs.length,new Set(favs.map(f=>f.id)).size]"), [5, 5], "one that was changed since comes in beside the old one")
    # as a chat or mail program may leave it
    o["list"][0]["name"] = "By chat"
    curly = json.dumps(o)
    curly = "Here you go: " + "".join(("\u201c" if i % 2 else "\u201d") + s for i, s in enumerate(curly.split('"')))[1:] + " cheers"
    t.ok(paste(q, curly).startswith("in: By chat"), "words round it and curly quotes are put right")
    was = q.evaluate("state.instances.length")
    drag_out(q, "Our bay", 12, 8)
    t.same(q.evaluate("[state.instances.length,state.zones.map(z=>z.name)]"), [was + 2, ["Our bay"]], "and it goes on the floor like one's own")
    t.same(p.errors + q.errors, [], "no errors")


@check
def sharing_a_building(t):
    p = start(t)
    p.evaluate(UPPER)
    wid = p.evaluate(AREA, "Workshop")
    was, size = p.evaluate(INSIDE, wid), [q for q in p.evaluate(SITE) if q[0] == "Workshop"][0]
    p.evaluate("id=>{goLayout();setMode('arrange');setEditing(false);deselect();ui.building=id;updateSelTools();}", wid)
    more(p, "[data-b=file]")
    t.ok(not p.is_visible("#shName") and not p.is_visible("#shOff"), "its name is the building's own")
    p.click("#shKeep")
    t.ok("is in your Favourites" in p.inner_text("#shSays"), p.inner_text("#shSays"))
    p.click("#shDone")
    t.same(p.evaluate("favs.filter(f=>f.building).map(f=>[f.name,f.W,f.D])"), [size], "kept as a favourite")
    text, said = sent(p, "Workshop")
    t.same([json.loads(text)["app"], "kind" in json.loads(text)], ["5S Layout Planner", False], "it goes as an ordinary project file")
    p.reload()
    p.wait_for_function("state&&favs.length===1")
    t.ok(True, "still there after a reload")
    q = floor(t, 30, 16)
    q.evaluate("()=>{localStorage.removeItem(FAVS_KEY);readFavs();renderFavs();}")
    q.evaluate(BLANK, [90, 60, 0.5])
    settle(q)
    t.ok(paste(q, text).startswith("in: Workshop is in"), "taken in by the same button")
    q.evaluate("()=>{setEditing(false);}")
    before = q.evaluate("undoStack.length")
    b = q.locator("#favList .shelfitem").bounding_box()
    q.mouse.move(b["x"] + 30, b["y"] + 10)
    q.mouse.down()
    q.mouse.move(b["x"] + 40, b["y"] + 60, steps=3)
    q.mouse.up()
    t.same(q.evaluate("[!!moving(),(state.places||[]).length,editing(),undoStack.length]"), [False, 0, False, before], "let go beside the floor: as if never picked up")
    drag_out(q, "Workshop", 45, 30)
    t.same([q.evaluate(SITE), q.evaluate(INSIDE, q.evaluate(AREA, "Workshop"))], [[size], was], "dragged onto the site with everything inside it")
    q.keyboard.press("Control+z")
    settle(q)
    t.same(q.evaluate(SITE), [], "undo takes it off")
    q.evaluate("()=>{setEditing(false);document.activeElement.blur();}")
    q.locator("#favList .shelfitem").focus()
    q.keyboard.press("Enter")
    q.wait_for_function("moving()")
    q.keyboard.press("ArrowRight")
    q.keyboard.press("Enter")
    settle(q)
    t.same(len(q.evaluate(SITE)), 1, "and with the keyboard")
    t.same(p.errors + q.errors, [], "no errors")


@check
def sharing_refuses_what_would_not_work(t):
    p = floor(t, 30, 16)
    p.evaluate(SET)
    p.evaluate(KEEP, ["Good", p.evaluate("state.instances.map(i=>i.id)"), ["z1"]])
    settle(p)
    good = json.loads(sent(p, "Good")[0])
    p.evaluate("()=>{changeFavs(()=>[]);}")
    before = p.evaluate("JSON.stringify(serialize().instances)")

    def bent(fn):
        o = json.loads(json.dumps(good))
        return json.dumps(fn(o["list"][0], o) or o)

    def put(*path):
        def fn(f, o):
            at = f
            for k in path[:-2]:
                at = at[k]
            at[path[-2]] = path[-1]
        return bent(fn)

    bad = {
        "nothing": "", "words": "hello there", "a number": "12", "empty": "{}", "null": "null", "a list": "[1,2]",
        "another app": '{"app":"Something else","kind":"favourites","list":[]}',
        "cut short": json.dumps(good)[:-40],
        "no list": '{"app":"5S Layout Planner","kind":"favourites"}',
        "list of nothing": bent(lambda f, o: o.update(list=[None, 3, "x", {}])),
        "size of a town": put("types", 0, "cells", [[x * 100, 0] for x in range(90)]),
        "squares that are words": put("types", 0, "cells", [["a", "b"]]),
        "no squares": put("types", 0, "cells", []),
        "half squares": put("types", 0, "cells", [[0.5, 0]]),
        "miles away": put("things", 0, "m", [9000, 9000]),
        "nowhere": put("things", 0, "m", [None, 1]),
        "kind that isn't there": bent(lambda f, o: f.update(things=[{"t": 99, "m": [0, 0], "deg": 0}], bays=[])),
        "squares of no size": put("cs", 0),
        "bay of no size": bent(lambda f, o: f.update(things=[], bays=[{"name": "x", "box": {"x": 0, "y": 0, "w": 0, "h": 1}}])),
        "project with no floor": '{"app":"5S Layout Planner"}',
        "floor with no end": '{"app":"5S Layout Planner","grid":{"cols":1e9,"rows":1,"cellSize":1,"data":["1"]}}',
        "floor of another height": '{"app":"5S Layout Planner","grid":{"cols":5,"rows":9,"cellSize":1,"data":["11111"]}}',
        "nothing drawn": '{"app":"5S Layout Planner","grid":{"cols":5,"rows":1,"cellSize":1,"data":["00000"]}}',
    }
    for name, text in bad.items():
        said = paste(p, text)
        t.ok(said and not said.startswith("in:"), f"{name}: refused, and says why: {said}")
    t.same(p.evaluate("[favs.length,JSON.parse(localStorage.getItem(FAVS_KEY)).list.length]"), [0, 0], "none of it was kept")
    t.same(p.evaluate("JSON.stringify(serialize().instances)"), before, "and the project was not touched")
    # hostile, but placeable: only what is known comes in, and none of it runs
    def evil(f, o):
        f.update(name="Odd " + EVIL, id=EVIL, extra={"x": EVIL})
        f["types"][0].update(color=EVIL, id=EVIL, onclick=EVIL, name=EVIL)
        f["things"][0].update(label=EVIL, group=EVIL)
        f["bays"][0].update(color=EVIL, name=EVIL)
    t.ok(paste(p, bent(evil)).startswith("in: Odd"), "one with code in its names comes in as words")
    drag_out(p, "Odd", 18, 8)
    p.evaluate("()=>{deselect();setMode('arrange');refreshAll();selection=new Set([state.instances.at(-1).id]);ui.selected=state.instances.at(-1).id;updateSelTools();render();}")
    p.locator("#favList [data-fav]").click()
    p.wait_for_timeout(200)
    t.same(p.evaluate("[window.pwned||0,document.querySelectorAll('img[src=x]').length]"), [0, 0], "no code runs")
    kept = p.evaluate("localStorage.getItem(FAVS_KEY)")
    t.ok("onclick" not in kept and '"extra"' not in kept, "and what isn't known is not kept")
    t.same(p.errors, [], "no errors")


@check
def opened_files_run_no_code(t):
    """Colours and ids went into the page as they were: a project file from anyone could run code"""
    p = floor(t, 30, 16)
    got = p.evaluate("""async evil=>{const o=exampleWorkshop();showState(o.s||o,true);const f=serializeProject(),same=JSON.stringify(serializeProject(),(k,v)=>k==='savedAt'?0:v);
      showState(deserialize(clone(f)),true);const again=JSON.stringify(serializeProject(),(k,v)=>k==='savedAt'?0:v)===same;
      const each=(v,k)=>{if(Array.isArray(v))return v.map(x=>each(x,k));if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([q,x])=>[q,each(x,q)]));return typeof v==='string'&&['id','typeId','zoneId','steps','a','b','color','name'].includes(k)?v+evil:v};
      const bad=each(f,'');bad.sitePlan={x:0,y:0,w:5,h:5,mpp:1,opacity:1,src:'https://example.invalid/x.png'};
      showState(deserialize(bad),true);refreshAll();await new Promise(r=>setTimeout(r,300));
      return [again,window.pwned||0,document.querySelectorAll('img[src=x]').length,state.instances.length===f.instances.length,state.jobs.every(j=>j.steps.length),state.bg&&state.bg.src]}""", EVIL)
    t.same(got[:5], [True, 0, 0, True, True], "an ordinary file is unchanged, and a hostile one opens with its links whole and runs nothing")
    t.ok(not got[5], "and fetches no picture from elsewhere")
