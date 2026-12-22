/* ---------- misc UI ---------- */
let toastTimer = null;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), Math.min(12000, Math.max(4000, String(msg).length * 70))); }
let openedFrom = null;
function openModal(id) {
  const m = $(id);
  if (!modalOpen()) openedFrom = document.activeElement;
  m.classList.remove('hidden');
  const box = m.querySelector('.modal');
  box.tabIndex = -1; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', m.querySelector('.mh').textContent.trim());
  box.style.outline = 'none'; box.focus({ preventScroll: true });
}
function closeModals() { if (dlgOpen()) dlgDone(false); $$('.mback').forEach(m => m.classList.add('hidden')); ed.painting = false; openedFrom?.focus?.({ preventScroll: true }); openedFrom = null; }
const modalOpen = () => $$('.mback').some(m => !m.classList.contains('hidden'));
function wire() {
  $$('#paintTypes button').forEach(b => b.onclick = () => usePaint('cells', +b.dataset.v));
  $$('#paintShapes button').forEach(b => b.onclick = () => { ui.paintShape = b.dataset.s; $$('#paintShapes button').forEach(x => x.classList.toggle('on', x === b)); setMode('paint'); });
  $('#paintTypes button[data-v="1"]').classList.add('on'); $('#paintShapes button[data-s="brush"]').classList.add('on');
  $('#brushSize').onchange = e => ui.brush = +e.target.value;
  $$('#modeSeg button').forEach(b => b.onclick = () => { if (ui.placing) stopPlacing(); setMode(b.dataset.mode); renderZones(); });
  $('#optPaths').onchange = e => { ui.showPaths = e.target.checked; render(); };
  $('#optZones').onchange = e => { ui.showZones = e.target.checked; render(); };
  $('#optPlan').onchange = e => { ui.showPlan = e.target.checked; renderPlan(); render(); };
  // walking
  $('#aisle').onchange = e => { pushUndo(); state.settings.aisle = +e.target.value; ui.results = null; renderResults(); refreshAll(); };
  $('#diag').onchange = e => { pushUndo(); state.settings.diagonal = e.target.checked; ui.results = null; renderResults(); refreshAll(); };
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
  $('#btnSnap').onclick = () => saveSnapshot(null, false);
  // export / print
  $('#btnExportImg').onclick = openExport;
  ['#exMain', '#exBefore', '#exPaths', '#exZones', '#exGrid', '#exPlan', '#exLegend', '#exClear'].forEach(id => $(id).onchange = updateExportPreview);
  $('#exTitle').oninput = updateExportPreview;
  $('#exPng').onclick = downloadPNG;
  $('#exPrint').onclick = printExport;
  $('#optAccess').onchange = e => { ui.showAccess = e.target.checked; render(); };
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
    rd.onload = () => { try { const s = deserialize(JSON.parse(rd.result)); pushUndo(); loadState(s, { fit: true }); toast('Opened ' + f.name); } catch (err) { dialog({ title: 'Couldn’t open that file', msg: err.message, cancelText: null }); } };
    rd.readAsText(f); e.target.value = '';
  };
  $('#btnUndo').onclick = undo;
  $('#btnHelp').onclick = () => openModal('#helpModal');
  $('#walkLevel').onchange = e => { pushUndo(); state.settings.walkwayLevel = +e.target.value; ui.results = null; renderResults(); refreshAll(); };
  $('#goal').onchange = e => { pushUndo(); state.settings.goal = e.target.value; ui.results = null; renderResults(); refreshAll(); };
  $('#optClear').onchange = e => { ui.showClear = e.target.checked; render(); };
  $$('[data-danger]').forEach(b => b.onclick = () => { const [dx, dy] = b.dataset.danger.split(',').map(Number); toggleDangerSide(dx, dy); });
  $('#edDangerAll').onclick = dangerAllRound;
  $('#btnNewZone').onclick = addZone;
  const updateNaNote = () => {
    const changed = +$('#naCS').value !== state.grid.cellSize && state.types.length;
    $('#naNote').innerHTML = 'This replaces the current floor and clears painted named areas (the list of areas is kept). Your objects and jobs are kept; placed objects go back to your objects list.' + (changed ? '<br><b class="bad">Heads up:</b> objects are drawn in cells, so changing the cell size changes their real-world size. Check them in step 2.' : '');
  };
  $('#btnNewArea').onclick = () => { $('#naCS').value = String(state.grid.cellSize); openModal('#areaModal'); updateNaNote(); };
  $('#naCS').onchange = updateNaNote;
  $('#naCreate').onclick = () => {
    const L = +$('#naL').value, W = +$('#naW').value, cs = +$('#naCS').value, m = Math.max(0, +$('#naM').value | 0);
    if (!(L > 0 && W > 0)) return toast('Enter a length and width');
    if (Math.round(L / cs) + 2 * m > 220 || Math.round(W / cs) + 2 * m > 220) return toast('That’s too big for this cell size. Try a bigger cell size.');
    pushUndo();
    state.grid = makeRectArea(L, W, cs, m, $('#naWalls').checked);
    state.instances.forEach(i => { i.placed = false; });
    ui.results = null; renderResults(); if (ui.preview) exitPreview(true);
    closeModals(); fitZoom(); refreshAll();
    goStep(1);
    toast(`Floor created: ${L} × ${W} m. Now paint in pillars and walkways.`);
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
    const failed = new Set();
    const con = t => ((t.wall || []).length || (t.zoneId && t.zoneStrict)) ? 1 : 0;
    todo.sort((a, b) => { const ta = typeById(a.typeId), tb = typeById(b.typeId); return (con(tb) - con(ta)) || (tb.cells.length - ta.cells.length); })
      .forEach(i => { if (!autoPlace(i.id)) failed.add(typeById(i.typeId).name); });
    const fail = state.instances.filter(i => !i.placed).length;
    refreshAll();
    toast(fail ? `Placed ${todo.length - fail}; ${fail} didn’t fit (${[...failed].join(', ')}). Check floor space and any wall or area rules.` : `Placed ${todo.length} object${todo.length > 1 ? 's' : ''}. Drag things to tidy up.`);
  };
  $('#btnNewJob').onclick = () => {
    pushUndo();
    state.jobs.push({ id: uid(), name: 'Job ' + (state.jobs.length + 1), color: JOB_COLOURS[state.jobs.length % JOB_COLOURS.length], freq: 1, loop: false, visible: true, steps: [] });
    refreshAll();
  };
  $('#btnOptimise').onclick = startOptimise;
  $('#btnCancelOpt').onclick = () => { stopWorker(); toast('Search stopped'); };
  $('#pvApply').onclick = () => ui.preview.kind === 'snap' ? restoreSnapshot(ui.preview.id) : applyResult(ui.preview.idx);
  $('#pvExit').onclick = () => exitPreview();
  $$('[data-close]').forEach(b => b.onclick = closeModals);
  $$('.mback').forEach(m => m.addEventListener('mousedown', e => { if (e.target === m && m.id !== 'objModal' && m.id !== 'dlgModal') closeModals(); }));
  // editor
  $$('#edTools button').forEach(b => b.onclick = () => setEdTool(b.dataset.t));
  $('#edClear').onclick = () => { ed.body.clear(); ed.access.clear(); ed.wall.clear(); ed.danger.clear(); renderEditor(); };
  $('#edFill').onclick = () => { const w = +$('#edW').value, d = +$('#edD').value; if (!(w > 0 && d > 0)) return; fillRectEditor(w, d); sizeEditor(); };
  $$('[data-side]').forEach(b => b.onclick = () => { const [dx, dy] = b.dataset.side.split(',').map(Number); addSide(dx, dy); });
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
    if (dlgOpen()) { if (e.key === 'Escape') dlgDone(false); else if (e.key === 'Enter' && e.target.tagName !== 'INPUT') { e.preventDefault(); dlgDone(true); } return; }
    if (e.key === 'Escape' && modalOpen()) { closeModals(); return; }
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || modalOpen()) return;
    if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); redo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); exportJSON(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateSelected(); return; }
    if (e.ctrlKey || e.metaKey) return;
    const d = e.shiftKey ? 5 : 1, by = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
    if (by) { if (nudge(...by)) e.preventDefault(); return; }
    const k = e.key.toLowerCase();
    if (k === 'escape') { if (closeMenus()) return; if (ui.bgTool) setBgTool(null); else if (ui.placing) stopPlacing(); else if (ui.preview) exitPreview(); else { ui.selected = null; selection.clear(); updateSelTools(); render(); } }
    else if (k === 'r') {
      if (ui.drag && ui.drag.moved) { const n = getRots(typeById(instById(ui.drag.id).typeId)).length; ui.drag.r = (ui.drag.r + 1) % n; ui.drag.ok = canPlace(ui.drag.id, ui.drag.x, ui.drag.y, ui.drag.r); render(); }
      else if (ui.placing) { const p = ui.placing, n = getRots(typeById(p.typeId)).length; p.r = (p.r + 1) % n; if (p.cell) { Object.assign(p, ghostFor(p.id, p.cell, p.r)); p.ok = canPlace(p.id, p.x, p.y, p.r); } render(); }
      else if (ui.selected) rotateSelected();
    }
    else if (k === 'p' && ui.selected) togglePin();
    else if (k === 'delete' && ui.selected) { e.preventDefault(); removeSelected(); }
  });
  window.addEventListener('resize', () => render());
  wireDrafts();
  wireLook();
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
