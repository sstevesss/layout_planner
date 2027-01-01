/* ---------- object library ---------- */
const LIBRARY = [
  { key: 'bench', name: 'Workbench', color: '#4f86c6', w: 2, d: 1, op: 1, desc: 'Worked at from the front, with a 1 m working space in front.' },
  { key: 'rack', name: 'Racking', color: '#e07a5f', w: 3, d: 1, op: 1, wall: true, desc: 'Back sits flush against a wall. Accessed from the front.' },
  { key: 'shelf', name: 'Shelving', color: '#81b29a', w: 1.5, d: 0.5, op: 1, wall: true, desc: 'Back against a wall, accessed from the front.' },
  { key: 'cab', name: 'Tool cabinet', color: '#9b72cf', w: 1, d: 0.5, op: 1, wall: true, desc: 'Back against a wall, drawers open to the front.' },
  { key: 'cupboard', name: 'Cupboard', color: '#a68a64', w: 1, d: 0.5, op: 1, wall: true, also: 'storage locker cabinet', desc: 'Back against a wall, opened from the front.' },
  { key: 'table', name: 'Table', color: '#c9ada7', w: 2, d: 1, op: 0, also: 'desk trestle meeting lunch', desc: 'Usable from any free side.' },
  { key: 'bin', name: 'Waste bin', color: '#8d7b68', w: 0.5, d: 0.5, op: 0, desc: 'Usable from any free side.' },
  { key: 'spill', name: 'Spill kit', color: '#dc2626', w: 0.5, d: 0.5, op: 0, desc: 'Usable from any free side. Add a placement rule (Advanced) to keep it near the chemicals.' },
  { key: 'firstaid', name: 'First aid kit', color: '#15803d', w: 0.5, d: 0.2, op: 1, wall: true, desc: 'On the wall, with 1 m kept clear in front.' },
  { key: 'sink', name: 'Sink', color: '#0891b2', w: 0.6, d: 0.5, op: 1, wall: true, desc: 'Against a wall, with 1 m working space in front.' },
  { key: 'ext', name: 'Fire extinguisher', color: '#b91c1c', w: 0.5, d: 0.5, op: 1, wall: true, desc: 'Wall-mounted with 1 m kept clear in front.' },
  { key: 'switchboard', name: 'Switchboard', color: '#b45309', w: 1, d: 0.5, op: 1, wall: true, also: 'electrical power board fuse box', desc: 'Against a wall, with 1 m kept clear in front as a guide. Ask an electrician what yours needs. Example size: type in yours.' },
  { key: 'eyewash', name: 'Eyewash and shower', color: '#047857', w: 1, d: 1, op: 1, also: 'emergency chemical splash', desc: 'Kept clear all round, and close enough to reach within 10 seconds of a splash. The 1 m in front and the size are examples of our own.' },
  { key: 'pallet', name: 'Pallet (floor)', color: '#a8a29e', w: 1.2, d: 1.2, op: 0, desc: 'Floor-stacked pallet, accessible from any free side.' },
  { key: 'press', name: 'Hydraulic press', color: '#3d9eaa', w: 1, d: 1, op: 1, ex: 1, exSides: 'noFront', desc: 'Operator stands at the front. 1 m exclusion zone on the back and both sides.' },
  { key: 'grinder', name: 'Bench grinder', color: '#0f766e', w: 1, d: 0.5, op: 1, ex: 1, exSides: 'noFront', desc: 'Operator at the front. 1 m exclusion zone on the back and sides for sparks.' },
  { key: 'washer', name: 'Parts washer', color: '#f2a541', w: 1.5, d: 1, op: 1, desc: 'Worked at from the front.' },
  { key: 'charger', name: 'Charging station', color: '#f59e0b', w: 1, d: 0.5, op: 1, ex: 1, exSides: 'all', desc: '1 m exclusion zone all round, with the approach to the front left open.' },
  { key: 'chest', name: 'Tool chest', color: '#be4b7a', w: 1, d: 0.5, op: 1, also: 'trolley roll cab wheels', desc: 'On wheels, so it can stand anywhere. Drawers open to the front.' },
  { key: 'timber', name: 'Timber rack', color: '#a1662f', w: 2.5, d: 0.5, op: 1, wall: true, also: 'wood lumber boards', desc: 'For long boards. Back against a wall, boards lifted off from the front.' },
  { key: 'tablesaw', name: 'Table saw', color: '#d9822b', w: 1, d: 1, op: 1, clear: { front: 2.4, back: 2.4 }, desc: 'Worked from the front. Long boards need about 2.4 m clear in front and behind.' },
  { key: 'bandsaw', name: 'Bandsaw', color: '#c2571a', w: 1, d: 1, op: 1, clear: { front: 1.5, back: 1.5 }, desc: 'Worked from the front. Allow about 1.5 m in front and behind for long pieces.' },
  { key: 'drill', name: 'Pillar drill', color: '#5b6abf', w: 0.5, d: 0.5, op: 1, also: 'drill press', desc: 'Floor or bench drill, worked from the front.' },
  { key: 'lathe', name: 'Small lathe', color: '#2f855a', w: 1.5, d: 0.5, op: 1, wall: true, desc: 'Back against a wall, worked from the front.' },
  { key: 'mitre', name: 'Mitre saw stand', color: '#b7791f', w: 1.5, d: 0.5, op: 1, wall: true, clear: { left: 2, right: 2 }, also: 'chop saw miter', desc: 'Back against a wall. Long boards need about 2 m clear to the left and right.' },
  { key: 'planer', name: 'Planer', color: '#8b5e3c', w: 1, d: 0.5, op: 1, clear: { left: 2, right: 2 }, also: 'thicknesser jointer', desc: 'Boards feed through side to side, so allow about 2 m to the left and right.' },
  { key: 'extractor', name: 'Dust extractor', color: '#64808f', w: 0.5, d: 0.5, op: 0, also: 'vacuum', desc: 'Usable from any free side. Keep it near the machines it serves.' },
  { key: 'compressor', name: 'Air compressor', color: '#c53030', w: 1, d: 0.5, op: 0, desc: 'Usable from any free side.' },
  { key: 'weld', name: 'Welding bench', color: '#6b4fa0', w: 1.5, d: 1, op: 1, ex: 1, exSides: 'noFront', desc: 'Worked from the front. 1 m exclusion zone on the back and sides for sparks.' },
  { key: 'bicycle', name: 'Bicycle', color: '#2b8ca3', w: 2, d: 0.5, op: 0, also: 'bike cycle', desc: 'Parked bicycle. Reached from any free side.' },
  { key: 'ute', name: 'Ute or van', color: '#0e7490', w: 5.5, d: 2, op: 0, also: 'car vehicle service', desc: 'A parked or worked-on vehicle. Example size: type in yours.' },
  { key: 'car', name: 'Car', color: '#0f766e', w: 4.7, d: 1.9, op: 0, also: 'sedan hatch vehicle', desc: 'A parked car. Example size: type in yours.' },
  { key: 'truck', name: 'Truck', color: '#4338ca', w: 9, d: 2.5, op: 0, also: 'vehicle rigid', desc: 'A parked or worked-on truck, about the size of a medium rigid. Example size: type in yours.' },
  // the truck classes are those of AS 2890.2:2018. The machines are common ones of their kind, by their makers' sheets (January 2027): the excavator as it travels, the loader with its bucket
  { key: 'mediumtruck', name: 'Medium rigid truck', color: '#4f46e5', w: 8.8, d: 2.5, op: 0, also: 'vehicle lorry', desc: 'A parked or worked-on truck in one piece, of the medium class. Example size: type in yours.' },
  { key: 'heavytruck', name: 'Heavy rigid truck', color: '#3730a3', w: 12.5, d: 2.5, op: 0, also: 'vehicle lorry', desc: 'A parked or worked-on truck in one piece, of the longest class. Example size: type in yours.' },
  { key: 'semitruck', name: 'Semi-trailer', color: '#6d28d9', w: 20, d: 2.5, op: 0, also: 'vehicle truck semi articulated prime mover', desc: 'A prime mover with its trailer, parked in a straight line. Example size: type in yours.' },
  { key: 'machine', name: 'Mobile machine', color: '#a16207', w: 6, d: 2.5, op: 0, also: 'plant loader excavator telehandler', desc: 'A small loader, a telehandler or another machine in for work. Example size: type in yours.' },
  { key: 'excavator20', name: 'Excavator, 20 t', color: '#a16207', w: 9.5, d: 3, op: 0, also: 'plant digger mobile machine earthmoving', desc: 'With the boom folded down to travel. About 3 m high. It takes more room with the boom out. Example size: type in yours.' },
  { key: 'loadermid', name: 'Wheel loader, mid-size', color: '#b45309', w: 8.5, d: 3, op: 0, also: 'plant front end mobile machine earthmoving', desc: 'With its bucket on, down on the floor. About 3.6 m high. Example size: type in yours.' },
  { key: 'haultruck', name: 'Haul truck, large', color: '#92400e', w: 12, d: 7.5, op: 0, also: 'plant dump mining mobile machine earthmoving', desc: 'A large rigid dump truck. About 6 m high, or 12 m with the body up. Example size: type in yours.' },
  { key: 'forklift', name: 'Forklift', color: '#c2620a', w: 2.5, d: 1.2, op: 0, also: 'plant vehicle', desc: 'A parked forklift. Example size, without the forks: type in yours.' },
  { key: 'servicebay', name: 'Service bay', color: '#d6a642', w: 5, d: 10, op: 0, clear: { front: 6, left: 1, right: 1 }, also: 'repair workshop truck vehicle work', desc: 'Room for one truck or machine and the people working on it. The front is where it drives in, and stays clear. Example size: type in yours.' },
  { key: 'hoist', name: 'Vehicle hoist', color: '#475569', w: 3.5, d: 4.5, op: 1, also: 'car lift ramp', desc: 'Worked from the front. Example size: check the maker’s sheet for the room it needs.' },
  { key: 'jib', name: 'Jib crane post', color: '#be123c', w: 1, d: 1, op: 0, also: 'lifting', desc: 'The post and its base. Mark the reach of the arm as a named area.' },
  { key: 'gantry', name: 'Portable gantry crane', color: '#9d174d', w: 3, d: 1.5, op: 0, also: 'lifting a frame', desc: 'A frame on wheels for lifting. Example size: type in yours.' },
  { key: 'partscage', name: 'Parts cage', color: '#57534e', w: 2, d: 1.5, op: 1, also: 'storage', desc: 'Opened from the front, with 1 m kept clear there.' },
  { key: 'palletrack', name: 'Pallet racking', color: '#c2410c', w: 2.8, d: 1, op: 3, also: 'warehouse storage bay', desc: 'One bay, with 3 m in front as an example aisle. Type in your own sizes and aisle.' },
  { key: 'packbench', name: 'Packing bench', color: '#2563a8', w: 2, d: 1, op: 1, also: 'warehouse picking', desc: 'Worked at from the front, with a 1 m working space.' },
  { key: 'conveyor', name: 'Conveyor', color: '#64748b', w: 3, d: 1, op: 1, also: 'warehouse sorting belt', desc: 'One length, worked from the front. Add more to make it longer.' },
  { key: 'rollcage', name: 'Roll cage', color: '#6d28d9', w: 1, d: 0.8, op: 0, also: 'warehouse trolley', desc: 'Usable from any free side.' },
  { key: 'wrapper', name: 'Pallet wrapper', color: '#0f766e', w: 2.5, d: 1.5, op: 1, also: 'warehouse stretch', desc: 'Loaded from the front. Example size: type in yours.' },
  { key: 'door', name: 'Door', color: '#6b7280', door: true, desc: 'A marker one square in size. Place it in a doorway and pin it (P) so jobs can start and finish there. The working space is on the inside.' }
];
// how the library is listed; anything not named here goes under Other
const LIB_GROUPS = [
  ['Benches and storage', ['bench', 'table', 'rack', 'shelf', 'cab', 'cupboard', 'chest', 'timber', 'pallet', 'partscage']],
  ['Machines', ['tablesaw', 'bandsaw', 'drill', 'lathe', 'mitre', 'planer', 'extractor', 'compressor', 'grinder', 'press', 'weld', 'washer', 'charger']],
  ['Vehicles and lifting', ['servicebay', 'ute', 'truck', 'mediumtruck', 'heavytruck', 'semitruck', 'machine', 'excavator20', 'loadermid', 'haultruck', 'forklift', 'hoist', 'jib', 'gantry']],
  ['Warehouse', ['palletrack', 'packbench', 'conveyor', 'rollcage', 'wrapper']],
  ['Safety and waste', ['ext', 'firstaid', 'eyewash', 'switchboard', 'spill', 'sink', 'bin']],
  ['Doors and windows', ['door', 'pedestrian', 'doubleDoor', 'roller', 'window', 'gate', 'vehicleGate']],
  ['Goods in and out', ['goodsin', 'goodsout']],
  ['Between storeys', ['stairs', 'lift', 'ramp']],
  ['Other', []],
];
const libGroup = p => (LIB_GROUPS.find(g => g[1].includes(p.key)) || LIB_GROUPS[LIB_GROUPS.length - 1])[0];
// A thing in a wall goes one square deep, to match the walls the planner draws, or it could never go in
// one on a fine grid. A depth typed larger than usual is kept, for a thicker wall
const wallCells = (dm, usual, cs) => (dm > usual + 1e-9 ? cellsNear(dm, cs) : 1);
function libTypeBase(p, wm, dm, qty, name, cs = state.grid.cellSize) {
  const inWall = p.placement === 'wall';
  const w = p.door ? 1 : (inWall ? cellsNear : cellsUp)(wm, cs), h = p.door ? 1 : inWall ? wallCells(dm, p.d, cs) : cellsUp(dm, cs);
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

let libSel = null, libFrom = null, numberJustOpened = null;
function uniqueName(n) { let k = 1, s = n; while (state.types.some(t => t.name === s)) s = `${n} ${++k}`; return s; }
// group: open with that part of the list in view. from: 'floor' when step 1 asked for a door or window
function openLibrary({ group = null, from = null } = {}) {
  if (ui.preview) exitPreview();
  const el = $('#libGrid'); el.innerHTML = '';
  libFrom = from;
  $('#libCs').textContent = state.grid.cellSize;
  $('#libSearch').value = '';
  $('#libAdded').textContent = '';
  $('#libClose').textContent = 'Cancel';
  for (const [title] of LIB_GROUPS) {
    const h = document.createElement('h3');
    h.className = 'libgroup'; h.textContent = title; h.dataset.g = title;
    el.appendChild(h);
    const keys = LIB_GROUPS.find(g => g[0] === title)[1], at = p => (keys.indexOf(p.key) + 1) || 99;
    LIBRARY.filter(p => libGroup(p) === title).sort((a, b) => at(a) - at(b)).forEach(p => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'libitem'; b.dataset.k = p.key;
      const size = p.door ? '1 square' : p.placement === 'wall' ? `${p.w} m wide` : `${p.w} × ${p.d} m`;
      b.innerHTML = `<canvas></canvas><div><b>${esc(p.name)}</b><div class="small muted">${size}</div></div>`;
      miniPreview(b.querySelector('canvas'), libType(p, p.w, p.d, 1, p.name));
      b.onclick = () => selectLib(p.key);
      el.appendChild(b);
    });
  }
  const none = document.createElement('p');
  none.id = 'libNone'; none.className = 'muted small hidden';
  none.innerHTML = 'Nothing in the library matches. Try another word, or <button type="button" class="btn sm">Make your own</button>';
  none.lastChild.onclick = () => { const name = $('#libSearch').value.trim(); closeModals(); openQuickAdd(name); };
  el.appendChild(none);
  filterLib();
  openModal('#libModal');
  const head = group && el.querySelector(`[data-g="${group}"]`);
  selectLib(group ? LIB_GROUPS.find(g => g[0] === group)[1][0] : LIBRARY[0].key);
  el.scrollTop = head ? head.offsetTop - el.offsetTop : 0;
}
// hides what doesn't match the search, and headings with nothing under them
function filterLib() {
  const words = $('#libSearch').value.toLowerCase().split(/\s+/).filter(Boolean), shown = [];
  $$('#libGrid .libitem').forEach(b => {
    const p = LIBRARY.find(p => p.key === b.dataset.k), text = `${p.name} ${p.also || ''} ${libGroup(p)}`.toLowerCase();
    const hit = words.every(w => text.includes(w));
    b.classList.toggle('hidden', !hit);
    if (hit) shown.push(p.key);
  });
  $$('#libGrid .libgroup').forEach(h => h.classList.toggle('hidden', !shown.some(k => libGroup(LIBRARY.find(p => p.key === k)) === h.dataset.g)));
  $('#libNone').classList.toggle('hidden', !!shown.length);
  // the side about one thing goes when the search leaves nothing to be about
  $('#libAbout').classList.toggle('hidden', !shown.length);
  $('#libAdd').disabled = $('#libCustom').disabled = !shown.length;
  renderLibBuilding();
  $('#libAdd').disabled = $('#libCustom').disabled = !shown.length;
  return shown;
}
// the one whose own name starts with what was typed, or else the first shown; what is chosen stays if nothing is typed
function bestInLib(shown) {
  const typed = $('#libSearch').value.trim().toLowerCase();
  if (!typed) return shown.includes(libSel.key) ? libSel.key : shown[0];
  return shown.find(k => LIBRARY.find(p => p.key === k).name.toLowerCase().startsWith(typed)) || (shown.includes(libSel.key) ? libSel.key : shown[0]);
}
function selectLib(k) {
  libSel = LIBRARY.find(p => p.key === k);
  $$('#libGrid .libitem').forEach(b => b.classList.toggle('on', b.dataset.k === k));
  $('#libName').value = uniqueName(libSel.name);
  $('#libW').value = libSel.w || ''; $('#libD').value = libSel.d || ''; $('#libQty').value = 1;
  $('#libDesc').textContent = libSel.desc + (libSel.placement === 'wall' && !isGate(libSel) ? ' It goes one square deep, to match the wall.' : '');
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
// Add what is chosen. The library stays open for the next thing; from step 1 it shuts, ready to click a wall
function addFromLibrary() {
  const t = libFromForm(); if (!t) return;
  pushUndo(); state.types.push(t); syncInstances(t);
  const inWall = t.placement === 'wall';
  if (inWall && libFrom === 'floor') { ui.addNote = null; closeModals(); refreshAll(); placeInWall(t.id); return; }
  refreshAll();
  // the message says where it went; amber when some of it is still waiting
  const mine = state.instances.filter(i => i.typeId === t.id), waits = mine.some(i => !i.placed);
  $('#libAdded').textContent = inWall ? `Added ${t.qty} × ${t.name}. Click Done, then Place, then ${wallWord(t)}.` : noRoomNote(t) || lastStarterMessage;
  $('#libAdded').classList.toggle('amber', waits && !inWall);
  $('#libAdded').classList.toggle('good', !waits || inWall);
  $('#libClose').textContent = 'Done';
  $('#libName').value = uniqueName(libSel.name); $('#libQty').value = 1;
  offerStorey(t);
}
function placeInWall(typeId) {
  startPlacing(typeId);
  if (!ui.placing) return;
  ui.placing.wallOnly = true;
  toast(`Now click ${wallWord(typeById(typeId))}. It turns to fit, with the side you use it from inside.`);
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
    if (open) {
      m.classList.add('open'); b.setAttribute('aria-expanded', 'true');
      // one that opens upwards is never taller than the room above what it hangs from: its button, or on a phone the whole bar
      const list = m.lastElementChild;
      if (m.classList.contains('up')) list.style.maxHeight = Math.max(200, list.offsetParent.getBoundingClientRect().top - 14) + 'px';
    }
  }));
  document.addEventListener('click', e => {
    if (!e.target.closest('.menu')) closeMenus();
    if (!e.target.closest('#scorePop,#warnBtn,#btnScore')) $('#scorePop').classList.add('hidden');
  });
  $$('.dd > button').forEach(b => b.addEventListener('click', closeMenus));
  $$('[data-example]').forEach(b => b.addEventListener('click', () => { closeModals(); loadExample(b.dataset.example); }));
  $('#wcMeasure').onclick = () => { closeModals(); goStep(1); $('#btnNewArea').click(); };
  $('#wcPlan').onclick = () => { closeModals(); goStep(1); $('#planFile').click(); };
  $('#btnNewArea2').onclick = () => $('#btnNewArea').click();
  $('#btnExport2').onclick = exportJSON;
  $('#btnExportImg2').onclick = openExport;
  $('#btnRedo').onclick = redo;
  $$('#uiModeSeg button').forEach(b => b.onclick = () => setUiMode(b.dataset.ui));
  $('#walkSimple').onchange = e => { pushUndo(); state.settings.walkwayLevel = +e.target.value; refreshAll(); };
  const figures = e => { e.stopPropagation(); closeMenus(); $('#scorePop').classList.toggle('hidden'); };
  $('#btnScore').onclick = figures;
  $('#warnBtn').onclick = e => $('#warnBtn').dataset.opens === 'figures' ? figures(e) : $('#warnBtn').dataset.opens === 'traffic' ? (goTraffic(2), openLook()) : openReview();
  $('#btnSaveBefore').onclick = () => { if (saveSnapshot('Current state (before)', false)) ui.askedBefore = true; };
  $('#btnLib').onclick = () => openLibrary();
  // typing in a number box replaces the number
  document.addEventListener('focusin', e => { if (e.target.matches?.('input[type=number]')) e.target.select(); });
  document.addEventListener('mouseup', e => { if (e.target === numberJustOpened) e.preventDefault(); numberJustOpened = null; });
  document.addEventListener('mousedown', e => { numberJustOpened = e.target.matches?.('input[type=number]') && e.target !== document.activeElement ? e.target : null; });
  $('#addGoods').onclick = () => openLibrary({ group: 'Goods in and out' });
  $('#btnAddDoor').onclick = () => openLibrary({ group: 'Doors and windows', from: 'floor' });
  $('#btnAddWindow').onclick = () => { openLibrary({ group: 'Doors and windows', from: 'floor' }); selectLib('window'); };
  $('#libSearch').oninput = () => { const shown = filterLib(); const best = bestInLib(shown); if (best && best !== libSel.key) selectLib(best); $('#libGrid').scrollTop = 0; };
  $('#libSearch').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const shown = filterLib(); if (shown.length) { selectLib(bestInLib(shown)); $('#libQty').focus(); } } };
  $('#placeWaiting').onclick = () => { lastStarterMessage = ''; $('#btnPlaceAll').click(); };
  $('#libAdd').onclick = addFromLibrary;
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
    key: 'gate',
    name: 'Pedestrian gate',
    color: '#0284c7',
    w: 1.2,
    d: 0.5,
    op: 1,
    layer: 'building',
    placement: 'wall',
    passage: true,
    defaultFixed: true,
    also: 'fence yard people walk',
    desc: '1.2 m opening in a fence, for people on foot. Drag it onto a fence and it turns to fit. It swings to its front.',
  },
  {
    key: 'vehicleGate',
    name: 'Vehicle gate',
    color: '#64748b',
    w: 4,
    d: 0.5,
    op: 1,
    layer: 'building',
    placement: 'wall',
    passage: true,
    defaultFixed: true,
    also: 'fence yard truck sliding drive',
    desc: '4 m opening in a fence, for vehicles. People can walk through it too. Drag it onto a fence and it turns to fit. Example size: type in yours.',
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
  { key: 'goodsin', name: 'Goods in', color: '#7fb3d5', w: 3, d: 3, op: 0, also: 'delivery receiving inwards pallets staging loading space', desc: 'Floor kept for what has just arrived. Better layouts put it near a door you can drive through. Example size, about four pallets: type in yours.' },
  { key: 'goodsout', name: 'Goods out', color: '#82c09a', w: 3, d: 3, op: 0, also: 'dispatch despatch shipping outwards pallets staging loading space', desc: 'Floor kept for what is waiting to go. Better layouts put it near a door you can drive through. Example size, about four pallets: type in yours.' },
  { key: 'stairs', name: 'Stairs', color: '#94a3b8', w: 1.2, d: 4, op: 1, layer: 'building', defaultFixed: true, also: 'steps staircase storey level floor', desc: 'Shows in the same spot on every storey of the building. Place it where it is. Example size: type in yours.' },
  { key: 'lift', name: 'Lift', color: '#7c8aa0', w: 2, d: 2, op: 1, layer: 'building', defaultFixed: true, also: 'elevator goods hoist storey level floor', desc: 'Shows in the same spot on every storey of the building. Entered from the front. Example size: type in yours.' },
  { key: 'ramp', name: 'Ramp', color: '#a3b1c2', w: 3, d: 10, op: 1, layer: 'building', defaultFixed: true, also: 'slope storey level floor', desc: 'Shows in the same spot on every storey of the building. Example size: type in yours.' },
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
  desc: 'Door opening: place directly on a wall. The original wall remains underneath. Front working space faces inside.',
});
function openQuickAdd(name = '') {
  editorInstance = null;
  $('#qname').value = typeof name === 'string' ? name.charAt(0).toUpperCase() + name.slice(1) : '';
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
