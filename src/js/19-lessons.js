/* ===================== v7: small, user-paced lessons ===================== */
let tut = null, tutTimer = null;
const TUT = [];
const LESSON_RECOVERY = '5s-lesson-recovery-v7';
const tq = s => document.querySelector(s);
const isOpen = id => !$(id).classList.contains('hidden');
const cardFor = re => $$('#bank .card.obj').find(c => re.test(c.querySelector('.name').textContent));
const findType = re => state.types.find(t => re.test(t.name));
// the first placed object of a type (by name), where it is on screen, and whether it is the selected one
const placedOf = re => { const t = findType(re); return t && state.instances.find(i => i.typeId === t.id && i.placed); };
const rectOfItem = it => it ? cellRect(it.x, it.y, getRots(typeOf(it))[it.r].w, getRots(typeOf(it))[it.r].h) : $('#canvasWrap');
const selItem = () => { const it = ui.selected && instById(ui.selected); return it && it.placed ? it : null; };
function lessonChooser() { if (tut) return; closeModals(); openModal('#lessonModal'); }
function lessonAdd(key, qty = 1) {
  const p = LIBRARY.find(p => p.key === key);
  pushUndo(); const t = libType(p, p.w, p.d, qty, p.name);
  state.types.push(t); syncInstances(t); closeModals(); refreshAll(); toast(lastStarterMessage); return t;
}
/* The lessons run on either screen. `part` is the step of the old screen a lesson's step needs: on the new one that is a panel,
   opened for the person and named, since they will look for it in the Menu afterwards. `floor`: the work is on the floor, so no panel */
const openPart = n => { if (ns.on) openSide(n, false); else goStep(n); };
const clearFloor = n => { if (ns.on) { closeSide(); goStep(2); } else goStep(n); };
const partOpen = n => ns.side === 'step' && !trafficView() && SIDE_TITLES[ui.step] === SIDE_TITLES[n];
// On the new screen a panel or the list can be shut, or the traffic plan opened, in the middle of a step: first the way back
function wayBack(s) {
  if (!ns.on || tut.complete || tut.quit || s.final || modalOpen()) return null;
  if (trafficView()) return { text: 'Click <b>Layout</b> to go back to the lesson.', target: $('#btnLayout') };
  if (s.list && !$('#shelf').getClientRects().length) return { text: 'Click <b>Things</b> to open the list.', target: $('#strip [data-tool3=things]') };
  // on a narrow screen the buttons for a chosen thing take the check button's place
  if (s.usesCheck && !$('#warnBtn').getClientRects().length) return { text: 'Click an empty part of the floor, or press <b>Esc</b>, to let go of what is chosen. The check button comes back.', target: $('#canvasWrap') };
  if (!s.part || partOpen(s.part) || ui.preview) return null;
  const item = $(`header [data-side="${s.part}"]`), name = SIDE_TITLES[s.part];
  return { text: `Open the <b>Menu</b> and choose <b>${name}</b>.`, target: item.getClientRects().length ? item : $('header .menu > button') };
}
// said once, on the first of the steps that use a panel
const whereItIs = s => ns.on && s.part && !tut.complete && partOpen(s.part) && !modalOpen() && TUT[tut.i - 1]?.part !== s.part ? `<br><br>This panel is in the <b>Menu</b>, under <b>${SIDE_TITLES[s.part]}</b>.` : '';
const LIB_WORDS = { bench: ['a workbench', '2 workbenches'], rack: ['racking'], bin: ['a waste bin'], pedestrian: ['a pedestrian door'] };
function libLesson(key, qty = 1) {
  const p = LIBRARY.find(p => p.key === key), what = LIB_WORDS[key][qty > 1 ? 1 : 0];
  const have = () => state.types.filter(t => t.libraryKey === key).reduce((n, t) => n + t.qty, 0);
  const done = () => 'Added. The library stays open for adding more. Click <b>Done</b> to close it.';
  const add = () => ns.on ? `Click <b>More…</b> in the list of things to add ${what}. Later you can also drag things from the list straight onto the floor.` : `Click <b>From library</b> to add ${what}.`;
  return { title: `Add ${what}`, list: true, enter: () => { clearFloor(2); if (ns.on) { ns.list = true; keepFit(() => {}); } },
    text: () => isOpen('#libModal') && have() >= qty ? done() : !isOpen('#libModal') ? (have() >= qty ? `Added. Look at the floor, then click Next.` : `${add()} New things go on the floor if there is room. Doors, and anything that does not fit, wait in <b>Put aside</b>.`) : libSel.key !== key ? `Choose <b>${p.name}</b> in the library.` : +$('#libQty').value < qty ? `Set <b>Quantity</b> to <b>${qty}</b>.` : `Click <b>Add to my objects</b>.`,
    target: () => isOpen('#libModal') && have() >= qty ? $('#libClose') : !isOpen('#libModal') ? $(ns.on ? '#shelfMore' : '#btnLib') : libSel.key !== key ? tq(`.libitem[data-k="${key}"]`) : +$('#libQty').value < qty ? $('#libQty') : $('#libAdd'),
    check: () => !isOpen('#libModal') && !ui.placing && have() >= qty,
    doit: () => { if (have() < qty) lessonAdd(key, qty - have()); }
  };
}
function goalLesson(goal) {
  return { title: 'Choose ' + GOALS[goal], part: 5,
    text: () => `Choose <b>${GOALS[goal]}</b> in Goal.<br><br>${goal === 'space' ? 'This looks for more clear floor. You do not need jobs for this goal.' : 'This uses the job you just described. The pinned door stays where it is.'}`,
    target: () => $('#goal'), check: () => state.settings.goal === goal,
    doit: () => { pushUndo(); state.settings.goal = goal; refreshAll(); }
  };
}
function optimiseLesson() {
  return { title: 'Find better layouts', part: 5, enter: () => { tut.resultBaseline = ui.results; },
    text: () => ui.worker ? 'Searching. When options appear, take a look, then click Next.' : 'Click <b>Find better layouts</b>. The planner tries other arrangements and shows you the best ones.',
    target: () => $('#btnOptimise'), check: () => !!ui.results && ui.results !== tut.resultBaseline && ui.results.list.length > 0,
    doit: () => { if (!ui.worker) startOptimise(); }
  };
}
function previewLesson() {
  return { title: 'Look at an option', part: 5, enter: () => { tut.previewBaseline = ui.preview; },
    text: () => 'Click <b>Look</b> on an option. Check the floor, and the figures in the list of options.<br><br>You can look at the others too. Looking does not change your layout.',
    target: () => tq('#results [data-pv]'), check: () => !!ui.preview && ui.preview.kind === 'opt' && ui.preview !== tut.previewBaseline,
    doit: () => { if (ui.results) previewResult(0); }
  };
}
function applyLesson() {
  return { title: 'Apply the one you like', part: 5, enter: () => { tut.applyBaseline = ui.lastApplied; },
    text: () => `When you are happy with one, click <b>${ui.preview ? 'Apply this layout' : 'Apply'}</b>.<br><br>Your old layout is kept under <b>Saved layouts</b>.`,
    target: () => ui.preview ? $('#pvApply') : tq('#results [data-ap]'), check: () => ui.lastApplied > tut.applyBaseline,
    doit: () => { if (ui.results) applyResult(ui.preview && ui.preview.kind === 'opt' ? ui.preview.idx : 0); }
  };
}
function exportLesson() {
  return { title: 'Make a before-and-after picture', enter: () => clearFloor(6),
    text: () => isOpen('#expModal') ? 'Check that <b>Compare with</b> shows your Before layout. You can use <b>Download picture</b> or <b>Print</b> if you like.<br><br>When you have finished looking, click Next.' : `Click <b>${ns.on ? 'Share' : 'Picture or print…'}</b>. It can show your Before and After layouts side by side.`,
    target: () => isOpen('#expModal') ? $('#exBefore') : $(ns.on ? '#btnExportImg' : '#btnExportImg2'), check: () => isOpen('#expModal'), doit: openExport
  };
}
function finishLesson() {
  return { title: 'Lesson complete', final: true, text: () => {
    const b = state.snapshots[0], st = b && ui.snapStats[b.id], cs = state.grid.cellSize, was = (st && st.cs) || cs;
    let summary = '';
    if (tut.course === 'space' && st && ui.current) summary = `<b>Largest clear area:</b> ${fmtM(st.clear * was * was)} → ${fmtM(ui.current.space.largest.area * cs * cs)} m².<br><br>`;
    if (tut.course === 'walk' && st && st.total != null && ui.currentTotal != null) summary = `<b>Walking per shift:</b> ${fmtM(st.total * was)} → ${fmtM(ui.currentTotal * cs)} m.<br><br>`;
    return summary + (tut.course === 'space' ? 'You made more usable floor space without adding any jobs. The <b>Cut the walking</b> lesson covers jobs and how often they happen.' : 'You described a job, said how often it happens and compared layouts. Space and walking are separate goals: choose the one that suits you.') + '<br><br>' + endChoice();
  }};
}
// The two buttons under the last step, and what each does with your own project.
function endChoice() {
  return 'Click <b>Restore my project</b> to get back what you had before.' + (tut.wasEmpty ? ' <b>Keep practice</b> carries on with this practice one.' : ' <b>Keep practice</b> keeps this practice one as a new project. Yours stays under Menu, My projects.');
}
// what a job step visits, whether it was picked as "any" or as one in particular
const stepName = s => areaOf(s)?.name || typeById(specificId(s) ? instById(specificId(s))?.typeId : s)?.name;
function makeLessonsBase(course) {
  const tail = [goalLesson(course === 'space' ? 'space' : 'walk'), optimiseLesson(), previewLesson(), applyLesson(), exportLesson(), finishLesson()];
  if (course === 'walk') {
    const route = ['Door','Racking','Workbench','Door'];
    return [
      { title: 'Lesson 2 · Cut the walking', info: true, text: () => 'Start with a ready-made workshop and a pinned door. You will describe a job, then find layouts with less walking.<br><br>Your own project is set aside. Every step waits for Next. You can drag this guide by its header.' },
      { title: 'Add a job', part: 4, text: () => 'Click <b>+ New job</b>. A job is the order you visit things in. It is not another object. You then click its stops on the floor.', target: () => $('#btnNewJob'), check: () => state.jobs.length > 0, doit: () => $('#btnNewJob').click() },
      ...route.map((name, k) => ({ title: `Visit ${k+1} · ${name}`, floor: true, part: 4,
        text: () => `${ui.picking ? `Click the <b>${name}</b> on the floor` : `Click <b>Click the stops on the floor</b> on the job, then click the <b>${name}</b>`}${k === 3 ? ' again to finish back at the door' : ''}.<br><br>The whole job is Door → Racking → Workbench → Door.`,
        target: () => ui.picking ? rectOfItem(placedOf(new RegExp('^' + name + '$', 'i'))) : tq('#jobs [data-a=pick]'), check: () => state.jobs.some(j => j.steps.length >= k+1 && route.slice(0,k+1).every((n,i) => stepName(j.steps[i]) === n)),
        doit: () => { const j=state.jobs[0]; if(!j)return; pushUndo(); j.steps=route.slice(0,k+1).map(n=>state.types.find(t=>t.name===n).id);refreshAll(); }
      })),
      { title: 'Set how often the job happens', part: 4, text: () => `${ui.picking ? 'Click <b>Done</b>. Then type' : 'Type'} <b>10</b> in the box beside <b>times a shift</b>, then click outside it.<br><br>The walking figure counts the whole job ten times. Look at the path on the floor, and at <b>Walking per shift</b> under <b>Figures</b>.`, target: () => ui.picking ? $('#pickDone') : tq('#jobs input[data-a=freq]'), check: () => state.jobs.some(j => j.steps.length >= 4 && +j.freq === 10), doit: () => { endPicking(); pushUndo(); state.jobs[0].freq=10;refreshAll(); } },
      { title: 'Save your Before layout', part: 3, text: () => 'Click <b>Save as ‘Before’</b>. This keeps the floor, objects and jobs as they are now, to compare against.', target: () => $('#btnSaveBefore'), check: () => state.snapshots.length > 0, doit: () => $('#btnSaveBefore').click() },
      ...tail
    ];
  }
  return [
    { title: 'Lesson 1 · Make more usable space', info: true, text: () => 'Make a floor, add a few objects and find a layout with more clear floor. There are no jobs in this lesson.<br><br>Do each action, look at the result, then click Next. Your own project is set aside.<br><br>You can drag this guide by its header. Double-click the header to move it back beside the highlight.' },
    { title: 'Create the practice floor', part: 1, enter: () => { $('#naL').value=10;$('#naW').value=7;$('#naM').value=2;$('#naWalls').checked=true; },
      text: () => isOpen('#areaModal') ? 'Keep <b>10 × 7 m</b>, <b>0.5 m</b> squares and walls, then click <b>Create floor</b>.' : 'Click <b>From measurements…</b>. We have filled in a 10 × 7 m practice floor.',
      target: () => isOpen('#areaModal') ? $('#naCreate') : $('#btnNewArea2'), check: () => state.grid.cells.includes(1),
      doit: () => { pushUndo();state.grid=makeRectArea(10,7,0.5,2,true);closeModals();fitZoom();refreshAll(); }
    },
    libLesson('bench',2), libLesson('rack'), libLesson('bin'),
    { title: 'Notice the working space', info: true, enter: () => { clearFloor(2);ui.showAccess=true;$('#optAccess').checked=true;render(); },
      text: () => 'The shaded strip is <b>working space</b>: floor kept free for someone using the object.<br><br>The dark edge on the racking is its <b>wall side</b>, which goes against a wall. Better layouts keep both rules.', target: () => $('#canvasWrap') },
    { title: 'Move an object', optional: true, enter: () => { clearFloor(3);setMode('arrange');tut.moveBaseline=ui.lastMoved; },
      text: () => 'Drag a workbench to another spot. Its working space moves with it. Press <b>R</b> while dragging to turn it.<br><br>An orange outline means it needs attention. This step is optional.',
      target: () => rectOfItem(placedOf(/workbench/i)),
      check: () => ui.lastMoved > tut.moveBaseline },
    { title: 'Save your Before layout', part: 3, text: () => 'Click <b>Save as ‘Before’</b>. This keeps the floor, objects and jobs as they are now, to compare against.', target: () => $('#btnSaveBefore'), check: () => state.snapshots.length > 0, doit: () => $('#btnSaveBefore').click() },
    ...tail
  ];
}
function makeLessons(course) {
  const steps = makeLessonsBase(course);
  if (course === 'space') {
    steps.splice(
      5,
      0,
      {
        title: 'Put something aside',
        floor: true,
        enter: () => clearFloor(3),
        text: () =>
          'Click a bench on the floor, then <b>Put aside</b> in the bar of buttons for it. It comes off the floor but stays in your project.',
        target: () => selItem() ? $('#selTools [data-a=aside]') : rectOfItem(placedOf(/workbench/i)),
        check: () => state.instances.some(i => !i.placed),
        doit: () => {
          const it = state.instances.find(i => i.placed);
          if (it) {
            ui.selected = it.id;
            selection = new Set([it.id]);
            removeSelected();
          }
        },
      },
      {
        title: 'Put it back as a rough draft',
        part: 3,
        text: () =>
          'Click <b>Place</b> in the <b>Put aside</b> list, then click the floor. You can drop it anywhere, even where it doesn’t fit: an orange outline means it needs attention.',
        target: () => ui.placing ? $('#canvasWrap') : $('#stage'),
        check: () => state.instances.every(i => i.placed),
        doit: () => {
          pushUndo();
          state.instances
            .filter(i => !i.placed)
            .forEach(i => {
              if (!autoPlace(i.id)) putAt(i, 5, 5, i.r).placed = true;
            });
          refreshAll();
        },
      },
      {
        title: 'See what needs attention',
        usesCheck: true,
        info: true,
        text: () =>
          'The check button, marked here, says <b>Everything fits</b> or how many things need attention. Click it whenever you like. Checking never removes anything. A rough draft is fine: finding better layouts can move things that clash, but not pinned things.',
        target: () => isOpen('#reviewModal') ? tq('#reviewModal .modal') : isOpen('#scorePop') ? $('#scorePop') : $('#warnBtn'),
      },
    );
  }
  return steps;
}

function cellRect(x,y,w=1,h=1) { const r=cv.getBoundingClientRect();return {left:r.left+x*ui.px,top:r.top+y*ui.px,right:r.left+(x+w)*ui.px,bottom:r.top+(y+h)*ui.px,width:w*ui.px,height:h*ui.px,cell:true}; }
function seedWalkingLesson() {
  const add = (key, qty) => {
    const p = LIBRARY.find(p => p.key === key),
      t = libType(p, p.w, p.d, qty, p.name);
    state.types.push(t);
    syncInstances(t, false);
    return t;
  };
  const door = add('door', 1),
    rack = add('rack', 1),
    bench = add('bench', 2),
    bin = add('bin', 1);
  const put = (t, k, x, y, r = 0, fixed = false) =>
    Object.assign(putAt(state.instances.filter(i => i.typeId === t.id)[k], x, y, r), { placed: true, pinned: fixed });
  // The door occupies the top wall, with approach space facing inside. No wall is erased.
  put(door, 0, 12, 2, 0, true);
  put(rack, 0, 3, 3);
  put(bench, 0, 17, 5);
  put(bench, 1, 4, 12);
  put(bin, 0, 21, 15);
  refreshAll();
}

function tutStartBase(course='space') {
  if(tut)return;
  if(proj.stopped){closeModals();return toast('First choose what to do about the other tab.');}
  if(ui.worker)stopWorker();if(ui.placing)stopPlacing();if(ui.bgTool)setBgTool(null);closeModals();if(ui.preview)exitPreview(true);flushSave();
  const saved=JSON.stringify(serializeProject());
  tut={i:0,wasEmpty:projectEmpty(),course:course==='walk'?'walk':'space',saved,step:ui.step,frame:{side:ns.side,list:ns.list},undo:undoStack.slice(),redo:redoStack.slice(),prefs:{showAccess:ui.showAccess,showClear:ui.showClear},html:'',pos:null,quit:false,complete:false};
  try{sessionStorage.setItem(LESSON_RECOVERY,saved);}catch(e){}
  if(ns.on){setHand(false);ns.side=null;goStep(2);drawFrame();}
  TUT.splice(0,TUT.length,...makeLessons(tut.course));undoStack.length=0;redoStack.length=0;
  const s=blankState();s.name=tut.course==='space'?'Space practice (tutorial)':'Walking practice (tutorial)';s.settings.starterCreated=0;
  s.grid=tut.course==='space'?{cols:26,rows:20,cellSize:0.5,cells:new Uint8Array(520),zones:new Uint8Array(520)}:makeRectArea(10,7,0.5,2,true);
  loadState(s,{fit:true});ui.askedBefore=true;
  if(tut.course==='walk')seedWalkingLesson();
  setMode('arrange');$('#tutCoach').classList.remove('hidden');tutGo(0);clearInterval(tutTimer);tutTimer=setInterval(tutTick,250);
}
function tutStart(course = 'space') {
  const advanced = ['building', 'draft', 'areas', 'plan'].includes(course);
  tutStartBase(advanced ? 'space' : course);
  if (!tut) return;
  if (advanced) {
    state.grid = makeRectArea(10, 7, 0.5, 2, true);
    fitZoom();
    tut.course = course;
    state.name = { building: 'Doors practice', draft: 'Drafts practice', areas: 'Named areas practice', plan: 'Site plan practice' }[course] + ' (tutorial)';
    $('#projName').value = state.name;
    TUT.splice(0, TUT.length, ...advancedLesson(course));
    tutGo(0);
    refreshAll();
  }
}

function tutGo(i) {
  if(!tut)return;closeModals();if(ui.placing)stopPlacing();
  tut.i=Math.max(0,Math.min(TUT.length-1,i));tut.seen=null;tut.complete=false;tut.quit=false;tut.html='';tut.pos=null;
  const s=TUT[tut.i];if(s.part&&!(ns.on?partOpen(s.part):ui.step===s.part&&!trafficView()))openPart(s.part);if(s.enter)s.enter();if(s.usesCheck&&ns.on){ui.selected=null;selection.clear();updateSelTools();render();}if(s.final)confetti();tutTick();
}
function tutCheck(s) { try{return !!(s.check&&s.check());}catch(e){return false;} }
function tutTick() { if(!tut)return;const s=TUT[tut.i];if(tutCheck(s))tut.complete=true;renderCoach(s,tut.complete);placeSpot(s); }
function renderCoach(s,ok) {
  const back=wayBack(s);let text=back?back.text:s.text?s.text()+whereItIs(s):'';let foot='';
  if(tut.quit){text='Leave this lesson? Keep the practice project or restore your original project.';foot='<button class="btn sm" type="button" data-t="stay">Keep going</button><button class="btn sm" type="button" data-t="keep">Keep practice</button><button class="btn sm primary" type="button" data-t="home">Restore my project</button>';}
  else if(s.final){foot='<button class="btn sm" type="button" data-t="keep">Keep practice</button><button class="btn sm primary" type="button" data-t="home">Restore my project</button>';}
  else{foot=`<button class="btn sm" type="button" data-t="back" ${tut.i?'':'disabled'}>Back</button><span class="spacer"></span>${s.optional?'<button class="btn sm" type="button" data-t="skip">Skip</button>':s.doit&&!ok?'<button class="btn sm" type="button" data-t="do">Do it for me</button>':''}<button class="btn sm primary" type="button" data-t="next" ${s.info||ok?'':'disabled'}>Next</button>`;}
  const html=`<div class="tbody"><div class="ttitle">${tut.quit?'Before you go':s.title}</div><div class="ttext">${text}</div>${!s.info&&!s.final&&!tut.quit?`<div class="${ok?'tok':'step-wait'}" role="status">${ok?'Done. Take a look, then click Next.':'Do this to carry on.'}</div>`:''}</div><div class="tfoot">${foot}</div>`;
  $('#tutCount').textContent=`${tut.i+1} of ${TUT.length}`;$('#tutBar').style.width=((tut.i+1)/TUT.length*100)+'%';
  if(html!==tut.html){tut.html=html;$('#tutMain').innerHTML=html;}
}

function rectOf(t) { if(!t)return null;if(t.cell)return t;if(!t.getClientRects().length)return null;const r=t.getBoundingClientRect();return r.width&&r.height?r:null; }
function placeSpot(s) {
  let t=null;try{t=tut.quit?null:(wayBack(s)||(s.target?{target:s.target()}:{})).target;}catch(e){}
  if(t&&t!==tut.seen){tut.seen=t;tut.seenAt=Date.now();}
  // for a moment only: a window that has just opened may scroll itself, but after that the user is in charge
  if(t&&!t.cell&&Date.now()-tut.seenAt<800)t.scrollIntoView({block:'nearest',inline:'nearest'});
  const r=rectOf(t),spot=$('#tutSpot');
  if(r){Object.assign(spot.style,{left:r.left-5+'px',top:r.top-5+'px',width:r.width+10+'px',height:r.height+10+'px'});spot.classList.remove('hidden');}else spot.classList.add('hidden');
  // for work on the floor, the guide sits beside the whole floor and not beside one thing on it
  // On the new screen's phone layout there is no beside: there it keeps off the thing itself, and off the bars
  const small=ns.on&&onPhone();
  dockCoach(r && (r.cell || s.floor) && !small && !modalOpen() ? rectOf($('#canvasWrap')) : r, s.keepFloor);
}
// keepFloor: what is pointed at is in the panel, and the floor is needed as well
function dockCoach(r, keepFloor = false) {
  const c=$('#tutCoach'),W=c.offsetWidth||350,H=c.offsetHeight||250,pad=12,gap=18,vw=innerWidth,vh=innerHeight;
  const clamp=([x,y])=>[Math.max(pad,Math.min(vw-W-pad,x)),Math.max(pad,Math.min(vh-H-pad,y))];
  let pos;
  if(tut.pos)pos=clamp(tut.pos);
  else if(!r)pos=clamp([(vw-W)/2,(vh-H)/2]);
  else{
    const cand=[[r.right+gap,r.top],[r.left-W-gap,r.top],[r.left,r.bottom+gap],[r.left,r.top-H-gap],[pad,pad],[vw-W-pad,pad],[pad,vh-H-pad],[vw-W-pad,vh-H-pad]].map(clamp);
    // keep off the thing itself, and off the Save and Cancel buttons of an open window
    const keep=[r,...$$('.mback:not(.hidden) .mf').map(f=>f.getBoundingClientRect())];
    if(ns.on&&onPhone()){if(!modalOpen())keep.push($('footer').getBoundingClientRect(),$('#strip').getBoundingClientRect());}
    else if(keepFloor)keep.push($('#canvasWrap').getBoundingClientRect());
    const overlap=([x,y])=>keep.reduce((n,k)=>n+Math.max(0,Math.min(x+W,k.right+8)-Math.max(x,k.left-8))*Math.max(0,Math.min(y+H,k.bottom+8)-Math.max(y,k.top-8)),0);
    const distance=([x,y])=>Math.hypot(Math.max(r.left-x-W,x-r.right,0),Math.max(r.top-y-H,y-r.bottom,0));
    cand.sort((a,b)=>overlap(a)-overlap(b)||distance(a)-distance(b));pos=cand[0];
  }
  c.style.left=pos[0]+'px';c.style.top=pos[1]+'px';
}
function tutEndBase(restore) {
  if(!tut)return;const old=tut;clearInterval(tutTimer);tutTimer=null;if(ui.worker)stopWorker();if(ui.placing)stopPlacing();closeModals();tut=null;
  $('#tutCoach').classList.add('hidden');$('#tutSpot').classList.add('hidden');
  if(ns.on){ns.side=null;ns.list=old.frame.list;goStep(2);drawFrame();}
  if(restore){loadState(deserialize(JSON.parse(old.saved)),{fit:true});ui.showAccess=old.prefs.showAccess;ui.showClear=old.prefs.showClear;$('#optAccess').checked=ui.showAccess;$('#optClear').checked=ui.showClear;undoStack.splice(0,undoStack.length,...old.undo);redoStack.splice(0,redoStack.length,...old.redo);goStep(old.step);if(ns.on&&old.frame.side==='step'&&!trafficView())openSide(old.step,false);checkOtherTab();toast('Your original project has been restored.');}
  else{state.name=state.name.replace(' (tutorial)','');$('#projName').value=state.name;undoStack.length=0;redoStack.length=0;if(!old.wasEmpty)freshProject();if(!ns.on)goStep(3);toast(old.wasEmpty?'Practice project kept.':'Practice project kept as a new project. Yours is under Menu, My projects.');}
  try{sessionStorage.removeItem(LESSON_RECOVERY);}catch(e){}lastStarterMessage='';ui.askedBefore=false;updateUndoBtns();prunePictures();refreshAll();flushSave();
}
function tutEnd(...a) {
  const r = tutEndBase(...a);
  selection.clear();
  return r;
}

function wireTutorial() {
  $('#tutMain').addEventListener('click',e=>{
    const b=e.target.closest('[data-t]');if(!b||!tut||b.disabled)return;const a=b.dataset.t,s=TUT[tut.i];
    if(a==='next'&&(s.info||tut.complete))tutGo(tut.i+1);
    else if(a==='back')tutGo(tut.i-1);else if(a==='skip'&&s.optional)tutGo(tut.i+1);
    else if(a==='do'&&s.doit){try{s.doit();tutTick();}catch(err){toast('Could not complete this action: '+err.message);}}
    else if(a==='stay'){tut.quit=false;tutTick();}else if(a==='home')tutEnd(true);else if(a==='keep')tutEnd(false);
  });
  $('#tutX').onclick=()=>{if(tut){tut.quit=true;tutTick();}};
  const head=$('#tutHead');let drag=null;
  head.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;const r=$('#tutCoach').getBoundingClientRect();drag=[e.clientX-r.left,e.clientY-r.top];head.setPointerCapture(e.pointerId);});
  head.addEventListener('pointermove',e=>{if(drag&&tut){tut.pos=[e.clientX-drag[0],e.clientY-drag[1]];dockCoach(null);}});
  head.addEventListener('pointerup',()=>drag=null);head.addEventListener('pointercancel',()=>drag=null);head.addEventListener('dblclick',()=>{if(tut){tut.pos=null;tutTick();}});
  ['#wcTut','#btnTutMenu','#btnTutHelp'].forEach(id=>$(id).onclick=lessonChooser);
  $$('[data-lesson]').forEach(b=>b.onclick=()=>tutStart(b.dataset.lesson));
  document.addEventListener('click',e=>{
    if(!tut)return;const b=e.target.closest('#btnImport,#btnProjects,#btnNewProject,[data-example],#btnWelcome,#wcMeasure,#wcPlan,#wcTut,#btnTutHelp,#btnTutMenu');
    if(b){e.preventDefault();e.stopPropagation();return toast('Finish or leave the lesson before changing projects.');}
    if(e.target.closest('#btnScreen')){e.preventDefault();e.stopPropagation();toast('Finish or leave the lesson before changing screens.');}
  },true);
  window.addEventListener('resize',()=>{if(tut){tut.pos=null;tutTick();}});
}

function confetti() {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = $('#tutConfetti'), x = c.getContext('2d'), W = c.width = window.innerWidth, H = c.height = window.innerHeight;
  const cols = ['#f5b400', '#2563eb', '#16a34a', '#dc2626', '#9b72cf', '#0ea5e9'];
  const P = Array.from({ length: 140 }, () => ({ x: W / 2 + (Math.random() - 0.5) * 200, y: H * 0.35, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 13 - 4,
    s: 5 + Math.random() * 6, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4, c: cols[(Math.random() * cols.length) | 0] }));
  c.classList.remove('hidden');
  const t0 = performance.now();
  const frame = t => {
    x.clearRect(0, 0, W, H);
    for (const p of P) {
      p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va;
      x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore();
    }
    if (t - t0 < 2800) requestAnimationFrame(frame); else { x.clearRect(0, 0, W, H); c.classList.add('hidden'); }
  };
  requestAnimationFrame(frame);
}
function advancedLesson(course) {
  const intro = (title, text) => ({ title, info: true, text: () => text });
  const done = {
    title: 'Practice complete',
    final: true,
    text: () => 'The other lessons are in the <b>Menu</b>, under Lessons.<br><br>' + endChoice(),
  };
  const door = () => state.instances.find(i => typeOf(i).placement === 'wall');
  const doorIn = () => state.instances.some(i => typeOf(i).placement === 'wall' && i.placed && !checkLayout().some(a => a.ids.includes(i.id)));
  const editorOr = other => isOpen('#objModal') ? tq('#objModal .modal') : isOpen('#dlgModal') ? tq('#dlgModal .modal') : isOpen('#metaModal') ? tq('#metaModal .modal') : other();
  if (course === 'building')
    return [
      intro(
        'Lesson 3 · Doors and windows',
        'Put a door into a wall, then look at its settings. The wall stays underneath, so moving the door leaves no gap.',
      ),
      ...(ns.on ? [{
        // the strip has a tool for this, so it is one step there and not two
        title: 'Put a door in a wall',
        floor: true,
        enter: () => clearFloor(2),
        text: () => ui.placing ? 'Now click the top wall. The door turns to fit the wall, with its shaded space inside. If you miss, drag it onto a wall.'
          : door() ? 'Drag the door onto a wall. It turns to fit, with its shaded space inside.' : 'Click the <b>Door</b> tool. It puts a pedestrian door in your hand.',
        target: () => ui.placing ? $('#canvasWrap') : door() ? rectOfItem(door()) : $('#strip [data-tool3=door]'),
        check: doorIn,
        doit: () => {
          if (ui.placing) stopPlacing();
          if (!door()) lessonAdd('pedestrian');
          Object.assign(putAt(door(), 12, 2, 0), { placed: true, pinned: true });
          refreshAll();
        },
      }] : [
      {
        ...libLesson('pedestrian'),
        text: () => isOpen('#libModal') && door() ? 'Added. Click <b>Done</b> to close the library.' : !isOpen('#libModal') ? (door() ? 'Added. It waits in <b>Put aside</b>, because the planner doesn’t guess where doors go. Click Next.' : 'Click <b>From library</b> to add a pedestrian door.') : libSel.key !== 'pedestrian' ? 'Choose <b>Pedestrian door</b> in the library.' : 'Click <b>Add to my objects</b>.',
      },
      {
        title: 'Put the door in a wall',
        part: 3,
        text: () =>
          'Click <b>Place</b> beside the door in the <b>Put aside</b> list, then click the top wall. The door turns to fit the wall, with its shaded space inside. If you miss, drag it onto a wall.',
        target: () => ui.placing ? $('#canvasWrap') : door()?.placed ? rectOfItem(door()) : $('#stage'),
        check: doorIn,
        doit: () => {
          pushUndo();
          const it = door();
          if (it) Object.assign(putAt(it, 12, 2, 0), { placed: true, pinned: true });
          refreshAll();
        },
      }]),
      {
        title: 'Look at the door’s settings',
        floor: true,
        info: true,
        text: () =>
          isOpen('#objModal') ? '<b>Sits</b> says it is in a wall. <b>People can walk through it</b> is a separate tick: a window sits in a wall but nobody walks through it, and roller doors start unticked. Click <b>Cancel</b> to close.'
            : 'Click the door on the floor, then <b>Edit</b> in the bar of buttons for it.',
        target: () => editorOr(() => selItem() ? $('#selTools [data-a=edit]') : rectOfItem(door())),
      },
      {
        title: 'Move or put it aside',
        info: true,
        text: () =>
          'Drag the door along the wall, or click it and choose <b>Put aside</b>. The wall comes back by itself. Finding better layouts never moves doors, so move them yourself if you are thinking about building work.',
        target: () => $('#canvasWrap'),
      },
      done,
    ];
  if (course === 'draft')
    return [
      intro(
        'Lesson 4 · Rough drafts and groups',
        'Try ideas on the floor, even ones that don’t fit yet. Things may overlap for now, and the check button says how many need attention.',
      ),
      libLesson('bench', 2),
      {
        title: 'Overlap two benches',
        floor: true,
        optional: true,
        enter: () => {
          clearFloor(3);
          setMode('arrange');
          tut.moveBaseline = ui.lastMoved;
        },
        text: () =>
          'Drag one bench on top of the other. It stays where you drop it. Double-click the pile to pick the one underneath. This step is optional.',
        target: () => rectOfItem(placedOf(/workbench/i)),
        check: () => ui.lastMoved > tut.moveBaseline,
      },
      {
        title: 'Check what needs attention',
        usesCheck: true,
        info: true,
        text: () =>
          'Click the check button, marked here. If something clashes, <b>Show</b> finds it, <b>Edit it</b> changes its size or space, and <b>Put aside</b> takes it off the floor. Nothing changes on its own.',
        target: () => isOpen('#reviewModal') ? tq('#reviewModal .modal') : $('#warnBtn'),
      },
      {
        title: 'Copy and group',
        floor: true,
        info: true,
        enter: () => clearFloor(3),
        text: () =>
          'Click a bench and choose <b>Copy</b> (or press Ctrl+D). Then Shift-click another bench and choose <b>Group</b>. Dragging one now moves both. Grouping is for moving things by hand; better layouts may still separate them.',
        // on the new screen Copy is beside the thing, and Group is in the bar below
        target: () => !selItem() ? rectOfItem(placedOf(/workbench/i)) : selection.size < 2 && $('#nearBar')?.getClientRects().length ? $('#nearBar') : $('#selTools'),
      },
      done,
    ];
  if (course === 'areas')
    return [
      intro(
        'Lesson 5 · Named areas and rules',
        'Named areas say where things belong. <b>Prefer</b> is a gentle pull towards an area; <b>Must stay inside</b> is a firm rule.',
      ),
      {
        title: 'Create a named area',
        part: 1,
        text: () => 'Click <b>+ Add area</b>. It appears in the list, where you can type a name for it.',
        target: () => state.zones.length ? $('#zoneList') : $('#btnNewZone'),
        check: () => state.zones.length > 0,
      },
      {
        title: 'Paint the area',
        info: true,
        part: 1,
        text: () => 'Drag over part of the floor to paint the area; <b>Fill rect</b> is quickest. If painting is off, click <b>Paint</b> beside the area first. The floor underneath stays as it was.',
        target: () => ui.mode === 'paint' && ui.paintLayer === 'zone' ? $('#canvasWrap') : $('#zoneList'),
      },
      libLesson('bench'),
      {
        title: 'Give the workbench an area',
        info: true,
        part: 2,
        text: () =>
          'Click <b>Edit</b> on the workbench, choose your area under <b>Named area</b>, then <b>Save</b>. Better layouts will then pull it towards that area. In Advanced settings you can choose Must stay inside instead.',
        target: () => isOpen('#objModal') ? $('#edZone') : tq('#bank [data-a=edit]'),
      },
      {
        title: 'Near and apart rules',
        info: true,
        part: 4,
        text: () => state.settings.uiMode === 'advanced'
          ? 'Click <b>+ New rule</b> to keep two things near each other, or apart. Better layouts try to follow these rules, but can’t always manage it.'
          : 'Rules are one of the Advanced settings. Open <b>Menu</b> and choose <b>Advanced</b> to see them.',
        target: () => {
          if (state.settings.uiMode === 'advanced') return $('#btnNewRule');
          const menu = $('#uiModeSeg').closest('.menu');
          return menu.classList.contains('open') ? tq('#uiModeSeg [data-ui=advanced]') : menu.firstElementChild;
        },
      },
      done,
    ];
  return [
    intro(
      'Lesson 6 · Trace a site plan',
      'Use a PNG or JPG picture of your own plan. The picture is only a guide: the planner uses the floor and walls you paint over it.',
    ),
    {
      title: 'Load your plan',
      part: 1,
      text: () => state.bg?.src ? 'Your plan is loaded. Click Next.' : 'Click <b>Load image…</b> and choose a picture of your plan. Your own project stays set aside.',
      target: () => $('#btnPlanLoad'),
      check: () => !!state.bg?.src,
    },
    {
      title: 'Set its scale',
      info: true,
      part: 1,
      text: () =>
        'With <b>Set scale</b> switched on, click two points on the plan that you know the distance between, then type that distance. Check the plan size shown under it against a second measurement.',
      target: () => isOpen('#dlgModal') ? tq('#dlgModal .modal') : ui.bgTool === 'cal' ? $('#canvasWrap') : $('#btnPlanCal'),
    },
    {
      title: 'Paint over the plan',
      info: true,
      keepFloor: true,
      part: 1,
      enter: () => { if (ui.bgTool) setBgTool(null); },
      text: () =>
        'Use <b>Fade</b> to lighten the picture, then paint with <b>Floor</b> and <b>Wall / blocked</b>. The picture alone blocks nothing. Add doors from the library instead of leaving gaps in walls.',
      target: () => $('#paintTypes'),
    },
    {
      title: 'Check before you rely on it',
      usesCheck: true,
      info: true,
      enter: () => { if (ui.bgTool) setBgTool(null); },
      text: () =>
        'Check sizes, door widths and working space. The check button, marked here, says what needs attention. To keep a copy, open <b>Menu</b> and choose Save a project file. It is only as accurate as your picture and cell size.',
      target: () => isOpen('#reviewModal') ? tq('#reviewModal .modal') : $('#warnBtn'),
    },
    done,
  ];
}
