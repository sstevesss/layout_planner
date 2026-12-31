/* ===================== WALLS AS A SHAPE WITH CORNERS =====================
   Walls (20c-wall-lines.js) that share an end are joined there, and one can also end part way along another: a T. This is what is needed to
   work on them as on the outline of a shape: which walls go round a room, a corner put in or taken out, the angle between two walls, and the
   floor that follows. No drawing and no pointer here (28h-wall-shape.js) */
const spotKey = p => Math.round(p[0] * 1000) + ',' + Math.round(p[1] * 1000);
const meetingAt = (p, not) => wallLines().flatMap(o => (o === not ? [] : ['a', 'b'].filter(k => sameEnd(o[k], p)).map(k => ({ o, k }))));
// walls whose middle this point is on: where a T is
const passingAt = (p, not) => wallLines().filter(o => { if (o === not || sameEnd(o.a, p) || sameEnd(o.b, p)) return false; const { s, side, n } = alongLine(o, p); return Math.abs(side) <= o.t / 2 + LINE_SAME && s > LINE_SAME && s < n - LINE_SAME; });
// every wall joined to this one, however far on
function joinedWalls(l) {
  const out = new Set([l]), next = [l];
  while (next.length) {
    const w = next.pop(), more = ['a', 'b'].flatMap(k => [...meetingAt(w[k], w).map(m => m.o), ...passingAt(w[k], w)]);
    for (const o of wallLines()) if (!out.has(o) && ['a', 'b'].some(k => passingAt(o[k], o).includes(w))) more.push(o);
    for (const o of more) if (!out.has(o)) { out.add(o); next.push(o); }
  }
  return [...out];
}
// The shortest way round from one end of a wall back to the other, along other walls: the corners in order, and the parts of walls between
// them. A wall that ends part way along another turns there, so a room built on to another is closed by a part of its wall. Null when open
function wallLoop(l) {
  // the places along each wall where one can turn: its ends, and where others end on it
  const stops = new Map(wallLines().filter(o => o !== l).map(o => [o, [{ s: 0, p: o.a }, { s: lineLong(o), p: o.b }]]));
  for (const w of wallLines()) for (const k of ['a', 'b']) for (const o of passingAt(w[k], w)) if (stops.has(o)) stops.get(o).push({ s: alongLine(o, w[k]).s, p: w[k] });
  const at = new Map();
  for (const [o, list] of stops) { list.sort((p, q) => p.s - q.s); list.forEach((e, i) => { const k = spotKey(e.p); if (!at.has(k)) at.set(k, []); at.get(k).push({ o, list, i }); }); }
  const goal = spotKey(l.a), came = new Map([[spotKey(l.b), { p: l.b }]]), next = [spotKey(l.b)];
  while (next.length) {
    const from = next.shift(), here = came.get(from).p;
    for (const { o, list, i } of at.get(from) || []) for (const e of [list[i - 1], list[i + 1]]) {
      const key = e && spotKey(e.p);
      if (!e || came.has(key)) continue;
      came.set(key, { p: e.p, from, part: { w: o, a: here.slice(), b: e.p.slice(), shared: list.length > 2 } });
      if (key === goal) {
        const pts = [], parts = [{ w: l, a: l.a.slice(), b: l.b.slice(), shared: false }];
        for (let k = key; k; k = came.get(k).from) { const c = came.get(k); pts.push(c.p.slice()); if (c.part) parts.push(c.part); }
        return pts.length > 2 ? { pts, parts } : null;
      }
      next.push(key);
    }
  }
  return null;
}
function inShape(P, x, y) {
  let inside = false;
  P.forEach((p, i) => { const q = P[(i + 1) % P.length]; if ((p[1] > y) !== (q[1] > y) && x < p[0] + (y - p[1]) / (q[1] - p[1]) * (q[0] - p[0])) inside = !inside; });
  return inside;
}

/* ---------- the floor goes with the walls round it ---------- */
// what a room's walls hold just now: { pts, strips, out }. `out`: past every one of them there is no floor, so they are the edge of it.
// A wall it has in common with another room does not count, but that must then stay where it is (`common`)
function roomNow(l) {
  const loop = wallLoop(l);
  if (!loop) return null;
  const cs = state.grid.cellSize, all = p => [0.2, 0.5, 0.8].every(k => { const s = alongLine(p.w, [p.a[0] + (p.b[0] - p.a[0]) * k, p.a[1] + (p.b[1] - p.a[1]) * k]).s, f = floorSides(p.w, s); return !(f[0] && f[1]); });
  return { pts: loop.pts.map(p => p.map(v => v / cs)), strips: loop.parts.map(p => lineStrip(p, -p.w.t / 2, lineLong(p) + p.w.t / 2, p.w.t, cs)), out: loop.parts.every(p => p.shared || all(p)),
    common: JSON.stringify(loop.parts.filter(p => p.shared).map(p => [p.w.id, p.w.a, p.w.b]).sort()) };
}
// a square is the room's when any of it shows inside the walls
const roomHolds = (r, x, y) => [[0.5, 0.5], [0.02, 0.02], [0.98, 0.02], [0.02, 0.98], [0.98, 0.98]].some(([dx, dy]) => inShape(r.pts, x + dx, y + dy)) || r.strips.some(P => inShape(P, x + 0.5, y + 0.5));
const setUnder = (k, v) => { const g = state.grid; if (g.under && k in g.under) g.under[k] = v; else g.cells[k] = v; };
function squaresRound(r, fn) {
  const g = state.grid, [x0, y0, x1, y1] = polyRound([...r.pts, ...r.strips.flat()]);
  for (let y = Math.max(0, Math.floor(y0)); y < Math.min(g.rows, y1); y++) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(g.cols, x1); x++) fn(x, y, y * g.cols + x);
}
// The walls round a room have changed: `was` and `is` from roomNow. What it gained becomes floor, and what is outside now is no longer floor
function roomFloor(was, is) {
  squaresRound(is, (x, y, k) => { if (floorUnder(k) === 0 && roomHolds(is, x, y)) setUnder(k, 1); });
  if (was && was.out && was.common === is.common) squaresRound(was, (x, y, k) => { if (floorUnder(k) !== 0 && floorUnder(k) !== 2 && roomHolds(was, x, y) && !roomHolds(is, x, y)) setUnder(k, 0); });
}
// a ring of walls just drawn on bare ground gets a floor. One drawn on floor has it already
function floorInside(l) {
  const r = roomNow(l);
  let bare = true;
  if (r) squaresRound(r, (x, y, k) => { if (inShape(r.pts, x + 0.5, y + 0.5) && state.grid.cells[k] !== 2 && floorUnder(k) !== 0) bare = false; });
  if (r && bare) roomFloor(null, r);
  else if (r) floorLeftOver(r);
}
// Drawn on floor that was there: a bit of it may be left outside, as past a corner that is cut off. Said, with one click to be rid of it
function floorLeftOver(r) {
  const g = state.grid, seen = new Uint8Array(g.cells.length), left = [], held = new Set();
  let inside = 0;
  squaresRound(r, (x, y, k) => { if (g.cells[k] !== 2 && inShape(r.pts, x + 0.5, y + 0.5)) { held.add(k); inside++; } });
  for (let k = 0; k < g.cells.length; k++) if (g.cells[k] && g.cells[k] !== 2 && !held.has(k)) left.push(k);
  if (!left.length || left.length > inside / 4 || state.instances.some(i => i.placed && cellsOf(i).some(([x, y]) => left.includes(y * g.cols + x)))) return;
  const was = state, edge = new Set(left.flatMap(k => [-1, 0, 1].flatMap(j => [-1, 0, 1].map(i => k + j * g.cols + i))));
  setTimeout(() => toastAct('There is floor left outside these walls.', 'Take it away', () => { if (state !== was) return; pushUndo(); for (const k of left) if (state.grid.cells[k] !== 2) state.grid.cells[k] = 0; for (const [k, v] of Object.entries(state.grid.under || {})) if (v === 1 && edge.has(+k) && !roomHolds(r, k % g.cols, Math.floor(k / g.cols))) state.grid.under[k] = 0; wallsChanged(); }), 0);
}

/* ---------- a corner more, a corner less ---------- */
// A corner put in s metres along a wall, beside a door and never in it. Gives the new wall, from there to the old end b, or null
function splitWall(l, s) {
  const n = lineLong(l), doors = doorsIn(l).map(d => ({ ...d, half: halfOpening(d.it) }));
  for (const d of doors) if (Math.abs(s - d.s) < d.half - 1e-6) s = s < d.s ? d.s - d.half : d.s + d.half;
  if (s < WALL_SHORT || n - s < WALL_SHORT || doors.some(d => Math.abs(s - d.s) < d.half - 1e-6)) return null;
  const p = pointAlong(l, s).map(v => Math.round(v * 1e6) / 1e6), more = { id: uid(), a: p.slice(), b: l.b.slice(), t: l.t, ...(l.fence ? { fence: true } : {}) };
  l.b = p;
  state.grid.lines = wallLines().flatMap(o => (o === l ? [l, more] : [o]));
  return more;
}
// Two walls that meet at end e of l become one straight wall, and what is in or against them goes along. A reason when it can't be
function straighten(l, e) {
  const at = l[e], met = meetingAt(at, l);
  if (met.length !== 1) return met.length ? 'More than two walls meet here. Take one of them away first' : 'This is the end of a wall';
  const { o, k } = met[0], A = l[e === 'a' ? 'b' : 'a'], B = o[k === 'a' ? 'b' : 'a'];
  if (Math.hypot(A[0] - B[0], A[1] - B[1]) < WALL_SHORT || meetingAt(A, l).some(m => m.o !== o && sameEnd(m.o[m.k === 'a' ? 'b' : 'a'], B))) return 'A room has at least three corners';
  const n1 = lineLong(l), n2 = lineLong(o), away = (w, end, s) => (w[end] === A || w[end] === B ? s : lineLong(w) - s);   // from the end that stays
  const far = [];   // how far each thing is from A, going round by the corner
  for (const [w, first] of [[l, true], [o, false]]) {
    const keep = first ? (e === 'a' ? 'b' : 'a') : (k === 'a' ? 'b' : 'a'), n = lineLong(w), from = s => (first ? (keep === 'a' ? s : n - s) : n1 + (keep === 'b' ? s : n - s));
    const same = first ? keep === 'a' : keep === 'b';   // does it run from A to B?
    for (const d of doorsIn(w)) far.push({ d, s: from(d.s), turn: d.turn + (same ? 0 : 180), half: halfOpening(d.it) });
    for (const q of wallLines()) if (q !== w) for (const end of ['a', 'b']) if (passingAt(q[end], q).includes(w)) far.push({ q, end, s: from(alongLine(w, q[end]).s) });
  }
  const line = { a: A.slice(), b: B.slice() }, n = lineLong(line), flip = e === 'a';   // l keeps its own direction
  l.a = flip ? B.slice() : A.slice(); l.b = flip ? A.slice() : B.slice(); if (n2 > n1) { l.t = o.t; if (o.fence) l.fence = true; else delete l.fence; }
  state.grid.lines = wallLines().filter(w => w !== o);
  for (const f of far) {
    const s = f.s * n / (n1 + n2);
    if (f.q) f.q[f.end] = pointAlong(line, s);
    else { const [x, y] = pointAlong(line, n > 2 * f.half ? between(s, f.half, n - f.half) : n / 2); putAtAngle(f.d.it, x, y, lineAngle(line) + f.turn, true); }
  }
  return '';
}

/* ---------- lengths ---------- */
/* How long each face of a wall is, as a tape would have it: { faces: [n, m], inner }. The first face is on the side (u1, -u0) of a wall going
   along u. inner: which of them is inside, 0 or 1, when it goes round a room and they differ; else null */
function wallSizes(l) {
  // a fence counts as a line: nobody measures to the face of its wire
  const thick = o => (o.fence ? 0 : o.t), n = lineLong(l), u = [(l.b[0] - l.a[0]) / n, (l.b[1] - l.a[1]) / n], faces = [n, n];
  for (const e of ['a', 'b']) {
    const d = e === 'a' ? u : [-u[0], -u[1]], met = meetingAt(l[e], l);
    if (!met.length) {   // against the middle of another wall: up to its face
      const o = passingAt(l[e], l)[0], turn = o && Math.abs(Math.sin((lineAngle(o) - lineAngle(l)) * Math.PI / 180));
      if (o && turn > 0.2) { faces[0] -= thick(o) / 2 / turn; faces[1] -= thick(o) / 2 / turn; }
      continue;
    }
    [[u[1], -u[0]], [-u[1], u[0]]].forEach((N, side) => {
      // the next wall round from this one, on this side
      const next = met.map(({ o, k }) => { const far = o[k === 'a' ? 'b' : 'a'], m = lineLong(o), v = [(far[0] - l[e][0]) / m, (far[1] - l[e][1]) / m]; return { o, phi: (Math.atan2(v[0] * N[0] + v[1] * N[1], v[0] * d[0] + v[1] * d[1]) + 2 * Math.PI) % (2 * Math.PI) }; }).sort((p, q) => p.phi - q.phi)[0];
      const sin = Math.sin(next.phi), most = 4 * Math.max(l.t, next.o.t);
      if (Math.abs(sin) > 0.05) faces[side] -= between((thick(next.o) / 2 + thick(l) / 2 * Math.cos(next.phi)) / sin, -most, most);
    });
  }
  const loop = Math.abs(faces[0] - faces[1]) > 0.005 && wallLoop(l), off = l.t / 2 + 0.05;
  const inner = loop ? (inShape(loop.pts, (l.a[0] + l.b[0]) / 2 + u[1] * off, (l.a[1] + l.b[1]) / 2 - u[0] * off) ? 0 : 1) : null;
  return { faces: faces.map(v => Math.max(0, v)), inner };
}

/* ---------- angles ---------- */
/* The angle between a wall and each it meets: at its ends, and where another ends part way along it. Each is { at, from, turn, deg, move, keep }:
   from, turn: where the arc starts and how far round it goes, in degrees. move: the wall that is turned to change it, about its end `keep` */
function wallAngles(l) {
  const way = (w, k) => lineAngle(w) + (k === 'a' ? 0 : 180), gap = (p, q) => ((q - p) % 360 + 540) % 360 - 180, out = [];
  for (const k of ['a', 'b']) {
    const mine = way(l, k), all = meetingAt(l[k], l).map(m => gap(mine, way(m.o, m.k)));
    // where many meet: only the nearest on each side
    const right = all.filter(v => v > 0).sort((p, q) => p - q)[0], left = all.filter(v => v <= 0).sort((p, q) => q - p)[0];
    for (const v of all.length === 1 ? all : [right, left]) if (v !== undefined && Math.abs(v) > 0.05) out.push({ at: l[k], from: mine, turn: v, deg: Math.abs(v), move: l, keep: k });
    for (const o of passingAt(l[k], l)) { const v = [0, 180].map(d => gap(mine, lineAngle(o) + d)).sort((p, q) => Math.abs(p) - Math.abs(q))[0]; out.push({ at: l[k], from: mine, turn: v, deg: Math.abs(v), move: l, keep: k }); }
  }
  for (const o of wallLines()) if (o !== l) for (const k of ['a', 'b']) if (passingAt(o[k], o).includes(l)) {
    const mine = way(o, k), v = [0, 180].map(d => gap(mine, lineAngle(l) + d)).sort((p, q) => Math.abs(p) - Math.abs(q))[0];
    out.push({ at: o[k], from: mine, turn: v, deg: Math.abs(v), move: o, keep: k });
  }
  return out;
}

/* ---------- what is painted ---------- */
// Painted walls that lie side by side are a lump, not walls: only the longest of each lot can be one. The rest stays painted
function noLumps(plan) {
  const beside = (p, q) => p.flat === q.flat && Math.abs(p.at - q.at) <= (p.t + q.t) / 2 + WALL_NEAR && (([a, b], [c, d]) => Math.min(b, d) - Math.max(a, c) > WALL_NEAR)(wallSpan(plan, p), wallSpan(plan, q));
  const left = new Set(plan.walls), gone = new Set();
  while (left.size) {
    const lot = [[...left][0]];
    left.delete(lot[0]);
    for (let i = 0; i < lot.length; i++) for (const w of [...left]) if (beside(lot[i], w)) { left.delete(w); lot.push(w); }
    const long = w => { const [a, b] = wallSpan(plan, w); return b - a; };
    lot.sort((p, q) => long(q) - long(p)).slice(1).forEach(w => gone.add(w));
  }
  if (!gone.size) return plan;
  // one that ended at a wall that is no longer one ends where it did
  const walls = plan.walls.filter(w => !gone.has(w)).map(w => ({ ...w, ends: w.ends.map((e, k) => (e.wall !== undefined && [...gone].some(o => o.id === e.wall) ? { at: wallSpan(plan, w)[k] } : e)) }));
  return { walls, blocks: [] };
}
// the lump of painted wall at a square that no line goes over, as squares. Empty when there is none
function lumpAt(x, y) {
  const g = state.grid, k0 = y * g.cols + x, is = k => g.cells[k] === 2 && !(g.under && k in g.under);
  if (!is(k0)) return [];
  const seen = new Set([k0]), out = [k0];
  for (let i = 0; i < out.length; i++) { const X = out[i] % g.cols, Y = (out[i] - X) / g.cols; for (const [a, b] of [[X + 1, Y], [X - 1, Y], [X, Y + 1], [X, Y - 1]]) { const k = b * g.cols + a; if (a >= 0 && b >= 0 && a < g.cols && b < g.rows && !seen.has(k) && is(k)) { seen.add(k); out.push(k); } } }
  return out;
}
// taken away: each square becomes what the nearest one beside the lump is, floor or outside
function clearLump(list) {
  const g = state.grid, left = new Set(list);
  while (left.size) {
    const now = [];
    for (const k of left) { const x = k % g.cols, y = (k - x) / g.cols, by = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < g.cols && b < g.rows).map(([a, b]) => b * g.cols + a).filter(q => !left.has(q) && g.cells[q] !== 2); if (by.length) now.push([k, by.some(q => g.cells[q] !== 0) ? 1 : 0]); }
    if (!now.length) { left.forEach(k => (g.cells[k] = 1)); break; }   // walls all round it
    now.forEach(([k, v]) => { g.cells[k] = v; left.delete(k); });
  }
}
