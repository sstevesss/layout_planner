/* ===================== DRAWING AND CHANGING WALLS =====================
   Corners, angles, rooms and solid blocks are in 28h-wall-shape.js.
   Walls > Wall or Fence: drag from one end to the other, or click corner after corner. Ends catch on other walls and on the
   grid, or go anywhere with Alt held or Snap off. A wall is chosen with a click. Once chosen it can be dragged, by its middle or by an end,
   so that no wall is shifted by accident on the way to something else. Its doors and windows go with it, and so do walls joined to it. */
// box: 'room' or 'block' while one is dragged out. first, n: where this line of walls began, and how many it has. corner: the one chosen
const wt = { on: false, from: null, to: null, drag: null, down: null, box: null, first: null, n: 0, corner: null, fence: false, typed: '', way: null };
const wallThick = () => (wt.fence ? FENCE_THICK : ui.wallThick || LINE_THICK);
const WALL_SHORT = 0.3;
const wallPicked = () => (ui.mode === 'arrange' && !ui.preview && !ui.placing && ui.wall ? lineById(ui.wall) : null);
const metresAt = e => { const f = cellAtF(e), cs = state.grid.cellSize; return [f.x * cs, f.y * cs]; };
// where an end goes: onto the end of another wall, along one, or by whole squares from
// `from`, so that what was in line stays in line. `not`: walls that are being moved themselves
function wallPoint(p, alt, not = [], from = [0, 0]) {
  if (freely(alt)) return { at: p.map(v => Math.round(v * 1000) / 1000) };
  const cs = state.grid.cellSize, near = 12 / ui.px * cs, rest = wallLines().filter(l => !not.includes(l)), far = q => Math.hypot(q[0] - p[0], q[1] - p[1]);
  const end = rest.flatMap(l => [l.a, l.b]).filter(q => far(q) <= near).sort((q, r) => far(q) - far(r))[0];
  if (end) return { at: end.slice(), on: 'end' };
  for (const l of rest) { const { s, side, n } = alongLine(l, p); if (s > 0 && s < n && Math.abs(side) <= near) return { at: pointAlong(l, Math.round(s / cs * 2) / 2 * cs > 0 && Math.round(s / cs * 2) / 2 * cs < n ? Math.round(s / cs * 2) / 2 * cs : s), on: 'wall' }; }
  return { at: p.map((v, k) => Math.round((from[k] + Math.round((v - from[k]) / cs) * cs) * 1e6) / 1e6) };
}
const onFloorOf = p => { const g = state.grid; return [between(p[0], 0, g.cols * g.cellSize), between(p[1], 0, g.rows * g.cellSize)]; };
function wallAtPoint([x, y]) {
  const cs = state.grid.cellSize, near = Math.max(0, 5 / ui.px * cs);
  let best = null;
  for (const l of wallLines()) { const { s, side, n } = alongLine(l, [x, y]), d = Math.hypot(Math.max(0, -s, s - n), Math.max(0, Math.abs(side) - l.t / 2)); if (d <= near && (!best || d < best.d)) best = { l, d }; }
  return best && best.l;
}
// Its length as a tape would have it, between the faces of the walls it meets; `face`: along that one (wallSizes)
const wallLong = (l, face) => { const { faces, inner } = wallSizes(l); return faces[face ?? inner ?? (faces[0] <= faces[1] ? 0 : 1)]; };
const wallWords = l => `${fmtM(wallLong(l))} m`;

// the wall under the pointer, painted ones included. Those become lines first
function wallUnder(at) {
  const l = wallAtPoint(at), g = state.grid, x = Math.floor(at[0] / g.cellSize), y = Math.floor(at[1] / g.cellSize);
  if (l || x < 0 || y < 0 || x >= g.cols || y >= g.rows || floorUnder(y * g.cols + x) !== 2) return l;
  return paintedToLines() ? wallAtPoint(at) : null;
}

/* ---------- the tool ---------- */
function startWall(fence = false) {
  if (ui.preview) exitPreview();
  if (ui.placing) stopPlacing();
  setMode('arrange'); deselect();
  Object.assign(wt, { on: true, from: null, to: null, guide: false, ref: 0, box: null, first: null, n: 0, corner: null, fence, typed: '', path: false }); ui.guide = null;
  paintedToLines();   // so that a new wall can join one painted in an earlier version
  cv.style.cursor = 'crosshair'; updateSelTools(); drawStrip(); render();
}
function stopWall() {
  if (!wt.on) return;
  Object.assign(wt, { on: false, from: null, to: null, down: null, guide: false, ref: 0, box: null, first: null, n: 0, path: false });
  cv.style.cursor = 'default'; updateSelTools(); drawStrip(); render();
}
function addWallLine(a, b, t = wallThick()) {
  pushUndo();
  const g = state.grid, l = { id: uid(), a: a.slice(), b: b.slice(), t, ...(wt.fence ? { fence: true } : {}) };
  g.lines = [...wallLines(g), l]; layWalls();
  floorInside(l); layWalls();
  ui.wall = l.id;
  wallsChanged();
  return l;
}
function wallsChanged() { layWalls(); markBase(); refreshAll(); updateSelTools(); }
// a length typed while drawing: that far from the last corner, the way the pointer is
function typedPoint(p) {
  const m = metresTyped(wt.typed), n = wt.from && Math.hypot(p.at[0] - wt.from[0], p.at[1] - wt.from[1]);
  if (n > 1e-6) wt.way = [0, 1].map(k => (p.at[k] - wt.from[k]) / n);
  return m && wt.from && wt.way ? { at: onFloorOf(wt.from.map((v, k) => Math.round((v + wt.way[k] * m) * 1e6) / 1e6)) } : p;
}
function typedLength(e) {
  if (!wt.on || !wt.from || wt.box || wt.guide || e.ctrlKey || e.metaKey || e.altKey) return false;
  if (/^[0-9.,]$/.test(e.key)) wt.typed += e.key; else if (e.key === 'Backspace' && wt.typed) wt.typed = wt.typed.slice(0, -1);
  else if (e.key === 'Enter' && metresTyped(wt.typed) && wt.way) { wallCorner(typedPoint(wt.to || { at: wt.from }).at); wt.to = null; }
  else return false;
  if (wt.to && wt.from) wt.to = typedPoint(wt.to);
  render();
  return true;
}
// the next corner of a line of walls
function wallCorner(p) {
  if (drawnTo(p)) { wt.n++; wt.from = wt.n > 1 && sameEnd(p, wt.first) ? null : p; } else if (wt.n) wt.from = null;
  wt.typed = ''; wt.way = null;
  if (!wt.from) wt.to = wt.down = null;
  updateSelTools(); render();
}
function drawnTo(b) {
  if (Math.hypot(b[0] - wt.from[0], b[1] - wt.from[1]) < WALL_SHORT) return false;
  addWallLine(wt.from, b);
  return true;
}

/* ---------- changing one ---------- */
/* What a drag of wall l takes with it, as it was: `part` is 'a', 'b' or 'all'. Ends of other walls that meet it, and its doors */
// things on the floor that stand against wall l: a side along its face, no more than 10 cm off
function standingBy(l) {
  const cs = state.grid.cellSize;
  return state.instances.filter(i => i.placed && !i.pinned && typeOf(i).placement !== 'wall' && Math.abs((((angleOf(i) - lineAngle(l)) % 90) + 135) % 90 - 45) < 1).flatMap(it => {
    const { s, side, n } = alongLine(l, middleOf(it)), gap = Math.min(...outlineNow(it).map(p => Math.abs(alongLine(l, p.map(v => v * cs)).side))) - l.t / 2;
    return s > 0 && s < n && gap > -0.02 && gap <= 0.1 ? [{ it, o: l, s, side, back: n - s, turn: angleOf(it) - lineAngle(l) }] : [];
  });
}
// where such a thing would be now that its wall has moved
function stillBy(q) {
  const { o } = q, n = lineLong(o) || 1, p = pointAlong(o, between(q.fromB ? n - q.back : q.s, 0, n));
  return placeAtAngle(q.it, p[0] - (o.b[1] - o.a[1]) / n * q.side, p[1] + (o.b[0] - o.a[0]) / n * q.side, lineAngle(o) + q.turn);
}
// offered, not done: they may be meant to stay
function bringAlong(h) {
  const list = h.by.filter(q => { const p = stillBy(q), [x, y] = middleOf(q.it), [X, Y] = middleOf({ ...q.it, m: undefined, ...p, placed: true }); return Math.hypot(X - x, Y - y) > 0.02; });
  if (!list.length) return;
  const one = list.length === 1, was = state;
  toastAct(one ? `${nameOf(list[0].it)} stood against this wall and has stayed where it was.` : `${list.length} things stood against this wall and have stayed where they were.`, one ? 'Bring it along' : 'Bring them along', () => {
    if (state !== was) return;
    pushUndo();
    list.forEach(q => { if (state.instances.includes(q.it) && q.it.placed) putPlace(q.it, stillBy(q)); });
    refreshAll();
  });
}
// two walls one on top of the other for a good part of their length
function lyingOver(l, o) {
  const p = alongLine(l, o.a), q = alongLine(l, o.b), near = (l.t + o.t) / 2 - 1e-6;
  return Math.abs(p.side) < near && Math.abs(q.side) < near && Math.min(p.n, Math.max(p.s, q.s)) - Math.max(0, Math.min(p.s, q.s)) > Math.min(1, lineLong(o) / 2);
}
// alone: what is joined to it stays where it is, so it comes away from them
function wallGrip(l, part, alone) {
  const ends = [];
  for (const o of alone ? [] : wallLines()) if (o !== l) for (const k of ['a', 'b']) {
    if (['a', 'b'].some(e => (part === e || part === 'all') && sameEnd(l[e], o[k]))) ends.push({ o, k, was: o[k].slice() });
    else { const { s, side, n } = alongLine(l, o[k]); if (Math.abs(side) <= l.t / 2 + LINE_SAME && s > LINE_SAME && s < n - LINE_SAME) ends.push({ o, k, was: o[k].slice(), s: part === 'a' ? n - s : s }); }
  }
  // a whole wall moved takes those in one line with it along, and what is joined to them: a room built on to the side stays square
  const line = [];
  if (part === 'all') for (let list = ends.filter(e => e.s === undefined).map(e => ({ e, via: sameEnd(l.a, e.was) ? 'a' : 'b' })); list.length;) {
    const { e, via } = list.shift(), far = e.k === 'a' ? 'b' : 'a', has = (o, k) => ends.some(q => q.o === o && q.k === k);
    if (Math.abs(Math.sin((lineAngle(e.o) - lineAngle(l)) * Math.PI / 180)) > 0.02 || has(e.o, far)) continue;
    line.push(e.o); ends.push({ o: e.o, k: far, was: e.o[far].slice(), via });
    for (const { o, k } of meetingAt(e.o[far], e.o)) if (o !== l && !has(o, k)) { const q = { o, k, was: o[k].slice(), via }; ends.push(q); list.push({ e: q, via }); }
    for (const o of wallLines()) if (o !== l) for (const k of ['a', 'b']) if (!has(o, k) && passingAt(o[k], o).includes(e.o)) ends.push({ o, k, was: o[k].slice(), via });
  }
  const over = part === 'all' ? new Set(wallLines().filter(o => o !== l && lyingOver(l, o))) : null;
  // the doors of every wall that changes
  const all = [...new Set([l, ...ends.map(e => e.o)])];
  return { l, alone, over, line: line.map(o => ({ o, was: roomNow(o) })), part, a: l.a.slice(), b: l.b.slice(), t: l.t, ends, was: part === 'all' ? null : roomNow(l), bare: new Set(wallLines().filter(nowhereFloor)), room: [0.25, 0.5, 0.75].map(k => roomSide(l, lineLong(l) * k)), by: all.flatMap(o => standingBy(o).map(q => ({ ...q, fromB: o === l ? part === 'a' : ends.some(e => e.o === o && e.k === 'a') }))), doors: all.map(o => ({ o, list: doorsIn(o), fromB: o === l ? part === 'a' : ends.some(e => e.o === o && e.k === 'a') })) };
}
function wallGripTo(h, a, b) {
  const { l } = h, by = [a[0] - h.a[0], a[1] - h.a[1]];
  l.a = a; l.b = b;
  for (const e of h.ends) {
    if (e.via) { const [to, at] = e.via === 'a' ? [a, h.a] : [b, h.b]; e.o[e.k] = [0, 1].map(k => Math.round((e.was[k] + to[k] - at[k]) * 1e6) / 1e6); }
    else if (e.s !== undefined) e.o[e.k] = h.part === 'all' ? [e.was[0] + by[0], e.was[1] + by[1]] : pointAlong(l, h.part === 'a' ? lineLong(l) - e.s : e.s);
    else { const from = sameEnd(h.a, e.was) ? a : b; e.o[e.k] = from.slice(); }
  }
  h.doors.forEach(d => { if (lineLong(d.o) >= LINE_LEAST) doorsWith(d.o, d.list, d.fromB); });
  layWalls(); markBase();
}
// a whole wall joined to another at each end, moved `by`: its new ends, on the lines of those walls. Null when it is not
function wallSlid(h, by) {
  const n = Math.hypot(h.b[0] - h.a[0], h.b[1] - h.a[1]) || 1, u = [(h.b[0] - h.a[0]) / n, (h.b[1] - h.a[1]) / n], flat = Math.abs(u[0]) < 1e-6 || Math.abs(u[1]) < 1e-6, step = flat ? state.grid.cellSize : 0.1;
  const off = Math.round((by[1] * u[0] - by[0] * u[1]) / step) * step, from = [h.a[0] - u[1] * off, h.a[1] + u[0] * off];
  const ends = [h.a, h.b].map(p => {
    const e = h.ends.find(q => q.s === undefined && !q.via && sameEnd(q.was, p) && !h.line.some(w => w.o === q.o));
    if (!e) return null;
    const far = e.k === 'a' ? e.o.b : e.o.a, v = [far[0] - p[0], far[1] - p[1]], cross = u[0] * v[1] - u[1] * v[0];
    if (Math.abs(cross) < 0.1 * Math.hypot(...v)) return null;
    const k = ((from[0] - p[0]) * u[1] - (from[1] - p[1]) * u[0]) / (v[0] * u[1] - v[1] * u[0]);
    return k > 0.98 ? null : [p[0] + v[0] * k, p[1] + v[1] * k].map(q => Math.round(q * 1e6) / 1e6);
  });
  return ends.every(Boolean) ? ends : null;
}
// let go: the floor follows a wall that went outward
function wallGripDone(h) {
  // only when the same side of all of it was floor, and it was pulled in towards that side
  const { a, b, l } = h, n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, to = h.room[0], nx = -(b[1] - a[1]) / n, ny = (b[0] - a[0]) / n, went = [[a, l.a], [b, l.b]].map(([p, q]) => ((q[0] - p[0]) * nx + (q[1] - p[1]) * ny) * to), far = -to * (h.t / 2 + 0.01);
  const pulledIn = to && h.room.every(v => v === to) && Math.min(...went) > -1e-6 && Math.max(...went) > 1e-6;
  const out = [nx * far, ny * far, to, h.t / 2], strips = h.ends.filter(e => e.s === undefined).map(({ o, k, was }) => {
    const v = [was[0] - o[k][0], was[1] - o[k][1]], m = Math.hypot(...v), x = m ? [-v[1] / m * (o.t / 2 + 0.01), v[0] / m * (o.t / 2 + 0.01)] : [0, 0], e = m ? [v[0] / m * h.t, v[1] / m * h.t] : [0, 0];
    return [[o[k][0] + x[0], o[k][1] + x[1]], [was[0] + e[0] + x[0], was[1] + e[1] + x[1]], [was[0] + e[0] - x[0], was[1] + e[1] - x[1]], [o[k][0] - x[0], o[k][1] - x[1]]];
  });
  const is = h.was && roomNow(l);
  if (h.alone) layWalls();   // taken off the others: the floor stays as it was
  else if (is) { roomFloor(h.was, is); layWalls(); }
  else if (pulledIn) floorBehind([[a, b, l.a, l.b, out], ...strips.map(s => [a, b, l.a, l.b, out, s])]);
  else floorBehind([...(h.bare.has(l) ? [] : [[h.a, h.b, h.l.a, h.l.b]]), ...h.ends.filter(e => !h.bare.has(e.o)).map(({ o, k, was }) => { const far = k === 'a' ? o.b : o.a; return [was, far, o[k], far]; })]);
  for (const { o, was } of h.line) { const r = was && roomNow(o); if (r) { roomFloor(was, r); layWalls(); } }
  const hid = h.over && wallLines().find(o => o !== l && !h.over.has(o) && lyingOver(l, o)), now = state;
  if (hid) setTimeout(() => toastAct(`There is a ${hid.fence ? 'fence' : 'wall'} under this one now.`, 'Take it away', () => { if (state !== now || !lineById(hid.id)) return; pushUndo(); state.grid.lines = wallLines().filter(o => o !== hid); wallsChanged(); }), 0);
  bringAlong(h);
}
// a drag given up: a corner it had made goes too
function wallDragBack() {
  const d = wt.drag;
  wt.drag = null;
  if (!d.moved || !d.h) return;
  wallGripBack(d.h);
  if (d.split) { state.grid.lines = wallLines().filter(o => o !== d.split.more); d.h.l.b = d.split.b; layWalls(); markBase(); }
}
const wallGripBack = h => { h.l.t = h.t; wallGripTo(h, h.a, h.b); };
// a change typed in: one undo step, or nothing at all when it would not fit on the drawing
function changeWall(l, part, a, b) {
  const h = wallGrip(l, part), g = state.grid, inside = p => p[0] >= -1e-6 && p[1] >= -1e-6 && p[0] <= g.cols * g.cellSize + 1e-6 && p[1] <= g.rows * g.cellSize + 1e-6;
  const make = () => { const now = wallGrip(lineById(l.id), part); wallGripTo(now, a, b); wallGripDone(now); wallsChanged(); };
  if ([a, b].every(inside)) { pushUndo(); return make(); }
  // the drawing can grow to the right and down with everything where it is. To the left or up it would all have to shift, saved layouts too
  if ([a, b].some(p => p[0] < -1e-6 || p[1] < -1e-6)) return toast('That goes past the left or top edge of the drawing. Move the wall in from the edge first');
  const most = Math.max(MAX_SQUARES, g.cols, g.rows), was = state;
  const [cols, rows] = [g.cols, g.rows].map((n, k) => { const far = Math.ceil(Math.max(a[k], b[k]) / g.cellSize - 1e-6); return far > n ? Math.min(far + 4, most) : n; });
  if (![a, b].every(p => p[0] <= cols * g.cellSize + 1e-6 && p[1] <= rows * g.cellSize + 1e-6)) return toast('That is further than the drawing can go with squares of this size');
  toastAct('That goes past the edge of the drawing.', 'Make the drawing bigger', () => {
    if (state !== was || state.grid !== g || !lineById(l.id)) return;
    pushUndo(); resizeGrid(cols, rows); ui.wall = l.id; make();
  });
}
const metresTyped = v => { const n = parseFloat(String(v || '').replace(',', '.')); return n > 0 ? n : null; };
const WALL_ACTS = {
  async length(face) {
    const l = wallPicked(), { inner } = wallSizes(l), side = face ?? inner ?? undefined, was = wallLong(l, side), m0 = metresTyped(await dialog({ title: inner === null ? 'Length of the wall' : side === inner ? 'Length inside the walls' : 'Length outside the walls', msg: 'Length in metres, as a tape would have it. The end that is joined to another wall stays where it is:', input: true, value: fmtM(was), okText: 'Set length' }));
    if (!m0 || !lineById(l.id) || fmtM(m0) === fmtM(was)) return;
    if (m0 < LINE_LEAST) return toast('A wall is at least 0.1 m long');
    const joined = p => wallLines().some(o => o !== l && (sameEnd(o.a, p) || sameEnd(o.b, p))), first = joined(l.b) && !joined(l.a);
    const to = n => first ? [pointAlong(l0, lineLong(l0) - n), l0.b.slice()] : [l0.a.slice(), pointAlong(l0, n)], l0 = { a: l.a.slice(), b: l.b.slice() }, h = wallGrip(l, first ? 'a' : 'b');
    // a wall joined at a slant swings as this one grows, and the corner with it: try, measure, and put right what is left
    let m = m0 + lineLong(l) - was;
    for (let i = 0; i < 12; i++) { wallGripTo(h, ...to(m)); const off = m0 - wallLong(l, side); if (Math.abs(off) < 1e-5) break; m = Math.max(LINE_LEAST, m + off); }
    wallGripBack(h);
    changeWall(l, first ? 'a' : 'b', ...to(m));
  },
  async angle() {
    const l = wallPicked(), v = await dialog({ title: 'Angle of the wall', msg: 'Degrees clockwise from straight across the page:', input: true, value: String(wallDegrees(l)), okText: 'Set angle' }), deg = parseFloat(String(v ?? '').replace(',', '.'));
    if (!Number.isFinite(deg) || !lineById(l.id)) return;
    const flip = Math.abs(((lineAngle(l) - wallDegrees(l)) % 360 + 540) % 360 - 180) > 90 ? 180 : 0, n = lineLong(l), r = (deg + flip) * Math.PI / 180;
    changeWall(l, 'b', l.a.slice(), [l.a[0] + n * Math.cos(r), l.a[1] + n * Math.sin(r)].map(q => Math.round(q * 1e6) / 1e6));
  },
  async thick() {
    const l = wallPicked(), m = metresTyped(await dialog({ title: 'Thickness of the wall', msg: 'Thickness in metres:', input: true, value: fmtM(l.t), okText: 'Set thickness' }));
    if (!m || !lineById(l.id) || m === l.t) return;
    if (m < 0.05 || m > 5) return toast('A wall is from 0.05 to 5 m thick');
    pushUndo(); l.t = m; if (!l.fence) ui.wallThick = m; wallsChanged();
  },
  delete() {
    const l = wallPicked(), doors = doorsIn(l);
    pushUndo();
    state.grid.lines = wallLines().filter(o => o !== l); ui.wall = null;
    doors.forEach(d => { d.it.placed = false; });
    wallsChanged();
    const what = l.fence ? 'Fence' : 'Wall';
    toast(doors.length ? `${what} taken away. ${doors.length > 1 ? `The ${doors.length} ${l.fence ? 'gates' : 'doors and windows'} in it are` : `${nameOf(doors[0].it)} is`} under Put aside` : `${what} taken away`);
  },
  deselect() { ui.wall = null; updateSelTools(); render(); },
};
// a wall has no front, so its angle is from 0 up to 180
const wallDegrees = l => { const d = ((lineAngle(l) % 180) + 180) % 180; return Math.round((d > 179.99 ? 0 : d) * 10) / 10; };
function wallBar(el) {
  if (guideBar(el) || pathBar(el)) return true;
  if (wt.on && !wallPicked()) return void (el.innerHTML = `<span class="hint">${wt.box === 'room' ? 'Drag a box on the floor. Its edge becomes the walls. Esc stops.' : wt.box ? 'Drag a box the size of the block or pillar. Esc stops.' : `Click each corner, then the first to close it, or drag one ${wt.fence ? 'fence' : 'wall'}. Type a number for an exact length. Esc stops.`}</span>${noKeys() ? `<button class="b" type="button" data-w="deselect">${icon('x')}<span>Finish</span></button>` : ''}`);
  const l = wallPicked();
  if (!l) return false;
  const b = (a, i, words, tip) => `<button class="b" type="button" data-w="${a}" title="${tip}">${icon(i)}<span>${words}</span></button>`;
  el.innerHTML = `<span class="name">${l.fence ? 'Fence' : wallIsBlock(l) ? 'Block' : 'Wall'}</span>` + (wallIsBlock(l) ? b('copy', 'copy', 'Copy', 'Another the same, beside it') : '') + b('length', 'ruler', `${fmtM(wallLong(l))} m long`, 'Type its length, measured between the walls it joins') + b('thick', 'shape', `${fmtM(l.t)} m thick`, 'Type its thickness') +
    b('angle', 'rotate', `${wallDegrees(l)}°`, 'Type its angle on the page. To set it from another wall, click the angle between them') + (wallIsBlock(l) ? '' : cornerPicked() && joinedAt(cornerPicked()) ? b('uncorner', 'minus', 'Remove corner', 'Make one straight wall of the two that meet here (Delete, or right-click a corner)') + b('detach', 'detach', 'Detach', DETACH_TIP) : b('corner', 'plus', 'Add corner', 'Put a corner in the middle. Or right-click the wall where it goes')) + (wallIsBlock(l) ? '' : b('kind', l.fence ? 'wall' : 'fence', l.fence ? 'Make it a wall' : 'Make it a fence', l.fence ? 'Nobody sees through a wall' : 'A fence is seen through, not walked through')) + b('delete', 'trash', 'Take away', 'Remove this wall (Delete). Undo brings it back') + b('deselect', 'x', wt.on ? 'Finish' : 'Deselect', wt.on ? 'Stop drawing walls (Esc)' : 'Select nothing (Esc)');
  return true;
}

/* ---------- drawn over the floor ---------- */
function drawWallMarks(px) {
  const cs = state.grid.cellSize, at = p => p.map(v => v / cs * px), l = wallPicked();
  const dot = (p, r, full) => { g.beginPath(); g.arc(...at(p), r, 0, Math.PI * 2); g.fillStyle = full ? '#2563eb' : '#fff'; g.fill(); g.strokeStyle = '#2563eb'; g.lineWidth = 2; g.stroke(); };
  wallLabels = [];
  // side: which face it is about, 0 or 1. Left out, above the wall or right of it
  const says = (a, b, words, act, side) => {
    const [x, y] = at([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]), n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, off = 16 + (side === undefined || !l ? 0 : l.t / 2 / cs * px * 0.6);
    g.font = '600 12px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = g.measureText(words).width + 12; let X = x + (b[1] - a[1]) / n * (side === undefined ? off + w / 4 : off + w / 2 - 8) * (side === 1 ? -1 : 1), Y = y - (side === undefined ? Math.abs(b[0] - a[0]) : (b[0] - a[0])) / n * off * (side === 1 ? -1 : 1);
    // no room on that side of the drawing: over the other length, or under it
    const g0 = state.grid;
    if (side !== undefined && (X - w / 2 < 0 || X + w / 2 > g0.cols * px || Y < 10 || Y > g0.rows * px - 10)) { X = 2 * x - X; Y = 2 * y - Y + (Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? 24 * Math.sign(y - Y || 1) : -24 * Math.sign(b[1] - a[1])); }
    g.fillStyle = '#1e3a8a'; g.beginPath(); g.roundRect(X - w / 2, Y - 10, w, 20, 5); g.fill(); g.fillStyle = '#fff'; g.fillText(words, X, Y);
    if (act) wallLabels.push({ x: X - w / 2, y: Y - 10, w, h: 20, act });
  };
  g.save();
  if (l) {
    const P = lineOutline(l);
    g.strokeStyle = '#2563eb'; g.lineWidth = 2; g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x * px, y * px) : g.moveTo(x * px, y * px))); g.closePath(); g.stroke();
    const held = wt.drag && wt.drag.moved && wt.drag.h;
    // while a corner is moved, how long each wall it changes is
    if (held) held.ends.forEach(e => says(e.o.a, e.o.b, wallWords(e.o)));
    dot(l.a, 5.5); dot(l.b, 5.5);
    const { faces, inner } = wallSizes(l), far = Math.hypot(...[0, 1].map(k => (l.a[k] - l.b[k]) / cs * px));
    // round a room: how long it is inside, and outside
    if (inner !== null && far > 90) [0, 1].forEach(k => says(l.a, l.b, `${fmtM(faces[k])} m ${k === inner ? 'inside' : 'outside'}`, held || wt.on ? null : () => WALL_ACTS.length(k), k));
    else says(l.a, l.b, wallWords(l), held || wt.on ? null : () => WALL_ACTS.length());
    if (!wt.on) drawWallShape(px, l, !!held);
  }
  const line = guidePicked();
  if (line) { dot(line.a, 5.5); dot(line.b, 5.5); says(line.a, line.b, guideWords(line)); }
  if (wt.on && wt.to && wt.guide) {
    if (wt.from) {
      const t = { a: wt.from, b: wt.to.at, from: wt.ref };
      if (lineLong(t) > 1e-6) { drawGuides(g, px, t, [t]); says(t.a, t.b, guideWords(t)); }
      dot(wt.from, 4, true);
    }
    dot(wt.to.at, 5, !!wt.to.on);
  } else if (wt.on && wt.to) {
    if (wt.from && wt.box) drawBox(px, says);
    else if (wt.from) {
      const t = { a: wt.from, b: wt.to.at, t: wallThick() }, n = lineLong(t);
      if (n > 1e-6) { g.globalAlpha = 0.6; g.fillStyle = '#2563eb'; g.beginPath(); lineStrip(t, 0, n, t.t, cs).forEach(([x, y], i) => (i ? g.lineTo(x * px, y * px) : g.moveTo(x * px, y * px))); g.fill(); g.globalAlpha = 1; const angles = wallAngles(t); if (wt.typed) says(t.a, t.b, `${wt.typed} m, then Enter`); else says(t.a, t.b, angles.some(a => a.at === t.a) ? wallWords(t) : `${wallWords(t)}, ${wallDegrees(t)}°`); drawAngles(px, angles); }
      dot(wt.from, 4, true);
    }
    dot(wt.to.at, 5, !!wt.to.on);
  }
  g.restore();
}

/* ---------- the pointer ---------- */
function wireWalls() {
  const stop = e => { e.preventDefault(); e.stopImmediatePropagation(); };
  const free = () => !ns.hand && ui.mode === 'arrange' && !ui.preview && !ui.placing && !ui.picking && !ui.bgTool && !bay.on && !mv.id;
  window.addEventListener('pointerdown', e => {
    if (e.target !== cv || e.button !== 0) return;
    if (wt.on) {
      if (!free()) return stopWall();
      stop(e); cv.setPointerCapture?.(e.pointerId);
      if (wt.path) return pathDown(e);
      if (wt.guide) return guideDown(e);
      const p = typedPoint(wallPoint(onFloorOf(metresAt(e)), e.altKey, [], wt.from || [0, 0])).at;
      ui.wall = null;
      if (wt.box) { wt.from = p; wt.to = { at: p }; wt.down = [e.clientX, e.clientY]; updateSelTools(); return render(); }
      if (!wt.from) { wt.from = wt.first = p; wt.n = 0; }
      // back at the first corner, or the last one again: that is all of it
      else { wallCorner(p); if (!wt.from) return; }
      wt.down = [e.clientX, e.clientY]; wt.to = { at: p };
      updateSelTools(); return render();
    }
    if (!free()) return;
    if (guideHeld(e) || pathHeld(e)) return stop(e);
    const at = metresAt(e), f0 = cellAtF(e), label = labelAt(f0);
    wt.pick = null;
    if (label) { stop(e); return label.act(); }
    const plus = wallPicked() && plusAt(wallPicked());
    if (plus && Math.hypot(f0.x - plus[0], f0.y - plus[1]) * ui.px <= (e.pointerType === 'touch' ? 16 : 10)) {
      stop(e); cv.setPointerCapture?.(e.pointerId); document.activeElement?.blur?.();
      wt.drag = { plus: wallPicked(), at, from: [e.clientX, e.clientY], moved: false };
      return;
    }
    const corner = cornerNear(at, e.pointerType === 'touch');
    if (corner && corner.l.id !== ui.wall) { ui.wall = corner.l.id; updateSelTools(); }
    const l = wallPicked(), end = corner && corner.k;
    const over = instanceAt(cellAt(e)), hit = end ? l : !over && wallAtPoint(at);
    // one that is not chosen: a click chooses it, and a drag from here draws a box round things as anywhere
    if (hit !== l || !hit) { if (!over && !e.shiftKey) wt.pick = { at, from: [e.clientX, e.clientY] }; }
    if (!hit || hit !== l) { if (ui.wall) { ui.wall = null; updateSelTools(); render(); } return; }
    stop(e); cv.setPointerCapture?.(e.pointerId);
    document.activeElement?.blur?.();
    wt.drag = { h: wallGrip(l, end || 'all', e.ctrlKey || e.metaKey), at, from: [e.clientX, e.clientY], moved: false };
  }, true);
  window.addEventListener('pointermove', e => {
    if (wt.on && (e.target === cv || wt.down)) {
      if (!free()) return;
      e.stopImmediatePropagation();
      if (wt.path) return pathNext(e);
      wt.to = wt.guide ? guideNext(e) : typedPoint(wallPoint(onFloorOf(metresAt(e)), e.altKey, [], wt.from || [0, 0])); cv.style.cursor = 'crosshair';
      return render();
    }
    if (guideMoved(e) || pathMoved(e)) return e.stopImmediatePropagation();
    const d = wt.drag;
    if (!d) {
      if (!e.buttons && e.target === cv && free() && labelAt(cellAtF(e))) { e.stopImmediatePropagation(); cv.style.cursor = 'pointer'; return; }
      const l = !e.buttons && e.target === cv && free() && wallLines().length && !instanceAt(cellAt(e)) && wallAtPoint(metresAt(e));
      if (l) { e.stopImmediatePropagation(); const p = metresAt(e), near = 9 / ui.px * state.grid.cellSize, end = l.id === ui.wall && ['a', 'b'].some(k => Math.hypot(p[0] - l[k][0], p[1] - l[k][1]) <= near); cv.style.cursor = end ? 'crosshair' : l.id === ui.wall ? 'move' : 'pointer'; }
      return;
    }
    e.stopImmediatePropagation();
    if (!d.moved && Math.hypot(e.clientX - d.from[0], e.clientY - d.from[1]) < 4) return;
    if (!d.moved) {
      d.moved = true; d.entry = undoEntry();
      if (d.plus) {   // the + pulled: a new corner, held
        const l = d.plus, b = l.b.slice(), was = roomNow(l), more = splitWall(l, lineLong(l) / 2);
        if (!more) { wt.drag = null; return toast('There is no room for a corner there'); }
        d.h = wallGrip(l, 'b'); d.h.was = was; d.split = { more, b };
      }
      wt.corner = null;
    }
    const p = metresAt(e), h = d.h, not = [h.l, ...h.ends.map(x => x.o)];
    if (h.part === 'all') {
      // One joined to others at its ends goes in or out only: those walls get longer or shorter and keep their own way
      const by = [p[0] - d.at[0], p[1] - d.at[1]], g = state.grid, cs = g.cellSize, move = freely(e.altKey) ? by : by.map(v => Math.round(v / cs) * cs);
      const slid = !freely(e.altKey) && wallSlid(h, by);
      if (slid) { if (slid.every(q => q.every((v, k) => v >= 0 && v <= [g.cols, g.rows][k] * cs))) wallGripTo(h, ...slid); updateSelTools(); return render(); }
      [g.cols * cs, g.rows * cs].forEach((far, k) => { move[k] = between(move[k], -Math.min(h.a[k], h.b[k]), far - Math.max(h.a[k], h.b[k])); });
      wallGripTo(h, [h.a[0] + move[0], h.a[1] + move[1]], [h.b[0] + move[0], h.b[1] + move[1]]);
    } else {
      const to = wallPoint(onFloorOf(p), e.altKey, not, h[h.part]).at, other = h.part === 'a' ? h.b : h.a;
      if (Math.hypot(to[0] - other[0], to[1] - other[1]) >= WALL_SHORT) wallGripTo(h, h.part === 'a' ? to : h.a.slice(), h.part === 'b' ? to : h.b.slice());
    }
    updateSelTools(); render();
  }, true);
  window.addEventListener('pointerup', e => {
    if (wt.down) {
      e.stopImmediatePropagation();
      const far = Math.hypot(e.clientX - wt.down[0], e.clientY - wt.down[1]) >= 5;
      wt.down = null;
      if (far && wt.from && wt.guide) { guideDrawn(guideNext(e).at); wt.from = null; wt.to = null; }
      else if (wt.box) { const b = wallPoint(onFloorOf(metresAt(e)), e.altKey, [], wt.from).at, a = wt.from; wt.from = wt.to = null; if (far) wallBoxDone(a, b); }
      else if (far && wt.from) { const p = wallPoint(onFloorOf(metresAt(e)), e.altKey, [], wt.from).at; drawnTo(p); wt.from = null; }
      return render();
    }
    if (guideLetGo() || pathLetGo(e)) return e.stopImmediatePropagation();
    if (!wt.drag) return;
    e.stopImmediatePropagation();
    const d = wt.drag; wt.drag = null;
    if (d.moved) { pushUndoEntry(d.entry); wallGripDone(d.h); if (d.split) pickCorner(d.h.l, 'b'); wallsChanged(); }
    else if (d.plus) addCorner(d.plus);
    else { if (d.h.part !== 'all') pickCorner(d.h.l, d.h.part); else wt.corner = null; updateSelTools(); render(); }
  }, true);
  cv.addEventListener('click', e => {
    const p = wt.pick; wt.pick = null;
    if (!p || !free()) return;
    if (Math.hypot(e.clientX - p.from[0], e.clientY - p.from[1]) >= 4) {   // pulled at a wall that was not chosen
      const g = state.grid, x = Math.floor(p.at[0] / g.cellSize), y = Math.floor(p.at[1] / g.cellSize);
      if (!selection.size && x >= 0 && y >= 0 && x < g.cols && y < g.rows && g.cells[y * g.cols + x] === 2) toast('To move a wall, click it first, then drag it');
      return;
    }
    const line = guideAtPoint(p.at);
    if (line) { deselect(); ui.wall = null; ui.guide = line.id; updateSelTools(); return render(); }
    const l = wallUnder(p.at);
    if (l) { deselect(); ui.wall = l.id; wt.corner = null; updateSelTools(); return render(); }
    if (pathClicked(p.at)) return;
    const b = buildingAt(p.at.map(v => v / state.grid.cellSize));
    if (b) { deselect(); ui.building = b.id; updateSelTools(); return render(); }
    lumpClicked(p.at);
  });
  window.addEventListener('pointercancel', () => { if (wt.drag) { wallDragBack(); render(); } guideBack(); wt.down = null; }, true);
  window.addEventListener('keydown', e => {
    if (modalOpen() || dlgOpen() || $('.menu.open') || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (typedLength(e) || pathKey(e)) return stop(e);
    if (e.key === 'Escape') {
      if (guideBack()) return stop(e);
      if (wt.drag) { stop(e); wallDragBack(); return render(); }
      if (wt.on) { stop(e); if (wt.typed) { wt.typed = ''; return render(); } if (wt.from) { wt.from = null; return render(); } return stopWall(); }
      if (guidePicked()) { stop(e); return GUIDE_ACTS.deselect(); }
      if (cornerPicked()) { stop(e); wt.corner = null; updateSelTools(); return render(); }
      if (wallPicked()) { stop(e); return WALL_ACTS.deselect(); }
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && guidePicked() && !guideDrag) { stop(e); return GUIDE_ACTS.delete(); }
    if ((e.key === 'Delete' || e.key === 'Backspace') && wallPicked() && !wt.drag) { stop(e); if (cornerPicked() && meetingAt(cornerPicked().l[cornerPicked().k], cornerPicked().l).length) WALL_ACTS.uncorner(); else WALL_ACTS.delete(); }
  }, true);
  $('#strip').addEventListener('click', e => { if (e.target.closest('[data-tool3]')) stopWall(); }, true);
  $('#selTools').addEventListener('click', e => { const a = e.target.closest('[data-w]')?.dataset.w; if (!a) return; if (a === 'deselect' && wt.on) { ui.wall = null; return stopWall(); } if (wallPicked()) WALL_ACTS[a](); });
  document.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || modalOpen() || dlgOpen() || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || !wallPicked()) return;
    if (e.key.toLowerCase() === 'c') { stop(e); wt.copied = ui.wall; toast('Copied. Ctrl+V puts another beside it'); }
    else if (e.key.toLowerCase() === 'v' && lineById(wt.copied)) { stop(e); WALL_ACTS.copy(lineById(wt.copied)); wt.copied = ui.wall; }
  }, true);
  $('#roomLine').addEventListener('click', () => startWall());
  $('#roomFence').addEventListener('click', () => startWall(true));
}
wireWalls();
