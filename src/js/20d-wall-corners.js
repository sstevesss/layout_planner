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
// The shortest way round from one end of a wall back to the other, by walls that share ends: the corners in order. Null when it is open
function wallLoop(l) {
  const goal = spotKey(l.a), came = new Map([[spotKey(l.b), { p: l.b, w: l }]]), next = [l.b];
  while (next.length) {
    const p = next.shift();
    for (const { o, k } of meetingAt(p, l)) {
      const q = o[k === 'a' ? 'b' : 'a'], key = spotKey(q);
      if (came.has(key)) continue;
      came.set(key, { p: q, w: o, from: spotKey(p) });
      if (key === goal) {
        const pts = [], walls = [l];
        for (let at = key; at; at = came.get(at).from) { const c = came.get(at); pts.push(c.p.slice()); if (c.from) walls.push(c.w); }
        return pts.length > 2 ? { pts, walls } : null;
      }
      next.push(q);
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
// what a room's walls hold just now: { pts, strips, out }. `out`: past every one of them there is no floor, so they are the edge of it
function roomNow(l) {
  const loop = wallLoop(l);
  if (!loop) return null;
  const cs = state.grid.cellSize;
  const out = loop.walls.every(w => [0.2, 0.5, 0.8].filter(k => { const f = floorSides(w, lineLong(w) * k); return f[0] && f[1]; }).length === 0);
  return { pts: loop.pts.map(p => p.map(v => v / cs)), strips: loop.walls.map(w => lineStrip(w, -w.t / 2, lineLong(w) + w.t / 2, w.t, cs)), out };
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
  if (was && was.out) squaresRound(was, (x, y, k) => { if (floorUnder(k) !== 0 && floorUnder(k) !== 2 && roomHolds(was, x, y) && !roomHolds(is, x, y)) setUnder(k, 0); });
}
// a ring of walls just drawn on bare ground gets a floor. One drawn on floor has it already
function floorInside(l) {
  const r = roomNow(l);
  let bare = true;
  if (r) squaresRound(r, (x, y, k) => { if (inShape(r.pts, x + 0.5, y + 0.5) && floorUnder(k) !== 0) bare = false; });
  if (r && bare) roomFloor(null, r);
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
