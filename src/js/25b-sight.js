/* Solid things on the plan, and what can be seen past them: "can't see, can't load". */
const SOLID_KINDS = ['building', 'solid'];
// these can be marked as too tall to see over; buildings and solid obstacles always are
const TALL_KINDS = ['racking', 'goods', 'staging', 'queue', 'parkheavy', 'parkplant', 'sorting'];
const solidAreas = (t = state.traffic) => ((t && t.areas) || []).filter(a => SOLID_KINDS.includes(a.kind));
// the floor with buildings and obstacles on it as if they were walls: nothing stands, walks or drives there
function solidCells() {
  const list = solidAreas(), { cols, cells } = state.grid;
  if (!list.length) return cells;
  const out = cells.slice();
  for (const a of list) for (const [x, y] of areaSquares(a)) if (out[y * cols + x]) out[y * cols + x] = 2;
  return out;
}

/* ---------- the driver has to see the load ---------- */
// Example truck lengths in metres, to check against the real one. 2.5 m wide. Medium and heavy rigid, semi, B-double and road trains are
// the classes of AS 2890.2:2018. A plain rigid truck is between two of them and stays as it was, for plans already drawn
const TRUCK_LONG = { van: 6, service: 6, rigid: 10, mediumrigid: 8.8, heavyrigid: 12.5, cranetruck: 10, semi: 20, container: 20, lowloader: 19, roadtrain: 26, roadtrain2: 36.5, roadtrain3: 53.5, waste: 10, fuel: 10, trailer: 12 };
const TRUCK_WIDE = 2.5;
const isLoading = a => a.kind === 'loading' || a.kind === 'dock';
// the truck a loading area is for: the one chosen, or the longest on a route that reaches it, or a rigid truck
function truckFor(a, t = trafficNow()) {
  if (a.truck) return a.truck;
  const reach = t.routes.filter(r => TRUCK_LONG[r.vehicle] && routeSquares(r).some(([x, y]) => besideArea(a, x, y)));
  return reach.map(r => r.vehicle).sort((p, q) => TRUCK_LONG[q] - TRUCK_LONG[p])[0] || 'rigid';
}
// squares nobody can see through: walls, buildings, obstacles and anything marked too tall. A window or a fence can be seen through
function sightBlocks(t) {
  const { cols, cells } = state.grid, out = new Uint8Array(cells.length);
  for (let k = 0; k < cells.length; k++) if (cells[k] === 2) out[k] = 1;
  const fences = wallLines().filter(l => l.fence);
  if (fences.length) {
    const solid = new Set(wallLines().filter(l => !l.fence).flatMap(l => outlineSquares(lineOutline(l), state.grid)));
    for (const l of fences) for (const k of outlineSquares(lineOutline(l), state.grid)) if (!solid.has(k) && floorUnder(k) !== 2) out[k] = 0;
  }
  for (const o of itemsFor(null, false)) if (o.t.libraryKey === 'window') for (const [dx, dy] of o.ro.cells) if (onDrawingSquare(o.x + dx, o.y + dy)) out[(o.y + dy) * cols + o.x + dx] = 0;
  for (const a of t.areas) if (SOLID_KINDS.includes(a.kind) || (a.tall && TALL_KINDS.includes(a.kind))) for (const [x, y] of areaSquares(a)) out[y * cols + x] = 1;
  return out;
}
// Can someone standing in `zone` see a truck's space in `a`? Looks from up to 25 places in the zone and keeps the best.
// The space seen has to be all in one piece, along the way the area gives a truck the most room. Either may be turned: `seen` and `patch`
// go by the loading area as it was before its turn, and x, y is where the driver stands on the floor
function lookFrom(zone, a, blocks, truck) {
  const { cols, cellSize } = state.grid, step = Math.max(1, Math.round(0.5 / cellSize)), nx = Math.ceil(a.w / step), ny = Math.ceil(a.h / step);
  const clear = (x0, y0, x1, y1) => {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2);
    for (let i = 0; i <= n; i++) {
      const x = Math.floor(x0 + (x1 - x0) * i / n), y = Math.floor(y0 + (y1 - y0) * i / n);
      if (!onDrawingSquare(x, y)) continue;   // past the edge of the drawing nothing is known to be in the way
      if (blocks[y * cols + x]) return false;
    }
    return true;
  };
  const long = Math.max(1, Math.round(TRUCK_LONG[truck] / cellSize / step)), wide = Math.max(1, Math.round(TRUCK_WIDE / cellSize / step));
  const along = [Math.min(long, nx), Math.min(wide, ny)], down = [Math.min(wide, nx), Math.min(long, ny)];
  const shapes = along[0] * along[1] === down[0] * down[1] ? [along, down] : along[0] * along[1] > down[0] * down[1] ? [along] : [down];
  const places = n => { const k = Math.min(5, n); return Array.from({ length: k }, (_, i) => (i + 0.5) * n / k); };
  let best = null;
  for (const dy of places(zone.h)) for (const dx of places(zone.w)) {
    const [x0, y0] = turnedWith(zone, [zone.x + dx, zone.y + dy]), seen = [], sum = new Int32Array((nx + 1) * (ny + 1));
    let count = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const v = clear(x0, y0, ...turnedWith(a, [Math.min(a.x + a.w - 0.01, a.x + (i + 0.5) * step), Math.min(a.y + a.h - 0.01, a.y + (j + 0.5) * step)])) ? 1 : 0;
      seen.push(v); count += v;
      sum[(j + 1) * (nx + 1) + i + 1] = v + sum[j * (nx + 1) + i + 1] + sum[(j + 1) * (nx + 1) + i] - sum[j * (nx + 1) + i];
    }
    const at = (i, j) => sum[j * (nx + 1) + i];
    let patch = null;
    const ok = shapes.some(([w, h]) => {
      for (let j = 0; j + h <= ny; j++) for (let i = 0; i + w <= nx; i++) if (at(i + w, j + h) - at(i, j + h) - at(i + w, j) + at(i, j) === w * h) { patch = { x: a.x + i * step, y: a.y + j * step, w: Math.min(w * step, a.w - i * step), h: Math.min(h * step, a.h - j * step) }; return true; }
      return false;
    });
    if (!best || (ok && !best.ok) || (ok === best.ok && count > best.count)) best = { ok, patch, count, seen, x: x0, y: y0, nx, ny, step };
    if (ok && count === nx * ny) return best;
  }
  return best;
}
// every loading area with the best view of it from each driver safety zone. Kept until something it depends on changes
let sightMemo = { key: null, list: [] };
function sightLines(t = trafficNow()) {
  const loads = t.areas.filter(isLoading), zones = t.areas.filter(a => a.kind === 'driver');
  if (!loads.length || !zones.length) return [];
  const blocks = sightBlocks(t);
  let mark = 7;
  for (let k = 0; k < blocks.length; k++) if (blocks[k]) mark = (Math.imul(mark, 31) + k) | 0;
  const trucks = loads.map(a => truckFor(a, t));
  const key = JSON.stringify([mark, state.grid.cols, state.grid.rows, state.grid.cellSize, trucks, [...loads, ...zones].map(a => [a.id, a.x, a.y, a.w, a.h, a.turn || 0])]);
  if (key !== sightMemo.key) sightMemo = { key, list: loads.map((a, i) => {
    const views = zones.map(z => ({ zone: z.id, ...lookFrom(z, a, blocks, trucks[i]) }));
    return { id: a.id, truck: trucks[i], views, ok: views.some(v => v.ok) };
  }) };
  return sightMemo.list;
}
const bestView = s => s.views.slice().sort((a, b) => b.ok - a.ok || b.count - a.count)[0];
// the squares of a loading area hidden in a view
function hiddenSquares(a, v) {
  return areaSquares(a).filter(([x, y]) => {
    const [p, q] = a.turn ? unturned(a, [x + 0.5, y + 0.5]) : [x, y];
    return !v.seen[between(Math.floor((q - a.y) / v.step), 0, v.ny - 1) * v.nx + between(Math.floor((p - a.x) / v.step), 0, v.nx - 1)];
  });
}
const truckSpace = k => `${VEHICLES[k].name.toLowerCase()}, ${TRUCK_LONG[k]} × ${TRUCK_WIDE} m`;
// what can be seen from a driver safety zone, one being placed included
function viewsFrom(zone, t = trafficNow()) {
  if (zone.id) return sightLines(t).map(s => [t.areas.find(a => a.id === s.id), s.views.find(v => v.zone === zone.id)]);
  const blocks = sightBlocks(t);
  return t.areas.filter(isLoading).map(a => [a, lookFrom(zone, a, blocks, truckFor(a, t))]);
}
// what the panel says about the driver safety zone or loading area picked. It is only ever about a parked truck:
// once it moves, the driver is in it
function sightWords(o) {
  const t = trafficNow(), called = a => quoted(thingName('area', a));
  if (isLoading(o)) {
    const s = sightLines(t).find(q => q.id === o.id), size = `Room for a parked truck: ${truckSpace(truckFor(o, t))}, an example.`;
    if (!s) return size;
    const from = s.views.filter(v => v.ok).map(v => called(t.areas.find(a => a.id === v.zone)));
    return from.length ? `${size} Nothing drawn hides it from ${andList(from)}.` : `${size} A driver can’t see it from a driver safety zone.`;
  }
  if (o.kind !== 'driver') return '';
  const views = viewsFrom(o, t), why = 'The driver stays here while someone else loads the parked truck, and must be able to see it.';
  if (!views.length) return `${why} Draw a loading area to check the view.`;
  const see = views.filter(([, v]) => v.ok).map(([a]) => called(a)), not = views.filter(([, v]) => !v.ok).map(([a]) => called(a));
  return [why, see.length && `Nothing drawn hides a truck at ${andList(see)}. The truck does hide its own far side.`, not.length && `A driver here can’t see enough of ${andList(not)}.`].filter(Boolean).join(' ');
}
// on the floor: what can be seen (green) and what is hidden (red) from the best place to stand
function drawSight(G, px, o) {
  const t = trafficNow(), s = isLoading(o) && sightLines(t).find(q => q.id === o.id), pairs = o.kind === 'driver' ? viewsFrom(o, t) : s ? [[o, bestView(s)]] : [];
  G.save();
  for (const [a, v] of pairs) {
    const hidden = new Set(hiddenSquares(a, v).map(String));
    for (const [x, y] of areaSquares(a)) { G.fillStyle = hidden.has(x + ',' + y) ? 'rgba(185,28,28,.4)' : 'rgba(22,163,74,.3)'; G.fillRect(x * px, y * px, px, px); }
    if (v.patch) { G.strokeStyle = '#166534'; G.lineWidth = 2.5; G.setLineDash([]); withTurn(G, px, a, () => G.strokeRect(v.patch.x * px, v.patch.y * px, v.patch.w * px, v.patch.h * px)); }   // the room for a truck that was seen
    G.strokeStyle = v.ok ? '#15803d' : '#b91c1c'; G.lineWidth = 2; G.setLineDash([5, 4]);
    G.beginPath();
    for (const [x, y] of cornersOf(a)) { G.moveTo(v.x * px, v.y * px); G.lineTo(x * px, y * px); }
    G.stroke(); G.setLineDash([]);
    G.beginPath(); G.arc(v.x * px, v.y * px, 5, 0, Math.PI * 2); G.fillStyle = G.strokeStyle; G.fill();
  }
  if (o.kind === 'driver') pairs.forEach(([a, v], n) => textPlate(G, `${v.ok ? 'View open' : 'View blocked'}: ${thingName('area', a)}`, (o.x + o.w / 2) * px, (areaRound(o).y + areaRound(o).h) * px + 14 + n * 18, 11));
  G.restore();
}
