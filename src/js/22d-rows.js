/* ===================== ROWS, SEVERAL TOGETHER, AND A TYPED DISTANCE =====================
   A row is only things standing in a line: how many, at what angle and how far apart is read back from where they are, so it can be
   changed later whoever put them there, and nothing about it is saved */
// the outline of a thing as it stands, in squares
const outlineNow = it => { const b = squareBox(it), m = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], a = tiltOf(it); return boxPoly(b).map(p => (a ? turnPoint(p, m, a) : p)); };
const wayOf = deg => [Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180)];
// How far outline Q must go along `way` from being right on top of P (both about 0, 0) for `gap` between them
function rowStep(P, Q, way, gap) {
  const size = L => Math.hypot(...[0, 1].map(k => polyRound(L)[k + 2] - polyRound(L)[k]));
  let lo = 0, hi = size(P) + size(Q) + gap;
  for (let n = 0; n < 40; n++) { const s = (lo + hi) / 2; if (polyGap(P, shiftPoly(Q, way[0] * s, way[1] * s)).gap < gap) lo = s; else hi = s; }
  return hi;
}
// One alone at an angle would have the next one at its side: across or down, whichever is shorter
function sideWay(it, angle) {
  const cs = state.grid.cellSize, stood = putAtAngle({ ...it, m: undefined }, ...middleOf(it), angle), P = shiftPoly(outlineNow(stood), ...middleOf(stood).map(v => -v / cs));
  return rowStep(P, P, [1, 0], 0) <= rowStep(P, P, [0, 1], 0) + 1e-6 ? 0 : 90;
}
// These things as a row: { its, in order, angle, gap in metres, way in degrees }
function rowOf(its) {
  const cs = state.grid.cellSize, first = its[0];
  if (its.length < 2) {
    return { its, angle: angleOf(first), gap: 1, way: sideWay(first, angleOf(first)) };
  }
  let ends = null;
  for (const a of its) for (const b of its) { const p = middleOf(a), q = middleOf(b), d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (!ends || d > ends.d + 1e-6) ends = { d, p, q }; }
  let way = Math.atan2(ends.q[1] - ends.p[1], ends.q[0] - ends.p[0]) * 180 / Math.PI;
  if (way <= -90 + 1e-6 || way > 90 + 1e-6) way += way > 0 ? -180 : 180;
  if (Math.abs(way + 90) < 1e-6) way = 90;
  const v = wayOf(way), along = i => { const m = middleOf(i); return m[0] * v[0] + m[1] * v[1]; }, list = its.slice().sort((a, b) => along(a) - along(b));
  const gaps = list.slice(1).map((i, k) => Math.max(0, polyGap(outlineNow(list[k]), outlineNow(i)).gap) * cs);
  return { its: list, angle: angleOf(list[0]), gap: gaps.reduce((s, g) => s + g, 0) / gaps.length, way, even: Math.max(...gaps) - Math.min(...gaps) < 0.015 };
}
// Where each would stand. The first stays where it is
function rowPlaces(its, { angle, gap, way }) {
  const cs = state.grid.cellSize, v = wayOf(way);
  let [x, y] = middleOf(its[0]), last = null;
  return its.map(i => {
    const stood = putAtAngle({ ...i, m: undefined }, x, y, angle), P = shiftPoly(outlineNow(stood), ...middleOf(stood).map(q => -q / cs));
    if (last) { const s = rowStep(last, P, v, gap / cs) * cs; x += v[0] * s; y += v[1] * s; }
    last = P;
    return [i, placeAtAngle(i, x, y, angle)];
  });
}
const canRow = its => its.length > 0 && its.every(canTurn);
const round2 = v => String(Math.round(v * 100) / 100);
function openRow() {
  const its = chosen();
  if (!canRow(its)) return;
  const row = rowOf(its), own = ![0, 90].some(w => Math.abs(row.way - w) < 0.5);
  ui.row = row; ui.rowWay = its.length > 1;   // which way it runs is followed from the angle until it is chosen
  $('#rowName').textContent = its.length > 1 ? `${its.length} things` : nameOf(its[0]);
  $('#rowN').value = Math.max(its.length, its.length > 1 ? 0 : 4); $('#rowN').min = Math.max(2, its.length);
  $('#rowAngle').value = round2(row.angle); $('#rowGap').value = round2(row.gap);
  $('#rowWay').innerHTML = `<option value="0">Left to right</option><option value="90">Top to bottom</option>` + (own ? `<option value="${row.way}">As it runs now</option>` : '');
  $('#rowWay').value = own ? String(row.way) : Math.abs(row.way) < 0.5 ? '0' : '90';
  // four to start with, or as many as its bay has room for
  if (its.length < 2) for (let n = 4; n > 2 && rowTyped()?.bay?.over; n--) $('#rowN').value = n - 1;
  rowNote();
  openModal('#rowModal');
  const at = its.length > 1 ? $('#rowAngle') : $('#rowN');
  at.focus(); at.select();
}
function rowTyped() {
  const row = ui.row, num = id => parseFloat(String($(id).value).replace(',', '.')), n = Math.round(num('#rowN')), angle = num('#rowAngle'), gap = num('#rowGap'), way = +$('#rowWay').value;
  if (!row || !row.its.every(i => instById(i.id)) || !(n >= Math.max(2, row.its.length) && n <= 100) || !Number.isFinite(angle) || !(gap >= 0 && gap <= 1000)) return null;
  const last = row.its[row.its.length - 1], more = Array.from({ length: n - row.its.length }, () => ({ ...clone(last), id: uid(), pinned: false, group: null, label: '' }));
  const its = row.its.concat(more), cs = state.grid.cellSize, { cols, rows } = state.grid;
  let places = rowPlaces(its, { angle, gap, way });
  const all = places.map(([i, p]) => roundAt(i, p)), [x0, y0, x1, y1] = [0, 1].map(k => Math.min(...all.map(b => b[k]))).concat([2, 3].map(k => Math.max(...all.map(b => b[k]))));
  // a row that would run off the edge is moved in, when there is room for it at all
  const slide = (lo, hi, far) => (lo < -1e-6 ? -lo : hi > far + 1e-6 ? far - hi : 0), by = [slide(x0, x1, cols), slide(y0, y1, rows)], moved = by.some(Boolean);
  if (moved) places = places.map(([i, p]) => { const at = putAt({ ...i, placed: true, m: undefined }, p.x, p.y, p.r, p.m || null), [x, y] = middleOf(at); return [i, placeAtAngle(i, x + by[0] * cs, y + by[1] * cs, angle)]; });
  const inBay = rowInBay(places, row.its.length);
  if (inBay) places = inBay.places;
  return { more, places, moved: moved && !inBay?.moved, bay: inBay, off: x1 - x0 > cols + 1e-6 || y1 - y0 > rows + 1e-6, w: (x1 - x0) * cs, h: (y1 - y0) * cs };
}
function rowNote() {
  const z = rowTyped(), least = ui.row.its.length;
  $('#rowSay').textContent = !z ? `Type how many (${Math.max(2, least)} or more), an angle and a gap in metres.` : z.off ? 'That is longer than the drawing. Try fewer, a smaller gap or the other way.' : z.bay?.over ? `That is longer than ${z.bay.name}, the bay ${least > 1 ? 'they are' : 'it is'} in. Try fewer, a smaller gap or the other way.` : `Takes ${sizeText(Math.round(z.w * 100) / 100, Math.round(z.h * 100) / 100)} of floor. ${z.bay?.moved ? `It is moved to stay inside ${z.bay.name}.` : z.moved ? 'It is moved in from the edge of the drawing to fit.' : 'The first one stays where it is.'}`;
  $('#rowSave').disabled = !z || z.off || !!z.bay?.over;
}
function saveRow() {
  const z = rowTyped();
  if (!z || z.off || z.bay?.over) return;
  if (state.settings.strictDrops) {
    const was = state.instances.length;
    state.instances.push(...z.more);
    const ok = placesFit(z.places);
    state.instances.length = was;
    if (!ok) return toast('That row doesn’t fit there, and View is set to only allow drops that fit');
  }
  pushUndo();
  const group = z.places[0][0].group || uid();
  for (const i of z.more) { typeOf(i).qty++; state.instances.push(i); copyWishes(new Map([[thingRef(ui.row.its[ui.row.its.length - 1].id), thingRef(i.id)]])); }
  z.places.forEach(([i, p]) => { putPlace(i, p); i.group = group; });
  selection = new Set(z.places.map(([i]) => i.id)); ui.selected = z.places[0][0].id;
  ui.lastMoved = Date.now();
  closeModals(); refreshAll();
  toast(`${z.places.length} in a row, kept together. Row… changes the angle or the gap.`);
}
$('#rowSave').onclick = saveRow;
['rowN', 'rowAngle', 'rowGap', 'rowWay'].forEach(k => {
  $('#' + k).addEventListener('input', () => {
    if (k === 'rowWay') ui.rowWay = true;
    const angle = parseFloat($('#rowAngle').value);
    if (k === 'rowAngle' && !ui.rowWay && Number.isFinite(angle)) $('#rowWay').value = String(sideWay(ui.row.its[0], angle));
    rowNote();
  });
  $('#' + k).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveRow(); } });
});

/* ---------- several turned together ---------- */
// those chosen, when there are several and all of them can be turned: they turn about the middle of them all, as one
function turnTogether() {
  const its = ui.mode === 'arrange' && !ui.preview && !ui.placing && !ui.picking && !ui.bgTool && selection.size > 1 ? selectedItems() : [];
  return its.length > 1 && its.every(canTurn) ? its : null;
}
const roundAll = its => { const all = its.map(roundOfItem); return [0, 1].map(k => Math.min(...all.map(b => b[k]))).concat([2, 3].map(k => Math.max(...all.map(b => b[k])))); };
const turnedAbout = (its, at, by) => { const cs = state.grid.cellSize; return its.map(i => { const m = turnPoint(middleOf(i).map(v => v / cs), at, by); return [i, placeAtAngle(i, m[0] * cs, m[1] * cs, angleOf(i) + by)]; }); };
// Turn, for several: a quarter, about a corner of the grid so that what is on the grid stays on it
function quarterTogether(its) {
  const [a, b, c, d] = roundAll(its), { cols, rows } = state.grid, at = [Math.round((a + c) / 2), Math.round((b + d) / 2)];
  const [x0, y0, x1, y1] = [at[0] - (d - at[1]), at[1] + (a - at[0]), at[0] + (at[1] - b), at[1] + (c - at[0])];
  if (x1 - x0 > cols || y1 - y0 > rows) return toast('There is no room on the drawing to turn them all together');
  const slide = (lo, hi, far) => (lo < 0 ? Math.ceil(-lo) : hi > far ? -Math.ceil(hi - far) : 0), by = [slide(x0, x1, cols), slide(y0, y1, rows)], cs = state.grid.cellSize;
  const places = turnedAbout(its, at, 90).map(([i, p]) => { const was = { ...i, m: undefined }; putAt(was, p.x, p.y, p.r, p.m || null); const m = middleOf(was); return [i, placeAtAngle(i, m[0] + by[0] * cs, m[1] + by[1] * cs, angleOf(was))]; });
  if (state.settings.strictDrops && !placesFit(places)) return toast('They don’t fit that way round, and View is set to only allow drops that fit');
  pushUndo();
  places.forEach(([i, p]) => putPlace(i, p));
  ui.lastMoved = Date.now();
  refreshAll();
}

/* ---------- a typed distance ---------- */
// Which end of the measurement moves: the one it was measured from, if it can
const distanceMover = got => [got.A, got.B].find(e => e.kind === 'object' && typeOf(e.o.it).placement !== 'wall') || null;
async function setDistance() {
  const m = ui.measure, got = m && !ui.preview && measured(m.a, m.b), end = got && distanceMover(got);
  if (!end) return;
  const cs = state.grid.cellSize, fixed = end === got.A ? got.B : got.A, it = end.o.it;
  if (got.d < 1e-6) return toast('Move them apart a little first, so it is clear which way to go');
  const answer = await dialog({ title: 'Set the distance', msg: `How many metres from ${nameOf(it)} to ${fixed.name}? ${nameOf(it)} moves, straight towards it or away.`, input: true, value: fmtSize(got.m), okText: 'Move it' });
  if (answer === null) return;
  const want = parseFloat(String(answer).replace(',', '.'));
  if (!(want >= 0 && want <= 1000)) return toast('Type a distance in metres, such as 1.2');
  const s = (want / cs - got.d) / got.d * (end === got.A ? -1 : 1), by = [(got.b.x - got.a.x) * s, (got.b.y - got.a.y) * s], asked = by.slice(), now = instById(it.id);
  stayOn([now], by);
  if (Math.hypot(by[0] - asked[0], by[1] - asked[1]) > 1e-6) return toast('That would take it off the drawing');
  const [x, y] = middleOf(now), place = placeAtAngle(now, x + by[0] * cs, y + by[1] * cs, angleOf(now));
  if (state.settings.strictDrops && !placesFit([[now, place]])) return toast('It doesn’t fit there, and View is set to only allow drops that fit');
  pushUndo();
  putPlace(now, place);
  ui.lastMoved = Date.now();
  refreshAll(); updateSelTools();
}
