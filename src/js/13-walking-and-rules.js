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
  if (!wl.options.length) wl.innerHTML = WALK_LEVELS.map((l, i) => `<option value="${i}">${i} · ${l.name}</option>`).join('');
  wl.value = String(lv);
  const ws = $('#walkSimple'), simpleOpts = [[0, 'Off (shown only)'], [1, 'Prefer walkways (workshop)'], [5, 'Must use walkways (forklift yard)']];
  if (![0, 1, 5].includes(lv)) simpleOpts.push([lv, 'Custom: ' + WALK_LEVELS[lv].name]);
  ws.innerHTML = simpleOpts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  ws.value = String(lv);
  $('#walkNote').textContent = WALK_LEVELS[lv].note + (hasWalkCells() ? '' : ' (No green walkway painted yet, so this has no effect.)');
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
/* ---------- placement rules ---------- */
function renderRules() {
  const el = $('#rules'); el.innerHTML = '';
  // Rules are an Advanced thing, but once there are any they show in Simple too, so they can be changed or removed
  el.closest('section').classList.toggle('adv', !state.rules.length);
  if (!state.rules.length) { el.innerHTML = '<div class="empty">No rules yet.</div>'; return; }
  const opts = sel => state.types.map(t => `<option value="${t.id}" ${t.id === sel ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
  state.rules.forEach((r, k) => {
    const card = document.createElement('div'); card.className = 'card rule';
    card.innerHTML = `<div class="row"><select data-a="a" aria-label="First object" style="flex:1;min-width:0">${opts(r.a)}</select>
      <select data-a="kind" aria-label="Rule"><option value="near" ${r.kind === 'near' ? 'selected' : ''}>within</option><option value="apart" ${r.kind === 'apart' ? 'selected' : ''}>at least</option></select></div>
      <div class="row" style="margin-top:5px"><input type="number" min="0" step="0.5" value="${r.dist}" data-a="dist" aria-label="Distance in metres" style="width:58px"><span class="muted">m ${r.kind === 'near' ? 'of' : 'from'}</span>
      <select data-a="b" aria-label="Second object" style="flex:1;min-width:0">${opts(r.b)}</select><button class="iconbtn" data-a="del" title="Delete rule" aria-label="Delete rule">${icon('trash')}</button></div>
      <div class="rstat small" id="rs-${r.id}"></div>`;
    const q = x => card.querySelector(x);
    const upd = f => e => { pushUndo(); f(e.target.value); refreshAll(); };
    q('[data-a=a]').onchange = upd(v => r.a = v);
    q('[data-a=b]').onchange = upd(v => r.b = v);
    q('[data-a=kind]').onchange = upd(v => r.kind = v);
    q('[data-a=dist]').onchange = upd(v => r.dist = Math.max(0, +v || 0));
    q('[data-a=del]').onclick = () => { pushUndo(); state.rules.splice(k, 1); refreshAll(); };
    el.appendChild(card);
  });
  updateRuleStatus();
}
function updateRuleStatus() {
  const ev = ui.lastEval; if (!ev || !ev.rules) return;
  const cs = state.grid.cellSize;
  // ev.rules only covers valid rules, in order
  const valid = state.rules.filter(r => typeById(r.a) && typeById(r.b));
  valid.forEach((r, k) => {
    const el = document.getElementById('rs-' + r.id), st = ev.rules[k]; if (!el || !st) return;
    const same = r.a === r.b;
    if (st.na) el.innerHTML = `<span class="muted">${same ? 'Place at least two of these' : 'Place both objects'} to check this rule.</span>`;
    else if (r.kind === 'near') el.innerHTML = st.ok ? `<span class="good">Met</span> <span class="muted">· furthest is ${fmtM(st.worst * cs)} m</span>` : `<span class="bad">Not met · furthest is ${fmtM(st.worst * cs)} m (limit ${fmtM(r.dist)} m)</span>`;
    else el.innerHTML = st.ok ? `<span class="good">Met</span> <span class="muted">· closest is ${fmtM(st.worst * cs)} m</span>` : `<span class="bad">Not met · closest is ${fmtM(st.worst * cs)} m (needs ${fmtM(r.dist)} m)</span>`;
  });
}
function addRule() {
  if (!state.types.length) return toast('Add objects first (step 2)');
  pushUndo();
  const a = state.types[0].id, b = (state.types[1] || state.types[0]).id;
  state.rules.push({ id: uid(), a, b, kind: 'near', dist: 5 });
  refreshAll();
}
