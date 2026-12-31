/* ===================== THE WHOLE SITE COUNTS =====================
   Going into a building or a bay changes what is on the screen, never what is true. Each building keeps its own floor, so
   what reaches over the edge of one floor is worked out here, in metres on the site, and handed to the floor that is open.
   Walls, buildings and solid obstacles stop an exclusion zone; a doorway lets it through.
   Floors at ground level can reach each other. Upper storeys are left out: the drawing has no heights yet. */
/* Every floor at ground level: { s, name, area, x, y, q, at, back }. The site itself has no name.
   Buildings can be turned (24d-turned.js), so all of this is worked out in the frame of the floor that is open, `here`: metres on
   the site, turned about the middle of its building until its walls are square. `at` takes metres on a floor into that frame and `back`
   the other way. `q` is how many degrees the floor is turned in it; without any, x, y is where its corner is */
function groundFloors(here = state) {
  const root = siteState(), cs = root.grid.cellSize, out = [{ s: root, name: '', area: null, ux: 0, uy: 0 }];
  for (const p of root.places || []) {
    const a = areaOnSite(p.area), f = p.storeys[0];
    if (a && f) out.push({ s: f.s, name: placeName(a), area: a, ox: f.ox, oy: f.oy, ux: a.x * cs - f.ox, uy: a.y * cs - f.oy });
  }
  const own = (out.find(f => f.s === here) || out[0]).area, mid = a => midOf(a).map(v => v * cs);
  const frame = own && own.turn ? { to: p => turnPoint(p, mid(own), -own.turn), from: p => turnPoint(p, mid(own), own.turn) } : { to: p => p, from: p => p };
  for (const f of out) {
    const turn = (f.area && f.area.turn) || 0, m = turn && mid(f.area);
    f.m = cs;   // the site's squares, kept here: siteState() is not to be asked while another floor stands in for the open one
    f.q = cleanTurn(turn - ((own && own.turn) || 0));
    f.site = (x, y) => { const p = [f.ux + x, f.uy + y]; return turn ? turnPoint(p, m, turn) : p; };
    if (f.q) {
      f.at = (x, y) => frame.to(f.site(x, y));
      f.back = (x, y) => { const p = frame.from([x, y]), u = turn ? turnPoint(p, m, -turn) : p; return [u[0] - f.ux, u[1] - f.uy]; };
      f.x = f.y = 0;
    } else {
      [f.x, f.y] = f.area === own ? [f.ux, f.uy] : frame.to(f.site(0, 0));
      f.at = (x, y) => [f.x + x, f.y + y]; f.back = (x, y) => [x - f.x, y - f.y];
    }
  }
  return out;
}
// boxes in metres on a turned floor, as small upright boxes in the frame: those whose middle is in one of them
const SKEW_STEP = 0.25;
function turnedBoxes(f, boxes, fine) {
  const s = Math.min(fine, SKEW_STEP), out = new Map();
  for (const b of boxes) {
    const [x0, y0, x1, y1] = polyRound(boxPoly([b.x0, b.y0, b.x1, b.y1]).map(p => f.at(...p)));
    for (let j = Math.floor(y0 / s); j * s < y1; j++) for (let i = Math.floor(x0 / s); i * s < x1; i++) {
      const k = i + ',' + j;
      if (out.has(k)) continue;
      const [x, y] = f.back((i + 0.5) * s, (j + 0.5) * s);
      if (x >= b.x0 && y >= b.y0 && x < b.x1 && y < b.y1) out.set(k, { x0: i * s, y0: j * s, x1: (i + 1) * s, y1: (j + 1) * s, i: [i, j], c: b.c });
    }
  }
  return [...out.values()];
}
const boundsAt = (f, b) => { const [x0, y0, x1, y1] = polyRound(boxPoly([b.x0, b.y0, b.x1, b.y1]).map(p => f.at(...p))); return { x0, y0, x1, y1 }; };
// the building's own box, in metres on its floor
const homeOf = f => ({ x0: f.ox, y0: f.oy, x1: f.ox + f.area.w * f.m, y1: f.oy + f.area.h * f.m });
const inHome = (f, x, y) => { const [u, v] = f.back(x, y), h = homeOf(f); return u >= h.x0 && v >= h.y0 && u < h.x1 && v < h.y1 && ownSpot(f, u, v); };
// in an L or a T, not in the corner that is left out (metres on its floor)
const ownSpot = (f, u, v) => !f.area.cut || notCut(f.area, f.area.x + (u - f.ox) / f.m, f.area.y + (v - f.oy) / f.m);
// how far in from its nearest outside wall, in metres. Less than 0 outside it
function depthIn(f, u, v) {
  const h = homeOf(f);
  if (!f.area.cut) return Math.min(u - h.x0, v - h.y0, h.x1 - u, h.y1 - v);
  const inside = u >= h.x0 && v >= h.y0 && u < h.x1 && v < h.y1 && ownSpot(f, u, v), x = (u - f.ox) / f.m, y = (v - f.oy) / f.m;
  const d = Math.min(...areaEdges(f.area).map(({ a, b }) => Math.hypot(x - between(x, Math.min(a[0], b[0]), Math.max(a[0], b[0])), y - between(y, Math.min(a[1], b[1]), Math.max(a[1], b[1])))));
  return (inside ? d : -d) * f.m;
}
// Does a wall stand at this spot on the site? A building with an inside answers with its own walls and doors
function wallsOnSite(floors) {
  const root = siteState(), cs = root.grid.cellSize, stops = floors.map(f => withFloor(f.s, () => wallStops()));
  const solid = solidAreas(root.traffic).filter(a => !placeOf(a.id)), out = floors[0];
  const at = (n, x, y) => { const f = floors[n], c = f.s.grid.cellSize, [u, v] = f.back(x, y); return withFloor(f.s, () => stops[n](Math.floor(u / c), Math.floor(v / c))); };
  return (x, y) => {
    for (let n = 1; n < floors.length; n++) { const a = floors[n].area; if (inHome(floors[n], x, y)) { if (at(n, x, y)) return true; if (a.kind === 'building') return false; } }
    const [u, v] = out.back(x, y);
    if (solid.some(a => inArea(a, u / cs, v / cs))) return true;
    const X = Math.floor(u / cs), Y = Math.floor(v / cs), k = Y * root.grid.cols + X;
    return X >= 0 && Y >= 0 && X < root.grid.cols && Y < root.grid.rows && root.grid.cells[k] === 2 && at(0, x, y);
  };
}
// How far something reaches across floors ('danger' its exclusion zone, 'room' its space to keep clear), cut off by every wall in
// its way, in squares as fine as the finest floor has. `c` is the square of its own floor each one is in
function zoneOnSite(f, i, posMap, { fine, wall }, kind = 'danger') {
  const cs = f.s.grid.cellSize, p = posMap ? posMap[i.id] : i, ro = shapeOf(i, p), n = Math.max(ro.polys ? 4 : 1, Math.min(10, Math.ceil(cs / fine - 0.01))), s = cs / n;
  const split = l => l.flatMap(([a, b]) => Array.from({ length: n * n }, (_, k) => [a * n + k % n, b * n + Math.floor(k / n)]));
  const X = f.x + p.x * cs, Y = f.y + p.y * cs;
  return core.clipReach({ cells: split(ro.cells), danger: split(ro[kind]) }, 0, 0, (a, b) => wall(X + (a + 0.5) * s, Y + (b + 0.5) * s))
    .map(([a, b]) => ({ x0: X + a * s, y0: Y + b * s, x1: X + (a + 1) * s, y1: Y + (b + 1) * s, i: [a, b], c: [p.x + Math.floor(a / n), p.y + Math.floor(b / n)] }));
}
// the same boxes drawn up to the true body of a thing whose squares have their corner at X, Y, and moved as far as it stands off them
function drawnUp(boxes, sh, ro, off, X, Y, cs, kind) {
  const at = boxes.map(b => [(b.x0 - X) / cs, (b.y0 - Y) / cs, (b.x1 - X) / cs, (b.y1 - Y) / cs]), OX = X + off[0] * cs, OY = Y + off[1] * cs;
  return (kind === 'room' ? hugRoom : hug)(sh, ro, at).map((q, k) => ({ x0: OX + q[0] * cs, y0: OY + q[1] * cs, x1: OX + q[2] * cs, y1: OY + q[3] * cs, i: boxes[k].i, c: boxes[k].c }));
}
// What stands on a floor and how far it reaches, as boxes in metres on the site. `span` is the box round all of it before any wall
// is looked at. The rest is worked out only when it is asked for, as most things are nowhere near another floor
// `bySquares` as in checkLayout. `squares` is the same thing by its squares
function footprints(f, posMap, how, bySquares = false) {
  return withFloor(f.s, () => f.s.instances.filter(i => (posMap ? posMap[i.id] : i.placed)).map(i => (f.q ? new TurnedFootprint(new Footprint({ ...f, x: 0, y: 0 }, i, posMap, { ...how, wall: (x, y) => how.wall(...f.at(x, y)) }, bySquares), f) : new Footprint(f, i, posMap, how, bySquares))));
}
// the same of something on a floor that is turned in the frame. `own` is it on its own floor
class TurnedFootprint {
  constructor(own, f) { this.own = own; this.f = f; this.id = own.id; this.wall = own.wall; this.kept = {}; this.span = boundsAt(f, own.span); }
  once(k, fn) { return this.kept[k] || (this.kept[k] = fn()); }
  part(k) { return this.once(k, () => turnedBoxes(this.f, this.own[k], this.own.how.fine)); }
  get name() { return this.own.name; }
  get spot() { return boundsAt(this.f, this.own.spot); }
  get squares() { return this.own.squares === this.own ? this : this.once('squares', () => new TurnedFootprint(this.own.squares, this.f)); }
  get body() { return this.part('body'); }
  get danger() { return this.part('danger'); }
  get room() { return this.part('room'); }
}
// where something stands, said the same from whichever floor is open
const spotMark = o => { const s = (o.own || o).spot, f = o.f, [x, y] = f.q ? [0, 0] : [f.x, f.y]; return { x0: s.x0 - x + f.ux, y0: s.y0 - y + f.uy, x1: s.x1 - x + f.ux, y1: s.y1 - y + f.uy }; };
const roundRots = new WeakMap();   // for each turn of a kind of thing, the box round it and all it reaches
function roundRot(ro) {
  const had = roundRots.get(ro);
  if (had) return had;
  let [x0, y0, x1, y1] = ro.polys ? endsOf(ro.cells) : [0, 0, ro.w, ro.h];
  for (const l of [ro.danger, ro.room]) for (const [x, y] of l) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x >= x1) x1 = x + 1; if (y >= y1) y1 = y + 1; }
  const out = [x0, y0, x1, y1];
  roundRots.set(ro, out);
  return out;
}
class Footprint {
  constructor(f, i, posMap, how, bySquares) {
    const t = typeOf(i), p = posMap ? posMap[i.id] : i, ro = shapeOf(i, p), cs = f.s.grid.cellSize, sh = trueShape(t, ro), off = bySquares ? NOT_OFF : offSquares(i, t, p);
    const [a, b, c, d] = roundRot(ro), X = f.x + p.x * cs, Y = f.y + p.y * cs, [l, u] = [off[0] * cs, off[1] * cs];
    this.id = i.id; this.wall = t.placement === 'wall'; this.f = f; this.i = i; this.posMap = posMap; this.how = how;
    this.t = t; this.p = p; this.ro = ro; this.sh = sh; this.off = off; this.X = X; this.Y = Y; this.kept = {};
    this.plain = bySquares || (!ro.polys && sh.whole && !sh.reach && off === NOT_OFF);
    this.span = { x0: X + a * cs + Math.min(0, l), y0: Y + b * cs + Math.min(0, u), x1: X + c * cs + Math.max(0, l), y1: Y + d * cs + Math.max(0, u) };
  }
  once(k, fn) { return this.kept[k] || (this.kept[k] = withFloor(this.f.s, fn)); }
  // the box round its squares
  get spot() { const cs = this.f.s.grid.cellSize; if (this.ro.polys) { const [a, b, c, d] = this.ro.round; return { x0: this.X + a * cs, y0: this.Y + b * cs, x1: this.X + c * cs, y1: this.Y + d * cs }; } return { x0: this.X, y0: this.Y, x1: this.X + this.ro.w * cs, y1: this.Y + this.ro.h * cs }; }
  get squares() { return this.plain || this.ro.polys || this.off !== NOT_OFF ? this : this.once('squares', () => new Footprint(this.f, this.i, this.posMap, this.how, true)); }
  get name() { return withFloor(this.f.s, () => nameOf(this.i)); }
  // its body, a piece for each square it is on
  get body() {
    return this.once('body', () => {
      const { f, p, t, ro, off } = this, cs = f.s.grid.cellSize, inSite = ([a, b, c, d], q) => ({ x0: f.x + a * cs, y0: f.y + b * cs, x1: f.x + c * cs, y1: f.y + d * cs, c: q });
      if (this.plain) return cellsOf(this.i, 'cells', this.posMap).map(([x, y]) => inSite([x, y, x + 1, y + 1], [x, y]));
      return bodyBoxes({ t, ro, x: p.x, y: p.y, off }).flatMap(b => squaresIn([b]).map(([x, y]) => inSite([Math.max(b[0], x), Math.max(b[1], y), Math.min(b[2], x + 1), Math.min(b[3], y + 1)], [x, y])));
    });
  }
  zone(kind) {
    if (!this.ro[kind].length) return [];
    return this.once(kind, () => {
      const l = this.squares === this ? zoneOnSite(this.f, this.i, this.posMap, this.how, kind) : this.squares.zone(kind);
      // at an angle: the fine squares whose middle is in its outline
      if (this.ro.polys && !this.plain) { const cs = this.f.s.grid.cellSize; return l.filter(b => !fromPolys(this.ro.polys[kind], ((b.x0 + b.x1) / 2 - this.X) / cs, ((b.y0 + b.y1) / 2 - this.Y) / cs)); }
      return this.plain || !l.length ? l : drawnUp(l, this.sh, this.ro, this.off, this.X, this.Y, this.f.s.grid.cellSize, kind);
    });
  }
  get danger() { return this.zone('danger'); }
  get room() { return this.zone('room'); }
}
// the ground a floor covers, and whether something on floor `f` could reach floor `to` at all: nothing does that stays inside its own building
const groundOf = f => boundsAt(f, { x0: 0, y0: 0, x1: f.s.grid.cols * f.s.grid.cellSize, y1: f.s.grid.rows * f.s.grid.cellSize });
const isWalled = f => !!f.area && f.area.kind === 'building';
const boxHolds = (a, b) => b.x0 >= a.x0 - 0.01 && b.y0 >= a.y0 - 0.01 && b.x1 <= a.x1 + 0.01 && b.y1 <= a.y1 + 0.01;
// `o` stands on floor f
const mayReach = (f, o, to) => share(o.span, groundOf(to)) && !(isWalled(f) && !f.area.cut && boxHolds(f.q ? homeOf(f) : boundsAt(f, homeOf(f)), (o.own || o).span));
const spanOf = l => ({ x0: Math.min(...l.map(b => b.x0)), y0: Math.min(...l.map(b => b.y0)), x1: Math.max(...l.map(b => b.x1)), y1: Math.max(...l.map(b => b.y1)) });
// touching edges do not count: a centimetre has to be shared
const share = (a, b) => a.x0 < b.x1 - 0.01 && b.x0 < a.x1 - 0.01 && a.y0 < b.y1 - 0.01 && b.y0 < a.y1 - 0.01;
// the boxes of `a` that share floor with any of `b`
function sharedBoxes(a, b) {
  if (!a.length || !b.length || !share(spanOf(a), spanOf(b))) return [];
  return a.filter(p => b.some(q => share(p, q)));
}
// the squares of a floor under these boxes, painted as one of `kinds`
function paintedUnder(f, boxes, kinds) {
  const { cols, rows, cells, cellSize: cs } = f.s.grid, out = [], seen = new Set();
  if (f.q) {   // turned: by points no more than half a square apart
    const s = Math.min(cs / 2, SKEW_STEP);
    for (const b of boxes) { const nx = Math.max(1, Math.ceil((b.x1 - b.x0) / s - 0.01)), ny = Math.max(1, Math.ceil((b.y1 - b.y0) / s - 0.01)); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const [u, v] = f.back(b.x0 + (i + 0.5) * (b.x1 - b.x0) / nx, b.y0 + (j + 0.5) * (b.y1 - b.y0) / ny), x = Math.floor(u / cs), y = Math.floor(v / cs), k = y * cols + x;
      if (x < 0 || y < 0 || x >= cols || y >= rows || seen.has(k) || !kinds.includes(cells[k])) continue;
      seen.add(k); out.push([x, y]);
    } }
    return out;
  }
  for (const b of boxes) for (let y = Math.floor((b.y0 - f.y) / cs + 0.02); y < (b.y1 - f.y) / cs - 0.02; y++) for (let x = Math.floor((b.x0 - f.x) / cs + 0.02); x < (b.x1 - f.x) / cs - 0.02; x++) {
    const k = y * cols + x;
    if (x < 0 || y < 0 || x >= cols || y >= rows || seen.has(k) || !kinds.includes(cells[k])) continue;
    seen.add(k); out.push([x, y]);
  }
  return out;
}
// the floor at ground level that this spot is on: a building's own, or the site
const floorOn = (all, x, y) => all.find(f => { if (!isWalled(f)) return false; const [u, v] = f.back(x, y); return share({ x0: u, y0: v, x1: u + 0.02, y1: v + 0.02 }, homeOf(f)) && ownSpot(f, u, v); }) || all[0];
// the open floor and the others it can reach, or null when there is only one
function floorsAround() {
  if (!(siteState().places || []).length) return null;
  const all = groundFloors(), here = all.find(f => f.s === state);
  return here ? { here, all, others: all.filter(f => f !== here), how: { fine: Math.min(...all.map(f => f.s.grid.cellSize)), wall: wallsOnSite(all) } } : null;
}
/* What the open floor has to know about the others, the same rules as on one floor. `add` is checkLayout's own */
function reachIssues(add, posMap = null, bySquares = false) {
  const near = floorsAround();
  if (!near) return;
  const mine = footprints(near.here, posMap, near.how, bySquares), at = l => l.map(b => b.c);
  // by true sizes, and only where the squares meet too: drawn up to the body, the side of a zone comes in a little in front of the thing
  const meet = (i, a, o, b) => { const l = sharedBoxes(i.squares[a], o.squares[b]); return l.length && (i.squares !== i || o.squares !== o) ? sharedBoxes(i[a], o[b]) : l; };
  const painted = (f, o) => { const l = paintedUnder(f, o.danger, [3, 4]); if (o.squares === o || !l.length) return l; const was = new Set(paintedUnder(f, o.squares.danger, [3, 4]).map(String)); return l.filter(q => was.has(String(q))); };
  for (const f of near.others) {
    const where = f.name ? `in ${f.name}` : 'out on the site';
    for (const o of footprints(f, null, near.how, bySquares)) {
      for (const i of mine) {
        if (!share(i.span, o.span)) continue;
        const inTheirs = meet(i, 'body', o, 'danger'), inMine = meet(i, 'danger', o, 'body'), both = i.wall || o.wall ? [] : meet(i, 'body', o, 'body');
        if (inTheirs.length && i.wall) add('reach-door:' + o.id, [i.id], `${i.name} opens into the exclusion zone of ${o.name}, ${where}.`, 'warning', at(inTheirs));
        else if (inTheirs.length) add('reach-in:' + o.id, [i.id], `${i.name} is inside the exclusion zone of ${o.name}, ${where}.`, 'error', at(inTheirs));
        if (inMine.length && !o.wall) add('reach-out:' + o.id, [i.id], `${o.name}, ${where}, is inside ${i.name}'s exclusion zone.`, 'error', at(inMine));
        if (both.length) { add('reach-on:' + o.id, [i.id], `${i.name} is in the same spot as ${o.name}, ${where}.`, 'error', at(both)); continue; }
        // space to keep clear, through a doorway
        const needed = i.wall ? [] : meet(i, 'body', o, 'room'), taken = o.wall ? [] : meet(i, 'room', o, 'body');
        if (needed.length) add('reach-room:' + o.id, [i.id], `${i.name} is in the space ${o.name}, ${where}, needs kept clear.`, 'error', at(needed));
        // two that only share a square: the one is said in place of the other
        if (taken.length && !(needed.length && sharedBoxes(i.squares.body, o.squares.body).length)) add('reach-need:' + o.id, [i.id], `${o.name}, ${where}, is in the space ${i.name} needs kept clear.`, 'error', at(taken));
      }
      const walked = mayReach(f, o, near.here) ? painted(near.here, o) : [];
      if (walked.length) add('reach-walk:' + o.id, [], `The exclusion zone of ${o.name}, ${where}, covers a walkway or keep-clear floor here.`, 'warning', walked);
    }
    for (const i of mine) {
      if (!mayReach(near.here, i, f)) continue;
      const out = painted(f, i);
      if (out.length) add('reach-floor:' + f.name, [i.id], `${i.name}'s exclusion zone covers a walkway or keep-clear floor ${where}.`, 'warning', at(i.danger.filter(b => paintedUnder(f, [b], [3, 4]).length)));
    }
  }
}
// what stands on the other floors and could reach the open one
const reachers = (near, bySquares) => near.others.flatMap(f => footprints(f, null, near.how, bySquares).filter(o => mayReach(f, o, near.here)).map(o => ({ f, o })));
// squares of the open floor that something on another floor reaches over. Whatever finds a spot by itself goes by whole squares, and keeps off them
function reachedSquares() {
  const near = floorsAround(), cols = state.grid.cols;
  if (!near) return [];
  return reachers(near, true).flatMap(({ o }) => paintedUnder(near.here, o.danger.concat(o.room), [1]).map(([x, y]) => y * cols + x));
}
// Is there real floor on the far side of a doorway, where the open floor has none? Answers for one of its squares, or null
// when no other floor is near. All of the square has to be floor
function floorBeyond() {
  const near = floorsAround();
  if (!near) return null;
  const { here, all, how } = near, cs = state.grid.cellSize, n = Math.max(1, Math.min(10, Math.ceil(cs / how.fine - 0.01))), s = cs / n;
  const real = (x, y) => {
    const f = floorOn(all, x, y), g0 = f.s.grid, [u, v] = f.back(x, y), a = Math.floor(u / g0.cellSize), b = Math.floor(v / g0.cellSize);
    return f !== here && a >= 0 && b >= 0 && a < g0.cols && b < g0.rows && !!g0.cells[b * g0.cols + a] && !how.wall(x, y);
  };
  return (x, y) => { for (let k = 0; k < n * n; k++) if (!real(here.x + x * cs + (k % n + 0.5) * s, here.y + y * cs + (Math.floor(k / n) + 0.5) * s)) return false; return true; };
}
// the squares off this floor that the space round something standing on it takes up through a doorway
function roomBeyond(posMap) {
  const wide = state.instances.filter(i => typeOf(i).clear && (posMap ? posMap[i.id] : i.placed));
  const beyond = wide.length ? floorBeyond() : null, { cols, rows } = state.grid, cells = beyond && solidCells();
  return beyond ? wide.flatMap(i => cellsOf(i, 'room', posMap)).filter(([x, y]) => (x < 0 || y < 0 || x >= cols || y >= rows || cells[y * cols + x] === 0 || cells[y * cols + x] === 2) && beyond(x, y)) : [];
}
// exclusion zones that reach in from other floors, drawn like any other, with the name of what they belong to
function drawReach() {
  const near = floorsAround();
  if (!near) return;
  const { cols, rows, cellSize: cs } = state.grid, h = near.here, k = PX / cs, mk = markPx(PX), at = b => [(b.x0 - h.x) * k, (b.y0 - h.y) * k, (b.x1 - b.x0) * k, (b.y1 - b.y0) * k];
  for (const { f, o } of reachers(near)) {
    // only what lands on this floor: outside it, the picture of the surroundings shows it already
    const seen = o.danger.filter(b => paintedUnder(h, [b], [1, 3, 4]).length);
    if (!seen.length) continue;
    g.save();
    g.beginPath(); g.rect(0, 0, cols * PX, rows * PX); g.clip();
    g.fillStyle = patternFor(g, 'danger');
    for (const b of seen) g.fillRect(...at(b));
    const has = new Set(o.danger.map(b => b.i.join())), q = spanOf(seen);
    g.strokeStyle = '#dc2626'; g.lineWidth = Math.max(1.2, mk / 10); g.setLineDash([Math.max(3, mk / 3), Math.max(2, mk / 5)]);
    g.beginPath();
    for (const b of seen) {
      const [x, y, w, h] = at(b), [c, r] = b.i;
      if (!has.has(c + ',' + (r - 1))) { g.moveTo(x, y); g.lineTo(x + w, y); }
      if (!has.has(c + ',' + (r + 1))) { g.moveTo(x, y + h); g.lineTo(x + w, y + h); }
      if (!has.has((c - 1) + ',' + r)) { g.moveTo(x, y); g.lineTo(x, y + h); }
      if (!has.has((c + 1) + ',' + r)) { g.moveTo(x + w, y); g.lineTo(x + w, y + h); }
    }
    g.stroke(); g.setLineDash([]);
    if (k * Math.sqrt(seen.reduce((n, b) => n + (b.x1 - b.x0) * (b.y1 - b.y0), 0)) > 34) {
      const words = o.name + (f.name ? ', ' + f.name : ', on the site'), size = Math.max(9, Math.min(13, mk * 0.8));
      g.font = `600 ${size}px system-ui,"Segoe UI",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const w = g.measureText(words).width + 8, X = Math.max(w / 2, Math.min(cols * PX - w / 2, ((q.x0 + q.x1) / 2 - h.x) * k)), Y = Math.max(size, (q.y0 - h.y) * k - size * 0.8);   // above it, so a thing standing in it does not hide the name
      g.fillStyle = 'rgba(255,255,255,.88)'; g.fillRect(X - w / 2, Y - size * 0.75, w, size * 1.5);
      g.fillStyle = '#b91c1c'; g.fillText(words, X, Y);
    }
    g.restore();
  }
}


/* ---------- marked areas across floors ----------
   AREA_REACH in 25c-zone-rules.js says which kinds reach, and what stops them. */
// the squares of floor `to` that area `a`, marked on floor `from`, takes in
function areaReach(near, from, a, to) {
  // turned: always in the frame of the floor it is marked on, so that the answer is the same whichever is open
  if ((from.q || to.q || a.turn) && near.here.s !== from.s) {
    const kept = near.seenFrom || (near.seenFrom = new Map());
    if (!kept.has(from.s)) { const all = groundFloors(from.s); kept.set(from.s, { here: all.find(f => f.s === from.s), all, how: { fine: near.how.fine, wall: wallsOnSite(all) } }); }
    near = kept.get(from.s);
    [from, to] = [from, to].map(q => near.all.find(f => f.s === q.s));
  }
  const how = AREA_REACH[a.kind], cs = from.s.grid.cellSize, m0 = Math.max(1, siteState().grid.cellSize);
  if (!how) return [];
  const here = { x0: a.x * cs, y0: a.y * cs, x1: (a.x + a.w) * cs, y1: (a.y + a.h) * cs }, mid = midOf(a).map(v => v * cs), spun = (x, y) => (a.turn ? turnPoint([x, y], mid, a.turn) : [x, y]);
  // the area's own frame: a turn of its own comes on top of the turn of the floor it is on
  const own = a.turn ? { at: (x, y) => from.at(...spun(x, y)), back: (X, Y) => turnPoint(from.back(X, Y), mid, -a.turn) } : from, box = boundsAt(own, here), tilted = !!(from.q || a.turn), skew = tilted || !!to.q || [from, to].some(f => isWalled(f) && f.area.cut);
  const home = isWalled(from) && boundsAt(from, homeOf(from)), goal = isWalled(to) ? boundsAt(to, homeOf(to)) : groundOf(to);
  if (!share(box, goal) || (isWalled(from) && !from.area.cut && boxHolds(homeOf(from), a.turn ? boundsAt({ at: spun }, here) : here))) return [];
  const on = b => floorOn(near.all, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
  if (how === 'line' || (how === 'above' && !home)) {
    // a box drawn up against a wall often laps over it by a square: that is not meant for the other side
    const laps = skew ? lapsBy(from, here, to, own) : home ? Math.max(home.x0 - box.x0, home.y0 - box.y0, box.x1 - home.x1, box.y1 - home.y1)
      : Math.min(Math.min(box.x1, goal.x1) - Math.max(box.x0, goal.x0), Math.min(box.y1, goal.y1) - Math.max(box.y0, goal.y0));
    if (isWalled(to) || home ? laps <= m0 + (skew ? 0.2 : 0.01) : false) return [];
    const c = to.s.grid.cellSize, solid = isWalled(to) ? [] : solidAreas(to.s.traffic);
    return paintedUnder(to, tilted ? turnedBoxes(own, [here], SKEW_STEP) : [box], [1, 3, 4]).filter(([x, y]) => { const [X, Y] = to.at((x + 0.5) * c, (y + 0.5) * c); return !solid.some(b => inArea(b, x, y)) && on({ x0: X, y0: Y, x1: X, y1: Y }) === to; });
  }
  // the rest only get through a doorway, so there has to be one under the area
  for (const f of [from, to]) if (isWalled(f) && !doorwaysOf(f).some(d => share(d, box))) return [];
  const s = Math.min(cs, to.s.grid.cellSize), cells = [], danger = [];
  // only what is near the building matters: 2 m each side of its walls
  const by = (f, x, y, m) => depthIn(f, ...f.back(x, y)) >= -m;
  const mine = (x, y) => { const [u, v] = own.back(x, y); return u >= here.x0 && v >= here.y0 && u < here.x1 && v < here.y1; };
  const nx = Math.round((box.x1 - box.x0) / s), ny = Math.round((box.y1 - box.y0) / s), at = (i, j) => ({ x0: box.x0 + i * s, y0: box.y0 + j * s, x1: box.x0 + (i + 1) * s, y1: box.y0 + (j + 1) * s });
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const b = at(i, j), x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2;
    if ((isWalled(to) && !by(to, x, y, 2)) || (home && by(from, x, y, -2)) || (tilted && !mine(x, y))) continue;
    (on(b) === from && !near.how.wall(x, y) ? cells : danger).push([i, j]);
  }
  if (!cells.length || !danger.length) return [];
  const got = core.clipReach({ cells, danger }, 0, 0, (i, j) => { const b = at(i, j); return near.how.wall((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2); });
  return paintedUnder(to, got.map(([i, j]) => at(i, j)).filter(b => on(b) === to), [1, 3, 4]);
}
// how far an area marked on one floor laps over the walls between it and another: the least it goes in, either way, on the building's own floor
function lapsBy(from, here, to, own) {
  const f = isWalled(from) ? from : to, pts = [];
  for (const b of turnedBoxes(own, [here], SKEW_STEP)) {
    const [u, v] = f.back((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2), d = depthIn(f, u, v);
    if (f === from ? d < 0 : d > 0) pts.push(Math.abs(d));
  }
  return pts.length ? pts.reduce((m, d) => Math.max(m, d), 0) + SKEW_STEP / 2 : 0;
}
// the openings in a floor's walls that let things through, in metres on the site
function doorwaysOf(f) {
  return withFloor(f.s, () => { const cs = f.s.grid.cellSize; return f.s.instances.filter(i => i.placed && isDoor(typeOf(i))).map(i => {
    const ro = getRots(typeOf(i))[i.r] || getRots(typeOf(i))[0];
    return boundsAt(f, { x0: i.x * cs, y0: i.y * cs, x1: (i.x + ro.w) * cs, y1: (i.y + ro.h) * cs });
  }); });
}
// every area that reaches from one of these floors to another, with the open floor at one end: { from, a, to, on }
function areasAcross(near, { out = true } = {}) {
  const list = [], ends = f => !f.area || isWalled(f);
  if (!ends(near.here)) return list;
  for (const f of near.others.filter(ends)) for (const [from, to] of out ? [[f, near.here], [near.here, f]] : [[f, near.here]])
    for (const a of (from.s.traffic && from.s.traffic.areas) || []) { const on = areaReach(near, from, a, to); if (on.length) list.push({ from, a, to, on }); }
  return list;
}
// squares of the open floor that areas and routes on other floors need left free: the search keeps off them, as it does here
function keptAcross() {
  const near = floorsAround();
  return near ? areasAcross(near, { out: false }).filter(q => KEPT_KINDS.includes(q.a.kind)).flatMap(q => q.on)
    .concat(doorWays(near).filter(w => w.to === near.here).flatMap(w => paintedUnder(w.to, w.parts, [1, 3, 4]))) : [];
}
// Routes that end at a shared door and are not carried on: { from, to, route, end, door, way }. `way` is the floor just past the
// door that whatever comes through needs, as wide as the route, no wider than the door, and as deep as the route is wide
function doorWays(near) {
  const root = near.all[0], m = root.s.grid.cellSize, out = [], routesOf = f => (f.s.traffic && f.s.traffic.routes) || [];
  for (const f of near.all) {
    if (!isWalled(f) || (f !== near.here && root !== near.here) || (!routesOf(f).length && !routesOf(root).length)) continue;
    const doors = siteDoors(f.area), cs = f.s.grid.cellSize;
    if (!doors.length) continue;
    const atDoors = routesAtDoors(f.area.id), linked = r => atDoors.find(q => r.from === q.route.id && r.fromEnd === q.end);
    const push = (from, to, route, end, door, along, inward) => {
      const mid = door.flat ? door.at[0] * m : door.at[1] * m, half = door.wide * m / 2, edge = door.flat ? door.at[1] * m : door.at[0] * m;
      const a = Math.max(mid - half, along - route.width / 2), b = Math.min(mid + half, along + route.width / 2), into = ['top', 'left'].includes(door.side) === inward ? 1 : -1;
      const far = edge + into * (route.width + (inward ? cs : 0)), lo = Math.min(edge, far), hi = Math.max(edge, far);
      if (b - a <= 0.01) return;
      const mark = door.flat ? { x0: a, x1: b, y0: lo, y1: hi } : { x0: lo, x1: hi, y0: a, y1: b }, own = { x0: mark.x0 - f.ux, y0: mark.y0 - f.uy, x1: mark.x1 - f.ux, y1: mark.y1 - f.uy };
      out.push({ from, to, route, end, door, mark, way: boundsAt(f, own), parts: f.q ? turnedBoxes(f, [own], SKEW_STEP) : [boundsAt(f, own)] });
    };
    for (const { route, end, door } of atDoors)
      if (!routesOf(f).some(r => r.from === route.id && r.fromEnd === end)) push(root, f, route, end, door, unturned(f.area, route.pts[end ? route.pts.length - 1 : 0])[door.flat ? 0 : 1] * m, true);
    for (const route of routesOf(f)) for (const end of [0, 1]) {
      const [px, py] = route.pts[end ? route.pts.length - 1 : 0], x = f.ux + px * cs, y = f.uy + py * cs, on = linked(route);
      const door = doors.find(d => Math.abs(d.flat ? x - d.at[0] * m : y - d.at[1] * m) <= d.wide * m / 2 + 0.5 && Math.abs(d.flat ? y - d.at[1] * m : x - d.at[0] * m) <= 2);
      if (door && !(on && on.door.id === door.id)) push(f, root, route, end, door, door.flat ? x : y, false);
    }
  }
  return out;
}
// one number for how things stand on both sides, the same from either, so that a warning accepted on one is accepted on the other
const markOn = (...facts) => { let h = 7; for (const c of JSON.stringify(facts)) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36); };
const inCm = (f, pts) => pts.map(([x, y]) => f.site(x * f.s.grid.cellSize, y * f.s.grid.cellSize).map(v => Math.round(v * 100)));
const floorKey = f => (f.area ? f.area.id : '');
// Things to look at that lie across two floors: trafficIssues' own rules, one line for each, said on both floors
function acrossIssues() {
  const near = floorsAround(), out = [];
  if (!near) return out;
  const put = (rank, rule, id, ends, facts, text, cells, hint = '') => out.push({ rank, key: `${rule}:${markOn(ends)}:${id}`, text, cells, fix: null, hint, wide: true, mark: markOn(rule, facts) });
  const where = f => (f === near.here ? '' : f.name ? ` in ${f.name}` : ' out on the site'), comma = f => where(f) && ',' + where(f);
  // hot work and fuel that reach each other are one problem: it is said from the hot work
  const sparks = new Set(), hotFirst = (p, q) => (q.a.kind === 'hotwork') - (p.a.kind === 'hotwork');
  for (const { from, a, to, on } of areasAcross(near).sort(hotFirst)) {
    const name = withFloor(from.s, () => quoted(thingName('area', a))) + (a.name ? ` (${AREA_KINDS[a.kind].name.toLowerCase()})` : '');
    const corners = [[a.x, a.y], [a.x + a.w, a.y + a.h]];
    for (const p of withFloor(to.s, () => reachedBy(a, on))) {
      // a route that carries on from one this area is already told about is not a second problem
      const told = r => from === near.here && r.from && fullTraffic(from.s.traffic).routes.some(q => q.id === r.from && withFloor(from.s, () => routeSquares(q).some(([x, y]) => inArea(a, x, y))));
      const pair = q => [floorKey(from) + a.id, floorKey(to) + (q.b && q.b.id)].sort().join();
      const things = p.things.filter(q => !(q.pts && told(q)) && !(p.rule === 'spark' && sparks.has(pair(q))));
      if (p.rule === 'spark') things.forEach(q => sparks.add(pair(q)));
      if (!things.length) continue;
      const what = someOf(things.map(q => q.said)) + where(to), many = things.length > 1;
      put(p.rank, p.rule, a.id, [floorKey(from), a.id, floorKey(to)], [a.kind, inCm(from, corners), p.things.map(q => [q.width || q.kind || 0, inCm(to, q.pts || q.cells)])],
        `${what} ${many ? p.does[1] : p.does[0]} ${name}${comma(from)}${p.tail || '.'}`, from === near.here ? areaSquares(a) : things.flatMap(q => q.cells), p.hint);
    }
  }
  // what stands just past a door that a route goes to
  const stands = new Map(), standing = f => stands.get(f) || stands.set(f, footprints(f, null, near.how).filter(o => !o.wall)).get(f), m = near.all[0].s.grid.cellSize;
  for (const { from, to, route, end, door, way, parts, mark } of doorWays(near)) {
    const inWay = b => parts.some(p => share(b, p)), under = b => parts.some(p => { const [u, v] = near.all[0].back((p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2); return inArea(b, u / m, v / m); }), siteBox = b => ({ x0: b.x * m, y0: b.y * m, x1: (b.x + b.w) * m, y1: (b.y + b.h) * m });
    const hit = standing(to).filter(o => share(o.span, way)).map(o => ({ said: o.name, boxes: o.body.filter(inWay), all: spotMark(o) })).filter(q => q.boxes.length);
    if (!to.area) for (const b of solidAreas(to.s.traffic)) if (b.id !== door.area && (to.q || b.turn || door.turned ? under(b) : share(siteBox(b), way))) hit.push({ said: withFloor(to.s, () => quoted(thingName('area', b))), boxes: [], area: b, all: siteBox(b) });
    if (!hit.length) continue;
    const pt = route.pts[end ? route.pts.length - 1 : 0], round = b => ['x0', 'y0', 'x1', 'y1'].map(k => Math.round(b[k] * 100));
    const cells = from === near.here ? [pt.map(Math.floor)] : hit.flatMap(q => (q.area ? areaSquares(q.area).filter(([x, y]) => inWay(boundsAt(to, { x0: x * m, y0: y * m, x1: (x + 1) * m, y1: (y + 1) * m }))) : q.boxes.map(b => b.c)));
    put(4, 'into', route.id, [floorKey(from), route.id, end, door.area, door.id], [round(mark), hit.map(q => round(q.all))],
      `${quoted(route.name)}${where(from)} goes through ${door.name}, and ${someOf(hit.map(q => q.said))} ${hit.length > 1 ? 'are' : 'is'} in its way just ${to.area ? 'inside' : 'outside'}${to.area ? comma(to) : ''}.`, cells);
  }
  return out;
}
// areas on other floors that reach onto the open one, drawn as they are, with the name and where they are
function drawAreasAcross(faint) {
  const near = floorsAround();
  if (!near) return;
  for (const { from, a, on } of areasAcross(near, { out: false })) {
    const q = spanOf(on.map(([x, y]) => ({ x0: x, y0: y, x1: x + 1, y1: y + 1 }))), k = PX;
    g.save();
    g.beginPath();
    for (const [x, y] of on) g.rect(x * k, y * k, k + 0.5, k + 0.5);
    g.save(); g.clip();
    drawAreaPatch(g, q.x0 * k, q.y0 * k, (q.x1 - q.x0) * k, (q.y1 - q.y0) * k, a.kind, faint ? 0.6 : 1);
    g.restore();
    const words = withFloor(from.s, () => thingName('area', a)) + (from.name ? ', ' + from.name : ', on the site');
    g.font = '700 11px Segoe UI, Arial, sans-serif';
    const w = g.measureText(words).width + 8;
    if ((q.x1 - q.x0) * k > 34) textPlate(g, words, Math.max(w / 2 + 1, Math.min(state.grid.cols * k - w / 2 - 1, (q.x0 + q.x1) / 2 * k)), q.y0 * k + 12, 11, AREA_LOOK[AREA_KINDS[a.kind].fill][1]);
    g.restore();
  }
}
