/* ---------- state helpers ---------- */
function blankState() {
  return { name: 'Untitled work area', grid: { cols: 10, rows: 10, cellSize: 0.5, cells: new Uint8Array(100), zones: new Uint8Array(100) }, zones: [], types: [], instances: [], jobs: [],
    rules: [], snapshots: [], settings: { aisle: 1, diagonal: true, walkwayLevel: 1, goal: 'auto', uiMode: 'simple' }, bg: null };
}
function makeRectArea(Lm, Wm, cs, margin, walls) {
  const w = Math.max(1, cellsDown(Lm, cs)), h = Math.max(1, cellsDown(Wm, cs));
  const b = walls ? 1 : 0;
  const cols = w + 2 * b + 2 * margin, rows = h + 2 * b + 2 * margin;
  const cells = new Uint8Array(cols * rows);
  for (let y = margin; y < margin + h + 2 * b; y++)
    for (let x = margin; x < margin + w + 2 * b; x++) {
      const edge = walls && (y === margin || x === margin || y === margin + h + 1 || x === margin + w + 1);
      cells[y * cols + x] = edge ? 2 : 1;
    }
  return { cols, rows, cellSize: cs, cells, zones: new Uint8Array(cols * rows) };
}
const typeById = id => state.types.find(t => t.id === id);
const instById = id => state.instances.find(i => i.id === id);
// Minimum walkway width in cells (rounded up so the rule is never looser than asked)
const walkK = () => { const a = +state.settings.aisle || 0; return a > 0 ? Math.max(1, Math.ceil(a / state.grid.cellSize - 1e-9)) : 1; };
const zoneIndex = id => { const i = state.zones.findIndex(z => z.id === id); return i < 0 ? 0 : i + 1; };
const rotCache = new Map();
function edgesOf(cells) {
  const set = new Set(cells.map(([x, y]) => x + ',' + y)), out = [];
  for (const [x, y] of cells) {
    if (!set.has(x + ',' + (y - 1))) out.push([x, y, x + 1, y]);
    if (!set.has(x + ',' + (y + 1))) out.push([x, y + 1, x + 1, y + 1]);
    if (!set.has((x - 1) + ',' + y)) out.push([x, y, x, y + 1]);
    if (!set.has((x + 1) + ',' + y)) out.push([x + 1, y, x + 1, y + 1]);
  }
  return out;
}
function getRots(t) {
  const c = t.clear;   // metres, so the cells depend on the cell size too
  const key = t.id + ':' + (t.rev || 0) + ':' + (t.rotate !== false) + (c ? ':' + [state.grid.cellSize, c.front, c.back, c.left, c.right] : '');
  let r = rotCache.get(key);
  if (!r) {
    r = core.buildRots(t.cells, t.access, t.rotate !== false, t.wall || [], t.danger || [], roomCells(t.cells, c, state.grid.cellSize));
    r.forEach((ro, n) => {
      ro.turn = n;
      ro.set = new Set(ro.cells.map(([x, y]) => x + ',' + y));
      // Outlines of the danger zone (drawn dashed red) and of the space to keep clear
      ro.dangerEdges = edgesOf(ro.danger);
      ro.roomEdges = edgesOf(ro.room);
      // Edges between the body and its wall side (drawn as a thick dark line)
      ro.wallEdges = [];
      for (const [wx, wy] of ro.wall) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const bx = wx + dx, by = wy + dy;
        if (!ro.set.has(bx + ',' + by)) continue;
        if (dx === 1) ro.wallEdges.push([bx, by, bx, by + 1]);
        else if (dx === -1) ro.wallEdges.push([bx + 1, by, bx + 1, by + 1]);
        else if (dy === 1) ro.wallEdges.push([bx, by, bx + 1, by]);
        else ro.wallEdges.push([bx, by + 1, bx + 1, by + 1]);
      }
    });
    rotCache.set(key, r);
  }
  return r;
}
function syncInstances(t, placeNew = true) {
  const existingIds = new Set(state.instances.map(i => i.id));
  if (placeNew && !Number.isFinite(state.settings.starterCreated)) state.settings.starterCreated = state.instances.length;
  const mine = state.instances.filter(i => i.typeId === t.id);
  for (let k = mine.length; k < t.qty; k++) state.instances.push({ id: uid(), typeId: t.id, x: 0, y: 0, r: 0, placed: false, pinned: false });
  if (mine.length > t.qty) {
    const order = mine.slice().sort((a, b) => (a.placed - b.placed) || (a.pinned - b.pinned));
    const drop = new Set(order.slice(0, mine.length - t.qty).map(i => i.id));
    state.instances = state.instances.filter(i => !drop.has(i.id));
    state.jobs.forEach(j => (j.steps = j.steps.filter(s => !drop.has(specificId(s)))));
  }
  if (placeNew) starterPlace(state.instances.filter(i => !existingIds.has(i.id)));
}
function starterPlace(items) {
  if (!items.length) return;
  const placed = [],
    waiting = [];
  for (const it of items) {
    it.pinned = !!typeOf(it).defaultFixed;
    (!byHand(it) && smartPlace(it.id) ? placed : waiting).push(it);
  }
  lastStarterMessage = showAdded(placed, waiting);
  starterFor = waitingKey();
}

const waitingKey = () => state.instances.filter(i => !i.placed).map(i => i.id).join();
function renderStarterNote() {
  if (!state || !$('#starterNote')) return;
  // the message is about what was waiting then: once that changes it is out of date
  if (starterFor !== waitingKey()) lastStarterMessage = '';
  const n = state.instances.filter(i => !i.placed).length;
  $('#starterNote').textContent =
    (lastStarterMessage ? lastStarterMessage + ' ' : '') +
    'New objects go on the floor if there is room; otherwise they wait in Put aside. You place doors and windows yourself.';
  $('#placeWaiting').classList.toggle('hidden', !n);
  renderPlaceNote();
}

// Walkway rule actually in force (no walkway cells means level 0)
const hasWalkCells = () => state.grid.cells.includes(4) || walkPaths().length > 0;
const walkLevel = () => hasWalkCells() ? Math.max(0, Math.min(5, state.settings.walkwayLevel | 0)) : 0;
// Instances to use for a position map: the real ones, plus any temporary "fit as many" units in an optimiser result
function instList(posMap) {
  const tmp = posMap && ui.results && ui.results.temp && ui.results.temp.length ? ui.results.temp.filter(t => posMap[t.id]) : [];
  return tmp.length ? state.instances.concat(tmp) : state.instances;
}
// Build the plain problem object shared with the optimiser core
function buildPBase(posMap) {
  const tIdx = new Map();
  state.types.forEach((t, i) => tIdx.set(t.id, i));
  const types = state.types.map(t => {
    const z = zoneIndex(t.zoneId);
    return { name: t.name, zone: z, zoneMust: !!(z && t.zoneStrict),
      rots: getRots(t).map(r => ({ cells: r.cells, access: r.access, w: r.w, h: r.h, explicit: r.explicit, stand: r.stand, wall: r.wall, danger: r.danger, dbox: r.dbox, room: r.room })) };
  });
  const ids = [], instances = [], stood = {}, standsAt = {};
  for (const it of instList(posMap)) {
    const t = tIdx.get(it.typeId);
    if (t === undefined) continue;
    const p = posMap ? posMap[it.id] : it;
    ids.push(it.id);
    const ty = types[t], placed = posMap ? !!p : !!it.placed, tilt = placed ? tiltOf(it, p) : 0;
    let r = p ? Math.min(p.r, (ty.turns || ty.rots.length) - 1) : 0;
    // one at an angle has a turn of its own that only it can have, and stays where it is
    if (tilt) { ty.turns = ty.turns || ty.rots.length; ty.rots = ty.rots.concat([turnFor(shapeOf(it, p))]); r = ty.rots.length - 1; }
    if (placed) standsAt[it.id] = { it, at: p };
    if (placed && p.m) stood[it.id] = { x: p.x, y: p.y, r: p.r, turn: r, m: p.m };
    instances.push({ t, x: p ? p.x : 0, y: p ? p.y : 0, r, placed, pinned: !!it.pinned || !!tilt });
  }
  const jobs = state.jobs.map(j => ({ freq: Math.max(0, +j.freq || 0), loop: !!j.loop, steps: j.steps.map(s => tIdx.get(s)).filter(v => v !== undefined) }));
  const rules = (state.rules || []).filter(r => tIdx.has(r.a) && tIdx.has(r.b) && +r.dist >= 0)
    .map(r => ({ a: tIdx.get(r.a), b: tIdx.get(r.b), kind: r.kind === 'apart' ? 'apart' : 'near', d: +r.dist / state.grid.cellSize }));
  const g = state.grid;
  return { cols: g.cols, rows: g.rows, cells: solidCells(), zones: g.zones, types, instances, jobs, rules, ids, stood, standsAt, zoneCount: state.zones.length,
    walk: { k: walkK(), diag: !!state.settings.diagonal, level: walkLevel() } };
}
function buildP(posMap) {
  const saved = state.jobs;
  state.jobs = saved.map(j => ({ ...j, steps: j.steps.map(st => (specificId(st) ? instById(specificId(st))?.typeId : st)).filter(Boolean) }));
  let P;
  try {
    P = buildPBase(posMap);
  } finally {
    state.jobs = saved;
  }
  P.baseCells = solidCells().slice();
  P.cells = P.cells.slice();
  for (const k of reachedSquares()) if (P.cells[k] === 1) P.cells[k] = 3;   // nothing may stand there, as on keep-clear floor. Walking is fine
  const past = roomBeyond(posMap);
  if (past.length) P.beyond = past.map(String);   // space to keep clear that goes out through a doorway onto real floor
  P.openOwner = new Int32Array(P.cells.length).fill(-1);
  P.aliases = {};
  state.types.forEach((t, k) => {
    P.types[k].inWall = t.placement === 'wall';
    P.types[k].passage = !!t.passage;
    P.types[k].opens = isDoor(t);   // an exclusion zone gets through any door, walked through or not
  });
  for (let i = 0; i < P.instances.length; i++) {
    const it = P.instances[i],
      t = state.types[it.t];
    if (t.placement === 'wall' && it.placed) {
      const ro = P.types[it.t].rots[it.r];
      for (const [dx, dy] of ro.cells) {
        const x = it.x + dx,
          y = it.y + dy;
        if (x >= 0 && y >= 0 && x < P.cols && y < P.rows) {
          const k = y * P.cols + x;
          P.cells[k] = 1;
          P.openOwner[k] = i;
        }
      }
    }
  }
  // a stop at a work area: a type number of its own that no object has (see CORE's areas)
  P.areas = [];
  const areaType = id => {
    const z = zoneIndex(id);
    if (!z) return -1;
    let a = P.areas.find(a => a.z === z);
    if (!a) {
      P.areas.push(a = { t: P.types.length, z });
      P.types.push({ name: state.zones[z - 1].name, zone: 0, zoneMust: false, rots: [] });
    }
    return a.t;
  };
  P.jobs = saved.map(j => ({
    freq: Math.max(0, +j.freq || 0),
    loop: !!j.loop,
    steps: j.steps
      .map(st => {
        if (areaId(st) !== null) return areaType(areaId(st));
        const iid = specificId(st);
        if (!iid) return state.types.findIndex(t => t.id === st);
        const i = P.ids.indexOf(iid);
        if (i < 0) return -1;
        const idx = P.types.length;
        P.types.push({ ...P.types[P.instances[i].t], name: nameOf(instById(iid)) });
        P.aliases[idx] = [i];
        return idx;
      })
      .filter(i => i >= 0),
  }));
  return spreadJobs(P, false);
}

// Unplace anything no longer valid. Returns number unplaced.
function validateLayout() { return 0; }
// Draft checking is non-destructive. auditV8() reports all conflicts.
function placeReason(id, x, y, r) {
  const it = instById(id);
  if (!it) return 'bounds';
  const old = whereIs(it);
  putAt(it, x, y, r).placed = true;
  let P;
  try {
    P = buildP();
  } finally {
    putBack(it, old);
  }
  const i = P.ids.indexOf(id);
  r = P.instances[i].r;
  P.instances[i].placed = false;
  const ctx = core.makeCtx(P),
    why = ctx.fitsReason(i, x, y, r);
  if (why) return why;
  ctx.X[i] = x;
  ctx.Y[i] = y;
  ctx.R[i] = r;
  ctx.PL[i] = 1;
  ctx.stamp(i, i);
  return ctx.accessReason();
}

const canPlace = (id, x, y, r) => placeReason(id, x, y, r) === '';
const whyText = w => WHY[w] || 'that spot isn’t allowed';
// Which of the possible reasons it really is, in the check list's words
function whyHere(id, x, y, r) {
  const it = instById(id), old = whereIs(it);
  let found;
  putAt(it, x, y, r).placed = true;
  try { found = errorsOf(checkLayout()).find(i => i.ids.includes(id)); } finally { putBack(it, old); }
  return found ? found.text : whyText(placeReason(id, x, y, r));
}
function autoPlace(id) {
  const P = buildP(), i = P.ids.indexOf(id);
  P.instances[i].placed = false;
  const ctx = core.makeCtx(P), it = instById(id), nr = P.types[P.instances[i].t].turns || P.types[P.instances[i].t].rots.length;
  for (let r = 0; r < nr; r++)
    for (let y = 0; y < ctx.rows; y++)
      for (let x = 0; x < ctx.cols; x++) {
        if (!ctx.fits(i, x, y, r)) continue;
        ctx.X[i] = x; ctx.Y[i] = y; ctx.R[i] = r; ctx.PL[i] = 1; ctx.stamp(i, i);
        if (ctx.allAccessOK()) { putAt(it, x, y, r).placed = true; return true; }
        ctx.stamp(i, -1); ctx.PL[i] = 0;
      }
  return false;
}
