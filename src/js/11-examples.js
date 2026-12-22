/* ---------- examples ---------- */
const rectCells = (w, h) => { const c = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) c.push([x, y]); return c; };
const frontCells = (w, h, d) => { const a = []; for (let k = 1; k <= d; k++) for (let x = 0; x < w; x++) a.push([x, h - 1 + k]); return a; };
const backCells = w => { const a = []; for (let x = 0; x < w; x++) a.push([x, -1]); return a; };
// Danger ring d cells deep round a w x h body, leaving the front (work zone side) open in line with the body
function dangerRing(w, h, d, sides = 'all') {
  const out = [];
  for (let y = -d; y < h + d; y++) for (let x = -d; x < w + d; x++) {
    if (x >= 0 && x < w && y >= 0 && y < h) continue;
    if (y >= h && (sides === 'noFront' || (x >= 0 && x < w))) continue;
    out.push([x, y]);
  }
  return out;
}
function exampleBuilder(s) {
  const T = (name, color, w, h, qty, zone, o = {}) => {
    const t = { id: uid(), name, color, qty, rotate: o.rotate !== false, cells: rectCells(w, h), access: zone ? frontCells(w, h, zone) : [], wall: o.wall ? backCells(w) : [],
      danger: o.danger || [], fill: !!o.fill, zoneId: o.zone || null, zoneStrict: !!o.must, rev: 0 };
    s.types.push(t); return t;
  };
  const inst = () => s.types.forEach(t => { for (let k = s.instances.filter(i => i.typeId === t.id).length; k < t.qty; k++) s.instances.push({ id: uid(), typeId: t.id, x: 0, y: 0, r: 0, placed: false, pinned: false }); });
  const pin = (t, x, y) => { const d = s.instances.find(i => i.typeId === t.id); Object.assign(d, { x, y, placed: true, pinned: true }); };
  return { T, inst, pin };
}
function exampleWorkshop() {
  const s = blankState();
  s.name = 'Example workshop bay';
  s.grid = makeRectArea(14, 8, 0.5, 3, true);
  const { cols } = s.grid, set = (x, y, v) => { s.grid.cells[y * cols + x] = v; }, zset = (x, y, z) => { s.grid.zones[y * cols + x] = z; };
  // Interior x 4..31, y 4..19; walls at x=3,32 / y=3,20
  set(17, 20, 1);                                                               // doorway in bottom wall
  for (let y = 17; y <= 19; y++) for (let x = 16; x <= 18; x++) set(x, y, 3);   // keep clear inside door
  for (let y = 9; y <= 11; y++) for (let x = 4; x <= 5; x++) set(x, y, 3);      // extinguisher access
  for (let y = 11; y <= 12; y++) for (let x = 20; x <= 21; x++) set(x, y, 2);   // pillar
  for (let y = 11; y <= 16; y++) for (let x = 16; x <= 17; x++) set(x, y, 4);   // green walkway from the door...
  for (let y = 9; y <= 10; y++) for (let x = 6; x <= 29; x++) set(x, y, 4);     // ...and along the front of storage
  s.zones = [
    { id: uid(), name: 'Storage', color: '#0ea5e9' },
    { id: uid(), name: 'Wash bay', color: '#22c55e' }
  ];
  for (let y = 4; y <= 8; y++) for (let x = 4; x <= 31; x++) zset(x, y, 1);     // storage strip along the back wall
  for (let y = 13; y <= 19; y++) for (let x = 4; x <= 11; x++) zset(x, y, 2);   // wash bay, bottom-left corner
  const { T, inst, pin } = exampleBuilder(s);
  const door = T('Door', '#6b7280', 1, 1, 1, 0, { rotate: false });
  door.access = [[0, -1]];
  const bench = T('Workbench', '#4f86c6', 4, 2, 3, 2);
  const rack = T('Parts rack', '#e07a5f', 6, 1, 2, 2, { wall: true, zone: s.zones[0].id });
  const cab = T('Tool cabinet', '#9b72cf', 2, 1, 1, 2, { wall: true });
  // Press: 1 m danger zone on the back and both sides, front (work zone) left open
  const press = T('Hydraulic press', '#3d9eaa', 2, 2, 1, 2, { danger: dangerRing(2, 2, 2, 'noFront') });
  const washer = T('Parts washer', '#f2a541', 3, 2, 1, 2, { zone: s.zones[1].id, must: true });
  const bin = T('Waste bin', '#8d7b68', 1, 1, 2, 0);
  const spill = T('Spill kit', '#dc2626', 1, 1, 1, 0);
  s.settings = { aisle: 1, diagonal: true, walkwayLevel: 1, goal: 'auto' };
  s.rules = [
    { id: uid(), a: spill.id, b: washer.id, kind: 'near', dist: 3 },
    { id: uid(), a: press.id, b: washer.id, kind: 'apart', dist: 3 }
  ];
  inst();
  pin(door, 17, 20);
  s.jobs = [
    { id: uid(), name: 'Component rebuild', color: JOB_COLOURS[0], freq: 6, loop: false, visible: true, steps: [door.id, rack.id, bench.id, cab.id, bench.id, washer.id, bench.id, door.id] },
    { id: uid(), name: 'Press job', color: JOB_COLOURS[1], freq: 4, loop: false, visible: true, steps: [rack.id, press.id, bench.id, bin.id] },
    { id: uid(), name: 'Wash & clean', color: JOB_COLOURS[2], freq: 8, loop: true, visible: true, steps: [bench.id, washer.id, bin.id] }
  ];
  const messy = [['Parts rack', 0, 5, 4], ['Parts rack', 1, 12, 4], ['Tool cabinet', 0, 20, 4], ['Workbench', 0, 26, 7], ['Workbench', 1, 26, 11], ['Workbench', 2, 26, 15],
    ['Hydraulic press', 0, 12, 12], ['Parts washer', 0, 5, 15], ['Waste bin', 0, 31, 19], ['Waste bin', 1, 13, 19], ['Spill kit', 0, 31, 4]];
  return { s, messy };
}
function exampleYard() {
  const s = blankState();
  s.name = 'Example forklift yard';
  s.grid = makeRectArea(30, 20, 0.5, 2, true);
  const { cols } = s.grid, set = (x, y, v) => { s.grid.cells[y * cols + x] = v; }, zset = (x, y, z) => { s.grid.zones[y * cols + x] = z; };
  // Interior x 3..62, y 3..42; fence line (walls) at x=2,63 / y=2,43
  for (let x = 7; x <= 8; x++) set(x, 43, 1);                                     // pedestrian gate
  for (let x = 44; x <= 51; x++) set(x, 43, 3);                                   // vehicle gate
  for (let y = 3; y <= 42; y++) for (let x = 44; x <= 51; x++) set(x, y, 3);      // forklift lane (keep clear)
  for (let y = 23; y <= 42; y++) for (let x = 7; x <= 8; x++) set(x, y, 4);       // walkway from the pedestrian gate
  for (let y = 21; y <= 22; y++) for (let x = 7; x <= 62; x++) set(x, y, 4);      // main walkway, crossing the lane
  for (let y = 5; y <= 20; y++) for (let x = 24; x <= 25; x++) set(x, y, 4);      // branch north into the racking area
  for (let y = 23; y <= 29; y++) for (let x = 34; x <= 35; x++) set(x, y, 4);     // branch south to the charging area
  s.zones = [
    { id: uid(), name: 'Racking and bins', color: '#0ea5e9' },
    { id: uid(), name: 'Gas and waste', color: '#a855f7' },
    { id: uid(), name: 'Charging', color: '#f97316' }
  ];
  for (let y = 3; y <= 14; y++) for (let x = 3; x <= 43; x++) zset(x, y, 1);
  for (let y = 3; y <= 42; y++) for (let x = 52; x <= 62; x++) zset(x, y, 2);
  for (let y = 30; y <= 42; y++) for (let x = 24; x <= 43; x++) zset(x, y, 3);
  const { T, inst, pin } = exampleBuilder(s);
  const gate = T('Pedestrian gate', '#6b7280', 2, 1, 1, 0, { rotate: false });
  gate.access = [[0, -1], [1, -1]];
  const z = s.zones;
  const rack = T('Pallet racking', '#e07a5f', 5, 2, 4, 2, { wall: true, zone: z[0].id, must: true });
  const bins = T('Bulk bins', '#81b29a', 3, 3, 3, 2, { zone: z[0].id, must: true });
  const gas = T('Gas cylinder cage', '#9b72cf', 4, 2, 1, 2, { wall: true, zone: z[1].id, must: true });
  const skip = T('Waste skip', '#8d7b68', 6, 4, 1, 0, { zone: z[1].id, must: true });
  // Charging bay: 2 m danger zone all round, approach in line with the work zone left open
  const charger = T('Forklift charging bay', '#f2a541', 6, 4, 1, 2, { danger: dangerRing(6, 4, 4), zone: z[2].id, must: true });
  s.settings = { aisle: 1, diagonal: true, walkwayLevel: 5, goal: 'auto' };
  s.rules = [];
  inst();
  pin(gate, 7, 43);
  s.jobs = [
    { id: uid(), name: 'Pick and stage', color: JOB_COLOURS[0], freq: 6, loop: false, visible: true, steps: [gate.id, rack.id, bins.id, gate.id] },
    { id: uid(), name: 'Gas cylinder change', color: JOB_COLOURS[1], freq: 2, loop: false, visible: true, steps: [gate.id, gas.id, gate.id] },
    { id: uid(), name: 'Waste and charger check', color: JOB_COLOURS[2], freq: 2, loop: false, visible: true, steps: [gate.id, skip.id, charger.id, gate.id] }
  ];
  const messy = [['Pallet racking', 0, 3, 3], ['Pallet racking', 1, 9, 3], ['Pallet racking', 2, 31, 3], ['Pallet racking', 3, 37, 3],
    ['Bulk bins', 0, 14, 9], ['Bulk bins', 1, 30, 9], ['Bulk bins', 2, 38, 9], ['Gas cylinder cage', 0, 56, 3],
    ['Waste skip', 0, 54, 36], ['Forklift charging bay', 0, 36, 33]];
  return { s, messy };
}
function exampleStorage() {
  const s = blankState();
  s.name = 'Example storage area';
  s.grid = makeRectArea(12, 8, 0.5, 2, true);
  const { cols } = s.grid, set = (x, y, v) => { s.grid.cells[y * cols + x] = v; }, zset = (x, y, z) => { s.grid.zones[y * cols + x] = z; };
  // Interior x 3..26, y 3..18; walls at x=2,27 / y=2,19
  set(14, 19, 1);                                                               // doorway
  for (let y = 16; y <= 18; y++) for (let x = 13; x <= 15; x++) set(x, y, 3);   // keep clear inside the door
  s.zones = [{ id: uid(), name: 'Bulk', color: '#0ea5e9' }, { id: uid(), name: 'Small parts', color: '#a855f7' }];
  for (let y = 3; y <= 18; y++) for (let x = 3; x <= 26; x++) zset(x, y, x <= 18 ? 1 : 2);
  const { T, inst, pin } = exampleBuilder(s);
  const door = T('Door', '#6b7280', 1, 1, 1, 0, { rotate: false });
  door.access = [[0, -1]];
  T('Pallet rack', '#e07a5f', 5, 2, 4, 2, { wall: true, fill: true });
  T('Shelving', '#4f86c6', 3, 1, 4, 2, { zone: s.zones[1].id });
  const spill = T('Spill kit', '#dc2626', 1, 1, 1, 0);
  s.settings = { aisle: 1, diagonal: true, walkwayLevel: 1, goal: 'auto' };
  s.rules = [{ id: uid(), a: spill.id, b: door.id, kind: 'near', dist: 3 }];
  inst();
  pin(door, 14, 19);
  s.jobs = [];
  const messy = [['Pallet rack', 0, 8, 3], ['Pallet rack', 1, 17, 3], ['Pallet rack', 2, 4, 17, 2], ['Pallet rack', 3, 20, 17, 2],
    ['Shelving', 0, 8, 9], ['Shelving', 1, 14, 10], ['Shelving', 2, 20, 8], ['Shelving', 3, 10, 13], ['Spill kit', 0, 24, 10]];
  return { s, messy };
}
const EXAMPLES = { workshop: exampleWorkshop, yard: exampleYard, storage: exampleStorage };
// Kept for older callers: the workshop example state without a layout
function exampleState() { return exampleWorkshop().s; }
async function loadExample(kind) {
  const build = EXAMPLES[kind] || exampleWorkshop;
  if (state.types.length && !await ask('Replace the current project with the example? Save it first (File › Save) if you want to keep it.', { title: 'Load example', okText: 'Replace' })) return;
  pushUndo();
  const { s, messy } = build();
  s.settings.uiMode = state.settings.uiMode;
  loadState(s, { fit: true });
  // Deliberately naive "current" layout so the optimiser has something to beat
  const put = (name, k, x, y, r = 0) => { const t = state.types.find(t => t.name === name); const it = state.instances.filter(i => i.typeId === t.id)[k]; Object.assign(it, { x, y, r, placed: true }); };
  messy.forEach(m => put(...m));
  validateLayout();
  state.instances.filter(i => !i.placed).forEach(i => autoPlace(i.id));
  saveSnapshot('Current state (before 5S)', true);
  refreshAll();
  toast('Example loaded: a deliberately messy layout, also kept under Saved layouts. Hit Optimise, apply an option, then Export / Print for a before-and-after sheet.');
  goStep(5);
}
