/* ---------- resizing by hand: pull an edge or a corner, or type a size ----------
   Everything is counted in the squares it covers. Only the one being pulled changes; the others of its kind stay as they are. */

// The same shape made w × h squares. Each new square takes after the one at the same part of the old shape, and what lies
// outside (working space, wall side, exclusion zone) keeps its depth
function stretched(t, w, h) {
  const W = Math.max(...t.cells.map(c => c[0])) + 1, H = Math.max(...t.cells.map(c => c[1])) + 1;
  const from = (v, n, N) => v < 0 ? v : v >= n ? v - n + N : Math.floor((v + 0.5) * N / n);
  const redo = cells => {
    if (!cells || !cells.length) return [];
    const has = new Set(cells.map(c => c.join())), out = [], xs = cells.map(c => c[0]), ys = cells.map(c => c[1]);
    const x0 = Math.min(0, ...xs), x1 = w + Math.max(0, Math.max(...xs) - W + 1), y0 = Math.min(0, ...ys), y1 = h + Math.max(0, Math.max(...ys) - H + 1);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (has.has(from(x, w, W) + ',' + from(y, h, H))) out.push([x, y]);
    return out;
  };
  return { cells: redo(t.cells), access: redo(t.access), wall: redo(t.wall), danger: redo(t.danger) };
}
// turned a quarter, what is across on the floor is the depth of the thing itself
const turned = it => it.r % 2 === 1;
const canResize = it => !!it && it.placed && !typeOf(it).fill && !typeOf(it).cells.some(c => c[0] < 0 || c[1] < 0);
const SIZE_END = / [\d.,]+ × [\d.,]+ m( \d+)?$/;

// The size in metres of the thing itself once it is w × h squares: a side that was not pulled keeps the exact length it had
function pulledSize(it, w, h) {
  const t = typeOf(it), cs = state.grid.cellSize, was = getRots(t)[it.r], old = turned(it) ? [was.h, was.w] : [was.w, was.h], had = realSize(t);
  return { w: w === old[0] && had ? had.w : w * cs, d: h === old[1] && had ? had.d : h * cs };
}
// Make this one (or all of its kind) across × down squares, as seen on the floor, with its corner at x, y.
// real: the exact metres { w, d } of the thing itself, when someone typed them
function setItemSize(it, across, down, x, y, { all = false, real = null } = {}) {
  let t = typeOf(it);
  const [w, h] = turned(it) ? [down, across] : [across, down], shape = stretched(t, w, h), size = real || pulledSize(it, w, h);
  if (!all && state.instances.filter(i => i.typeId === t.id).length > 1) {
    const name = `${t.name.replace(SIZE_END, '')} ${sizeText(size.w, size.d)}`, look = q => JSON.stringify([q.cells, q.access, q.wall || [], q.danger || [], q.clear || null, q.placement]);
    const same = state.types.find(q => q !== t && q.name === name && look(q) === look({ ...t, ...shape }));
    t.qty = Math.max(0, t.qty - 1);
    if (same) { same.qty++; it.typeId = same.id; t = same; }
    else { t = { ...clone(t), id: uid(), qty: 1, name: uniqueName(name), rev: 0 }; state.types.push(t); it.typeId = t.id; }
  } else if (SIZE_END.test(t.name)) t.name = uniqueName(`${t.name.replace(SIZE_END, '')} ${sizeText(size.w, size.d)}`);
  Object.assign(t, shape, { size, rev: (t.rev || 0) + 1 });
  const turns = getRots(t).length;
  for (const i of state.instances) if (i.typeId === t.id) {
    const r = i.r % turns, to = i === it ? { x, y } : { x: i.x, y: i.y };   // a square looks the same turned
    const at = i.placed && fitsDrawing(i, r) ? onDrawing(i, to.x, to.y, r) : to;
    putAt(i, at.x, at.y, r);
  }
}

/* ---------- pulling ---------- */
const pulling = () => !!ui.resize || !!(ui.drag && ui.drag.moved);
function handleItem() {
  const it = instById(ui.selected);
  return ui.mode === 'arrange' && !ui.preview && !ui.placing && !ui.picking && !ui.bgTool && selection.size <= 1 && canResize(it) ? it : null;
}
// The handles sit just outside, so that even a small thing can still be taken hold of and moved. A thing only a few
// pixels across gets none (they come back on zooming in; its size can be typed), and none is drawn over another thing
function handlesOf(it) {
  const px = ui.px, [a, b, c, d] = roundOfItem(it), out = 6, x0 = a * px - out, y0 = b * px - out, x1 = c * px + out, y1 = d * px + out, list = [];
  const inWall = typeOf(it).placement === 'wall', along = turned(it) ? 'y' : 'x';
  if (Math.max(c - a, d - b) * px < 24) return list;
  for (const [hx, hy] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [1, 0], [0, 1], [-1, 0]]) {
    if (inWall && (along === 'x' ? hy : hx)) continue;   // as deep as its wall
    if (!inWall && !hx && x1 - x0 < 48 || !inWall && !hy && y1 - y0 < 48) continue;   // no room beside the corners
    const h = { hx, hy, x: hx < 0 ? x0 : hx ? x1 : (x0 + x1) / 2, y: hy < 0 ? y0 : hy ? y1 : (y0 + y1) / 2 };
    const under = bodyAt({ x: h.x / px, y: h.y / px });
    if (!under || under === it.id) list.push(h);
  }
  return list;
}
function handleAt(e) {
  const it = handleItem();
  const f = cellAtF(e), id = it && instanceAt(cellAt(e));
  if (!it || bodyAt(f) || (id && id !== it.id)) return null;   // over a thing's body, or beside another that is nearer, it is always a move
  const x = f.x * ui.px, y = f.y * ui.px, reach = e.pointerType === 'touch' ? 16 : 8;
  let best = null;
  for (const h of handlesOf(it)) { const d = Math.max(Math.abs(h.x - x), Math.abs(h.y - y)); if (d <= reach && (!best || d < best.d)) best = { ...h, d }; }
  return best && { it, hx: best.hx, hy: best.hy };
}
const handleCursor = h => h.hx && h.hy ? (h.hx === h.hy ? 'nwse-resize' : 'nesw-resize') : h.hx ? 'ew-resize' : 'ns-resize';
function resizeStart(e) {
  const h = handleAt(e);
  if (!h) return false;
  const ro = getRots(typeOf(h.it))[h.it.r], f = cellAtF(e), box = { x: h.it.x, y: h.it.y, w: ro.w, h: ro.h };
  ui.resize = { id: h.it.id, hx: h.hx, hy: h.hy, sx: f.x, sy: f.y, from: box, box };
  ui.hoverId = null; cv.style.cursor = handleCursor(h); render();
  return true;
}
function resizeMove(e) {
  const z = ui.resize, f = cellAtF(e), b = z.from, G = state.grid;
  // one side moves with the pointer, the other stays: at least one square, and never off the drawing
  const side = (dir, at, len, by, max) => {
    if (!dir) return [at, len];
    if (dir > 0) return [at, between(Math.round(len + by), 1, Math.max(1, max - at))];
    const to = between(Math.round(at + by), Math.min(0, at), at + len - 1);
    return [to, at + len - to];
  };
  const [x, w] = side(z.hx, b.x, b.w, f.x - z.sx, G.cols), [y, h] = side(z.hy, b.y, b.h, f.y - z.sy, G.rows);
  if (x === z.box.x && y === z.box.y && w === z.box.w && h === z.box.h) return;
  z.box = { x, y, w, h };
  render();
}
function resizeEnd() {
  const z = ui.resize, it = instById(z.id), a = z.from, b = z.box;
  ui.resize = null; cv.style.cursor = 'default';
  if (!it || (a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h)) return render();
  pushUndo();
  setItemSize(it, b.w, b.h, b.x, b.y);
  if (state.settings.strictDrops && !canPlace(it.id, it.x, it.y, it.r)) {
    undo(); redoStack.pop();
    return toast('That size doesn’t fit there, and View is set to only allow drops that fit');
  }
  ui.lastMoved = Date.now();
  refreshAll();
}
function resizeCancel() { ui.resize = null; cv.style.cursor = 'default'; render(); }
// while one is pulled: the new shape. Drawn with the floor, so that it is to the floor's scale
function drawPulled() {
  const z = ui.resize, it = z && instById(z.id), t = it && typeOf(it), b = z && z.box;
  if (t) {
    const [w, h] = turned(it) ? [b.h, b.w] : [b.w, b.h];
    const like = { ...t, ...stretched(t, w, h), size: pulledSize(it, w, h), id: t.id + '~', rev: [t.rev || 0, w, h].join('x') }, rots = getRots(like), ro = rots[it.r % rots.length];
    drawRoom(like, ro, b.x, b.y);
    if (ro.danger.length) drawDanger(like, ro, b.x, b.y);
    drawZone(like, ro, b.x, b.y, '#2e5eaa');
    drawShape(like, ro, b.x, b.y, { ...drawnName(it, true), alpha: 0.85, lw: 2 });
  }
}
// the handles, or the size in metres while one is pulled
function drawHandles() {
  const z = ui.resize, it = z && instById(z.id);
  g.save(); g.setLineDash([]);
  if (it) { const flip = turned(it), s = flip ? pulledSize(it, z.box.h, z.box.w) : pulledSize(it, z.box.w, z.box.h); sizeLabel(flip ? sizeText(s.d, s.w) : sizeText(s.w, s.d), z.box.x * ui.px, z.box.y * ui.px - 25, true); }
  else if (!pulling()) {
    const it = handleItem();
    if (it) for (const h of handlesOf(it)) {
      g.beginPath(); g.roundRect(h.x - 4.5, h.y - 4.5, 9, 9, 2.5);
      g.fillStyle = '#fff'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#2e5eaa'; g.stroke();
    }
  }
  g.restore();
}

/* ---------- typing ---------- */
function openSize(id = ui.selected) {
  const it = instById(id);
  if (!canResize(it)) return;
  const t = typeOf(it), ro = getRots(t)[it.r], cs = state.grid.cellSize, s = realSize(t) || (turned(it) ? { w: ro.h * cs, d: ro.w * cs } : { w: ro.w * cs, d: ro.h * cs });
  const many = state.instances.filter(i => i.typeId === t.id).length, inWall = t.placement === 'wall', num = v => String(Math.round(v * 1000) / 1000);
  ui.sizing = id;
  $('#szName').textContent = nameOf(it).replace(SIZE_END, '');
  $('#szA').value = num(turned(it) ? s.d : s.w); $('#szB').value = num(turned(it) ? s.w : s.d);
  const deep = turned(it) ? 'A' : 'B';
  for (const k of ['A', 'B']) $$('.sz' + k).forEach(e => e.classList.toggle('hidden', inWall && k === deep));
  $('#szAll').checked = false; $('#szAllRow').classList.toggle('hidden', many < 2); $('#szAllWords').textContent = `Change all ${many} of them`;
  sizeNote();
  openModal('#sizeModal');
  const first = inWall && deep === 'A' ? $('#szB') : $('#szA');
  first.focus(); first.select();
}
const sizeTyped = () => {
  const it = instById(ui.sizing), cs = state.grid.cellSize, a = +$('#szA').value, b = +$('#szB').value, t = it && typeOf(it), inWall = t && t.placement === 'wall', f = inWall ? cellsNear : cellsUp;
  if (!it || !(a > 0 && b > 0)) return null;
  const ro = getRots(t)[it.r], q = turned(it);
  return { it, a, b, w: inWall && q ? ro.w : f(a, cs), h: inWall && !q ? ro.h : f(b, cs) };
};
function sizeNote() {
  const z = sizeTyped(), cs = state.grid.cellSize;
  $('#szTakes').textContent = z && (differs(z.a, z.w * cs) || differs(z.b, z.h * cs)) && typeOf(z.it).placement !== 'wall' ? `Takes ${sizeText(z.w * cs, z.h * cs)} on the ${cs} m grid` : '';
}
function saveSize() {
  const z = sizeTyped();
  if (!z) return toast('Type a size in metres');
  if (z.w > state.grid.cols || z.h > state.grid.rows) return toast('That is bigger than the drawing');
  pushUndo();
  setItemSize(z.it, z.w, z.h, z.it.x, z.it.y, { all: $('#szAll').checked, real: turned(z.it) ? { w: z.b, d: z.a } : { w: z.a, d: z.b } });
  closeModals(); refreshAll();
}
$('#szSave').onclick = saveSize;
['szA', 'szB'].forEach(k => {
  $('#' + k).addEventListener('input', sizeNote);
  $('#' + k).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveSize(); } });
});
