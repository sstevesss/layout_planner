/* ===================== THE GROUND A TRUCK COVERS =====================
   Sums only, all in metres; 25e-truck-room.js draws it and looks for what is in the way. The middle of the front axle is driven along a path and
   each part behind is pulled by the one in front: its axles head for the point that pulls them. Each body is an oblong on that line.
   A guide from typical sizes. The wheel goes from straight to full lock at once, and tyres do not slip. Backing in is not worked out.
   `turn` is the tightest circle of the outer front wheel, at the edge of the body. `front` is the body ahead of the front axle. Each part: `axle` how
   far its axles (taken as one, in the middle) are behind what pulls it, `rear` the body behind them, `hitch` how far its coupling is ahead of the axles
   of the part in front (behind them when less than 0), `ahead` the body in front of the coupling. `ahead`, the rear of a part that pulls another
   and the width of a dolly are our own estimates: they are seldom at the edge of the ground covered */
const TRUCKS = {
  small: { name: 'small rigid truck', long: 6.4, wide: 2.3, turn: 7.1, front: 1.05, parts: [{ axle: 3.8, rear: 1.55 }] },
  medium: { name: 'medium rigid truck', long: 8.8, wide: 2.5, turn: 10, front: 1.5, parts: [{ axle: 5, rear: 2.3 }] },
  heavy: { name: 'heavy rigid truck', long: 12.5, wide: 2.5, turn: 12.5, front: 2.2, parts: [{ axle: 6.85, rear: 3.45 }] },
  semi: { name: 'semi-trailer', long: 20, wide: 2.5, turn: 12.5, front: 1.6, parts: [{ axle: 5.4, rear: 1 }, { hitch: 0.2, axle: 9.5, rear: 3.7, ahead: 1.4 }] },
  bdouble: { name: 'B-double', long: 26, wide: 2.5, turn: 12.5, front: 1.4,
    parts: [{ axle: 4.5, rear: 1 }, { hitch: 0, axle: 8.05, rear: 1, ahead: 1.2 }, { hitch: 0, axle: 9.15, rear: 2.9, ahead: 1 }] },
  train2: { name: 'road train with two trailers', long: 36.5, wide: 2.5, turn: 15, front: 1.4,
    parts: [{ axle: 5.5, rear: 1 }, { hitch: 0, axle: 9.5, rear: 2.8, ahead: 1.4 }, { hitch: -2.8, axle: 5, rear: 0.7, ahead: 0, wide: 1 }, { hitch: 0, axle: 9.5, rear: 2.8, ahead: 1.4 }] },
  train3: { name: 'road train with three trailers', long: 53.5, wide: 2.5, turn: 15, front: 1.7,
    parts: [{ axle: 5.6, rear: 1 }, { hitch: 0, axle: 9, rear: 2.7, ahead: 1.4 }, { hitch: -2.7, axle: 5, rear: 0.7, ahead: 0, wide: 1 }, { hitch: 0, axle: 9.5, rear: 2.7, ahead: 1.4 },
      { hitch: -2.7, axle: 5, rear: 0.7, ahead: 0, wide: 1 }, { hitch: 0, axle: 9.5, rear: 2.8, ahead: 1.4 }] }
};
const DRIVE_STEP = 0.25;
// the tightest circle the middle of the front axle can be driven round
const tightestTurn = k => { const { turn, wide, parts: [{ axle }] } = k; return Math.hypot(Math.sqrt(turn * turn - axle * axle) - wide / 2, axle); };

/* ---------- a path the truck can steer ---------- */
// a path as its start, its heading and its pieces [how long, bend]: bend is 0 for straight on, else 1 or -1 over the radius. Points no more than DRIVE_STEP apart
function pathPoints([x, y], th, pieces) {
  const out = [[x, y]];
  for (const [long, bend] of pieces) {
    const n = Math.ceil(long / DRIVE_STEP - 1e-9), x0 = x, y0 = y, t0 = th;
    for (let i = 1; i <= n; i++) {
      const s = long * i / n;
      th = t0 + s * bend;
      [x, y] = bend ? [x0 + (Math.sin(th) - Math.sin(t0)) / bend, y0 - (Math.cos(th) - Math.cos(t0)) / bend] : [x0 + s * Math.cos(t0), y0 + s * Math.sin(t0)];
      out.push([x, y]);
    }
  }
  return out;
}
const aroundTurn = a => { const c = 2 * Math.PI, v = ((a % c) + c) % c; return v > c - 1e-9 ? 0 : v; };
// Every way from one spot and heading to another by turns of radius R and straights (Dubins' six): lists of pieces for pathPoints
function turnWays([x0, y0], a0, [x1, y1], a1, R) {
  const dx = (x1 - x0) / R, dy = (y1 - y0) / R, D = Math.hypot(dx, dy), t = Math.atan2(dy, dx), a = a0 - t, b = a1 - t, out = [];
  const sa = Math.sin(a), sb = Math.sin(b), ca = Math.cos(a), cb = Math.cos(b), cab = Math.cos(a - b), b1 = 1 / R;
  const put = (p, q, r, way) => out.push([[aroundTurn(p) * R, way[0] * b1], [(way[1] ? aroundTurn(q) : q) * R, way[1] * b1], [aroundTurn(r) * R, way[2] * b1]]);
  let q = 2 + D * D - 2 * cab + 2 * D * (sa - sb), m;
  if (q >= 0) { m = Math.atan2(cb - ca, D + sa - sb); put(m - a, Math.sqrt(q), b - m, [1, 0, 1]); }
  q = 2 + D * D - 2 * cab + 2 * D * (sb - sa);
  if (q >= 0) { m = Math.atan2(ca - cb, D - sa + sb); put(a - m, Math.sqrt(q), m - b, [-1, 0, -1]); }
  q = -2 + D * D + 2 * cab + 2 * D * (sa + sb);
  if (q >= 0) { const p = Math.sqrt(q); m = Math.atan2(-ca - cb, D + sa + sb) - Math.atan2(-2, p); put(m - a, p, m - b, [1, 0, -1]); }
  q = -2 + D * D + 2 * cab - 2 * D * (sa + sb);
  if (q >= 0) { const p = Math.sqrt(q); m = Math.atan2(ca + cb, D - sa - sb) - Math.atan2(2, p); put(a - m, p, b - m, [-1, 0, 1]); }
  q = (6 - D * D + 2 * cab + 2 * D * (sa - sb)) / 8;
  if (Math.abs(q) <= 1) { const p = aroundTurn(2 * Math.PI - Math.acos(q)), u = aroundTurn(a - Math.atan2(ca - cb, D - sa + sb) + p / 2); put(u, p, a - b - u + p, [-1, 1, -1]); }
  q = (6 - D * D + 2 * cab + 2 * D * (sb - sa)) / 8;
  if (Math.abs(q) <= 1) { const p = aroundTurn(2 * Math.PI - Math.acos(q)), u = aroundTurn(-a - Math.atan2(ca - cb, D + sa - sb) + p / 2); put(u, p, b - a - u + p, [1, -1, 1]); }
  return out;
}
const offLine = (pts, [x, y]) => { let m = Infinity; for (let i = 1; i < pts.length; i++) m = Math.min(m, onSeg(x, y, pts[i - 1], pts[i]).d); return m; };
/* The way the front axle goes along a line of points, turning no tighter than R. A corner with room before and after it is one turn that touches both
   lines. Where there is no room, as with two bends close together, it is the way that strays least from what was drawn, which may swing wide
   or run on past an end. Returns { pts, cut }: cut[i] is how far the truck stays off corner i */
function steeredPath(line, R) {
  const P = line.filter((p, i) => !i || Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) > 0.02), index = line.map(p => P.indexOf(p)), n = P.length;
  if (n < 2) return { pts: P, cut: [] };
  const legs = segsOf(P).map(({ a, b }) => ({ a, long: Math.hypot(b[0] - a[0], b[1] - a[1]), th: Math.atan2(b[1] - a[1], b[0] - a[0]) }));
  const on = (k, s) => [legs[k].a[0] + Math.cos(legs[k].th) * s, legs[k].a[1] + Math.sin(legs[k].th) * s];
  const turn = P.map((_, i) => (i && i < n - 1 ? Math.atan2(Math.sin(legs[i].th - legs[i - 1].th), Math.cos(legs[i].th - legs[i - 1].th)) : 0));
  const need = turn.map(t => (Math.abs(t) > 3 ? Infinity : R * Math.tan(Math.abs(t) / 2)));
  const tight = new Set();   // corners without the room
  legs.forEach((l, k) => { if (need[k] + need[k + 1] > l.long + 1e-6) for (const i of [k, k + 1]) if (need[i] > 0.01) tight.add(i); });
  const out = [P[0]], cut = P.map(() => 0), add = pts => { for (const p of pts) { const q = out[out.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6) out.push(p); } };
  const straight = to => { const q = out[out.length - 1], long = Math.hypot(to[0] - q[0], to[1] - q[1]); if (long > 1e-6) add(pathPoints(q, Math.atan2(to[1] - q[1], to[0] - q[0]), [[long, 0]])); };
  for (let i = 1; i < n - 1; i++) {
    if (!tight.has(i)) {
      if (need[i] < 1e-9) continue;
      const from = on(i - 1, legs[i - 1].long - need[i]);
      straight(from);
      add(pathPoints(from, legs[i - 1].th, [[R * Math.abs(turn[i]), Math.sign(turn[i]) / R]]));
      cut[i] = R / Math.cos(turn[i] / 2) - R;
      continue;
    }
    let j = i;
    while (tight.has(j + 1)) j++;
    const before = legs[i - 1].long - (i > 1 ? need[i - 1] : 0), after = legs[j].long - (j + 1 < n - 1 ? need[j + 1] : 0), parts = [0, 0.25, 0.5, 0.75, 1];
    // no further back than two turns; past an end of the line, up to a turn and a half
    const spots = (room, end) => parts.map(k => k * Math.min(room, 2 * R)).concat(end ? [0.5, 1, 1.5].map(k => room + k * R) : []);
    const ins = spots(before, i === 1), outs = spots(after, j === n - 2), drawn = P.slice(i - 1, j + 2);
    let best = null;
    for (const b of ins) for (const a of outs) {
      const from = on(i - 1, legs[i - 1].long - b), to = on(j, a);
      for (const way of turnWays(from, legs[i - 1].th, to, legs[j].th, R)) {
        const long = way.reduce((s, q) => s + q[0], 0);
        if (best && long * 0.05 >= best.off) continue;
        const pts = pathPoints(from, legs[i - 1].th, way);
        let off = long * 0.05;
        for (let k = 0; k < pts.length && (!best || off < best.off); k += 4) off = Math.max(off, long * 0.05 + offLine(drawn, pts[k]));
        if (!best || off < best.off) best = { off, pts, from, to };
      }
    }
    if (i === 1 && onSeg(...best.from, P[0], P[1]).t === 0) out.length = 0, out.push(best.from);   // it has to come from further back
    else straight(best.from);
    add(best.pts);
    for (let k = i; k <= j; k++) cut[k] = offLine(best.pts, P[k]);
    i = j;
    if (j === n - 2 && onSeg(...best.to, P[n - 2], P[n - 1]).t === 1) return { pts: out, cut: index.map(k => cut[k] || 0) };
  }
  straight(P[n - 1]);
  return { pts: out, cut: index.map(k => cut[k] || 0) };
}

/* ---------- the truck on it ---------- */
/* Drives the truck along points no more than DRIVE_STEP apart. It comes to the first one in a straight line. Returns steps: { s, at }, s how far the front axle has
   gone, `at` for each part [x, y, heading] of the point that pulls it */
function driveTruck(k, pts) {
  let th0 = 0;
  for (let i = 1; i < pts.length; i++) if (Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]) > 1e-6) { th0 = Math.atan2(pts[i][1] - pts[0][1], pts[i][0] - pts[0][0]); break; }
  const heads = k.parts.map(() => th0), steps = [];
  let was = null, s = 0;
  for (const [n, p] of pts.entries()) {
    const at = [];
    let [x, y] = p;
    if (n) s += Math.hypot(x - pts[n - 1][0], y - pts[n - 1][1]);
    for (const [i, q] of k.parts.entries()) {
      if (i) { const r = k.parts[i - 1], back = r.axle - q.hitch, t = heads[i - 1]; x = at[i - 1][0] - back * Math.cos(t); y = at[i - 1][1] - back * Math.sin(t); }
      if (was) {   // by the heading half way through the step: as good as a step a tenth as long
        const dx = x - was[i][0], dy = y - was[i][1], mid = heads[i] + (dy * Math.cos(heads[i]) - dx * Math.sin(heads[i])) / (2 * q.axle);
        heads[i] += (dy * Math.cos(mid) - dx * Math.sin(mid)) / q.axle;
      }
      at.push([x, y, heads[i]]);
    }
    steps.push({ s, at });
    was = at;
  }
  return steps;
}
// the body of part i as an outline, `more` metres bigger all round (its corners cut, so that they are no further off than that)
function partOutline(k, i, [x, y, th], more = 0) {
  const q = k.parts[i], f = i ? q.ahead : k.front, b = -q.axle - q.rear, w = (q.wide || k.wide) / 2, c = Math.cos(th), s = Math.sin(th), m = more, n = more * 0.4142;
  const P = m ? [[f + m, -w - n], [f + m, w + n], [f + n, w + m], [b - n, w + m], [b - m, w + n], [b - m, -w - n], [b - n, -w - m], [f + n, -w - m]] : [[f, -w], [f, w], [b, w], [b, -w]];
  return P.map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]);
}
/* A truck driven along a line of points: { k, path, cut, steps, folds }. Each step is { s, at, on }: `on` says which parts are wholly past the start of the line, so that
   the ground behind the start, where nobody has said how it gets there, is left out. It stops with its front at the end. On a line shorter
   than the truck all of it counts. `folds` when a trailer comes round to more than 80 degrees from what pulls it */
function driveLine(k, line) {
  const { pts, cut } = steeredPath(line, tightestTurn(k)), all = driveTruck(k, pts), long = all.length ? all[all.length - 1].s : 0, short = long < k.long + 1;
  let back = 0;
  const tails = k.parts.map((q, i) => { if (i) back += k.parts[i - 1].axle - q.hitch; return back + q.axle + q.rear; });
  // from where its front axle passes the start of the line to where its front gets to the end: the way may begin further back, or run on
  const past = (t, p, q) => ((t.at[0][0] - p[0]) * (q[0] - p[0]) + (t.at[0][1] - p[1]) * (q[1] - p[1])) / (Math.hypot(q[0] - p[0], q[1] - p[1]) || 1), n = line.length;
  let last = all.length - 1, first = 0;
  while (last > 0 && past(all[last], line[n - 1], line[n - 2]) < k.front - 1e-6) last--;
  while (first < last && past(all[first], line[0], line[1]) < -1e-6) first++;
  const steps = all.slice(0, last + 1).map(t => ({ ...t, on: tails.map(b => short || t.s >= all[first].s + b - DRIVE_STEP) }));
  const folds = steps.some(t => t.at.some((p, i) => i && Math.abs(Math.sin((p[2] - t.at[i - 1][2]) / 2)) > Math.sin(40 * Math.PI / 180)));
  return { k, path: pts, cut, steps, folds, short };
}
