/* ===================== EDIT SITE: ONE MODE FOR EVERYTHING BIG =====================
   Asked for by the owner. Buildings, solid obstacles, zones and bays are locked, so that nobody shifts one while doing something else.
   While Edit site is on any of them is taken hold of straight away: drag it, turn it by its round handle, pull its corners. Things and
   routes can't be picked up meanwhile. A site with no things on it yet starts in the mode, and the first thing put down locks it.
   Layout works on a see-through copy (mv, 28f-move-building.js), Traffic with its own handles, and a bay with those of its card.
   es.on: the mode. es.auto: nobody asked for it, it came with an empty site. New screen only */
const es = { on: false, auto: false, piece: null };   // piece: { add, from, to } while a piece is drawn onto or out of the chosen one
const isObject = (s, i) => i.placed && s.types.find(t => t.id === i.typeId)?.placement !== 'wall';   // doors and windows are part of the building
const siteHasObjects = () => [siteState(), ...(siteState().places || []).flatMap(p => p.storeys.map(f => f.s))].some(s => s.instances.some(i => isObject(s, i)));
const bigThings = () => trafficNow().areas.length + state.zones.length;
// another tool, something in the hand or a look at another layout only pauses it
const editing = () => es.on && !!state && !ui.preview && !ui.placing && !ui.picking && !ui.bgTool && !ns.hand && !bay.on && !wt.on && !ui.siteDoor
  && (ui.mode === 'arrange' || (ui.mode === 'traffic' && ui.traffic.tool === 'select' && !ui.traffic.draft));
// said on the screen: always when it was asked for, and on a new site once there is something to edit
const editShown = () => editing() && (!es.auto || bigThings() > 0);
// may this area be pulled about now? One just drawn may, until something else is chosen
const areaLoose = o => editing() || (!!o && ui.traffic.fresh === o.id);
const bayLoose = () => editing() || bay.fresh || bay.drawn === bay.id;

function setEditing(on, auto = false) {
  if (on && !auto) { if (ui.placing) stopPlacing(); if (ns.hand) setHand(false); if (ui.mode !== 'traffic' && ui.mode !== 'arrange') setMode('arrange'); if (ui.mode === 'traffic' && ui.traffic.tool !== 'select') setTool('select'); }
  if (moving()) stopMoving();
  es.piece = null;
  es.on = on; es.auto = on && auto;
  if (on && !auto) { selection.clear(); ui.selected = ui.wall = ui.guide = null; }
  if (!on && ui.building && areaHere(ui.building)?.kind !== 'building') ui.building = null;
  editMarks(); updateSelTools(); render();
}
// a project has just been opened
function startEditing() { es.auto = es.on = !siteHasObjects(); ui.traffic.fresh = null; }
// after every change: the first thing on the floor of a new site locks it
function lockWhenUsed() {
  if (es.auto && es.on && siteHasObjects()) {
    const seen = bigThings() > 0;
    es.on = es.auto = false;
    if (seen) toast('Buildings and zones are locked now, so they stay put. Edit site unlocks them');
  }
  editMarks();
}
function editMarks() {
  const b = $('#strip [data-tool3=edit]'), on = editShown(), was = document.body.classList.contains('ns-edit');
  document.body.classList.toggle('ns-edit', on);
  if (on !== was) { updateSelTools(); render(); }   // begun, ended, paused or gone on with
  b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
}
// from a building or zone that is chosen: the same one, unlocked
function editThis(id) {
  const traffic = ui.mode === 'traffic';
  setEditing(true);
  if (traffic) selectThing('area', id); else { ui.building = id; updateSelTools(); render(); }
}

/* ---------- Layout: what is under the pointer ---------- */
const EDIT_GRAB = 11;
const areaCorners = a => !placeOf(a.id) || a.kind === 'building';   // its walls go with it (24g-reshape.js). Not a bay an earlier version gave a floor
function editHit(f, touch) {
  const near = ([x, y], more = 0) => Math.hypot(f.x - x, f.y - y) * ui.px <= (touch ? 18 : EDIT_GRAB) + more, a = buildingPicked();
  if (a) {
    const k = bayKnob(a);
    if (k && near(k, 2)) return { a, part: 'turn' };
    const i = areaCorners(a) ? areaOutline(a).findIndex(p => near(p)) : -1;
    if (i >= 0) return { a, part: 'corner', i };
  }
  if (bay.id && bayGrip(f)) return { bay: bay.id };
  const c = { x: Math.floor(f.x), y: Math.floor(f.y) }, z = inBounds(c) && state.zones[state.grid.zones[c.y * state.grid.cols + c.x] - 1];
  const under = trafficNow().areas.filter(b => inArea(b, f.x, f.y)).map(b => ({ a: b, part: 'move', size: b.w * b.h }));
  if (z) { const b = bayBoxOf({ kind: 'zone', id: z.id }); under.push({ bay: z.id, size: b.w * b.h }); }
  return under.sort((p, q) => p.size - q.size)[0] || null;
}
function drawEditMarks(G, px) {
  if (!editShown() || ui.mode !== 'arrange' || G !== mainG) return;
  const chosen = buildingPicked();
  G.save(); G.strokeStyle = '#2e5eaa'; G.lineWidth = 1.5; G.setLineDash([5, 4]);
  for (const a of trafficNow().areas) if (a !== chosen && a.id !== mv.id) strokeShape(G, px, a);
  G.setLineDash([]); G.lineWidth = 2;
  const box = chosen && es.piece && pieceBox();
  if (box) {
    const [l, t, w, h] = box, bad = !reshaped(chosen, box, es.piece.add), cs = state.grid.cellSize, c = turnedWith(chosen, [chosen.x + l + w / 2, chosen.y + t + h / 2]);
    G.strokeStyle = G.fillStyle = bad ? '#d97706' : es.piece.add ? '#2e5eaa' : '#b91c1c';
    withTurn(G, px, chosen, () => { const r = [(chosen.x + l) * px, (chosen.y + t) * px, w * px, h * px]; G.globalAlpha = 0.25; G.fillRect(...r); G.globalAlpha = 1; G.strokeRect(...r); });
    textPlate(G, `${fmtM(w * cs)} × ${fmtM(h * cs)} m`, c[0] * px, c[1] * px, 12);
  }
  if (chosen && !moving() && !es.piece) {
    G.fillStyle = '#fff';
    if (areaCorners(chosen)) for (const [x, y] of areaOutline(chosen)) { G.beginPath(); G.rect(x * px - 5, y * px - 5, 10, 10); G.fill(); G.stroke(); }
    const k = bayKnob(chosen);
    if (k) { G.beginPath(); G.arc(k[0] * px, k[1] * px, 7, 0, 7); G.fill(); G.stroke(); G.beginPath(); G.arc(k[0] * px, k[1] * px, 2, 0, 7); G.fillStyle = '#2e5eaa'; G.fill(); }
  }
  G.restore();
}

/* ---------- the bar along the bottom ---------- */
const editButton = (k, i, words, tip) => `<button class="b" type="button" data-ed="${k}" title="${tip}">${icon(i)}<span>${words}</span></button>`;
const editDone = () => editButton('done', 'check', 'Done', 'Lock buildings and zones again (Esc)');
function editBar(el) {
  if (!editShown()) return false;
  const a = buildingPicked(), cs = state.grid.cellSize;
  if (!a) es.piece = null;
  if (a && es.piece) el.innerHTML = `<span class="hint">${es.piece.add ? 'Drag a box for the new piece. It has to touch what is there' : 'Drag a box over the piece to take out'}</span>` + editButton('whole', 'x', 'Cancel', 'Leave it as it is (Esc)');
  else el.innerHTML = a ? `<span class="name">${esc(placeName(a))}</span><span class="hint dims">${fmtM(a.w * cs)} × ${fmtM(a.h * cs)} m</span>` + (goesIn(a) && !site.at ? editButton('open', 'open', 'Go in', 'See and plan the inside. Or double-click it') : '')
      + editButton('turn', 'rotate', 'Turn', 'Turn it 15 degrees. Or drag its round handle. R turns it a quarter') + editButton('angle', 'edit', a.turn ? tiltWords(a.turn) : 'Angle', 'Type the angle it is at') + (canShape(a) ? editButton('add', 'plus', 'Add a piece', 'Drag a box onto its side, for an L or a T') + editButton('cut', 'minus', 'Cut a piece', 'Drag a box over a corner or side to take it out') : '') + (goesIn(a) && !site.at ? editButton('file', 'export', 'Keep or share', 'This building and everything inside it: keep it in Favourites, or send it to someone') : '') + editButton('delete', 'trash', 'Take away', 'Remove it. Undo brings it back') + editDone()
    : '<span class="hint">Editing the site: drag any building, zone or bay. Click one for its handles.</span>' + editDone();
  return true;
}
const EDIT_ACTS = {
  add: () => startPiece(true),
  cut: () => startPiece(false),
  whole: () => startPiece(null),
  open: () => BUILDING_ACTS.open(),
  file: () => BUILDING_ACTS.file(),
  turn: () => turnHere((buildingPicked().turn || 0) + 15),
  async angle() {
    const id = buildingPicked().id, v = await dialog({ title: 'Angle', msg: 'Degrees clockwise from square with the drawing:', input: true, value: String(turnSaid(buildingPicked().turn || 0)), okText: 'Set angle' }), deg = parseFloat(String(v ?? '').replace(',', '.').replace('\u2212', '-'));
    if (buildingPicked()?.id === id && Number.isFinite(deg)) turnHere(deg);
  },
  delete() { ui.traffic.sel = { kind: 'area', id: ui.building }; ui.building = null; deleteSelected(); updateSelTools(); },
  done: () => { ui.building = null; closeBayCard(); setEditing(false); },
};
/* ---------- an L or a T: a piece put on or taken out (24f-shapes.js) ---------- */
const canShape = a => SOLID_KINDS.includes(a.kind);
function startPiece(add) { es.piece = add === null ? null : { add, from: null, to: null }; cv.style.cursor = add === null ? 'default' : 'crosshair'; updateSelTools(); render(); }
// the box drawn so far, in whole squares from the building's own corner. What is cut out stays inside it
function pieceBox() {
  const a = buildingPicked(), { from, to, add } = es.piece;
  if (!a || !from || !to) return null;
  const [p, q] = [from, to].map(v => { const [x, y] = unturned(a, v); return [Math.round(x - a.x), Math.round(y - a.y)]; });
  const [l, r] = [Math.min(p[0], q[0]), Math.max(p[0], q[0])], [t, b] = [Math.min(p[1], q[1]), Math.max(p[1], q[1])];
  const box = add ? [l, t, r - l, b - t] : [Math.max(0, l), Math.max(0, t), Math.min(a.w, r) - Math.max(0, l), Math.min(a.h, b) - Math.max(0, t)];
  return box[2] > 0 && box[3] > 0 ? box : null;
}
function dropPiece() {
  const a = buildingPicked(), box = pieceBox(), add = es.piece.add;
  if (!box) { es.piece.from = es.piece.to = null; return render(); }
  const to = reshaped(a, box, add), { cols, rows } = state.grid;
  es.piece.from = es.piece.to = null;
  const no = words => { toast(words); render(); };
  if (!to) return no(add ? 'The new piece has to touch what is there' : 'That would leave nothing, or cut it in two');
  const r = areaRound({ ...a, ...to });
  if (r.x < -0.01 || r.y < -0.01 || r.x + r.w > cols + 0.01 || r.y + r.h > rows + 0.01) return no('That goes off the drawing');
  if (to.w === a.w && to.h === a.h && JSON.stringify(to.cut) === JSON.stringify(a.cut)) return no(add ? 'That is part of it already' : 'There is nothing there to take out');
  const storeys = insideMade(a, { ...a, ...to });
  if (!storeys) return no(TOO_BIG);
  pushUndo(); takeInside(a.id, storeys); trafficEdit();
  const live = areaHere(a.id);
  Object.assign(live, to); if (!to.cut) delete live.cut;
  const over = buildingOver(live), inside = storeys.length ? insideTrouble(a.id) : '';
  startPiece(null); refreshAll();
  toast(`${add ? 'Piece added' : 'Piece taken out'}.${over.length ? ` It now stands on ${listed(over)}.` : ''}${inside} Undo puts it back`);
}
// turned where it stands, in one go
function turnHere(deg) { const a = buildingPicked(); if (a) { pickUpBuilding(a); turnBuilding(deg); putDownBuilding(); } }

// What is locked under the pointer: a building in Layout, any locked zone in Traffic
function lockedAt(p) {
  if (editing() || ui.preview || ui.placing || ns.hand) return null;
  if (ui.mode === 'arrange') return buildingAt([p.x, p.y]);
  if (ui.mode !== 'traffic' || ui.traffic.tool !== 'select' || ui.traffic.draft) return null;
  const hit = thingAt(p, false), a = hit && hit.kind === 'area' && areaHere(hit.id);
  return a && (a.kind === 'building' || !areaLoose(a)) ? a : null;
}
// Dragged, but locked: it says so by the hand that dragged it, with the way to unlock it
function saysPut(name, unlock) {
  toast(`${name} stays put, so that nobody moves it by accident.`, { label: 'Unlock to move it', run: unlock, by: onPhone() ? null : es.at });
}
// a bay says it for itself (bandEnd in 27e-copying.js)
function sayLocked(e, from) {
  if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < 8 || (ui.mode === 'arrange' ? !ui.band?.on || selection.size : ui.traffic.drag)) return;
  const a = lockedAt(from.p);
  if (a) saysPut(thingName('area', a), () => { if (areaHere(a.id)) editThis(a.id); });
}
// a small padlock by the name of the one under the pointer, so that it is known before the drag
function drawPadlock(G, px) {
  const a = es.lock && !editing() && areaHere(es.lock);
  if (!a) return;
  const [mx, my] = midOf(a), top = a.turn ? my * px : Math.max(a.y * px, 0) + 12;
  G.save();
  G.font = '700 11px Segoe UI, Arial, sans-serif';
  const x = Math.min(mx * px + G.measureText(planAreaName(a)).width / 2 + 18, (a.x + a.w) * px - 10), y = top;
  G.beginPath(); G.arc(x, y, 10, 0, 7); G.fillStyle = '#fff'; G.fill(); G.strokeStyle = '#64748b'; G.lineWidth = 1; G.stroke();
  G.beginPath(); G.arc(x, y - 2, 3, Math.PI, 0); G.strokeStyle = '#334155'; G.lineWidth = 1.8; G.stroke();
  G.fillStyle = '#334155'; G.fillRect(x - 4.5, y - 2, 9, 7);
  G.restore();
}
function wireEditing() {
  let pressed = null;
  // the message by the hand is over the floor, so the next press anywhere else puts it away
  window.addEventListener('pointerdown', e => { if (toastBy && !e.target.closest?.('#toast')) $('#toast').classList.remove('show'); }, true);
  cv.addEventListener('pointermove', e => { if (e.buttons || !state || e.pointerType === 'touch') return; const id = lockedAt(cellAtF(e))?.id || null; if (id !== es.lock) { es.lock = id; render(); } });
  cv.addEventListener('pointerleave', () => { if (es.lock) { es.lock = null; render(); } });
  window.addEventListener('pointerdown', e => { pressed = e.target === cv && e.button === 0 && state && !editing() && !ui.preview && !ui.placing && !ui.picking && !ui.bgTool && !ns.hand && !bay.on && !wt.on && !ui.siteDoor ? { x: e.clientX, y: e.clientY, p: cellAtF(e) } : null; }, true);
  window.addEventListener('pointerup', e => { const from = pressed; pressed = null; es.at = [e.clientX, e.clientY]; if (from) sayLocked(e, from); }, true);
  const stop = e => { e.preventDefault(); e.stopImmediatePropagation(); };
  $('#strip [data-tool3=edit]').addEventListener('click', () => (editShown() ? EDIT_ACTS.done() : setEditing(true)));
  $('#selTools').addEventListener('click', e => { const k = e.target.closest('[data-ed]')?.dataset.ed; if (k) EDIT_ACTS[k](); });
  let skip = false, down = [0, 0];
  window.addEventListener('pointerdown', e => {
    skip = false; down = [e.clientX, e.clientY];
    if (!editShown() || ui.mode !== 'arrange' || e.target !== cv || e.button !== 0 || moving()) return;
    if (es.piece && buildingPicked()) { const p = cellAtF(e); stop(e); skip = true; cv.setPointerCapture?.(e.pointerId); es.piece.from = [p.x, p.y]; es.piece.to = null; return; }
    const f = cellAtF(e), hit = editHit(f, e.pointerType === 'touch');
    // walls and guide lines are still taken hold of as ever, and a click on nothing lets go
    if (!hit || (hit.part === 'move' && hit.a.kind !== 'building' && wallAtPoint([f.x * state.grid.cellSize, f.y * state.grid.cellSize]))) {
      ui.building = null; updateSelTools(); render();
      const it = instById(instanceAt(cellAt(e)));
      if (it && isObject(state, it)) { skip = true; stop(e); }
      return;
    }
    skip = true; stop(e);
    deselect(); ui.wall = ui.guide = null;
    cv.setPointerCapture?.(e.pointerId);
    if (hit.bay) {
      ui.building = null;
      if (bay.id !== hit.bay) openBayCard(hit.bay, false, false);
      bay.grip = bayGrip(f); bay.to = bay.grip && bay.grip.b;
      return void updateSelTools();
    }
    closeBayCard();
    ui.building = hit.a.id;
    pickUpBuilding(hit.a);
    Object.assign(mv, { part: hit.part, i: hit.i, from: f, by: [f.x - hit.a.x, f.y - hit.a.y], down: [e.clientX, e.clientY], went: false });
  }, true);
  window.addEventListener('click', e => { 
    if (!skip) return;
    skip = false;
    if (e.target !== cv) return;
    stop(e);
    // a bay's name is still clicked to change it
    const name = Math.hypot(e.clientX - down[0], e.clientY - down[1]) <= 4 && !ui.building && bayNameAt(e);
    if (name && zoneIndex(name.id)) openBayCard(name.id);
  }, true);
  window.addEventListener('pointermove', e => {
    if (!es.piece || !buildingPicked() || (e.target !== cv && !es.piece.from)) return;
    e.stopImmediatePropagation(); cv.style.cursor = 'crosshair';
    if (es.piece.from) { const p = cellAtF(e); es.piece.to = [p.x, p.y]; render(); }
  }, true);
  window.addEventListener('pointerup', e => { if (es.piece?.from) { e.stopImmediatePropagation(); dropPiece(); } }, true);
  window.addEventListener('pointercancel', () => { if (es.piece) es.piece.from = es.piece.to = null; }, true);
  window.addEventListener('pointermove', e => {
    if (!editShown() || ui.mode !== 'arrange' || e.target !== cv || e.buttons || moving() || bay.grip) return;
    const h = editHit(cellAtF(e));
    cv.style.cursor = !h ? 'default' : h.part === 'turn' ? 'grab' : h.part === 'corner' ? 'nwse-resize' : 'move';
  });
  window.addEventListener('keydown', e => {
    if (!editShown() || moving() || bay.id || modalOpen() || dlgOpen() || $('.menu.open') || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || e.ctrlKey || e.metaKey) return;
    const a = buildingPicked(), k = e.key.toLowerCase();
    if (es.piece && k === 'escape') { stop(e); return startPiece(null); }
    if (ui.mode === 'traffic') { if (k === 'escape' && !ui.traffic.sel && !es.auto) { stop(e); EDIT_ACTS.done(); } return; }
    if (k === 'escape') { if (a) { stop(e); ui.building = null; updateSelTools(); render(); } else if (!ui.wall && !ui.guide && !es.auto) { stop(e); EDIT_ACTS.done(); } return; }
    if (!a) return;
    if (k === 'r') { stop(e); turnHere((a.turn || 0) + (e.shiftKey ? -90 : 90)); }
    else if (k === 'delete' || k === 'backspace') { stop(e); EDIT_ACTS.delete(); }
    else if (k.startsWith('arrow')) { stop(e); const n = e.shiftKey ? 5 : 1, by = { arrowleft: [-n, 0], arrowright: [n, 0], arrowup: [0, -n], arrowdown: [0, n] }[k]; pickUpBuilding(a); buildingTo(mv.x + by[0], mv.y + by[1]); putDownBuilding(); }
  }, true);
}
wireEditing();
