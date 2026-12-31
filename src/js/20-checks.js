function specificId(step) {
  return typeof step === 'string' && step.startsWith('@') ? step.slice(1) : null;
}
// A job stop at a named area is '#' + the area's id. A type id that happens to start with # is still a type
function areaId(step, types = state.types) {
  return typeof step === 'string' && step.startsWith('#') && !types.some(t => t.id === step) ? step.slice(1) : null;
}
function areaOf(step) {
  const id = areaId(step);
  return (id !== null && state.zones.find(z => z.id === id)) || null;
}
// what stops an exclusion zone on this floor: walls, buildings and solid obstacles, but not a door of any sort, as it may be open. A window does
function wallStops(posMap) {
  const { cols, rows } = state.grid, cells = solidCells();
  let gaps = null;
  return (x, y) => {
    if (x < 0 || y < 0 || x >= cols || y >= rows || cells[y * cols + x] !== 2) return false;
    if (!gaps) {
      gaps = new Set();
      for (const i of state.instances) if (isDoor(typeOf(i))) for (const c of cellsOf(i, 'cells', posMap)) gaps.add(c[1] * cols + c[0]);
    }
    return !gaps.has(y * cols + x);
  };
}
function cellsOf(it, kind = 'cells', posMap) {
  if (kind === 'access' && !typeOf(it).access.length) return [];
  const p = posMap ? posMap[it.id] : it;
  if (!p || (!posMap && !it.placed)) return [];
  const ro = shapeOf(it, p);
  if (kind === 'danger') return (ro.danger.length ? core.clipReach(ro, p.x, p.y, wallStops(posMap)) : []).map(([x, y]) => [x + p.x, y + p.y]);
  return (ro[kind] || []).map(([x, y]) => [x + p.x, y + p.y]);
}
// Which kind of floor an object is standing on that it should not be, and what to do about it
const FLOOR_FAULTS = {
  2: ['overlaps a wall', 'Move it clear of the wall.'],
  3: ['stands on the painted keep-clear area', 'Move it off the hatched squares.'],
  4: ['stands on a green walkway', 'Move it off the walkway.'],
  0: ['is partly outside the floor', 'Move it back inside.'],
};
function floorWords(name, floor) {
  const found = [2, 3, 4, 0].filter(v => floor.has(v));
  return found.length === 1 ? `${name} ${FLOOR_FAULTS[found[0]].join('. ')}` : `${name} ${andList(found.map(v => FLOOR_FAULTS[v][0]))}. Move it onto open floor.`;
}
// 'error': it doesn't fit. 'warning': it fits, but needs attention; the figures are still right.
const errorsOf = issues => issues.filter(i => i.severity === 'error');
// These do as well standing free. The search still puts them against a wall, and they still snap to one. Tall racking is said, but is no fault
const STAND_FREE = ['shelf', 'cab', 'cupboard', 'mitre', 'lathe'], STAND_TALL = ['rack', 'timber'];
const onlyNote = i => i.code === 'wall-side' && i.severity === 'warning';   // said with the figures, and never counted as something to fix
const standsFree = t => t.placement !== 'attached' && (STAND_FREE.includes(t.libraryKey) || STAND_TALL.includes(t.libraryKey));
/* By true sizes: two things overlap when they do, not when they share a square. The squares only say which are near enough to look at.
   `bySquares`: as if everything filled its squares, which is how the search sees it (and how it was before true sizes) */
function checkLayout(posMap = null, bySquares = false) {
  const issues = [],
    seen = new Map(),   // each issue by its code and who it is about
    cols = state.grid.cols,
    rows = state.grid.rows,
    cells = solidCells(), lines = bySquares ? null : wallAreas();
  // what the floor is where a part of a thing is: a wall line takes only what its outline does of the squares it goes over
  // and a walkway only what its own does (20e-paths.js)
  const onPaths = (part, k, v) => (bySquares ? v : pathFloor(part, k, v));
  const floorAt = (part, k) => onPaths(part, k, lines && cells[k] === 2 && lines.has(k) && !meetIn(part, lines.get(k), k % cols, Math.floor(k / cols)) ? floorUnder(k) : cells[k]);
  const placed = state.instances.filter(i => (posMap ? !!posMap[i.id] : i.placed)),
    body = new Map(),
    access = new Map(),
    danger = new Map();
  // `cells` are the squares concerned, so that they can be pointed to on the drawing
  const add = (code, ids, text, severity = 'error', cells = []) => {
    ids = [...new Set(ids)].sort();
    const key = code + ids.join('|'), was = seen.get(key);
    if (was) return void was.cells.push(...cells);
    const issue = { code, ids, text, severity, cells: [...cells] };
    seen.set(key, issue); issues.push(issue);
  };
  const idx = (x, y) => y * cols + x, stops = wallStops(posMap), takes = new Map();
  for (const i of placed) { const t = typeOf(i), p = posMap ? posMap[i.id] : i; takes.set(i.id, takenUp({ t, ro: shapeOf(i, p), x: p.x, y: p.y, off: offSquares(i, t, p) }, stops, bySquares)); }
  // What starts at a thing's body reaches into the thing's own squares. If something there is in its way and nothing worse is said about
  // those two, one of these is: [how bad, id, id, what to add]
  const late = [], meets = (a, b, k) => { const x = k % cols; return meetIn(a, b, x, (k - x) / cols); };
  let beyond;   // is there floor past this one's edge? Only worked out when it is needed
  for (const it of placed) {
    const t = typeOf(it),
      name = nameOf(it),
      mine = takes.get(it.id),
      bb = mine.body.at;
    let bounds = false,
      wall = false,
      zone = false;
    // what each square that is not open floor is painted as, and where those squares are
    const inLine = t.placement === 'wall' && !bySquares && !!lineOf(it, posMap ? posMap[it.id] : it), floor = new Map(), wallAt = [], zoneAt = [], inside = [];
    for (const [x, y] of bb) {
      if (x < 0 || y < 0 || x >= cols || y >= rows) {
        bounds = true;
        continue;
      }
      const k = idx(x, y),
        v = floorAt(mine.body, k);
      inside.push([x, y]);
      if (t.placement === 'wall') {
        if (v !== 2 && !inLine) { wall = true; wallAt.push([x, y]); }
      } else if (v !== 1) floor.set(v, (floor.get(v) || []).concat([[x, y]]));
      if (t.zoneStrict && t.zoneId && state.grid.zones[k] !== zoneIndex(t.zoneId)) { zone = true; zoneAt.push([x, y]); }
      const list = body.get(k) || [];
      list.push(it.id);
      body.set(k, list);
    }
    // in a bay that is turned or off the grid: by its outline, not by squares
    if (zone && !bySquares && zoneOf(t.zoneId)?.box && bodyInBox(mine.body, zoneOf(t.zoneId).box)) zone = false;
    if (bounds) add('bounds', [it.id], `${name} is partly outside the drawing. Move it or put it aside.`, 'error', inside);
    if (wall) add('wall-opening', [it.id], `${name} needs a wall behind its full opening. Snap it onto a wall.`, 'error', wallAt);
    if (floor.size) add('floor', [it.id], floorWords(name, floor) + (floor.has(4) && !bySquares && walkPaths().length ? pathLeftWords(partPolys(mine.body)) : ''), 'error', [...floor.values()].flat());
    if (zone) add('zone', [it.id], `${name} is outside its required named area.`, 'error', zoneAt);
    if (t.placement === 'attached' || (t.wall || []).length) {
      const bad = cellsOf(it, 'wall', posMap).filter(([x, y]) => x >= 0 && y >= 0 && x < cols && y < rows && cells[idx(x, y)] !== 2 && cells[idx(x, y)] !== 0);
      if (bad.length && !againstLine(it, posMap ? posMap[it.id] : it)) {
        if (!standsFree(t)) add('wall-side', [it.id], `${name}'s wall side is not against a wall.`, 'error', bad);
        else { issues.offWall = true; if (STAND_TALL.includes(t.libraryKey)) add('wall-side', [it.id], `${name} stands away from any wall. If it is tall, see that it is fixed to the floor.`, 'warning', bad); }
      }
    }
    for (const [x, y] of mine.access.at) {
      if (x >= 0 && y >= 0 && x < cols && y < rows) {
        const k = idx(x, y),
          a = access.get(k) || [];
        a.push(it.id);
        access.set(k, a);
      } else if (t.placement !== 'wall')
        add('access-outside', [it.id], `${name}'s ${purposeWord(t)} extends outside the drawing.`);
    }
    let onWalk = false,
      onClear = false;
    const onThem = [];
    for (const [x, y] of mine.danger.at) {
      if (x >= 0 && y >= 0 && x < cols && y < rows) {
        const k = idx(x, y),
          a = danger.get(k) || [];
        a.push(it.id);
        danger.set(k, a);
        if (mine.own(x, y)) continue;
        const v = onPaths(mine.danger, k, cells[k]);
        if (v === 4) onWalk = true;
        if (v === 3) onClear = true;
        if (v === 4 || v === 3) onThem.push([x, y]);
      }
    }
    if (onWalk || onClear)
      add('danger-walk', [it.id], `${name}'s exclusion zone covers ${[onWalk && 'a walkway', onClear && 'a keep-clear area'].filter(Boolean).join(' and ')}.`, 'warning', onThem);
    // space to keep clear: real floor inside the room, with no other object's body in it
    for (const [x, y] of mine.room.at) {
      const off = x < 0 || y < 0 || x >= cols || y >= rows, k = idx(x, y);
      if (mine.own(x, y)) continue;
      const v = off ? 0 : floorAt(mine.room, k);
      if (v === 1 || v === 3 || v === 4) continue;
      if (!off && placed.some(o => typeOf(o).passage && typeOf(o).placement === 'wall' && cellsOf(o, 'cells', posMap).some(([a, b]) => a === x && b === y))) continue;
      if (beyond === undefined) beyond = floorBeyond();
      if (beyond && beyond(x, y)) continue;   // out through a doorway: what stands there is looked at in reachIssues
      if (v === 2) add('room-wall', [it.id], `${name}'s space to keep clear runs into a wall.`, 'error', [[x, y]]);
      else add('room-outside', [it.id], `${name}'s space to keep clear runs outside the room.`, 'error', off ? [] : [[x, y]]);
    }
  }
  for (const it of placed)
    for (const [x, y] of takes.get(it.id).room.at) {
      if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
      for (const other of body.get(idx(x, y)) || [])
        if (other !== it.id && typeOf(instById(other)).placement !== 'wall' && meets(takes.get(other).body, takes.get(it.id).room, idx(x, y))) {
          const say = () => add('room', [other, it.id], `${nameOf(instById(other))} is in the space ${nameOf(it)} needs kept clear.`, 'error', [[x, y]]);
          if (takes.get(it.id).own(x, y)) late.push([2, other, it.id, say]); else say();
        }
    }
  const spaceName = id => purposeWord(typeOf(instById(id)));
  for (const [k, ids] of body) {
    const at = [[k % cols, (k - k % cols) / cols]];
    for (let a = 0; a < ids.length; a++)
      for (let b = a + 1; b < ids.length; b++) if (meets(takes.get(ids[a]).body, takes.get(ids[b]).body, k)) add('overlap', [ids[a], ids[b]], `${nameOf(instById(ids[a]))} overlaps ${nameOf(instById(ids[b]))}.`, 'error', at);
    for (const id of ids) {
      for (const other of access.get(k) || [])
        if (other !== id && meets(takes.get(id).body, takes.get(other).access, k)) {
          const say = () => add('access', [id, other], `${nameOf(instById(id))} blocks ${nameOf(instById(other))}'s ${spaceName(other)}.`, 'error', at);
          if (takes.get(other).own(...at[0])) late.push([1, id, other, say]); else say();
        }
      for (const other of danger.get(k) || [])
        if (other !== id && meets(takes.get(id).body, takes.get(other).danger, k)) {
          const say = () => add('danger', [id, other], `${nameOf(instById(id))} is inside ${nameOf(instById(other))}'s exclusion zone.`, 'error', at);
          if (takes.get(other).own(...at[0])) late.push([0, id, other, say]); else say();
        }
    }
  }
  for (const [k, ids] of access) {
    for (const id of ids) {
      const t = typeOf(instById(id)), sq = [k % cols, (k - k % cols) / cols], own = takes.get(id).own(...sq), v = own ? 1 : floorAt(takes.get(id).access, k);
      if ((v === 0 || v === 2) && !(v === 2 && lines && lines.has(k) && lineOf(instById(id), posMap ? posMap[id] : instById(id)))) {
        const opening = placed.some(it => typeOf(it).passage && cellsOf(it, 'cells', posMap).some(([x, y]) => idx(x, y) === k));
        if (!opening)
          add('access-wall', [id], `${nameOf(instById(id))}'s ${purposeWord(t)} ${v === 2 ? 'runs into a wall' : 'runs outside the floor'}. Turn it or move it.`, 'error', [sq]);
      }
      for (const d of danger.get(k) || [])
        if (d !== id && meets(takes.get(id).access, takes.get(d).danger, k)) {
          const say = () => add('danger-access', [id, d], `${nameOf(instById(id))}'s working space enters ${nameOf(instById(d))}'s exclusion zone.`, 'error', [sq]);
          if (own || takes.get(d).own(...sq)) late.push([3, id, d, say]); else say();
        }
    }
  }
  if (late.length) {
    const pair = (a, b) => [a, b].sort().join('|'), said = new Map(issues.filter(i => i.ids.length === 2).map(i => [pair(...i.ids), '']));
    for (const [bad, a, b, say] of late.sort((p, q) => p[0] - q[0])) { const k = pair(a, b), one = bad + a; if (!said.has(k)) said.set(k, one); if (said.get(k) === one) say(); }
  }
  reachIssues(add, posMap, bySquares);   // what reaches in from the rest of the site, and what reaches out
  return issues;
}
/* ---------- where whole squares say no and true sizes say yes ----------
   The search, and the figures it works out, go by whole squares. Two things can share a square and not touch: then nothing is wrong. */
const notWhole = () => wallLines().length > 0 || walkPaths().length > 0 || state.types.some(t => t.size && t.qty > 0 && getRots(t).some(ro => { const sh = trueShape(t, ro); return !sh.whole || sh.reach; })) || state.instances.some(i => i.m);
// the layout as the figures are worked out from it. When there is nothing wrong but by whole squares, nothing is left out of them
// `loose`: for the figures shown. Something that is only not against its wall still has a place, and people still walk to it
const onlyOffWall = list => list.length > 0 && list.every(i => i.code === 'wall-side');
// Wrong, but still somewhere on the floor: people walk to it and round it, so one thing a few centimetres into a wall does not take every figure away
const STILL_STANDS = ['wall-side', 'floor', 'overlap', 'zone', 'room', 'room-wall', 'room-outside', 'access', 'access-wall', 'access-outside', 'danger', 'danger-access'];
const stillStands = list => list.length > 0 && list.every(i => STILL_STANDS.includes(i.code));
function standingP(map, loose = false) {
  const P = buildP(map);
  const found = checkLayout(map), wrong = errorsOf(found);
  if (loose && stillStands(wrong)) P.asStands = true;
  else if (!wrong.length && found.offWall) P.asStands = true;   // the search would have it against a wall
  else if (notWhole() && !wrong.length && errorsOf(checkLayout(map, true)).length) P.asStands = true;
  return P;
}
// May it stand there, for something put there by hand?
function fitsHere(id, x, y, r) {
  if (canPlace(id, x, y, r)) return true;
  const it = instById(id), free = standsFree(typeOf(it));
  if (!notWhole() && !free) return false;
  const was = whereIs(it), wrong = bySquares => errorsOf(checkLayout(null, bySquares)).some(i => i.ids.includes(id));
  putAt(it, x, y, r).placed = true;
  try { return !wrong(false) && (free || wrong(true)); } finally { putBack(it, was); }
}
// "At least so far apart" rules by the true gaps, which are never less than those between squares. "Near" rules stay as the search keeps them
function trueApart(ev, map) {
  if (!ev.rules || !notWhole()) return;
  const cs = state.grid.cellSize, items = itemsFor(map, false), rules = state.rules.filter(r => typeById(r.a) && typeById(r.b) && +r.dist >= 0);
  rules.forEach((r, k) => {
    const st = ev.rules[k], A = items.filter(o => o.it.typeId === r.a), B = items.filter(o => o.it.typeId === r.b);
    if (r.kind !== 'apart' || !st || st.na) return;
    let worst = Infinity;
    for (const i of A) for (const j of B) if (i !== j) worst = Math.min(worst, apartBy(i, j).d);
    if (worst < Infinity) ev.rules[k] = { ok: worst * cs >= +r.dist - 1e-9, worst };
  });
  ev.rulesBroken = ev.rules.filter(s => s && !s.na && !s.ok).length;
}
// Was this layout saved with the objects, jobs and floor as they are now? The edit count (rev) starts again with
// every reload, so it says nothing: older saves hold one, and it is left out of the comparison
function sameModel(meta) {
  const plain = f => { try { const a = JSON.parse(f); a[3].forEach(t => (t[1] = 0)); return JSON.stringify(a); } catch (e) { return f; } };
  return plain(meta.fingerprint) === plain(fingerprint());
}
function fingerprint() {
  return JSON.stringify([
    state.grid.cols,
    state.grid.rows,
    [...solidCells()],
    state.types.map(t => [t.id, t.rev, t.cells, t.access, t.wall, t.danger, extraProps(t)]),
    state.jobs.map(j => [j.steps, j.freq, j.loop]),
    state.rules,
    state.settings.aisle,
    state.settings.diagonal,
    state.settings.walkwayLevel,
  ]);
}
function mapIssues(key) {
  return atKey(key, checkLayout);
}
function movedCount(map) {
  let n = 0;
  for (const it of state.instances) {
    const p = map[it.id];
    if (p && it.placed && (p.x !== it.x || p.y !== it.y || p.r !== it.r)) n++;
  }
  return n;
}
function resultValid(P, r) {
  const q = { ...P, instances: P.instances.map((it, i) => ({ ...it, x: r.X[i], y: r.Y[i], r: r.R[i], placed: !!r.PL[i] })) };
  const ev = core.evaluate(q);
  if (ev.invalid.length || ev.unreachable.length) return false;
  for (let i = 0; i < P.instances.length; i++) {
    const a = P.instances[i];
    if (a.pinned && a.placed && (!r.PL[i] || a.x !== r.X[i] || a.y !== r.Y[i] || a.r !== r.R[i])) return false;
  }
  return true;
}
// asItIs: leave everything where it stands, for the search that moves only a few things
function prepareSearch(P, asItIs) {
  const issues = errorsOf(checkLayout(null, true)),   // the search goes by whole squares
    fixed = new Set(state.instances.filter(i => i.pinned || typeOf(i).placement === 'wall' || (i.placed && tiltOf(i))).map(i => i.id));
  for (const it of P.instances) {
    const id = P.ids[P.instances.indexOf(it)],
      real = instById(id);
    if (real && typeOf(real).placement === 'wall') it.pinned = true;
  }
  keepOffRoutes(P);
  if (issues.length && !asItIs) {
    for (let i = 0; i < P.instances.length; i++) if (!P.instances[i].pinned) P.instances[i].placed = false;
  }
  // The search keeps the exclusion zones of anything it moves off walkways and keep-clear areas
  P.keepWalksClear = true;
  // Excluding staged contents removes them from the problem, without deleting them from the project.
  const out = new Set(leftOut()), all = state.settings.includeStaged !== false;
  if (!all || out.size) {
    const keep = P.instances.map((it, i) => (instById(P.ids[i])?.placed || (all && !out.has(P.ids[i])) ? i : -1)).filter(i => i >= 0),
      oldIds = P.ids.slice(),
      index = new Map(keep.map((old, k) => [old, k]));
    P.instances = keep.map(i => P.instances[i]);
    P.ids = keep.map(i => P.ids[i]);
    for (const [t, ids] of Object.entries(P.aliases)) P.aliases[t] = ids.filter(i => index.has(i)).map(i => index.get(i));
    for (let k = 0; k < P.openOwner.length; k++) P.openOwner[k] = index.has(P.openOwner[k]) ? index.get(P.openOwner[k]) : -1;
  }
  spreadJobs(P, true);   // the numbers of the objects may have changed
  return P;
}
// What the space round an object is for, in words. Projects store 'Operator space', which must stay as it is
function purposeWord(t) { const p = (t.clearancePurpose || 'Operator space').toLowerCase(); return p === 'operator space' ? 'working space' : p; }
