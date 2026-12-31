/* ===================== PICKING UP A WHOLE BUILDING =====================
   On the new screen a click on a building, out on the site, chooses it. It never moves by an ordinary drag, so that nobody shifts one by
   accident: Move building picks it up, a see-through copy follows the pointer, a click puts it down and Esc leaves it where it was.
   All that is inside is kept from the building's own corner (23b-places.js), so storeys, doors, walls and bays go with it.
   What is outside stays: routes that went to its doors are named, not dragged along. Whole squares of the site only, and not turned yet.
   ui.building is the chosen one's id; mv is the move under way */
const mv = { id: null, x: 0, y: 0, by: null, down: null };
const buildingAt = ([x, y]) => (site.at || bayBox() ? null : trafficNow().areas.filter(a => a.kind === 'building' && inArea(a, x, y)).sort((a, b) => a.w * a.h - b.w * b.h)[0] || null);
const buildingPicked = () => (ns.on && !site.at && ui.mode === 'arrange' && !ui.preview && !ui.placing && ui.building ? areaOnSite(ui.building) || null : null);
const moving = () => (mv.id && !site.at ? areaOnSite(mv.id) || null : null);
const movedAs = () => { const { turn, ...a } = moving(); return { ...a, x: mv.x, y: mv.y, ...(mv.turn ? { turn: mv.turn } : {}) }; };

// the routes that come to a building: an end or a point in it, or within 3 m of one of its doors
function routesTo(a) {
  const near = 3 / siteState().grid.cellSize, doors = siteDoors(a);
  return trafficNow().routes.filter(r => r.pts.some(([x, y]) => inArea(a, x, y) || doors.some(d => { const [along, off] = byDoor(d, x, y); return Math.hypot(Math.max(0, Math.abs(along) - d.wide / 2), off) <= near; })));
}
// what it would stand on there: other areas, things on the site, and routes it is not across now
function buildingOver(a) {
  const over = trafficNow().areas.filter(b => b.id !== a.id && areasMeet(a, b)).map(placeName);
  const was = areaOnSite(a.id), across = (r, b) => routeSquares(r).some(([x, y]) => inArea(b, x + 0.5, y + 0.5));
  for (const r of trafficNow().routes) if (across(r, a) && !across(r, was)) over.push(r.name || 'a route');
  for (const i of state.instances) if (i.placed && cellsOf(i).some(([x, y]) => inArea(a, x + 0.5, y + 0.5))) over.push(nameOf(i));
  return over;
}
const listed = l => (l.length > 3 ? `${l.slice(0, 2).join(', ')} and ${l.length - 2} more` : l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]);

/* ---------- the move ---------- */
function pickUpBuilding(a) {
  if (!a || site.at) return;
  if (wt.on) stopWall();
  Object.assign(mv, { id: a.id, x: a.x, y: a.y, turn: a.turn || 0, by: null, down: null });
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
function stopMoving() { mv.id = null; mv.down = null; cv.style.cursor = 'default'; updateSelTools(); render(); }
function putDownBuilding() {
  const a = moving(), { x, y, turn } = mv, how = a && turn !== (a.turn || 0) ? (a.x === x && a.y === y ? 'turned' : 'moved and turned') : 'moved';
  if (!a || (a.x === x && a.y === y && how === 'moved')) return stopMoving();
  const came = routesTo(a), over = buildingOver(movedAs());
  pushUndo();
  const area = areaOnSite(a.id);
  Object.assign(area, { x, y });
  if (turn) area.turn = turn; else delete area.turn;
  const left = came.filter(r => !routesTo(areaOnSite(a.id)).includes(r)).map(r => r.name || 'A route');
  stopMoving(); refreshAll();
  toast(`${placeName(a)} ${how}.${over.length ? ` It now stands on ${listed(over)}.` : ''}${left.length ? ` ${listed(left)} no longer ${left.length > 1 ? 'reach' : 'reaches'} it.` : ''} Undo puts it back`);
}
// "6 m right, 2 m down"
function movedWords() {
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
  move() { pickUpBuilding(buildingPicked()); },
  name() { nameBuilding(buildingPicked()); },
  deselect() { ui.building = null; updateSelTools(); render(); },
  left() { turnBuilding(mv.turn - 15); },
  right() { turnBuilding(mv.turn + 15); },
  async angle() {
    const v = await dialog({ title: 'Angle of the building', msg: 'Degrees clockwise from the way it was first drawn:', input: true, value: String(mv.turn), okText: 'Set angle' }), deg = parseFloat(String(v ?? '').replace(',', '.').replace('\u2212', '-'));
    if (moving() && Number.isFinite(deg)) turnBuilding(deg);
  },
  put() { putDownBuilding(); },
  cancel() { stopMoving(); },
};
function buildingBar(el) {
  const b = (k, i, words, tip) => `<button class="b" type="button" data-b="${k}" title="${tip}">${icon(i)}<span>${words}</span></button>`, going = moving(), a = going || buildingPicked(), cs = state.grid.cellSize;
  if (!a) return false;
  if (going) {
    const over = buildingOver(movedAs());   // said, never stopped
    el.innerHTML = `<span class="name">${esc(placeName(a))}</span><span class="hint">${movedWords()}${over.length ? `. On ${esc(listed(over))}` : ''}</span>` + b('left', 'left', 'Turn left', 'Turn it 15 degrees to the left') + b('right', 'right', 'Turn right', 'Turn it 15 degrees to the right. R turns it a quarter') + b('angle', 'rotate', tiltWords(mv.turn), 'Type the angle it is at') + b('put', 'check', 'Put down', 'Put it down here (Enter)') + b('cancel', 'x', 'Cancel', 'Leave it where it was (Esc)');
  } else el.innerHTML = `<span class="name">${esc(placeName(a))}</span><span class="hint">${fmtM(a.w * cs)} × ${fmtM(a.h * cs)} m${a.turn ? ' · ' + tiltWords(a.turn) : ''}</span>` + b('open', 'open', 'Go in', 'See and plan the inside. Or double-click it') + b('move', 'move', 'Move or turn', 'Pick up the building with everything in it') + b('name', 'edit', 'Name', 'Change its name') + b('deselect', 'x', 'Deselect', 'Select nothing (Esc)');
  return true;
}
function drawBuildingMarks(G, px) {
  const a = moving(), l = buildingPicked();
  G.save();
  if (l && !a) { G.strokeStyle = '#2563eb'; G.lineWidth = 2.5; withTurn(G, px, l, () => G.strokeRect(l.x * px, l.y * px, l.w * px, l.h * px)); }
  if (a) {
    const to = movedAs(), bad = buildingOver(to).length > 0, box = [to.x * px, to.y * px, to.w * px, to.h * px];
    G.setLineDash([6, 4]); G.strokeStyle = '#64748b'; G.lineWidth = 1.5; withTurn(G, px, a, () => G.strokeRect(a.x * px, a.y * px, a.w * px, a.h * px)); G.setLineDash([]);
    G.globalAlpha = 0.65; drawArea(G, px, to); drawInside(G, px, to); drawAreaName(G, px, to); G.globalAlpha = 1;
    G.strokeStyle = bad ? '#d97706' : '#2563eb'; G.lineWidth = 2.5; withTurn(G, px, to, () => G.strokeRect(...box));
  }
  G.restore();
}

/* ---------- the pointer and keys ---------- */
function wireMoving() {
  const stop = e => { e.preventDefault(); e.stopImmediatePropagation(); };
  // held by its middle until the pointer has been over it, so that it does not jump
  const follow = e => { const f = cellAtF(e), a = moving(); if (!mv.by) mv.by = inArea(movedAs(), f.x, f.y) ? [f.x - mv.x, f.y - mv.y] : [a.w / 2, a.h / 2]; buildingTo(f.x - mv.by[0], f.y - mv.by[1]); };
  window.addEventListener('pointerdown', e => {
    if (e.target !== cv || e.button !== 0) return;
    if (moving()) { stop(e); if (ns.hand) return; cv.setPointerCapture?.(e.pointerId); mv.down = [e.clientX, e.clientY]; return follow(e); }
    if (ui.building) { ui.building = null; updateSelTools(); render(); }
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
    } else if (e.key === 'Escape' && buildingPicked()) { stop(e); BUILDING_ACTS.deselect(); }
  }, true);
  // anything else begun meanwhile leaves it where it was
  for (const id of ['#strip', '#viewSeg', '#trail']) $(id)?.addEventListener('click', () => { if (mv.id) stopMoving(); }, true);
  $('#selTools').addEventListener('click', e => { const k = e.target.closest('[data-b]')?.dataset.b; if (k && (moving() || buildingPicked())) BUILDING_ACTS[k](); });
}
wireMoving();
