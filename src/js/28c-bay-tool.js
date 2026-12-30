/* ===================== A BAY: DRAG IT OUT, NAME IT, ANOTHER THE SAME =====================
   Room or bay, then A bay, on the new screen: a box dragged on the floor becomes a named area, the same kind that is painted
   in the Floor panel. A small card below it has its name, and makes another the same size beside it. Clicking a bay's name
   on the drawing opens the card again. While it is open the bay itself can be dragged, and its corners and sides pulled.
   What stands in it goes with it when it is moved, and is copied with it. Doors, windows and pinned things stay. */
const bay = { on: false, el: null, id: null, fresh: false, from: null, grip: null };

function startBay() {
  if (state.zones.length >= MAX_ZONES) return toast('That’s the maximum number of named areas');
  if (ui.preview) exitPreview();
  if (ui.placing) stopPlacing();
  closeBayCard();
  deselect();
  closeSide();   // the floor needs the room, and nothing there is needed
  setMode('arrange');
  bay.on = true;
  cv.style.cursor = 'crosshair';
  drawStrip();
  toast('Drag a box on the floor where the bay goes. Esc stops');
}
function stopBay() {
  if (!bay.on) return;
  bay.on = false; bay.from = null; ui.band = null;
  if (ui.mode === 'arrange') cv.style.cursor = 'default';
  drawStrip(); render();
}
// floor that is not a wall and not in another bay
const bayFree = (x, y) => { const { cols, rows, cells, zones } = state.grid, c = y * cols + x; return x >= 0 && y >= 0 && x < cols && y < rows && cells[c] && cells[c] !== 2 && !zones[c]; };
function bayName(like) {
  const m = like && like.match(/^(.*?)(\d+)$/), stem = m ? m[1] : like ? like + ' ' : 'Bay ', had = new Set(state.zones.map(z => z.name.toLowerCase()));
  let n = m ? +m[2] + 1 : like ? 2 : 1;
  while (had.has((stem + n).toLowerCase())) n++;
  return stem + n;
}
// what goes with a bay: things with their middle in it, but not what is part of a wall. Pinned ones are fixed to the floor
function bayThings(id, pinned = false) {
  const k = zoneIndex(id), { cols, zones, cellSize } = state.grid;
  return state.instances.filter(it => it.placed && !!it.pinned === pinned && typeOf(it).placement !== 'wall' && (([x, y]) => zones[Math.floor(y / cellSize) * cols + Math.floor(x / cellSize)] === k)(middleOf(it)));
}
// where a thing is after so many squares across and down
const shiftedBy = (it, dx, dy) => { const [x, y] = middleOf(it), cs = state.grid.cellSize; return placeAtAngle(it, x + dx * cs, y + dy * cs, angleOf(it)); };
function addBay(squares, name, things = [], by = null) {
  if (state.zones.length >= MAX_ZONES) return toast('That’s the maximum number of named areas');
  pushUndo();
  const k = state.zones.length, z = { id: uid(), name, color: ZONE_COLOURS[k % ZONE_COLOURS.length] };
  state.zones.push(z);
  for (const [x, y] of squares) state.grid.zones[y * state.grid.cols + x] = k + 1;
  const groups = new Map();
  for (const it of things) {
    if (it.group && !groups.has(it.group)) groups.set(it.group, uid());
    const c = { ...clone(it), id: uid(), pinned: false, group: it.group ? groups.get(it.group) : null, label: it.label ? it.label + ' copy' : '' };
    typeOf(it).qty++;
    state.instances.push(c);
    putPlace(c, shiftedBy(it, ...by));
  }
  markBase();
  renderZones();
  refreshAll();
  openBayCard(z.id, true);
}
function bayDrawn(a, b) {
  const box = boxOf(a, b), squares = [];
  for (let y = box.y; y < box.y + box.h; y++) for (let x = box.x; x < box.x + box.w; x++) if (bayFree(x, y)) squares.push([x, y]);
  stopBay();
  if (!squares.length) return toast('There is no free floor in that box. Walls and other bays are left as they are.');
  addBay(squares, bayName());
}
// the same shape on the first side with room for all of it: right, left, below, above
function anotherBay(empty = false) {
  const ref = { kind: 'zone', id: bay.id }, b = bayBoxOf(ref), k = zoneIndex(bay.id), { cols, zones } = state.grid, own = [];
  if (!b) return closeBayCard();
  for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (zones[y * cols + x] === k) own.push([x, y]);
  const side = [[b.w, 0], [-b.w, 0], [0, b.h], [0, -b.h]].find(([dx, dy]) => own.every(([x, y]) => bayFree(x + dx, y + dy)));
  if (!side) return toast('There is no room beside this bay for another the same. Drag one out where it goes.');
  keepBayName();
  addBay(own.map(([x, y]) => [x + side[0], y + side[1]]), bayName(state.zones[k - 1].name), empty ? [] : [...bayThings(bay.id), ...bayThings(bay.id, true)], side);
}

/* ---------- moved or stretched while its card is open ---------- */
const bayCorners = b => [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]];
const baySquares = id => { const k = zoneIndex(id), { cols, zones } = state.grid, out = []; zones.forEach((z, i) => { if (z === k) out.push([i % cols, Math.floor(i / cols)]); }); return out; };
// what a press at this point of the floor takes hold of: a corner, a side, or the bay itself
function bayGrip(f) {
  const b = bayBoxOf({ kind: 'zone', id: bay.id }), r = 9 / ui.px;
  if (!b) return null;
  const inX = f.x > b.x - r && f.x < b.x + b.w + r, inY = f.y > b.y - r && f.y < b.y + b.h + r;
  if (!inX || !inY) return null;
  if (baySquares(bay.id).length === b.w * b.h) {   // one painted in another shape is moved, not stretched
    const x = Math.abs(f.x - b.x) <= r ? -1 : Math.abs(f.x - b.x - b.w) <= r ? 1 : 0, y = Math.abs(f.y - b.y) <= r ? -1 : Math.abs(f.y - b.y - b.h) <= r ? 1 : 0;
    if (x || y) return { b, x, y, f };
  }
  const c = { x: Math.floor(f.x), y: Math.floor(f.y) };
  return inBounds(c) && state.grid.zones[c.y * state.grid.cols + c.x] === zoneIndex(bay.id) && !instanceAt(c) ? { b, x: 0, y: 0, f } : null;
}
function bayGripTo(h, f) {
  const { b } = h, { cols, rows } = state.grid, dx = Math.round(f.x - h.f.x), dy = Math.round(f.y - h.f.y);
  if (!h.x && !h.y) return { x: between(b.x + dx, 0, cols - b.w), y: between(b.y + dy, 0, rows - b.h), w: b.w, h: b.h };
  const x0 = h.x < 0 ? between(b.x + dx, 0, b.x + b.w - 1) : b.x, x1 = h.x > 0 ? between(b.x + b.w + dx, b.x + 1, cols) : b.x + b.w;
  const y0 = h.y < 0 ? between(b.y + dy, 0, b.y + b.h - 1) : b.y, y1 = h.y > 0 ? between(b.y + b.h + dy, b.y + 1, rows) : b.y + b.h;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
function bayGripEnd(h, q) {
  const { b } = h, { cols, zones } = state.grid, k = zoneIndex(bay.id), own = baySquares(bay.id), moved = !h.x && !h.y;
  if (q.x === b.x && q.y === b.y && q.w === b.w && q.h === b.h) return;
  const free = (x, y) => bayFree(x, y) || (state.grid.cells[y * cols + x] !== 2 && zones[y * cols + x] === k);
  const all = moved ? own.map(([x, y]) => [x + q.x - b.x, y + q.y - b.y]) : Array.from({ length: q.w * q.h }, (_, i) => [q.x + i % q.w, q.y + Math.floor(i / q.w)]);
  const to = all.filter(([x, y]) => free(x, y));
  if (!to.length || (moved && to.length < all.length)) return toast('The bay does not fit there: a wall or another bay is in the way');
  keepBayName();
  const its = moved ? bayThings(bay.id) : [], fixed = moved ? bayThings(bay.id, true).length : 0, places = its.map(it => [it, shiftedBy(it, q.x - b.x, q.y - b.y)]);
  pushUndo();
  places.forEach(([it, p]) => putPlace(it, p));
  for (const [x, y] of own) zones[y * cols + x] = 0;
  for (const [x, y] of to) zones[y * cols + x] = k;
  bay.fresh = false;
  markBase(); renderZones(); refreshAll();
  if (fixed) toast(`${fixed} pinned ${fixed > 1 ? 'things' : 'thing'} stayed where ${fixed > 1 ? 'they were' : 'it was'}. Unpin to take ${fixed > 1 ? 'them' : 'it'} along`);
}
// Whole bays that were in the box drawn round several things go with them. `dx`, `dy` in squares
const baysBoxed = () => (ns.on && ui.bandBays && ui.bandBays.key === [...selection].sort().join() ? ui.bandBays.ids.filter(id => zoneIndex(id)) : []);
function baysGo(dx, dy) {
  const ids = baysBoxed(), { cols, zones, cells } = state.grid;
  dx = Math.round(dx); dy = Math.round(dy);
  if (!ids.length || (!dx && !dy)) return;
  const ks = new Set(ids.map(zoneIndex)), rows = state.grid.rows, own = [];
  zones.forEach((z, i) => { if (ks.has(z)) own.push([i % cols, Math.floor(i / cols), z]); });
  const fits = own.every(([x, y]) => { const X = x + dx, Y = y + dy, c = Y * cols + X; return X >= 0 && Y >= 0 && X < cols && Y < rows && cells[c] && cells[c] !== 2 && (!zones[c] || ks.has(zones[c])); });
  if (!fits) return toast(`The ${ids.length > 1 ? 'bays' : 'bay'} stayed: a wall or another bay is in the way there`);
  for (const [x, y] of own) zones[y * cols + x] = 0;
  for (const [x, y, z] of own) zones[(y + dy) * cols + x + dx] = z;
  markBase(); renderZones();
}
// corners to take hold of, drawn last
function drawBayGrips() {
  const h = bay.grip, q = bay.to;
  if (h && !h.x && !h.y && q && g === mainG && (q.x !== h.b.x || q.y !== h.b.y)) { const its = bayThings(bay.id); if (its.length) drawPlaces({ places: its.map(it => [it, shiftedBy(it, q.x - h.b.x, q.y - h.b.y)]), ok: true }); }
  const b = bay.id && !bay.grip && g === mainG && bayBoxOf({ kind: 'zone', id: bay.id });
  if (!b || baySquares(bay.id).length !== b.w * b.h) return;
  g.save(); g.fillStyle = '#fff'; g.strokeStyle = '#2e5eaa'; g.lineWidth = 2;
  for (const [x, y] of bayCorners(b)) { g.beginPath(); g.rect(x * PX - 5, y * PX - 5, 10, 10); g.fill(); g.stroke(); }
  g.restore();
}

/* ---------- its card ---------- */
function openBayCard(id, fresh = false, typing = true) {
  bay.id = id; bay.fresh = fresh;
  const input = bay.el.querySelector('input');
  input.value = state.zones[zoneIndex(id) - 1].name;
  bay.el.classList.remove('hidden');
  placeBayCard();
  if (typing) { input.focus({ preventScroll: true }); input.select(); }
  render();
}
function closeBayCard() {
  if (!bay.id) return;
  keepBayName();
  bay.id = null;
  if (bay.el.contains(document.activeElement)) document.activeElement.blur();   // or it takes the next key, such as Ctrl+Z
  bay.el.classList.add('hidden');
  cv.style.cursor = 'default';
  render();
}
function keepBayName() {
  const z = state.zones[zoneIndex(bay.id) - 1], name = bay.el.querySelector('input').value.trim();
  if (!z || !name || name === z.name) return;
  if (!bay.fresh) pushUndo();   // the first name is part of drawing it
  z.name = name;
  renderZones(); renderBank(); renderJobs(); renderPlaceBar(); render(); scheduleEval(); autosave();
}
// below the bay, or above it, or inside its lower edge when it fills the view
function placeBayCard() {
  if (!bay.id) return;
  const b = ns.on && ui.mode === 'arrange' && !ui.preview && bayBoxOf({ kind: 'zone', id: bay.id });
  if (!b) { bay.id = null; bay.el.classList.add('hidden'); return; }   // taken back with Undo, or another view
  bay.el.querySelector('span').textContent = `${fmtM(b.w * state.grid.cellSize)} × ${fmtM(b.h * state.grid.cellSize)} m`;
  bay.el.querySelector('[data-b="bare"]').classList.toggle('hidden', !bayThings(bay.id).length && !bayThings(bay.id, true).length);
  const v = $('#canvasWrap').getBoundingClientRect(), r = cv.getBoundingClientRect(), w = bay.el.offsetWidth, h = bay.el.offsetHeight;
  const top = r.top + b.y * ui.px, end = top + b.h * ui.px, y = end + 8 + h <= v.bottom - 6 ? end + 8 : top - 8 - h >= v.top + 6 ? top - 8 - h : v.bottom - h - 8;
  bay.el.style.left = Math.round(between(r.left + (b.x + b.w / 2) * ui.px - w / 2, v.left + 6, Math.max(v.left + 6, v.right - w - 6))) + 'px';
  bay.el.style.top = Math.round(Math.max(v.top + 6, y)) + 'px';
}
async function removeBay() {
  const k = zoneIndex(bay.id) - 1;
  closeBayCard();
  if (k >= 0) await deleteZone(k);
}

function wireBay() {
  const el = bay.el = document.createElement('div');
  el.id = 'bayCard'; el.className = 'plate hidden'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'This bay');
  el.innerHTML = `<input type="text" maxlength="40" aria-label="Name of the bay"><span class="muted"></span><button class="btn sm" type="button" data-b="more" title="The same size, right beside this one, with the same things in it">Another the same</button><button class="btn sm" type="button" data-b="bare" title="The same size beside this one, with nothing in it">An empty one</button><button class="iconbtn" type="button" data-b="del" title="Take the bay away" aria-label="Take the bay away">${icon('trash')}</button><button class="btn sm primary" type="button" data-b="done">Done</button>`;
  document.body.appendChild(el);
  el.addEventListener('click', e => { const b = e.target.closest('[data-b]')?.dataset.b; if (b) ({ more: () => anotherBay(), bare: () => anotherBay(true), del: removeBay, done: closeBayCard })[b](); });
  el.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape' || (e.key === 'Enter' && e.target.tagName === 'INPUT')) { e.preventDefault(); closeBayCard(); }
  });
  $('#roomBay').addEventListener('click', () => { if (ns.on) startBay(); });

  // the box: taken before anything else on the floor sees the mouse
  const at = e => { const f = cellAtF(e); return squareAt([f.x, f.y]); };
  const show = b => { bay.to = b; const q = boxOf(bay.from, b), m = state.grid.cellSize; ui.band = { on: true, a: { x: q.x, y: q.y }, b: { x: q.x + q.w, y: q.y + q.h }, words: `${fmtM(q.w * m)} × ${fmtM(q.h * m)} m` }; render(); };
  const showGrip = q => { const m = state.grid.cellSize; bay.to = q; ui.band = { on: true, a: { x: q.x, y: q.y }, b: { x: q.x + q.w, y: q.y + q.h }, words: `${fmtM(q.w * m)} × ${fmtM(q.h * m)} m` }; render(); };
  window.addEventListener('pointerdown', e => {
    bay.had = !!(bay.id || selection.size || ui.selected || ui.wall || ui.guide || ui.building);
    if (bay.id && e.target === cv && e.button === 0 && !ns.hand) {
      const h = bayGrip(cellAtF(e));
      if (h) {
        e.preventDefault(); e.stopImmediatePropagation();
        cv.setPointerCapture?.(e.pointerId);
        bay.grip = h; bay.to = h.b;
        return;
      }
    }
    // the wheel and its button move the view, and the card goes with it
    if (bay.id && !el.contains(e.target) && e.button !== 1) closeBayCard();
    if (!bay.on || e.target !== cv || e.button !== 0 || ns.hand) return;
    if (ui.mode !== 'arrange' || ui.placing || ui.preview) return stopBay();
    e.preventDefault(); e.stopImmediatePropagation();
    cv.setPointerCapture?.(e.pointerId);
    bay.from = at(e); show(bay.from);
  }, true);
  window.addEventListener('pointermove', e => {
    if (bay.grip) { e.stopImmediatePropagation(); return showGrip(bayGripTo(bay.grip, cellAtF(e))); }
    if (!bay.id || e.target !== cv || e.buttons) return;
    const h = bayGrip(cellAtF(e));
    e.stopImmediatePropagation();
    cv.style.cursor = !h ? 'default' : h.x && h.y ? (h.x === h.y ? 'nwse-resize' : 'nesw-resize') : h.x ? 'ew-resize' : h.y ? 'ns-resize' : 'move';
  }, true);
  window.addEventListener('pointermove', e => { if (bay.from) { e.stopImmediatePropagation(); show(at(e)); } }, true);
  window.addEventListener('pointerup', e => {
    if (bay.grip) {
      const h = bay.grip;
      e.stopImmediatePropagation();
      bay.grip = null; ui.band = null;
      bayGripEnd(h, bay.to);
      render();
      return placeBayCard();
    }
    if (!bay.from) return;
    e.stopImmediatePropagation();
    const a = bay.from, b = bay.to;
    if (a[0] === b[0] && a[1] === b[1]) { bay.from = ui.band = null; render(); return toast('Hold the button down and drag across the floor'); }
    bayDrawn(a, b);
  }, true);
  window.addEventListener('pointercancel', () => { if (bay.from || bay.grip) { bay.grip = null; bay.from = ui.band = null; render(); } }, true);
  window.addEventListener('keydown', e => { if (bay.on && e.key === 'Escape') { e.stopImmediatePropagation(); stopBay(); } }, true);
  // a bay chosen by its floor has nothing in it to type in
  window.addEventListener('keydown', e => { if (bay.id && e.key === 'Escape' && !bay.grip && [document.body, cv].includes(document.activeElement)) { e.preventDefault(); e.stopImmediatePropagation(); closeBayCard(); } }, true);
  $('#strip').addEventListener('click', e => { if (e.target.closest('[data-tool3]')) stopBay(); }, true);
  // a click on a bay's name, or on its floor when nothing was chosen
  let down = null;
  cv.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  cv.addEventListener('click', e => {
    if (!ns.on || ns.hand || ui.mode !== 'arrange' || ui.preview || ui.placing || ui.picking || ui.bgTool || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, hit = (ui.bayNames || []).find(n => x >= n.x - 3 && x <= n.x + n.w + 3 && y >= n.y - 3 && y <= n.y + 15);
    if (instanceAt(cellAt(e))) return;
    if (hit && zoneIndex(hit.id)) return openBayCard(hit.id);
    const c = cellAt(e), z = !bay.had && !ui.guide && !ui.wall && inBounds(c) && state.zones[state.grid.zones[c.y * state.grid.cols + c.x] - 1];
    if (z && !(ui.focus && ui.focus.id === z.id)) openBayCard(z.id, false, false);
  });
}
wireBay();
