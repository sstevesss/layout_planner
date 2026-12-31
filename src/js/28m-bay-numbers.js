/* ===================== A BAY BY ITS NUMBERS =====================
   The gaps shown while a bay is dragged or pulled, its size typed on its card, and how far a copy stands from the bay it was made from.
   All of it goes by true outlines, so a bay may stand at any angle and off the grid. Lengths typed and shown are in metres, the rest in squares */

/* ---------- the gap on each side, while it is dragged or pulled ---------- */
// What a bay can be near, as outlines: [{ id, what, polys }]. Only the part of the floor round box q is looked at for painted walls
function nearBays(q, id) {
  const { cols, rows, cellSize: cs } = state.grid, far = GAP_MAX_M / cs + 1, r = areaRound(q), shut = [], out = [];
  for (const z of state.zones) if (z.id !== id) { const s = bayShape(z.id); out.push({ what: z.name, polys: s ? [areaOutline(s)] : boxesOf(baySquares(z.id)).map(b => boxPoly(b)) }); }
  for (const l of wallLines()) out.push({ what: 'wall', polys: [lineOutline(l)] });
  for (const a of solidAreas()) out.push({ what: 'wall', polys: areaPolys(a) });
  for (let y = Math.max(0, Math.floor(r.y - far)); y < Math.min(rows, r.y + r.h + far); y++) for (let x = Math.max(0, Math.floor(r.x - far)); x < Math.min(cols, r.x + r.w + far); x++) if (!FLOORISH(floorUnder(y * cols + x))) shut.push([x, y]);
  // the edge of the drawing stops the floor, as it does for a thing
  out.push({ what: 'wall', polys: boxesOf(shut).concat([[-9, -9, 0, rows + 9], [cols, -9, cols + 9, rows + 9], [-9, -9, cols + 9, 0], [-9, rows, cols + 9, rows + 9]]).map(b => boxPoly(b)) });
  for (const o of itemsFor(null, false)) if (o.t.placement !== 'wall' && !o.t.door) out.push({ id: o.it.id, what: nameOf(o.it), polys: outlinesOf(o) || bodyBoxes(o).map(b => boxPoly(b)) });
  return out;
}
/* The clear gap straight out from each side of box q, where bay `id` is or would be, where something is within GAP_MAX_M: [{ side, what, m, a, b }], from a to b in squares.
   `goes`: things that go along with it. `own`: things in it, which may hang over its line and are no gap */
function gapsRoundBay(q, id, goes = new Set(), own = new Set()) {
  const cs = state.grid.cellSize, near = 1e-3 / cs, list = nearBays(q, id).filter(o => !goes.has(o.id)).map(o => ({ ...o, polys: o.polys.map(P => P.map(p => unturned(q, p))) })), out = [];
  for (const [side, u, way] of [['left', 0, -1], ['right', 0, 1], ['top', 1, -1], ['bottom', 1, 1]]) {
    const v = 1 - u, from = [q.x, q.y], size = [q.w, q.h], at = from[u] + (way > 0 ? size[u] : 0);
    let best = null;
    for (const o of list) for (const P of o.polys) {
      // out from this side is up from 0, and only what is straight out from it counts
      const part = polyInBox(P.map(c => [(c[u] - at) * way, c[v]]), -1e6, from[v] + near, 1e6, from[v] + size[v] - near);
      if (!part.length) continue;
      const us = part.map(c => c[0]), lo = Math.min(...us);
      if (Math.max(...us) <= near || (lo < -near && own.has(o.id))) continue;
      const n = Math.max(0, lo), face = part.filter(c => c[0] < lo + near).map(c => c[1]);
      if (!best || n < best.n - 1e-9) best = { n, what: o.what, mid: (Math.min(...face) + Math.max(...face)) / 2 };
    }
    if (!best || best.n * cs < 0.005 || best.n * cs >= GAP_MAX_M) continue;
    const end = n => { const p = []; p[u] = at + n * way; p[v] = best.mid; return turnedWith(q, p); };
    out.push({ side, what: best.what, m: Math.round(best.n * cs * 1e6) / 1e6, a: end(0), b: end(best.n) });
  }
  return out;
}
// drawn as they are for a thing (drawDragGaps), and gone with the same View switch
function drawBayGaps(h, q) {
  bay.gaps = [];
  bay.el.classList.toggle('faded', !!h && !!q && q !== h.b);   // its card would lie over the floor it is going to. Not hidden: that would take the typing out of its name
  if (!h || !q || h.turning || !ui.showDragGaps) return;
  const loose = bayThings(bay.id).map(i => i.id), own = new Set(loose.concat(bayThings(bay.id, true).map(i => i.id)));
  bay.gaps = gapsRoundBay(q, bay.id, new Set(h.x || h.y ? [] : loose), own);
  const px = PX, t = Math.min(4, markPx(px) / 3);
  g.save();
  g.setLineDash([]);
  g.font = '600 11px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const { a, b, m } of bay.gaps) {
    const [x0, y0, x1, y1] = [...a, ...b].map(v => v * px), n = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / n * t, ny = (x1 - x0) / n * t;
    g.beginPath();
    g.moveTo(x0, y0); g.lineTo(x1, y1);
    for (const [x, y] of [[x0, y0], [x1, y1]]) { g.moveTo(x - nx, y - ny); g.lineTo(x + nx, y + ny); }
    g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.8)'; g.stroke();
    g.lineWidth = 1; g.strokeStyle = '#374151'; g.stroke();
    const text = `${fmtSize(Math.round(m * 100) / 100)} m`, w = g.measureText(text).width + 7, x = (x0 + x1) / 2, y = (y0 + y1) / 2;
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x - w / 2, y - 7.5, w, 15, 4); g.fill();
    g.fillStyle = '#22252b'; g.fillText(text, x, y + .5);
  }
  g.restore();
}

/* ---------- what is in the way of a bay ---------- */
// in words, or null when it can be exactly there. `id` is the bay itself, which is never in its own way
function bayStop(q, id = null) {
  const { cols, rows, cellSize: cs } = state.grid, P = areaOutline(q), r = areaRound(q), e = 1e-4, squares = boxSquares(q);
  if (r.x < -e || r.y < -e || r.x + r.w > cols + e || r.y + r.h > rows + e) return 'it would go over the edge of the drawing';
  const other = state.zones.find((z, i) => { if (z.id === id) return false; const s = bayShape(z.id); return s ? polysMeet(P, areaOutline(s), 5e-3 / cs) : squares.some(([x, y]) => state.grid.zones[y * cols + x] === i + 1); });
  if (other) return `${other.name} is in the way`;
  if (!squares.length) return 'that is too small for the squares of this floor';
  if (boxFits(q, new Set(state.zones.map((z, i) => i + 1)))) return null;
  return squares.some(([x, y]) => !floorUnder(y * cols + x)) ? 'there is no floor there' : 'a wall is in the way';
}

/* ---------- how far a copy stands from the first ---------- */
const bayCopies = new Map();   // a copy: the bay it was made from
const bayApart = new Map();    // a bay: the gap in metres last typed for a copy of it. Its copies have it too
/* Between two boxes the same way round and side by side: { gap, u, way }, the gap in squares, which of box a's own ways b lies, and to which
   side. Null when they are not beside each other */
function besideBay(a, b) {
  if (Math.abs(cleanTurn((a.turn || 0) - (b.turn || 0))) > 0.01) return null;
  const p = midOf(a), d = turnPoint(midOf(b), p, -(a.turn || 0)).map((v, k) => v - p[k]), gaps = [Math.abs(d[0]) - (a.w + b.w) / 2, Math.abs(d[1]) - (a.h + b.h) / 2], e = 1e-3;
  const u = gaps[0] > -e && gaps[1] < -e ? 0 : gaps[1] > -e && gaps[0] < -e ? 1 : -1;
  return u < 0 ? null : { gap: Math.max(0, gaps[u]), u, way: Math.sign(d[u]) };
}
const boxOfBay = id => bayShape(id) || bayBoxOf({ kind: 'zone', id });
// the open bay's gap to the one it was copied from, or null
function copyGap() {
  const of = bayCopies.get(bay.id), a = of && zoneOf(of) && boxOfBay(of), b = a && boxOfBay(bay.id), at = b && besideBay(a, b);
  return at ? { of, a, b, ...at } : null;
}
function setCopyGap(m) {
  const at = copyGap(), cs = state.grid.cellSize;
  if (!at) return false;
  const whole = !bayShape(bay.id), n = whole ? Math.round(m / cs) : m / cs, by = [0, 0];   // one painted in another shape stays on its squares
  by[at.u] = (n - at.gap) * at.way;
  const [dx, dy] = turnPoint(by, [0, 0], at.a.turn || 0), to = { ...at.b, x: at.b.x + dx, y: at.b.y + dy };
  if (Math.abs(n - at.gap) * cs >= 5e-4 && !bayTo(at.b, bayShape(bay.id), to, true, true, why => `There is no room for a gap of ${fmtSize(m)} m: ${why}`)) return false;
  bayApart.set(at.of, n * cs); bayApart.set(bay.id, n * cs);
  if (whole && Math.abs(n * cs - m) > 1e-6) toast(`This bay is painted in squares, so the gap is ${fmtSize(n * cs)} m`);
  return true;
}

/* ---------- typed on the card ---------- */
const bayBoxes = () => [...bay.el.querySelectorAll('[data-n]')];
// the numbers as they are now. One that is being typed is left alone, unless `all`
function fillBayBoxes(all = false) {
  const cs = state.grid.cellSize, s = bayShape(bay.id), at = copyGap();
  bay.el.querySelector('.baysize').classList.toggle('hidden', !s);
  bay.el.querySelector('.baygap').classList.toggle('hidden', !at);
  if (at) bay.el.querySelector('.baygap b').textContent = bay.el.querySelector('.baygap b').title = zoneOf(at.of).name;
  const now = { w: s ? round2(s.w * cs) : '', h: s ? round2(s.h * cs) : '', gap: at ? round2(at.gap * cs) : '' };
  for (const i of bayBoxes()) if (all || i.value === i.dataset.was) i.value = i.dataset.was = now[i.dataset.n];
}
// what has been typed is done: the size as one step, the gap as another. What can't be is said, and the box shows what it was
function keepBayTyped() {
  if (!bay.id || !state || !zoneOf(bay.id)) return;
  const typed = bayBoxes().filter(i => i.value !== i.dataset.was);
  if (!typed.length) return;
  const cs = state.grid.cellSize, num = i => { const v = i.value.trim().replace(',', '.'); return /^\d*\.?\d+$|^\d+\.$/.test(v) ? Math.round(parseFloat(v) * 100) / 100 : NaN; }, of = k => typed.find(i => i.dataset.n === k);
  const w = of('w'), h = of('h'), gap = of('gap'), s = bayShape(bay.id);
  const ask = [w && num(w), h && num(h)], apart = gap && num(gap);
  bayBoxes().forEach(i => (i.dataset.was = i.value));   // taken: nothing below may take it twice
  if ((w || h) && s) {
    if (ask.some(v => v !== undefined && !(v >= BAY_LEAST && v <= 1000))) toast(`Type the size in metres, such as 4.5. The least is ${BAY_LEAST} m`);
    else {
      const W = w ? ask[0] / cs : s.w, H = h ? ask[1] / cs : s.h, [mx, my] = turnedWith(s, [s.x + W / 2, s.y + H / 2]);   // its left and top sides stay, the way it is turned
      bayTo(s, s, { x: mx - W / 2, y: my - H / 2, w: W, h: H, turn: s.turn }, false, true, why => `The bay can’t be ${sizeText(+round2(W * cs), +round2(H * cs))}: ${why}. Its left and top sides stay where they are`);
    }
  }
  if (gap) { if (apart >= 0 && apart <= 1000) setCopyGap(apart); else toast('Type the gap in metres, such as 1.2'); }
  fillBayBoxes(true);
  placeBayCard(); render();
}
function wireBayBoxes(el) {
  el.addEventListener('focusin', e => { if (e.target.dataset.n) e.target.select(); });
  // Width and depth are one step, so nothing is done between the two. A button in the card does it itself, before its own work: the card moves
  el.addEventListener('focusout', e => {
    const to = e.relatedTarget, n = e.target.dataset.n;
    if ((to && el.contains(to) && to.tagName === 'BUTTON') || (to && n && n !== 'gap' && ['w', 'h'].includes(to.dataset?.n))) return;
    keepBayTyped();
  });
  el.addEventListener('keydown', e => {
    const n = e.target.dataset.n;
    if (!n || !['Enter', 'Escape'].includes(e.key)) return;
    if (e.key === 'Escape') { if (e.target.value === e.target.dataset.was) return; fillBayBoxes(true); } else keepBayTyped();
    e.preventDefault(); e.stopImmediatePropagation();
    e.target.select();
  });
}

/* ---------- a thing and the bay it is in ---------- */
// Things that belong to a bay (their middle is in it) and hang over its line by more than 2 cm: [{ it, zone }]. It is said with the
// figures as a note, and is not in checkLayout: nothing is wrong, and nobody has to do anything about it
function overBayLine(map = null) {
  if (!state.zones.length) return [];
  const { cols, rows, zones, cellSize: cs } = state.grid, near = 0.02 / cs, shapes = new Map(state.zones.map(z => [z.id, bayShape(z.id)])), out = [];
  for (const o of itemsFor(map, false)) {
    if (o.t.placement === 'wall') continue;
    const p = map ? map[o.it.id] : o.it, zone = bayOf({ ...o.it, x: p.x, y: p.y, r: p.r, m: p.m, placed: true });
    if (!zone || (o.t.zoneStrict && o.t.zoneId === zone.id)) continue;   // one that must be in it is an error already
    const s = shapes.get(zone.id), polys = outlinesOf(o) || bodyBoxes(o).map(b => boxPoly(b)), k = zoneIndex(zone.id);
    const over = s ? polys.flat().some(c => { const [x, y] = unturned(s, c); return x < s.x - near || y < s.y - near || x > s.x + s.w + near || y > s.y + s.h + near; })
      : squaresUnderPolys(polys, near).some(([x, y]) => x < 0 || y < 0 || x >= cols || y >= rows || zones[y * cols + x] !== k);
    if (over) out.push({ it: o.it, zone });
  }
  return out;
}
const overLineWords = list => (list.length > 1 ? `${list.length} things hang over the line of the bay they are in: ${andList([...new Set(list.map(o => nameOf(o.it)))].slice(0, 4))}.` : `${nameOf(list[0].it)} hangs over the line of ${list[0].zone.name}.`);
/* A row and the bay its things are in. `places` as rowPlaces gives them, `n` how many of them were there before.
   { name, places } moved so that all of it is inside, { name, over: true } when it is too long for that, or null when they are in no one bay */
function rowInBay(places, n) {
  const zone = bayOf(places[0][0]), s = zone && bayShape(zone.id), cs = state.grid.cellSize;
  if (!zone || places.slice(1, n).some(([i]) => bayOf(i) !== zone)) return null;
  const stood = places.map(([i, p]) => putAt({ ...i, placed: true, m: undefined }, p.x, p.y, p.r, p.m || null));
  if (!s) return { name: zone.name, places, over: stood.some(i => bayOf(i) !== zone) };   // painted in another shape: by its squares
  const all = stood.map(i => polyRound(outlineNow(i).map(p => unturned(s, p)))), by = [0, 0];
  for (const u of [0, 1]) {
    const lo = Math.min(...all.map(b => b[u])), hi = Math.max(...all.map(b => b[u + 2])), from = u ? s.y : s.x, size = u ? s.h : s.w, e = 1e-3 / cs;
    if (hi - lo <= size + e) by[u] = lo < from - e ? from - lo : hi > from + size + e ? from + size - hi : 0;
    else if (all.some(b => b[u + 2] - b[u] > size + e) && all.every(b => Math.abs((b[u] + b[u + 2]) - (lo + hi)) < 2 * e)) by[u] = from + size / 2 - (lo + hi) / 2;   // each is longer than the bay by itself
    else return { name: zone.name, places, over: true };
  }
  if (!by[0] && !by[1]) return { name: zone.name, places };
  const [dx, dy] = turnPoint(by, [0, 0], s.turn || 0);
  return { name: zone.name, moved: true, places: places.map(([i], k) => { const [x, y] = middleOf(stood[k]); return [i, placeAtAngle(i, x + dx * cs, y + dy * cs, angleOf(stood[k]))]; }) };
}
