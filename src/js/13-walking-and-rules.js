/* ---------- walking settings ---------- */
function renderWalk() {
  const sel = $('#aisle'), a = +state.settings.aisle || 0;
  if (!sel.options.length || sel.dataset.v !== String(a)) {
    const vals = AISLES.includes(a) ? AISLES : AISLES.concat([a]).sort((x, y) => x - y);
    sel.innerHTML = vals.map(v => `<option value="${v}">${v ? fmtM(v) + ' m' : 'No minimum'}</option>`).join('');
    sel.value = String(a); sel.dataset.v = String(a);
  }
  $('#diag').checked = !!state.settings.diagonal;
  const k = walkK(), cs = state.grid.cellSize;
  const wl = $('#walkLevel'), lv = Math.max(0, Math.min(5, state.settings.walkwayLevel | 0));
  if (!wl.options.length) wl.innerHTML = WALK_LEVELS.map((l, i) => `<option value="${i}">${l.name}</option>`).join('');
  wl.value = String(lv);
  $('#walkNote').textContent = WALK_LEVELS[lv].note + (hasWalkCells() ? '' : ' (There is no walkway yet, so this has no effect.)');
  $('#aisleNote').innerHTML = a ? `Walking paths must be at least <b>${k} square${k > 1 ? 's' : ''} (${fmtM(k * cs)} m)</b> wide${Math.abs(k * cs - a) > 1e-6 ? ', rounded up to whole squares' : ''}. Gaps narrower than this show red.` : 'Paths can squeeze through any gap one square wide.';
}
function renderGoal() {
  const g0 = GOALS[state.settings.goal] ? state.settings.goal : 'auto';
  $('#goal').value = g0;
  const notes = {
    walk: 'Shortest walking for your jobs. Objects not in a job are tucked against walls and each other.',
    balanced: 'Short walking while keeping as much open floor as it can.',
    space: 'Packs objects against walls, area edges and each other for the biggest open area. Jobs are ignored.'
  };
  const g = resolveGoal();
  $('#goalNote').textContent = g0 === 'auto' ? `Auto picked: ${GOALS[g]} (${g === 'walk' ? 'you have jobs to measure' : 'no jobs with 2+ steps yet'}).` : notes[g];
}
