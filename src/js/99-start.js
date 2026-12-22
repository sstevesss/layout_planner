/* ---------- boot ---------- */
function bootBase() {
  wire();
  wireV5();
  wireTutorial();
  let restored = false;
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) { loadState(deserialize(JSON.parse(raw)), { fit: true }); restored = true; }
  } catch (e) { restored = false; }
  if (!restored) {
    state = blankState();
    state.grid = makeRectArea(12, 8, 0.5, 4, true);
    loadState(state, { fit: true });
    setTimeout(() => openModal('#welcomeModal'), 250);
  } else setTimeout(() => toast('Restored your last session from this browser'), 300);
  setMode('arrange');
  goStep(!restored || !state.types.length ? (restored ? 2 : 1) : state.instances.some(i => i.placed) ? 3 : 2);
}
function bootDrafts() {
  bootBase();
  addDraftUi();
  uiReady = true;
  // Original boot wired handlers before the draft tools existed; point them to the upgraded functions.
  $('#edSave').onclick = saveEditor;
  $('#btnNewObj').onclick = () => {
    editorInstance = null;
    openEditor();
  };
  $('#btnOptimise').onclick = startOptimise;
  const oldLibAdd = $('#libAdd').onclick;
  $('#libAdd').onclick = () => {
    oldLibAdd();
    renderStage();
    if (lastStarterMessage) toast(lastStarterMessage);
  };
  const chooser = $('#lessonModal .mb');
  chooser.querySelector('.planned')?.remove();
  for (const [course, title, desc] of [
    ['building', '3 · Building openings', 'Doors, windows, wall snapping and passage.'],
    ['draft', '4 · Drafts and groups', 'Staging, conflicts, duplication and group moves.'],
    ['areas', '5 · Named areas and rules', 'Prefer versus must, and placement preferences.'],
    ['plan', '6 · Trace a site plan', 'Load your own image, scale it and trace the geometry.'],
  ]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lesson-choice';
    b.innerHTML = `<b>${title}</b><span>${desc}</span>`;
    b.onclick = () => tutStart(course);
    chooser.appendChild(b);
  }
  $('#wcTutTag').textContent = 'Six focused lessons · your pace';
  try {
    const saved = sessionStorage.getItem(LESSON_RECOVERY);
    if (saved) {
      const b = document.createElement('button');
      b.className = 'btn sm';
      b.type = 'button';
      b.textContent = 'Restore project from interrupted lesson';
      b.onclick = () => {
        try {
          loadState(deserialize(JSON.parse(saved)), { fit: true });
          sessionStorage.removeItem(LESSON_RECOVERY);
          b.remove();
        } catch (e) {
          toast('Recovery could not be read. Import your saved project JSON.');
        }
      };
      $('#status').appendChild(b);
    }
  } catch (e) {}
  refreshAll();
}
function boot() {
  addBoxStyles();
  bootDrafts();
  addToolBox();
}
boot();
