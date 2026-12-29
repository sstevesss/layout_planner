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
  const ro = getRots(typeOf(it))[p.r] || getRots(typeOf(it))[0];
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
function checkLayout(posMap = null) {
  const issues = [],
    seen = new Set(),
    cols = state.grid.cols,
    rows = state.grid.rows,
    cells = solidCells();
  const placed = state.instances.filter(i => (posMap ? !!posMap[i.id] : i.placed)),
    body = new Map(),
    access = new Map(),
    danger = new Map();
  // `cells` are the squares concerned, so that they can be pointed to on the drawing
  const add = (code, ids, text, severity = 'error', cells = []) => {
    ids = [...new Set(ids)].sort();
    const key = code + ids.join('|');
    if (!seen.has(key)) {
      seen.add(key);
      issues.push({ code, ids, text, severity, cells: [...cells] });
    } else if (cells.length) issues.find(i => i.code + i.ids.join('|') === key).cells.push(...cells);
  };
  const idx = (x, y) => y * cols + x;
  let beyond;   // is there floor past this one's edge? Only worked out when it is needed
  for (const it of placed) {
    const t = typeOf(it),
      name = nameOf(it),
      bb = cellsOf(it, 'cells', posMap);
    let bounds = false,
      wall = false,
      zone = false;
    // what each square that is not open floor is painted as, and where those squares are
    const floor = new Map(), wallAt = [], zoneAt = [], inside = [];
    for (const [x, y] of bb) {
      if (x < 0 || y < 0 || x >= cols || y >= rows) {
        bounds = true;
        continue;
      }
      const k = idx(x, y),
        v = cells[k];
      inside.push([x, y]);
      if (t.placement === 'wall') {
        if (v !== 2) { wall = true; wallAt.push([x, y]); }
      } else if (v !== 1) floor.set(v, (floor.get(v) || []).concat([[x, y]]));
      if (t.zoneStrict && t.zoneId && state.grid.zones[k] !== zoneIndex(t.zoneId)) { zone = true; zoneAt.push([x, y]); }
      const list = body.get(k) || [];
      list.push(it.id);
      body.set(k, list);
    }
    if (bounds) add('bounds', [it.id], `${name} is partly outside the drawing. Move it or put it aside.`, 'error', inside);
    if (wall) add('wall-opening', [it.id], `${name} needs a wall behind its full opening. Snap it onto a wall.`, 'error', wallAt);
    if (floor.size) add('floor', [it.id], floorWords(name, floor), 'error', [...floor.values()].flat());
    if (zone) add('zone', [it.id], `${name} is outside its required named area.`, 'error', zoneAt);
    if (t.placement === 'attached' || (t.wall || []).length) {
      const bad = cellsOf(it, 'wall', posMap).filter(([x, y]) => x >= 0 && y >= 0 && x < cols && y < rows && cells[idx(x, y)] !== 2 && cells[idx(x, y)] !== 0);
      if (bad.length) add('wall-side', [it.id], `${name}'s wall side is not against a wall.`, 'error', bad);
    }
    for (const [x, y] of cellsOf(it, 'access', posMap)) {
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
    for (const [x, y] of cellsOf(it, 'danger', posMap)) {
      if (x >= 0 && y >= 0 && x < cols && y < rows) {
        const k = idx(x, y),
          a = danger.get(k) || [];
        a.push(it.id);
        danger.set(k, a);
        if (cells[k] === 4) onWalk = true;
        if (cells[k] === 3) onClear = true;
        if (cells[k] === 4 || cells[k] === 3) onThem.push([x, y]);
      }
    }
    if (onWalk || onClear)
      add('danger-walk', [it.id], `${name}'s exclusion zone covers ${[onWalk && 'a walkway', onClear && 'a keep-clear area'].filter(Boolean).join(' and ')}.`, 'warning', onThem);
    // space to keep clear: real floor inside the room, with no other object's body in it
    for (const [x, y] of cellsOf(it, 'room', posMap)) {
      const off = x < 0 || y < 0 || x >= cols || y >= rows, k = idx(x, y);
      if (!off && (cells[k] === 1 || cells[k] === 3 || cells[k] === 4)) continue;
      if (!off && placed.some(o => typeOf(o).passage && typeOf(o).placement === 'wall' && cellsOf(o, 'cells', posMap).some(([a, b]) => a === x && b === y))) continue;
      if (beyond === undefined) beyond = floorBeyond();
      if (beyond && beyond(x, y)) continue;   // out through a doorway: what stands there is looked at in reachIssues
      if (!off && cells[k] === 2) add('room-wall', [it.id], `${name}'s space to keep clear runs into a wall.`, 'error', [[x, y]]);
      else add('room-outside', [it.id], `${name}'s space to keep clear runs outside the room.`, 'error', off ? [] : [[x, y]]);
    }
  }
  for (const it of placed)
    for (const [x, y] of cellsOf(it, 'room', posMap)) {
      if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
      for (const other of body.get(idx(x, y)) || [])
        if (other !== it.id && typeOf(instById(other)).placement !== 'wall')
          add('room', [other, it.id], `${nameOf(instById(other))} is in the space ${nameOf(it)} needs kept clear.`, 'error', [[x, y]]);
    }
  const spaceName = id => purposeWord(typeOf(instById(id)));
  for (const [k, ids] of body) {
    const at = [[k % cols, (k - k % cols) / cols]];
    for (let a = 0; a < ids.length; a++)
      for (let b = a + 1; b < ids.length; b++) add('overlap', [ids[a], ids[b]], `${nameOf(instById(ids[a]))} overlaps ${nameOf(instById(ids[b]))}.`, 'error', at);
    for (const id of ids) {
      for (const other of access.get(k) || [])
        if (other !== id) add('access', [id, other], `${nameOf(instById(id))} blocks ${nameOf(instById(other))}'s ${spaceName(other)}.`, 'error', at);
      for (const other of danger.get(k) || [])
        if (other !== id) add('danger', [id, other], `${nameOf(instById(id))} is inside ${nameOf(instById(other))}'s exclusion zone.`, 'error', at);
    }
  }
  for (const [k, ids] of access) {
    for (const id of ids) {
      const t = typeOf(instById(id));
      if (cells[k] === 0 || cells[k] === 2) {
        const opening = placed.some(it => typeOf(it).passage && cellsOf(it, 'cells', posMap).some(([x, y]) => idx(x, y) === k));
        if (!opening)
          add('access-wall', [id], `${nameOf(instById(id))}'s ${purposeWord(t)} ${cells[k] === 2 ? 'runs into a wall' : 'runs outside the floor'}. Turn it or move it.`, 'error', [[k % cols, (k - k % cols) / cols]]);
      }
      for (const d of danger.get(k) || [])
        if (d !== id) add('danger-access', [id, d], `${nameOf(instById(id))}'s working space enters ${nameOf(instById(d))}'s exclusion zone.`, 'error', [[k % cols, (k - k % cols) / cols]]);
    }
  }
  reachIssues(add, posMap);   // what reaches in from the rest of the site, and what reaches out
  return issues;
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
  const issues = errorsOf(checkLayout()),
    fixed = new Set(state.instances.filter(i => i.pinned || typeOf(i).placement === 'wall').map(i => i.id));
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
