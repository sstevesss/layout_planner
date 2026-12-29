/* ===================== WALLS AS LINES =====================
   Groundwork: nothing on screen or in saved files uses this yet. Self-contained, no drawing. Everything is in metres.

   A plan of walls is { walls, blocks }.
   wall   { id, flat, at, t, ends: [start, end], gaps: [{ from, to }] }
          flat: runs left to right, otherwise top to bottom. at: where its middle line is, across it. t: thickness.
          An end is { at } when it is free, or { wall: id } when it belongs to the wall it meets. It has no position of its own then,
          so moving that wall takes the end along: a joined corner or T cannot come apart.
          gaps: openings along it, such as doorways.
   block  { x, y, w, d }: anything painted that is not a straight wall (pillars, slanting or blobby painting). Kept to the square, never moved.
   Only straight walls, left to right or top to bottom. A slanting painted wall comes back as blocks. */
const WALL_LEAST = 0.3;      // the shortest a wall may get between the walls it joins, and the nearest one is moved to another
const WALL_THICKEST = 1;     // painted wider than this it is a solid thing, not a wall (one square, where squares are larger)
const WALL_OPENING = 6;      // two pieces in line with no more than this between them are one wall with an opening
const WALL_NEAR = 1e-6;      // lengths closer than this are the same
const wallMm = v => Math.round(v * 1000) / 1000;

const wallById = (plan, id) => plan.walls.find(w => w.id === id);
const wallBand = w => [w.at - w.t / 2, w.at + w.t / 2];   // across it
// Along it. A joined end reaches the far side of the wall it meets, so the corner is always filled
const wallSpan = (plan, w) => [0, 1].map(k => (w.ends[k].wall === undefined ? w.ends[k].at : wallBand(wallById(plan, w.ends[k].wall))[k]));
// between the faces of the walls it meets: the length people measure
const wallInside = (plan, w) => [0, 1].map(k => (w.ends[k].wall === undefined ? w.ends[k].at : wallBand(wallById(plan, w.ends[k].wall))[1 - k]));
const wallLength = (plan, id) => { const [a, b] = wallInside(plan, wallById(plan, id)); return b - a; };
const stripBox = (flat, [a, b], [c, d]) => (flat ? { x0: a, y0: c, x1: b, y1: d } : { x0: c, y0: a, x1: d, y1: b });
const blockBox = b => ({ x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.d });
// a wall as boxes, in one piece or without its openings
function wallBoxes(plan, w, whole = false) {
  const [a, b] = wallSpan(plan, w), out = [];
  let from = a;
  for (const g of whole ? [] : w.gaps.slice().sort((p, q) => p.from - q.from)) { if (g.from - from > WALL_NEAR) out.push(stripBox(w.flat, [from, g.from], wallBand(w))); from = g.to; }
  if (b - from > WALL_NEAR) out.push(stripBox(w.flat, [from, b], wallBand(w)));
  return out;
}
// how much two boxes share each way: above 0 they overlap, 0 they touch, below 0 they are apart
const shareX = (a, b) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), shareY = (a, b) => Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
const solidsTouch = (a, b) => { const x = shareX(a, b), y = shareY(a, b); return x > -WALL_NEAR && y > -WALL_NEAR && (x > WALL_NEAR || y > WALL_NEAR); };
const wallsTouch = (plan, a, b) => wallBoxes(plan, a).some(p => wallBoxes(plan, b).some(q => solidsTouch(p, q)));
// does solid wall (not an opening) of w lie right across this stretch?
function wallCovers(plan, w, [a, b]) {
  const [lo, hi] = wallSpan(plan, w);
  return lo <= a + WALL_NEAR && hi >= b - WALL_NEAR && !w.gaps.some(g => g.from < b - WALL_NEAR && g.to > a + WALL_NEAR);
}

/* ---------- joins ---------- */
// Free ends that lie on a wall across them become that wall's. At a corner drawn only to the middle of the walls, both ends join.
// Returns how many were joined
function joinEnds(plan, only = plan.walls) {
  let n = 0;
  for (const w of only) for (const k of [0, 1]) {
    if (w.ends[k].wall !== undefined) continue;
    const at = w.ends[k].at, [a, b] = wallBand(w);
    for (const o of plan.walls) {
      if (o.flat === w.flat || o.id === w.ends[1 - k].wall || at < wallBand(o)[0] - WALL_NEAR || at > wallBand(o)[1] + WALL_NEAR) continue;
      if (wallCovers(plan, o, [a, b])) { w.ends[k] = { wall: o.id }; n++; break; }
      const c = [0, 1].find(c => o.ends[c].wall === undefined && o.ends[c].at >= a - WALL_NEAR && o.ends[c].at <= b + WALL_NEAR && o.ends[1 - c].wall !== w.id);
      if (c === undefined) continue;
      const was = [w.ends[k], o.ends[c]];
      w.ends[k] = { wall: o.id }; o.ends[c] = { wall: w.id };
      if (wallCovers(plan, o, [a, b]) && wallCovers(plan, w, wallBand(o))) { n += 2; break; }
      [w.ends[k], o.ends[c]] = was;
    }
  }
  return n;
}
// Take a wall away. What was joined to it stays where it is, with a free end
function takeWall(plan, id) {
  const spans = new Map(plan.walls.map(w => [w.id, wallSpan(plan, w)]));
  for (const w of plan.walls) w.ends.forEach((e, k) => { if (e.wall === id) w.ends[k] = { at: spans.get(w.id)[k] }; });
  plan.walls = plan.walls.filter(w => w.id !== id);
}
// What is wrong with a plan of walls, in words for a programmer. Empty when it holds together
function wallFaults(plan) {
  const out = [], ids = new Set(plan.walls.map(w => w.id));
  if (ids.size !== plan.walls.length) out.push('two walls with one id');
  for (const w of plan.walls) {
    if (![w.at, w.t].every(Number.isFinite) || !(w.t > 0)) out.push(w.id + ': not a number');
    else if (w.ends.some(e => (e.wall === undefined ? !Number.isFinite(e.at) : !ids.has(e.wall) || wallById(plan, e.wall).flat === w.flat))) out.push(w.id + ': an end that belongs to nothing');
    else if (w.gaps.some(g => !Number.isFinite(g.from) || !(g.to > g.from))) out.push(w.id + ': an opening that is not one');
  }
  for (const b of plan.blocks) if (![b.x, b.y].every(Number.isFinite) || !(b.w > 0) || !(b.d > 0)) out.push('a block that is not one');
  if (out.length) return out;
  for (const w of plan.walls) {
    const [a, b] = wallSpan(plan, w), [p, q] = wallInside(plan, w);
    if (!(b - a > WALL_NEAR) || !(q - p > -WALL_NEAR)) out.push(w.id + ': no length');
    for (const g of w.gaps) if (g.from < a - WALL_NEAR || g.to > b + WALL_NEAR) out.push(w.id + ': an opening past its end');
    for (const e of w.ends) if (e.wall !== undefined && !wallCovers(plan, wallById(plan, e.wall), wallBand(w))) out.push(w.id + ': come away from ' + e.wall);
  }
  return out;
}

/* ---------- moving ---------- */
// Walls side by side or end to end are one lump of wall: they go together
function wallPack(plan, id) {
  const pack = [wallById(plan, id)];
  for (const w of pack) for (const o of plan.walls) if (o.flat === w.flat && !pack.includes(o) && wallsTouch(plan, w, o)) pack.push(o);
  return pack;
}
// keeps the least of the limits it is told, and what set it
function leastRoom() {
  const r = { room: Infinity, stop: null, limit(v, what) { v = Math.max(0, v); if (v < r.room) { r.room = v; r.stop = what; } } };
  return r;
}
/* How far these walls can go across themselves, one way (dir 1 or -1), before something would come apart, get too short or be
   run into: { room, stop }. `stop` is the wall's id, or the block, in the way, so that it can be lit up */
function wallRoom(plan, pack, dir) {
  const inPack = new Set(pack.map(w => w.id)), f = dir > 0 ? 1 : 0, r = leastRoom(), { limit } = r;   // f: which side is in front
  const ahead = (a, b) => (dir > 0 ? b - a : a - b);   // from a on to b, the way we are going
  for (const p of pack) {
    const span = wallSpan(plan, p), front = wallBand(p)[f], back = wallBand(p)[1 - f], solid = wallBoxes(plan, p);
    const beside = ([a, b]) => Math.min(span[1], b) - Math.max(span[0], a) > WALL_NEAR;
    for (const o of plan.walls) {
      if (inPack.has(o.id)) continue;
      const oSpan = wallSpan(plan, o), oBand = wallBand(o);
      if (o.flat === p.flat) {   // one alongside, further on
        if (beside(oSpan) && ahead(back, oBand[1 - f]) > 0) limit(ahead(front, oBand[1 - f]) - WALL_LEAST, o.id);
        continue;
      }
      const onP = o.ends.map(e => e.wall === p.id), goes = o.ends.map(e => e.wall !== undefined && inPack.has(e.wall));
      const touches = p.ends.some(e => e.wall === o.id) || wallsTouch(plan, p, o);
      if (touches) {
        // p slides along o: it stays on it, and off its openings
        if (!goes[f]) limit(ahead(front, oSpan[f]), o.id);
        for (const g of o.gaps) if (ahead(front, g[f ? 'from' : 'to']) > -WALL_NEAR) limit(ahead(front, g[f ? 'from' : 'to']), o.id);
        if (onP[1 - f]) {   // o's near end comes along, so o gets shorter
          const [a, b] = wallInside(plan, o);
          if (!goes[f]) limit(b - a - WALL_LEAST, o.id);
          limitPull(plan, o, 1 - f, inPack, limit);
        }
      } else if (beside(oBand) && ahead(back, oSpan[1 - f]) > 0) limit(ahead(front, oSpan[1 - f]) - WALL_LEAST, o.id);   // the end of a wall that stands in the way
    }
    for (const b of plan.blocks) {
      const q = blockBox(b), [along, side] = p.flat ? [[q.x0, q.x1], [q.y0, q.y1]] : [[q.y0, q.y1], [q.x0, q.x1]];
      if (solid.some(s => solidsTouch(s, q))) limit(0, b);   // painted onto it: it would be left behind
      else if (beside(along) && ahead(back, side[1 - f]) > 0) limit(ahead(front, side[1 - f]) - WALL_LEAST, b);
    }
  }
  return r;
}
// What a wall must keep hold of when its end k (0 start, 1 end) is drawn in: the walls and blocks on it, and its openings.
// `but` are walls that move along with that end
function limitPull(plan, w, k, but, limit) {
  const far = wallSpan(plan, w)[k], near = wallInside(plan, w)[k], inner = k ? -1 : 1;
  const others = [...plan.walls.filter(o => o !== w && !but.has(o.id)).map(o => ({ what: o.id, boxes: wallBoxes(plan, o) })), ...plan.blocks.map(b => ({ what: b, boxes: [blockBox(b)] }))];
  const solid = wallBoxes(plan, w);
  for (const g of w.gaps) limit((g[k ? 'to' : 'from'] - near) * inner, w.id);
  for (const o of others) for (const b of o.boxes) if (solid.some(s => solidsTouch(s, b))) limit(((w.flat ? [b.x0, b.x1] : [b.y0, b.y1])[k] - far) * inner, o.what);
}
/* Move a wall across itself to `to` metres. It goes as far as it can and says what stopped it.
   Only it moves, with any wall that is one lump with it. Walls that end on it get longer or shorter: `changed` */
function moveWall(plan, id, to) {
  const w = wallById(plan, id), want = w ? to - w.at : NaN;
  if (!Number.isFinite(want) || Math.abs(want) < 5e-4) return { at: w ? w.at : NaN, moved: 0, stop: null, changed: [] };
  const pack = wallPack(plan, id), dir = Math.sign(want), changed = wallsChangedBy(plan, id), { room, stop } = wallRoom(plan, pack, dir);
  // stopped short, it is down to the millimetre and never past what stops it
  const far = Math.abs(want) <= room + WALL_NEAR ? Math.abs(want) : Math.floor(room * 1000 + 1e-3) / 1000;
  if (far > 0) for (const p of pack) p.at = Math.round((p.at + dir * far) * 1e6) / 1e6;
  return { at: w.at, moved: far > 0 ? dir * far : 0, stop: far < Math.abs(want) - WALL_NEAR ? stop : null, changed: far > 0 ? changed : [] };
}
// the walls that get longer or shorter when this one moves, to show before it happens
function wallsChangedBy(plan, id) {
  const pack = new Set(wallPack(plan, id).map(w => w.id));
  return plan.walls.filter(w => w.ends.filter(e => pack.has(e.wall)).length === 1).map(w => w.id);
}
// how far a free end can go
function endRoom(plan, w, k, dir) {
  const r = leastRoom(), at = w.ends[k].at, [a, b] = wallInside(plan, w), box = wallBoxes(plan, w, true)[0];
  if ((dir > 0) !== !!k) { r.limit(b - a - WALL_LEAST, w.id); limitPull(plan, w, k, new Set(), r.limit); return r; }
  for (const o of [...plan.walls.filter(o => o !== w).map(o => ({ what: o.id, box: wallBoxes(plan, o, true)[0] })), ...plan.blocks.map(b => ({ what: b, box: blockBox(b) }))]) {
    const [p, q] = w.flat ? [o.box.x0, o.box.x1] : [o.box.y0, o.box.y1];
    if ((w.flat ? shareY(box, o.box) : shareX(box, o.box)) > WALL_NEAR && (k ? q > at + WALL_NEAR : p < at - WALL_NEAR)) r.limit((k ? p - at : at - q) - WALL_LEAST, o.what);
  }
  return r;
}
/* Give a wall a length, measured inside: between the faces of the walls it meets. `k` (0 start, 1 end) is the end that moves.
   Returns { length: what it got, moved: the id of the wall that moved, or null, stop } */
function setWallLength(plan, id, length, k = 1) {
  const w = wallById(plan, id);
  if (!w || !Number.isFinite(length) || length < WALL_LEAST) return { length: w ? wallLength(plan, id) : NaN, moved: null, stop: null };
  const by = (length - wallLength(plan, id)) * (k ? 1 : -1), e = w.ends[k];
  if (Math.abs(by) < 5e-4) return { length: wallLength(plan, id), moved: null, stop: null };
  if (e.wall !== undefined) {
    // both ends on one lump of wall: moving it would take the other end along
    if (wallPack(plan, e.wall).some(o => o.id === w.ends[1 - k].wall)) return { length: wallLength(plan, id), moved: null, stop: e.wall };
    const other = wallById(plan, e.wall), r = moveWall(plan, other.id, other.at + by);
    return { length: wallLength(plan, id), moved: r.moved ? other.id : null, stop: r.stop };
  }
  const { room, stop } = endRoom(plan, w, k, Math.sign(by)), far = Math.abs(by) <= room + WALL_NEAR ? Math.abs(by) : Math.floor(room * 1000 + 1e-3) / 1000;
  if (far > 0) e.at = Math.round((e.at + Math.sign(by) * far) * 1e6) / 1e6;
  return { length: wallLength(plan, id), moved: far > 0 ? id : null, stop: far < Math.abs(by) - WALL_NEAR ? stop : null };
}

/* ---------- painted squares, there and back ---------- */
/* The squares that walls take on a floor { cols, rows, cellSize }: a square belongs to a wall when its middle is in it. A wall thinner than
   that still takes one square, and a joined end reaches the squares of the wall it meets, so no wall is lost or opens up on coarse squares */
function paintWalls(plan, { cols, rows, cellSize: cs }) {
  const out = new Uint8Array(cols * rows), first = v => Math.ceil(v / cs - 0.5 - 1e-6), square = v => Math.floor(v / cs + 1e-6);
  const across = w => { const [a, b] = wallBand(w).map(first); return b > a ? [a, b] : [square(w.at), square(w.at) + 1]; };
  const fill = (flat, [a, b], [c, d]) => {
    const [x0, x1, y0, y1] = flat ? [a, b, c, d] : [c, d, a, b];
    for (let y = Math.max(0, y0); y < Math.min(rows, y1); y++) for (let x = Math.max(0, x0); x < Math.min(cols, x1); x++) out[y * cols + x] = 1;
  };
  for (const w of plan.walls) {
    const span = wallSpan(plan, w), [a, b] = [0, 1].map(k => (w.ends[k].wall === undefined ? first(span[k]) : across(wallById(plan, w.ends[k].wall))[k])), band = across(w);
    let from = a;
    for (const g of w.gaps.slice().sort((p, q) => p.from - q.from)) { fill(w.flat, [from, first(g.from)], band); from = Math.max(from, first(g.to)); }
    fill(w.flat, w.gaps.length || b > a ? [from, b] : [square(span[0]), square(span[0]) + 1], band);
  }
  for (const k of plan.blocks) fill(true, [first(k.x), Math.max(first(k.x) + 1, first(k.x + k.w))], [first(k.y), Math.max(first(k.y) + 1, first(k.y + k.d))]);
  return out;
}
// the squares marked in `want` as few boxes: runs of a row, joined with the same run in the row above
function blocksFrom(want, cols, rows, cs) {
  const out = [];
  let above = new Map();
  for (let y = 0; y < rows; y++) {
    const now = new Map();
    for (let x = 0; x < cols; x++) {
      if (!want[y * cols + x]) continue;
      const a = x;
      while (x < cols && want[y * cols + x]) x++;
      const key = a + ',' + x, b = above.get(key) || { x: a, y, w: x - a, d: 0 };
      if (!b.d) out.push(b);
      b.d++; now.set(key, b);
    }
    above = now;
  }
  return out.map(b => ({ x: b.x * cs, y: b.y * cs, w: b.w * cs, d: b.d * cs }));
}
/* Read the painted walls of a floor { cols, rows, cellSize, cells } back into straight walls. Painting them again gives exactly the same
   squares: whatever is not clearly a straight wall is kept as blocks */
function readWalls({ cols, rows, cellSize: cs, cells }) {
  const N = cols * rows, on = new Uint8Array(N), most = Math.max(1, Math.floor(WALL_THICKEST / cs + 1e-6));
  for (let i = 0; i < N; i++) on[i] = cells[i] === 2 ? 1 : 0;
  // u runs along the wall and v across it, so both ways use the same code. A strip is a run and the same run in the lines after it
  const idx = (flat, u, v) => (flat ? v * cols + u : u * cols + v), strips = [], runs = new Map();
  for (const flat of [true, false]) {
    const U = flat ? cols : rows, V = flat ? rows : cols, len = new Int32Array(N);   // len: how long the run through each square is
    runs.set(flat, len);
    let above = new Map();
    for (let v = 0; v < V; v++) {
      const now = new Map();
      for (let u = 0; u < U; u++) {
        if (!on[idx(flat, u, v)]) continue;
        const a = u;
        while (u < U && on[idx(flat, u, v)]) u++;
        for (let k = a; k < u; k++) len[idx(flat, k, v)] = u - a;
        const key = a + ',' + u;
        let s = above.get(key);
        if (!s) strips.push(s = { flat, a, b: u, c: v, d: v });
        s.d = v + 1; now.set(key, s);
      }
      above = now;
    }
  }
  const each = (s, fn) => { for (let v = s.c; v < s.d; v++) for (let u = s.a; u < s.b; u++) fn(idx(s.flat, u, v)); };
  let good = strips.filter(s => {
    const long = s.b - s.a, thick = s.d - s.c;
    if (long < 2 * thick || thick > most) return false;
    let thin = 0;   // a row out of a solid lump is not a wall
    each(s, i => { if (runs.get(!s.flat)[i] <= most) thin++; });
    return thin * 2 >= long * thick;
  });
  // one that adds no square of its own is not needed
  const count = new Int32Array(N), spare = new Set();
  good.forEach(s => each(s, i => count[i]++));
  for (const s of good.slice().sort((p, q) => (p.b - p.a) - (q.b - q.a))) {
    let own = false;
    each(s, i => { if (count[i] < 2) own = true; });
    if (!own) { each(s, i => count[i]--); spare.add(s); }
  }
  good = good.filter(s => !spare.has(s));
  // pieces in line with an opening between them are one wall, unless another wall ends or passes there
  const meets = (s, u0, u1) => good.some(o => o.flat !== s.flat && o.c <= u1 && o.d >= u0 && o.a <= s.d && o.b >= s.c), widest = WALL_OPENING / cs + 1e-6;
  good.sort((p, q) => p.flat - q.flat || p.c - q.c || p.d - q.d || p.a - q.a);
  const joined = [];
  for (const s of good) {
    const l = joined[joined.length - 1], gaps = [], bits = [];
    s.gaps = [];
    let clean = !!l && l.flat === s.flat && l.c === s.c && l.d === s.d && s.a - l.b <= widest && !meets(s, l.b, s.a);
    // in between: open floor right across, or a short piece of the same wall. Anything else, and they stay two walls
    for (let u = clean ? l.b : s.a; u < s.a && clean; u++) {
      let n = 0, floor = true;
      for (let v = s.c; v < s.d; v++) { const i = idx(s.flat, u, v); n += on[i]; if (!cells[i]) floor = false; }
      const last = gaps[gaps.length - 1];
      if (n === s.d - s.c) bits.push(u);
      else if (n || !floor) clean = false;
      else if (last && last[1] === u) last[1]++;
      else gaps.push([u, u + 1]);
    }
    if (!clean) { joined.push(s); continue; }
    for (const u of bits) for (let v = s.c; v < s.d; v++) count[idx(s.flat, u, v)]++;
    l.gaps.push(...gaps); l.b = s.b;
  }
  const plan = { walls: joined.map((s, n) => ({ id: 'w' + (n + 1), flat: s.flat, at: (s.c + s.d) / 2 * cs, t: (s.d - s.c) * cs, ends: [{ at: s.a * cs }, { at: s.b * cs }],
    gaps: s.gaps.map(([a, b]) => ({ from: a * cs, to: b * cs })) })), blocks: blocksFrom(on.map((v, i) => (v && !count[i] ? 1 : 0)), cols, rows, cs) };
  // only ends that reach right through the wall they meet: joining them must not change a square
  for (const w of plan.walls) for (const k of [0, 1]) {
    const o = plan.walls.find(o => o.flat !== w.flat && o.id !== w.ends[1 - k].wall && Math.abs(wallBand(o)[k] - w.ends[k].at) < WALL_NEAR && wallCovers(plan, o, wallBand(w)));
    if (o) w.ends[k] = { wall: o.id };
  }
  // the promise above, kept whatever happens: if a square differs, all of it is blocks
  const again = paintWalls(plan, { cols, rows, cellSize: cs });
  return again.every((v, i) => v === on[i]) && !wallFaults(plan).length ? plan : { walls: [], blocks: blocksFrom(on, cols, rows, cs) };
}

/* ---------- rooms ---------- */
/* Closed loops of wall. An opening in a wall does not open the room. Each is { x0, y0, x1, y1, w, d, area, plain, walls }:
   sizes inside the walls, area without what is solid in it, plain when it is one rectangle, walls the ids round it */
function wallRooms(plan) {
  const solid = [...plan.walls.map(w => ({ id: w.id, ...wallBoxes(plan, w, true)[0] })), ...plan.blocks.map(b => ({ id: null, ...blockBox(b) }))];
  const lines = (p, q) => { const l = solid.flatMap(b => [b[p], b[q]]).sort((a, b) => a - b), out = []; for (const v of l) if (!out.length || v - out[out.length - 1] > WALL_NEAR) out.push(v); return out; };
  const X = lines('x0', 'x1'), Y = lines('y0', 'y1'), nx = X.length - 1, ny = Y.length - 1;
  if (nx < 1 || ny < 1) return [];
  const near = (l, v) => { let a = 0, b = l.length - 1; while (a < b) { const m = (a + b) >> 1; if (l[m] < v - 2 * WALL_NEAR) a = m + 1; else b = m; } return a; };
  const who = new Int32Array(nx * ny).fill(-1);
  solid.forEach((b, n) => { for (let y = near(Y, b.y0); y < near(Y, b.y1); y++) for (let x = near(X, b.x0); x < near(X, b.x1); x++) if (who[y * nx + x] < 0) who[y * nx + x] = n; });
  const seen = new Uint8Array(nx * ny), out = [];
  for (let i = 0; i < nx * ny; i++) {
    if (seen[i] || who[i] >= 0) continue;
    const q = [i], walls = new Set(), pillars = new Set(), r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, area: 0 };
    let open = false;
    seen[i] = 1;
    for (const c of q) {
      const x = c % nx, y = (c - x) / nx;
      r.x0 = Math.min(r.x0, X[x]); r.x1 = Math.max(r.x1, X[x + 1]); r.y0 = Math.min(r.y0, Y[y]); r.y1 = Math.max(r.y1, Y[y + 1]);
      r.area += (X[x + 1] - X[x]) * (Y[y + 1] - Y[y]);
      for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (a < 0 || b < 0 || a >= nx || b >= ny) { open = true; continue; }
        const k = b * nx + a, s = solid[who[k]];
        if (s) (s.id === null ? pillars : walls).add(s.id === null ? s : s.id);
        else if (!seen[k]) { seen[k] = 1; q.push(k); }
      }
    }
    if (open) continue;
    let taken = 0;
    for (const s of pillars) taken += Math.max(0, shareX(s, r)) * Math.max(0, shareY(s, r));
    r.w = r.x1 - r.x0; r.d = r.y1 - r.y0;
    out.push({ ...r, plain: Math.abs(r.area + taken - r.w * r.d) < 1e-4, walls: [...walls] });
  }
  return out.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
}
