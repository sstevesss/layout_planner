function specificId(step) {
  return typeof step === 'string' && step.startsWith('@') ? step.slice(1) : null;
}
function cellsOf(it, kind = 'cells', posMap) {
  if (kind === 'access' && !typeOf(it).access.length) return [];
  const p = posMap ? posMap[it.id] : it;
  if (!p || (!posMap && !it.placed)) return [];
  const ro = getRots(typeOf(it))[p.r] || getRots(typeOf(it))[0];
  return (ro[kind] || []).map(([x, y]) => [x + p.x, y + p.y]);
}
// 'error': it doesn't fit. 'warning': it fits, but needs attention; the figures are still right.
const errorsOf = issues => issues.filter(i => i.severity === 'error');
function checkLayout(posMap = null) {
  const issues = [],
    seen = new Set(),
    cols = state.grid.cols,
    rows = state.grid.rows,
    cells = state.grid.cells;
  const placed = state.instances.filter(i => (posMap ? !!posMap[i.id] : i.placed)),
    body = new Map(),
    access = new Map(),
    danger = new Map();
  const add = (code, ids, text, severity = 'error') => {
    ids = [...new Set(ids)].sort();
    const key = code + ids.join('|');
    if (!seen.has(key)) {
      seen.add(key);
      issues.push({ code, ids, text, severity });
    }
  };
  const idx = (x, y) => y * cols + x;
  for (const it of placed) {
    const t = typeOf(it),
      name = nameOf(it),
      bb = cellsOf(it, 'cells', posMap);
    let floor = false,
      bounds = false,
      wall = false,
      zone = false;
    for (const [x, y] of bb) {
      if (x < 0 || y < 0 || x >= cols || y >= rows) {
        bounds = true;
        continue;
      }
      const k = idx(x, y),
        v = cells[k];
      if (t.placement === 'wall') {
        if (v !== 2) wall = true;
      } else if (v !== 1) floor = true;
      if (t.zoneStrict && t.zoneId && state.grid.zones[k] !== zoneIndex(t.zoneId)) zone = true;
      const list = body.get(k) || [];
      list.push(it.id);
      body.set(k, list);
    }
    if (bounds) add('bounds', [it.id], `${name} is partly outside the drawing. Move it or put it aside.`);
    if (wall) add('wall-opening', [it.id], `${name} needs a wall behind its full opening. Snap it onto a wall.`);
    if (floor) add('floor', [it.id], `${name} overlaps a wall, keep-clear area or outside floor.`);
    if (zone) add('zone', [it.id], `${name} is outside its required named area.`);
    if (t.placement === 'attached' || (t.wall || []).length) {
      let bad = false;
      for (const [x, y] of cellsOf(it, 'wall', posMap)) {
        if (x >= 0 && y >= 0 && x < cols && y < rows && cells[idx(x, y)] !== 2 && cells[idx(x, y)] !== 0) bad = true;
      }
      if (bad) add('wall-side', [it.id], `${name}'s wall side is not against a wall.`);
    }
    for (const [x, y] of cellsOf(it, 'access', posMap)) {
      if (x >= 0 && y >= 0 && x < cols && y < rows) {
        const k = idx(x, y),
          a = access.get(k) || [];
        a.push(it.id);
        access.set(k, a);
      } else if (t.placement !== 'wall')
        add('access-outside', [it.id], `${name}'s ${t.clearancePurpose || 'operator space'} extends outside the drawing.`);
    }
    let onWalk = false,
      onClear = false;
    for (const [x, y] of cellsOf(it, 'danger', posMap)) {
      if (x >= 0 && y >= 0 && x < cols && y < rows) {
        const k = idx(x, y),
          a = danger.get(k) || [];
        a.push(it.id);
        danger.set(k, a);
        if (cells[k] === 4) onWalk = true;
        if (cells[k] === 3) onClear = true;
      }
    }
    if (onWalk || onClear)
      add('danger-walk', [it.id], `${name}'s exclusion zone covers ${[onWalk && 'a walkway', onClear && 'a keep-clear area'].filter(Boolean).join(' and ')}.`, 'warning');
    // space to keep clear: real floor inside the room, with no other object's body in it
    for (const [x, y] of cellsOf(it, 'room', posMap)) {
      const off = x < 0 || y < 0 || x >= cols || y >= rows, k = idx(x, y);
      if (!off && (cells[k] === 1 || cells[k] === 3 || cells[k] === 4)) continue;
      if (!off && placed.some(o => typeOf(o).passage && typeOf(o).placement === 'wall' && cellsOf(o, 'cells', posMap).some(([a, b]) => a === x && b === y))) continue;
      if (!off && cells[k] === 2) add('room-wall', [it.id], `${name}'s space to keep clear runs into a wall.`);
      else add('room-outside', [it.id], `${name}'s space to keep clear runs outside the room.`);
    }
  }
  for (const it of placed)
    for (const [x, y] of cellsOf(it, 'room', posMap)) {
      if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
      for (const other of body.get(idx(x, y)) || [])
        if (other !== it.id && typeOf(instById(other)).placement !== 'wall')
          add('room', [other, it.id], `${nameOf(instById(other))} is in the space ${nameOf(it)} needs kept clear.`);
    }
  for (const [k, ids] of body) {
    for (let a = 0; a < ids.length; a++)
      for (let b = a + 1; b < ids.length; b++) add('overlap', [ids[a], ids[b]], `${nameOf(instById(ids[a]))} overlaps ${nameOf(instById(ids[b]))}.`);
    for (const id of ids) {
      for (const other of access.get(k) || [])
        if (other !== id) add('access', [id, other], `${nameOf(instById(id))} blocks ${nameOf(instById(other))}'s working/access space.`);
      for (const other of danger.get(k) || [])
        if (other !== id) add('danger', [id, other], `${nameOf(instById(id))} is inside ${nameOf(instById(other))}'s exclusion zone.`);
    }
  }
  for (const [k, ids] of access) {
    for (const id of ids) {
      const t = typeOf(instById(id));
      if (cells[k] === 0 || cells[k] === 2) {
        const opening = placed.some(it => typeOf(it).passage && cellsOf(it, 'cells', posMap).some(([x, y]) => idx(x, y) === k));
        if (!opening)
          add('access-wall', [id], `${nameOf(instById(id))}'s ${t.clearancePurpose || 'operator space'} is blocked by a wall or outside floor.`);
      }
      for (const d of danger.get(k) || [])
        if (d !== id) add('danger-access', [id, d], `${nameOf(instById(id))}'s working space enters ${nameOf(instById(d))}'s exclusion zone.`);
    }
  }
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
    [...state.grid.cells],
    state.types.map(t => [t.id, t.rev, t.cells, t.access, t.wall, t.danger, extraProps(t)]),
    state.jobs.map(j => [j.steps, j.freq, j.loop]),
    state.rules,
    state.settings.aisle,
    state.settings.diagonal,
    state.settings.walkwayLevel,
  ]);
}
function mapIssues(key) {
  const map = mapFor(key);
  return checkLayout(map);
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
function prepareSearch(P) {
  const issues = errorsOf(checkLayout()),
    fixed = new Set(state.instances.filter(i => i.pinned || typeOf(i).placement === 'wall').map(i => i.id));
  for (const it of P.instances) {
    const id = P.ids[P.instances.indexOf(it)],
      real = instById(id);
    if (real && typeOf(real).placement === 'wall') it.pinned = true;
  }
  if (issues.length) {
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
  return P;
}
