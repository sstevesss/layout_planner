/* ===================== TRUE SIZES AND GAPS =====================
   Groundwork: nothing in the app calls this yet. No drawing, nothing kept. Everything is in metres.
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
