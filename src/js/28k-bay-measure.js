/* ===================== WHAT A BAY HAS ROOM FOR =====================
   measureBay says it from true outlines, in metres, on a fine mesh that lies along the bay's own sides, so a turned bay is
   measured as well as a straight one. The bay is a view of its floor: what is outside its line counts too.
   Nothing here goes by the painted squares, so its figures can differ from the largest clear area under Figures.
   The machine stands square to the bay. It keeps inside the line, and off things, walls, routes, exclusion zones and working space.
   Vehicles and machines parked on the plan are the job, not the furniture: they are in nobody's way, in either bay.
   The room to walk round it may go over the line and into working space, but keeps off the rest. */
const MESH = 0.1, MESH_MOST = 700000, WALKER = 0.2, STAND = 0.6;   // metres; how many cells at most; half a person; how near is "at" a thing with no working space
const M_BODY = 1, M_ZONE = 2, M_WORK = 4, M_ROUTE = 8, M_WALL = 16, M_VOID = 32, M_KEEP = 64, M_DOOR = 128;
const BENCHES = ['bench', 'packbench', 'weld'], TOOLS = ['cab', 'chest'];
const FITTED = ['ute', 'car', 'truck', 'machine', 'forklift'];   // what "a machine on the plan" offers
const benchLike = t => BENCHES.includes(t.libraryKey) || (!t.libraryKey && /\bbench\b/i.test(t.name));
const toolLike = t => TOOLS.includes(t.libraryKey) || (!t.libraryKey && /\btools?\b/i.test(t.name));

// the mesh for a bay: its cells, and how to get from the floor's squares to them and back
function bayMesh(box) {
  const cs = state.grid.cellSize, { cols, rows } = state.grid, W = box.w * cs, H = box.h * cs;
  const [x0, y0, x1, y1] = polyRound(boxPoly([0, 0, cols, rows]).map(p => unturned(box, p).map(v => v * cs)));
  const step = Math.max(MESH, Math.sqrt((x1 - x0) * (y1 - y0) / MESH_MOST)), nw = Math.max(1, Math.round(W / step)), nh = Math.max(1, Math.round(H / step)), sx = W / nw, sy = H / nh;
  const left = Math.max(0, Math.ceil((box.x * cs - x0) / sx - 1e-6)), top = Math.max(0, Math.ceil((box.y * cs - y0) / sy - 1e-6));
  const ox = box.x * cs - left * sx, oy = box.y * cs - top * sy, nx = Math.max(left + nw, Math.ceil((x1 - ox) / sx - 1e-6)), ny = Math.max(top + nh, Math.ceil((y1 - oy) / sy - 1e-6));
  return { box, cs, sx, sy, ox, oy, nx, ny, left, top, nw, nh, bits: new Uint8Array(nx * ny),
    to: p => { const [x, y] = unturned(box, p); return [x * cs, y * cs]; }, back: ([u, v]) => turnedWith(box, [u / cs, v / cs]) };
}
// each cell an outline, in the floor's squares, goes over by more than a millimetre
function overMesh(m, poly, each) {
  const P = poly.map(m.to), [x0, y0, x1, y1] = polyRound(P), near = 1e-3;
  const straight = P.length === 4 && P.every(([x, y]) => (Math.abs(x - x0) < 1e-6 || Math.abs(x - x1) < 1e-6) && (Math.abs(y - y0) < 1e-6 || Math.abs(y - y1) < 1e-6));
  const i0 = Math.max(0, Math.floor((x0 + near - m.ox) / m.sx)), i1 = Math.min(m.nx, Math.ceil((x1 - near - m.ox) / m.sx)), j0 = Math.max(0, Math.floor((y0 + near - m.oy) / m.sy)), j1 = Math.min(m.ny, Math.ceil((y1 - near - m.oy) / m.sy));
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++)
    if (straight || polysMeet(P, boxPoly([m.ox + i * m.sx, m.oy + j * m.sy, m.ox + (i + 1) * m.sx, m.oy + (j + 1) * m.sy]), near)) each(j * m.nx + i, i, j);
}
const partPolys = s => (s.polys ? s.polys.map(P => shiftPoly(P, s.X, s.Y)) : s.boxes ? s.boxes.map(b => shiftPoly(boxPoly(b), s.X, s.Y)) : boxesOf(s.at).map(b => boxPoly(b)));
function routeOutlines(r) {
  const h = halfWidth(r), out = segsOf(r.pts).map(({ a, b }) => { const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = -(b[1] - a[1]) / n * h, y = (b[0] - a[0]) / n * h; return [[a[0] - x, a[1] - y], [b[0] - x, b[1] - y], [b[0] + x, b[1] + y], [a[0] + x, a[1] + y]]; });
  for (const [x, y] of r.pts.slice(1, -1)) out.push([...Array(12)].map((_, k) => [x + h * Math.cos(k * Math.PI / 6), y + h * Math.sin(k * Math.PI / 6)]));
  return out;
}
// everything on the floor, on the mesh. `skip` has the ids that do not count, such as the machine asked about
function fillMesh(m, map, skip) {
  const { cols, rows, cells, cellSize: cs } = state.grid, b = m.bits, put = (poly, bit, only) => overMesh(m, poly, (k, i, j) => { if (!only || only(i, j)) b[k] |= bit; });
  const squareOf = (i, j) => { const [x, y] = m.back([m.ox + (i + 0.5) * m.sx, m.oy + (j + 0.5) * m.sy]); return [Math.floor(x + 1e-6), Math.floor(y + 1e-6)]; };
  for (let j = 0; j < m.ny; j++) for (let i = 0; i < m.nx; i++) {
    const [x, y] = squareOf(i, j), v = x < 0 || y < 0 || x >= cols || y >= rows ? 0 : floorUnder(y * cols + x);
    if (v !== 1) b[j * m.nx + i] |= v === 0 ? M_VOID : v === 2 ? M_WALL : M_KEEP;   // keep clear and walkway are painted
  }
  for (const l of wallLines()) put(lineOutline(l), M_WALL);
  for (const a of trafficNow().areas) {
    const bit = SOLID_KINDS.includes(a.kind) ? M_WALL : a.kind === 'nogo' ? M_ZONE : ['muster', 'driver'].includes(a.kind) ? M_KEEP : 0;
    if (bit) areaPolys(a).forEach(P => put(P, bit));
  }
  const inBay = p => { const [u, v] = m.to(p), x = m.box.x * cs, y = m.box.y * cs; return u > x && v > y && u < x + m.box.w * cs && v < y + m.box.h * cs; };
  for (const r of trafficNow().routes) if (r.pts.length > 1 && !inBay(r.pts[0]) && !inBay(r.pts[r.pts.length - 1])) routeOutlines(r).forEach(P => put(P, M_ROUTE));   // one that ends here is the way in
  const things = [], doors = [], stops = wallStops(map);
  for (const it of state.instances) {
    const p = map ? map[it.id] : it.placed && it, t = typeOf(it);
    if (!p || skip.has(it.id)) continue;
    const up = takenUp({ t, ro: shapeOf(it, p), x: p.x, y: p.y, off: offSquares(it, t, p) }, stops), body = partPolys(up.body);
    if (t.placement === 'wall') {
      if (!isDoor(t)) continue;
      const on = lineOf(it, p), polys = on ? [lineStrip(on.l, on.s - on.half, on.s + on.half, on.l.t + 0.02, cs)] : body;
      polys.forEach(P => overMesh(m, P, k => { b[k] = (b[k] & ~(M_WALL | M_VOID)) | M_DOOR; }));
      doors.push({ it, polys });
      continue;
    }
    if (t.libraryKey === 'servicebay') continue;   // floor marked for a vehicle, with nothing standing on it
    const own = new Set(up.danger.at.map(String)), danger = partPolys(up.danger), work = partPolys(up.access).concat(partPolys(up.room));
    body.forEach(P => put(P, M_BODY));
    work.forEach(P => put(P, M_WORK));
    danger.forEach(P => put(P, M_ZONE, (i, j) => own.has(String(squareOf(i, j)))));
    things.push({ it, t, body, danger, work, own });
  }
  for (const k of reachedSquares()) put(boxPoly([k % cols, Math.floor(k / cols), k % cols + 1, Math.floor(k / cols) + 1]), M_ZONE);
  return { things, doors, squareOf };
}
// a mask with every cell within so many metres of one in it, square corners
function widened(m, mask, by) {
  const run = (src, n, len, stride, step, r) => {
    const out = new Uint8Array(src.length);
    for (let a = 0; a < n; a++) { const at = a * step; let last = -1e9; for (let i = 0; i < len; i++) { if (src[at + i * stride]) last = i; if (i - last <= r) out[at + i * stride] = 1; } last = 1e9; for (let i = len - 1; i >= 0; i--) { if (src[at + i * stride]) last = i; if (last - i <= r) out[at + i * stride] = 1; } }
    return out;
  };
  return by <= 0 ? mask : run(run(mask, m.ny, m.nx, 1, m.nx, Math.ceil(by / m.sx - 1e-6)), m.nx, m.ny, m.nx, 1, Math.ceil(by / m.sy - 1e-6));
}
function sums(m, of) {
  const w = m.nx + 1, s = new Float64Array(w * (m.ny + 1));
  for (let j = 0; j < m.ny; j++) for (let i = 0, run = 0; i < m.nx; i++) { run += of(j * m.nx + i); s[(j + 1) * w + i + 1] = s[j * w + i + 1] + run; }
  return (i0, j0, i1, j1) => s[j1 * w + i1] - s[j0 * w + i1] - s[j1 * w + i0] + s[j0 * w + i0];
}
/* From which cells can one drive straight to the way out, going one way? Out is a door, a vehicle route or the edge of the floor.
   0 up, 1 right, 2 down, 3 left */
function openWays(m) {
  const { nx, ny, bits: b } = m, no = M_BODY | M_ZONE | M_WALL;
  return [0, 1, 2, 3].map(dir => {
    const out = new Uint8Array(nx * ny), down = dir % 2 === 0, back = dir === 1 || dir === 2, n = down ? nx : ny, len = down ? ny : nx;
    for (let a = 0; a < n; a++) for (let q = 0, was = 1; q < len; q++) {
      const i = back ? len - 1 - q : q, k = down ? i * nx + a : a * nx + i;
      was = out[k] = b[k] & (M_ROUTE | M_DOOR) ? (b[k] & no ? 0 : 1) : b[k] & no ? 0 : was;
    }
    return out;
  });
}
/* id: a bay. How: { map } where things stand in another layout, { size: [long, wide] } or { machine: id } to fit, { round } metres to walk round it.
   Lengths are in metres. Outlines and paths are in the floor's squares */
const LONGER = 1.15, NARROWEST = 1.8;   // a machine this much longer than wide goes in by an end; no narrower way in than this is worth saying
function measureBay(id, { map = null, size = null, machine = null, round = 1 } = {}) {
  const box = bayShape(id) || bayBoxOf({ kind: 'zone', id });
  if (!box) return null;
  const whole = !!bayShape(id), m = bayMesh(box), { nx, ny, bits: b, left, top, nw, nh } = m, i1 = left + nw, j1 = top + nh;
  const { things, doors, squareOf } = fillMesh(m, map, new Set(state.instances.filter(i => FITTED.includes(typeOf(i).libraryKey)).map(i => i.id).concat(machine || [])));
  const mine = whole ? null : new Set(baySquares(id).map(String)), inside = (i, j) => i >= left && j >= top && i < i1 && j < j1 && (!mine || mine.has(String(squareOf(i, j))));
  const cell = m.sx * m.sy, hard = M_BODY | M_WALL | M_VOID | M_DOOR;
  const strip = widened(m, b.map(v => (v & (hard | M_ZONE | M_ROUTE) ? 1 : 0)), round), stop = new Uint8Array(nx * ny).fill(1);
  let clear = 0, area = 0;
  for (let j = top; j < j1; j++) for (let i = left; i < i1; i++) if (inside(i, j)) { const k = j * nx + i; area += cell; if (!(b[k] & hard)) clear += cell; stop[k] = strip[k] || b[k] & (M_WORK | M_KEEP) ? 1 : 0; }
  const outline = r => boxPoly([m.ox + r[0] * m.sx, m.oy + r[1] * m.sy, m.ox + r[2] * m.sx, m.oy + r[3] * m.sy]).map(m.back), long = r => [(r[2] - r[0]) * m.sx, (r[3] - r[1]) * m.sy];
  const ways = openWays(m), wayFrom = ways.map(w => sums(m, k => w[k]));
  // the whole width of a spot open, one way or another: which. A long one goes in by an end, not sideways
  const byEnd = (r, d) => { const [w, h] = long(r); return d % 2 ? h <= w * LONGER : w <= h * LONGER; };
  const wayOf = r => { const w = r[2] - r[0], h = r[3] - r[1]; return [[r[0], r[1], r[2], r[1] + 1, w], [r[2] - 1, r[1], r[2], r[3], h], [r[0], r[3] - 1, r[2], r[3], w], [r[0], r[1], r[0] + 1, r[3], h]].findIndex((e, d) => byEnd(r, d) && wayFrom[d](...e.slice(0, 4)) === e[4]); };
  const res = { id, cs: m.cs, name: zoneOf(id).name, w: box.w * m.cs, h: box.h * m.cs, area, clear, round, fit: null, spot: null };
  let best = null;
  { // the biggest spot: the largest rectangle with nothing in it. Of two as big, one that can be driven out of
    const high = new Int32Array(nw + 1);
    for (let j = top; j < j1; j++) {
      for (let i = 0; i < nw; i++) high[i] = stop[j * nx + left + i] ? 0 : high[i] + 1;
      for (let i = 0, st = []; i <= nw; i++) { let from = i; while (st.length && st[st.length - 1][1] >= high[i]) { const [s, h] = st.pop(); from = s; if (h && (!best || h * (i - s) > best.n)) best = { n: h * (i - s), r: [left + s, j + 1 - h, left + i, j + 1] }; } st.push([from, high[i]]); }
    }
  }
  if (best) res.most = { size: long(best.r).sort((p, q) => q - p), outline: outline(best.r) };
  const it = machine && instById(machine);
  // one parked in this bay is where the walks start, and where one that fits is tried first
  const parkedAt = i => { const p = map ? map[i.id] : i.placed && i, t = typeOf(i); if (!p) return null; const P = partPolys(takenUp({ t, ro: shapeOf(i, p), x: p.x, y: p.y, off: offSquares(i, t, p) }, () => false).body).flat().map(m.to), q = polyRound(P), u = [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2]; return inside(Math.floor((u[0] - m.ox) / m.sx), Math.floor((u[1] - m.oy) / m.sy)) ? { id: i.id, r: [Math.floor((q[0] - m.ox) / m.sx + 0.01), Math.floor((q[1] - m.oy) / m.sy + 0.01), Math.ceil((q[2] - m.ox) / m.sx - 0.01), Math.ceil((q[3] - m.oy) / m.sy - 0.01)].map((v, n) => between(v, 0, n % 2 ? ny : nx)) } : null; };
  const parked = (it && parkedAt(it)) || state.instances.filter(i => FITTED.includes(typeOf(i).libraryKey)).map(parkedAt).find(Boolean) || null;
  if (it) { const [a, c, d, e] = trueShape(typeOf(it), getRots(typeOf(it))[0]).box; size = [(d - a) * m.cs, (e - c) * m.cs]; }
  let spot = best && best.r;
  if (size) {
    const [L, W] = size.slice().sort((p, q) => q - p), cells = (v, s) => Math.max(1, Math.ceil(v / s - 0.011 / s)), full = sums(m, k => stop[k]);
    const kinds = [[L, W], [W, L]].map(([w, h]) => [cells(w, m.sx), cells(h, m.sy)]), mid = parked ? [(parked.r[0] + parked.r[2]) / 2, (parked.r[1] + parked.r[3]) / 2] : [left + nw / 2, top + nh / 2], lies = parked && parked.r[2] - parked.r[0] > parked.r[3] - parked.r[1];
    let got = null;
    for (const [w, h] of kinds) for (let j = top; j + h <= j1; j++) for (let i = left; i + w <= i1; i++) if (!full(i, j, i + w, j + h)) {
      const r = [i, j, i + w, j + h], v = (wayOf(r) < 0 ? 1e6 : 0) + Math.hypot(i + w / 2 - mid[0], j + h / 2 - mid[1]) + (parked && (w * m.sx > h * m.sy) !== lies ? 1e3 : 0);
      if (!got || v < got.v) got = { v, r };
    }
    res.fit = { size: [L, W], ok: !!got };
    spot = got && got.r;
    if (!got) {
      // how much shorter, or narrower, it would have to be
      const roomFor = (keep, long1) => { let top1 = 0; for (const flip of [false, true]) { const fix = flip ? cells(keep, m.sx) : cells(keep, m.sy), st = flip ? m.sy : m.sx; for (let a = flip ? left : top; a + fix <= (flip ? i1 : j1); a++) for (let q = flip ? top : left, from = q, end = flip ? j1 : i1; q < end; q++) { if (flip ? full(a, q, a + fix, q + 1) : full(q, a, q + 1, a + fix)) from = q + 1; top1 = Math.max(top1, (q + 1 - from) * st); } } return top1; };
      const len = roomFor(W), wid = roomFor(L);
      res.fit.short = len ? { long: L - len } : {}; if (wid) res.fit.short.wide = W - wid;
      // where the least of what can be moved is in its way
      const fixed = widened(m, b.map(v => (v & (M_WALL | M_VOID | M_DOOR | M_ROUTE) ? 1 : 0)), round), stuck = sums(m, k => { const i = k % nx, j = (k - i) / nx; return !inside(i, j) || fixed[k] || b[k] & M_KEEP ? 1 : 0; });
      let near = null;
      for (const [w, h] of kinds) for (let j = top; j + h <= j1; j++) for (let i = left; i + w <= i1; i++) if (!stuck(i, j, i + w, j + h)) { const v = full(i, j, i + w, j + h); if (!near || v < near.v) near = { v, r: [i, j, i + w, j + h] }; }
      if (near) {
        const P = outline(near.r).map(m.to), R = boxPoly([m.ox + near.r[0] * m.sx - round, m.oy + near.r[1] * m.sy - round, m.ox + near.r[2] * m.sx + round, m.oy + near.r[3] * m.sy + round]), hits = (l, Q) => l.some(o => polysMeet(o.map(m.to), Q, 0.01));
        res.fit.at = outline(near.r);
        res.fit.inWay = things.filter(o => hits(o.body, R) || hits(o.danger, R) || hits(o.work, P)).map(o => o.it.id);
      }
    }
  }
  if (spot) {
    res.spot = { size: long(spot).sort((p, q) => q - p), outline: outline(spot) };
    let d = wayOf(spot), part = false, p0, q0;
    if (d < 0 && !size) {   // too narrow for all of it: the widest there is along one side
      let run = 0;
      for (let e = 0; e < 4; e++) {
        const up = e % 2 === 0, row = e === 0 ? spot[1] : e === 1 ? spot[2] - 1 : e === 2 ? spot[3] - 1 : spot[0], end = up ? spot[2] : spot[3], one = up ? m.sx : m.sy, deep = long(spot)[up ? 1 : 0] / LONGER;   // and no wider than it can be long
        for (let a = up ? spot[0] : spot[1], from = a; a < end; a++) {
          if (!ways[e][up ? row * nx + a : a * nx + row]) from = a + 1;
          else { const wide = Math.min((a + 1 - from) * one, deep); if (wide >= NARROWEST && wide > run + 1e-6) { run = wide; d = e; part = true; p0 = from; q0 = a + 1; } }
        }
      }
      res.wayUpTo = run;
    }
    if (d >= 0) {
      // as wide as it is all the way along, and through what
      const across = d % 2 === 0, w = ways[d], row = d === 0 ? spot[1] : d === 1 ? spot[2] - 1 : d === 2 ? spot[3] - 1 : spot[0], at = a => w[across ? row * nx + a : a * nx + row];
      let p = part ? p0 : across ? spot[0] : spot[1], q = part ? q0 : across ? spot[2] : spot[3];
      const s0 = p, s1 = q;
      while (p > 0 && at(p - 1)) p--;
      while (q < (across ? nx : ny) && at(q)) q++;
      const far = { 0: [p, 0, q, spot[1]], 1: [spot[2], p, nx, q], 2: [p, spot[3], q, ny], 3: [0, p, spot[0], q] }[d], lane = { 0: [s0, 0, s1, spot[1]], 1: [spot[2], s0, nx, s1], 2: [s0, spot[3], s1, ny], 3: [0, s0, spot[0], s1] }[d];
      // the lane ends at the first door or route it comes to
      const line = k => { for (let a = p; a < q; a++) if (b[across ? k * nx + a : a * nx + k] & (M_DOOR | M_ROUTE)) return true; return false; };
      const ax = across ? 1 : 0, grow = d === 1 || d === 2;
      for (let k = grow ? far[ax] : far[ax + 2] - 1; grow ? k < far[ax + 2] : k >= far[ax]; k += grow ? 1 : -1) if (line(k)) { far[grow ? ax + 2 : ax] = lane[grow ? ax + 2 : ax] = grow ? k + 1 : k; break; }
      const F = outline(far).map(m.to), door = far[2] > far[0] && far[3] > far[1] && doors.find(o => o.polys.some(P => polysMeet(P.map(m.to), F, 1e-3)));
      res.way = { part, wide: (q - p) * (across ? m.sx : m.sy), drive: (across ? (far[3] - far[1]) * m.sy : (far[2] - far[0]) * m.sx), door: door ? door.it.id : null, outline: outline(far) };
    }
    res.walks = walksFrom(m, parked ? parked.r : spot, things);
    if (parked) { res.parked = parked.id; res.from = outline(parked.r); }
  }
  // what stands outside and reaches over the line
  const B = boxPoly([box.x, box.y, box.x + box.w, box.y + box.h].map(v => v * m.cs)), over = o => { let hit = false; o.danger.forEach(P => overMesh(m, P, (k, i, j) => { if (!hit && inside(i, j) && o.own.has(String(squareOf(i, j)))) hit = true; })); return hit; };
  res.reaching = things.filter(o => !o.body.some(P => polysMeet(P.map(m.to), B, 1e-3)) && over(o)).map(o => o.it.id);
  return res;
}
// On foot from beside a spot to the nearest bench and the nearest tools: { bench, tools }, each { id, long, path } or null
function walksFrom(m, spot, things) {
  const { nx, ny, bits: b } = m, shut = widened(m, b.map(v => (v & (M_BODY | M_WALL | M_VOID) ? 1 : 0)), WALKER), f = 3, cx = Math.floor(nx / f), cy = Math.floor(ny / f);
  for (let k = 0; k < shut.length; k++) if (b[k] & M_ZONE) shut[k] = 1;
  for (let j = spot[1]; j < spot[3]; j++) for (let i = spot[0]; i < spot[2]; i++) shut[j * nx + i] = 1;
  const goal = new Map(), fine = (i, j) => (j * f + 1) * nx + i * f + 1, out = { bench: null, tools: null };
  for (const o of things) {
    const kind = benchLike(o.t) ? 'bench' : toolLike(o.t) ? 'tools' : null;
    if (!kind) continue;
    const mark = k => { const i = k % nx, j = (k - i) / nx; if (i % f === 1 && j % f === 1 && !shut[k]) goal.set((j - 1) / f * cx + (i - 1) / f, { kind, id: o.it.id }); };
    if (o.work.length) {   // to the middle of where people stand at it, as a job's walk is; anywhere there when the middle is taken
      const q = o.work.flat().map(m.to), [x0, y0, x1, y1] = polyRound(q), c = m.back([(x0 + x1) / 2, (y0 + y1) / 2]), n = goal.size, g = 0.3 / m.cs;
      overMesh(m, boxPoly([c[0] - g, c[1] - g, c[0] + g, c[1] + g]), mark);
      if (goal.size === n) o.work.forEach(P => overMesh(m, P, mark));
    }
    else for (const P of o.body) { const [x0, y0, x1, y1] = polyRound(P), g = STAND / m.cs; overMesh(m, boxPoly([x0 - g, y0 - g, x1 + g, y1 + g]), mark); }
  }
  const at = n => [m.ox + ((n % cx) * f + 1.5) * m.sx, m.oy + (Math.floor(n / cx) * f + 1.5) * m.sy];
  const S = [m.ox + spot[0] * m.sx, m.oy + spot[1] * m.sy, m.ox + spot[2] * m.sx, m.oy + spot[3] * m.sy], edge = ([x, y]) => [between(x, S[0], S[2]), between(y, S[1], S[3])], off = p => { const e = edge(p); return Math.hypot(p[0] - e[0], p[1] - e[1]); };
  const far = new Float64Array(cx * cy).fill(Infinity), from = new Int32Array(cx * cy).fill(-1), heap = [];
  const push = (d, n) => { let i = heap.push([d, n]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; for (let i = 0; ;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[i], heap[c]] = [heap[c], heap[i]]; i = c; } } return t; };
  for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) { const n = j * cx + i, d = off(at(n)); if (d < 0.5 && !shut[fine(i, j)]) push(far[n] = d, n); }
  const sees = (p, q) => { const n = Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / (Math.min(m.sx, m.sy) / 2)); for (let k = 0; k <= n; k++) { const x = Math.floor((p[0] + (q[0] - p[0]) * k / (n || 1) - m.ox) / m.sx), y = Math.floor((p[1] + (q[1] - p[1]) * k / (n || 1) - m.oy) / m.sy); if (shut[y * nx + x]) return false; } return true; };
  while (heap.length && !(out.bench && out.tools)) {
    const [d, n] = pop();
    if (d > far[n]) continue;
    const g = goal.get(n);
    if (g && !out[g.kind]) {
      const way = [];
      for (let k = n; k >= 0; k = from[k]) way.push(at(k));
      way.reverse();
      const pts = [way[0]];   // pulled straight wherever nothing is between
      for (let i = 0; i < way.length - 1;) { let j = way.length - 1; while (j > i + 1 && !sees(way[i], way[j])) j--; pts.push(way[j]); i = j; }
      if (pts[1]) { const e = edge(pts[1]), s = [between(pts[1][0], S[0] - 0.05, S[2] + 0.05), between(pts[1][1], S[1] - 0.05, S[3] + 0.05)]; if (sees(s, pts[1])) pts[0] = e; else pts.unshift(edge(pts[0])); } else pts.unshift(edge(pts[0]));
      out[g.kind] = { id: g.id, long: pts.slice(1).reduce((v, p, k) => v + Math.hypot(p[0] - pts[k][0], p[1] - pts[k][1]), 0), path: pts.map(m.back) };
    }
    const x = n % cx, y = Math.floor(n / cx);
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
      const i = x + u, j = y + v, k = j * cx + i;
      if ((!u && !v) || i < 0 || j < 0 || i >= cx || j >= cy || shut[fine(i, j)] || (u && v && (shut[fine(i, y)] || shut[fine(x, j)]))) continue;
      const e = d + f * Math.hypot(u * m.sx, v * m.sy);
      if (e < far[k] - 1e-9) { far[k] = e; from[k] = n; push(e, k); }
    }
  }
  return out;
}
