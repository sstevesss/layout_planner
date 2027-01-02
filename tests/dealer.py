"""The large example site: src/js/27h-example-dealer.js.

    python tests/check.py dealer
"""
CHECKS = []


def check(fn):
    fn.__name__ = "dealer_" + fn.__name__
    CHECKS.append(fn)
    return fn


@check
def opens_and_is_sound(t):
    p = t.page(width=1366, height=768)
    p.evaluate("closeModals()")
    p.click("#projMenu > button")
    p.click("#menuDealer")
    p.wait_for_function("state.name==='Example equipment dealer'")
    p.wait_for_timeout(600)
    t.same(p.evaluate("[state.places.length,state.traffic.areas.filter(a=>a.kind==='building').length]"), [15, 15], "every building has an inside")
    t.same(p.evaluate("Math.round(state.grid.cols*state.grid.cellSize)"), 702, "true size")
    # 1 m is 1 m: what the app itself measures between walls known from the survey photo
    t.same(p.evaluate("""['Parts warehouse','Component rebuild centre','New machines, paint and track'].map(n=>{const a=state.traffic.areas.find(q=>q.name===n),f=state.places.find(q=>q.area===a.id).storeys[0].s.grid,c=state.grid.cellSize;
      let x0=1e9,x1=-1,y0=1e9,y1=-1;f.cells.forEach((v,i)=>{if(v===2){const x=i%f.cols,y=i/f.cols|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}});
      return [a.w*c,a.h*c,(x1-x0+1)*f.cellSize,(y1-y0+1)*f.cellSize]})"""), [[200, 60, 200, 60], [75, 166, 75, 166], [112, 34, 112, 34]], "the same true size from outside and from inside")
    t.same(p.evaluate("state.places.filter(q=>!q.storeys[0].s.instances.some(i=>i.placed)).map(q=>areaOnSite(q.area).name)"), [], "every building has a door")
    t.same(p.evaluate("trafficIssues().map(i=>i.text||i.msg||'').filter(s=>/into a wall|overlaps a building/.test(s))"), [], "no route runs into anything")
    t.same(p.evaluate("state.places.filter(q=>q.storeys.length>1).map(q=>[areaOnSite(q.area).name,q.storeys[1].s.zones.map(z=>z.name)])"), [["Institute and machining", ["Lab", "Office"]]], "a lab and an office upstairs")
    words = p.evaluate("JSON.stringify(serializeProject())").lower()
    t.ok("guess" not in words and "data:image" not in words, "no notes to ourselves and no photo in it")
    # kept and opened again, it is the same
    t.ok(p.evaluate("(()=>{const a=serializeProject(),s=deserialize(JSON.parse(JSON.stringify(a)));return s.places.length===15&&s.grid.lines.length===a.grid.lines.length&&s.traffic.areas.length===a.traffic.areas.length})()"), "opens again from a file")


@check
def drawn_in_full(t):
    """The one that shows how far a plan can be taken: ground, barriers, fences, crossings, and nothing dropped for being too many"""
    p = t.page(width=1366, height=768)
    p.evaluate("async()=>{await loadExampleSite(()=>exampleDealer());closeModals();}")
    t.same(p.evaluate("Object.keys(GROUND_KINDS).filter(k=>!state.ground.some(q=>q.kind===k))"), [], "every kind of ground is on it")
    t.same(p.evaluate("[state.ground.length-DEALER_GROUND.length,state.traffic.barriers.length-DEALER_BARRIERS.length,state.traffic.crossings.length-DEALER_CROSSINGS.length,DEALER_SOLIDS.filter(s=>!state.traffic.areas.some(a=>a.kind==='solid'&&a.name===s[0])).length]"), [0, 0, 0, 0], "all that was written down is there")
    t.same(p.evaluate("trafficIssues().map(i=>i.key.split(':')[0]).filter(k=>['solid','wall','into','soft','water','walksolid','parked','walk'].includes(k))"), [], "its routes keep off buildings, sheds, parked machines and soft ground")
    at = lambda x, y: f"groundAt([{x}-1,{y}-18]).kind"
    t.same(p.evaluate(f"[{at(70, 88)},{at(460, 300)},{at(620, 200)},{at(620, 275)},{at(40, 47)},{at(360, 385)}]"), ["road", "hard", "gravel", "earth", "water", "earth"], "the ground at places known from the photo")


@check
def every_building_can_be_gone_into(t):
    p = t.page(width=1366, height=768)
    p.evaluate("async()=>{await loadExampleSite(()=>exampleDealer());closeModals();goLayout();}")
    p.wait_for_timeout(400)
    for name in p.evaluate("state.places.map(q=>areaOnSite(q.area).name)"):
        p.evaluate("n=>openPlace(siteState().traffic.areas.find(a=>a.name===n).id)", name)
        p.wait_for_timeout(120)
        t.ok(p.evaluate("!!site.at&&errorsOf(checkLayout()).length===0"), f"{name}: opens, with nothing wrong in it: {p.evaluate('errorsOf(checkLayout()).map(x=>x.msg||x.text)')}")
        p.evaluate("backToSite()")


@check
def prints_on_its_page(t):
    """So large a site is drawn smaller, not over its key and off the paper"""
    p = t.page(width=1366, height=768)
    p.evaluate("async()=>{await loadExampleSite(()=>exampleDealer());closeModals();window.drawn=[];const was=drawPlan;drawPlan=(G,t,bb,px,zoom,x,...r)=>{drawn.push([x+(bb.x1-bb.x0+1)*px*zoom,G.canvas.width/(G.getTransform().a||1)]);return was(G,t,bb,px,zoom,x,...r)};openExport();}")
    p.wait_for_function("drawn.length>1")
    t.same(p.evaluate("drawn.filter(([right,page])=>right>page)"), [], "every drawing ends before the page does")


@check
def names_on_paper_can_be_read(t):
    """With a hundred and more areas the names lay on top of each other. Every building keeps its name"""
    p = t.page(width=1366, height=768)
    p.evaluate("async()=>{await loadExampleSite(()=>exampleDealer());closeModals();window.said=[];const was=drawAreaName;window.put=[];drawAreaName=(G,px,a,s,i,taken)=>{const n=taken?taken.length:0;was(G,px,a,s,i,taken);if(taken)put.push([a.kind,a.name,taken.length>n,a.w*px>=areaNameWide(G,a),taken.slice(n)[0],taken.slice(0,n)]);};openExport();}")
    p.wait_for_function("put.length>100")
    t.same(p.evaluate("put.filter(q=>q[0]==='building'&&!q[2]).map(q=>q[1])"), [], "every building is named")
    t.same(p.evaluate("put.filter(q=>q[2]&&!q[3]&&q[0]!=='building'&&q[5].some(o=>o.x+2<q[4].x+q[4].w&&o.x+o.w-2>q[4].x&&o.y+2<q[4].y+q[4].h&&o.y+o.h-2>q[4].y)).map(q=>q[1])"), [], "a name too long for its area is only where no other is")


@check
def looked_over_once_for_each_redraw(t):
    """Opening it took 3.5 seconds when the same warnings were worked out again for every part of the screen"""
    p = t.page(width=1366, height=768)
    p.evaluate("async()=>{await loadExampleSite(()=>exampleDealer());closeModals();goTraffic(2);window.timesLooked=0;const was=findTrafficIssues;findTrafficIssues=(...a)=>{if(!a[1]&&!site.at)timesLooked++;return was(...a);};}")
    t.same(p.evaluate("(()=>{timesLooked=0;renderTraffic();return timesLooked})()"), 1, "once for the panel")
    t.same(p.evaluate("(()=>{timesLooked=0;checkButtonAgain();return timesLooked})()"), 1, "once for the check button")
    t.same(p.evaluate("""(()=>{const say=()=>trafficIssues().map(i=>i.key).join();const a=say();let b;oneLook(()=>{say();});state.traffic.routes.shift();b=say();return a!==b})()"""), True, "and a change is seen at once")
