/* ===================== THE LIST BESIDE THE FLOOR =====================
   Always in sight while laying out. Drag a thing onto the floor and it is there, where it was let go. A click picks it up
   instead, and the next click on the floor puts it down. Enter puts it in a free spot, ready for the arrow keys.
   What is being carried is already in the project, but undo and saving only hear of it once it is down. */
let carried = null;   // { id, typeId, fresh, entry }: on its way from the list to the floor
let shelfPress = null;
const SHELF_FIRST = ['Doors and windows'];
const SHELF_LEFT_OUT = ['door'];   // a marker for a doorway that is already there: only in the library

function shelfItems() {
  const groups = LIB_GROUPS.map(g => g[0]).sort((a, b) => SHELF_FIRST.includes(b) - SHELF_FIRST.includes(a));
  return groups.map(title => {
    const keys = LIB_GROUPS.find(g => g[0] === title)[1], at = p => (keys.indexOf(p.key) + 1) || 99;
    return [title, LIBRARY.filter(p => libGroup(p) === title && !SHELF_LEFT_OUT.includes(p.key)).sort((a, b) => at(a) - at(b))];
  }).filter(g => g[1].length);
}
const shelfSize = p => p.placement === 'wall' ? `${p.w} m wide` : `${p.w} × ${p.d} m`;
// walls are drawn, not dragged off the list. Looked for here, each is a row that starts its tool: [name, words, icon, the button in the panel of Walls and doors]
const SHELF_TOOLS = [['Wall', 'wall partition brick', 'wall', '#roomLine'], ['Room', 'room wall walls', 'floor', '#roomWalls'], ['Fence', 'fence fencing wire mesh yard', 'fence', '#roomFence']];
function buildShelf() {
  const list = $('#shelfList');
  for (const [name, , pic, start] of SHELF_TOOLS) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'shelftool hidden'; b.dataset.start = start; b.title = 'Starts this tool';
    b.innerHTML = `${icon(pic)}<span>${name}</span><small>draw it on the floor</small>`;
    b.onclick = () => { openPanel('walls'); $(start).click(); };
    list.appendChild(b);
  }
  for (const [title, items] of shelfItems()) {
    const h = document.createElement('h3');
    h.textContent = title; h.dataset.g = title;
    list.appendChild(h);
    for (const p of items) {
      list.appendChild(shelfRow(p));
      if (title === 'Doors and windows') $('#wallDoors').appendChild(shelfRow(p));
    }
  }
}
function shelfRow(p) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'shelfitem'; b.dataset.k = p.key;
  b.title = `${p.name}, ${shelfSize(p)}. Drag it onto the floor`;
  b.innerHTML = `<canvas aria-hidden="true"></canvas><span>${esc(p.name)}</span><small>${shelfSize(p)}</small>`;
  miniPreview(b.querySelector('canvas'), libType(p, p.w, p.d, 1, p.name, 0.5));
  return b;
}
function filterShelf() {
  const words = $('#shelfFind').value.toLowerCase().split(/\s+/).filter(Boolean), seen = new Set();
  $$('#shelfList .shelfitem').forEach(b => {
    if (b.dataset.k.startsWith('fav:')) {
      const hit = words.every(w => ('favourites ' + b.textContent).toLowerCase().includes(w));
      b.parentElement.classList.toggle('hidden', !hit); b.classList.toggle('hidden', !hit);
      if (hit) seen.add('Favourites');
      return;
    }
    const p = LIBRARY.find(q => q.key === b.dataset.k), text = `${p.name} ${p.also || ''} ${libGroup(p)}`.toLowerCase(), hit = words.every(w => text.includes(w));
    b.classList.toggle('hidden', !hit);
    if (hit) seen.add(libGroup(p));
  });
  $$('#shelfList .shelftool').forEach((b, i) => { const hit = words.length > 0 && words.every(w => SHELF_TOOLS[i][1].split(' ').some(q => q.startsWith(w))); b.classList.toggle('hidden', !hit); if (hit) seen.add('tools'); });
  $$('#shelfList h3').forEach(h => h.classList.toggle('hidden', !seen.has(h.dataset.g)));
  if (!words.length) $('#favList h3')?.classList.remove('hidden');
  $$('#favList .favnone, #favList .favfoot').forEach(x => x.classList.toggle('hidden', words.length > 0));
  $('#shelfNone').classList.toggle('hidden', !!seen.size);
}

/* ---------- picking up and putting down ---------- */
// One more of a thing. The same thing as before joins its kind, so three bays are one kind of three
function takeFromShelf(key) {
  if (ui.preview) exitPreview();
  if (ui.placing) stopPlacing();
  if (key.startsWith('fav:')) return takeFav(key);
  const p = LIBRARY.find(q => q.key === key), entry = undoEntry(), made = libType(p, p.w, p.d, 1, p.name);
  const look = t => JSON.stringify([t.cells, t.access || [], t.wall || [], t.danger || [], t.clear || null, t.placement || '', t.color]);
  let t = state.types.find(q => q.libraryKey === key && !q.fill && !q.zoneId && q.name.replace(/ \d+$/, '') === p.name && look(q) === look(made));
  const fresh = !t;
  if (fresh) { t = made; t.name = uniqueName(p.name); state.types.push(t); } else t.qty++;
  const it = { id: uid(), typeId: t.id, x: 0, y: 0, r: 0, placed: false, pinned: false };
  state.instances.push(it);
  carried = { id: it.id, typeId: t.id, fresh, entry };
  setMode('arrange');
  ui.selected = null; selection.clear(); ui.hoverId = null;
  ui.placing = { id: it.id, typeId: t.id, r: 0, hasPos: false, ok: false, wallOnly: t.placement === 'wall' };
  cv.style.cursor = 'copy';
  updateSelTools();
  return t;
}
// not put down after all: as if it had never been picked up
function backOnShelf() {
  const c = carried;
  carried = null;
  if (c && c.set) return favBack(c);
  if (!c || !state.instances.some(i => i.id === c.id && !i.placed)) return;
  state.instances = state.instances.filter(i => i.id !== c.id);
  const t = typeById(c.typeId);
  if (t && c.fresh) state.types = state.types.filter(q => q !== t); else if (t) t.qty--;
  autosave();
}
// The bar above says why it is red. It waits for the pointer to rest, as finding out checks the whole layout
let carryWait = 0;
function carryHint(p) {
  clearTimeout(carryWait);
  const say = words => { const h = $('#selTools .hint'); if (h && ui.placing === p) { h.textContent = words = touchWords(words); h.title = words; } };
  if (!p.ok && p.set) return say('Something is in the way here, or near it. It can still go down. R turns it.');
  if (p.set && p.noWall) return say('Let go to put it here. Something in it should have its back to a wall. R turns it.');
  if (p.ok) return say('Let go to put it here. R turns it, Esc puts it back.');
  carryWait = setTimeout(() => { if (ui.placing === p && p.hasPos) say(p.wallOnly && !inWallAt(p.id, p.x, p.y, p.r) ? `This goes in ${wallWord(typeById(p.typeId))}.` : whyHere(p.id, p.x, p.y, p.r)); }, 150);
}
function carryTo(e) {
  const p = ui.placing;
  if (!p) return;
  if (freePlacing(p, cellAtF(e), e.altKey)) { placingCursor(p); render(); return carryHint(p); }
  const c = cellAt(e), gp = ghostFor(p.id, c, p.r, p.at = cellAtF(e)), s = snapDraft(p.id, gp.x, gp.y, p.r, e.altKey);
  const to = onDrawing(instById(p.id), s.x, s.y, s.r);
  if (p.hasPos && to.x === p.x && to.y === p.y && s.r === p.r) return;
  Object.assign(p, to, { r: s.r, hasPos: true, cell: c });
  p.ok = fitsHere(p.id, p.x, p.y, p.r);
  placingCursor(p);
  render();
  carryHint(p);
}
const overFloor = e => { const r = $('#canvasWrap').getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };

function wireShelf() {
  buildShelf();
  const list = $('#shelfList'), doors = $('#wallDoors'), chip = document.createElement('div');
  chip.id = 'shelfChip'; chip.className = 'hidden'; chip.setAttribute('aria-hidden', 'true');
  document.body.appendChild(chip);
  $('#shelfFind').addEventListener('input', filterShelf);
  $('#shelfFind').addEventListener('keydown', e => {
    if (e.key === 'Escape' && e.target.value) { e.stopPropagation(); e.target.value = ''; filterShelf(); }
    if (e.key === 'Enter') { e.preventDefault(); list.querySelector(':is(.shelftool,.shelfitem):not(.hidden)')?.focus(); }   // or this same press would also add it
  });
  $('#shelfMore').onclick = () => openLibrary();
  $('#shelfOwn').onclick = () => openQuickAdd($('#shelfNone').classList.contains('hidden') ? '' : $('#shelfFind').value.trim());

  for (const el of [list, doors, $('#bayFavs')]) el.addEventListener('pointerdown', e => {
    const b = e.target.closest('.shelfitem');
    if (!b || e.button !== 0) return;
    shelfPress = { k: b.dataset.k, id: e.pointerId, x: e.clientX, y: e.clientY, b, on: false };
  });
  window.addEventListener('pointermove', e => {
    const s = shelfPress;
    if (!s || e.pointerId !== s.id) return;
    if (!s.on) {
      if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < 5) return;
      s.on = true;
      takeFromShelf(s.k);
      chip.replaceChildren(s.b.querySelector('canvas').cloneNode());
      chip.firstChild.getContext('2d').drawImage(s.b.querySelector('canvas'), 0, 0);
    }
    if (!ui.placing && !mv.fresh) return;   // Esc
    const over = overFloor(e);
    chip.classList.toggle('hidden', over);
    chip.style.transform = `translate(${e.clientX - 28}px,${e.clientY - 28}px)`;
    if (mv.fresh) { if (over) carryBuilding(e); return; }
    if (over) carryTo(e); else if (ui.placing.hasPos) { ui.placing.hasPos = false; render(); }
  }, true);   // before the floor's own
  const done = e => {
    const s = shelfPress;
    if (!s || e.pointerId !== s.id) return;
    shelfPress = null; chip.classList.add('hidden');
    if (s.on && mv.fresh) { if (e.type === 'pointercancel' || !overFloor(e)) return stopMoving(); carryBuilding(e); return putDownBuilding(); }
    if (!s.on || !ui.placing) return;
    if (e.type === 'pointercancel' || !overFloor(e)) return stopPlacing();
    carryTo(e);
    const t = typeById(ui.placing.typeId), set = ui.placing.set;
    dropPlacing();
    if (set) return updateSelTools();
    // a door let go away from any wall is still in hand: the next click on a wall puts it in
    if (!ui.placing) offerStorey(t); else updateSelTools();
  };
  window.addEventListener('pointerup', done);
  window.addEventListener('pointercancel', done);

  for (const el of [list, doors, $('#bayFavs')]) el.addEventListener('click', e => {
    const b = e.target.closest('.shelfitem');
    if (!b) return;
    const t = takeFromShelf(b.dataset.k);
    if (!t) return;
    if (e.detail) { toast(t.placement === 'wall' ? `Now click ${wallWord(t)}. Esc puts it back.` : 'Now click where it goes. Esc puts it back.'); return; }
    // from the keyboard
    if (ui.placing.set) return dropFavAnywhere(ui.placing);
    if (t.placement === 'wall') { stopPlacing(); return toast((isGate(t) ? 'Gates go where you click on a fence.' : 'Doors and windows go where you click on a wall.') + ' With the keyboard, use More, then Place all for me.'); }
    const c = carried, it = instById(c.id);
    ui.placing = null; cv.style.cursor = 'default';
    if (!smartPlace(it.id)) { backOnShelf(); updateSelTools(); return toast('There is no free spot big enough for that'); }
    carried = null; pushUndoEntry(c.entry);
    ui.selected = it.id; selection = new Set([it.id]);
    refreshAll();
    toast(`${t.name} is ${spotWords(it)}. Move it with the arrow keys.`);
  });
}
wireShelf();
