/* ===================== GOING INTO A PLACE AND BACK OUT =====================
   Each floor keeps a ready-made picture of itself, so the site can show what is inside its places without working
   anything out for them. Going in or out plays one movement over the floor while the real floor changes under it. */
const ZOOM_MS = 520;
const PIC_MAX = 1400;   // the longest side of a floor's picture, in points

/* ---------- pictures of the floors ---------- */
// `full` has the objects and routes as well as the walls and walkways. Kept until that floor is opened again
function floorPicture(f, full) {
  const key = full ? 'pic' : 'bare';
  if (f[key]) return f[key];
  return withFloor(f.s, () => {
    const { cols, rows } = state.grid, px = Math.max(1, Math.min(16, Math.floor(PIC_MAX / Math.max(cols, rows))));
    const c = document.createElement('canvas'), G = c.getContext('2d'), W = c.width = cols * px, H = c.height = rows * px;
    const o = { zones: full, walk: true, keep: true, grid: false, plan: false, W, H, traffic: 'faint', narrow: false, danger: false, items: full ? itemsFor(null, false) : [] };
    const routes = state.traffic;
    rotCache.clear();   // shapes are kept by type, and this is another floor's
    if (!full) state.traffic = undefined;
    try { drawObjects(G, px, o); if (full) drawOpenings(G, px, o); } finally { state.traffic = routes; rotCache.clear(); }
    return (f[key] = c);
  });
}
const forgetPictures = f => { if (f) f.pic = f.bare = null; };
// where a floor's whole picture goes, for its place to lie on the box x,y,w,h
function pictureBox(f, a, box) {
  const m = siteState().grid.cellSize, k = box.w / (a.w * m), g0 = f.s.grid;   // points for each metre
  return [box.x - f.ox * k, box.y - f.oy * k, g0.cols * g0.cellSize * k, g0.rows * g0.cellSize * k];
}
// On the site: the inside of a place, drawn on its area. A roof hides it, unless asked to show through
function drawInside(G, px, a) {
  withTurn(G, px, a, () => drawInsideOnly(G, px, a));
  if (a.kind === 'building') drawSiteDoors(G, px, a);
}
let sheetInside = null;   // while a sheet is drawn: whether it shows what is inside. On the screen View says
function drawInsideOnly(G, px, a) {
  const p = !site.at && placeOf(a.id);
  if (!p) return;
  const roofed = a.kind === 'building', box = { x: a.x * px, y: a.y * px, w: a.w * px, h: a.h * px };
  const full = sheetInside ?? ui.showInside, roof = sheetInside === null ? ui.showRoofs : !full;
  if (roofed ? roof && !full : !full) return;
  const was = G.globalAlpha;
  G.save();
  if (a.cut) G.clip(shapePath(px, a)); else { G.beginPath(); G.rect(box.x, box.y, box.w, box.h); G.clip(); }
  G.globalAlpha = roofed ? 1 : 0.8;
  G.drawImage(floorPicture(p.storeys[0], full), ...pictureBox(p.storeys[0], a, box));
  if (roofed && roof) { G.globalAlpha = 0.35; G.fillStyle = '#475569'; G.fillRect(box.x, box.y, box.w, box.h); }
  G.restore();
  G.globalAlpha = was;
}
// Inside a place: what is just outside it, faint, on the squares round the floor
function drawSurroundings(px) {
  const f = storeyAt(site.at), a = f && areaOnSite(site.at.area);
  if (!a || !site.pic) return;
  const { cols, rows, cells, cellSize } = state.grid, cs0 = siteState().grid.cellSize, k = px / cellSize * cs0;   // points for each site square
  g.save();
  g.beginPath();
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (floorUnder(y * cols + x) === 0) g.rect(x * px, y * px, px, px);
  g.clip();
  g.globalAlpha = 0.45;
  if (a.turn) { const X = (f.ox / cellSize) * px + a.w * k / 2, Y = (f.oy / cellSize) * px + a.h * k / 2; g.translate(X, Y); g.rotate(-a.turn * Math.PI / 180); g.translate(-X, -Y); }
  g.drawImage(site.pic, (f.ox / cellSize) * px - a.x * k, (f.oy / cellSize) * px - a.y * k, siteState().grid.cols * k, siteState().grid.rows * k);
  g.restore();
}
// the site as it looks from outside, for the surroundings
function keepSitePicture() {
  const { cols, rows } = state.grid, px = Math.max(1, Math.min(12, Math.floor(PIC_MAX / Math.max(cols, rows))));
  const c = document.createElement('canvas'), G = c.getContext('2d'), W = c.width = cols * px, H = c.height = rows * px;
  const o = { zones: false, walk: true, keep: true, grid: false, plan: true, W, H, traffic: 'faint', narrow: false, danger: false, items: itemsFor(null, false) };
  o.outside = getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim();
  drawObjects(G, px, o);
  drawOpenings(G, px, o);
  return c;
}

/* ---------- the movement ---------- */
let zooming = null;
const stillPlease = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
function floorShot() {   // what is on screen now, and where
  const c = document.createElement('canvas'), r = cv.getBoundingClientRect();
  c.width = cv.width; c.height = cv.height;
  if (c.width && c.height) {
    const G = c.getContext('2d'), by = c.width / (state.grid.cols * ui.px);
    G.drawImage(cv, 0, 0);
    if (ui.showMarks) { G.scale(by, by); drawMarks(G, ui.px, state.grid.cellSize); }
  }
  return { c, r };
}
// the place's box on screen: on the site, or with the place open
function placeOnScreen(a, f, r) {
  const cs0 = siteState().grid.cellSize;
  if (!site.at) return { x: r.left + a.x * ui.px, y: r.top + a.y * ui.px, w: a.w * ui.px };
  const k = ui.px / state.grid.cellSize;
  return { x: r.left + f.ox * k, y: r.top + f.oy * k, w: a.w * cs0 * k };
}
// `change` opens the other floor. Everything is changed at once; only the picture over it moves
function zoomWhile(a, f, change, boxAt = r => placeOnScreen(a, f, r), goingIn = !site.at) {
  endZoom();
  if (!a || !f || stillPlease() || document.hidden) return change();
  const from = floorShot(), boxFrom = boxAt(from.r);
  if (!change()) return false;
  const to = floorShot(), boxTo = boxAt(to.r), wrap = $('#canvasWrap'), w = wrap.getBoundingClientRect();
  if (!(boxFrom.w > 0 && boxTo.w > 0 && w.width > 0)) return true;
  const c = document.createElement('canvas'), dpr = window.devicePixelRatio || 1, G = c.getContext('2d');
  c.id = 'zoomOver';
  c.setAttribute('aria-hidden', 'true');
  c.width = Math.round(w.width * dpr); c.height = Math.round(w.height * dpr);
  Object.assign(c.style, { left: w.left + 'px', top: w.top + 'px', width: w.width + 'px', height: w.height + 'px' });
  document.body.appendChild(c);
  const back = getComputedStyle(wrap).backgroundColor, K = boxTo.w / boxFrom.w, t0 = performance.now(), run = { c };
  // a turned building comes square as the view goes in: each picture turns about the middle of the place
  const tilt = (a.turn || 0) * Math.PI / 180, high = (a.h || 0) / (a.w || 1);
  const shot = (s, box, now, alpha, by) => {
    const k = now.w / box.w;
    G.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (by) { const X = now.x + now.w / 2 - w.left, Y = now.y + now.w * high / 2 - w.top; G.translate(X, Y); G.rotate(by); G.translate(-X, -Y); }
    G.globalAlpha = alpha;
    G.drawImage(s.c, now.x + (s.r.left - box.x) * k - w.left, now.y + (s.r.top - box.y) * k - w.top, s.r.width * k, s.r.height * k);
  };
  const step = () => {
    if (zooming !== run) return;
    const t = Math.min(1, (performance.now() - t0) / ZOOM_MS), e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(2 - 2 * t, 3) / 2;
    // grows by the same share each moment, which looks steady, and slides so that one point on screen stays still
    const k = Math.pow(K, e), s = Math.abs(K - 1) < 0.01 ? e : (k - 1) / (K - 1);
    const now = { w: boxFrom.w * k, x: boxFrom.x + (boxTo.x - boxFrom.x) * s, y: boxFrom.y + (boxTo.y - boxFrom.y) * s };
    G.setTransform(dpr, 0, 0, dpr, 0, 0);
    G.globalAlpha = 1; G.fillStyle = back; G.fillRect(0, 0, w.width, w.height);
    const lift = Math.max(0, Math.min(1, goingIn ? (e - 0.15) / 0.6 : 1 - (e - 0.25) / 0.6));   // how far the roof is off
    // the rest of the site fades with the end of the movement nearest the place, as it is not there once inside
    shot(goingIn ? from : to, goingIn ? boxFrom : boxTo, now, Math.max(0, Math.min(1, (goingIn ? 1 - e : e) / 0.3)), -tilt * (goingIn ? e : 1 - e));
    shot(goingIn ? to : from, goingIn ? boxTo : boxFrom, now, lift, tilt * (goingIn ? 1 - e : e));
    if (t < 1) requestAnimationFrame(step); else endZoom();
  };
  zooming = run;
  step();
  return true;
}
// from one storey to the next: the old one fades off the new
function fadeWhile(change) {
  endZoom();
  if (stillPlease() || document.hidden) return change();
  const from = floorShot(), was = $('#canvasWrap').getBoundingClientRect();
  if (!change()) return false;
  const c = from.c, box = document.createElement('div'), run = { c: box };
  box.id = 'zoomOver';
  box.setAttribute('aria-hidden', 'true');
  Object.assign(box.style, { left: was.left + 'px', top: was.top + 'px', width: was.width + 'px', height: was.height + 'px' });
  Object.assign(c.style, { left: from.r.left - was.left + 'px', top: from.r.top - was.top + 'px', width: from.r.width + 'px', height: from.r.height + 'px' });
  box.appendChild(c);
  document.body.appendChild(box);
  zooming = run;
  box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-out', fill: 'forwards' }).onfinish = () => { if (zooming === run) endZoom(); };
  return true;
}
function endZoom() {
  if (zooming) zooming.c.remove();
  zooming = null;
}
function wireZoom() {
  for (const [id, key] of [['optRoofs', 'showRoofs'], ['optInside', 'showInside']]) $('#' + id).onchange = e => { ui[key] = e.target.checked; render(); };
  // a double click goes into a building, or looks closer at a bay
  cv.addEventListener('dblclick', e => {
    if (e.defaultPrevented || bayBox() || ui.preview || ui.picking || ui.placing || ui.bgTool || !['arrange', 'traffic'].includes(ui.mode) || (ui.mode === 'traffic' && ui.traffic.tool !== 'select' && !(ui.traffic.tool === 'walkway' && buildingAt([cellAt(e).x + 0.5, cellAt(e).y + 0.5])))) return;
    const p = cellAt(e);
    if (ui.mode === 'arrange' && state.instances.some(i => i.placed && cellsOf(i).some(([x, y]) => x === p.x && y === p.y))) return;
    const bay = bayAt(p.x, p.y), a = !site.at && trafficNow().areas.filter(b => goesIn(b) && inArea(b, p.x, p.y)).sort((b, c) => b.w * b.h - c.w * c.h)[0];
    if (bay && (!a || bay.box.w * bay.box.h < a.w * a.h)) { e.preventDefault(); ui.traffic.drag = null; goBay(bay.ref); }
    else if (a) { e.preventDefault(); ui.traffic.drag = null; openPlace(a.id); }   // prevented: the same click is not one outside the walls as well
  });
  // and one outside the walls, or outside the bay, goes up a step
  $('#canvasWrap').addEventListener('dblclick', e => {
    if (e.defaultPrevented || !(site.at || bayBox()) || ui.preview || ui.picking || ui.placing || ui.bgTool || !['arrange', 'traffic'].includes(ui.mode) || (ui.mode === 'traffic' && ui.traffic.tool !== 'select')) return;
    const p = cellAt(e);
    if (bayBox() ? inFocus(bayBox(), p.x, p.y) : inBounds(p) && state.grid.cells[p.y * state.grid.cols + p.x]) return;
    if (state.instances.some(i => i.placed && cellsOf(i).some(([x, y]) => x === p.x && y === p.y))) return;
    goUp();
  });
}
