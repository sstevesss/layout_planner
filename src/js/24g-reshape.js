/* ===================== A BUILDING OF ANOTHER SHAPE, WITH AN INSIDE =====================
   When a building that people have been in is pulled, added to or cut (28g-edit-site.js), every storey is made again for the new shape: the
   outside walls follow, what stands inside keeps its place on the site, and doors and windows slide with their wall. One with no wall left
   to go to stays where it was, and the checks say so. Nothing is taken away. The floors as they were are not touched: Undo puts them back.
   `by`: where the new corner is from the old one, in site squares, as the building was before its turn */
// what each square of a floor is to a building of shape a: 0 outside it, 1 in it, 2 its outside wall. `short`: metres its walls stand in from its sides
function shapeKinds(a, { ox, oy }, cs, short = { l: 0, t: 0, r: 0, b: 0 }) {
  const m = siteState().grid.cellSize, e = 1e-6;
  const own = (x, y) => { const u = (x + 0.5) * cs - ox, v = (y + 0.5) * cs - oy; return u > short.l - e && v > short.t - e && u < a.w * m - short.r + e && v < a.h * m - short.b + e && notCut(a, a.x + u / m, a.y + v / m); };
  return (x, y) => {
    if (!own(x, y)) return 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!own(x + i, y + j)) return 2;
    return 1;
  };
}
// a floor that was drawn first can be a little smaller than the whole squares its building takes on the site
function wallsShort(a, f) {
  const { cols, cells, cellSize: cs } = f.s.grid, m = siteState().grid.cellSize;
  let x0 = Infinity, y0 = Infinity, x1 = 0, y1 = 0;
  cells.forEach((v, i) => { if (v) { const x = i % cols, y = (i - x) / cols; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1); } });
  const some = v => (v > 1e-6 && v < m - 1e-6 ? v : 0);
  return { l: some(x0 * cs - f.ox), t: some(y0 * cs - f.oy), r: some(f.ox + a.w * m - x1 * cs), b: some(f.oy + a.h * m - y1 * cs) };
}
function movedTraffic(t, dx, dy) {
  if (!t) return t;
  const c = JSON.parse(JSON.stringify(fullTraffic(t))), to = p => ({ ...p, x: p.x + dx, y: p.y + dy });
  for (const r of [...c.routes, ...c.barriers]) r.pts = r.pts.map(([x, y]) => [x + dx, y + dy]);
  return { ...c, crossings: c.crossings.map(to), signs: c.signs.map(to), areas: c.areas.map(to) };
}
// The open floor put on a drawing of cols by rows, everything dx, dy squares further on, with the squares `now` says it has
function floorMoved(dx, dy, cols, rows, now) {
  const g = state.grid, { lines, paths } = g, cs = g.cellSize, on = ([x, y]) => [x + dx * cs, y + dy * cs];
  if (lines || paths) { g.lines = []; g.paths = []; layWalls(g); }
  const cells = new Uint8Array(cols * rows), zones = new Uint8Array(cols * rows);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const X = x - dx, Y = y - dy, was = X >= 0 && Y >= 0 && X < g.cols && Y < g.rows, k = Y * g.cols + X;
    cells[y * cols + x] = now(x, y, was ? g.cells[k] : 0);
    zones[y * cols + x] = was && cells[y * cols + x] ? g.zones[k] : 0;
  }
  state.grid = { cols, rows, cellSize: cs, cells, zones };
  if (paths) state.grid.paths = pathsPut(paths, on);
  if (lines) state.grid.lines = lines.map(l => ({ ...l, a: on(l.a), b: on(l.b) }));
  if (lines || paths) layWalls();
  for (const z of state.zones) if (z.box) z.box = { ...z.box, x: z.box.x + dx, y: z.box.y + dy };
  for (const i of state.instances) if (i.placed) putAt(i, i.x + dx, i.y + dy, i.r);
  if (state.guides) state.guides = state.guides.map(l => ({ ...l, a: on(l.a), b: on(l.b) }));
  if (state.marks) state.marks = state.marks.map(m => ({ ...m, pts: m.pts.map(on) }));
  if (state.ground) state.ground = state.ground.map(q => ({ ...q, pts: q.pts.map(on) }));
  state.traffic = movedTraffic(state.traffic, dx, dy);
  if (state.bg) state.bg = { ...state.bg, x: state.bg.x + dx, y: state.bg.y + dy };
}
// Doors and windows whose wall has gone from behind them go along with it: to the nearest outside wall facing the same way with room
// (m: metres a square of the site is. With a floor in place of the open one, siteState() is that floor)
function doorsFollow(b, f, sideOf, m) {
  const cs = state.grid.cellSize, { cols, rows, cells } = state.grid, edges = areaEdges(b);
  const wall = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows && cells[y * cols + x] === 2;
  const things = state.instances.filter(i => i.placed && typeOf(i).placement === 'wall'), taken = i => new Set(things.filter(o => o !== i).flatMap(o => cellsOf(o)).map(String));
  for (const i of things) {
    const side = sideOf.get(i.id), at = cellsOf(i);
    if (!side || at.every(([x, y]) => wall(x, y))) continue;
    const others = taken(i), flat = side === 'top' || side === 'bottom', k = flat ? 1 : 0, was = at[0], full = c => c.every(([x, y]) => wall(x, y) && !others.has(x + ',' + y));
    let best = null;
    for (const e of edges.filter(e => e.side === side)) {
      const line = ((k ? f.oy : f.ox) + e.a[k] * m) / cs, to = Math.round(side === 'top' || side === 'left' ? line : line - 1), off = to - was[k];
      const lo = ((k ? f.ox : f.oy) + Math.min(e.a[1 - k], e.b[1 - k]) * m) / cs, hi = ((k ? f.ox : f.oy) + Math.max(e.a[1 - k], e.b[1 - k]) * m) / cs;
      for (let s = Math.floor(lo - was[1 - k]); s <= hi - was[1 - k]; s++) {
        // clear of the corners, where the next wall would be in the way, if there is room
        const ends = at.map(c => c[1 - k] + s), cost = Math.abs(off) + Math.abs(s) * 1.5 + (Math.min(...ends) < lo + 1 - 1e-6 || Math.max(...ends) > hi - 2 + 1e-6 ? 1e4 : 0);
        if (best && cost >= best.cost) continue;
        const [dx, dy] = flat ? [s, off] : [off, s];
        if (full(at.map(([x, y]) => [x + dx, y + dy]))) best = { dx, dy, cost };
      }
    }
    if (best) putAt(i, i.x + best.dx, i.y + best.dy, i.r);
  }
}
const sameGrid = (g, [cols, rows, cs]) => g.cols === cols && g.rows === rows && g.cellSize === cs;
// one storey for the new shape b, or null when it would be too big for its squares. `like`: a storey of that shape there already is, to match
function storeyFor(f, a, b, by, like) {
  const g = f.s.grid, cs = g.cellSize, m = siteState().grid.cellSize, spare = Math.round(4 * Math.max(1, 0.25 / cs));
  // moved on only as far as it has to be, for the new corner to be on the drawing
  const on = (o, d) => Math.max(0, Math.ceil((Math.min(o, spare * cs) - o - d * m) / cs - 1e-6)), dx = like ? Math.round((like.ox - f.ox - by.x * m) / cs) : on(f.ox, by.x), dy = like ? Math.round((like.oy - f.oy - by.y * m) / cs) : on(f.oy, by.y);
  const n = { ...f, ox: f.ox + by.x * m + dx * cs, oy: f.oy + by.y * m + dy * cs, pic: null, bare: null };
  const cols = like ? like.s.grid.cols : Math.max(g.cols + dx, Math.ceil((n.ox + b.w * m) / cs - 1e-6) + Math.min(spare, Math.round(f.ox / cs))), rows = like ? like.s.grid.rows : Math.max(g.rows + dy, Math.ceil((n.oy + b.h * m) / cs - 1e-6) + Math.min(spare, Math.round(f.oy / cs)));
  if (cols > Math.max(MAX_SQUARES, g.cols) || rows > Math.max(MAX_SQUARES, g.rows)) return null;
  const short = wallsShort(a, f), was = shapeKinds(a, f, cs, short), is = shapeKinds(b, n, cs, short);
  const now = (x, y, v) => { const w = is(x, y), o = was(x - dx, y - dy); return !w ? (o ? 0 : v) : w === 2 ? (o === 2 ? v : 2) : o === 1 ? v : o === 2 ? (v === 2 ? 1 : v) : 1; };
  const change = s => withFloor(s, () => {
    const sides = new Map(), edges = areaEdges(a);
    for (const i of state.instances) if (i.placed && typeOf(i).placement === 'wall') {   // the outside wall each door is in
      const at = cellsOf(i), xs = at.map(c => c[0]), ys = at.map(c => c[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) + 1 - x0, h = Math.max(...ys) + 1 - y0, flat = w >= h;
      const p = [((x0 + w / 2) * cs - f.ox) / m, ((y0 + h / 2) * cs - f.oy) / m], k = flat ? 1 : 0;
      const e = edges.filter(e => ['top', 'bottom'].includes(e.side) === flat && p[1 - k] >= Math.min(e.a[1 - k], e.b[1 - k]) && p[1 - k] <= Math.max(e.a[1 - k], e.b[1 - k])).sort((c, d) => Math.abs(c.a[k] - p[k]) - Math.abs(d.a[k] - p[k]))[0];
      if (e && Math.abs(e.a[k] - p[k]) * m <= 1.2) sides.set(i.id, e.side);
    }
    floorMoved(dx, dy, cols, rows, now);
    doorsFollow(b, n, sides, m);
  });
  const full = withFloor(f.s, () => serialize());
  n.s = deserialize(JSON.parse(JSON.stringify(full)));
  const shots = n.s.snapshots;
  change(n.s);
  // saved layouts of this floor are of the same building
  n.s.snapshots = shots.map(sn => {
    const pos = Object.fromEntries(Object.entries(sn.pos).map(([id, p]) => [id, { ...p, x: p.x + dx, y: p.y + dy, ...(p.m ? { m: { ...p.m, x: p.m.x + dx * cs, y: p.m.y + dy * cs, from: [p.m.from[0] + dx, p.m.from[1] + dy, ...p.m.from.slice(2)] } } : {}) }]));
    if (!sn.kept) return { ...sn, pos };
    if (!sameGrid(g, sn.kept.g)) return sn;
    const s = openKept(sn.kept, sn.pos);
    change(s);
    return { ...sn, kept: withFloor(s, packNow), pos: Object.fromEntries(s.instances.filter(i => i.placed).map(i => [i.id, { ...(sn.pos[i.id] || {}), x: i.x, y: i.y, r: i.r, ...trueSaved(i, s.types.find(t => t.id === i.typeId), cs) }])) };
  });
  return n;
}
/* ---------- all of it, and Undo ---------- */
// Undo steps of the site do not hold what is inside its buildings. One that reshapes a building names its floors as they were, kept here
const insides = new Map();
let insideNo = 0;
const insideOf = step => { const m = /^\{"inside":(\d+),/.exec(step); return m ? +m[1] : 0; };
function keepInside(area, shape = areaOnSite(area)) { const p = placeOf(area); insides.set(++insideNo, { area, storeys: p.storeys, shape: { ...shape } }); return entry => entry.replace('{', () => `{"inside":${insideNo},`); }
function pruneInsides(steps) { const used = new Set(steps.map(insideOf)); for (const k of insides.keys()) if (!used.has(k)) insides.delete(k); }
// the floors a step names, in place of those there are. Layouts saved since are kept, made to fit the building as it was, and ones taken
// away since stay away. Called while the site still has the building as it is now
function putInside(step) {
  const had = insides.get(insideOf(step)), p = had && placeOf(had.area);
  if (!p) return;
  const is = areaOnSite(had.area), by = cornerFrom(is, had.shape);
  p.storeys = had.storeys.map(f => {
    const now = p.storeys.find(q => q.id === f.id), all = now ? now.s.snapshots : f.s.snapshots;
    const old = id => f.s.snapshots.find(o => o.id === id), since = all.some(sn => !old(sn.id)) && now.s.grid.cellSize === f.s.grid.cellSize ? storeyFor(now, is, had.shape, by, f).s.snapshots : all;
    f.s.snapshots = all.map(sn => (o => (o ? { ...o, name: sn.name } : since.find(q => q.id === sn.id) || sn))(old(sn.id)));
    forgetPictures(f);
    return { ...f, name: now ? now.name : f.name };
  });
}
// where the corner of `to` is from that of `was`, as they are before the turn they share
function cornerFrom(was, to) { const [x, y] = unturned(was, turnedWith(to, [to.x, to.y])); return { x: Math.round(x - was.x), y: Math.round(y - was.y) }; }
// the step just put on the undo list holds the inside as it was, and the new floors take its place
function takeInside(area, storeys, was) {
  if (!storeys.length) return;
  undoStack.push(keepInside(area, was)(undoStack.pop()));
  placeOf(area).storeys = storeys;
}
const TOO_BIG = 'That is more than the squares of its inside can hold';
// what is inside a building made to fit `to`. false, and nothing done, when a floor would be too big. `was` is the building before
function insideMade(was, to, by = cornerFrom(was, to)) {
  const p = placeOf(was.id);
  return p ? (l => l.every(Boolean) && l)(p.storeys.map(f => storeyFor(f, was, to, by))) : [];
}
// said after: what no longer has floor under it, and doors with no wall
function insideTrouble(area) {
  const p = placeOf(area);
  let out = 0, doors = 0;
  for (const f of p ? p.storeys : []) withFloor(f.s, () => {
    const { cols, rows, cells } = state.grid, v = ([x, y]) => (x >= 0 && y >= 0 && x < cols && y < rows ? cells[y * cols + x] : 0);
    for (const i of state.instances) if (i.placed) { const at = cellsOf(i); if (typeOf(i).placement === 'wall') doors += at.some(c => v(c) === 0) || (at.some(c => v(c) !== 2) && !lineOf(i, i)); else out += at.some(c => v(c) === 0); }
  });
  return (out ? ` ${out} thing${out > 1 ? 's' : ''} inside ${out > 1 ? 'are' : 'is'} now outside its walls.` : '') + (doors ? ` ${doors} door${doors > 1 ? 's or windows have' : ' or window has'} no wall to go in.` : '');
}
