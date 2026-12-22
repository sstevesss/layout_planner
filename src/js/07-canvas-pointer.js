/* ---------- canvas interaction ---------- */
function cellAt(e) {
  const r = cv.getBoundingClientRect();
  return { x: Math.floor((e.clientX - r.left) / ui.px), y: Math.floor((e.clientY - r.top) / ui.px) };
}
function cellAtF(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) / ui.px, y: (e.clientY - r.top) / ui.px };
}
const inBounds = c => c.x >= 0 && c.y >= 0 && c.x < state.grid.cols && c.y < state.grid.rows;
function instanceAtBase(c) {
  const items = itemsFor(ui.preview ? ui.preview.map : null, true, null);
  for (let k = items.length - 1; k >= 0; k--) { const o = items[k]; if (o.ro.set.has((c.x - o.x) + ',' + (c.y - o.y))) return o.it.id; }
  return null;
}
function instanceAt(c) {
  if (!ui.layer || ui.layer === 'all') return instanceAtBase(c);
  for (let k = state.instances.length - 1; k >= 0; k--) {
    const it = state.instances[k];
    if (it.placed && (typeOf(it).layer || 'contents') === ui.layer && cellsOf(it).some(([x, y]) => x === c.x && y === c.y)) return it.id;
  }
  return null;
}

function setCell(x, y) {
  const { cols, rows, cells, zones } = state.grid;
  if (x < 0 || y < 0 || x >= cols || y >= rows) return;
  if (ui.paintLayer === 'zone') zones[y * cols + x] = ui.zonePaint;
  else cells[y * cols + x] = ui.paintVal;
}
function paintAt(c) { const b = ui.brush, o = Math.floor((b - 1) / 2); for (let dy = 0; dy < b; dy++) for (let dx = 0; dx < b; dx++) setCell(c.x - o + dx, c.y - o + dy); }
function paintLine(a, b) {
  let x0 = a.x, y0 = a.y; const dx = Math.abs(b.x - x0), dy = -Math.abs(b.y - y0), sx = x0 < b.x ? 1 : -1, sy = y0 < b.y ? 1 : -1;
  let err = dx + dy;
  for (;;) { paintAt({ x: x0, y: y0 }); if (x0 === b.x && y0 === b.y) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; } }
}
function applyRect() {
  const { a, b } = ui.rect, x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++)
    if (ui.paintShape === 'fill' || x === x0 || x === x1 || y === y0 || y === y1) setCell(x, y);
}
function afterPaint() {
  const n = validateLayout();
  if (n) toast(`${n} object${n > 1 ? 's' : ''} went back to your objects list because the floor or area under ${n > 1 ? 'them' : 'it'} changed`);
  markBase(); renderBank(); renderZones(); renderAreaInfo(); scheduleEval(); render(); autosave();
}
function ghostFor(id, c, r) {
  const ro = getRots(typeById(instById(id).typeId))[r];
  return { x: c.x - Math.floor((ro.w - 1) / 2), y: c.y - Math.floor((ro.h - 1) / 2) };
}
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  const c = cellAt(e);
  if (ui.bgTool === 'cal') { calClick(cellAtF(e)); return; }
  if (ui.bgTool === 'move') { const f = cellAtF(e); pushUndo(); ui.bgDrag = { sx: f.x, sy: f.y, ox: state.bg.x, oy: state.bg.y }; return; }
  if (ui.preview) return toast('You are viewing another layout. Apply or restore it, or go back to current, to edit.');
  if (ui.placing) {
    // Touch has no hover, so put the ghost where the finger lands first
    if (e.pointerType && e.pointerType !== 'mouse') { const p = ui.placing, gp = ghostFor(p.id, c, p.r); Object.assign(p, gp, { hasPos: true, cell: c }); p.ok = canPlace(p.id, p.x, p.y, p.r); }
    dropPlacing(); return;
  }
  if (ui.mode === 'paint') {
    pushUndo();
    ui.painting = { last: c };
    if (ui.paintShape === 'brush') { paintAt(c); markBase(); render(); }
    else { ui.rect = { a: c, b: c }; render(); }
  } else {
    const id = instanceAt(c);
    if (e.shiftKey && id) { if(selection.has(id))selection.delete(id);else selection.add(id);ui.selected=id;updateSelTools();render();return; }
    if (id && !selection.has(id)) { const group=instById(id).group;selection=new Set(group?state.instances.filter(i=>i.group===group&&i.placed).map(i=>i.id):[id]); }
    if(!id)selection.clear();
    ui.selected = id;
    if (id) { const it = instById(id); ui.drag = { id, offX: c.x - it.x, offY: c.y - it.y, r: it.r, x: it.x, y: it.y, moved: false, ok: true, start: c }; }
    updateSelTools(); render();
  }
});
window.addEventListener('pointermove', e => {
  if (!state) return;
  const c = cellAt(e);
  if (e.target === cv) updateHover(c);
  if (ui.bgDrag) {
    const f = cellAtF(e), d = ui.bgDrag;
    state.bg.x = d.ox + f.x - d.sx; state.bg.y = d.oy + f.y - d.sy;
    markBase(); render();
  } else if (ui.bgTool === 'cal') {
    if (ui.calPts.length === 1) { ui.calMouse = cellAtF(e); render(); }
  } else if (ui.painting) {
    if (ui.paintShape === 'brush') { if (c.x !== ui.painting.last.x || c.y !== ui.painting.last.y) { paintLine(ui.painting.last, c); ui.painting.last = c; markBase(); render(); } }
    else { const nb = { x: Math.max(0, Math.min(state.grid.cols - 1, c.x)), y: Math.max(0, Math.min(state.grid.rows - 1, c.y)) }; if (nb.x !== ui.rect.b.x || nb.y !== ui.rect.b.y) { ui.rect.b = nb; render(); } }
  } else if (ui.drag) {
    const d = ui.drag;
    if (!d.moved && (c.x !== d.start.x || c.y !== d.start.y)) d.moved = true;
    if (d.moved) {
      const snapped = snapDraft(d.id,c.x-d.offX,c.y-d.offY,d.r,e.altKey); const nx=snapped.x,ny=snapped.y;d.r=snapped.r;
      if (nx !== d.x || ny !== d.y || !d.fresh) { d.x = nx; d.y = ny; d.why = placeReason(d.id, nx, ny, d.r); d.ok = !d.why; d.fresh = true; }
      render();
    }
  } else if (ui.placing && e.target === cv) {
    const p = ui.placing, gp0=ghostFor(p.id,c,p.r),gpos=snapDraft(p.id,gp0.x,gp0.y,p.r,e.altKey);p.r=gpos.r;
    if (gpos.x !== p.x || gpos.y !== p.y || !p.hasPos) { p.x = gpos.x; p.y = gpos.y; p.hasPos = true; p.ok = canPlace(p.id, p.x, p.y, p.r); p.cell = c; render(); }
  } else if (ui.mode === 'arrange' && e.target === cv && !ui.preview) {
    const h = inBounds(c) ? instanceAt(c) : null;
    if (h !== ui.hoverId) { ui.hoverId = h; cv.style.cursor = h ? 'grab' : 'default'; render(); }
  }
});
window.addEventListener('pointerup', () => {
  if (ui.bgDrag) { ui.bgDrag = null; renderPlan(); autosave(); return; }
  if (ui.painting) {
    if (ui.rect) { applyRect(); ui.rect = null; }
    ui.painting = null;
    afterPaint();
  } else if (ui.drag) {
    const d = ui.drag; ui.drag = null;
    if (d.moved) {
      if (d.ok || !state.settings.strictDrops) { commitDraftDrag(d); }
      else { toast('Can’t go there: ' + whyText(placeReason(d.id, d.x, d.y, d.r))); render(); }
    }
  }
});
function updateHover(c) {
  const g0 = state.grid;
  if (!inBounds(c)) { $('#stHover').textContent = '–'; return; }
  const k = c.y * g0.cols + c.x, v = g0.cells[k], z = g0.zones[k];
  const id = instanceAt(c), nm = id ? ' · ' + typeById(instById(id).typeId).name : '';
  const zn = z && state.zones[z - 1] ? ' · area: ' + state.zones[z - 1].name : '';
  $('#stHover').textContent = `x ${fmtM(c.x * g0.cellSize)} m, y ${fmtM(c.y * g0.cellSize)} m · ${CELL_NAMES[v]}${zn}${nm}`;
}
cv.addEventListener('pointerleave', e => { $('#stHover').textContent = '–'; if (ui.placing && (!e.pointerType || e.pointerType === 'mouse')) { ui.placing.hasPos = false; render(); } });
function startPlacing(typeId) {
  if (ui.preview) exitPreview();
  const it = state.instances.find(i => i.typeId === typeId && !i.placed);
  if (!it) return toast('All of these are already placed. Increase the quantity to add more.');
  setMode('arrange');
  ui.placing = { id: it.id, typeId, r: 0, hasPos: false, ok: false };
  cv.style.cursor = 'copy';
  const t = typeById(typeId);
  toast('Click on the grid to place · R rotates · Esc stops' + ((t.wall || []).length ? ' · the dark edge must touch a wall' : ''));
}
function dropPlacing() {
  const p = ui.placing;
  if (!p.hasPos) return;
  if (!p.ok && state.settings.strictDrops) return toast('Cannot place there: ' + whyText(placeReason(p.id, p.x, p.y, p.r)));
  pushUndo();
  const it = instById(p.id); it.x = p.x; it.y = p.y; it.r = p.r; it.placed = true;
  ui.selected=it.id; selection=new Set([it.id]); ui.placing=null;cv.style.cursor='default';lastPlaced=it.typeId;
  refreshAll();
}
function stopPlacing() { ui.placing = null; cv.style.cursor = ui.mode === 'paint' ? 'crosshair' : 'default'; render(); }
function rotateSelected() {
  const items = selectedItems().length ? selectedItems() : [instById(ui.selected)].filter(Boolean);
  if (!items.length) return;
  pushUndo();
  for (const it of items) {
    const rots = getRots(typeOf(it));
    const nr = (it.r + 1) % rots.length;
    if (!state.settings.strictDrops || canPlace(it.id, it.x, it.y, nr)) it.r = nr;
  }
  refreshAll();
}

function togglePin() { const it = instById(ui.selected); if (!it) return; pushUndo(); it.pinned = !it.pinned; refreshAll(); toast(it.pinned ? 'Pinned: the optimiser won’t move it' : 'Unpinned'); }
function removeSelected() {
  const items = selectedItems().length ? selectedItems() : [instById(ui.selected)].filter(Boolean);
  if (!items.length) return;
  pushUndo();
  items.forEach(i => {
    i.placed = false;
  });
  ui.selected = null;
  selection.clear();
  refreshAll();
}

function updateSelTools() {
  const it = ui.selected && instById(ui.selected);
  if (!it || !it.placed || ui.mode !== 'arrange' || ui.preview) { $('#selTools').classList.add('hidden'); return; }
  $('#selTools').classList.remove('hidden');
  $('#selName').textContent = typeById(it.typeId).name;
  $('#selPin').textContent = it.pinned ? '📌 Unpin' : '📌 Pin';
}
function setMode(m) {
  ui.mode = m;
  if (ui.bgTool) setBgTool(null);
  $$('#modeSeg button').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
  cv.style.cursor = m === 'paint' ? 'crosshair' : 'default';
  if (m === 'paint') { ui.selected = null; if (ui.placing) ui.placing = null; }
  updateSelTools(); updatePaintBadge(); render();
}
function usePaint(layer, val) {
  ui.paintLayer = layer;
  if (layer === 'zone') ui.zonePaint = val; else ui.paintVal = val;
  $$('#paintTypes button').forEach(x => x.classList.toggle('on', layer === 'cells' && +x.dataset.v === val));
  if (state) { renderZones(); setMode('paint'); }
}
function updatePaintBadge() {
  const b = $('#paintBadge');
  if (ui.bgTool) {
    b.classList.remove('hidden');
    b.innerHTML = ui.bgTool === 'cal' ? '📏 Click two points a known distance apart on the plan · <kbd>Esc</kbd> cancels' : '✥ Drag to move the site plan · <kbd>Esc</kbd> when done';
    return;
  }
  if (ui.mode !== 'paint') { b.classList.add('hidden'); return; }
  b.classList.remove('hidden');
  if (ui.paintLayer === 'zone') {
    const z = state.zones[ui.zonePaint - 1];
    b.innerHTML = z ? `Painting area: <b>${esc(z.name)}</b>` : 'Erasing named areas';
  } else b.innerHTML = `Painting: <b>${PAINT_NAMES[ui.paintVal]}</b>`;
}
