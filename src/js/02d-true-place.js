/* ===================== TRUE PLACES =====================
   A thing stands on squares: x, y, r. It may also have its true place, `m`: { x, y, from, a }. x and y are metres on its floor to the
   top left corner of its body's true box (02c-true-size.js), and `from` the squares it goes with: [x, y, r, cellSize, w, h].
   `a` is only there for a thing at an angle: how many degrees it is tilted from its quarter turn (02e-angles.js).
   The squares win: once they are no longer those, `m` counts for nothing and is not saved. */
const squaresFor = (it, t, cs) => {
  const xs = t.cells.map(c => c[0]), ys = t.cells.map(c => c[1]);
  return [it.x, it.y, it.r, cs, Math.max(...xs) - Math.min(...xs) + 1, Math.max(...ys) - Math.min(...ys) + 1];
};
// its `m`, if it has one that still goes with its squares and is within a square of where they put it. Otherwise null
function trueAt(it, t = typeOf(it), cs = state.grid.cellSize) {
  const m = it.m;
  if (!m || !it.placed || !t || !Number.isFinite(m.x) || !Number.isFinite(m.y) || !Array.isArray(m.from) || (m.a !== undefined && !(Math.abs(m.a) <= TILT_MAX))) return null;
  const now = squaresFor(it, t, cs);
  if (m.from.length !== now.length || now.some((v, k) => v !== m.from[k])) return null;
  const boxes = trueBoxes(t, it, cs), x = Math.min(...boxes.map(b => b.x0)), y = Math.min(...boxes.map(b => b.y0));
  return Math.abs(m.x - x) <= cs + TRUE_NEAR && Math.abs(m.y - y) <= cs + TRUE_NEAR ? m : null;
}
const trueSaved = (it, t, cs) => { const m = it.m && trueAt(it, t, cs); return m ? { m: { x: m.x, y: m.y, from: m.from.slice(), ...(m.a ? { a: m.a } : {}) } } : {}; };
// give it this one, or none if it does not go with its squares. An `m` is never changed, only replaced: saved layouts share them
function takeTrue(it, m, t, cs) {
  if (m) it.m = m;
  if (it.m && (!m || !trueAt(it, t, cs))) delete it.m;
}
// say where it truly is, in metres, on the squares it has now. False if that is not where they are
function setTrueAt(it, x, y, t = typeOf(it), cs = state.grid.cellSize, a = 0) {
  takeTrue(it, { x: Math.round(x * 1e6) / 1e6, y: Math.round(y * 1e6) / 1e6, from: squaresFor(it, t, cs), ...(a ? { a } : {}) }, t, cs);
  return !!it.m;
}

/* ---------- the one way to change where a thing stands ---------- */
/* Every change to an instance's x, y or r goes through here (tests/exact.py looks for any that do not). Set `placed` separately.
   On the floor and moved by whole squares it keeps how far off them it truly stood, and its angle. Given another quarter turn it keeps its
   tilt and goes by its squares; reshaped or fresh from put aside it only goes by its squares. `m`: the true place it had there, as a saved layout kept it, or null for none */
function putAt(it, x, y, r, m) {
  const at = m === undefined && it.m ? trueAt(it) : null, had = r === it.r ? at : null, tilt = !had && at && at.a, dx = x - it.x, dy = y - it.y;
  it.x = x; it.y = y; it.r = r;
  if (tilt) { const b = trueBoxes(typeOf(it), it, state.grid.cellSize); setTrueAt(it, Math.min(...b.map(q => q.x0)), Math.min(...b.map(q => q.y0)), typeOf(it), state.grid.cellSize, tilt); }
  else if (!had) takeTrue(it, m);
  else if (dx || dy) setTrueAt(it, had.x + dx * state.grid.cellSize, had.y + dy * state.grid.cellSize, typeOf(it), state.grid.cellSize, had.a);
  return it;
}
// to try a thing somewhere and then have it back exactly as it was
const whereIs = it => ({ x: it.x, y: it.y, r: it.r, placed: it.placed, m: it.m || null });
function putBack(it, was) { it.placed = was.placed; putAt(it, was.x, was.y, was.r, was.m); }
