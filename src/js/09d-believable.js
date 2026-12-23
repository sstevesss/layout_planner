/* ===================== SUGGESTIONS PEOPLE WOULD BELIEVE =====================
   Walking distance alone packs everything into a corner. So "Anything" also leaves room to walk round the things people work
   at or drive in, as wide as the walkways they set in step 1, and each option says what it assumed and what is wrong with it. */
const gapsOn = () => state.settings.gaps !== false && +state.settings.aisle > 0;
// Something worked at or driven into that stands on the floor. Racks and shelves go side by side, and so do bins and pallets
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
// for the search only: a layout someone drew with things closer together is still measured as it is
function addGaps(P) {
  addGoodsPull(P);
  if (!gapsOn()) return;
  const k = walkK(), cs = state.grid.cellSize;
  // "keep near" is what someone asked for, so it wins over a gap
  const close = new Set((state.rules || []).filter(r => r.kind === 'near' && +r.dist < 2 * k * cs).flatMap(r => [r.a, r.b]));
  state.types.forEach((t, i) => {
    if (bigDoor(t)) P.types[i] = { ...P.types[i], rots: P.types[i].rots.map(ro => ({ ...ro, gap: wayIn(ro) })) };
    if (wantsGap(t) && !close.has(t.id)) P.types[i] = { ...P.types[i], rots: P.types[i].rots.map(ro => ({ ...ro, gap: ringOf(ro.cells, k) })) };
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

/* ---------- what an option says about itself ---------- */
// pairs one after the other in a job with nothing to walk between them
function noWalkPairs(map) {
  const ev = evalFor(map), out = new Set();
  (ev?.jobs || []).forEach((_, k) => (jobLegs(ev, k) || []).forEach(l => { if (l.m < 0.05 && l.a !== l.b) out.add([l.a, l.b].sort().join(' and ')); }));
  return [...out];
}
function believeLines(r, R, map) {
  const lines = [], cut = cutOff(map), pairs = R.goal === 'space' ? [] : noWalkPairs(map);
  if (cut && cut.length) lines.push(`<span class="amber">No way to drive to ${esc(andList(cut.map(nameOf)))} from a door</span>`);
  if (pairs.length) lines.push(`<span class="muted">Counts no walking between ${esc(pairs[0])}${pairs.length > 1 ? `, and ${pairs.length - 1} other pair${pairs.length > 2 ? 's' : ''}` : ''}: they are used from the same spot</span>`);
  return lines;
}
const cutOffCount = (r, ids) => (cutOff(Object.fromEntries(ids.flatMap((id, k) => (r.PL[k] ? [[id, { x: r.X[k], y: r.Y[k], r: r.R[k] }]] : [])))) || []).length;
// options with everything reachable come first. With a goal they came from several searches, so then by that; otherwise in the search's own order
function bestOf(list, goal, ids) {
  const score = r => (goal === 'space' ? -r.space.largest.area : goal ? r.cost : 0), seen = new Set();
  return list.map((r, i) => ({ r, i, n: cutOffCount(r, ids), s: score(r) })).sort((a, b) => a.n - b.n || a.s - b.s || a.i - b.i).map(x => x.r)
    .filter(r => { const key = [r.X, r.Y, r.R].map(a => Array.from(a).join()).join('|'); return !seen.has(key) && seen.add(key); }).slice(0, goal ? 3 : undefined);
}
function assumedNote(R) {
  if (R.few) return '';
  const gap = `${fmtM(walkK() * state.grid.cellSize)} m`;
  const said = R.gaps ? `These leave ${gap} round everything people work at or drive in.` : R.gapsDropped ? `${R.gapsDropped === 'full' ? `There was no room to leave ${gap} round everything` : `Leaving ${gap} round everything gave nothing better than you have now`}, so some things are closer together.` : '';
  const few = state.instances.filter(i => i.placed && !i.pinned).length > 2 ? ' These move a lot at once. <button type="button" class="link" id="tryFew">Try moving 2 things</button>' : '';
  return said || few ? `<div class="small muted" id="assumed" style="margin-top:6px">${said}${few}</div>` : '';
}
function renderGapChoice() {
  renderGoodsHint();
  const on = +state.settings.aisle > 0;
  $('#gapRow').classList.toggle('hidden', !!ui.mayMove || !on);
  $('#keepGaps').checked = state.settings.gaps !== false;
  $('#gapSays').textContent = `Leave ${fmtM(walkK() * state.grid.cellSize)} m round what people work at or drive in`;
}
