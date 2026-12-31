/* ---------- where a new object goes, and telling people where it went ---------- */
// What SPOTS needs to know on top of buildP: which objects are doorways, and how much room to leave by one
function doorFacts(P) {
  P.doorReach = Math.max(1, Math.round(1 / state.grid.cellSize));
  state.types.forEach((t, k) => (P.types[k].doorway = t.placement === 'wall' && (!!t.passage || !!(t.access || []).length)));
  return P;
}
// Puts one waiting object in a sensible free spot. autoPlace (first free spot) is left for the examples and lessons
function smartPlace(id) {
  let at = null;
  // in the bay being looked at, and off the vehicle routes, if it can be
  for (const near of bayBox() ? [true, false] : [false]) for (const off of hasTraffic() ? [true, false] : [false]) {
    if (at) break;
    const P = doorFacts(buildP());
    if (near) keepInBay(P);
    if (off) keepOffRoutes(P);
    at = at || spots().spot(P, P.ids.indexOf(id));
  }
  if (!at) return false;
  putAt(instById(id), at.x, at.y, at.r).placed = true;
  return true;
}
// "against the top wall", "in the bottom left corner", "near the middle of the floor"
function spotWords(it) {
  const ro = getRots(typeOf(it))[it.r], { cols, rows, cells } = state.grid;
  const wall = (x, y) => x < 0 || y < 0 || x >= cols || y >= rows || cells[y * cols + x] === 0 || cells[y * cols + x] === 2;
  const touches = (dx, dy) => ro.cells.some(([x, y]) => !ro.set.has((x + dx) + ',' + (y + dy)) && wall(it.x + x + dx, it.y + y + dy));
  const v = touches(0, -1) ? 'top' : touches(0, 1) ? 'bottom' : '', h = touches(-1, 0) ? 'left' : touches(1, 0) ? 'right' : '';
  if (v && h) return `in the ${v} ${h} corner`;
  if (v || h) return `against the ${v || h} wall`;
  let x0 = cols, x1 = 0, y0 = rows, y1 = 0;
  cells.forEach((c, k) => { if (c === 1) { const x = k % cols, y = (k - x) / cols; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); } });
  const third = (at, lo, hi, a, b) => at < lo + (hi - lo) / 3 ? a : at > hi - (hi - lo) / 3 ? b : '';
  const where = [third(it.y + ro.h / 2, y0, y1, 'top', 'bottom'), third(it.x + ro.w / 2, x0, x1, 'left', 'right')].filter(Boolean).join(' ');
  return where ? `near the ${where} of the floor` : 'in the middle of the floor';
}
const byHand = it => typeOf(it).placement === 'wall' || typeOf(it).layer === 'building';
const listNames = items => [...new Set(items.map(kindOf))].map(n => { const k = items.filter(i => kindOf(i) === n).length; return k > 1 ? `${k} × ${n}` : n; }).join(', ');
// Things that would have fitted if they need not be against a wall. Worked out when they are added, as it takes a moment
function noWallLeft(it) {
  const P = doorFacts(buildP());
  return spots().wantsWall(P, P.ids.indexOf(it.id));
}
// Why these are waiting under Put aside
function waitingWords(items) {
  const own = items.filter(byHand), wall = items.filter(i => !byHand(i) && ui.noWall?.has(i.id)), full = items.filter(i => !byHand(i) && !wall.includes(i)), out = [];
  if (wall.length) out.push(`${listNames(wall)} must stand against a wall, and there is no free stretch of wall left for ${wall.length > 1 ? 'them, so they are' : 'it, so it is'} waiting under Put aside.`);
  if (full.length) out.push(`${listNames(full)} did not fit on the floor, so ${full.length > 1 ? 'they are' : 'it is'} waiting under Put aside.`);
  if (own.length) out.push(`${listNames(own)} ${own.length > 1 ? 'are' : 'is'} waiting under Put aside: you place doors, windows and other building parts yourself.`);
  return out.join(' ');
}
// Select and light up what has just gone on the floor, and say where. Returns the words for the message
function showAdded(placed, waiting) {
  ui.noWall = new Set([...(ui.noWall || [])].concat(waiting.filter(i => !byHand(i) && noWallLeft(i)).map(i => i.id)));
  // anything still waiting from before stays in the note
  const ids = [...new Set((ui.addNote ? ui.addNote.ids : []).concat(waiting.map(i => i.id)))].filter(id => instById(id) && !instById(id).placed);
  ui.addNote = ids.length ? { ids } : null;
  if (placed.length) {
    const last = placed[placed.length - 1];
    if (ui.mode === 'arrange' && !ui.preview) { ui.selected = last.id; selection = new Set([last.id]); }
    flashItems(placed.map(i => i.id));
  }
  if (!placed.length) return waitingWords(waiting);
  const where = [...new Set(placed.map(spotWords))], one = placed.length === 1;
  // "1 of 2 Bike added" when the rest of the same kind are waiting
  const same = waiting.filter(i => kindOf(i) === kindOf(placed[0])).length,
    what = same && placed.every(i => kindOf(i) === kindOf(placed[0])) ? `${placed.length} of ${placed.length + same} ${kindOf(placed[0])}` : listNames(placed);
  // it passed the same checks as a drag would, but walking there is a separate one: say so at once
  const P = buildP(), shut = core.evaluate(P).unreachable.map(i => instById(P.ids[i])).filter(i => placed.includes(i));
  return (shut.length ? `Nobody can walk to ${listNames(shut)} there: move it, or check the list. ` : '') + `${what} added${where.length === 1 ? ' ' + where[0] : ', now highlighted'}. Drag ${one ? 'it' : 'them'} to move ${one ? 'it' : 'them'}.`
    + (waiting.length ? ' ' + waitingWords(waiting) : '');
}
let flashTimer = null;
function flashItems(ids) {
  ui.flash = ids;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => { ui.flash = null; render(); }, 3000);
  // after the caller has drawn: bring the last one into view if the floor is zoomed in past it
  setTimeout(() => {
    const it = instById(ids[ids.length - 1]), wrap = $('#canvasWrap');
    if (!it || !it.placed) return;
    const ro = getRots(typeOf(it))[it.r], x = it.x * ui.px, y = it.y * ui.px;
    const v = wrap.getBoundingClientRect(), r = cv.getBoundingClientRect(), left = v.left - r.left, top = v.top - r.top;   // the part of the floor in view
    if (x < left || y < top || x + ro.w * ui.px > left + wrap.clientWidth || y + ro.h * ui.px > top + wrap.clientHeight)
      lookTo(x + ro.w * ui.px / 2, y + ro.h * ui.px / 2);
  }, 0);
}
function drawFlash() {
  if (!ui.flash || ui.preview) return;
  g.save();
  g.setLineDash([]);
  g.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--on').trim();
  for (const it of state.instances) {
    if (!it.placed || !ui.flash.includes(it.id)) continue;
    const [x0, y0, x1, y1] = roundOfItem(it), at = [x0 * ui.px - 6, y0 * ui.px - 6, (x1 - x0) * ui.px + 12, (y1 - y0) * ui.px + 12];
    g.globalAlpha = 0.3; g.lineWidth = 9; g.strokeRect(...at);
    g.globalAlpha = 1; g.lineWidth = 2; g.strokeRect(...at);
  }
  g.restore();
}
// The amber note above the floor for things that are waiting. It goes when they have been placed or it is closed
function renderPlaceNote() {
  const el = $('#placeNote'), note = ui.addNote;
  const left = note ? note.ids.map(instById).filter(i => i && !i.placed) : [];
  if (note && !left.length) ui.addNote = null;
  // one that is in the hand is not waiting, and the floor does not jump as the note comes and goes
  el.classList.toggle('hidden', !left.some(i => i.id !== ui.placing?.id) || !!ui.preview);
  if (!left.length) return;
  $('#placeNoteText').textContent = waitingWords(left);
  $('#placeRoom').classList.toggle('hidden', !left.some(i => !byHand(i)));
  $('#placeByHand').textContent = left.length > 1 ? `Place ${nameOf(left[0])} by hand` : 'Place it by hand';
}
function placeByHand() {
  const it = ui.addNote && ui.addNote.ids.map(instById).find(i => i && !i.placed);
  if (!it) return;
  ui.selected = it.id;
  startPlacing(it.typeId);
  if (ui.placing) { ui.placing.id = it.id; toast(`Click the floor to put ${nameOf(it)} down. R turns it.`); }
}
// The note's Make room button: moves one or two other things for each one waiting. One Undo puts it all back
function makeRoomNow() {
  const waiting = (ui.addNote ? ui.addNote.ids : []).map(instById).filter(i => i && !i.placed && !byHand(i));
  if (!waiting.length) return;
  const before = undoEntry(), moved = new Set(), done = [], end = Date.now() + 4000;
  for (const it of waiting) {
    if (smartPlace(it.id)) { done.push(it); continue; }
    if (Date.now() > end) break;
    const P = doorFacts(buildP());
    keepOffRoutes(P);
    P.instances.forEach((o, k) => (o.fixed = !!instById(P.ids[k]).group));
    const got = spots().makeRoom(P, P.ids.indexOf(it.id), Math.max(300, (end - Date.now()) / 2));
    if (!got) continue;
    got.forEach((m, k) => { const o = instById(P.ids[m.i]); putAt(o, m.x, m.y, m.r).placed = true; if (k) moved.add(o.id); });
    done.push(it);
  }
  if (!done.length) return toast('No room could be made by moving one or two things. Try Find better layouts, which may move everything.');
  pushUndoEntry(before);
  const others = [...moved].filter(id => !done.some(i => i.id === id)).map(instById), left = waiting.filter(i => !i.placed);
  lastStarterMessage = '';
  refreshAll();
  flashItems([...others, ...done].map(i => i.id));
  toast(`${listNames(done)} ${done.length > 1 ? 'are' : 'is'} on the floor now${others.length ? `. Moved to make room: ${others.map(nameOf).join(', ')}` : ''}.` + (left.length ? ` Still waiting: ${listNames(left)}.` : ''), { label: 'Undo', run: undo });
}
