/* ===================== BAYS AT ANY PLACE AND ANGLE =====================
   A bay is a number in the squares of grid.zones, and nothing else while it lies on the grid. One that is turned, or off the grid, has its
   exact box as well: `box` on its entry in state.zones, { x, y, w, h, turn } in squares (24d-turned.js). Its squares are then those with
   their middle in the box, so whatever goes by squares (better layouts, job stops) goes on as before. What must be exact goes by the box.
   Painting over one makes it squares again. */
const BAY_LEAST = 0.2;   // metres
const zoneOf = id => state.zones[zoneIndex(id) - 1];
const plainBox = b => !b.turn && [b.x, b.y, b.w, b.h].every(Number.isInteger);
// half a turn is none, and a quarter is the box the other way round. What is a hair off the grid is on it
function tidyBox(b) {
  let turn = cleanTurn(b.turn), q = b;
  if (Math.abs(turn) === 90) { q = areaRound({ ...b, turn }); turn = 0; } else if (turn === 180) turn = 0;
  const fine = v => { const n = Math.round(v); return !turn && Math.abs(v - n) < 1e-4 ? n : Math.round(v * 1e6) / 1e6; };
  return { x: fine(q.x), y: fine(q.y), w: fine(q.w), h: fine(q.h), ...(turn ? { turn } : {}) };
}
// from a file: a box, or nothing
const readBox = b => (b && ['x', 'y', 'w', 'h'].every(k => Number.isFinite(b[k]) && Math.abs(b[k]) < 1e4) && b.w > 0 && b.h > 0 && (b.turn === undefined || Number.isFinite(b.turn)) ? (q => (plainBox(q) ? {} : { box: q }))(tidyBox(b)) : {});
// is a point in the box? Of two side by side it is in one only
const inBox = (b, p) => { const [x, y] = unturned(b, p), e = 1e-5; return x >= b.x - e && y >= b.y - e && x < b.x + b.w - e && y < b.y + b.h - e; };
function boxSquares(b) {
  const r = areaRound(b), out = [];
  for (let y = Math.floor(r.y); y < r.y + r.h; y++) for (let x = Math.floor(r.x); x < r.x + r.w; x++) if (inBox(b, [x + 0.5, y + 0.5])) out.push([x, y]);
  return out;
}
// the box a bay is, or null for one painted in another shape
function bayShape(id) {
  const z = zoneOf(id), b = z && (z.box || bayBoxOf({ kind: 'zone', id }));
  return !b ? null : z.box || (baySquares(id).length === b.w * b.h ? { x: b.x, y: b.y, w: b.w, h: b.h } : null);
}
// may a bay be exactly here? On the drawing, on floor, clear of other bays and of walls. `own` has the numbers of bays that don't count
function boxFits(b, own = new Set()) {
  const { cols, rows, zones, cellSize } = state.grid, r = areaRound(b), e = 1e-4, P = areaOutline(b), squares = boxSquares(b);
  if (r.x < -e || r.y < -e || r.x + r.w > cols + e || r.y + r.h > rows + e || !squares.length) return false;
  if (wallLines().some(l => polysMeet(P, lineOutline(l), 5e-3 / cellSize))) return false;
  return squares.every(([x, y]) => { const k = y * cols + x, v = floorUnder(k); return v && v !== 2 && (!zones[k] || own.has(zones[k])); });
}
// the squares of a bay as they should be, and its box if it needs one
function layBay(id, box, squares = boxSquares(box)) {
  const k = zoneIndex(id), z = zoneOf(id), { cols, zones } = state.grid;
  zones.forEach((v, i) => { if (v === k) zones[i] = 0; });
  for (const [x, y] of squares) zones[y * cols + x] = k;
  if (!box || plainBox(box)) delete z.box; else z.box = box;
}
// painted over, or more of it painted: from now on it is its squares. `was` has the squares before
function baysPainted(was) {
  state.zones.forEach((z, i) => { if (z.box && state.grid.zones.some((v, k) => (v === i + 1) !== (was[k] === i + 1))) delete z.box; });
}
// where something in a box goes when the box goes from a to b, turned by deg
function goneWith(it, a, b, deg) {
  const cs = state.grid.cellSize, p = turnPoint(middleOf(it).map(v => v / cs), midOf(a), deg), [ax, ay] = midOf(a), [bx, by] = midOf(b);
  return placeAtAngle(it, (p[0] + bx - ax) * cs, (p[1] + by - ay) * cs, angleOf(it) + deg);
}
// is all of a thing in the box? `body` is what takenUp says of it
function bodyInBox(body, b) {
  const at = body.polys ? body.polys.flatMap(P => shiftPoly(P, body.X, body.Y)) : body.boxes ? body.boxes.flatMap(q => shiftPoly(boxPoly(q), body.X, body.Y)) : body.at.flatMap(([x, y]) => boxPoly([x, y, x + 1, y + 1]));
  const e = 2e-3 / state.grid.cellSize;
  return at.length > 0 && at.every(p => { const [x, y] = unturned(b, p); return x >= b.x - e && y >= b.y - e && x <= b.x + b.w + e && y <= b.y + b.h + e; });
}
const boxWords = b => { const m = state.grid.cellSize; return `${fmtM(b.w * m)} × ${fmtM(b.h * m)} m${b.turn ? ' · ' + tiltWords(b.turn) : ''}`; };
