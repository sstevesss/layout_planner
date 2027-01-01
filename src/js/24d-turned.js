/* ===================== AREAS THAT ARE TURNED =====================
   An area on the traffic plan, a building too, may have `turn`: degrees clockwise about the middle of its box x, y, w, h. Without one it is
   the box. The inside of a building keeps its own square grid, which turns with it. Points here are in the squares of the site. */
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
const areasMeet = (a, b) => (a.cut || b.cut ? areaPolys(a).some(p => areaPolys(b).some(q => polysMeet(p, q, 1e-3))) : a.turn || b.turn ? polysMeet(areaOutline(a), areaOutline(b), 1e-3) : a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h);
// a piece cut out of b, as an area of its own: it is turned about the middle of b
function cutTurn(b, l, t, w, h) { if (!b.turn) return {}; const [x, y] = turnedWith(b, [b.x + l + w / 2, b.y + t + h / 2]); return { x: x - w / 2, y: y - h / 2, turn: b.turn }; }
// all of a inside b
const areaWithin = (a, b) => (b.cut && b.cut.some(([l, t, w, h]) => areasMeet(a, { x: b.x + l, y: b.y + t, w, h, ...cutTurn(b, l, t, w, h) })) ? false : a.turn || b.turn ? areaOutline(a).every(p => { const [x, y] = unturned(b, p); return x >= b.x - 1e-6 && y >= b.y - 1e-6 && x <= b.x + b.w + 1e-6 && y <= b.y + b.h + 1e-6; }) : boxInside(a, b));
// do they overlap or touch?
const areasTouch = (a, b) => (a.cut || b.cut ? areaPolys(a).some(p => areaPolys(b).some(q => polyDepth(p, q) >= -0.01)) : a.turn || b.turn ? polyDepth(areaOutline(a), areaOutline(b)) >= -0.01 : a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h);
// is a point in an area, or no more than m squares past one of its sides?
function byArea(a, [px, py], m) { const [x, y] = unturned(a, [px, py]); if (a.cut) return partsOf(a).some(([l, t, w, h]) => x >= a.x + l - m && x <= a.x + l + w + m && y >= a.y + t - m && y <= a.y + t + h + m); return x >= a.x - m && x <= a.x + a.w + m && y >= a.y - m && y <= a.y + a.h + m; }
// is a square in an area, or beside it?
const besideArea = (a, x, y) => (a.turn || a.cut ? byArea(a, [x + 0.5, y + 0.5], 0.75) : x >= a.x - 1 && y >= a.y - 1 && x <= a.x + a.w && y <= a.y + a.h);
// A box w by h turned a quarter can end half way between squares. It goes one way when it stands and back when it lies, so that turning on does not creep
const onSquare = (v, w, h) => (w > h && Math.abs(v - Math.floor(v) - 0.5) < 1e-6 ? Math.floor(v) : Math.round(v));
// moved so that what is turned a quarter lies on the grid like anything else
function onGridTurned(a) {
  if (a.turn % 90) return a;
  const r = areaRound(a);
  return { ...a, x: a.x + onSquare(r.x, r.w, r.h) - r.x, y: a.y + onSquare(r.y, r.w, r.h) - r.y };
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
