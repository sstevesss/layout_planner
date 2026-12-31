/* ===================== BUILDINGS FROM THE LAYOUT SIDE =====================
   People look for a building where they draw the floor and in the object library, or draw the inside first and then want the
   yard round it. Both end up the same: a site with the building on it, and the building's inside as a floor of its own. */
const BUILDING_WORDS = ['building', 'shed', 'hall', 'warehouse', 'workshop', 'office', 'upstairs', 'storey', 'level', 'second floor', 'outside', 'yard', 'car park', 'site'];
const hasBuilding = () => fullTraffic(siteState().traffic).areas.some(a => a.kind === 'building');
const canGoOutside = () => !site.at && !hasBuilding() && !(state.places || []).length && state.grid.cells.some(v => v);

/* ---------- a building of a given size on the site ---------- */
// a clear spot for a building w by h squares: on the floor, off the other areas and off what stands there
function buildingSpot(w, h) {
  const { cols, rows, cells } = state.grid, taken = new Uint8Array(cols * rows);
  for (let i = 0; i < taken.length; i++) if (cells[i] !== 1) taken[i] = 1;
  for (const a of trafficNow().areas) for (const [x, y] of areaSquares(a)) if (onDrawingSquare(x, y)) taken[y * cols + x] = 1;
  for (const i of state.instances) if (i.placed) for (const [x, y] of cellsOf(i)) if (onDrawingSquare(x, y)) taken[y * cols + x] = 1;
  const sum = new Int32Array((cols + 1) * (rows + 1));
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) sum[(y + 1) * (cols + 1) + x + 1] = taken[y * cols + x] + sum[y * (cols + 1) + x + 1] + sum[(y + 1) * (cols + 1) + x] - sum[y * (cols + 1) + x];
  let best = null;
  for (let y = 0; y + h <= rows; y++) for (let x = 0; x + w <= cols; x++) {
    if (sum[(y + h) * (cols + 1) + x + w] - sum[y * (cols + 1) + x + w] - sum[(y + h) * (cols + 1) + x] + sum[y * (cols + 1) + x]) continue;
    const d = Math.hypot(x + w / 2 - cols / 2, y + h / 2 - rows / 2);
    if (!best || d < best.d) best = { x, y, d };
  }
  return best;
}
function addBuilding(L, W, storeys, name) {
  const cs = state.grid.cellSize, w = Math.max(1, Math.ceil(L / cs - 1e-9)), h = Math.max(1, Math.ceil(W / cs - 1e-9));
  if (site.at || !room('area')) return false;
  const at = buildingSpot(w, h);
  if (!at) return false;
  pushUndo();
  const a = { id: uid(), kind: 'building', x: at.x, y: at.y, w, h };
  if (name) a.name = name;
  trafficEdit().areas.push(a);
  const p = { area: a.id, storeys: [] };
  for (let n = 0; n < storeys; n++) p.storeys.push(makeStorey(a, storeyName(n)));
  (state.places = state.places || []).push(p);
  showBuilding(a.id);
  toastAct('Building added. Drag it to where it goes. To lay out the inside, double-click it or', 'Go inside', () => openPlace(a.id));
  return true;
}
function showBuilding(id) {
  // in the layout it stays in the layout, unlocked and chosen
  if (!trafficView()) { setMode('arrange'); if (!editing()) setEditing(true); selection.clear(); ui.selected = ui.wall = null; ui.building = id; return refreshAll(); }
  goTraffic(3);
  Object.assign(ui.traffic, { tool: 'select', draft: null, sel: { kind: 'area', id } });
  refreshAll();
}

/* ---------- the floor there is now becomes a building on a site ---------- */
function drawOutside(L, W, name) {
  if (!canGoOutside()) return false;
  if (ui.worker) stopWorker();
  if (ui.preview) exitPreview(true);
  const inner = state, { cols, rows, cells, cellSize: cs } = inner.grid;
  let x0 = cols, y0 = rows, x1 = 0, y1 = 0;
  cells.forEach((v, i) => { if (v) { const x = i % cols, y = (i - x) / cols; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1); } });
  const cs0 = 1, w = Math.ceil((x1 - x0) * cs / cs0 - 1e-9), h = Math.ceil((y1 - y0) * cs / cs0 - 1e-9), margin = 2;
  const root = blankState();
  if (Math.max(L, W) / cs0 + 2 * margin > MAX_SQUARES || w > L / cs0 || h > W / cs0) return false;
  root.grid = makeRectArea(L, W, cs0, margin, false);
  root.name = inner.name;
  root.settings.uiMode = inner.settings.uiMode;
  root.settings.aisle = inner.settings.aisle;
  if (inner.settings.view) root.settings.view = inner.settings.view;
  const a = { id: uid(), kind: 'building', x: Math.floor((root.grid.cols - w) / 2), y: Math.floor((root.grid.rows - h) / 2), w, h };
  if (name) a.name = name;
  root.traffic = fullTraffic({ areas: [a] });
  // what is left over from whole metres is shared between the two sides, so doors stay close to the edge
  const f = { id: newId(), name: 'Ground', ox: x0 * cs - (w * cs0 - (x1 - x0) * cs) / 2, oy: y0 * cs - (h * cs0 - (y1 - y0) * cs) / 2, s: inner };
  root.places = [{ area: a.id, storeys: [f] }];
  // the steps so far were made on this floor, so Undo has to go inside to find them
  const inside = JSON.stringify({ area: a.id, storey: f.id });
  undoStack.forEach((s, i) => { undoStack[i] = s.startsWith('{"blank":true,') ? s.replace('{"blank":true,', () => `{"blank":true,"onFloor":${inside},`) : s.replace('{', () => `{"onFloor":${inside},`); });
  redoStack.length = 0;
  site = { root: null, at: null };
  loadState(root, { fit: true, going: true });
  showBuilding(a.id);
  toastAct('Your floor is now a building on the site. Drag it to where it goes. To go back in, double-click it or', 'Go inside', () => openPlace(a.id));
  return true;
}

/* ---------- the box that asks ---------- */
let buildAsk = 'add';
function askBuilding(kind) {
  if (site.at) return toast('Go back to the site first, then add another building there');
  buildAsk = kind;
  const add = kind === 'add', g0 = state.grid;
  $('#buildHead').textContent = add ? 'Add a building' : 'Draw what’s outside';
  $('#buildSays').textContent = add ? 'It goes on this site. Open it to lay out the inside, and add doors from there or from the site.'
    : 'The floor you have drawn becomes a building on a bigger site. Everything on it stays as it is.';
  $$('#buildModal .addonly').forEach(x => x.classList.toggle('hidden', !add));
  $('#bdLText').textContent = add ? 'Length (m)' : 'Site length (m)';
  $('#bdWText').textContent = add ? 'Width (m)' : 'Site width (m)';
  $('#bdName').value = '';
  $('#bdL').value = add ? 20 : Math.min(200, Math.max(60, Math.ceil(g0.cols * g0.cellSize * 3 / 10) * 10));
  $('#bdW').value = add ? 12 : Math.min(200, Math.max(40, Math.ceil(g0.rows * g0.cellSize * 3 / 10) * 10));
  $('#bdStoreys').value = 1;
  $('#bdWarn').textContent = add ? '' : 'Undo can’t take the site away again, so a copy of the project as it is now is kept under Menu, My projects.';
  $('#bdOutside').classList.toggle('hidden', !add || !canGoOutside());
  $('#bdOk').textContent = add ? 'Add building' : 'Make the site';
  openModal('#buildModal');
  $('#bdName').focus();
}
function buildingAsked() {
  const L = +$('#bdL').value, W = +$('#bdW').value, name = $('#bdName').value.trim().slice(0, 60), n = between(+$('#bdStoreys').value | 0, 1, MAX_STOREYS);
  if (!(L > 0 && W > 0)) { $('#bdWarn').textContent = 'Enter a length and a width.'; return; }
  if (buildAsk === 'add') {
    if (addBuilding(L, W, n, name)) return closeModals();
    $('#bdWarn').textContent = `There is no clear space ${fmtM(L)} × ${fmtM(W)} m on this floor.${canGoOutside() ? ' If this floor is the building, choose Draw what’s outside.' : ' Make the site bigger or the building smaller.'}`;
    return;
  }
  const bb = contentBBox(), cs = state.grid.cellSize;
  if (L > MAX_SQUARES - 4 || W > MAX_SQUARES - 4) { $('#bdWarn').textContent = `The site can be up to ${MAX_SQUARES - 4} m each way.`; return; }
  if ((bb.x1 - bb.x0 + 1) * cs > L || (bb.y1 - bb.y0 + 1) * cs > W) { $('#bdWarn').textContent = 'The site has to be bigger than the floor you have drawn.'; return; }
  copyProject(proj.id);
  closeModals();
  drawOutside(L, W, name);
}
// What the library says when someone searches for a building
function renderLibBuilding() {
  const words = $('#libSearch').value.trim().toLowerCase();
  $('#libBuilding').classList.toggle('hidden', !!site.at || words.length < 3 || !BUILDING_WORDS.some(w => w.startsWith(words) || words.includes(w)));
}
// step 1 in the layout: both ways to a building
function renderBuildingButtons() {
  $('#btnAddBuilding').classList.toggle('hidden', !!site.at);
  $('#btnOutside').classList.toggle('hidden', !canGoOutside());
}
// Stairs lead somewhere: say how to get the other floor
function offerStorey(t) {
  if (!isJoiner(t)) return;
  if (!site.at) { if (canGoOutside()) toast(`${t.name} added. Upstairs needs a building to be in`, { label: 'Draw what’s outside', run: () => { closeModals(); askBuilding('outside'); } }); return; }
  const p = placeOf(site.at.area);
  if (p.storeys.length < 2 && areaOnSite(p.area).kind === 'building') toast(`${t.name} added, but there is no other storey yet`, { label: 'Add a storey', run: () => { closeModals(); addStorey(); } });
}

/* ---------- what is inside walls stays inside them ---------- */
// The walled rooms of a floor that also has open ground: a number for each square, 0 where it is not in one. Null if there are none
function walledRooms() {
  const { cols, rows, cells } = state.grid, room = new Uint16Array(cols * rows), seen = new Uint8Array(cols * rows);
  let n = 0, open = false;
  for (let s = 0; s < cells.length; s++) {
    if (seen[s] || !cells[s] || cells[s] === 2) continue;
    const list = [s];
    let out = false;
    seen[s] = 1;
    for (let q = 0; q < list.length; q++) {
      const x = list[q] % cols, y = (list[q] - x) / cols;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const u = x + dx, v = y + dy, k = v * cols + u;
        if (u < 0 || v < 0 || u >= cols || v >= rows || !cells[k]) { out = true; continue; }
        if (cells[k] !== 2 && !seen[k]) { seen[k] = 1; list.push(k); }
      }
    }
    if (out) open = true; else { n++; list.forEach(k => (room[k] = n)); }
  }
  return n && open ? room : null;
}
// for the search: whatever stands in a walled room now is only moved about in that room
function keepIndoors(P) {
  const room = walledRooms(), byId = new Map(state.instances.map(i => [i.id, i])), { cols } = state.grid;
  if (!room || !P.ids) return;
  P.instances = P.instances.map((it, k) => {
    const i = byId.get(P.ids[k]);
    if (!i || !i.placed || i.pinned || typeOf(i).placement === 'wall') return it;
    const [first, ...rest] = cellsOf(i).map(([x, y]) => (onDrawingSquare(x, y) ? room[y * cols + x] : 0));
    return first && rest.every(r => r === first) ? { ...it, room: first } : it;
  });
  if (P.instances.some(i => i.room)) P.roomOf = room;
}
function wireBuildings() {
  $('#btnAddBuilding').onclick = () => askBuilding('add');
  $('#btnOutside').onclick = $('#bdOutside').onclick = () => askBuilding('outside');
  $('#libBuildingAdd').onclick = () => { closeModals(); askBuilding('add'); };
  $('#bdOk').onclick = buildingAsked;
  $('#buildModal').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); buildingAsked(); } });
}
