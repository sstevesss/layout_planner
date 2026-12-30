"""Picking up a whole building on the site and putting it down (28f-move-building.js)."""
from tryout4 import settle

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


SHED = "()=>{const a=siteState().traffic.areas.find(a=>a.name==='Store shed');return [a.x,a.y]}"


def on_site(t):
    p = t.page(width=1366, height=768)
    p.evaluate("async()=>{closeModals();chooseScreen(true);await loadExampleSite();closeModals();goLayout();fitZoom();$('#toast').classList.remove('show');}")
    settle(p, 700)
    x, y, m = p.evaluate("()=>{const r=cv.getBoundingClientRect();return [r.left,r.top,ui.px]}")
    a = p.evaluate("()=>{const a=trafficNow().areas.find(a=>a.name==='Store shed');return [a.x+a.w/2,a.y+a.h/2]}")
    return p, lambda dx, dy: (x + (a[0] + dx) * m, y + (a[1] + dy) * m)


@check
def move_building_takes_everything_with_it(t):
    p, at = on_site(t)
    was = p.evaluate(SHED)
    inside = "()=>{const a=siteState().traffic.areas.find(a=>a.name==='Store shed');return JSON.stringify(withFloor(placeOf(a.id).storeys[0].s,()=>{const o=serialize();delete o.savedAt;return o;}))}"
    doors = "()=>{const a=trafficNow().areas.find(a=>a.name==='Store shed');return siteDoors(a).map(d=>[d.mid[0]-a.x,d.mid[1]-a.y])}"
    kept, there = p.evaluate(inside), p.evaluate(doors)
    # an ordinary drag does nothing to it
    p.mouse.move(*at(0, 0))
    p.mouse.down()
    p.mouse.move(*at(-10, 5))
    p.mouse.move(*at(-20, 9))
    p.mouse.up()
    settle(p)
    t.same(p.evaluate(SHED), was, "a drag does not move a building")
    p.keyboard.press("Escape")
    p.mouse.click(*at(0, 0))
    settle(p, 350)
    t.ok("Move building" in p.inner_text("#selTools"), "a click offers it: " + p.inner_text("#selTools"))
    steps = p.evaluate("undoStack.length")
    p.click('#selTools [data-b="move"]')
    p.mouse.move(*at(1, 1))
    p.mouse.move(*at(-19, 5))
    settle(p)
    t.same(p.evaluate(SHED), was, "nothing has moved until it is put down")
    t.ok("10 m left, 2 m down" in p.inner_text("#selTools"), "how far is said: " + p.inner_text("#selTools"))
    p.keyboard.press("Escape")
    settle(p)
    t.same([p.evaluate(SHED), p.evaluate("[mv.id,undoStack.length]")], [was, [None, steps]], "Esc leaves it")
    p.click('#selTools [data-b="move"]')
    p.mouse.move(*at(1, 1))
    p.mouse.move(*at(-19, 5))
    p.mouse.click(*at(-19, 5))
    settle(p)
    t.same(p.evaluate(SHED), [was[0] - 20, was[1] + 4], "a click puts it down")
    t.same(p.evaluate(doors), there, "its doors went with it")
    t.same(p.evaluate(inside) == kept, True, "and its inside is as it was")
    t.same(p.evaluate("undoStack.length"), steps + 1, "one step")
    p.keyboard.press("Control+z")
    settle(p)
    t.same(p.evaluate(SHED), was, "one Undo puts it back")
    t.same(p.errors, [], "no errors")


@check
def move_building_says_what_it_does(t):
    p, at = on_site(t)
    p.evaluate("()=>{const t=trafficEdit(),a=t.areas.find(a=>a.name==='Store shed'),d=siteDoors(a)[0];t.routes.push({...JSON.parse(JSON.stringify(t.routes[0])),id:'tosh',name:'To the shed',pts:[[d.mid[0]-8,d.mid[1]],[d.mid[0]-1,d.mid[1]]]});refreshAll();}")
    go = "([n,dx,dy])=>{const a=trafficNow().areas.find(a=>a.name===n);pickUpBuilding(a);buildingTo(a.x+dx,a.y+dy);}"
    p.evaluate(go, ["Store shed", 0, 12])
    p.keyboard.press("ArrowDown")
    p.keyboard.press("Enter")
    settle(p)
    said = p.inner_text("#toast")
    t.ok("To the shed no longer reaches it" in said, said)
    p.evaluate(go, ["Store shed", -80, -10])
    t.ok("On Workshop" in p.inner_text("#selTools"), "where it would stand on another: " + p.inner_text("#selTools"))
    p.click('#selTools [data-b="put"]')
    settle(p)
    t.ok("stands on Workshop" in p.inner_text("#toast"), "allowed, and said: " + p.inner_text("#toast"))
    p.evaluate(go, ["Store shed", -900, 900])
    t.same(p.evaluate("()=>{const a=movedAs();return [a.x,a.y+a.h===state.grid.rows]}"), [0, True], "never off the drawing")
    p.keyboard.press("Escape")
    # Traffic: chosen by a click, not dragged; Move building is there too
    p.evaluate("()=>{undo();undo();goTraffic(3);setTool('select');}")
    settle(p, 400)
    x, y, m, a, b = p.evaluate("()=>{const r=cv.getBoundingClientRect(),s=trafficNow().areas.find(a=>a.name==='Store shed');return [r.left,r.top,ui.px,s.x+s.w/2,s.y+s.h/2]}")
    was = p.evaluate(SHED)
    p.mouse.move(x + a * m, y + b * m)
    p.mouse.down()
    p.mouse.move(x + (a - 10) * m, y + (b + 6) * m)
    p.mouse.up()
    settle(p)
    t.same(p.evaluate(SHED), was, "a drag in Traffic does not move it")
    p.click('#selTools [data-t="moveBuilding"]')
    settle(p)
    t.ok(p.evaluate("!!moving()") and "Put down" in p.inner_text("#selTools"), "Move building does")
    t.same(p.errors, [], "no errors")
