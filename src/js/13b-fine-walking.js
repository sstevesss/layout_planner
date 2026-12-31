/* ===================== WALKING ON FINE SQUARES =====================
   Walking, reach, open floor and "too narrow" are measured on squares of about 10 cm that nobody sees, filled by the true outline of
   each thing at its true place and angle. The search for better layouts still works on the grid. What comes back is in grid squares, as
   core.evaluate gives it, so nothing that uses the figures has to know. Which things do not fit, the rules and the painted zones are as
   the grid has them (and checkLayout, which goes by true outlines, has the last word on those) */
const FINE = { on: true, size: 0.1, most: 160000 };
// how many fine squares to a side of a grid square: fewer on a very large site, so that it stays quick
function fineBy(P) {
  let by = Math.max(1, Math.round(state.grid.cellSize / FINE.size));
  while (by > 1 && P.cols * P.rows * by * by > FINE.most) by--;
  return by;
}
// The fine squares whose middle is in these outlines, as [x, y]. An edge right on a middle counts on one side only, so a gap of so many
// squares is that many wherever it is
function fineIn(part, by) {
  const out = [], seen = new Set(), add = (x, y) => { const k = x + ',' + y; if (!seen.has(k)) { seen.add(k); out.push([x, y]); } }, from = v => Math.ceil(v * by - 0.5 - 1e-6);
  const box = (x0, y0, x1, y1) => { for (let y = from(y0); y < from(y1); y++) for (let x = from(x0); x < from(x1); x++) add(x, y); };
  if (part.polys) for (const P of part.polys) {
    const Q = shiftPoly(P, part.X || 0, part.Y || 0), [, y0, , y1] = polyRound(Q);
    for (let y = from(y0); y < from(y1); y++) {
      const at = (y + 0.5) / by, xs = [];
      Q.forEach((a, i) => { const b = Q[(i + 1) % Q.length]; if ((a[1] <= at) !== (b[1] <= at)) xs.push(a[0] + (at - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); });
      if (xs.length > 1) for (let x = from(Math.min(...xs)); x < from(Math.max(...xs)); x++) add(x, y);
    }
  } else if (part.boxes) for (const [a, b, c, d] of part.boxes) box(part.X + a, part.Y + b, part.X + c, part.Y + d);
  else for (const [x, y] of part.at) box(x, y, x + 1, y + 1);
  return out;
}
// the same problem on fine squares. Each thing on the floor gets a turn of its own, measured from the corner of the drawing
function finer(P, by, gone) {
  const { cols, rows } = P, N = cols * rows, W = cols * by, stops = wallStops();
  const up = a => { const out = new a.constructor(N * by * by); for (let y = 0; y < rows * by; y++) { const r = Math.floor(y / by) * cols; for (let x = 0; x < W; x++) out[y * W + x] = a[r + Math.floor(x / by)]; } return out; };
  const g = state.grid, lines = wallLines(), over = lines.length ? wallAreas() : null;
  // the floor under the wall lines, which go on again by their outlines
  const bare = a => (over || walkPaths().length ? (a = a.slice(), over && over.forEach((v, k) => { a[k] = floorUnder(k); }), offPaths(a)) : a);
  const Q = { ...P, cols: W, rows: rows * by, cells: up(bare(P.cells)), zones: up(P.zones), baseCells: up(bare(P.baseCells)), openOwner: up(P.openOwner), asStands: true, rules: [], round: true, walk: { ...P.walk, k: P.walk.k * by } };
  if (P.keptClear) Q.keptClear = up(P.keptClear);
  delete Q.beyond;
  Q.types = P.types.map(t => ({ ...t, rots: t.rots.slice() }));
  for (const l of lines) for (const [x, y] of fineIn({ polys: [lineOutline(l)] }, by)) if (x >= 0 && y >= 0 && x < W && y < Q.rows) { const k = y * W + x; Q.baseCells[k] = Q.cells[k] = 2; }
  // and the doors and windows in them open the wall right through, whichever of the two is thicker
  if (lines.length) P.instances.forEach((q, i) => {
    if (!q.placed) return;
    const { it, at } = P.standsAt[P.ids[i]], d = lineOf(it, at);
    if (d) for (const [x, y] of fineIn({ polys: [lineStrip(d.l, d.s - d.half, d.s + d.half, d.l.t + 0.02, g.cellSize)] }, by)) if (x >= 0 && y >= 0 && x < W && y < Q.rows) { const k = y * W + x; if (Q.cells[k] === 2) Q.cells[k] = 1; Q.openOwner[k] = i; }
  });
  pathsOnFine(Q, by);
  const turns = new Map();
  Q.instances = P.instances.map((q, i) => {
    if (!q.placed || gone.has(i)) return { ...q, x: 0, y: 0, placed: false };
    const { it, at } = P.standsAt[P.ids[i]], t = typeOf(it), ro = shapeOf(it, at), z = takenUp({ t, ro, x: at.x, y: at.y, off: offSquares(it, t, at) }, stops);
    const cells = fineIn(z.body, by), body = new Set(cells.map(([x, y]) => x + y * W)), explicit = t.access.length > 0;
    let access = [], stand = null;
    if (explicit) {
      access = fineIn(z.access, by).filter(([x, y]) => !body.has(x + y * W));
      const mid = [0, 1].map(k => access.reduce((s, c) => s + c[k], 0) / access.length), far = c => (c[0] - mid[0]) ** 2 + (c[1] - mid[1]) ** 2;
      if (access.length) stand = [access.reduce((a, b) => (far(b) < far(a) - 1e-9 ? b : a))];
    } else {
      const seen = new Set();
      for (const [x, y] of cells) for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { const k = a + b * W; if (!body.has(k) && !seen.has(k)) { seen.add(k); access.push([a, b]); } }
    }
    const danger = fineIn(z.danger, by).filter(([x, y]) => !body.has(x + y * W)), xs = cells.map(c => c[0]), ys = cells.map(c => c[1]);
    turns.set(i, { cells, access, w: Math.max(0, ...xs) + 1, h: Math.max(0, ...ys) + 1, explicit, stand, wall: [], danger, dbox: null, room: [] });
    return { ...q, x: 0, y: 0, r: 0 };
  });
  // a kind that stands for one thing only (a stop at a named one) has that one's turns
  Q.instances.forEach((q, i) => { if (turns.has(i)) q.r = Q.types[q.t].rots.push(turns.get(i)) - 1; });
  return Q;
}
/* A walk as someone would walk it: straight across open floor and curved round what is in the way, in place of the steps from square to
   square it was found by. It stays where a person fits, and on or off a walkway as found. `w` is its fine points [x, y, where], in order;
   what comes back is in grid squares, with its length in `long`. The figures are the lengths of these lines, so the two always agree */
const CURVE = 0.7, CURVE_STEPS = 6;   // metres of each side of a corner that the bend takes
function smoothWalk(ev, w, by) {
  const { valid, onW, inD, hasWalk, k, diag } = ev.wm, cols = ev.ctx.cols, rows = ev.ctx.rows, h = k / 2;
  const at = (x, y) => { const a = Math.round(x - h), b = Math.round(y - h); return a < 0 || b < 0 || a >= cols || b >= rows ? -1 : b * cols + a; };
  const like = (p, s) => p >= 0 && valid[p] && (inD[p] ? 2 : hasWalk && !onW[p] ? 1 : 0) === s;
  const clear = (a, b, s) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2); for (let i = 1; i < n; i++) if (!like(at(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n), s)) return false; return true; };
  const pull = l => {
    const out = [l[0]];
    for (let i = 0; i < l.length - 1;) {
      let to = i + 1;
      for (let j = i + 2; j < l.length && l[j][2] === l[i + 1][2]; j++) if (clear(l[i], l[j], l[i + 1][2])) to = j;
      out.push(l[to]); i = to;
    }
    return out;
  };
  let pts = w;
  if (diag && w.length > 2) {
    pts = pull(w);
    const bend = CURVE / state.grid.cellSize * by, fits = q => [0, -1, 1, -2, 2].some(dx => [0, -1, 1, -2, 2].some(dy => { const p = at(q[0] + dx, q[1] + dy); return p >= 0 && valid[p]; }));
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1], c = pts[i], b = pts[i + 1], la = Math.hypot(a[0] - c[0], a[1] - c[1]), lb = Math.hypot(b[0] - c[0], b[1] - c[1]);
      let cut = Math.min(bend, la * 0.5, lb * 0.5), curve = null;
      for (let n = 0; n < 4 && !curve; n++, cut /= 2) {
        const p = [c[0] + (a[0] - c[0]) * cut / la, c[1] + (a[1] - c[1]) * cut / la], q = [c[0] + (b[0] - c[0]) * cut / lb, c[1] + (b[1] - c[1]) * cut / lb], l = [];
        for (let m = 0; m <= CURVE_STEPS; m++) { const t = m / CURVE_STEPS, u = 1 - t; l.push([u * u * p[0] + 2 * u * t * c[0] + t * t * q[0], u * u * p[1] + 2 * u * t * c[1] + t * t * q[1], t <= 0.5 ? c[2] : b[2]]); }
        if (l.every(fits)) curve = l;
      }
      out.push(...(curve || [c]));
    }
    out.push(pts[pts.length - 1]);
    pts = out;
  }
  const back = pts.map(([x, y, s]) => [x / by, y / by, s]);
  back.long = back.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - back[i - 1][0], p[1] - back[i - 1][1]) : 0), 0);
  return back;
}
// The tip between a slanted wall and the next one, or the edge of the squares beside it, is narrow whatever is done: not worth saying.
// Takes out each small patch that touches one. A gap between it and a thing is longer than that
function notBySlant(list, W, by) {
  const { cells } = state.grid, cols = W / by, inWall = k => cells[Math.floor(Math.floor(k / W) / by) * cols + Math.floor(k % W / by)] === 2;
  const slant = wallLines().filter(lineCrooked), most = 1.3 / state.grid.cellSize * by;
  if (!wallLines().length || !list.length) return list;
  const wall = new Set(slant.flatMap(l => fineIn({ polys: [lineOutline(l)] }, by).map(([x, y]) => y * W + x))), left = new Set(list), keep = [];
  for (const k0 of list) {
    if (!left.delete(k0)) continue;
    const patch = [k0];
    let touches = false, x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
    for (let i = 0; i < patch.length; i++) {
      const k = patch[i], x = k % W, y = (k - x) / W;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const q = k + dy * W + dx; if (left.delete(q)) patch.push(q); }
      for (let dy = -2; dy <= 2 && !touches; dy++) for (let dx = -2; dx <= 2; dx++) if (wall.has(k + dy * W + dx)) touches = true;
    }
    // nor is what is left of a square beside a wall that takes only part of it
    if (!patch.every(inWall) && (!touches || x1 - x0 > most || y1 - y0 > most)) keep.push(...patch);
  }
  return keep;
}
// core.evaluate, with the walking and the open floor on fine squares
function figures(P) {
  const ev = core.evaluate(P), by = FINE.on ? fineBy(P) : 1;
  if (by === 1 || !P.standsAt) return ev;
  const { cols } = P, gone = new Set(ev.invalid), f = core.evaluate(finer(P, by, gone)), sq = by * by;
  const done = new Map(), path = w => { if (!w) return w; let q = done.get(w); if (!q) done.set(w, q = smoothWalk(f, w, by)); return q; };
  const lengths = o => { for (const k of ['cost', 'wcost', 'off', 'dang', 'total', 'wtotal', 'offTotal', 'dangTotal']) if (typeof o[k] === 'number') o[k] /= by; return o; };
  const rect = r => ({ area: r.area / sq, x: r.x / by, y: r.y / by, w: r.w / by, h: r.h / by });
  // the grid squares a good part of which these are, and the boxes they truly make, in grid squares
  const onGrid = list => { const n = new Map(); for (const c of list) { const k = Math.floor(Math.floor(c / (cols * by)) / by) * cols + Math.floor(c % (cols * by) / by); n.set(k, (n.get(k) || 0) + 1); } return [...n].filter(([, m]) => m * 4 >= sq).map(([k]) => k); };
  const boxes = list => boxesOf(list.map(c => [c % (cols * by), Math.floor(c / (cols * by))])).map(b => b.map(v => v / by));
  f.narrow = notBySlant(f.narrow, cols * by, by); f.walkNarrow = notBySlant(f.walkNarrow, cols * by, by);
  const s = f.space, jobs = [...new Set(f.jobs)];
  f.fine = by;
  jobs.forEach(j => {
    lengths(j);
    if (j.walks) j.walks = j.walks.map(path);
    if (j.partWalks) j.partWalks = j.partWalks.map(l => l.map(path));
    // the figures are the lengths of the lines as they are drawn
    const trips = j.partWalks || (j.walks ? [j.walks] : j.cost > 0 && !j.parts ? [j.legs.filter(([a, b]) => a !== b).map(([a, b]) => pathsOf(f, a, [b])[b])] : null);
    if (!(j.cost > 0) || !trips || trips.some(l => l.some(w => !w))) return;
    const long = trips.reduce((s, l) => s + l.reduce((n, w) => n + w.long, 0), 0) / trips.length, x = long / j.cost;
    for (const k of ['cost', 'wcost', 'off', 'dang', 'total', 'wtotal', 'offTotal', 'dangTotal']) j[k] *= x;
  });
  // each job once, though several shares may have been put together
  for (const k of ['total', 'wtotal', 'offTotal', 'dangTotal']) f[k] = f.jobs.reduce((s, j) => s + (j[k] || 0), 0) * by;
  return lengths({ ...f, fine: by, invalid: ev.invalid, zoneOut: ev.zoneOut, rules: ev.rules, rulesBroken: ev.rulesBroken,
    narrow: onGrid(f.narrow), walkNarrow: onGrid(f.walkNarrow), narrowBoxes: boxes(f.narrow), walkNarrowBoxes: boxes(f.walkNarrow), walkNarrowArea: f.walkNarrow.length / sq,
    lostAreas: f.lostAreas.map(a => ({ ...a, squares: [...new Set(a.squares.map(c => Math.floor(Math.floor(c / (cols * by)) / by) * cols + Math.floor(c % (cols * by) / by)))] })),
    space: { ...s, exposed: s.exposed / by, dead: s.dead / sq, clear: s.clear / sq, floor: s.floor / sq, used: s.used / sq, largest: rect(s.largest), zones: s.zones.map(rect) } });
}
// core.pathsFrom, in grid squares whichever squares it was worked out on
function pathsOf(ev, a, targets) {
  const out = core.pathsFrom(ev.ctx, a, targets, { wm: ev.pathCache.wm, kept: ev.pathCache.kept }), by = ev.fine || 1;
  if (by > 1) for (const b in out) if (out[b]) out[b] = smoothWalk(ev, out[b], by);
  return out;
}
