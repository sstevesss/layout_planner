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
    drag(p, (.71, .71), (.71, .71))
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
    look = "(()=>{render();const c=document.createElement('canvas');c.width=cv.width;c.height=cv.height;c.getContext('2d').drawImage(cv,0,0);return c.toDataURL().length+c.toDataURL().slice(-400)})()"
    shown = p.evaluate(look)
    p.evaluate("()=>{$('#optMarks').checked=false;$('#optMarks').dispatchEvent(new Event('change'))}")
    t.ok(p.evaluate(look) != shown, "Show can hide it")
    for sheet in ("traffic", "layout"):
        p.evaluate("()=>{window.n=0;const was=window.dm||drawMarks;window.dm=was;drawMarks=(...a)=>{n++;was(...a)};openExport();}")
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
