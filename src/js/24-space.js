/* ---------- space to keep clear ----------
   t.clear = {front, back, left, right} in metres, only the sides that are set. It is room the thing needs (long boards,
   doors that swing, lifting), not a hazard. Front is the operator side: below the body in the unturned shape. */
const ROOM_SIDES = [['front', 'Front', 'in front'], ['back', 'Back', 'behind'], ['left', 'Left', 'to the left'], ['right', 'Right', 'to the right']];
const ROOM_MAX = 10;
function cleanClear(c) {
  if (!c || typeof c !== 'object') return null;
  const out = {};
  for (const [s] of ROOM_SIDES) if (Number.isFinite(c[s]) && c[s] > 0 && c[s] <= ROOM_MAX) out[s] = c[s];
  return Object.keys(out).length ? out : null;
}
// The cells for one cell size: a strip each side, as wide as the body's bounding box
function roomCells(cells, clear, cs) {
  if (!clear) return [];
  const xs = cells.map(c => c[0]), ys = cells.map(c => c[1]), out = [];
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const deep = s => (clear[s] > 0 ? cellsUp(Math.min(clear[s], ROOM_MAX), cs) : 0);
  for (let x = x0; x <= x1; x++) {
    for (let d = 1; d <= deep('front'); d++) out.push([x, y1 + d]);
    for (let d = 1; d <= deep('back'); d++) out.push([x, y0 - d]);
  }
  for (let y = y0; y <= y1; y++) {
    for (let d = 1; d <= deep('left'); d++) out.push([x0 - d, y]);
    for (let d = 1; d <= deep('right'); d++) out.push([x1 + d, y]);
  }
  return out;
}
// "2.4 m in front and behind, 1 m to the left"
function roomShort(clear) {
  const c = cleanClear(clear);
  if (!c) return '';
  const by = new Map();
  for (const [s, , where] of ROOM_SIDES) if (c[s]) by.set(c[s], (by.get(c[s]) || []).concat(where));
  const list = a => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0]);
  return [...by].map(([v, sides]) => `${fmtSize(v)} m ${sides.length === 4 ? 'all round' : list(sides)}`).join(', ');
}
function roomSentence(clear, cs = state.grid.cellSize) {
  const c = cleanClear(clear);
  if (!c) return 'No extra space needed.';
  const taken = {};
  for (const s of Object.keys(c)) taken[s] = cellsUp(c[s], cs) * cs;
  const rounded = Object.keys(c).some(s => differs(c[s], taken[s]));
  return `Keeps ${roomShort(c).replace(' m ', ' m clear ')}.` + (rounded ? ` Takes ${roomShort(taken)} on the ${cs} m grid.` : '');
}
/* the four fields, the same in the simple box, the library and the shape editor */
const roomInput = (p, side) => $(`#${p}-room-${side}`);
function roomTyped(p) {
  const c = {};
  let bad = null;
  for (const [s] of ROOM_SIDES) {
    const el = roomInput(p, s), v = el.value.trim() === '' ? 0 : +el.value;
    if (el.validity.badInput || !(v >= 0 && v <= ROOM_MAX)) bad = el;
    else if (v) c[s] = v;
  }
  return { clear: cleanClear(c), bad };
}
// The space typed (null when none), or false after saying what is wrong
function readRoom(p) {
  const { clear, bad } = roomTyped(p);
  if (!bad) return clear;
  bad.closest('details')?.setAttribute('open', '');
  bad.focus();
  toast(`Space to keep clear is from 0 to ${ROOM_MAX} m.`);
  return false;
}
function roomSays(p) {
  const { clear, bad } = roomTyped(p);
  $(`#${p}-room-says`).textContent = bad ? `Use a distance from 0 to ${ROOM_MAX} m.` : roomSentence(clear);
}
function setRoom(p, clear) {
  const c = cleanClear(clear) || {};
  for (const [s] of ROOM_SIDES) roomInput(p, s).value = c[s] || '';
  const box = roomInput(p, 'front').closest('details');
  if (box) box.open = !!cleanClear(clear);
  roomSays(p);
}
function wireSpace() {
  $$('[data-room]').forEach(el => {
    const p = el.dataset.room;
    el.innerHTML = `<div class="roomgrid" role="group" aria-label="Space to keep clear">${ROOM_SIDES.map(([s, name]) =>
      `<label>${name} (m)<input type="number" id="${p}-room-${s}" min="0" max="${ROOM_MAX}" step="0.1" aria-label="${name}: space to keep clear in metres"></label>`).join('')}</div>
      <div class="small roomsays" id="${p}-room-says" aria-live="polite"></div>`;
    el.addEventListener('input', () => roomSays(p));
  });
  $('#qnear').onchange = () => $$('#quickModal .qndist').forEach(e => e.classList.toggle('hidden', !$('#qnear').value));
  $('#edDDepth').oninput = () => renderEditor();
}
// Said after adding, when no spot on an empty floor has room for it
function noRoomNote(t) {
  return t.clear && legalSpots(t.id) === 0 ? `There is nowhere on this floor with room for ${t.name} and the space to keep clear.` : '';
}
/* ---------- where it goes (the simple box) ---------- */
function resetQuickPlace() {
  $('#qwhere').value = 'any';
  $('#qnear').innerHTML = '<option value="">Nothing in particular</option>' + state.types.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('');
  $('#qndist').value = 2;
  $$('#quickModal .qnear').forEach(e => e.classList.toggle('hidden', !state.types.length));
  $$('#quickModal .qndist').forEach(e => e.classList.add('hidden'));
  setRoom('q', null);
}
// The "keep near" rule asked for: null when none, false after saying what is wrong
function quickNear() {
  const b = $('#qnear').value, dist = +$('#qndist').value;
  if (!b || !typeById(b)) return null;
  if ($('#qndist').value.trim() === '' || !(dist >= 0 && dist <= 1000)) { $('#qndist').focus(); toast('Say how near, in metres.'); return false; }
  return { b, dist };
}
/* ---------- rules on the object cards ---------- */
function ruleTags(t) {
  return state.rules.filter(r => r.a === t.id && typeById(r.b)).map(r =>
    `<button type="button" class="tag" data-a="rule" data-rule="${esc(r.id)}" title="Change or remove this">${r.kind === 'near' ? 'within' : 'at least'} ${fmtSize(+r.dist)} m ${r.kind === 'near' ? 'of' : 'from'} ${esc(typeById(r.b).name)}</button>`).join('');
}
function showRules(id) {
  // going to look at a rule is not the moment to be asked about saving a 'Before'
  const asked = ui.askedBefore;
  ui.askedBefore = true;
  goStep(4);
  ui.askedBefore = asked;
  const card = document.getElementById('rs-' + id)?.closest('.card');
  if (!card) return;
  card.scrollIntoView({ block: 'nearest' });
  card.querySelector('[data-a=dist]').focus();
}
