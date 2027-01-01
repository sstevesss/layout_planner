/* ===================== "CAN IT GET ROUND HERE?" =====================
   For the truck route that is chosen: the ground the truck covers along it, with room to spare, and what is in its way. The sums are in
   24c-swept-path.js. It only points out: a guide, from typical sizes. Nothing of it is saved. All is in metres in the frame of the floor that is open
   (20b-whole-site.js), so that what stands on the other side of a wall or out on the site counts as well. */
// Which truck of TRUCKS each kind of vehicle is worked out as. `as`: we do not know its own sizes, and this is the nearest we do
const ROUTE_TRUCKS = {
  van: ['small', 'as'], rigid: ['medium', 'as'], mediumrigid: ['medium'], heavyrigid: ['heavy'], cranetruck: ['medium', 'as'], waste: ['medium', 'as'], fuel: ['medium', 'as'],
  emergency: ['medium', 'as'], semi: ['semi'], container: ['semi'], lowloader: ['semi', 'as'], roadtrain: ['bdouble'], roadtrain2: ['train2'], roadtrain3: ['train3']
};
const TRUCK_SHORT = { roadtrain: 'B-double', roadtrain2: 'road train', roadtrain3: 'road train', lowloader: 'low loader' };   // in a sentence; the others by their own names
const MARKED_ONLY = ['goodsin', 'goodsout'];   // marked on the floor, not things that stand there
ui.truckRoom = { on: false, gap: 0.5 };
const truckOf = r => (r && has(ROUTE_TRUCKS, r.vehicle) ? TRUCKS[ROUTE_TRUCKS[r.vehicle][0]] : null);
const truckWord = r => TRUCK_SHORT[r.vehicle] || VEHICLES[r.vehicle].name.toLowerCase();
const shownRoom = () => { const o = ui.mode === 'traffic' && ui.traffic.sel?.kind === 'route' ? selThing() : null; return ui.truckRoom.on && truckOf(o) ? o : null; };

/* ---------- what could be in the way ---------- */
// what is solid on one floor: { said, polys } in metres on that floor, by true outlines. `own` is the building whose inside is open, which is not in its own way
function solidsOn(f, here) {
  return withFloor(f.s, () => {
    const grid = state.grid, cs = grid.cellSize, { cols } = grid, out = [], where = f === here ? '' : f.name ? ` in ${f.name}` : ' out on the site', wall = f === here || !f.name ? where : ` of ${f.name}`;
    const metres = P => P.map(([x, y]) => [x * cs, y * cs]), put = (said, polys) => polys.length && out.push({ said, polys: polys.map(metres) });
    const items = itemsFor(null, false), doors = items.filter(o => isDoor(o.t)), open = new Set(doors.flatMap(openedSquares).map(([x, y]) => y * cols + x));
    for (const o of items) if (o.t.placement !== 'wall' && !MARKED_ONLY.includes(o.t.libraryKey)) put(quoted(nameOf(o.it)) + where, outlinesOf(o) || bodyBoxes(o).map(boxPoly));
    // a wall with doors in it is the pieces between them
    for (const l of wallLines()) {
      const gaps = doors.map(o => lineOf(o.it)).filter(d => d && d.l === l).map(d => [d.s - d.half, d.s + d.half]).sort((a, b) => a[0] - b[0]), polys = [];
      if (!gaps.length) polys.push(lineOutline(l));
      else { let s = 0; for (const [a, b] of [...gaps, [lineLong(l), 0]]) { if (a - s > 0.02) polys.push(lineStrip(l, s, a, l.t, cs)); s = Math.max(s, b); } }
      put((l.fence ? 'a fence' : 'a wall') + wall, polys);
    }
    // walls painted by squares are just those squares
    const painted = [];
    for (let k = 0; k < grid.cells.length; k++) if (floorUnder(k) === 2 && !open.has(k)) painted.push([k % cols, Math.floor(k / cols)]);
    if (painted.length) for (const b of squaresToBoxes(painted)) put('a wall' + wall, [boxPoly([b.x0, b.y0, b.x1, b.y1])]);
    // a building with an inside is its walls, which are on its own floor
    for (const a of solidAreas()) if (!(a.kind === 'building' && !f.area && placeOf(a.id))) put(quoted(thingName('area', a)) + where, areaPolys(a));
    for (const b of trafficNow().barriers) put(quoted(thingName('barrier', b)) + where, segsOf(b.pts).map(({ a, b: c }) => { const n = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, w = 0.05 / cs, x = -(c[1] - a[1]) / n * w, y = (c[0] - a[0]) / n * w; return [[a[0] - x, a[1] - y], [c[0] - x, c[1] - y], [c[0] + x, c[1] + y], [a[0] + x, a[1] + y]]; }));
    return out;
  });
}
const roundPoly = polys => { let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]; for (const P of polys) for (const [x, y] of P) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return { x0, y0, x1, y1 }; };
// On every floor at ground level, in the frame of the open one: [{ said, polys, box }]. An upper storey is only itself. Kept until something changes, as
// nothing but the route moves while one of its points is dragged
let solidsKept = null;
function solidsAround() {
  if (solidsKept && solidsKept.s === state && solidsKept.ver === ui.baseVer) return solidsKept;
  const all = groundFloors(), here = all.find(f => f.s === state) || { s: state, name: '', area: null, at: (x, y) => [x, y], back: (x, y) => [x, y] };
  const list = (all.includes(here) ? all : [here]).flatMap(f => solidsOn(f, here).map(o => { const polys = o.polys.map(P => P.map(p => f.at(...p))); return { said: o.said, polys, box: roundPoly(polys) }; }));
  return (solidsKept = { s: state, ver: ui.baseVer, here, list });
}

/* ---------- the truck along the route ---------- */
// what it does to get to this: meets it on the line that was drawn, cuts the corner (the thing is inside the bend) or swings wide of it
function howItHits(pts, o, k, spot) {
  const line = segsOf(pts), close = m => o.polys.some(P => line.some(({ a, b }) => polyGap(P, [a, b]) <= m));
  if (pts.length < 3 || close(k.wide / 2)) return 0;
  const i = pts.slice(1, -1).reduce((best, q, n) => (Math.hypot(q[0] - spot[0], q[1] - spot[1]) < Math.hypot(pts[best][0] - spot[0], pts[best][1] - spot[1]) ? n + 1 : best), 1);
  if (Math.hypot(pts[i][0] - spot[0], pts[i][1] - spot[1]) > 2 * tightestTurn(k)) return 0;   // nowhere near a bend
  const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]], side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]), way = Math.sign(side(a, b, c));
  return side(a, b, spot) * way > 0 && side(b, c, spot) * way > 0 ? 1 : 2;
}
const HITS = ['hits', 'cuts the corner and hits', 'swings wide and hits'];
const ROOM_INK = '#1f2937';   // not the colour of the route it lies on
let roomKept = null;
// { k, drives, hits, near, corners, sharp, folds, at }: `at` is the step to draw the truck at. Kept for as long as nothing changes
function truckRoom(r) {
  const around = solidsAround(), k = truckOf(r), gap = ui.truckRoom.gap, key = JSON.stringify([r.pts, r.vehicle, r.twoWay, gap]);
  if (roomKept && roomKept.around === around && roomKept.key === key) return roomKept;
  const cs = state.grid.cellSize, pts = r.pts.map(([x, y]) => around.here.at(x * cs, y * cs)), drives = [driveLine(k, pts)];
  if (r.twoWay) drives.push(driveLine(k, pts.slice().reverse()));   // it cuts in on the other side of a bend on the way back
  // the outlines, one for each part at each step, with the box round them
  const spots = drives.flatMap((d, n) => d.steps.flatMap((t, j) => t.at.flatMap((p, i) => { if (!t.on[i]) return []; const more = partOutline(k, i, p, gap); return [{ d: n, j, i, p, more, box: roundPoly([more]) }]; })));
  const round = spots.length && roundPoly(spots.map(q => q.more)), hits = [], near = [];
  for (const o of around.list) {
    if (!round || !share(o.box, round)) continue;
    let close = false, hit = null;
    for (const q of spots) {
      if (!share(o.box, q.box) || !o.polys.some(P => polysMeet(P, q.more))) continue;
      close = true;
      const P = partOutline(k, q.i, q.p), on = o.polys.find(Q => polysMeet(P, Q, 0.01));
      if (on) { hit = { q, on, P }; break; }
    }
    if (hit) {
      const { q, on, P } = hit, spot = nearestTo(on, P);
      hits.push({ said: o.said, polys: o.polys, how: howItHits(pts, o, k, spot), spot, step: [q.d, q.j] });
    } else if (close && gap > 0) near.push({ said: o.said, polys: o.polys });
  }
  const sharp = drives[0].cut.flatMap((m, i) => (m > 1 ? [i] : [])), cut = drives[0].cut;
  const worst = sharp.length ? sharp.reduce((a, b) => (cut[b] > cut[a] ? b : a)) : -1;
  // drawn where it first hits something, or else as it comes out of the sharpest bend
  let at = hits.length ? hits[0].step : null;
  if (!at && worst > 0) { const [x, y] = pts[worst], s = drives[0].steps, tail = t => t.at[t.at.length - 1]; at = [0, s.reduce((b, t, j) => (Math.hypot(tail(t)[0] - x, tail(t)[1] - y) < Math.hypot(tail(s[b])[0] - x, tail(s[b])[1] - y) ? j : b), 0)]; }
  return (roomKept = { around, key, k, drives, hits, near, corners: round ? boxPoly([round.x0, round.y0, round.x1, round.y1]) : [], sharp, folds: drives.some(d => d.folds), short: drives[0].short, at: at || [0, drives[0].steps.length - 1], gap });
}
// where two outlines meet: the corner of either that is in the other, or else the middle of the first
function nearestTo(P, Q) {
  const inside = (p, O) => { const s = O.map((a, i) => { const b = O[(i + 1) % O.length]; return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); }); return s.every(v => v >= 0) || s.every(v => v <= 0); };
  const on = [...Q.filter(p => inside(p, P)), ...P.filter(p => inside(p, Q))], l = on.length ? on : P;
  return [0, 1].map(i => l.reduce((s, p) => s + p[i], 0) / l.length);
}
// the same name said once, and walls counted as one
const saidOnce = l => [...new Set(l.map(o => o.said))];
// in plain words, a sentence each: [what it is, whether it needs attention]
function roomWords(r, room = truckRoom(r)) {
  const the = `The ${truckWord(r)}`, out = [], byHow = [1, 2, 0].map(h => [h, saidOnce(room.hits.filter(o => o.how === h))]).filter(q => q[1].length), told = new Set(room.hits.map(o => o.said));
  const near = saidOnce(room.near).filter(s => !told.has(s)), gap = `${fmtPlain(room.gap)} m`;
  if (byHow.length) out.push([`${the} ${byHow.map(([h, l]) => `${HITS[h]} ${someOf(l)}`).join('; it ')}.`, true]);
  if (near.length) out.push([`${byHow.length ? 'It' : the} comes closer than ${gap} to ${someOf(near)}.`, true]);
  if (!byHow.length && !near.length) out.push([`Nothing found in its way${room.gap ? `, with ${gap} to spare` : ''}.`, false]);
  if (room.sharp.length) out.push([`${room.sharp.length > 1 ? `${room.sharp.length} corners are` : 'The corner is'} drawn sharper than it can steer. The dark line is the nearest turn it can make.`, true]);
  if (room.folds) out.push(['Its trailer folds round too far on this bend. It needs a wider one.', true]);
  if (room.short) out.push(['The route is shorter than the truck, so some of what is shown is before its start.', false]);
  if (r.reverse) out.push(['Worked out driving forwards. Backing in takes more room.', false]);
  return out;
}
const roomSizes = r => { const k = truckOf(r), as = ROUTE_TRUCKS[r.vehicle][1]; return `A guide, from typical sizes: ${as ? `we do not have this vehicle’s own, so it is worked out as a ${k.name}` : `a ${k.name}`}, ${k.long} m long. Check it with the real truck and its driver.`; };

/* ---------- on the screen ---------- */
// the outline round all of these points
function hullOf(pts) {
  const l = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = l => { const o = []; for (const p of l) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (p[1] - o.at(-2)[1]) <= (o.at(-1)[1] - o.at(-2)[1]) * (p[0] - o.at(-2)[0])) o.pop(); o.push(p); } o.pop(); return o; };
  return half(l).concat(half(l.reverse()));
}
// the ground covered as one shape, from each half metre to the next, so that what is covered twice is not darker and its edge is smooth
function roomPath(room, more, px) {
  const path = new Path2D(), { back } = room.around.here, k = px / state.grid.cellSize;
  for (const { steps } of room.drives) room.k.parts.forEach((_, i) => {
    let was = null;
    steps.forEach((t, j) => {
      if (!t.on[i] || (j % 2 && j !== steps.length - 1)) return;
      const P = partOutline(room.k, i, t.at[i], more);
      hullOf(was ? was.concat(P) : P).forEach((q, n) => { const [x, y] = back(...q); path[n ? 'lineTo' : 'moveTo'](x * k, y * k); }); path.closePath();
      was = P;
    });
  });
  return path;
}
function drawTruckRoom(G, px) {
  const r = shownRoom();
  if (!r) return;
  const room = truckRoom(r), { back } = room.around.here, m = px / state.grid.cellSize, at = p => back(...p).map(v => v * m);
  const trace = P => { G.beginPath(); P.forEach((p, i) => G[i ? 'lineTo' : 'moveTo'](...at(p))); };
  G.save(); G.setLineDash([]); G.lineJoin = 'round';
  const body = roomPath(room, 0, px);
  if (room.gap) { G.fillStyle = ROOM_INK; G.globalAlpha = 0.16; G.fill(roomPath(room, room.gap, px)); }
  G.fillStyle = ROOM_INK; G.globalAlpha = 0.34; G.fill(body);
  G.globalAlpha = 1;
  // what it runs into: all of it outlined, and the part the truck goes over filled in
  for (const [list, line, fill] of [[room.near, '#b45309', ''], [room.hits, '#b91c1c', 'rgba(220,38,38,.75)']]) for (const o of list) for (const P of o.polys) {
    trace(P); G.closePath();
    if (fill) { G.save(); const shape = new Path2D(); P.forEach((p, i) => shape[i ? 'lineTo' : 'moveTo'](...at(p))); shape.closePath(); G.clip(shape); G.fillStyle = fill; G.fill(body); G.restore(); }
    G.strokeStyle = line; G.lineWidth = 2.5; G.stroke();
  }
  // the way the front of it goes, and the truck itself
  if (room.sharp.length) for (const d of room.drives.slice(0, 1)) { trace(d.path); G.strokeStyle = '#111827'; G.lineWidth = 2; G.stroke(); }
  const t = room.drives[room.at[0]].steps[room.at[1]];
  if (t) t.at.forEach((p, i) => { trace(partOutline(room.k, i, p)); G.closePath(); G.fillStyle = 'rgba(255,255,255,.55)'; G.fill(); G.strokeStyle = '#111827'; G.lineWidth = 1.5; G.stroke(); });
  // what it hits, in words above the ground it covers (below it when there is no space), whether or not the panel is open
  if (room.hits.length) {
    const lines = roomWords(r, room)[0][0].split(/(?<=;) /), box = roundPoly([room.corners.map(at)]), wide = state.grid.cols * px, high = state.grid.rows * px, tall = lines.length * 20;
    const top = box.y0 - tall > 2 ? box.y0 - tall : Math.min(box.y1 + 4, high - tall);
    lines.forEach((l, n) => { G.font = '700 13px Segoe UI, Arial, sans-serif'; const w = G.measureText(l).width / 2 + 6; textPlate(G, l, Math.max(w, Math.min(wide - w, (box.x0 + box.x1) / 2)), top + 10 + n * 20, 13, '#991b1b'); });
  }
  G.restore();
  if (ui.traffic.drag) sayRoom(r, room);   // the panel is not drawn again until the point is let go
}
function sayRoom(r, room) {
  const html = roomWords(r, room).map(([words, look]) => `<p class="${look ? 'amber' : ''}">${esc(words)}</p>`).join('') + `<p class="small muted">${esc(roomSizes(r))}</p>`, el = $('#tpRoomSays');
  if (el.dataset.says !== html) { el.dataset.says = html; el.innerHTML = html; }
}
// its part of the panel, under the fields of a route
function renderTruckRoom(r) {
  const can = !!truckOf(r), on = can && ui.truckRoom.on;
  $('#tpRoomRow').classList.toggle('hidden', !can);
  $$('#tpRoute [data-truck]').forEach(el => el.classList.toggle('hidden', !on));
  $('#tpRoom').checked = ui.truckRoom.on;
  if (document.activeElement !== $('#tpRoomGap')) $('#tpRoomGap').value = ui.truckRoom.gap;
  if (on) sayRoom(r);
}
function setTruckRoom(on) { ui.truckRoom.on = on; if (on) showSwitch('#optRoutes'); trafficChanged(); }
function wireTruckRoom() {
  $('#tpRoom').onchange = e => setTruckRoom(e.target.checked);
  $('#tpRoomGap').onchange = e => { const v = parseFloat(String(e.target.value).replace(',', '.')); if (v >= 0) ui.truckRoom.gap = Math.round(Math.min(5, v) * 100) / 100; e.target.value = ui.truckRoom.gap; trafficChanged(); };
}
