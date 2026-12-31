/* ---------- misc UI ---------- */
let toastTimer = null;
// `act` puts one button in the message: { label, run }
let toastBy = null;   // [x, y] when a message belongs beside the hand
function toast(msg, act) {
  const t = $('#toast');
  toastBy = act?.by || null;
  t.classList.toggle('by', !!toastBy);
  t.textContent = msg;
  t.classList.toggle('acts', !!act);
  if (act) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = act.label;
    b.onclick = () => { t.classList.remove('show'); act.run(); };
    t.appendChild(b);
  }
  placeToast(t); t.classList.add('show'); clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), act ? 9000 : Math.min(9000, Math.max(3500, String(msg).length * 60)));
}
// the message sits on the row under the floor, left of its buttons; where there's no room for that, at the very bottom
function placeToast(t) {
  return placeMessage();
  const f = $('footer').getBoundingClientRect(), v = $('footer .menu').getBoundingClientRect(), room = v.left - f.left - 8;
  const onRow = innerWidth > 760 && room >= 200 && f.bottom <= innerHeight;
  t.style.left = (onRow ? f.left : 8) + 'px';
  t.style.bottom = (onRow ? Math.max(4, innerHeight - f.bottom) : 6) + 'px';
  t.style.maxWidth = (onRow ? room : innerWidth - 16) + 'px';
}
let openedFrom = null;
// the project has no name of its own yet. Inside a building there is none to give
const unnamed = () => !site.at && state.name === blankState().name;
function openModal(id) {
  const m = $(id);
  if (!modalOpen()) openedFrom = opener();
  $('#toast').classList.remove('show');   // an old message must not sit on the window's buttons
  m.classList.remove('hidden');
  const box = m.querySelector('.modal');
  box.tabIndex = -1; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', m.querySelector('.mh').textContent.trim());
  box.style.outline = 'none'; box.focus({ preventScroll: true });
}
function closeModals() { if (dlgOpen()) dlgDone(false); $$('.mback').forEach(m => m.classList.add('hidden')); ed.painting = false; openedFrom?.focus?.({ preventScroll: true }); openedFrom = null; }
const modalOpen = () => $$('.mback').some(m => !m.classList.contains('hidden'));
// where focus goes back to: a menu item is hidden once its menu shuts, so use the menu's button
function opener() { const a = document.activeElement, menu = a?.closest?.('.dd')?.parentElement; return menu ? menu.firstElementChild : a; }
// Tab stays inside the open window (and the lesson card, which sits above it)
function trapTab(e) {
  const top = dlgOpen() ? $('#dlgModal') : $$('.mback').filter(m => !m.classList.contains('hidden')).pop();
  const roots = dlgOpen() ? [top] : [top, $('#tutCoach')];
  const els = roots.flatMap(r => [...r.querySelectorAll('button,input,select,textarea,summary,a[href],[tabindex]:not([tabindex="-1"])')])
    .filter(el => !el.disabled && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
  if (!els.length) return;
  e.preventDefault();
  const i = els.indexOf(document.activeElement);
  els[e.shiftKey ? (i <= 0 ? els.length - 1 : i - 1) : (i + 1) % els.length].focus();
}
// Escape shuts a pop-up and puts focus back on the button that opened it
function closePopups() {
  const menu = $('.menu.open'), pop = $('#scorePop');
  if (menu) { closeMenus(); menu.firstElementChild.focus(); return true; }
  if (!pop.classList.contains('hidden')) { pop.classList.add('hidden'); (figuresFrom || $('#btnScore')).focus(); return true; }
  return false;
}
let figuresFrom = null;
function wire() {
  $$('#paintTypes button').forEach(b => b.onclick = () => usePaint('cells', +b.dataset.v));
  $$('#paintShapes button').forEach(b => b.onclick = () => { ui.paintShape = b.dataset.s; $$('#paintShapes button').forEach(x => x.classList.toggle('on', x === b)); setMode('paint'); });
  $('#paintTypes button[data-v="1"]').classList.add('on'); $('#paintShapes button[data-s="brush"]').classList.add('on');
  $('#brushSize').onchange = e => ui.brush = +e.target.value;

  $('#optPaths').onchange = e => { ui.showPaths = e.target.checked; render(); };
  $('#optZones').onchange = e => { ui.showZones = e.target.checked; render(); };
  $('#optPlan').onchange = e => { ui.showPlan = e.target.checked; renderPlan(); render(); };
  // walking
  $('#aisle').onchange = e => { pushUndo(); state.settings.aisle = +e.target.value; refreshAll(); };
  $('#diag').onchange = e => { pushUndo(); state.settings.diagonal = e.target.checked; refreshAll(); };
  // site plan
  $('#btnPlanLoad').onclick = () => $('#planFile').click();
  $('#planFile').onchange = e => { loadPlanFile(e.target.files[0]); e.target.value = ''; };
  $('#planOp').oninput = e => { state.bg.opacity = +e.target.value; markBase(); render(); };
  $('#planOp').onchange = () => autosave();
  $('#planShow').onchange = e => { ui.showPlan = e.target.checked; $('#optPlan').checked = ui.showPlan; if (ui.showPlan) state.bg.show = true; markBase(); render(); };
  $('#planWm').onchange = e => { const v = +e.target.value; if (!(v > 0)) return renderPlan(); pushUndo(); state.bg.mpp = v / state.bg.w; refreshAll(); };
  $('#btnPlanCal').onclick = () => setBgTool(ui.bgTool === 'cal' ? null : 'cal');
  $('#btnPlanMove').onclick = () => setBgTool(ui.bgTool === 'move' ? null : 'move');
  $('#btnPlanFit').onclick = fitCanvasToPlan;
  $('#btnPlanDel').onclick = async () => { if (!await ask('Remove the site plan image? Your painted area stays.')) return; pushUndo(); state.bg = null; setBgImage(); setBgTool(null); refreshAll(); };
  // rules and saved layouts
  $('#btnNewRule').onclick = addRule;
  $('#btnSnap').onclick = async () => {
    if (!Object.keys(currentMap()).length && !hasTraffic()) return toast('Place some objects first');
    const name = await dialog({ title: 'Save this layout', msg: 'Name, such as Before or Agreed:', input: true, value: 'Layout ' + (state.snapshots.length + 1), okText: 'Save' });
    if (name !== null && name !== undefined && name !== false) saveSnapshot(String(name).trim().slice(0, 60) || null, false);
  };
  $('#stats').addEventListener('click', e => { if (e.target.closest('[data-addjob]')) { closePopups(); openSide(4); $('#btnNewJob').click(); } });
  // export / print
  $('#btnExportImg').onclick = openExport;
  ['#exMain', '#exBefore', '#exPaths', '#exZones', '#exGrid', '#exGuides', '#exPlan', '#exLegend', '#exClear', '#exSizes', '#exGaps', '#exNarrow', '#exChanges', '#exSheet', '#exRoutes', '#exPgDraw', '#exPgPlan', '#exPgCheck', '#exPgDriver', '#exInside', '#exWithin', '#exA3', '#exPart'].forEach(id => $(id).onchange = updateExportPreview);
  $('#exSay').oninput = () => { sheetSay = { of: proj.id, text: $('#exSay').value }; updateExportPreview(); };
  $('#exTitle').oninput = updateExportPreview; $('#exTitle').onchange = keepSheetTitle;
  $('#exPng').onclick = downloadPNG;
  $('#exPrint').onclick = printExport;
  $('#optSpaces').onchange = e => { ui.showSpaces = e.target.checked; render(); };
  $('#optAccess').onchange = e => { ui.showAccess = e.target.checked; render(); };
  $('#optGuides').onchange = e => { ui.showGuides = e.target.checked; if (!ui.showGuides) ui.guide = null; updateSelTools(); render(); };
  $('#optGrid').onchange = e => { ui.showGrid = e.target.checked; render(); };
  $('#gridDensity').onchange = e => { ui.gridEvery = +e.target.value; markBase(); render(); };
  $('#layerSelect').onchange = e => { ui.layer = e.target.value; ui.selected = null; selection.clear(); updateSelTools(); render(); };
  $('#zoomIn').onclick = () => zoom(1.25); $('#zoomOut').onclick = () => zoom(0.8); $('#zoomFit').onclick = fitZoom;
  $('#projName').onchange = e => { state.name = e.target.value.trim() || 'Untitled work area'; autosave(); };
  $('#btnExport').onclick = exportJSON;
  $('#btnImport').onclick = () => $('#fileInput').click();
  $('#fileInput').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => { try {
      let data; try { data = JSON.parse(rd.result); } catch (e) { throw new Error('It’s damaged, or it isn’t a Layout Planner project file. Your current project is unchanged.'); }
      if (isFavFile(data)) return favsFromFile(data);
      const s = deserialize(data); makeRoom().then(ok => { if (!ok) return; showState(s, true); toast('Opened ' + f.name + ' as its own project'); }); } catch (err) { dialog({ title: 'Couldn’t open that file', msg: err.message, cancelText: null }); } };
    rd.readAsText(f); e.target.value = '';
  };
  $('#btnUndo').onclick = undo;
  $('#walkLevel').onchange = e => { pushUndo(); state.settings.walkwayLevel = +e.target.value; refreshAll(); };
  $('#goal').onchange = e => { pushUndo(); state.settings.goal = e.target.value; refreshAll(); };
  // which kinds of zone are drawn. The checks, the figures and the sheet do not change
  for (const id of ['optWalk', 'optKeep', 'optDanger', 'optRoom', 'optNarrow']) $('#' + id).onchange = e => { ui[VIEW_BOXES[id]] = e.target.checked; render(); };
  $('#viewAll').onclick = () => hiddenZones().forEach(id => $('#' + id).click());
  $('#optClear').onchange = e => { ui.showClear = e.target.checked; render(); };
  $$('[data-danger]').forEach(b => b.onclick = () => { const [dx, dy] = b.dataset.danger.split(',').map(Number); toggleDangerSide(dx, dy); });
  $('#edDangerAll').onclick = dangerAllRound;
  $('#btnNewZone').onclick = addZone;
  { const seen = new ResizeObserver(onceDrawn(rulerRoom)); for (const b of ['footer', '#toolbar', '#selTools', '#pickBar', '#previewBanner', '#scoreStrip', '#trafficStrip']) if ($(b)) seen.observe($(b)); }
  new MutationObserver(rulerRoom).observe($('#selTools'), { childList: true });   // other buttons, as wide as before: the bar itself has not changed size
  $('#btnNewArea').onclick = () => { $('#naCS').value = String(state.grid.cellSize); openModal('#areaModal'); $('#naName').value = ''; $$('.naname').forEach(e => e.classList.toggle('hidden', !unnamed())); floorNote(); if (unnamed()) $('#naName').focus(); };
  $('#naCS').onchange = floorNote;
  $('#naCreate').onclick = () => {
    const L = +$('#naL').value, W = +$('#naW').value, cs = +$('#naCS').value, m = Math.max(0, +$('#naM').value | 0);
    if (!(L > 0 && W > 0)) return toast('Enter a length and width');
    const across = cellsDown(L, cs), down = cellsDown(W, cs);
    if (!across || !down) return toast(`The floor needs to be at least one ${cs} m square each way.`);
    const walls = $('#naWalls').checked;
    if (squaresNeeded(L, cs, m, walls) > MAX_SQUARES || squaresNeeded(W, cs, m, walls) > MAX_SQUARES) return toast('That’s too big for this cell size. Try a bigger cell size.');
    const name = unnamed() && $('#naName').value.trim();
    if (name) { state.name = name; $('#projName').value = name; }
    pushUndo();
    resizeTypes(cs);
    const was = state.grid.cellSize;
    state.grid = makeRectArea(L, W, cs, m, $('#naWalls').checked);
    fitTraffic(was / cs);
    state.instances.forEach(i => { i.placed = false; });
    if (ui.preview) exitPreview(true);
    closeModals(); fitZoom(); refreshAll();
    goStep(1);
    const next = trafficView();   // a traffic plan goes on to its own tools
    if (next) { toTrafficTools(); fitZoom(); }
    toast(`Floor created: ${sizeText(across * cs, down * cs)}. Now ${next ? 'draw the areas and routes, with the tools on the left' : 'draw in pillars and walkways'}.`);
  };
  $('#btnResize').onclick = () => {
    const nc = Math.max(5, Math.min(220, +$('#rsCols').value | 0)), nr = Math.max(5, Math.min(220, +$('#rsRows').value | 0));
    if (nc === state.grid.cols && nr === state.grid.rows) return;
    pushUndo(); resizeGrid(nc, nr);
  };
  $('#btnNewObj').onclick = () => { editorInstance = null; openEditor(null); };
  $('#btnPlaceAll').onclick = () => {
    const todo = state.instances.filter(i => !i.placed);
    if (!todo.length) return toast('Everything is already placed');
    pushUndo();
    const con = t => ((t.wall || []).length || (t.zoneId && t.zoneStrict)) ? 1 : 0;
    todo.sort((a, b) => { const ta = typeById(a.typeId), tb = typeById(b.typeId); return (con(tb) - con(ta)) || (tb.cells.length - ta.cells.length); })
      .forEach(i => { smartPlace(i.id); });
    const done = todo.filter(i => i.placed), failed = todo.filter(i => !i.placed);
    showAdded(done, failed);
    refreshAll();
    toast(failed.length ? `Placed ${done.length}; ${failed.length} didn’t fit (${listNames(failed)}).` : `Placed ${todo.length} object${todo.length > 1 ? 's' : ''}. Drag things to tidy up.`);
  };
  wireJobs();
  $('#btnOptimise').onclick = startOptimise;
  $('#btnCancelOpt').onclick = () => { stopWorker(); toast('Search stopped'); };
  $('#pvApply').onclick = () => ui.preview.kind === 'snap' ? restoreSnapshot(ui.preview.id) : ui.preview.kind === 'part' ? applyPart() : applyResult(ui.preview.idx);
  $('#placeByHand').onclick = placeByHand;
  $('#placeRoom').onclick = makeRoomNow;
  $('#placeNoteClose').onclick = () => { ui.addNote = null; renderPlaceNote(); };
  $('#mPlacedBtn').onclick = showWaiting;
  $('#pvExit').onclick = () => exitPreview();
  $$('[data-close]').forEach(b => b.onclick = closeModals);
  $$('.mback').forEach(m => m.addEventListener('mousedown', e => { if (e.target === m && m.id !== 'objModal' && m.id !== 'dlgModal') closeModals(); }));
  // editor
  $$('#edTools button').forEach(b => b.onclick = () => setEdTool(b.dataset.t));
  $('#edClear').onclick = () => { ed.body.clear(); ed.access.clear(); ed.wall.clear(); ed.danger.clear(); renderEditor(); };
  $('#edFill').onclick = () => { const w = +$('#edW').value, d = +$('#edD').value; if (!(w > 0 && d > 0)) return; ed.size = { w, d }; fillRectEditor(w, d); sizeEditor(); };
  $$('[data-side*=","]').forEach(b => b.onclick = () => { const [dx, dy] = b.dataset.side.split(',').map(Number); addSide(dx, dy); });
  $$('[data-wall]').forEach(b => b.onclick = () => { const [dx, dy] = b.dataset.wall.split(',').map(Number); toggleWallSide(dx, dy); });
  $('#edZone').onchange = syncZoneRule;
  $('#edColor').oninput = renderEditor;
  $('#edSave').onclick = saveEditor;
  const ec = $('#edCanvas');
  ec.addEventListener('pointerdown', e => { ed.painting = true; edPaint(e); });
  ec.addEventListener('pointermove', e => { if (ed.painting) edPaint(e); });
  window.addEventListener('pointerup', () => { ed.painting = false; });
  ec.addEventListener('contextmenu', e => e.preventDefault());
  // keyboard
  document.addEventListener('keydown', e => {
    const tag = e.target.tagName;
    if (e.key === 'Tab' && modalOpen()) return trapTab(e);
    // Enter on a button presses that button, so Cancel means cancel
    if (dlgOpen()) { if (e.key === 'Escape') dlgDone(false); else if (e.key === 'Enter' && tag !== 'INPUT' && tag !== 'BUTTON') { e.preventDefault(); dlgDone(true); } return; }
    if (e.key === 'Escape' && modalOpen()) { closeModals(); return; }
    if (e.key === 'Escape' && closePopups()) return;
    if (e.key === 'Escape' && ui.mode === 'measure' && !modalOpen() && tag !== 'INPUT') return measureEsc();
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || modalOpen()) return;
    if (site.at && (e.key === 'PageUp' || e.key === 'PageDown')) { e.preventDefault(); stepStorey(e.key === 'PageUp' ? 1 : -1); return; }
    if (ui.mode === 'traffic' && trafficKeydown(e)) return;
    if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); redo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); exportJSON(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateSelected(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); selectAll(); return; }
    if (e.ctrlKey || e.metaKey) {
      const k = e.key.toLowerCase(), words = String(getSelection());   // words picked out on the page are copied as usual
      if (ui.mode === 'traffic' || e.shiftKey || e.altKey) return;
      if (k === 'c' && !words && copySelected()) e.preventDefault();
      else if (k === 'x' && !words && chosen().length) { e.preventDefault(); cutSelected(); }
      else if (k === 'v') { e.preventDefault(); pasteByKey(); }
      return;
    }
    const d = e.shiftKey ? 5 : 1, by = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
    if (by) { if (nudge(...by)) e.preventDefault(); return; }
    const k = e.key.toLowerCase();
    if (k === 'escape') { if (ui.turning) turnCancel(); else if (ui.resize) resizeCancel(); else if (ui.drag) { ui.drag = null; cv.style.cursor = 'default'; render(); } else if (ui.bgTool) setBgTool(null); else if (ui.placing) stopPlacing(); else if (ui.preview) exitPreview(); else if (ui.selected || selection.size || ui.mode !== 'arrange') deselect(); else goUp(); }
    else if (k === 'r') {
      if (ui.drag && ui.drag.moved && ui.drag.places) turnHeld();
      else if (ui.placing && (ui.placing.place || ui.placing.set)) turnHeld();
      else if (ui.drag && ui.drag.moved) { const n = getRots(typeById(instById(ui.drag.id).typeId)).length; ui.drag.r = (ui.drag.r + 1) % n; Object.assign(ui.drag, dragTarget(ui.drag, ui.drag.x, ui.drag.y)); ui.drag.ok = dragFits(ui.drag, ui.drag.x, ui.drag.y); render(); }
      else if (ui.placing) { const p = ui.placing, n = getRots(typeById(p.typeId)).length; p.r = (p.r + 1) % n; if (p.cell) { const gp = typeById(p.typeId).placement === 'wall' ? snapDraft(p.id, ghostFor(p.id, p.cell, p.r).x, ghostFor(p.id, p.cell, p.r).y, p.r) : ghostFor(p.id, p.cell, p.r, p.at); if (gp.r !== undefined) p.r = gp.r; Object.assign(p, onDrawing(instById(p.id), gp.x, gp.y, p.r)); p.ok = fitsHere(p.id, p.x, p.y, p.r); } render(); }
      else if (ui.selected) rotateSelected();
    }
    else if (k === 'p' && ui.selected) togglePin();
    else if ((k === 'delete' || k === 'backspace') && ui.selected) { e.preventDefault(); askDelete(); }
    else if (k === 'b' && ui.selected) { e.preventDefault(); removeSelected(); }
  });
  window.addEventListener('resize', () => { render(); });
  // say whether the figures pop-up is open, and remember which button opened it
  new MutationObserver(() => {
    const open = !$('#scorePop').classList.contains('hidden');
    $('#btnScore').setAttribute('aria-expanded', open);
    if (open) figuresFrom = document.activeElement?.closest('#warnBtn,#btnScore') || $('#btnScore');
  }).observe($('#scorePop'), { attributes: true, attributeFilter: ['class'] });
  wireDrafts();
  wireTraffic();
  wireLook();
  wireView();
}
/* ---------- the View switches, as they were left ---------- */
const VIEW_KEY = 'layout-planner-view-v1';
const VIEW_BOXES = { optPaths: 'showPaths', optZones: 'showZones', optPlan: 'showPlan', optAccess: 'showAccess', optSpaces: 'showSpaces', optClear: 'showClear', optWalk: 'showWalk', optKeep: 'showKeep', optDanger: 'showDanger', optRoom: 'showRoom', optNarrow: 'showNarrow', optGrid: 'showGrid', optGuides: 'showGuides', optGaps: 'showDragGaps', optRoutes: 'showRoutes', optSigns: 'showSigns', optRoofs: 'showRoofs', optInside: 'showInside' };
// Zones that are switched off, so that View can say so
const hiddenZones = () => ['optZones', 'optSpaces', 'optWalk', 'optKeep', 'optDanger', 'optNarrow', 'optRoutes', 'optSigns'].filter(id => !ui[VIEW_BOXES[id]]);
function showHidden() {
  const n = hiddenZones().length, words = n ? `View · ${n} hidden` : 'View', b = $('#btnView');
  if (b.lastElementChild.textContent === words) return;
  b.lastElementChild.textContent = words;
  b.setAttribute('aria-label', words);
  b.classList.toggle('some', !!n);
  $('#viewAll').classList.toggle('hidden', !n);
}
function wireView() {
  let kept = {};
  try { kept = JSON.parse(localStorage.getItem(VIEW_KEY)) || {}; } catch (e) {}
  for (const [id, key] of Object.entries(VIEW_BOXES)) if (typeof kept[id] === 'boolean') $('#' + id).checked = ui[key] = kept[id];
  // one switch used to do both
  if (typeof kept.optRoom !== 'boolean' && kept.optAccess === true) $('#optRoom').checked = ui.showRoom = true;
  if (['1', '2', '5'].includes(kept.gridDensity)) { $('#gridDensity').value = kept.gridDensity; ui.gridEvery = +kept.gridDensity; }
  // only a real use of a switch is remembered: lessons and plan loading set these for themselves
  [...Object.keys(VIEW_BOXES), 'gridDensity'].forEach(id => $('#' + id).addEventListener('change', () => {
    const el = $('#' + id);
    kept[id] = el.type === 'checkbox' ? el.checked : el.value;
    try { localStorage.setItem(VIEW_KEY, JSON.stringify(kept)); } catch (e) {}
  }));
}
/* ---------- light and dark: follows the device until one is chosen ---------- */
const deviceDark = matchMedia('(prefers-color-scheme: dark)');
const lookNow = () => document.documentElement.dataset.look || (deviceDark.matches ? 'dark' : 'light');
function showLook() { $$('#lookSeg button').forEach(b => b.classList.toggle('on', b.dataset.look === lookNow())); render(); }
function wireLook() {
  $$('#lookSeg button').forEach(b => b.onclick = () => {
    document.documentElement.dataset.look = b.dataset.look;
    try { localStorage.setItem('5s-look', b.dataset.look); } catch (e) {}
    showLook();
  });
  deviceDark.addEventListener('change', showLook);
  showLook();
}
