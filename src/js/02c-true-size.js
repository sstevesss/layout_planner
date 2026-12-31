/* ===================== TRUE SIZES AND GAPS =====================
   No drawing, nothing kept. Everything is in metres, down to `on the drawing`, which is in squares.
   A thing takes whole squares today: a 3.2 m bench takes 3.5 m on half-metre squares. Here is where the bench itself is, as boxes
   { x0, y0, x1, y1 }, and the exact gap from it to other things and to walls (02b-walls.js).
   `t` is a type and `it` one of its instances, as in `state`; `cs` is the size of a square. realSize() is in 22-sizes.js. */
const TRUE_NEAR = 1e-6;     // lengths closer than this are the same

// Width and depth as it stands unturned. `typed`: someone gave these sizes; otherwise they are the squares it is drawn with
function trueSize(t, cs) {
  const s = realSize(t, cs);
  if (s) return { w: s.w, d: s.d, typed: true };
  const xs = t.cells.map(c => c[0]), ys = t.cells.map(c => c[1]);
  return { w: (Math.max(...xs) - Math.min(...xs) + 1) * cs, d: (Math.max(...ys) - Math.min(...ys) + 1) * cs, typed: false };
}
// squares [x, y] turned r quarter turns, starting at 0,0 again: the same way CORE's buildRots does it
function turnedSquares(cells, r) {
  let c = cells;
  for (let k = 0; k < r % 4; k++) c = c.map(([x, y]) => [-y, x]);
  const mx = Math.min(...c.map(p => p[0])), my = Math.min(...c.map(p => p[1]));
  return c.map(([x, y]) => [x - mx, y - my]);
}
/* Where a placed thing is, as boxes. One with typed sizes is one box inside its squares: its back against the back of them (that side goes
   to a wall) and in the middle from side to side, so nothing that was clear of it is hit. Any other shape is its squares.
   A thing in a wall (door, window) keeps to the middle both ways, as the wall is as deep as it is. */
function trueBoxes(t, it, cs) {
  const cells = turnedSquares(t.cells, it.r), s = realSize(t, cs), X = it.x * cs, Y = it.y * cs;
  if (!s) return squaresToBoxes(cells).map(b => ({ x0: X + b.x0 * cs, y0: Y + b.y0 * cs, x1: X + b.x1 * cs, y1: Y + b.y1 * cs }));
  const W = (Math.max(...cells.map(c => c[0])) + 1) * cs, H = (Math.max(...cells.map(c => c[1])) + 1) * cs, side = it.r % 2 === 1;
  const w = side ? s.d : s.w, h = side ? s.w : s.d, mid = [(W - w) / 2, (H - h) / 2], r = t.placement === 'wall' ? -1 : it.r % 4;
  // the back is the top when unturned; each quarter turn takes it to the right, the bottom, the left
  const dx = r === 1 ? W - w : r === 3 ? 0 : mid[0], dy = r === 0 ? 0 : r === 2 ? H - h : mid[1];
  return [{ x0: X + dx, y0: Y + dy, x1: X + dx + w, y1: Y + dy + h }];
}
// squares as few boxes, in squares
function squaresToBoxes(cells) {
  const x0 = Math.min(...cells.map(c => c[0])), y0 = Math.min(...cells.map(c => c[1])), cols = Math.max(...cells.map(c => c[0])) - x0 + 1, rows = Math.max(...cells.map(c => c[1])) - y0 + 1;
  const on = new Uint8Array(cols * rows);
  for (const [x, y] of cells) on[(y - y0) * cols + x - x0] = 1;
  return blocksFrom(on, cols, rows, 1).map(b => ({ x0: x0 + b.x, y0: y0 + b.y, x1: x0 + b.x + b.w, y1: y0 + b.y + b.d }));
}
// The squares [x, y] that boxes take on squares of cs metres. A sliver under a millimetre does not take a square
function squaresUnder(boxes, cs) {
  const out = [], seen = new Set();
  for (const b of boxes) for (let y = Math.floor((b.y0 + 5e-4) / cs); y * cs < b.y1 - 5e-4; y++) for (let x = Math.floor((b.x0 + 5e-4) / cs); x * cs < b.x1 - 5e-4; x++) {
    const k = x + ',' + y;
    if (!seen.has(k)) { seen.add(k); out.push([x, y]); }
  }
  return out;
}

/* ---------- on the drawing ----------
   From here to the gaps everything is in squares, as the drawing is. `ro` is one turn of a shape, from getRots.
   Where the body is within its squares: { box, boxes, whole, typed }, each box [x0, y0, x1, y1] from the corner of its squares.
   `whole`: it is its squares, no more and no less, as every shape drawn square by square is. Those are drawn and checked as ever.
   A thing in a wall is as deep as its squares: the wall is, and the opening goes right through it */
const trueShapes = new WeakMap();
function trueShape(t, ro, cs = state.grid.cellSize) {
  const had = trueShapes.get(ro), z = t.size, c = t.clear;
  if (had && had.cs === cs && had.sw === (z && z.w) && had.sd === (z && z.d) && had.place === t.placement && had.c === c) return had;
  const s = realSize(t, cs), side = ro.turn % 2 === 1, sh = { cs, sw: z && z.w, sd: z && z.d, place: t.placement, c, typed: !!s, box: [0, 0, ro.w, ro.h], whole: true };
  if (s) {
    const b = trueBoxes(t, { x: 0, y: 0, r: ro.turn }, cs)[0], v = [b.x0, b.y0, b.x1, b.y1].map(n => Math.round(n / cs * 1e6) / 1e6);
    if (t.placement === 'wall') { if (side) { v[0] = 0; v[2] = ro.w; } else { v[1] = 0; v[3] = ro.h; } }
    sh.whole = v.every((n, k) => Math.abs(n - sh.box[k]) < 1e-5);
    if (!sh.whole) sh.box = v;
  }
  sh.boxes = sh.whole ? boxesOf(ro.cells) : [sh.box];
  // space to keep clear is kept in metres too, so it can be as deep as it was typed: how far it goes, from the corner of the squares
  if (s && c && ro.room.length) {
    const deep = ['back', 'right', 'front', 'left'].map(k => (c[k] > 0 ? Math.min(c[k], ROOM_MAX) / cs : 0)), at = k => deep[(k - ro.turn + 4) % 4], [x0, y0, x1, y1] = sh.box;
    sh.reach = [x0 - at(3), y0 - at(0), x1 + at(1), y1 + at(2)];
  }
  trueShapes.set(ro, sh);
  return sh;
}
/* What lies round a thing (working space, exclusion zone, space to keep clear) is kept as squares round its squares. Here it is drawn up
   to the body: each part keeps its depth, and starts where the body does. So 1 m in front is 1 m from the bench, not from its squares.
   Takes and gives boxes or lines [x0, y0, x1, y1] */
function hug({ whole, box: [x0, y0, x1, y1] }, { w, h }, list) {
  if (whole) return list;
  const fit = (v, n, a, b) => (v <= 0 ? v + a : v >= n ? v - n + b : Math.max(a, Math.min(b, v)));
  return list.map(([a, b, c, d]) => [fit(a, w, x0, x1), fit(b, h, y0, y1), fit(c, w, x0, x1), fit(d, h, y0, y1)]);
}
// the same for space to keep clear, no deeper than was typed
function hugRoom(sh, ro, list) {
  const out = hug(sh, ro, list), r = sh.reach;
  if (!r) return out;
  const x = v => Math.max(r[0], Math.min(r[2], v)), y = v => Math.max(r[1], Math.min(r[3], v));
  return out.map(([a, b, c, d]) => [x(a), y(b), x(c), y(d)]);
}
// how far a thing stands off its squares, in squares: nothing, unless it has a true place of its own (02d-true-place.js)
const NOT_OFF = [0, 0];
function offSquares(it, t, p = it) {
  if (!p.m) return NOT_OFF;
  const cs = state.grid.cellSize, at = { x: p.x, y: p.y, r: p.r, m: p.m, placed: true }, m = trueAt(at, t, cs);
  if (!m) return NOT_OFF;
  const b = trueBoxes(t, at, cs);
  return [(m.x - Math.min(...b.map(q => q.x0))) / cs, (m.y - Math.min(...b.map(q => q.y0))) / cs];
}
// the body of a thing on the drawing, { t, ro, x, y, off } as itemsFor gives them, as boxes and as the one box round it
const bodyBoxes = o => { if (o.ro.polys) return stripsOf(o.ro).map(([a, b, c, d]) => [o.x + a, o.y + b, o.x + c, o.y + d]); const X = o.x + o.off[0], Y = o.y + o.off[1]; return trueShape(o.t, o.ro).boxes.map(([a, b, c, d]) => [X + a, Y + b, X + c, Y + d]); };
const bodyRound = o => { if (o.ro.polys) { const [a, b, c, d] = o.ro.round; return [o.x + a, o.y + b, o.x + c, o.y + d]; } const [a, b, c, d] = trueShape(o.t, o.ro).box, X = o.x + o.off[0], Y = o.y + o.off[1]; return [X + a, Y + b, X + c, Y + d]; };
// the same for something that is placed
const roundOfItem = it => { const t = typeOf(it); return bodyRound({ t, ro: shapeOf(it), x: it.x, y: it.y, off: offSquares(it, t) }); };

/* ---------- for the checks ----------
   What a thing takes up on the drawing, for checkLayout: { body, access, danger, room, own }. Each of the first four is { at, boxes, X, Y }:
   the squares [x, y] it is on, and the boxes it truly takes, from X, Y, or null when it takes those squares whole. `own` says whether a
   square is one the thing itself stands in: what lies round it starts at its body, so it can reach into those. `stops` is wallStops() */
const NOTHING = { at: [], boxes: null }, NEVER = () => false;
const onAny = (boxes, x, y) => boxes.some(b => b[0] < x + 1 - 1e-6 && b[2] > x + 1e-6 && b[1] < y + 1 - 1e-6 && b[3] > y + 1e-6);
const squaresIn = boxes => squaresUnder(boxes.map(([x0, y0, x1, y1]) => ({ x0, y0, x1, y1 })), 1);
function takenUp(o, stops, bySquares) {
  const u = takenAll(o, stops, bySquares);
  // a gate, or a door in a fence, may open onto bare ground outside the floor: nothing is wanted of that ground
  if (o.t.placement !== 'wall' || !u.access.at.length || !opensOutdoors(o)) return u;
  const { cols, rows } = state.grid;
  return { ...u, access: { ...u.access, at: u.access.at.filter(([x, y]) => x >= 0 && y >= 0 && x < cols && y < rows && floorUnder(y * cols + x) !== 0) } };
}
function takenAll({ t, ro, x, y, off }, stops, bySquares) {
  if (ro.polys) return takenTilted(t, ro, x, y, stops, bySquares);
  const sh = trueShape(t, ro), still = off === NOT_OFF, plain = bySquares || (sh.whole && still), X = x + off[0], Y = y + off[1];
  const from = l => l.map(([a, b]) => [x + a, y + b]), squares = l => ({ at: from(l), boxes: null });
  /* Its squares are those it had that the boxes still reach, in the order they had, then its own that they reach. Drawn up to the body, the
     side of a zone also comes in a little in front of the thing, where it had no square: that is not counted, so true sizes never add a
     problem. What does not depend on where it stands is worked out once */
  const under = (key, had, make) => {
    if (!still) { const boxes = make(); return { at: squaresIn(boxes.map(([a, b, c, d]) => [X + a, Y + b, X + c, Y + d])), boxes, X, Y }; }
    const keep = sh.under || (sh.under = {}), same = l => l === had || (l.length === had.length && l.every((q, k) => q[0] === had[k][0] && q[1] === had[k][1]));
    let u = keep[key];
    if (!u || !same(u.had)) {   // a zone cut short by a wall is not the same everywhere
      const boxes = make(), more = key === 'body' ? [] : ro.cells.filter(q => onAny(boxes, q[0], q[1]) && !had.some(h => h[0] === q[0] && h[1] === q[1]));
      u = keep[key] = { had, boxes, at: [...had.filter(q => onAny(boxes, q[0], q[1])), ...more] };
    }
    return { at: from(u.at), boxes: u.boxes, X, Y };
  };
  const reach = ro.danger.length ? core.clipReach(ro, x, y, stops) : ro.danger, exact = !bySquares && (!plain || sh.reach);
  return {
    body: plain ? squares(ro.cells) : under('body', ro.cells, () => sh.boxes),
    access: !t.access.length ? NOTHING : plain ? squares(ro.access) : under('access', ro.access, () => hug(sh, ro, boxesOf(ro.access))),
    danger: !reach.length ? NOTHING : plain ? squares(reach) : under(reach === ro.danger ? 'danger' : 'cut', reach, () => hug(sh, ro, boxesOf(reach))),
    room: !ro.room.length ? NOTHING : exact ? under('room', ro.room, () => hugRoom(sh, ro, boxesOf(ro.room))) : squares(ro.room),
    own: plain ? NEVER : sh.whole ? (a, b) => ro.set.has((a - x) + ',' + (b - y)) : (a, b) => a >= x && b >= y && a < x + ro.w && b < y + ro.h,
  };
}
// Do two of those share floor in the square x, y? Less than a millimetre is touching
const WHOLE = [[0, 0, 1, 1]];
function meetIn(A, B, x, y, near = 1e-3 / state.grid.cellSize) {
  if (A.polys || B.polys) return polysMeetIn(A, B, x, y, near);
  if (!A.boxes && !B.boxes) return true;
  const ax = A.boxes ? A.X : x, ay = A.boxes ? A.Y : y, bx = B.boxes ? B.X : x, by = B.boxes ? B.Y : y;
  for (const a of A.boxes || WHOLE) {
    const x0 = Math.max(a[0] + ax, x), y0 = Math.max(a[1] + ay, y), x1 = Math.min(a[2] + ax, x + 1), y1 = Math.min(a[3] + ay, y + 1);
    if (x1 - x0 <= near || y1 - y0 <= near) continue;
    for (const b of B.boxes || WHOLE) if (Math.min(x1, b[2] + bx) - Math.max(x0, b[0] + bx) > near && Math.min(y1, b[3] + by) - Math.max(y0, b[1] + by) > near) return true;
  }
  return false;
}

/* ---------- gaps ---------- */
/* The gap between two boxes: { gap, dx, dy, from, to }. dx and dy are the gaps each way (below 0 they share that stretch), gap the shortest
   distance, `from` and `to` the points it runs between, for drawing it. Overlapping, gap is below 0: how far one must move to be clear */
function boxGap(a, b) {
  const dx = Math.max(b.x0 - a.x1, a.x0 - b.x1), dy = Math.max(b.y0 - a.y1, a.y0 - b.y1);
  const line = (p0, p1, q0, q1, d) => { if (d > 0) return q0 >= p1 ? [p1, q0] : [p0, q1]; const m = (Math.max(p0, q0) + Math.min(p1, q1)) / 2; return [m, m]; };
  const [ax, bx] = line(a.x0, a.x1, b.x0, b.x1, dx), [ay, by] = line(a.y0, a.y1, b.y0, b.y1, dy);
  return { gap: dx <= 0 && dy <= 0 ? Math.max(dx, dy) : Math.hypot(Math.max(0, dx), Math.max(0, dy)), dx, dy, from: [ax, ay], to: [bx, by] };
}
// the same between two things of one or more boxes each, or null when one has none
function gapBetweenBoxes(A, B) {
  let best = null;
  for (const a of A) for (const b of B) { const g = boxGap(a, b); if (!best || g.gap < best.gap) best = g; }
  return best;
}
const thingGap = (t1, i1, t2, i2, cs) => gapBetweenBoxes(trueBoxes(t1, i1, cs), trueBoxes(t2, i2, cs));
// from a thing to one wall of a plan of walls. Its openings are not wall
const gapToWall = (boxes, plan, wall) => gapBetweenBoxes(boxes, wallBoxes(plan, wall));
/* What is nearest straight out from each side: { left, right, up, down }, each { gap, what } or null. `others` is [{ what, boxes }].
   Only what is in line with that side counts, as it would for a tape measure held square to it */
function gapsAround(boxes, others) {
  const out = { left: null, right: null, up: null, down: null }, put = (side, gap, what) => { if (gap > -TRUE_NEAR && (!out[side] || gap < out[side].gap)) out[side] = { gap: Math.max(0, gap), what }; };
  for (const { what, boxes: B } of others) for (const a of boxes) for (const b of B) {
    if (shareY(a, b) > TRUE_NEAR) { put('left', a.x0 - b.x1, what); put('right', b.x0 - a.x1, what); }
    if (shareX(a, b) > TRUE_NEAR) { put('up', a.y0 - b.y1, what); put('down', b.y0 - a.y1, what); }
  }
  return out;
}
// Do two things share floor? Touching is not sharing
const boxesOverlap = (A, B) => A.some(a => B.some(b => shareX(a, b) > TRUE_NEAR && shareY(a, b) > TRUE_NEAR));
