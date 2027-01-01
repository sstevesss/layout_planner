/* ===================== EXACT PLACES AND ANGLES =====================
   Dragging snaps to the grid. With Alt held, or Snap turned off below the floor, a thing goes exactly where it is let go. The round
   handle beside a thing turns it: every 15 degrees and in line with what is near, or any angle with Alt or Snap off.
   Things on the grid and square to it are dragged as they always were (snapDraft in 21-drafts.js). Here are the others.
   A `place` is { x, y, r, m }, as putAt takes it */
const TURN_STEP = 15, TURN_NEAR = 4, TURN_OUT = 26;
const freely = alt => !!alt || state.settings.snap === false;
const placeAtAngle = (it, x, y, deg) => { const c = putAtAngle({ ...it, m: undefined }, x, y, deg); return { x: c.x, y: c.y, r: c.r, ...(c.m ? { m: c.m } : {}) }; };
const putPlace = (it, p) => { it.placed = true; putAt(it, p.x, p.y, p.r, p.m || null); };   // on the floor first: put aside, it has no true place
// Would these be all right there? [[thing, place]]
function placesFit(list) {
  const was = list.map(([i]) => whereIs(i)), ids = new Set(list.map(([i]) => i.id));
  list.forEach(([i, p]) => putPlace(i, p));
  try { return !errorsOf(checkLayout()).some(e => e.ids.some(id => ids.has(id))); } finally { list.forEach(([i], k) => putBack(i, was[k])); }
}
// the box round a thing at a place, in squares
const roundAt = (it, p) => { const t = typeOf(it); return bodyRound({ t, ro: shapeOf(it, p), x: p.x, y: p.y, off: offSquares(it, t, p) }); };

/* ---------- dragging ---------- */
/* A drag of things on the floor, when it is not squares to squares. Sets d.places, where each would go, and says so. `f` is where the
   pointer is, in squares */
function freeDrag(d, f, alt) {
  d.f = f; d.alt = alt;
  const it = instById(d.id), t = it && typeOf(it), exact = freely(alt), had = !!d.places;
  d.places = null;
  if (!it) return false;
  if (t.placement === 'wall') {   // along a wall that is a line, or into one
    const p = placeInLine(it, f, alt), cs = state.grid.cellSize;
    if (!p) { if (had) d.fresh = false; return false; }
    const [a, b] = middleOf(it), [x, y] = middleOf({ ...it, x: p.x, y: p.y, r: p.r, m: p.m, placed: true });
    d.places = [[it, p]]; d.by = [(x - a) / cs, (y - b) / cs]; d.held = [f.x - a / cs, f.y - b / cs]; d.x = p.x; d.y = p.y; d.r = p.r; d.fresh = false; d.ok = placesFit(d.places);
    return true;
  }
  const off = offSquares(it, t), tilt = tiltOf(it);
  d.lined = false;
  if (!exact && dragged(d).length === 1) {   // beside a guide line, or a wall at an angle
    const [a, b] = middleOf(it), cs = state.grid.cellSize, held = [f.x - d.offX - it.x, f.y - d.offY - it.y], p = placeByLine(it, [a + held[0] * cs, b + held[1] * cs], angleOf(it) + (d.r - it.r) * 90, d.r !== it.r);
    if (p) {
      const [x, y] = middleOf({ ...it, x: p.x, y: p.y, r: p.r, m: p.m, placed: true });
      Object.assign(d, { places: [[it, p]], held, by: [(x - a) / cs, (y - b) / cs], x: p.x, y: p.y, fresh: false, lined: true, key: '' });
      d.ok = placesFit(d.places);
      return true;
    }
  }
  if (!exact && off === NOT_OFF && !tilt) { if (had) d.fresh = false; return false; }
  const its = dragged(d), cs = state.grid.cellSize, held = [f.x - d.offX - it.x, f.y - d.offY - it.y], by = held.slice();
  if (!exact) {
    // onto the grid with the corner it would have unturned, or in line with something at the same angle
    for (const k of [0, 1]) { const at = [it.x, it.y][k] + off[k]; by[k] = Math.round(at + held[k]) - at; }
    const line = tilt && inLine(it, its, held, d.r);
    if (line) by.splice(0, 2, ...line);
  }
  stayOn(its, by);
  d.held = held; d.by = by;
  d.places = its.map(i => { const [x, y] = middleOf(i); return [i, placeAtAngle(i, x + by[0] * cs, y + by[1] * cs, angleOf(i) + (i === it ? (d.r - i.r) * 90 : 0))]; });
  const p = d.places[0][1], key = JSON.stringify(d.places.map(q => q[1]));
  d.x = p.x; d.y = p.y; d.fresh = false;
  if (key !== d.key) { d.key = key; d.ok = placesFit(d.places); }
  return true;
}
// Together, no further than the edge of the drawing. What is already past it may come back
function stayOn(its, by) {
  const { cols, rows } = state.grid, round = its.map(roundOfItem);
  for (const [k, far] of [[0, cols], [1, rows]]) by[k] = between(by[k], Math.min(0, Math.max(...round.map(b => -b[k]))), Math.max(0, Math.min(...round.map(b => far - b[k + 2]))));
}
// Arrow keys with Snap off: 5 cm a press, or half a metre with Shift
const NUDGE_FINE = 0.05, NUDGE_FAR = 0.5;
function nudgeExactly(on, dx, dy) {
  const cs = state.grid.cellSize, by = [dx, dy].map(v => Math.sign(v) * (Math.abs(v) > 1 ? NUDGE_FAR : NUDGE_FINE) / cs);
  stayOn(on, by);
  if (Math.hypot(...by) < 1e-6) return true;
  const places = on.map(i => { const [x, y] = middleOf(i); return [i, placeAtAngle(i, x + by[0] * cs, y + by[1] * cs, angleOf(i))]; });
  if (state.settings.strictDrops && !placesFit(places)) { toast('That doesn’t fit there, and View is set to only allow drops that fit'); return true; }
  nudgeUndo(on);
  places.forEach(([i, p]) => putPlace(i, p));
  ui.lastMoved = Date.now();
  refreshAll();
  return true;
}
// How far to move a thing at an angle so that a side of it lines up with a side of something near at the same angle, or null
function inLine(it, its, held, r) {
  const deg = ((angleOf(it) + (r - it.r) * 90) % 90 + 90) % 90, near = Math.min(1, 8 / ui.px), o = [0, 0];
  const flat = (i, more = 0) => { const b = squareBox(i), m = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], c = turnPoint(m, o, -deg), across = (Math.round((tiltOf(i) - deg) / 90) + more) % 2 !== 0, [w, h] = across ? [b[3] - b[1], b[2] - b[0]] : [b[2] - b[0], b[3] - b[1]];
    return [c[0] - w / 2, c[1] - h / 2, c[0] + w / 2, c[1] + h / 2]; };
  const a = flat(it, r - it.r), v = turnPoint(held, o, -deg), best = [null, null];
  for (const i of state.instances) {
    if (!i.placed || its.includes(i) || Math.abs((((angleOf(i) - deg) % 90) + 135) % 90 - 45) > 0.06) continue;
    const b = flat(i);
    if (Math.hypot(Math.max(0, b[0] - a[2] - v[0], a[0] + v[0] - b[2]), Math.max(0, b[1] - a[3] - v[1], a[1] + v[1] - b[3])) > 4 / state.grid.cellSize) continue;   // within 4 m
    for (const k of [0, 1]) for (const p of [a[k], a[k + 2]]) for (const q of [b[k], b[k + 2]]) { const by = q - p; if (Math.abs(by - v[k]) <= near && (best[k] === null || Math.abs(by - v[k]) < Math.abs(best[k] - v[k]))) best[k] = by; }
  }
  return best[0] === null && best[1] === null ? null : turnPoint([best[0] ?? v[0], best[1] ?? v[1]], o, deg);
}
// R while something is held
function turnHeld() {
  if (!ui.drag && ui.placing?.set) { const p = ui.placing; p.deg = (p.deg + 90) % 360; if (p.f) favTo(p, p.f, p.alt); return render(); }
  const d = ui.drag || ui.placing, t = typeOf(instById(d.id));
  d.r = (d.r + 1) % getRots(t).length;
  if (ui.drag) freeDrag(d, d.f, d.alt); else freePlacing(d, d.f, !d.lined);
  render();
}
// how the thing under the pointer would be, for what is drawn about a drag: { ro, off, x, y }
function dragShape(d) {
  const it = instById(d.id), p = d.places && d.places[0][1];
  if (p) return { ro: shapeOf(it, p), off: offSquares(it, typeOf(it), p), x: p.x, y: p.y };
  const { ro, off } = turnedShape(it, d.r);
  return { ro, off, x: d.x, y: d.y };
}
function commitPlaces(d) {
  if (Math.hypot(...d.by) < 1e-6 && d.r === instById(d.id).r && !d.lined) return render();
  if (state.settings.strictDrops && !d.ok) { render(); return toast('That doesn’t fit there, and View is set to only allow drops that fit'); }
  const amiss = openingAmiss(instById(d.id));
  pushUndo();
  d.places.forEach(([i, p]) => putPlace(i, p));
  if (selection.has(d.id)) baysGo(...d.by);
  ui.lastMoved = Date.now();
  refreshAll();
  sayOpenings([instById(d.id)], amiss);
}
// putting down something new, held by its middle. False when it goes by squares as ever
function freePlacing(p, f, alt) {
  if (p.set) return favTo(p, f, alt);
  p.f = f; p.lined = false;
  const inLine = typeById(p.typeId).placement === 'wall' && placeInLine(instById(p.id), f, alt);
  if (inLine) { Object.assign(p, { place: inLine, x: inLine.x, y: inLine.y, r: inLine.r, hasPos: true, cell: { x: Math.floor(f.x), y: Math.floor(f.y) }, ok: placesFit([[instById(p.id), inLine]]) }); return true; }
  const cell = state.grid.cellSize, beside = !freely(alt) && placeByLine({ ...instById(p.id), placed: true }, [f.x * cell, f.y * cell], p.r * 90, p.r !== 0);
  if (beside) { Object.assign(p, { place: beside, x: beside.x, y: beside.y, lined: true, hasPos: true, cell: { x: Math.floor(f.x), y: Math.floor(f.y) }, ok: placesFit([[instById(p.id), beside]]) }); return true; }
  if (!freely(alt) || typeById(p.typeId).placement === 'wall') { if (p.place) { p.place = null; p.hasPos = false; } return false; }
  const it = { ...instById(p.id), placed: true }, cs = state.grid.cellSize, { cols, rows } = state.grid;
  let at = placeAtAngle(it, f.x * cs, f.y * cs, p.r * 90);
  const [a, b, c, d] = roundAt(it, at), dx = between(0, -a, Math.max(-a, cols - c)), dy = between(0, -b, Math.max(-b, rows - d));
  if (dx || dy) at = placeAtAngle(it, (f.x + dx) * cs, (f.y + dy) * cs, p.r * 90);
  Object.assign(p, { place: at, x: at.x, y: at.y, hasPos: true, cell: { x: Math.floor(f.x), y: Math.floor(f.y) }, ok: placesFit([[instById(p.id), at]]) });
  return true;
}

function dropExact(p) {
  if (!p.ok && state.settings.strictDrops) return toast('It doesn’t fit there, and View is set to only allow drops that fit');
  if (carried && carried.id === p.id) { pushUndoEntry(carried.entry); carried = null; } else pushUndo();
  const it = instById(p.id);
  putPlace(it, p.place);
  ui.selected = it.id; selection = new Set([it.id]); ui.placing = null; cv.style.cursor = 'default'; lastPlaced = it.typeId;
  refreshAll();
  sayOpenings([it]);
}

/* ---------- the turn handle ---------- */
const canTurn = it => !!it && it.placed && typeOf(it).rotate !== false && typeOf(it).placement !== 'wall';
// Beside the thing, out from the middle of a side: the first of right, left, top and bottom that is in view with nothing under it
// Several have one between them (turnTogether in 22d-rows.js)
function turnHandle(...its) {
  const it = its[0];
  if (!its.every(canTurn)) return null;
  const px = ui.px, [a, b, c, d] = its.length > 1 ? roundAll(its) : squareBox(it), mid = [(a + c) / 2 * px, (b + d) / 2 * px], w = (c - a) / 2 * px + TURN_OUT, h = (d - b) / 2 * px + TURN_OUT, tilt = its.length > 1 ? 0 : tiltOf(it);
  const v = $('#canvasWrap').getBoundingClientRect(), g0 = cv.getBoundingClientRect(), all = [[w, 0], [-w, 0], [0, -h], [0, h]].map(q => turnPoint([mid[0] + q[0], mid[1] + q[1]], mid, tilt));
  const seen = ([x, y]) => x > 8 && y > 8 && x < cv.clientWidth - 8 && y < cv.clientHeight - 8 && x + g0.left > v.left + 8 && x + g0.left < v.right - 8 && y + g0.top > v.top + 8 && y + g0.top < v.bottom - 8;
  const spot = all.find(q => seen(q) && !bodyAt({ x: q[0] / px, y: q[1] / px })) || all.find(seen);
  return spot ? { turn: true, x: spot[0], y: spot[1], mid } : null;
}
function turnStart(e, ...its) {
  const it = its[0], [a, b, c, d] = roundAll(its), f = cellAtF(e), at = its.length > 1 ? [(a + c) / 2, (b + d) / 2] : middleOf(it).map(v => v / state.grid.cellSize), deg = angleOf(it);
  ui.turning = { id: it.id, at, from: deg, deg, grip: Math.atan2(f.y - at[1], f.x - at[0]) * 180 / Math.PI, ids: its.map(i => i.id), places: its.map(i => [i, { x: i.x, y: i.y, r: i.r, ...(i.m ? { m: i.m } : {}) }]), ok: true };
  ui.hoverId = null; cv.style.cursor = 'grabbing'; render();
}
function turnMove(e) {
  const z = ui.turning, it = instById(z.id), f = cellAtF(e), cs = state.grid.cellSize;
  let deg = z.from + Math.atan2(f.y - z.at[1], f.x - z.at[0]) * 180 / Math.PI - z.grip;
  if (freely(e.altKey)) deg = Math.round(deg * 2) / 2;
  else {
    // the same way as something within 5 m of it, or else every 15 degrees
    const off = a => ((a - deg) % 90 + 135) % 90 - 45, like = state.instances.filter(i => i.placed && !z.ids.includes(i.id) && tiltOf(i) && Math.hypot(...middleOf(i).map((v, k) => v - z.at[k] * cs)) < 5 + Math.max(...roundOfItem(i).slice(2).map((v, k) => v - roundOfItem(i)[k])) * cs)
      .map(i => off(angleOf(i))).concat(linesNear(z.at.map(v => v * cs), 5).map(l => off(lineAngle(l)))).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
    const step = Math.round(deg / TURN_STEP) * TURN_STEP - deg;
    deg += like !== undefined && Math.abs(like) <= TURN_NEAR ? like : step;
  }
  deg = cleanTilt(((deg % 360) + 360) % 360);
  if (deg === z.deg) return;
  z.deg = deg;
  z.places = turnedAbout(z.ids.map(instById), z.at, deg - z.from);
  z.ok = placesFit(z.places);
  render();
}
function turnEnd() {
  const z = ui.turning, it = instById(z.id);
  ui.turning = null; cv.style.cursor = 'default';
  if (!it || z.deg === z.from) return render();
  if (state.settings.strictDrops && !z.ok) { render(); return toast('It doesn’t fit there at that angle, and View is set to only allow drops that fit'); }
  const before = amissWith(new Set(z.ids));
  pushUndo();
  z.places.forEach(([i, p]) => putPlace(i, p));
  ui.lastMoved = Date.now();
  refreshAll();
  sayTurned(z.places.map(([i]) => i), before);
}
function turnCancel() { ui.turning = null; cv.style.cursor = 'default'; render(); }
// Every angle is said one way, on the drawing, on the bar and where it is typed: from 0 up to 360, clockwise. Never below 0
const turnSaid = (deg, to = 100) => (Math.round(((deg % 360) + 360) % 360 * to) / to) % 360;
const tiltWords = deg => `${turnSaid(deg, 2)}°`;   // at a glance, to the nearest half
const angleWords = deg => `${turnSaid(deg)}°`;

/* ---------- drawn over the floor ---------- */
function drawPlaces(gh) {
  const alpha = { label: false, alpha: 0.2, stroke: gh.ok ? '#15803d' : '#dc2626', lw: 2, dash: [5, 3] }, list = gh.places || [[{ ...instById(gh.id), placed: true }, gh.place]], lag = gh.held ? [gh.held[0] - gh.by[0], gh.held[1] - gh.by[1]] : [0, 0];
  const all = list.map(([i, p]) => { const t = typeOf(i); return { i, t, ro: shapeOf(i, p), off: offSquares(i, t, p), x: p.x, y: p.y }; });
  for (const { t, ro, off, x, y } of all) {
    drawRoom(t, ro, x, y, off);
    if (ro.danger.length) drawDanger(t, ro, x, y, off);
    drawZone(t, ro, x, y, gh.ok ? '#16a34a' : '#dc2626', off);
    drawShape(t, ro, x + off[0], y + off[1], alpha);
  }
  for (const { i, t, ro, off, x, y } of all) drawShape(t, ro, x + off[0] + lag[0], y + off[1] + lag[1], { ...drawnName(i, true), alpha: 0.85, lw: 2 });
}
// a knob on a short stem, as on a bay or building
function drawTurnHandle(h) {
  g.lineWidth = 2; g.strokeStyle = '#2e5eaa';
  if (h.mid) { const far = Math.hypot(h.mid[0] - h.x, h.mid[1] - h.y) || 1, k = (TURN_OUT - 6) / far; g.beginPath(); g.moveTo(h.x, h.y); g.lineTo(h.x + (h.mid[0] - h.x) * k, h.y + (h.mid[1] - h.y) * k); g.stroke(); }
  g.beginPath(); g.arc(h.x, h.y, 8, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.stroke();
  g.beginPath(); g.arc(h.x, h.y, 2.5, 0, Math.PI * 2); g.fillStyle = '#2e5eaa'; g.fill();
}
function drawTurning() {
  const z = ui.turning;
  if (!z) return;
  drawPlaces({ id: z.id, places: z.places, ok: z.ok });
  drawPivot(g, z.at[0] * PX, z.at[1] * PX);
}

/* ---------- the switch and the key ---------- */
function setSnap(on) { state.settings.snap = !!on; syncSnap(); autosave(); }
function syncSnap() {
  const on = state.settings.snap !== false, b = $('#btnSnapTo');
  $('#snap').checked = on;
  b.setAttribute('aria-pressed', on);
  b.title = on ? 'Snap is on: things line up with the grid and each other. Hold Alt while dragging to put one exactly where you like' : 'Snap is off: things go exactly where you let go, and arrow keys move them 5 cm';
}
function wireFree() {
  $('#btnSnapTo').onclick = () => { setSnap(state.settings.snap === false); toast(state.settings.snap === false ? 'Snap is off: things go exactly where you let go. Arrow keys move them 5 cm.' : 'Snap is on'); };
  // Alt takes effect at once, without waiting for the mouse to move, and does not open the browser's own menu
  let last = null;
  window.addEventListener('pointermove', e => { if (e.isTrusted) last = e; }, true);
  for (const kind of ['keydown', 'keyup']) window.addEventListener(kind, e => {
    if (e.key !== 'Alt' || !(ui.drag || ui.turning || ui.placing)) return;
    e.preventDefault();
    if (!e.repeat && last) last.target.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: last.clientX, clientY: last.clientY, pointerId: last.pointerId, pointerType: last.pointerType, altKey: kind === 'keydown' }));
  });
}
