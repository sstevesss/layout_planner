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
  // a thing in a wall is as deep as the wall: usually one square
  return rectangle && fits(w, s.w) && (fits(h, s.d) || (t.placement === 'wall' && h === 1)) ? s : null;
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
  const gw = f(w, cs) * cs, gd = inWall ? wallCells(d, libSel.d, cs) * cs : f(d, cs) * cs;
  if (inWall) return differs(w, gw) ? `Takes ${fmtSize(gw)} m of wall on the ${cs} m grid` : '';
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
  // (an opening saved before they were made one square deep was as deep as its depth)
  const made = [p, ...(p.placement === 'wall' ? [{ ...p, d: 0 }] : [])];
  if (!made.some(q => shape(libType(q, s.w, s.d, 1, '', old)) === shape(t))) return null;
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
    state.instances.forEach(i => { if (i.typeId === t.id && i.r >= turns) putAt(i, i.x, i.y, 0); });
  }
}

// ---------- square sizes for a new floor ----------
const MAX_SQUARES = 220, SQUARE_SIZES = [1, 0.5, 0.25, 0.1];
// squares across the drawing: the floor, its walls and the spare squares round them
const squaresNeeded = (m, cs, margin, walls) => cellsDown(m, cs) + 2 * margin + (walls ? 2 : 0);
const floorFields = () => ({ L: +$('#naL').value, W: +$('#naW').value, cs: +$('#naCS').value, margin: Math.max(0, +$('#naM').value | 0), walls: $('#naWalls').checked });
// the largest square size that draws both lengths exactly, if there is one
const exactSize = (L, W) => SQUARE_SIZES.find(cs => [L, W].every(v => !differs(v, cellsDown(v, cs) * cs)));
// The spare margin is counted in squares, and four 0.1 m squares are not much: keep it about a metre,
// or less where that would not fit. A margin someone has typed is left alone
function floorMargin() {
  const el = $('#naM');
  if (el.dataset.typed) return;
  const { L, W, cs, walls } = floorFields();
  let m = cs < 0.25 ? 10 : 4;
  while (m > 0 && cs < 0.25 && squaresNeeded(Math.max(L, W), cs, m, walls) > MAX_SQUARES) m--;
  el.value = m;
}
// 0.1 m squares are only offered for a floor they can hold
function offerFine() {
  const { L, W, walls } = floorFields(), o = $('#naCS option[value="0.1"]'), big = squaresNeeded(Math.max(L || 0, W || 0), 0.1, 0, walls) > MAX_SQUARES;
  o.disabled = big;
  o.textContent = big ? `0.1 m (only up to ${fmtSize((MAX_SQUARES - (walls ? 2 : 0)) * 0.1)} m)` : '0.1 m (very fine)';
  if (big && $('#naCS').value === '0.1') $('#naCS').value = '0.25';
}

// The words under the New floor fields
function floorNote() {
  offerFine();
  floorMargin();
  const L = +$('#naL').value, W = +$('#naW').value, cs = +$('#naCS').value, lines = [];
  const cut = [L, W].filter((v, i, a) => v >= cs && differs(v, cellsDown(v, cs) * cs) && a.indexOf(v) === i);
  if (cut.length) lines.push(cut.map((v, i) => `${fmtSize(v)} m ${i ? '' : 'is drawn '}as ${fmtSize(cellsDown(v, cs) * cs)} m`).join(' and ') +
    ', so nothing looks like it fits when it doesn’t.');
  const exact = L >= 0.5 && W >= 0.5 ? exactSize(L, W) : null;
  const offer = cut.length && exact && !$(`#naCS option[value="${exact}"]`).disabled ? exact : null;
  $('#naExact').innerHTML = offer ? `<button type="button" class="btn sm" id="naUseExact" data-cs="${offer}">Use ${offer} m squares: exact</button>` : '';
  if (cs > 0.25) lines.push('Smaller squares follow real sizes more closely.');
  if (cs < 0.25) lines.push('0.1 m squares take more work: moving things, checking and finding better layouts are slower' + (L * W > 40 ? ', noticeably so in a room this size.' : '.'));
  lines.push('This replaces the current floor and clears painted named areas (the list of areas is kept). Your objects and jobs are kept; placed objects go back to your objects list.');
  if (hasTraffic()) lines.push('Your traffic plan is kept, the same distance from the top left corner. Check it on the new floor.');
  let html = lines.join('<br>');
  if (cs !== state.grid.cellSize && state.types.length) {
    const redrawn = state.types.filter(t => rebuilt(t, cs)).length, rest = state.types.length - redrawn;
    html += '<br><b class="bad">Heads up:</b> ' +
      (redrawn ? 'objects made from measurements are redrawn for the new cell size where their shape has not been changed. ' : '') +
      (rest ? `${redrawn ? 'The others' : 'Objects'} are drawn in cells, so changing the cell size changes their real-world size. ` : '') +
      'Check the sizes in your list of objects.';
  }
  $('#naNote').innerHTML = html;
}
function wireSizes() {
  ['libW', 'libD'].forEach(id => $('#' + id).addEventListener('input', libNote));
  ['qw', 'qd'].forEach(id => $('#' + id).addEventListener('input', quickNote));
  ['naL', 'naW'].forEach(id => $('#' + id).addEventListener('input', floorNote));
  $('#naM').addEventListener('input', e => { e.target.dataset.typed = '1'; });
  $('#naWalls').addEventListener('change', floorNote);
  $('#naExact').addEventListener('click', e => {
    const cs = e.target.closest('[data-cs]')?.dataset.cs;
    if (cs) { $('#naCS').value = cs; floorNote(); $('#naCS').focus(); }
  });
}
