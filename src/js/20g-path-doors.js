/* ===================== WALKWAYS AT DOORS =====================
   A walkway with a point on the very middle of a door or gate goes with it: the run there stays square to the wall when the door slides or
   the wall is moved. Nothing more is saved about it. Where doors were is noted at each refresh, and what was on one that has moved
   follows. On the site the doors in the outside walls of buildings count too, so a walkway in the yard and one inside that end on
   the same door are one way through, and each follows whichever floor the door is moved on */
const DOOR_TURN = 30;   // one that turns further than this, in degrees, is somewhere else, and the walkway stays

/* The doors and gates a walkway on floor s can end at, in metres on that floor: { key, at, n, wide, t }, n being the way through and t how
   thick the wall is */
function doorSpots(s = state) {
  const own = (f, only) => withFloor(f, () => f.instances.filter(i => i.placed && typeOf(i) && isDoor(typeOf(i)) && (!only || only.has(i.id))).map(i => ({ key: i.id, at: middleOf(i), deg: angleOf(i), wide: 2 * halfOpening(i), t: lineOf(i)?.l.t || state.grid.cellSize })));
  const way = d => { const a = d.deg * Math.PI / 180; return { ...d, n: [-Math.sin(a), Math.cos(a)] }; }, out = own(s);
  if (s === siteState() && (s.places || []).length) for (const f of groundFloors(s)) if (isWalled(f)) {
    const only = new Set(siteDoors(f.area).map(d => d.id));
    if (only.size) out.push(...own(f.s, only).map(d => ({ ...d, key: f.area.id + '/' + d.key, at: f.site(...d.at), deg: d.deg + (f.area.turn || 0) })));
  }
  return out.map(way);
}
const atDoor = (doors, q) => doors.find(d => farApart(d.at, q) <= PATH_ON);
// the door a point held here goes to: anywhere in a narrow one, near the middle of a wide one
function doorNear(p, near) {
  const all = doorSpots().map(d => { const v = [p[0] - d.at[0], p[1] - d.at[1]]; return { d, off: Math.abs(v[0] * d.n[0] + v[1] * d.n[1]), along: Math.abs(v[0] * d.n[1] - v[1] * d.n[0]) }; });
  return all.filter(q => q.off <= Math.max(near, 0.4) && q.along <= Math.min(q.d.wide / 2, Math.max(near, 0.6))).sort((q, r) => q.off + q.along - r.off - r.along)[0]?.d;
}

/* ---------- square to the wall ---------- */
const sixths = q => q.map(v => Math.round(v * 1e6) / 1e6);
// Can this point be moved a little for the sake of the run beside it: not one that is joined, or at a door itself
const loosePoint = (p, i, doors) => !atDoor(doors, p.pts[i]) && !walkPaths().some(o => o !== p && o.id !== p.id && (joinOn(o, p.pts[i]) || pathSpots(o).some(q => sameEnd(q.at, p.pts[i]))));
/* The ends of p that are at a door, made square to it. The next point moves over when it is almost in line; otherwise one more is put
   in front of the door, and the walkway turns there */
function squareEnds(p, doors = doorSpots()) {
  if (p.pts.length < 2 || pathLoops(p) || !doors.length) return p;
  for (const last of [0, 1]) {
    const n = p.pts.length - 1, i = last ? n : 0, j = last ? n - 1 : 1, d = atDoor(doors, p.pts[i]), N = p.pts[j];
    if (!d) continue;
    const v = [N[0] - d.at[0], N[1] - d.at[1]], out = v[0] * d.n[0] + v[1] * d.n[1], side = v[0] * d.n[1] - v[1] * d.n[0], front = s => sixths([d.at[0] + d.n[0] * s, d.at[1] + d.n[1] * s]);
    if (Math.abs(side) < 1e-3 || Math.abs(out) < p.w / 2) continue;
    if (Math.abs(side) <= 0.25 && Math.abs(out) > 1 && loosePoint(p, j, doors)) { p.pts[j] = front(out); continue; }
    const room = Math.max(1.5 * p.w, 1);
    putPathPoint(p, last ? n : 1, front(Math.abs(out) < 1.5 * room ? out : Math.sign(out) * room));
  }
  return p;
}

/* ---------- following ---------- */
// The door at point i of p has gone from `was` to `now`. False when the walkway is better left alone
function followDoor(p, i, was, now, doors) {
  const dot = was.n[0] * now.n[0] + was.n[1] * now.n[1];
  if (Math.abs(dot) < Math.cos(DOOR_TURN * Math.PI / 180)) return false;
  const m = now.n.map(v => v * Math.sign(dot)), rows = pathRows(p), n = rows.length - 1, moves = [];
  for (const j of [i - 1, i + 1]) if (j >= 0 && j <= n) {
    const N = rows[j].at, v = [N[0] - was.at[0], N[1] - was.at[1]], long = Math.hypot(...v), out = v[0] * was.n[0] + v[1] * was.n[1], square = Math.abs(v[0] * was.n[1] - v[1] * was.n[0]) < 0.035 * long;
    const far = (N[0] - now.at[0]) * m[0] + (N[1] - now.at[1]) * m[1];
    if (!square) { if (farApart(N, now.at) < PATH_SHORT) return false; continue; }
    if (far * Math.sign(out) < PATH_SHORT) return false;   // it would have to turn back on itself
    const front = s => sixths([now.at[0] + m[0] * s, now.at[1] + m[1] * s]), end = j === 0 || j === n;
    if (sameEnd(front(far), N)) continue;
    moves.push(!end && loosePoint(p, j, doors) ? { j, at: front(far) } : { j, put: front(Math.sign(out) * Math.min(Math.abs(far) / 2, Math.max(1.5 * p.w, 1))) });
  }
  rows[i].at = sixths(now.at);
  for (const q of moves.sort((a, b) => b.j - a.j)) if (q.at) rows[q.j].at = q.at; else rows.splice(q.j < i ? q.j + 1 : q.j, 0, { at: q.put });
  // one put in by an earlier slide is not needed once all is in line again
  if (rows.length === 3 && !moves.some(q => q.put)) { const [a, b, c] = rows.map(r => r.at); if (Math.abs(alongLine({ a, b: c }, b).side) < PATH_ON) rows.splice(1, 1); }
  changePath(p, () => setPathRows(p, rows), true, j => sameEnd(j.at, was.at));   // others at the door are seen to by themselves
  return true;
}
let doorsNoted = null;   // { root, floors: Map of floor to Map of door to where it was }
const floorNames = () => [[site.at ? site.at.area + '/' + site.at.storey : '', state], ...(site.at ? [['', siteState()]] : [])];
/* Called at each refresh. The floor that is open and, from inside a building, the site: its walkways end at the same doors. Undo on this
   floor puts the door back, and what follows on the site follows it back */
function followDoors() {
  const root = siteState(), kept = doorsNoted && doorsNoted.root === root ? doorsNoted.floors : new Map();
  let out = false;
  for (const [name, s] of floorNames()) {
    if (!walkPaths(s.grid).length) { kept.delete(name); continue; }
    const doors = doorSpots(s), had = kept.get(name);
    kept.set(name, new Map(doors.map(d => [d.key, d])));
    if (!had) continue;
    const gone = doors.filter(d => { const w = had.get(d.key); return w && (farApart(w.at, d.at) > 1e-6 || Math.abs(w.n[0] * d.n[1] - w.n[1] * d.n[0]) > 1e-6); });
    if (!gone.length) continue;
    withFloor(s, () => {
      // all of them first: a door may have gone to where another was
      const list = walkPaths().flatMap(p => pathSpots(p).map(({ at, i }) => ({ p, at, d: gone.find(d => farApart(had.get(d.key).at, at) <= PATH_ON) })).filter(q => q.d));
      let some = false;
      for (const { p, at, d } of list) { const i = p.pts.findIndex(q => sameEnd(q, at)); if (i >= 0 && !atDoor(doors.filter(o => o !== d && !gone.includes(o)), at)) some = followDoor(p, i, had.get(d.key), d, doors) || some; }
      if (some) { layWalls(); if (s !== state || s === root) out = out || s === root; }
    });
  }
  doorsNoted = { root, floors: kept };
  if (out && site.at) newSitePicture();
}
// the surroundings of the floor that is open, once something out there has changed with it
function newSitePicture() {
  const was = site, root = siteState();
  withFloor(root, () => {
    site = { root: null, at: null };
    rotCache.clear();
    try { was.pic = keepSitePicture(); } finally { site = was; rotCache.clear(); }
  });
}
// No line is drawn across a walkway where it ends at a door: a sliver past each such end, in squares, for surfaceEdges
function doorSlivers() {
  const doors = doorSpots(), cs = state.grid.cellSize;
  return !doors.length ? [] : walkPaths().filter(p => !pathLoops(p)).flatMap(p => [0, 1].filter(i => atDoor(doors, p.pts[i ? p.pts.length - 1 : 0])).map(i => {
    const e = p.pts[i ? p.pts.length - 1 : 0], u = endWay(p, i);
    return lineStrip({ a: e, b: [e[0] + u[0], e[1] + u[1]] }, 0, 0.02, p.w, cs);
  }));
}
