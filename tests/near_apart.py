"""Near and apart, with a reason: wishes between two places, kept with the layout, said, seen and printed.

    python tests/check.py wish
"""
from dragging import floor

CHECKS = []
# two benches (the first at 10,10, the other at 24,14), a store and a bay, and two wishes
SET = """()=>{add('cab',1,1,1,'store');const s=state.instances.at(-1);Object.assign(s,{x:3,y:3,r:0,placed:true});
  state.zones.push({id:'wash',name:'Wash bay',color:'#22c55e'});for(let y=15;y<19;y++)for(let x=2;x<7;x++)state.grid.zones[y*state.grid.cols+x]=1;
  const [a,b]=state.instances;state.wishes=[{id:'w1',a:thingRef(a.id),b:thingRef(s.id),want:'must',why:['fetched all day']},{id:'w2',a:thingRef(b.id),b:zoneRef('wash'),want:'apart',why:['sparks']}];
  markBase();refreshAll();evalNow();return [a.id,b.id,s.id]}"""
WANTS = "()=>wishes().map(w=>[w.want,...w.why])"
BOTH = [["must", "fetched all day"], ["apart", "sparks"]]
TOAST = "()=>$('#toast').textContent"


def check(fn):
    CHECKS.append(fn)
    return fn


def settle(p, ms=150):
    p.wait_for_timeout(ms)


def wished(t, **kw):
    p = floor(t, **kw)
    ids = p.evaluate(SET)
    settle(p)
    return p, ids


@check
def wish_kept_in_files_undo_and_saved_layouts(t):
    p, (a, b, s) = wished(t)
    t.same(p.evaluate("()=>{const o=JSON.parse(JSON.stringify(serializeProject())),s=deserialize(o);return [o.needs,s.wishes.length,JSON.stringify(s.wishes)===JSON.stringify(state.wishes)]}"), [8, 2, True], "a file has them, and says what it needs")
    t.same(p.evaluate("()=>{const w=state.wishes;delete state.wishes;const o=serializeProject();state.wishes=w;return ['wishes' in o,o.needs||0]}"), [False, 0], "with none, a file is as it was")
    # a saved layout has its own; one saved before there were any says nothing about them
    p.evaluate("()=>{const w=state.wishes;delete state.wishes;saveSnapshot('Old',true);state.wishes=w;saveSnapshot('With',true);pushUndo();state.wishes=[{...w[0],want:'better',why:[]}];refreshAll();}")
    t.same(p.evaluate("()=>state.snapshots.map(n=>[sameWishes(n),inLayout(n,()=>wishes().length)])"), [[True, 1], [False, 2]], "what each says")
    t.ok("Near or apart wishes changed" in p.evaluate("()=>changeLines('snap:'+state.snapshots[1].id,'current')"), "listed as changed")
    p.evaluate("()=>{restoreSnapshot(state.snapshots[1].id)}")
    settle(p)
    p.evaluate("()=>{if(dlgOpen())$('#dlgOk').click()}")
    settle(p)
    t.same(p.evaluate(WANTS), BOTH, "restored with the layout")
    p.evaluate("undo()")
    t.same(p.evaluate(WANTS), [["better"]], "undo takes that back")
    p.evaluate("undo()")
    t.same(p.evaluate(WANTS), BOTH, "and the change before it")
    t.same(p.evaluate("()=>{delete state.wishes;return serializeProject().needs}"), 8, "one only in a saved layout still says so")


@check
def wish_from_a_tampered_file(t):
    p, (a, b, s) = wished(t)
    got = p.evaluate("""()=>{const o=JSON.parse(JSON.stringify(serializeProject())),w=o.wishes[0],bad='<img src=x onerror="window.hacked=1">';
      o.wishes=[null,7,{...w,a:'thing:nobody'},{...w,want:'constructor'},{...w,want:bad},{...w,b:w.a},{...w,a:{x:1}},{...w,id:bad,why:[bad,3,null,'a'.repeat(900),'x','y','z']},{...w,id:'again'},{...o.wishes[1],why:'sparks'}];
      const s=deserialize(o);return [s.wishes.length,/[<>"]/.test(s.wishes[0].id),s.wishes[0].why.length,Math.max(...s.wishes[0].why.map(x=>x.length)),s.wishes[1].why,deserialize({...o,wishes:'no'}).wishes===undefined]}""")
    t.same(got, [2, False, 4, 60, [], True], "only what makes sense is taken")


@check
def wish_goes_with_what_it_is_about(t):
    p, (a, b, s) = wished(t)
    p.evaluate("id=>{pick([id]);askDelete()}", s)
    settle(p)
    t.same([p.evaluate(WANTS), "A near or apart wish about it went too" in p.evaluate(TOAST)], [[["apart", "sparks"]], True], "gone with the store, and said")
    p.evaluate("undo()")
    t.same(p.evaluate(WANTS), BOTH, "undo brings back both")
    p.evaluate("()=>{deleteZone(0)}")
    settle(p)
    p.click("#dlgOk")
    settle(p)
    t.same([p.evaluate(WANTS), "went too" in p.evaluate(TOAST)], [[["must", "fetched all day"]], True], "gone with the bay")


@check
def wish_copied_with_things(t):
    p, (a, b, s) = wished(t)
    p.evaluate("ids=>{pick(ids);duplicateSelected()}", [a, s])
    t.same(p.evaluate(WANTS), BOTH + [["must", "fetched all day"]], "both ends copied: the wish too")
    p.evaluate("undo()")
    p.evaluate("id=>{pick([id]);duplicateSelected()}", a)
    t.same(p.evaluate(WANTS), BOTH, "near something that was not copied: not again")
    p.evaluate("undo()")
    p.evaluate("id=>{pick([id]);duplicateSelected()}", b)
    t.same(p.evaluate("()=>[wishes().length,wishes()[2].want,wishes()[2].b]"), [3, "apart", "zone:wash"], "keep apart is true of the copy too")
    p.evaluate("undo()")
    p.evaluate("id=>{pick([id]);cutSelected()}", a)
    settle(p)
    p.evaluate("pasteCopied()")
    t.same(p.evaluate("()=>wishes().map(w=>w.want).sort()"), ["apart", "must"], "cut and paste keeps it")
