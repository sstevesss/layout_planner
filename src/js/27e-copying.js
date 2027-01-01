/* ===================== COPYING, A BOX ROUND SEVERAL, AND THE RIGHT-CLICK MENU =====================
   Everything here can also be done with the buttons above the floor; nobody has to know a shortcut. */
let clip = null;        // { cellSize, items: [{ type, it }], last }: what was copied, and where it last went
let lastCopied = null;  // [from, to] ids of the last copy made, so that the next one keeps the same spacing
let mouseCell = null;   // the square under the mouse, while it is over the floor

/* ---------- where a copy goes ---------- */
const roundOf = items => {
  const all = items.map(i => { const b = bodyBox(i, i.r); return [i.x + b.x0, i.y + b.y0, i.x + b.x1, i.y + b.y1]; });
  return { x0: Math.min(...all.map(b => b[0])), y0: Math.min(...all.map(b => b[1])), x1: Math.max(...all.map(b => b[2])), y1: Math.max(...all.map(b => b[3])) };
};
// The squares that can be got to from where this stands without crossing a wall: its room, its building or the open
// ground. null when there is no saying (a door or window, or nothing of it on the floor)
function roomOf(it, solid) {
  const { cols, rows, cells } = state.grid, open = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows && cells[y * cols + x] !== 0 && cells[y * cols + x] !== 2 && !solid.has(y * cols + x);
  if (typeOf(it).placement === 'wall') return null;
  const todo = cellsOf({ ...it, placed: true }).filter(([x, y]) => open(x, y)), seen = new Set(todo.map(([x, y]) => y * cols + x));
  while (todo.length) {
    const [x, y] = todo.pop();
    for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (open(a, b) && !seen.has(b * cols + a)) { seen.add(b * cols + a); todo.push([a, b]); }
  }
  return seen.size ? seen : null;
}
// What a place for another set of these has to be tested against, worked out once for the many places tried
function copySearch(items) {
  const { cols } = state.grid, solid = new Set(), body = new Set(), taken = new Set();
  const key = ([x, y]) => y * cols + x;
  for (const it of state.instances.filter(i => i.placed)) {
    const t = typeOf(it);
    for (const c of cellsOf(it)) {
      body.add(key(c));
      // a partition or column stands in the way like a wall; a doorway does not
      if (t.layer === 'building' && t.placement !== 'wall' && !byHand(items[0])) solid.add(key(c));
    }
    for (const kind of ['access', 'danger']) for (const c of cellsOf(it, kind)) taken.add(key(c));
  }
  const rooms = items.map(it => roomOf(it, solid));
  return { items, rooms, body, taken, shapes: items.map(it => cellsOf(putAt({ ...it, placed: true }, 0, 0, it.r))) };
}
// Would another set of them go there, moved by dx,dy? Their kinds must be in the project.
// `any`: it need only be clear of other things and exclusion zones, and in the same room
function copiesFit(q, dx, dy, any) {
  const { cols, rows, cells } = state.grid, { items } = q;
  for (let n = 0; n < items.length; n++) {
    const it = items[n], inWall = typeOf(it).placement === 'wall', room = q.rooms[n];
    for (const [sx, sy] of q.shapes[n]) {
      const x = sx + it.x + dx, y = sy + it.y + dy, k = y * cols + x;
      if (x < 0 || y < 0 || x >= cols || y >= rows || q.body.has(k)) return false;
      if (inWall ? cells[k] !== 2 : room ? !room.has(k) : cells[k] === 2) return false;
      if (!inWall && (q.taken.has(k) || (!any && cells[k] !== 1))) return false;
    }
  }
  const news = items.map(i => putAt({ ...i, id: uid(), placed: true }, i.x + dx, i.y + dy, i.r)), was = state.instances;
  state.instances = was.concat(news);
  try {
    if (!any && news.length === 1) { news[0].placed = false; const can = canPlace(news[0].id, news[0].x, news[0].y, news[0].r); news[0].placed = true; if (!can) return false; }
    const ids = new Set(news.map(i => i.id));
    return !errorsOf(checkLayout()).some(e => (!any || /^(overlap|danger|reach-in|reach-out)/.test(e.code)) && e.ids.some(id => ids.has(id)));
  } finally { state.instances = was; }
}
// The nearest free place for all of it: beside them along the row first, then anywhere in the room. None: null
function besideThem(items, first = []) {
  const q = copySearch(items), b = roundOf(items), w = b.x1 - b.x0 + 1, h = b.y1 - b.y0 + 1, room = Math.ceil(3 / state.grid.cellSize), { cols, rows } = state.grid;
  const across = [[1, 0], [-1, 0]], down = [[0, 1], [0, -1]], side = items.length === 1 && tiltOf(items[0]) ? sideWay(items[0], angleOf(items[0])) === 90 : items[0].r % 2, ways = side ? down.concat(across) : across.concat(down);   // one at an angle: at its side
  const near = first.concat(ways.flatMap(([sx, sy]) => Array.from({ length: room + 1 }, (_, gap) => [sx * (w + gap), sy * (h + gap)])));
  const far = [];
  for (let dy = -b.y0; dy < rows - b.y1; dy++) for (let dx = -b.x0; dx < cols - b.x1; dx++) far.push([dx, dy]);
  far.sort((p, o) => p[0] * p[0] + p[1] * p[1] - o[0] * o[0] - o[1] * o[1]);
  return firstFit(q, near.concat(far));
}
// The first of these places with nothing wrong with it, or failing that the first that is at least clear: [dx, dy, poor]
function firstFit(q, tries) {
  for (const poor of [false, true]) {
    const until = performance.now() + 500;   // each look has its own time, so a slow first one does not lose the second
    for (const [dx, dy] of tries) {
      if (performance.now() > until) break;
      if (copiesFit(q, dx, dy, poor)) return [dx, dy, poor];
    }
  }
  return null;
}
// where it was asked for, or the free place closest by, within about its own size
function freeNear(items, by) {
  const q = copySearch(items), b = roundOf(items), far = Math.max(b.x1 - b.x0, b.y1 - b.y0) + 2, tries = [];
  // the room is the one asked for, wherever the copied things were
  const there = items.map(i => roomOf(putAt({ ...i }, i.x + by[0], i.y + by[1], i.r), new Set()));
  q.rooms = there;
  for (let dy = -far; dy <= far; dy++) for (let dx = -far; dx <= far; dx++) tries.push([by[0] + dx, by[1] + dy]);
  const off = ([x, y]) => (x - by[0]) ** 2 + (y - by[1]) ** 2;
  return firstFit(q, tries.sort((p, o) => off(p) - off(o)));
}
const NO_ROOM = 'There is no free spot for a copy here, so it overlaps something. Drag it to where you want it.';
const POOR_ROOM = 'The only space left for the copy has a problem. See what needs attention, or drag it elsewhere.';
// The same step again, if the last copy is what is being copied now and has been moved to where it is wanted
function sameStep(items) {
  if (!lastCopied) return [];
  const [from, to] = lastCopied.map(instById);
  if (!from?.placed || !to?.placed || from.r !== to.r || !items.some(i => i.id === to.id)) return [];
  return [[to.x - from.x, to.y - from.y]];
}
function copyBeside(items) {
  const on = items.filter(i => i.placed), by = on.length ? besideThem(on, sameStep(on)) : null;
  if (on.length && (!by || by[2])) toast(by ? POOR_ROOM : NO_ROOM);
  return by ? new Map(items.map(i => [i, { x: i.x + by[0], y: i.y + by[1] }])) : copyPlaces(items);
}

/* ---------- copy, cut and paste ---------- */
const chosen = () => (selectedItems().length ? selectedItems() : [instById(ui.selected)].filter(Boolean)).filter(i => i.placed);
function copySelected(quiet) {
  const items = chosen();
  if (!items.length || ui.preview) return false;
  clip = { cellSize: state.grid.cellSize, items: items.map(it => ({ type: clone(typeOf(it)), it: clone(it) })), last: null, wishes: clone(wishesAbout(new Set(items.map(i => thingRef(i.id))))) };
  if (!quiet) toast(`Copied ${items.length === 1 ? nameOf(items[0]) : items.length + ' objects'}. Ctrl+V, or right-click the floor, to paste.`);
  return true;
}
function cutSelected() { if (copySelected(true)) askDelete(); }
const looks = t => JSON.stringify([t.name.replace(/ \d+$/, ''), t.cells, t.access || [], t.wall || [], t.danger || [], t.clear || null, t.placement || '', t.color]);
// the kind a copied thing belongs to on this floor: the same one, one just like it, or a new one
function kindHere(was) {
  let t = typeById(was.id);
  if (!t || looks(t) !== looks(was)) t = state.types.find(q => looks(q) === looks(was));
  if (!t) {
    t = { ...clone(was), id: uid(), qty: 0, zoneId: null, name: uniqueName(was.name) };
    state.types.push(t);
  }
  return t;
}
// `at`: the square to put it round. Without one it goes back where it was if that is free, or beside the last one
function pasteCopied(at) {
  if (ui.preview || ui.picking || ui.placing || ui.mode === 'traffic') return;
  if (!clip) return toast('Nothing has been copied yet');
  if (Math.abs(clip.cellSize - state.grid.cellSize) > 1e-9) return toast('That was copied from a drawing with a different size of square. Drag a new one from the list instead.');
  pushUndo();
  if (ui.mode !== 'arrange') setMode('arrange');
  const groups = new Map(), from = clip.last || clip.items.map(c => c.it);
  const news = clip.items.map(({ type, it }, k) => {
    const t = kindHere(type);
    t.qty++;
    if (it.group && !groups.has(it.group)) groups.set(it.group, uid());
    return putAt({ ...clone(it), id: uid(), typeId: t.id, placed: true, pinned: false, group: it.group ? groups.get(it.group) : null, label: it.label ? it.label + ' copy' : '' }, from[k].x, from[k].y, from[k].r);
  });
  let by = null, full = false, poor = false;
  if (at) {
    const b = roundOf(news);
    by = keepOnDrawing(news.map(it => ({ it })), at.x - Math.floor((b.x0 + b.x1) / 2), at.y - Math.floor((b.y0 + b.y1) / 2));
    if (!news.every(byHand)) { const free = freeNear(news, by); full = !free; poor = !!free?.[2]; by = free || by; }
  } else {
    by = besideThem(news, [[0, 0]]);
    full = !by; poor = !!by?.[2];
    by = by || keepOnDrawing(news.map(it => ({ it })), 1, 1);
  }
  news.forEach(i => putAt(i, i.x + by[0], i.y + by[1], i.r));
  state.instances.push(...news);
  copyWishes(new Map(news.map((n, k) => [thingRef(clip.items[k].it.id), thingRef(n.id)])), clip.wishes);
  selection = new Set(news.map(i => i.id));
  ui.selected = news[news.length - 1].id;
  if (at && news.length === 1) {   // a door turns to the wall it is put on
    const s = snapDraft(news[0].id, news[0].x, news[0].y, news[0].r);
    const to = onDrawing(news[0], s.x, s.y, s.r);
    putAt(news[0], to.x, to.y, s.r);
  }
  clip.last = news.map(({ x, y, r }) => ({ x, y, r }));
  refreshAll();
  if (full || poor) toast(full ? NO_ROOM : POOR_ROOM);
}
// with the keyboard: under the mouse if the floor there is empty, or else beside the last one
const pasteByKey = () => pasteCopied(mouseCell && inBounds(mouseCell) && !instanceAt(mouseCell) ? mouseCell : null);

/* ---------- a box round several ---------- */
// Dragging from empty floor. What the box touches is chosen as it grows; doors and windows only when there is nothing else.
// Looking closer at a bay, only what is in the bay, as with Select everything
function bandStart(e) {
  const f = cellAtF(e);
  ui.band = { a: f, b: f, from: { x: e.clientX, y: e.clientY }, id: e.pointerId, had: [...selection], on: false };
}
function bandMove(e) {
  const n = ui.band;
  if (!n.on && Math.hypot(e.clientX - n.from.x, e.clientY - n.from.y) < 5) return;
  n.on = true; n.b = cellAtF(e);
  const x0 = Math.min(n.a.x, n.b.x), x1 = Math.max(n.a.x, n.b.x), y0 = Math.min(n.a.y, n.b.y), y1 = Math.max(n.a.y, n.b.y);
  let hit = state.instances.filter(i => i.placed && inBay(i) && (!ui.layer || ui.layer === 'all' || (typeOf(i).layer || 'contents') === ui.layer)
    && cellsOf(i).some(([x, y]) => x < x1 && x + 1 > x0 && y < y1 && y + 1 > y0));
  if (hit.some(i => !byHand(i))) hit = hit.filter(i => !byHand(i));
  const groups = new Set(hit.map(i => i.group).filter(Boolean));
  const next = new Set([...n.had, ...hit.map(i => i.id), ...state.instances.filter(i => i.placed && groups.has(i.group) && inBay(i)).map(i => i.id)]);
  if (next.size !== selection.size || [...next].some(id => !selection.has(id))) {
    selection = next; ui.selected = [...next].pop() || null;
    updateSelTools();
  }
  render();
}
function bandEnd(cancel) {
  const n = ui.band;
  ui.band = null;
  if (!cancel && n.on) {
    const x0 = Math.min(n.a.x, n.b.x) - 0.5, x1 = Math.max(n.a.x, n.b.x) + 0.5, y0 = Math.min(n.a.y, n.b.y) - 0.5, y1 = Math.max(n.a.y, n.b.y) + 0.5;
    ui.bandBays = { key: [...selection].sort().join(), ids: state.zones.filter(z => { const b = bayBoxOf({ kind: 'zone', id: z.id }); return b && b.x >= x0 && b.x + b.w <= x1 && b.y >= y0 && b.y + b.h <= y1; }).map(z => z.id) };
    updateSelTools();
    const c = { x: Math.floor(n.a.x), y: Math.floor(n.a.y) }, z = !selection.size && !editing() && inBounds(c) && state.zones[state.grid.zones[c.y * state.grid.cols + c.x] - 1];
    if (z && ui.focus?.id !== z.id) saysPut(z.name, () => { if (zoneIndex(z.id)) { setEditing(true); openBayCard(z.id, false, false); } });
  }
  if (cancel) { selection = new Set(n.had); ui.selected = n.had[n.had.length - 1] || null; updateSelTools(); }
  render();
}
function drawBand() {
  if (!ui.band?.on) return;
  const { a, b, turn } = ui.band, x = Math.min(a.x, b.x) * PX, y = Math.min(a.y, b.y) * PX, w = Math.abs(a.x - b.x) * PX, h = Math.abs(a.y - b.y) * PX;
  g.save();
  g.fillStyle = 'rgba(46,94,170,.12)'; g.strokeStyle = '#2e5eaa'; g.lineWidth = 1.5;
  withTurn(g, 1, { x, y, w, h, turn }, () => { g.fillRect(x, y, w, h); g.strokeRect(x, y, w, h); });
  if (ui.band.words) {
    g.font = '600 13px Segoe UI, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const t = g.measureText(ui.band.words).width + 12;
    g.fillStyle = '#2e5eaa'; g.fillRect(x + w / 2 - t / 2, y + h / 2 - 11, t, 22);
    g.fillStyle = '#fff'; g.fillText(ui.band.words, x + w / 2, y + h / 2);
  }
  g.restore();
}

/* ---------- the right-click menu ---------- */
const MENU_KEYS = { rotate: 'R', pin: 'P', duplicate: 'Ctrl+D', aside: 'B', delete: 'Delete' };
let menuCell = null;
function menuItems(its) {
  const paste = ['paste', 'Paste here', 'Ctrl+V', !clip];
  if (!its.length) return [paste, ['all', 'Select everything', 'Ctrl+A', !state.instances.some(i => i.placed)], ['fit', 'Fit the drawing to the window', '']];
  const more = selActs(its).filter(([a]) => a !== 'deselect').map(([a, , words]) => [a, a === 'duplicate' ? (its.length > 1 ? 'Make another set beside them' : 'Make another beside it') : a === 'pin' && words === 'Pinned' ? 'Unpin' : a === 'favourite' ? 'Save to favourites' : words, MENU_KEYS[a] || '']);
  return [['copy', 'Copy', 'Ctrl+C'], ['cut', 'Cut', 'Ctrl+X'], paste, null, ...(its.length === 1 && canResize(its[0]) ? [['size', 'Size…', '']] : []), ...more, null, ['delete', 'Remove', 'Delete']];
}
function openCtxMenu(x, y, cell) {
  const el = $('#ctxMenu');
  menuCell = cell;
  el.innerHTML = menuItems(chosen()).map(m => m ? `<button type="button" role="menuitem" data-m="${m[0]}"${m[3] ? ' disabled' : ''}>${m[1]}${m[2] ? `<kbd>${m[2]}</kbd>` : ''}</button>` : '<hr>').join('');
  el.classList.remove('hidden');
  const r = el.getBoundingClientRect();
  el.style.left = Math.max(4, Math.min(x, innerWidth - r.width - 4)) + 'px';
  el.style.top = Math.max(4, Math.min(y, innerHeight - r.height - 4)) + 'px';
  el.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
}
const closeCtxMenu = () => $('#ctxMenu').classList.add('hidden');
const ctxOpen = () => !$('#ctxMenu').classList.contains('hidden');
const canMenu = () => ui.mode === 'arrange' && !ui.preview && !ui.picking && !ui.placing && !ui.bgTool && !modalOpen() && !tut;

function wireCopying() {
  const el = document.createElement('div');
  el.id = 'ctxMenu'; el.className = 'hidden'; el.setAttribute('role', 'menu'); el.setAttribute('aria-label', 'What to do here');
  document.body.appendChild(el);
  const run = { copy: () => copySelected(), cut: cutSelected, paste: () => pasteCopied(menuCell), all: selectAll, fit: fitZoom };
  el.addEventListener('click', e => {
    const m = e.target.closest('[data-m]')?.dataset.m;
    if (!m) return;
    closeCtxMenu();
    (run[m] || SEL_ACTIONS[m])();
  });
  el.addEventListener('contextmenu', e => e.preventDefault());
  $('#canvasWrap').addEventListener('contextmenu', e => {
    e.preventDefault();
    if (ui.mode === 'traffic') return trafficRightClick(e);
    if (!canMenu()) return;
    // a long press with a finger opens it too, and lets go of what was under the finger
    if (ui.drag) { ui.drag = null; }
    if (ui.band) bandEnd(true);
    const c = cellAt(e), id = instanceAt(c);
    if (!id) deselect();
    else if (!selection.has(id)) {
      const group = instById(id).group;
      selection = new Set(group ? state.instances.filter(i => i.group === group && i.placed).map(i => i.id) : [id]);
      ui.selected = id; updateSelTools(); render();
    }
    openCtxMenu(e.clientX, e.clientY, c);
  });
  window.addEventListener('pointerdown', e => { if (ctxOpen() && !el.contains(e.target)) closeCtxMenu(); }, true);
  window.addEventListener('wheel', e => { if (!el.contains(e.target)) closeCtxMenu(); }, { passive: true, capture: true });
  window.addEventListener('resize', closeCtxMenu);
  window.addEventListener('blur', closeCtxMenu);
  document.addEventListener('keydown', e => {
    if (ctxOpen()) {
      const all = [...el.querySelectorAll('button:not(:disabled)')], k = all.indexOf(document.activeElement);
      const to = { ArrowDown: k + 1, ArrowUp: k - 1, Home: 0, End: all.length - 1 }[e.key];
      if (to !== undefined) all[(to + all.length) % all.length]?.focus();
      else if (e.key === 'Escape' || e.key === 'Tab') closeCtxMenu();
      else if (e.key === 'Enter' || e.key === ' ') return;
      e.preventDefault(); e.stopPropagation();
      return;
    }
    if (ui.band && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return bandEnd(true); }
    // the menu key, for what is selected
    if ((e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) && canMenu() && chosen().length && !['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) {
      e.preventDefault();
      const b = roundOf(chosen()), r = cv.getBoundingClientRect();
      openCtxMenu(r.left + (b.x1 + 1) * ui.px, r.top + b.y0 * ui.px, null);
    }
  }, true);
  window.addEventListener('pointermove', e => {
    mouseCell = e.target === cv && e.pointerType !== 'touch' ? cellAt(e) : null;
    if (ui.band && e.pointerId === ui.band.id) bandMove(e);
  });
  window.addEventListener('pointerup', e => { if (ui.band && e.pointerId === ui.band.id) bandEnd(false); });
  window.addEventListener('pointercancel', e => { if (ui.band && e.pointerId === ui.band.id) bandEnd(true); });
}
wireCopying();
