"""Checks for the traffic plan of a site with buildings: what is inside them is part of the plan."""
import re

from traffic_written import WORDS
from using import settle

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


def start(t, **kw):
    p = t.page(**kw)
    p.evaluate("async()=>{await loadExampleSite(exampleSite);closeModals();}")
    settle(p)
    return p


# a storey above the workshop with a desk and a store area, and a way into each floor's own written answers
UPPER = """()=>{const p=placeOf(siteState().traffic.areas.find(a=>a.name==='Workshop').id),a=areaOnSite(p.area),f=makeStorey(a,'Level 1');
  p.storeys.push(f);f.s.traffic=cleanTraffic({areas:[{id:'up1',kind:'goods',name:'Spare parts loft',x:6,y:6,w:8,h:6}]},f.s.grid.cols,f.s.grid.rows);}"""
# the floor inside a building, by the building's name
FLOOR = "name=>placeOf(siteState().traffic.areas.find(a=>a.name===name).id).storeys[0].s"
AREA = "name=>siteState().traffic.areas.find(a=>a.name===name).id"


def words(pages, name=None):
    return [w for x in pages if name is None or x["name"] == name for w in x["words"]]


def text(pages, name=None):
    return " ".join(words(pages, name))


@check
def written_site_covers_the_buildings(t):
    p = start(t)
    before = p.evaluate("JSON.stringify(serializeProject().places)+JSON.stringify(serializeProject().traffic)")
    pages = p.evaluate(WORDS, {})
    t.same(p.evaluate("JSON.stringify(serializeProject().places)+JSON.stringify(serializeProject().traffic)"), before, "printing changes nothing")
    t.same(p.evaluate("[site.at,state===siteState()]"), [None, True], "still on the site")
    names = [x["name"] for x in pages]
    order = list(dict.fromkeys(names))
    t.same(order[:3], ["Drawing and key", "Inside Workshop", "Inside Store shed"], "a drawing for each building, after the site's")
    inside = text(pages, "Inside Workshop")
    for want in ("Inside Workshop", "Overhead crane", "Service bays", "Spill kit", "Ute in for service", "Forklift run (comes in from outside)", "5 km/h (1 sign)"):
        t.ok(want in inside, f"the workshop's drawing says {want!r}")
    t.ok("Racking" in text(pages, "Inside Store shed"), "the shed's drawing shows what is in it")
    drawing = words(pages, "Drawing and key")
    t.ok("Forklift run (carries on inside Workshop)" in drawing, "the route that goes through says so")
    t.ok(any(w.startswith("Out on the site: ‘Trucks in and out’") for w in drawing), "each thing to look at says where it is")
    written = text(pages, "Written plan")
    for want in ("What is marked where", "Out on the site", "Overhead crane (overhead or jib", "Spill kit", "Speed limit 5 km/h", "In Workshop: 5 km/h"):
        t.ok(want in written, f"the written plan says {want!r}")
    t.same(len(re.findall(r"Forklift run", written)), 1, "a route through a door is listed once")
    t.ok("In Workshop: 5 km/h" in text(pages, "Driver’s sheet"), "the driver is told the limit inside")
    said = text(pages).lower()
    t.ok(not re.search(r"\bsafe\b|complies|compliant", said), "never says safe or compliant")
    panel = p.evaluate("(goTraffic(5),document.querySelector('#trafficPanel').textContent.toLowerCase())")
    t.ok("whole site. what is inside workshop and store shed counts too" in panel and not re.search(r"\bsafe\b|compliant", p.inner_text("#tpCover").lower()), "the panel says what it covers")


@check
def written_site_two_buildings_and_a_storey(t):
    p = start(t)
    p.evaluate(UPPER)
    # inside the workshop, a route that runs through the office; in the shed, a loading area with nowhere for the driver
    p.evaluate(f"""()=>{{const w=({FLOOR})('Workshop'),s=({FLOOR})('Store shed');
      w.traffic.routes.push({{id:'bad',name:'Through the office',vehicle:'forklift',width:2,twoWay:true,pts:[[4,11],[28,11]]}});
      s.traffic=cleanTraffic({{areas:[{{id:'sl',kind:'loading',name:'Shed hatch',x:8,y:8,w:6,h:4}}]}},s.grid.cols,s.grid.rows);refreshAll();}}""")
    pages = p.evaluate(WORDS, {})
    order = list(dict.fromkeys(x["name"] for x in pages))
    t.same(order[1:4], ["Inside Workshop, Ground", "Inside Workshop, Level 1", "Inside Store shed"], "a drawing for each floor that has something")
    t.ok("Spare parts loft" in text(pages, "Inside Workshop, Level 1"), "the upper storey's areas")
    drawing = words(pages, "Drawing and key")
    t.ok(any(w.startswith("Workshop, Ground: ‘Through the office’ goes through ‘Office’") for w in drawing), f"a line from inside says its floor")
    t.ok(any(w.startswith("Store shed: There is no driver safety zone") or w.startswith("Store shed: ") for w in drawing), "and from the other building")
    t.same(len([w for w in drawing if "No emergency assembly area" in w]), 1, "what concerns the whole site is said once")
    n = p.evaluate("""()=>{const l=siteList([null,...insideDrawn()].map(floorFacts)).list;return [l.map(q=>q.n),l.length];}""")
    t.same(n[0], list(range(1, n[1] + 1)), "numbered through")
    checklist = text(pages, "Checklist")
    t.ok("in Store shed, loading is marked with no driver safety zone" in checklist, "the checklist counts what is inside")
    t.same(p.evaluate("[site.at,state===siteState()]"), [None, True], "still on the site")


@check
def written_site_typed_answers_once(t):
    p = start(t)
    p.evaluate(f"""()=>{{const w=({FLOOR})('Workshop'),s=({FLOOR})('Store shed');
      trafficEdit().info.radio='Channel 1';
      Object.assign(w.traffic,{{info:{{business:'Inside Business',radio:'Channel 1',ppe:'Boots inside'}},fleet:[{{id:'f1',vehicle:'rigid',count:6,when:'Mornings'}},{{id:'f2',vehicle:'loader',count:1}}],
        people:[{{id:'p1',who:'Leading hand',duty:'Runs the bays'}}],answers:{{light:'no'}}}});
      s.traffic=cleanTraffic({{info:{{ppe:'Boots inside'}},people:[{{id:'p2',who:'Leading hand',duty:'Runs the bays'}}]}},s.grid.cols,s.grid.rows);
      goTraffic(5);refreshAll();}}""")
    for opts in ({}, {"inside": False}):
        pages = p.evaluate(WORDS, opts)
        plan = words(pages, "Written plan")
        how = "with the insides left out" if opts else "as usual"
        t.same(plan.count("Inside Business"), 1, f"a name typed only inside is printed, once, {how}")
        t.same(plan.count("Channel 1"), 1, f"the same words typed twice are printed once, {how}")
        t.ok("In Workshop and Store shed: Boots inside" in plan, f"words from two buildings, once, naming both, {how}")
        t.same(plan.count("Leading hand (in Workshop)"), 1, f"the same person once, {how}")
        t.ok("Leading hand (in Store shed)" not in plan, f"and not again, {how}")
        t.same(sum(w.startswith("Rigid truck") for w in plan), 1, f"the same vehicle line once, {how}")
        t.ok("Answered No in Workshop." in text(pages, "Checklist"), f"an answer given inside is kept, {how}")
    t.same(p.evaluate("[document.querySelector('#tpInfo_ppe').value,document.querySelector('[data-also=ppe]').textContent]"),
           ["", "Also printed, from Workshop and Store shed: Boots inside"], "the panel says it is written already")
    t.ok(p.evaluate("document.querySelector('[data-starter=drivers]').classList.contains('hidden')") and p.evaluate("!document.querySelector('[data-also-list=people]').classList.contains('hidden')"), "and lists who is named inside")
    t.same(p.evaluate("[...document.querySelectorAll('#tpCheck [data-q=light] [aria-pressed=true]')].map(b=>[b.dataset.a,b.classList.contains('on')])"), [["no", False]], "shown in the panel, not as the site's own")
    t.same(p.evaluate("[trafficNow().info,trafficNow().people.length]"), [{"radio": "Channel 1", "signin": p.evaluate("PLAN_EXAMPLES.signin"), "drivers": p.evaluate("PLAN_EXAMPLES.drivers"), "limit": "10 km/h"}, 0], "nothing is copied to the site")


@check
def written_site_insides_left_out(t):
    p = start(t)
    p.evaluate("openExport()")
    p.select_option("#exSheet", "traffic")
    settle(p, 400)
    t.ok(p.is_visible("#exInside") and p.is_checked("#exInside"), "offered with the pages, and ticked")
    many = p.evaluate("ui.lastExport.pages.length")
    p.uncheck("#exInside")
    settle(p, 500)
    t.ok(p.evaluate("ui.lastExport.pages.length") < many, "fewer pages")
    t.same(p.evaluate("ui.lastExport.pages.filter(q=>q.name.startsWith('Inside')).length"), 0, "no drawings of inside")
    p.evaluate("""()=>{window.said=[];const f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(s,...a){said.push(String(s));return f.call(this,s,...a);};}""")
    pages = p.evaluate(WORDS, {"inside": False})
    t.ok(all(any("What is inside Workshop and Store shed is left out" in w for w in x["words"]) for x in pages), "every page says so")
    t.ok("Overhead crane" not in text(pages) and "What is marked where" not in text(pages), "and nothing from inside is drawn or listed")


@check
def written_site_from_inside_a_building(t):
    p = start(t)
    p.evaluate("openPlace((" + AREA + ")('Workshop'))")
    settle(p, 1200)
    pages = p.evaluate(WORDS, {})
    for x in pages:
        t.ok(any("Workshop only, part of a larger site" in w for w in x["words"]), f"{x['name']} says which part it is")
    t.ok(not any(x["name"].startswith("Inside") for x in pages), "one floor only")
    p.evaluate("goTraffic(5)")
    t.ok("Workshop only. It is part of a larger site" in p.inner_text("#tpCover"), "the panel too")
    said = p.evaluate("""()=>{const said=[],f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(s,...a){said.push(String(s));return f.call(this,s,...a);};
      try{composeExport({...exportOpts(),sheet:'layout',main:'current',before:null,title:state.name});}finally{CanvasRenderingContext2D.prototype.fillText=f;}return said;}""")
    t.ok("Workshop only, part of a larger site" in said, "and the picture of the layout")


@check
def written_site_without_buildings_as_before(t):
    p = t.page()
    p.evaluate("async()=>{await loadExampleSite(exampleWarehouse);closeModals();openExport();}")
    p.select_option("#exSheet", "traffic")
    settle(p, 500)
    t.ok(not p.is_visible("#exInside"), "no choice about insides")
    pages = p.evaluate(WORDS, {})
    said = text(pages)
    t.ok(not re.search(r"Out on the site|What is marked where|larger site|left out|Inside ", said), "nothing about buildings")
    t.ok(not p.is_visible("#tpCover"), "and nothing in the panel")


@check
def written_site_list_on_the_screen(t):
    """The screen counts what is inside the buildings as the print does, says where, and goes there"""
    p = start(t)
    p.evaluate("""()=>{closeModals();openSide(`t2`);const f=placeOf(siteState().traffic.areas.find(a=>a.name==='Workshop').id).storeys[0];
      f.s.traffic=cleanTraffic({...f.s.traffic,areas:[...f.s.traffic.areas,{id:'stuck',kind:'solid',name:'Old press',x:36,y:20,w:4,h:4}]},f.s.grid.cols,f.s.grid.rows);refreshAll();}""")
    p.wait_for_function("lookInside().length>0")
    n = p.evaluate("[workIssues().length,lookInside().length]")
    printed = p.evaluate("siteList([floorFacts(null),...insideDrawn().map(floorFacts)]).list.filter(q=>!q.safety).length")
    t.same(sum(n), printed, "as many as the print has")
    t.ok(p.inner_text("#warnBtn").strip().startswith(f"{sum(n)} to look at"), f"the button counts them all: {p.inner_text('#warnBtn')}")
    t.ok("Inside Workshop" in p.inner_text("#tpLook") and "Old press" in p.inner_text("#tpLook"), "the list says where")
    p.evaluate("openCheck()")
    p.click("#tpLook [data-in]")
    p.evaluate("endZoom()")
    t.same(p.evaluate("[placeName(areaOnSite(site.at.area)),!!ui.traffic.look,lookInside().length]"), ["Workshop", True, 0], "in it goes, with the spot marked")
    p.evaluate("()=>{const f=state.traffic;f.areas=f.areas.filter(r=>r.id!=='stuck');backToSite();endZoom();}")
    p.wait_for_function("!document.querySelector('#tpLook').textContent.includes('Old press')")
    t.same(p.errors, [], "no errors")


@check
def written_site_list_is_quick(t):
    """Twenty-six buildings do not hold the screen up"""
    p = start(t)
    took = p.evaluate("""()=>{const r=siteState(),a=r.traffic.areas.find(a=>a.name==='Workshop'),q=placeOf(a.id);q.storeys.forEach(forgetPictures);
      for(let i=0;i<24;i++){const b=structuredClone(a),pl=structuredClone(q);b.id='b'+i;b.name='B'+i;pl.area=b.id;r.traffic.areas.push(b);r.places.push(pl);}
      const t0=performance.now();lookInsideNow();return performance.now()-t0;}""")
    t.ok(p.evaluate("insideDrawn().length") == 26, "all of them are looked into")
    t.ok(took < 1500, f"{took:.0f} ms")
