/* ===================== v5: steps, simple mode, library, dialogs, score strip ===================== */
const STEPS = [
  { name: 'Floor', intro: 'Type in the size of your area, or trace a site plan. Then paint in pillars, keep-clear spots and walkways.' },
  { name: 'Objects', intro: 'Add everything that lives in this space: benches, racking, bins, doors.' },
  { name: 'Current layout', intro: 'Drag things to where they are <b>today</b> and save that as your ‘Before’. It keeps the floor, objects and jobs as they are then. Starting from scratch? Skip this.' },
  { name: 'Jobs', intro: 'Optional. Say what people walk between, and how often, to cut the walking. Skip it if you just want open floor.' },
  { name: 'Improve', intro: 'Get suggestions for better layouts. Look at each one, then apply the one you like. Your old layout is kept.' },
  { name: 'Share', intro: 'Make a before-and-after sheet, and save a file you can come back to.' }
];
function renderSteps() {
  if (!state) return;
  const done = trafficView() ? trafficDone() : {
    1: state.grid.cells.includes(1), 2: state.types.length > 0,
    3: state.instances.length > 0 && state.instances.every(i => i.placed),
    4: usableJobs().length > 0, 5: state.snapshots.some(s => /^Before optimise/.test(s.name)) || (ui.lastApplied || 0) > 0, 6: false
  };
  $$('#steps .step').forEach(b => {
    const n = +b.dataset.step, on = n === viewStep(), d = !!done[n] && !on;
    b.classList.toggle('on', on); b.classList.toggle('done', d);
    b.querySelector('.num').innerHTML = d ? `${icon('check')}<span class="nn">${n}</span>` : n;
    b.title = (trafficView() ? TRAFFIC_STEPS : STEPS)[n - 1].name + (d ? ': done' : '');
    if (on) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  });
}
// Lettering is wider on some computers. When the steps do not fit beside the rest they get a row of their own,
// and then the Layout and Traffic switch gets smaller
function fitHeader() {
  const h = document.querySelector('header'), steps = $('#steps');
  h.classList.remove('tight', 'tighter');
  steps.classList.add('measured');   // every step at its widest, so the top bar stays the same from step to step
  for (const c of ['tight', 'tighter']) if (steps.scrollWidth > steps.clientWidth + 1) h.classList.add(c);
  steps.classList.remove('measured');
}
function goStep(n) {
  n = Math.max(1, Math.min(6, n | 0));
  if (ui.step === 3 && n > 3 && !ui.askedBefore && !state.snapshots.length && state.instances.some(i => i.placed)) {
    ui.askedBefore = true;
    dialog({ title: 'Save a ‘Before’?', msg: 'Save this layout as your ‘Before’ so you can compare against it and print a before-and-after later?', okText: 'Save as Before', cancelText: 'Not now' })
      .then(v => { if (v !== null) saveSnapshot('Current state (before)', false); });
  }
  // step 1 of the traffic plan is this same floor step
  if (n !== 1 || ui.tstep !== 1 || tut) ui.view = 'layout';
  if (ui.mode === 'traffic') leaveTraffic();
  ui.step = n;
  const s = STEPS[n - 1];
  $('#stepTitle').textContent = s.name;
  $('#stepIntro').innerHTML = s.intro;
  $$('aside.left [data-steps]').forEach(el => el.classList.toggle('hidden', !el.dataset.steps.split(',').includes(String(n))));
  renderPlaceSwitches();   // Draw a building belongs to the site's first step
  $('#navBack').innerHTML = icon('left') + 'Back';
  if (n !== 1) { if (ui.bgTool) setBgTool(null); if (ui.mode === 'paint') setMode('arrange'); }
  $('.pbody').scrollTop = 0;
  viewChanged(); renderZones(); jobsStepChanged(n);
}
/* ---------- simple / advanced ---------- */
function applyUiMode() {
  const m = state && state.settings.uiMode === 'advanced' ? 'advanced' : 'simple';
  document.body.classList.toggle('simple', m === 'simple');
  $$('#uiModeSeg button').forEach(b => b.classList.toggle('on', b.dataset.ui === m));
}
function setUiMode(m) {
  state.settings.uiMode = m;
  applyUiMode(); autosave();
  if (m !== 'simple') return toast('Advanced mode: all settings shown');
  const used = [];
  if (state.rules.length) used.push('placement rules');
  if (![0, 1, 5].includes(state.settings.walkwayLevel | 0) && hasWalkCells()) used.push('a custom walkway level');
  if ((+state.settings.aisle || 0) !== 1 || !state.settings.diagonal) used.push('custom walking settings');
  if (state.types.some(t => t.fill)) used.push('“fit as many”');
  if (state.types.some(t => t.zoneStrict)) used.push('“must stay inside” areas');
  toast(used.length ? `Simple mode. Hidden settings you’re using still apply: ${used.join(', ')}.` : 'Simple mode: fine-tuning settings hidden');
}
/* ---------- in-app dialogs (replace prompt / confirm / alert) ---------- */
let dlgResolve = null, dlgFrom = null;
const dlgOpen = () => !$('#dlgModal').classList.contains('hidden');
function dialog(o) {
  return new Promise(res => {
    if (dlgResolve) dlgResolve(null);
    if (!dlgOpen()) dlgFrom = opener();
    dlgResolve = res;
    $('#dlgTitle').textContent = o.title || 'Please confirm';
    $('#dlgMsg').textContent = o.msg || '';
    $('#dlgInput').setAttribute('aria-label', o.msg || o.title || 'Answer');
    const box = $('#dlgModal .modal');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', $('#dlgTitle').textContent);
    const inp = $('#dlgInput');
    inp.classList.toggle('hidden', !o.input); inp.value = o.value || ''; inp.placeholder = o.placeholder || '';
    $('#dlgOk').textContent = o.okText || 'OK';
    $('#dlgOk').className = 'btn ' + (o.danger ? 'dangerfill' : 'primary');
    $('#dlgCancel').classList.toggle('hidden', o.cancelText === null);
    $('#dlgCancel').textContent = o.cancelText || 'Cancel';
    $('#dlgOther').classList.toggle('hidden', !o.otherText);
    $('#dlgOther').textContent = o.otherText || 'Other choice';
    $('#dlgOther').onclick = () => dlgDone('other');
    $('#dlgModal').classList.remove('hidden');
    // not if someone has already moved to Cancel: Enter would then do the thing they were backing out of
    setTimeout(() => { if (!$('#dlgModal').contains(document.activeElement)) (o.input ? inp : $('#dlgOk')).focus(); }, 30);
  });
}
function dlgDone(ok) {
  const r = dlgResolve, inp = $('#dlgInput');
  dlgResolve = null;
  const val = inp.classList.contains('hidden') ? true : inp.value;
  $('#dlgModal').classList.add('hidden');
  if (dlgFrom?.isConnected) dlgFrom.focus({ preventScroll: true });
  if (r) r(ok === 'other' ? ok : ok ? val : null);
}
const ask = (msg, o = {}) => dialog({ msg, ...o }).then(v => v !== null);
/* ---------- redo ---------- */
function restoreFrom(json) {
  const cols = state.grid.cols, rows = state.grid.rows, mode = state.settings.uiMode;
  const o = JSON.parse(json), s = deserialize(o);
  s.settings.uiMode = mode;
  s.snapshots = state.snapshots;
  if (s.bg) s.bg.src = pictures.get(o.sitePlan.pic) || null;
  loadState(s, { keepResults: true, fit: false, same: true });
  if (s.grid.cols !== cols || s.grid.rows !== rows) fitZoom();
}
function redo() {
  if (!redoStack.length) return toast('Nothing to redo');
  const step = redoStack.pop();
  if (!goToStep(step)) return updateUndoBtns();
  undoStack.push(reverseEntry(step));
  restoreFrom(step);
  nudgeRun = null;
  prunePictures();
  updateUndoBtns();
  toast('Redone');
}
function updateUndoBtns() {
  const u = $('#btnUndo'), r = $('#btnRedo');
  if (u) u.disabled = !undoStack.length;
  if (r) r.disabled = !redoStack.length;
}
/* ---------- score strip ---------- */
function updateStrip(ev, nMeas, placed, total, nWarn) {
  const cs = state.grid.cellSize, L = ev.space.largest;
  $('#mWalkL').textContent = 'Walking per shift' + (ui.preview ? (ui.preview.kind === 'snap' ? ', saved layout' : ', this option') : '');
  $('#mWalk').textContent = nMeas ? fmtM(ev.total * cs) + ' m' : (state.jobs.length ? '–' : 'No jobs yet');
  $('#mClear').textContent = L.area ? `${fmtM(L.w * cs)} × ${fmtM(L.h * cs)} m` : '–';
  $('#mPlaced').textContent = `${placed} of ${total}`;
  const waits = ui.preview ? 0 : total - placed, m = $('#mPlacedBtn');
  m.disabled = !waits;
  m.classList.toggle('waits', !!waits);
  m.title = waits ? 'Show the ones that are waiting' : '';
  if (waits) m.setAttribute('aria-label', `Objects placed ${placed} of ${total}. Show the ${waits} waiting`);
  else m.removeAttribute('aria-label');
  setCheckButton(cantReach(ev), nWarn);
  sayNoWayIn();
  if (!trafficView()) renderSafety();
}
// things to fix open the check list; softer notes are with the figures
// `fix` and `notes` are the open floor's. From the site, what is inside the buildings is added
let lastCheck = [0, 0];
function setCheckButton(fix, notes) {
  lastCheck = [fix, notes];
  const b = $('#warnBtn'), inside = ui.preview ? [] : fitsInside();
  b.title = inside.length ? `See the list: ${insideWords(inside)}${fix ? `, ${fix} out on the site` : ''}` : 'See what was checked, and anything to fix';
  fix += inside.length;
  b.innerHTML = fix ? `${icon('warn')}${fix} ${ns.on ? 'to look at' : 'to fix'}` : notes ? `${icon('info')}Fits · ${notes} note${notes > 1 ? 's' : ''}` : `${icon('check')}Everything fits`;
  // things fit, but a route cannot be driven: a green tick would say too much
  const shut = !fix && !ui.preview && !trafficView() ? shutRoutes().length : 0;
  if (shut) { b.innerHTML = `${icon('warn')}Fits, but ${shut > 1 ? `${shut} routes are` : 'a route is'} blocked`; b.title = 'Go to Traffic and see what is in the way'; }
  b.classList.toggle('warnOn', !!fix || !!shut);
  b.dataset.opens = shut ? 'traffic' : fix || !notes ? 'review' : 'figures';
  bayStatus();
}
function checkButtonAgain() { setCheckButton(...lastCheck); sayNoWayIn(); }
// From "Objects placed 10 of 12" to the ones that are waiting
function showWaiting() {
  if (ui.preview) exitPreview();
  goStep(3);
  const el = $('#stage');
  el.scrollIntoView({ block: 'center' });
  (el.querySelector('button') || el).focus({ preventScroll: true });
}
function focusObjects(ids) {
  $('#scorePop').classList.add('hidden');
  if (ui.preview) return toast('Go back to the current layout to select it');
  const id = (ids || []).find(x => { const it = instById(x); return it && it.placed; });
  if (!id) return;
  if (ui.placing) stopPlacing();
  setMode('arrange');
  ui.selected = id; updateSelTools(); render();
  toast('Selected: ' + nameOf(instById(id)));
}
