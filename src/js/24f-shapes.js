/* ===================== L, T AND OTHER SHAPES =====================
   A building or solid obstacle is a box x, y, w, h (and a turn, 24d-turned.js). One of another shape has `cut` as well: the boxes taken out
   of it, each [left, top, width, height] in whole squares from its own corner, before any turn. So what goes by its box still works, and
   everything that asks which squares are its own (inArea, areaSquares) follows the shape. Shapes are made in Edit site (28g-edit-site.js) */
const notCut = (a, x, y) => !a.cut || !a.cut.some(([l, t, w, h]) => x >= a.x + l && y >= a.y + t && x < a.x + l + w && y < a.y + t + h);
// from a file: cuts that leave one piece reaching every side, or none
function readCut(cut, w, h) {
  if (!Array.isArray(cut) || !cut.length || cut.length > 60) return {};
  const ok = cut.every(c => Array.isArray(c) && c.length === 4 && c.every(Number.isInteger) && c[0] >= 0 && c[1] >= 0 && c[2] > 0 && c[3] > 0 && c[0] + c[2] <= w && c[1] + c[3] <= h);
  const s = ok && shapeFrom([[0, 0, w, h]], cut);
  return s && s.cut && !s.x && !s.y && s.w === w && s.h === h ? { cut: s.cut } : {};
}
// The sides of all the boxes cut the plan into a small grid, and each part of that is in the shape or not
function shapeGrid(plus, minus) {
  const all = [...plus, ...minus], lines = k => [...new Set(all.flatMap(b => [b[k], b[k] + b[k + 2]]))].sort((a, b) => a - b), xs = lines(0), ys = lines(1);
  const holds = (b, x, y) => x >= b[0] && y >= b[1] && x < b[0] + b[2] && y < b[1] + b[3];
  const on = ys.slice(0, -1).map(y => xs.slice(0, -1).map(x => plus.some(b => holds(b, x, y)) && !minus.some(b => holds(b, x, y))));
  return { xs, ys, on, at: (i, j) => !!(on[j] && on[j][i]) };
}
// as few boxes as is easy: strips from top to bottom, joined to the next where they are the same
function boxesWhere({ xs, ys }, want) {
  const out = [];
  let open = [];
  for (let i = 0; i < xs.length - 1; i++) {
    const strips = [];
    for (let j = 0; j < ys.length - 1; j++) if (want(i, j)) { const last = strips.at(-1); if (last && last[1] === ys[j]) last[1] = ys[j + 1]; else strips.push([ys[j], ys[j + 1]]); }
    open = strips.map(([y0, y1]) => {
      const b = open.find(q => q[1] === y0 && q[1] + q[3] === y1);
      if (b) { b[2] += xs[i + 1] - xs[i]; return b; }
      const q = [xs[i], y0, xs[i + 1] - xs[i], y1 - y0];
      out.push(q);
      return q;
    });
  }
  return out;
}
// boxes put together, and others taken out: { x, y, w, h, cut }. null when nothing is left, or it is in more than one piece
function shapeFrom(plus, minus = []) {
  const g = shapeGrid(plus, minus), left = new Set(), key = (i, j) => i + ',' + j;
  g.on.forEach((row, j) => row.forEach((v, i) => v && left.add(key(i, j))));
  if (!left.size) return null;
  const cells = [...left].map(k => k.split(',').map(Number)), next = [cells[0]];
  left.delete(key(...cells[0]));
  while (next.length) { const [i, j] = next.pop(); for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) if (left.delete(key(a, b))) next.push([a, b]); }
  if (left.size) return null;
  const x = Math.min(...cells.map(c => g.xs[c[0]])), y = Math.min(...cells.map(c => g.ys[c[1]])), x1 = Math.max(...cells.map(c => g.xs[c[0] + 1])), y1 = Math.max(...cells.map(c => g.ys[c[1] + 1]));
  const cut = boxesWhere(g, (i, j) => !g.on[j][i] && g.xs[i] >= x && g.xs[i] < x1 && g.ys[j] >= y && g.ys[j] < y1).map(([l, t, w, h]) => [l - x, t - y, w, h]);
  return { x, y, w: x1 - x, h: y1 - y, ...(cut.length ? { cut } : {}) };
}
// the boxes it is made of, from its own corner
function partsOf(a) { const g = shapeGrid([[0, 0, a.w, a.h]], a.cut || []); return boxesWhere(g, g.at); }
// and where they are on the plan
const areaPolys = a => (a.cut ? partsOf(a).map(([l, t, w, h]) => [[l, t], [l + w, t], [l + w, t + h], [l, t + h]].map(([x, y]) => turnedWith(a, [a.x + x, a.y + y]))) : [areaOutline(a)]);
// Its edges before any turn, from its own corner: { side, a, b }. `side` is the side of the floor it is on, and a to b goes round it clockwise
function areaEdges(a) {
  const g = shapeGrid([[0, 0, a.w, a.h]], a.cut || []), out = [], { xs, ys } = g;
  const run = (side, n, m, there, put) => { for (let i = 0; i < n; i++) for (let j = 0, from = -1; j <= m; j++) { const is = j < m && there(i, j); if (is && from < 0) from = j; else if (!is && from >= 0) { out.push({ side, ...put(i, from, j) }); from = -1; } } };
  run('top', ys.length - 1, xs.length - 1, (j, i) => g.at(i, j) && !g.at(i, j - 1), (j, p, q) => ({ a: [xs[p], ys[j]], b: [xs[q], ys[j]] }));
  run('bottom', ys.length - 1, xs.length - 1, (j, i) => g.at(i, j) && !g.at(i, j + 1), (j, p, q) => ({ a: [xs[q], ys[j + 1]], b: [xs[p], ys[j + 1]] }));
  run('left', xs.length - 1, ys.length - 1, (i, j) => g.at(i, j) && !g.at(i - 1, j), (i, p, q) => ({ a: [xs[i], ys[q]], b: [xs[i], ys[p]] }));
  run('right', xs.length - 1, ys.length - 1, (i, j) => g.at(i, j) && !g.at(i + 1, j), (i, p, q) => ({ a: [xs[i + 1], ys[p]], b: [xs[i + 1], ys[q]] }));
  return out;
}
// round the edge of it, for drawing before any turn (withTurn)
function shapePath(px, a) {
  const path = new Path2D(), left = areaEdges(a), to = ([x, y]) => [(a.x + x) * px, (a.y + y) * px];
  while (left.length) {
    let e = left.shift();
    path.moveTo(...to(e.a));
    for (;;) {
      const k = left.findIndex(q => q.a[0] === e.b[0] && q.a[1] === e.b[1]);
      if (k < 0) break;
      path.lineTo(...to(e.b));
      e = left.splice(k, 1)[0];
    }
    path.closePath();
  }
  return path;
}
const strokeShape = (G, px, a, out = 0) => withTurn(G, px, a, () => (a.cut ? G.stroke(shapePath(px, a)) : G.strokeRect(a.x * px - out, a.y * px - out, a.w * px + out * 2, a.h * px + out * 2)));
// With one piece more or less: what changes of the area, or null when it can't be. `box` is in its own squares, from its own corner
function reshaped(a, box, add) {
  const s = add ? shapeFrom([...partsOf(a), box]) : shapeFrom(partsOf(a), [box]);
  if (!s) return null;
  // the middle moves, and what is turned is turned about its middle
  const [mx, my] = turnedWith(a, [a.x + s.x + s.w / 2, a.y + s.y + s.h / 2]), fine = v => Math.round(v * 100) / 100;
  return { x: fine(mx - s.w / 2), y: fine(my - s.h / 2), w: s.w, h: s.h, cut: s.cut };
}
// Pulled bigger or smaller: a piece that is out of a corner stays out of that corner. null when a leg would be gone
function stretchedCut(a, w, h) {
  const along = (at, len, was, now) => (at === 0 && len === was ? [0, now] : at > 0 && at + len === was ? [at + now - was, len] : [at, len]);
  const cut = a.cut.map(([l, t, cw, ch]) => { const [x, W] = along(l, cw, a.w, w), [y, H] = along(t, ch, a.h, h); return [x, y, W, H]; });
  const kept = readCut(cut, w, h).cut;
  return kept && areaEdges({ ...a, w, h, cut: kept }).length === areaEdges(a).length ? kept : null;
}
// the walls of an inside of this shape: one square thick, just inside its edge
function shapeWalls(grid, a, margin, root = siteState()) {
  const { cols, rows, cells, cellSize } = grid, k = cellSize / root.grid.cellSize;
  const own = (x, y) => { const u = (x + 0.5 - margin) * k, v = (y + 0.5 - margin) * k; return u >= 0 && v >= 0 && u < a.w && v < a.h && notCut(a, a.x + u, a.y + v); };
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    let edge = false;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) edge = edge || !own(x + i, y + j);
    cells[y * cols + x] = own(x, y) ? (edge ? 2 : 1) : 0;
  }
}
