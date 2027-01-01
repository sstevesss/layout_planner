/* ===================== A QUARTER TURN, WHERE IT SITS =====================
   Turn and R turn a thing about its own middle, and several about the middle of them all, exactly: nothing is pulled onto the grid. It is only
   moved, and no further than it has to be, to stay on the drawing and out of a wall it was clear of, and then that is said. Anything else
   in its way is said and left to the person. Pressed again it goes on from where it first stood, so four presses bring it back exactly. */
let turnedLast = null;   // { ids, from: the things as they stood, at: what they turn about, in squares, by: degrees so far, now: how they were left }
const standsAs = i => { const t = typeOf(i); return [i.id, i.x, i.y, i.r, i.m ? [i.m.x, i.m.y, i.m.a || 0] : 0, t.rev || 0, t.size || 0, state.grid.cellSize]; };
const asStood = i => ({ ...i, m: i.m ? { ...i.m } : undefined });
const centreOf = its => { const [a, b, c, d] = roundAll(its); return [(a + c) / 2, (b + d) / 2]; };

// the squares of a thing at a place that are in a wall, or where there is no floor
function offFloorAt(i, p) {
  const t = typeOf(i), { cols, rows } = state.grid, cells = solidCells(), lines = wallAreas();
  const body = takenUp({ t, ro: shapeOf(i, p), x: p.x, y: p.y, off: offSquares(i, t, p) }, wallStops(null)).body;
  return body.at.filter(([x, y]) => {
    if (x < 0 || y < 0 || x >= cols || y >= rows) return false;
    const k = y * cols + x;
    return !cells[k] || (cells[k] === 2 && (!lines || !lines.has(k) || meetIn(body, lines.get(k), x, y)));
  });
}
const shiftPlaces = (places, by) => { const cs = state.grid.cellSize; return by[0] || by[1] ? places.map(([i, p]) => { const q = { ...i, ...p, m: p.m, placed: true }, [x, y] = middleOf(q); return [i, placeAtAngle(i, x + by[0] * cs, y + by[1] * cs, angleOf(q))]; }) : places; };
// The least these can all move to have none of `keep` (ids) in a wall or off the floor: [dx, dy] in squares, or null. Never through a wall
function outOfWalls(places, keep) {
  const held = places.filter(([i]) => keep.has(i.id)), ok = by => shiftPlaces(held, by).every(([i, p]) => !offFloorAt(i, p).length);
  if (!held.length || ok([0, 0])) return [0, 0];
  const { cols, rows } = state.grid, cells = solidCells(), all = places.map(([i, p]) => roundAt(i, p)), [x0, y0, x1, y1] = [0, 1].map(k => Math.min(...all.map(b => b[k]))).concat([2, 3].map(k => Math.max(...all.map(b => b[k]))));
  const far = Math.max(x1 - x0, y1 - y0) / 2 + 1, mids = held.map(([i, p]) => middleOf({ ...i, ...p, m: p.m, placed: true }).map(v => v / state.grid.cellSize));
  // a side of them on a line of the grid, where painted walls end
  const steps = (lo, hi, most) => { const out = new Set([0]); for (const v of held.flatMap(([i, p]) => { const b = roundAt(i, p); return most === cols ? [b[0], b[2]] : [b[1], b[3]]; })) for (let n = Math.ceil(v - far); n <= v + far; n++) out.add(Math.round((n - v) * 1e6) / 1e6); return [...out].filter(s => lo + s >= -1e-6 && hi + s <= most + 1e-6); };
  const ys = steps(y0, y1, rows), tries = steps(x0, x1, cols).flatMap(x => ys.map(y => [Math.hypot(x, y), x, y])).filter(q => q[0] <= far).sort((a, b) => a[0] - b[0]);
  const through = by => mids.some(([x, y]) => { const n = Math.ceil(Math.hypot(...by) * 4); for (let k = 0; k <= n; k++) { const X = Math.floor(x + by[0] * k / n), Y = Math.floor(y + by[1] * k / n); if (cells[Y * cols + X] === 2) return true; } return false; });
  const clear = tries.find(([, x, y]) => !through([x, y]) && ok([x, y]));
  if (!clear) return null;
  // a wall that is a line has its side anywhere: back to where it just touches
  let lo = 0, hi = 1;
  for (let n = 0; n < 12; n++) { const s = (lo + hi) / 2; if (ok([clear[1] * s, clear[2] * s])) hi = s; else lo = s; }
  return (hi > 0.998 ? 1 : hi) === 1 ? [clear[1], clear[2]] : [clear[1] * hi, clear[2] * hi];
}
// what is wrong with these now that was not before, in words
const amissWith = ids => errorsOf(checkLayout()).filter(e => e.ids.some(id => ids.has(id))).map(e => e.text);
function sayTurned(its, before, moved = '') {
  const more = amissWith(new Set(its.map(i => i.id))).filter(w => !before.includes(w));
  if (moved || more.length) toast([moved, more[0], more.length > 1 && `${more.length - 1} more to look at.`].filter(Boolean).join(' '));
}

// The point things turn about, marked while the round handle is pulled: a cross, so as not to look like a handle. x, y in points
function drawPivot(G, x, y) {
  G.save(); G.setLineDash([]); G.globalAlpha = 1; G.lineCap = 'round';
  for (const [wide, colour] of [[6, '#fff'], [2.5, '#2e5eaa']]) { G.lineWidth = wide; G.strokeStyle = colour; G.beginPath(); G.moveTo(x - 8, y); G.lineTo(x + 8, y); G.moveTo(x, y - 8); G.lineTo(x, y + 8); G.stroke(); }
  G.restore();
}

function rotateSelected() {
  const chose = (selectedItems().length ? selectedItems() : [instById(ui.selected)].filter(Boolean)), loose = chose.filter(i => !i.placed), on = chose.filter(i => i.placed);
  // doors and windows belong to their wall: with other things chosen too, they stay in it
  const able = on.filter(canTurn), its = able.length ? able : on.filter(i => typeOf(i).rotate !== false || lineOf(i)), stay = on.length - its.length;
  if (!its.length) {
    const aside = loose.filter(i => getRots(typeOf(i)).length > 1);
    if (aside.length) { pushUndo(); aside.forEach(i => putAt(i, i.x, i.y, (i.r + 1) % getRots(typeOf(i)).length)); refreshAll(); }
    else if (on.length) toast(`${on.length > 1 ? 'These' : nameOf(on[0])} can’t be turned`);
    return;
  }
  if (its.length === 1 && !lineOf(its[0]) && !tiltOf(its[0]) && getRots(typeOf(its[0])).length < 2) return;   // a square looks the same
  const ids = its.map(i => i.id), now = l => JSON.stringify(l.map(standsAs)), again = turnedLast && turnedLast.ids.join() === ids.join() && turnedLast.now === now(its) ? turnedLast : null;
  const from = again ? again.from : its.map(asStood), at = again ? again.at : its.length > 1 ? centreOf(from) : null, by = (again ? again.by : 0) + 90, { cols, rows } = state.grid;
  const live = l => l.map(([i, p]) => [instById(i.id), p]), back = by % 360 === 0;
  let places, say = '';
  if (!able.length) {   // one in a wall: to open to its other side, or the next way round on the squares of a painted wall
    places = from.map(i => {
      if (lineOf(i)) return [i, placeAtAngle(i, ...middleOf(i), angleOf(i) + by * 2)];
      if (tiltOf(i)) return [i, placeAtAngle(i, ...middleOf(i), angleOf(i) + by)];
      const rots = getRots(typeOf(i)), r = (i.r + by / 90) % rots.length, a = rots[i.r], b = rots[r];
      return [i, fitsDrawing(i, r) ? { ...onDrawing(i, Math.floor(i.x + (a.w - b.w) / 2), Math.floor(i.y + (a.h - b.h) / 2), r), r } : { x: i.x, y: i.y, r: i.r }];
    });
  } else if (back) places = from.map(i => [i, { x: i.x, y: i.y, r: i.r, ...(i.m ? { m: i.m } : {}) }]);
  else {
    places = at ? turnedAbout(from, at, by) : from.map(i => [i, placeAtAngle(i, ...middleOf(i), angleOf(i) + by)]);
    const all = places.map(([i, p]) => roundAt(i, p)), edge = [[0, cols], [1, rows]].map(([k, most]) => { const lo = Math.min(...all.map(b => b[k])), hi = Math.max(...all.map(b => b[k + 2])); return hi - lo > most + 1e-6 ? null : lo < -1e-6 ? -lo : hi > most + 1e-6 ? most - hi : 0; });
    if (edge.includes(null)) return toast(its.length > 1 ? 'There is no room on the drawing to turn them all together' : 'There is no room on the drawing to turn it. Make the drawing bigger first');
    places = shiftPlaces(places, edge);
    // in no wall it was clear of before
    const keep = new Set(from.filter(i => !byHand(i) && !offFloorAt(i, i).length).map(i => i.id)), off = outOfWalls(places, keep) || [0, 0], far = [edge[0] + off[0], edge[1] + off[1]];
    places = shiftPlaces(places, off);
    const m = Math.hypot(...far) * state.grid.cellSize;
    if (m > 0.005) say = `Turned, and moved ${fmtM(Math.round(m * 100) / 100)} m to ${off[0] || off[1] ? 'keep clear of the wall' : 'stay on the drawing'}.`;
  }
  places = live(places);
  if (state.settings.strictDrops && !placesFit(places)) return toast(`${its.length > 1 ? 'They don’t' : 'It doesn’t'} fit that way round, and View is set to only allow drops that fit`);
  const before = amissWith(new Set(ids));
  pushUndo();
  places.forEach(([i, p]) => putPlace(i, p));
  turnedLast = { ids, from, at, by: by % 360, now: now(places.map(([i]) => i)) };
  ui.lastMoved = Date.now();
  refreshAll();
  if (stay) say = [say, `${stay > 1 ? `${stay} of them can’t` : 'One of them can’t'} be turned with the rest, and stayed.`].filter(Boolean).join(' ');
  sayTurned(places.map(([i]) => i), before, say);
}
