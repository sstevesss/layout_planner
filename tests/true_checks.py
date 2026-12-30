"""Overlaps, gaps and "too close" go by true sizes: two things that only share a square are not in each other's way.

    python tests/check.py exact
"""
from drawn_true import BLUE, RED, scene
from places import SITE

CHECKS = []
SAID = "()=>checkLayout().map(i=>[i.code,i.text])"
# Floors filled at random with sized things, shapes drawn square by square, working space, zones and space to keep clear
FILL = """()=>{window.fill=(seed,n,x0,y0,x1,y1,tag='')=>{reseed(seed);const R=Math.random,cs=state.grid.cellSize,q=v=>Math.round(v*20)/20;
  for(let k=0;k<n;k++){const own=k%8===7,w=q(.3+R()*2.6),d=q(.2+R()*1.2),t=T(tag+k,'#4f86c6',w,d,{cells:own?[[0,0],[1,0],[0,1]]:null,op:!own&&R()<.6?Math.max(1,Math.round((.5+R())/cs)):0,wall:!own&&R()<.3,
      danger:!own&&R()<.4?Math.max(1,Math.round((.5+R())/cs)):0,clear:R()<.3?{front:q(R()*1.5),left:q(R())}:null}),r=Math.floor(R()*getRots(t).length);
    P(t,x0+Math.floor(R()*(x1-x0)),y0+Math.floor(R()*(y1-y0)),r);}};
  // true sizes against whole squares: what is said of each thing or two things. More about any of them is wrong
  window.versus=()=>{const who=i=>[i.code.split(':')[1]||'',...[...i.ids].sort()].join('+'),count=l=>l.reduce((m,i)=>m.set(who(i),(m.get(who(i))||0)+1),new Map());
    const a=checkLayout(null,true),b=checkLayout(),A=count(a),more=[...count(b)].filter(([k,n])=>n>(A.get(k)||0));return [a.length,b.length,more.length];};}"""


def check(fn):
    CHECKS.append(fn)
    return fn


@check
def exact_only_what_truly_touches(t):
    p = scene(t)
    said = lambda js: p.evaluate("()=>{state.types=[];state.instances=[];state.rules=[];" + js + ";done();return (" + SAID + ")();}")
    # A is 0.55 m deep on two half-metre squares. B is turned, 1.3 m along on three: they share a row of squares, with 5 cm between them
    two = "window.A=P(T('A','%s',1,.55),6,6);window.B=P(T('B','%s',%s,.55),6,7,1)"
    t.same(said(two % (BLUE, RED, 1.3)), [], "they share squares and do not touch: nothing is wrong")
    t.same(p.evaluate("errorsOf(checkLayout(null,true)).map(i=>i.code)"), ["overlap"], "by whole squares they overlap")
    t.same(said(two % (BLUE, RED, 1.4)), [], "to the millimetre: edges that touch are not an overlap")
    t.same(said(two % (BLUE, RED, 1.42)), [["overlap", "A overlaps B."]], "2 cm more and they do")
    # the figures and the count at the top agree with that
    t.same(said(two % (BLUE, RED, 1.3)), [], "back to the two that do not touch")
    t.same(p.evaluate("[(evalNow(),ui.lastEval.invalid.length),errorsOf(checkLayout()).length,standingP().asStands]"), [0, 0, True], "nothing is left out of the figures")
    # a spot by hand
    t.same(p.evaluate("[canPlace(B.id,6,7,1),fitsHere(B.id,6,7,1),fitsHere(B.id,6,6,1)]"), [False, True, False], "it may be put there by hand, and still not on top")
    t.same(p.evaluate("[B.x,B.y,B.r,B.placed]"), [6, 7, 1, True], "asking moves nothing")
    # working space: 1 m in front of a 0.55 m deep bench reaches 0.45 m less far than its squares do
    t.same(said("P(T('A','%s',1,.55,{op:2}),6,6);P(T('B','%s',1.3,.55),6,9,1)" % (BLUE, RED)), [], "clear of the space in front")
    t.same(said("P(T('A','%s',1,.55,{op:2}),6,6);P(T('B','%s',1.3,.55),6,8,1)" % (BLUE, RED)), [["access", "B blocks A's working space."]], "in the space in front")
    # by its true place
    t.same(said("window.A=P(T('A','%s',1,1),6,6);window.B=P(T('B','%s',1,1),8,6);setTrueAt(B,3.9,3)" % (BLUE, RED)), [["overlap", "A overlaps B."]], "one with a true place of its own, 10 cm over the other")


@check
def exact_never_more_than_by_squares(t):
    """Every project saved before was checked by whole squares. True sizes may only take problems away."""
    p = scene(t)
    p.evaluate(FILL)
    tot = [0, 0, 0]
    for seed in range(1, 121):
        cs = (.5, .25, 1)[seed % 3]
        got = p.evaluate("([seed,cs,n])=>{const s=blankState();s.grid=makeRectArea(12,9,cs,2,true);showState(s,true);fill(seed,n,2,2,s.grid.cols-3,s.grid.rows-3);return versus();}", [seed, cs, (6, 10, 16)[seed % 5 % 3]])
        tot = [a + b for a, b in zip(tot, got)]
    t.ok(tot[0] > 1000 and tot[1] < tot[0] * .97, f"120 random floors: {tot[0]} problems by squares, {tot[1]} by true sizes")
    t.same(tot[2], 0, "never more about the same things")
    for k in ("workshop", "yard", "storage", "site"):
        p.evaluate("async k=>{await (k==='site'?loadExampleSite():loadExample(k));if(dlgOpen())dlgDone(false);}", k)
        t.ok(p.evaluate("JSON.stringify(checkLayout())===JSON.stringify(checkLayout(null,true))"), f"{k}: word for word the same")


@check
def exact_across_a_wall(t):
    p = scene(t)
    p.evaluate(FILL)
    tot = [0, 0, 0]
    for seed in range(1, 31):
        p.evaluate("()=>{if(site.at)backToSite();}")
        p.evaluate(SITE)
        p.evaluate("""seed=>{fill(seed,7,5,14,12,26,'out');refreshAll();openPlace('shed');const c=state.grid.cols;
          for(let y=10;y<34;y++)for(let x=0;x<8;x++)if(state.grid.cells[y*c+x]===2)state.grid.cells[y*c+x]=1;fill(seed+999,7,4,10,12,34,'in');refreshAll();}""", seed)
        for go in ("()=>0", "()=>{backToSite();}"):
            p.evaluate(go)
            tot = [a + b for a, b in zip(tot, p.evaluate("versus()"))]
    t.ok(tot[0] > 300 and tot[1] < tot[0], f"30 random sites, inside and out: {tot[0]} problems by squares, {tot[1]} by true sizes")
    t.same(tot[2], 0, "never more about the same things")


@check
def exact_gaps_and_rules(t):
    p = scene(t)
    p.evaluate("()=>{window.A=P(T('A','%s',3.2,.75),6,6);window.B=P(T('B','%s',.8,.8),15,6);done();}" % (BLUE, RED))
    # A is 3.15 to 6.35 m across, B 7.6 to 8.4 m
    gap = "itemsFor(null,false).length&&findGaps(itemsFor(null,false)).filter(q=>q.across).map(q=>q.m)"
    t.ok(1.25 in p.evaluate(gap), f"on the sheet it is 1.25 m between them, not 1 m: {p.evaluate(gap)}")
    t.ok(1.25 in p.evaluate("dragGaps({id:B.id,x:15,y:6,r:0}).map(q=>q.m)"), "the same while one is dragged")
    rule = "d=>{state.rules=[{id:'r',kind:'apart',a:A.typeId,b:B.typeId,dist:d,keep:true}];refreshAll();evalNow();return [ui.lastEval.rulesBroken,brokenRules().length];}"
    got = [p.evaluate(rule, d) for d in (1.2, 1.25, 1.3)]
    t.same([g[0] for g in got], [0, 0, 1], f"'at least' rules go by it: {got}")
    t.same([g[1] for g in got], [0, 0, 1], "said the same in the list")
