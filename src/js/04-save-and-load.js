/* ---------- save / load ---------- */
function rowsOf(arr, cols, rows, enc) {
  const out = [];
  for (let y = 0; y < rows; y++) { let s = ''; for (let x = 0; x < cols; x++) s += enc(arr[y * cols + x]); out.push(s); }
  return out;
}
// Objects someone chose to leave out of searches. Only while they are still put aside; nothing is saved if there are none
function leftOut() { return (state.settings.leftOut || []).filter(id => state.instances.some(i => i.id === id && !i.placed)); }
function leftOutSaved() { const ids = leftOut(); return ids.length ? { leftOut: ids } : {}; }
function serializeBase(forUndo) {
  const g = state.grid, bg = state.bg;
  return {
    app: APP_ID, version: FILE_VERSION, savedAt: new Date().toISOString(), name: state.name,
    grid: { cols: g.cols, rows: g.rows, cellSize: g.cellSize, legend: '0 outside, 1 floor, 2 wall/blocked, 3 keep clear, 4 green walkway', data: rowsOf(g.cells, g.cols, g.rows, v => v),
      zoneLegend: '0 no zone, 1-9/a-z = zone number in the zones list (base 36)', zoneData: rowsOf(g.zones, g.cols, g.rows, v => v.toString(36)) },
    zones: state.zones.map(z => ({ id: z.id, name: z.name, color: z.color, ...(z.box ? { box: { ...z.box } } : {}) })),
    types: state.types.map(t => ({ id: t.id, name: t.name, color: t.color, qty: t.qty, libraryKey: t.libraryKey || null, rotate: t.rotate !== false, cells: t.cells, access: t.access, wall: t.wall || [], danger: t.danger || [], fill: !!t.fill, zoneId: t.zoneId || null, zoneStrict: !!t.zoneStrict })),
    instances: state.instances.map(i => ({ id: i.id, typeId: i.typeId, x: i.x, y: i.y, r: i.r, placed: !!i.placed, pinned: !!i.pinned })),
    jobs: state.jobs.map(j => ({ id: j.id, name: j.name, color: j.color, freq: j.freq, loop: !!j.loop, visible: j.visible !== false, steps: j.steps.slice() })),
    rules: state.rules.map(r => ({ id: r.id, a: r.a, b: r.b, kind: r.kind, dist: r.dist, ...(r.keep ? { keep: true } : {}) })),
    snapshots: state.snapshots.map(x => ({ id: x.id, name: x.name, created: x.created, pos: x.pos })),
    settings: { aisle: state.settings.aisle, diagonal: !!state.settings.diagonal, walkwayLevel: state.settings.walkwayLevel | 0, goal: state.settings.goal || 'auto', uiMode: state.settings.uiMode === 'advanced' ? 'advanced' : 'simple', starterCreated: Number.isFinite(state.settings.starterCreated) ? state.settings.starterCreated : state.instances.length, ...leftOutSaved() },
    sitePlan: bg ? { x: bg.x, y: bg.y, w: bg.w, h: bg.h, mpp: bg.mpp, opacity: bg.opacity, show: bg.show !== false, src: forUndo ? null : bg.src } : null
  };
}
function serialize(...a) {
  const o = serializeBase(...a);
  o.version = 8;
  o.v8 = true;
  o.settings = {
    ...o.settings,
    ...(state.settings.view === 'traffic' ? { view: 'traffic' } : {}),
    ...(state.settings.gaps === false ? { gaps: false } : {}),
    ...(state.settings.rows === false ? { rows: false } : {}),
    ...(state.settings.safeSkip?.length ? { safeSkip: state.settings.safeSkip } : {}),
    strictDrops: !!state.settings.strictDrops,
    snap: state.settings.snap !== false,
    includeStaged: state.settings.includeStaged !== false,
    moveWeight: +state.settings.moveWeight || 0,
  };
  o.types.forEach(t => {
    const src = typeById(t.id);
    Object.assign(t, extraProps(src));
    if (realSize(src)) t.size = { w: src.size.w, d: src.size.d };
  });
  o.instances.forEach(i => {
    const src = instById(i.id);
    Object.assign(i, { label: src.label || '', note: src.note || '', group: src.group || null }, trueSaved(src));
  });
  o.jobs = state.jobs.map(j => ({ ...j, steps: j.steps.slice() }));
  o.snapshots = state.snapshots.map(({ came, kept, ...s }) => ({ ...s, v8meta: s.v8meta || null, ...(kept ? { kept } : {}) }));
  Object.assign(o.grid, linesSaved(), pathsSaved());
  Object.assign(o, guidesSaved(), wishesSaved(), marksSaved(), groundSaved());
  const traffic = trafficSaved();
  if (traffic) o.traffic = traffic;
  return o;
}

// A file may come from anyone. Colours and ids go into the page as they are, so they hold nothing that could be read as part of it.
// Everything people type is made safe where it is shown
const ID_KEYS = new Set(['id', 'typeId', 'zoneId', 'group', 'a', 'b', 'area', 'from', 'steps', 'leftOut']), MARKUP = /[<>"'&`]/g;
const colourOK = v => typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v);
function unclean(v, k) {
  if (k === 'data' || k === 'zoneData' || v === null || v === undefined) return false;
  if (k === 'color') return !colourOK(v);
  if (typeof v === 'string') return ID_KEYS.has(k) && v.search(MARKUP) >= 0;
  if (typeof v !== 'object') return false;
  if (Array.isArray(v)) return v.some(x => unclean(x, k));
  for (const q in v) if (q.search(MARKUP) >= 0 || unclean(v[q], q)) return true;
  return false;
}
function cleaned(v, k) {
  if (typeof v === 'string') return ID_KEYS.has(k) ? v.replace(MARKUP, '') : v;
  if (Array.isArray(v)) return v.map(x => cleaned(x, k));
  if (!v || typeof v !== 'object') return v;
  return Object.fromEntries(Object.entries(v).filter(([q, x]) => q !== 'color' || colourOK(x)).map(([q, x]) => [q.replace(MARKUP, ''), cleaned(x, q)]));
}
function deserializeBase(o) {
  if (!o || o.app !== APP_ID || !o.grid || !Array.isArray(o.grid.data)) throw new Error('That isn’t a Layout Planner project file.');
  const cols = +o.grid.cols, rows = +o.grid.rows;
  if (!(cols > 0 && rows > 0 && cols * rows <= 4e6) || o.grid.data.length !== rows) throw new Error('The floor in this file is damaged, so it can’t be opened.');
  const cells = new Uint8Array(cols * rows), zl = new Uint8Array(cols * rows);
  o.grid.data.forEach((s, y) => { for (let x = 0; x < cols; x++) { const v = +s[x]; cells[y * cols + x] = v >= 0 && v <= 4 ? v : 0; } });
  const zones = (Array.isArray(o.zones) ? o.zones : []).slice(0, MAX_ZONES).map((z, k) => ({ id: String(z.id || uid()), name: String(z.name || 'Zone ' + (k + 1)), color: z.color || ZONE_COLOURS[k % ZONE_COLOURS.length], ...readBox(z.box) }));
  if (Array.isArray(o.grid.zoneData) && o.grid.zoneData.length === rows)
    o.grid.zoneData.forEach((s, y) => { for (let x = 0; x < cols; x++) { const v = parseInt(s[x] || '0', 36); zl[y * cols + x] = v > 0 && v <= zones.length ? v : 0; } });
  const s = { name: o.name || 'Untitled work area', grid: { cols, rows, cellSize: +o.grid.cellSize || 0.5, cells, zones: zl }, zones, types: [], instances: [], jobs: [] };
  const zids = new Set(zones.map(z => z.id));
  s.types = (o.types || []).filter(t => Array.isArray(t.cells) && t.cells.length).map(t => ({
    id: String(t.id || uid()), name: String(t.name || 'Object'), color: t.color || '#4f86c6', qty: Math.max(0, t.qty | 0),
    libraryKey: t.libraryKey || null, rotate: t.rotate !== false, cells: t.cells, access: Array.isArray(t.access) ? t.access : [], wall: Array.isArray(t.wall) ? t.wall : [],
    danger: Array.isArray(t.danger) ? t.danger : [], fill: !!t.fill,
    zoneId: zids.has(t.zoneId) ? t.zoneId : null, zoneStrict: !!t.zoneStrict, rev: 0
  }));
  const tids = new Set(s.types.map(t => t.id));
  s.instances = (o.instances || []).filter(i => tids.has(i.typeId)).map(i => ({ id: String(i.id || uid()), typeId: i.typeId, x: i.x | 0, y: i.y | 0, r: i.r | 0, placed: !!i.placed, pinned: !!i.pinned }));
  s.jobs = (o.jobs || []).map((j, k) => ({ id: String(j.id || uid()), name: String(j.name || 'Job'), color: j.color || JOB_COLOURS[k % JOB_COLOURS.length], freq: +j.freq || 1, loop: !!j.loop, visible: j.visible !== false, steps: (j.steps || []).filter(x => tids.has(x)) }));
  s.rules = (o.rules || []).filter(r => tids.has(r.a) && tids.has(r.b)).map(r => ({ id: String(r.id || uid()), a: r.a, b: r.b, kind: r.kind === 'apart' ? 'apart' : 'near', dist: Math.max(0, +r.dist || 0), ...(r.keep ? { keep: true } : {}) }));
  s.snapshots = (o.snapshots || []).filter(x => x && x.pos).map(x => ({ id: String(x.id || uid()), name: String(x.name || 'Saved layout'), created: x.created || new Date().toISOString(), pos: x.pos }));
  // Files from before v3 walked 4-way with no walkway rule; keep them behaving the same
  s.settings = o.settings ? { aisle: Math.max(0, +o.settings.aisle || 0), diagonal: !!o.settings.diagonal } : { aisle: 0, diagonal: false };
  // v4 settings (older files have no walkways, so the level makes no difference to them)
  const st = o.settings || {};
  s.settings.walkwayLevel = st.walkwayLevel != null && +st.walkwayLevel >= 0 && +st.walkwayLevel <= 5 ? +st.walkwayLevel | 0 : 1;
  s.settings.goal = GOALS[st.goal] ? st.goal : 'auto';
  s.settings.starterCreated = Number.isFinite(+st.starterCreated) && +st.starterCreated >= 0 ? +st.starterCreated : s.instances.length;
  if (Array.isArray(st.leftOut) && st.leftOut.length) s.settings.leftOut = st.leftOut.map(String);
  s.settings.uiMode = st.uiMode === 'simple' ? 'simple' : 'advanced';   // pre-v5 files were built with everything visible
  const sp = o.sitePlan;
  s.bg = sp && +sp.w > 0 && +sp.h > 0 ? { src: /^data:image\//i.test(sp.src) ? sp.src : null, x: +sp.x || 0, y: +sp.y || 0, w: +sp.w, h: +sp.h, mpp: +sp.mpp || 0.01, opacity: Math.min(1, Math.max(0.05, +sp.opacity || 0.6)), show: sp.show !== false } : null;
  return s;
}
function deserialize(o) {
  // before anything else is looked at: what is in it may not be what this version expects
  if (o && o.app === APP_ID && newerThanThis(o)) throw Object.assign(new Error(NEWER_SAYS), { newer: true });
  if (unclean(o)) o = cleaned(o);
  // Preserve specific-instance steps while allowing the legacy parser to handle all older fields.
  const source = clone(o),
    refs = source.jobs?.map(j => j.steps.slice()) || [];
  if (source.jobs)
    source.jobs.forEach(
      j => (j.steps = j.steps.map(st => (specificId(st) ? source.instances?.find(i => i.id === specificId(st))?.typeId : st)).filter(Boolean)),
    );
  const s = deserializeBase(source);
  readPaths(s.grid, o.grid);
  readLines(s.grid, o.grid);
  if (s.grid.paths) layWalls(s.grid);
  const drawn = readMarks(o.marks);
  if (drawn.length) s.marks = drawn;
  const under = readGround(o.ground);
  if (under.length) s.ground = under;
  const set = readGuides(o.guides);
  if (set.length) s.guides = set;
  const traffic = cleanTraffic(o.traffic, s.grid.cols, s.grid.rows);
  if (traffic) s.traffic = traffic;
  const near = readWishes(o.wishes, s);
  if (near.length) s.wishes = near;
  if (o.places) s.places = readPlaces(o.places);
  if (o.openPlace) s.openPlace = o.openPlace;
  s.settings = {
    ...s.settings,
    ...(o.settings?.view === 'traffic' ? { view: 'traffic' } : {}),
    ...(o.settings?.gaps === false ? { gaps: false } : {}),
    ...(o.settings?.rows === false ? { rows: false } : {}),
    ...(Array.isArray(o.settings?.safeSkip) ? { safeSkip: o.settings.safeSkip.filter(k => typeof k === 'string').slice(0, 20) } : {}),
    strictDrops: !!o.settings?.strictDrops,
    snap: o.settings?.snap !== false,
    includeStaged: o.settings?.includeStaged !== false,
    moveWeight: Math.max(0, Math.min(10000, +o.settings?.moveWeight || 0)),
  };
  s.types.forEach(t => {
    const src = o.types?.find(x => x.id === t.id);
    if (src) Object.assign(t, extraProps(src));
    if (src && src.size) {
      t.size = { w: src.size.w, d: src.size.d };
      if (!realSize(t, s.grid.cellSize)) delete t.size;
    }
  });
  s.instances.forEach(i => {
    const src = o.instances?.find(x => x.id === i.id);
    if (src) Object.assign(i, { label: src.label || '', note: src.note || '', group: src.group || null });
    if (src && src.m) Object.assign(i, trueSaved({ ...i, m: src.m }, s.types.find(t => t.id === i.typeId), s.grid.cellSize));
  });
  s.jobs.forEach((j, k) => {
    const raw = o.jobs[k];
    if (raw.freq === 0) j.freq = 0;   // "never" stays never
    const often = cleanOften(raw.often, j.freq);
    if (often) j.often = often;
    const spread = cleanSpread(raw.spread, raw.steps || [], s.types);
    if (spread) j.spread = spread;
    j.steps = (refs[k] || j.steps).filter(st =>
      areaId(st, s.types) !== null ? s.zones.some(z => z.id === areaId(st, s.types))
        : specificId(st) ? s.instances.some(i => i.id === specificId(st)) : s.types.some(t => t.id === st),
    );
  });
  s.snapshots.forEach(sn => {
    const raw = o.snapshots?.find(x => x.id === sn.id);
    sn.v8meta = raw?.v8meta || null;
    const kept = readKept(raw?.kept, sn.pos);
    if (kept) sn.kept = kept;
  });
  return s;
}

function setBgImage() {
  const src = state.bg && state.bg.src;
  if (src === ui.bgSrc) return;
  ui.bgSrc = src;
  if (!src) { ui.bgImg = null; return; }
  const img = new Image();
  img.onload = () => { if (ui.bgSrc === src) { markBase(); render(); } };
  img.src = src;
  ui.bgImg = img;
}
function loadStateBase(s, opts = {}) {
  if (!opts.going) takeFloor(s, opts.same);
  if (!opts.same) ui.focus = null;   // the bay looked at was on the floor before
  state = s;
  rotCache.clear();   // each type's edit count (rev) starts again, so shapes kept from before could be the wrong ones
  if (state.bg && !state.bg.src) state.bg = null;
  setBgImage();
  ui.bgTool = null; ui.calPts = [];
  state.types.forEach(t => syncInstances(t, false));
  lastStarterMessage = '';
  ui.addNote = ui.flash = null;
  clearNone();
  ui.selected = null; ui.drag = null; ui.placing = null; ui.preview = null;
  // another project: the traffic tools belong to the one before. Undo stays where it is
  if (ui.mode === 'traffic' && !opts.keepResults) setMode('arrange');
  ui.traffic.drag = null;
  $('#previewBanner').classList.add('hidden');

  if (!opts.keepResults) ui.results = null;
  validateLayout();
  $('#projName').value = state.name;
  renderPlaceBar();
  if (opts.fit) fitZoom(); else sizeCanvas();
  renderResults();
  refreshAll();
}
function loadState(...a) {
  loadingState = true;
  selection.clear();
  const open = a[0].openPlace;
  delete a[0].openPlace;
  try {
    loadStateBase(...a);
  } finally {
    loadingState = false;
  }
  if (open) goFloor(open);   // the place it was left in
}

function exportJSON() {
  const blob = new Blob([JSON.stringify(serializeProject(), null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  const d = new Date(), stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  a.href = URL.createObjectURL(blob);
  a.download = (state.name || 'Layout').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') + '_' + stamp + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Saved ' + a.download);
}
