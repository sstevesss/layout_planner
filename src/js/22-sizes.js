/* ---------- real sizes ---------- */
// The floor is whole cells, so typed sizes are rounded the safe way: objects and the space round
// them up, the floor down. A thing in a wall goes to the nearest cell, to match the wall.
// t.size = {w, d} in metres is what was typed. It is only used while the cells are still the plain
// rectangle made from it (see realSize), so it can never describe a shape that has been redrawn.
const cellsUp = (m, cs) => Math.max(1, Math.ceil(m / cs - 1e-9));
const cellsNear = (m, cs) => Math.max(1, Math.round(m / cs));
const cellsDown = (m, cs) => Math.floor(m / cs + 1e-9);
// up to the millimetre: fmtM would show 1.25 as 1.3
const fmtSize = v => (Math.round(v * 1000) / 1000).toLocaleString();
const sizeText = (w, d) => `${fmtSize(w)} × ${fmtSize(d)} m`;
const differs = (a, b) => Math.abs(a - b) > 1e-6;

function realSize(t, cs = state.grid.cellSize) {
  const s = t && t.size;
  if (!s || !Number.isFinite(s.w) || !Number.isFinite(s.d) || !(s.w > 0 && s.d > 0)) return null;
  const w = Math.max(...t.cells.map(c => c[0])) + 1, h = Math.max(...t.cells.map(c => c[1])) + 1;
  const rectangle = t.cells.length === w * h && new Set(t.cells.map(c => c.join())).size === w * h &&
    t.cells.every(([x, y]) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0);
  const fits = (n, m) => n === cellsUp(m, cs) || (t.placement === 'wall' && n === cellsNear(m, cs));
  return rectangle && fits(w, s.w) && fits(h, s.d) ? s : null;
}

// The size on an object card: the real one first when the grid takes something else
function cardSize(t, gw, gd, working) {
  const s = realSize(t), grid = sizeText(gw, gd), plus = working ? ' plus working space' : '';
  return s && (differs(s.w, gw) || differs(s.d, gd)) ? `${sizeText(s.w, s.d)}, takes ${grid} on the grid${working ? ',' + plus : ''}` : grid + plus;
}
// The label over the selected object. Odd turns are quarter turns, so width and depth swap.
function floorSize(t, it, ro) {
  const cs = state.grid.cellSize, s = realSize(t);
  if (!s) return sizeText(ro.w * cs, ro.h * cs);
  return it.r % 2 ? sizeText(s.d, s.w) : sizeText(s.w, s.d);
}
// The line under the width and depth fields: only when the grid takes something else
function takesNote(w, d, inWall) {
  const cs = state.grid.cellSize, f = inWall ? cellsNear : cellsUp;
  if (!(w > 0 && d > 0)) return '';
  const gw = f(w, cs) * cs, gd = f(d, cs) * cs;
  return differs(w, gw) || differs(d, gd) ? `Takes ${sizeText(gw, gd)} on the ${cs} m grid` : '';
}
function libNote() {
  if (libSel) $('#libTakes').textContent = takesNote(+$('#libW').value, +$('#libD').value, libSel.placement === 'wall');
}
function quickNote() { $('#qTakes').textContent = takesNote(+$('#qw').value, +$('#qd').value, false); }

// For a new cell size: the same type built again from its real size, or null if the simple builder
// would not give exactly the shape it has now (so someone has changed it, and we must not guess).
function rebuilt(t, cs) {
  const old = state.grid.cellSize, s = realSize(t);
  if (!s) return null;
  const p = LIBRARY.find(p => p.key === t.libraryKey) || { key: 'custom', op: t.access.length ? 1 : 0 };
  const shape = x => JSON.stringify(['cells', 'access', 'wall', 'danger'].map(k => (x[k] || []).map(c => c.join()).sort()));
  if (shape(libType(p, s.w, s.d, 1, '', old)) !== shape(t)) return null;
  const n = libType(p, s.w, s.d, 1, '', cs);
  return realSize({ ...t, cells: n.cells }, cs) ? n : null;
}
// Called before a floor with another cell size replaces this one
function resizeTypes(cs) {
  if (cs === state.grid.cellSize) return;
  for (const t of state.types) {
    const n = rebuilt(t, cs);
    if (!n) { delete t.size; continue; }
    Object.assign(t, { cells: n.cells, access: n.access, wall: n.wall, danger: n.danger, rev: (t.rev || 0) + 1 });
    const turns = getRots(t).length;
    state.instances.forEach(i => { if (i.typeId === t.id && i.r >= turns) i.r = 0; });
  }
}

// The words under the New floor fields
function floorNote() {
  const L = +$('#naL').value, W = +$('#naW').value, cs = +$('#naCS').value, lines = [];
  const cut = [L, W].filter((v, i, a) => v >= cs && differs(v, cellsDown(v, cs) * cs) && a.indexOf(v) === i);
  if (cut.length) lines.push(cut.map((v, i) => `${fmtSize(v)} m ${i ? '' : 'is drawn '}as ${fmtSize(cellsDown(v, cs) * cs)} m`).join(' and ') +
    ', so nothing looks like it fits when it doesn’t.');
  if (cs > 0.25) lines.push('Smaller squares follow real sizes more closely.');
  lines.push('This replaces the current floor and clears painted named areas (the list of areas is kept). Your objects and jobs are kept; placed objects go back to your objects list.');
  let html = lines.join('<br>');
  if (cs !== state.grid.cellSize && state.types.length) {
    const redrawn = state.types.filter(t => rebuilt(t, cs)).length, rest = state.types.length - redrawn;
    html += '<br><b class="bad">Heads up:</b> ' +
      (redrawn ? 'objects made from measurements are redrawn for the new cell size where their shape has not been changed. ' : '') +
      (rest ? `${redrawn ? 'The others' : 'Objects'} are drawn in cells, so changing the cell size changes their real-world size. ` : '') +
      'Check them in step 2.';
  }
  $('#naNote').innerHTML = html;
}
function wireSizes() {
  ['libW', 'libD'].forEach(id => $('#' + id).addEventListener('input', libNote));
  ['qw', 'qd'].forEach(id => $('#' + id).addEventListener('input', quickNote));
  ['naL', 'naW'].forEach(id => $('#' + id).addEventListener('input', floorNote));
}
