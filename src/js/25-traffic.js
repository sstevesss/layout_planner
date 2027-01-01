/* ===================== TRAFFIC MANAGEMENT PLAN =====================
   How vehicles and people move: vehicle routes, areas, crossings, signs, points and barriers. Walkways are the green
   walkway squares already on the floor. Positions are in squares, widths in metres. state.traffic is only there once
   something has been drawn or typed, so projects without a plan are saved exactly as before. */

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

/* ---------- areas: boxes on whole squares ---------- */
// no object is put in these by the search, the same as on a vehicle route
const KEPT_KINDS = ['nogo', 'muster', 'driver', 'turning', 'reversing', 'queue', 'parkcar', 'parkheavy', 'parkplant'];
const keptAreas = () => trafficNow().areas.filter(a => KEPT_KINDS.includes(a.kind));
function areaSquares(a) {
  const out = [];
  if (a.turn) {
    const r = areaRound(a), { cols, rows } = state.grid;
    for (let y = Math.max(0, Math.floor(r.y)); y < Math.min(rows, r.y + r.h); y++) for (let x = Math.max(0, Math.floor(r.x)); x < Math.min(cols, r.x + r.w); x++) if (inArea(a, x, y)) out.push([x, y]);
    return out;
  }
  for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) if (notCut(a, x, y)) out.push([x, y]);
  return out;
}
// x, y is a square, or a point. In a turned one a square counts by its middle
function inArea(a, x, y) {
  if (a.turn) [x, y] = unturned(a, Number.isInteger(x) && Number.isInteger(y) ? [x + 0.5, y + 0.5] : [x, y]);
  return x >= a.x && y >= a.y && x < a.x + a.w && y < a.y + a.h && notCut(a, x, y);
}
// the words on its plate, and its name in lists: two unnamed ones of a kind are numbered
const planAreaName = a => (ui.traffic.typing?.id === a.id && ui.traffic.typing.name.trim()) || a.name || AREA_KINDS[a.kind].name;

/* ---------- finding better layouts ---------- */
const keptSquares = () => trafficNow().routes.flatMap(routeSquares).concat(keptAreas().flatMap(areaSquares)).concat(keptAcross());
const keptWords = () => (keptAreas().length ? 'a vehicle route or an area kept clear' : 'a vehicle route');
// For measuring open space as the search does, on the floor as it is. Unlike keepOffRoutes, what stands on a route stays there
function openSpace(map, bySquares) {
  const P = buildP(map), kept = P.keptClear = new Uint8Array(P.cols * P.rows);
  for (const [x, y] of keptSquares()) if (x >= 0 && y >= 0 && x < P.cols && y < P.rows) kept[y * P.cols + x] = 1;
  return (bySquares ? core.evaluate(P) : figures(P)).space;
}
// In the search's own copy of the floor, the squares under vehicle routes and kept areas are keep clear: no object is
// put there and people still walk over them. Where something fixed already stands, the square is left as it is
function keepOffRoutes(P) {
  const kept = keptSquares();
  if (!kept.length) return;
  const fixed = new Set();
  for (const id of P.ids) {
    const it = instById(id);
    if (it && it.placed && (it.pinned || typeOf(it).placement === 'wall')) for (const [x, y] of cellsOf(it)) fixed.add(x + ',' + y);
  }
  P.baseCells = P.baseCells.slice();
  P.routeSquares = 0;
  for (const [x, y] of kept) {
    const k = y * P.cols + x;
    if (x < 0 || y < 0 || x >= P.cols || y >= P.rows || fixed.has(x + ',' + y) || P.cells[k] !== 1 || P.baseCells[k] !== 1) continue;
    P.cells[k] = P.baseCells[k] = 3;
    P.routeSquares++;
  }
}

// what an option still leaves standing on a route or kept area (only an option that moves a few things can)
function leftOnRoutes(map) {
  const covered = new Set(keptSquares().map(String));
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
// names in a sentence: ‘A’, ‘B’, ‘C’ and 2 more
const someOf = names => andList(names.length > 4 ? [...names.slice(0, 3), `${names.length - 3} more`] : names);
const quoted = name => `‘${name}’`;
const parked = a => a.kind === 'queue' || a.kind.startsWith('park');
// whether anything is on the drawing: words typed into the written plan do not count
const trafficDrawn = (t = trafficNow()) => ['routes', 'areas', 'crossings', 'signs', 'barriers'].some(k => t[k].length);
// does a vehicle at this end of a route have somewhere to go, or to turn round?
function goesOn(r, p, t) {
  const { cols, rows, cells, cellSize } = state.grid, [px, py] = p;
  if (Math.min(px, py, cols - px, rows - py) * cellSize <= 1) return true;   // the edge of the drawing
  const at = [Math.min(cols - 1, Math.floor(px)), Math.min(rows - 1, Math.floor(py))];
  if (cells[at[1] * cols + at[0]] === 0) return true;   // off the floor
  const near = (x, y, w, h, m) => Math.hypot(Math.max(x - px, 0, px - x - w), Math.max(y - py, 0, py - y - h)) * cellSize <= m;
  if (t.areas.some(a => (parked(a) || ['turning', 'reversing'].includes(a.kind) || (isPlant(r) && !SOLID_KINDS.includes(a.kind) && !['peopleonly', 'driver', 'muster', 'nogo'].includes(a.kind))) && (([x, y]) => Math.hypot(Math.max(a.x - x, 0, x - a.x - a.w), Math.max(a.y - y, 0, y - a.y - a.h)) * cellSize <= Math.max(2, r.width))(unturned(a, p)))) return true;
  if (t.signs.some(s => ['gatein', 'gateout', 'gateboth'].includes(s.type) && near(s.x, s.y, 0, 0, Math.max(3, r.width)))) return true;
  if (t.routes.some(o => o !== r && nearestRoute(px, py, [o]).d <= halfWidth(o) + 0.5)) return true;
  // in through a building's own door, however far in it was drawn
  if (!site.at && t.areas.some(a => inArea(a, px, py) && siteDoors(a).some(d => Math.abs(byDoor(d, px, py)[0]) <= d.wide / 2 + 1))) return true;
  if (!site.at && allSiteDoors().some(d => { const [along, off] = byDoor(d, px, py); return Math.hypot(Math.max(0, Math.abs(along) - d.wide / 2), off) * cellSize <= 2; })) return true;
  return itemsFor(null, false).some(o => isDoor(o.t) && o.ro.cells.some(([dx, dy]) => near(o.x + dx, o.y + dy, 1, 1, 1)));
}
// where along a route the first of these squares is, in words
function alongWords(r, squares) {
  const long = r.pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - r.pts[i - 1][0], p[1] - r.pts[i - 1][1]) : 0), 0), cs = state.grid.cellSize;
  const at = Math.min(...squares.map(([x, y]) => {
    const o = nearestRoute(x + 0.5, y + 0.5, [r]);
    return r.pts.slice(1, o.i + 1).reduce((s, p, i) => s + Math.hypot(p[0] - r.pts[i][0], p[1] - r.pts[i][1]), 0) + Math.hypot(o.x - r.pts[o.i][0], o.y - r.pts[o.i][1]);
  })) * cs;
  return at < 1.5 ? 'at its start' : long * cs - at < 1.5 ? 'at its end' : `${Math.round(at)} m from its start`;
}
// a door the route goes through and is too wide for, when that is all that is wrong
function tightDoor(r, wall, items) {
  const cs = state.grid.cellSize, band = new Set(routeSquares(r).map(String));
  const wide = o => realSize(o.t)?.w ?? Math.max(o.ro.w, o.ro.h) * cs;
  return items.find(o => { const at = o.ro.cells.map(([x, y]) => [o.x + x, o.y + y]);
    return isDoor(o.t) && r.width > wide(o) + 0.01 && at.some(q => band.has(String(q))) && wall.every(([x, y]) => at.some(q => Math.hypot(q[0] - x, q[1] - y) * cs <= r.width - wide(o) + 1)); });
}
// Off the floor at an end that has a vehicle entry or exit: that is where it comes from. Its squares from that end on, near the sign
function offByGate(r, off, t) {
  const cs = state.grid.cellSize, gates = t.signs.filter(s => ['gatein', 'gateout', 'gateboth'].includes(s.type)), fine = new Set(), left = new Map(off.map(q => [String(q), q]));
  for (const [px, py] of [r.pts[0], r.pts.at(-1)]) {
    const gate = gates.find(s => Math.hypot(s.x - px, s.y - py) * cs <= 15);
    if (!gate) continue;
    const near = ([x, y]) => Math.hypot(x + 0.5 - gate.x, y + 0.5 - gate.y) * cs <= 15 + r.width, next = [...left.values()].filter(q => near(q) && Math.hypot(q[0] + 0.5 - px, q[1] + 0.5 - py) * cs <= r.width / 2 + cs);
    while (next.length) {
      const [x, y] = next.pop();
      if (!left.delete(x + ',' + y)) continue;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const q = left.get((x + i) + ',' + (y + j)); if (q && near(q)) next.push(q); }
    }
  }
  return [...left.values()];
}
// Things worth a look, for the panel and the printed plan, the most serious first. `ev` carries the jobs' walking paths
function allTrafficIssues(ev = ui.lastEval, map = null) {
  const t = trafficNow(), out = [], { cols, cells, cellSize } = state.grid;
  const add = (rank, key, text, squares = [], fix = null, hint = '') => out.push({ rank, key, text, cells: squares, fix, hint });
  for (const c of routesToCarryOn()) add(5, 'carry:' + c.route.id + c.end, `${quoted(c.route.name)} comes to ${c.door.name} on the site and stops there.`, [c.door.inside.map(Math.floor)], { label: 'Carry it on inside', run: () => carryOn(c) });
  out.push(...acrossIssues());
  const sorted = () => out.sort((a, b) => isSafety(a) - isSafety(b) || a.rank - b.rank);
  if (!state.traffic || !trafficDrawn(t)) return sorted();
  const items = itemsFor(map, false), body = new Map(), space = new Map(), doorway = new Set();
  const note = (map, x, y, it) => { const k = x + ',' + y; (map.get(k) || map.set(k, []).get(k)).push(it); };
  for (const o of items) {
    const open = isDoor(o.t);
    if (open) for (const [x, y] of openedSquares(o)) doorway.add(x + ',' + y); else for (const [dx, dy] of o.ro.cells) note(body, o.x + dx, o.y + dy, o.it);
    if (!open && o.t.access.length) for (const [dx, dy] of o.ro.access) note(space, o.x + dx, o.y + dy, o.it);
  }
  const frames = t.crossings.map(crossingFrame), called = a => quoted(thingName('area', a));
  const withKind = a => called(a) + (a.name ? ` (${AREA_KINDS[a.kind].name.toLowerCase()})` : '');
  const ofKind = (...kinds) => t.areas.filter(a => kinds.includes(a.kind));
  // the squares whose middle a route covers: an area drawn beside a route is not on it
  const bands = new Map(t.routes.map(r => [r, routeSquares(r).filter(([x, y]) => pointInBand(x + 0.5, y + 0.5, { ...r, width: r.width - 0.02 }))]));
  const on = (r, a) => bands.get(r).filter(([x, y]) => inArea(a, x, y));

  for (const r of t.routes) {
    const q = quoted(r.name), offAll = [], wall = [], into = new Map(), near = new Map();
    for (const [x, y] of routeSquares(r)) {
      const k = x + ',' + y;
      if (doorway.has(k)) continue;
      const v = onDrawingSquare(x, y) ? cells[y * cols + x] : 0;
      for (const it of body.get(k) || []) (into.get(it) || into.set(it, []).get(it)).push([x, y]);
      for (const it of space.get(k) || []) (near.get(it) || near.set(it, []).get(it)).push([x, y]);
      if (body.has(k)) continue;
      if (v === 0) offAll.push([x, y]);
      else if (v === 2) wall.push([x, y]);
    }
    const off = offAll.length ? offByGate(r, offAll, t) : offAll, door = wall.length && tightDoor(r, wall, items);
    if (off.length) add(4, 'off:' + r.id, `${q} runs off the floor ${alongWords(r, off)}.`, off);
    if (door) add(4, 'wall:' + r.id, `${q} is ${fmtM(r.width)} m wide and does not fit through ${nameOf(door.it)} (${fmtM(realSize(door.t)?.w ?? Math.max(door.ro.w, door.ro.h) * cellSize)} m). Make the route narrower or the ${isGate(door.t) ? 'gate' : 'door'} wider.`, wall);
    else if (wall.length) add(4, 'wall:' + r.id, `${q} runs into a wall ${alongWords(r, wall)}.`, wall);
    if (into.size) add(4, 'into:' + r.id, `${q} runs into ${someOf([...into.keys()].map(nameOf))}.`, [...into.values()].flat());
    const beside = [...near.keys()].filter(it => !into.has(it));
    if (beside.length) {
      const words = [...new Set(beside.map(it => purposeWord(typeOf(it))))];
      add(4, 'space:' + r.id, `${q} runs into the ${words.length > 1 ? 'working space' : words[0]} of ${someOf(beside.map(nameOf))}.`, beside.flatMap(it => near.get(it)));
    }

    // a crossing is only offered where the walkway goes over the route, not where it runs along it
    const bare = bareWalkways(r, frames), long = w => w.width > Math.max(6, r.width * 1.5), mend = bare.filter(w => !long(w));
    if (bare.length) add(2, 'walk:' + r.id, bare.length > 1 ? `${q} crosses a green walkway in ${bare.length} places with no crossing there.`
      : mend.length ? `${q} crosses a green walkway with no crossing there.` : `${q} runs along a green walkway.`, bare.flatMap(w => w.cells),
    mend.length ? { label: mend.length > 1 ? `Add ${mend.length} crossings` : 'Add a crossing here', run: () => addCrossings(mend) } : null,
    mend.length ? 'Can the walkway or the route move, so they never meet? If not, mark a crossing.' : 'Move one of them, or put a barrier between.');

    const people = t.areas.filter(a => PEOPLE_ZONES[a.kind] && !PEOPLE_ZONES[a.kind].includes(r.vehicle) && on(r, a).length);
    if (people.length) add(1, 'through:' + r.id, `${q} goes through ${someOf(people.map(withKind))}.`, people.flatMap(a => on(r, a)));
    const shut = a => { const d = site.at ? [] : siteDoors(a), all = on(r, a); return d.length ? all.filter(([x, y]) => !inSiteDoor(d, x, y)) : all; };
    const blocked = solidAreas(t).filter(a => shut(a).length);
    // it goes in by a door and is only too wide for it: say that, with both sizes
    const tight = a => { const all = on(r, a), left = shut(a); return site.at || left.length === all.length ? null
      : siteDoors(a).filter(d => all.some(([x, y]) => inSiteDoor([d], x, y))).find(d => r.width > d.wide * cellSize + 0.01 && nearestRoute(d.mid[0], d.mid[1], [r]).d <= d.wide / 2 && [r.pts[0], r.pts.at(-1)].some(([x, y]) => inArea(a, x, y) || Math.hypot(x - d.mid[0], y - d.mid[1]) <= d.wide / 2 + 1)); };
    const doors = blocked.map(tight);
    if (blocked.length && doors.every(Boolean)) add(0, 'solid:' + r.id, `${q} is ${fmtM(r.width)} m wide and does not fit through ${someOf(doors.map(d => `${d.name} (${fmtM(d.wide * cellSize)} m)`))}. Make the route narrower or the door wider.`, blocked.flatMap(shut));
    else if (blocked.length) add(0, 'solid:' + r.id, `${q} runs into ${someOf(blocked.map(called))}. Nothing can drive through there.`, blocked.flatMap(shut));
    const only = VEHICLES[r.vehicle].plant ? [] : ofKind('plantonly').filter(a => on(r, a).length);
    if (only.length) add(3, 'plantonly:' + r.id, `${q} is not for mobile plant, but goes through ${someOf(only.map(called))} (mobile plant only).`, only.flatMap(a => on(r, a)));
    // parking is fine where a route goes to it, not where it passes through
    const ends = [r.pts[0], r.pts[r.pts.length - 1]], reach = halfWidth(r) + 1;
    const passed = t.areas.filter(a => parked(a) && on(r, a).length &&
      !ends.some(p => byArea(a, p, reach)));
    if (passed.length) add(4, 'parked:' + r.id, `${q} runs through ${someOf(passed.map(called))}, where vehicles park or wait.`, passed.flatMap(a => on(r, a)));
  }

  t.routes.forEach((a, i) => t.routes.slice(i + 1).forEach(b => {
    const reach = Math.max(a.width, b.width) / 2 + 4, hw = Math.max(halfWidth(a), halfWidth(b)) + 1;
    const bare = junctions(a, b).filter(([x, y]) => !t.signs.some(s => (s.type === 'stop' || s.type === 'giveway') && Math.hypot(s.x - x, s.y - y) * cellSize <= reach));
    if (!bare.length) return;
    const theirs = new Set(routeSquares(b).map(String));
    add(4, `cross:${a.id}:${b.id}`, `${quoted(a.name)} and ${quoted(b.name)} cross${bare.length > 1 ? ` in ${bare.length} places` : ''} with no Stop or Give way sign near.`,
      routeSquares(a).filter(c => theirs.has(String(c)) && bare.some(([x, y]) => Math.hypot(c[0] + 0.5 - x, c[1] + 0.5 - y) <= hw)));
  }));
  for (const [p, path] of ((ev && !ev.isDraft && ev.paths) || []).entries()) for (const r of t.routes) {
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
    if (found) add(2, `path:${r.id}:${p}`, `The walking path for ‘${path.name}’ crosses ‘${r.name}’ away from a crossing.`, [...hit.values()]);
  }

  // a green walkway where people should not be walking
  const walked = ofKind(...NO_WALKING)
    .map(a => [a, areaSquares(a).filter(([x, y]) => cells[y * cols + x] === 4)]).filter(([, c]) => c.length);
  if (walked.length) add(2, 'walkarea', `A green walkway goes through ${someOf(walked.map(([a]) => withKind(a)))}.`, walked.flatMap(([, c]) => c));

  const loading = ofKind('loading', 'dock'), zones = ofKind('driver');
  const draw = (tool, kind, label) => ({ label, run: () => startTool(tool, kind) });
  if (loading.length && !zones.length) add(3, 'nodriver', `There is no driver safety zone for ${someOf(loading.map(called))}.`, loading.flatMap(areaSquares), draw('area', 'driver', 'Draw a driver safety zone'));
  for (const z of zones) {
    const over = ofKind(...NO_WAITING).filter(a => areaSquares(z).some(([x, y]) => inArea(a, x, y)));
    if (over.length) add(2, 'driverin:' + z.id, `${called(z)} overlaps ${someOf(over.map(called))}. A driver needs to wait clear of it.`, areaSquares(z));
  }
  // can't see, can't load
  for (const s of zones.length ? sightLines(t) : []) {
    const a = t.areas.find(q => q.id === s.id);
    if (s.ok) continue;
    const v = bestView(s);
    add(1, 'sight:' + s.id, `A driver can’t see enough of ${called(a)} from ${zones.length > 1 ? 'any driver safety zone' : called(zones[0])}. They need to see their truck while it is parked and loaded (${truckSpace(s.truck)}, an example). Can’t see, can’t load.`,
      hiddenSquares(a, v), draw('area', 'driver', 'Draw another driver safety zone'));
  }
  zoneIssues(t, add, on, draw);
  // a building over something people or vehicles use
  const covered = t.areas.filter(a => !SOLID_KINDS.includes(a.kind) && !['parkcar', 'overhead', 'nogo'].includes(a.kind) && solidAreas(t).some(b => areasMeet(a, b) && !areaWithin(a, b)));
  if (covered.length) add(4, 'covered', `${someOf(covered.map(called))} ${covered.length > 1 ? 'overlap' : 'overlaps'} a building or solid obstacle.`, covered.flatMap(areaSquares).filter(([x, y]) => solidAreas(t).some(b => inArea(b, x, y))));
  const walledOff = solidAreas(t).map(a => [a, areaSquares(a).filter(([x, y]) => cells[y * cols + x] === 4)]).filter(([, c]) => c.length);
  if (walledOff.length) add(2, 'walksolid', `A green walkway runs into ${someOf(walledOff.map(([a]) => called(a)))}.`, walledOff.flatMap(([, c]) => c));
  const unreached = loading.filter(a => !t.routes.some(r => routeSquares(r).some(([x, y]) => besideArea(a, x, y))));
  if (unreached.length) add(5, 'unreached', `No vehicle route reaches ${someOf(unreached.map(called))}.`, unreached.flatMap(areaSquares), draw('route', null, 'Draw a route'));
  const big = ofKind('parkheavy', 'parkplant');
  const mixed = ofKind('parkcar').filter(a => big.some(b => areaSquares(a).some(([x, y]) => inArea(b, x, y))));
  if (mixed.length) add(4, 'parkmix', `${someOf(mixed.map(called))} overlaps parking for heavy vehicles or plant. Keep car parking apart.`, mixed.flatMap(areaSquares));

  const stuck = t.routes.filter(r => !r.reverse && r.vehicle !== 'pallet' && !samePoint(r.pts[0], r.pts[r.pts.length - 1]))
    .map(r => [r, [r.pts[0], r.pts[r.pts.length - 1]].filter(p => !goesOn(r, p, t))]).filter(([, ends]) => ends.length);
  if (stuck.length) add(3, 'deadend', `${someOf(stuck.map(([r]) => quoted(r.name)))} end${stuck.length > 1 ? '' : 's'} inside the site with nowhere to turn, so vehicles would reverse.`,
    stuck.flatMap(([, ends]) => ends.map(([x, y]) => [Math.min(cols - 1, Math.floor(x)), Math.min(state.grid.rows - 1, Math.floor(y))])), draw('area', 'turning', 'Draw a turning area'), 'Best is a loop or room to turn. If they do reverse, pick the route and tick that vehicles reverse along it.');
  const backing = t.routes.filter(r => r.reverse && !ofKind('reversing').some(a => on(r, a).length));
  if (backing.length) add(3, 'reversing', `Vehicles reverse along ${someOf(backing.map(r => quoted(r.name)))}, with no reversing area marked there.`,
    backing.flatMap(r => bands.get(r)), draw('area', 'reversing', 'Draw a reversing area'));

  const narrow = t.routes.filter(r => (VEHICLES[r.vehicle].plant || VEHICLES[r.vehicle].heavy) && r.width < VEHICLES[r.vehicle][r.twoWay ? 'two' : 'one']);
  if (narrow.length) {
    const r = narrow[0], v = VEHICLES[r.vehicle];
    add(4, 'narrow', narrow.length > 1 ? `${someOf(narrow.map(r => quoted(r.name)))} are narrower than the example width for their vehicle. Check they are wide enough.`
      : `${quoted(r.name)} is ${fmtSize(r.width)} m wide. The example for this vehicle is ${fmtSize(v[r.twoWay ? 'two' : 'one'])} m: check it for yours.`, narrow.flatMap(r => bands.get(r)));
  }
  const humps = t.signs.filter(s => s.type === 'hump');
  const bumped = t.routes.filter(r => ['forklift', 'reach', 'pallet'].includes(r.vehicle) && humps.some(s => pointInBand(s.x, s.y, r)));
  if (bumped.length) add(5, 'hump', `Good practice: no speed humps on forklift or pallet truck routes. There is one on ${someOf(bumped.map(r => quoted(r.name)))}.`,
    humps.filter(s => bumped.some(r => pointInBand(s.x, s.y, r))).map(s => [Math.min(cols - 1, Math.floor(s.x)), Math.min(state.grid.rows - 1, Math.floor(s.y))]));

  const point = (type, label) => ({ label, run: () => startTool('sign', type) });
  if (!anyFloor(q => q.signs.some(s => s.type === 'gatein' || s.type === 'gateboth'))) add(6, 'noentrance', 'No vehicle entry is marked.', [], point('gatein', 'Mark the vehicle entry'));
  if (!anyFloor(q => q.signs.some(s => s.type === 'gatepeople'))) add(6, 'nopeopleentry', 'No entry for people is marked.', [], point('gatepeople', 'Mark the people’s entry'));
  if (!anyFloor(q => q.areas.some(a => a.kind === 'muster'))) add(6, 'nomuster', 'No emergency assembly area is marked.', [], draw('area', 'muster', 'Draw the assembly area'));
  if (t.routes.length && !anyFloor(q => q.signs.some(s => s.type === 'speed'))) add(7, 'speed', 'There is no speed limit sign anywhere.', [], point('speed', 'Place a speed sign'));
  return sorted();
}

/* ---------- drawing (fixed colours: the floor is always light) ---------- */
const signSize = px => Math.max(18, Math.min(34, markPx(px) * 1.8));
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
  // where vehicles reverse the middle line is a row of dots, with an R on each stretch
  if (r.reverse) { G.lineWidth = 4.5; G.lineCap = 'round'; G.setLineDash([0.1, 10]); } else { G.lineWidth = 1.5; G.setLineDash([8, 6]); }
  G.stroke(); G.setLineDash([]); G.lineCap = 'butt';
  // arrows along the middle: one way, or back to back for two-way
  G.lineWidth = 2.5; G.strokeStyle = '#111827';
  const s = Math.max(4, Math.min(7, markPx(px) * 0.4));
  for (const { a, b } of segsOf(r.pts)) {
    const dx = (b[0] - a[0]) * px, dy = (b[1] - a[1]) * px, len = Math.hypot(dx, dy), ang = Math.atan2(dy, dx), n = Math.max(1, Math.floor(len / 90));
    if (len < s * 4) continue;
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n, x = a[0] * px + dx * f, y = a[1] * px + dy * f, gap = r.twoWay ? s * 1.3 : 0;
      chevron(G, x + Math.cos(ang) * (r.twoWay ? gap : s / 2), y + Math.sin(ang) * (r.twoWay ? gap : s / 2), ang, s);
      if (r.twoWay) chevron(G, x - Math.cos(ang) * gap, y - Math.sin(ang) * gap, ang + Math.PI, s);
    }
  }
  if (!r.reverse) return;
  for (const { a, b } of segsOf(r.pts)) {
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) * px < 40) continue;
    const x = (a[0] + (b[0] - a[0]) * 0.75) * px, y = (a[1] + (b[1] - a[1]) * 0.75) * px;
    G.fillStyle = '#fff'; G.fillRect(x - 8, y - 8, 16, 16); G.strokeStyle = '#b91c1c'; G.lineWidth = 2; G.strokeRect(x - 8, y - 8, 16, 16);
    G.font = '700 12px Segoe UI, Arial, sans-serif'; G.textAlign = 'center'; G.textBaseline = 'middle'; G.fillStyle = '#111827'; G.fillText('R', x, y + 0.5);
  }
}

/* ---------- areas: a tint, a pattern and an outline, so they read in black and white too ---------- */
// by `fill`: tint and line colour
const AREA_LOOK = { go: ['#22c55e', '#166534'], stop: ['#ef4444', '#991b1b'], work: ['#f59e0b', '#92400e'], park: ['#3b82f6', '#1e3a8a'], note: ['#94a3b8', '#334155'], solid: ['#475569', '#1f2937'] };
const areaTiles = new WeakMap();
function areaPattern(G, look) {
  let m = areaTiles.get(G);
  if (!m) areaTiles.set(G, m = {});
  if (m[look]) return m[look];
  const c = document.createElement('canvas'); c.width = c.height = 12;
  const q = c.getContext('2d'), ink = AREA_LOOK[look === 'dots' ? 'go' : look][1];
  q.strokeStyle = q.fillStyle = ink; q.lineWidth = 1.5; q.globalAlpha = look === 'dots' ? 0.75 : 0.45;
  q.beginPath();
  if (look === 'dots') { for (const [x, y] of [[3, 3], [9, 9]]) { q.moveTo(x + 2, y); q.arc(x, y, 2, 0, Math.PI * 2); } q.fill(); }
  else if (look === 'stop') { for (const d of [-12, -6, 0, 6, 12]) { q.moveTo(d, 12); q.lineTo(d + 12, 0); } q.stroke(); }
  else if (look === 'work') { q.moveTo(0, 0); q.lineTo(5, 5); q.stroke(); }
  else if (look === 'park') { q.moveTo(0.75, 0); q.lineTo(0.75, 12); q.stroke(); }
  return (m[look] = G.createPattern(c, 'repeat'));
}
// one area of a kind, at x,y in points of the canvas. Also used for the key of a printed sheet
function drawAreaPatch(G, x, y, w, h, kind, alpha = G.globalAlpha, path = null) {
  const fill = AREA_KINDS[kind].fill, [tint, ink] = AREA_LOOK[fill], driver = kind === 'driver';
  G.save();
  if (path) G.clip(path);
  G.globalAlpha = alpha * (fill === 'solid' ? 1 : 0.15); G.fillStyle = tint; G.fillRect(x, y, w, h);
  G.globalAlpha = alpha * 0.6;
  const look = driver ? 'dots' : fill;
  if (look === 'dots' || look === 'stop' || look === 'work' || look === 'park') { G.fillStyle = areaPattern(G, look); G.fillRect(x, y, w, h); }
  G.globalAlpha = alpha; G.strokeStyle = ink; G.lineJoin = 'miter'; G.lineCap = 'butt';
  const box = (inset, lw, dash = []) => { G.lineWidth = path ? lw * 2 : lw; G.setLineDash(dash); if (path) G.stroke(path); else G.strokeRect(x + inset, y + inset, Math.max(0, w - inset * 2), Math.max(0, h - inset * 2)); };
  if (driver) { box(1.5, 3); box(5.5, 1.5); }
  else if (fill === 'stop') box(1.5, 3);
  else if (fill === 'work') box(1.25, 2.5, [9, 5]);
  else if (fill === 'note') box(1, 2, [2, 3]);
  else box(1, 2);
  // kinds that would look alike carry a picture as well
  // (kept below the name plate at the top)
  const s = Math.min(w - 8, h - 26, 40) / 2;
  if (PICTURED.includes(kind) && s >= 7) {
    G.setLineDash([]); G.translate(x + w / 2, y + 20 + (h - 22) / 2);
    G.beginPath(); G.arc(0, 0, s, 0, Math.PI * 2); G.fillStyle = '#fff'; G.fill(); G.lineWidth = 2; G.stroke();
    G.fillStyle = ink;
    if (driver) {
      G.beginPath(); G.arc(0, -s * 0.38, s * 0.22, 0, Math.PI * 2); G.fill();
      G.beginPath(); G.moveTo(-s * 0.42, s * 0.62); G.quadraticCurveTo(-s * 0.42, -s * 0.08, 0, -s * 0.08); G.quadraticCurveTo(s * 0.42, -s * 0.08, s * 0.42, s * 0.62); G.closePath(); G.fill();
    } else if (kind === 'reversing') {
      G.font = `700 ${Math.round(s * 1.3)}px Segoe UI, Arial, sans-serif`; G.textAlign = 'center'; G.textBaseline = 'middle'; G.fillText('R', 0, 1);
    } else if (kind === 'turning') {   // most of a circle with an arrow head
      G.lineWidth = s * 0.18; G.beginPath(); G.arc(0, 0, s * 0.5, -Math.PI * 0.1, Math.PI * 1.45); G.stroke();
      G.translate(Math.cos(Math.PI * 1.45) * s * 0.5, Math.sin(Math.PI * 1.45) * s * 0.5); G.rotate(Math.PI * 1.95);
      G.beginPath(); G.moveTo(s * 0.4, 0); G.lineTo(-s * 0.1, -s * 0.3); G.lineTo(-s * 0.1, s * 0.3); G.closePath(); G.fill();
    } else if (kind === 'crane' || kind === 'lift') {   // a hook on its line
      G.lineWidth = s * 0.17; G.beginPath(); G.moveTo(0, -s * 0.5); G.lineTo(0, -s * 0.1); G.arc(0, s * 0.22, s * 0.32, -Math.PI / 2, Math.PI * 0.9); G.stroke();
      G.fillRect(-s * 0.32, -s * 0.76, s * 0.64, s * 0.26);
    } else if (kind === 'loading' || kind === 'dock') {   // a box on the forks
      G.fillRect(-s * 0.15, -s * 0.45, s * 0.7, s * 0.7);
      G.lineWidth = s * 0.15; G.beginPath(); G.moveTo(-s * 0.45, -s * 0.6); G.lineTo(-s * 0.45, s * 0.45); G.lineTo(s * 0.6, s * 0.45); G.stroke();
    } else for (let k = 0; k < 4; k++) {   // four arrows to one spot
      G.save(); G.rotate(k * Math.PI / 2);
      G.beginPath(); G.moveTo(s * 0.22, 0); G.lineTo(s * 0.52, -s * 0.3); G.lineTo(s * 0.52, -s * 0.1); G.lineTo(s * 0.8, -s * 0.1); G.lineTo(s * 0.8, s * 0.1); G.lineTo(s * 0.52, s * 0.1); G.lineTo(s * 0.52, s * 0.3); G.closePath(); G.fill();
      G.restore();
    }
    if (kind === 'muster') { G.beginPath(); G.arc(0, 0, s * 0.13, 0, Math.PI * 2); G.fill(); }
  }
  G.restore();
}
const PICTURED = ['driver', 'muster', 'turning', 'reversing', 'loading', 'dock', 'crane', 'lift'];
const drawArea = (G, px, a) => withTurn(G, px, a, () => drawAreaPatch(G, a.x * px, a.y * px, a.w * px, a.h * px, a.kind, G.globalAlpha, a.cut && shapePath(px, a)));
// drawn very small on screen, a name much wider than its area is left out: it would cover its neighbours
// On a sheet it is given the things there: the name goes where it covers none of them, if there is such a spot in the area
function drawAreaName(G, px, a, small, items = []) {
  G.font = '700 11px Segoe UI, Arial, sans-serif';
  const w = G.measureText(planAreaName(a)).width + 8;
  if (small && w > a.w * px * 1.3) return;
  // on a turned one the name is upright, in the middle, or below its picture
  const s = PICTURED.includes(a.kind) ? Math.min(a.w * px - 8, a.h * px - 26, 40) / 2 : 0, low = s >= 7 ? s + 11 : 0;
  // in an L or a T it is on the biggest piece
  const [l, t, W, H] = a.cut ? partsOf(a).sort((p, q) => q[2] * q[3] - p[2] * p[3])[0] : [0, 0, a.w, a.h], [mx, my] = turnedWith(a, [a.x + l + W / 2, a.y + t + H / 2]);
  let at = [Math.max(w / 2 + 1, mx * px), a.turn ? my * px + low : (a.y + t) * px + 12];
  const over = items.map(i => bodyRound(i).map(v => v * px)), free = ([x, y]) => !over.some(b => x + w / 2 > b[0] && x - w / 2 < b[2] && y + 9 > b[1] && y - 9 < b[3]);
  if (!free(at)) {
    const r = areaRound(a), fits = ([x, y]) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([i, j]) => inArea(a, (x + i * w / 2) / px + 1e-6, (y + j * 9) / px + 1e-6)), spots = [];
    for (let y = r.y * px + 12; y <= (r.y + r.h) * px - 10; y += 6) for (let x = r.x * px + w / 2 + 3; x <= (r.x + r.w) * px - w / 2 - 3; x += 6) if (free([x, y]) && fits([x, y])) spots.push([x, y]);
    if (spots.length) at = spots.reduce((p, q) => (Math.hypot(q[0] - at[0], (q[1] - at[1]) * 2) < Math.hypot(p[0] - at[0], (p[1] - at[1]) * 2) ? q : p));
  }
  textPlate(G, planAreaName(a), ...at, 11, AREA_LOOK[AREA_KINDS[a.kind].fill][1]);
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
  const w = Math.max(3, Math.min(8, markPx(px) * 0.35));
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
  if (MARKER_TYPES.includes(s.type)) return drawPointFace(G, s.type, z);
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
// points on the site: a rounded tile, so they are not taken for road signs
function drawPointFace(G, type, z) {
  const r = z / 2, u = r / 10;
  const dark = type === 'gatein', edge = '#0f766e';
  G.beginPath(); G.moveTo(-r * 0.55, -r); G.arcTo(r, -r, r, r, r * 0.45); G.arcTo(r, r, -r, r, r * 0.45); G.arcTo(-r, r, -r, -r, r * 0.45); G.arcTo(-r, -r, r, -r, r * 0.45); G.closePath();
  G.fillStyle = dark ? edge : '#fff'; G.fill(); G.strokeStyle = dark ? '#111827' : edge; G.lineWidth = 2; G.stroke();
  G.lineCap = 'round'; G.lineJoin = 'round';
  const line = (pts, w = 1.8, c = '#111827') => { G.beginPath(); pts.forEach(([x, y], i) => (i ? G.lineTo(x * u, y * u) : G.moveTo(x * u, y * u))); G.strokeStyle = c; G.lineWidth = w * u; G.stroke(); };
  const shape = (pts, c = '#111827') => { G.beginPath(); pts.forEach(([x, y], i) => (i ? G.lineTo(x * u, y * u) : G.moveTo(x * u, y * u))); G.closePath(); G.fillStyle = c; G.fill(); };
  const dot = (x, y, d, c = '#111827') => { G.beginPath(); G.arc(x * u, y * u, d * u, 0, Math.PI * 2); G.fillStyle = c; G.fill(); };
  // an arrow along the middle from x0 to x1
  const arrow = (x0, x1, y, c) => { const d = Math.sign(x1 - x0); line([[x0, y], [x1 - d * 3, y]], 2.4, c); shape([[x1, y], [x1 - d * 4.5, y - 3.5], [x1 - d * 4.5, y + 3.5]], c); };
  if (type === 'gatein') { line([[2, -7], [6, -7], [6, 7], [2, 7]], 2, '#fff'); arrow(-7, 3, 0, '#fff'); }
  else if (type === 'gateout') { line([[-2, -7], [-6, -7], [-6, 7], [-2, 7]], 2); arrow(-3, 8, 0, '#111827'); }
  else if (type === 'gateboth') { line([[-7, -7], [-7, 7]], 2.2); line([[7, -7], [7, 7]], 2.2); arrow(-4, 4.5, -3, '#111827'); arrow(4, -4.5, 3.5, '#111827'); }
  else if (type === 'gatepeople') { line([[5.5, -7], [5.5, 7]], 2.2); dot(-2.5, -5, 2.2); line([[-2.5, -2], [-2.5, 2], [-5.5, 7]]); line([[-2.5, 2], [0.5, 7]]); line([[-6, 1], [-2.5, -1], [1.5, 1]]); }
  else if (type === 'signin') { line([[-5, -5.5], [5, -5.5], [5, 7.5], [-5, 7.5], [-5, -5.5]], 1.6); shape([[-2.5, -7.5], [2.5, -7.5], [2.5, -4], [-2.5, -4]]); line([[-3, 1.5], [-1, 4], [3, -1]], 2, '#15803d'); }
  else if (type === 'radio') { shape([[-5, -2], [2, -2], [2, 8], [-5, 8]]); line([[-3.5, -2], [-3.5, -8]], 2); dot(-1.5, 1, 1.6, '#fff'); line([[3.5, -4.5], [5, -3], [3.5, -1.5]], 1.4); line([[5.5, -6.5], [8, -3], [5.5, 0.5]], 1.4); }
  else if (type === 'spotter') { dot(-2, -5.5, 2.3); shape([[-5, -2.5], [1, -2.5], [0.5, 3], [-4.5, 3]], '#ea580c'); line([[-3.5, 3], [-4.5, 8]]); line([[-0.5, 3], [0.5, 8]]); line([[1, -1.5], [5, -5]]); dot(5.5, -5.5, 2.6, '#b91c1c'); }
  else if (type === 'boomgate') { shape([[-7.5, -3], [-4, -3], [-4, 8], [-7.5, 8]]); line([[-5.5, -3], [8, -3]], 3.4); for (const x of [-1, 4]) line([[x, -3], [x + 2, -3]], 3.4, '#facc15'); }
  else if (type === 'hump') { line([[-8, 4], [8, 4]], 1.8); shape([[-6, 4], [-3.5, -1], [0, -3], [3.5, -1], [6, 4]], '#facc15'); line([[-6, 4], [-3.5, -1], [0, -3], [3.5, -1], [6, 4]], 1.5); line([[-2.5, -1.5], [-1, 3]], 1.8); line([[2, -2], [3.5, 3]], 1.8); }
  else if (type === 'wheelstop') { G.beginPath(); G.arc(-2 * u, -1 * u, 5 * u, 0, Math.PI * 2); G.strokeStyle = '#111827'; G.lineWidth = 2.6 * u; G.stroke(); shape([[3, 7], [4.5, 2], [7.5, 2], [8, 7]], '#d97706'); line([[-8, 7.5], [8, 7.5]], 1.5); }
  else if (type === 'light') { dot(0, -1, 4, '#f59e0b'); G.beginPath(); G.arc(0, -u, 4 * u, 0, Math.PI * 2); G.strokeStyle = '#111827'; G.lineWidth = 1.3 * u; G.stroke(); shape([[-2, 4], [2, 4], [2, 7.5], [-2, 7.5]]); for (const a of [-180, -135, -90, -45, 0]) { const c = Math.cos(a * Math.PI / 180), n = Math.sin(a * Math.PI / 180); line([[c * 5.8, n * 5.8 - 1], [c * 8, n * 8 - 1]], 1.4); } }
  else { shape([[0, -8], [4, -1.5], [3, 1.5], [0, 2.5], [-3, 1.5], [-4, -1.5]], '#1d4ed8'); line([[-7, 3], [-5, 7], [5, 7], [7, 3]], 2.2); }
}
// Where each sign is drawn, in squares. One dropped on top of an earlier one stays where it is in the plan,
// and is drawn beside it so that both can be seen and picked
function signSpots(signs, px, size = signSize(px)) {
  const out = [];
  for (const s of signs) {
    let spot;
    for (const [dx, dy] of [[0, 0], [1.1, 0], [-1.1, 0], [0, -1.1], [0, 1.1], [1.1, -1.1], [-1.1, -1.1], [2.2, 0]]) {
      spot = [s.x + dx * size / px, s.y + dy * size / px];
      if (!out.some(q => Math.hypot(q[0] - spot[0], q[1] - spot[1]) * px < size * 0.8)) break;
    }
    out.push(spot);
  }
  return out;
}
function drawSign(G, px, s, size = signSize(px), spot = [s.x, s.y], above = false) {
  G.save();
  G.translate(spot[0] * px, spot[1] * px);
  drawSignFace(G, s, size);
  // on a very small drawing the words would run into each other; the panel lists every sign
  if (markPx(px) >= 9) textPlate(G, signWords(s), 0, (size / 2 + 8) * (above ? -1 : 1), 10);
  G.restore();
}
// Areas, routes, crossings, barriers and signs of whatever state is in place. `faint` for the ordinary layout
function drawTraffic(G, px, o = {}) {
  if (!state.traffic) return;
  const t = trafficNow(), routes = o.routes !== false, signs = o.signs !== false;
  G.save();
  G.globalAlpha = o.faint ? 0.45 : 1;
  // buildings and obstacles are part of the site, like walls: they always show
  G.globalAlpha = 1; solidAreas(t).forEach(a => { drawArea(G, px, a); drawInside(G, px, a); }); G.globalAlpha = o.faint ? 0.45 : 1;
  if (signs) t.areas.filter(a => !SOLID_KINDS.includes(a.kind)).forEach(a => { drawArea(G, px, a); drawInside(G, px, a); });
  if (routes) { t.routes.forEach(r => drawRoute(G, px, r)); t.crossings.forEach(c => drawCrossing(G, px, c)); }
  if (signs) t.barriers.forEach(b => drawBarrier(G, px, b));
  if (routes && !o.faint) t.routes.forEach(r => drawRouteName(G, px, r));
  if (signs && o.faint) { G.globalAlpha = 1; t.areas.filter(a => a.kind === 'building').forEach(a => drawAreaName(G, px, a, o.small)); G.globalAlpha = 0.45; }
  if (signs && !o.faint) t.areas.forEach(a => drawAreaName(G, px, a, o.small, o.items));
  const size = o.faint ? signSize(px) * 0.8 : signSize(px) * (o.small ? 0.75 : 1), spots = signSpots(t.signs, px, size);
  // words that would lie on an earlier sign's go above their sign instead
  const words = [];
  if (signs) t.signs.forEach((s, i) => {
    G.font = '700 10px Segoe UI, Arial, sans-serif';
    const [x, y] = spots[i].map(v => v * px), w = G.measureText(signWords(s)).width + 8, under = y + size / 2 + 8;
    const above = words.some(q => Math.abs(q.x - x) < (q.w + w) / 2 && Math.abs(q.y - under) < 15);
    words.push({ x, w, y: above ? y - size / 2 - 8 : under });
    drawSign(G, px, s, size, spots[i], above);
  });
  G.restore();
}

/* ---------- the mode ---------- */
ui.showRoutes = true;   // the View switches
ui.showSigns = true;
ui.traffic = { tool: 'select', sel: null, draft: null, cursor: null, drag: null, look: null, keys: false,
  next: { vehicle: 'forklift', twoWay: true, width: null }, sign: { type: 'stop', value: 10, unit: 'kmh', dir: 0 },
  area: 'loading', rub: false, brush: null, open: {} };
const TRAFFIC_TOOLS = {
  select: 'Click anything drawn to change or move it.',
  route: 'Click along the way the vehicle goes. Enter or double-click ends it.',
  area: 'Drag a box on the floor, or click two opposite corners.',
  walkway: 'Drag where people walk.',
  crossing: 'Click a vehicle route where people cross it.',
  sign: 'Click the floor to put it there.',
  barrier: 'Click along the barrier. Enter or double-click ends it.'
};
const KIND_LISTS = { route: 'routes', area: 'areas', crossing: 'crossings', sign: 'signs', barrier: 'barriers' };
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
  if (on || ui.view === 'traffic' && ui.tstep !== 1) ui.view = on ? 'traffic' : 'layout';
  if (on) renderTraffic();
}
function setTool(tool) {
  const t = ui.traffic;
  t.tool = tool; t.draft = null; t.cursor = null; t.look = null;
  if (tool !== 'select') t.sel = null;
  // what is about to be drawn must be visible
  if (tool === 'route' || tool === 'crossing') showSwitch('#optRoutes');
  if (tool === 'sign' || tool === 'barrier' || tool === 'area') showSwitch('#optSigns');
  if (tool === 'walkway') showSwitch('#optWalk');
  cv.style.cursor = tool === 'select' ? 'default' : 'crosshair';
  trafficChanged();
  $('#trafficPanel .pbody').scrollTop = 0;
}
// a tool with its kind chosen, from a button in the list of things to look at
function startTool(tool, kind) {
  if (tool === 'area') ui.traffic.area = kind;
  if (tool === 'sign') ui.traffic.sign.type = kind;
  setTool(tool);
  $(`#trafficTools [data-tool="${tool}"]`).focus();
  if (innerWidth <= 760) $('#toolbar').scrollIntoView({ block: 'start' });
}
function showSwitch(id) {
  const box = $(id);
  if (box.checked) return;
  box.checked = true;
  box.dispatchEvent(new Event('change'));
}
// something on screen only: no change to the project
// marks on the floor where a thing to look at is, or clears it
function lookAt(key) {
  const u = ui.traffic;
  u.look = u.look === key ? null : key;
  u.sel = null;
  showSwitch('#optRoutes');
  trafficChanged();
  if (innerWidth <= 760 && u.look) $('#canvasWrap').scrollIntoView({ block: 'nearest' });
}
function trafficChanged() { updateSelTools(); renderTraffic(); render(); }
function selectThing(kind, id, pt) {
  ui.traffic.sel = kind ? { kind, id, ...(pt !== undefined ? { pt } : {}) } : null;
  ui.traffic.look = null;
  if (ui.traffic.fresh !== id) ui.traffic.fresh = null;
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
  if (d.kind === 'area') return addArea(d.a, d.b);
  if (d.kind === 'walk') { walkStroke(d.a, squareAt(ui.traffic.cursor)); ui.traffic.draft = null; return walkDone(); }
  if (d.pts.length < 2) return toast('Click at least two points, then finish.');
  if (!room(d.kind)) return;
  pushUndo();
  const t = trafficEdit(), id = uid();
  if (d.kind === 'route') {
    let n = t.routes.length + 1;
    while (t.routes.some(r => r.name === 'Route ' + n)) n++;
    const x = ui.traffic.next;
    t.routes.push({ id, name: 'Route ' + n, vehicle: x.vehicle, width: nextWidth(), twoWay: x.twoWay, pts: d.pts, ...carriedFrom(d) });
  } else t.barriers.push({ id, pts: d.pts });
  Object.assign(ui.traffic, { draft: null, cursor: null, tool: 'select', sel: { kind: d.kind, id } });
  cv.style.cursor = 'default';
  refreshAll();
}
// the square a point is in, kept on the drawing
const squareAt = ([x, y]) => [between(Math.floor(x), 0, state.grid.cols - 1), between(Math.floor(y), 0, state.grid.rows - 1)];
const boxOf = (a, b) => ({ x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]) + 1, h: Math.abs(a[1] - b[1]) + 1 });
function addArea(a, b) {
  if (!room('area')) return cancelDraft();
  pushUndo();
  const id = uid();
  trafficEdit().areas.push({ id, kind: ui.traffic.area, ...boxOf(a, b) });
  Object.assign(ui.traffic, { draft: null, cursor: null, drag: null, tool: 'select', sel: { kind: 'area', id }, fresh: id });
  cv.style.cursor = 'default';
  refreshAll();
  $('#trafficPanel .pbody').scrollTop = 0;
}

/* ---------- green walkways, painted without leaving the plan ---------- */
const walkBrush = () => ui.traffic.brush || Math.max(1, Math.round(1 / state.grid.cellSize));
// Paints or rubs out from square a to square b. Only plain floor is painted, and not under objects
function walkStroke(a, b) {
  const { cols, rows, cells } = state.grid, u = ui.traffic, s = u.stroke || (u.stroke = {}), n = walkBrush(), o = Math.floor((n - 1) / 2);
  const under = new Set(state.instances.filter(i => i.placed && typeOf(i).placement !== 'wall').flatMap(i => cellsOf(i).map(([x, y]) => y * cols + x)));
  const found = new Set(), steps = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
  for (let k = 0; k <= steps; k++) {
    const x = Math.round(a[0] + (b[0] - a[0]) * (steps && k / steps)) - o, y = Math.round(a[1] + (b[1] - a[1]) * (steps && k / steps)) - o;
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) {
      if (x + dx < 0 || y + dy < 0 || x + dx >= cols || y + dy >= rows) continue;
      const at = (y + dy) * cols + x + dx;
      if (!u.rub && under.has(at)) s.skipped = true;
      else if (cells[at] === (u.rub ? 4 : 1) || (!u.rub && pathlessFloor(at, cells[at]) === 1)) found.add(at);
    }
  }
  if (!found.size) return;
  if (!s.changed) { pushUndo(); s.changed = true; }
  for (const at of found) { state.grid.cells[at] = u.rub ? 1 : 4; paintedOver(at); }
  markBase(); render();
}
function walkDone() {
  const u = ui.traffic, s = u.stroke || {};
  u.stroke = null;
  const gone = s.changed && u.rub ? rubPaths() : 0;   // one that is a line goes as a whole
  if (s.changed) refreshAll();
  else trafficChanged();
  if (gone) toast(`${gone > 1 ? `${gone} walkways` : 'Walkway'} taken away. Undo brings ${gone > 1 ? 'them' : 'it'} back`);
  if (s.skipped) toast('No walkway is painted under objects. Move them first if people walk there.');
}
function addCrossings(list) {
  pushUndo();
  const t = trafficEdit();
  let id;
  for (const w of list) if (t.crossings.length < TRAFFIC_MAX.crossings) t.crossings.push({ id: (id = uid()), x: Math.round(w.x * 1000) / 1000, y: Math.round(w.y * 1000) / 1000, width: w.width });
  ui.traffic.sel = id ? { kind: 'crossing', id } : null;
  ui.traffic.look = null;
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
  toast(`${{ route: 'Route', area: 'Area', crossing: 'Crossing', sign: MARKER_TYPES.includes(o.type) ? 'Point' : 'Sign', barrier: 'Barrier' }[s.kind]} deleted${wishesGone().replace(/^ (.*)\.$/, '. $1')} · Ctrl+Z to undo`);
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
// the right button on a point of a route or barrier takes that point out, on the line being drawn too
function trafficRightClick(e) {
  const u = ui.traffic, p = cellAtF(e), d = u.draft;
  if (u.drag || e.pointerType === 'touch' || ui.preview || modalOpen()) return;   // a long press with a finger is most often the start of a drag
  if (d && d.pts) {
    const i = d.pts.findIndex(([x, y]) => Math.hypot(p.x - x, p.y - y) * ui.px <= 9);
    if (i < 0) return;
    d.pts.splice(i, 1);
    if (!d.pts.length) u.draft = null;
    return trafficChanged();
  }
  const hit = thingAt(p, false);
  if (!hit || hit.part !== 'pt') return;
  selectThing(hit.kind, hit.id, hit.i);
  removePoint();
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
// A point already drawn goes where it is dragged. Close to level or square with a point beside it on the line, it lines up
function snapDragged(p, beside, free) {
  const at = snapPoint(p, null, free), reach = Math.max(0.5, 8 / ui.px);
  if (free) return at;
  return at.map((v, k) => { const near = beside.map(q => q[k]).filter(c => Math.abs(c - (k ? p.y : p.x)) <= reach).sort((a, b) => Math.abs(a - (k ? p.y : p.x)) - Math.abs(b - (k ? p.y : p.x))); return near.length ? near[0] : v; });
}
const samePoint = (a, b) => !!a && !!b && a[0] === b[0] && a[1] === b[1];

/* ---------- pointer ---------- */
// what is under the pointer: handles of the selected line first, then signs, crossings, barriers and routes
function thingAt(p, touch) {
  const t = trafficNow(), px = ui.px, near = (x, y, r) => Math.hypot(p.x - x, p.y - y) * px <= r, grab = touch ? 18 : 9;
  const o = selThing();
  if (o && ui.traffic.sel.kind === 'area') {
    const i = areaLoose(o) && !(!areaCorners(o)) ? cornersOf(o).findIndex(([x, y]) => near(x, y, grab + 2)) : -1;
    if (i >= 0) return { kind: 'area', id: o.id, part: 'corner', i };
    const k = areaTurns(o) && bayKnob(o);
    if (k && near(...k, grab + 3)) return { kind: 'area', id: o.id, part: 'turn' };
  }
  if (o && o.pts) {
    const { kind, id } = ui.traffic.sel;
    let i = o.pts.findIndex(([x, y]) => near(x, y, grab));
    if (i >= 0) return { kind, id, part: 'pt', i };
    i = segsOf(o.pts).findIndex(({ a, b }) => Math.hypot(b[0] - a[0], b[1] - a[1]) * px > grab * 4 && near((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, grab));
    if (i >= 0) return { kind, id, part: 'mid', i };
  }
  const area = ui.showSigns && t.areas.filter(a => inArea(a, p.x, p.y)).sort((a, b) => a.w * a.h - b.w * b.h)[0];
  if (editing() && !(es.auto && !area)) return area ? { kind: 'area', id: area.id, part: 'move' } : null;   // nothing else can be picked up meanwhile
  const last = (list, test) => [...list].reverse().find(test);
  const spots = signSpots(t.signs, px);
  const sign = ui.showSigns && last(t.signs, s => near(...spots[t.signs.indexOf(s)], signSize(px) / 2 + (touch ? 8 : 2)));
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
  // areas lie underneath; where they overlap, the smallest is taken
  return area ? { kind: 'area', id: area.id, part: 'move' } : null;
}
/* ---------- turning an area: by its round handle, by Turn, R, or typing the angle ---------- */
// a building only in Edit site (28g-edit-site.js), and anything else too, unless it was drawn just now
const areaTurns = o => !!o && ui.traffic.sel?.kind === 'area' && areaLoose(o) && (o.kind !== 'building' || editing());
// Area o as `was`, but at this angle, moved no more than it takes to stay on the drawing. False if it is too big for it that way.
// When it is let go (`done`) a quarter turn is the box the other way round, and half a turn is none
function turnedTo(o, was, deg, done = false) {
  const { cols, rows } = state.grid, turn = cleanTurn(deg);
  let q = { x: was.x, y: was.y, w: was.w, h: was.h, turn };
  if (done && !placeOf(o.id) && !o.cut) {   // the inside of an earlier version's bay has a way up
    q = { turn: 0, ...tidyBox(q) };
    if (q.turn) q.turn = cleanTurn(q.turn > 90 ? q.turn - 180 : q.turn < -90 ? q.turn + 180 : q.turn);
    else { q.x = onSquare(q.x, q.w, q.h); q.y = onSquare(q.y, q.w, q.h); }
  } else if (done) q = onGridTurned(q);
  const r = areaRound(q);
  if (r.w > cols + 0.01 || r.h > rows + 0.01) return false;
  q.x += between(r.x, 0, Math.max(0, cols - r.w)) - r.x; q.y += between(r.y, 0, Math.max(0, rows - r.h)) - r.y;
  if (done && q.turn) { q.x = Math.round(q.x * 100) / 100; q.y = Math.round(q.y * 100) / 100; }   // as it is saved
  Object.assign(o, { x: q.x, y: q.y, w: q.w, h: q.h });
  if (was.cut) o.cut = was.cut;
  if (q.turn) o.turn = q.turn; else delete o.turn;
  return true;
}
function turnArea(deg) {
  const o = selThing();
  if (!areaTurns(o) || cleanTurn(deg) === (o.turn || 0)) return;
  if (!turnedTo({ ...o }, o, deg, true)) return toast('Turned like that it is bigger than the drawing');
  pushUndo();
  const live = selThing();
  turnedTo(live, { ...live }, deg, true);
  refreshAll();
}
async function askAreaAngle() {
  const id = selThing()?.id;
  if (!areaTurns(selThing())) return;
  const v = await dialog({ title: 'Angle of the area', msg: 'Degrees clockwise from square with the drawing:', input: true, value: String(turnSaid(selThing().turn || 0)), okText: 'Set angle' }), deg = parseFloat(String(v ?? '').replace(',', '.').replace('\u2212', '-'));
  if (selThing()?.id === id && Number.isFinite(deg)) turnArea(deg);
}
// top left, top right, bottom right, bottom left
const cornersOf = areaOutline;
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
  // a roof is not painted: twice on it goes inside (27b-zoom.js)
  const roof = u.tool === 'walkway' && !u.rub && buildingAt([p.x, p.y]);
  if (roof) return toast(`That is ${roof.name || 'a building'}. Double-click it to go inside and paint there`);
  if (u.tool === 'area' || u.tool === 'walkway') {
    const at = squareAt([p.x, p.y]);
    u.cursor = at;
    // a second click ends a box begun with a click
    if (u.draft && u.draft.kind === 'area') { u.draft.b = at; return finishDraft(); }
    u.draft = null;
    if (u.tool === 'area') u.draft = { kind: 'area', a: at, b: at };
    u.drag = { part: u.tool === 'area' ? 'box' : 'paint', last: at };
    if (u.tool === 'walkway') { u.stroke = {}; walkStroke(at, at); }
    return trafficChanged();
  }
  const hit = thingAt(p, touch);
  // with the crossing or sign tool, one already there is picked up rather than covered
  if (u.tool !== 'select' && !(hit && hit.kind === u.tool)) return placeAt(p, e.altKey);
  if (!hit) {
    if (u.sel || u.look) selectThing(null);
    return;
  }
  const o = trafficNow()[KIND_LISTS[hit.kind]].find(x => x.id === hit.id);
  u.drag = { ...hit, from: p, sx: e.clientX, sy: e.clientY, far: touch ? 10 : 4, was: JSON.parse(JSON.stringify(o)), moved: false };
  if (hit.kind === 'area' && hit.part === 'move' && (!areaLoose(o) || (o.kind === 'building' && !editing()))) u.drag = null;   // locked outside Edit site (28g-edit-site.js)
  selectThing(hit.kind, hit.id, hit.part === 'pt' ? hit.i : undefined);
}
// Area w with its corner i pulled by dx, dy: { x, y, w, h }, in whole squares along its own sides. The opposite corner stays
function cornerPulled(w, i, dx, dy) {
  const to = boxPulled(w, i, dx, dy), cut = to && w.cut && stretchedCut(w, to.w, to.h);
  return to && w.cut ? cut && { ...to, cut } : to;
}
function boxPulled(w, i, dx, dy) {
  const { cols, rows } = state.grid, still = cornersOf(w)[(i + 2) % 4], [hx, hy] = cornersOf(w)[i];
  if (w.turn) {
    const q = turnPoint([hx + dx, hy + dy], still, -w.turn), W = Math.max(1, Math.round(Math.abs(q[0] - still[0]))), H = Math.max(1, Math.round(Math.abs(q[1] - still[1])));
    const far = turnPoint([still[0] + ([1, 2].includes(i) ? W : -W), still[1] + ([2, 3].includes(i) ? H : -H)], still, w.turn), to = { x: (still[0] + far[0] - W) / 2, y: (still[1] + far[1] - H) / 2, w: W, h: H }, r = areaRound({ ...w, ...to });
    return r.x >= -0.01 && r.y >= -0.01 && r.x + r.w <= cols + 0.01 && r.y + r.h <= rows + 0.01 ? to : null;
  }
  const end = (v, from, max) => { const n = between(Math.round(v), 0, max); return n === from ? (n < max ? n + 1 : n - 1) : n; };
  const x = end(hx + dx, still[0], cols), y = end(hy + dy, still[1], rows);
  return { x: Math.min(x, still[0]), y: Math.min(y, still[1]), w: Math.abs(x - still[0]), h: Math.abs(y - still[1]) };
}
// moves the thing picked up, always working from where it was, so nothing creeps
function dragTo(d, p, free) {
  const o = selThing(), { cols, rows } = state.grid;
  if (!o) return;
  const dx = p.x - d.from.x, dy = p.y - d.from.y;
  if (d.kind === 'area') {
    const w = d.was;
    if (d.part === 'turn') { const [mx, my] = midOf(w), at = q => Math.atan2(q.y - my, q.x - mx) * 180 / Math.PI; return void turnedTo(o, w, bayAngle((w.turn || 0) + at(p) - at(d.from), w, freely(free))); }
    if (d.part === 'move') { const r = areaRound(w); o.x = w.x - r.x + between(r.x + Math.round(dx), 0, cols - r.w); o.y = w.y - r.y + between(r.y + Math.round(dy), 0, rows - r.h); return; }
    Object.assign(o, cornerPulled(w, d.i, dx, dy) || {});
    return;
  }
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
    o.pts[i] = snapDragged(at, [pts[i - 1], pts[i + 1]].filter(Boolean), free);
  }
}
window.addEventListener('pointermove', e => {
  if (!state || ui.mode !== 'traffic') return;
  const u = ui.traffic, d = u.drag, p = cellAtF(e);
  if (d && (d.part === 'box' || d.part === 'paint')) {
    const at = squareAt([p.x, p.y]);
    if (samePoint(at, d.last)) return;
    if (d.part === 'box') u.draft.b = at;
    else walkStroke(d.last, at);
    d.last = u.cursor = at;
    render();
  } else if (d) {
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
  } else if (u.draft && u.draft.pts && e.target === cv) {
    u.cursor = snapPoint(p, u.draft.pts[u.draft.pts.length - 1], e.altKey);
    render();
  } else if ((u.tool === 'walkway' || u.tool === 'area') && e.target === cv && e.pointerType === 'mouse') {
    const at = squareAt([p.x, p.y]);
    if (samePoint(at, u.cursor)) return;
    u.cursor = at;
    if (u.draft && u.draft.kind === 'area') u.draft.b = at;
    render();
  }
});
function dragEnd() {
  const u = ui.traffic, d = u.drag;
  if (!d) return;
  u.drag = null;
  if (d.part === 'paint') return walkDone();
  // a box dragged out is done; a click waits for the opposite corner
  if (d.part === 'box') return void (u.draft && !samePoint(u.draft.a, u.draft.b) ? finishDraft() : trafficChanged());
  if (d.moved && d.part === 'turn') { const o = selThing(); if (o) turnedTo(o, d.was, o.turn || 0, true); }
  if (d.moved && d.part === 'corner' && placeOf(d.id)) {   // the inside goes with it
    const o = selThing(), storeys = o && insideMade(d.was, o);
    if (storeys) { takeInside(d.id, storeys, d.was); const words = insideTrouble(d.id); if (words) toast(words.trim()); } else if (o) { turnedTo(o, d.was, d.was.turn || 0); toast(TOO_BIG); }
  }
  if (d.moved) return refreshAll();
  if (d.part === 'mid') { u.sel.pt = d.i; addPoint(); }
}
window.addEventListener('pointerup', dragEnd);
window.addEventListener('pointercancel', dragEnd);
cv.addEventListener('dblclick', e => { if (ui.mode === 'traffic' && ui.traffic.draft) { e.preventDefault(); finishDraft(); } });   // prevented: not a way into a building as well

/* ---------- keyboard ---------- */
function undoDraftPoint() {
  const u = ui.traffic;
  if (!u.draft) return;
  if (!u.draft.pts) return cancelDraft();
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
    else goUp();
  } else if (k === 'enter') {
    if (button || !u.draft) return false;
    finishDraft();
  } else if (k === 'delete' || k === 'backspace') {
    if (u.draft) undoDraftPoint();
    else if (u.sel && u.sel.pt !== undefined && selThing()?.pts?.length > 2) removePoint();
    else if (u.sel) deleteSelected();
  } else if (k === ' ' && (u.tool === 'area' || u.tool === 'walkway') && !button) {
    // Space starts a box or a stretch of walkway, and Space again ends it
    const at = squareAt(u.cursor || [state.grid.cols / 2, state.grid.rows / 2]);
    u.keys = true; u.cursor = at;
    if (u.draft) { if (u.draft.kind === 'area') u.draft.b = at; finishDraft(); }
    else { u.draft = u.tool === 'area' ? { kind: 'area', a: at, b: at } : { kind: 'walk', a: at }; trafficChanged(); }
  } else if (k === ' ' && u.tool !== 'select' && !button) {
    // drawing from the keyboard: arrows move the mark, Space puts a point there
    const at = u.cursor || [half(state.grid.cols / 2), half(state.grid.rows / 2)];
    u.keys = true; u.cursor = at;
    placeAt({ x: at[0], y: at[1] }, true);
  } else if (by && u.tool !== 'select') {
    const at = u.cursor || [half(state.grid.cols / 2), half(state.grid.rows / 2)];
    u.keys = true;
    u.cursor = [Math.max(0, Math.min(state.grid.cols, at[0] + by[0])), Math.max(0, Math.min(state.grid.rows, at[1] + by[1]))];
    if (u.tool === 'area' || u.tool === 'walkway') u.cursor = squareAt(u.cursor);
    if (u.draft && u.draft.kind === 'area') u.draft.b = u.cursor;
    render();
  } else if (by && u.sel) nudgeThing(by[0], by[1]);
  else if (k === 'r' && areaTurns(selThing())) turnArea((selThing().turn || 0) + (e.shiftKey ? -90 : 90));
  else return k === 'r' || k === 'p' || k === 'b';
  e.preventDefault();
  return true;
}
function nudgeThing(dx, dy) {
  const s = ui.traffic.sel, o = selThing(), { cols, rows } = state.grid;
  if (!o) return;
  const pts = o.pts ? (s.pt !== undefined ? [o.pts[s.pt]] : o.pts) : s.kind === 'area' ? cornersOf(o) : [[o.x, o.y]];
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
  drawTruckRoom(g, px);
  const dot = (x, y, r, fill = '#fff') => { g.beginPath(); g.arc(x * px, y * px, r, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); g.strokeStyle = '#2e5eaa'; g.lineWidth = 2; g.stroke(); };
  if (o && u.sel.kind === 'area' && (isLoading(o) || o.kind === 'driver')) drawSight(g, px, o);
  // where a driver safety zone would go, and what can be seen from there
  if (u.tool === 'area' && u.area === 'driver' && u.cursor) drawSight(g, px, { kind: 'driver', ...(u.draft && u.draft.kind === 'area' ? boxOf(u.draft.a, u.draft.b) : { x: u.cursor[0], y: u.cursor[1], w: 1, h: 1 }) });
  if (o && o.pts) {
    g.strokeStyle = '#2e5eaa'; g.lineWidth = 2.5; g.setLineDash([6, 4]); polyline(g, o.pts, px); g.stroke(); g.setLineDash([]);
    for (const { a, b } of segsOf(o.pts)) {
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) * px <= 36) continue;
      const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
      dot(x, y, 7);
      g.beginPath(); g.moveTo(x * px - 4, y * px); g.lineTo(x * px + 4, y * px); g.moveTo(x * px, y * px - 4); g.lineTo(x * px, y * px + 4); g.lineWidth = 1.5; g.stroke();
    }
    o.pts.forEach(([x, y], i) => dot(x, y, 6, u.sel.pt === i ? '#2e5eaa' : '#fff'));
  } else if (o && u.sel.kind === 'area') {
    g.strokeStyle = '#2e5eaa'; g.lineWidth = 2.5; g.setLineDash([6, 4]); strokeShape(g, px, o, 3); g.setLineDash([]);
    if (areaLoose(o) && !(!areaCorners(o))) cornersOf(o).forEach(([x, y]) => dot(x, y, 6));
    const k = areaTurns(o) && bayKnob(o);
    if (k) { dot(...k, 7); dot(...k, 1); }
    if (u.drag?.part === 'turn' && u.drag.moved) drawPivot(g, ...midOf(o).map(v => v * px));
    if (k && u.drag?.part === 'turn' && u.drag.moved) textPlate(g, tiltWords(o.turn || 0), k[0] * px, k[1] * px - 18, 12);
  } else if (o) {
    g.strokeStyle = '#2e5eaa'; g.lineWidth = 3;
    if (u.sel.kind === 'sign') {
      const z = signSize(px) + 8, signs = trafficNow().signs, [x, y] = signSpots(signs, px)[signs.findIndex(s => s.id === o.id)];
      g.strokeRect(x * px - z / 2, y * px - z / 2, z, z);
    }
    else {
      const f = crossingFrame(o);
      g.save(); g.translate(f.x * px, f.y * px); g.rotate(Math.atan2(f.uy, f.ux)); g.strokeRect(-f.hl * px - 4, -f.hw * px - 4, f.hl * px * 2 + 8, f.hw * px * 2 + 8); g.restore();
    }
  }
  if (u.draft && u.draft.kind === 'area') {
    const b = boxOf(u.draft.a, u.draft.b), m = n => fmtSize(Math.round(n * state.grid.cellSize * 100) / 100);
    drawAreaPatch(g, b.x * px, b.y * px, b.w * px, b.h * px, u.area, 0.8);
    textPlate(g, `${m(b.w)} x ${m(b.h)} m`, (b.x + b.w / 2) * px, (b.y + b.h / 2) * px, 11);
  }
  if (u.draft && u.draft.pts) {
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
  if ((u.tool === 'walkway' || u.tool === 'area') && u.cursor) {
    // the squares that would be taken, and the line of a walkway begun from the keyboard
    const n = u.tool === 'walkway' ? walkBrush() : 1, o = Math.floor((n - 1) / 2), [cx, cy] = u.cursor;
    g.strokeStyle = '#111827'; g.lineWidth = 1.5;
    g.strokeRect((cx - o) * px, (cy - o) * px, n * px, n * px);
    if (u.draft && u.draft.kind === 'walk') { g.setLineDash([6, 4]); polyline(g, [u.draft.a, u.cursor].map(([x, y]) => [x + 0.5, y + 0.5]), px); g.stroke(); g.setLineDash([]); }
  } else if (u.tool !== 'select' && u.cursor && (u.draft || u.keys)) {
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
  if (kind === 'area') {
    if (o.name) return o.name;
    const same = trafficNow().areas.filter(a => a.kind === o.kind && !a.name);
    return AREA_KINDS[o.kind].name + (same.length > 1 ? ' ' + (same.findIndex(a => a.id === o.id) + 1) : '');
  }
  const list = trafficNow()[KIND_LISTS[kind]];
  return `${kind === 'crossing' ? 'Crossing' : 'Barrier'} ${list.findIndex(x => x.id === o.id) + 1}`;
}
function trafficBar(el) {
  const u = ui.traffic, o = selThing();
  el.classList.remove('measuring');
  $$('#trafficTools button').forEach(b => { b.classList.toggle('on', b.dataset.tool === u.tool); b.setAttribute('aria-pressed', b.dataset.tool === u.tool); });
  const held = el.contains(document.activeElement) && document.activeElement.dataset.t;
  const button = (a, i, words, tip = words) => `<button class="b" type="button" data-t="${a}" title="${tip}" aria-label="${words}">${icon(i)}<span>${words}</span></button>`;
  // on a small screen the panel is below the floor, so the kind is chosen here as well
  const narrow = innerWidth <= 760 && (u.tool === 'area' || u.tool === 'sign');
  if (u.draft && !u.draft.pts) {
    el.innerHTML = `<span class="hint">${u.draft.kind === 'area' ? 'Click the opposite corner' : 'Arrows, then Space to end'}</span>` + button('cancel', 'x', 'Cancel');
  } else if (narrow && !o) {
    el.innerHTML = u.tool === 'area' ? `<select data-next="area" aria-label="Kind of area">${areaOptions()}</select>` : `<select data-next="sign" aria-label="Sign or point">${signOptions()}</select>`;
    el.querySelector('select').value = u.tool === 'area' ? u.area : u.sign.type;
  } else if (u.draft) {
    el.innerHTML = `<span class="hint">${u.draft.pts.length} point${u.draft.pts.length > 1 ? 's' : ''}</span>` +
      button('finish', 'check', 'Finish') + button('back', 'undo', 'Undo point') + button('cancel', 'x', 'Cancel');
  } else if (o) {
    el.innerHTML = `<span class="name">${esc(thingName(u.sel.kind, o))}</span>` +
      (u.sel.pt !== undefined && o.pts && o.pts.length > 2 ? button('removePoint', 'minus', 'Remove point', 'Or right-click the point') : '') +
      (u.sel.kind === 'area' && goesIn(o) && !site.at ? button('goIn', 'open', 'Go in', 'See and plan the inside. Or double-click it') : '') + (u.sel.kind === 'area' && !areaLoose(o) ? button('editThis', 'move', 'Move or turn', 'Unlock buildings and zones, with this one chosen') : '') + (u.sel.kind === 'area' && o.kind === 'building' && !site.at ? button('nameBuilding', 'edit', 'Name') : '') +
      (areaTurns(o) ? button('turnArea', 'rotate', 'Turn', 'Turn it 15 degrees. Or drag its round handle. R turns it a quarter') + button('areaAngle', 'edit', o.turn ? tiltWords(o.turn) : 'Angle', 'Type the angle it is at') : '') +
      (u.sel.kind === 'area' ? button('near', 'near', 'Near or apart', 'Say what this should be near, or kept apart from, and why') : '') +
      (u.sel.kind === 'route' && truckOf(o) ? button('room', 'route', 'Room it takes', 'Show the ground this truck covers, and what is in its way') : '') +
      button('delete', 'trash', 'Delete') + (editShown() ? editDone() : button('deselect', 'x', 'Deselect'));
  } else if (editShown()) editBar(el); else el.innerHTML = `<span class="hint">${u.tool === 'walkway' && u.rub ? 'Drag over a walkway to rub it out.' : TRAFFIC_TOOLS[u.tool]}</span>`;
  el.querySelector('.hint')?.classList.toggle('idle', u.tool === 'select' && !u.draft && !editShown());
  el.querySelector('[data-t=room]')?.setAttribute('aria-pressed', ui.truckRoom.on);
  if (held) el.querySelector(`[data-t="${held}"]`)?.focus();
}
const TRAFFIC_ACTS = { near: () => wishesOf(areaRef(selThing().id)), room: () => setTruckRoom(!ui.truckRoom.on), turnArea: () => turnArea((selThing().turn || 0) + 15), areaAngle: askAreaAngle, finish: finishDraft, back: undoDraftPoint, cancel: cancelDraft, removePoint, addPoint, delete: deleteSelected, editThis: () => editThis(selThing().id), goIn: () => openPlace(selThing().id), nameBuilding: () => nameBuilding(selThing()), deselect: () => selectThing(null) };

/* ---------- the panel ---------- */
function renderTraffic() {
  trafficStrip();
  if (!state || ui.mode !== 'traffic') return;
  const u = ui.traffic, t = trafficNow();
  if (u.sel && !selThing()) u.sel = null;
  const o = selThing(), kind = u.sel && u.sel.kind;
  const set = (id, v) => { const el = $(id); if (document.activeElement !== el) el.value = v; };
  const show = (id, on) => $(id).classList.toggle('hidden', !on);
  // one set of route fields, for the route picked or the next one to be drawn
  const route = kind === 'route' ? o : !o && u.tool === 'route' ? { ...u.next, width: nextWidth() } : null;
  const area = kind === 'area' ? o : null, areaKind = area ? area.kind : !o && u.tool === 'area' ? u.area : null;
  const walking = !o && u.tool === 'walkway';
  show('#tpThing', !!(route || o || areaKind || walking));
  $('#tpThingHead').textContent = o ? thingName(kind, o) : { area: 'The next area', walkway: 'Green walkway' }[u.tool] || 'The next route';
  show('#tpArea', !!areaKind);
  if (areaKind) {
    set('#tpAreaKind', areaKind);
    const shows = area ? AREA_SHOWS[area.kind] : [];
    for (const f of ['name', 'how', 'clear', 'what', 'who', 'hours', 'note', 'w', 'h']) {
      const on = !!area && (f === 'name' || f === 'w' || f === 'h' || shows.includes(f));
      $$(`#tpArea [data-f="${f}"]`).forEach(el => el.classList.toggle('hidden', !on));
      if (on) set('#tpArea_' + f, f === 'w' || f === 'h' ? fmtPlain(area[f] * state.grid.cellSize) : area[f] || '');
    }
    show('#tpAreaTruckRow', !!area && isLoading(area));
    if (area && isLoading(area)) set('#tpArea_truck', area.truck || '');
    show('#tpAreaTallRow', !!area && TALL_KINDS.includes(area.kind));
    $('#tpArea_tall').checked = !!(area && area.tall);
    $('#tpAreaSight').textContent = area ? SOLID_KINDS.includes(area.kind) ? 'Solid: nothing stands, walks or drives here, and nobody sees through it.' : sightWords(area) : '';
    show('#tpAreaSight', !!$('#tpAreaSight').textContent);
    $('#tpAreaWhat').textContent = areaKind === 'loading' || areaKind === 'dock' ? 'What is loaded' : areaKind === 'overhead' ? 'What is overhead' : areaKind === 'lift' ? 'What is lifted' : areaKind === 'bay' ? 'What is worked on' : areaKind === 'testing' ? 'What is tested' : areaKind === 'solid' ? 'What it is' : 'What is kept';
    show('#tpAreaHint', !area);
  }
  show('#tpWalk', walking);
  if (walking) {
    $$('#tpWalk [data-rub]').forEach(b => { const on = (b.dataset.rub === '1') === u.rub; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    const cs = state.grid.cellSize, sizes = [...new Set([1, 2, 3, 4, 6, 8, walkBrush()])].sort((a, b) => a - b);
    $('#tpBrush').innerHTML = sizes.map(n => `<option value="${n}">${fmtPlain(n * cs)} m</option>`).join('');
    $('#tpBrush').value = walkBrush();
  }
  show('#tpRoute', !!route);
  show('#tpNameRow', kind === 'route'); show('#tpName', kind === 'route');
  if (route) {
    if (kind === 'route') set('#tpName', route.name);
    set('#tpVehicle', route.vehicle); set('#tpWidth', route.width); set('#tpWay', route.twoWay ? '2' : '1');
    $$('#tpRoute [data-f]').forEach(el => el.classList.toggle('hidden', kind !== 'route'));
    if (kind === 'route') { set('#tpOften', route.often || ''); $('#tpReverse').checked = !!route.reverse; }
    renderTruckRoom(kind === 'route' ? route : null);
  }
  show('#tpCrossing', kind === 'crossing');
  if (kind === 'crossing') set('#tpCrossWidth', o.width);
  const sign = kind === 'sign' ? o : !o && u.tool === 'sign' ? u.sign : null;
  show('#tpSignNew', u.tool === 'sign' || kind === 'sign');
  show('#tpSpeed', !!sign && sign.type === 'speed');
  show('#tpTurn', !!sign && sign.type === 'oneway');
  if (u.tool === 'sign' || kind === 'sign') set('#tpSignType', sign ? sign.type : u.sign.type);
  if (sign && sign.type === 'speed') { set('#tpSpeedValue', sign.value); set('#tpSpeedUnit', sign.unit); }
  if (!o && u.tool === 'sign') { show('#tpThing', true); $('#tpThingHead').textContent = 'The next sign or point'; }
  show('#tpSelActs', !!o);
  show('#tpOpen', !!area && canOpen(area) && (!site.at || area.kind !== 'building'));
  if (area) $('#tpOpen').textContent = goesIn(area) ? 'Open this place' : 'Look closer';
  show('#tpDoor', !!area && !site.at && area.kind === 'building');
  show('#tpAddPoint', !!(o && o.pts));
  show('#tpRemovePoint', !!(o && o.pts && u.sel.pt !== undefined && o.pts.length > 2));

  const held = document.activeElement?.closest?.('#tpLook,#tpDrawn') ? document.activeElement.dataset.key : null;
  const issues = trafficIssues();
  if (u.look && !issues.some(i => i.key === u.look)) u.look = null;
  const work = issues.filter(i => !isSafety(i));
  $('#tpLookCount').textContent = work.length + lookInside().length || '';
  // a reason being typed is not rubbed out by a redraw
  if (ui.traffic.accepting && !issues.some(i => i.key === ui.traffic.accepting)) ui.traffic.accepting = null;
  const typing = $('#tpLook form'), typed = typing && typing.dataset.keyForm === ui.traffic.accepting ? [typing.elements.why.value, typing.elements.who.value] : null;
  const card = i => `<div class="tpissue${u.look === i.key ? ' on' : ''}"><button type="button" class="where" data-key="${esc(i.key)}" aria-pressed="${u.look === i.key}">${esc(i.text)}</button>${i.hint ? `<p class="small hint">${esc(i.hint)}</p>` : ''}` +
    (i.fix ? `<button type="button" class="btn sm" data-fix="${esc(i.key)}" data-key="fix:${esc(i.key)}">${esc(i.fix.label)}</button> ` : '') + acceptHtml(i) + '</div>';
  $('#tpLook').innerHTML = !trafficDrawn(t) && !issues.length && !lookInside().length ? '<div class="empty">Draw a vehicle route or an area, and anything to look at is listed here.</div>'
    : (work.length ? work.map(card).join('') : `<div class="small muted">Nothing found that stops the plan working${lookInside().length ? ' out on the site' : ''}.</div>`) + insideHtml() + acceptedHtml() +
    (ui.lastEval?.isDraft && usableJobs().length ? '<div class="small muted">Walking paths are only checked when everything fits (see the check button in the layout).</div>' : '');
  if (typed && $('#tpLook form')) { $('#tpLook form').elements.why.value = typed[0]; $('#tpLook form').elements.who.value = typed[1]; }
  renderDrawn(t);
  renderWritten();
  renderSafety();
  if (held) document.querySelector(`#trafficPanel [data-key="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
}
// which fields each kind of area has, beside its name and size
const AREA_SHOWS = { loading: ['how', 'what', 'who', 'hours', 'note'], driver: ['who', 'note'], queue: ['hours', 'note'], plantwork: ['who', 'hours', 'note'],
  dock: ['how', 'what', 'who', 'hours', 'note'], staging: ['what', 'who', 'note'], racking: ['what', 'who', 'note'], picking: ['who', 'hours', 'note'],
  sorting: ['what', 'who', 'note'], charging: ['who', 'note'],
  building: ['note'], solid: ['what', 'note'],
  hotwork: ['who', 'hours', 'note'],
  crane: ['who', 'hours', 'note'], lift: ['what', 'who', 'hours', 'note'], bay: ['what', 'who', 'note'], testing: ['what', 'who', 'hours', 'note'],
  plantonly: ['who', 'hours', 'note'], reversing: ['who', 'note'], turning: ['note'], peopleonly: ['note'], nogo: ['who', 'note'], muster: ['note'],
  parkcar: ['note'], parkheavy: ['note'], parkplant: ['note'], goods: ['what', 'note'], danger: ['what', 'who', 'note'], service: ['what', 'hours', 'note'], overhead: ['what', 'clear', 'note'] };
const fmtPlain = v => Math.round(v * 100) / 100;
const optionsOf = pairs => pairs.map(([k, name]) => `<option value="${k}">${name}</option>`).join('');
function groupedOptions(list) {
  const groups = new Map();
  for (const [k, v] of Object.entries(list)) (groups.get(v.group) || groups.set(v.group, []).get(v.group)).push([k, v.name]);
  return [...groups].map(([name, pairs]) => `<optgroup label="${name}">${optionsOf(pairs)}</optgroup>`).join('');
}
const areaOptions = () => groupedOptions(AREA_KINDS);
const signOptions = () => [['Points on the site', true], ['Road signs', false]]
  .map(([name, marker]) => `<optgroup label="${name}">${optionsOf(Object.entries(SIGN_TYPES).filter(([k]) => MARKER_TYPES.includes(k) === marker))}</optgroup>`).join('');
// everything drawn, by kind, each group folding away once there are many things
function renderDrawn(t) {
  const u = ui.traffic;
  const groups = [['Routes', 'route', t.routes], ['Areas', 'area', t.areas], ['Points', 'sign', t.signs.filter(s => MARKER_TYPES.includes(s.type))],
    ['Signs', 'sign', t.signs.filter(s => !MARKER_TYPES.includes(s.type))], ['Crossings', 'crossing', t.crossings], ['Barriers', 'barrier', t.barriers]].filter(g => g[2].length);
  const total = groups.reduce((n, g) => n + g[2].length, 0);
  $('#tpDrawn').innerHTML = groups.map(([head, kind, list]) => {
    const open = list.some(x => x.id === u.sel?.id) || (u.open[head] ?? (total <= 12 || list.length <= 4));
    return `<details data-g="${head}"${open ? ' open' : ''}><summary data-key="g:${head}">${head} <span class="muted">${list.length}</span></summary><div class="btnrow">` +
      list.map(x => `<button type="button" class="btn sm${u.sel?.id === x.id ? ' on' : ''}" data-kind="${kind}" data-id="${esc(x.id)}" data-key="${esc(x.id)}">${esc(thingName(kind, x))}</button>`).join('') + '</div></details>';
  }).join('') || '<span class="small muted">Nothing yet.</span>';
}
function wireTraffic() {
  $$('#trafficTools button').forEach(b => b.onclick = () => setTool(b.dataset.tool));
  $('#selTools').addEventListener('click', e => { const a = e.target.closest('[data-t]')?.dataset.t; if (a) TRAFFIC_ACTS[a](); });
  $('#tpOpen').onclick = () => { const a = selThing(); if (goesIn(a)) openPlace(a.id); else goBay({ kind: 'area', id: a.id }); };
  $('#tpDelete').onclick = deleteSelected;
  $('#tpDeselect').onclick = () => selectThing(null);
  $('#tpAddPoint').onclick = addPoint;
  $('#tpRemovePoint').onclick = removePoint;
  $('#tpVehicle').innerHTML = groupedOptions(VEHICLES);
  $('#tpSignType').innerHTML = signOptions();
  $('#tpAreaKind').innerHTML = areaOptions();
  $('#tpArea_how').innerHTML = optionsOf([['', 'Not said'], ...Object.entries(LOAD_WAYS)]);
  $('#tpArea_truck').innerHTML = optionsOf([['', 'Longest that comes here'], ...Object.entries(TRUCK_LONG).sort((a, b) => a[1] - b[1]).map(([k, m]) => [k, `${VEHICLES[k].name} (${m} m)`])]);
  $('#tpArea_truck').onchange = e => changeThing(a => { if (e.target.value) a.truck = e.target.value; else delete a.truck; });
  $('#tpArea_tall').onchange = e => changeThing(a => { if (e.target.checked) a.tall = true; else delete a.tall; });
  // the area picked, or else the next one drawn
  $('#tpAreaKind').onchange = e => {
    if (ui.traffic.sel?.kind === 'area') changeThing(a => (a.kind = e.target.value));
    else { ui.traffic.area = e.target.value; trafficChanged(); }
  };
  // the name shows on the drawing as it is typed; it is kept, as one step, on leaving the box
  $('#tpArea_name').oninput = e => { ui.traffic.typing = { id: ui.traffic.sel?.id, name: e.target.value }; render(); };
  $('#tpArea_name').onblur = () => { ui.traffic.typing = null; render(); };
  for (const [f, max] of [['name', 60], ['how', 10], ...Object.entries(AREA_WORDS)]) $('#tpArea_' + f).onchange = e => {
    const v = e.target.value.trim().slice(0, max);
    changeThing(a => { if (v) a[f] = v; else delete a[f]; });
  };
  for (const [f, at, size] of [['w', 'x', 'cols'], ['h', 'y', 'rows']]) $('#tpArea_' + f).onchange = e => {
    const v = parseFloat(String(e.target.value).replace(',', '.'));
    if (!(v > 0)) return renderTraffic();
    changeThing(a => {
      a[f] = between(Math.round(v / state.grid.cellSize), 1, state.grid[size]);
      a[at] = Math.min(a[at], state.grid[size] - a[f]);
    });
  };
  $('#tpOften').onchange = e => { const v = Math.round(+e.target.value); changeThing(r => { if (v > 0) r.often = Math.min(9999, v); else delete r.often; }); };
  $('#tpReverse').onchange = e => changeThing(r => { if (e.target.checked) r.reverse = true; else delete r.reverse; });
  wireTruckRoom();
  $$('#tpWalk [data-rub]').forEach(b => b.onclick = () => { ui.traffic.rub = b.dataset.rub === '1'; trafficChanged(); });
  $('#tpBrush').onchange = e => { ui.traffic.brush = +e.target.value; trafficChanged(); };
  $('#selTools').addEventListener('change', e => {
    const which = e.target.dataset.next;
    if (!which) return;
    if (which === 'area') ui.traffic.area = e.target.value;
    else ui.traffic.sign.type = e.target.value;
    trafficChanged();
  });
  $('#tpDrawn').addEventListener('click', e => {
    const s = e.target.closest('summary');
    if (s) ui.traffic.open[s.parentNode.dataset.g] = !s.parentNode.open;
  });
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
    if (s.type === 'speed') { s.value = s.value || 10; s.unit = s.unit || 'kmh'; }
    if (s.type === 'oneway') s.dir = s.dir || 0;
    });
  };
  $('#tpSpeedValue').onchange = e => { const v = Math.round(+e.target.value); if (v >= 1 && v <= 99) signChange(s => (s.value = v)); else renderTraffic(); };
  $('#tpSpeedUnit').onchange = e => signChange(s => (s.unit = e.target.value));
  $('#tpTurnBtn').onclick = () => signChange(s => (s.dir = ((s.dir || 0) + 1) % 8));
  $('#tpLook').addEventListener('click', e => {
    const act = e.target.closest('[data-accept],[data-reopen]')?.dataset, fold = e.target.closest('summary')?.parentNode;
    if (fold) ui.traffic.open[fold.dataset.fold] = !fold.open;
    if (act?.reopen) return reopenIssue(act.reopen);
    if (act) { ui.traffic.accepting = act.accept || null; renderTraffic(); $('#tpLook form textarea')?.focus(); return; }
    const inside = e.target.closest('[data-in]');
    if (inside) return goLookInside(lookInside()[inside.dataset.in]);
    const fix = e.target.closest('[data-fix]')?.dataset.fix, key = e.target.closest('.where')?.dataset.key;
    if (fix) return trafficIssues().find(i => i.key === fix)?.fix.run();
    if (key) lookAt(key);
  });
  $('#tpLook').addEventListener('submit', submitReason);
  $('#tpDrawn').addEventListener('click', e => {
    const b = e.target.closest('[data-id]');
    if (!b) return;
    if (ui.traffic.tool !== 'select') setTool('select');
    showSwitch(b.dataset.kind === 'route' || b.dataset.kind === 'crossing' ? '#optRoutes' : '#optSigns');
    selectThing(b.dataset.kind, b.dataset.id);
    $('#trafficPanel .pbody').scrollTop = 0;
  });
  $('#tpPaint').onclick = () => startTool('walkway');
  wireWritten();
  $('#tpPrint').onclick = openExport;
  $('#optRoutes').onchange = e => { ui.showRoutes = e.target.checked; render(); };
  $('#optSigns').onchange = e => { ui.showSigns = e.target.checked; render(); };
}

/* ---------- the printed traffic management plan ---------- */
// the part of the drawing to show: the floor, and anything of the plan beyond it
function trafficBox(t) {
  const bb = contentBBox(), { cols, rows } = state.grid;
  const take = (x, y, r) => {
    bb.x0 = Math.max(0, Math.min(bb.x0, Math.floor(x - r))); bb.y0 = Math.max(0, Math.min(bb.y0, Math.floor(y - r)));
    bb.x1 = Math.min(cols - 1, Math.max(bb.x1, Math.ceil(x + r) - 1)); bb.y1 = Math.min(rows - 1, Math.max(bb.y1, Math.ceil(y + r) - 1));
  };
  t.routes.forEach(r => r.pts.forEach(([x, y]) => take(x, y, halfWidth(r))));
  t.barriers.forEach(b => b.pts.forEach(([x, y]) => take(x, y, 0.5)));
  t.areas.map(areaRound).forEach(a => { take(a.x, a.y, 0); take(a.x + a.w, a.y + a.h, 0); });
  [...t.signs, ...t.crossings].forEach(o => take(o.x, o.y, 1.5));
  return bb;
}
function issueMark(G, x, y, n) {
  G.beginPath(); G.arc(x, y, 9, 0, Math.PI * 2); G.fillStyle = '#fde68a'; G.fill(); G.strokeStyle = '#111827'; G.lineWidth = 1.5; G.stroke();
  G.fillStyle = '#111827'; G.font = '700 11px Segoe UI, Arial, sans-serif'; G.textAlign = 'center'; G.textBaseline = 'middle'; G.fillText(n, x, y + 0.5);
}
