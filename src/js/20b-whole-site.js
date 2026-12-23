/* ===================== THE WHOLE SITE COUNTS =====================
   Going into a building or a bay changes what is on the screen, never what is true. Each building keeps its own floor, so
   what reaches over the edge of one floor is worked out here, in metres on the site, and handed to the floor that is open.
   Floors at ground level can reach each other. Upper storeys are left out: the drawing has no heights yet. */
// every floor at ground level, with where its corner is on the site: { s, x, y, name }. The site itself has no name
function groundFloors() {
  const root = siteState(), cs = root.grid.cellSize, out = [{ s: root, x: 0, y: 0, name: '' }];
  for (const p of root.places || []) {
    const a = areaOnSite(p.area), f = p.storeys[0];
    if (a && f) out.push({ s: f.s, x: a.x * cs - f.ox, y: a.y * cs - f.oy, name: placeName(a) });
  }
  return out;
}
// what stands on a floor and how far it reaches, as boxes in metres on the site
function footprints(f, posMap = null) {
  return withFloor(f.s, () => {
    const cs = f.s.grid.cellSize, box = ([x, y]) => ({ x0: f.x + x * cs, y0: f.y + y * cs, x1: f.x + (x + 1) * cs, y1: f.y + (y + 1) * cs, c: [x, y] });
    return f.s.instances.filter(i => (posMap ? posMap[i.id] : i.placed)).map(i => ({ id: i.id, name: nameOf(i), wall: typeOf(i).placement === 'wall',
      body: cellsOf(i, 'cells', posMap).map(box), danger: typeOf(i).danger?.length ? cellsOf(i, 'danger', posMap).map(box) : [] }));
  });
}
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
  for (const b of boxes) for (let y = Math.floor((b.y0 - f.y) / cs + 0.02); y < (b.y1 - f.y) / cs - 0.02; y++) for (let x = Math.floor((b.x0 - f.x) / cs + 0.02); x < (b.x1 - f.x) / cs - 0.02; x++) {
    const k = y * cols + x;
    if (x < 0 || y < 0 || x >= cols || y >= rows || seen.has(k) || !kinds.includes(cells[k])) continue;
    seen.add(k); out.push([x, y]);
  }
  return out;
}
// the open floor and the others it can reach, or null when there is only one
function floorsAround() {
  if (!(siteState().places || []).length) return null;
  const all = groundFloors(), here = all.find(f => f.s === state);
  return here ? { here, others: all.filter(f => f !== here) } : null;
}
/* What the open floor has to know about the others, the same rules as on one floor. `add` is checkLayout's own */
function reachIssues(add, posMap = null) {
  const near = floorsAround();
  if (!near) return;
  const mine = footprints(near.here, posMap), at = l => l.map(b => b.c);
  for (const f of near.others) {
    const where = f.name ? `in ${f.name}` : 'out on the site';
    for (const o of footprints(f)) {
      for (const i of mine) {
        const inTheirs = sharedBoxes(i.body, o.danger), inMine = sharedBoxes(i.danger, o.body), both = i.wall || o.wall ? [] : sharedBoxes(i.body, o.body);
        if (inTheirs.length) add('reach-in:' + o.id, [i.id], `${i.name} is inside the exclusion zone of ${o.name}, ${where}.`, 'error', at(inTheirs));
        if (inMine.length) add('reach-out:' + o.id, [i.id], `${o.name}, ${where}, is inside ${i.name}'s exclusion zone.`, 'error', at(inMine));
        if (both.length) add('reach-on:' + o.id, [i.id], `${i.name} is in the same spot as ${o.name}, ${where}.`, 'error', at(both));
      }
      const walked = paintedUnder(near.here, o.danger, [3, 4]);
      if (walked.length) add('reach-walk:' + o.id, [], `The exclusion zone of ${o.name}, ${where}, covers a walkway or keep-clear floor here.`, 'warning', walked);
    }
    for (const i of mine) {
      const out = paintedUnder(f, i.danger, [3, 4]);
      if (out.length) add('reach-floor:' + f.name, [i.id], `${i.name}'s exclusion zone covers a walkway or keep-clear floor ${where}.`, 'warning', at(i.danger.filter(b => paintedUnder(f, [b], [3, 4]).length)));
    }
  }
}
// squares of the open floor that something on another floor reaches over. Whatever finds a spot by itself keeps off them
function reachedSquares() {
  const near = floorsAround(), cols = state.grid.cols;
  if (!near) return [];
  return near.others.flatMap(f => footprints(f).flatMap(o => paintedUnder(near.here, o.danger, [1]).map(([x, y]) => y * cols + x)));
}
// exclusion zones that reach in from other floors, drawn like any other, with the name of what they belong to
function drawReach() {
  const near = floorsAround();
  if (!near) return;
  const { cols, rows, cellSize: cs } = state.grid, h = near.here, k = PX / cs, at = b => [(b.x0 - h.x) * k, (b.y0 - h.y) * k, (b.x1 - b.x0) * k, (b.y1 - b.y0) * k];
  for (const f of near.others) for (const o of footprints(f)) {
    // only what lands on this floor: outside it, the picture of the surroundings shows it already
    const seen = o.danger.filter(b => paintedUnder(h, [b], [1, 3, 4]).length);
    if (!seen.length) continue;
    g.save();
    g.beginPath(); g.rect(0, 0, cols * PX, rows * PX); g.clip();
    g.fillStyle = patternFor(g, 'danger');
    for (const b of seen) g.fillRect(...at(b));
    const has = new Set(o.danger.map(b => b.c.join())), s = seen[0].x1 - seen[0].x0;
    g.strokeStyle = '#dc2626'; g.lineWidth = Math.max(1.2, PX / 10); g.setLineDash([Math.max(3, PX / 3), Math.max(2, PX / 5)]);
    g.beginPath();
    for (const b of seen) {
      const [x, y, w] = at(b), [c, r] = b.c;
      if (!has.has(c + ',' + (r - 1))) { g.moveTo(x, y); g.lineTo(x + w, y); }
      if (!has.has(c + ',' + (r + 1))) { g.moveTo(x, y + w); g.lineTo(x + w, y + w); }
      if (!has.has((c - 1) + ',' + r)) { g.moveTo(x, y); g.lineTo(x, y + w); }
      if (!has.has((c + 1) + ',' + r)) { g.moveTo(x + w, y); g.lineTo(x + w, y + w); }
    }
    g.stroke(); g.setLineDash([]);
    if (s * k * Math.sqrt(seen.length) > 34) {
      const q = spanOf(seen), words = o.name + (f.name ? ', ' + f.name : ', on the site'), size = Math.max(9, Math.min(13, PX * 0.8));
      g.font = `600 ${size}px system-ui,"Segoe UI",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const w = g.measureText(words).width + 8, X = Math.max(w / 2, Math.min(cols * PX - w / 2, ((q.x0 + q.x1) / 2 - h.x) * k)), Y = Math.max(size, (q.y0 - h.y) * k - size * 0.8);   // above it, so a thing standing in it does not hide the name
      g.fillStyle = 'rgba(255,255,255,.88)'; g.fillRect(X - w / 2, Y - size * 0.75, w, size * 1.5);
      g.fillStyle = '#b91c1c'; g.fillText(words, X, Y);
    }
    g.restore();
  }
}
