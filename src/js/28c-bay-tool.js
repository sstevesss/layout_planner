/* ===================== A BAY: DRAG IT OUT, NAME IT, ANOTHER THE SAME =====================
   Bay or building, then A bay: a box dragged on the floor becomes a named area, the same kind that is painted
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
  drawStrip(); updateSelTools();
  toast('Drag a box on the floor where the bay goes. Esc stops');
}
function stopBay() {
  if (!bay.on) return;
  bay.on = false; bay.from = null; ui.band = null;
  if (ui.mode === 'arrange') cv.style.cursor = 'default';
  $('#toast').classList.remove('show');   // what to do is done, or given up
  drawStrip(); updateSelTools(); render();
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
const bayThings = (id, pinned = false) => state.instances.filter(it => it.placed && !!it.pinned === pinned && typeOf(it).placement !== 'wall' && bayHolds(id, middleOf(it)));
// is a point, in metres, in the bay?
function bayHolds(id, [x, y]) {
  const { cols, zones, cellSize } = state.grid, box = zoneOf(id)?.box;
  if (!box) return zones[Math.floor(y / cellSize) * cols + Math.floor(x / cellSize)] === zoneIndex(id);
  // one at an angle goes by its own outline: its squares only come near it, and things by its edge would be left behind
  const [px, py] = unturned(box, [x / cellSize, y / cellSize]);
  return px >= box.x - 1e-6 && px <= box.x + box.w + 1e-6 && py >= box.y - 1e-6 && py <= box.y + box.h + 1e-6;
}
// the bay a thing belongs to
const bayOf = it => state.zones.find(z => bayHolds(z.id, middleOf(it))) || null;
// where a thing is after so many squares across and down
const shiftedBy = (it, dx, dy) => { const [x, y] = middleOf(it), cs = state.grid.cellSize; return placeAtAngle(it, x + dx * cs, y + dy * cs, angleOf(it)); };
function addBay(squares, name, things = [], by = null, box = null, of = null) {
  if (state.zones.length >= MAX_ZONES) return toast('That’s the maximum number of named areas');
  pushUndo();
  const k = state.zones.length, z = { id: uid(), name, color: ZONE_COLOURS[k % ZONE_COLOURS.length] };
  state.zones.push(z);
  layBay(z.id, box, squares);
  if (of) { bayCopies.set(z.id, of); if (bayApart.has(of)) bayApart.set(z.id, bayApart.get(of)); }
  const groups = new Map(), ends = new Map(of ? [[zoneRef(of), zoneRef(z.id)]] : []);
  for (const it of things) {
    if (it.group && !groups.has(it.group)) groups.set(it.group, uid());
    const c = { ...clone(it), id: uid(), pinned: false, group: it.group ? groups.get(it.group) : null, label: it.label ? it.label + ' copy' : '' };
    typeOf(it).qty++;
    state.instances.push(c);
    putPlace(c, shiftedBy(it, ...by));
    ends.set(thingRef(it.id), thingRef(c.id));
  }
  copyWishes(ends);
  markBase();
  renderZones();
  refreshAll();
  openBayCard(z.id, true);
}
// The box from one point of the floor to another, each on the nearest line of the grid: the size that was dragged, not every square touched.
// One that comes to nothing across or down is the row of squares it was drawn in
function bayLines(a, b) {
  const [across, down] = [0, 1].map(k => { const p = Math.round(a[k]), q = Math.round(b[k]), most = [state.grid.cols, state.grid.rows][k]; return p !== q ? [Math.min(p, q), Math.abs(p - q)] : [between(Math.floor((a[k] + b[k]) / 2), 0, most - 1), 1]; });
  return { x: across[0], y: down[0], w: across[1], h: down[1] };
}
function bayDrawn(a, b, exact = null) {
  const box = bayLines(a, b), squares = [];
  for (let y = box.y; y < box.y + box.h; y++) for (let x = box.x; x < box.x + box.w; x++) if (bayFree(x, y)) squares.push([x, y]);
  stopBay();
  if (es.on) setEditing(false);   // an empty site begins in Edit site, and the first bay was then left in it, unlike the next
  if (exact && !plainBox(exact) && boxFits(exact)) return addBay(boxSquares(exact), bayName(), [], null, exact);
  if (!squares.length) return toast('There is no free floor in that box. Walls and other bays are left as they are.');
  addBay(squares, bayName());
}
// the same shape on the first side with room for all of it: right, left, below, above, the way it is turned. As far off as the last copy was set
function anotherBay(empty = false) {
  const id = bay.id, s = bayShape(id), b = s || bayBoxOf({ kind: 'zone', id }), cs = state.grid.cellSize, own = s ? [] : baySquares(id), want = (bayApart.get(id) || 0) / cs;
  if (!b) return closeBayCard();
  const sideWith = gap => [[b.w + gap, 0], [-b.w - gap, 0], [0, b.h + gap], [0, -b.h - gap]].map(p => {
    const by = turnPoint(p, [0, 0], b.turn || 0);
    if (!s) return own.every(([x, y]) => bayFree(x + by[0], y + by[1])) && { by, squares: own.map(([x, y]) => [x + by[0], y + by[1]]) };
    const to = tidyBox({ ...s, x: s.x + by[0], y: s.y + by[1] }), squares = boxSquares(to);
    return (plainBox(to) ? squares.every(([x, y]) => bayFree(x, y)) : !bayStop(to)) && { by, squares, to };
  }).find(Boolean);
  const first = sideWith(want), at = first || (want && sideWith(0));
  if (!at) return toast('There is no room beside this bay for another the same. Drag one out where it goes.');
  keepBayName();
  addBay(at.squares, bayName(zoneOf(id).name), empty ? [] : [...bayThings(id), ...bayThings(id, true)], at.by, at.to || null, id);
  if (!first) toast(`There is no room for the ${fmtSize(want * cs)} m gap, so this copy is right beside the first`);
}

/* ---------- moved or stretched while its card is open ---------- */
const bayCorners = b => [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]];
const baySquares = id => { const k = zoneIndex(id), { cols, zones } = state.grid, out = []; zones.forEach((z, i) => { if (z === k) out.push([i % cols, Math.floor(i / cols)]); }); return out; };
// the round handle it is turned by: beyond a side, on the drawing
function bayKnob(b) {
  const off = 26 / ui.px, { cols, rows } = state.grid;
  return [[b.x + b.w / 2, b.y - off], [b.x + b.w + off, b.y + b.h / 2], [b.x - off, b.y + b.h / 2], [b.x + b.w / 2, b.y + b.h + off]].map(p => turnedWith(b, p)).find(([x, y]) => x > 0 && y > 0 && x < cols && y < rows) || null;
}
// what a press at this point of the floor takes hold of: the round handle, a corner, a side, or the bay itself. `s` is its box, if it is one
function bayGrip(f) {
  const s = bayShape(bay.id), b = s || bayBoxOf({ kind: 'zone', id: bay.id }), r = 9 / ui.px;
  if (!b || !bayLoose()) return null;
  const knob = s && bayKnob(s);
  if (knob && Math.hypot(f.x - knob[0], f.y - knob[1]) < 12 / ui.px) return { b, s, x: 0, y: 0, f, turning: true };
  const [px, py] = unturned(b, [f.x, f.y]);
  if (px <= b.x - r || px >= b.x + b.w + r || py <= b.y - r || py >= b.y + b.h + r) return null;
  if (s) {   // one painted in another shape is moved, not stretched
    const x = Math.abs(px - b.x) <= r ? -1 : Math.abs(px - b.x - b.w) <= r ? 1 : 0, y = Math.abs(py - b.y) <= r ? -1 : Math.abs(py - b.y - b.h) <= r ? 1 : 0;
    if (x || y) return { b, s, x, y, f };
  }
  const c = { x: Math.floor(f.x), y: Math.floor(f.y) };
  return inBounds(c) && state.grid.zones[c.y * state.grid.cols + c.x] === zoneIndex(bay.id) && !instanceAt(c) ? { b, s, x: 0, y: 0, f } : null;
}
// Where it would be with the mouse at f. On the grid with Snap on, and exactly there with it off or Alt held
function bayGripTo(h, f, alt = false) {
  const { b } = h, { cols, rows, cellSize: cs } = state.grid, free = freely(alt) && !!h.s;
  const fine = v => (free ? Math.round(v * cs * 100) / 100 / cs : Math.round(v));
  if (h.turning) {
    const [mx, my] = midOf(b), at = p => Math.atan2(p.y - my, p.x - mx) * 180 / Math.PI;
    return { ...b, turn: bayAngle((b.turn || 0) + at(f) - at(h.f), b, free) };
  }
  if (!h.x && !h.y) {
    const to = free || b.turn ? { ...b, x: b.x + fine(f.x - h.f.x), y: b.y + fine(f.y - h.f.y) } : { ...b, x: Math.round(b.x + f.x - h.f.x), y: Math.round(b.y + f.y - h.f.y) }, r = areaRound(to);
    return { ...to, x: to.x + between(r.x, 0, Math.max(0, cols - r.w)) - r.x, y: to.y + between(r.y, 0, Math.max(0, rows - r.h)) - r.y };
  }
  const p = unturned(b, [f.x, f.y]), q = unturned(b, [h.f.x, h.f.y]), least = free ? BAY_LEAST / cs : 1;
  // one side goes, the other stays. A turned one is in whole squares by its size, any other by where its side is
  const side = (way, from, size, by, most) => {
    if (!way) return [from, size];
    const end = from + size;
    if (b.turn) { const n = Math.max(least, fine(size + way * by)); return [way < 0 ? end - n : from, n]; }
    if (way < 0) { const v = between(fine(from + by), 0, end - least); return [v, end - v]; }
    return [from, between(fine(end + by), from + least, most) - from];
  };
  const [x, w] = side(h.x, b.x, b.w, p[0] - q[0], cols), [y, hh] = side(h.y, b.y, b.h, p[1] - q[1], rows);
  if (!b.turn) return { x, y, w, h: hh };
  const [mx, my] = turnPoint([x + w / 2, y + hh / 2], midOf(b), b.turn);
  return { x: mx - w / 2, y: my - hh / 2, w, h: hh, turn: b.turn };
}
// the same way as a wall, guide line or turned area close by, or every 15 degrees. With Snap off, to half a degree
function bayAngle(deg, b, free) {
  if (free) return cleanTurn(Math.round(deg * 2) / 2);
  const cs = state.grid.cellSize, off = a => ((a - deg) % 90 + 135) % 90 - 45;
  const round = { ...areaRound(b) }, beside = trafficNow().areas.filter(a => a.turn && a.id !== b.id && (q => q.x <= round.x + round.w + 3 / cs && round.x <= q.x + q.w + 3 / cs && q.y <= round.y + round.h + 3 / cs && round.y <= q.y + q.h + 3 / cs)(areaRound(a)));
  const like = linesNear(midOf(b).map(v => v * cs), Math.hypot(b.w, b.h) / 2 * cs + 3).map(l => off(lineAngle(l))).concat(beside.map(a => off(a.turn))).sort((p, q) => Math.abs(p) - Math.abs(q))[0];
  return cleanTurn(like !== undefined && Math.abs(like) <= TURN_NEAR ? deg + like : Math.round(deg / TURN_STEP) * TURN_STEP);
}
// the bay goes to box q, with what stands in it when it is moved or turned
// `say`: only exactly there will do, and this puts what is in the way into words
function bayTo(b, s, q, taking, free, say = null) {
  const { cols, cells, zones } = state.grid, k = zoneIndex(bay.id), deg = (q.turn || 0) - (b.turn || 0);
  q = tidyBox(q);
  if (!q.turn && !free) q = { ...q, x: onSquare(q.x, q.w, q.h), y: onSquare(q.y, q.w, q.h) };   // a quarter turn about the middle can end between squares
  if (!deg && ['x', 'y', 'w', 'h'].every(v => Math.abs(q[v] - b[v]) < 1e-6)) return false;
  let to;
  const why = say && s ? bayStop(q, bay.id) : '';
  if (say && s) to = why ? null : boxSquares(q);
  else if (plainBox(q)) {
    const isFree = ([x, y]) => bayFree(x, y) || (inBounds({ x, y }) && cells[y * cols + x] !== 2 && zones[y * cols + x] === k);
    const all = s ? boxSquares(q) : baySquares(bay.id).map(([x, y]) => [x + q.x - b.x, y + q.y - b.y]);
    to = all.filter(isFree);
    if (!to.length || ((taking || b.turn) && to.length < all.length)) to = null;
  } else if (boxFits(q, new Set([k]))) to = boxSquares(q);
  if (!to) { toast(say ? say(why || 'a wall, another bay or the edge is in the way') : `The bay does not fit there${deg ? ' at that angle' : ''}: a wall, another bay or the edge is in the way`); return false; }
  keepBayName();
  const its = taking ? bayThings(bay.id) : [], fixed = taking ? bayThings(bay.id, true).length : 0, places = its.map(it => [it, goneWith(it, b, q, deg)]);
  pushUndo();
  places.forEach(([it, p]) => putPlace(it, p));
  layBay(bay.id, q, to);
  bay.fresh = false;
  markBase(); renderZones(); refreshAll();
  if (fixed) toast(`${fixed} pinned ${fixed > 1 ? 'things' : 'thing'} stayed where ${fixed > 1 ? 'they were' : 'it was'}. Unpin to take ${fixed > 1 ? 'them' : 'it'} along`);
  return true;
}
const bayGripEnd = (h, q, alt = false) => bayTo(h.b, h.s, q, !h.x && !h.y, freely(alt));
function turnBay(deg) {
  const s = bayShape(bay.id);
  if (!s) return toast('This bay is painted in another shape than a box, so it can’t be turned');
  bayTo(s, s, { ...s, turn: cleanTurn(deg) }, true, freely(false));
  placeBayCard(); render();
}
async function askBayAngle() {
  const id = bay.id, s = bayShape(id);
  if (!s) return turnBay(0);
  const v = await dialog({ title: 'Angle of the bay', msg: 'Degrees clockwise from square with the drawing:', input: true, value: String(s.turn || 0), okText: 'Set angle' }), deg = parseFloat(String(v ?? '').replace(',', '.').replace('\u2212', '-'));
  if (bay.id === id && Number.isFinite(deg)) turnBay(deg);
}
// Whole bays that were in the box drawn round several things go with them. `dx`, `dy` in squares
const baysBoxed = () => (ui.bandBays && ui.bandBays.key === [...selection].sort().join() ? ui.bandBays.ids.filter(id => zoneIndex(id)) : []);
function baysGo(dx, dy) {
  const ids = baysBoxed();
  if (!ids.length || (!dx && !dy)) return;
  const { cols, rows, cells } = state.grid, ks = new Set(ids.map(zoneIndex));
  const to = ids.map(id => {
    const s = bayShape(id), q = s && tidyBox({ ...s, x: s.x + dx, y: s.y + dy });
    if (q && !plainBox(q)) return boxFits(q, ks) && [id, q, boxSquares(q)];
    const squares = baySquares(id).map(([x, y]) => [x + Math.round(dx), y + Math.round(dy)]);
    return squares.every(([x, y]) => { const c = y * cols + x; return x >= 0 && y >= 0 && x < cols && y < rows && cells[c] && cells[c] !== 2 && (!state.grid.zones[c] || ks.has(state.grid.zones[c])); }) && [id, q, squares];
  });
  if (!to.every(Boolean)) return toast(`The ${ids.length > 1 ? 'bays' : 'bay'} stayed: a wall or another bay is in the way there`);
  for (const [id] of to) layBay(id, null, []);   // all off first: one may go where another was
  for (const p of to) layBay(...p);
  markBase(); renderZones();
}
// corners to take hold of, drawn last
function drawBayGrips() {
  const h = bay.grip, q = bay.to;
  if (g === mainG) drawBayGaps(h, q);
  if (h && !h.x && !h.y && q && g === mainG && (q.x !== h.b.x || q.y !== h.b.y || h.turning)) { const its = bayThings(bay.id); if (its.length) drawPlaces({ places: its.map(it => [it, goneWith(it, h.b, q, (q.turn || 0) - (h.b.turn || 0))]), ok: true }); }
  if (h?.turning && g === mainG) drawPivot(g, ...midOf(h.b).map(v => v * PX));
  const b = bay.id && !h && g === mainG && bayLoose() && bayShape(bay.id);
  if (!b) return;
  g.save(); g.fillStyle = '#fff'; g.strokeStyle = '#2e5eaa'; g.lineWidth = 2;
  for (const [x, y] of areaOutline(b)) { g.beginPath(); g.rect(x * PX - 5, y * PX - 5, 10, 10); g.fill(); g.stroke(); }
  const k = bayKnob(b);
  if (k) { g.beginPath(); g.arc(k[0] * PX, k[1] * PX, 7, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.arc(k[0] * PX, k[1] * PX, 2, 0, 7); g.fillStyle = '#2e5eaa'; g.fill(); }
  g.restore();
}

/* ---------- its card ---------- */
function openBayCard(id, fresh = false, typing = true) {
  bay.id = id; bay.fresh = fresh; bay.drawn = fresh ? id : null;   // one just drawn can be pulled about until its card is shut
  const input = bay.el.querySelector('input');
  input.value = state.zones[zoneIndex(id) - 1].name;
  bay.el.classList.remove('hidden');
  fillBayBoxes(true);
  placeBayCard();
  if (typing) { input.focus({ preventScroll: true }); input.select(); }
  render();
}
function closeBayCard() {
  if (!bay.id) return;
  keepBayTyped();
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
  const box = zoneOf(bay.id)?.box, b = ui.mode === 'arrange' && !ui.preview && (box ? areaRound(box) : bayBoxOf({ kind: 'zone', id: bay.id }));
  if (!b) { bay.id = null; bay.el.classList.add('hidden'); return; }   // taken back with Undo, or another view
  const s = bayShape(bay.id);
  bay.el.querySelector('.muted').textContent = !s ? boxWords(b) : s.turn ? tiltWords(s.turn) : '';
  fillBayBoxes();
  bay.el.querySelector('[data-b="bare"]').classList.toggle('hidden', !bayThings(bay.id).length && !bayThings(bay.id, true).length);
  bay.el.querySelector('[data-b="edit"]').classList.toggle('hidden', bayLoose());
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

// the bay whose written name is under the pointer
function bayNameAt(e) {
  const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  return (ui.bayNames || []).find(n => x >= n.x - 3 && x <= n.x + n.w + 3 && y >= n.y - 3 && y <= n.y + 15);
}
function wireBay() {
  const el = bay.el = document.createElement('div');
  el.id = 'bayCard'; el.className = 'plate hidden'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'This bay'); keepLabelsIn(el);
  const tool = (k, i, words, tip) => `<button class="b" type="button" data-b="${k}" aria-description="${tip}">${icon(i)}<span>${words}</span><i class="tip" aria-hidden="true">${tip}</i></button>`;
  el.innerHTML = `<div class="bayhead"><input type="text" maxlength="40" aria-label="Name of the bay"><span class="baysize"><input type="text" inputmode="decimal" maxlength="7" data-n="w" aria-label="Width of the bay in metres" title="Width: type another"> × <input type="text" inputmode="decimal" maxlength="7" data-n="h" aria-label="Depth of the bay in metres" title="Depth: type another"> m</span><span class="muted"></span><span class="baygap">Gap to <b></b> <input type="text" inputmode="decimal" maxlength="7" data-n="gap" aria-label="Gap to the bay it was copied from, in metres" title="This copy and what is in it move. The next copy gets the same gap"> m</span><button class="btn sm primary" type="button" data-b="done">Done</button></div><div class="baytools">`
    + tool('edit', 'move', 'Move', 'Move or resize it: unlocks buildings, zones and bays, with this one chosen') + tool('right', 'rotate', 'Turn', 'Turn the bay and what is in it 15 degrees. Or drag its round handle') + tool('angle', 'angle', 'Angle', 'Type the angle of the bay')
    + tool('more', 'copy', 'Copy', 'Another the same: the same size, right beside this one, with the same things in it') + tool('bare', 'plus', 'Empty copy', 'The same size beside this one, with nothing in it')
    + tool('fav', 'star', 'Favourite', 'Save to favourites: this bay and what is in it, for any project') + tool('send', 'export', 'Send', 'Send this bay and what is in it to someone') + tool('compare', 'ruler', 'Compare', 'Put its figures beside another bay’s: what fits, the way in, the walks') + tool('near', 'near', 'Near or apart', 'Say what this bay should be near, or kept apart from, and why') + tool('del', 'trash', 'Take away', 'Take the bay away. What is in it stays') + '</div>';
  document.body.appendChild(el);
  wireBayBoxes(el);
  el.addEventListener('click', e => { const b = e.target.closest('[data-b]')?.dataset.b; if (b) keepBayTyped(); if (b) ({ near: () => { const id = bay.id; closeBayCard(); wishesOf(zoneRef(id)); }, right: () => turnBay((bayShape(bay.id)?.turn || 0) + 15), angle: askBayAngle, edit: () => { const id = bay.id; setEditing(true); openBayCard(id, false, false); }, more: () => anotherBay(), bare: () => anotherBay(true), compare: () => { const id = bay.id; closeBayCard(); openCompare(id); }, send: () => { const id = bay.id; closeBayCard(); openShare({ bay: id }); }, fav: () => { const id = bay.id; closeBayCard(); saveFav([...bayThings(id), ...bayThings(id, true)], [id]); }, del: removeBay, done: () => { closeBayCard(); if (es.on) setEditing(false); }})[b](); });
  el.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape' || (e.key === 'Enter' && e.target.tagName === 'INPUT')) { e.preventDefault(); closeBayCard(); bay.named = e.key === 'Enter'; }
  });
  wireCompare();
  $('#roomBay').addEventListener('click', () => { startBay(); });

  // the box: taken before anything else on the floor sees the mouse
  const at = e => { const f = cellAtF(e); return [between(f.x, 0, state.grid.cols), between(f.y, 0, state.grid.rows)]; };
  const band = q => { ui.band = { on: true, a: { x: q.x, y: q.y }, b: { x: q.x + q.w, y: q.y + q.h }, turn: q.turn, words: boxWords(q) }; render(); };
  // with Snap off or Alt held the box is exactly the one drawn
  const show = (b, e) => {
    const f = cellAtF(e), { cols, rows, cellSize: m } = state.grid, on = [between(f.x, 0, cols), between(f.y, 0, rows)].map(v => Math.round(v * m * 100) / 100 / m);
    bay.to = b;
    if (!bay.exactFrom) bay.exactFrom = on;
    const a = bay.exactFrom, w = Math.abs(on[0] - a[0]), h = Math.abs(on[1] - a[1]);
    bay.exact = freely(e.altKey) && Math.min(w, h) * m >= BAY_LEAST ? tidyBox({ x: Math.min(a[0], on[0]), y: Math.min(a[1], on[1]), w, h }) : null;
    band(bay.exact || bayLines(bay.from, b));
  };
  const showGrip = q => { bay.to = q; band(q); };
  window.addEventListener('pointerdown', e => {
    bay.had = !!(bay.id || selection.size || ui.selected || ui.wall || ui.guide || ui.building);
    if (bay.id && !el.contains(e.target)) keepBayTyped();   // before the bay is taken hold of as it was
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
    // and a question about the bay, such as its angle, is not a click away from it
    if (bay.id && !el.contains(e.target) && !e.target.closest?.('#dlgModal') && e.button !== 1) closeBayCard();
    if (!bay.on || e.target !== cv || e.button !== 0 || ns.hand) return;
    if (ui.mode !== 'arrange' || ui.placing || ui.preview) return stopBay();
    e.preventDefault(); e.stopImmediatePropagation();
    cv.setPointerCapture?.(e.pointerId);
    bay.from = at(e); bay.exactFrom = null; show(bay.from, e);
  }, true);
  window.addEventListener('pointermove', e => {
    if (bay.grip) { e.stopImmediatePropagation(); return showGrip(bayGripTo(bay.grip, cellAtF(e), e.altKey)); }
    if (!bay.id || e.target !== cv || e.buttons) return;
    const h = bayGrip(cellAtF(e));
    e.stopImmediatePropagation();
    cv.style.cursor = !h ? 'default' : h.turning ? 'grab' : h.s && h.s.turn && (h.x || h.y) ? 'crosshair' : h.x && h.y ? (h.x === h.y ? 'nwse-resize' : 'nesw-resize') : h.x ? 'ew-resize' : h.y ? 'ns-resize' : 'move';
  }, true);
  window.addEventListener('pointermove', e => { if (bay.from) { e.stopImmediatePropagation(); show(at(e), e); } }, true);
  window.addEventListener('pointerup', e => {
    if (bay.grip) {
      const h = bay.grip;
      e.stopImmediatePropagation();
      bay.grip = null; ui.band = null;
      bayGripEnd(h, bay.to, e.altKey);
      render();
      return placeBayCard();
    }
    if (!bay.from) return;
    e.stopImmediatePropagation();
    const a = bay.from, b = bay.to;
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) * ui.px < 5 && !bay.exact) { bay.from = ui.band = null; render(); return toast('Hold the button down and drag across the floor'); }
    bayDrawn(a, b, bay.exact);
  }, true);
  window.addEventListener('pointercancel', () => { if (bay.from || bay.grip) { bay.grip = null; bay.from = ui.band = null; render(); } }, true);
  // Enter and then Escape is one habit for being done with the name: it is not a way out of the building
  window.addEventListener('keydown', e => { if (bay.named && !bay.id) { bay.named = false; if (e.key === 'Escape' && [document.body, cv].includes(document.activeElement)) { e.preventDefault(); e.stopImmediatePropagation(); } } }, true);
  window.addEventListener('pointerdown', () => { bay.named = false; }, true);
  window.addEventListener('keydown', e => { if (bay.on && e.key === 'Escape') { e.stopImmediatePropagation(); stopBay(); } }, true);
  // a bay chosen by its floor has nothing in it to type in
  window.addEventListener('keydown', e => { if (bay.id && e.key === 'Escape' && !bay.grip && [document.body, cv].includes(document.activeElement)) { e.preventDefault(); e.stopImmediatePropagation(); closeBayCard(); } }, true);
  $('#strip').addEventListener('click', e => { if (e.target.closest('[data-tool3]')) stopBay(); }, true);
  // a click on a bay's name (bayNameAt), or on its floor when nothing was chosen
  let down = null;
  cv.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  cv.addEventListener('click', e => {
    if (ns.hand || ui.mode !== 'arrange' || ui.preview || ui.placing || ui.picking || ui.bgTool || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
    const hit = bayNameAt(e);
    if (instanceAt(cellAt(e))) return;
    if (hit && zoneIndex(hit.id)) return openBayCard(hit.id);
    const c = cellAt(e), z = !bay.had && !ui.guide && !ui.wall && inBounds(c) && state.zones[state.grid.zones[c.y * state.grid.cols + c.x] - 1];
    if (z && !(ui.focus && ui.focus.id === z.id)) openBayCard(z.id, false, false);
  });
}
wireBay();
