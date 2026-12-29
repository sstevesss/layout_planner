/* ===================== TRUE PLACES =====================
   A thing stands on squares: x, y, r. It may also have its true place, `m`: { x, y, from }. x and y are metres on its floor to the
   top left corner of its body's true box (02c-true-size.js), and `from` the squares it goes with: [x, y, r, cellSize, w, h].
   The squares win: once they are no longer those, `m` counts for nothing and is not saved. Nothing in the app makes one yet. */
const squaresFor = (it, t, cs) => {
  const xs = t.cells.map(c => c[0]), ys = t.cells.map(c => c[1]);
  return [it.x, it.y, it.r, cs, Math.max(...xs) - Math.min(...xs) + 1, Math.max(...ys) - Math.min(...ys) + 1];
};
// its `m`, if it has one that still goes with its squares and is within a square of where they put it. Otherwise null
function trueAt(it, t = typeOf(it), cs = state.grid.cellSize) {
  const m = it.m;
  if (!m || !it.placed || !t || !Number.isFinite(m.x) || !Number.isFinite(m.y) || !Array.isArray(m.from)) return null;
  const now = squaresFor(it, t, cs);
  if (m.from.length !== now.length || now.some((v, k) => v !== m.from[k])) return null;
  const boxes = trueBoxes(t, it, cs), x = Math.min(...boxes.map(b => b.x0)), y = Math.min(...boxes.map(b => b.y0));
  return Math.abs(m.x - x) <= cs + TRUE_NEAR && Math.abs(m.y - y) <= cs + TRUE_NEAR ? m : null;
}
const trueSaved = (it, t, cs) => { const m = it.m && trueAt(it, t, cs); return m ? { m: { x: m.x, y: m.y, from: m.from.slice() } } : {}; };
// give it this one, or none if it does not go with its squares. An `m` is never changed, only replaced: saved layouts share them
function takeTrue(it, m, t, cs) {
  if (m) it.m = m;
  if (it.m && (!m || !trueAt(it, t, cs))) delete it.m;
}
// say where it truly is, in metres, on the squares it has now. False if that is not where they are
function setTrueAt(it, x, y, t = typeOf(it), cs = state.grid.cellSize) {
  takeTrue(it, { x: Math.round(x * 1e6) / 1e6, y: Math.round(y * 1e6) / 1e6, from: squaresFor(it, t, cs) }, t, cs);
  return !!it.m;
}
