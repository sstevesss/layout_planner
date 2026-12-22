/* ---------- object library ---------- */
const LIBRARY = [
  { key: 'bench', name: 'Workbench', color: '#4f86c6', w: 2, d: 1, op: 1, desc: 'Worked at from the front, with a 1 m operator space in front.' },
  { key: 'rack', name: 'Racking', color: '#e07a5f', w: 3, d: 1, op: 1, wall: true, desc: 'Back sits flush against a wall. Accessed from the front.' },
  { key: 'shelf', name: 'Shelving', color: '#81b29a', w: 1.5, d: 0.5, op: 1, wall: true, desc: 'Back against a wall, accessed from the front.' },
  { key: 'cab', name: 'Tool cabinet', color: '#9b72cf', w: 1, d: 0.5, op: 1, wall: true, desc: 'Back against a wall, drawers open to the front.' },
  { key: 'bin', name: 'Waste bin', color: '#8d7b68', w: 0.5, d: 0.5, op: 0, desc: 'Usable from any free side.' },
  { key: 'spill', name: 'Spill kit', color: '#dc2626', w: 0.5, d: 0.5, op: 0, desc: 'Usable from any free side. Add a placement rule (Advanced) to keep it near the chemicals.' },
  { key: 'ext', name: 'Fire extinguisher', color: '#b91c1c', w: 0.5, d: 0.5, op: 1, wall: true, desc: 'Wall-mounted with 1 m kept clear in front.' },
  { key: 'pallet', name: 'Pallet (floor)', color: '#a8a29e', w: 1.2, d: 1.2, op: 0, desc: 'Floor-stacked pallet, accessible from any free side.' },
  { key: 'press', name: 'Hydraulic press', color: '#3d9eaa', w: 1, d: 1, op: 1, ex: 1, exSides: 'noFront', desc: 'Operator stands at the front. 1 m exclusion zone on the back and both sides.' },
  { key: 'grinder', name: 'Bench grinder', color: '#0f766e', w: 1, d: 0.5, op: 1, ex: 1, exSides: 'noFront', desc: 'Operator at the front. 1 m exclusion zone on the back and sides for sparks.' },
  { key: 'washer', name: 'Parts washer', color: '#f2a541', w: 1.5, d: 1, op: 1, desc: 'Worked at from the front.' },
  { key: 'charger', name: 'Charging station', color: '#f59e0b', w: 1, d: 0.5, op: 1, ex: 1, exSides: 'all', desc: '1 m exclusion zone all round, with the approach to the front left open.' },
  { key: 'door', name: 'Door', color: '#6b7280', door: true, desc: 'A 1-cell marker. Place it in a doorway and pin it (P) so jobs can start and finish there. The operator space is on the inside.' }
];
function libTypeBase(p, wm, dm, qty, name, cs = state.grid.cellSize) {
  const fit = p.placement === 'wall' ? cellsNear : cellsUp;
  const w = p.door ? 1 : fit(wm, cs), h = p.door ? 1 : fit(dm, cs);
  const opc = p.op ? cellsUp(p.op, cs) : 0, exc = p.ex ? cellsUp(p.ex, cs) : 0;
  return { id: uid(), name, color: p.color, qty, ...(p.door ? {} : { size: { w: wm, d: dm } }), libraryKey: p.key, rotate: !p.door, cells: rectCells(w, h),
    access: p.door ? [[0, -1]] : opc ? frontCells(w, h, opc) : [], wall: p.wall ? backCells(w) : [],
    danger: exc ? dangerRing(w, h, exc, p.exSides || 'all') : [], fill: false, zoneId: null, zoneStrict: false, rev: 0 };
}
function libType(p, w, d, qty, name, cs) {
  const t = libTypeBase(p, w, d, qty, name, cs);
  Object.assign(t, extraProps(p));
  if (t.placement === 'wall') {
    t.wall = [];
    t.rotate = true;
    if (p.key === 'window') t.access = [];
  }
  return t;
}

let libSel = null;
function uniqueName(n) { let k = 1, s = n; while (state.types.some(t => t.name === s)) s = `${n} ${++k}`; return s; }
function openLibrary() {
  if (ui.preview) exitPreview();
  const el = $('#libGrid'); el.innerHTML = '';
  $('#libCs').textContent = state.grid.cellSize;
  LIBRARY.forEach(p => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'libitem'; b.dataset.k = p.key;
    b.innerHTML = `<canvas></canvas><div><b>${esc(p.name)}</b><div class="small muted">${p.door ? '1 cell' : `${p.w} × ${p.d} m`}</div></div>`;
    miniPreview(b.querySelector('canvas'), libType(p, p.w, p.d, 1, p.name));
    b.onclick = () => selectLib(p.key);
    el.appendChild(b);
  });
  selectLib(LIBRARY[0].key);
  openModal('#libModal');
}
function selectLib(k) {
  libSel = LIBRARY.find(p => p.key === k);
  $$('#libGrid .libitem').forEach(b => b.classList.toggle('on', b.dataset.k === k));
  $('#libName').value = uniqueName(libSel.name);
  $('#libW').value = libSel.w || ''; $('#libD').value = libSel.d || ''; $('#libQty').value = 1;
  $('#libDesc').textContent = libSel.desc;
  setRoom('lib', libSel.clear);
  $$('#libModal .libsz').forEach(e => e.classList.toggle('hidden', !!libSel.door));
  libNote();
}
function libFromForm() {
  const name = $('#libName').value.trim() || libSel.name, w = +$('#libW').value, d = +$('#libD').value;
  const q = Math.max(1, Math.min(50, +$('#libQty').value | 0));
  if (!libSel.door && !(w > 0 && d > 0)) { toast('Enter a width and depth'); return null; }
  const room = readRoom('lib');
  if (room === false) return null;
  const t = libType(libSel, w, d, q, name);
  if (room) t.clear = room; else delete t.clear;
  return t;
}
function closeMenus() {
  const open = $$('.menu.open');
  open.forEach(m => { m.classList.remove('open'); m.firstElementChild.setAttribute('aria-expanded', 'false'); });
  return open.length > 0;
}
function wireV5() {
  $$('.menu > button').forEach(b => b.addEventListener('click', e => {
    e.stopPropagation();
    const m = b.parentElement, open = !m.classList.contains('open');
    closeMenus();
    $('#scorePop').classList.add('hidden');
    if (open) { m.classList.add('open'); b.setAttribute('aria-expanded', 'true'); }
  }));
  document.addEventListener('click', e => {
    if (!e.target.closest('.menu')) closeMenus();
    if (!e.target.closest('#scorePop,#warnBtn,#btnScore')) $('#scorePop').classList.add('hidden');
  });
  $$('.dd > button').forEach(b => b.addEventListener('click', closeMenus));
  $$('[data-example]').forEach(b => b.addEventListener('click', () => { closeModals(); loadExample(b.dataset.example); }));
  $('#btnWelcome').onclick = () => openModal('#welcomeModal');
  $('#wcMeasure').onclick = () => { closeModals(); goStep(1); $('#btnNewArea').click(); };
  $('#wcPlan').onclick = () => { closeModals(); goStep(1); $('#planFile').click(); };
  $('#btnNewArea2').onclick = () => $('#btnNewArea').click();
  $('#btnExport2').onclick = exportJSON;
  $('#btnExportImg2').onclick = openExport;
  $('#btnRedo').onclick = redo;
  $$('#steps .step').forEach(b => b.onclick = () => goStep(+b.dataset.step));
  $('#navBack').onclick = () => goStep(ui.step - 1);
  $('#navNext').onclick = () => goStep(ui.step + 1);
  $$('#uiModeSeg button').forEach(b => b.onclick = () => setUiMode(b.dataset.ui));
  $('#walkSimple').onchange = e => { pushUndo(); state.settings.walkwayLevel = +e.target.value; refreshAll(); };
  const figures = e => { e.stopPropagation(); closeMenus(); $('#scorePop').classList.toggle('hidden'); };
  $('#btnScore').onclick = figures;
  $('#warnBtn').onclick = e => $('#warnBtn').dataset.opens === 'figures' ? figures(e) : openReview();
  $('#btnSaveBefore').onclick = () => { if (saveSnapshot('Current state (before)', false)) ui.askedBefore = true; };
  $('#btnLib').onclick = openLibrary;
  $('#placeWaiting').onclick = () => { lastStarterMessage = ''; $('#btnPlaceAll').click(); };
  $('#libAdd').onclick = () => {
    const t = libFromForm(); if (!t) return;
    pushUndo(); state.types.push(t); syncInstances(t);
    closeModals(); refreshAll();
    toast(noRoomNote(t) || lastStarterMessage || `Added ${t.qty} × ${t.name} to Your objects.`);
  };
  $('#libCustom').onclick = () => { const t = libFromForm(); if (!t) return; closeModals(); openEditor(t, true); };
  $('#dlgOk').onclick = () => dlgDone(true);
  $('#dlgCancel').onclick = () => dlgDone(false);
  $('#dlgModal').addEventListener('mousedown', e => { if (e.target === $('#dlgModal')) dlgDone(false); });
  $('#dlgInput').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); dlgDone(true); } });
}
LIBRARY.push(
  {
    key: 'pedestrian',
    name: 'Pedestrian door',
    color: '#0284c7',
    w: 1,
    d: 0.5,
    op: 1,
    layer: 'building',
    placement: 'wall',
    passage: true,
    defaultFixed: true,
    desc: '1 m opening in a wall. Snap onto the wall; passage is allowed. Approach is on the front/inside side.',
  },
  {
    key: 'doubleDoor',
    name: 'Double door',
    color: '#0369a1',
    w: 2,
    d: 0.5,
    op: 1,
    layer: 'building',
    placement: 'wall',
    passage: true,
    defaultFixed: true,
    desc: '2 m wall opening. Fixed by default. Check swing and approach clearance for your actual door.',
  },
  {
    key: 'roller',
    name: 'Roller door',
    color: '#64748b',
    w: 4,
    d: 0.5,
    op: 1,
    layer: 'building',
    placement: 'wall',
    passage: false,
    defaultFixed: true,
    desc: '4 m wall opening. Pedestrian passage is OFF by default; enable only if appropriate for your site.',
  },
  {
    key: 'window',
    name: 'Window',
    color: '#7dd3fc',
    w: 2,
    d: 0.5,
    op: 0,
    layer: 'building',
    placement: 'wall',
    passage: false,
    defaultFixed: true,
    desc: 'Window occupies the wall but is not a walking route. Fixed by default.',
  },
  {
    key: 'mounted',
    name: 'Wall-mounted item',
    color: '#a78bfa',
    w: 1,
    d: 0.5,
    op: 1,
    wall: true,
    layer: 'building',
    placement: 'attached',
    passage: false,
    defaultFixed: true,
    desc: 'On the floor edge against a wall, with approach space. Fixed by default.',
  },
  {
    key: 'column',
    name: 'Column',
    color: '#475569',
    w: 0.5,
    d: 0.5,
    op: 0,
    layer: 'building',
    placement: 'floor',
    passage: false,
    defaultFixed: true,
    desc: 'Fixed building column. Place it manually at its actual position.',
  },
);
const doorPreset = LIBRARY.find(p => p.key === 'door');
Object.assign(doorPreset, {
  door: false,
  w: 1,
  d: 0.5,
  op: 1,
  layer: 'building',
  placement: 'wall',
  passage: true,
  defaultFixed: true,
  desc: 'Door opening: place directly on a wall. The original wall remains underneath. Front operator space faces inside.',
});
function openQuickAdd() {
  editorInstance = null;
  $('#qname').value = '';
  $('#qw').value = 2;
  $('#qd').value = 1;
  $('#qqty').value = 1;
  $('#qside').value = 'front';
  resetQuickPlace();
  quickNote();
  openModal('#quickModal');
  $('#qname').focus();
}
function makeQuick(customise) {
  const w = +$('#qw').value,
    d = +$('#qd').value,
    qty = +$('#qqty').value;
  if (!Number.isFinite(w) || !Number.isFinite(d) || w <= 0 || d <= 0 || w > 50 || d > 50 || !Number.isFinite(qty) || qty < 1 || qty > 50)
    return toast('Use dimensions above 0 and up to 50 m, and a quantity from 1 to 50.');
  const p = {
    key: 'custom',
    name: $('#qname').value.trim() || 'Custom object',
    color: OBJ_COLOURS[state.types.length % OBJ_COLOURS.length],
    op: $('#qside').value === 'front' ? 1 : 0,
    ...($('#qwhere').value === 'wall' ? { wall: true, placement: 'attached' } : {}),
  };
  const room = readRoom('q');
  if (room === false) return;
  if (room) p.clear = room;
  const near = quickNear();
  if (near === false) return;
  const t = libType(p, w, d, Math.floor(qty), p.name);
  hideModal('quickModal');
  if (customise) {
    openEditor(t, true);
    ed.near = near;
    return;
  }
  pushUndo();
  state.types.push(t);
  if (near) state.rules.push({ id: uid(), a: t.id, b: near.b, kind: 'near', dist: near.dist });
  syncInstances(t);
  refreshAll();
  toast(noRoomNote(t) || lastStarterMessage);
}
