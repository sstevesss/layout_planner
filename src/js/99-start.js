/* ---------- start ---------- */
function boot() {
  wire();
  wireV5();
  wireSizes();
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
  } else setTimeout(() => toast('Welcome back. Your last project is open'), 300);
  setMode('arrange');
  goStep(!restored || !state.types.length ? (restored ? 2 : 1) : state.instances.some(i => i.placed) ? 3 : 2);
  try {
    const saved = sessionStorage.getItem(LESSON_RECOVERY);
    if (saved) {
      const b = document.createElement('button');
      b.className = 'btn';
      b.type = 'button';
      b.textContent = 'Bring back the project you had before the lesson';
      b.onclick = () => {
        try {
          loadState(deserialize(JSON.parse(saved)), { fit: true });
          sessionStorage.removeItem(LESSON_RECOVERY);
          b.remove();
        } catch (e) {
          toast('That copy could not be read. Open your saved project file instead.');
        }
      };
      $('#scoreStrip').before(b);
    }
  } catch (e) {}
  refreshAll();
}
boot();
