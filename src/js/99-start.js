/* ---------- start ---------- */
function boot() {
  wire();
  wireV5();
  wireSizes();
  wireSpace();
  wireTutorial();
  wireProjects();
  wireViews();
  wirePlaces();
  wireZoom();
  fitHeader();   // before the floor is sized to the room that is left
  const found = startProjects(), restored = found === 'opened';
  if (newerLeft !== null) setTimeout(() => dialog({ title: NEWER_SAYS, msg: `“${newerLeft}” has been left as it is. ${restored ? `“${state.name}” is open instead.` : 'You are starting with an empty floor.'}`, cancelText: null }), 250);
  else if (found === 'unreadable') setTimeout(() => dialog({ title: 'Your last project could not be read', msg: 'It has been left where it is, untouched. You are starting with an empty floor.', cancelText: null }), 250);
  else if (!restored) setTimeout(askStart, 250);
  else setTimeout(() => toast('Welcome back. Your last project is open'), 300);
  setMode('arrange');
  if (restored) goSaved(); else goStep(1);
  try {
    const saved = sessionStorage.getItem(LESSON_RECOVERY);
    if (saved) {
      const b = document.createElement('button');
      b.className = 'btn';
      b.type = 'button';
      b.textContent = 'Bring back the project you had before the lesson';
      // it never takes the place of another project: it opens as its own if the open one differs
      b.onclick = async () => {
        try {
          const data = JSON.parse(saved), s = deserialize(data);
          flushSave();
          if (contentOf(data) === contentOf(serializeProject())) toast('That project is already open');
          else if (await makeRoom()) showState(s, true);
          else return;
          sessionStorage.removeItem(LESSON_RECOVERY);
          b.remove();
        } catch (e) {
          toast(e.newer ? NEWER_SAYS : 'That copy could not be read. Open your saved project file instead.');
        }
      };
      $('#scoreStrip').before(b);
    }
  } catch (e) {}
  refreshAll();
  startNewScreen();   // moves parts of the page about, so after everything is wired
}
boot();
