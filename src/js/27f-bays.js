/* ===================== BAYS AND ROOMS: A CLOSER LOOK AT PART OF A FLOOR =====================
   Going into a bay moves the view and fades the rest. Nothing else changes: it is the same floor, with the same checks,
   so a machine next door still reaches in. `ui.focus` is the one gone into: { kind: 'area' | 'zone', id }, or null.
   An area is one drawn on the traffic plan, a zone one painted in the layout. It is never saved.
   Earlier versions gave an open bay a floor of its own. One with something on it still opens that way (ownFloor). */
const VEIL = 'rgba(224,220,211,.74)';

// an inside from an earlier version that someone has used
const floorUsed = s => !!(s.instances.length || s.types.length || s.jobs.length || s.zones.length || s.bg || hasTraffic(s) || s.grid.cells.some(v => v > 1));
const ownFloor = a => { const p = placeOf(a.id); return !!p && p.storeys.some(f => floorUsed(f.s)); };

function bayBoxOf(ref) {
  if (!ref) return null;
  if (ref.kind === 'area') {
    const a = trafficNow().areas.find(b => b.id === ref.id);
    if (a && a.turn) { const r = areaRound(a), x = Math.floor(r.x), y = Math.floor(r.y); return { x, y, w: Math.ceil(r.x + r.w) - x, h: Math.ceil(r.y + r.h) - y, name: placeName(a), own: a }; }
    return a ? { x: a.x, y: a.y, w: a.w, h: a.h, name: placeName(a) } : null;
  }
  const k = zoneIndex(ref.id), { cols, zones } = state.grid;
  if (!k) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  zones.forEach((z, i) => {
    if (z !== k) return;
    const x = i % cols, y = (i - x) / cols;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  });
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, name: state.zones[k - 1].name };
}
const bayBox = () => bayBoxOf(ui.focus);
// the outline of the open bay when it has one of its own, and whether a square is in it
const bayTurned = () => (ui.focus && (ui.focus.kind === 'zone' ? zoneOf(ui.focus.id)?.box : bayBox()?.own)) || null;
const inFocus = (b, x, y) => { const q = bayTurned(); return q ? inBox(q, [x + 0.5, y + 0.5]) : inArea(b, x, y); };
const isBay = a => canOpen(a) && !goesIn(a);
const baysHere = () => [...trafficNow().areas.filter(isBay).map(a => ({ kind: 'area', id: a.id })), ...state.zones.map(z => ({ kind: 'zone', id: z.id }))]
  .map(ref => ({ ref, box: bayBoxOf(ref) })).filter(b => b.box);
// is any of a thing in the open bay? With none open everything is
function inBay(it) {
  const b = bayBox();
  return !b || cellsOf(it).some(([x, y]) => inFocus(b, x, y));
}
// the smallest bay at a spot
const bayAt = (x, y) => baysHere().filter(({ ref, box }) => inArea(box, x, y) && (ref.kind === 'area' ? !box.own || inArea(box.own, x, y) : state.grid.zones[y * state.grid.cols + x] === zoneIndex(ref.id)))
  .sort((a, b) => a.box.w * a.box.h - b.box.w * b.box.h)[0];

/* ---------- going in and out ---------- */
function lookCloser(ref) {
  const at = bayBoxOf(ref) || bayBox();
  if (!at) return false;
  return zoomWhile(true, true, () => {
    ui.focus = ref;
    if (ref) { selection.clear(); ui.selected = null; ui.traffic.sel = ui.traffic.draft = null; updateSelTools(); }
    renderPlaceBar();
    fitZoom();
    if (ui.mode === 'traffic') renderTraffic();
    render();
    return true;
  }, r => ({ x: r.left + at.x * ui.px, y: r.top + at.y * ui.px, w: at.w * ui.px }), !!ref);
}
const goBay = ref => !ui.preview && !!bayBoxOf(ref) && lookCloser(ref);
// one step up: out of the bay, then out of the building
const goUp = () => (bayBox() ? lookCloser(null) : backToSite());

/* ---------- the view ---------- */
// The bay in the middle with some of what is round it
function fitBay(b) {
  const w = $('#canvasWrap'), W = w.clientWidth, H = w.clientHeight;
  ui.px = Math.max(2, Math.min(mostPx(), 40, fitPx(Math.min(Math.max(200, W - 44) / (b.w * 1.3 + 2), Math.max(200, H - 44) / (b.h * 1.3 + 2)))));
  sizeCanvas();
  lookTo((b.x + b.w / 2) * ui.px, (b.y + b.h / 2) * ui.px);
}
// Fades what is outside the bay. A thing out there whose exclusion zone or room to work reaches in stays clear, zone and all
function drawVeil() {
  const b = !ui.preview && bayBox();
  if (!b) return;
  const px = ui.px, { cols, rows } = state.grid, clear = new Set();
  for (const it of state.instances) {
    if (!it.placed) continue;
    const body = cellsOf(it), reach = [...cellsOf(it, 'danger'), ...cellsOf(it, 'room')], all = body.concat(reach);
    if (all.some(([x, y]) => inFocus(b, x, y))) for (const [x, y] of all) if (!inFocus(b, x, y) && x >= 0 && y >= 0 && x < cols && y < rows) clear.add(y * cols + x);
  }
  g.save();
  g.beginPath();
  g.rect(0, 0, cols * px, rows * px);
  const P = bayTurned() ? areaOutline(bayTurned()) : bayCorners(b), trace = () => { P.forEach(([x, y], i) => (i ? g.lineTo(x * px, y * px) : g.moveTo(x * px, y * px))); g.closePath(); };
  trace();
  for (const k of clear) g.rect((k % cols) * px, Math.floor(k / cols) * px, px, px);
  g.fillStyle = VEIL;
  g.fill('evenodd');
  g.strokeStyle = '#2e5eaa'; g.lineWidth = 2;
  g.beginPath(); trace(); g.stroke();
  g.restore();
}

/* ---------- the trail's last step, and what it says ---------- */
// on the new screen the site has a trail too, once there is somewhere to go
const siteTrail = () => ns.on && !site.at && (baysHere().length > 0 || trafficNow().areas.some(goesIn));
const trailKey = () => JSON.stringify([siteTrail(), ui.focus, baysHere().map(b => [b.ref.id, b.box.name]), fullTraffic(siteState().traffic).areas.filter(goesIn).map(a => [a.id, placeName(a)])]);
let trailWas = '';
// an area drawn, named or taken away changes what the trail offers
function trailAgain() { const k = trailKey(); if (k !== trailWas) { trailWas = k; renderPlaceBar(); } }
function renderBayBar() {
  if (ui.focus && !bayBox()) { ui.focus = null; }
  const b = bayBox(), all = baysHere(), sel = $('#bayGo'), show = !!b || siteTrail() || (!!site.at && all.length > 0), places = site.at ? [] : trafficNow().areas.filter(goesIn), whole = site.at ? 'All of ' + placeName(areaOnSite(site.at.area)) : 'The whole site';
  $('#canvasWrap').classList.toggle('inbay', !!b);
  $('#bayStep').classList.toggle('hidden', !show);
  $('#placeBar').classList.toggle('three', show && !!site.at);
  sel.replaceChildren(new Option(b ? whole : places.length ? 'Go to a building or area' : 'Choose a bay or area', '', false, !b), ...places.map(a => new Option(placeName(a), 'place:' + a.id)), ...all.map(({ ref, box }) => new Option(box.name, ref.kind + ':' + ref.id, false, !!b && ref.kind === ui.focus.kind && ref.id === ui.focus.id)));
  sel.classList.toggle('empty', !b);
  bayStatus();
}
// "2 to look at here, 1 elsewhere": the button above counts the whole floor, and from the site what is inside buildings
function bayStatus() {
  if (ns.on) trailAgain();
  const el = $('#bayNote'), b = !ui.preview && bayBox();
  if (!b) { el.textContent = ''; return; }
  const on = cells => (cells || []).some(([x, y]) => inArea(b, x, y));
  const list = trafficView() ? workIssues() : checkLayout().filter(i => i.severity === 'error');
  const here = list.filter(i => on(i.cells) || (i.ids || []).some(id => { const it = instById(id); return it && it.placed && on(cellsOf(it)); })).length, off = list.length - here + (trafficView() ? lookInside() : fitsInside()).length;
  el.textContent = here || off ? `${here || 'Nothing'} to look at here${off ? `, ${off} elsewhere` : ''}` : 'Nothing listed to look at here';
}
// finding a spot by itself: keep to the bay if there is room in it
function keepInBay(P) {
  const b = bayBox();
  if (b) for (let k = 0; k < P.cells.length; k++) if (P.cells[k] === 1 && !inArea(b, k % P.cols, Math.floor(k / P.cols))) P.cells[k] = 3;
}
function wireBays() {
  $('#bayGo').onchange = e => {
    const [kind, id] = e.target.value.split(/:(.*)/s);
    if (kind === 'place') { ui.focus = null; if (!openPlace(id)) renderBayBar(); return; }
    if (kind ? !goBay({ kind, id }) : !lookCloser(null)) renderBayBar();
    $('#bayGo').focus();
  };
}
