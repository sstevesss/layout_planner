/* ---------- saved layouts ---------- */
// A saved layout is {id, name, created, pos, v8meta, kept}. pos and v8meta are what earlier versions know.
// kept holds everything else needed to draw and measure it as it was (not the site plan picture). Layouts
// saved by earlier versions have none, and are positions only.
function currentMap() { const m = {}; state.instances.forEach(i => { if (i.placed) m[i.id] = { x: i.x, y: i.y, r: i.r, ...trueSaved(i) }; }); return m; }
function snapMap(sn) { const m = {}; for (const it of state.instances) { const p = sn.pos[it.id]; if (p) m[it.id] = p; } return m; }
const mapKey = m => Object.keys(m).sort().map(k => k + ':' + m[k].x + ',' + m[k].y + ',' + m[k].r + (m[k].m ? `@${m[k].m.x},${m[k].m.y},${m[k].m.a || 0}` : '')).join('|');

/* ---------- packing, to keep it small ---------- */
// floor rows: a run of five or more of one square becomes ~, the square, how many (base 36) and a full stop
const rle = s => s.replace(/([0-9a-z])\1{4,}/g, (run, c) => `~${c}${run.length.toString(36)}.`);
function unrle(s, length) {
  let total = 0;
  const out = String(s).replace(/~([0-9a-z])([0-9a-z]+)\./g, (all, c, n) => {
    total += parseInt(n, 36);
    if (total > length) throw new Error('damaged');
    return c.repeat(parseInt(n, 36));
  });
  if (out.length !== length) throw new Error('damaged');
  return out;
}
// lists of squares, in order: [x, y] is one, [x, y, n] is n going across, [x, y, -n] is n going down
function packCells(list) {
  const out = [];
  for (let i = 0; i < list.length;) {
    const [x, y] = list[i], down = list[i + 1] && list[i + 1][0] === x && list[i + 1][1] === y + 1;
    let n = 1;
    while (list[i + n] && list[i + n][0] === x + (down ? 0 : n) && list[i + n][1] === y + (down ? n : 0)) n++;
    out.push(n === 1 ? [x, y] : [x, y, down ? -n : n]);
    i += n;
  }
  return out;
}
function unpackCells(runs) {
  const out = [];
  for (const [x, y, n = 1] of runs) {
    if (![x, y, n].every(v => Number.isInteger(v) && Math.abs(v) <= 100000) || !n || out.length + Math.abs(n) > 100000) throw new Error('damaged');
    for (let k = 0; k < Math.abs(n); k++) out.push(n < 0 ? [x, y + k] : [x + k, y]);
  }
  return out;
}
const SHAPES = ['cells', 'access', 'wall', 'danger'];
// the open project, as a layout keeps it
function packNow() {
  const o = serialize(true), g = o.grid;
  return {
    g: [g.cols, g.rows, g.cellSize], f: rle(g.data.join('')), z: rle(g.zoneData.join('')), ...(g.lines ? { lines: g.lines, under: g.under } : {}), ...(g.paths ? { paths: g.paths, pathUnder: g.pathUnder } : {}), zones: o.zones,
    types: o.types.map(t => { const c = { ...t }; SHAPES.forEach(k => (c[k] = packCells(t[k] || []))); return c; }),
    // where they stood is in pos
    instances: o.instances.map(i => ({ id: i.id, typeId: i.typeId, ...(i.pinned ? { pinned: true } : {}), ...(i.label ? { label: i.label } : {}), ...(i.note ? { note: i.note } : {}), ...(i.group ? { group: i.group } : {}) })),
    jobs: o.jobs.map(({ visible, ...j }) => (visible === false ? { ...j, visible } : j)),
    rules: o.rules,
    settings: { aisle: o.settings.aisle, diagonal: o.settings.diagonal, walkwayLevel: o.settings.walkwayLevel, goal: o.settings.goal },
    ...(o.traffic ? { traffic: o.traffic } : {}), ...(o.wishes ? { wishes: o.wishes } : {})
  };
}
// a layout's kept part as a project, read by the reader every project goes through. Throws if it is damaged
function openKept(kept, pos) {
  const [cols, rows, cellSize] = kept.g;
  if (![cols, rows].every(v => Number.isInteger(v) && v > 0 && v <= 1000) || !(cellSize > 0)) throw new Error('damaged');
  const cut = s => { const all = unrle(s, cols * rows); return Array.from({ length: rows }, (_, y) => all.slice(y * cols, (y + 1) * cols)); };
  const instances = kept.instances.map(i => {
    const p = pos[i.id];
    if (p && ![p.x, p.y, p.r].every(v => Number.isInteger(v) && v >= (v === p.r ? 0 : -1000))) throw new Error('damaged');
    return { ...i, x: p ? p.x : 0, y: p ? p.y : 0, r: p ? p.r : 0, placed: !!p, pinned: !!i.pinned, ...(p && p.m ? { m: p.m } : {}) };
  });
  return deserialize({
    app: APP_ID, version: 8, name: '', grid: { cols, rows, cellSize, data: cut(kept.f), zoneData: cut(kept.z), ...(kept.lines ? { lines: kept.lines, under: kept.under } : {}), ...(kept.paths ? { paths: kept.paths, pathUnder: kept.pathUnder } : {}) }, zones: kept.zones,
    types: kept.types.map(t => { const c = { ...t }; SHAPES.forEach(k => (c[k] = unpackCells(t[k]))); return c; }),
    instances, jobs: kept.jobs, rules: kept.rules, settings: kept.settings, traffic: kept.traffic, wishes: kept.wishes
  });
}
// kept from a file or from storage, checked. Null if it can't be used: the layout is then positions only
function readKept(kept, pos) {
  if (!kept) return null;
  try { openKept(kept, pos); return kept; } catch (e) { return null; }
}

/* ---------- looking at things as they were ---------- */
const opened = new WeakMap();   // kept -> the state it opens as, and its figures
let keptNo = 0, inside = false;
function openedFor(sn) {
  let o = opened.get(sn.kept);
  if (!o) {
    const s = openKept(sn.kept, sn.pos);
    // shapes are remembered by a type's id and rev: these must not be taken for the current ones
    ++keptNo;
    s.types.forEach((t, k) => (t.rev = `kept${keptNo}.${k}`));
    o = { state: s, noJobs: !s.jobs.length };
    opened.set(sn.kept, o);
  }
  // kept before there were any jobs: measured with the ones there are now, wherever it has the same objects
  if (o.noJobs && !inside) {
    const has = new Set(o.state.types.map(t => t.id).concat(o.state.instances.map(i => i.id)));
    const lent = state.jobs.filter(j => j.steps.every(x => has.has(specificId(x) || x))), key = JSON.stringify(lent);
    if (o.lent !== key) { o.lent = key; o.state.jobs = JSON.parse(key); o.figures = null; }
  }
  return o;
}
// runs fn with the layout in place of the project. Nothing in fn may change or save anything
function inLayout(sn, fn) {
  if (!sn || !sn.kept) return fn();
  const s = openedFor(sn).state, live = state, was = inside;
  s.name = live.name;
  s.snapshots = live === s ? s.snapshots : live.snapshots;
  // a layout with no traffic plan of its own shows the present one, which restoring it would keep
  if (!sn.kept.traffic) s.traffic = scaledTraffic(live.traffic, live.grid.cellSize / s.grid.cellSize);
  if (!sn.kept.wishes && live !== s) s.wishes = wishesFor(s);
  state = s;
  inside = true;
  try { return fn(); } finally { state = live; inside = was; }
}
// the saved layout on screen, if it is one that keeps everything
function looking() {
  const sn = ui.preview && ui.preview.kind === 'snap' && !inside && state.snapshots.find(x => x.id === ui.preview.id);
  return sn && sn.kept ? sn : null;
}
const snapFor = key => state.snapshots.find(x => 'snap:' + x.id === key);
// runs fn(positions) with whatever a sheet's key stands for in place
function atKey(key, fn) {
  const sn = key.startsWith('snap:') && snapFor(key);
  return sn ? inLayout(sn, () => fn(snapMap(sn))) : fn(mapFor(key));
}
const posIn = sn => inLayout(sn, () => snapMap(sn));

// Two states of a project with the same key differ only in where things stand
function contentParts(p) {
  const byId = list => [...list].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return {
    floor: [{ one: p.g }, { one: p.f }, { one: p.z }, { one: p.zones }, { one: [p.settings.aisle, p.settings.diagonal, p.settings.walkwayLevel] }, ...(p.paths ? [{ one: p.paths }] : [])],
    types: byId(p.types).map(({ qty, ...t }) => t),
    instances: byId(p.instances).map(({ pinned, ...i }) => i),
    jobs: byId(p.jobs).map(j => ({ id: j.id, name: j.name, steps: j.steps, freq: j.freq, loop: !!j.loop, ...(j.spread ? { spread: j.spread } : {}) })),
    rules: byId(p.rules)
  };
}
const keyFor = p => JSON.stringify(contentParts(p));
const nowKey = () => keyFor(packNow());
function contentKey(sn) {
  const o = openedFor(sn);
  return o.key || (o.key = inLayout(sn, nowKey));
}
// A layout saved without a traffic plan (or before there were any) says nothing about it
const sameTraffic = sn => !sn.kept?.traffic || trafficKey(cleanTraffic(sn.kept.traffic, sn.kept.g[0], sn.kept.g[1])) === trafficKey(trafficSaved());
const sameAsNow = (sn, now) => mapKey(posIn(sn)) === mapKey(currentMap()) && (!sn.kept || (contentKey(sn) === (now || nowKey()) && sameTraffic(sn) && sameWishes(sn)));
// Would putting the layout back take away something that is here now? (Things only deleted since would just return.)
function restoreDrops(sn) {
  const was = contentParts(inLayout(sn, packNow)), is = contentParts(packNow());
  if (JSON.stringify(was.floor) !== JSON.stringify(is.floor)) return true;
  if (hasTraffic() && !sameTraffic(sn) || wishes().length && !sameWishes(sn)) return true;
  return ['types', 'instances', 'jobs', 'rules'].some(k => {
    const old = new Map(was[k].map(x => [x.id, JSON.stringify(x)]));
    return is[k].some(x => old.get(x.id) !== JSON.stringify(x));
  });
}
const jobsKey = () => JSON.stringify(usableJobs().map(j => JSON.stringify([j.steps, +j.freq || 0, !!j.loop])).sort());
const JOBS_DIFFER = 'The jobs differ, so the walking totals aren’t like for like.';

/* ---------- what changed ---------- */
const polySize = P => Math.abs(P.reduce((s, [x, y], i) => { const [a, b] = P[(i + 1) % P.length]; return s + x * b - a * y; }, 0)) / 2;
// the part of P that lies in Q. Neither bends inwards
function polyShared(P, Q) {
  const way = Math.sign(Q.reduce((s, [x, y], i) => { const [a, b] = Q[(i + 1) % Q.length]; return s + x * b - a * y; }, 0));
  let out = P;
  for (let i = 0; i < Q.length && out.length; i++) {
    const [ax, ay] = Q[i], [bx, by] = Q[(i + 1) % Q.length], side = ([x, y]) => ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) * way, from = out;
    out = [];
    from.forEach((p, k) => {
      const q = from[(k + 1) % from.length], d = side(p), e = side(q);
      if (d >= 0) out.push(p);
      if (d > 0 && e < 0 || d < 0 && e > 0) { const t = d / (d - e); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    });
  }
  return out.length > 2 ? out : [];
}
// what several take up together, counting where they lie over each other once
const polysCover = ([P, ...rest]) => (!P ? 0 : polySize(P) + polysCover(rest) - polysCover(rest.map(q => polyShared(q, P)).filter(q => q.length)));
// Square metres of each kind of floor. A wall or fence line counts for its own outline, not for every square it touches
function floorKinds() {
  const g = state.grid, sq = g.cellSize * g.cellSize, sum = {}, add = (v, n) => { sum[v] = (sum[v] || 0) + n * sq; }, on = new Map();
  g.cells.forEach((v, k) => add(floorUnder(k), 1));
  for (const l of wallLines()) {
    const P = lineOutline(l);
    for (const k of outlineSquares(P, g)) {
      if (floorUnder(k) === 2) continue;   // painted wall already
      const x = k % g.cols, y = (k - x) / g.cols, part = polyInBox(P, x, y, x + 1, y + 1);
      if (part.length) { if (!on.has(k)) on.set(k, []); on.get(k).push(part); }
    }
  }
  for (const [k, parts] of on) { const n = polysCover(parts); add(floorUnder(k), -n); add(2, n); }
  return sum;
}
// a plain description of the project in place, for the positions given
function describe(map) {
  const g = state.grid, cs = g.cellSize, box = roomBox() || { x0: 0, y0: 0, x1: g.cols - 1, y1: g.rows - 1 };
  const objs = new Map(instList(map).filter(i => typeById(i.typeId)).map(it => {
    const t = typeOf(it), p = map[it.id], rots = getRots(t), ro = rots[Math.min(p ? p.r : 0, rots.length - 1)], s = realSize(t);
    const span = k => Math.max(...t.cells.map(c => c[k])) - Math.min(...t.cells.map(c => c[k])) + 1;
    return [it.id, {
      name: kindOf(it), on: !!p, r: p ? p.r : 0, x: p && p.x, y: p && p.y, w: ro.w, h: ro.h,
      size: s ? sizeText(s.w, s.d) : sizeText(span(0) * cs, span(1) * cs),
      shape: JSON.stringify(t.cells.map(([x, y]) => `${fmtSize(x * cs)},${fmtSize(y * cs)}`).sort()), squares: t.cells.length * cs * cs
    }];
  }));
  return {
    cs, cols: g.cols, rows: g.rows, cells: g.cells, kinds: floorKinds(), zoneCells: g.zones, box, zones: state.zones, objs,
    jobs: new Map(state.jobs.map(j => [j.id, { name: j.name, steps: JSON.stringify([j.steps, !!j.loop]), freq: +j.freq || 0 }])),
    rules: JSON.stringify(state.rules.map(r => [r.a, r.b, r.kind, r.dist])),
    walk: JSON.stringify([+state.settings.aisle || 0, !!state.settings.diagonal, state.settings.walkwayLevel | 0]),
    traffic: trafficSaved() || {}, wishes: JSON.stringify(wishes().map(w => [w.a, w.b, w.want, w.why])), paths: JSON.stringify(walkPaths().map(p => [p.pts, p.w, p.sharp || []]))
  };
}
// Lines saying what is different in B. Most important first; long lists are cut off and say how many more
function differences(A, B) {
  const lines = [], shown = 4, m = v => fmtSize(Math.round(v * 100) / 100);
  const sameGrid = A.cols === B.cols && A.rows === B.rows && A.cs === B.cs;
  // on a floor of another size, places are measured from the corner of the room
  const off = d => (sameGrid ? { x: 0, y: 0 } : { x: d.box.x0 * d.cs, y: d.box.y0 * d.cs });
  const oa = off(A), ob = off(B);
  const areas = (d, o, test) => {
    const set = new Set();
    let n = 0;
    for (let i = 0; i < d.cells.length; i++) if (test(i, d)) { n++; set.add(`${m((i % d.cols) * d.cs - o.x)},${m(Math.floor(i / d.cols) * d.cs - o.y)}`); }
    return { area: n * d.cs * d.cs, set };
  };
  const moved = (a, b) => A.cs === B.cs && (a.set.size !== b.set.size || [...a.set].some(k => !b.set.has(k)));
  const size = d => [(d.box.x1 - d.box.x0 + 1) * d.cs, (d.box.y1 - d.box.y0 + 1) * d.cs];
  const [wa, da] = size(A), [wb, db] = size(B);
  if (differs(wa, wb) || differs(da, db)) lines.push(`Room: ${sizeText(wa, da)} → ${sizeText(wb, db)}`);
  if (A.cs !== B.cs) lines.push(`Grid squares: ${m(A.cs)} m → ${m(B.cs)} m`);
  let floor = false;
  for (const [name, is] of [['Green walkway', v => v === 4], ['Keep clear', v => v === 3], ['Walls and blocked', v => v === 2], ['Floor inside the room', v => FLOORISH(v)]]) {
    const a = areas(A, oa, (i, d) => is(d.cells[i])), b = areas(B, ob, (i, d) => is(d.cells[i]));
    for (const [d, r] of [[A, a], [B, b]]) r.area = Object.entries(d.kinds).reduce((s, [v, n]) => s + (is(+v) ? n : 0), 0);
    if (m(a.area) !== m(b.area)) lines.push(`${name}: ${m(a.area)} → ${m(b.area)} m²`);
    else if (moved(a, b) && (name !== 'Floor inside the room' || !floor)) lines.push(`${name}: moved, still ${m(a.area)} m²`);
    else continue;
    floor = true;
  }
  if (sameGrid && A.paths !== B.paths && !lines.some(l => l.startsWith('Green walkway'))) lines.push('Green walkway: its line or width changed');
  const zoneOf = (d, o, z) => areas(d, o, i => d.zoneCells[i] === d.zones.indexOf(z) + 1);
  for (const z of B.zones) {
    const was = A.zones.find(x => x.id === z.id), b = zoneOf(B, ob, z);
    if (!was) { lines.push(`Bay added: ${z.name} (${m(b.area)} m²)`); continue; }
    const a = zoneOf(A, oa, was);
    if (was.name !== z.name) lines.push(`Bay ${was.name} is now ${z.name}`);
    if (differs(a.area, b.area)) lines.push(`Bay ${z.name}: ${m(a.area)} → ${m(b.area)} m²`);
    else if (moved(a, b)) lines.push(`Bay ${z.name}: moved`);
  }
  for (const z of A.zones) if (!B.zones.some(x => x.id === z.id)) lines.push(`Bay taken away: ${z.name}`);

  const added = [], gone = [], resized = [], renamed = [], shifted = [], turned = [];
  let far = 0;   // how far the last one moved: said when it is the only one
  for (const id of new Set([...B.objs.keys(), ...A.objs.keys()])) {
    const a = A.objs.get(id), b = B.objs.get(id);
    if (b && b.on && !(a && a.on)) added.push(b.name);
    else if (a && a.on && !(b && b.on)) gone.push(a.name);
    else if (a && a.on) {
      const reshaped = a.size !== b.size || (A.cs === B.cs ? a.shape !== b.shape : false);
      if (reshaped) resized.push(a.size !== b.size ? `${b.name} (${a.size} → ${b.size})` : b.name);
      if (a.name !== b.name) renamed.push(`${a.name} is now ${b.name}`);
      const turn = a.r !== b.r;
      if (turn && !reshaped) turned.push(b.name);
      // turning or resizing may shift the corner by up to half a square without it being moved
      const dx = (b.x + b.w / 2) * B.cs - ob.x - ((a.x + a.w / 2) * A.cs - oa.x), dy = (b.y + b.h / 2) * B.cs - ob.y - ((a.y + a.h / 2) * A.cs - oa.y);
      const still = a.x * A.cs - oa.x === b.x * B.cs - ob.x && a.y * A.cs - oa.y === b.y * B.cs - ob.y;
      const room = turn || reshaped || A.cs !== B.cs ? Math.max(A.cs, B.cs) / 2 : 1e-6;
      if (!still && (Math.abs(dx) > room + 1e-6 || Math.abs(dy) > room + 1e-6)) { shifted.push(b.name); far = Math.hypot(dx, dy); }
    }
  }
  // "2 × Bin, Press and 6 more moved"
  const list = (head, names, more, together = true) => {
    if (!names.length) return;
    const count = new Map();
    names.forEach(n => count.set(n, (count.get(n) || 0) + 1));
    const groups = together ? [...count] : names.map(n => [n, 1]);
    const first = groups.slice(0, shown), rest = names.length - first.reduce((s, g) => s + g[1], 0);
    lines.push(`${head}: ${first.map(([n, c]) => (c > 1 ? `${c} × ${n}` : n)).join(', ')}${rest ? ` and ${rest} more ${more}` : ''}`);
  };
  list('Added', added, 'added');
  list('Taken away', gone, 'taken away');
  list('New size or shape', resized, 'resized');
  list('Moved', shifted.length === 1 ? [`${shifted[0]} (${fmtM(far)} m)`] : shifted, 'moved');
  list('Turned', turned, 'turned');
  list('Renamed', renamed, 'renamed', false);

  const newJobs = [], oldJobs = [], changed = [];
  for (const [id, b] of B.jobs) {
    const a = A.jobs.get(id);
    if (!a) { newJobs.push(b.name); continue; }
    const what = [a.name !== b.name && `was called ${a.name}`, a.steps !== b.steps && 'stops', a.freq !== b.freq && 'how often'].filter(Boolean);
    if (what.length) changed.push(`${b.name} (${what.join(', ')})`);
  }
  for (const [id, a] of A.jobs) if (!B.jobs.has(id)) oldJobs.push(a.name);
  list('New jobs', newJobs, 'new jobs', false);
  list('Jobs taken away', oldJobs, 'jobs taken away', false);
  list('Jobs changed', changed, 'jobs changed', false);
  // the traffic plan: routes by name, the rest counted. Places are compared in metres
  const inMetres = (d, o, x) => JSON.stringify(x, (key, v) => (key === 'pts' ? v.map(([px, py]) => [m(px * d.cs - o.x), m(py * d.cs - o.y)])
    : key === 'w' || key === 'h' ? m(v * d.cs) : key === 'x' ? m(v * d.cs - o.x) : key === 'y' ? m(v * d.cs - o.y) : v));
  for (const [kind, head, name] of [['routes', 'Vehicle routes', r => r.name], ['areas', 'Areas', planAreaName], ['crossings', 'Crossings'], ['signs', 'Signs', s => SIGN_TYPES[s.type]], ['barriers', 'Barriers']]) {
    const a = new Map((A.traffic[kind] || []).map(x => [x.id, x])), b = new Map((B.traffic[kind] || []).map(x => [x.id, x]));
    const parts = [[`${head} added`, [...b.values()].filter(x => !a.has(x.id))], [`${head} taken away`, [...a.values()].filter(x => !b.has(x.id))],
      [`${head} changed`, [...b.values()].filter(x => a.has(x.id) && inMetres(A, oa, a.get(x.id)) !== inMetres(B, ob, x))]];
    for (const [words, found] of parts) {
      if (name) list(words, found.map(name), words.split(' ').slice(head.split(' ').length).join(' '), false);
      else if (found.length) lines.push(`${words}: ${found.length}`);
    }
  }
  if (['info', 'fleet', 'people', 'answers'].some(k => JSON.stringify(A.traffic[k] || null) !== JSON.stringify(B.traffic[k] || null))) lines.push('Traffic plan details changed (written plan or checklist)');
  if (A.rules !== B.rules) lines.push('Distances to keep changed');
  if (A.wishes !== B.wishes) lines.push('Near or apart wishes changed');
  if (A.walk !== B.walk) lines.push('Walking settings changed (walkway width, walkway rule or diagonal walking)');
  return lines.length ? lines : ['Nothing has changed.'];
}
// Only what is different in one bay, for a sheet of that bay. ids: the things in it, on either side
function bayDifferences(A, B, { ref, ids }) {
  const only = d => ({ ...d, objs: new Map([...d.objs].filter(([id]) => ids.has(id))), cells: [], kinds: {}, jobs: new Map(), rules: '', wishes: '', walk: '', traffic: {} }), name = bayBoxOf(ref)?.name || '';
  const nothing = 'Nothing has changed.', all = differences(A, B).filter(l => l !== nothing);
  const mine = differences(only(A), only(B)).filter(l => l !== nothing && !/^(Room|Grid squares): /.test(l) && (!/^Bay /.test(l) || ref.kind === 'zone' && l.includes(name)));
  const more = all.some(l => !mine.includes(l));
  return [...(mine.length ? mine : ['Nothing in this bay has changed.']), ...(more ? ['There are other changes on the plan that are not listed here.'] : [])];
}
// What is different in `to` compared with `from` (sheet keys). `part`: in one bay
function changeLines(from, to, part = null) {
  const full = k => !k.startsWith('snap:') || !!snapFor(k)?.kept;
  if (part && full(from) && full(to)) return bayDifferences(atKey(from, describe), atKey(to, describe), part);
  if (full(from) && full(to)) return differences(atKey(from, describe), atKey(to, describe));
  // positions only: compare where things stood, on the floor and objects of the other side
  const [old, other] = full(from) ? [to, from] : [from, to], sn = snapFor(old);
  return atKey(other, map => {
    const there = describe(map), here = describe(snapMap(sn));
    const lines = old === from ? differences(here, there) : differences(there, here);
    const lost = Object.keys(sn.pos).filter(id => !instList(map).some(i => i.id === id)).length;
    if (lost) lines.unshift(`${lost} object${lost > 1 ? 's' : ''} in ‘${sn.name}’ ${lost > 1 ? 'have' : 'has'} since been deleted`);
    return [`‘${sn.name}’ keeps positions only, so changes to the floor, jobs or sizes can’t be listed.`, ...lines.filter(l => l !== 'Nothing has changed.' || !lost)];
  });
}

/* ---------- saving ---------- */
const toastAct = (msg, label, run) => toast(msg, { label, run });
async function renameLayout(id) {
  const sn = state.snapshots.find(x => x.id === id); if (!sn) return;
  const name = await dialog({ title: 'Rename version', msg: 'Name', input: true, value: sn.name, okText: 'Rename' });
  if (name === null || !state.snapshots.includes(sn)) return;
  sn.name = name.trim() || sn.name;
  refreshAll();
}
function nextVersion() {
  const had = new Set(state.snapshots.map(s => s.name.toLowerCase()));
  let n = state.snapshots.length + 1;
  while (had.has('version ' + n)) n++;
  return 'Version ' + n;
}
function saveSnapshotBase(name, silent) {
  const pos = currentMap();
  if (!Object.keys(pos).length && !hasTraffic()) { if (!silent) toast('Place some objects first'); return null; }
  const sn = { id: uid(), name: name || nextVersion(), created: new Date().toISOString(), pos, kept: packNow() };
  state.snapshots.push(sn);
  return sn;
}
function saveSnapshot(name, silent) {
  const r = saveSnapshotBase(name, silent);
  if (r) {
    r.v8meta = { fingerprint: fingerprint(), issues: errorsOf(checkLayout()).length };
    if (silent) autosave();
    else {
      refreshAll();
      toastAct(`Saved as “${r.name}”. It keeps the floor, objects and jobs as they are now${!site.at && (state.places || []).length ? ', and where the buildings are, but not what is inside them' : ''}.`, 'Rename', () => renameLayout(r.id));
    }
  }
  return r;
}

/* ---------- the list ---------- */
function figuresFor(sn) {
  const o = openedFor(sn);
  return o.figures || (o.figures = inLayout(sn, () => {
    const map = snapMap(sn), ev = evalFor(map);
    return { total: measurable(ev) ? ev.total : null, off: ev.offTotal, dang: ev.dangTotal, hasWalk: ev.hasWalk, clear: ev.space.largest.area,
      invalid: ev.invalid.length, placed: Object.keys(map).length - ev.invalid.length, draft: !!ev.isDraft, jobs: jobsKey(), jobCount: usableJobs().length, cs: state.grid.cellSize };
  }));
}
function renderSnapshots() {
  const el = $('#snapList'), b = $('#versCount'), words = state.snapshots.length + ' saved'; if (!el) return;
  if (b.textContent !== words) b.textContent = words;
  if (!state.snapshots.length) { el.innerHTML = '<div class="empty">Nothing saved yet. Press Save version to keep the plan as it is now, then go back to it or compare with it at any time.</div>'; return; }
  const curK = mapKey(currentMap()), focus = document.activeElement;
  if (focus && focus.dataset && focus.dataset.snapname) return;   // don't redraw while typing a name
  const now = state.snapshots.some(sn => sn.kept) ? nowKey() : null, jobsNow = jobsKey(), noJobs = !usableJobs().length;
  el.innerHTML = '';
  state.snapshots.forEach((sn, k) => {
    const st = ui.snapStats[sn.id] || {}, cs = st.cs || state.grid.cellSize;
    const isCur = !st.stale && mapKey(posIn(sn)) === curK && (!sn.kept || (contentKey(sn) === now && sameTraffic(sn) && sameWishes(sn)));
    const theirJobs = sn.kept ? st.jobCount : !noJobs;
    const differ = !!sn.kept && st.jobs !== undefined && st.jobs !== jobsNow && (st.jobCount > 0 || !noJobs);
    let val = st.total == null ? (theirJobs ? '<span class="muted">–</span> · ' : '') : `<b>${fmtM(st.total * cs)} m</b> per shift`;
    if (st.total != null && ui.currentTotal != null && st.total > 0 && !isCur && !differ) {
      const theirs = st.total * cs, mine = ui.currentTotal * state.grid.cellSize, pct = (mine - theirs) / theirs * 100;
      val += ` <span class="small ${pct <= 0 ? 'good' : 'bad'}" title="Current layout compared with this one">now ${pct <= 0 ? '▼' : '▲'}${Math.abs(pct).toFixed(0)}%</span>`;
    }
    if (st.total != null) val += ' · ';
    const notes = [
      st.stale && 'Can’t be compared: the objects or jobs have changed since it was saved.',
      st.draft && !st.stale && 'It has things to fix, so there is no walking figure.',
      differ && JOBS_DIFFER
    ].filter(Boolean);
    const d = new Date(sn.created);
    const row = document.createElement('div');
    row.className = 'snap' + (ui.preview && ui.preview.kind === 'snap' && ui.preview.id === sn.id ? ' on' : '');
    // the name has a line to itself, so it is never cut short by the buttons
    row.innerHTML = `<input type="text" value="${esc(sn.name)}" title="${esc(sn.name)}" data-snapname="1" aria-label="Layout name">
      <div class="small muted" style="margin-top:3px">${val}<span class="muted">${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>${isCur ? ' · <span class="good">same as current</span>' : ''}${snapExtra(st)}${st.invalid ? ` · <span class="amber">${st.invalid} no longer fit</span>` : ''}</div>` +
      notes.map(n => `<div class="small amber">${n}</div>`).join('') +
      (sn.kept ? '' : '<div class="small muted"><b>Positions only.</b> Saved by an earlier version: it keeps where things stood, not the floor or jobs.</div>') +
      `<div class="row acts"><button class="btn sm" data-a="view" title="Look at this layout">${icon('eye')}Look</button><button class="btn sm" data-a="restore" title="Put the plan back to this. What is on the screen is kept as a version first">Use</button><button class="btn sm" data-a="compare" title="This one and the plan as it is now, side by side">Compare</button><button class="iconbtn" data-a="del" title="Delete this saved layout" aria-label="Delete this saved layout">${icon('trash')}</button></div>`;
    const inp = row.querySelector('input');
    inp.onchange = () => { sn.name = inp.value.trim() || 'Saved layout'; autosave(); renderSnapshots(); };
    inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); };
    row.querySelector('[data-a=view]').onclick = () => { closeMenus(); previewSnapshot(sn.id); };
    row.querySelector('[data-a=restore]').onclick = () => { closeMenus(); restoreSnapshot(sn.id); };
    row.querySelector('[data-a=compare]').onclick = () => { closeMenus(); compareWithNow(sn); };
    row.querySelector('[data-a=del]').onclick = () => deleteSnapshot(sn.id);
    el.appendChild(row);
  });
}
// the sheet with that one beside the plan as it is now
function compareWithNow(sn) {
  if (ui.preview) exitPreview();
  openExport();
  const b = $('#exBefore'), key = 'snap:' + sn.id;
  if ([...b.options].some(o => o.value === key)) { b.value = key; b.dispatchEvent(new Event('change')); }
}
function snapExtra(st) {
  const cs = st.cs || state.grid.cellSize, bits = [];
  if (st.total != null && st.hasWalk && st.total > 0) bits.push(`${Math.round((1 - st.off / st.total) * 100)}% on walkways (${fmtM(st.off * cs)} m off)`);
  if (st.total != null && st.dang > 1e-9) bits.push(`<span class="bad">${fmtM(st.dang * cs)} m in exclusion zones</span>`);
  if (st.clear != null) bits.push(`largest clear area ${fmtM(st.clear * cs * cs)} m²`);
  return bits.length ? '<br>' + bits.join(' · ') : '';
}
async function deleteSnapshot(id) {
  const sn = state.snapshots.find(x => x.id === id); if (!sn) return;
  if (!await ask(`Delete version “${sn.name}”?`, { okText: 'Delete', danger: true })) return;
  const at = state.snapshots.indexOf(sn), project = proj.id;
  if (at < 0) return;
  if (ui.preview && ui.preview.id === sn.id) exitPreview();
  state.snapshots.splice(at, 1);
  refreshAll();
  toastAct(`Deleted “${sn.name}”.`, 'Bring it back', () => {
    if (proj.id !== project || state.snapshots.some(x => x.id === sn.id)) return toast('That was in another project, so it can’t be brought back here.');
    state.snapshots.splice(Math.min(at, state.snapshots.length), 0, sn);
    refreshAll();
    toast(`“${sn.name}” is back.`);
  });
}

/* ---------- looking and restoring ---------- */
function previewSnapshot(id) {
  const sn = state.snapshots.find(x => x.id === id); if (!sn) return;
  if (ui.placing) stopPlacing();
  if (ui.bgTool) setBgTool(null);
  ui.preview = { kind: 'snap', id, map: posIn(sn) };
  ui.selected = null;
  selection.clear();
  markBase();
  $('#previewText').innerHTML = previewWords(sn);
  $('#pvApply').textContent = 'Restore this layout';
  $('#pvChanges').textContent = '';
  $('#previewBanner').classList.remove('hidden', 'part');
  updateSelTools(); renderResults(); renderSnapshots(); evalNow();
}
function previewWords(sn) {
  const st = ui.snapStats[sn.id] || (sn.kept ? figuresFor(sn) : {});
  // the bar may have room for the first few words only, and a name such as “Current state” must not be taken for the plan as it is now
  return `Saved copy, not your plan now: <b>${esc(sn.name)}</b>` + (st.total != null ? ` · ${fmtM(st.total * (st.cs || state.grid.cellSize))} m walking per shift` : '') + (sn.kept ? '' : ' · positions only');
}
// under the banner: what has changed between the saved layout and now
function renderBanner() {
  const sn = ui.preview && ui.preview.kind === 'snap' && state.snapshots.find(x => x.id === ui.preview.id);
  $('#previewBanner').classList.toggle('saved', !!sn);
  if (!sn) return;
  $('#previewText').innerHTML = previewWords(sn); $('#previewText').title = $('#previewText').textContent;
  const st = ui.snapStats[sn.id] || {}, key = 'snap:' + sn.id;
  const notes = [sn.kept && st.jobs !== jobsKey() && (st.jobCount || usableJobs().length) && JOBS_DIFFER, state.bg && sn.kept && 'The site plan picture is not kept with a version.'].filter(Boolean);
  $('#pvChanges').innerHTML = `<b>“${esc(sn.name)}”, saved ${whenText(sn.created)}. Changed since then:</b><ul>${changeLines(key, 'current').map(l => `<li>${esc(l)}</li>`).join('')}</ul>` + notes.map(n => `<div class="amber">${n}</div>`).join('');
}
async function restoreSnapshot(id) {
  const sn = state.snapshots.find(x => x.id === id); if (!sn) return;
  const whole = !!sn.kept && (contentKey(sn) !== nowKey() || !sameTraffic(sn) || !sameWishes(sn));
  if (whole && restoreDrops(sn)) {
    const map = posIn(sn), could = state.instances.some(i => map[i.id] && (!i.placed || i.x !== map[i.id].x || i.y !== map[i.id].y || i.r !== map[i.id].r));
    const lines = changeLines('snap:' + sn.id, 'current').map(l => '• ' + l).join('\n');
    const answer = await dialog({ title: `Restore “${sn.name}”?`, okText: 'Restore everything', otherText: could ? 'Just move things back' : null,
      msg: `Changed since it was saved:\n${lines}\n\nRestore everything puts the floor, objects and jobs back as they were, so these changes go. Undo brings them back.` });
    if (answer === null || !state.snapshots.includes(sn)) return;
    if (answer === 'other') return moveBack(sn);
  }
  if (!whole) return restorePositions(sn);
  pushUndo(); keepNow(sn);
  const s = openKept(sn.kept, sn.pos), was = state.grid, bg = state.bg;
  const k = was.cellSize / s.grid.cellSize;
  s.name = state.name;
  s.bg = bg ? { ...bg, x: bg.x * k, y: bg.y * k } : null;
  s.snapshots = state.snapshots;
  if (guides().length) s.guides = state.guides;   // lines to work from stay
  if (marks().length) s.marks = state.marks; else delete s.marks;   // and so does what has been drawn over the plan
  if (grounds().length) s.ground = state.ground; else delete s.ground;   // and what the yard is made of
  if (!sn.kept.traffic && state.traffic) s.traffic = scaledTraffic(state.traffic, k);
  if (!sn.kept.wishes && wishes().length) s.wishes = wishesFor(s);
  const { aisle, diagonal, walkwayLevel, goal } = s.settings;
  s.settings = { ...state.settings, aisle, diagonal, walkwayLevel, goal };
  loadState(s, { same: true, fit: was.cols !== s.grid.cols || was.rows !== s.grid.rows });
  toast(`Restored “${sn.name}” as it was · Ctrl+Z to undo`);
}
// move what is still here back to where it stood. Things added since stay where they are
function moveBack(sn) {
  pushUndo(); keepNow(sn);
  const had = new Set(sn.kept.instances.map(i => i.id));
  state.instances.forEach(it => { const p = sn.pos[it.id]; if (p) { it.placed = true; putAt(it, p.x, p.y, p.r, p.m || null); } else if (had.has(it.id)) { it.placed = false; it.pinned = false; } });
  refreshAll();
  toast(`Things are back where they were in “${sn.name}” · Ctrl+Z to undo`);
}
// What is on the screen is kept as a version before another takes its place, unless it is one already
function keepNow(sn) {
  if (Object.keys(currentMap()).length && !state.snapshots.some(x => sameAsNow(x))) saveSnapshot(`Before using ${sn.name}`.slice(0, 60), true);
}
function restorePositions(sn) {
  pushUndo(); keepNow(sn);
  state.instances.forEach(it => { const p = sn.pos[it.id]; if (p) { it.placed = true; putAt(it, p.x, p.y, p.r, p.m || null); } else { it.placed = false; it.pinned = false; } });
  ui.preview = null; $('#previewBanner').classList.add('hidden');
  const n = validateLayout();
  renderResults(); refreshAll();
  toast(`Restored “${sn.name}”` + (n ? `. ${n} object${n > 1 ? 's' : ''} no longer fit and went back to your objects list.` : '') + ' · Ctrl+Z to undo');
}
