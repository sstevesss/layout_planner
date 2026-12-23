/* ===================== SUGGESTIONS PEOPLE WOULD BELIEVE =====================
   Walking distance alone packs everything into a corner. So "Anything" also leaves room to walk round the things people work
   at or drive in, as wide as the walkways they set in step 1, and each option says what it assumed and what is wrong with it. */
const gapsOn = () => state.settings.gaps !== false && +state.settings.aisle > 0;
// Something worked at or driven into that stands on the floor. Racks and shelves go side by side, and so do bins and pallets
// Things that stand in rows when there are two or more of the same size. Storage goes side by side or back to back, with an aisle
// in front; bays, benches and machines line up with room between them
const STORED = ['rack', 'shelf', 'cupboard', 'cab', 'timber', 'partscage'], LINED = ['servicebay', 'bench', 'table', 'ute', 'truck', 'machine'];
const ROW_PULL = [0.4, 0.2];   // how much one row fewer is worth: for walking or both, and for open space
const rowsOn = () => state.settings.rows !== false;
// things people drew themselves have no library key, so they go by their name
const rowKind = t => t.libraryKey || (/\b(racks?|racking|shelf|shelves|shelving)\b/i.test(t.name) ? 'rack' : /\b(work)?bench(es)?\b/i.test(t.name) ? 'bench' : /\bbays?\b/i.test(t.name) ? 'servicebay' : '');
const goesInRow = t => t.placement !== 'wall' && !t.fill && (STORED.includes(rowKind(t)) || LINED.includes(rowKind(t)));
// which way a turned shape faces: the side it is used from, or is driven in at. Null when it has no one side
function facing(t, ro) {
  const cells = rowKind(t) === 'servicebay' && (ro.room || []).length ? ro.room || [] : ro.access.filter(([x, y]) => x < 0 || y < 0 || x >= ro.w || y >= ro.h);
  const n = { '0,-1': 0, '0,1': 0, '-1,0': 0, '1,0': 0 };
  for (const [x, y] of cells) { if (y < 0) n['0,-1']++; if (y >= ro.h) n['0,1']++; if (x < 0) n['-1,0']++; if (x >= ro.w) n['1,0']++; }
  const [a, b] = Object.entries(n).sort((p, q) => q[1] - p[1]);
  // used from any side: along its length, so that a row is still a row
  if (!a[1] || a[1] === b[1]) return ro.w >= ro.h ? [0, 1] : [1, 0];
  return a[0].split(',').map(Number);
}
// the same kind and the same size: [{ of: [type numbers], stored }]
function rowFamilies() {
  const by = new Map();
  state.types.forEach((t, i) => {
    if (!goesInRow(t)) return;
    const ro = getRots(t)[0], key = rowKind(t) + '|' + [ro.w, ro.h].sort((a, b) => a - b).join('x');
    by.set(key, (by.get(key) || []).concat(i));
  });
  return [...by.values()].filter(of => state.instances.filter(i => of.some(k => state.types[k].id === i.typeId)).length > 1).map(of => ({ of, stored: STORED.includes(rowKind(state.types[of[0]])) }));
}
// for the search only, as rules that are drawn towards and never reported as not met
function addRowRules(P) {
  if (!rowsOn()) return;
  const k = gapsOn() ? walkK() : 0;
  for (const { of, stored } of rowFamilies()) {
    for (const i of of) P.types[i] = { ...P.types[i], rots: P.types[i].rots.map(ro => ({ ...ro, front: facing(state.types[i], ro) })) };
    const own = cleanClear(state.types[of[0]].clear), side = own ? Math.max(own.left || 0, own.right || 0) / state.grid.cellSize : 0;
    const space = stored ? 0 : Math.max(k, Math.ceil(side - 1e-9));
    P.rules = (P.rules || []).concat({ kind: 'row', of, gap: stored ? 0 : space + 1, space, w: ROW_PULL[resolveGoal() === 'space' ? 1 : 0] });
  }
}
// rows in an option beyond one for each family
function extraRows(P, r) {
  const rows = (P.rules || []).filter(x => x.kind === 'row');
  if (!rows.length) return 0;
  const ctx = { X: r.X, Y: r.Y, rotOf: i => P.types[P.instances[i].t].rots[r.R[i]] };
  return rows.reduce((s, x) => { const ids = P.instances.flatMap((it, i) => (r.PL[i] && x.of.includes(it.t) ? [i] : [])); return s + Math.max(0, core.rowCount(ctx, ids, x.gap) - 1); }, 0);
}
const wantsGap = t => t.placement !== 'wall' && t.placement !== 'attached' && t.layer !== 'building' && !(t.wall || []).length && !t.fill
  && ((t.access || []).length > 0 || t.cells.length * state.grid.cellSize ** 2 >= 4);
// the squares within k of a shape
function ringOf(cells, k) {
  const has = new Set(cells.map(String)), out = new Map();
  for (const [x, y] of cells) for (let dy = -k; dy <= k; dy++) for (let dx = -k; dx <= k; dx++) {
    const s = (x + dx) + ',' + (y + dy);
    if (!has.has(s)) out.set(s, [x + dx, y + dy]);
  }
  return [...out.values()];
}
// the squares in front, as deep as the walkways are wide
function aisleOf(ro, [fx, fy], k) {
  const out = [];
  for (let n = 1; n <= k; n++) for (let c = 0; c < (fx ? ro.h : ro.w); c++) out.push(fx ? [fx > 0 ? ro.w - 1 + n : -n, c] : [c, fy > 0 ? ro.h - 1 + n : -n]);
  return out;
}
// for the search only: a layout someone drew with things closer together is still measured as it is
function addGaps(P) {
  keepIndoors(P);
  addRowRules(P);
  addGoodsPull(P);
  if (!gapsOn()) return;
  const k = walkK(), cs = state.grid.cellSize;
  // "keep near" is what someone asked for, so it wins over a gap
  const close = new Set((state.rules || []).filter(r => r.kind === 'near' && +r.dist < 2 * k * cs).flatMap(r => [r.a, r.b]));
  state.types.forEach((t, i) => {
    if (bigDoor(t)) P.types[i] = { ...P.types[i], rots: P.types[i].rots.map(ro => ({ ...ro, gap: wayIn(ro) })) };
    // storage only needs its aisle in front, or two racks could never stand side by side
    if (rowsOn() && STORED.includes(rowKind(t)) && !(t.wall || []).length && t.placement !== 'wall' && !close.has(t.id)) P.types[i] = { ...P.types[i], rots: P.types[i].rots.map(ro => ({ ...ro, gap: aisleOf(ro, facing(t, ro), k) })) };
    else if (wantsGap(t) && !close.has(t.id)) P.types[i] = { ...P.types[i], rots: P.types[i].rots.map(ro => ({ ...ro, gap: ringOf(ro.cells, k) })) };
  });
  P.gaps = P.types.some(t => t.rots.some(r => r.gap));
}
// at least as good as the layout there is now, by what the search was asked for
function noWorse(r, goal, B) {
  const walks = B.walk == null || r.cost <= B.walk + 1e-6, clear = B.clear == null || r.space.largest.area >= B.clear;
  return goal === 'walk' ? walks : goal === 'space' ? clear : walks || clear;
}
// give up the walking room; asked again, give up the way in through the doors too
function dropGaps(P) {
  const door = i => bigDoor(state.types[i]), rings = P.types.some((t, i) => !door(i) && t.rots.some(r => r.gap));
  P.types = P.types.map((t, i) => (rings && door(i) ? t : { ...t, rots: t.rots.map(({ gap, ...ro }) => ro) }));
  P.gaps = P.types.some(t => t.rots.some(r => r.gap));
}

/* ---------- doors, and room for goods in and out ---------- */
const GOODS = ['goodsin', 'goodsout'];
const bigDoor = t => isDoor(t) && Math.max(...getRots(t).map(r => Math.max(r.w, r.h))) * state.grid.cellSize >= 2;
// the floor in front of a door people drive through, as deep as the door is wide: nothing is put there
function wayIn(ro) {
  if (!ro.access.length) return [];
  const flat = ro.w >= ro.h, deep = Math.max(ro.w, ro.h), out = [];
  const ay = ro.access.reduce((s, c) => s + c[flat ? 1 : 0], 0) / ro.access.length, dir = ay < 0 ? -1 : 1;
  for (const [x, y] of ro.cells) for (let n = 1; n <= deep; n++) out.push(flat ? [x, y + dir * n] : [x + dir * n, y]);
  return out;
}
// Goods spaces are drawn towards the nearest such door. It is a pull, not a rule: it is never reported as not met
function addGoodsPull(P) {
  const doors = state.types.flatMap((t, i) => (bigDoor(t) ? [i] : []));
  if (!doors.length) return;
  const pulls = state.types.flatMap((t, i) => (GOODS.includes(t.libraryKey) ? [{ a: i, to: doors, kind: 'pull', d: walkK(), w: 0.1 }] : []));
  if (pulls.length) P.rules = (P.rules || []).concat(pulls);
}
// offered where goods could come in and nothing is set aside for them
function renderGoodsHint() {
  const has = state.types.some(t => GOODS.includes(t.libraryKey)), door = state.instances.some(i => i.placed && bigDoor(typeOf(i)));
  $('#goodsHint').classList.toggle('hidden', has || !door);
}

/* ---------- can it be driven to? ---------- */
const DRIVEN = ['servicebay', 'ute', 'truck', 'machine', ...GOODS];
// The bays and vehicles with no clear way to them from a door wide enough to drive through. Null when there is nothing to judge.
// The way has to be as wide as the thing itself, or as the widest door if that is narrower
function cutOff(map) {
  const { cols, rows, cells } = state.grid, items = itemsFor(map || null, false);
  const bays = items.filter(o => DRIVEN.includes(o.t.libraryKey));
  if (!bays.length) return null;
  const doors = items.filter(o => isDoor(o.t)).map(o => ({ o, wide: Math.max(o.ro.w, o.ro.h) })).filter(d => d.wide * state.grid.cellSize >= 2);
  if (!doors.length) return null;
  const doorway = new Set(doors.flatMap(d => d.o.ro.cells.map(([dx, dy]) => (d.o.y + dy) * cols + d.o.x + dx)));
  const widest = Math.max(...doors.map(d => d.wide)), out = [];
  for (const b of bays) {
    const k = Math.min(b.ro.w, b.ro.h, widest), sum = new Int32Array((cols + 1) * (rows + 1)), shut = new Uint8Array(cols * rows);
    for (let i = 0; i < shut.length; i++) shut[i] = cells[i] === 2 && !doorway.has(i) ? 1 : 0;
    for (const o of items) if (o !== b && o.t.placement !== 'wall') for (const [dx, dy] of o.ro.cells) { const x = o.x + dx, y = o.y + dy; if (onDrawingSquare(x, y)) shut[y * cols + x] = 1; }
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) sum[(y + 1) * (cols + 1) + x + 1] = shut[y * cols + x] + sum[y * (cols + 1) + x + 1] + sum[(y + 1) * (cols + 1) + x] - sum[y * (cols + 1) + x];
    // a k by k square of clear floor, moved a square at a time from the doors
    const W = cols - k + 1, H = rows - k + 1, seen = new Uint8Array(Math.max(0, W * H)), queue = [];
    const free = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !(sum[(y + k) * (cols + 1) + x + k] - sum[y * (cols + 1) + x + k] - sum[(y + k) * (cols + 1) + x] + sum[y * (cols + 1) + x]);
    const go = (x, y) => { if (free(x, y) && !seen[y * W + x]) { seen[y * W + x] = 1; queue.push(x, y); } };
    for (const c of doorway) { const cx = c % cols, cy = (c - cx) / cols; for (let y = cy - k + 1; y <= cy; y++) for (let x = cx - k + 1; x <= cx; x++) go(x, y); }
    const own = new Set(b.ro.cells.map(([dx, dy]) => (b.y + dy) * cols + b.x + dx));
    let there = false;
    for (let q = 0; q < queue.length && !there; q += 2) {
      const x = queue[q], y = queue[q + 1];
      let all = true;
      for (let dy = 0; dy < k && all; dy++) for (let dx = 0; dx < k && all; dx++) if (!own.has((y + dy) * cols + x + dx)) all = false;
      there = all;   // right inside it
      go(x + 1, y); go(x - 1, y); go(x, y + 1); go(x, y - 1);
    }
    if (!there) out.push(b.it);
  }
  return out;
}

// The button above the floor must not say everything fits when a bay can't be driven to, today or in an option
function sayNoWayIn() {
  const cut = cutOff(ui.preview ? ui.preview.map : null), b = $('#warnBtn');
  if (!cut || !cut.length || b.classList.contains('warnOn')) return;
  b.innerHTML = `${icon('info')}Fits · no way to drive to ${cut.length}`;
  if (!ui.preview) b.dataset.opens = 'review';
}
const noWayIn = () => (cutOff(null) || []).map(i => ({ ids: [i.id], severity: 'warning', text: `There is no clear way to drive to ${nameOf(i)} from a door.` }));

/* ---------- what an option says about itself ---------- */
// pairs one after the other in a job with nothing to walk between them
function noWalkPairs(map) {
  const ev = evalFor(map), out = new Set();
  (ev?.jobs || []).forEach((_, k) => (jobLegs(ev, k) || []).forEach(l => { if (l.m < 0.05 && l.a !== l.b) out.add([l.a, l.b].sort().join(' and ')); }));
  return [...out];
}
// goods spaces a long way from any door they could come through: [name, metres]
function goodsFar(map, over = 5) {
  const items = itemsFor(map || null, false), mid = o => [o.x + o.ro.w / 2, o.y + o.ro.h / 2], doors = items.filter(o => bigDoor(o.t)).map(mid), cs = state.grid.cellSize;
  if (!doors.length) return [];
  return items.filter(o => GOODS.includes(o.t.libraryKey)).map(o => [nameOf(o.it), Math.max(0, Math.min(...doors.map(d => Math.hypot(d[0] - mid(o)[0], d[1] - mid(o)[1]))) - Math.max(o.ro.w, o.ro.h) / 2) * cs]).filter(x => x[1] > over);
}
function believeLines(r, R, map) {
  const lines = [], cut = cutOff(map), pairs = R.goal === 'space' ? [] : noWalkPairs(map);
  if (cut && cut.length) lines.push(`<span class="amber">No way to drive to ${esc(andList(cut.map(nameOf)))} from a door</span>`);
  for (const [name, m] of goodsFar(map)) lines.push(`<span class="amber">${esc(name)} is ${fmtM(m)} m from the nearest roller door, and that way is not counted</span>`);
  if (pairs.length) lines.push(`<span class="muted">Counts no walking between ${esc(pairs[0])}${pairs.length > 1 ? `, and ${pairs.length - 1} other pair${pairs.length > 2 ? 's' : ''}` : ''}: they are used from the same spot</span>`);
  return lines;
}
// one run of the small-move search in the background: then(results), or then([]) if it can't
function fewRun(P, words, then, fail) {
  const done = res => { stopWorker(); then(res.results); };
  const inline = () => setTimeout(() => { try { done(few().search(P, null)); } catch (e) { fail(e.message); } }, 0);
  $('#optRun').classList.remove('hidden'); $('#btnOptimise').disabled = true; $('#optBar').style.width = '100%'; $('#optMsg').textContent = words;
  let w = null;
  try { w = new Worker(URL.createObjectURL(new Blob([workerSource()], { type: 'text/javascript' }))); } catch (e) { w = null; }
  if (!w) { ui.worker = { terminate() {} }; return inline(); }
  ui.worker = w;
  w.onmessage = e => { if (e.data.type === 'done') done(e.data.res); else if (e.data.type === 'error') fail(e.data.message); };
  w.onerror = ev => { ev.preventDefault(); w.terminate(); inline(); };
  w.postMessage({ few: P });
}
// "Anything" must not lose to moving a few things. So the few-moves search is run from the layout there is now, and again from
// the best that was found, and the best of all of them is what is offered
function tidyUp(P, res, { ids, goal, baseline, again, params }, show, fail) {
  const lambda = params.lambda, clean = r => errorsOf(checkLayout(optionMap(r, ids))).length === 0 && noWorse(r, goal, baseline);
  const now = prepareSearch(buildP(), true), same = now.ids.length === ids.length && now.ids.every((id, k) => id === ids[k]);
  now.params = { ...params, limit: 5, ms: 3000, goal };
  addGaps(now);
  now.gapHome = true;
  const finish = small => {
    const best = bestOf([...res.results, ...small, ...again], goal, ids, lambda, P, ROW_PULL[goal === 'space' ? 1 : 0] * params.ruleW);
    const from = { ...P, instances: P.instances.map((it, i) => ({ ...it, x: best[0].X[i], y: best[0].Y[i], r: best[0].R[i], placed: !!best[0].PL[i] })), params: { ...params, limit: 4, ms: 3000, goal }, gapHome: true };
    fewRun(from, 'Tidying up the best one…', more => show({ ...res, results: bestOf([...best, ...more.filter(clean)], goal, ids, lambda, P, ROW_PULL[goal === 'space' ? 1 : 0] * params.ruleW) }), fail);
  };
  if (!same || !state.instances.some(i => i.placed)) return finish([]);
  fewRun(now, 'Trying small changes to what you have…', list => finish(list.filter(clean)), fail);
}
const optionMap = (r, ids) => Object.fromEntries(ids.flatMap((id, k) => (r.PL[k] ? [[id, { x: r.X[k], y: r.Y[k], r: r.R[k] }]] : [])));
const cutOffCount = (r, ids) => (cutOff(optionMap(r, ids)) || []).length;
// options with everything reachable come first. With a goal they came from several searches, so then by that; otherwise in the search's own order
// how far the goods spaces are from a door they could come through, in metres, all together
const goodsWay = (r, ids) => goodsFar(optionMap(r, ids), 0).reduce((s, x) => s + x[1], 0);
function bestOf(all, goal, ids, lambda = 0, P = null, rowW = 0) {
  // moving goods in to the racking only takes that walk out of the count, so options that do it are left out when others don't
  const way = all.map(r => goodsWay(r, ids)), near = Math.min(...way) + 2, list = all.filter((r, i) => way[i] <= near);
  const score = r => (goal === 'space' ? -r.space.largest.area : goal === 'balanced' ? r.cost + lambda * ((r.space.exposed || 0) - r.space.largest.area) : r.cost), seen = new Set();
  return list.map((r, i) => ({ r, i, n: cutOffCount(r, ids), b: (r.broken || 0) + (r.outside || 0), s: score(r) + (P ? rowW * extraRows(P, r) : 0) })).sort((a, b) => a.n - b.n || a.b - b.b || a.s - b.s || a.i - b.i).map(x => x.r)
    .filter(r => { const key = [r.X, r.Y, r.R].map(a => Array.from(a).join()).join('|'); return !seen.has(key) && seen.add(key); }).slice(0, 3);
}
function assumedNote(R) {
  if (R.few) return R.gaps ? `<div class="small muted" id="assumed" style="margin-top:6px">What it moves has ${fmtM(walkK() * state.grid.cellSize)} m round it. The rest stays as close together as it is now.</div>` : '';
  const gap = `${fmtM(walkK() * state.grid.cellSize)} m`;
  const said = R.gaps ? `These leave ${gap} round everything they move that people work at or drive in. What stays put keeps the room it has now.` : R.gapsDropped ? `${R.gapsDropped === 'full' ? `There was no room to leave ${gap} round everything` : `Leaving ${gap} round everything gave nothing better than you have now`}, so some things are closer together.` : '';
  const walls = state.instances.some(i => i.placed) && walledRooms() ? ' What is inside walls stays in the same room.' : '';
  const few = state.instances.filter(i => i.placed && !i.pinned).length > 2 ? ' These move a lot at once. <button type="button" class="link" id="tryFew">Try moving 2 things</button>' : '';
  const lined = rowsOn() && rowFamilies().length ? ' Things of the same kind are lined up where that costs little walking.' : '';
  const costs = R.list.map(r => r.cost), first = R.goal === 'walk' && Math.min(...costs) < costs[0] - 1e-6 ? ' Options with a way in for everything, or in tidier rows, come before a little less walking.' : '';
  return said || few || first || walls || lined ? `<div class="small muted" id="assumed" style="margin-top:6px">${said}${lined}${walls}${first}${few}</div>` : '';
}
function renderGapChoice() {
  renderGoodsHint();
  const on = +state.settings.aisle > 0;
  $('#gapRow').classList.toggle('hidden', !on);
  $('#rowRow').classList.toggle('hidden', !rowFamilies().length);
  $('#keepRows').checked = rowsOn();
  $('#keepGaps').checked = state.settings.gaps !== false;
  $('#gapSays').textContent = `Leave ${fmtM(walkK() * state.grid.cellSize)} m round what people work at or drive in`;
}
