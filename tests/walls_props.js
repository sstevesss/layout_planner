/* Property checks for src/js/02b-walls.js and 02c-true-size.js, run inside the page by tests/true_size.py. Returns { what, n, bad } lists */
function wallProps(seed, rounds) {
  let s = seed;
  const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pick = l => l[int(0, l.length - 1)], bad = [], did = {};
  const fail = (what, more) => { if (bad.length < 12) bad.push(what + ': ' + JSON.stringify(more).slice(0, 900)); };
  const count = (k, n = 1) => { did[k] = (did[k] || 0) + n; };
  const grid = (cols, rows, cellSize, v = 1) => ({ cols, rows, cellSize, cells: new Uint8Array(cols * rows).fill(v) });
  const fill = (g, x, y, w, h, v = 2) => { for (let b = Math.max(0, y); b < Math.min(g.rows, y + h); b++) for (let a = Math.max(0, x); a < Math.min(g.cols, x + w); a++) g.cells[b * g.cols + a] = v; };
  // a building cut into rooms, with doorways, pillars and stubs: what people paint
  function building() {
    const cs = pick([1, 0.5, 0.25, 0.1]), t = cs < 0.5 ? int(1, 2) : 1, g = grid(int(24, 70), int(20, 50), cs), m = int(0, 3);
    fill(g, m, m, g.cols - 2 * m, t); fill(g, m, g.rows - m - t, g.cols - 2 * m, t); fill(g, m, m, t, g.rows - 2 * m); fill(g, g.cols - m - t, m, t, g.rows - 2 * m);
    const cut = (x, y, w, h, deep) => {
      if (deep > 3 || rnd() < 0.15) return;
      if (w > h ? w < 12 : h < 12) return;
      if (w > h) { const at = int(4, w - 5 - t); fill(g, x + at, y, t, h); if (rnd() < 0.6) fill(g, x + at, y + int(1, h - 3), t, 2, 1); cut(x, y, at, h, deep + 1); cut(x + at + t, y, w - at - t, h, deep + 1); }
      else { const at = int(4, h - 5 - t); fill(g, x, y + at, w, t); if (rnd() < 0.6) fill(g, x + int(1, w - 3), y + at, 2, t, 1); cut(x, y, w, at, deep + 1); cut(x, y + at + t, w, h - at - t, deep + 1); }
    };
    cut(m + t, m + t, g.cols - 2 * m - 2 * t, g.rows - 2 * m - 2 * t, 0);
    for (let k = int(0, 2); k--;) fill(g, int(0, g.cols - 2), int(0, g.rows - 2), int(1, 2), int(1, 2));
    return g;
  }
  // anything at all
  function mess() {
    const g = grid(int(1, 40), int(1, 30), pick([1, 0.5, 0.25, 0.2, 0.1]), int(0, 1));
    for (let k = int(0, 12); k--;) {
      const how = int(0, 4), v = pick([2, 2, 2, 1, 0, 3, 4]);
      if (how === 0) fill(g, int(0, g.cols), int(0, g.rows), int(1, 25), int(1, 2), v);
      else if (how === 1) fill(g, int(0, g.cols), int(0, g.rows), int(1, 2), int(1, 25), v);
      else if (how === 2) { let x = int(0, g.cols), y = int(0, g.rows); const dx = pick([-1, 1]), dy = pick([-1, 1]), t = int(1, 3); for (let i = int(3, 25); i--; x += dx, y += rnd() < 0.7 ? dy : 0) fill(g, x, y, t, 1, 2); }
      else if (how === 3) { const X = int(0, g.cols), Y = int(0, g.rows), r = int(1, 7); for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) fill(g, X + x, Y + y, 1, 1, v); }
      else for (let i = int(5, 60); i--;) fill(g, int(0, g.cols), int(0, g.rows), 1, 1, v);
    }
    return g;
  }
  const same = (g, plan) => paintWalls(plan, g).every((v, i) => v === (g.cells[i] === 2 ? 1 : 0));
  // which walls and blocks touch: nothing that touched may come apart
  const touching = p => { const l = []; p.walls.forEach((a, i) => { p.walls.slice(i + 1).forEach(b => { if (wallsTouch(p, a, b)) l.push(a.id + '+' + b.id); }); p.blocks.forEach((b, n) => { if (wallBoxes(p, a).some(q => boxesTouch(q, blockBox(b)))) l.push(a.id + '+b' + n); }); }); return l; };
  const joins = p => p.walls.map(w => w.ends.map(e => e.wall || '-').join('/')).join();
  for (let n = 0; n < rounds; n++) {
    const real = rnd() < 0.6, g = real ? building() : mess(), plan = readWalls(g);
    count('floors'); count('walls', plan.walls.length);
    const sq = g.cells.filter(v => v === 2).length;
    if (!same(g, plan)) fail('repaints other squares', { g: { ...g, cells: [...g.cells].join('') } });
    if (wallFaults(plan).length) fail('faults after reading', wallFaults(plan));
    if (sq && !plan.walls.length && real) fail('a building read as blocks only', { cols: g.cols, rows: g.rows });
    if (!plan.walls.length) continue;
    const rooms = wallRooms(plan).length, was = joins(plan);
    if (rooms) count('rooms', rooms);
    // an end left free at a doorway may be pulled away from it, and that opens the loop
    const loose = plan.walls.some(w => w.ends.some(e => e.wall === undefined));
    if (rooms && !loose) count('floors with every end joined');
    let held = new Set(touching(plan));
    for (let k = 0; k < 12; k++) {
      const w = pick(plan.walls), before = JSON.stringify(plan), by = pick([0.001, 0.05, 0.1, 0.5, 1, 3, 40, rnd() * 4]) * pick([-1, 1]);
      let r, what;
      if (rnd() < 0.7) {
        what = ['move', w.id, w.at + by]; r = moveWall(plan, w.id, w.at + by); count('moves'); if (r.moved) count('moved');
        if (!r.moved && before !== JSON.stringify(plan)) fail('said it did not move, but it did', what);
        if (Math.abs(r.moved) > Math.abs(by) + 1e-6 || r.moved * by < 0) fail('went too far or the wrong way', [what, r]);
        if (Math.abs(r.moved - by) > 1e-3 && r.stop === null) fail('stopped without saying why', [what, r]);
        // nothing else moves across itself
        const pack = new Set(wallPack(plan, w.id).map(o => o.id)), old = JSON.parse(before);
        for (const o of plan.walls) if (!pack.has(o.id) && o.at !== wallById(old, o.id).at) fail('moved a wall that was not touched', [what, o.id]);
      } else {
        const len = rnd() < 0.1 ? pick([0, -1, NaN, Infinity]) : Math.max(0.3, wallLength(plan, w.id) + by), end = int(0, 1);
        what = ['length', w.id, len, end]; r = setWallLength(plan, w.id, len, end); count('lengths');
        if (Math.abs(wallLength(plan, w.id) - r.length) > 1e-9) fail('says another length than it has', [what, r]);
        if (r.moved && r.stop === null) { count('exact lengths'); if (Math.abs(r.length - len) > 2e-6) fail('not the length asked for', [what, r]); }
      }
      const f = wallFaults(plan);
      if (f.length) { fail('faults after ' + what, { f, before }); break; }
      const now = new Set(touching(plan)), lost = [...held].filter(t => !now.has(t));
      if (lost.length) { fail('came apart after ' + what, { lost, before }); break; }
      if (joins(plan) !== was) { fail('a join changed after ' + what, before); break; }
      if (plan.walls.some(o => !(wallLength(plan, o.id) > 0) && wallLength(JSON.parse(before), o.id) > 0)) { fail('no length left after ' + what, before); break; }
      if (real && rooms !== wallRooms(plan).length && !loose) { fail('rooms ' + rooms + ' to ' + wallRooms(plan).length + ' after ' + what, before); break; }
      held = now;
      // on whatever squares, a joined end is still painted against its wall
      const cs = pick([1, 0.5, 0.25]), G = { cols: Math.ceil(g.cols * g.cellSize / cs) + 60, rows: Math.ceil(g.rows * g.cellSize / cs) + 60, cellSize: cs };
      if (k === 11 && real) {
        const m = paintWalls(plan, G), first = v => Math.floor(v / cs + 1e-6);
        for (const o of plan.walls) o.ends.forEach(e => {
          if (e.wall === undefined) return;
          const c = wallById(plan, e.wall), x = first(o.flat ? c.at : o.at), y = first(o.flat ? o.at : c.at);
          const some = [0, -1].some(a => [0, -1].some(b => m[(y + b) * G.cols + x + a]));
          if (x > 0 && y > 0 && x < G.cols && y < G.rows && !some) fail('a corner lost on coarse squares', { o, c, cs });
        });
        count('coarse floors');
      }
    }
  }
  return { bad, did };
}
