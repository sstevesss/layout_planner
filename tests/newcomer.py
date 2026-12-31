"""Checks for what people new to the page ran into (see "First try-out" in PLAN.md).

Where v8.1 had the fault too, the same probe runs on both pages and v8.1 must show it.
"""
from using import settle

CHECKS = []
OLD = "reference/v8.1.html"
# a rack and a bench, both 2 x 1 m, on the plain starting floor
TWO = """()=>{const mk=(id,name)=>({id,name,color:'#4f86c6',qty:1,libraryKey:null,rotate:true,cells:rectCells(4,2),access:[],wall:[],danger:[],fill:false,
  zoneId:null,zoneStrict:false,rev:0,layer:'contents',placement:'floor'});
  state.types=[mk('a','Rack'),mk('b','Bench')];state.instances=[['ia','a',12,10],['ib','b',12,14]].map(([id,typeId,x,y])=>({id,typeId,x,y,r:0,placed:true,pinned:false}));
  refreshAll();evalNow();}"""


def check(fn):
    CHECKS.append(fn)
    return fn


def two(t, path="index.html"):
    p = t.page(path)
    p.evaluate(TWO)
    settle(p)
    return p


@check
def newcomer_objects_that_clash_stay_visible(t):
    for path in (OLD, "index.html"):
        p = two(t, path)
        p.evaluate("()=>{const i=instById('ib');i.x=14;i.y=11;refreshAll();evalNow();}")   # half over the rack
        settle(p)
        drawn = p.evaluate("()=>itemsFor(null,true,ui.lastEval).map(i=>i.it.id)")
        if path == OLD:
            t.ok("ib" not in drawn, "v8.1 leaves out the object that clashes")
        else:
            t.same(sorted(drawn), ["ia", "ib"], "both are drawn when they clash")
            white = p.evaluate("()=>{const c=document.querySelector('#grid'),k=c.width/c.getBoundingClientRect().width,x=17.5*ui.px*k,y=12.5*ui.px*k;return [...c.getContext('2d').getImageData(x,y,1,1).data].slice(0,3)}")
            t.ok(min(white) < 200, f"the bench's own corner is painted, not bare floor (it is {white})")
            t.ok("1 to look at" in p.inner_text("#warnBtn"), "and it is still counted as something to fix")


@check
def newcomer_all_twelve_stay_visible(t):
    """Everything piled in one spot: the count on screen and what is drawn agree."""
    p = t.page()
    p.evaluate("async()=>{await loadExample('workshop');state.instances.forEach(i=>{if(typeOf(i).placement!=='wall'){i.x=10;i.y=8;}});refreshAll();evalNow();}")
    settle(p)
    t.same(p.evaluate("()=>itemsFor(null,true).length"), p.evaluate("()=>state.instances.filter(i=>i.placed).length"), "as many drawn as placed")
    p.evaluate("()=>{saveSnapshot('Pile',true);openSide(6);}")
    p.locator("#snapList button", has_text="Look").first.click()
    settle(p)
    t.same(p.evaluate("()=>itemsFor(ui.preview.map,true).length"), 12, "and in a saved layout that no longer fits")


@check
def newcomer_undo_uses_the_current_shape(t):
    for path in (OLD, "index.html"):
        p = two(t, path)
        got = p.evaluate("""()=>{const t=typeById('a');pushUndo();Object.assign(t,{wall:backCells(4),rev:1});refreshAll();const before=checkLayout().length;
          pushUndo();instById('ib').x+=1;refreshAll();undo();return {before,after:checkLayout().length,used:getRots(typeById('a'))[0].wall.length};}""")
        if path == OLD:
            t.same(got, {"before": 1, "after": 0, "used": 0}, "v8.1 forgets the rack needs a wall")
        else:
            t.same(got, {"before": 1, "after": 1, "used": 4}, "after an undo the rack still needs its wall")


@check
def newcomer_saved_layout_still_counts_after_reload(t):
    for path in (OLD, "index.html"):
        p = two(t, path)
        fp = "sn=>sn.v8meta.fingerprint===v8Fingerprint()" if path == OLD else "sn=>sameModel(sn.v8meta)"
        p.evaluate("()=>{const t=typeById('a');t.rev=3;t.note='edited';refreshAll();saveSnapshot('Before',true);}")
        now = p.evaluate(f"()=>({fp})(state.snapshots[0])")
        later = p.evaluate(f"()=>{{loadState(deserialize(JSON.parse(JSON.stringify(serialize()))));return ({fp})(state.snapshots[0]);}}")
        t.same([now, later], [True, path != OLD], "the saved layout matches, then again after a reload" + (" (v8.1: it doesn't)" if path == OLD else ""))
    t.same(p.evaluate("()=>{typeById('a').cells.pop();return sameModel(state.snapshots[0].v8meta);}"), False, "a real change is still noticed")


@check
def newcomer_sheet_agrees_with_itself(t):
    p = two(t)
    said = p.evaluate("""()=>{state.rules=[{id:'r',a:'a',b:'b',kind:'near',dist:0.1}];instById('ib').y=18;refreshAll();const say=[],f=CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText=function(s,...r){say.push(String(s));return f.call(this,s,...r);};
      try{composeExport({title:'T',main:'current',before:'',paths:true,zones:true,grid:true,plan:false,legend:true,clear:false});}catch(e){say.push('ERR '+e.message);}
      CanvasRenderingContext2D.prototype.fillText=f;return say;}""")
    t.ok(any("1 rule not met" in s for s in said), f"the top says a rule isn't met: {[s for s in said if 'rule' in s or 'ERR' in s]}")
    t.ok(any(s.startswith("1 placement rule is not met") for s in said), "and so does the bottom")
    t.ok(not any("Everything fits" in s for s in said), "it doesn't say that everything fits")


@check
def newcomer_back_to_mine_and_select_all(t):
    p = two(t)
    p.evaluate("()=>{saveSnapshot('One',true);instById('ib').y=16;refreshAll();openSide(6);}")
    p.locator("#snapList button", has_text="Look").first.click()
    settle(p)
    p.locator("#previewBanner button", has_text="Back to mine").click()
    settle(p)
    t.ok("another layout" not in p.inner_text("#toolbar"), "the hint about another layout goes")
    p.locator("#grid").focus() if p.evaluate("document.querySelector('#grid').tabIndex>=0") else None
    p.keyboard.press("Control+a")
    t.same(p.evaluate("()=>[[...selection].sort(),getSelection().toString().length]"), [["ia", "ib"], 0], "Ctrl+A picks every object, and no words")
    p.keyboard.press("ArrowRight")
    t.same(p.evaluate("()=>state.instances.map(i=>i.x)"), [13, 13], "and they move together")
