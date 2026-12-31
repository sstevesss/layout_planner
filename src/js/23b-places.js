/* ===================== A SITE WITH PLACES INSIDE IT =====================
   `state` is always the one floor that is open, so every tool works on that floor only.
   A building, yard or other area on the site can have an inside: its own floors, one for each storey.
   The site's state keeps them in `places`: [{ area, storeys: [{ id, name, ox, oy, s }] }], where `area` is the id of the
   area it is the inside of, `s` a floor like `state`, and ox, oy how many metres the area's corner is from that floor's corner.
   Two levels only: a floor inside a place has no places of its own. A bay or room is not one of these: it is a closer
   look at part of a floor (27f-bays.js). Only one that an earlier version gave a floor, and that was used, still opens here. */
let site = { root: null, at: null };   // root: the site's state while a place is open. at: { area, storey }, or null on the site
const NO_INSIDE = ['solid', 'overhead', 'nogo', 'danger', 'crane'];
const siteState = () => site.root || state;
const canOpen = a => !NO_INSIDE.includes(a.kind);
const placeOf = area => (siteState().places || []).find(p => p.area === area);
const storeyAt = at => { const p = at && placeOf(at.area); return (p && p.storeys.find(f => f.id === at.storey)) || null; };
const areaOnSite = id => fullTraffic(siteState().traffic).areas.find(a => a.id === id);
const sameSpot = (a, b) => (a ? a.area + '/' + a.storey : '') === (b ? b.area + '/' + b.storey : '');

// run something with another floor in place of the open one
function withFloor(s, fn) {
  const was = state;
  state = s;
  try { return fn(); } finally { state = was; }
}

/* ---------- saving ---------- */
// The whole project. With no places it is exactly the one floor, as it always was
function serializeProject() {
  const root = siteState(), o = withFloor(root, () => serialize());
  o.name = state.name;   // the project's name can be changed from inside a place
  const areas = new Set(fullTraffic(root.traffic).areas.map(a => a.id));
  const places = (root.places || []).filter(p => areas.has(p.area)).map(p => ({ area: p.area,
    storeys: p.storeys.map(f => { const floor = withFloor(f.s, () => serialize()); delete floor.savedAt; return { id: f.id, name: f.name, ox: f.ox, oy: f.oy, floor }; }) }));
  if (places.length) o.places = places;
  if (site.at && areas.has(site.at.area)) o.openPlace = { ...site.at };
  const needs = needsOf(o);
  if (needs) o.needs = needs;
  return o;
}
// one that can't be read is left out and does not stop the rest from opening
function readPlaces(raw) {
  const seen = new Set(), out = [];
  for (const p of Array.isArray(raw) ? raw : []) {
    if (!p || typeof p.area !== 'string' || seen.has(p.area) || !Array.isArray(p.storeys)) continue;
    const storeys = [];
    for (const f of p.storeys) {
      try {
        const { places, openPlace, ...floor } = f.floor;
        storeys.push({ id: String(f.id || newId()), name: String(f.name || 'Ground').slice(0, 40), ox: +f.ox || 0, oy: +f.oy || 0, s: deserialize(floor) });
      } catch (e) {}
    }
    if (storeys.length) { seen.add(p.area); out.push({ area: p.area, storeys }); }
  }
  return out;
}

/* ---------- which floor is open ---------- */
// Called as a floor takes the screen. A new project starts on its site; otherwise `s` takes the place of the open floor
function takeFloor(s, same) {
  if (!same) site = { root: null, at: null };
  else if (site.at) { storeyAt(site.at).s = s; }
  else s.places = state.places;
}
function goFloor(at) {
  const to = at ? storeyAt(at) : { s: siteState() };
  if (!to || sameSpot(at, site.at)) return false;
  $('#toast').classList.remove('show');   // what it said was about the floor being left
  if (ui.worker) stopWorker();
  if (ui.placing) stopPlacing();
  if (ui.bgTool) setBgTool(null);
  if (ui.preview) exitPreview(true);
  const root = siteState(), { name, settings } = state, s = to.s, pic = at ? site.pic || keepSitePicture() : null;
  endSiteDoor();
  shareJoiners(site.at);
  shareRoutes(site.at);
  forgetPictures(storeyAt(site.at));   // it may have changed while it was open
  root.name = s.name = name;
  s.settings.uiMode = settings.uiMode;
  if (settings.view) s.settings.view = settings.view; else delete s.settings.view;
  site = { root: at ? root : null, at: at ? { ...at } : null, pic };
  ui.traffic.sel = ui.traffic.draft = null;
  ui.askedBefore = false;
  ui.lastApplied = 0;
  lastPlaced = null;
  const view = ui.view;
  loadState(s, { fit: true, going: true });
  ui.wantView = view;
  goSaved();
  if ($('#shelfFind').value) { $('#shelfFind').value = ''; filterShelf(); }   // a word looked for on the last floor hid everything on this one
  if (ns.side === 'step') closeSide();   // the floor just gone to is what matters, not the panel of the one before
  return true;
}
// The first time a place is opened it gets an empty floor the size it is on the site. A building has walls all round
function makeStorey(a, name) {
  const cs0 = siteState().grid.cellSize, W = a.w * cs0, D = a.h * cs0, walls = a.kind === 'building', margin = 4;
  const fits = cs => cs <= Math.max(0.5, Math.min(1, cs0)) && Math.max(W, D) / cs + 2 * margin <= MAX_SQUARES;
  const cs = SQUARE_SIZES.find(c => c <= 0.5 && fits(c)) || Math.max(1, cs0), wall = walls ? 2 * cs : 0;
  const s = blankState();
  s.grid = makeRectArea(Math.max(cs, W - wall), Math.max(cs, D - wall), cs, margin, walls);
  if (a.cut) shapeWalls(s.grid, a, margin);
  s.settings.aisle = siteState().settings.aisle;
  return { id: newId(), name, ox: margin * cs, oy: margin * cs, s };
}
function placeMade(a) {
  const root = siteState();
  let p = placeOf(a.id);
  if (!p) (root.places = root.places || []).push(p = { area: a.id, storeys: [makeStorey(a, 'Ground')] });
  return p;
}
function openPlace(area) {
  const a = areaOnSite(area);
  if (site.at || !a || !canOpen(a)) return false;
  if (!goesIn(a)) return goBay({ kind: 'area', id: area });
  if (es.on && !es.auto) setEditing(false);   // inside, it is things that are moved
  const p = placeMade(a);
  return zoomWhile(a, p.storeys[0], () => goFloor({ area, storey: p.storeys[0].id }));
}
const backToSite = () => !!site.at && zoomWhile(areaOnSite(site.at.area), storeyAt(site.at), () => goFloor(null));
// buildings, and other places that have an inside already
const goesIn = a => canOpen(a) && (a.kind === 'building' || ownFloor(a));
// straight from one place to another, without going up first
function hopTo(area) {
  const a = areaOnSite(area);
  if (!site.at || !a || !goesIn(a)) return false;
  endZoom();
  if (es.on && !es.auto) setEditing(false);
  return goFloor({ area, storey: placeMade(a).storeys[0].id });
}
const placeName = a => a.name || AREA_KINDS[a.kind].name;

/* ---------- undo knows which floor each step was on ---------- */
const spotOf = step => JSON.parse(step).onFloor || null;
// go to where a step was made. If that floor can't be found the step must not land on another one
function goToStep(step) {
  const at = spotOf(step);
  if (sameSpot(at, site.at) || goFloor(at)) return true;
  toast('That change was in a place that is no longer here');
  return false;
}

/* ---------- the way back ---------- */
function renderPlaceBar() {
  const a = site.at && areaOnSite(site.at.area), el = $('#placeBar');
  el.classList.toggle('hidden', !a && !bayBox() && !siteTrail());
  $('#placeBack').disabled = !a && !bayBox();
  $('#menuBuilding').classList.toggle('hidden', !a || a.kind !== 'building');
  $('#placeWhere').classList.toggle('hidden', !a);
  $('#placeGo').classList.toggle('hidden', !a);
  $('#placeBack + .ic').classList.toggle('hidden', !a);
  if (a) {
    const others = siteState().traffic.areas.filter(b => b.id === a.id || goesIn(b));
    $('#placeWhere').textContent = placeName(a);
    $('#placeWhere').classList.toggle('hidden', others.length > 1);
    $('#placeGo').classList.toggle('hidden', others.length < 2);
    $('#placeGo').replaceChildren(...others.map(b => new Option(placeName(b), b.id, false, b.id === a.id)));
  }
  renderBayBar();
  renderStoreys(a);
}
// the View switches for roofs and insides, once there is something on the site they would change
function renderPlaceSwitches() {
  renderStoreyDrop();
  renderBuildingButtons();
  $('#btnDrawBuilding').classList.toggle('hidden', !!site.at || ui.view !== 'traffic');
  const some = !site.at && fullTraffic(state.traffic).areas.some(b => b.kind === 'building' || placeOf(b.id));
  $$('#btnView ~ .dd .places').forEach(x => x.classList.toggle('hidden', !some));
}
function wirePlaces() {
  $('#btnDrawBuilding').onclick = () => { goTraffic(3); ui.traffic.area = 'building'; setTool('area'); };
  wireBays(); $('#placeBack').onclick = () => (site.at ? backToSite() : lookCloser(null)); $('#placeGo').onchange = e => { if (hopTo(e.target.value)) $('#placeGo').focus(); }; wireStoreys(); wireDoors(); wireBuildings(); }
