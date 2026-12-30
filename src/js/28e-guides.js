/* ===================== GUIDE LINES =====================
   Room or bay > Guide line on the new screen. Set out from something: a line starts at a corner, side or middle of a thing (or anywhere), at an
   angle counted from that thing, and the next starts from its far end at an angle counted from the first. Things dragged near one turn to
   match it and slide along it; so they do at a wall that is at an angle. A guide is only a line to work from: nothing is blocked, measured
   or walked round because of one, it stays where it is when the thing it began at moves, and it is on the sheet only when asked for.
   state.guides is a list of { id, a, b, from }: a and b in metres, from the angle on the page that its own is counted from.
   Drawn, chosen and dragged by the wall tool (28d-wall-tool.js), with wt.guide on */
const guides = () => (state && state.guides) || [];
const guideById = id => guides().find(l => l.id === id);
const GUIDE_STEP = 0.1, GUIDE_CATCH = 14;
const guideInk = '#7c3aed';
const guidePicked = () => (ns.on && ui.mode === 'arrange' && !ui.preview && !ui.placing && ui.guide ? guideById(ui.guide) : null);
// its angle as said: from what it was drawn from, 0 up to 360 clockwise
const guideTurn = l => { const d = ((lineAngle(l) - (l.from || 0)) % 360 + 360) % 360; return Math.round((d > 359.94 ? 0 : d) * 10) / 10; };
const guidesSaved = () => (guides().length ? { guides: guides().map(l => ({ id: l.id, a: l.a.slice(), b: l.b.slice(), ...(l.from ? { from: l.from } : {}) })) } : {});
function readGuides(list) {
  const num = v => Number.isFinite(v) && Math.abs(v) < 1e5, point = p => Array.isArray(p) && p.length === 2 && p.every(num);
  return (Array.isArray(list) ? list : []).filter(l => l && point(l.a) && point(l.b) && lineLong(l) >= LINE_LEAST).slice(0, 500).map(l => ({ id: String(l.id || uid()), a: l.a.slice(), b: l.b.slice(), from: num(l.from) ? l.from : 0 }));
}

/* ---------- where a guide starts and ends ---------- */
// The points worth starting from near p: ends of guides and walls, then corners, middles of sides and middles of things. { at, from }
function guideStart(p, alt, not) {
  const cs = state.grid.cellSize, near = 12 / ui.px * cs, far = q => Math.hypot(q[0] - p[0], q[1] - p[1]), spots = [];
  if (freely(alt)) return { at: p.map(v => Math.round(v * 1000) / 1000), from: 0 };
  for (const l of guides()) if (l !== not) spots.push({ at: l.b, from: lineAngle(l), k: 0 }, { at: l.a, from: lineAngle(l), k: 0 });
  for (const l of wallLines()) spots.push({ at: l.a, from: lineAngle(l), k: 1 }, { at: l.b, from: lineAngle(l), k: 1 });
  for (const it of state.instances) if (it.placed && inBay(it)) {
    const P = outlineNow(it).map(c => c.map(v => v * cs)), from = angleOf(it) % 90, mid = [(P[0][0] + P[2][0]) / 2, (P[0][1] + P[2][1]) / 2];
    P.forEach((c, i) => { const d = P[(i + 1) % 4]; spots.push({ at: c, from, k: 1 }, { at: [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2], from, k: 2 }); });
    spots.push({ at: mid, from, k: 2 });
  }
  const best = spots.filter(q => far(q.at) <= near).sort((a, b) => far(a.at) + a.k * near / 8 - far(b.at) - b.k * near / 8)[0];
  return best ? { at: best.at.slice(), from: best.from, on: true } : { at: p.map(v => Math.round(v / cs) * cs), from: 0 };
}
// the far end: caught on a point as above, or every 15 degrees from where it is counted, in steps of 10 cm
function guideEnd(a, from, p, alt, not) {
  if (freely(alt)) return { at: p.map(v => Math.round(v * 1000) / 1000) };
  const q = guideStart(p, false, not);
  if (q.on && !sameEnd(q.at, a)) return { at: q.at, on: true };
  const deg = Math.round((Math.atan2(p[1] - a[1], p[0] - a[0]) * 180 / Math.PI - from) / TURN_STEP) * TURN_STEP + from, r = deg * Math.PI / 180;
  const n = Math.max(0, Math.round(((p[0] - a[0]) * Math.cos(r) + (p[1] - a[1]) * Math.sin(r)) / GUIDE_STEP) * GUIDE_STEP);
  return { at: [a[0] + n * Math.cos(r), a[1] + n * Math.sin(r)].map(v => Math.round(v * 1e6) / 1e6) };
}
function addGuide(a, b, from) {
  pushUndo();
  const l = { id: uid(), a: a.slice(), b: b.slice(), from: from || 0 };
  state.guides = [...guides(), l]; ui.guide = l.id;
  guidesChanged();
  return l;
}
function guidesChanged() { autosave(); updateSelTools(); render(); }
function guideAtPoint([x, y]) {
  if (!ui.showGuides) return null;
  const near = 5 / ui.px * state.grid.cellSize;
  return guides().map(l => { const { s, side, n } = alongLine(l, [x, y]); return { l, d: Math.hypot(Math.max(0, -s, s - n), side) }; }).filter(q => q.d <= near).sort((a, b) => a.d - b.d)[0]?.l || null;
}

const guideWords = l => `${fmtM(lineLong(l))} m, ${guideTurn(l)}°`;

/* ---------- the pointer, asked by the wall tool ---------- */
// drawing: where the next point goes, a press, and a line finished at b
const guideNext = e => { const p = onFloorOf(metresAt(e)); return wt.from ? guideEnd(wt.from, wt.ref, p, e.altKey) : guideStart(p, e.altKey); };
function guideDrawn(b) {
  if (Math.hypot(b[0] - wt.from[0], b[1] - wt.from[1]) < LINE_LEAST) return false;
  const l = addGuide(wt.from, b, wt.ref);
  Object.assign(wt, { from: l.b.slice(), ref: lineAngle(l) });
  return true;
}
function guideDown(e) {
  const q = guideNext(e);
  if (wt.from) guideDrawn(q.at); else { wt.from = q.at; wt.ref = q.from; ui.guide = null; }
  wt.down = [e.clientX, e.clientY]; wt.to = { at: q.at };
  updateSelTools(); render();
}
// changing the chosen one: dragged by an end, or whole. A press anywhere else lets it go. True when the press was for it
let guideDrag = null;
function guideHeld(e) {
  const l = guidePicked();
  if (!l) return false;
  const at = metresAt(e), near = 9 / ui.px * state.grid.cellSize, end = ['b', 'a'].find(k => Math.hypot(at[0] - l[k][0], at[1] - l[k][1]) <= near);
  if (!end && (guideAtPoint(at) !== l || instanceAt(cellAt(e)))) { ui.guide = null; updateSelTools(); render(); return false; }
  cv.setPointerCapture?.(e.pointerId); document.activeElement?.blur?.();
  guideDrag = { l, end, at, a: l.a.slice(), b: l.b.slice(), from: [e.clientX, e.clientY], moved: false };
  return true;
}
function guideMoved(e) {
  const d = guideDrag;
  if (!d) return false;
  if (!d.moved && Math.hypot(e.clientX - d.from[0], e.clientY - d.from[1]) < 4) return true;
  if (!d.moved) { d.moved = true; d.entry = undoEntry(); }
  const p = metresAt(e), { l } = d;
  if (d.end) { const q = guideEnd(d.end === 'a' ? d.b : d.a, l.from || 0, onFloorOf(p), e.altKey, l).at; if (Math.hypot(q[0] - l[d.end === 'a' ? 'b' : 'a'][0], q[1] - l[d.end === 'a' ? 'b' : 'a'][1]) >= LINE_LEAST) l[d.end] = q; }
  else { const by = [0, 1].map(k => { const v = p[k] - d.at[k]; return freely(e.altKey) ? v : Math.round(v / GUIDE_STEP) * GUIDE_STEP; }); for (const k of ['a', 'b']) l[k] = d[k].map((v, i) => Math.round((v + by[i]) * 1e6) / 1e6); }
  updateSelTools(); render();
  return true;
}
function guideLetGo() { const d = guideDrag; guideDrag = null; if (d && d.moved) { pushUndoEntry(d.entry); guidesChanged(); } return !!d; }
function guideBack() { const d = guideDrag; guideDrag = null; if (d) { d.l.a = d.a; d.l.b = d.b; updateSelTools(); render(); } return !!d; }

/* ---------- things that line up with one ---------- */
/* Held with its middle at `mid` (metres), would thing `it` line up with a guide, or with a wall at an angle? Then its place there: turned the
   least way that is square to the line, or with its back to a wall it needs, its side on the line and still free to slide along. Or null */
function placeByLine(it, mid, deg) {
  const t = typeOf(it), cs = state.grid.cellSize, near = GUIDE_CATCH / ui.px * cs;
  if (t.rotate === false || t.placement === 'wall') return null;
  const b = squareBox({ ...it, r: 0, m: undefined, placed: true }), w = (b[2] - b[0]) * cs, d = (b[3] - b[1]) * cs, wall = getRots(t)[0].wall || [];
  let best = null;
  const lines = [...(ui.showGuides ? guides().map(l => ({ l, thick: 0 })) : []), ...wallLines().filter(l => Math.abs(((lineAngle(l) % 90) + 135) % 90 - 45) > 0.05).map(l => ({ l, thick: l.t }))];
  for (const { l, thick } of lines) {
    const { s, side, n } = alongLine(l, mid), way = lineAngle(l), sgn = side < 0 ? -1 : 1;
    let turn = Math.round((deg - way) / 90) * 90 + way;
    if (thick && wall.length) {   // which side of it the wall goes, unturned: 0 right, 90 below, 180 left, 270 above
      const mx = wall.reduce((v, c) => v + c[0] + 0.5, 0) / wall.length * cs - (b[0] + b[2]) / 2 * cs, my = wall.reduce((v, c) => v + c[1] + 0.5, 0) / wall.length * cs - (b[1] + b[3]) / 2 * cs;
      const back = Math.abs(mx) / w > Math.abs(my) / d ? (mx > 0 ? 0 : 180) : my > 0 ? 90 : 270;
      turn = way - sgn * 90 - back;
    }
    const across = Math.round((turn - way) / 90) % 2 !== 0, deep = (across ? w : d) / 2, half = (across ? d : w) / 2, off = deep + thick / 2, away = Math.abs(Math.abs(side) - off);
    if (s < -half || s > n + half || away > Math.max(near, 0.25) || (best && best.away <= away)) continue;
    // along it: to its ends when near them, or by 5 cm
    let at = Math.round(s / 0.05) * 0.05;
    for (const e of [half, n - half]) if (Math.abs(s - e) <= near) at = e;
    const p = pointAlong(l, at), r = way * Math.PI / 180;
    best = { away, at: [p[0] - Math.sin(r) * sgn * off, p[1] + Math.cos(r) * sgn * off], turn };
  }
  if (!best) return null;
  const p = placeAtAngle(it, best.at[0], best.at[1], best.turn), R = roundAt(it, p);
  return R[0] < -1e-6 || R[1] < -1e-6 || R[2] > state.grid.cols + 1e-6 || R[3] > state.grid.rows + 1e-6 ? null : p;
}
// guides and walls within `far` metres of a point, for the turn handle
const linesNear = (p, far) => [...(ui.showGuides ? guides() : []), ...wallLines()].filter(l => { const { s, side, n } = alongLine(l, p); return Math.hypot(Math.max(0, -s, s - n), side) < far; });

/* ---------- typed, and the bar ---------- */
const GUIDE_ACTS = {
  async length() {
    const l = guidePicked(), m = metresTyped(await dialog({ title: 'Length of the guide line', msg: 'Length in metres, from where it starts:', input: true, value: fmtM(lineLong(l)), okText: 'Set length' }));
    if (m && guideById(l.id)) changeGuide(l, pointAlong(l, Math.max(LINE_LEAST, m)));
  },
  async angle() {
    const l = guidePicked(), v = await dialog({ title: 'Angle of the guide line', msg: `Degrees clockwise from ${l.from ? 'the line or thing it starts on' : 'straight across the page'}:`, input: true, value: String(guideTurn(l)), okText: 'Set angle' }), deg = parseFloat(String(v ?? '').replace(',', '.'));
    if (!Number.isFinite(deg) || !guideById(l.id)) return;
    const r = (deg + (l.from || 0)) * Math.PI / 180, n = lineLong(l);
    changeGuide(l, [l.a[0] + n * Math.cos(r), l.a[1] + n * Math.sin(r)]);
  },
  next() { const l = guidePicked(); startGuide(); Object.assign(wt, { from: l.b.slice(), ref: lineAngle(l), to: { at: l.b.slice() } }); updateSelTools(); render(); },
  delete() { const l = guidePicked(); pushUndo(); state.guides = guides().filter(o => o !== l); ui.guide = null; if (!state.guides.length) delete state.guides; guidesChanged(); toast('Guide line taken away'); },
  clear() { pushUndo(); delete state.guides; ui.guide = null; guidesChanged(); toast('All guide lines taken away. Undo brings them back'); },
  deselect() { ui.guide = null; if (wt.on) stopWall(); updateSelTools(); render(); },
};
function changeGuide(l, b) { pushUndo(); l.b = b.map(v => Math.round(v * 1e6) / 1e6); guidesChanged(); }
function startGuide() {
  startWall(); wt.guide = true; ui.guide = null;
  if (!ui.showGuides) { ui.showGuides = true; $('#optGuides').checked = true; $('#optGuides').dispatchEvent(new Event('change')); }
  updateSelTools();
}
function guideBar(el) {
  const l = guidePicked();
  if (!l) { if (!wt.on || !wt.guide) return false; el.innerHTML = '<span class="hint">Drag out a line, or click where it starts and ends. Start on a corner or side of something to count the angle from it. Esc stops.</span>'; return true; }
  const b = (a, i, words, tip) => `<button class="b" type="button" data-g="${a}" title="${tip}">${icon(i)}<span>${words}</span></button>`;
  el.innerHTML = '<span class="name">Guide line</span>' + b('length', 'ruler', `${fmtM(lineLong(l))} m long`, 'Type its length') + b('angle', 'rotate', `${guideTurn(l)}°`, `Type its angle, counted from ${l.from ? 'what it starts on' : 'straight across the page'}`) +
    (wt.on ? '' : b('next', 'plus', 'Next line', 'Draw another from its far end')) + b('delete', 'trash', 'Take away', 'Remove this guide line (Delete)') + (guides().length > 1 ? b('clear', 'erase', 'Clear all', 'Remove every guide line. Undo brings them back') : '') + b('deselect', 'x', wt.on ? 'Finish' : 'Deselect', wt.on ? 'Stop drawing (Esc)' : 'Select nothing (Esc)');
  return true;
}
// thin and dashed, plainly not a wall. `G` for the sheet as well as the screen
function drawGuides(G, px, picked, list = guides()) {
  const cs = state.grid.cellSize;
  G.save(); G.strokeStyle = guideInk; G.setLineDash([8, 5]);
  for (const l of list) {
    G.lineWidth = l === picked ? 2.5 : 1.5; G.beginPath(); G.moveTo(l.a[0] / cs * px, l.a[1] / cs * px); G.lineTo(l.b[0] / cs * px, l.b[1] / cs * px); G.stroke();
  }
  G.restore();
}
$('#selTools').addEventListener('click', e => { const a = e.target.closest('[data-g]')?.dataset.g; if (a && (guidePicked() || a === 'deselect')) GUIDE_ACTS[a](); });
$('#roomGuide').addEventListener('click', () => { if (ns.on) startGuide(); });
