/* ===================== WALKWAYS AS LINES WITH A WIDTH =====================
   state.grid.paths is a list of { id, pts: [[x, y], ...], w }: a walkway w wide along the line through pts, all in metres. A loop ends on
   the point it starts from. Like the wall lines (20c-wall-lines.js) it is kept beside the squares: those with their middle in it are
   walkway in grid.cells, where they were plain floor, and grid.pathUnder keeps what each was before. layWalls() lifts the walls and then
   the walkways, and lays the walkways and then the walls. What is drawn goes by the outline, pathPieces().
   Walkways painted square by square are still painted squares, and both can be on one floor. 28m-path-tool.js draws and changes them */
const PATH_WIDE = 1, PATH_THIN = 0.3, PATH_BROAD = 20, PATH_SHORT = 0.3;
const PATH_INK = '#bbf7d0', PATH_EDGE = '#16a34a';   // on the drawing, as painted ones are
const walkPaths = (g = state.grid) => g.paths || [];
const pathById = id => walkPaths().find(p => p.id === id);
const farApart = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const pathLoops = p => p.pts.length > 3 && sameEnd(p.pts[0], p.pts[p.pts.length - 1]);

/* ---------- its shape ---------- */
/* The corner at each point that has one, by the point's number: { c, u, v, turn, side, cut }. u and v are the ways in and out, turn how far it
   turns (radians), side 1 when it turns clockwise on the page, cut how much of each run it takes */
function pathCorners(p) {
  const { pts } = p, n = pts.length - 1, loop = pathLoops(p), out = new Map();
  for (let i = loop ? 0 : 1; i < n; i++) {
    const c = pts[i], a = pts[i ? i - 1 : n - 1], b = pts[i + 1], la = farApart(a, c), lb = farApart(c, b);
    if (la < 1e-6 || lb < 1e-6) continue;
    const u = [(c[0] - a[0]) / la, (c[1] - a[1]) / la], v = [(b[0] - c[0]) / lb, (b[1] - c[1]) / lb], cross = u[0] * v[1] - u[1] * v[0], turn = Math.abs(Math.atan2(cross, u[0] * v[0] + u[1] * v[1]));
    if (turn > 1e-4) out.set(i, { c, u, v, turn, side: cross < 0 ? -1 : 1, cut: 0 });
  }
  if (out.has(0)) out.set(n, out.get(0));
  return out;
}
// the straight part of each run, from the end of one corner to the start of the next
function pathRuns(p, corners = pathCorners(p)) {
  return p.pts.slice(1).map((b, i) => {
    const a = p.pts[i], n = farApart(a, b) || 1, u = [(b[0] - a[0]) / n, (b[1] - a[1]) / n], from = corners.get(i)?.cut || 0, to = n - (corners.get(i + 1)?.cut || 0);
    return { a: [a[0] + u[0] * from, a[1] + u[1] * from], b: [a[0] + u[0] * to, a[1] + u[1] * to], u, long: to - from };
  });
}
// is a point in one of the other walkways, where nothing closes the end
const inPaths = (at, not, g) => walkPaths(g).some(o => o !== not && o.id !== not.id && pathRuns(o).some(r => { const s = alongLine(r, at); return s.s > -1e-6 && s.s < s.n + 1e-6 && Math.abs(s.side) <= o.w / 2; }));
const turnedRight = P => (P.reduce((s, [x, y], i) => { const q = P[(i + 1) % P.length]; return s + x * q[1] - y * q[0]; }, 0) < 0 ? P.slice().reverse() : P);
const roundPiece = ([x, y], h) => Array.from({ length: 24 }, (_, k) => [x + h * Math.cos(k * Math.PI / 12), y + h * Math.sin(k * Math.PI / 12)]);
/* All of its surface as shapes with no inward corner, in squares: a rectangle for each straight run, and what fills each corner.
   `inset`: that much narrower on every side, but not where its end lies on another one */
function pathPieces(p, g = state.grid, inset = 0) {
  const h = p.w / 2 - inset, corners = pathCorners(p), loop = pathLoops(p), out = [], last = p.pts.length - 2;
  if (h <= 0) return out;
  pathRuns(p, corners).forEach((r, i) => {
    const from = inset && !i && !loop && !inPaths(p.pts[0], p, g) ? inset : 0, to = r.long - (inset && i === last && !loop && !inPaths(p.pts[last + 1], p, g) ? inset : 0);
    if (to - from < 1e-6) return;
    const [ux, uy] = r.u, at = (s, k) => [r.a[0] + ux * s - uy * h * k, r.a[1] + uy * s + ux * h * k];
    out.push([at(from, -1), at(to, -1), at(to, 1), at(from, 1)]);
  });
  for (const [i, q] of corners) if (!(loop && i === last + 1)) out.push(...cornerPieces(q, h));
  // two that end on one point: round there, so that nothing is left open
  if (!loop) for (const e of [p.pts[0], p.pts[last + 1]]) if (walkPaths(g).some(o => o !== p && o.id !== p.id && !pathLoops(o) && [o.pts[0], o.pts[o.pts.length - 1]].some(q => sameEnd(q, e)))) out.push(roundPiece(e, h));
  return out.map(P => turnedRight(P.map(c => c.map(v => v / g.cellSize))));
}
// the outer side of a corner: square up to a good right angle, and round past that, where a point would stick out far
function cornerPieces({ c, u, v, turn, side }, h) {
  if (turn > 1.75) return [roundPiece(c, h)];
  const k = -side * h, a = [c[0] - u[1] * k, c[1] + u[0] * k], b = [c[0] - v[1] * k, c[1] + v[0] * k], far = Math.abs(k) * Math.tan(turn / 2);
  return [[c, a, [a[0] + u[0] * far, a[1] + u[1] * far], b]];
}

/* ---------- its squares ---------- */
// fineIn counts a middle right on an edge on one side only, so that a metre is two half-metre squares wherever it lies
const pathSquares = (p, g) => fineIn({ polys: pathPieces(p, g) }, 1).filter(([x, y]) => x >= 0 && y >= 0 && x < g.cols && y < g.rows).map(([x, y]) => y * g.cols + x);
// called by layWalls with the walls off the squares. It may use nothing but g: `state` is null while a project is being opened
function relayPaths(g) {
  if (!g.paths && !g.pathUnder) return;
  for (const [k, v] of Object.entries(g.pathUnder || {})) if (g.cells[k] === 4) g.cells[k] = v;   // otherwise it has been painted since
  g.pathUnder = {};
  for (const p of walkPaths(g)) for (const k of pathSquares(p, g)) if (g.cells[k] === 1) { g.pathUnder[k] = 1; g.cells[k] = 4; }
  if (!walkPaths(g).length) { delete g.paths; delete g.pathUnder; }
}
// what a square is apart from a walkway over it, v being what is there now
const pathlessFloor = (k, v) => { const u = state.grid.pathUnder; return v === 4 && u && k in u ? u[k] : v; };
// painted green where one lies: the square is walkway by itself now, whatever becomes of the line
const paintedOver = k => { const g = state.grid; if (g.cells[k] === 4 && g.pathUnder) delete g.pathUnder[k]; };
// Something else has been painted on one: all of it goes, as its squares alone would only come back. How many went
function rubPaths() {
  const g = state.grid, rubbed = k => k in (g.pathUnder || {}) && (g.cells[k] === 0 || g.cells[k] === 1), all = walkPaths(), left = all.filter(p => !pathSquares(p, g).some(rubbed));
  if (left.length === all.length) return 0;
  g.paths = left; layWalls();
  return all.length - left.length;
}
// the walkways with every point put through `on`
const pathsPut = (paths, on) => paths.map(p => ({ ...p, pts: p.pts.map(on) }));

/* ---------- saved ---------- */
const pathsSaved = (g = state.grid) => (walkPaths(g).length ? { paths: g.paths.map(p => ({ id: p.id, pts: p.pts.map(q => q.slice()), w: p.w })), pathUnder: { ...g.pathUnder } } : {});
// before readLines, which lays the walls over them
function readPaths(g, from) {
  const num = v => Number.isFinite(v) && Math.abs(v) < 1e5, point = q => Array.isArray(q) && q.length === 2 && q.every(num);
  const paths = (Array.isArray(from?.paths) ? from.paths : []).slice(0, 1000).filter(p => p && Array.isArray(p.pts) && p.pts.length < 1000 && p.pts.every(point) && num(p.w) && p.w > 0).map(p => {
    const pts = p.pts.filter((q, i) => !i || !sameEnd(q, p.pts[i - 1])).map(q => q.slice());
    return { id: String(p.id || uid()), pts, w: Math.min(PATH_BROAD, p.w) };
  }).filter(p => p.pts.length > 1);
  if (!paths.length) return;
  g.paths = paths; g.pathUnder = {};
  for (const [k, v] of Object.entries(from.pathUnder || {})) if (+k >= 0 && +k < g.cells.length && v === 1) g.pathUnder[+k] = 1;
}

/* ---------- drawing ---------- */
/* On the floor, under all that stands. All edges first and then all the insides, with the painted walkways in between, so that those
   that cross or touch are one surface. `kinds` are the squares by what they are, from drawBase */
function fillPieces(list, px, ink) {
  g.fillStyle = ink; g.beginPath();
  for (const P of list) { P.forEach(([x, y], i) => (i ? g.lineTo(x * px, y * px) : g.moveTo(x * px, y * px))); g.closePath(); }
  g.fill('nonzero');
}
function drawPathEdges(px, kinds) {
  if (!walkPaths().length) return;
  fillPieces(walkPaths().flatMap(p => pathPieces(p)), px, PATH_EDGE);
  if (kinds.has(4)) { g.fillStyle = PATH_INK; fillBoxes(g, kinds.get(4), px); }
}
function drawPathInsides(px, kinds) {
  if (!walkPaths().length) return;
  const edge = Math.max(1, markPx(px) / 10) / px * state.grid.cellSize;
  fillPieces(walkPaths().flatMap(p => pathPieces(p, state.grid, edge)), px, PATH_INK);
  // keep-clear floor and walls that were there before it still show
  for (const [v, ink] of [[3, patternFor(g, 'clear')], [2, '#4b5563']]) if (kinds.has(v)) { g.fillStyle = ink; fillBoxes(g, kinds.get(v), px); }
  drawWallLines(px);
}
