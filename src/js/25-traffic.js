/* ===================== TRAFFIC MANAGEMENT PLAN =====================
   How vehicles and people move: vehicle routes, crossings, signs and barriers. Walkways are the green walkway
   squares already on the floor. Positions are in squares, widths in metres. state.traffic is only there once
   something has been drawn or typed, so projects without a plan are saved exactly as before. */
const VEHICLES = {
  forklift: { name: 'Forklift', one: 3, two: 4.5, colour: '#c2620a' },
  pallet: { name: 'Pallet truck', one: 1.8, two: 2.8, colour: '#7c3aed' },
  van: { name: 'Van or lorry', one: 3.5, two: 5.5, colour: '#1d4ed8' },
  other: { name: 'Other', one: 3, two: 4.5, colour: '#475569' }
};
const SIGN_TYPES = { stop: 'Stop', giveway: 'Give way', speed: 'Speed limit', noentry: 'No entry', nopeds: 'No pedestrians', oneway: 'One way',
  horn: 'Sound horn', mirror: 'Mirror', loading: 'Loading area', parking: 'Vehicle parking' };
const INFO_FIELDS = { site: ['Site', 100], by: ['Prepared by', 100], date: ['Date', 40], review: ['Review date', 40], notes: ['Notes', 1000] };
const TRAFFIC_MAX = { routes: 40, points: 100, crossings: 100, signs: 300, barriers: 60 };
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/* ---------- the data ---------- */
// Everything read from a file, storage or a saved layout comes through here, and so does everything saved.
// Undefined when there is nothing to keep. Damaged items are dropped, damaged values replaced
function cleanTraffic(raw, cols, rows) {
  if (!raw || typeof raw !== 'object') return undefined;
  const list = (v, max) => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object').slice(0, max) : []);
  const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const clampTo = (v, max) => Math.round(Math.max(0, Math.min(max, v)) * 1000) / 1000;
  const ids = new Set();
  const idOf = v => { let id = typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : uid(); while (ids.has(id)) id = uid(); ids.add(id); return id; };
  const points = v => {
    const out = [];
    for (const p of Array.isArray(v) ? v.slice(0, TRAFFIC_MAX.points) : []) {
      if (!Array.isArray(p) || num(p[0]) === null || num(p[1]) === null) continue;
      const q = [clampTo(p[0], cols), clampTo(p[1], rows)], last = out[out.length - 1];
      if (!last || last[0] !== q[0] || last[1] !== q[1]) out.push(q);
    }
    return out.length > 1 ? out : null;
  };
  const width = (v, d, max) => (num(v) === null || v <= 0 ? d : Math.round(Math.max(0.5, Math.min(max, v)) * 100) / 100);
  const routes = list(raw.routes, TRAFFIC_MAX.routes).map(r => {
    const pts = points(r.pts);
    if (!pts) return null;
    const vehicle = has(VEHICLES, r.vehicle) ? r.vehicle : 'other', twoWay = !!r.twoWay;
    return { id: idOf(r.id), name: (typeof r.name === 'string' && r.name.trim().slice(0, 60)) || 'Route', vehicle,
      width: width(r.width, VEHICLES[vehicle][twoWay ? 'two' : 'one'], 20), twoWay, pts };
  }).filter(Boolean);
  const crossings = list(raw.crossings, TRAFFIC_MAX.crossings).filter(c => num(c.x) !== null && num(c.y) !== null)
    .map(c => ({ id: idOf(c.id), x: clampTo(c.x, cols), y: clampTo(c.y, rows), width: width(c.width, 2, 30) }));
  const signs = list(raw.signs, TRAFFIC_MAX.signs).filter(s => has(SIGN_TYPES, s.type) && num(s.x) !== null && num(s.y) !== null).map(s => {
    const o = { id: idOf(s.id), type: s.type, x: clampTo(s.x, cols), y: clampTo(s.y, rows) };
    if (s.type === 'speed') Object.assign(o, { value: num(s.value) === null ? 10 : Math.max(1, Math.min(99, Math.round(s.value))), unit: s.unit === 'kmh' ? 'kmh' : 'mph' });
    if (s.type === 'oneway') o.dir = num(s.dir) === null ? 0 : ((Math.round(s.dir) % 8) + 8) % 8;
    return o;
  });
  const barriers = list(raw.barriers, TRAFFIC_MAX.barriers).map(b => { const pts = points(b.pts); return pts && { id: idOf(b.id), pts }; }).filter(Boolean);
  const info = {};
  for (const [k, [, max]] of Object.entries(INFO_FIELDS)) {
    const v = raw.info && typeof raw.info[k] === 'string' ? raw.info[k].slice(0, max) : '';
    if (v.trim()) info[k] = v;
  }
  const out = {};
  if (routes.length) out.routes = routes;
  if (crossings.length) out.crossings = crossings;
  if (signs.length) out.signs = signs;
  if (barriers.length) out.barriers = barriers;
  if (Object.keys(info).length) out.info = info;
  return Object.keys(out).length ? out : undefined;
}
// the plan with every list present, to work with
const fullTraffic = t => ({ routes: [], crossings: [], signs: [], barriers: [], info: {}, ...(t || {}) });
const trafficNow = () => fullTraffic(state.traffic);
const trafficEdit = () => (state.traffic = fullTraffic(state.traffic));
const trafficSaved = (s = state) => cleanTraffic(s.traffic, s.grid.cols, s.grid.rows);
const hasTraffic = (s = state) => !!trafficSaved(s);
const trafficKey = t => JSON.stringify(t || null);
// the same plan with every position multiplied by k, for another square size
function scaledTraffic(t, k) {
  if (!t) return t;
  const c = JSON.parse(JSON.stringify(fullTraffic(t)));
  for (const r of [...c.routes, ...c.barriers]) r.pts = r.pts.map(([x, y]) => [x * k, y * k]);
  for (const o of [...c.crossings, ...c.signs]) { o.x *= k; o.y *= k; }
  return c;
}
// The drawing has changed size or square size: the plan stays the same distance from the top left corner.
// Says how many routes and barriers no longer had room and were removed
function fitTraffic(k = 1) {
  if (!state.traffic) return 0;
  const before = trafficNow(), after = cleanTraffic(scaledTraffic(state.traffic, k), state.grid.cols, state.grid.rows);
  state.traffic = after;
  return before.routes.length + before.barriers.length - fullTraffic(after).routes.length - fullTraffic(after).barriers.length;
}

/* ---------- geometry, all in squares ---------- */
const halfWidth = r => r.width / state.grid.cellSize / 2;
const segsOf = pts => pts.slice(1).map((b, i) => ({ a: pts[i], b, i }));
// where on the segment a-b the point is nearest: t from 0 to 1, how far off, and the segment's direction
function onSeg(px, py, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1e-9;
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (len * len)));
  const x = a[0] + dx * t, y = a[1] + dy * t;
  return { t, x, y, d: Math.hypot(px - x, py - y), ux: dx / len, uy: dy / len, len };
}
// does square x,y overlap the oblong of half length hl and half width hw round cx,cy, pointing along ux,uy?
function squareHitsOblong(x, y, cx, cy, ux, uy, hl, hw) {
  const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
  for (const [ax, ay] of [[1, 0], [0, 1], [ux, uy], [-uy, ux]]) {
    const reach = 0.5 * (Math.abs(ax) + Math.abs(ay)) + hl * Math.abs(ux * ax + uy * ay) + hw * Math.abs(-uy * ax + ux * ay);
    if (Math.abs(dx * ax + dy * ay) > reach - 1e-6) return false;
  }
  return true;
}
// the squares under one stretch of a route
function segSquares(a, b, hw) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), out = [];
  if (!len) return out;
  for (let y = Math.floor(Math.min(a[1], b[1]) - hw) - 1; y <= Math.ceil(Math.max(a[1], b[1]) + hw); y++)
    for (let x = Math.floor(Math.min(a[0], b[0]) - hw) - 1; x <= Math.ceil(Math.max(a[0], b[0]) + hw); x++)
      if (squareHitsOblong(x, y, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, dx / len, dy / len, len / 2, hw)) out.push([x, y]);
  return out;
}
// Every square the band covers, however little: each stretch, and the rounded outside of each corner.
// Squares off the drawing are included
function routeSquares(r) {
  const hw = halfWidth(r), found = new Map(), add = (x, y) => found.set(x + ',' + y, [x, y]);
  for (const s of segsOf(r.pts)) for (const [x, y] of segSquares(s.a, s.b, hw)) add(x, y);
  for (const [px, py] of r.pts.slice(1, -1))
    for (let y = Math.floor(py - hw); y <= py + hw; y++)
      for (let x = Math.floor(px - hw); x <= px + hw; x++)
        if (Math.hypot(Math.max(x - px, 0, px - x - 1), Math.max(y - py, 0, py - y - 1)) < hw - 1e-6) add(x, y);
  return [...found.values()];
}
function pointInBand(x, y, r) {
  const hw = halfWidth(r);
  if (r.pts.slice(1, -1).some(([px, py]) => Math.hypot(x - px, y - py) <= hw)) return true;
  return segsOf(r.pts).some(({ a, b }) => {
    const o = onSeg(x, y, a, b), along = (x - a[0]) * o.ux + (y - a[1]) * o.uy;
    return o.d <= hw && along >= 0 && along <= o.len;
  });
}
function nearestRoute(x, y, routes = trafficNow().routes) {
  let best = null;
  for (const r of routes) for (const s of segsOf(r.pts)) {
    const o = onSeg(x, y, s.a, s.b);
    if (!best || o.d < best.d) best = { ...o, route: r, i: s.i };
  }
  return best;
}
// a crossing lies across whichever route it is on, as long as that route is wide
function crossingFrame(c) {
  const cs = state.grid.cellSize, near = nearestRoute(c.x, c.y), on = near && near.d <= halfWidth(near.route) + 1;
  return { x: c.x, y: c.y, ux: on ? near.ux : 1, uy: on ? near.uy : 0, hl: c.width / cs / 2, hw: on ? halfWidth(near.route) : 1.5 / cs };
}
function inFrame(x, y, f, pad) {
  const dx = x - f.x, dy = y - f.y;
  return Math.abs(dx * f.ux + dy * f.uy) <= f.hl + pad && Math.abs(-dx * f.uy + dy * f.ux) <= f.hw + pad;
}

/* ---------- finding better layouts ---------- */
// In the search's own copy of the floor, the squares under vehicle routes are keep clear: no object is put there
// and people still walk over them. Where something fixed already stands, the square is left as it is
function keepOffRoutes(P) {
  const routes = trafficNow().routes;
  if (!routes.length) return;
  const fixed = new Set();
  for (const id of P.ids) {
    const it = instById(id);
    if (it && it.placed && (it.pinned || typeOf(it).placement === 'wall')) for (const [x, y] of cellsOf(it)) fixed.add(x + ',' + y);
  }
  P.baseCells = P.baseCells.slice();
  P.routeSquares = 0;
  for (const r of routes) for (const [x, y] of routeSquares(r)) {
    const k = y * P.cols + x;
    if (x < 0 || y < 0 || x >= P.cols || y >= P.rows || fixed.has(x + ',' + y) || P.cells[k] !== 1 || P.baseCells[k] !== 1) continue;
    P.cells[k] = P.baseCells[k] = 3;
    P.routeSquares++;
  }
}

// what an option still leaves standing on a route (only an option that moves a few things can)
function leftOnRoutes(map) {
  const covered = new Set(trafficNow().routes.flatMap(routeSquares).map(String));
  return state.instances.filter(i => map[i.id] && !i.pinned && typeOf(i).placement !== 'wall' && cellsOf(i, 'cells', map).some(c => covered.has(String(c))));
}

/* ---------- things to look at ---------- */
const onDrawingSquare = (x, y) => x >= 0 && y >= 0 && x < state.grid.cols && y < state.grid.rows;
// squares that touch each other, corners too
function patches(squares) {
  const left = new Map(squares.map(c => [c[0] + ',' + c[1], c])), out = [];
  for (const [k, first] of left) {
    left.delete(k);
    const patch = [first];
    for (const [x, y] of patch)
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const key = (x + dx) + ',' + (y + dy), c = left.get(key);
        if (c) { left.delete(key); patch.push(c); }
      }
    out.push(patch);
  }
  return out;
}
// stretches of green walkway under a route with no crossing there, each with the crossing that would cover it
function bareWalkways(r, frames) {
  const { cols, cells, cellSize } = state.grid, hw = halfWidth(r), out = [];
  for (const s of segsOf(r.pts)) {
    const bare = segSquares(s.a, s.b, hw).filter(([x, y]) => onDrawingSquare(x, y) && cells[y * cols + x] === 4 && !frames.some(f => inFrame(x + 0.5, y + 0.5, f, 0.75)));
    // a sliver at the very edge of the band is not a place where anyone crosses
    for (const patch of patches(bare).filter(p => p.some(([x, y]) => onSeg(x + 0.5, y + 0.5, s.a, s.b).d < hw))) {
      const o = patch.map(([x, y]) => onSeg(x + 0.5, y + 0.5, s.a, s.b)), t0 = Math.min(...o.map(p => p.t)), t1 = Math.max(...o.map(p => p.t));
      const t = (t0 + t1) / 2, long = ((t1 - t0) * o[0].len + 1) * cellSize;
      out.push({ cells: patch, x: s.a[0] + (s.b[0] - s.a[0]) * t, y: s.a[1] + (s.b[1] - s.a[1]) * t, width: Math.max(2, Math.ceil(long * 2) / 2) });
    }
  }
  return out;
}
// where two routes meet: the centre lines cross, or one ends on the other
function junctions(a, b) {
  const found = [];
  const add = (x, y) => { if (!found.some(p => Math.hypot(p[0] - x, p[1] - y) * state.grid.cellSize < 4)) found.push([x, y]); };
  for (const s of segsOf(a.pts)) for (const q of segsOf(b.pts)) {
    const rx = s.b[0] - s.a[0], ry = s.b[1] - s.a[1], sx = q.b[0] - q.a[0], sy = q.b[1] - q.a[1], den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((q.a[0] - s.a[0]) * sy - (q.a[1] - s.a[1]) * sx) / den, u = ((q.a[0] - s.a[0]) * ry - (q.a[1] - s.a[1]) * rx) / den;
    if (t >= -1e-9 && t <= 1 + 1e-9 && u >= -1e-9 && u <= 1 + 1e-9) add(s.a[0] + rx * t, s.a[1] + ry * t);
  }
  for (const [one, other] of [[a, b], [b, a]]) {
    const pts = one.pts, n = pts.length;
    for (const [p, q] of [[pts[0], pts[1]], [pts[n - 1], pts[n - 2]]]) {
      const at = nearestRoute(p[0], p[1], [other]);
      // ending on it, not running along it
      if (at.d <= halfWidth(other) && Math.abs((q[0] - p[0]) * at.uy - (q[1] - p[1]) * at.ux) > 1e-9) add(at.x, at.y);
    }
  }
  return found;
}
// Things worth a look, for the panel and the printed plan. `ev` carries the jobs' walking paths
function trafficIssues(ev = ui.lastEval) {
  const t = trafficNow(), out = [], { cols, cells, cellSize } = state.grid;
  if (!t.routes.length) return out;
  const items = itemsFor(null, false), body = new Map(), space = new Map(), doorway = new Set();
  const note = (map, x, y, it) => { const k = x + ',' + y; (map.get(k) || map.set(k, []).get(k)).push(it); };
  for (const o of items) {
    const open = o.t.placement === 'wall' && o.t.passage;
    for (const [dx, dy] of o.ro.cells) { if (open) doorway.add((o.x + dx) + ',' + (o.y + dy)); else note(body, o.x + dx, o.y + dy, o.it); }
    if (!open && o.t.access.length) for (const [dx, dy] of o.ro.access) note(space, o.x + dx, o.y + dy, o.it);
  }
  const frames = t.crossings.map(crossingFrame);
  const add = (key, text, squares, fix) => out.push({ key, text, cells: squares, fix });
  for (const r of t.routes) {
    const q = `‘${r.name}’`, off = [], wall = [], into = new Map(), near = new Map();
    for (const [x, y] of routeSquares(r)) {
      const k = x + ',' + y;
      if (doorway.has(k)) continue;
      const v = onDrawingSquare(x, y) ? cells[y * cols + x] : 0;
      for (const it of body.get(k) || []) (into.get(it) || into.set(it, []).get(it)).push([x, y]);
      for (const it of space.get(k) || []) (near.get(it) || near.set(it, []).get(it)).push([x, y]);
      if (body.has(k)) continue;
      if (v === 0) off.push([x, y]);
      else if (v === 2) wall.push([x, y]);
    }
    if (off.length) add('off:' + r.id, `${q} runs off the floor.`, off);
    if (wall.length) add('wall:' + r.id, `${q} runs into a wall.`, wall);
    for (const [it, squares] of into) add(`into:${r.id}:${it.id}`, `${q} runs into ${nameOf(it)}.`, squares);
    for (const [it, squares] of near) if (!into.has(it)) add(`space:${r.id}:${it.id}`, `${q} runs into the ${purposeWord(typeOf(it))} of ${nameOf(it)}.`, squares);
    bareWalkways(r, frames).forEach((w, n) => add(`walk:${r.id}:${n}`, `${q} crosses or runs along a green walkway with no crossing there.`, w.cells,
      w.width <= 30 ? { label: 'Add a crossing here', run: () => addCrossing(w.x, w.y, w.width) } : null));
  }
  t.routes.forEach((a, i) => t.routes.slice(i + 1).forEach(b => junctions(a, b).forEach(([x, y], n) => {
    const reach = Math.max(a.width, b.width) / 2 + 4;
    if (t.signs.some(s => (s.type === 'stop' || s.type === 'giveway') && Math.hypot(s.x - x, s.y - y) * cellSize <= reach)) return;
    const theirs = new Set(routeSquares(b).map(String)), hw = Math.max(halfWidth(a), halfWidth(b)) + 1;
    add(`cross:${a.id}:${b.id}:${n}`, `‘${a.name}’ and ‘${b.name}’ cross with no Stop or Give way sign near.`,
      routeSquares(a).filter(c => theirs.has(String(c)) && Math.hypot(c[0] + 0.5 - x, c[1] + 0.5 - y) <= hw));
  })));
  for (const [p, path] of ((ev && ev.paths) || []).entries()) for (const r of t.routes) {
    const hit = new Map();
    let found = false;
    for (const leg of path.legs) {
      let run = 0;
      for (const { a, b } of segsOf(leg)) {
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(len * 4));
        for (let k = 0; k < n; k++) {
          const x = a[0] + (b[0] - a[0]) * (k + 0.5) / n, y = a[1] + (b[1] - a[1]) * (k + 0.5) / n;
          if (!pointInBand(x, y, r) || frames.some(f => inFrame(x, y, f, 1))) { run = 0; continue; }
          run += len / n;
          hit.set(Math.floor(x) + ',' + Math.floor(y), [Math.floor(x), Math.floor(y)]);
          if (run >= 1) found = true;
        }
      }
    }
    if (found) add(`path:${r.id}:${p}`, `The walking path for ‘${path.name}’ crosses ‘${r.name}’ away from a crossing.`, [...hit.values()]);
  }
  if (!t.signs.some(s => s.type === 'speed')) add('speed', 'There is no speed limit sign anywhere.', []);
  return out;
}

/* ---------- drawing (fixed colours: the floor is always light) ---------- */
const signSize = px => Math.max(18, Math.min(34, px * 1.8));
function polyline(G, pts, px) {
  G.beginPath();
  pts.forEach(([x, y], i) => (i ? G.lineTo(x * px, y * px) : G.moveTo(x * px, y * px)));
}
function textPlate(G, text, x, y, font = 11, colour = '#111827') {
  G.font = `700 ${font}px Segoe UI, Arial, sans-serif`; G.textAlign = 'center'; G.textBaseline = 'middle';
  const w = G.measureText(text).width + 8;
  G.fillStyle = 'rgba(255,255,255,.92)'; G.fillRect(x - w / 2, y - font / 2 - 3, w, font + 6);
  G.fillStyle = colour; G.fillText(text, x, y + 0.5);
}
function chevron(G, x, y, ang, s) {
  const c = Math.cos(ang), n = Math.sin(ang);
  G.beginPath();
  G.moveTo(x - s * c + s * n, y - s * n - s * c);
  G.lineTo(x, y);
  G.lineTo(x - s * c - s * n, y - s * n + s * c);
  G.stroke();
}
function drawRoute(G, px, r) {
  const hw = halfWidth(r) * px, colour = VEHICLES[r.vehicle].colour, alpha = G.globalAlpha;
  G.lineJoin = 'round'; G.lineCap = 'butt'; G.setLineDash([]);
  polyline(G, r.pts, px);
  G.strokeStyle = colour; G.lineWidth = hw * 2; G.globalAlpha = alpha * 0.26; G.stroke();
  G.globalAlpha = alpha;
  G.lineWidth = 1.5;
  for (const { a, b } of segsOf(r.pts)) {
    const o = onSeg(a[0], a[1], a, b), nx = -o.uy * hw, ny = o.ux * hw;
    for (const way of [1, -1]) {
      G.beginPath(); G.moveTo(a[0] * px + nx * way, a[1] * px + ny * way); G.lineTo(b[0] * px + nx * way, b[1] * px + ny * way); G.stroke();
    }
  }
  polyline(G, r.pts, px);
  G.lineWidth = 1.5; G.setLineDash([8, 6]); G.stroke(); G.setLineDash([]);
  // arrows along the middle: one way, or back to back for two-way
  G.lineWidth = 2.5; G.strokeStyle = '#111827';
  const s = Math.max(4, Math.min(7, px * 0.4));
  for (const { a, b } of segsOf(r.pts)) {
    const dx = (b[0] - a[0]) * px, dy = (b[1] - a[1]) * px, len = Math.hypot(dx, dy), ang = Math.atan2(dy, dx), n = Math.max(1, Math.floor(len / 90));
    if (len < s * 4) continue;
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n, x = a[0] * px + dx * f, y = a[1] * px + dy * f, gap = r.twoWay ? s * 1.3 : 0;
      chevron(G, x + Math.cos(ang) * (r.twoWay ? gap : s / 2), y + Math.sin(ang) * (r.twoWay ? gap : s / 2), ang, s);
      if (r.twoWay) chevron(G, x - Math.cos(ang) * gap, y - Math.sin(ang) * gap, ang + Math.PI, s);
    }
  }
}
function drawRouteName(G, px, r) {
  const s = segsOf(r.pts).sort((p, q) => Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]) - Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]))[0];
  // a quarter of the way along, clear of the arrows in the middle
  textPlate(G, r.name, (s.a[0] + (s.b[0] - s.a[0]) * 0.22) * px, (s.a[1] + (s.b[1] - s.a[1]) * 0.22) * px, 11);
}
function drawCrossing(G, px, c) {
  const f = crossingFrame(c), hl = f.hl * px, hw = f.hw * px, bar = Math.max(4, Math.min(12, hw / 3));
  G.save();
  G.translate(f.x * px, f.y * px); G.rotate(Math.atan2(f.uy, f.ux));
  G.setLineDash([]);
  G.fillStyle = '#fff'; G.fillRect(-hl, -hw, hl * 2, hw * 2);
  const n = Math.max(2, Math.round(hw / bar)), step = hw * 2 / (n * 2 + 1);
  G.fillStyle = '#1f2937';
  for (let k = 0; k < n; k++) G.fillRect(-hl, -hw + step * (k * 2 + 1), hl * 2, step);
  G.strokeStyle = '#111827'; G.lineWidth = 1.5; G.strokeRect(-hl, -hw, hl * 2, hw * 2);
  G.restore();
}
function drawBarrier(G, px, b) {
  G.lineJoin = 'round'; G.lineCap = 'butt';
  const w = Math.max(3, Math.min(8, px * 0.35));
  polyline(G, b.pts, px);
  G.setLineDash([]); G.strokeStyle = '#111827'; G.lineWidth = w + 2; G.stroke();
  G.strokeStyle = '#facc15'; G.lineWidth = w; G.stroke();
  G.setLineDash([w, w]); G.strokeStyle = '#111827'; G.stroke(); G.setLineDash([]);
  for (const [x, y] of b.pts) { G.fillStyle = '#111827'; G.fillRect(x * px - w * 0.8, y * px - w * 0.8, w * 1.6, w * 1.6); }
}
const signWords = s => (s.type === 'speed' ? `${s.value} ${s.unit === 'kmh' ? 'km/h' : 'mph'}` : s.type === 'parking' ? 'Parking' : SIGN_TYPES[s.type]);
// each sign drawn inside a square of side z centred on 0,0. Different shapes, so they read without colour
function drawSignFace(G, s, z) {
  const r = z / 2, circle = (fill, line, lw) => {
    G.beginPath(); G.arc(0, 0, r - lw / 2, 0, Math.PI * 2); G.fillStyle = fill; G.fill(); G.strokeStyle = line; G.lineWidth = lw; G.stroke();
  };
  const plate = fill => { G.fillStyle = fill; G.fillRect(-r, -r, z, z); G.strokeStyle = '#111827'; G.lineWidth = 1.5; G.strokeRect(-r, -r, z, z); };
  const letter = (t, size, colour, dy = 0) => { G.font = `700 ${size}px Segoe UI, Arial, sans-serif`; G.textAlign = 'center'; G.textBaseline = 'middle'; G.fillStyle = colour; G.fillText(t, 0, dy + 0.5, z * 0.86); };
  G.setLineDash([]); G.lineCap = 'butt'; G.lineJoin = 'miter';
  if (s.type === 'stop') {
    G.beginPath();
    for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + k * Math.PI / 4; G.lineTo(Math.cos(a) * r * 1.08, Math.sin(a) * r * 1.08); }
    G.closePath(); G.fillStyle = '#b91c1c'; G.fill(); G.strokeStyle = '#111827'; G.lineWidth = 1.5; G.stroke();
    letter('STOP', z * 0.34, '#fff');
  } else if (s.type === 'giveway') {
    G.beginPath(); G.moveTo(-r, -r * 0.8); G.lineTo(r, -r * 0.8); G.lineTo(0, r); G.closePath();
    G.fillStyle = '#fff'; G.fill(); G.lineWidth = z * 0.16; G.strokeStyle = '#b91c1c'; G.stroke();
  } else if (s.type === 'speed') {
    circle('#fff', '#b91c1c', z * 0.14); letter(String(s.value), z * 0.5, '#111827');
  } else if (s.type === 'noentry') {
    circle('#b91c1c', '#111827', 1.5); G.fillStyle = '#fff'; G.fillRect(-r * 0.65, -r * 0.2, r * 1.3, r * 0.4);
  } else if (s.type === 'nopeds') {
    circle('#fff', '#b91c1c', z * 0.12);
    G.strokeStyle = '#111827'; G.fillStyle = '#111827'; G.lineWidth = z * 0.09;
    G.beginPath(); G.arc(0, -r * 0.46, z * 0.08, 0, Math.PI * 2); G.fill();
    G.beginPath(); G.moveTo(0, -r * 0.3); G.lineTo(0, r * 0.12); G.lineTo(-r * 0.3, r * 0.6); G.moveTo(0, r * 0.12); G.lineTo(r * 0.3, r * 0.6); G.moveTo(-r * 0.34, 0); G.lineTo(r * 0.34, -r * 0.08); G.stroke();
    G.strokeStyle = '#b91c1c'; G.lineWidth = z * 0.11; G.beginPath(); G.moveTo(-r * 0.62, -r * 0.62); G.lineTo(r * 0.62, r * 0.62); G.stroke();
  } else if (s.type === 'oneway') {
    plate('#1d4ed8');
    G.save(); G.rotate(s.dir * Math.PI / 4);
    G.fillStyle = '#fff'; G.beginPath();
    G.moveTo(r * 0.75, 0); G.lineTo(r * 0.1, -r * 0.55); G.lineTo(r * 0.1, -r * 0.2); G.lineTo(-r * 0.7, -r * 0.2);
    G.lineTo(-r * 0.7, r * 0.2); G.lineTo(r * 0.1, r * 0.2); G.lineTo(r * 0.1, r * 0.55); G.closePath(); G.fill();
    G.restore();
  } else if (s.type === 'horn') {
    circle('#1d4ed8', '#111827', 1.5);
    G.fillStyle = '#fff'; G.beginPath(); G.moveTo(-r * 0.55, -r * 0.18); G.lineTo(-r * 0.2, -r * 0.18); G.lineTo(r * 0.3, -r * 0.55); G.lineTo(r * 0.3, r * 0.55); G.lineTo(-r * 0.2, r * 0.18); G.lineTo(-r * 0.55, r * 0.18); G.closePath(); G.fill();
    G.strokeStyle = '#fff'; G.lineWidth = z * 0.07; G.beginPath(); G.arc(r * 0.25, 0, r * 0.4, -0.8, 0.8); G.stroke();
  } else if (s.type === 'mirror') {
    circle('#e5e7eb', '#111827', z * 0.12);
    G.strokeStyle = '#111827'; G.lineWidth = z * 0.08;
    for (const k of [0.25, 0.55]) { G.beginPath(); G.arc(0, 0, r * k, Math.PI * 0.95, Math.PI * 1.55); G.stroke(); }
  } else if (s.type === 'loading') {
    plate('#fff');
    G.setLineDash([3, 2]); G.strokeStyle = '#111827'; G.lineWidth = 1.5; G.strokeRect(-r * 0.72, -r * 0.72, z * 0.72, z * 0.72); G.setLineDash([]);
    letter('L', z * 0.52, '#111827');
  } else {
    plate('#1d4ed8'); letter('P', z * 0.68, '#fff');
  }
}
function drawSign(G, px, s, size = signSize(px)) {
  G.save();
  G.translate(s.x * px, s.y * px);
  drawSignFace(G, s, size);
  // on a very small drawing the words would run into each other; the panel lists every sign
  if (px >= 9) textPlate(G, signWords(s), 0, size / 2 + 8, 10);
  G.restore();
}
// Routes, crossings, barriers and signs of whatever state is in place. `faint` for the ordinary layout
function drawTraffic(G, px, o = {}) {
  if (!state.traffic) return;
  const t = trafficNow(), routes = o.routes !== false, signs = o.signs !== false;
  G.save();
  G.globalAlpha = o.faint ? 0.45 : 1;
  if (routes) { t.routes.forEach(r => drawRoute(G, px, r)); t.crossings.forEach(c => drawCrossing(G, px, c)); }
  if (signs) t.barriers.forEach(b => drawBarrier(G, px, b));
  if (routes && !o.faint) t.routes.forEach(r => drawRouteName(G, px, r));
  if (signs) t.signs.forEach(s => drawSign(G, px, s, o.faint ? signSize(px) * 0.8 : signSize(px)));
  G.restore();
}

/* ---------- the mode ---------- */
ui.showRoutes = true;   // the View switches
ui.showSigns = true;
ui.traffic = { tool: 'select', sel: null, draft: null, cursor: null, drag: null, look: null, keys: false,
  next: { vehicle: 'forklift', twoWay: true, width: null }, sign: { type: 'stop', value: 10, unit: 'mph', dir: 0 } };
const TRAFFIC_TOOLS = {
  select: 'Click a route, crossing, sign or barrier to change or move it.',
  route: 'Click along the way the vehicle goes. Enter or double-click ends it.',
  crossing: 'Click a vehicle route where people cross it.',
  sign: 'Click the floor to put the sign there.',
  barrier: 'Click along the barrier. Enter or double-click ends it.'
};
const KIND_LISTS = { route: 'routes', crossing: 'crossings', sign: 'signs', barrier: 'barriers' };
const drawingTool = () => ui.traffic.tool === 'route' || ui.traffic.tool === 'barrier';
function selThing() {
  const s = ui.traffic.sel;
  return (s && trafficNow()[KIND_LISTS[s.kind]].find(o => o.id === s.id)) || null;
}
const nextWidth = () => { const n = ui.traffic.next; return n.width || VEHICLES[n.vehicle][n.twoWay ? 'two' : 'one']; };

function enterTraffic() {
  if (ui.mode === 'traffic') return;
  if (ui.picking) endPicking();
  if (ui.placing) stopPlacing();
  if (ui.preview) exitPreview();
  if (ui.bgTool) setBgTool(null);
  ui.drag = null;
  $('#scorePop').classList.add('hidden');
  setMode('traffic');
  // on a narrow screen the panel is below the floor: start at the floor
  if (innerWidth <= 760) $('#toolbar').scrollIntoView({ block: 'start' });
}
const leaveTraffic = () => setMode('arrange');
// called by setMode, whatever asked for the mode
function trafficShown(on) {
  const t = ui.traffic;
  if (!on) Object.assign(t, { tool: 'select', sel: null, draft: null, cursor: null, drag: null, look: null, keys: false });
  document.body.classList.toggle('traffic', on);
  $('#trafficPanel').classList.toggle('hidden', !on);
  $('#trafficTools').classList.toggle('hidden', !on);
  $('#modeSeg').classList.toggle('hidden', on);
  $('#btnTraffic').classList.toggle('on', on);
  $('#btnTraffic').setAttribute('aria-pressed', on);
  if (on) renderTraffic();
}
function setTool(tool) {
  const t = ui.traffic;
  t.tool = tool; t.draft = null; t.cursor = null; t.look = null;
  if (tool !== 'select') t.sel = null;
  // what is about to be drawn must be visible
  if (tool === 'route' || tool === 'crossing') showSwitch('#optRoutes');
  if (tool === 'sign' || tool === 'barrier') showSwitch('#optSigns');
  cv.style.cursor = tool === 'select' ? 'default' : 'crosshair';
  trafficChanged();
}
function showSwitch(id) {
  const box = $(id);
  if (box.checked) return;
  box.checked = true;
  box.dispatchEvent(new Event('change'));
}
// something on screen only: no change to the project
function trafficChanged() { updateSelTools(); renderTraffic(); render(); }
function selectThing(kind, id, pt) {
  ui.traffic.sel = kind ? { kind, id, ...(pt !== undefined ? { pt } : {}) } : null;
  ui.traffic.look = null;
  trafficChanged();
}

/* ---------- adding, changing, removing: each one undo step ---------- */
function room(kind) {
  const list = KIND_LISTS[kind];
  if (trafficNow()[list].length < TRAFFIC_MAX[list]) return true;
  toast(`A plan holds up to ${TRAFFIC_MAX[list]} ${list}.`);
  return false;
}
function finishDraft() {
  const d = ui.traffic.draft;
  if (!d) return;
  if (d.pts.length < 2) return toast('Click at least two points, then finish.');
  if (!room(d.kind)) return;
  pushUndo();
  const t = trafficEdit(), id = uid();
  if (d.kind === 'route') {
    let n = t.routes.length + 1;
    while (t.routes.some(r => r.name === 'Route ' + n)) n++;
    const x = ui.traffic.next;
    t.routes.push({ id, name: 'Route ' + n, vehicle: x.vehicle, width: nextWidth(), twoWay: x.twoWay, pts: d.pts });
  } else t.barriers.push({ id, pts: d.pts });
  Object.assign(ui.traffic, { draft: null, cursor: null, tool: 'select', sel: { kind: d.kind, id } });
  cv.style.cursor = 'default';
  refreshAll();
}
function addCrossing(x, y, width = 2) {
  if (!room('crossing')) return;
  pushUndo();
  const id = uid();
  trafficEdit().crossings.push({ id, x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000, width });
  ui.traffic.sel = { kind: 'crossing', id };
  ui.traffic.look = null;
  refreshAll();
}
function addSign(x, y) {
  if (!room('sign')) return;
  pushUndo();
  const id = uid(), s = ui.traffic.sign;
  trafficEdit().signs.push({ id, type: s.type, x, y, ...(s.type === 'speed' ? { value: s.value, unit: s.unit } : {}), ...(s.type === 'oneway' ? { dir: s.dir } : {}) });
  ui.traffic.sel = { kind: 'sign', id };
  refreshAll();
}
function deleteSelected() {
  const s = ui.traffic.sel, o = selThing();
  if (!o) return;
  pushUndo();
  state.traffic[KIND_LISTS[s.kind]] = state.traffic[KIND_LISTS[s.kind]].filter(x => x.id !== s.id);
  ui.traffic.sel = null;
  refreshAll();
  toast(`${{ route: 'Route', crossing: 'Crossing', sign: 'Sign', barrier: 'Barrier' }[s.kind]} deleted · Ctrl+Z to undo`);
}
function removePoint() {
  const s = ui.traffic.sel, o = selThing();
  if (!o || s.pt === undefined || !o.pts) return;
  if (o.pts.length <= 2) return toast('A line needs two points. Delete the whole thing instead.');
  pushUndo();
  o.pts.splice(s.pt, 1);
  delete s.pt;
  refreshAll();
}
function addPoint() {
  const s = ui.traffic.sel, o = selThing();
  if (!o || !o.pts) return;
  if (o.pts.length >= TRAFFIC_MAX.points) return toast(`A line holds up to ${TRAFFIC_MAX.points} points.`);
  // halfway along the longest stretch, or the one after the point picked
  const lengths = segsOf(o.pts).map(({ a, b }) => Math.hypot(b[0] - a[0], b[1] - a[1]));
  const i = s.pt !== undefined && s.pt < o.pts.length - 1 ? s.pt : lengths.indexOf(Math.max(...lengths));
  pushUndo();
  o.pts.splice(i + 1, 0, [(o.pts[i][0] + o.pts[i + 1][0]) / 2, (o.pts[i][1] + o.pts[i + 1][1]) / 2]);
  s.pt = i + 1;
  refreshAll();
}
function changeThing(change) {
  const o = selThing();
  if (!o) return;
  pushUndo();
  change(o);
  refreshAll();
}

/* ---------- points: half squares, and straight or 45° lines from the last one ---------- */
const half = v => Math.round(v * 2) / 2;
function snapPoint(p, from, free) {
  const { cols, rows } = state.grid, clamp = (x, y) => [Math.max(0, Math.min(cols, x)), Math.max(0, Math.min(rows, y))];
  if (free) return clamp(Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100);
  if (!from) return clamp(half(p.x), half(p.y));
  const a = Math.round(Math.atan2(p.y - from[1], p.x - from[0]) / (Math.PI / 4)) * Math.PI / 4, sx = Math.round(Math.cos(a)), sy = Math.round(Math.sin(a));
  let n = half(((p.x - from[0]) * sx + (p.y - from[1]) * sy) / (sx * sx + sy * sy));
  // stop at the edge without leaving the line
  if (sx) n = Math.min(n, Math.max(0, (sx > 0 ? cols - from[0] : from[0])));
  if (sy) n = Math.min(n, Math.max(0, (sy > 0 ? rows - from[1] : from[1])));
  return clamp(from[0] + sx * n, from[1] + sy * n);
}
const samePoint = (a, b) => !!a && !!b && a[0] === b[0] && a[1] === b[1];

/* ---------- pointer ---------- */
// what is under the pointer: handles of the selected line first, then signs, crossings, barriers and routes
function thingAt(p, touch) {
  const t = trafficNow(), px = ui.px, near = (x, y, r) => Math.hypot(p.x - x, p.y - y) * px <= r, grab = touch ? 18 : 9;
  const o = selThing();
  if (o && o.pts) {
    const { kind, id } = ui.traffic.sel;
    let i = o.pts.findIndex(([x, y]) => near(x, y, grab));
    if (i >= 0) return { kind, id, part: 'pt', i };
    i = segsOf(o.pts).findIndex(({ a, b }) => Math.hypot(b[0] - a[0], b[1] - a[1]) * px > grab * 4 && near((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, grab));
    if (i >= 0) return { kind, id, part: 'mid', i };
  }
  const last = (list, test) => [...list].reverse().find(test);
  const sign = ui.showSigns && last(t.signs, s => near(s.x, s.y, signSize(px) / 2 + (touch ? 8 : 2)));
  if (sign) return { kind: 'sign', id: sign.id, part: 'move' };
  const crossing = ui.showRoutes && last(t.crossings, c => inFrame(p.x, p.y, crossingFrame(c), 3 / px));
  if (crossing) return { kind: 'crossing', id: crossing.id, part: 'move' };
  for (const [kind, shown] of [['barrier', ui.showSigns], ['route', ui.showRoutes]]) {
    if (!shown) continue;
    const list = t[KIND_LISTS[kind]];
    for (let n = list.length - 1; n >= 0; n--) {
      const r = list[n], i = r.pts.findIndex(([x, y]) => near(x, y, grab));
      if (i >= 0) return { kind, id: r.id, part: 'pt', i };
      if (segsOf(r.pts).some(({ a, b }) => onSeg(p.x, p.y, a, b).d * px <= Math.max(touch ? 12 : 6, kind === 'route' ? halfWidth(r) * px : 0))) return { kind, id: r.id, part: 'move' };
    }
  }
  return null;
}
function placeAt(p, free) {
  const u = ui.traffic;
  if (drawingTool()) {
    const d = u.draft || (u.draft = { kind: u.tool, pts: [] }), at = snapPoint(p, d.pts[d.pts.length - 1], free);
    u.cursor = at;
    if (!samePoint(at, d.pts[d.pts.length - 1])) {
      if (d.pts.length >= TRAFFIC_MAX.points) return toast(`A line holds up to ${TRAFFIC_MAX.points} points.`);
      d.pts.push(at);
    }
    trafficChanged();
  } else if (u.tool === 'crossing') {
    const n = nearestRoute(p.x, p.y);
    if (!n || n.d > halfWidth(n.route) + 1) return toast(n ? 'Click on a vehicle route.' : 'Draw a vehicle route first: a crossing goes across one.');
    addCrossing(n.x, n.y);
  } else if (u.tool === 'sign') addSign(...snapPoint(p, null, free));
}
function trafficDown(e) {
  const u = ui.traffic, p = cellAtF(e), touch = e.pointerType === 'touch';
  u.keys = false;
  if (drawingTool()) return placeAt(p, e.altKey);
  const hit = thingAt(p, touch);
  // with the crossing or sign tool, one already there is picked up rather than covered
  if (u.tool !== 'select' && !(hit && hit.kind === u.tool)) return placeAt(p, e.altKey);
  if (!hit) { if (u.sel || u.look) selectThing(null); return; }
  const o = trafficNow()[KIND_LISTS[hit.kind]].find(x => x.id === hit.id);
  u.drag = { ...hit, from: p, sx: e.clientX, sy: e.clientY, far: touch ? 10 : 4, was: JSON.parse(JSON.stringify(o)), moved: false };
  selectThing(hit.kind, hit.id, hit.part === 'pt' ? hit.i : undefined);
}
// moves the thing picked up, always working from where it was, so nothing creeps
function dragTo(d, p, free) {
  const o = selThing(), { cols, rows } = state.grid;
  if (!o) return;
  const dx = p.x - d.from.x, dy = p.y - d.from.y;
  if (d.part === 'move') {
    const xs = d.was.pts ? d.was.pts.map(q => q[0]) : [d.was.x], ys = d.was.pts ? d.was.pts.map(q => q[1]) : [d.was.y];
    const step = v => (free ? v : half(v)), within = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const mx = within(step(dx), -Math.min(...xs), cols - Math.max(...xs)), my = within(step(dy), -Math.min(...ys), rows - Math.max(...ys));
    if (o.pts) o.pts = d.was.pts.map(([x, y]) => [x + mx, y + my]);
    else if (d.kind === 'crossing') {
      // a crossing keeps to the middle of a route while it is near one
      const n = !free && nearestRoute(d.was.x + dx, d.was.y + dy);
      if (n && n.d <= halfWidth(n.route)) { o.x = n.x; o.y = n.y; } else { o.x = d.was.x + mx; o.y = d.was.y + my; }
    } else { o.x = d.was.x + mx; o.y = d.was.y + my; }
  } else {
    const pts = d.was.pts, i = d.i, at = { x: pts[i][0] + dx, y: pts[i][1] + dy };
    o.pts[i] = snapPoint(at, pts[i - 1] || pts[i + 1], free);
  }
}
window.addEventListener('pointermove', e => {
  if (!state || ui.mode !== 'traffic') return;
  const u = ui.traffic, d = u.drag, p = cellAtF(e);
  if (d) {
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < d.far) return;
    if (!d.moved) {
      d.moved = true;
      pushUndo();
      if (d.part === 'mid') {
        const o = selThing();
        if (o.pts.length >= TRAFFIC_MAX.points) { u.drag = null; return; }
        d.was.pts.splice(d.i + 1, 0, [(d.was.pts[d.i][0] + d.was.pts[d.i + 1][0]) / 2, (d.was.pts[d.i][1] + d.was.pts[d.i + 1][1]) / 2]);
        o.pts = d.was.pts.map(q => q.slice());
        d.i++; d.part = 'pt'; u.sel.pt = d.i;
        d.from = p;
      }
    }
    dragTo(d, p, e.altKey);
    render();
  } else if (u.draft && e.target === cv) {
    u.cursor = snapPoint(p, u.draft.pts[u.draft.pts.length - 1], e.altKey);
    render();
  }
});
function dragEnd() {
  const u = ui.traffic, d = u.drag;
  if (!d) return;
  u.drag = null;
  if (d.moved) return refreshAll();
  if (d.part === 'mid') { u.sel.pt = d.i; addPoint(); }
}
window.addEventListener('pointerup', dragEnd);
window.addEventListener('pointercancel', dragEnd);
cv.addEventListener('dblclick', () => { if (ui.mode === 'traffic' && ui.traffic.draft) finishDraft(); });

/* ---------- keyboard ---------- */
function undoDraftPoint() {
  const u = ui.traffic;
  if (!u.draft) return;
  u.draft.pts.pop();
  if (!u.draft.pts.length) u.draft = null;
  trafficChanged();
}
function cancelDraft() { ui.traffic.draft = null; ui.traffic.cursor = null; trafficChanged(); }
// true when the key has been dealt with. Keys that move or change objects do nothing here
function trafficKeydown(e) {
  const u = ui.traffic, k = e.key.toLowerCase(), button = e.target.tagName === 'BUTTON';
  if (e.ctrlKey || e.metaKey) {
    if (u.draft && k === 'z' && !e.shiftKey) { e.preventDefault(); undoDraftPoint(); return true; }
    if (k === 'a' || k === 'd') { e.preventDefault(); return true; }
    return false;
  }
  const step = e.shiftKey ? 5 : 1, by = { arrowleft: [-step, 0], arrowright: [step, 0], arrowup: [0, -step], arrowdown: [0, step] }[k];
  if (k === 'escape') {
    if (u.draft) cancelDraft();
    else if (u.sel || u.look) selectThing(null);
    else if (u.tool !== 'select') setTool('select');
  } else if (k === 'enter') {
    if (button || !u.draft) return false;
    finishDraft();
  } else if (k === 'delete' || k === 'backspace') {
    if (u.draft) undoDraftPoint();
    else if (u.sel && u.sel.pt !== undefined && selThing()?.pts?.length > 2) removePoint();
    else if (u.sel) deleteSelected();
  } else if (k === ' ' && u.tool !== 'select' && !button) {
    // drawing from the keyboard: arrows move the mark, Space puts a point there
    const at = u.cursor || [half(state.grid.cols / 2), half(state.grid.rows / 2)];
    u.keys = true; u.cursor = at;
    placeAt({ x: at[0], y: at[1] }, true);
  } else if (by && u.tool !== 'select') {
    const at = u.cursor || [half(state.grid.cols / 2), half(state.grid.rows / 2)];
    u.keys = true;
    u.cursor = [Math.max(0, Math.min(state.grid.cols, at[0] + by[0])), Math.max(0, Math.min(state.grid.rows, at[1] + by[1]))];
    render();
  } else if (by && u.sel) nudgeThing(by[0], by[1]);
  else return k === 'r' || k === 'p' || k === 'b';
  e.preventDefault();
  return true;
}
function nudgeThing(dx, dy) {
  const s = ui.traffic.sel, o = selThing(), { cols, rows } = state.grid;
  if (!o) return;
  const pts = o.pts ? (s.pt !== undefined ? [o.pts[s.pt]] : o.pts) : [[o.x, o.y]];
  const mx = Math.max(-Math.min(...pts.map(p => p[0])), Math.min(cols - Math.max(...pts.map(p => p[0])), dx));
  const my = Math.max(-Math.min(...pts.map(p => p[1])), Math.min(rows - Math.max(...pts.map(p => p[1])), dy));
  if (!mx && !my) return;
  const key = 'traffic:' + s.id + ':' + s.pt, now = Date.now();
  if (!(nudgeRun && nudgeRun.key === key && now - nudgeRun.at < 1500)) pushUndo();
  nudgeRun = { key, at: now };
  const live = selThing();
  if (live.pts) live.pts.forEach((p, i) => { if (s.pt === undefined || s.pt === i) live.pts[i] = [p[0] + mx, p[1] + my]; });
  else { live.x += mx; live.y += my; }
  refreshAll();
}

/* ---------- on the floor, on screen only ---------- */
function drawTrafficMarks() {
  if (ui.mode !== 'traffic') return;
  const u = ui.traffic, px = ui.px, o = selThing();
  g.save();
  g.setLineDash([]);
  const issue = u.look && trafficIssues().find(i => i.key === u.look);
  if (issue && issue.cells.length) {
    const set = issue.cells.map(([x, y]) => [x, y]);
    g.fillStyle = 'rgba(245,158,11,.35)';
    for (const [x, y] of set) g.fillRect(x * px, y * px, px, px);
    g.strokeStyle = '#b45309'; g.lineWidth = 3; g.beginPath();
    for (const [a, b, c, d] of edgesOf(set)) { g.moveTo(a * px, b * px); g.lineTo(c * px, d * px); }
    g.stroke();
  }
  const dot = (x, y, r, fill = '#fff') => { g.beginPath(); g.arc(x * px, y * px, r, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); g.strokeStyle = '#2e5eaa'; g.lineWidth = 2; g.stroke(); };
  if (o && o.pts) {
    g.strokeStyle = '#2e5eaa'; g.lineWidth = 2.5; g.setLineDash([6, 4]); polyline(g, o.pts, px); g.stroke(); g.setLineDash([]);
    for (const { a, b } of segsOf(o.pts)) {
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) * px <= 36) continue;
      const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
      dot(x, y, 7);
      g.beginPath(); g.moveTo(x * px - 4, y * px); g.lineTo(x * px + 4, y * px); g.moveTo(x * px, y * px - 4); g.lineTo(x * px, y * px + 4); g.lineWidth = 1.5; g.stroke();
    }
    o.pts.forEach(([x, y], i) => dot(x, y, 6, u.sel.pt === i ? '#2e5eaa' : '#fff'));
  } else if (o) {
    g.strokeStyle = '#2e5eaa'; g.lineWidth = 3;
    if (u.sel.kind === 'sign') { const z = signSize(px) + 8; g.strokeRect(o.x * px - z / 2, o.y * px - z / 2, z, z); }
    else {
      const f = crossingFrame(o);
      g.save(); g.translate(f.x * px, f.y * px); g.rotate(Math.atan2(f.uy, f.ux)); g.strokeRect(-f.hl * px - 4, -f.hw * px - 4, f.hl * px * 2 + 8, f.hw * px * 2 + 8); g.restore();
    }
  }
  if (u.draft) {
    const pts = u.draft.pts.concat(u.cursor && !samePoint(u.cursor, u.draft.pts[u.draft.pts.length - 1]) ? [u.cursor] : []);
    if (pts.length > 1) {
      if (u.draft.kind === 'route') {
        polyline(g, pts, px); g.strokeStyle = VEHICLES[u.next.vehicle].colour; g.globalAlpha = 0.25; g.lineJoin = 'round';
        g.lineWidth = nextWidth() / state.grid.cellSize * px; g.stroke(); g.globalAlpha = 1;
      }
      polyline(g, pts, px); g.strokeStyle = '#2e5eaa'; g.lineWidth = 2; g.setLineDash([6, 4]); g.stroke(); g.setLineDash([]);
    }
    u.draft.pts.forEach(([x, y]) => dot(x, y, 4.5));
  }
  if (u.tool !== 'select' && u.cursor && (u.draft || u.keys)) {
    const x = u.cursor[0] * px, y = u.cursor[1] * px;
    g.strokeStyle = '#111827'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(x - 9, y); g.lineTo(x + 9, y); g.moveTo(x, y - 9); g.lineTo(x, y + 9); g.stroke();
  }
  g.restore();
}

/* ---------- the row above the floor ---------- */
function thingName(kind, o) {
  if (kind === 'route') return o.name;
  if (kind === 'sign') return o.type === 'speed' ? `Speed limit ${signWords(o)}` : SIGN_TYPES[o.type];
  const list = trafficNow()[KIND_LISTS[kind]];
  return `${kind === 'crossing' ? 'Crossing' : 'Barrier'} ${list.findIndex(x => x.id === o.id) + 1}`;
}
function trafficBar(el) {
  const u = ui.traffic, o = selThing();
  el.classList.remove('measuring');
  $$('#trafficTools button').forEach(b => { b.classList.toggle('on', b.dataset.tool === u.tool); b.setAttribute('aria-pressed', b.dataset.tool === u.tool); });
  const held = el.contains(document.activeElement) && document.activeElement.dataset.t;
  const button = (a, i, words) => `<button class="b" type="button" data-t="${a}" title="${words}" aria-label="${words}">${icon(i)}<span>${words}</span></button>`;
  if (u.draft) {
    el.innerHTML = `<span class="hint">${u.draft.pts.length} point${u.draft.pts.length > 1 ? 's' : ''}</span>` +
      button('finish', 'check', 'Finish') + button('back', 'undo', 'Undo point') + button('cancel', 'x', 'Cancel');
  } else if (o) {
    el.innerHTML = `<span class="name">${esc(thingName(u.sel.kind, o))}</span>` +
      (u.sel.pt !== undefined && o.pts && o.pts.length > 2 ? button('removePoint', 'minus', 'Remove point') : '') +
      button('delete', 'trash', 'Delete') + button('deselect', 'x', 'Deselect');
  } else el.innerHTML = `<span class="hint">${TRAFFIC_TOOLS[u.tool]}</span>`;
  if (held) el.querySelector(`[data-t="${held}"]`)?.focus();
}
const TRAFFIC_ACTS = { finish: finishDraft, back: undoDraftPoint, cancel: cancelDraft, removePoint, addPoint, delete: deleteSelected, deselect: () => selectThing(null) };

/* ---------- the panel ---------- */
function renderTraffic() {
  if (!state || ui.mode !== 'traffic') return;
  const u = ui.traffic, t = trafficNow();
  if (u.sel && !selThing()) u.sel = null;
  const o = selThing(), kind = u.sel && u.sel.kind;
  const set = (id, v) => { const el = $(id); if (document.activeElement !== el) el.value = v; };
  const show = (id, on) => $(id).classList.toggle('hidden', !on);
  // one set of route fields, for the route picked or the next one to be drawn
  const route = kind === 'route' ? o : !o && u.tool === 'route' ? { ...u.next, width: nextWidth() } : null;
  show('#tpThing', !!(route || o));
  $('#tpThingHead').textContent = o ? thingName(kind, o) : 'The next route';
  show('#tpRoute', !!route);
  show('#tpNameRow', kind === 'route');
  if (route) {
    if (kind === 'route') set('#tpName', route.name);
    set('#tpVehicle', route.vehicle); set('#tpWidth', route.width); set('#tpWay', route.twoWay ? '2' : '1');
  }
  show('#tpCrossing', kind === 'crossing');
  if (kind === 'crossing') set('#tpCrossWidth', o.width);
  const sign = kind === 'sign' ? o : !o && u.tool === 'sign' ? u.sign : null;
  show('#tpSignNew', u.tool === 'sign' || kind === 'sign');
  show('#tpSpeed', !!sign && sign.type === 'speed');
  show('#tpTurn', !!sign && sign.type === 'oneway');
  if (u.tool === 'sign' || kind === 'sign') set('#tpSignType', sign ? sign.type : u.sign.type);
  if (sign && sign.type === 'speed') { set('#tpSpeedValue', sign.value); set('#tpSpeedUnit', sign.unit); }
  if (!o && u.tool === 'sign') { show('#tpThing', true); $('#tpThingHead').textContent = 'The next sign'; }
  show('#tpSelActs', !!o);
  show('#tpAddPoint', !!(o && o.pts));
  show('#tpRemovePoint', !!(o && o.pts && u.sel.pt !== undefined && o.pts.length > 2));

  const held = document.activeElement?.closest?.('#tpLook,#tpDrawn') ? document.activeElement.dataset.key : null;
  const issues = trafficIssues();
  if (u.look && !issues.some(i => i.key === u.look)) u.look = null;
  $('#tpLookCount').textContent = issues.length || '';
  $('#tpLook').innerHTML = !t.routes.length ? '<div class="empty">Draw a vehicle route and anything to look at is listed here.</div>'
    : (issues.length ? issues.map(i => `<div class="tpissue${u.look === i.key ? ' on' : ''}"><button type="button" class="where" data-key="${esc(i.key)}" aria-pressed="${u.look === i.key}">${esc(i.text)}</button>` +
      (i.fix ? `<button type="button" class="btn sm" data-fix="${esc(i.key)}" data-key="fix:${esc(i.key)}">${esc(i.fix.label)}</button>` : '') + '</div>').join('')
      : '<div class="small muted">Nothing found to look at. Check the plan on site as well.</div>') +
    (ui.lastEval?.isDraft && usableJobs().length ? '<div class="small muted">Walking paths are only checked when everything fits (see the button above the floor).</div>' : '');
  const drawn = Object.keys(KIND_LISTS).flatMap(k => t[KIND_LISTS[k]].map(x => [k, x]));
  $('#tpDrawn').innerHTML = drawn.map(([k, x]) => `<button type="button" class="btn sm${u.sel?.id === x.id ? ' on' : ''}" data-kind="${k}" data-id="${esc(x.id)}" data-key="${esc(x.id)}">${esc(thingName(k, x))}</button>`).join('') ||
    '<span class="small muted">Nothing yet.</span>';
  for (const k of Object.keys(INFO_FIELDS)) set('#tpInfo_' + k, t.info[k] || '');
  if (held) document.querySelector(`#trafficPanel [data-key="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
}
function wireTraffic() {
  $('#btnTraffic').onclick = () => (ui.mode === 'traffic' ? leaveTraffic() : enterTraffic());
  $('#menuTraffic').onclick = () => { closeMenus(); enterTraffic(); };
  $('#tpBack').onclick = leaveTraffic;
  $$('#trafficTools button').forEach(b => b.onclick = () => setTool(b.dataset.tool));
  $('#selTools').addEventListener('click', e => { const a = e.target.closest('[data-t]')?.dataset.t; if (a) TRAFFIC_ACTS[a](); });
  $('#tpDelete').onclick = deleteSelected;
  $('#tpDeselect').onclick = () => selectThing(null);
  $('#tpAddPoint').onclick = addPoint;
  $('#tpRemovePoint').onclick = removePoint;
  $('#tpVehicle').innerHTML = Object.entries(VEHICLES).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('');
  $('#tpSignType').innerHTML = Object.entries(SIGN_TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  // a route field changes the route picked, or else the next one drawn
  const field = (id, onRoute, onNext) => ($(id).onchange = e => {
    if (ui.traffic.sel?.kind === 'route') changeThing(r => onRoute(r, e.target.value));
    else { onNext(ui.traffic.next, e.target.value); trafficChanged(); }
  });
  const standard = r => VEHICLES[r.vehicle][r.twoWay ? 'two' : 'one'];
  // a width still at its example follows the vehicle and direction; a typed one is left alone
  const follow = (r, change) => { const was = r.width === standard(r); change(); if (was) r.width = standard(r); };
  $('#tpName').onchange = e => { const v = e.target.value.trim().slice(0, 60); if (v) changeThing(r => (r.name = v)); else renderTraffic(); };
  field('#tpVehicle', (r, v) => follow(r, () => (r.vehicle = v)), (n, v) => (n.vehicle = v));
  field('#tpWay', (r, v) => follow(r, () => (r.twoWay = v === '2')), (n, v) => (n.twoWay = v === '2'));
  const metres = (v, max) => { const n = parseFloat(String(v).replace(',', '.')); return n > 0 ? Math.round(Math.max(0.5, Math.min(max, n)) * 100) / 100 : null; };
  field('#tpWidth', (r, v) => (r.width = metres(v, 20) || r.width), (n, v) => (n.width = metres(v, 20)));
  $('#tpCrossWidth').onchange = e => { const v = metres(e.target.value, 30); if (v) changeThing(c => (c.width = v)); else renderTraffic(); };
  const signChange = change => {
    if (ui.traffic.sel?.kind === 'sign') changeThing(change);
    else { change(ui.traffic.sign); trafficChanged(); }
  };
  $('#tpSignType').onchange = e => {
    // with the Sign tool the list is for the next one, not the one just placed
    if (ui.traffic.tool === 'sign') ui.traffic.sel = null;
    signChange(s => {
    s.type = e.target.value;
    if (s.type === 'speed') { s.value = s.value || 10; s.unit = s.unit || 'mph'; }
    if (s.type === 'oneway') s.dir = s.dir || 0;
    });
  };
  $('#tpSpeedValue').onchange = e => { const v = Math.round(+e.target.value); if (v >= 1 && v <= 99) signChange(s => (s.value = v)); else renderTraffic(); };
  $('#tpSpeedUnit').onchange = e => signChange(s => (s.unit = e.target.value));
  $('#tpTurnBtn').onclick = () => signChange(s => (s.dir = ((s.dir || 0) + 1) % 8));
  $('#tpLook').addEventListener('click', e => {
    const fix = e.target.closest('[data-fix]')?.dataset.fix, key = e.target.closest('.where')?.dataset.key;
    if (fix) return trafficIssues().find(i => i.key === fix)?.fix.run();
    if (!key) return;
    const u = ui.traffic;
    u.look = u.look === key ? null : key;
    u.sel = null;
    showSwitch('#optRoutes');
    trafficChanged();
    if (innerWidth <= 760 && u.look) $('#canvasWrap').scrollIntoView({ block: 'nearest' });
  });
  $('#tpDrawn').addEventListener('click', e => {
    const b = e.target.closest('[data-id]');
    if (!b) return;
    if (ui.traffic.tool !== 'select') setTool('select');
    showSwitch(b.dataset.kind === 'route' || b.dataset.kind === 'crossing' ? '#optRoutes' : '#optSigns');
    selectThing(b.dataset.kind, b.dataset.id);
  });
  $('#tpPaint').onclick = () => { leaveTraffic(); goStep(1); usePaint('cells', 4); $('#paintTypes button[data-v="4"]').focus(); };
  $('#tpInfo').innerHTML = Object.entries(INFO_FIELDS).map(([k, [label, max]]) => `<label for="tpInfo_${k}">${label}</label>` +
    (k === 'notes' ? `<textarea id="tpInfo_${k}" rows="3" maxlength="${max}"></textarea>` : `<input type="text" id="tpInfo_${k}" maxlength="${max}">`)).join('');
  for (const k of Object.keys(INFO_FIELDS)) $('#tpInfo_' + k).onchange = e => {
    pushUndo();
    trafficEdit().info[k] = e.target.value;
    refreshAll();
  };
  $('#tpPrint').onclick = openExport;
  $('#optRoutes').onchange = e => { ui.showRoutes = e.target.checked; render(); };
  $('#optSigns').onchange = e => { ui.showSigns = e.target.checked; render(); };
}

/* ---------- the printed traffic management plan ---------- */
const TRAFFIC_FOOT = 'A planning aid. Check it against your own risk assessment and site rules.';
function wrapText(G, text, width) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let row = '';
    for (const word of para.split(' ')) {
      const next = row ? row + ' ' + word : word;
      if (row && G.measureText(next).width > width) { out.push(row); row = word; } else row = next;
    }
    // a single word longer than the line is broken
    while (G.measureText(row).width > width && row.length > 1) {
      let n = row.length - 1;
      while (n > 1 && G.measureText(row.slice(0, n)).width > width) n--;
      out.push(row.slice(0, n)); row = row.slice(n);
    }
    out.push(row);
  }
  return out;
}
// the part of the drawing to show: the floor, and anything of the plan beyond it
function trafficBox(t) {
  const bb = contentBBox(), { cols, rows } = state.grid;
  const take = (x, y, r) => {
    bb.x0 = Math.max(0, Math.min(bb.x0, Math.floor(x - r))); bb.y0 = Math.max(0, Math.min(bb.y0, Math.floor(y - r)));
    bb.x1 = Math.min(cols - 1, Math.max(bb.x1, Math.ceil(x + r) - 1)); bb.y1 = Math.min(rows - 1, Math.max(bb.y1, Math.ceil(y + r) - 1));
  };
  t.routes.forEach(r => r.pts.forEach(([x, y]) => take(x, y, halfWidth(r))));
  t.barriers.forEach(b => b.pts.forEach(([x, y]) => take(x, y, 0.5)));
  [...t.signs, ...t.crossings].forEach(o => take(o.x, o.y, 1.5));
  return bb;
}
function issueMark(G, x, y, n) {
  G.beginPath(); G.arc(x, y, 9, 0, Math.PI * 2); G.fillStyle = '#fde68a'; G.fill(); G.strokeStyle = '#111827'; G.lineWidth = 1.5; G.stroke();
  G.fillStyle = '#111827'; G.font = '700 11px Segoe UI, Arial, sans-serif'; G.textAlign = 'center'; G.textBaseline = 'middle'; G.fillText(n, x, y + 0.5);
}
function composeTraffic(o) {
  const t = trafficNow(), cs = state.grid.cellSize, ev = evalFor(null), issues = trafficIssues(ev), bb = trafficBox(t);
  const W = 1600, M = 36, HEAD = 88, SIDE = 360, GAP = 30;
  const bw = bb.x1 - bb.x0 + 1, bh = bb.y1 - bb.y0 + 1, px = Math.max(3, Math.min(40, (W - 2 * M - SIDE - GAP) / bw, 760 / bh));
  const pw = Math.ceil(bw * px), ph = Math.ceil(bh * px);
  const measure = document.createElement('canvas').getContext('2d');
  const font = (size, bold) => `${bold ? '700 ' : ''}${size}px Segoe UI, Arial, sans-serif`;
  const say = (G, text, x, y, size = 13, bold, colour = '#111827', max) => {
    G.font = font(size, bold); G.fillStyle = colour; G.textAlign = 'left'; G.textBaseline = 'middle'; G.fillText(text, x, y, max);
  };
  const title = (G, text, x, y) => say(G, text, x, y, 12, true, '#4b5563');

  /* the column beside the floor: key, speed limits, the typed lines */
  const key = [];
  for (const v of Object.keys(VEHICLES)) if (t.routes.some(r => r.vehicle === v)) key.push([VEHICLES[v].name + ' route', 'route', v]);
  if (t.crossings.length) key.push(['Crossing', 'crossing']);
  if (t.barriers.length) key.push(['Barrier', 'barrier']);
  if (hasWalkCells()) key.push(['Green walkway (people)', 'walk']);
  key.push(['Wall / blocked', 'wall']);
  if (state.grid.cells.includes(3)) key.push(['Keep clear', 'clear']);
  for (const type of Object.keys(SIGN_TYPES)) {
    const s = t.signs.find(s => s.type === type);
    if (s) key.push([SIGN_TYPES[type], 'sign', s]);
  }
  if (issues.some(i => i.cells.length)) key.push(['Thing to look at (listed below)', 'issue']);
  const speeds = new Map();
  for (const s of t.signs) if (s.type === 'speed') speeds.set(signWords(s), (speeds.get(signWords(s)) || 0) + 1);
  const limits = speeds.size ? [...speeds].map(([v, n]) => `${v} (${n} sign${n > 1 ? 's' : ''})`) : ['None shown on the plan'];
  measure.font = font(13);
  const fields = Object.entries(INFO_FIELDS).map(([k, [label]]) => {
    const lines = t.info[k] ? wrapText(measure, t.info[k], SIDE).slice(0, 20) : k === 'notes' ? ['', '', ''] : [''];
    return { label, lines };
  });
  const sideH = 24 + key.length * 26 + 14 + 24 + limits.length * 19 + 14 + fields.reduce((s, f) => s + 28 + f.lines.length * 20, 0);

  /* below: the table of routes, then the things to look at */
  const routeRows = t.routes.map(r => [r.name, VEHICLES[r.vehicle].name, `${fmtSize(r.width)} m`, r.twoWay ? 'Two-way' : 'One-way']);
  measure.font = font(13);
  const colW = (W - 2 * M - GAP) / 2;
  const notes = issues.map((i, n) => ({ n: n + 1, lines: wrapText(measure, i.text, colW - 34) }));
  if (!notes.length) notes.push({ n: 0, lines: [t.routes.length ? 'Nothing found by the planner. Check the plan on site as well.' : 'No vehicle routes are drawn.'] });
  if (ev.isDraft && usableJobs().length) notes.push({ n: 0, lines: ['Walking paths were not checked against the routes, because the layout has things to fix.'] });
  const noteH = list => list.reduce((s, x) => s + x.lines.length * 19 + 4, 0), all = noteH(notes);
  let split = 0, done = 0;
  while (split < notes.length && done + noteH([notes[split]]) / 2 <= all / 2) done += noteH([notes[split++]]);
  const columns = [notes.slice(0, split), notes.slice(split)];
  const tableH = routeRows.length ? 46 + routeRows.length * 20 + 12 : 0, listH = 30 + Math.max(...columns.map(noteH));
  const top = HEAD + 20, mid = top + Math.max(ph + 44, sideH), H = Math.ceil(mid + tableH + listH + 46);

  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const G = c.getContext('2d');
  G.fillStyle = '#fff'; G.fillRect(0, 0, W, H);
  G.fillStyle = '#1f2937'; G.fillRect(0, 0, W, HEAD);
  G.fillStyle = '#f5b400'; G.fillRect(0, HEAD - 5, W, 5);
  G.textBaseline = 'alphabetic'; G.textAlign = 'left';
  G.fillStyle = '#fff'; G.font = font(26, true); G.fillText(o.title, M, 42, W - 2 * M);
  G.fillStyle = '#d1d5db'; G.font = font(14);
  G.fillText(`Traffic management plan · ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} · 1 grid square = ${cs} m`, M, 68);

  // the floor, with objects quietened so the plan stands out
  const items = itemsFor(currentMap(), false);
  const quiet = items.map(x => ({ ...x, t: { ...x.t, color: '#d9dce1' }, ro: { ...x.ro, room: [], danger: [], roomEdges: [], dangerEdges: [] } }));
  const x0 = M + Math.round((W - 2 * M - SIDE - GAP - pw) / 2);
  G.save(); G.translate(x0, top); G.beginPath(); G.rect(0, 0, pw, ph); G.clip(); G.translate(-bb.x0 * px, -bb.y0 * px);
  drawObjects(G, px, { items: quiet, grid: o.grid, plan: o.plan, zones: false, paths: false });
  drawOpenings(G, px, { items });
  const sg = g, sp = PX;
  g = G; PX = px;
  try { drawTraffic(G, px); } finally { g = sg; PX = sp; }
  issues.forEach((i, n) => {
    if (!i.cells.length) return;
    // on one of its own squares, the one nearest their middle
    const mx = i.cells.reduce((s, q) => s + q[0], 0) / i.cells.length, my = i.cells.reduce((s, q) => s + q[1], 0) / i.cells.length;
    const at = i.cells.reduce((a, b) => (Math.hypot(b[0] - mx, b[1] - my) < Math.hypot(a[0] - mx, a[1] - my) ? b : a));
    issueMark(G, (at[0] + 0.5) * px, (at[1] + 0.5) * px, n + 1);
  });
  G.restore();
  G.strokeStyle = '#9ca3af'; G.lineWidth = 1; G.strokeRect(x0 + 0.5, top + 0.5, pw - 1, ph - 1);
  scaleBar(G, x0, top + ph + 22, px, pw);

  const sx = W - M - SIDE;
  let y = top + 8;
  title(G, 'KEY', sx, y); y += 24;
  for (const [label, kind, arg] of key) {
    if (kind === 'route') {
      G.fillStyle = VEHICLES[arg].colour; G.globalAlpha = 0.26; G.fillRect(sx, y - 9, 34, 18); G.globalAlpha = 1;
      G.strokeStyle = VEHICLES[arg].colour; G.lineWidth = 1.5; G.strokeRect(sx + 0.5, y - 8.5, 33, 17);
      G.setLineDash([5, 3]); G.beginPath(); G.moveTo(sx, y); G.lineTo(sx + 34, y); G.stroke(); G.setLineDash([]);
    } else if (kind === 'crossing') {
      G.fillStyle = '#1f2937'; for (let k = 0; k < 4; k++) G.fillRect(sx + 7, y - 9 + k * 5, 20, 2.5);
      G.strokeStyle = '#111827'; G.lineWidth = 1; G.strokeRect(sx + 7, y - 10, 20, 20);
    } else if (kind === 'barrier') {
      G.lineWidth = 7; G.strokeStyle = '#facc15'; G.beginPath(); G.moveTo(sx, y); G.lineTo(sx + 34, y); G.stroke();
      G.setLineDash([5, 5]); G.strokeStyle = '#111827'; G.stroke(); G.setLineDash([]);
    } else if (kind === 'sign') {
      G.save(); G.translate(sx + 17, y); drawSignFace(G, arg, 21); G.restore();
    } else if (kind === 'issue') issueMark(G, sx + 17, y, 1);
    else {
      G.fillStyle = kind === 'walk' ? '#bbf7d0' : kind === 'wall' ? '#4b5563' : patternFor(G, 'clear');
      G.fillRect(sx + 8, y - 9, 18, 18);
      G.strokeStyle = kind === 'walk' ? '#16a34a' : '#9ca3af'; G.lineWidth = 1.5; G.strokeRect(sx + 8.5, y - 8.5, 17, 17);
    }
    say(G, label, sx + 46, y, 13, false, '#111827', SIDE - 46);
    y += 26;
  }
  y += 14;
  title(G, 'SPEED LIMITS', sx, y); y += 24;
  for (const line of limits) { say(G, line, sx, y, 13, false, '#111827', SIDE); y += 19; }
  y += 14;
  for (const f of fields) {
    title(G, f.label.toUpperCase(), sx, y); y += 22;
    for (const line of f.lines) {
      if (line) say(G, line, sx, y, 13, false, '#111827', SIDE);
      else if (!t.info[Object.keys(INFO_FIELDS).find(k => INFO_FIELDS[k][0] === f.label)]) { G.strokeStyle = '#6b7280'; G.lineWidth = 1; G.beginPath(); G.moveTo(sx, y + 8.5); G.lineTo(sx + SIDE, y + 8.5); G.stroke(); }
      y += 20;
    }
    y += 6;
  }

  y = mid;
  if (routeRows.length) {
    const cols = [0, 620, 860, 1010];
    title(G, 'VEHICLE ROUTES', M, y + 6);
    ['Name', 'Vehicle', 'Width', 'Direction'].forEach((h, i) => say(G, h, M + cols[i], y + 28, 12, true));
    G.strokeStyle = '#d1d5db'; G.lineWidth = 1; G.beginPath(); G.moveTo(M, y + 38.5); G.lineTo(W - M, y + 38.5); G.stroke();
    routeRows.forEach((row, k) => row.forEach((v, i) => say(G, v, M + cols[i], y + 50 + k * 20, 13, false, '#111827', (cols[i + 1] || W - 2 * M) - cols[i] - 16)));
    y += tableH;
  }
  title(G, 'THINGS TO LOOK AT', M, y + 6);
  columns.forEach((list, side) => {
    const cx = M + side * (colW + GAP);
    let yy = y + 30;
    for (const item of list) {
      if (item.n) issueMark(G, cx + 10, yy, item.n);
      for (const line of item.lines) { say(G, line, cx + (item.n ? 28 : 0), yy, 13); yy += 19; }
      yy += 4;
    }
  });
  say(G, TRAFFIC_FOOT, M, H - 18, 12, false, '#4b5563');
  return c;
}
