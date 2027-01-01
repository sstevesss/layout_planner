"""Near and apart, with a reason: wishes between two places, kept with the layout, said, seen and printed.

    python tests/check.py wish
"""
from dragging import AT, floor
from common import more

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


TITLE = "()=>$('#nearModal .mh').innerText.trim()"


def press(p, what):
    p.click(f'#nearModal [data-wish="{what}"]')
    settle(p, 60)


@check
def wish_said_by_clicking(t):
    p, (a, b, s) = wished(t)
    p.evaluate("()=>{delete state.wishes;refreshAll()}")
    n = p.evaluate("undoStack.length")
    p.mouse.click(*p.evaluate(AT, [11, 11]))
    settle(p)
    more(p, "[data-a=near]")
    settle(p)
    t.ok("click the other place" in p.inner_text("#selTools") and not p.is_visible("#nearBar"), "says what to do")
    p.mouse.click(*p.evaluate(AT, [20, 3]))
    settle(p)
    t.ok(p.evaluate("wishPicking()") and not p.is_visible("#nearModal"), "bare floor is no place: still asking")
    p.mouse.click(*p.evaluate(AT, [3.5, 3.5]))
    settle(p)
    t.ok(p.evaluate(TITLE)==p.evaluate("([a,s])=>wishName(thingRef(a))+' and '+wishName(thingRef(s))",[a,s]) and p.is_disabled('#nearModal [data-wish="save"]'), "asks how the two should stand")
    press(p, "want:must"); press(p, "why:fetched all day"); press(p, "want:apart")
    t.same(p.evaluate("na.why"), [], "a reason to be near is not one to keep apart")
    press(p, "why:sparks"); press(p, "save")
    t.same([p.evaluate(WANTS), p.evaluate("undoStack.length"), p.evaluate("ui.mode"), p.evaluate("bay.id")], [[["apart", "sparks"]], n + 1, "arrange", None], "said in clicks alone, one undo step")
    # again on the same thing: what there is, to change or take away
    more(p, "[data-a=near]")
    settle(p)
    p.click('#nearModal [data-wish^="edit:"]')
    press(p, "want:better")
    p.fill("#wishOwn", "  heavy <b>parts</b> ")
    press(p, "save")
    t.same(p.evaluate(WANTS), [["better", "heavy <b>parts</b>"]], "changed, in their own words")
    t.ok("heavy <b>parts</b>" in p.inner_text("#nearModal .wishlist") and not p.query_selector("#nearModal .wishlist li b b"), "shown as typed")
    p.click('#nearModal [data-wish^="drop:"]')
    t.same(p.evaluate(WANTS), [], "taken away")
    p.evaluate("closeModals();undo()")
    t.same(len(p.evaluate(WANTS)), 1, "and back")


@check
def wish_said_from_lists_bays_and_areas(t):
    p, (a, b, s) = wished(t)
    p.evaluate("()=>{delete state.wishes;state.traffic=cleanTraffic({areas:[{id:'ld',kind:'loading',name:'Goods in',x:20,y:2,w:6,h:4}]},state.grid.cols,state.grid.rows);refreshAll()}")
    p.evaluate("openBayCard('wash',false,false)")
    more(p, "[data-y=near]")
    settle(p)
    p.select_option("#selTools select[data-wish]", "thing:" + b)
    settle(p)
    press(p, "want:apart"); press(p, "save")
    t.same(p.evaluate("wishes().map(w=>[w.a,w.b])"), [["zone:wash", "thing:" + b]], "a bay, and a thing from the list")
    p.evaluate("()=>{listWishes('')}")
    p.select_option("#nearModal select[data-wish=a]", "area:ld"); p.select_option("#nearModal select[data-wish=b]", "zone:wash")
    press(p, "pair"); press(p, "want:must"); press(p, "save")
    t.same(p.evaluate("wishes().length"), 2, "two from the list")
    p.evaluate("closeModals()")
    # from the traffic plan, and the other way round: the same pair is changed, not said twice
    p.evaluate("()=>{goTraffic(3);selectThing('area','ld')}")
    settle(p)
    p.click("#nearBar [data-m=more]")
    p.click("#trafficPanel [data-t=near]")
    settle(p)
    press(p, "more")
    t.same(p.evaluate("[wishPicking(),ui.mode]"), [True, "traffic"], "picking on the traffic plan")
    p.mouse.click(*p.evaluate(AT, [4, 17]))
    settle(p)
    t.same([p.evaluate(TITLE), p.evaluate("na.want")], ["Goods in and Wash bay", "must"], "the one there is")
    p.keyboard.press("Escape")
    p.evaluate("()=>{selectThing('area','ld');pickWish('area:ld')}")
    p.keyboard.press("Escape")
    t.same(p.evaluate("[na.from,ui.traffic.sel.id]"), [None, "ld"], "Esc stops, and it is still chosen")


# a room of 20 x 10 m with a wall down the middle that has a gap at the bottom, and a thing each side of the wall
WALLED = """()=>{closeModals();const s=blankState();s.grid=makeRectArea(20,10,.5,2,true);showState(s,true);const g=state.grid,r=roomBox();
  const x=r.x0+20;for(let y=r.y0;y<=r.y1-3;y++)g.cells[y*g.cols+x]=2;
  const put=(key,x,y)=>{const t=libType(LIBRARY.find(q=>q.key===key),1,1,1,key,.5);t.access=[];state.types.push(t);const i={id:uid(),typeId:t.id,x,y,r:0,placed:true,pinned:false};state.instances.push(i);return thingRef(i.id)};
  const a=put('bench',x-3,r.y0+1),b=put('table',x+2,r.y0+1),c=put('bin',x-3,r.y0+5);markBase();refreshAll();evalNow();window.W={a,b,c,x};return [a,b,c]}"""
SAY = "([a,b,want])=>{const s=wishNow({a,b,want,why:[]},ui.lastEval,measureItems());return [s.met,s.words]}"


@check
def wish_near_on_foot_and_apart_straight(t):
    p = t.page()
    a, b, c = p.evaluate(WALLED)
    settle(p)
    met, words = p.evaluate(SAY, [a, b, "must"])
    long = p.evaluate("()=>wishNow({a:W.a,b:W.b,want:'must',why:[]},ui.lastEval,measureItems()).line.long*state.grid.cellSize")
    t.ok(met is False and 13 < long < 19 and "on foot, far for this floor" in words, f"near goes round the wall: {words}, {long:.1f}")
    t.same(p.evaluate(SAY, [a, c, "must"])[0], True, "near on the same side")
    t.same(p.evaluate(SAY, [a, b, "apart"]), [True, "Met: 1.5 m apart, with a wall between"], "a wall keeps them apart, however close")
    t.same(p.evaluate(SAY, [a, c, "apart"]), [False, "Not yet: 1 m apart, close for this floor"], "nothing between")
    # a doorway right between them is no wall
    p.evaluate("()=>{const g=state.grid,r=roomBox();for(let y=r.y0;y<r.y0+5;y++)g.cells[y*g.cols+W.x]=1;markBase();refreshAll();evalNow()}")
    t.same([p.evaluate(SAY, [a, b, "apart"])[0], p.evaluate(SAY, [a, b, "must"])[0]], [False, True], "with the wall opened it is the other way about")
    p.evaluate("()=>{const g=state.grid,r=roomBox();for(let y=r.y0;y<=r.y1;y++)g.cells[y*g.cols+W.x]=2;markBase();refreshAll();evalNow()}")
    t.ok("no way on foot" in p.evaluate(SAY, [a, b, "better"])[1], "shut off altogether")
    p.evaluate("()=>{instById(refId(W.b)).placed=false;refreshAll();evalNow()}")
    got = p.evaluate(SAY, [a, b, "must"])
    t.ok(got[0] is None and "not on the floor" in got[1], "put aside: nothing to say yet")


@check
def wish_seen_when_asked_for(t):
    p, (a, b, s) = wished(t)
    tags = "()=>(render(),ui.wishTags.map(q=>q.words))"
    t.same(p.evaluate(tags), [], "nothing until asked for")
    p.evaluate("id=>{pick([id]);updateSelTools()}", a)
    got = p.evaluate(tags)
    t.ok(len(got) == 1 and got[0][0] == "Must be near, fetched all day" and "on foot" in got[0][1], f"the chosen thing's own, in words: {got}")
    p.evaluate("deselect()")
    p.evaluate("()=>{$('#optNear').click()}")
    t.same(len(p.evaluate(tags)), 2, "all of them with the switch")
    t.same(p.evaluate("()=>{const [q,o]=ui.wishTags;return q.x<o.x+o.w&&o.x<q.x+q.w&&q.y<o.y+o.h&&o.y<q.y+q.h}"), False, "words off each other")
    p.reload()
    p.wait_for_function("typeof state==='object'&&!!state")
    t.same(p.evaluate("ui.showNear"), True, "the switch is remembered")
    p.evaluate("()=>{closeModals();listWishes('')}")
    t.ok("a guide for comparing, not a rule" in p.inner_text("#nearModal"), "how far is far is said")
    p.evaluate("()=>{state.wishes=Array.from({length:4},(_,i)=>({...state.wishes[0],id:'m'+i}));listWishes('')}")
    t.ok("Most of these say must" in p.inner_text("#nearModal"), "a hint when most are must")
    p.evaluate("()=>{closeModals();state.wishes=[];delete state.wishes}")


@check
def wish_printed_as_a_short_list(t):
    p, (a, b, s) = wished(t)
    p.evaluate("()=>{window.said=[];const was=changeBlock;changeBlock=(h,l,...r)=>{said.push([h,l]);return was(h,l,...r)}}")
    sheet = "o=>{said.length=0;const c=composeExport({...exportOpts(),main:'current',before:null,sheet:'layout',...o});return [said.find(x=>x[0].startsWith('NEAR'))?.[1]||null,c.height]}"
    lines, tall = p.evaluate(sheet, {})
    t.ok(len(lines) == 3 and "must be near, fetched all day. Met: " in lines[0] + lines[1] and ": keep apart, sparks. " in lines[1] and "not a rule" in lines[2], f"each in a line, and what far is: {lines}")
    picture = "()=>composeExport({...exportOpts(),main:'current',before:null,sheet:'layout'}).toDataURL()"
    was = p.evaluate(picture)
    p.evaluate("()=>{$('#optNear').click()}")
    t.ok(p.evaluate(picture) == was, "View switches change nothing on paper")
    t.same(p.evaluate(sheet, {"near": False})[0], None, "left out when not wanted")
    # one bay: only what touches it, the other end outside or not
    lines, _ = p.evaluate(sheet, {"part": "zone:wash"})
    t.ok(len(lines) == 2 and "Wash bay: keep apart" in lines[0], f"a sheet of the bay: {lines}")
    # before and after: said of the plan itself, each with its own figures
    p.evaluate("()=>{saveSnapshot('Before it all',true);putAt(state.instances[0],24,3,0);refreshAll();evalNow()}")
    now, then = p.evaluate(sheet, {"before": "snap:" + p.evaluate("state.snapshots[0].id")})[0], p.evaluate(sheet, {"main": "snap:" + p.evaluate("state.snapshots[0].id")})[0]
    t.ok(now[0] != then[0] and now[1] == then[1], "a saved layout is measured as it was")
    t.ok(not [x for x in now + then if "safe" in x.lower() or "complian" in x.lower()], "words kept off paper")
    p.evaluate("()=>{delete state.wishes;state.snapshots=[];refreshAll()}")
    t.same(p.evaluate(sheet, {})[0], None, "none said, none printed")
