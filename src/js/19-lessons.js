/* ===================== v7: small, user-paced lessons ===================== */
let tut = null, tutTimer = null;
const TUT = [];
const LESSON_RECOVERY = '5s-lesson-recovery-v7';
const tq = s => document.querySelector(s);
const isOpen = id => !$(id).classList.contains('hidden');
const cardFor = re => $$('#bank .card.obj').find(c => re.test(c.querySelector('.name').textContent));
const findType = re => state.types.find(t => re.test(t.name));
function lessonChooser() { if (tut) return; closeModals(); openModal('#lessonModal'); }
function lessonAdd(key, qty = 1) {
  const p = LIBRARY.find(p => p.key === key);
  pushUndo(); const t = libType(p, p.w, p.d, qty, p.name);
  state.types.push(t); syncInstances(t); closeModals(); refreshAll(); toast(lastStarterMessage); return t;
}
function libLesson(key, qty = 1) {
  const p = LIBRARY.find(p => p.key === key);
  return { title: `Add ${qty > 1 ? qty + ' ' : ''}${p.name}${qty > 1 ? 's' : ''}`, enter: () => goStep(2),
    text: () => !isOpen('#libModal') ? `Click <b>+ From library</b>. Add ${qty > 1 ? qty + ' ' : ''}<b>${p.name}</b>${qty > 1 ? 's' : ''}. Contents appear on the floor if a checked spot exists; building features and objects that do not fit wait in Staging.<br><br>After adding, inspect the canvas before clicking Next.` : libSel.key !== key ? `Choose <b>${p.name}</b> in the library.` : +$('#libQty').value < qty ? `Set <b>Quantity</b> to <b>${qty}</b>.` : `Click <b>Add to my objects</b>. Watch the object${qty > 1 ? 's' : ''} appear on the floor.`,
    target: () => !isOpen('#libModal') ? $('#btnLib') : libSel.key !== key ? tq(`.libitem[data-k="${key}"]`) : +$('#libQty').value < qty ? $('#libQty') : $('#libAdd'),
    check: () => !isOpen('#libModal') && state.types.filter(t => t.libraryKey === key).reduce((n, t) => n + t.qty, 0) >= qty,
    doit: () => { const have = state.types.filter(t => t.libraryKey === key).reduce((n,t) => n+t.qty,0); if (have < qty) lessonAdd(key, qty-have); }
  };
}
function goalLesson(goal) {
  return { title: 'Choose ' + GOALS[goal], enter: () => goStep(5),
    text: () => `Choose <b>${GOALS[goal]}</b> in Goal.<br><br>${goal === 'space' ? 'This focuses on usable clear floor. You do not need jobs or routes for this goal.' : 'This uses the route and frequency you just described. The pinned door stays where it is.'}`,
    target: () => $('#goal'), check: () => state.settings.goal === goal,
    doit: () => { pushUndo(); state.settings.goal = goal; ui.results = null; renderResults(); refreshAll(); }
  };
}
function optimiseLesson() {
  return { title: 'Run the optimiser', enter: () => { tut.resultBaseline = ui.results; },
    text: () => ui.worker ? 'The optimiser is running. This guide stays on this step. When options appear, take a look before clicking Next.' : 'Click <b>Optimise layout</b>. The planner searches for alternatives. It will show a preview when the search finishes, but this guide will not move on by itself.',
    target: () => $('#btnOptimise'), check: () => !!ui.results && ui.results !== tut.resultBaseline && ui.results.list.length > 0,
    doit: () => { if (!ui.worker) startOptimise(); }
  };
}
function previewLesson() {
  return { title: 'Inspect a preview', enter: () => { tut.previewBaseline = ui.preview; },
    text: () => 'Click an option’s <b>Preview</b> button. Look at the floor and the score.<br><br>You can preview other options before continuing. Previewing does not replace your current layout.',
    target: () => tq('#results [data-pv]'), check: () => !!ui.preview && ui.preview.kind === 'opt' && ui.preview !== tut.previewBaseline,
    doit: () => { if (ui.results) previewResult(0); }
  };
}
function applyLesson() {
  return { title: 'Apply your preferred option', enter: () => { tut.applyBaseline = ui.lastApplied; },
    text: () => 'When you are happy with the preview, click <b>Apply this layout</b>.<br><br>Your previous layout remains in Saved layouts. Take a look at the change before clicking Next.',
    target: () => ui.preview ? $('#pvApply') : tq('#results [data-ap]'), check: () => ui.lastApplied > tut.applyBaseline,
    doit: () => { if (ui.results) applyResult(ui.preview && ui.preview.kind === 'opt' ? ui.preview.idx : 0); }
  };
}
function exportLesson() {
  return { title: 'Inspect the before-and-after sheet', enter: () => goStep(6),
    text: () => isOpen('#expModal') ? 'Check <b>Compare with</b> shows your Before layout. Download or print if you want.<br><br>When you have finished looking, click Next in this guide. Opening the export window does not advance the lesson.' : 'Click <b>Export / print a one-page sheet</b>. The sheet can compare the Before and After layouts.',
    target: () => isOpen('#expModal') ? $('#exBefore') : $('#btnExportImg2'), check: () => isOpen('#expModal'), doit: openExport
  };
}
function finishLesson() {
  return { title: 'Lesson complete!', final: true, text: () => {
    const b = state.snapshots[0], st = b && ui.snapStats[b.id], cs = state.grid.cellSize;
    let summary = '';
    if (tut.course === 'space' && st && ui.current) summary = `<b>Largest clear area:</b> ${fmtM(st.clear * cs * cs)} → ${fmtM(ui.current.space.largest.area * cs * cs)} m².<br><br>`;
    if (tut.course === 'walk' && st && st.total != null && ui.currentTotal != null) summary = `<b>Walking per shift:</b> ${fmtM(st.total * cs)} → ${fmtM(ui.currentTotal * cs)} m.<br><br>`;
    return summary + (tut.course === 'space' ? 'You have planned for usable floor space without adding jobs. The separate <b>Cut the walking</b> lesson introduces routes and frequency.' : 'You have built a job route, set its frequency and compared walking layouts. Space and walking are separate goals: choose the one that fits your task.') + '<br><br>Keep this practice project, or restore the project you had open before the lesson.';
  }};
}
function makeLessonsBase(course) {
  const tail = [goalLesson(course === 'space' ? 'space' : 'walk'), optimiseLesson(), previewLesson(), applyLesson(), exportLesson(), finishLesson()];
  if (course === 'walk') {
    const route = ['Door','Racking','Workbench','Door'];
    return [
      { title: 'Lesson 2 · Cut the walking', info: true, text: () => 'Start with a prepared workshop and a pinned door. You will describe a job and compare walking layouts.<br><br>Your original project is set aside. <b>Every step waits for Next.</b> Drag this guide by its header if you want to move it.' },
      { title: 'Add a job', enter: () => goStep(4), text: () => 'Click <b>+ New job</b>. A job describes a sequence of visits, not another physical object.', target: () => $('#btnNewJob'), check: () => state.jobs.length > 0, doit: () => $('#btnNewJob').click() },
      ...route.map((name, k) => ({ title: `Route visit ${k+1} · ${name}`, enter: () => goStep(4),
        text: () => `Use <b>+ add step…</b> and choose <b>${name}</b>${k === 3 ? ' again to finish back at the door' : ''}.<br><br>The full route is <b>Door → Racking → Workbench → Door</b>.`,
        target: () => tq('#jobs select[data-a=add]'), check: () => state.jobs.some(j => j.steps.length >= k+1 && route.slice(0,k+1).every((n,i) => typeById(j.steps[i])?.name === n)),
        doit: () => { const j=state.jobs[0]; if(!j)return; pushUndo(); j.steps=route.slice(0,k+1).map(n=>state.types.find(t=>t.name===n).id);refreshAll(); }
      })),
      { title: 'Set how often the job happens', text: () => 'Set the frequency to <b>10 × per shift</b>, then click outside the field.<br><br>The walking total counts the complete route ten times. Look at the path and metres per shift before continuing.', target: () => tq('#jobs input[data-a=freq]'), check: () => state.jobs.some(j => j.steps.length >= 4 && +j.freq === 10), doit: () => { pushUndo(); state.jobs[0].freq=10;refreshAll(); } },
      { title: 'Save the walking baseline', enter: () => goStep(3), text: () => 'Click <b>Save as ‘Before’</b>. This preserves the current positions for the comparison using your job.', target: () => $('#btnSaveBefore'), check: () => state.snapshots.length > 0, doit: () => $('#btnSaveBefore').click() },
      ...tail
    ];
  }
  return [
    { title: 'Lesson 1 · Make more usable space', info: true, text: () => 'Build a floor, add a few objects and improve the largest clear area. <b>No jobs or walking routes in this lesson.</b><br><br>Do the action, inspect the result, then click Next. Your own project is set aside.<br><br>You can drag this guide by its header. Double-click the header to put it beside the target again.' },
    { title: 'Create the practice floor', enter: () => { goStep(1);$('#naL').value=10;$('#naW').value=7;$('#naM').value=2;$('#naWalls').checked=true; },
      text: () => isOpen('#areaModal') ? 'Keep <b>10 × 7 m</b>, <b>0.5 m</b> cells and walls, then click <b>Create floor</b>.' : 'Click <b>From measurements…</b>. We have filled in a 10 × 7 m practice floor.',
      target: () => isOpen('#areaModal') ? $('#naCreate') : $('#btnNewArea2'), check: () => state.grid.cells.includes(1),
      doit: () => { pushUndo();state.grid=makeRectArea(10,7,0.5,2,true);closeModals();fitZoom();refreshAll(); }
    },
    libLesson('bench',2), libLesson('rack'), libLesson('bin'),
    { title: 'Notice the working space', info: true, enter: () => { goStep(2);ui.showAccess=true;$('#optAccess').checked=true;render(); },
      text: () => 'The shaded strip is <b>operator space</b>: floor reserved for someone using the object. The optimiser keeps it clear.<br><br>The dark edge on the racking is its <b>wall side</b>. It must stay against a wall. These constraints still apply when you optimise for space.', target: () => $('#canvasWrap') },
    { title: 'Move an object', optional: true, enter: () => { goStep(3);setMode('arrange');tut.moveBaseline=ui.lastMoved; },
      text: () => 'Drag a workbench to another valid spot. Its operator space moves with it. Press <b>R</b> while dragging to rotate if you like.<br><br>A rejected position leaves the object where it was and explains why. This step is optional.',
      target: () => { const t=findType(/workbench/i),it=t&&state.instances.find(i=>i.typeId===t.id&&i.placed);return it?cellRect(it.x,it.y,getRots(t)[it.r].w,getRots(t)[it.r].h):$('#canvasWrap'); },
      check: () => ui.lastMoved > tut.moveBaseline },
    { title: 'Save your Before layout', enter: () => goStep(3), text: () => 'Click <b>Save as ‘Before’</b>. This keeps the positions you will compare against.', target: () => $('#btnSaveBefore'), check: () => state.snapshots.length > 0, doit: () => $('#btnSaveBefore').click() },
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
        enter: () => goStep(3),
        text: () =>
          '<b>Put aside</b> removes an instance from the floor, not from your project. Select a bench, then Put aside. It appears visibly in Staging.',
        target: () => $('#selTools'),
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
        title: 'Place a rough draft',
        text: () =>
          'Use <b>Place</b> in Staging. You can drop the object even on a conflicting spot. Orange outlines mean it needs attention, not that your work has disappeared. Use <b>Review</b> to see why.',
        target: () => $('#stage'),
        check: () => state.instances.every(i => i.placed),
        doit: () => {
          pushUndo();
          state.instances
            .filter(i => !i.placed)
            .forEach(i => {
              if (!autoPlace(i.id)) Object.assign(i, { x: 5, y: 5, placed: true });
            });
          refreshAll();
        },
      },
      {
        title: 'Review without losing positions',
        info: true,
        text: () =>
          'Click <b>Review</b> whenever you want to inspect conflicts. Checking never removes objects. You can keep arranging, save a draft, or ask the optimiser to resolve movable conflicts. Fixed conflicts need your decision first.',
        target: () => $('#review'),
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
    Object.assign(state.instances.filter(i => i.typeId === t.id)[k], { x, y, r, placed: true, pinned: fixed });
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
  if(ui.worker)stopWorker();if(ui.placing)stopPlacing();if(ui.bgTool)setBgTool(null);closeModals();if(ui.preview)exitPreview(true);clearTimeout(saveTimer);
  const saved=JSON.stringify(serialize());
  tut={i:0,course:course==='walk'?'walk':'space',saved,step:ui.step,undo:undoStack.slice(),redo:redoStack.slice(),prefs:{showAccess:ui.showAccess,showClear:ui.showClear},html:'',pos:null,quit:false,complete:false};
  try{sessionStorage.setItem(LESSON_RECOVERY,saved);}catch(e){}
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
    TUT.splice(0, TUT.length, ...advancedLesson(course));
    tutGo(0);
    refreshAll();
  }
}

function tutGo(i) {
  if(!tut)return;closeModals();if(ui.placing)stopPlacing();
  tut.i=Math.max(0,Math.min(TUT.length-1,i));tut.complete=false;tut.quit=false;tut.html='';tut.pos=null;
  const s=TUT[tut.i];if(s.enter)s.enter();if(s.final)confetti();tutTick();
}
function tutCheck(s) { try{return !!(s.check&&s.check());}catch(e){return false;} }
function tutTick() { if(!tut)return;const s=TUT[tut.i];if(tutCheck(s))tut.complete=true;renderCoach(s,tut.complete);placeSpot(s); }
function renderCoachBase(s,ok) {
  let text=s.text?s.text():'';let foot='';
  if(tut.quit){text='Leave this lesson? Keep the practice project or restore your original project.';foot='<button class="btn sm" type="button" data-t="stay">Keep going</button><button class="btn sm" type="button" data-t="keep">Keep practice</button><button class="btn sm primary" type="button" data-t="home">Restore my project</button>';}
  else if(s.final){foot='<button class="btn sm" type="button" data-t="keep">Keep practice</button><button class="btn sm primary" type="button" data-t="home">Restore my project</button>';}
  else{foot=`<button class="btn sm" type="button" data-t="back" ${tut.i?'':'disabled'}>Back</button><span class="spacer"></span>${s.optional?'<button class="btn sm" type="button" data-t="skip">Skip</button>':s.doit&&!ok?'<button class="btn sm" type="button" data-t="do">Do it for me</button>':''}<button class="btn sm primary" type="button" data-t="next" ${s.info||ok?'':'disabled'}>Next →</button>`;}
  const html=`<div class="tbody"><div class="ttitle">${tut.quit?'Before you go':s.title}</div><div class="ttext">${text}</div>${!s.info&&!s.final&&!tut.quit?`<div class="${ok?'tok':'step-wait'}" role="status">${ok?'✓ Done. Take a look, then click Next.':'Complete the action to enable Next.'}</div>`:''}</div><div class="tfoot">${foot}</div>`;
  $('#tutCount').textContent=`${tut.course==='space'?'Space':'Walking'} · ${tut.i+1}/${TUT.length}`;$('#tutBar').style.width=((tut.i+1)/TUT.length*100)+'%';
  if(html!==tut.html){tut.html=html;$('#tutMain').innerHTML=html;}
}
function renderCoach(s, ok) {
  renderCoachBase(s, ok);
  const names = { space: 'Space', walk: 'Walking', building: 'Building', draft: 'Drafts', areas: 'Areas', plan: 'Site plan' };
  $('#tutCount').textContent = `${names[tut.course] || 'Lesson'} · ${tut.i + 1}/${TUT.length}`;
}

function rectOf(t) { if(!t)return null;if(t.cell)return t;if(!t.getClientRects().length)return null;const r=t.getBoundingClientRect();return r.width&&r.height?r:null; }
function placeSpot(s) {
  let t=null;try{t=!tut.quit&&s.target?s.target():null;}catch(e){}
  if(t&&!t.cell){const r=t.getBoundingClientRect();if(r.top<8||r.bottom>innerHeight-8)t.scrollIntoView({block:'nearest',inline:'nearest'});}
  const r=rectOf(t),spot=$('#tutSpot');
  if(r){Object.assign(spot.style,{left:r.left-5+'px',top:r.top-5+'px',width:r.width+10+'px',height:r.height+10+'px'});spot.classList.remove('hidden');}else spot.classList.add('hidden');
  dockCoach(r);
}
function dockCoach(r) {
  const c=$('#tutCoach'),W=c.offsetWidth||350,H=c.offsetHeight||250,pad=12,gap=18,vw=innerWidth,vh=innerHeight;
  const clamp=([x,y])=>[Math.max(pad,Math.min(vw-W-pad,x)),Math.max(pad,Math.min(vh-H-pad,y))];
  let pos;
  if(tut.pos)pos=clamp(tut.pos);
  else if(!r)pos=clamp([(vw-W)/2,(vh-H)/2]);
  else{
    const cand=[[r.right+gap,r.top],[r.left-W-gap,r.top],[r.left,r.bottom+gap],[r.left,r.top-H-gap]].map(clamp);
    const overlap=([x,y])=>Math.max(0,Math.min(x+W,r.right+8)-Math.max(x,r.left-8))*Math.max(0,Math.min(y+H,r.bottom+8)-Math.max(y,r.top-8));
    const distance=([x,y])=>Math.hypot(Math.max(r.left-x-W,x-r.right,0),Math.max(r.top-y-H,y-r.bottom,0));
    cand.sort((a,b)=>overlap(a)-overlap(b)||distance(a)-distance(b));pos=cand[0];
  }
  c.style.left=pos[0]+'px';c.style.top=pos[1]+'px';
}
function tutEndBase(restore) {
  if(!tut)return;const old=tut;clearInterval(tutTimer);tutTimer=null;if(ui.worker)stopWorker();if(ui.placing)stopPlacing();closeModals();tut=null;
  $('#tutCoach').classList.add('hidden');$('#tutSpot').classList.add('hidden');
  if(restore){loadState(deserialize(JSON.parse(old.saved)),{fit:true});ui.showAccess=old.prefs.showAccess;ui.showClear=old.prefs.showClear;$('#optAccess').checked=ui.showAccess;$('#optClear').checked=ui.showClear;undoStack.splice(0,undoStack.length,...old.undo);redoStack.splice(0,redoStack.length,...old.redo);goStep(old.step);toast('Your original project has been restored.');}
  else{state.name=state.name.replace(' (tutorial)','');$('#projName').value=state.name;undoStack.length=0;redoStack.length=0;goStep(3);toast('Practice project kept. Save a project file for a separate copy.');}
  try{sessionStorage.removeItem(LESSON_RECOVERY);}catch(e){}lastStarterMessage='';ui.askedBefore=false;updateUndoBtns();refreshAll();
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
  $('#btnTutMenu').textContent='🎓 Tutorials';$('#btnTutHelp').textContent='🎓 Choose a lesson';
  $$('[data-lesson]').forEach(b=>b.onclick=()=>tutStart(b.dataset.lesson));
  document.addEventListener('click',e=>{
    if(!tut)return;const b=e.target.closest('#btnImport,[data-example],#btnWelcome,#wcMeasure,#wcPlan,#wcTut,#btnTutHelp,#btnTutMenu');
    if(b){e.preventDefault();e.stopPropagation();toast('Finish or leave the lesson before changing projects.');}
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
    text: () => 'Keep this practice project, or restore your original project. You can return to the other lessons from Tutorials.',
  };
  if (course === 'building')
    return [
      intro(
        'Building features and openings',
        'Place a door directly in a wall, then inspect its placement and passage properties. The painted wall stays intact underneath.',
      ),
      {
        ...libLesson('pedestrian'),
        title: 'Add a pedestrian door',
        text: () => 'From the library, add a <b>Pedestrian door</b>. It waits in Staging because building positions should not be guessed.',
      },
      {
        title: 'Snap the door into a wall',
        enter: () => goStep(3),
        text: () =>
          'Place the staged door onto the top wall. Snapping finds the wall and orientation. Its approach space should face inside. Alt bypasses snapping.',
        target: () => $('#stage'),
        check: () => state.instances.some(i => typeOf(i).placement === 'wall' && i.placed && !checkLayout().some(a => a.ids.includes(i.id))),
        doit: () => {
          pushUndo();
          const it = state.instances.find(i => typeOf(i).placement === 'wall');
          if (it) Object.assign(it, { x: 12, y: 2, r: 0, placed: true, pinned: true });
          refreshAll();
        },
      },
      {
        title: 'Inspect placement and passage',
        info: true,
        text: () =>
          'Select the door and choose <b>Details / why?</b> or <b>Edit</b>. In-wall placement and pedestrian passage are separate. A window is in a wall but blocks passage. Roller-door passage is off by default.',
        target: () => $('#quick'),
      },
      {
        title: 'Move or put it aside',
        info: true,
        text: () =>
          'Move the door along the wall, or Put aside. The original wall reappears automatically. Openings stay fixed during optimisation; manually move them when considering building changes.',
        target: () => $('#canvasWrap'),
      },
      done,
    ];
  if (course === 'draft')
    return [
      intro(
        'Drafts, staging and groups',
        'Use the floor as a thinking surface. Temporary conflicts are allowed; Review explains them. Saving a draft does not imply it is a checked layout.',
      ),
      libLesson('bench', 2),
      {
        title: 'Try a conflicting move',
        optional: true,
        enter: () => {
          goStep(3);
          setMode('arrange');
          tut.moveBaseline = ui.lastMoved;
        },
        text: () =>
          'Drag one bench over the other. It stays where you drop it. Double-click the stack to choose the buried bench. Shift-click selects several objects.',
        target: () => $('#canvasWrap'),
        check: () => ui.lastMoved > tut.moveBaseline,
      },
      {
        title: 'Read the conflict',
        info: true,
        text: () =>
          'Click Review. Show highlights the affected object. Edit clearance changes its definition; Put aside keeps it in staging. None of these happens automatically.',
        target: () => $('#review'),
      },
      {
        title: 'Duplicate and group',
        info: true,
        text: () =>
          'Select an object and Duplicate, or press Ctrl+D. Shift-click another, then Group. Dragging one group member moves the group. Grouping helps manual editing; it is not a rigid optimiser constraint.',
        target: () => $('#quick'),
      },
      done,
    ];
  if (course === 'areas')
    return [
      intro(
        'Named areas and placement rules',
        'Named areas describe where objects belong. Prefer is a soft preference; Must stay inside is a hard constraint.',
      ),
      {
        title: 'Create a named area',
        enter: () => goStep(1),
        text: () => 'Click <b>+ Add area</b>, name it, then paint its extent with the area paint tool.',
        target: () => $('#btnNewZone'),
        check: () => state.zones.length > 0,
      },
      {
        title: 'Paint the area',
        info: true,
        text: () => 'Select the named area paint tool and paint cells inside the floor. This is an overlay, not a replacement for the floor.',
        target: () => $('#zoneList'),
      },
      libLesson('bench'),
      {
        title: 'Assign the object',
        info: true,
        text: () =>
          'Edit the workbench and choose the named area. Prefer nudges it into the area. In Advanced mode, Must stay inside prevents optimiser results outside it. Manual drafts may still conflict and will be flagged.',
        target: () => $('#bank'),
      },
      {
        title: 'Near and apart rules',
        info: true,
        enter: () => goStep(4),
        text: () =>
          'Use placement rules for preferred proximity or separation. These are soft preferences in the existing model, not a substitute for a hard exclusion zone.',
        target: () => $('#rules') || $('#jobs'),
      },
      done,
    ];
  return [
    intro(
      'Trace a site plan',
      'Use your own PNG or JPG plan. The image is a visual reference; the planner uses the floor and walls you draw over it.',
    ),
    {
      title: 'Load an image',
      enter: () => goStep(1),
      text: () => 'Click <b>Load image…</b> and choose a plan image. Your original project remains set aside.',
      target: () => $('#btnPlanLoad'),
      check: () => !!state.bg?.src,
    },
    {
      title: 'Set its scale',
      info: true,
      text: () =>
        'Click <b>Set scale</b>, choose two points a known distance apart, then enter that distance. Check the displayed plan width against a second known measurement.',
      target: () => $('#btnPlanCal'),
    },
    {
      title: 'Trace floor and walls',
      info: true,
      text: () =>
        'Fade the plan and use the floor/wall paint tools. The image alone does not create obstacles. Add openings as building objects rather than painting floor through walls.',
      target: () => $('#paintTypes'),
    },
    {
      title: 'Check before optimising',
      info: true,
      text: () =>
        'Verify dimensions, opening widths and working spaces. Use Review and save a project JSON. Image precision and grid resolution limit the accuracy of the model.',
      target: () => $('#review'),
    },
    done,
  ];
}
