/* ===================== WALLS BY THEIR CORNERS =====================
   Asked for by the owner: walls are not painted, they are drawn and changed as the outline of a shape is in a drawing program. With a wall
   chosen its length shows, and the angle to each wall it meets: click either to type it. Every corner of the walls joined to it can be
   dragged. The + beside it puts in a corner, a right click takes one out. Room and Solid block are dragged out as a box.
   20d-wall-corners.js does the working out, 28d-wall-tool.js has the pointer */
const PLUS_OFF = 20;
let wallLabels = [];   // what was drawn that can be clicked: { x, y, w, h, act }, in points of the floor
// where the + is, in squares: beside the wall, across from its length. Null on a wall too short on the screen to need one
function plusAt(l) {
  const cs = state.grid.cellSize, n = lineLong(l);
  if (n / cs * ui.px < 56 || n < 2 * WALL_SHORT) return null;
  const far = PLUS_OFF / ui.px + l.t / 2 / cs, flat = Math.abs(l.b[0] - l.a[0]), up = (l.b[1] - l.a[1]) / n, over = flat / n;
  // clear of a length on that side
  const on = wallSizes(l).inner !== null && n / cs * ui.px > 90 ? (24 + 34 * flat / n) / ui.px : 0, u = [(l.b[0] - l.a[0]) / n, up];
  return [(l.a[0] + l.b[0]) / 2 / cs - up * far + u[0] * on, (l.a[1] + l.b[1]) / 2 / cs + over * far + u[1] * on];
}
// the corner of the chosen wall, or of any joined to it, near a point in metres: { l, k }
function cornerNear(at, touch) {
  const l = wallPicked(), near = (touch ? 16 : 9) / ui.px * state.grid.cellSize;
  if (!l) return null;
  let best = null;
  for (const o of joinedWalls(l)) for (const k of ['a', 'b']) { const d = Math.hypot(at[0] - o[k][0], at[1] - o[k][1]) - (o === l ? 1e-6 : 0); if (d <= near && (!best || d < best.d)) best = { l: o, k, d }; }
  return best;
}
const cornerPicked = () => { const c = wt.corner, l = c && wallPicked() && lineById(c.id); return l && sameEnd(l[c.k], c.at) ? { l, k: c.k } : null; };
const pickCorner = (l, k) => { wt.corner = { id: l.id, k, at: l[k].slice() }; };

// anything that may change what a wall holds: the floor follows once it is done
function withRoom(l, fn) {
  const was = roomNow(l), said = fn();
  layWalls();
  const is = roomNow(l);
  if (was && is) { roomFloor(was, is); layWalls(); }
  return said;
}
function addCorner(l, s = lineLong(l) / 2) {
  const entry = undoEntry(), more = splitWall(l, s);
  if (!more) return toast('There is no room for a corner there');
  pushUndoEntry(entry);
  pickCorner(l, 'b');
  wallsChanged();
}
function removeCorner(l, k) {
  if (!meetingAt(l[k], l).length) return toast('This is the end of a wall. Take the wall away, or drag its end');
  const entry = undoEntry(), no = withRoom(l, () => straighten(l, k));
  if (no) return toast(no);
  pushUndoEntry(entry);
  ui.wall = l.id; wt.corner = null;
  wallsChanged();
}
async function typeAngle(a) {
  const was = state, id = a.move.id, v = await dialog({ title: 'Angle between the walls', msg: 'Degrees between the two walls:', input: true, value: fmtM(a.deg), okText: 'Set angle' }), deg = parseFloat(String(v ?? '').replace(',', '.'));
  const l = lineById(id);
  if (!Number.isFinite(deg) || state !== was || !l || !sameEnd(l[a.keep], a.at)) return;
  if (deg < 5 || deg > 180) return toast('Between two walls it is from 5 to 180 degrees');
  // it is turned about the corner, away from or towards the other wall, on the side it is on now
  const to = (a.from + a.turn - Math.sign(a.turn || 1) * deg) * Math.PI / 180, n = lineLong(l), end = [l[a.keep][0] + n * Math.cos(to), l[a.keep][1] + n * Math.sin(to)].map(q => Math.round(q * 1e6) / 1e6), keep = l[a.keep].slice();
  if (a.keep === 'a') changeWall(l, 'b', keep, end); else changeWall(l, 'a', end, keep);
}
WALL_ACTS.corner = () => addCorner(wallPicked());
// a wall made a fence, or a fence a wall: as thick as such a one is
WALL_ACTS.kind = () => { const l = wallPicked(); pushUndo(); if (l.fence) { delete l.fence; l.t = LINE_THICK; } else { l.fence = true; l.t = FENCE_THICK; } wallsChanged(); sayOpenings(doorsIn(l).map(d => d.it)); };
WALL_ACTS.door = () => { const l = wallPicked(); WALL_ACTS.deselect(); if (l?.fence) gateInHand(); else LAY_TOOLS.door(); };
// another the same, beside it
WALL_ACTS.copy = (l = wallPicked()) => {
  const g = state.grid, [x0, y0, x1, y1] = polyRound(lineOutline(l)).map(v => v * g.cellSize), size = [g.cols, g.rows].map(v => v * g.cellSize), w = x1 - x0 + 1, h = y1 - y0 + 1;
  const by = [[w, 0], [0, h], [-w, 0], [0, -h]].find(([x, y]) => x0 + x >= 0 && y0 + y >= 0 && x1 + x <= size[0] && y1 + y <= size[1]);
  if (!by) return toast('There is no room on the drawing for another');
  const o = { ...l, id: uid(), a: [l.a[0] + by[0], l.a[1] + by[1]], b: [l.b[0] + by[0], l.b[1] + by[1]] };
  pushUndo(); g.lines = [...wallLines(), o]; ui.wall = o.id; wt.corner = null; wallsChanged();
};
const wallIsBlock = l => !l.fence && (l.t > 1 || (l.t >= 0.4 && l.t * 3 > lineLong(l)));
// the few that go beside it (28b-near-bar.js)
function nearWallActs() {
  if (pathPicked()) return nearPathActs();
  const l = !wt.on && !wt.drag && wallPicked();
  if (!l) return [];
  return [...(wallIsBlock(l) ? [['w', 'copy', 'copy', 'Copy', 'Another the same, beside it']] : [['w', 'length', 'ruler', `${fmtM(wallLong(l))} m long`, 'Type its length'],
    ...(cornerPicked() && joinedAt(cornerPicked()) ? [['w', 'uncorner', 'minus', 'Remove corner', 'Make one straight wall of the two that meet here', !meetingAt(l[cornerPicked().k], l).length && 'No other wall ends here, so there is no corner to remove'], ['w', 'detach', 'detach', 'Detach', DETACH_TIP]]
      : [['w', 'corner', 'plus', 'Add corner', 'Put a corner in the middle'], l.fence ? ['w', 'door', 'gate', 'Add a gate', 'Then click where in the fence it goes'] : ['w', 'door', 'door', 'Add a door', 'Then click where in the wall it goes']])]),
    ['w', 'delete', 'trash', 'Take away', 'Remove it. Undo brings it back']];
}
function nearWallShapes(px) {
  if (pathPicked()) return nearPathShapes(px);
  const l = wallPicked(), cs = state.grid.cellSize, k = px / cs, dot = p => boxRound(p[0] * k, p[1] * k, p[0] * k, p[1] * k, 9), p = plusAt(l);
  const own = [{ a: l.a.map(v => v * k), b: l.b.map(v => v * k), r: l.t / 2 * k + 4 }, ...joinedWalls(l).flatMap(o => [dot(o.a), dot(o.b)]), ...wallLabels.map(b => boxRound(b.x, b.y, b.x + b.w, b.y + b.h, 3)), ...(p ? [boxRound(p[0] * px, p[1] * px, p[0] * px, p[1] * px, 11)] : [])];
  const x = (l.a[0] + l.b[0]) / 2 * k, y = (l.a[1] + l.b[1]) / 2 * k;
  return { own, by: [boxRound(x, y, x, y, 34), dot(l.a), dot(l.b), boxRound(x, y, x, y, 80)] };
}
const DETACH_TIP = 'Take this wall off the others here. Or hold Ctrl and drag a wall or its end';
const joinedAt = ({ l, k }) => meetingAt(l[k], l).length + passingAt(l[k], l).length > 0;
// the end of this wall comes away from what it is joined to: a small gap, and it is free to drag. Dropped on a corner it joins again
WALL_ACTS.detach = () => {
  const c = cornerPicked();
  if (!c || !joinedAt(c)) return toast('Click a corner where walls join first');
  const { l, k } = c, n = lineLong(l), thick = Math.max(...[...meetingAt(l[k], l).map(m => m.o), ...passingAt(l[k], l)].map(o => o.t)), gap = Math.min(thick / 2 + 0.4, n - WALL_SHORT);
  if (gap < 0.05) return toast('This wall is too short to take off here. Hold Ctrl and drag it away');
  const entry = undoEntry(), h = wallGrip(l, k, true), to = pointAlong(l, k === 'a' ? gap : n - gap);
  wallGripTo(h, k === 'a' ? to : h.a.slice(), k === 'b' ? to : h.b.slice());
  pushUndoEntry(entry); wallGripDone(h); pickCorner(l, k); wallsChanged();
  toast('Detached. Drag its end where you want it, or back on to a corner to join it again');
};
WALL_ACTS.uncorner = () => { const c = cornerPicked(); if (c) removeCorner(c.l, c.k); };

/* ---------- drawn over the floor ---------- */
function drawWallShape(px, l, quiet) {
  const cs = state.grid.cellSize, at = p => p.map(v => v / cs * px), c = cornerPicked();
  g.save();
  if (!quiet) {
    // the corners of all that is joined, smaller than its own
    for (const o of joinedWalls(l)) if (o !== l) for (const k of ['a', 'b']) if (!sameEnd(o[k], l.a) && !sameEnd(o[k], l.b)) { g.beginPath(); g.arc(...at(o[k]), 4.5, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#2563eb'; g.lineWidth = 1.5; g.stroke(); }
    const p = plusAt(l);
    if (p) {
      const [x, y] = p.map(v => v * px);
      g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#2563eb'; g.lineWidth = 1.5; g.stroke();
      g.beginPath(); g.moveTo(x - 4, y); g.lineTo(x + 4, y); g.moveTo(x, y - 4); g.lineTo(x, y + 4); g.lineWidth = 2; g.stroke();
    }
    if (c) { g.beginPath(); g.arc(...at(c.l[c.k]), 6.5, 0, Math.PI * 2); g.fillStyle = '#2563eb'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
  }
  drawAngles(px, wallAngles(l), !quiet);
  g.restore();
}
function drawAngles(px, list, click) {
  const cs = state.grid.cellSize, rad = Math.PI / 180;
  g.font = '600 11px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const a of list) {
    const [x, y] = a.at.map(v => v / cs * px), r = 22, mid = (a.from + a.turn / 2) * rad, words = `${fmtM(a.deg)}°`, w = g.measureText(words).width + 8, far = r + 10 + Math.abs(Math.cos(mid)) * w / 2;
    g.strokeStyle = '#2563eb'; g.lineWidth = 1.5; g.beginPath();
    if (Math.abs(a.deg - 90) < 0.05) { const p = [a.from * rad, (a.from + a.turn) * rad].map(q => [Math.cos(q) * r * 0.6, Math.sin(q) * r * 0.6]); g.moveTo(x + p[0][0], y + p[0][1]); g.lineTo(x + p[0][0] + p[1][0], y + p[0][1] + p[1][1]); g.lineTo(x + p[1][0], y + p[1][1]); }
    else g.arc(x, y, r, a.from * rad, (a.from + a.turn) * rad, a.turn < 0);
    g.stroke();
    const X = x + Math.cos(mid) * far, Y = y + Math.sin(mid) * far;
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(X - w / 2, Y - 8.5, w, 17, 4); g.fill(); g.strokeStyle = '#1e3a8a'; g.lineWidth = 1; g.stroke();
    g.fillStyle = '#1e3a8a'; g.fillText(words, X, Y);
    if (click) wallLabels.push({ x: X - w / 2, y: Y - 8.5, w, h: 17, act: () => typeAngle(a) });
  }
}
// (the labels are where they were drawn on the screen, so it goes by ui.px. PX is only right while something is being drawn)
const labelAt = f => { const x = f.x * ui.px, y = f.y * ui.px; return wallPicked() && !wt.on && !wt.drag ? wallLabels.find(b => x >= b.x - 2 && y >= b.y - 2 && x <= b.x + b.w + 2 && y <= b.y + b.h + 2) || null : null; };

/* ---------- a room or a solid block, dragged out as a box ---------- */
function startBox(kind) { startWall(); if (wt.on) { wt.box = kind; updateSelTools(); } }
const boxAsBlock = (a, b) => { const x0 = Math.min(a[0], b[0]), y0 = Math.min(a[1], b[1]), w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]), flat = w >= h; return { a: flat ? [x0, y0 + h / 2] : [x0 + w / 2, y0], b: flat ? [x0 + w, y0 + h / 2] : [x0 + w / 2, y0 + h], t: Math.min(w, h) }; };
function wallBoxDone(a, b) {
  const w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]), block = wt.box === 'block';
  if (block ? Math.max(w, h) < LINE_LEAST || Math.min(w, h) < 0.05 : Math.min(w, h) < 2 * WALL_SHORT) return toast(block ? 'Drag from one corner of it to the other' : 'Drag from one corner of the room to the other');
  if (block && Math.min(w, h) > 5) return toast('A solid block is up to 5 m the short way. For anything bigger, paint the floor away with Erase');
  pushUndo();
  let made;
  if (block) made = [{ id: uid(), ...boxAsBlock(a, b) }];
  else {
    const P = [a, [b[0], a[1]], b, [a[0], b[1]]], t = wallThick();
    // a side that a wall runs along already is that wall
    const there = (p, q) => wallLines().some(o => [p, q].every(v => { const { s, side, n } = alongLine(o, v); return Math.abs(side) <= o.t / 2 + LINE_SAME && s >= -LINE_SAME && s <= n + LINE_SAME; }));
    made = P.map((p, i) => [p, P[(i + 1) % 4]]).filter(([p, q]) => !there(p, q)).map(([p, q]) => ({ id: uid(), a: p.slice(), b: q.slice(), t }));
  }
  if (!made.length) { undoStack.pop(); updateUndoBtns(); return toast('There are walls all round that already'); }
  state.grid.lines = [...wallLines(), ...made]; layWalls();
  if (!block) { floorInside(made[0]); layWalls(); }
  // pillars come by the row: the tool stays for the next one
  if (!block) stopWall();
  ui.wall = made[0].id;
  wallsChanged();
}
function drawBox(px, says) {
  const cs = state.grid.cellSize, a = wt.from, b = wt.to.at, [x, y, w, h] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])].map(v => v / cs * px), t = wallThick(), block = wt.box === 'block';
  g.globalAlpha = 0.6; g.fillStyle = g.strokeStyle = '#2563eb';
  if (block) g.fillRect(x, y, w, h); else { g.lineWidth = Math.max(2, t / cs * px); g.strokeRect(x, y, w, h); }
  g.globalAlpha = 1;
  const size = [0, 1].map(k => Math.max(0, Math.abs(b[k] - a[k]) - (block ? 0 : t)));
  if (size[0] > 0 || size[1] > 0) says([Math.min(a[0], b[0]), Math.min(a[1], b[1])], [Math.max(a[0], b[0]), Math.min(a[1], b[1])], `${fmtM(size[0])} × ${fmtM(size[1])} m${block ? '' : ' inside'}`);
}

/* ---------- clicks that are not drags ---------- */
// a lump painted in an earlier version is no wall that can be pulled about
function lumpClicked(at) {
  const cs = state.grid.cellSize, x = Math.floor(at[0] / cs), y = Math.floor(at[1] / cs), list = lumpAt(x, y), was = state;
  if (!list.length || !wallLines().length) return false;
  toastAct('This was painted, not drawn, so it has no corners to pull.', 'Take it away', () => { if (state !== was || !lumpAt(x, y).length) return; pushUndo(); clearLump(lumpAt(x, y)); wallsChanged(); });
  return true;
}
function wireShape() {
  $('#canvasWrap').addEventListener('contextmenu', e => {
    if (e.target !== cv || ui.mode !== 'arrange' || wt.on || !wallPicked()) return;
    const at = metresAt(e), c = cornerNear(at), l = wallAtPoint(at);
    if (!c && l !== wallPicked()) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (c) removeCorner(c.l, c.k); else addCorner(l, alongLine(l, at).s);
  }, true);
  $('#paintWall').addEventListener('click', () => startWall());
  for (const [id, kind] of [['#paintRoom', 'room'], ['#roomWalls', 'room'], ['#paintBlock', 'block'], ['#roomBlock', 'block']]) $(id).addEventListener('click', () => startBox(kind));
}
wireShape();
