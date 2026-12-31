/* ===================== A BUILDING AS A FILE =====================
   One building with all that is inside it, saved as a file and brought into any site. The file is an ordinary project: a small site with
   that one building on it. So it opens by itself, in this version or an older one, is changed with the ordinary tools, and can be saved as
   a building again. Bringing in takes the buildings out of any project file. One that is a single floor comes in as a building too.
   It comes in the hand, like picking up a building that is there (28f-move-building.js): mv.fresh is what is held and not on the site yet. */

/* ---------- saving ---------- */
// routes inside that carry on from one outside have nothing to carry on from any more
const cutLoose = storeys => storeys.forEach(f => (f.s.traffic?.routes || []).forEach(r => { delete r.from; delete r.fromEnd; }));
function buildingProject(id) {
  const from = siteState(), a = areaOnSite(id), cs = from.grid.cellSize, r = areaRound(a), wide = Math.ceil(Math.max(r.w, r.h));
  const pad = Math.max(1, Math.min(Math.ceil(5 / cs), Math.floor((MAX_SQUARES - wide) / 2) - 2)), s = blankState();
  s.grid = makeRectArea((Math.ceil(r.w) + 2 * pad) * cs, (Math.ceil(r.h) + 2 * pad) * cs, cs, 2, false);
  s.name = placeName(a);
  s.settings.aisle = from.settings.aisle; s.settings.uiMode = from.settings.uiMode;
  const x = a.x - Math.floor(r.x) + pad + 2, y = a.y - Math.floor(r.y) + pad + 2, p = placeOf(id);
  s.traffic = fullTraffic({ areas: [{ ...clone(a), x, y }] });
  if (p) s.places = [{ area: id, storeys: p.storeys }];
  const was = state, at = site;
  state = s; site = { root: null, at: null };
  try {
    const o = serializeProject();
    for (const f of (o.places || []).flatMap(q => q.storeys)) for (const q of f.floor.traffic?.routes || []) { delete q.from; delete q.fromEnd; }
    return o;
  } finally { state = was; site = at; }
}
const saveBuilding = id => { const a = areaOnSite(id); if (a) downloadJSON(buildingProject(id), placeName(a)); };

/* ---------- what a file has in it ---------- */
// [{ name, W, D, cs, area, storeys }], sizes in metres and `cs` the squares its outline goes by
function buildingsIn(data) {
  const s = deserialize(data), cs = s.grid.cellSize, areas = fullTraffic(s.traffic).areas.filter(a => a.kind === 'building');
  if (areas.length) return areas.map(a => ({ name: a.name || s.name, W: a.w * cs, D: a.h * cs, cs, area: a, storeys: (s.places || []).find(p => p.area === a.id)?.storeys || [] }));
  // one floor and no site: what is drawn of it is the building
  const { cols, rows, cells } = s.grid;
  let x0 = cols, y0 = rows, x1 = 0, y1 = 0;
  cells.forEach((v, i) => { if (v) { const x = i % cols, y = (i - x) / cols; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1); } });
  if (x1 <= x0) return [];
  delete s.places;
  return [{ name: s.name, W: (x1 - x0) * cs, D: (y1 - y0) * cs, cs, area: { kind: 'building' }, storeys: [{ id: newId(), name: 'Ground', ox: x0 * cs, oy: y0 * cs, s }] }];
}
// one of those as an area of this site, with its floors, or the words for why not. Everything that has to be its own gets a new id
function buildingHere(b, not = null) {
  const cs = state.grid.cellSize, k = b.cs / cs, up = v => Math.max(1, Math.ceil(v / cs - 1e-6)), w = up(b.W), h = up(b.D);
  let cut = b.area.cut && b.area.cut.map(c => c.map(v => v * k));
  if (cut && cut.some(c => c.some(v => Math.abs(v - Math.round(v)) > 1e-6))) return `${b.name} has corners that don’t fit this site’s squares of ${fmtM(cs)} m`;
  cut = cut && cut.map(c => c.map(Math.round));
  const names = new Set(trafficNow().areas.filter(a => a.id !== not).map(a => (a.name || '').toLowerCase())), { x, y, name: had, cut: c0, ...rest } = b.area;
  let name = b.name, n = 2;
  while (names.has(name.toLowerCase())) name = `${b.name} ${n++}`;
  const a = { ...rest, id: uid(), name: name.slice(0, 40), x: 0, y: 0, w, h, ...(cut ? { cut } : {}) }, r = areaRound(a);
  if (r.w > state.grid.cols || r.h > state.grid.rows) return `${b.name} is ${fmtM(b.W)} × ${fmtM(b.D)} m, bigger than this whole drawing. Make the floor here bigger first`;
  // what is left over from whole squares is shared between the two sides, so doors stay close to the edge
  const storeys = b.storeys.map(f => ({ ...f, id: newId(), ox: f.ox - (w * cs - b.W) / 2, oy: f.oy - (h * cs - b.D) / 2 }));
  cutLoose(storeys);
  return { a, storeys };
}

/* ---------- bringing one in ---------- */
let bringing = null;   // the buildings of the file just opened
function readBuildingFile(file) {
  const rd = new FileReader();
  rd.onload = () => {
    let list;
    try {
      let data;
      try { data = JSON.parse(rd.result); } catch (e) { throw new Error('It’s damaged, or it isn’t a Layout Planner file. Your project is unchanged.'); }
      if (isFavFile(data)) return favsFromFile(data);
      list = buildingsIn(data);
      if (!list.length) throw new Error('There is no building or floor drawn in that file.');
    } catch (err) { return void dialog({ title: 'Couldn’t bring that in', msg: err.message, cancelText: null }); }
    askWhere(list);
  };
  rd.readAsText(file);
}
function askWhere(list) {
  if (site.at) return toast('Go back to the site first, then bring the building in there');
  bringing = list;
  const here = trafficNow().areas.filter(a => a.kind === 'building');
  if (list.length === 1 && !here.length) return holdBuilding(list[0]);
  $('#brWhich').replaceChildren(...list.map((b, k) => new Option(`${b.name}, ${fmtM(b.W)} × ${fmtM(b.D)} m`, k)));
  $$('#bringModal .many').forEach(x => x.classList.toggle('hidden', list.length < 2));
  $('#brWhere').replaceChildren(new Option('Somewhere new: click where it goes', ''), ...here.map(a => new Option(`In place of ${placeName(a)}`, a.id)));
  sayBring();
  openModal('#bringModal');
}
const sayBring = () => { $('#brSays').textContent = $('#brWhere').value ? 'The one there now is taken off the site. A copy of the project as it is now is kept under Menu, My projects, so you can compare the two.' : 'It comes with everything inside it.'; };
function bringAsked() {
  const b = bringing[+$('#brWhich').value || 0], old = areaHere($('#brWhere').value);
  closeModals();
  if (old) swapBuilding(b, old); else holdBuilding(b);
}
function readyForBuilding() {
  if (ui.preview) exitPreview();
  if (ui.placing) stopPlacing();
  if (ui.view === 'traffic') goLayout();
  closeBayCard(); deselect(); setMode('arrange');
}
function holdBuilding(b) {
  if (!room('area')) return;
  readyForBuilding();
  const made = buildingHere(b);
  if (typeof made === 'string') return toast(made);
  const { a, storeys } = made, spot = buildingSpot(a.w, a.h) || { x: 0, y: 0 }, entry = undoEntry();
  if (!editing()) setEditing(true);
  if (storeys.length) (state.places = state.places || []).push({ area: a.id, storeys });   // drawn while it is held. Not saved unless it is put down
  pickUpBuilding({ ...a, x: spot.x, y: spot.y }, { entry, a: { ...a, x: spot.x, y: spot.y } });
}
function putDownFresh() {
  const { entry } = mv.fresh, a = movedAs(), over = buildingOver(a);
  mv.fresh = null;
  pushUndoEntry(entry);
  trafficEdit().areas.push(a);
  stopMoving();
  refreshAll();
  if (!editing()) setEditing(true);   // the things in it locked the site again
  ui.building = a.id; updateSelTools(); render();
  toastAct(`${placeName(a)} is on the site, with everything inside it.${over.length ? ` It stands on ${listed(over)}.` : ''}`, 'Go inside', () => { ui.building = null; openPlace(a.id); });
}
// not put down after all
function dropFresh() {
  const id = mv.fresh.a.id;
  mv.fresh = null;
  if (state.places) { state.places = state.places.filter(p => p.area !== id); if (!state.places.length) delete state.places; }
}
function swapBuilding(b, old) {
  const made = buildingHere(b, old.id);
  if (typeof made === 'string') return toast(made);
  copyProject(proj.id);
  readyForBuilding();
  const came = routesTo(old), [mx, my] = midOf(old), turn = old.turn || 0, { cols, rows } = state.grid;
  let a = onGridTurned({ ...made.a, x: Math.round(mx - made.a.w / 2), y: Math.round(my - made.a.h / 2), ...(turn ? { turn } : { turn: undefined }) });
  if (!turn) delete a.turn;
  const r = areaRound(a);
  a = { ...a, x: a.x + between(r.x, 0, Math.max(0, cols - r.w)) - r.x, y: a.y + between(r.y, 0, Math.max(0, rows - r.h)) - r.y };
  pushUndo();
  const t = trafficEdit();
  t.areas = t.areas.map(q => (q.id === old.id ? a : q));   // the old one's inside stays in `places` for Undo, and is not saved
  if (made.storeys.length) (state.places = state.places || []).push({ area: a.id, storeys: made.storeys });
  if (!editing()) setEditing(true);
  ui.building = a.id;
  refreshAll();
  const now = routesTo(a), left = came.filter(q => !now.includes(q)).map(q => q.name || 'A route'), over = buildingOver(a).filter(q => q !== placeName(old));
  toast(`${placeName(a)} is where ${placeName(old)} was.${left.length ? ` ${listed(left)} no longer ${left.length > 1 ? 'reach' : 'reaches'} it.` : ''}${over.length ? ` It stands on ${listed(over)}.` : ''} Undo puts the old one back`);
}
function wireBuildingFiles() {
  $('#roomFile').addEventListener('click', () => $('#buildingFile').click());
  $('#buildingFile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) readBuildingFile(f); };
  $('#brOk').onclick = bringAsked;
  $('#brWhere').onchange = sayBring;
  $('#menuBuilding').addEventListener('click', () => { if (site.at) saveBuilding(site.at.area); });
}
wireBuildingFiles();
