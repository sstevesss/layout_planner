/* ===================== v5: steps, simple mode, library, dialogs, score strip ===================== */
const STEPS = [
  { name: 'Floor', intro: 'Set up the floor. Start <b>from measurements</b> (or trace a site plan), then paint doorways, walls, keep-clear spots and green walkways. Named areas are optional.' },
  { name: 'Objects', intro: 'Add the things that live in this space. Pick from the <b>library</b> and type the size, or draw your own. Each object knows where the operator stands and whether it needs a wall behind it.' },
  { name: 'Current layout', intro: 'Set out how the area looks <b>today</b>, then save it as your ‘Before’. Starting from scratch? Hit <b>Place all for me</b> and move on.' },
  { name: 'Jobs', intro: 'Optional. Tell the planner how people move: each job is the order things are visited and how often per shift. Skip this if you just want the most open floor.' },
  { name: 'Improve', intro: 'Let the optimiser suggest better layouts. <b>Preview</b> an option, then <b>Apply</b> it if you like it. Your old layout is kept.' },
  { name: 'Share', intro: 'Export a before-and-after sheet for toolbox talks, and save the project file so you can come back to it.' }
];
function renderSteps() {
  if (!state) return;
  const done = {
    1: state.grid.cells.includes(1), 2: state.types.length > 0,
    3: state.instances.length > 0 && state.instances.every(i => i.placed),
    4: usableJobs().length > 0, 5: state.snapshots.some(s => /^Before optimise/.test(s.name)) || (ui.lastApplied || 0) > 0, 6: false
  };
  $$('#steps .step').forEach(b => {
    const n = +b.dataset.step, on = n === ui.step, d = !!done[n] && !on;
    b.classList.toggle('on', on); b.classList.toggle('done', d);
    b.querySelector('.num').textContent = d ? '✓' : n;
  });
}
function goStep(n) {
  n = Math.max(1, Math.min(6, n | 0));
  if (ui.step === 3 && n > 3 && !ui.askedBefore && !state.snapshots.length && state.instances.some(i => i.placed)) {
    ui.askedBefore = true;
    dialog({ title: 'Save a ‘Before’?', msg: 'Save this layout as your ‘Before’ so you can compare against it and print a before-and-after later?', okText: 'Save as Before', cancelText: 'Not now' })
      .then(v => { if (v !== null) saveSnapshot('Current state (before)', false); });
  }
  ui.step = n;
  const s = STEPS[n - 1];
  $('#stepTitle').textContent = `Step ${n} of 6 · ${s.name}`;
  $('#stepIntro').innerHTML = s.intro;
  $$('aside.left [data-steps]').forEach(el => el.classList.toggle('hidden', !el.dataset.steps.split(',').includes(String(n))));
  $('#navBack').disabled = n === 1;
  $('#navBack').textContent = n > 1 ? '← ' + STEPS[n - 2].name : '←';
  $('#navNext').classList.toggle('hidden', n === 6);
  if (n < 6) $('#navNext').textContent = `Next: ${STEPS[n].name} →`;
  if (n !== 1) { if (ui.bgTool) setBgTool(null); if (ui.mode === 'paint') setMode('arrange'); }
  $('aside.left').scrollTop = 0;
  renderSteps(); renderZones();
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
let dlgResolve = null;
const dlgOpen = () => !$('#dlgModal').classList.contains('hidden');
function dialog(o) {
  return new Promise(res => {
    if (dlgResolve) dlgResolve(null);
    dlgResolve = res;
    $('#dlgTitle').textContent = o.title || 'Please confirm';
    $('#dlgMsg').textContent = o.msg || '';
    const inp = $('#dlgInput');
    inp.classList.toggle('hidden', !o.input); inp.value = o.value || ''; inp.placeholder = o.placeholder || '';
    $('#dlgOk').textContent = o.okText || 'OK';
    $('#dlgOk').className = 'btn ' + (o.danger ? 'dangerfill' : 'primary');
    $('#dlgCancel').classList.toggle('hidden', o.cancelText === null);
    $('#dlgCancel').textContent = o.cancelText || 'Cancel';
    $('#dlgModal').classList.remove('hidden');
    setTimeout(() => (o.input ? inp : $('#dlgOk')).focus(), 30);
  });
}
function dlgDone(ok) {
  const r = dlgResolve, inp = $('#dlgInput');
  dlgResolve = null;
  const val = inp.classList.contains('hidden') ? true : inp.value;
  $('#dlgModal').classList.add('hidden');
  if (r) r(ok ? val : null);
}
const ask = (msg, o = {}) => dialog({ msg, ...o }).then(v => v !== null);
/* ---------- redo ---------- */
function restoreFrom(json) {
  const cols = state.grid.cols, rows = state.grid.rows, mode = state.settings.uiMode;
  const s = deserialize(JSON.parse(json));
  s.settings.uiMode = mode;
  if (s.bg && !s.bg.src) { if (state.bg && state.bg.src) s.bg.src = state.bg.src; else s.bg = null; }
  loadState(s, { keepResults: true, fit: false });
  if (s.grid.cols !== cols || s.grid.rows !== rows) fitZoom();
}
function redo() {
  if (!redoStack.length) return toast('Nothing to redo');
  undoStack.push(JSON.stringify(serialize(true)));
  restoreFrom(redoStack.pop());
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
  $('#mWalkL').textContent = 'Walking per shift' + (ui.preview ? ' (preview)' : '');
  $('#mWalk').textContent = nMeas ? fmtM(ev.total * cs) + ' m' : (state.jobs.length ? '–' : 'no jobs');
  $('#mClear').textContent = L.area ? `${fmtM(L.w * cs)} × ${fmtM(L.h * cs)} m` : '–';
  $('#mPlaced').textContent = `${placed} / ${total}`;
  const b = $('#warnBtn');
  b.textContent = nWarn ? `⚠ ${nWarn} issue${nWarn > 1 ? 's' : ''} ▾` : '✓ No modelled conflicts ▾';
  b.className = 'btn sm ' + (nWarn ? 'warnOn' : 'okOn');
}
function focusObjects(ids) {
  $('#scorePop').classList.add('hidden');
  if (ui.preview) return toast('Go back to the current layout to select it');
  const id = (ids || []).find(x => { const it = instById(x); return it && it.placed; });
  if (!id) return;
  if (ui.placing) stopPlacing();
  setMode('arrange');
  ui.selected = id; updateSelTools(); render();
  toast('Selected: ' + typeById(instById(id).typeId).name);
}
