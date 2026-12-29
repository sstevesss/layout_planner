/* ---------- canvas ---------- */
const cv = $('#grid'), mainG = cv.getContext('2d');
let g = mainG, PX = 16;// current drawing target and scale (swapped while exporting)
const patCache = new WeakMap();
function patternFor(G, kind) {
  let m = patCache.get(G);
  if (!m) { m = {}; patCache.set(G, m); }
  if (m[kind]) return m[kind];
  const p = document.createElement('canvas'); p.width = p.height = 8;
  const c = p.getContext('2d');
  if (kind === 'danger') {
    // Denser red hatch for danger zones
    c.fillStyle = 'rgba(254,226,226,.6)'; c.fillRect(0, 0, 8, 8); c.strokeStyle = 'rgba(220,38,38,.7)'; c.lineWidth = 1.3;
    c.beginPath();
    for (let d = -8; d <= 8; d += 4) { c.moveTo(d, 8); c.lineTo(d + 8, 0); }
    c.stroke();
    return (m[kind] = G.createPattern(p, 'repeat'));
  }
  if (kind === 'clear') { c.fillStyle = '#fef3c7'; c.fillRect(0, 0, 8, 8); c.strokeStyle = '#f5c542'; }
  else { c.fillStyle = 'rgba(254,202,202,.55)'; c.fillRect(0, 0, 8, 8); c.strokeStyle = 'rgba(220,38,38,.55)'; }
  c.lineWidth = 2;
  c.beginPath(); c.moveTo(-2, 10); c.lineTo(10, -2); c.moveTo(-2, 2); c.lineTo(2, -2); c.moveTo(6, 10); c.lineTo(10, 6); c.stroke();
  return (m[kind] = G.createPattern(p, 'repeat'));
}
let stretching = null, drawCost = 0;   // a picture stretched for now, to be drawn again; and how long the last drawing took
function sizeCanvas() {
  clearTimeout(stretching); stretching = null;
  const t0 = performance.now();
  const { cols, rows } = state.grid, dpr = window.devicePixelRatio || 1;
  cv.width = Math.round(cols * ui.px * dpr); cv.height = Math.round(rows * ui.px * dpr);
  cv.style.width = cols * ui.px + 'px'; cv.style.height = rows * ui.px + 'px';
  mainG.setTransform(dpr, 0, 0, dpr, 0, 0);
  roomRound();
  render();
  drawCost = performance.now() - t0;
}
// Room round the floor, so it can be moved about however far out the view is. Up to 30% of the view always has floor in it.
// When the space for it changes, what was in the middle stays there
let viewRoom = null;
function roomRound() {
  const w = $('#canvasWrap'), W = w.clientWidth, H = w.clientHeight;
  w.classList.toggle('roomy', state.grid.cols * ui.px <= W && state.grid.rows * ui.px <= H);   // no scroll bars when all of it can be seen
  if (viewRoom && viewRoom.W === W && viewRoom.H === H) return;
  const was = viewRoom, pad = parseFloat(getComputedStyle(w).paddingLeft) || 0, at = was && was.W ? [w.scrollLeft + was.W / 2 - was.x - pad, w.scrollTop + was.H / 2 - was.y - pad] : [state.grid.cols * ui.px / 2, state.grid.rows * ui.px / 2];
  viewRoom = { W, H, x: Math.round(W * 0.7), y: Math.round(H * 0.7) };
  cv.style.margin = `${viewRoom.y}px ${viewRoom.x}px`;
  lookTo(...at);
}
// put this point of the floor, in points from its corner, in the middle of the view
function lookTo(x, y) {
  const w = $('#canvasWrap'), v = w.getBoundingClientRect(), r = cv.getBoundingClientRect();
  w.scrollLeft += r.left + x - (v.left + w.clientWidth / 2);
  w.scrollTop += r.top + y - (v.top + w.clientHeight / 2);
}
// whole points for a sharp grid; on a small screen with a big site, quarters, so the room is used
const fitPx = v => (v < 4 ? Math.floor(v * 4) / 4 : Math.floor(v));
function fitZoom() {
  const seen = looking();
  if (seen) return inLayout(seen, fitZoom);
  if (bayBox()) return fitBay(bayBox());
  const w = $('#canvasWrap');
  const aw = Math.max(200, w.clientWidth - 44), ah = Math.max(200, w.clientHeight - 44);
  ui.px = Math.max(2, Math.min(40, fitPx(Math.min(aw / state.grid.cols, ah / state.grid.rows))));
  sizeCanvas();
  lookTo(state.grid.cols * ui.px / 2, state.grid.rows * ui.px / 2);
}
// how far in: a drawing much larger than this is more than some browsers can hold
function mostPx() {
  const { cols, rows } = state.grid, dpr = window.devicePixelRatio || 1;
  return Math.max(4, Math.floor(Math.min(48, 16000 / dpr / Math.max(cols, rows), Math.sqrt(64e6 / (cols * rows)) / dpr)));
}
// Zoom, keeping the spot at x, y on screen where it is (the middle of the view if none is given)
// quick: where drawing is slow, stretch the picture at once and draw it sharp when the zooming rests
function zoomAt(px, x, y, quick = false) {
  const seen = looking();
  if (seen) return inLayout(seen, () => zoomAt(px, x, y, quick));
  const w = $('#canvasWrap'), v = w.getBoundingClientRect(), r = cv.getBoundingClientRect();
  if (x === undefined) { x = v.left + w.clientWidth / 2; y = v.top + w.clientHeight / 2; }
  px = Math.max(2, Math.min(mostPx(), px));
  if (px === ui.px) return;
  const at = [(x - r.left) / ui.px, (y - r.top) / ui.px];
  ui.px = px;
  if (quick && drawCost > 14) {
    cv.style.width = state.grid.cols * px + 'px'; cv.style.height = state.grid.rows * px + 'px';
    clearTimeout(stretching); stretching = setTimeout(sizeCanvas, 140);
  } else sizeCanvas();
  const n = cv.getBoundingClientRect();
  w.scrollLeft += n.left + at[0] * px - x;
  w.scrollTop += n.top + at[1] * px - y;
}
function zoom(f) { const to = Math.round(ui.px * f); zoomAt(to === ui.px || !to ? ui.px + (f > 1 ? 1 : -1) : to); }
function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function shade(h, amt) { const [r, gg, b] = hexToRgb(h), f = v => Math.max(0, Math.min(255, v + amt)); return `rgb(${f(r)},${f(gg)},${f(b)})`; }
// black or white, whichever stands out more on this colour (one of them always reaches 4.5 to 1)
function textOn(h) {
  const [r, gg, b] = hexToRgb(h).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), l = .2126 * r + .7152 * gg + .0722 * b;
  return (l + .05) / .05 >= 1.05 / (l + .05) ? '#000000' : '#ffffff';
}
// Objects to draw for a position map (null = live layout). Always all of them: what doesn't fit is what people most need to see
function itemsFor(map, interactive) {
  const out = [], moving = new Set(!interactive ? [] : ui.resize ? [ui.resize.id] : ui.drag && ui.drag.moved ? dragged(ui.drag).map(i => i.id) : []);
  for (const it of instList(map)) {
    const t = typeById(it.typeId); if (!t) continue;
    const rots = getRots(t);
    let p = it;
    if (map) { p = map[it.id]; if (!p) continue; }
    else if (!it.placed) continue;
    if (moving.has(it.id)) continue;
    out.push({ it, t, ro: rots[Math.min(p.r, rots.length - 1)], x: p.x, y: p.y });
  }
  return out;
}
function drawShape(t, ro, x, y, o = {}) {
  const px = PX;
  const marked = t.libraryKey === 'goodsin' || t.libraryKey === 'goodsout';   // marked on the floor, not a thing standing there
  g.globalAlpha = o.alpha ?? (marked ? 0.5 : 1);
  g.fillStyle = t.color;
  for (const [dx, dy] of ro.cells) g.fillRect((x + dx) * px, (y + dy) * px, px, px);
  g.globalAlpha = 1;
  g.strokeStyle = o.stroke || shade(t.color, -60);
  g.lineWidth = o.lw || 1.5;
  g.lineCap = 'butt';
  if (o.dash || marked) g.setLineDash(o.dash || [Math.max(4, px * 0.6), Math.max(3, px * 0.35)]);
  g.beginPath();
  for (const [dx, dy] of ro.cells) {
    const X0 = (x + dx) * px, Y0 = (y + dy) * px;
    if (!ro.set.has(dx + ',' + (dy - 1))) { g.moveTo(X0, Y0); g.lineTo(X0 + px, Y0); }
    if (!ro.set.has(dx + ',' + (dy + 1))) { g.moveTo(X0, Y0 + px); g.lineTo(X0 + px, Y0 + px); }
    if (!ro.set.has((dx - 1) + ',' + dy)) { g.moveTo(X0, Y0); g.lineTo(X0, Y0 + px); }
    if (!ro.set.has((dx + 1) + ',' + dy)) { g.moveTo(X0 + px, Y0); g.lineTo(X0 + px, Y0 + px); }
  }
  g.stroke();
  g.setLineDash([]);
  if (t.libraryKey === 'stairs') {   // treads across the way you walk
    const long = ro.h >= ro.w, n = Math.max(2, Math.round((long ? ro.h : ro.w) * px / 7));
    g.lineWidth = 1; g.beginPath();
    for (let k = 1; k < n; k++) {
      if (long) { const Y = (y + ro.h * k / n) * px; g.moveTo(x * px, Y); g.lineTo((x + ro.w) * px, Y); }
      else { const X = (x + ro.w * k / n) * px; g.moveTo(X, y * px); g.lineTo(X, (y + ro.h) * px); }
    }
    g.stroke();
  }
  if (ro.wallEdges.length) {
    g.strokeStyle = '#111827'; g.lineWidth = Math.max(3, px * 0.3);
    g.beginPath();
    for (const [a, b, c, d] of ro.wallEdges) { g.moveTo((x + a) * px, (y + b) * px); g.lineTo((x + c) * px, (y + d) * px); }
    g.stroke();
  }
  if (o.label !== false) {
    const fs = Math.max(9, Math.min(13, px * 0.75));
    g.font = `600 ${fs}px Segoe UI, Arial, sans-serif`;
    const wpx = ro.w * px - 4, hpx = ro.h * px;
    // a numbered name keeps its number however little room there is
    const base = o.name || t.name, num = o.num || '';
    let label = base + num;
    const vertical = g.measureText(label).width > wpx && hpx > wpx * 1.5;
    const room = vertical ? hpx - 4 : wpx;
    label = base;
    while (label.length > 1 && g.measureText(label + num).width > room) label = label.slice(0, -1);
    if (label.length < base.length && label.length > 2) label = label.slice(0, -1) + '…';
    label += num;
    if (num && g.measureText(label).width > room) label = num.trim();
    if (fs <= (vertical ? wpx : hpx) + 2 && label.length) {
      g.fillStyle = textOn(t.color); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.save(); g.translate((x + ro.w / 2) * px, (y + ro.h / 2) * px);
      if (vertical) g.rotate(-Math.PI / 2);
      g.fillText(label, 0, 1); g.restore();
    }
  }
}
function drawZone(ro, x, y, color) {
  const px = PX, { cols, rows } = state.grid;
  for (const [dx, dy] of ro.access) {
    const ax = x + dx, ay = y + dy;
    if (ax < 0 || ay < 0 || ax >= cols || ay >= rows) continue;
    g.fillStyle = color; g.globalAlpha = 0.22;
    g.fillRect(ax * px + 1, ay * px + 1, px - 2, px - 2);
    g.globalAlpha = 1;
  }
  if (ro.stand) {
    const [sx, sy] = ro.stand[0];
    g.beginPath(); g.arc((x + sx + 0.5) * px, (y + sy + 0.5) * px, Math.max(2, px * 0.22), 0, Math.PI * 2);
    g.fillStyle = color; g.fill();
  }
}
// Danger zone: dense red hatch with a dashed red outline (cells off the canvas are skipped)
function drawDanger(ro, x, y) {
  const px = PX, { cols, rows } = state.grid, zone = core.clipReach(ro, x, y, wallStops()), edges = zone === ro.danger ? ro.dangerEdges : edgesOf(zone);
  g.fillStyle = patternFor(g, 'danger');
  for (const [dx, dy] of zone) {
    const ax = x + dx, ay = y + dy;
    if (ax < 0 || ay < 0 || ax >= cols || ay >= rows) continue;
    g.fillRect(ax * px, ay * px, px, px);
  }
  g.strokeStyle = '#dc2626'; g.lineWidth = Math.max(1.2, px / 10); g.setLineDash([Math.max(3, px / 3), Math.max(2, px / 5)]);
  g.beginPath();
  for (const [a, b, c, d] of edges) { g.moveTo((x + a) * px, (y + b) * px); g.lineTo((x + c) * px, (y + d) * px); }
  g.stroke(); g.setLineDash([]);
}
// Space to keep clear: a light fill and a thin dashed blue-grey line. The floor is white in both looks.
const ROOM_LINE = '#4d6d8f', ROOM_FILL = 'rgba(95,128,166,.13)';
function drawRoom(ro, x, y) {
  if (!ro.room.length) return;
  const px = PX, { cols, rows } = state.grid;
  g.fillStyle = ROOM_FILL;
  for (const [dx, dy] of ro.room) {
    const ax = x + dx, ay = y + dy;
    if (ax >= 0 && ay >= 0 && ax < cols && ay < rows) g.fillRect(ax * px, ay * px, px, px);
  }
  g.beginPath();
  for (const [a, b, c, d] of ro.roomEdges) { g.moveTo((x + a) * px, (y + b) * px); g.lineTo((x + c) * px, (y + d) * px); }
  // a pale line under the dashes keeps it visible where it runs over a wall
  g.lineWidth = Math.max(2.5, px / 7); g.strokeStyle = 'rgba(255,255,255,.75)'; g.stroke();
  g.lineWidth = Math.max(1.2, px / 14); g.strokeStyle = ROOM_LINE; g.setLineDash([Math.max(4, px / 3), Math.max(3, px / 4)]); g.stroke();
  g.setLineDash([]);
}
// Largest clear rectangle (dashed blue) and, when zones exist, the largest in each zone (zone colour)
function drawClearArea(sp) {
  const px = PX, cs = state.grid.cellSize;
  const box = (r, color, lw, label) => {
    if (!r || !r.area) return;
    g.strokeStyle = color; g.lineWidth = lw; g.setLineDash([7, 4]);
    g.strokeRect(r.x * px + lw / 2, r.y * px + lw / 2, r.w * px - lw, r.h * px - lw);
    g.setLineDash([]);
    if (!label) return;
    g.font = '600 12px Segoe UI, Arial'; g.textAlign = 'left'; g.textBaseline = 'middle';
    const tw = g.measureText(label).width, cx = (r.x + r.w / 2) * px, cy = (r.y + r.h / 2) * px;
    g.fillStyle = color; g.globalAlpha = 0.9; g.fillRect(cx - tw / 2 - 5, cy - 10, tw + 10, 20); g.globalAlpha = 1;
    g.fillStyle = '#fff'; g.fillText(label, cx - tw / 2, cy + 1);
  };
  if (sp.zones && sp.zones.length > 1) sp.zones.forEach((r, z) => { if (z && state.zones[z - 1] && r.area) box(r, state.zones[z - 1].color, 2, ''); });
  const L = sp.largest;
  box(L, '#2e5eaa', 3, `Clear ${fmtM(L.w * cs)} × ${fmtM(L.h * cs)} m (${fmtM(L.area * cs * cs)} m²)`);
}
function drawAreaZones(pass) {
  const { cols, rows, zones } = state.grid, px = PX;
  if (!state.zones.length) return;
  if (pass === 'fill') {
    g.globalAlpha = 0.16;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const z = zones[y * cols + x];
      if (z && state.zones[z - 1]) { g.fillStyle = state.zones[z - 1].color; g.fillRect(x * px, y * px, px, px); }
    }
    g.globalAlpha = 1;
    return;
  }
  // borders + labels
  const box = state.zones.map(() => ({ n: 0, x0: 1e9, y0: 1e9, x1: -1, y1: -1 }));
  g.lineWidth = 2; g.lineCap = 'square';
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const z = zones[y * cols + x];
    if (!z || !state.zones[z - 1]) continue;
    const b = box[z - 1]; b.n++; b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y);
    g.strokeStyle = state.zones[z - 1].color;
    g.beginPath();
    if (y === 0 || zones[(y - 1) * cols + x] !== z) { g.moveTo(x * px + 1, y * px + 1); g.lineTo((x + 1) * px - 1, y * px + 1); }
    if (y === rows - 1 || zones[(y + 1) * cols + x] !== z) { g.moveTo(x * px + 1, (y + 1) * px - 1); g.lineTo((x + 1) * px - 1, (y + 1) * px - 1); }
    if (x === 0 || zones[y * cols + x - 1] !== z) { g.moveTo(x * px + 1, y * px + 1); g.lineTo(x * px + 1, (y + 1) * px - 1); }
    if (x === cols - 1 || zones[y * cols + x + 1] !== z) { g.moveTo((x + 1) * px - 1, y * px + 1); g.lineTo((x + 1) * px - 1, (y + 1) * px - 1); }
    g.stroke();
  }
}
// Zone names go on top of objects, in the first free run of zone cells so they stay readable
function drawZoneLabels(items) {
  if (!state.zones.length) return;
  const { cols, rows, zones } = state.grid, px = PX, occ = new Uint8Array(cols * rows);
  for (const it of items) for (const [dx, dy] of it.ro.cells) { const x = it.x + dx, y = it.y + dy; if (x >= 0 && y >= 0 && x < cols && y < rows) occ[y * cols + x] = 1; }
  g.font = `600 ${Math.max(10, Math.min(12, px * 0.7))}px Segoe UI, Arial, sans-serif`;
  g.textAlign = 'left'; g.textBaseline = 'top';
  state.zones.forEach((z, i) => {
    const label = z.name.toUpperCase(), need = Math.max(1, Math.ceil((g.measureText(label).width + 6) / px));
    let spot = null, first = null;
    for (let y = 0; y < rows && !spot; y++) for (let x = 0; x < cols; x++) {
      if (zones[y * cols + x] !== i + 1) continue;
      if (!first) first = [x, y];
      let ok = x + need <= cols;
      for (let k = 0; ok && k < need; k++) { const c = y * cols + x + k; if (zones[c] !== i + 1 || occ[c]) ok = false; }
      if (ok) { spot = [x, y]; break; }
    }
    spot = spot || first;
    if (!spot) return;
    g.fillStyle = shade(z.color, -70); g.globalAlpha = 0.9;
    g.fillText(label, spot[0] * px + 3, spot[1] * px + Math.max(1, (px - 12) / 2));
    g.globalAlpha = 1;
  });
}
function markBase() { ui.baseVer++; }
const baseCanvas = document.createElement('canvas');
let baseKey = '';
// Everything that doesn't move while dragging: cells, site plan, zones, grid lines
function drawBase(o) {
  const { cols, rows, cells, cellSize } = state.grid, px = PX, W = cols * px, H = rows * px;
  const clr = patternFor(g, 'clear');
  let anyWalk = false;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    let v = cells[y * cols + x];
    if ((v === 4 && o.walk === false) || (v === 3 && o.keep === false)) v = 1;   // switched off under View: plain floor
    if (v === 4) anyWalk = true;
    g.fillStyle = v === 0 ? o.outside || '#e9ebef' : v === 1 ? '#ffffff' : v === 2 ? '#4b5563' : v === 4 ? '#bbf7d0' : clr;
    g.fillRect(x * px, y * px, px, px);
  }
  if (anyWalk) {
    // Thin darker green edge where a walkway meets anything else
    g.strokeStyle = '#16a34a'; g.lineWidth = Math.max(1, px / 10); g.beginPath();
    const W = k => k < 0 || k >= cols * rows ? false : cells[k] === 4;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const k = y * cols + x;
      if (cells[k] !== 4) continue;
      const X0 = x * px, Y0 = y * px, h = g.lineWidth / 2;
      if (y === 0 || !W(k - cols)) { g.moveTo(X0, Y0 + h); g.lineTo(X0 + px, Y0 + h); }
      if (y === rows - 1 || !W(k + cols)) { g.moveTo(X0, Y0 + px - h); g.lineTo(X0 + px, Y0 + px - h); }
      if (x === 0 || !W(k - 1)) { g.moveTo(X0 + h, Y0); g.lineTo(X0 + h, Y0 + px); }
      if (x === cols - 1 || !W(k + 1)) { g.moveTo(X0 + px - h, Y0); g.lineTo(X0 + px - h, Y0 + px); }
    }
    g.stroke();
  }
  const bg = state.bg;
  if (o.plan && bg && bg.show !== false && ui.bgImg && ui.bgImg.complete && ui.bgImg.naturalWidth) {
    g.globalAlpha = bg.opacity;
    const k = bg.mpp / cellSize * px;
    g.drawImage(ui.bgImg, bg.x * px, bg.y * px, bg.w * k, bg.h * k);
    g.globalAlpha = 1;
  }
  if (o.zones) drawAreaZones('fill');
  const major = Math.max(1, Math.round(1 / cellSize)), fine = px >= 5;   // too small for every line: metre lines only
  if (o.grid && (fine || px * major >= 20)) {
    g.lineWidth = 1;
    for (let pass = 0; pass < 2; pass++) {
      g.strokeStyle = pass ? 'rgba(107,114,128,.35)' : 'rgba(107,114,128,.14)';
      g.beginPath();
      for (let x = 0; x <= cols; x += (fine ? ui.gridEvery || 1 : major)) if ((x % major === 0) === !!pass) { g.moveTo(x * px + 0.5, 0); g.lineTo(x * px + 0.5, H); }
      for (let y = 0; y <= rows; y += (fine ? ui.gridEvery || 1 : major)) if ((y % major === 0) === !!pass) { g.moveTo(0, y * px + 0.5); g.lineTo(W, y * px + 0.5); }
      g.stroke();
    }
  }
  if (o.zones) drawAreaZones('edge');
}
// Draw a full scene into context G at px pixels per cell. Used for the screen and for exports.
function drawObjects(G, px, o) {
  const sg = g, sp = PX;
  g = G; PX = px;
  try {
    if (o.base) g.drawImage(o.base, 0, 0, o.W, o.H); else drawBase(o);
    // in the ordinary layout, routes lie faintly on the floor, under the objects
    if (o.traffic === 'faint') drawTraffic(g, px, { faint: true, small: px < 4, routes: ui.showRoutes, signs: ui.showSigns });
    else if (!o.traffic) solidAreas().forEach(a => { drawArea(g, px, a); drawInside(g, px, a); drawAreaName(g, px, a, px < 4); });   // part of the site on every picture
    const ev = o.ev;
    const cols = state.grid.cols;
    if (o.narrow !== false) for (const list of [ev && ev.narrow, ev && ev.walkNarrow]) {
      if (!list || !list.length) continue;
      g.fillStyle = patternFor(g, 'narrow');
      for (const c of list) { const x = c % cols; g.fillRect(x * px, (c - x) / cols * px, px, px); }
    }
    const items = o.items;
    // on screen for what is selected, or everything with the View switch; on the sheet always
    for (const it of items) if (o.room || !o.interactive || it.it.id === ui.selected || selection.has(it.it.id)) drawRoom(it.ro, it.x, it.y);
    for (const it of items) if (it.ro.danger.length && (o.danger !== false || it.it.id === ui.selected || selection.has(it.it.id))) drawDanger(it.ro, it.x, it.y);
    if (o.danger !== false) drawReach();
    if (o.traffic && (o.interactive || o.danger !== false) && (!o.interactive || ui.showSigns)) drawAreasAcross(o.traffic === 'faint');
    if (o.access) for (const it of items) drawZone(it.ro, it.x, it.y, it.t.color);
    for (const it of items) {
      const words = drawnName(it.it, o.interactive);
      const sel = o.interactive && it.it.id === ui.selected, hov = o.interactive && it.it.id === ui.hoverId && ui.mode === 'arrange' && !ui.preview;
      if (sel && !o.access) drawZone(it.ro, it.x, it.y, it.t.color);
      drawShape(it.t, it.ro, it.x, it.y, { ...words, stroke: sel ? '#111827' : hov ? '#374151' : null, lw: sel ? 3 : hov ? 2.2 : 1.5 });
      if (it.t.libraryKey === 'servicebay') drawWayIn(it, px);
      if (it.it.pinned && o.interactive) drawPin((it.x + it.ro.cells[0][0]) * px, (it.y + it.ro.cells[0][1]) * px, Math.max(11, Math.min(18, px)));
    }
    if (o.zones) drawZoneLabels(items);
    const follow = o.interactive && followedJob();
    if (follow) drawFollow(follow, ev);
    else if (o.paths && ev && ev.paths) drawPaths(ev.paths, ev);
    if (o.clear && ev && ev.space) drawClearArea(ev.space);
    if (o.traffic === 'full') drawTraffic(g, px, o.interactive ? { small: px < 4, routes: ui.showRoutes, signs: ui.showSigns } : {});
    if (o.interactive) drawOverlays();
  } finally { g = sg; PX = sp; }
}
// an arrow in at the end of a bay that is driven into
function drawWayIn(it, px) {
  const { ro } = it, front = (ro.room || []).filter(([x, y]) => x < 0 || y < 0 || x >= ro.w || y >= ro.h);
  if (!front.length || px < 3) return;
  const mx = front.reduce((s, c) => s + c[0] + 0.5, 0) / front.length - ro.w / 2, my = front.reduce((s, c) => s + c[1] + 0.5, 0) / front.length - ro.h / 2;
  const flat = ro.w > ro.h, sgn = (flat ? mx : my) < 0 ? -1 : 1, long = (flat ? ro.w : ro.h) / 2, len = Math.min(long * 0.5, 2 / state.grid.cellSize);
  const at = d => flat ? [(it.x + ro.w / 2 + sgn * d) * px, (it.y + ro.h / 2) * px] : [(it.x + ro.w / 2) * px, (it.y + ro.h / 2 + sgn * d) * px];
  const [ax, ay] = at(long - 0.3), [bx, by] = at(long - 0.3 - len), ang = Math.atan2(by - ay, bx - ax), head = Math.max(5, len * px * 0.45);
  g.save();
  g.strokeStyle = '#111827'; g.lineWidth = Math.max(1.5, px * 0.18); g.lineCap = 'round';
  g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by);
  for (const s of [-0.6, 0.6]) { g.moveTo(bx, by); g.lineTo(bx - head * Math.cos(ang + s), by - head * Math.sin(ang + s)); }
  g.stroke();
  g.restore();
}
function drawOpenings(G, px, o) {
  const live = Object.fromEntries(
    (o.items || []).map(item => [item.it.id, { x: item.x, y: item.y, r: Math.max(0, getRots(item.t).indexOf(item.ro)) }]),
  );
  G.save();
  for (const it of state.instances) {
    const p = live ? live[it.id] : it;
    if (!p || (!live && !it.placed)) continue;
    const t = typeOf(it),
      ro = getRots(t)[p.r] || getRots(t)[0];
    if (t.placement === 'wall') {
      G.fillStyle = t.passage ? '#dbeafe' : '#bae6fd';
      G.strokeStyle = t.passage ? '#0369a1' : '#475569';
      G.lineWidth = Math.max(1, px * 0.08);
      for (const [dx, dy] of ro.cells) {
        G.fillRect((p.x + dx) * px, (p.y + dy) * px, px, px);
        G.strokeRect((p.x + dx) * px + 1, (p.y + dy) * px + 1, px - 2, px - 2);
      }
      // a window gets a line of glass along it
      if (t.libraryKey === 'window') {
        G.beginPath();
        if (ro.w >= ro.h) { G.moveTo(p.x * px, (p.y + ro.h / 2) * px); G.lineTo((p.x + ro.w) * px, (p.y + ro.h / 2) * px); }
        else { G.moveTo((p.x + ro.w / 2) * px, p.y * px); G.lineTo((p.x + ro.w / 2) * px, (p.y + ro.h) * px); }
        G.stroke();
      }
    }
  }
  G.restore();
}
function drawScene(G, px, o = {}) {
  drawObjects(G, px, o);
  drawOpenings(G, px, o);
  const map = o.items ? Object.fromEntries(o.items.map(x => [x.it.id, { x: x.x, y: x.y, r: Math.max(0, getRots(x.t).indexOf(x.ro)) }])) : null;
  drawConflicts(G, px, map);
}

const PIN = new Path2D('M17 6H31L29 19L36 27H12L19 19Z'), PIN_NEEDLE = new Path2D('M22.5 27H25.5L24 43Z');
function drawPin(x, y, size) {
  g.save();
  g.translate(x + 1, y + 1);
  g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1;
  g.beginPath(); g.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2); g.fill(); g.stroke();
  g.translate(size * 0.14, size * 0.12); g.scale(size * 0.72 / 48, size * 0.72 / 48);
  g.fillStyle = '#dd7f1e'; g.fill(PIN); g.fillStyle = '#8a6f3f'; g.fill(PIN_NEEDLE);
  g.restore();
}
function drawOverlays() {
  const px = PX, cs = state.grid.cellSize;
  drawPulled();
  drawBand();
  const gh = ui.drag && ui.drag.moved ? ui.drag : ui.placing && ui.placing.hasPos ? ui.placing : null;
  if (gh && gh === ui.drag) {
    // where each will land, then the things themselves, right under the pointer
    const its = dragged(gh), was = its[0], stroke = gh.ok ? '#15803d' : '#dc2626';
    const list = its.map(i => { const t = typeOf(i); return { i, t, ro: getRots(t)[i === was ? gh.r : i.r], x: i.x - was.x, y: i.y - was.y }; });
    for (const { i, t, ro, x, y } of list) {
      drawRoom(ro, gh.x + x, gh.y + y);
      if (ro.danger.length) drawDanger(ro, gh.x + x, gh.y + y);
      drawZone(ro, gh.x + x, gh.y + y, gh.ok ? '#16a34a' : '#dc2626');
      drawShape(t, ro, gh.x + x, gh.y + y, { label: false, alpha: 0.2, stroke, lw: 2, dash: [5, 3] });
    }
    for (const { i, t, ro, x, y } of list) drawShape(t, ro, gh.atX + x, gh.atY + y, { ...drawnName(i, true), alpha: 0.85, lw: 2 });
  } else if (gh) {
    const it = instById(gh.id), t = typeById(it.typeId), ro = getRots(t)[gh.r];
    drawRoom(ro, gh.x, gh.y);
    if (ro.danger.length) drawDanger(ro, gh.x, gh.y);
    drawZone(ro, gh.x, gh.y, gh.ok ? '#16a34a' : '#dc2626');
    drawShape(t, ro, gh.x, gh.y, { ...drawnName(it, true), alpha: 0.65, stroke: gh.ok ? '#15803d' : '#dc2626', lw: 2.5, dash: [5, 3] });
  }
  if (ui.rect) {
    const { a, b } = ui.rect, x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y);
    g.fillStyle = 'rgba(46,94,170,.15)'; g.strokeStyle = '#2e5eaa'; g.lineWidth = 2;
    g.fillRect(x0 * px, y0 * px, (x1 - x0 + 1) * px, (y1 - y0 + 1) * px);
    g.strokeRect(x0 * px + 1, y0 * px + 1, (x1 - x0 + 1) * px - 2, (y1 - y0 + 1) * px - 2);
    tagLabel(`${fmtM((x1 - x0 + 1) * cs)} × ${fmtM((y1 - y0 + 1) * cs)} m`, x0 * px, y0 * px);
  }
  if (ui.bgTool === 'cal' && ui.calPts.length) {
    const a = ui.calPts[0], b = ui.calPts[1] || ui.calMouse;
    g.strokeStyle = '#dc2626'; g.fillStyle = '#dc2626'; g.lineWidth = 2; g.setLineDash([6, 4]);
    if (b) { g.beginPath(); g.moveTo(a.x * px, a.y * px); g.lineTo(b.x * px, b.y * px); g.stroke(); }
    g.setLineDash([]);
    for (const p of [a, b]) if (p) { g.beginPath(); g.arc(p.x * px, p.y * px, 5, 0, Math.PI * 2); g.fill(); }
    if (b) tagLabel(`${fmtM(Math.hypot(b.x - a.x, b.y - a.y) * cs)} m on current scale`, b.x * px + 8, b.y * px);
  }
}
function sizeLabel(text, x, y, strong) {
  g.font = '600 12px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
  const w = g.measureText(text).width + 14;
  x = Math.max(2, Math.min(state.grid.cols * ui.px - w - 2, x)); y = Math.max(2, Math.min(state.grid.rows * ui.px - 21, y));
  g.fillStyle = strong ? '#2e5eaa' : '#fff'; g.strokeStyle = strong ? '#2e5eaa' : '#cfd4dd'; g.lineWidth = 1;
  g.beginPath(); g.roundRect(x, y, w, 19, 6); g.fill(); g.stroke();
  g.fillStyle = strong ? '#fff' : '#3d424c'; g.fillText(text, x + 7, y + 10);
}
function tagLabel(lbl, x, y) {
  g.font = '600 12px Segoe UI, Arial'; g.textAlign = 'left'; g.textBaseline = 'bottom';
  const tw = g.measureText(lbl).width;
  g.fillStyle = '#2e5eaa'; g.fillRect(x, y - 18, tw + 8, 17);
  g.fillStyle = '#fff'; g.fillText(lbl, x + 4, y - 3);
}
function renderFloor() {
  if (!state) return;
  const { cols, rows } = state.grid, px = ui.px, W = cols * px, H = rows * px, dpr = window.devicePixelRatio || 1;
  // what is being painted is always shown, or it would look as if nothing happened
  const paint = ui.mode === 'paint', zones = ui.showZones || (paint && ui.paintLayer === 'zone'), walk = ui.showWalk || paint, keep = ui.showKeep || paint;
  showHidden();
  const key = [ui.baseVer, ui.preview && ui.preview.id, px, cols, rows, dpr, ui.showGrid, zones, walk, keep, ui.showPlan, site.at && site.at.storey, lookNow()].join('|');
  if (key !== baseKey) {
    baseCanvas.width = Math.round(W * dpr); baseCanvas.height = Math.round(H * dpr);
    const bgc = baseCanvas.getContext('2d');
    bgc.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sg = g, sp = PX; g = bgc; PX = px;
    try { drawBase({ zones, walk, keep, grid: ui.showGrid, plan: ui.showPlan, outside: getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim() }); if (site.at) drawSurroundings(px); } finally { g = sg; PX = sp; }
    baseKey = key;
  }
  mainG.clearRect(0, 0, W, H);
  drawScene(mainG, px, { base: baseCanvas, W, H, items: itemsFor(ui.preview ? ui.preview.map : null, true), ev: ui.lastEval,
    paths: ui.showPaths, access: ui.showAccess, room: ui.showRoom, danger: ui.showDanger, narrow: ui.showNarrow, zones, clear: ui.showClear, interactive: true,
    traffic: ui.mode === 'traffic' ? 'full' : 'faint' });
}
function renderGuides() {
  if (!state) return;
  const it = instById(ui.selected);
  // while dragging, frames and sizes would stay behind at the old place and cover what is moving
  if (it && it.placed && !ui.preview && !pulling()) {
    const ro = getRots(typeOf(it))[it.r],
      cs = state.grid.cellSize;
    g.save();
    g.font = '12px Arial';
    g.textAlign = 'left';
    g.textBaseline = 'bottom';
    const x = it.x * ui.px;
    const clear = handleItem() ? 9 : 0;   // of the handles
    sizeLabel(floorSize(typeOf(it), it, ro), x, it.y * ui.px - 25 - clear, true);
    if (typeOf(it).access.length || (ro.room || []).length) {
      const a = ro.cells.concat(ro.access, ro.room || []),
        xs = a.map(c => c[0]),
        ys = a.map(c => c[1]);
      sizeLabel(`${fmtM((Math.max(...xs) - Math.min(...xs) + 1) * cs)} × ${fmtM((Math.max(...ys) - Math.min(...ys) + 1) * cs)} m with ${(ro.room || []).length ? 'the space it needs' : (typeOf(it).clearancePurpose ? purposeWord(typeOf(it)) : 'access')}`, x, (it.y + ro.h) * ui.px + 6 + clear);
    }
    g.restore();
  }
  if (ui.drag && ui.drag.moved && state.settings.snap !== false) {
    g.save();
    g.strokeStyle = '#0891b2';
    g.setLineDash([4, 4]);
    g.lineWidth = 1;
    const d = ui.drag,
      ro = getRots(typeOf(instById(d.id)))[d.r];
    for (const other of state.instances) {
      if (!other.placed || selection.has(other.id)) continue;
      const r = getRots(typeOf(other))[other.r];
      for (const xx of [d.x, d.x + ro.w])
        if ([other.x, other.x + r.w].includes(xx)) {
          g.beginPath();
          g.moveTo(xx * ui.px, Math.min(d.y, other.y) * ui.px - 12);
          g.lineTo(xx * ui.px, Math.max(d.y + ro.h, other.y + r.h) * ui.px + 12);
          g.stroke();
        }
      for (const yy of [d.y, d.y + ro.h])
        if ([other.y, other.y + r.h].includes(yy)) {
          g.beginPath();
          g.moveTo(Math.min(d.x, other.x) * ui.px - 12, yy * ui.px);
          g.lineTo(Math.max(d.x + ro.w, other.x + r.w) * ui.px + 12, yy * ui.px);
          g.stroke();
        }
    }
    g.restore();
  }
}
// The whole floor: base, objects and paths, then what is selected
function render() {
  if (!state) return;
  if (stretching) return sizeCanvas();
  const seen = looking();
  if (seen) return inLayout(seen, render);
  // a saved layout's floor may be another size from the one just shown
  if (cv.style.width !== state.grid.cols * ui.px + 'px' || cv.style.height !== state.grid.rows * ui.px + 'px') return sizeCanvas();
  renderFloor();
  drawVeil();
  renderGuides();
  g.save();
  g.setLineDash([]);
  for (const it of state.instances) {
    if (!it.placed || ui.preview || !selection.has(it.id) || pulling()) continue;
    const ro = getRots(typeOf(it))[it.r];
    g.strokeStyle = '#2e5eaa';
    g.lineWidth = 3;
    g.strokeRect(it.x * ui.px - 2, it.y * ui.px - 2, ro.w * ui.px + 4, ro.h * ui.px + 4);
  }
  g.restore();
  drawHandles();
  drawFlash();
  drawPointed();
  drawWas();
  drawMeasure();
  drawTrafficMarks();
  drawAreaBox();
}

// Paths: solid on walkways, dashed (job colour) off walkways when the walkway rule is on, red dashed through danger zones
function drawPaths(paths, ev) {
  const px = PX, dashOff = ev && ev.hasWalk && ev.level > 0;
  for (const p of paths) {
    const off = (p.slot - (p.nVis - 1) / 2) * Math.min(3, px / 5);
    const lw = Math.min(6, 1.5 + Math.log2(1 + Math.max(0, p.freq)) * 0.8) * Math.max(0.7, Math.min(1.3, px / 16));
    g.strokeStyle = p.color; g.fillStyle = p.color; g.lineWidth = lw; g.globalAlpha = 0.8; g.lineJoin = 'round'; g.lineCap = 'round';
    for (const leg of p.legs) {
      const pts = leg.map(([x, y, f]) => [x * px + off, y * px + off, f === 2 ? 2 : f === 1 && dashOff ? 1 : 0]);
      // Keep corners and every point where the segment style changes
      const simp = pts.filter((q, i) => i === 0 || i === pts.length - 1 || pts[i + 1][2] !== q[2] ||
        Math.abs((pts[i - 1][0] - q[0]) * (pts[i + 1][1] - q[1]) - (pts[i - 1][1] - q[1]) * (pts[i + 1][0] - q[0])) > 1e-6);
      // Group consecutive segments by style (a segment takes the style of its end point)
      let i = 1;
      while (i < simp.length) {
        const st = simp[i][2];
        g.beginPath(); g.moveTo(simp[i - 1][0], simp[i - 1][1]);
        while (i < simp.length && simp[i][2] === st) { g.lineTo(simp[i][0], simp[i][1]); i++; }
        if (st === 2) { g.strokeStyle = '#dc2626'; g.setLineDash([Math.max(5, lw * 1.6), Math.max(4, lw * 1.5)]); g.lineCap = 'butt'; }
        else if (st === 1) { g.strokeStyle = p.color; g.setLineDash([Math.max(7, lw * 2.4), Math.max(5, lw * 1.8)]); g.lineCap = 'butt'; }
        else { g.strokeStyle = p.color; g.setLineDash([]); g.lineCap = 'round'; }
        g.stroke();
      }
      g.setLineDash([]); g.strokeStyle = p.color; g.lineCap = 'round';
      if (simp.length > 1) {
        const [x1, y1] = simp[simp.length - 1], [x0, y0] = simp[simp.length - 2], ang = Math.atan2(y1 - y0, x1 - x0), s = 4 + lw;
        g.beginPath(); g.moveTo(x1, y1);
        g.lineTo(x1 - s * Math.cos(ang - 0.5), y1 - s * Math.sin(ang - 0.5));
        g.lineTo(x1 - s * Math.cos(ang + 0.5), y1 - s * Math.sin(ang + 0.5));
        g.closePath(); g.fill();
      } else {
        g.beginPath(); g.arc(simp[0][0], simp[0][1], lw, 0, Math.PI * 2); g.fill();
      }
    }
    g.globalAlpha = 1;
  }
}
function drawConflicts(G, px, map) {
  const bad = new Set(checkLayout(map || null).flatMap(i => i.ids));
  if (!bad.size) return;
  G.save();
  G.lineJoin = 'round';
  for (const id of bad) {
    const it = instById(id),
      p = map ? map[id] : it;
    if (!it || !p || (!map && !it.placed)) continue;
    const ro = getRots(typeOf(it))[p.r] || getRots(typeOf(it))[0],
      set = ro.set;
    G.fillStyle = 'rgba(245,158,11,.22)';
    for (const [dx, dy] of ro.cells) G.fillRect((p.x + dx) * px, (p.y + dy) * px, px, px);
    G.strokeStyle = '#d97706';
    G.lineWidth = Math.max(2, px * 0.14);
    G.setLineDash([]);
    G.beginPath();
    for (const [dx, dy] of ro.cells) {
      const x = (p.x + dx) * px,
        y = (p.y + dy) * px;
      if (!set.has(dx + ',' + (dy - 1))) {
        G.moveTo(x, y);
        G.lineTo(x + px, y);
      }
      if (!set.has(dx + ',' + (dy + 1))) {
        G.moveTo(x, y + px);
        G.lineTo(x + px, y + px);
      }
      if (!set.has(dx - 1 + ',' + dy)) {
        G.moveTo(x, y);
        G.lineTo(x, y + px);
      }
      if (!set.has(dx + 1 + ',' + dy)) {
        G.moveTo(x + px, y);
        G.lineTo(x + px, y + px);
      }
    }
    G.stroke();
    const x = (p.x + ro.w) * px - 10,
      y = p.y * px + 10;
    G.fillStyle = '#f59e0b';
    G.strokeStyle = '#92400e';
    G.lineWidth = 1.5;
    G.beginPath();
    G.moveTo(x, y - 8);
    G.lineTo(x + 8, y + 7);
    G.lineTo(x - 8, y + 7);
    G.closePath();
    G.fill();
    G.stroke();
    G.fillStyle = '#78350f';
    G.font = 'bold 11px Arial';
    G.textAlign = 'center';
    G.textBaseline = 'middle';
    G.fillText('!', x, y + 2);
  }
  G.restore();
}
