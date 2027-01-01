/* ===================== PICKING UP A WHOLE BUILDING =====================
   A click on a building, out on the site, chooses it. It never moves by an ordinary drag, so that nobody shifts one by
   accident: Edit site (28g-edit-site.js) unlocks it, and every other area. A see-through copy goes with the pointer and Esc leaves it where it was.
   All that is inside is kept from the building's own corner (23b-places.js), so storeys, doors, walls and bays go with it.
   What is outside stays: routes that went to its doors are named, not dragged along. Whole squares of the site only.
   ui.building is the chosen one's id; mv is the move under way */
const mv = { id: null, x: 0, y: 0, by: null, down: null };
const buildingAt = ([x, y]) => (site.at || bayBox() ? null : trafficNow().areas.filter(a => a.kind === 'building' && inArea(a, x, y)).sort((a, b) => a.w * a.h - b.w * b.h)[0] || null);
const areaHere = id => trafficNow().areas.find(a => a.id === id);
const buildingPicked = () => (ui.mode === 'arrange' && !ui.preview && !ui.placing && ui.building ? areaHere(ui.building) || null : null);
const moving = () => (mv.id ? areaHere(mv.id) || mv.fresh?.a || null : null);
const movedAs = () => { const { turn, ...a } = moving(); return { ...a, x: mv.x, y: mv.y, w: mv.w, h: mv.h, ...(a.cut ? { cut: mv.cut || a.cut } : {}), ...(mv.turn ? { turn: mv.turn } : {}) }; };

// the routes that come to a building: an end or a point in it, or within 3 m of one of its doors
function routesTo(a) {
  if (a.kind !== 'building' || site.at) return [];
  const near = 3 / siteState().grid.cellSize, doors = siteDoors(a);
  return trafficNow().routes.filter(r => r.pts.some(([x, y]) => inArea(a, x, y) || doors.some(d => { const [along, off] = byDoor(d, x, y); return Math.hypot(Math.max(0, Math.abs(along) - d.wide / 2), off) <= near; })));
}
// what it would stand on there: other areas, things on the site, and routes it is not across now
function buildingOver(a) {
  if (!SOLID_KINDS.includes(a.kind)) return [];   // a zone may lie over anything
  const over = trafficNow().areas.filter(b => b.id !== a.id && areasMeet(a, b)).map(placeName);
  const was = areaHere(a.id), across = (r, b) => routeSquares(r).some(([x, y]) => inArea(b, x + 0.5, y + 0.5));
  for (const r of trafficNow().routes) if (across(r, a) && !(was && across(r, was))) over.push(r.name || 'a route');
  for (const i of state.instances) if (i.placed && cellsOf(i).some(([x, y]) => inArea(a, x + 0.5, y + 0.5))) over.push(nameOf(i));
  return over;
}
const listed = l => (l.length > 3 ? `${l.slice(0, 2).join(', ')} and ${l.length - 2} more` : l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]);

/* ---------- the move ---------- */
function pickUpBuilding(a, fresh = null) {
  if (!a) return;
  if (wt.on) stopWall();
  if (mv.fresh) dropFresh();   // one brought in and never put down
  Object.assign(mv, { fresh, id: a.id, x: a.x, y: a.y, w: a.w, h: a.h, turn: a.turn || 0, cut: a.cut, by: null, down: null, part: null });
  ui.hoverId = null; cv.style.cursor = 'grabbing';
  updateSelTools(); render();
  document.activeElement?.blur?.();
}
function buildingTo(x, y) {
  const { cols, rows } = state.grid;
  // by whole squares from the nearest place on the grid, and all of it on the drawing
  mv.x = Math.round(x); mv.y = Math.round(y);
  const a = onGridTurned(movedAs()), r = areaRound(a);
  mv.x = a.x + between(r.x, 0, Math.max(0, cols - r.w)) - r.x; mv.y = a.y + between(r.y, 0, Math.max(0, rows - r.h)) - r.y;
  updateSelTools(); render();
}
// turned where it is, about its middle
function turnBuilding(deg) {
  const a = moving(), had = mv.turn;
  mv.turn = cleanTurn(deg);
  const r = areaRound(movedAs());
  if (r.w > state.grid.cols || r.h > state.grid.rows) { mv.turn = had; return toast('Turned like that it is bigger than the drawing'); }
  // back the way it was first drawn and near enough to it: exactly where it was
  if (mv.turn === (a.turn || 0) && Math.hypot(mv.x - a.x, mv.y - a.y) < 1) { mv.x = a.x; mv.y = a.y; updateSelTools(); return render(); }
  buildingTo(mv.x, mv.y);
}
function stopMoving() {
  const lock = mv.fresh?.wasEdit === false;   // one from the list, not put down after all
  if (mv.fresh) dropFresh();
  mv.id = null; mv.down = mv.part = null; cv.style.cursor = 'default'; updateSelTools(); render();
  if (lock) setEditing(false);
}
function putDownBuilding() {
  if (mv.fresh) return putDownFresh();
  const a = moving(), { x, y, turn } = mv, how = a && turn !== (a.turn || 0) ? (a.x === x && a.y === y ? 'turned' : 'moved and turned') : a && (a.w !== mv.w || a.h !== mv.h) ? 'resized' : 'moved';
  if (!a || (a.x === x && a.y === y && how === 'moved')) return stopMoving();
  const came = routesTo(a), over = buildingOver(movedAs()), to = movedAs(), storeys = how === 'resized' ? insideMade(a, to) : [];
  if (!storeys) { stopMoving(); return toast(TOO_BIG); }
  pushUndo();
  takeInside(a.id, storeys);
  trafficEdit();
  turnedTo(areaHere(a.id), to, turn, true);
  const left = came.filter(r => !routesTo(areaHere(a.id)).includes(r)).map(r => r.name || 'A route');
  stopMoving(); refreshAll();
  toast(`${placeName(a)} ${how}.${over.length ? ` It now stands on ${listed(over)}.` : ''}${left.length ? ` ${listed(left)} no longer ${left.length > 1 ? 'reach' : 'reaches'} it.` : ''}${storeys.length ? insideTrouble(a.id) : ''} Undo puts it back`);
}
// "6 m right, 2 m down"
function movedWords() {
  if (mv.fresh) return 'Click where it goes. R turns it';
  if (mv.w !== moving().w || mv.h !== moving().h) return `${fmtM(mv.w * state.grid.cellSize)} × ${fmtM(mv.h * state.grid.cellSize)} m`;
  const a = moving(), cs = state.grid.cellSize, by = cleanTurn(mv.turn - (a.turn || 0)), flat = q => Math.round(q * cs * 10) / 10, x = flat(mv.x - a.x), y = flat(mv.y - a.y);
  return [by && `Turned ${fmtM(Math.abs(by))}° ${by > 0 ? 'right' : 'left'}`, x && `${fmtM(Math.abs(x))} m ${x > 0 ? 'right' : 'left'}`, y && `${fmtM(Math.abs(y))} m ${y > 0 ? 'down' : 'up'}`].filter(Boolean).join(', ') || 'Where it was';
}

/* ---------- the bar, and what is drawn ---------- */
async function nameBuilding(a) {
  const v = await dialog({ title: 'Name of the building', msg: 'What do people call it?', input: true, value: a.name || '', okText: 'Set name' });
  if (v === null || v === undefined || !areaOnSite(a.id)) return;
  pushUndo(); areaOnSite(a.id).name = String(v).trim().slice(0, 40); refreshAll();
}
const BUILDING_ACTS = {
  open() { const a = buildingPicked(); ui.building = null; openPlace(a.id); },
  move() { editThis(ui.building); },
  name() { nameBuilding(buildingPicked()); },
  file() { openShare({ area: ui.building }); },
  deselect() { ui.building = null; updateSelTools(); render(); },
};
function buildingBar(el) {
  const b = (k, i, words, tip) => `<button class="b" type="button" data-b="${k}" title="${tip}">${icon(i)}<span>${words}</span></button>`, going = moving(), a = going || buildingPicked(), cs = state.grid.cellSize;
  if (!a) return false;
  if (going) {
    const over = buildingOver(movedAs());   // said, never stopped
    el.innerHTML = `<span class="name">${esc(placeName(a))}</span><span class="hint">${movedWords()}${over.length ? `. On ${esc(listed(over))}` : ''}</span>` + (noKeys() ? `<button class="b" type="button" data-hold="turn">${icon('rotate')}<span>Turn</span></button><button class="b" type="button" data-hold="stop">${icon('x')}<span>Put back</span></button>` : `<span class="hint"><kbd>Esc</kbd> ${mv.fresh ? 'leaves it out' : 'leaves it where it was'}</span>`);
  } else el.innerHTML = `<span class="name">${esc(placeName(a))}</span><span class="hint">${fmtM(a.w * cs)} × ${fmtM(a.h * cs)} m${a.turn ? ' · ' + tiltWords(a.turn) : ''}</span>` + b('open', 'open', 'Go in', 'See and plan the inside. Or double-click it') + b('move', 'move', 'Move or turn', 'Unlock buildings and zones, with this one chosen') + b('name', 'edit', 'Name', 'Change its name') + b('file', 'export', 'Keep or share', 'This building and everything inside it: keep it in Favourites, or send it to someone') + b('deselect', 'x', 'Deselect', 'Select nothing (Esc)');
  return true;
}
function drawBuildingMarks(G, px) {
  const a = moving(), l = buildingPicked();
  G.save();
  if (l && !a) { G.strokeStyle = '#2563eb'; G.lineWidth = 2.5; strokeShape(G, px, l); }
  if (a) {
    const to = movedAs(), bad = buildingOver(to).length > 0;
    G.setLineDash([6, 4]); G.strokeStyle = '#64748b'; G.lineWidth = 1.5; if (!mv.fresh) strokeShape(G, px, a); G.setLineDash([]);
    G.globalAlpha = 0.65; drawArea(G, px, to); if (to.w === a.w && to.h === a.h) drawInside(G, px, to); drawAreaName(G, px, to); G.globalAlpha = 1;
    G.strokeStyle = bad ? '#d97706' : '#2563eb'; G.lineWidth = 2.5; strokeShape(G, px, to); if (mv.part === 'turn') drawPivot(G, ...midOf(to).map(v => v * px));
  }
  G.restore();
}

/* ---------- the pointer and keys ---------- */
function wireMoving() {
  const stop = e => { e.preventDefault(); e.stopImmediatePropagation(); };
  // held by its middle until the pointer has been over it, so that it does not jump
  const follow = e => {
    const f = cellAtF(e), a = moving();
    if (mv.part) {   // held by the mouse in Edit site
      if (!mv.went && Math.hypot(e.clientX - mv.down[0], e.clientY - mv.down[1]) < 4) return;
      mv.went = true;
      if (mv.part === 'turn') { const [mx, my] = midOf(a), at = p => Math.atan2(p.y - my, p.x - mx) * 180 / Math.PI; Object.assign(mv, { x: a.x, y: a.y }); return turnBuilding(bayAngle((a.turn || 0) + at(f) - at(mv.from), a, freely(e.altKey))); }
      if (mv.part === 'corner') { Object.assign(mv, cornerPulled(a, mv.i, f.x - mv.from.x, f.y - mv.from.y) || {}); updateSelTools(); return render(); }
    }
    if (!mv.by) mv.by = inArea(movedAs(), f.x, f.y) ? [f.x - mv.x, f.y - mv.y] : [a.w / 2, a.h / 2]; buildingTo(f.x - mv.by[0], f.y - mv.by[1]);
  };
  window.addEventListener('pointerdown', e => {
    if (e.target !== cv || e.button !== 0) return;
    if (moving()) { stop(e); if (ns.hand) return; cv.setPointerCapture?.(e.pointerId); mv.down = [e.clientX, e.clientY]; return follow(e); }
    if (ui.building && !editShown()) { ui.building = null; updateSelTools(); render(); }
  }, true);
  window.addEventListener('pointermove', e => { if (moving() && (e.target === cv || mv.down) && !(e.buttons & 4)) { e.stopImmediatePropagation(); follow(e); cv.style.cursor = 'grabbing'; } }, true);
  window.addEventListener('pointerup', e => { if (moving() && mv.down) { e.stopImmediatePropagation(); follow(e); putDownBuilding(); mv.skip = true; } }, true);
  window.addEventListener('pointercancel', () => { mv.down = null; }, true);
  window.addEventListener('click', e => { if (mv.skip) { mv.skip = false; if (e.target === cv) stop(e); } }, true);
  window.addEventListener('keydown', e => {
    if (modalOpen() || dlgOpen() || $('.menu.open') || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (moving()) {
      const n = e.shiftKey ? 5 : 1, by = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] }[e.key];
      if (by) { stop(e); return buildingTo(mv.x + by[0], mv.y + by[1]); }
      if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) { stop(e); return turnBuilding(mv.turn + (e.shiftKey ? -90 : 90)); }
      if (e.key === 'Escape') { stop(e); return stopMoving(); }
      if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { stop(e); return putDownBuilding(); }
    } else if (e.key === 'Escape' && buildingPicked() && !es.piece) { stop(e); BUILDING_ACTS.deselect(); }
  }, true);
  // anything else begun meanwhile leaves it where it was
  for (const id of ['#strip', '#viewSeg', '#trail']) $(id)?.addEventListener('click', () => { if (mv.id) stopMoving(); }, true);
  $('#selTools').addEventListener('click', e => { const k = e.target.closest('[data-b]')?.dataset.b; if (k && (moving() || buildingPicked())) BUILDING_ACTS[k](); });
}
wireMoving();
