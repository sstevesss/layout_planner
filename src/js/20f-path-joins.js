/* ===================== WALKWAYS THAT JOIN =====================
   Two walkways are joined where a point of one lies on the middle line of the other. Nothing more is saved about it, so a file with joins
   opens in any version that has walkways. Whoever changes one asks joinedTo() first what goes with it, and calls bringJoined() after:
   an end stays at the same part of the run or bend it is on, and two that share an end go on sharing it */
const PATH_ON = 2e-3;   // points are kept to the millimetre

/* The nearest place on the middle line of walkway p: { at, d, run, k } on a straight run, k being how much of the way from its first point to
   its second, or { at, d, corner, k } on a bend, k being how much of the bend */
function nearPath(p, at) {
  const corners = pathCorners(p), n = p.pts.length - 1;
  let best = null;
  const take = (q, where) => { const d = farApart(q, at); if (!best || d < best.d - 1e-9) best = { at: q, d, ...where }; };
  pathRuns(p, corners).forEach((r, run) => {
    if (r.long < -1e-9) return;
    const s = between((at[0] - r.a[0]) * r.u[0] + (at[1] - r.a[1]) * r.u[1], 0, Math.max(0, r.long));
    take([r.a[0] + r.u[0] * s, r.a[1] + r.u[1] * s], { run, u: r.u, k: ((corners.get(run)?.cut || 0) + s) / (farApart(p.pts[run], p.pts[run + 1]) || 1) });
  });
  for (const [corner, q] of corners) if (q.bend && corner < n) {
    const { o, from } = bendOf(q), turn = ((Math.atan2(at[1] - o[1], at[0] - o[0]) - from) * q.side % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI, k = between(turn / q.turn, 0, 1);
    take(onBend(q, k), { corner, k, u: [0, 1].map(j => q.u[j] * (1 - k) + q.v[j] * k) });
  }
  return best;
}
// the middle of the circle a round corner is part of, and where on it the bend starts
function bendOf({ c, u, side, bend, cut }) {
  const nx = -u[1] * side, ny = u[0] * side;
  return { o: [c[0] - u[0] * cut + nx * bend, c[1] - u[1] * cut + ny * bend], from: Math.atan2(-ny, -nx) };
}
const onBend = (q, k) => { const { o, from } = bendOf(q), a = from + q.side * q.turn * k; return [o[0] + q.bend * Math.cos(a), o[1] + q.bend * Math.sin(a)]; };
// what nearPath gave, on the walkway as it is now. A bend that has gone is its corner
function backOnPath(p, { run, corner, k }) {
  if (corner !== undefined) { const q = pathCorners(p).get(corner); return q && q.bend ? onBend(q, k) : p.pts[Math.min(corner, p.pts.length - 1)]; }
  const i = Math.min(run, p.pts.length - 2), a = p.pts[i], b = p.pts[i + 1];
  return nearPath(p, [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]).at;
}
// where on p this point of another is joined to it, or null. One put on the very point of a round corner by an earlier version counts
function joinOn(p, at) {
  const q = nearPath(p, at);
  if (q && q.d <= PATH_ON) return q;
  const i = p.pts.findIndex(c => sameEnd(c, at));
  return i < 0 ? null : { corner: pathLoops(p) ? i % (p.pts.length - 1) : i, k: 0.5, at, d: 0 };
}
// its points by number, a loop's first one once
const pathSpots = p => p.pts.slice(0, pathLoops(p) ? -1 : undefined).map((at, i) => ({ at, i }));
/* What goes with p when it changes, first things first: { o, i, t, where }: point i of o is on t there. Those on p, then those on
   them, and so on, each point once. Points of p itself go where the person puts them */
function joinedTo(p) {
  const list = [], seen = [p], have = new Set(), was = new Map();
  for (let k = 0; k < seen.length; k++) for (const o of walkPaths()) {
    if (o === seen[k] || o === p) continue;
    for (const { at, i } of pathSpots(o)) {
      const where = !have.has(o.id + '/' + i) && joinOn(seen[k], at);
      if (!where) continue;
      have.add(o.id + '/' + i); list.push({ o, i, t: seen[k], where, at: at.slice() });
      if (!seen.includes(o)) { seen.push(o); was.set(o, pathAsIt(o)); }
    }
  }
  return { list, was };
}
const tooShort = p => p.pts.slice(1).some((b, i) => farApart(p.pts[i], b) < PATH_SHORT - 1e-6);
// each where it belongs, from how all of them were, so that a drag can go back and forth. One that would be squeezed to nothing stays behind
function bringJoined({ list, was }, apart = () => false) {
  const back = o => Object.assign(o, pathAsIt(was.get(o))), left = new Set(), mm = q => q.map(v => Math.round(v * 1e6) / 1e6);
  was.forEach((w, o) => back(o));
  for (const j of list) if (!left.has(j.o) && !apart(j)) {
    setPathPoint(j.o, j.i, mm(backOnPath(j.t, j.where)));
    if (tooShort(j.o) && !tooShort(was.get(j.o))) { back(j.o); left.add(j.o); }
  }
}
// A change to p that is not a drag, with what is joined to it. `counted`: its points may have other numbers after, so each goes to the nearest place there is
function changePath(p, change, counted = false, apart) {
  const held = joinedTo(p);
  change();
  if (counted) for (const j of held.list) if (j.t === p) j.where = nearPath(p, j.at);
  bringJoined(held, apart);
}
// which of p's own points lie along another walkway, and so slide on it when all of p is moved: [{ i, t }]. Not where two share an end, as that goes along
const pathAnchors = p => pathSpots(p).flatMap(({ at, i }) => {
  const t = walkPaths().find(o => o !== p && joinOn(o, at) && !pathSpots(o).some(q => sameEnd(q.at, at)));
  return t ? [{ i, t: pathAsIt(t) }] : [];
});
// the walkways an end of p is joined to, when point i is an end
const isPathEnd = (p, i) => !pathLoops(p) && (i === 0 || i === p.pts.length - 1);
const joinedHere = (p, i) => (i === null || !isPathEnd(p, i) ? [] : walkPaths().filter(o => o !== p && (joinOn(o, p.pts[i]) || pathSpots(o).some(q => joinOn(p, q.at) && sameEnd(q.at, p.pts[i])))));
// How far back an end has to come to be clear of these walkways, in metres, with a gap to see. Null when there is no room
function clearOf(p, i, others) {
  const from = p.pts[i], to = p.pts[i ? i - 1 : 1], n = farApart(from, to), u = [(to[0] - from[0]) / n, (to[1] - from[1]) / n], cs = state.grid.cellSize, polys = others.flatMap(o => pathPieces(o));
  for (let s = 0.05; s <= n - PATH_SHORT + 1e-6; s += 0.05) {
    const at = [from[0] + u[0] * s, from[1] + u[1] * s], face = lineStrip({ a: at, b: to }, 0, 0.05, p.w, cs);
    if (!polys.some(P => polysMeet(P, face, 1e-6))) return Math.min(s + 0.2, n - PATH_SHORT);
  }
  return null;
}

/* ---------- its shape where it joins ---------- */
// What fills the corner between two that share an end, h and k being half their widths: one with square sides as far as they meet
function endCorner(c, u, h, v, k) {
  const cross = u[0] * v[1] - u[1] * v[0], turn = Math.abs(Math.atan2(cross, u[0] * v[0] + u[1] * v[1])), side = cross < 0 ? -1 : 1;
  if (turn < 1e-4) return null;
  if (Math.abs(h - k) < 1e-6 || turn > 1.75) return roundPiece(c, Math.min(h, k));
  const a = [c[0] + u[1] * side * h, c[1] - u[0] * side * h], b = [c[0] + v[1] * side * k, c[1] - v[0] * side * k], d = [b[0] - a[0], b[1] - a[1]];
  const s = (d[0] * v[1] - d[1] * v[0]) / cross, t = (d[0] * u[1] - d[1] * u[0]) / cross;   // a + u s = b + v t
  return s > 0 && t < 0 && Math.max(s, -t) < 3 * Math.max(h, k) ? [c, a, [a[0] + u[0] * s, a[1] + u[1] * s], b] : [c, a, b];
}
// the way out of p at its end i: into the page from the walkway
const endWay = (p, i) => { const n = p.pts.length - 1, a = p.pts[i ? n : 0], b = p.pts[i ? n - 1 : 1], d = farApart(a, b) || 1; return [(a[0] - b[0]) / d, (a[1] - b[1]) / d]; };
// pieces over the ends of p that others share: nothing is left open there, whatever the angle and the widths
function endPieces(p, h, g) {
  if (pathLoops(p)) return [];
  return [0, 1].flatMap(i => {
    const e = p.pts[i ? p.pts.length - 1 : 0], met = walkPaths(g).filter(o => o !== p && o.id !== p.id && !pathLoops(o)).flatMap(o => [0, 1].filter(j => sameEnd(o.pts[j ? o.pts.length - 1 : 0], e)).map(j => ({ o, j })));
    if (!met.length) return [];
    if (met.length > 1) return [roundPiece(e, Math.min(h, Math.max(...met.map(m => m.o.w / 2))))];
    const P = endCorner(e, endWay(p, i), h, endWay(met[0].o, met[0].j).map(v => -v), met[0].o.w / 2);
    return P ? [P] : [];
  });
}
/* A wide walkway that ends on a narrower one at a slant would come out on its far side: its end is cut along the middle of the other.
   P is the run at that end, as at() makes it, `out` the way out, and `far` the two corners of the end, by number */
function cutEnd(p, i, P, far, g) {
  const e = p.pts[i ? p.pts.length - 1 : 0];
  for (const o of walkPaths(g)) {
    if (o === p || o.id === p.id || o.w >= p.w - 1e-6 || o.pts.some(q => sameEnd(q, e))) continue;
    const q = nearPath(o, e), u = endWay(p, i);
    if (!q || q.d > PATH_ON) continue;
    const n = Math.hypot(...q.u) || 1, v = q.u.map(w => w / n), cross = u[0] * v[1] - u[1] * v[0];
    if (Math.abs(cross) < 0.4) continue;
    const moved = far.map(c => { const w = [e[0] - P[c][0], e[1] - P[c][1]], s = (w[0] * v[1] - w[1] * v[0]) / cross; return { c, s, at: [P[c][0] + u[0] * s, P[c][1] + u[1] * s] }; });
    const long = farApart(P[0], P[1]);
    if (moved.some(m => -m.s > long)) continue;
    for (const m of moved) P[m.c] = m.at;
    return;
  }
}

/* ---------- drawn as one surface ---------- */
/* The true edge of these pieces together, as [from, to] in squares: each side of each, less what has another just outside it.
   `more` are shapes that count as being there and are not drawn round */
function surfaceEdges(pieces, more = []) {
  const off = 1e-4, all = [...pieces, ...more.map(turnedRight)].map(P => ({ P, box: polyRound(P) })), out = [];
  for (const P of pieces) P.forEach((a, i) => {
    const b = P[(i + 1) % P.length], n = farApart(a, b);
    if (n < 1e-6) return;
    const u = [(b[0] - a[0]) / n, (b[1] - a[1]) / n], A = [a[0] + u[1] * off, a[1] - u[0] * off], x0 = Math.min(a[0], b[0]) - off, x1 = Math.max(a[0], b[0]) + off, y0 = Math.min(a[1], b[1]) - off, y1 = Math.max(a[1], b[1]) + off;
    const gone = [];
    for (const q of all) {
      if (q.box[0] > x1 || q.box[2] < x0 || q.box[1] > y1 || q.box[3] < y0) continue;
      let from = 0, to = n;
      for (let k = 0; k < q.P.length && from < to; k++) {
        const c = q.P[k], d = q.P[(k + 1) % q.P.length], ex = d[0] - c[0], ey = d[1] - c[1], s = ex * (A[1] - c[1]) - ey * (A[0] - c[0]), t = ex * u[1] - ey * u[0];
        if (Math.abs(ex) + Math.abs(ey) < 1e-9) continue;
        if (Math.abs(t) < 1e-9) { if (s < 0) to = from; } else if (t > 0) from = Math.max(from, -s / t); else to = Math.min(to, -s / t);
      }
      if (to > from) gone.push([from, to]);
    }
    let at = 0;
    const keep = (s, t) => { if (t - s > 5 * off) out.push([[a[0] + u[0] * s, a[1] + u[1] * s], [a[0] + u[0] * t, a[1] + u[1] * t]]); };
    for (const [s, t] of gone.sort((p, q) => p[0] - q[0])) { keep(at, s); at = Math.max(at, t); }
    keep(at, n);
  });
  return out;
}
