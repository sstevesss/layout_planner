/* ---------- canvas interaction ---------- */
// the square under the pointer, and just where in it (fx, fy)
function cellAt(e) {
  const f = cellAtF(e);
  return { x: Math.floor(f.x), y: Math.floor(f.y), fx: f.x, fy: f.y };
}
function cellAtF(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) / ui.px, y: (e.clientY - r.top) / ui.px };
}
const inBounds = c => c.x >= 0 && c.y >= 0 && c.x < state.grid.cols && c.y < state.grid.rows;
const itemsHere = () => (!ui.layer || ui.layer === 'all' ? itemsFor(ui.preview ? ui.preview.map : null, true)
  : itemsFor(null, false).filter(o => (o.t.layer || 'contents') === ui.layer));
// how far this point is from the body of a thing, in squares: 0 on it
const fromBody = (o, x, y) => (o.ro.polys ? fromPolys(o.ro.polys.body, x - o.x, y - o.y) : Math.min(...bodyBoxes(o).map(([a, b, c, d]) => (x >= a && x < c && y >= b && y < d ? 0 : Math.max(1e-9, Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - y, 0, y - d)))))));
/* What is at this spot: the thing whose body is under it, the topmost if there are several. In the bare part of a thing's squares, beside
   its body, it is the nearest thing within PICK_NEAR pixels. Zoomed out that is all of a square, so nothing is harder to click than its
   squares were; zoomed in, floor that is seen to be bare is bare. A square without a spot in it counts as all of the square */
const PICK_NEAR = 10;
function instanceAt(c) {
  const all = c.fx === undefined, x = all ? c.x + 0.5 : c.fx, y = all ? c.y + 0.5 : c.fy, items = itemsHere();
  let best = null, near = all ? Infinity : PICK_NEAR / ui.px;
  for (let k = items.length - 1; k >= 0; k--) {
    const o = items[k], mine = o.ro.set.has((c.x - o.x) + ',' + (c.y - o.y));
    const d = fromBody(o, x, y);
    if (!d) return o.it.id;
    if (d < near && (mine || (!all && o.off !== NOT_OFF))) { near = d; best = o.it.id; }
  }
  return best;
}
// the thing whose own body is at x, y, and nothing beside it
const bodyAt = ({ x, y }) => { const o = itemsHere().reverse().find(o => fromBody(o, x, y) === 0); return o ? o.it.id : null; };

function setCell(x, y) {
  const { cols, rows, cells, zones } = state.grid;
  if (x < 0 || y < 0 || x >= cols || y >= rows) return;
  if (ui.paintLayer === 'zone') zones[y * cols + x] = ui.zonePaint;
  else { cells[y * cols + x] = ui.paintVal; paintedOver(y * cols + x); }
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
  rubPaths(); layWalls();
  const n = validateLayout();
  if (n) toast(`${n} object${n > 1 ? 's' : ''} went back to your objects list because the floor or area under ${n > 1 ? 'them' : 'it'} changed`);
  markBase(); renderBank(); renderZones(); renderAreaInfo(); scheduleEval(); render(); autosave();
}
// What a stroke of paint went over that was marked for a purpose: walkway, or another named area
function coveredWords(was) {
  const { cells, zones, cellSize } = state.grid;
  let walk = 0;
  const areas = new Map();
  for (let k = 0; k < cells.length; k++) {
    if (was.cells[k] === 4 && cells[k] !== 4) walk++;
    const z = was.zones[k];
    if (z && zones[k] && zones[k] !== z) areas.set(z, (areas.get(z) || 0) + 1);
  }
  const size = n => `${fmtSize(Math.round(n * cellSize * cellSize * 100) / 100)} m²`;
  const over = [...(walk ? [`${size(walk)} of green walkway`] : []), ...[...areas].filter(([z]) => state.zones[z - 1]).map(([z, n]) => `${size(n)} of the area ‘${state.zones[z - 1].name}’`)];
  return over.length ? `This covered ${andList(over)}. Undo brings it back.` : '';
}
// Where it would stand with the pointer in square c. `f` is exactly where the pointer is: then its middle is as near that as the grid lets it be,
// also for one an even number of squares long, whose middle is on a line
function ghostFor(id, c, r, f = null) {
  const t = typeById(instById(id).typeId), ro = getRots(t)[r];
  if (f && t.placement !== 'wall') return { x: Math.round(f.x - ro.w / 2), y: Math.round(f.y - ro.h / 2) };
  return { x: c.x - Math.floor((ro.w - 1) / 2), y: c.y - Math.floor((ro.h - 1) / 2) };
}
/* ---------- staying on the drawing ---------- */
const between = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function bodyBox(it, r) {
  const c = turnedShape(it, r).ro.cells, xs = c.map(p => p[0]), ys = c.map(p => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}
const fitsDrawing = (it, r) => { const b = bodyBox(it, r); return b.x1 - b.x0 < state.grid.cols && b.y1 - b.y0 < state.grid.rows; };
// the nearest square to x,y where the whole body is on the drawing
function onDrawing(it, x, y, r) {
  const b = bodyBox(it, r), g = state.grid;
  return { x: between(x, -b.x0, g.cols - 1 - b.x1), y: between(y, -b.y0, g.rows - 1 - b.y1) };
}
// How much of the move dx,dy these can all make together, so a group keeps its shape. `r` is the turn each
// will have. Something already outside (from an older file) may come in, but never go further out
function keepOnDrawing(moves, dx, dy) {
  const { cols, rows } = state.grid;
  let left = -Infinity, right = Infinity, up = -Infinity, down = Infinity;
  for (const { it, r = it.r } of moves) {
    const now = bodyBox(it, it.r), then = bodyBox(it, r);
    let l = -it.x - then.x0, rt = cols - 1 - it.x - then.x1, u = -it.y - then.y0, d = rows - 1 - it.y - then.y1;
    if (it.x + now.x0 < 0) l = Math.min(l, 0);
    if (it.x + now.x1 >= cols) rt = Math.max(rt, 0);
    if (it.y + now.y0 < 0) u = Math.min(u, 0);
    if (it.y + now.y1 >= rows) d = Math.max(d, 0);
    left = Math.max(left, l); right = Math.min(right, rt); up = Math.max(up, u); down = Math.min(down, d);
  }
  return [between(dx, left, right) || 0, between(dy, up, down) || 0];
}
// where a drag would really end up
function dragStep(d, x, y) {
  const it = instById(d.id), ids = selection.has(d.id) ? [...selection] : [d.id];
  const moves = ids.map(instById).filter(o => o && o.placed).map(o => ({ it: o, r: o.id === d.id ? d.r : o.r }));
  return keepOnDrawing(moves, x - it.x, y - it.y);
}
function dragTarget(d, x, y) {
  const it = instById(d.id), [dx, dy] = dragStep(d, x, y);
  return { x: it.x + dx, y: it.y + dy };
}
/* ---------- walls ---------- */
// A thing let go partly in a wall sits flush against it, on whichever side more of it is. Doors, windows and other
// building parts belong in walls. `moves`: [{ it, x, y, r }] going there; px, py: where the pointer really has them,
// in squares from there. Returns the whole squares to shift them all by
function offWalls(moves, px = 0, py = 0) {
  const { cols, rows } = state.grid;
  const body = moves.filter(m => !byHand(m.it)).flatMap(m => turnedShape(m.it, m.r).ro.cells.map(([x, y]) => [m.x + x, m.y + y]));
  const at = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows ? floorUnder(y * cols + x) : -1;   // a wall line is not whole squares: it is looked at when the thing is let go
  if (!body.some(([x, y]) => at(x, y) === 2)) return [0, 0];
  const size = k => Math.min(40, Math.max(...body.map(c => c[k])) - Math.min(...body.map(c => c[k])) + 1), w = size(0), h = size(1), tries = [];
  for (let dy = -h; dy <= h; dy++) for (let dx = -w; dx <= w; dx++) {
    // going right through to where there is no floor takes a clearer pull than staying in
    const off = body.some(([x, y]) => at(x + dx, y + dy) === 0) ? 1 : 0;
    tries.push([Math.hypot(dx - px, dy - py) + off, dx, dy]);
  }
  const found = tries.sort((a, b) => a[0] - b[0]).find(([, dx, dy]) => body.every(([x, y]) => at(x + dx, y + dy) >= 0 && at(x + dx, y + dy) !== 2));
  return found ? [found[1], found[2]] : [0, 0];
}
// the same for several dragged together: one that stands in a wall already is left as it was
function groupOffWalls(d, to) {
  const its = dragged(d), held = instById(d.id);
  if (its.length < 2) return to;
  const free = its.filter(it => it === held || offWalls([{ it, x: it.x, y: it.y, r: it.r }]).every(v => !v));
  const [dx, dy] = offWalls(free.map(it => ({ it, x: it.x + to.x - held.x, y: it.y + to.y - held.y, r: it === held ? d.r : it.r })));
  return dx || dy ? dragTarget(d, to.x + dx, to.y + dy) : to;
}
// what the pointer shows while something is being put down: refused only when View says only drops that fit
const dropCursor = (ok, going) => !ok && state.settings.strictDrops ? 'not-allowed' : going;
function placingCursor(p) {
  cv.style.cursor = p.wallOnly && !p.ok && !inWallAt(p.id, p.x, p.y, p.r) ? 'not-allowed' : dropCursor(p.ok, 'copy');
}
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  const c = cellAt(e);
  if (ui.bgTool === 'cal') { calClick(cellAtF(e)); return; }
  if (ui.bgTool === 'move') { const f = cellAtF(e); pushUndo(); ui.bgDrag = { sx: f.x, sy: f.y, ox: state.bg.x, oy: state.bg.y }; return; }
  if (ui.mode === 'measure') return measureDown(e);
  if (ui.mode === 'traffic') return trafficDown(e);
  if (ui.preview) return toast('You are viewing another layout. Apply it, or go back to yours, to edit.');
  if (ui.picking) { ui.picking.box ? boxDown(e, c) : pickStop(c); return; }
  if (ui.placing) {
    // Touch has no hover, so put the ghost where the finger lands first
    if (ui.placing.set) favTo(ui.placing, cellAtF(e), e.altKey);
    else if (e.pointerType && e.pointerType !== 'mouse') { const p = ui.placing, on = ghostFor(p.id, c, p.r, cellAtF(e)), gp = snapDraft(p.id, on.x, on.y, p.r); if (gp.r !== undefined) p.r = gp.r; Object.assign(p, onDrawing(instById(p.id), gp.x, gp.y, p.r), { hasPos: true, cell: c }); p.ok = fitsHere(p.id, p.x, p.y, p.r); }
    dropPlacing(); return;
  }
  if (ui.mode === 'paint') {
    pushUndo();
    ui.painting = { last: c, cells: state.grid.cells.slice(), zones: state.grid.zones.slice() };
    if (ui.paintShape === 'brush') { paintAt(c); markBase(); render(); }
    else { ui.rect = { a: c, b: c }; render(); }
  } else {
    if (!e.shiftKey && resizeStart(e)) return;
    const id = instanceAt(c);
    if (e.shiftKey && id) { if(selection.has(id))selection.delete(id);else selection.add(id);ui.selected=id;updateSelTools();render();return; }
    if (id && !selection.has(id)) { const group=instById(id).group;selection=new Set(group?state.instances.filter(i=>i.group===group&&i.placed).map(i=>i.id):[id]); }
    if (!id) { if (!e.shiftKey) selection.clear(); bandStart(e); }
    ui.selected = id || [...selection].pop() || null;
    if (id) { const it = instById(id); ui.drag = { id, offX: cellAtF(e).x - it.x, offY: cellAtF(e).y - it.y, r: it.r, x: it.x, y: it.y, atX: it.x, atY: it.y, moved: false, ok: true, from: { x: e.clientX, y: e.clientY }, far: 0, touch: e.pointerType === 'touch' }; cv.style.cursor = 'grabbing'; }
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
  } else if (ui.picking?.box?.a && ui.picking.box.id !== null) {
    boxMove(e, c);
  } else if (ui.painting) {
    if (ui.paintShape === 'brush') { if (c.x !== ui.painting.last.x || c.y !== ui.painting.last.y) { paintLine(ui.painting.last, c); ui.painting.last = c; markBase(); render(); } }
    else { const nb = { x: Math.max(0, Math.min(state.grid.cols - 1, c.x)), y: Math.max(0, Math.min(state.grid.rows - 1, c.y)) }; if (nb.x !== ui.rect.b.x || nb.y !== ui.rect.b.y) { ui.rect.b = nb; render(); } }
  } else if (ui.turning) {
    turnMove(e);
  } else if (ui.resize) {
    resizeMove(e);
  } else if (ui.drag) {
    const d = ui.drag;
    if (d.from) d.far = Math.max(d.far, Math.hypot(e.clientX - d.from.x, e.clientY - d.from.y));
    if (!d.moved && d.far >= (d.touch ? 8 : 3)) d.moved = true;   // less is a click with an unsteady hand
    if (d.moved && freeDrag(d, cellAtF(e), e.altKey)) {
      cv.style.cursor = dropCursor(d.ok, 'grabbing');
      render();
    } else if (d.moved) {
      // a door turns as it moves, so it is held by its middle
      const f = cellAtF(e), inWall = typeOf(instById(d.id)).placement === 'wall', held = inWall ? ghostFor(d.id, c, d.r) : { x: f.x - d.offX, y: f.y - d.offY };
      const snapped = snapDraft(d.id,held.x,held.y,d.r,e.altKey); d.r=snapped.r; const to = dragTarget(d, snapped.x, snapped.y), { x: nx, y: ny } = e.altKey ? to : groupOffWalls(d, to);
      // drawn right under the pointer; x and y are the squares it will land on
      if (inWall) { d.atX = nx; d.atY = ny; } else { const it = instById(d.id), [mx, my] = dragStep(d, held.x, held.y); d.atX = it.x + mx; d.atY = it.y + my; }
      if (nx !== d.x || ny !== d.y || !d.fresh) { d.x = nx; d.y = ny; d.ok = dragFits(d, nx, ny); d.fresh = true; }
      cv.style.cursor = dropCursor(d.ok, 'grabbing');
      render();
    }
  } else if (ui.placing && e.target === cv && freePlacing(ui.placing, cellAtF(e), e.altKey)) {
    placingCursor(ui.placing); render();
  } else if (ui.placing && e.target === cv) {
    const p = ui.placing, gp0=ghostFor(p.id,c,p.r,p.at=cellAtF(e)),gsnap=snapDraft(p.id,gp0.x,gp0.y,p.r,e.altKey);p.r=gsnap.r;
    const gpos = onDrawing(instById(p.id), gsnap.x, gsnap.y, p.r);
    if (gpos.x !== p.x || gpos.y !== p.y || !p.hasPos) { p.x = gpos.x; p.y = gpos.y; p.hasPos = true; p.ok = fitsHere(p.id, p.x, p.y, p.r); p.cell = c; placingCursor(p); render(); }
  } else if (ui.mode === 'arrange' && e.target === cv && !ui.preview) {
    const h = inBounds(c) ? instanceAt(c) : null;
    if (ui.picking) cv.style.cursor = !ui.picking.box && (h || areaAt(c)) ? 'pointer' : 'crosshair';
    const pull = !ui.picking && handleAt(e);
    if (!ui.picking) cv.style.cursor = pull ? handleCursor(pull) : h ? 'grab' : 'default';
    if (h !== ui.hoverId) { ui.hoverId = h; render(); }
  }
});
// the system took the pointer away (a call, a second finger): nothing has moved
window.addEventListener('pointercancel', () => { if (ui.turning) turnCancel(); if (ui.resize) resizeCancel(); if (ui.drag) { ui.drag = null; render(); } });
window.addEventListener('pointerup', () => {
  if (ui.bgDrag) { ui.bgDrag = null; renderPlan(); autosave(); return; }
  if (ui.painting) {
    if (ui.rect) { applyRect(); ui.rect = null; }
    const was = ui.painting;
    ui.painting = null;
    baysPainted(was.zones);
    afterPaint();
    const covered = coveredWords(was);
    if (covered) toast(covered);
  } else if (ui.turning) {
    turnEnd();
  } else if (ui.resize) {
    resizeEnd();
  } else if (ui.drag) {
    const d = ui.drag; ui.drag = null;
    cv.style.cursor = 'grab';
    if (d.moved) {
      if (d.ok || !state.settings.strictDrops) { commitDraftDrag(d); }
      else { toast('Can’t go there: ' + whyHere(d.id, d.x, d.y, d.r)); render(); }
    }
  }
});
// what the red hatching under the mouse means
function hatchWords(c) {
  if (ui.drag || ui.placing || ui.band || ui.mode !== 'arrange' || instanceAt(c)) return '';
  const k = c.y * state.grid.cols + c.x, cs = state.grid.cellSize, ev = ui.lastEval;
  const near = ui.showDanger && state.instances.find(i => i.placed && cellsOf(i, 'danger').some(([x, y]) => x === c.x && y === c.y));
  if (near) return `Red stripes: the exclusion zone of ${nameOf(near)}. Keep people and things out of it.`;
  const chosen = !ui.showDanger && selectedItems().find(i => i.placed && cellsOf(i, 'danger').some(([x, y]) => x === c.x && y === c.y));
  if (chosen) return `Red stripes: the exclusion zone of ${nameOf(chosen)}. Keep people and things out of it.`;
  // one that reaches in from another floor, and areas marked as no-go
  const site0 = ui.showDanger && floorsAround(), X = site0 && site0.here.x + (c.x + 0.5) * cs, Y = site0 && site0.here.y + (c.y + 0.5) * cs;
  const over = site0 && state.grid.cells[k] && state.grid.cells[k] !== 2 && reachers(site0).find(({ o }) => o.danger.some(b => X >= b.x0 && X < b.x1 && Y >= b.y0 && Y < b.y1));
  if (over) return `Red stripes: the exclusion zone of ${over.o.name}, ${over.f.name || 'on the site'}. Keep people and things out of it.`;
  const shut = ui.showSigns && trafficNow().areas.find(a => AREA_KINDS[a.kind].fill === 'stop' && inArea(a, c.x, c.y));
  if (shut) return `Red stripes: ${thingName('area', shut)}, marked on the traffic plan.`;
  return ui.showNarrow && (ev?.narrow?.includes(k) || ev?.walkNarrow?.includes(k)) ? `Red stripes: too narrow to walk through, less than ${fmtM(walkK() * cs)} m.` : '';
}
function updateHover(c) {
  const seen = looking();
  if (seen) return inLayout(seen, () => updateHover(c));
  const g0 = state.grid, says = inBounds(c) ? hatchWords(c) : '';
  // in the line at the bottom. While something is chosen its buttons are there, and the words come up beside the pointer
  const el = $('#selTools'), line = el.children.length === 1 && el.querySelector('.hint');
  if (says && line) { if (line.textContent !== says) line.textContent = line.title = says; ui.hatchSaid = true; } else if (ui.hatchSaid) { ui.hatchSaid = false; if (line) updateSelTools(); }
  const tip = line ? '' : says;
  if (cv.title !== tip) cv.title = tip;
}
cv.addEventListener('pointerleave', () => { if (ui.hatchSaid) { ui.hatchSaid = false; updateSelTools(); } });
cv.addEventListener('pointerleave', e => { if (ui.placing && (!e.pointerType || e.pointerType === 'mouse')) { ui.placing.hasPos = false; render(); } });
function startPlacing(typeId) {
  if (ui.preview) exitPreview();
  ui.measure = null;
  const it = state.instances.find(i => i.typeId === typeId && !i.placed);
  if (!it) return toast('All of these are already placed. Increase the quantity to add more.');
  setMode('arrange');
  ui.placing = { id: it.id, typeId, r: 0, hasPos: false, ok: false };
  cv.style.cursor = 'copy';
  const t = typeById(typeId);
  updateSelTools();
  renderPlaceNote();
  if ((t.wall || []).length) toast('Its dark edge has to touch a wall');
}
function dropPlacing() {
  const p = ui.placing;
  if (!p.hasPos) return;
  if (p.set) return dropFav(p);
  if (p.place) return dropExact(p);
  if (!fitsDrawing(instById(p.id), p.r)) return toast('That is bigger than the drawing. Turn it, or make the drawing bigger.');
  Object.assign(p, onDrawing(instById(p.id), p.x, p.y, p.r));
  if (!p.ok && p.wallOnly && !inWallAt(p.id, p.x, p.y, p.r)) return toast(`Click on ${wallWord(typeById(p.typeId))}, or close to one. Esc stops.`);
  if (!p.ok && state.settings.strictDrops) return toast('Cannot place there: ' + whyHere(p.id, p.x, p.y, p.r));
  if (carried && carried.id === p.id) { pushUndoEntry(carried.entry); carried = null; } else pushUndo();
  const it = putAt(instById(p.id), p.x, p.y, p.r); it.placed = true;
  ui.selected=it.id; selection=new Set([it.id]); ui.placing=null;cv.style.cursor='default';lastPlaced=it.typeId;
  refreshAll();
  if (p.wallOnly && state.instances.some(i => i.typeId === p.typeId && !i.placed)) placeInWall(p.typeId);
  sayOpenings([it]);
}
function stopPlacing() { ui.placing = null; backOnShelf(); cv.style.cursor = ui.mode === 'paint' ? 'crosshair' : 'default'; renderPlaceNote(); updateSelTools(); render(); }
// the nearest place it may stand with turn r, no further off than its own length
function nearbySpot(it, at, r, ok = (x, y) => canPlace(it.id, x, y, r)) {
  const ro = getRots(typeOf(it))[r], far = Math.max(ro.w, ro.h), spots = [];
  for (let dy = -far; dy <= far; dy++) for (let dx = -far; dx <= far; dx++) spots.push([dx * dx + dy * dy, dx, dy]);
  const s = spots.sort((a, b) => a[0] - b[0]).find(([, dx, dy]) => ok(at.x + dx, at.y + dy));
  return s ? { x: at.x + s[1], y: at.y + s[2] } : null;
}
function rotateSelected() {
  const items = selectedItems().length ? selectedItems() : [instById(ui.selected)].filter(Boolean);
  if (!items.length) return;
  if (items.length > 1 && items.every(canTurn)) return quarterTogether(items);
  const turns = [];
  let shut = 0;
  const inWall = (it, x, y, r) => getRots(typeOf(it))[r].cells.some(([dx, dy]) => state.grid.cells[(y + dy) * state.grid.cols + x + dx] === 2);
  for (const it of items) {
    // a door or window in a wall line opens to the other side; one at an angle turns about its middle
    if (it.placed && lineOf(it)) { turns.push([it, null, 180]); continue; }
    if (it.placed && tiltOf(it)) { turns.push([it, null]); continue; }
    const nr = (it.r + 1) % getRots(typeOf(it)).length;
    if (nr === it.r || (it.placed && !fitsDrawing(it, nr))) continue;
    // a turn near the edge slides the object back onto the drawing
    let at = it.placed ? onDrawing(it, it.x, it.y, nr) : { x: it.x, y: it.y };
    // it was fine where it stood: move it over just enough that turning does not push it into a wall or another object
    if (it.placed && items.length === 1 && !(typeOf(it).wall || []).length && !byHand(it) && !canPlace(it.id, at.x, at.y, nr) && canPlace(it.id, it.x, it.y, it.r)) at = nearbySpot(it, at, nr) || at;
    // never through a wall, whatever else is wrong with where it stands
    if (it.placed && !byHand(it) && inWall(it, at.x, at.y, nr) && !inWall(it, it.x, it.y, it.r)) {
      const free = items.length === 1 && (nearbySpot(it, at, nr) || nearbySpot(it, at, nr, (x, y) => { const p = onDrawing(it, x, y, nr); return p.x === x && p.y === y && !inWall(it, x, y, nr); }));
      if (!free) { shut++; continue; }
      at = free;
    }
    if (!state.settings.strictDrops || fitsHere(it.id, at.x, at.y, nr)) turns.push([it, { ...at, r: nr }]);
  }
  if (shut) toast(items.length > 1 ? `${shut > 1 ? shut + ' of them have' : 'One of them has'} no room to turn beside the wall` : 'There is no room to turn it here. Move it off the wall first');
  if (!turns.length) return;
  pushUndo();
  turns.forEach(([it, to, by = 90]) => (to ? putAt(it, to.x, to.y, to.r) : putAtAngle(it, ...middleOf(it), angleOf(it) + by)));
  refreshAll();
}

function togglePin() {
  const items = selectedItems().length ? selectedItems() : [instById(ui.selected)].filter(Boolean);
  if (!items.length) return;
  pushUndo();
  const on = !items.every(i => i.pinned);
  items.forEach(i => (i.pinned = on));
  refreshAll();
  toast(on ? 'Pinned: better layouts will leave it here' : 'Unpinned');
}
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

// What you can do with the selected objects. [action, icon, words, tooltip]
const SEL_ACTIONS = {
  deselect,
  row: () => openRow(), distance: () => setDistance(),
  measure: () => distanceTo(ui.selected), keep: () => keepApart(), unmeasure: () => setMode('arrange'),
  rotate: rotateSelected, pin: togglePin, duplicate: duplicateSelected, group: groupSelected, ungroup: ungroupSelected, aside: removeSelected,
  favourite: () => saveFav(chosen(), baysBoxed()),
  near: () => wishesOf(...chosen().map(i => thingRef(i.id))),
  size: () => openSize(), edit: () => editScope(ui.selected), details: () => openDetails(ui.selected), delete: () => askDelete(),
};
// every object on the floor. A search result or saved layout being looked at can't be changed, so not then
function selectAll() {
  if (ui.preview || ui.placing) return;
  setMode('arrange');
  selection.clear();
  state.instances.forEach(i => i.placed && inBay(i) && selection.add(i.id));
  ui.selected = [...selection].pop() || null;
  updateSelTools();
  render();
}
// what can be done with these: [action, icon, words, tooltip, on]
function selActs(its) {
  const one = its.length === 1, pinned = its.every(i => i.pinned), grouped = its.some(i => i.group);
  return [
    ['rotate', 'rotate', 'Turn', 'Turn a quarter (R)'],
    ['pin', 'pin', pinned ? 'Pinned' : 'Pin', pinned ? 'Pinned: it stays here when looking for better layouts. Click to unpin (P)' : 'Keep it here when looking for better layouts (P)', pinned],
    ['duplicate', 'copy', 'Copy', 'Make another beside it (Ctrl+D)'],
    canRow(its) && ['row', 'row', 'Row…', one ? 'Make a row of these: how many, at what angle and how far apart' : 'Stand these in a row: the angle and the gap between them'],
    one && ['edit', 'edit', 'Edit', 'Change its size, shape and working space'],
    one && ['details', 'info', 'Name', 'Give this one its own name and notes'],
    one && ['measure', 'ruler', 'Distance to…', 'Measure from this object to another'],
    its.length < 3 && ['near', 'near', 'Near or apart', one ? 'Say what this should be near, or kept apart from, and why' : 'Say whether these two should be near each other or kept apart, and why'],
    !one && !grouped && ['group', 'group', 'Group', 'Keep these together when you drag one of them'],
    grouped && ['ungroup', 'ungroup', 'Ungroup', 'Let these move separately again'],
    ['favourite', 'star', 'Favourite', one ? 'Save to favourites: keep it in the list of things, with its size and name, for any project' : 'Save to favourites: keep these as a set in the list of things, for any project'],
    ['aside', 'aside', 'Put aside', 'Take it off the floor but keep it in your project (B)'],
    ['delete', 'trash', 'Delete', 'Remove from the project (Delete). Undo brings it back'],
    ['deselect', 'x', 'Deselect', 'Select nothing (Esc, or click empty floor)'],
  ].filter(Boolean);
}
function updateSelTools() {
  const el = $('#selTools'), hint = t => { el.innerHTML = `<span class="hint">${t}</span>`; }, idle = t => { el.innerHTML = `<span class="hint idle">${t}</span>`; };
  if (!state || ui.bgTool || ui.mode === 'paint') return void (el.innerHTML = '');
  if (moving() && buildingBar(el)) return;
  if (wishBar(el)) return;
  if (ui.mode === 'traffic') return trafficBar(el);
  el.classList.toggle('measuring', ui.mode === 'measure');
  if (ui.mode === 'measure') return measureBar(el);
  if (ui.preview) return hint('You’re looking at another layout. Go back to yours to move things.');
  if (ui.placing) return placingBar(el);
  if (bay.on) return hint('Drag a box on the floor where the bay goes. Esc stops.');
  const its = (selectedItems().length ? selectedItems() : [instById(ui.selected)].filter(Boolean)).filter(i => i.placed);
  if (!its.length && (wt.on || ui.wall || ui.guide) && wallBar(el) !== false) return;
  if (!its.length && editBar(el)) return;
  if (!its.length && ui.building && buildingBar(el)) return;
  if (!its.length) return idle(state.instances.length ? 'Click an object to see what you can do with it. Drag a box round several.' : 'Drag something from the list onto the floor.');
  if (ui.wall || ui.guide || ui.building) { ui.wall = ui.guide = ui.building = null; render(); }
  const one = its.length === 1, ids = new Set(its.map(i => i.id)), n = checkLayout().filter(x => !onlyNote(x) && x.ids.some(id => ids.has(id))).length;
  const held = el.contains(document.activeElement) && document.activeElement.dataset.a;
  el.innerHTML = `<span class="name">${esc(one ? nameOf(its[0]).replace(SIZE_END, '') : its.length + ' objects' + (baysBoxed().length ? ` and ${baysBoxed().length} ${baysBoxed().length > 1 ? 'bays' : 'bay'}` : ''))}</span>` +
    (one && canResize(its[0]) ? `<button class="size" data-a="size" type="button" title="Type an exact size${canTurn(its[0]) ? ' or angle' : ''}" aria-label="Size: ${floorSize(typeOf(its[0]), its[0], getRots(typeOf(its[0]))[its[0].r])}${tiltOf(its[0]) ? ', at ' + angleWords(angleOf(its[0])) : ''}">${floorSize(typeOf(its[0]), its[0], getRots(typeOf(its[0]))[its[0].r])}${tiltOf(its[0]) ? ' · ' + tiltWords(angleOf(its[0])) : ''}</button>` : '') +
    (n ? `<button class="flag" data-a="review" type="button" title="See what needs attention">${icon('warn')}${n}</button>` : '') +
    selActs(its).map(([a, i, words, tip, on]) => `<button class="b" type="button" data-a="${a}" title="${tip}" aria-label="${words}"${a === 'pin' ? ` aria-pressed="${!!on}"` : ''}>${icon(i)}<span>${words}</span></button>`).join('');
  if (held) el.querySelector(`[data-a="${held}"]`)?.focus();
}
$('#selTools').addEventListener('click', e => {
  const a = e.target.closest('[data-a]')?.dataset.a;
  if (a === 'review') openReview();
  else if (a) SEL_ACTIONS[a]();
});
function deselect() { ui.selected = null; selection.clear(); updateSelTools(); render(); }
// the space round the drawing counts as empty floor
$('#canvasWrap').addEventListener('pointerdown', e => {
  const w = e.currentTarget, r = w.getBoundingClientRect();
  if (e.target !== w || e.button !== 0 || ui.mode !== 'arrange' || ui.placing || ui.picking || ui.preview || ui.bgTool) return;
  if (e.clientX - r.left < w.clientWidth && e.clientY - r.top < w.clientHeight) { if (!e.shiftKey) deselect(); bandStart(e); }   // not on a scroll bar
});
function setMode(m) {
  ui.mode = m;
  if (ui.bgTool) setBgTool(null);
  cv.style.cursor = m === 'paint' || m === 'measure' ? 'crosshair' : 'default';
  if (m === 'paint') { ui.selected = null; if (ui.placing) ui.placing = null; }
  // the last measurement stays until it is cleared or the tool is left
  if (m !== 'measure') ui.measure = null;
  else { ui.measure = ui.measure || {}; ui.selected = null; ui.placing = null; ui.hoverId = null; selection.clear(); }
  if (m === 'traffic') { ui.measure = null; ui.selected = ui.wall = ui.guide = null; ui.placing = null; ui.hoverId = null; selection.clear(); }
  trafficShown(m === 'traffic');
  updateSelTools(); updatePaintBadge(); render();
  if (ns.ready) queueMicrotask(drawStrip);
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
    b.innerHTML = ui.bgTool === 'cal' ? 'Click two points a known distance apart on the plan · <kbd>Esc</kbd> cancels' : 'Drag to move the site plan · <kbd>Esc</kbd> when done';
    return;
  }
  if (ui.mode !== 'paint') { b.classList.add('hidden'); return; }
  b.classList.remove('hidden');
  if (ui.paintLayer === 'zone') {
    const z = state.zones[ui.zonePaint - 1];
    b.innerHTML = z ? `Painting area: <b>${esc(z.name)}</b>` : 'Erasing named areas';
  } else b.innerHTML = `Painting <b>${PAINT_NAMES[ui.paintVal]}</b>. Pick another in the panel`;
}
