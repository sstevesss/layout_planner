/* ===================== AREAS THAT ARE TURNED =====================
   A building or solid obstacle on the site may have `turn`: degrees clockwise about the middle of its box x, y, w, h. Without one it is
   the box. Its inside keeps its own square grid, which turns with it. Points here are in the squares of the site. */
const midOf = a => [a.x + a.w / 2, a.y + a.h / 2];
const cleanTurn = v => { const d = Math.round((((+v || 0) % 360) + 540) % 360 * 100) / 100 - 180; return d === -180 ? 180 : d || 0; };
// a point as it would be if the area were not turned, and back
const unturned = (a, p) => (a.turn ? turnPoint(p, midOf(a), -a.turn) : p);
const turnedWith = (a, p) => (a.turn ? turnPoint(p, midOf(a), a.turn) : p);
const areaOutline = a => [[a.x, a.y], [a.x + a.w, a.y], [a.x + a.w, a.y + a.h], [a.x, a.y + a.h]].map(p => turnedWith(a, p));
// the upright box round it
function areaRound(a) {
  if (!a.turn) return a;
  const [x0, y0, x1, y1] = polyRound(areaOutline(a)).map(v => Math.round(v * 1e6) / 1e6);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
const areasMeet = (a, b) => (a.turn || b.turn ? polysMeet(areaOutline(a), areaOutline(b), 1e-3) : a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h);
// all of a inside b
const areaWithin = (a, b) => (a.turn || b.turn ? areaOutline(a).every(p => { const [x, y] = unturned(b, p); return x >= b.x - 1e-6 && y >= b.y - 1e-6 && x <= b.x + b.w + 1e-6 && y <= b.y + b.h + 1e-6; }) : boxInside(a, b));
// moved so that what is turned a quarter lies on the grid like anything else
function onGridTurned(a) {
  if (!a.turn || a.turn % 90) return a;
  const r = areaRound(a);
  return { ...a, x: a.x + Math.round(r.x) - r.x, y: a.y + Math.round(r.y) - r.y };
}
// draw something of an area as if it were not turned
function withTurn(G, px, a, fn) {
  if (!a.turn) return fn();
  const [x, y] = midOf(a);
  G.save(); G.translate(x * px, y * px); G.rotate(a.turn * Math.PI / 180); G.translate(-x * px, -y * px);
  try { return fn(); } finally { G.restore(); }
}
// how far along a building's door, and how far off its wall, a point on the site is, in squares
function byDoor(d, x, y) {
  const [px, py] = d.turned ? unturned(d.turned, [x, y]) : [x, y], at = d.at;
  return d.flat ? [px - at[0], py - at[1]] : [py - at[1], px - at[0]];
}
