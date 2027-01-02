/* ---------- canvas ---------- */
const cv = $('#grid'), mainG = cv.getContext('2d');
let g = mainG, PX = 16;// current drawing target and scale (swapped while exporting)
const patCache = new WeakMap();
function patternFor(G, kind) {
  let m = patCache.get(G);
  if (!m) { m = {}; patCache.set(G, m); }
  if (m[kind]) return m[kind];
  const p = document.createElement('canvas'); p.width = p.height = 8;
  const c = p.getContext('2d'), soft = G === mainG || G === baseCanvas.getContext('2d');   // paler on the screen, where it is under everything. Printed it is as it always was
  if (kind === 'danger') {
    // Denser red hatch for danger zones
    c.fillStyle = soft ? 'rgba(254,226,226,.4)' : 'rgba(254,226,226,.6)'; c.fillRect(0, 0, 8, 8); c.strokeStyle = soft ? 'rgba(220,38,38,.35)' : 'rgba(220,38,38,.7)'; c.lineWidth = 1.3;
    c.beginPath();
    for (let d = -8; d <= 8; d += 4) { c.moveTo(d, 8); c.lineTo(d + 8, 0); }
    c.stroke();
    return (m[kind] = G.createPattern(p, 'repeat'));
  }
  if (kind === 'clear') { c.fillStyle = '#fef3c7'; c.fillRect(0, 0, 8, 8); c.strokeStyle = '#f5c542'; }
  else { c.fillStyle = soft ? 'rgba(254,202,202,.35)' : 'rgba(254,202,202,.55)'; c.fillRect(0, 0, 8, 8); c.strokeStyle = soft ? 'rgba(220,38,38,.3)' : 'rgba(220,38,38,.55)'; }
  c.lineWidth = 2;
  c.beginPath(); c.moveTo(-2, 10); c.lineTo(10, -2); c.moveTo(-2, 2); c.lineTo(2, -2); c.moveTo(6, 10); c.lineTo(10, 6); c.stroke();
  return (m[kind] = G.createPattern(p, 'repeat'));
}
/* Lettering, lines and marks follow the zoom (points for each metre), not the size of a square: a plan on 0.1 m squares looks
   like the same plan on 0.5 m squares. They were made for half-metre squares, so finer squares are drawn as if they were those.
   Squares of half a metre or more are drawn as they always were. */
const MARK_SQUARE = 0.5;
const markPx = (px, cs = state.grid.cellSize) => (cs < MARK_SQUARE ? px * MARK_SQUARE / cs : px);
const markN = (cs = state.grid.cellSize) => Math.max(1, Math.round(MARK_SQUARE / cs));   // squares along one mark: tiles and dashes
/* The lines drawn on the screen follow the zoom: far out only the wide ones are left, and the finer ones come back going in. Snapping
   and the squares themselves never change. Each size lands on the lines of the one before, so nothing seems to shift.
   Gives [light lines, strong lines] in squares. `every`: no finer than this many marks. `near`: how close two lines may come, in points */
const GRID_NEAR = 16, GRID_METRES = [0.5, 1, 5, 10, 50, 100, 500, 1000];
function gridSteps(px, every = 1, near = GRID_NEAR, cs = state.grid.cellSize) {
  const whole = v => v > 0 && Math.abs(v - Math.round(v)) < 1e-6, first = every > 1 ? every * markN(cs) : 1, wide = first * cs;
  const sizes = whole((wide <= 1 ? 1 : 10) / wide) ? GRID_METRES.map(m => m / cs).filter(whole).map(Math.round) : [2, 10, 20, 100, 200, 1000, 2000].map(n => n * first);
  const steps = [first];
  for (const n of sizes) if (n > steps[steps.length - 1] && n % steps[steps.length - 1] === 0) steps.push(n);
  let i = steps.findIndex(n => n * px >= near);
  if (i < 0) i = steps.length - 1;
  return [steps[i], steps.slice(i + 1).find(n => n * cs >= 1 - 1e-6) || steps[i]];
}
// joins the runs of each row into as few boxes [x0, y0, x1, y1] as it easily can. Give it the rows from the top down
function boxJoiner() {
  const out = [];
  let above = new Map();
  return { out, row(y, runs) {
    const now = new Map();
    for (const [a, b] of runs) {
      const key = a + ',' + b, was = above.get(key), box = was && was[3] === y ? was : [a, y, b, y];
      if (box !== was) out.push(box);
      box[3] = y + 1; now.set(key, box);
    }
    above = now;
  } };
}
// squares [x, y] as boxes, cut on every n-th line so that no box is longer than one mark (0: as large as they come)
const boxCache = new WeakMap();
function boxesOf(list, n = 0) {
  const had = boxCache.get(list);
  if (had && had.n === n && had.size === list.length) return had.out;
  const tiles = new Map(), out = [];
  for (const [x, y] of list) {
    const key = n ? Math.floor(x / n) + ',' + Math.floor(y / n) : '';
    let rows = tiles.get(key); if (!rows) tiles.set(key, rows = new Map());
    let row = rows.get(y); if (!row) rows.set(y, row = new Set());
    row.add(x);
  }
  for (const rows of tiles.values()) {
    const join = boxJoiner();
    for (const y of [...rows.keys()].sort((a, b) => a - b)) {
      const runs = [];
      for (const x of [...rows.get(y)].sort((a, b) => a - b)) { const l = runs[runs.length - 1]; if (l && l[1] === x) l[1]++; else runs.push([x, x + 1]); }
      join.row(y, runs);
    }
    out.push(...join.out);
  }
  boxCache.set(list, { n, size: list.length, out });
  return out;
}
// one path for all of them: no hair lines between squares that are not whole points wide
function fillBoxes(G, boxes, px, x = 0, y = 0, inset = 0) {
  if (!boxes.length) return;
  G.beginPath();
  for (const [a, b, c, d] of boxes) G.rect((x + a) * px + inset, (y + b) * px + inset, (c - a) * px - inset * 2, (d - b) * px - inset * 2);
  G.fill();
}
// the edges of single squares joined into lines one mark long, so that dashes fall the same whatever the squares
const lineCache = new WeakMap();
function markLines(edges, n = markN()) {
  if (n === 1) return edges;
  const had = lineCache.get(edges);
  if (had && had.n === n) return had.out;
  const lines = new Map(), out = [];
  for (const [a, b, c, d] of edges) {
    const flat = b === d, along = flat ? a : b, key = (flat ? 'h' : 'v') + (flat ? b : a) + ',' + Math.floor(along / n);
    if (!lines.has(key)) lines.set(key, { flat, at: flat ? b : a, l: [] });
    lines.get(key).l.push(along);
  }
  for (const { flat, at, l } of lines.values()) {
    l.sort((p, q) => p - q);
    for (let i = 0, j; i < l.length; i = j) {
      for (j = i + 1; j < l.length && l[j] <= l[j - 1] + 1;) j++;
      out.push(flat ? [l[i], at, l[j - 1] + 1, at] : [at, l[i], at, l[j - 1] + 1]);
    }
  }
  lineCache.set(edges, { n, out });
  return out;
}
const linesTo = (G, lines, px, x, y) => { for (const [a, b, c, d] of lines) { G.moveTo((x + a) * px, (y + b) * px); G.lineTo((x + c) * px, (y + d) * px); } };
const outlineOf = ro => ro.outline || (ro.outline = edgesOf(ro.cells));
let stretching = null, drawCost = 0;   // a picture stretched for now, to be drawn again; and how long the last drawing took
// a ruler along the bottom: a round length at the size the floor is drawn, with a mark at each grid square
function drawRuler() {
  const el = $('#ruler'), cs = state.grid.cellSize, one = ui.px / cs;
  const m = [500, 200, 100, 50, 20, 10, 5, 2, 1, 0.5, 0.2, 0.1].find(v => v * one <= (innerWidth < 600 ? 44 : 96) && Math.abs(v / cs - Math.round(v / cs)) < 1e-6) || cs;
  const each = ui.px >= 4 ? ui.px : m * one / (Math.round(m / cs) % 5 ? 2 : 5), bar = el.lastElementChild;
  el.firstElementChild.textContent = m + ' m';
  bar.style.width = m * one + 1 + 'px'; bar.style.backgroundSize = each + 'px 100%';
  el.title = `Ruler: this long on the drawing is ${m} m. One grid square is ${cs} m${ui.showGrid ? `, and the lines shown are ${+(gridSteps(ui.px, ui.gridEvery)[0] * cs).toFixed(2)} m apart` : ''}`;
  el.setAttribute('aria-label', el.title);
  rulerRoom();
}
// it gives way when the buttons beside it need the room
function rulerRoom() {
  const el = $('#ruler'), tight = b => b.offsetWidth && b.scrollWidth > b.clientWidth + 1;
  el.classList.remove('hidden');
  fitBars();
  el.classList.toggle('hidden', [el.parentElement, $('#toolbar'), $('#selTools'), $('#pickBar'), $('#previewBanner')].some(tight));
}
function sizeCanvas() {
  clearTimeout(stretching); stretching = null;
  const t0 = performance.now();
  const { cols, rows } = state.grid, dpr = window.devicePixelRatio || 1;
  cv.width = Math.round(cols * ui.px * dpr); cv.height = Math.round(rows * ui.px * dpr);
  cv.style.width = cols * ui.px + 'px'; cv.style.height = rows * ui.px + 'px';
  mainG.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawRuler();
  roomRound();
  render();
  drawCost = performance.now() - t0;
}
// Room round the floor, so it can be moved about however far out the view is. Up to 30% of the view always has floor in it.
// When the window changes size, what was in the middle stays there. When something opens or shuts beside it, the floor stays still
let viewRoom = null;
function roomRound() {
  const w = $('#canvasWrap'), W = w.clientWidth, H = w.clientHeight, v = w.getBoundingClientRect(), was = viewRoom;
  w.classList.toggle('roomy', state.grid.cols * ui.px <= W && state.grid.rows * ui.px <= H);   // no scroll bars when all of it can be seen
  if (was && was.W === W && was.H === H) { was.left = v.left; was.top = v.top; return; }
  const pad = (parseFloat(getComputedStyle(w).paddingLeft) || 0) + w.clientLeft, sx = w.scrollLeft, sy = w.scrollTop;
  viewRoom = { W, H, x: Math.round(W * 0.7), y: Math.round(H * 0.7), left: v.left, top: v.top };
  cv.style.margin = `${viewRoom.y}px ${viewRoom.x}px`;
  if (was && was.W && (Math.abs(was.left - v.left) > 1 || Math.abs(was.W - W) < 24 && Math.abs(was.H - H) < 24)) {   // a bar a little taller than the last one: the floor stays where it was
    const r = cv.getBoundingClientRect();
    w.scrollLeft += r.left - (was.left + pad + was.x - sx);
    w.scrollTop += r.top - (was.top + pad + was.y - sy);
  } else if (was && was.W) lookTo(sx + was.W / 2 - was.x - pad, sy + was.H / 2 - was.y - pad);
  else lookTo(state.grid.cols * ui.px / 2, state.grid.rows * ui.px / 2);
}
// brings a spot on the floor, in points from its corner, into view. The floor stays still when it can be seen already
function showSpot(x, y) {
  const v = $('#canvasWrap').getBoundingClientRect(), r = cv.getBoundingClientRect(), X = r.left + x, Y = r.top + y;
  if (X < v.left + 40 || Y < v.top + 40 || X > v.right - 40 || Y > v.bottom - 40) lookTo(x, y);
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
  drawRuler();
  if (quick && drawCost > 14) {
    cv.style.width = state.grid.cols * px + 'px'; cv.style.height = state.grid.rows * px + 'px';
    clearTimeout(stretching); stretching = setTimeout(sizeCanvas, 140);
  } else sizeCanvas();
  const n = cv.getBoundingClientRect();
  w.scrollLeft += n.left + at[0] * px - x;
  w.scrollTop += n.top + at[1] * px - y;
  if (stretching) drawInk();   // the ink is never stretched: it stays as wide as it was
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
  const out = [], moving = new Set(!interactive ? [] : ui.resize ? [ui.resize.id] : ui.turning ? ui.turning.ids : ui.drag && ui.drag.moved ? dragged(ui.drag).map(i => i.id) : []);
  for (const it of instList(map)) {
    const t = typeById(it.typeId); if (!t) continue;
    let p = it;
    if (map) { p = map[it.id]; if (!p) continue; }
    else if (!it.placed) continue;
    if (moving.has(it.id)) continue;
    out.push({ it, t, ro: shapeOf(it, p, t), x: p.x, y: p.y, m: p.m, off: offSquares(it, t, p) });
  }
  return out;
}
// at its true size: x, y is the corner of its squares, plus how far it stands off them
function drawShape(t, ro, x, y, o = {}) {
  if (ro.tilt) return atTilt(t, ro, x, y, b => drawShape(t, b, x, y, o));
  const px = PX, mp = markPx(px), sh = trueShape(t, ro), [x0, y0, x1, y1] = sh.box, w = x1 - x0, h = y1 - y0;
  const marked = t.libraryKey === 'goodsin' || t.libraryKey === 'goodsout';   // marked on the floor, not a thing standing there
  g.globalAlpha = o.alpha ?? (marked ? 0.5 : 1);
  g.fillStyle = t.color;
  fillBoxes(g, sh.boxes, px, x, y);
  g.globalAlpha = 1;
  g.strokeStyle = o.stroke || shade(t.color, -60);
  g.lineWidth = o.lw || 1.5;
  g.lineCap = 'butt';
  if (o.dash || marked) g.setLineDash(o.dash || [Math.max(4, mp * 0.6), Math.max(3, mp * 0.35)]);
  g.beginPath();
  linesTo(g, hug(sh, ro, markLines(outlineOf(ro))), px, x, y);
  g.stroke();
  g.setLineDash([]);
  if (t.libraryKey === 'stairs') {   // treads across the way you walk
    const long = h >= w, n = Math.max(2, Math.round((long ? h : w) * px / 7));
    g.lineWidth = 1; g.beginPath();
    for (let k = 1; k < n; k++) {
      if (long) { const Y = (y + y0 + h * k / n) * px; g.moveTo((x + x0) * px, Y); g.lineTo((x + x1) * px, Y); }
      else { const X = (x + x0 + w * k / n) * px; g.moveTo(X, (y + y0) * px); g.lineTo(X, (y + y1) * px); }
    }
    g.stroke();
  }
  if (ro.wallEdges.length) {
    g.strokeStyle = '#111827'; g.lineWidth = Math.max(3, mp * 0.3);
    g.beginPath();
    linesTo(g, hug(sh, ro, markLines(ro.wallEdges)), px, x, y);
    g.stroke();
  }
  if (o.label !== false) {
    let fs = Math.max(9, Math.min(13, mp * 0.75)), two = null, vertical = false;
    const font = () => g.font = `600 ${fs}px Segoe UI, Arial, sans-serif`;
    font();
    const wpx = w * px - 4, hpx = h * px;
    // a numbered name keeps its number however little room there is
    const base = o.name || t.name, num = o.num || '';
    let label = base + num;
    const breaks = [...label.matchAll(/ /g)].map(m => [label.slice(0, m.index), label.slice(m.index + 1)]), wide = p => Math.max(...p.map(s => g.measureText(s).width));
    if (!NAME_FIT.on) vertical = wide([label]) > wpx && hpx > wpx * 1.5;
    else {
      // The largest letters that go in, down to 7 points: along it, up it when it is taller than wide, then the same on two lines.
      // Only when none of that does is it cut short, in small letters so that more of it can be read
      const full = fs, ways = h > w ? [false, true] : [false];
      const fits = () => {
        for (const up of ways) if (wide([label]) <= (up ? hpx - 4 : wpx) && fs <= (up ? wpx : hpx) + 2) { vertical = up; return true; }
        const best = breaks.sort((p, q) => wide(p) - wide(q))[0];
        if (best) for (const up of ways) if (wide(best) <= (up ? hpx - 4 : wpx) && fs * 2.2 <= (up ? wpx + 2 : hpx - 2)) { vertical = up; two = best; return true; }
        return false;
      };
      while (!fits() && fs - 1 >= 7) { fs--; font(); }
      if (!two && wide([label]) > (vertical ? hpx - 4 : wpx)) { vertical = hpx - 4 > wpx; fs = Math.min(full, 8); font(); }
    }
    const room = vertical ? hpx - 4 : wpx;
    label = base;
    while (!two && label.length > 1 && g.measureText(label + num).width > room) label = label.slice(0, -1);
    if (!two && label.length < base.length && label.length > 2) label = label.slice(0, -1) + '…';
    label += num;
    if (!two && num && g.measureText(label).width > room) label = num.trim();
    if (fs <= (vertical ? wpx : hpx) + 2 && label.length) {
      g.fillStyle = textOn(t.color); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.save(); g.translate((x + (x0 + x1) / 2) * px, (y + (y0 + y1) / 2) * px);
      if (vertical) g.rotate(-Math.PI / 2);
      if (two) two.forEach((s, i) => g.fillText(s, 0, 1 + (i - 0.5) * fs * 1.1)); else g.fillText(label, 0, 1);
      g.restore();
    }
  }
}
const NAME_FIT = { on: true };   // off only where a check compares with v8.1, which cut every long name short
let tilting = false;   // while something at an angle is drawn (atTilt in 02e-angles.js)
// the ones that are on the drawing, for a thing at x, y
function onFloor(list, x, y) {
  if (tilting) return list;   // turned, its squares are not where these say. The edge of the drawing cuts it off
  const { cols, rows } = state.grid, on = ([a, b]) => x + a >= 0 && y + b >= 0 && x + a < cols && y + b < rows;
  return list.every(on) ? list : list.filter(on);
}
// What lies round a thing. x, y is the corner of its squares; `off` how far it stands off them. The squares are cut off by walls
// and the edge of the drawing as ever, then drawn up to the body (hug, in 02c-true-size.js)
function drawZone(t, ro, x, y, color, off = NOT_OFF) {
  if (ro.tilt) return atTilt(t, ro, x + off[0], y + off[1], b => { if (b.explicit) drawZone(t, b, x, y, color, off); });
  const px = PX, sh = trueShape(t, ro);
  g.fillStyle = color; g.globalAlpha = 0.22;
  fillBoxes(g, hug(sh, ro, boxesOf(onFloor(ro.access, x, y), markN())), px, x + off[0], y + off[1], 1);
  g.globalAlpha = 1;
  if (ro.stand) {
    const [sx, sy] = ro.stand[0], [[a, b, c, d]] = hug(sh, ro, [[sx, sy, sx + 1, sy + 1]]);
    g.beginPath(); g.arc((x + off[0] + (a + c) / 2) * px, (y + off[1] + (b + d) / 2) * px, Math.max(2, markPx(px) * 0.22), 0, Math.PI * 2);
    g.fillStyle = color; g.fill();
  }
}
// Danger zone: dense red hatch with a dashed red outline (cells off the canvas are skipped)
function drawDanger(t, ro, x, y, off = NOT_OFF, stops = wallStops()) {
  if (ro.tilt) {
    const zone = core.clipReach(ro, x, y, stops);
    return tiltedOn(zone === ro.danger ? null : zone.concat(ro.cells), x, y, () => atTilt(t, ro, x + off[0], y + off[1], b => drawDanger(t, b, x, y, off, () => false)));
  }
  const px = PX, sh = trueShape(t, ro), mp = markPx(px), zone = core.clipReach(ro, x, y, stops), edges = zone === ro.danger ? ro.dangerEdges : edgesOf(zone);
  g.fillStyle = patternFor(g, 'danger');
  fillBoxes(g, hug(sh, ro, boxesOf(onFloor(zone, x, y))), px, x + off[0], y + off[1]);
  g.strokeStyle = '#dc2626'; g.lineWidth = Math.max(1.2, mp / 10); g.setLineDash([Math.max(3, mp / 3), Math.max(2, mp / 5)]);
  g.beginPath();
  linesTo(g, hug(sh, ro, markLines(edges)), px, x + off[0], y + off[1]);
  g.stroke(); g.setLineDash([]);
}
// Space to keep clear: a light fill and a thin dashed blue-grey line. The floor is white in both looks.
const ROOM_LINE = '#4d6d8f', ROOM_FILL = 'rgba(95,128,166,.13)';
function drawRoom(t, ro, x, y, off = NOT_OFF) {
  if (!ro.room.length) return;
  if (ro.tilt) return atTilt(t, ro, x + off[0], y + off[1], b => drawRoom(t, b, x, y, off));
  const px = PX, sh = trueShape(t, ro), mp = markPx(px);
  g.fillStyle = ROOM_FILL;
  fillBoxes(g, hugRoom(sh, ro, boxesOf(onFloor(ro.room, x, y))), px, x + off[0], y + off[1]);
  g.beginPath();
  linesTo(g, hugRoom(sh, ro, markLines(ro.roomEdges)), px, x + off[0], y + off[1]);
  // a pale line under the dashes keeps it visible where it runs over a wall
  g.lineWidth = Math.max(2.5, mp / 7); g.strokeStyle = 'rgba(255,255,255,.75)'; g.stroke();
  g.lineWidth = Math.max(1.2, mp / 14); g.strokeStyle = ROOM_LINE; g.setLineDash([Math.max(4, mp / 3), Math.max(3, mp / 4)]); g.stroke();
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
// the whole floor as boxes, by what `at` says each square is
function floorBoxes(at) {
  const { cols, rows } = state.grid, by = new Map();
  for (let y = 0; y < rows; y++) {
    const runs = new Map();
    for (let x = 0; x < cols;) { const v = at(x, y), from = x; while (x < cols && at(x, y) === v) x++; if (!runs.has(v)) runs.set(v, []); runs.get(v).push([from, x]); }
    for (const [v, l] of runs) { if (!by.has(v)) by.set(v, boxJoiner()); by.get(v).row(y, l); }
  }
  return new Map([...by].map(([v, j]) => [v, j.out]));
}
function drawAreaZones(pass) {
  const { cols, rows, zones } = state.grid, px = PX;
  if (!state.zones.length) return;
  const boxed = state.zones.map(z => z.box && areaOutline(z.box).map(p => p.map(v => v * px))), trace = P => { g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  if (pass === 'fill') {
    g.globalAlpha = 0.16;
    for (const [z, boxes] of floorBoxes((x, y) => zones[y * cols + x])) if (z && state.zones[z - 1] && !boxed[z - 1]) { g.fillStyle = state.zones[z - 1].color; fillBoxes(g, boxes, px); }
    boxed.forEach((P, i) => { if (P) { g.fillStyle = state.zones[i].color; trace(P); g.fill(); } });
    g.globalAlpha = 1;
    return;
  }
  // borders, one point inside the area. Whole runs, so that they stay unbroken however small the squares
  g.lineWidth = 2; g.lineCap = 'square';
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows || boxed[zones[y * cols + x] - 1] ? 0 : zones[y * cols + x]), paths = new Map();
  const run = (z, a, b, c, d) => { if (!paths.has(z)) paths.set(z, []); paths.get(z).push([a, b, c, d]); };
  for (const way of [-1, 1]) {
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols;) {
      const z = at(x, y), from = x++;
      if (!z || at(from, y + way) === z) continue;
      while (x < cols && at(x, y) === z && at(x, y + way) !== z) x++;
      const Y = (y + (way > 0 ? 1 : 0)) * px - way;
      run(z, from * px + 1, Y, x * px - 1, Y);
    }
    for (let x = 0; x < cols; x++) for (let y = 0; y < rows;) {
      const z = at(x, y), from = y++;
      if (!z || at(x + way, from) === z) continue;
      while (y < rows && at(x, y) === z && at(x + way, y) !== z) y++;
      const X = (x + (way > 0 ? 1 : 0)) * px - way;
      run(z, X, from * px + 1, X, y * px - 1);
    }
  }
  for (const [z, lines] of paths) if (state.zones[z - 1]) { g.strokeStyle = state.zones[z - 1].color; g.beginPath(); linesTo(g, lines, 1, 0, 0); g.stroke(); }
  boxed.forEach((P, i) => { if (P) { g.strokeStyle = state.zones[i].color; trace(P); g.stroke(); } });
}
// Zone names go on top of objects, in the first free run of zone cells so they stay readable
function drawZoneLabels(items) {
  const names = [];
  if (g === mainG) ui.bayNames = names;   // where each can be clicked
  if (!state.zones.length) return;
  const { cols, rows, zones } = state.grid, px = PX, mp = markPx(px), n = markN(), occ = new Uint8Array(cols * rows);
  for (const it of items) for (const [dx, dy] of it.ro.cells) { const x = it.x + dx, y = it.y + dy; if (x >= 0 && y >= 0 && x < cols && y < rows) occ[y * cols + x] = 1; }
  g.font = `600 ${Math.max(10, Math.min(12, mp * 0.7))}px Segoe UI, Arial, sans-serif`;
  g.textAlign = 'left'; g.textBaseline = 'top';
  state.zones.forEach((z, i) => {
    const label = z.name.toUpperCase(), need = Math.max(1, Math.ceil((g.measureText(label).width + 6) / (n * px))) * n;
    let spot = null, first = null;
    for (let y = 0; y < rows && !spot; y += n) for (let x = 0; x < cols; x += n) {
      if (zones[y * cols + x] !== i + 1) continue;
      if (!first) first = [x, y];
      let ok = x + need <= cols && (!z.box || [[x, y], [x + need, y], [x + need, y + n], [x, y + n]].every(p => inBox(z.box, p)));
      for (let k = 0; ok && k < need * n; k++) { const c = (y + k % n) * cols + x + Math.floor(k / n); if (zones[c] !== i + 1 || occ[c]) ok = false; }
      if (ok) { spot = [x, y]; break; }
    }
    spot = spot || first;
    if (!spot) return;
    g.fillStyle = shade(z.color, -70); g.globalAlpha = 0.9;
    // one longer than its bay is written smaller, and then cut short, so that it stays inside
    let run = 0, said = label;
    while (spot[0] + run < cols && zones[spot[1] * cols + spot[0] + run] === i + 1) run++;
    const room = run * px - 6, font = g.font, wide = () => g.measureText(said).width;
    if (wide() > room) g.font = `600 ${Math.max(8, Math.floor(parseFloat(font.split(' ')[1]) * room / wide()))}px Segoe UI, Arial, sans-serif`;
    while (said.length > 2 && wide() > room) said = said.replace(/.…?$/, '') + '…';
    g.fillText(said, spot[0] * px + 3, spot[1] * px + Math.max(1, (mp - 12) / 2));
    g.font = font;
    names.push({ id: z.id, x: spot[0] * px + 3, y: spot[1] * px + Math.max(1, (mp - 12) / 2), w: g.measureText(label).width });
    g.globalAlpha = 1;
  });
}
function markBase() { ui.baseVer++; }
const baseCanvas = document.createElement('canvas');
let baseKey = '';
// Everything that doesn't move while dragging: cells, site plan, zones, grid lines
function drawBase(o) {
  const { cols, rows, cells, cellSize } = state.grid, px = PX, W = cols * px, H = rows * px;
  // switched off under View: plain floor
  const kinds = floorBoxes((x, y) => { const v = floorUnder(y * cols + x); return (v === 4 && o.walk === false) || (v === 3 && o.keep === false) ? 1 : v; });
  g.fillStyle = o.outside || '#e9ebef'; g.fillRect(0, 0, W, H);
  if (kinds.has(1)) { g.fillStyle = '#ffffff'; fillBoxes(g, kinds.get(1), px); }
  drawGround(g, px / cellSize, o.screen && gt.drag?.hid ? grounds().filter(q => q !== gt.drag.q) : grounds());
  for (const [v, boxes] of kinds) if (v > 1) { g.fillStyle = v === 2 ? '#4b5563' : v === 4 ? '#bbf7d0' : patternFor(g, 'clear'); fillBoxes(g, boxes, px); }
  drawWallLines(px);
  if (kinds.has(4)) {
    // Thin darker green edge where a walkway meets anything else
    g.strokeStyle = '#16a34a'; g.lineWidth = Math.max(1, markPx(px) / 10); g.beginPath();
    const W = k => k < 0 || k >= cols * rows ? false : cells[k] === 4 && pathlessFloor(k, 4) === 4;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const k = y * cols + x;
      if (!W(k)) continue;
      const X0 = x * px, Y0 = y * px, h = g.lineWidth / 2;
      if (y === 0 || !W(k - cols)) { g.moveTo(X0, Y0 + h); g.lineTo(X0 + px, Y0 + h); }
      if (y === rows - 1 || !W(k + cols)) { g.moveTo(X0, Y0 + px - h); g.lineTo(X0 + px, Y0 + px - h); }
      if (x === 0 || !W(k - 1)) { g.moveTo(X0 + h, Y0); g.lineTo(X0 + h, Y0 + px); }
      if (x === cols - 1 || !W(k + 1)) { g.moveTo(X0 + px - h, Y0); g.lineTo(X0 + px - h, Y0 + px); }
    }
    g.stroke();
  }
  if (o.walk !== false) drawWalkPaths(px, kinds);
  const bg = state.bg;
  if (o.plan && bg && bg.show !== false && ui.bgImg && ui.bgImg.complete && ui.bgImg.naturalWidth) {
    g.globalAlpha = bg.opacity;
    const k = bg.mpp / cellSize * px;
    g.drawImage(ui.bgImg, bg.x * px, bg.y * px, bg.w * k, bg.h * k);
    g.globalAlpha = 1;
  }
  if (o.zones) drawAreaZones('fill');
  const onScreen = o.screen && gridSteps(px, ui.gridEvery, o.squares ? 5 : GRID_NEAR), major = onScreen ? onScreen[1] : Math.max(1, Math.round(1 / cellSize)), mp = markPx(px);
  // on paper: half-metre lines at the size where they can be told apart, and every square when painting or right in close
  const step = o.squares || mp > 48 ? 1 : markN(), fine = px * step >= 5, every = onScreen ? onScreen[0] : fine ? (ui.gridEvery || 1) * step : major;   // too small for every line: metre lines only
  if (o.grid && (onScreen || fine || px * major >= 20)) {
    g.lineWidth = 1;
    for (let pass = 0; pass < 2; pass++) {
      g.strokeStyle = o.interactive ? (pass ? 'rgba(107,114,128,.17)' : 'rgba(107,114,128,.07)') : pass ? 'rgba(107,114,128,.35)' : 'rgba(107,114,128,.14)';
      g.beginPath();
      for (let x = 0; x <= cols; x += every) if ((x % major === 0) === !!pass) { g.moveTo(x * px + 0.5, 0); g.lineTo(x * px + 0.5, H); }
      for (let y = 0; y <= rows; y += every) if ((y % major === 0) === !!pass) { g.moveTo(0, y * px + 0.5); g.lineTo(W, y * px + 0.5); }
      g.stroke();
    }
  }
  if (o.zones) drawAreaZones('edge');
}
// Draw a full scene into context G at px pixels per cell. Used for the screen and for exports.
function drawObjects(G, px, o) {
  const sg = g, sp = PX, mp = markPx(px);
  g = G; PX = px;
  try {
    if (o.base) g.drawImage(o.base, 0, 0, o.W, o.H); else drawBase(o);
    drawFences(px, o.items);
    // in the ordinary layout, routes lie faintly on the floor, under the objects
    if (o.traffic === 'faint') drawTraffic(g, px, { faint: true, small: mp < 4, routes: ui.showRoutes, signs: ui.showSigns });
    else if (!o.traffic) solidAreas().forEach(a => { drawArea(g, px, a); drawInside(g, px, a); drawAreaName(g, px, a, mp < 4); });   // part of the site on every picture
    const ev = o.ev;
    const cols = state.grid.cols;
    if (o.narrow !== false) for (const [list, exact] of [[ev && ev.narrow, ev && ev.narrowBoxes], [ev && ev.walkNarrow, ev && ev.walkNarrowBoxes]]) {
      if (!list || !list.length) continue;
      g.fillStyle = patternFor(g, 'narrow');
      fillBoxes(g, exact || boxesOf(list.map(c => [c % cols, Math.floor(c / cols)])), px);
    }
    const items = o.items;
    if (o.interactive && ui.showSpaces && o.traffic === 'faint') drawSpaces(items);
    // on screen for what is selected, or everything with the View switch; on the sheet always
    for (const it of items) if (o.room || !o.interactive || it.it.id === ui.selected || selection.has(it.it.id)) drawRoom(it.t, it.ro, it.x, it.y, it.off);
    for (const it of items) if (it.ro.danger.length && (o.danger !== false || it.it.id === ui.selected || selection.has(it.it.id))) drawDanger(it.t, it.ro, it.x, it.y, it.off);
    if (o.danger !== false) drawReach();
    if (o.traffic && (o.interactive || o.danger !== false) && (!o.interactive || ui.showSigns)) drawAreasAcross(o.traffic === 'faint');
    if (o.access) for (const it of items) drawZone(it.t, it.ro, it.x, it.y, it.t.color, it.off);
    for (const it of items) {
      const words = drawnName(it.it, o.interactive);
      const sel = o.interactive && it.it.id === ui.selected, hov = o.interactive && it.it.id === ui.hoverId && ui.mode === 'arrange' && !ui.preview;
      if (sel && !o.access) drawZone(it.t, it.ro, it.x, it.y, it.t.color, it.off);
      const r0 = it.t.placement === 'wall' && wallLines().length && lineOf(it.it, { x: it.x, y: it.y, r: Math.max(0, getRots(it.t).indexOf(it.ro.base || it.ro)), m: it.m });
      if (r0) { if (sel) { g.strokeStyle = '#111827'; g.lineWidth = 3; g.beginPath(); lineStrip(r0.l, r0.s - r0.half, r0.s + r0.half, r0.l.t + 0.16, state.grid.cellSize).forEach(([x, y], i) => (i ? g.lineTo(x * px, y * px) : g.moveTo(x * px, y * px))); g.closePath(); g.stroke(); } }   // drawOpenings has the rest
      else drawShape(it.t, it.ro, it.x + it.off[0], it.y + it.off[1], { ...words, stroke: sel ? '#111827' : hov ? '#374151' : null, lw: sel ? 3 : hov ? 2.2 : 1.5 });
      if (it.t.libraryKey === 'servicebay') drawWayIn(it, px);
      if (it.it.pinned && o.interactive) drawPin(...pinSpot(it).map(v => v * px), Math.max(11, Math.min(18, mp)));
    }
    if (o.zones) drawZoneLabels(items);
    const follow = o.interactive && followedJob();
    if (follow) drawFollow(follow, ev);
    else if (o.paths && ev && ev.paths && (o.interactive || !ev.isDraft)) drawPaths(ev.paths, ev);
    if (o.clear && ev && ev.space) drawClearArea(ev.space);
    if (o.traffic === 'full') drawTraffic(g, px, o.interactive ? { small: mp < 4, routes: ui.showRoutes, signs: ui.showSigns } : { items });
    if (o.interactive) drawOverlays();
  } finally { g = sg; PX = sp; }
}
// the pin goes in the corner of the first square of the body
function pinSpot({ t, ro, x, y, off }) {
  if (ro.tilt) { const [a, b] = ro.polys.body[0][0]; return [x + a, y + b]; }
  const [a, b] = ro.cells[0], [[p, q]] = hug(trueShape(t, ro), ro, [[a, b, a + 1, b + 1]]);
  return [x + off[0] + p, y + off[1] + q];
}
// an arrow in at the end of a bay that is driven into
function drawWayIn(it, px) {
  if (it.ro.tilt) return atTilt(it.t, it.ro, it.x + it.off[0], it.y + it.off[1], ro => drawWayIn({ ...it, ro }, px));
  const { ro } = it, [x0, y0, x1, y1] = bodyRound(it), front = (ro.room || []).filter(([x, y]) => x < 0 || y < 0 || x >= ro.w || y >= ro.h);
  const mp = markPx(px), gap = 0.3 * mp / px;
  if (!front.length || mp < 3) return;
  const mx = front.reduce((s, c) => s + c[0] + 0.5, 0) / front.length - ro.w / 2, my = front.reduce((s, c) => s + c[1] + 0.5, 0) / front.length - ro.h / 2;
  const flat = ro.w > ro.h, sgn = (flat ? mx : my) < 0 ? -1 : 1, long = (flat ? x1 - x0 : y1 - y0) / 2, len = Math.min(long * 0.5, 2 / state.grid.cellSize);
  const at = d => flat ? [((x0 + x1) / 2 + sgn * d) * px, (y0 + y1) / 2 * px] : [(x0 + x1) / 2 * px, ((y0 + y1) / 2 + sgn * d) * px];
  const [ax, ay] = at(long - gap), [bx, by] = at(long - gap - len), ang = Math.atan2(by - ay, bx - ax), head = Math.max(5, len * px * 0.45);
  g.save();
  g.strokeStyle = '#111827'; g.lineWidth = Math.max(1.5, mp * 0.18); g.lineCap = 'round';
  g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by);
  for (const s of [-0.6, 0.6]) { g.moveTo(bx, by); g.lineTo(bx - head * Math.cos(ang + s), by - head * Math.sin(ang + s)); }
  g.stroke();
  g.restore();
}
const ONE_DOOR = { on: true };   // a door is one piece, whether its wall is painted or a line. Off only where a check compares with v8.1, which drew it in panes
function drawOpenings(G, px, o) {
  const live = Object.fromEntries(
    (o.items || []).map(item => [item.it.id, { x: item.x + item.off[0], y: item.y + item.off[1], r: Math.max(0, getRots(item.t).indexOf(item.ro.base || item.ro)) }]),
  );
  const turned = Object.fromEntries((o.items || []).filter(i => i.ro.tilt).map(i => [i.it.id, i]));
  G.save();
  for (const it of state.instances) {
    const p = live ? live[it.id] : it;
    if (!p || (!live && !it.placed)) continue;
    const t = typeOf(it),
      ro = getRots(t)[p.r] || getRots(t)[0];
    if (t.placement === 'wall') {
      const q = turned[it.id];   // in a wall at an angle: the canvas is turned as it is
      G.save();
      if (q && !lineOf(it, { x: q.x, y: q.y, r: p.r, m: q.m })) { const [x0, y0, x1, y1] = trueShape(t, ro).box, X = (p.x + (x0 + x1) / 2) * px, Y = (p.y + (y0 + y1) / 2) * px; G.translate(X, Y); G.rotate(q.ro.tilt * Math.PI / 180); G.translate(-X, -Y); }
      G.fillStyle = t.passage ? '#dbeafe' : '#bae6fd';
      G.strokeStyle = t.passage ? '#0369a1' : '#475569';
      G.lineWidth = Math.max(1, markPx(px) * 0.08);
      const i = o.items && o.items.find(i => i.it.id === it.id), d = i && lineOf(it, { x: i.x, y: i.y, r: p.r, m: i.m });
      if (isGate(t)) {
        const slides = t.libraryKey === 'vehicleGate';
        if (d && !d.l.fence) { G.fillStyle = '#ffffff'; G.beginPath(); lineStrip(d.l, d.s - d.half, d.s + d.half, d.l.t + 0.02, state.grid.cellSize).forEach(([x, y], k) => (k ? G.lineTo(x * px, y * px) : G.moveTo(x * px, y * px))); G.fill(); }   // cut out of the wall
        if (d) drawGate(G, px, ...[d.s - d.half, d.s + d.half].map(s => pointAlong(d.l, s).map(v => v / state.grid.cellSize)), frontWay(ro, q ? q.ro.tilt : 0), slides);
        else {   // in a painted wall, or in nothing yet: the opening is cut out of what is there
          const [x0, y0, x1, y1] = trueShape(t, ro).box, X = [p.x + x0, p.x + x1], Y = [p.y + y0, p.y + y1], flat = ro.w >= ro.h, mid = l => (l[0] + l[1]) / 2;
          G.fillStyle = '#ffffff'; G.fillRect(X[0] * px, Y[0] * px, (X[1] - X[0]) * px, (Y[1] - Y[0]) * px);
          drawGate(G, px, flat ? [X[0], mid(Y)] : [mid(X), Y[0]], flat ? [X[1], mid(Y)] : [mid(X), Y[1]], frontWay(ro), slides);
        }
        G.restore();
        continue;
      }
      if (d) {   // just thicker than its wall
        const way = (w, fill) => { G.beginPath(); lineStrip(d.l, d.s - d.half, d.s + d.half, w, state.grid.cellSize).forEach(([x, y], k) => (k ? G.lineTo(x * px, y * px) : G.moveTo(x * px, y * px))); G.closePath(); if (fill) G.fill(); G.stroke(); };
        way(d.l.t + 0.06, true);
        if (t.libraryKey === 'window') way(0);
        G.restore();
        continue;
      }
      const sh = trueShape(t, ro), boxes = hug(sh, ro, boxesOf(ro.cells, ONE_DOOR.on ? 0 : markN())), [x0, y0, x1, y1] = sh.box;
      fillBoxes(G, boxes, px, p.x, p.y);
      for (const [a, b, c, d] of boxes) G.strokeRect((p.x + a) * px + 1, (p.y + b) * px + 1, (c - a) * px - 2, (d - b) * px - 2);
      // a window gets a line of glass along it
      if (t.libraryKey === 'window') {
        G.beginPath();
        if (ro.w >= ro.h) { G.moveTo((p.x + x0) * px, (p.y + ro.h / 2) * px); G.lineTo((p.x + x1) * px, (p.y + ro.h / 2) * px); }
        else { G.moveTo((p.x + ro.w / 2) * px, (p.y + y0) * px); G.lineTo((p.x + ro.w / 2) * px, (p.y + y1) * px); }
        G.stroke();
      }
      G.restore();
    }
  }
  G.restore();
}
function drawScene(G, px, o = {}) {
  drawObjects(G, px, o);
  drawOpenings(G, px, o);
  if (o.interactive ? ui.showGuides : o.guides) drawGuides(G, px, o.interactive ? guidePicked() : null);
  if (o.interactive) { drawWallMarks(px); drawPathMarks(px); drawEditMarks(G, px); drawBuildingMarks(G, px); drawPadlock(G, px); }
  const map = o.items ? Object.fromEntries(o.items.map(x => [x.it.id, { x: x.x, y: x.y, r: Math.max(0, getRots(x.t).indexOf(x.ro.base || x.ro)), ...(x.m ? { m: x.m } : {}) }])) : null;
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
  drawTurning();
  drawBand();
  drawCompare();
  drawBayGrips();
  const gh = ui.drag && ui.drag.moved ? ui.drag : ui.placing && ui.placing.hasPos ? ui.placing : null;
  if (gh && gh.set) drawFavBays(gh);
  if (gh && (gh.places || gh.place)) drawPlaces(gh);
  else if (gh && gh === ui.drag) {
    // where each will land, then the things themselves, right under the pointer
    const its = dragged(gh), was = its[0], stroke = gh.ok ? '#15803d' : '#dc2626';
    const list = its.map(i => { const t = typeOf(i); const r = i === was ? gh.r : i.r; return { i, t, ...turnedShape(i, r), x: i.x - was.x, y: i.y - was.y }; });
    for (const { t, ro, x, y, off } of list) {
      drawRoom(t, ro, gh.x + x, gh.y + y, off);
      if (ro.danger.length) drawDanger(t, ro, gh.x + x, gh.y + y, off);
      drawZone(t, ro, gh.x + x, gh.y + y, gh.ok ? '#16a34a' : '#dc2626', off);
      drawShape(t, ro, gh.x + x + off[0], gh.y + y + off[1], { label: false, alpha: 0.2, stroke, lw: 2, dash: [5, 3] });
    }
    for (const { i, t, ro, x, y, off } of list) drawShape(t, ro, gh.atX + x + off[0], gh.atY + y + off[1], { ...drawnName(i, true), alpha: 0.85, lw: 2 });
  } else if (gh) {
    const it = instById(gh.id), t = typeById(it.typeId), ro = getRots(t)[gh.r];
    drawRoom(t, ro, gh.x, gh.y);
    if (ro.danger.length) drawDanger(t, ro, gh.x, gh.y);
    drawZone(t, ro, gh.x, gh.y, gh.ok ? '#16a34a' : '#dc2626');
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
  const paint = ui.mode === 'paint', zones = ui.showZones, walk = ui.showWalk || paint, keep = ui.showKeep || paint;
  showHidden();
  const key = [ui.baseVer, ui.preview && ui.preview.id, px, cols, rows, dpr, ui.showGrid, zones, walk, keep, ui.showPlan, groundSeen(), paint, site.at && site.at.storey, lookNow()].join('|');
  if (key !== baseKey) {
    baseCanvas.width = Math.round(W * dpr); baseCanvas.height = Math.round(H * dpr);
    const bgc = baseCanvas.getContext('2d');
    bgc.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sg = g, sp = PX; g = bgc; PX = px;
    try { drawBase({ screen: true, squares: paint, zones, walk, keep, grid: ui.showGrid, plan: ui.showPlan, outside: getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim() }); if (site.at) drawSurroundings(px); } finally { g = sg; PX = sp; }
    baseKey = key;
  }
  mainG.clearRect(0, 0, W, H);
  drawScene(mainG, px, { base: baseCanvas, W, H, items: itemsFor(ui.preview ? ui.preview.map : null, true), ev: ui.lastEval,
    paths: ui.showPaths || walkingOpen(), access: ui.showAccess, room: ui.showRoom, danger: ui.showDanger, narrow: ui.showNarrow, zones, clear: ui.showClear, interactive: true,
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
    const [x0, y0, x1, y1] = roundOfItem(it), x = x0 * ui.px;
    const clear = handleItem() ? 9 : 0;   // of the handles
    sizeLabel(floorSize(typeOf(it), it, ro), x, y0 * ui.px - 25 - clear, true);
    if (typeOf(it).access.length || (ro.room || []).length) {
      const sh = trueShape(typeOf(it), ro), a = [sh.box, ...hug(sh, ro, boxesOf(ro.access)), ...hugRoom(sh, ro, boxesOf(ro.room))];
      const across = k => fmtSize((Math.max(...a.map(b => b[k + 2])) - Math.min(...a.map(b => b[k]))) * cs);
      sizeLabel(`${across(0)} × ${across(1)} m with ${(ro.room || []).length ? 'the space it needs' : (typeOf(it).clearancePurpose ? purposeWord(typeOf(it)) : 'access')}`, x, y1 * ui.px + 6 + clear);
    }
    g.restore();
  }
  if (ui.drag && ui.drag.moved && !freely(ui.drag.alt)) {
    g.save();
    g.strokeStyle = '#0891b2';
    g.setLineDash([4, 4]);
    g.lineWidth = 1;
    // where a true edge of it would line up with a true edge of something else
    const d = ui.drag, held = instById(d.id), t = typeOf(held), a = bodyRound({ t, ...dragShape(d) });
    for (const other of state.instances) {
      if (!other.placed || selection.has(other.id)) continue;
      const b = roundOfItem(other), near = (v, k) => Math.abs(b[k] - v) < 1e-4 || Math.abs(b[k + 2] - v) < 1e-4;
      for (const xx of [a[0], a[2]])
        if (near(xx, 0)) {
          g.beginPath();
          g.moveTo(xx * ui.px, Math.min(a[1], b[1]) * ui.px - 12);
          g.lineTo(xx * ui.px, Math.max(a[3], b[3]) * ui.px + 12);
          g.stroke();
        }
      for (const yy of [a[1], a[3]])
        if (near(yy, 1)) {
          g.beginPath();
          g.moveTo(Math.min(a[0], b[0]) * ui.px - 12, yy * ui.px);
          g.lineTo(Math.max(a[2], b[2]) * ui.px + 12, yy * ui.px);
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
    const [x0, y0, x1, y1] = squareBox(it), tilt = tiltOf(it), mx = (x0 + x1) / 2 * ui.px, my = (y0 + y1) / 2 * ui.px;
    g.save();
    if (tilt) { g.translate(mx, my); g.rotate(tilt * Math.PI / 180); g.translate(-mx, -my); }
    g.strokeStyle = '#2e5eaa';
    g.lineWidth = 3;
    g.strokeRect(x0 * ui.px - 2, y0 * ui.px - 2, (x1 - x0) * ui.px + 4, (y1 - y0) * ui.px + 4);
    g.restore();
  }
  g.restore();
  drawHandles();
  drawFlash();
  drawPointed();
  drawWas();
  drawMeasure();
  drawGroundMarks();
  drawWishes();
  drawTrafficMarks();
  drawAreaBox();
  drawInk();
  nearBar();
}

// Paths: solid on walkways, dashed (job colour) off walkways when the walkway rule is on, red dashed through danger zones
function drawPaths(paths, ev) {
  const px = PX, mp = markPx(px), dashOff = ev && ev.hasWalk && ev.level > 0;
  for (const p of paths) {
    const off = (p.slot - (p.nVis - 1) / 2) * Math.min(3, mp / 5);
    const lw = Math.min(6, 1.5 + Math.log2(1 + Math.max(0, p.freq)) * 0.8) * Math.max(0.7, Math.min(1.3, mp / 16));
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
    const t = typeOf(it), its = shapeOf(it, p), ro = its.base || its, sh = trueShape(t, ro), off = offSquares(it, t, p), X = p.x + off[0], Y = p.y + off[1];
    G.fillStyle = 'rgba(245,158,11,.22)';
    G.save();
    if (its.tilt) { const mx = (X + (sh.box[0] + sh.box[2]) / 2) * px, my = (Y + (sh.box[1] + sh.box[3]) / 2) * px; G.translate(mx, my); G.rotate(its.tilt * Math.PI / 180); G.translate(-mx, -my); }
    fillBoxes(G, sh.boxes, px, X, Y);
    G.strokeStyle = '#d97706';
    G.lineWidth = Math.max(2, markPx(px) * 0.14);
    G.setLineDash([]);
    G.beginPath();
    linesTo(G, hug(sh, ro, markLines(outlineOf(ro))), px, X, Y);
    G.stroke();
    G.restore();
    // in its top right corner
    let x = (X + sh.box[2]) * px - 10, y = (Y + sh.box[1]) * px + 10;
    if (its.tilt) [x, y] = turnPoint([x, y], [(X + (sh.box[0] + sh.box[2]) / 2) * px, (Y + (sh.box[1] + sh.box[3]) / 2) * px], its.tilt);
    lookMark(G, x, y);
  }
  G.restore();
}
// the triangle: on the drawing, and in the key of a sheet
function lookMark(G, x, y) {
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
  G.save();
  G.fillStyle = '#78350f';
  G.font = 'bold 11px Arial';
  G.textAlign = 'center';
  G.textBaseline = 'middle';
  G.fillText('!', x, y + 2);
  G.restore();
}
