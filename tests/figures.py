"""The figures the planner gives: sizes of trucks and machines, and the room they take.

    python tests/check.py figures
"""
from using import settle

CHECKS = []


def check(fn):
    fn.__name__ = "figures_" + fn.__name__
    CHECKS.append(fn)
    return fn


# a yard of 60 x 40 m in half metre squares, with a traffic plan on it
YARD = """tr=>{const s=blankState();s.grid=makeRectArea(60,40,.5,1,true);showState(s,true);state.traffic=cleanTraffic(tr,state.grid.cols,state.grid.rows);rotCache.clear();refreshAll();enterTraffic();}"""
KEYS = "()=>trafficIssues().map(i=>i.key)"


def route(vehicle, pts, width, two=False, **more):
    return {"id": "r", "name": "Trucks", "vehicle": vehicle, "pts": pts, "width": width, "twoWay": two, **more}


def load(w, h, truck=None):
    """A loading area of that many metres."""
    return {"id": "a", "kind": "loading", "x": 10, "y": 10, "w": round(w * 2), "h": round(h * 2), **({"truck": truck} if truck else {})}


@check
def trucks_by_class(t):
    p = t.page()
    t.same(p.evaluate("['mediumrigid','heavyrigid','semi','container','roadtrain','roadtrain2','roadtrain3','rigid'].map(k=>TRUCK_LONG[k])"),
           [8.8, 12.5, 20, 20, 26, 36.5, 53.5, 10], "lengths")
    t.same(p.evaluate("Object.keys(TRUCK_LONG).filter(k=>!VEHICLES[k])"), [], "each is a kind of vehicle")
    p.evaluate(YARD, {"areas": [load(20, 10)]})
    said = p.eval_on_selector_all("#tpArea_truck option", "os=>os.map(o=>o.textContent)")
    for words in ("B-double (26 m)", "Road train, two trailers (36.5 m)", "Road train, three trailers (53.5 m)", "Heavy rigid truck (12.5 m)"):
        t.ok(words in said, f"{words} can be chosen")


@check
def trucks_of_before_stay(t):
    """A plan saved with the old kind opens as it was and asks for nothing new. One with a new kind is refused by older versions, not changed."""
    p = t.page()
    old = {"routes": [route("roadtrain", [[10, 40], [60, 40]], 5)], "fleet": [{"id": "f", "vehicle": "roadtrain", "count": 2}], "areas": [load(28, 5, "roadtrain")]}
    p.evaluate(YARD, old)
    got = p.evaluate("()=>{const o=serializeProject(),s=deserialize(o).traffic;return [s.routes[0].vehicle,s.fleet[0].vehicle,s.areas[0].truck,'needs' in o,VEHICLES.roadtrain.name];}")
    t.same(got, ["roadtrain", "roadtrain", "roadtrain", False, "B-double"], "kept, and older versions still open it")
    for what, plan in (("a route", {"routes": [route("roadtrain2", [[10, 40], [60, 40]], 5)]}), ("a visit", {"fleet": [{"id": "f", "vehicle": "heavyrigid"}]}),
                       ("a loading area", {"areas": [load(28, 5, "mediumrigid")]})):
        p.evaluate(YARD, plan)
        t.same(p.evaluate("()=>{const o=serializeProject();return [o.needs,JSON.stringify(deserialize(o).traffic)===JSON.stringify(trafficSaved())];}"), [8, True], f"{what} of a new kind")


@check
def room_to_load_a_truck(t):
    """As long as the truck and 3.5 m wide. A dock is left out, and so is an area the truck fits."""
    p = t.page()
    for w, h, truck, small in ((20, 3, "semi", True), (20, 3.5, "semi", False), (3.5, 20, "semi", False), (19, 5, "semi", True), (10, 3, None, True), (10, 3.5, None, False), (9, 3.5, "mediumrigid", False)):
        p.evaluate(YARD, {"areas": [load(w, h, truck)]})
        t.same("small:a" in p.evaluate(KEYS), small, f"{w} x {h} m for {truck or 'no truck named'}")
    p.evaluate(YARD, {"areas": [{**load(20, 3, "semi"), "kind": "dock"}]})
    t.ok("small:a" not in p.evaluate(KEYS), "not at a dock")
    p.evaluate(YARD, {"areas": [load(20, 3, "semi")]})
    said = p.evaluate("()=>trafficIssues().find(i=>i.key==='small:a').text")
    t.ok("As a guide, allow 20 × 3.5 m." in said, f"says what to allow: {said}")
    for make in ("exampleSite", "exampleWarehouse"):
        p.evaluate("make=>{showState((0,eval)(make)(),true);enterTraffic();}", make)
        t.ok(not [k for k in p.evaluate(KEYS) if k.startswith("small:")], f"{make}: no such warning")


@check
def trucks_in_bends(t):
    """A hint where a truck route bends and is narrower than the guide for a bend. Widened, it is gone."""
    p = t.page()
    corner, straight = [[10, 20], [60, 20], [60, 70]], [[10, 20], [60, 20], [100, 24]]
    curve = [[10, 20], [50, 20], [58, 21.4], [66, 24.2], [73, 28.5], [79, 34]]
    for what, r, hint in (("a semi round a corner", route("semi", corner, 4.5), True), ("straight on, near enough", route("semi", straight, 4.5), False), ("a curve of many points", route("semi", curve, 4.5), True),
                          ("wide enough", route("semi", corner, 5.2), False), ("two-way", route("semi", corner, 8, True), True), ("two-way, wide enough", route("semi", corner, 8.1, True), False),
                          ("a forklift", route("forklift", corner, 3), False), ("a low loader: no figure", route("lowloader", corner, 5), False), ("three trailers: no figure", route("roadtrain3", corner, 5), False),
                          ("a road train wider than its guide", route("roadtrain2", corner, 5.1), False)):
        p.evaluate(YARD, {"routes": [r]})
        t.same("bend:r" in p.evaluate(KEYS), hint, what)
    p.evaluate(YARD, {"routes": [route("semi", corner, 8, True)]})
    i = p.evaluate("()=>{const i=trafficIssues().find(i=>i.key==='bend:r');return [i.text,i.hint,isSafety(i),i.cells.length>0,i.fix.label];}")
    t.ok("As a guide, a semi-trailer needs 8.1 m in a gentle bend (10.1 m where drivers can\u2019t see each other) and more in a tight one." in i[0] and "turning path" in i[1], f"the words: {i[:2]}")
    t.same(i[2:], [True, True, "Make it 8.1 m wide"], "beside the floor, one at a time, with where it is and a way to deal with it")
    t.ok(not any(w in (i[0] + i[1]).lower() for w in ("safe", "complian", "must", "required")), "a guide, no rule")
    before = p.evaluate("state.traffic.routes[0].width")
    p.evaluate("()=>trafficIssues().find(i=>i.key==='bend:r').fix.run()")
    settle(p)
    t.same([p.evaluate("state.traffic.routes[0].width"), "bend:r" in p.evaluate(KEYS)], [8.1, False], "widened in a click")
    p.evaluate("undo()")
    t.same(p.evaluate("state.traffic.routes[0].width"), before, "and undone in one")
