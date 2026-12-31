"""Checks for the written traffic plan: its panel, the checklist and the printed pages.

Areas and points are put into the plan directly, so these hold whatever tools draw them.
"""
import re

from using import settle

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


def start(t, **kw):
    p = t.page(**kw)
    p.evaluate("async()=>{await loadExample('yard');closeModals();enterTraffic();openSide('t5');}")
    settle(p)
    return p


def saved(p):
    return p.evaluate("JSON.parse(JSON.stringify(trafficSaved()||null))")


def open_group(p, name):
    p.click(f"#tpInfo summary:has-text('{name}')")


def answer(p, key):
    """What the panel shows for one question: the pressed answer, whether it is the person's own, and why."""
    return p.evaluate("""k=>{const r=document.querySelector(`#tpCheck [data-q="${k}"]`),b=r.querySelector('[aria-pressed=true]');
      return [b?b.dataset.a:null,!!b&&b.classList.contains('on'),r.querySelector('.tpwhy').textContent];}""", key)


# every word each page draws
WORDS = """o=>{const said=[],f=CanvasRenderingContext2D.prototype.fillText,get=HTMLCanvasElement.prototype.getContext,pages=new Map();
  CanvasRenderingContext2D.prototype.fillText=function(s,...a){said.push([this.canvas,String(s)]);return f.call(this,s,...a);};
  let c;try{c=composeExport({...exportOpts(),sheet:'traffic',title:'T',...o});}finally{CanvasRenderingContext2D.prototype.fillText=f;}
  return c.pages.map(p=>({name:p.name,w:p.canvas.width,h:p.canvas.height,words:said.filter(x=>x[0]===p.canvas).map(x=>x[1])}));}"""
PLAN = """()=>{state.traffic={routes:[{id:'r1',name:'Deliveries',vehicle:'semi',width:4.5,twoWay:false,reverse:true,pts:[[4,20],[30,20]]}],
  signs:[{id:'s1',type:'gatein',x:4,y:20},{id:'s2',type:'signin',x:6,y:24},{id:'s3',type:'speed',x:8,y:24,value:10,unit:'kmh'}],
  areas:[{id:'a1',kind:'loading',x:10,y:5,w:6,h:4,name:'Bay one',how:'forklift',who:'Operator only',hours:'7 to 3',what:'Parts'},{id:'a2',kind:'parkcar',x:2,y:2,w:4,h:3},{id:'a3',kind:'parkheavy',x:6,y:2,w:4,h:3}],
  people:[{id:'p1',who:'Sam Staffname',duty:'Runs the bay'}],
  info:{site:'North yard',by:'Pat Preparer',approved:'Alex Approver',review:'1 July 2027',drivers:'Wait to be called.',radio:'Channel 9'}};refreshAll();}"""


@check
def written_groups_typing_and_undo(t):
    p = start(t)
    groups = p.evaluate("[...document.querySelectorAll('#tpInfo details')].map(d=>[d.querySelector('summary span').textContent,d.open,d.querySelector('.tpcount').textContent])")
    t.same([g[0] for g in groups], ["About the site", "What comes here", "Arriving", "Drivers and loading", "Mobile plant and people on foot", "Cranes, lifting and repair bays", "Docks, racking and picking", "Who does what", "Emergencies and training", "Notes"], "the groups")
    t.same([g[1] for g in groups], [True] + [False] * 9, "only the first is open")
    t.same([groups[0][2], groups[1][2]], ["0 of 8 filled in", "none listed"], "counts")
    t.same(saved(p), None, "nothing kept yet")
    p.click("#tpInfo_business")
    p.keyboard.type("A business")
    t.same(saved(p)["info"]["business"], "A business", "kept while typing, before leaving the box")
    p.evaluate("refreshAll()")
    t.same([p.input_value("#tpInfo_business"), p.evaluate("document.activeElement.id")], ["A business", "tpInfo_business"], "a redraw leaves the box alone")
    p.keyboard.press("Tab")
    t.same(p.inner_text("#tpInfo [data-group='0'] .tpcount"), "1 of 8 filled in", "counted")
    p.click("#btnUndo")
    t.same([saved(p), p.input_value("#tpInfo_business")], [None, ""], "one Undo takes back the whole visit")
    p.click("#btnRedo")
    t.same(p.input_value("#tpInfo_business"), "A business", "Redo")
    open_group(p, "Notes")
    p.fill("#tpInfo_notes", "Line one\nLine two")
    p.evaluate("flushSave()")
    p.reload()
    settle(p, 500)
    p.evaluate("closeModals();enterTraffic();openSide('t5')")
    t.same([p.input_value("#tpInfo_notes"), p.input_value("#tpInfo_business")], ["Line one\nLine two", "A business"], "after a reload")


@check
def written_examples_and_dates(t):
    p = start(t)
    words = p.evaluate("Object.values(PLAN_EXAMPLES)")
    t.ok(not any(re.search(r"\d", w) for w in words), "no number is offered as a rule")
    t.ok(not any(re.search(r"\bsafe\b|complies|regulation", w.lower()) for w in words), "nothing claims to be safe or to meet a law")
    t.ok(p.evaluate("Object.entries(PLAN_EXAMPLES).every(([k,v])=>v.length<=INFO_FIELDS[k][1])"), "each fits its box")
    open_group(p, "Drivers and loading")
    p.click("#tpInfo [data-starter=drivers]")
    t.ok("___" in p.input_value("#tpInfo_drivers"), "an example to edit")
    t.ok(not p.is_visible("#tpInfo [data-starter=drivers]"), "not offered over text")
    p.fill("#tpInfo_drivers", "Our own")
    p.press("#tpInfo_drivers", "Tab")
    p.evaluate("document.querySelector('#tpInfo [data-starter=drivers]').click()")
    t.same(p.input_value("#tpInfo_drivers"), "Our own", "typed text is never written over")
    open_group(p, "About the site")
    open_group(p, "About the site")
    p.evaluate("()=>{const d=document.querySelector('#tpDay_review');d.value='2027-06-23';d.dispatchEvent(new Event('change',{bubbles:true}));}")
    t.same([p.input_value("#tpInfo_review"), saved(p)["info"]["review"]], ["23 June 2027", "23 June 2027"], "a picked date")
    p.click("#btnUndo")
    t.same(p.input_value("#tpInfo_review"), "", "undone")
    p.fill("#tpInfo_date", "next Monday")
    t.same(saved(p)["info"]["date"], "next Monday", "or typed")


@check
def written_vehicles_and_people(t):
    p = start(t)
    p.evaluate("()=>{state.traffic={routes:[{id:'r',name:'A',vehicle:'semi',width:4,twoWay:false,pts:[[2,2],[9,2]]},{id:'q',name:'B',vehicle:'forklift',width:3,twoWay:true,pts:[[2,9],[9,9]]}]};refreshAll();}")
    open_group(p, "What comes here")
    p.click("#tpInfo [data-add=drawn]")
    t.same([f["vehicle"] for f in saved(p)["fleet"]], ["semi", "forklift"], "the kinds on the drawing")
    t.ok(not p.is_visible("#tpInfo [data-add=drawn]"), "nothing more to add from it")
    row = "#tpFleet .tprow:nth-child(1) "
    p.fill(row + "[data-k=count]", "4")
    p.fill(row + "[data-k=when]", "Mornings ")
    p.select_option(row + "[data-k=vehicle]", "lowloader")
    f = saved(p)["fleet"][0]
    t.same([f["vehicle"], f["count"], f["when"]], ["lowloader", 4, "Mornings"], "a row")
    p.click("#tpInfo [data-add=fleet]")
    t.same(len(saved(p)["fleet"]), 3, "another")
    p.click("#tpFleet .tprow:nth-child(3) [data-remove]")
    p.click("#tpFleet .tprow:nth-child(1) [data-remove]")
    t.same([f["vehicle"] for f in saved(p)["fleet"]], ["forklift"], "removed")
    p.click("#btnUndo")
    t.same([p.input_value(row + "[data-k=vehicle]"), p.input_value(row + "[data-k=count]")], ["lowloader", "4"], "Undo brings the row back")
    open_group(p, "Who does what")
    p.click("#tpInfo [data-add=people]")
    p.keyboard.type("Yard hand")
    p.keyboard.press("Tab")
    p.keyboard.press("Tab")
    p.keyboard.type("Meets drivers")
    t.same([(x["who"], x["duty"]) for x in saved(p)["people"]], [("Yard hand", "Meets drivers")], "a person, by keyboard")
    t.same(p.inner_text("#tpInfo [data-group='7'] .tpcount"), "1 listed", "counted")
    names = p.evaluate("[...document.querySelectorAll('#tpInfo input,#tpInfo textarea,#tpInfo select,#tpInfo button')].filter(e=>!(e.labels&&e.labels.length)&&!e.getAttribute('aria-label')&&!e.textContent.trim()).length")
    t.same(names, 0, "every control is named")


@check
def checklist_fills_in_and_is_answered(t):
    p = start(t)
    n = p.evaluate("CHECK_ITEMS.length")
    t.ok(24 <= n <= 40, f"{n} questions")
    t.same(p.evaluate("[...new Set(CHECK_ITEMS.map(q=>q.source))].sort()"), ["Good practice", "SafeWork NSW", "WorkSafe Victoria"], "each says where it comes from")
    t.same(p.evaluate("CHECK_ITEMS.filter(q=>!/^[a-z]{1,30}$/.test(q.key)).length+CHECK_ITEMS.length-new Set(CHECK_ITEMS.map(q=>q.key)).size"), 0, "keys that can be saved")
    p.evaluate(PLAN)
    t.same(answer(p, "gates"), [None, False, "On the drawing: 1 vehicle entry or exit. No way out is marked."], "half an answer is only a hint")
    p.evaluate("()=>{state.traffic.signs.push({id:'s8',type:'gateout',x:30,y:20},{id:'s7',type:'mirror',x:9,y:9});state.traffic.barriers=[{id:'b',pts:[[2,9],[9,9]]}];refreshAll();}")
    t.same(answer(p, "gates"), ["yes", False, "Shown on the plan: 2 vehicle entries and exits on the drawing."], "in and out: answered")
    t.same(answer(p, "sight"), [None, False, "On the drawing: 1 mirror or horn sign. Check every blind corner and doorway."], "a mirror does not answer for every corner")
    for key in ("barriers", "signin", "speed", "entry"):
        t.same(answer(p, key)[0], None, f"{key} is left for a person")
    full = p.evaluate("Object.entries(checkAuto()).filter(([,v])=>v[0]==='yes').map(([k])=>k)")
    t.ok(set(full) <= {"gates", "walkways", "bays", "driverzone", "assembly", "hivis", "distance", "review"}, f"Yes only where the plan settles it: {full}")
    t.same(answer(p, "parking")[0], "no", "car parking against truck parking")
    t.same(answer(p, "reversearea")[0], "no", "reversing with nowhere marked")
    t.same(answer(p, "driverzone")[0], "no", "loading with no safety zone")
    t.same(answer(p, "review")[2], "Shown on the plan: ‘Review date’ is filled in.", "from the written plan")
    t.same(answer(p, "braked"), [None, False, ""], "the rest are asked")
    p.evaluate("()=>{pushUndo();state.traffic.areas.push({id:'a4',kind:'driver',x:18,y:5,w:2,h:2});state.traffic.signs.push({id:'s9',type:'spotter',x:3,y:3});refreshAll();}")
    t.same([answer(p, "driverzone")[0], answer(p, "reversearea")[0]], ["yes", None], "follows the drawing")
    count = p.inner_text("#tpCheckCount")
    p.click("#tpCheck summary:has-text('Loading and unloading')")
    p.click("#tpCheck [data-q=braked] [data-a=no]")
    t.same(answer(p, "braked")[:2], ["no", True], "answered")
    p.click("#tpCheck [data-q=bays] [data-a=na]")
    t.same(answer(p, "bays"), ["na", True, "The plan suggests Yes: 1 loading area on the drawing."], "a person's answer wins")
    p.evaluate("refreshAll()")
    t.same(saved(p)["answers"], {"braked": "no", "bays": "na"}, "saved")
    done, bad = map(int, re.match(r"(\d+) of \d+ answered, (\d+) to sort", count).groups())
    t.same(p.inner_text("#tpCheckCount"), f"{done + 1} of {n} answered, {bad + 1} to sort out", "counted")
    p.click("#tpCheck [data-q=bays] [data-a=na]")
    t.same(answer(p, "bays")[:2], ["yes", False], "pressed again, it goes back to the plan's")
    p.click("#btnUndo")
    t.same(answer(p, "bays")[0], "na", "Undo")


@check
def printed_pages(t):
    p = start(t)
    empty = p.evaluate(WORDS, {})
    t.same(sorted({x["name"] for x in empty}), ["Checklist", "Drawing and key", "Driver’s sheet", "Written plan"], "all four, even with nothing filled in")
    p.evaluate(PLAN)
    before = p.evaluate("JSON.stringify([serialize().traffic,state.traffic])")
    pages = p.evaluate(WORDS, {})
    t.same(p.evaluate("JSON.stringify([serialize().traffic,state.traffic])"), before, "printing changes nothing")
    for i, page in enumerate(pages):
        w = page["words"]
        t.ok("T" in w and "Review by: 1 July 2027" in w and f"Page {i + 1} of {len(pages)}" in w and "A planning aid. Check it against your own risk assessment and site rules." in w, f"head and foot of page {i + 1}")
        land = page["name"] == "Drawing and key"
        t.same([page["w"], page["h"]], [1754, 1240] if land else [1240, 1754], f"A4 page {i + 1}")
    of = lambda name: [w for x in pages if x["name"] == name for w in x["words"]]
    for want in ("KEY", "Loading and unloading", "Parking: cars", "Vehicle entry", "Sign in here", "Bay one", "Forklift from the side", "Operator only", "7 to 3", "Width (example)", "4.5 m"):
        t.ok(want in of("Drawing and key"), f"the drawing pages say {want!r}")
    t.ok("Barrier" not in of("Drawing and key"), "the key lists only what is used")
    for want in ("North yard", "Sam Staffname", "Runs the bay", "PREPARED BY", "APPROVED BY", "SIGNATURE", "Pat Preparer", "Alex Approver"):
        t.ok(want in of("Written plan"), f"the written plan says {want!r}")
    sheet = " ".join(of("Driver’s sheet"))
    for want in ("Sign in", "10 km/h", "Channel 9", "Wait to be called.", "Bay one (7 to 3)", "WAY IN"):
        t.ok(want in sheet, f"the driver's sheet says {want!r}")
    t.ok(not any(name in sheet for name in ("Staffname", "Preparer", "Approver")), "no names of staff on it")
    t.same(sum(x["name"] == "Driver’s sheet" for x in pages), 1, "one page")
    said = " ".join(w for x in pages for w in x["words"]).lower()
    t.ok(not re.search(r"\bsafe\b|complies|compliant", said), "never says safe or compliant")
    long = p.evaluate("()=>{state.traffic.info.drivers=('A long rule about the truck and the load. '.repeat(30)).slice(0,1000);state.traffic.info.signin='x '.repeat(300);state.traffic.info.emergency='y '.repeat(300);}")
    pages = p.evaluate(WORDS, {"pages": {"driver": True}})
    t.same(len(pages), 1, "long rules still make one page")


@check
def printed_pages_chosen_and_printed(t):
    p = start(t)
    p.evaluate(PLAN)
    p.evaluate("openSide('t6')")
    p.click("#tpPrint")
    settle(p, 400)
    total = p.evaluate("ui.lastExport.pages.length")
    t.ok(total >= 4 and p.inner_text("#exInfo").startswith(f"{total} pages"), "says how many")
    for box in ("#exPgDraw", "#exPgPlan", "#exPgCheck", "#exPgDriver"):
        p.uncheck(box)
    settle(p, 300)
    t.ok(p.is_disabled("#exPrint") and p.is_disabled("#exPng") and "Tick at least one" in p.inner_text("#exInfo"), "nothing chosen, nothing to print")
    p.check("#exPgDraw")
    p.check("#exPgDriver")
    settle(p, 400)
    n = p.evaluate("ui.lastExport.pages.length")
    names = []
    p.on("download", lambda d: names.append(d.suggested_filename))
    p.click("#exPng")
    p.wait_for_timeout(700)
    t.same(len(names), n, f"a picture for each page: {names}")
    t.ok(len(set(names)) == n and all(x.endswith(".png") for x in names), "with names of their own")
    p.evaluate("window.print=()=>{window.printed=true}")
    p.click("#exPrint")
    p.wait_for_function("window.printed")
    pdf = p.pdf(prefer_css_page_size=True)
    boxes = [(round(float(w)), round(float(h))) for w, h in re.findall(rb"/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)", pdf)]
    t.same(len(boxes), n, "one sheet of paper for each page")
    t.ok(boxes and boxes[0][0] > boxes[0][1] and boxes[-1][0] < boxes[-1][1], f"the drawing lies across, the driver's sheet stands up {boxes}")
    p.select_option("#exSheet", "layout")
    settle(p, 400)
    t.ok(p.is_visible("#exPrint") and not p.is_visible("#exPgDraw") and p.is_enabled("#exPrint"), "the ordinary sheet as before")
    p.evaluate("window.printed=false")
    p.click("#exPrint")
    p.wait_for_function("window.printed")
    t.same(len(re.findall(rb"/MediaBox", p.pdf(prefer_css_page_size=True))), 1, "and it prints on one page")


@check
def written_on_a_phone(t):
    p = start(t, width=390, height=800, has_touch=True)
    p.evaluate("()=>{document.querySelectorAll('#trafficPanel details').forEach(d=>d.open=true);addRows('fleet',[{id:'f',vehicle:'lowloader'}]);}")
    settle(p)
    wide = p.evaluate("""()=>[...document.querySelectorAll('#tpInfo *,#tpCheck *')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&e.type!=='date'&&(r.right>innerWidth+.5||r.left<-.5||(e.tagName==='BUTTON'&&e.scrollWidth>e.clientWidth+1));}).length""")
    t.same(wide, 0, "nothing sticks out or is cut off")
    p.locator("#tpCheck [data-q=braked] [data-a=yes]").tap()
    t.same(saved(p)["answers"], {"braked": "yes"}, "answered by touch")


# where each name plate and its words land on the drawing page, found from the white plates themselves
PLATES = """()=>{const got=[],f=CanvasRenderingContext2D.prototype.fillText;let base=null;
  CanvasRenderingContext2D.prototype.fillText=function(s,x,y,...a){const m=this.getTransform(),p=m.transformPoint({x,y});got.push({s:String(s),x:p.x,y:p.y,half:this.measureText(s).width/2*m.a});return f.call(this,s,x,y,...a);};
  try{composeExport({...exportOpts(),sheet:'traffic',title:'T',pages:{draw:true}});}finally{CanvasRenderingContext2D.prototype.fillText=f;}return got;}"""


@check
def printed_names_stay_in_the_picture(t):
    p = start(t)
    p.evaluate("""()=>{const c=state.grid.cols,r=state.grid.rows;state.traffic={signs:[{id:'a',type:'gatein',x:0,y:r/2},{id:'b',type:'gateout',x:c,y:r/2},{id:'c',type:'gatepeople',x:c/2,y:r}]};refreshAll();}""")
    was = p.evaluate("String(textPlate)")
    words = {}
    for w in p.evaluate(PLATES):
        words.setdefault(w["s"], w)   # the picture is drawn before the key, which says the same names
    t.same(p.evaluate("String(textPlate)"), was, "the screen's own lettering is put back")
    left, right = words["Vehicle entry"], words["Vehicle exit"]
    edge = 60
    t.ok(left["x"] - left["half"] >= edge, f"at the left edge {left}")
    t.ok(right["x"] + right["half"] <= words["KEY"]["x"] - 20, f"at the right edge {right}")
    t.ok(left["x"] - left["half"] < edge + 40 and words["People’s entry"]["y"] < 1174, "and no further in than it has to be")
