/* ===================== GATES IN FENCES =====================
   A gate is a door that belongs in a fence: placement 'wall' like the others, so it snaps, moves, turns and is walked and driven through
   just as they are. Here is what differs: how it is drawn, and what is said when a door is put in a fence or a gate in a wall.
   Nothing new is saved. A version without gates sees an opening in a wall with a name, and shows it as a door */
const GATES = ['gate', 'vehicleGate'];
const isGate = t => !!t && GATES.includes(t.libraryKey);
const wallWord = t => (isGate(t) ? 'a fence' : 'a wall');
// where the gates among these stand in fence l, in metres along it: [from, to]
const gateGaps = (items, l) => items.filter(o => isGate(o.t)).map(o => lineOf(o.it, { x: o.x, y: o.y, r: Math.max(0, getRots(o.t).indexOf(o.ro.base || o.ro)), m: o.m })).filter(d => d && d.l === l).map(d => [d.s - d.half, d.s + d.half]).sort((p, q) => p[0] - q[0]);
// the squares a door or gate opens: its own, and those of the wall line it stands in. A line drawn along the edge of two rows of squares takes in both
function openedSquares(o) {
  const own = o.ro.cells.map(([x, y]) => [o.x + x, o.y + y]), d = lineOf(o.it, { x: o.x, y: o.y, r: Math.max(0, getRots(o.t).indexOf(o.ro.base || o.ro)), m: o.m }), { cols, cellSize } = state.grid;
  return d ? own.concat(outlineSquares(lineStrip(d.l, d.s - d.half, d.s + d.half, d.l.t, cellSize), state.grid).map(k => [k % cols, Math.floor(k / cols)])) : own;
}
// a gate, or anything whose squares are all under a fence
let fenceKept = null;
function opensOutdoors({ t, ro, x, y }) {
  if (isGate(t)) return true;
  const grid = state.grid, fences = wallLines().filter(l => l.fence);
  if (!fences.length) return false;
  if (!fenceKept || fenceKept.grid !== grid || fenceKept.ver !== ui.baseVer) fenceKept = { grid, ver: ui.baseVer, on: new Set(fences.flatMap(l => outlineSquares(lineOutline(l), grid))) };
  return ro.cells.every(([a, b]) => fenceKept.on.has((y + b) * grid.cols + x + a));
}

/* ---------- drawn ---------- */
// which way the front of a thing faces, as [x, y]
function frontWay(ro, tilt = 0) {
  const at = ro.access;
  if (!at.length) return [0, 1];
  const v = [at.reduce((s, c) => s + c[0] + 0.5, 0) / at.length - ro.w / 2, at.reduce((s, c) => s + c[1] + 0.5, 0) / at.length - ro.h / 2];
  return tilt ? turnPoint(v, [0, 0], tilt) : v;
}
// From a to b in squares: a post at each end. One for people swings to its front, one for vehicles slides along
function drawGate(G, px, a, b, front, slides) {
  const [x0, y0] = a.map(v => v * px), [x1, y1] = b.map(v => v * px), n = Math.hypot(x1 - x0, y1 - y0) || 1, u = [(x1 - x0) / n, (y1 - y0) / n];
  const k = front[0] * -u[1] + front[1] * u[0] < 0 ? -1 : 1, v = [-u[1] * k, u[0] * k], at = (s, d) => [x0 + u[0] * s + v[0] * d, y0 + u[1] * s + v[1] * d];
  const mp = markPx(px), r = Math.max(3, Math.min(6, mp * 0.2)), thin = Math.max(1, mp * 0.06);
  G.save();
  G.strokeStyle = '#0369a1'; G.lineCap = 'butt';
  G.globalAlpha = 0.6; G.lineWidth = thin; G.setLineDash([Math.max(3, mp * 0.2), Math.max(2, mp * 0.15)]);
  G.beginPath();
  if (slides) { G.moveTo(...at(0, 0)); G.lineTo(...at(n, 0)); }
  else { const from = Math.atan2(v[1], v[0]), to = Math.atan2(u[1], u[0]); G.arc(x0, y0, n, from, to, k > 0); }
  G.stroke();
  G.globalAlpha = 1; G.setLineDash([]); G.lineWidth = thin * 2;
  G.beginPath();
  if (slides) {   // partly open, with an arrow the way it goes
    const d = r + thin * 2, tip = Math.max(4, Math.min(n * 0.12, mp * 0.4)), end = n * 0.6;
    G.moveTo(...at(0, d)); G.lineTo(...at(end, d));
    G.moveTo(...at(tip, d + tip * 0.6)); G.lineTo(...at(0, d)); G.lineTo(...at(tip, d - tip * 0.6));
  } else { G.moveTo(...at(0, 0)); G.lineTo(...at(0, n)); }
  G.stroke();
  G.fillStyle = '#374151';
  for (const [x, y] of [at(0, 0), at(n, 0)]) { G.save(); G.translate(x, y); G.rotate(Math.atan2(u[1], u[0])); G.fillRect(-r, -r, 2 * r, 2 * r); G.restore(); }
  G.restore();
}

/* ---------- a door in a fence, a gate in a wall ----------
   Either works, and stays. It is said once, when it is put there, with a button that changes it */
// what it stands in that is not the usual: 'fence', 'wall', or '' when all is well
function openingAmiss(it) {
  if (!it || !it.placed || !inWallKind(it)) return '';
  const d = lineOf(it), gate = isGate(typeOf(it)), { cols, rows } = state.grid;
  if (d) return d.l.fence ? (gate ? '' : 'fence') : gate ? 'wall' : '';
  return gate && cellsOf(it).every(([x, y]) => x >= 0 && y >= 0 && x < cols && y < rows && floorUnder(y * cols + x) === 2) ? 'wall' : '';
}
// `was`: what openingAmiss said before the move, so that one that only slides along is left in peace
function sayOpenings(its, was = '') {
  const list = its.filter(i => { const is = openingAmiss(i); return is && is !== was; });
  if (!list.length) return;
  const where = openingAmiss(list[0]), panes = list.filter(i => !isDoor(typeOf(i))), doors = list.filter(i => !panes.includes(i)), now = state;
  if (!doors.length) return toast(`${nameOf(panes[0])} is in a fence. It does no harm, but a fence is seen through anyway.`);
  const one = doors.length === 1, to = where === 'fence' ? 'gate' : 'door';
  toastAct(`${one ? nameOf(doors[0]) + ' is' : doors.length + (to === 'gate' ? ' doors are' : ' gates are')} in a ${where}. It works, but a ${to} is more usual there.`, one ? `Make it a ${to}` : `Make them ${to}s`, () => {
    const left = doors.filter(i => state === now && state.instances.includes(i) && openingAmiss(i) === where);
    if (!left.length) return;
    pushUndo(); left.forEach(i => swapOpening(i, to)); refreshAll();
  });
}
// the same opening, as wide and in the same place, as a gate or as a door
function swapOpening(it, to) {
  const t = typeOf(it), wide = realSize(t)?.w ?? 2 * halfOpening(it), at = middleOf(it), deg = angleOf(it), inLine = !!lineOf(it);
  const p = LIBRARY.find(q => q.key === (to === 'gate' ? (wide < 2 ? 'gate' : 'vehicleGate') : wide < 1.6 ? 'pedestrian' : wide < 3 ? 'doubleDoor' : 'roller'));
  const old = LIBRARY.find(q => q.key === t.libraryKey), own = !old || t.name.replace(/ \d+$/, '') !== old.name;   // a name someone gave it stays
  const made = libType(p, wide, p.d, 1, own ? t.name : uniqueName(p.name));
  if (state.instances.filter(i => i.typeId === t.id).length === 1) Object.assign(t, { ...made, id: t.id, note: t.note, rev: (t.rev || 0) + 1 });   // jobs that go by it still do
  else { t.qty = Math.max(0, t.qty - 1); state.types.push(made); it.typeId = made.id; }
  if (inLine) putAtAngle(it, ...at, deg, true);
}
// a gate in the hand, from a fence that is chosen
function gateInHand() {
  takeFromShelf('gate');
  toast('Now click the fence. A wider gate, for vehicles, is at the top of Things. Esc puts it back.');
}
