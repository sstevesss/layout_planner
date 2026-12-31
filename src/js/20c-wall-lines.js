/* ===================== WALLS AS LINES, AT ANY ANGLE =====================
   state.grid.lines is a list of { id, a: [x, y], b: [x, y], t }: a wall along the line from a to b, t thick, all in metres. The squares it
   touches are walls in grid.cells too, so whatever goes by squares knows of it, and grid.under keeps what each of those was before,
   { square: value }. After any change to the lines, or painting, layWalls() puts the squares right. What must be exact (does a thing stand
   in it, how wide is the gap) goes by the outline: wallAreas() here, for checkLayout and finer().
   Walls painted square by square are still painted squares, and both can be on one floor */
// fence: true on one that is seen through. Nobody and nothing gets through it, as with a wall, so all else goes for both
const LINE_THICK = 0.2, FENCE_THICK = 0.1, LINE_LEAST = 0.1, LINE_SAME = 1e-3;
const wallLines = (g = state.grid) => g.lines || [];
// not square to the page
const lineCrooked = l => Math.abs(((lineAngle(l) % 90) + 135) % 90 - 45) > 0.05;
const lineById = id => wallLines().find(l => l.id === id);
const lineLong = l => Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
const lineAngle = l => Math.atan2(l.b[1] - l.a[1], l.b[0] - l.a[0]) * 180 / Math.PI;
const sameEnd = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < LINE_SAME;
// how far along line l the point is from a, and how far to the side, in metres
function alongLine(l, [x, y]) {
  const n = lineLong(l) || 1, ux = (l.b[0] - l.a[0]) / n, uy = (l.b[1] - l.a[1]) / n, dx = x - l.a[0], dy = y - l.a[1];
  return { s: dx * ux + dy * uy, side: dy * ux - dx * uy, n };
}
const pointAlong = (l, s) => { const n = lineLong(l) || 1; return [l.a[0] + (l.b[0] - l.a[0]) * s / n, l.a[1] + (l.b[1] - l.a[1]) * s / n]; };
// a strip of the line, from s0 to s1 metres along it and w wide, as an outline in squares
function lineStrip(l, s0, s1, w, cs) {
  const n = lineLong(l) || 1, nx = -(l.b[1] - l.a[1]) / n * w / 2, ny = (l.b[0] - l.a[0]) / n * w / 2, p = pointAlong(l, s0), q = pointAlong(l, s1);
  return [[p[0] - nx, p[1] - ny], [q[0] - nx, q[1] - ny], [q[0] + nx, q[1] + ny], [p[0] + nx, p[1] + ny]].map(c => c.map(v => v / cs));
}
// Its outline. Two walls that share an end are cut to meet in one clean corner. Where more do, or at a very sharp corner, the end goes on
// by half its thickness, so that nothing is left open
function lineOutline(l, g = state.grid) {
  const cs = g.cellSize, n = lineLong(l), u = [(l.b[0] - l.a[0]) / n, (l.b[1] - l.a[1]) / n], more = { a: 0, b: 0 }, cut = {};
  for (const e of ['a', 'b']) {
    const met = wallLines(g).filter(o => o !== l && (sameEnd(o.a, l[e]) || sameEnd(o.b, l[e])));
    if (!met.length) continue;
    more[e] = l.t / 2;
    const o = met[0], far = sameEnd(o.a, l[e]) ? o.b : o.a, m = lineLong(o), d = e === 'a' ? u : [-u[0], -u[1]], v = [(far[0] - l[e][0]) / m, (far[1] - l[e][1]) / m];   // both away from the corner
    const cross = d[0] * v[1] - d[1] * v[0], dot = d[0] * v[0] + d[1] * v[1];
    if (met.length > 1 || Math.abs(cross) < 0.05 && dot > 0 || dot > 0.8) continue;
    if (Math.abs(cross) < 0.05) { more[e] = 0; continue; }   // straight on
    // the two sides of each, meeting: how far along this one the inner and the outer corner are
    cut[e] = side => (o.t / 2 + l.t / 2 * dot) / cross * side;
  }
  const P = lineStrip(l, -more.a, n + more.b, l.t, cs);   // the first two on one side, the last two on the other
  if (cut.a) for (const [i, side] of [[0, -1], [3, 1]]) { const s = cut.a(side); P[i] = [l.a[0] + u[0] * s - side * u[1] * l.t / 2, l.a[1] + u[1] * s + side * u[0] * l.t / 2].map(w => w / cs); }
  if (cut.b) for (const [i, side] of [[1, 1], [2, -1]]) { const s = cut.b(side); P[i] = [l.b[0] - u[0] * s + side * u[1] * l.t / 2, l.b[1] - u[1] * s - side * u[0] * l.t / 2].map(w => w / cs); }
  return P;
}
// the squares of an outline that are on the drawing
// cellSize is passed on: while a project is being opened there is no `state` yet
function outlineSquares(P, { cols, rows, cellSize }) { return squaresUnderPolys([P], 1e-3 / cellSize).filter(([x, y]) => x >= 0 && y >= 0 && x < cols && y < rows).map(([x, y]) => y * cols + x); }
function layWalls(g = state.grid) {
  const under = g.under || {};
  if (!wallLines(g).length && !g.under && !g.paths) return;
  for (const k in under) if (g.cells[k] === 2) g.cells[k] = under[k];   // otherwise it has been painted since, and that is what is under it now
  g.under = {};
  pathAreasKept = null; relayPaths(g);   // the walkways, which lie under the walls (20e-paths.js)
  for (const l of wallLines(g)) for (const k of outlineSquares(lineOutline(l, g), g)) { if (!(k in g.under)) g.under[k] = g.cells[k]; g.cells[k] = 2; }
  if (!wallLines(g).length) { delete g.lines; delete g.under; }
  wallAreasKept = null;
}
// what a square is apart from the wall lines and walkways over it
const floorUnder = k => { const u = state.grid.under; return pathlessFloor(k, u && k in u ? u[k] : state.grid.cells[k]); };
/* The squares that are wall only because a line goes over them: Map of square to { polys, X, Y }, as takenUp's parts are, for meetIn */
let wallAreasKept = null;
function wallAreas() {
  const g = state.grid;
  if (!wallLines(g).length) return null;
  if (wallAreasKept && wallAreasKept.g === g && wallAreasKept.ver === ui.baseVer) return wallAreasKept.map;
  const map = new Map(), solid = new Set(solidAreas().flatMap(areaSquares).map(([x, y]) => y * g.cols + x));
  for (const l of wallLines(g)) {
    const P = lineOutline(l, g);
    for (const k of outlineSquares(P, g)) if (g.under[k] !== 2 && !solid.has(k)) { if (!map.has(k)) map.set(k, { polys: [], X: 0, Y: 0 }); map.get(k).polys.push(P); }
  }
  wallAreasKept = { g, ver: ui.baseVer, map };
  return map;
}

/* ---------- saved ---------- */
const linesSaved = (g = state.grid) => (wallLines(g).length ? { lines: g.lines.map(l => ({ id: l.id, a: l.a.slice(), b: l.b.slice(), t: l.t, ...(l.fence ? { fence: true } : {}) })), under: { ...g.under } } : {});
function readLines(g, from) {
  const num = v => Number.isFinite(v) && Math.abs(v) < 1e5, point = p => Array.isArray(p) && p.length === 2 && p.every(num);
  const lines = (Array.isArray(from?.lines) ? from.lines : []).filter(l => l && point(l.a) && point(l.b) && num(l.t) && l.t > 0 && lineLong(l) >= LINE_LEAST).slice(0, 2000)
    .map(l => ({ id: String(l.id || uid()), a: l.a.slice(), b: l.b.slice(), t: Math.min(5, l.t), ...(l.fence ? { fence: true } : {}) }));
  if (!lines.length) return;
  g.lines = lines; g.under = {};
  for (const [k, v] of Object.entries(from.under || {})) if (+k >= 0 && +k < g.cells.length && v >= 0 && v <= 4) g.under[+k] = +v;
  layWalls(g);
}

/* ---------- doors and windows in them ---------- */
const inWallKind = it => typeOf(it).placement === 'wall';
// how much of the wall it takes up: half its length, along the wall
const halfOpening = it => { const [a, b, c, d] = squareBox(it); return (it.r % 2 ? d - b : c - a) / 2 * state.grid.cellSize; };
// The wall line a door or window stands in, { l, s }: s is how far along it its middle is. Null when it is in none, or sticks out of the end
function lineOf(it, p = it) {
  if (!wallLines().length || !inWallKind(it)) return null;
  const at = p === it ? it : { ...it, x: p.x, y: p.y, r: p.r, m: p.m, placed: true }, mid = middleOf(at), deg = angleOf(at), half = halfOpening(at);
  for (const l of wallLines()) {
    const { s, side, n } = alongLine(l, mid), turn = Math.abs((((deg - lineAngle(l)) % 180) + 270) % 180 - 90);
    if (Math.abs(side) <= Math.max(l.t / 2, 0.05) + 1e-6 && turn < 1 && s - half > -0.01 && s + half < n + 0.01) return { l, s, half };
  }
  return null;
}
// What goes with a wall when it moves: each door in it, how far it is from the end that stays, and the way it faces
const doorsIn = l => state.instances.filter(i => i.placed && lineOf(i)?.l === l).map(i => { const { s } = lineOf(i); return { it: i, s, back: lineLong(l) - s, turn: angleOf(i) - lineAngle(l) }; });
const doorsWith = (l, doors, fromB = false) => doors.forEach(d => { const [x, y] = pointAlong(l, fromB ? lineLong(l) - d.back : d.s); putAtAngle(d.it, x, y, lineAngle(l) + d.turn, true); });
// is there floor on each side of a wall, s metres along it: the side alongLine counts up on, then the other
function floorSides(l, s) {
  const { cols, rows, cellSize: cs } = state.grid, p = pointAlong(l, between(s, 0, lineLong(l))), n = lineLong(l) || 1, nx = -(l.b[1] - l.a[1]) / n, ny = (l.b[0] - l.a[0]) / n;
  const floor = k => { const far = (l.t / 2 + Math.max(cs, 0.3)) * k, x = Math.floor((p[0] + nx * far) / cs), y = Math.floor((p[1] + ny * far) / cs); return x >= 0 && y >= 0 && x < cols && y < rows && floorUnder(y * cols + x) !== 0; };
  return [floor(1), floor(-1)];
}
// which side of a wall is floor when only one is: 1 or -1 as in alongLine, else 0
const roomSide = (l, s) => { const [p, q] = floorSides(l, s); return p - q; };
// a wall out on its own, with no floor beside it anywhere
const nowhereFloor = l => [0.05, 0.25, 0.5, 0.75, 0.95].every(k => { const [p, q] = floorSides(l, lineLong(l) * k); return !p && !q; });
// Where a door or window held at f (squares) would go in the nearest wall line, as a place, or null when none is near
function placeInLine(it, f, alt) {
  const cs = state.grid.cellSize, near = Math.max(0.6, 24 / ui.px * cs), at = [f.x * cs, f.y * cs];
  // where a fence meets a wall, a gate goes to the fence and a door to the wall unless it is clearly held to the other
  let best = null;
  const gate = isGate(typeOf(it));
  for (const l of wallLines()) {
    const { s, side, n } = alongLine(l, at), away = Math.hypot(Math.max(0, -s, s - n), Math.max(0, Math.abs(side) - l.t / 2));
    const far = away + (gate === !!l.fence ? 0 : 0.3);
    if (away <= near && (!best || far < best.far)) best = { l, s, side, n, far };
  }
  if (!best) return null;
  const { l, side, n } = best, flat = { ...it, r: 0, m: undefined, placed: true }, half = halfOpening(flat);
  let s = best.s;
  if (!alt && state.settings.snap !== false) { const step = Math.min(cs, 0.25); s = Math.round((s - half) / step) * step + half; }
  s = n < 2 * half ? n / 2 : between(s, half, n - half);
  const [x, y] = pointAlong(l, s);
  // used from the side that is floor, or from the side the pointer is on when both are
  const from = roomSide(l, s) || (side < 0 ? -1 : 1);
  const back = getRots(typeOf(it))[0].access.some(c => c[1] < 0) ? 1 : 0, deg = lineAngle(l) + (from < 0) * 180 + back * 180;
  const c = putAtAngle({ ...it, m: undefined }, x, y, deg, true);
  return { x: c.x, y: c.y, r: c.r, ...(c.m ? { m: c.m } : {}) };
}

/* ---------- drawing ---------- */
// a thin line with a post at each end and about every 2.5 m, open where one of `items` is a gate in it. Not part of the floor's
// own picture, as gates move
function drawFences(px, items = [], colour = '#4b5563') {
  const cs = state.grid.cellSize;
  for (const l of wallLines()) if (l.fence) {
    const n = lineLong(l), posts = Math.max(1, Math.round(n / 2.5)), r = Math.max(2.5, Math.min(5, l.t / cs * px * 0.9)), at = s => pointAlong(l, s).map(v => v / cs * px);
    g.strokeStyle = g.fillStyle = colour; g.lineWidth = Math.max(1.5, l.t / cs * px * 0.45);
    const gaps = gateGaps(items, l), open = s => gaps.some(([p, q]) => s > p - 0.05 && s < q + 0.05);
    let from = 0;
    g.beginPath();
    for (const [p, q] of [...gaps, [n, n]]) { if (p > from) { g.moveTo(...at(from)); g.lineTo(...at(p)); } from = Math.max(from, q); }
    g.stroke();
    g.beginPath(); for (let i = 0; i <= posts; i++) if (!open(n * i / posts)) { const [x, y] = at(n * i / posts); g.rect(x - r, y - r, 2 * r, 2 * r); } g.fill();
  }
}
// how one looks in a key
function fenceMark(G, x, y, w) { G.fillStyle = '#4b5563'; G.fillRect(x, y - 1, w, 2); for (const at of [0, w / 2, w]) G.fillRect(x + at - 2.5, y - 2.5, 5, 5); }
function drawWallLines(px, colour = '#4b5563') {
  if (!wallLines().length) return;
  g.fillStyle = colour; g.beginPath();
  for (const l of wallLines()) if (!l.fence) { lineOutline(l).forEach(([x, y], i) => (i ? g.lineTo(x * px, y * px) : g.moveTo(x * px, y * px))); g.closePath(); }
  g.fill('nonzero');
}
// is a thing that needs a wall behind it standing along a wall line?
function againstLine(it, p) {
  if (!wallLines().length) return false;
  const ro = shapeOf(it, p), deg = p.r * 90 + (p.m && p.m.a || 0), t = typeOf(it), off = offSquares(it, t, p), sh = trueShape(t, ro.base || ro);
  const back = ro.polys ? ro.polys.wall.map(P => shiftPoly(P, p.x, p.y)) : hug(sh, ro, boxesOf(ro.wall)).map(b => shiftPoly(boxPoly(b), p.x + off[0], p.y + off[1]));
  return back.length > 0 && wallLines().some(l => Math.abs((((deg - lineAngle(l)) % 90) + 135) % 90 - 45) < 1 && back.some(P => polysMeet(P, lineOutline(l), 1e-3)));
}

/* ---------- painted walls, when one is chosen ----------
   Painted walls stay painted until someone clicks one. Then the straight ones on this floor become lines over the very
   same squares (readWalls in 02b-walls.js finds them), so nothing looks or measures differently. If a single square would, they stay painted */
function paintedToLines() {
  const g = state.grid, cs = g.cellSize, was = { cells: g.cells.slice(), lines: g.lines, under: g.under }, bare = g.cells.map((v, k) => floorUnder(k));
  const plan = noLumps(readWalls({ cols: g.cols, rows: g.rows, cellSize: cs, cells: bare }));   // 20d-wall-corners.js
  if (!plan.walls.length) return 0;
  // joined ends run to the middle of the wall they meet, on both sides of a corner, so that the two share a point
  const mid = new Map(plan.walls.map(w => [w.id, w.ends.map(e => (e.wall === undefined ? e.at : wallById(plan, e.wall).at))]));
  for (const w of plan.walls) w.ends.forEach(e => {
    const o = e.wall !== undefined && wallById(plan, e.wall);
    if (o) o.ends.forEach((q, k) => { if (q.wall === undefined && Math.abs(q.at - w.at) <= w.t / 2 + WALL_NEAR) mid.get(o.id)[k] = w.at; });
  });
  const lines = plan.walls.flatMap(w => {
    const [from, to] = mid.get(w.id), cuts = [from, ...w.gaps.slice().sort((p, q) => p.from - q.from).flatMap(q => [q.from, q.to]), to], out = [];
    for (let i = 0; i < cuts.length; i += 2) if (cuts[i + 1] - cuts[i] >= LINE_LEAST) out.push({ id: uid(), t: w.t, a: w.flat ? [cuts[i], w.at] : [w.at, cuts[i]], b: w.flat ? [cuts[i + 1], w.at] : [w.at, cuts[i + 1]] });
    return out;
  });
  // off the squares: floor is what is under them
  const own = paintWalls({ walls: plan.walls, blocks: [] }, g);
  if (g.under) for (const k in g.under) if (g.cells[k] === 2) g.cells[k] = g.under[k];
  own.forEach((v, k) => { if (v) g.cells[k] = 1; });
  g.under = {}; g.lines = [...wallLines(g), ...lines];
  layWalls(g);
  if (g.cells.some((v, k) => v !== was.cells[k])) { g.cells = was.cells; g.lines = was.lines; g.under = was.under; if (!was.lines) { delete g.lines; delete g.under; } layWalls(g); return 0; }
  // floor under a wall only where there is some beside it: one painted out in the yard stands on nothing
  const by = new Set(), sq = new Map(lines.map(l => [l, outlineSquares(lineOutline(l, g), g)]));
  for (const [l, list] of sq) l.floor = list.some(k => { const x = k % g.cols, y = (k - x) / g.cols; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < g.cols && Y < g.rows && bare[Y * g.cols + X] !== 0 && bare[Y * g.cols + X] !== 2) return true; } return false; });
  for (const [l, list] of sq) if (l.floor) list.forEach(k => by.add(k));
  for (const [l, list] of sq) { if (!l.floor) list.forEach(k => { if (!by.has(k) && g.under[k] === 1) g.under[k] = 0; }); delete l.floor; }
  markBase();
  return lines.length;
}
/* A wall pulled outward takes the floor with it: what lay outside between where it was and where it is becomes floor. `moves` are
   [a, b, new a, new b] */
function floorBehind(moves) {
  const g = state.grid, cs = g.cellSize, set = (k, v) => { if (g.under && k in g.under) g.under[k] = v; else g.cells[k] = v; };
  for (const [a0, b0, c, d, out, strip] of moves) {
    // `out`: how far, and to which side, the ground outside the old wall begins. Pulled in, the floor between goes,
    // but not a square that shows on the room's side of the new wall (out[2]: which side that is, out[3]: half its thickness). `strip`: another four corners to clear the same way, where a joined wall has become shorter
    const a = out ? [a0[0] + out[0], a0[1] + out[1]] : a0, b = out ? [b0[0] + out[0], b0[1] + out[1]] : b0, P = (strip || [a, b, d, c]).map(p => p.map(v => v / cs)), [x0, y0, x1, y1] = polyRound(P);
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(g.rows, y1); y++) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(g.cols, x1); x++) {
      let inside = false;
      P.forEach((p, i) => { const q = P[(i + 1) % 4]; if ((p[1] > y + 0.5) !== (q[1] > y + 0.5) && x + 0.5 < p[0] + (y + 0.5 - p[1]) / (q[1] - p[1]) * (q[0] - p[0])) inside = !inside; });
      const k = y * g.cols + x;
      if (inside && out && [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]].some(([X, Y]) => alongLine({ a: c, b: d }, [X * cs, Y * cs]).side * out[2] > out[3] + 1e-6)) continue;
      if (inside && (out ? floorUnder(k) !== 0 : floorUnder(k) === 0)) set(k, out ? 0 : 1);
    }
  }
}
