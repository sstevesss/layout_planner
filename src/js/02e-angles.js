/* ===================== ANYTHING AT ANY ANGLE =====================
   A thing keeps its nearest quarter turn, `r`, and its true place `m` (02d-true-place.js) may have `a`: a tilt in degrees clockwise,
   from over -45 to 45, about the middle of its true box. m.x and m.y are the corner of that box before the tilt.
   Everything here is in squares. Outlines are lists of corners [x, y] going round one way, and never bend inwards. */
const TILT_MAX = 45, TILT_NEAR = 0.01;
const cleanTilt = a => { const v = Math.round(((+a || 0) % 360) * 100) / 100; return Math.abs(v) < TILT_NEAR ? 0 : v; };
// any angle as a quarter turn and what is left: 100 is one turn and 10, 80 one turn and -10
function turnAndTilt(deg) {
  const d = (((+deg || 0) % 360) + 360) % 360, r = Math.floor((d + TILT_MAX - 1e-9) / 90) % 4, a = d - r * 90;
  return { r, a: cleanTilt(a > 180 ? a - 360 : a) };
}
// how far it is tilted where it is, or where `p` says it is
function tiltOf(it, p = it) {
  if (!p || !p.m || !p.m.a) return 0;
  return trueAt({ x: p.x, y: p.y, r: p.r, m: p.m, placed: true }, typeOf(it)) ? p.m.a : 0;
}
const angleOf = it => ((it.r * 90 + tiltOf(it)) % 360 + 360) % 360;

/* ---------- outlines ---------- */
function turnPoint([x, y], [cx, cy], a) {
  const s = Math.sin(a * Math.PI / 180), c = Math.cos(a * Math.PI / 180), dx = x - cx, dy = y - cy;
  return [cx + dx * c - dy * s, cy + dx * s + dy * c];
}
const boxPoly = ([x0, y0, x1, y1]) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const polyOfBox = b => (b[0] === b[2] && b[1] === b[3] ? [[b[0], b[1]]] : boxPoly(b));   // a point is an outline of one corner
const polyRound = P => { const xs = P.map(p => p[0]), ys = P.map(p => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
const shiftPoly = (P, dx, dy) => P.map(([x, y]) => [x + dx, y + dy]);
// how far two outlines are into each other, the shortest way out: 0 or less when they are clear of each other
function polyDepth(P, Q) {
  let least = Infinity;
  for (const S of [P, Q]) for (let i = 0; i < S.length; i++) {
    const [ax, ay] = S[i], [bx, by] = S[(i + 1) % S.length], len = Math.hypot(bx - ax, by - ay);
    if (len < 1e-9) continue;
    const nx = (by - ay) / len, ny = (ax - bx) / len;
    let p0 = Infinity, p1 = -Infinity, q0 = Infinity, q1 = -Infinity;
    for (const [x, y] of P) { const v = x * nx + y * ny; if (v < p0) p0 = v; if (v > p1) p1 = v; }
    for (const [x, y] of Q) { const v = x * nx + y * ny; if (v < q0) q0 = v; if (v > q1) q1 = v; }
    least = Math.min(least, p1 - q0, q1 - p0);
    if (least <= 0) return least;
  }
  return least;
}
const polysMeet = (P, Q, near = 1e-6) => polyDepth(P, Q) > near;
// the part of P inside a box
function polyInBox(P, x0, y0, x1, y1) {
  let out = P;
  for (const [k, v, keep] of [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]]) {
    const from = out;
    out = [];
    for (let i = 0; i < from.length; i++) {
      const a = from[i], b = from[(i + 1) % from.length], da = (a[k] - v) * keep, db = (b[k] - v) * keep;
      if (da >= 0) out.push(a);
      if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    if (out.length < 3) return [];
  }
  return out;
}
// the gap between two outlines, { gap, from, to } as boxGap gives it. Overlapping, gap is below 0
function polyGap(P, Q) {
  const deep = P.length > 2 && Q.length > 2 ? polyDepth(P, Q) : P.length > 2 && !fromPolys([P], ...Q[0]) || Q.length > 2 && !fromPolys([Q], ...P[0]) ? 1e-6 : 0;
  const mid = L => [L.reduce((s, p) => s + p[0], 0) / L.length, L.reduce((s, p) => s + p[1], 0) / L.length];
  if (deep > 1e-9) return { gap: -deep, from: mid(P), to: mid(Q) };
  let best = null;
  const toSide = (p, a, b, back) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0, q = [a[0] + dx * t, a[1] + dy * t], gap = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (!best || gap < best.gap - 1e-12) best = back ? { gap, from: q, to: p } : { gap, from: p, to: q };
  };
  for (const p of P) for (let i = 0; i < Q.length; i++) toSide(p, Q[i], Q[(i + 1) % Q.length], false);
  for (const q of Q) for (let i = 0; i < P.length; i++) toSide(q, P[i], P[(i + 1) % P.length], true);
  return best;
}
// how far a point is from outlines: 0 on or in one
function fromPolys(polys, x, y) {
  return Math.min(...polys.map(P => {
    let inside = true, near = Infinity;
    for (let i = 0; i < P.length; i++) {
      const [ax, ay] = P[i], [bx, by] = P[(i + 1) % P.length], dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
      if (dx * (y - ay) - dy * (x - ax) < 0) inside = false;
      const s = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
      near = Math.min(near, Math.hypot(x - ax - dx * s, y - ay - dy * s));
    }
    return inside ? 0 : Math.max(1e-9, near);
  }));
}
// the squares outlines touch by more than a millimetre
function squaresUnderPolys(polys, near = 1e-3 / state.grid.cellSize) {
  const out = [], seen = new Set();
  for (const P of polys) {
    const [x0, y0, x1, y1] = polyRound(P);
    for (let y = Math.floor(y0 + near); y < y1 - near; y++) for (let x = Math.floor(x0 + near); x < x1 - near; x++) {
      const k = x + ',' + y;
      if (!seen.has(k) && polysMeet(P, [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]], near)) { seen.add(k); out.push([x, y]); }
    }
  }
  return out;
}

/* ---------- for the checks ---------- */
// takenUp for a tilted thing: outlines in place of boxes. What a wall cuts off is left out of `at`, and only the squares in `at` are looked at
function takenTilted(t, ro, x, y, stops, bySquares) {
  const from = l => l.map(([a, b]) => [x + a, y + b]), part = (list, polys) => (list.length ? { at: from(list), boxes: null, X: x, Y: y, ...(bySquares ? {} : { polys }) } : NOTHING);
  return {
    body: part(ro.cells, ro.polys.body), access: t.access.length ? part(ro.access, ro.polys.access) : NOTHING,
    danger: part(ro.danger.length ? core.clipReach(ro, x, y, stops) : ro.danger, ro.polys.danger), room: part(ro.room, ro.polys.room),
    own: bySquares ? NEVER : (a, b) => ro.set.has((a - x) + ',' + (b - y)),
  };
}
// meetIn when either is tilted
function polysMeetIn(A, B, x, y, near) {
  const inHere = S => (S.polys ? S.polys.map(P => polyInBox(P, x - S.X, y - S.Y, x + 1 - S.X, y + 1 - S.Y)).filter(P => P.length).map(P => shiftPoly(P, S.X, S.Y))
    : S.boxes ? S.boxes.map(b => [Math.max(b[0] + S.X, x), Math.max(b[1] + S.Y, y), Math.min(b[2] + S.X, x + 1), Math.min(b[3] + S.Y, y + 1)]).filter(b => b[2] - b[0] > near && b[3] - b[1] > near).map(boxPoly)
    : [boxPoly([x, y, x + 1, y + 1])]);
  const b = inHere(B);
  return b.length > 0 && inHere(A).some(P => b.some(Q => polysMeet(P, Q, near)));
}

/* ---------- the shape of a tilted thing ---------- */
const tilted = new WeakMap();   // by the turn it is tilted from
/* As one turn from getRots, for a thing tilted by a and standing `off` its squares: the same fields, with squares its turned outlines touch,
   counted from x, y as ever, so some are below 0. `polys` has the outlines themselves, from x, y too */
function tiltedShape(t, ro, a, off) {
  let had = tilted.get(ro);
  if (!had) tilted.set(ro, had = new Map());
  const sh = trueShape(t, ro), key = [a, off[0].toFixed(5), off[1].toFixed(5), sh.box.join(), sh.reach ? sh.reach.join() : ''].join('|');
  let s = had.get(key);
  if (s) return s;
  if (had.size > 300) had.clear();
  const [x0, y0, x1, y1] = sh.box, mid = [(x0 + x1) / 2, (y0 + y1) / 2];
  const turned = boxes => boxes.map(b => shiftPoly(boxPoly(b).map(p => turnPoint(p, mid, a)), off[0], off[1]));
  const polys = {
    body: turned(sh.boxes), access: turned(hug(sh, ro, boxesOf(ro.access))), danger: turned(hug(sh, ro, boxesOf(ro.danger))),
    room: turned(hugRoom(sh, ro, boxesOf(ro.room))), wall: turned(hug(sh, ro, boxesOf(ro.wall))),
  };
  const cells = squaresUnderPolys(polys.body), set = new Set(cells.map(String)), rest = (list, not) => squaresUnderPolys(list).filter(q => !not.has(String(q)));
  // where people stand all round it, for a thing with no working space of its own
  const round = () => { const out = new Map(); for (const [x, y] of cells) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (x + dx) + ',' + (y + dy); if (!set.has(k)) out.set(k, [x + dx, y + dy]); } return [...out.values()]; };
  const access = ro.explicit ? rest(polys.access, set) : round(), inUse = new Set([...set, ...(ro.explicit ? access.map(String) : [])]);
  const danger = rest(polys.danger, inUse), room = rest(polys.room, set);
  let stand = null;
  if (ro.explicit && access.length) {
    const n = polys.access.flat(), cx = n.reduce((v, p) => v + p[0], 0) / n.length - 0.5, cy = n.reduce((v, p) => v + p[1], 0) / n.length - 0.5;
    stand = [access.slice().sort((p, q) => Math.hypot(p[0] - cx, p[1] - cy) - Math.hypot(q[0] - cx, q[1] - cy))[0]];
  }
  const ends = danger.length ? [Math.min(...danger.map(c => c[0])), Math.min(...danger.map(c => c[1])), Math.max(...danger.map(c => c[0])) + 1, Math.max(...danger.map(c => c[1])) + 1] : null;
  s = { cells, access, danger, room, wall: rest(polys.wall, set), set, w: ro.w, h: ro.h, explicit: ro.explicit, stand, dbox: ends, turn: ro.turn, tilt: a, polys, base: ro,
    round: polyRound(polys.body.flat()), dangerEdges: edgesOf(danger), roomEdges: edgesOf(room), wallEdges: [] };
  had.set(key, s);
  return s;
}
// the shape of a thing where it is, or where `p` says: one of its quarter turns, or a tilted one
function shapeOf(it, p = it, t = typeOf(it)) {
  const rots = getRots(t), ro = rots[Math.min(p.r, rots.length - 1)] || rots[0], a = p.m && p.m.a ? tiltOf(it, p) : 0;
  return a ? tiltedShape(t, ro, a, offSquares(it, t, p)) : ro;
}
// The same squares as a turn from getRots for the optimiser, which reads `ends` to keep it on the drawing
const turnFor = ro => ({ cells: ro.cells, access: ro.access, w: ro.w, h: ro.h, explicit: ro.explicit, stand: ro.stand, wall: [], danger: ro.danger, dbox: ro.dbox, room: ro.room, ends: endsOf(ro.cells) });
const endsOf = l => [Math.min(...l.map(c => c[0])), Math.min(...l.map(c => c[1])), Math.max(...l.map(c => c[0])) + 1, Math.max(...l.map(c => c[1])) + 1];
/* What a search or a figure gives back for one thing, as a place for a layout. One that has not moved keeps its true place and its angle.
   `stood` is P.stood: where the things with a true place were, { x, y, r, turn, m }, turn as the search numbers it */
function foundAt(stood, id, x, y, r) {
  const s = stood && stood[id];
  return s && s.x === x && s.y === y && s.turn === r ? { x, y, r: s.r, m: s.m } : { x, y, r };
}
// Put a thing at an exact place and angle: x, y in metres to the middle of its body, deg clockwise from how it stands unturned
function putAtAngle(it, x, y, deg, inLine = false) {
  const t = typeOf(it), cs = state.grid.cellSize, rots = getRots(t);
  let { r, a } = turnAndTilt(deg);
  if (t.rotate === false) r = a = 0;
  if (t.placement === 'wall' && !inLine && !wallLines().length) a = 0;   // painted walls are square to the grid
  if (r >= rots.length) r %= rots.length;   // the same either way round
  const b = trueBoxes(t, { x: 0, y: 0, r }, cs), x0 = Math.min(...b.map(q => q.x0)), y0 = Math.min(...b.map(q => q.y0)), w = Math.max(...b.map(q => q.x1)) - x0, h = Math.max(...b.map(q => q.y1)) - y0;
  const X = x - w / 2, Y = y - h / 2;
  it.placed = true;
  putAt(it, Math.round((X - x0) / cs), Math.round((Y - y0) / cs), r);
  setTrueAt(it, X, Y, t, cs, a);
  // exactly on its squares and square to them: nothing more to keep
  const off = offSquares(it, t);
  if (it.m && !it.m.a && Math.hypot(off[0], off[1]) * cs < 1e-3) delete it.m;
  return it;
}
// the box round its body before its tilt, in squares
function squareBox(it) {
  const t = typeOf(it), ro = getRots(t)[it.r] || getRots(t)[0], [a, b, c, d] = trueShape(t, ro).box, off = offSquares(it, t), x = it.x + off[0], y = it.y + off[1];
  return [x + a, y + b, x + c, y + d];
}
// the middle of its body, in metres
function middleOf(it) {
  const [a, b, c, d] = squareBox(it), cs = state.grid.cellSize;
  return [(a + c) / 2 * cs, (b + d) / 2 * cs];
}

/* ---------- moving, turning and changing one ---------- */
// How a thing would be with turn r: { ro, off }, for trying a place out. It keeps its tilt, as putAt has it
function turnedShape(it, r) {
  const t = typeOf(it), rots = getRots(t), ro = rots[r] || rots[0];
  if (r === it.r) return { ro: shapeOf(it), off: offSquares(it, t) };
  const a = tiltOf(it);
  return { ro: a ? tiltedShape(t, ro, a, NOT_OFF) : ro, off: NOT_OFF };
}
// Changes a kind of thing, and has each of that kind at an angle stay at it, about the same middle
function keepAngles(typeId, change) {
  const all = state.instances.filter(i => i.typeId === typeId && i.placed && tiltOf(i)).map(i => [i, middleOf(i), angleOf(i)]);
  change();
  for (const [i, at, deg] of all) if (typeOf(i)) putAtAngle(i, ...at, deg);
}

/* ---------- gaps ----------
   What looks at things a row at a time gets a tilted one in strips, each as wide as the outline gets within it, so its corners are exact */
const STRIPS = 24;
function stripsOf(ro) {
  if (ro.strips) return ro.strips;
  const [x0, y0, x1, y1] = ro.round, out = [], n = Math.max(STRIPS, Math.ceil(y1 - y0) * 4);
  const cuts = [...new Set([...Array.from({ length: n + 1 }, (_, k) => y0 + (y1 - y0) * k / n), ...Array.from({ length: Math.ceil(y1) - Math.floor(y0) + 1 }, (_, k) => Math.floor(y0) + k)])].filter(v => v >= y0 && v <= y1).sort((a, b) => a - b);
  for (const P of ro.polys.body) for (let k = 1; k < cuts.length; k++) if (cuts[k] - cuts[k - 1] > 1e-9) {
    const part = polyInBox(P, x0 - 1, cuts[k - 1], x1 + 1, cuts[k]);
    if (part.length) { const [a, , c] = polyRound(part); if (c - a > 1e-9) out.push([a, cuts[k - 1], c, cuts[k]]); }
  }
  return (ro.strips = out);
}
// the outlines of a thing on the drawing, { ro, x, y } and the rest as itemsFor gives them
const outlinesOf = o => (o.ro.polys ? o.ro.polys.body.map(P => shiftPoly(P, o.x, o.y)) : null);
// `shortest` for outlines. A and B are lists of outlines, a point being one of one corner
function shortestOutline(A, B) {
  let best = null;
  for (const P of A) for (const Q of B) { const q = polyGap(P, Q); if (!best || q.gap < best.gap) best = q; }
  const at = p => ({ x: p[0], y: p[1] });
  return { d: Math.max(0, best.gap), over: best.gap < -1e-6, a: at(best.from), b: at(best.to) };
}
// between the boxes round two things, as rules are measured, or the outlines when either is at an angle
const apartBy = (p, q) => (p.ro.polys || q.ro.polys ? shortestOutline(outlinesOf(p) || [boxPoly(bodyRound(p))], outlinesOf(q) || [boxPoly(bodyRound(q))]) : shortest([bodyRound(p)], [bodyRound(q)]));

/* ---------- drawing ---------- */
// Runs `draw` with the canvas turned as the thing is, so everything drawn square comes out at its angle. `off` as in drawShape's caller
function atTilt(t, ro, x, y, draw) {
  const [x0, y0, x1, y1] = trueShape(t, ro.base).box, X = (x + (x0 + x1) / 2) * PX, Y = (y + (y0 + y1) / 2) * PX;
  g.save();
  g.translate(X, Y); g.rotate(ro.tilt * Math.PI / 180); g.translate(-X, -Y);
  tilting = true;
  try { draw(ro.base); } finally { tilting = false; g.restore(); }
}
// The same for something a wall may cut off: only the squares of `on`, which are counted from x, y, are drawn on. All of them when it is null
function tiltedOn(on, x, y, draw) {
  g.save();
  if (on) { g.beginPath(); for (const [a, b] of on) g.rect((x + a) * PX, (y + b) * PX, PX, PX); g.clip(); }
  try { draw(); } finally { g.restore(); }
}

/* ---------- a copy from before ----------
   The first time a project is saved with something at an angle in it, it is also kept as it was, for going back to an earlier version */
const OLDER_PREFIX = '5s-layout-older-';
const outlined = o => { if (laterVehicles(o.traffic)) return 8; const all = (o.traffic && o.traffic.areas) || [], turned = all.filter(a => a.turn); return all.some(a => a.cut) ? 5 : turned.some(a => !SOLID_KINDS.includes(a.kind)) ? 4 : turned.length || (o.zones || []).some(z => z.box) ? 3 : 0; };
const fenced = g => (g && g.paths && g.paths.length ? 7 : ((g && g.lines) || []).some(l => l.fence) ? 6 : 0);
const needsOf = o => Math.max(o.ground || ((o.traffic && o.traffic.areas) || []).length > 80 || ((o.traffic && o.traffic.barriers) || []).length > 60 ? 10 : 0, o.marks ? 9 : 0, fenced(o.grid), outlined(o), wishNeeds(o), ...(o.snapshots || []).map(s => (s.kept ? Math.max(fenced(s.kept), outlined(s.kept), wishNeeds(s.kept)) : 0)), ...(o.instances || []).map(i => (i.m ? (i.m.a ? 2 : 1) : 0)), ...(o.snapshots || []).flatMap(s => Object.values(s.pos || {}).map(p => (p.m ? (p.m.a ? 2 : 1) : 0))), ...(o.places || []).flatMap(p => p.storeys.map(f => needsOf(f.floor))));
function keepOlder(id, before, data) {
  if (!(data.needs >= 2) || !before || before.bad || before.newer || (before.data.needs || 0) >= data.needs || !objectsIn(before.data) || readKey(OLDER_PREFIX + id) !== null) return;
  try { localStorage.setItem(OLDER_PREFIX + id, JSON.stringify(before.data)); } catch (e) {}   // no room: the project itself comes first
}
function copyOlder(id) {
  let data = null;
  try { data = JSON.parse(readKey(OLDER_PREFIX + id)); } catch (e) {}
  if (!data) return renderProjects();
  data.name = nameIn(data) + ' (before angles)';
  const r = storeProject(newId(), data);
  renderProjects();
  toast(r.status === 'fail' ? 'No room to keep the copy. It will be gone when this tab closes.' : `Brought back as “${data.name}”`);
}
