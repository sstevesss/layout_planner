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
// would another set of these fit, moved by dx,dy? Their kinds must be in the project
function copiesFit(items, dx, dy) {
  const [x, y] = keepOnDrawing(items.map(it => ({ it })), dx, dy);
  if (x !== dx || y !== dy) return false;
  const news = items.map(i => ({ ...i, id: uid(), x: i.x + dx, y: i.y + dy, placed: true })), was = state.instances;
  state.instances = was.concat(news);
  try {
    if (news.length === 1) { news[0].placed = false; return canPlace(news[0].id, news[0].x, news[0].y, news[0].r); }
    const bad = new Set(errorsOf(checkLayout()).flatMap(i => i.ids));
    return !news.some(i => bad.has(i.id));
  } finally { state.instances = was; }
}
// The nearest place beside them where all of it fits: along the row first. No place found: null
function besideThem(items, first = []) {
  const b = roundOf(items), w = b.x1 - b.x0 + 1, h = b.y1 - b.y0 + 1, room = Math.ceil(3 / state.grid.cellSize), stop = performance.now() + 250;
  const across = [[1, 0], [-1, 0]], down = [[0, 1], [0, -1]], ways = items[0].r % 2 ? down.concat(across) : across.concat(down);
  for (const [dx, dy] of first) if (copiesFit(items, dx, dy)) return [dx, dy];
  for (const [sx, sy] of ways)
    for (let gap = 0; gap <= room; gap++) {
      if (performance.now() > stop) return null;
      const dx = sx * (w + gap), dy = sy * (h + gap);
      if (copiesFit(items, dx, dy)) return [dx, dy];
    }
  return null;
}
// The same step again, if the last copy is what is being copied now and has been moved to where it is wanted
function sameStep(items) {
  if (!lastCopied) return [];
  const [from, to] = lastCopied.map(instById);
  if (!from?.placed || !to?.placed || from.r !== to.r || !items.some(i => i.id === to.id)) return [];
  return [[to.x - from.x, to.y - from.y]];
}
function copyBeside(items) {
  const on = items.filter(i => i.placed), by = on.length ? besideThem(on, sameStep(on)) : null;
  return by ? new Map(items.map(i => [i, { x: i.x + by[0], y: i.y + by[1] }])) : copyPlaces(items);
}

/* ---------- copy, cut and paste ---------- */
const chosen = () => (selectedItems().length ? selectedItems() : [instById(ui.selected)].filter(Boolean)).filter(i => i.placed);
function copySelected(quiet) {
  const items = chosen();
  if (!items.length || ui.preview) return false;
  clip = { cellSize: state.grid.cellSize, items: items.map(it => ({ type: clone(typeOf(it)), it: clone(it) })), last: null };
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
    return { ...clone(it), id: uid(), typeId: t.id, x: from[k].x, y: from[k].y, r: from[k].r, placed: true, pinned: false, group: it.group ? groups.get(it.group) : null, label: it.label ? it.label + ' copy' : '' };
  });
  let by = null;
  if (at) {
    const b = roundOf(news);
    by = keepOnDrawing(news.map(it => ({ it })), at.x - Math.floor((b.x0 + b.x1) / 2), at.y - Math.floor((b.y0 + b.y1) / 2));
  } else {
    by = besideThem(news, [[0, 0]]) || keepOnDrawing(news.map(it => ({ it })), 1, 1);
  }
  news.forEach(i => { i.x += by[0]; i.y += by[1]; });
  state.instances.push(...news);
  selection = new Set(news.map(i => i.id));
  ui.selected = news[news.length - 1].id;
  if (at && news.length === 1) {   // a door turns to the wall it is put on
    const s = snapDraft(news[0].id, news[0].x, news[0].y, news[0].r);
    Object.assign(news[0], onDrawing(news[0], s.x, s.y, s.r), { r: s.r });
  }
  clip.last = news.map(({ x, y, r }) => ({ x, y, r }));
  refreshAll();
}
// with the keyboard: under the mouse if the floor there is empty, or else beside the last one
const pasteByKey = () => pasteCopied(mouseCell && inBounds(mouseCell) && !instanceAt(mouseCell) ? mouseCell : null);

/* ---------- a box round several ---------- */
// Dragging from empty floor. What the box touches is chosen as it grows; doors and windows only when there is nothing else
function bandStart(e) {
  const f = cellAtF(e);
  ui.band = { a: f, b: f, from: { x: e.clientX, y: e.clientY }, id: e.pointerId, had: [...selection], on: false };
}
function bandMove(e) {
  const n = ui.band;
  if (!n.on && Math.hypot(e.clientX - n.from.x, e.clientY - n.from.y) < 5) return;
  n.on = true; n.b = cellAtF(e);
  const x0 = Math.min(n.a.x, n.b.x), x1 = Math.max(n.a.x, n.b.x), y0 = Math.min(n.a.y, n.b.y), y1 = Math.max(n.a.y, n.b.y);
  let hit = state.instances.filter(i => i.placed && (!ui.layer || ui.layer === 'all' || (typeOf(i).layer || 'contents') === ui.layer)
    && cellsOf(i).some(([x, y]) => x < x1 && x + 1 > x0 && y < y1 && y + 1 > y0));
  if (hit.some(i => !byHand(i))) hit = hit.filter(i => !byHand(i));
  const groups = new Set(hit.map(i => i.group).filter(Boolean));
  const next = new Set([...n.had, ...hit.map(i => i.id), ...state.instances.filter(i => i.placed && groups.has(i.group)).map(i => i.id)]);
  if (next.size !== selection.size || [...next].some(id => !selection.has(id))) {
    selection = next; ui.selected = [...next].pop() || null;
    updateSelTools();
  }
  render();
}
function bandEnd(cancel) {
  const n = ui.band;
  ui.band = null;
  if (cancel) { selection = new Set(n.had); ui.selected = n.had[n.had.length - 1] || null; updateSelTools(); }
  render();
}
function drawBand() {
  if (!ui.band?.on) return;
  const { a, b } = ui.band, x = Math.min(a.x, b.x) * PX, y = Math.min(a.y, b.y) * PX, w = Math.abs(a.x - b.x) * PX, h = Math.abs(a.y - b.y) * PX;
  g.save();
  g.fillStyle = 'rgba(46,94,170,.12)'; g.strokeStyle = '#2e5eaa'; g.lineWidth = 1.5;
  g.fillRect(x, y, w, h); g.strokeRect(x, y, w, h);
  g.restore();
}

/* ---------- the right-click menu ---------- */
const MENU_KEYS = { rotate: 'R', pin: 'P', duplicate: 'Ctrl+D', aside: 'B', delete: 'Delete' };
let menuCell = null;
function menuItems(its) {
  const paste = ['paste', 'Paste here', 'Ctrl+V', !clip];
  if (!its.length) return [paste, ['all', 'Select everything', 'Ctrl+A', !state.instances.some(i => i.placed)], ['fit', 'Fit the drawing to the window', '']];
  const more = selActs(its).filter(([a]) => a !== 'deselect').map(([a, , words]) => [a, a === 'duplicate' ? (its.length > 1 ? 'Make another set beside them' : 'Make another beside it') : a === 'pin' && words === 'Pinned' ? 'Unpin' : words, MENU_KEYS[a] || '']);
  return [['copy', 'Copy', 'Ctrl+C'], ['cut', 'Cut', 'Ctrl+X'], paste, null, ...(its.length === 1 && canResize(its[0]) ? [['size', 'Size…', '']] : []), ...more];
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
