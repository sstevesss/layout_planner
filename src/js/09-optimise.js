/* ---------- optimise ---------- */
function workerSource() {
  return `const core=(${CORE.toString()})();
onmessage=e=>{try{const res=core.optimise(e.data,p=>postMessage({type:'progress',p}));postMessage({type:'done',res});}
catch(err){postMessage({type:'error',message:String(err&&err.message||err)});}};`;
}
// Jobs the optimiser can use (2+ steps and a frequency above 0)
const usableJobs = () => state.jobs.filter(j => (+j.freq || 0) > 0 && j.steps.filter(s => typeById(s)).length >= 2);
function resolveGoal() {
  const g0 = GOALS[state.settings.goal] ? state.settings.goal : 'auto';
  if (g0 !== 'auto') return g0;
  return usableJobs().length ? 'walk' : 'space';
}
function startOptimiseBase() {
  if (ui.worker) return;
  if (ui.preview) exitPreview();
  const P = prepareSearch(buildP());
  if (!P.instances.length) return toast('Add some objects first (step 2)');
  const goal = resolveGoal();
  const usable = P.jobs.filter(j => j.steps.length >= 2 && j.freq > 0);
  if (goal !== 'space' && !usable.length) return toast('Add a job with two or more steps and a frequency above 0, or set the goal to Maximise open space');
  const ev = core.evaluate(buildP());   // the live layout (ui.lastEval may still be a preview)
  const allPlaced = state.instances.every(i => i.placed);
  const baseOK = allPlaced && ev && !ev.invalid.length && !checkLayout().length;
  const walkOK = baseOK && !ev.blocked && ev.jobs.every(j => j.empty || j.total !== undefined) && ev.jobs.some(j => j.total !== undefined);
  const baseline = {
    walk: walkOK ? ev.total : null, off: walkOK ? ev.offTotal : null, dang: walkOK ? ev.dangTotal : null,
    clear: baseOK ? ev.space.largest.area : null, dead: baseOK ? ev.space.dead : null, hasWalk: ev ? ev.hasWalk : false,
    out: ev && ev.zoneOut ? ev.zoneOut.length : 0
  };
  const totalF = usable.reduce((s, j) => s + j.freq, 0), cs = state.grid.cellSize, zp = +$('#zonePref').value;
  // Temporary optional units for "fit as many as possible" types
  const temp = [], floorCells = state.grid.cells.reduce((s, v) => s + (v === 1 ? 1 : 0), 0);
  state.types.forEach((t, ti) => {
    if (!t.fill || !t.cells.length) return;
    const extra = Math.min(FILL_CAP, Math.floor(floorCells / t.cells.length)) - t.qty;
    for (let k = 0; k < extra; k++) {
      const it = { id: 'tmp-' + uid(), typeId: t.id, x: 0, y: 0, r: 0, placed: false, pinned: false };
      temp.push(it);
      P.ids.push(it.id);
      P.instances.push({ t: ti, x: 0, y: 0, r: 0, placed: false, pinned: false, optional: true });
    }
  });
  P.goal = goal;
  // "Prefer zone" penalty: an object fully outside its zone costs this many metres of walking per job run.
  // Rules: each cell a rule is out by costs ~10 cells of walking per job run, so rules win unless impossible.
  // Space mode has no walking to compare with, so penalties are set against the space score (cells) instead.
  const zoneW = goal === 'space' ? zp * 30 : totalF * zp / cs;
  const ruleW = goal === 'space' ? 50 : totalF * 10;
  P.params = { moveWeight: +state.settings.moveWeight || 0, ...EFFORT[$('#effort').value], fromCurrent: $('#fromCurrent').checked, zoneW, ruleW, tidyW: 0.05 * totalF, lambda: 0.5 * totalF };
  const realIds = P.ids.filter(id => !id.startsWith('tmp-')), ids = P.ids.slice(), stamp = JSON.stringify(realIds);
  $('#optRun').classList.remove('hidden'); $('#btnOptimise').disabled = true; $('#optBar').style.width = '0%'; $('#optMsg').textContent = 'Starting…';
  const t0 = performance.now();
  const finish = res => {
    res.results = res.results.filter(r => resultValid(P,r));
    stopWorker();
    const secs = ((performance.now() - t0) / 1000).toFixed(1);
    if (!res.results.length) {
      const nm = res.fails[0], t = nm && state.types.find(x => x.name === nm);
      const hint = t && ((t.wall || []).length || (t.zoneId && t.zoneStrict)) ? ' It has a wall or “must stay inside” area rule, so check there’s a valid spot for it.' : ' Add floor area or reduce quantities.';
      const msg='No valid layout found in this search. This is not proof that the layout is impossible.'+(nm?' Check '+nm+' and its constraints.':' Try a longer search or review fixed positions, access spaces and available floor.');toast(msg);$('#persistent').textContent=msg;$('#persistent').classList.remove('hidden');
      ui.results = null; renderResults(); return;
    }
    ui.results = { list: res.results, ids, stamp, temp, goal, baseline, secs, fails: res.fails, draftBaseline: !!checkLayout().length, fullStamp: JSON.stringify(buildP().ids) };
    renderResults();
    previewResult(0);
  };
  const fail = msg => { stopWorker(); toast('Optimiser error: ' + msg); };
  const runInline = () => {
    $('#optMsg').textContent = 'Running (the page may pause briefly)…';
    setTimeout(() => { try { finish(core.optimise(P, null)); } catch (e) { fail(e.message); } }, 60);
  };
  let w = null;
  try { w = new Worker(URL.createObjectURL(new Blob([workerSource()], { type: 'text/javascript' }))); } catch (e) { w = null; }
  if (!w) { ui.worker = { terminate() {} }; runInline(); return; }
  ui.worker = w;
  w.onmessage = e => {
    const m = e.data;
    if (m.type === 'progress') { $('#optBar').style.width = Math.round(m.p.frac * 100) + '%'; $('#optMsg').textContent = `Search ${m.p.restart} of ${m.p.restarts}…`; }
    else if (m.type === 'done') finish(m.res);
    else if (m.type === 'error') fail(m.message);
  };
  w.onerror = ev2 => { ev2.preventDefault(); w.terminate(); runInline(); };
  w.postMessage(P);
}
function startOptimise() {
  if (ui.worker) return;
  const issues = checkLayout(),
    fixed = it => it && (it.pinned || typeOf(it).placement === 'wall');
  const blocked = issues.filter(i => i.ids.every(id => fixed(instById(id))));
  const stagedBuildings = state.instances.filter(i => !i.placed && typeOf(i).layer === 'building');
  if (blocked.length || stagedBuildings.length) {
    $('#persistent').textContent = stagedBuildings.length
      ? 'Place or remove staged building features before optimising. Building positions are not guessed.'
      : 'Fixed objects conflict. Review the highlighted objects, move them manually or unfix movable contents.';
    $('#persistent').classList.remove('hidden');
    openReview();
    return;
  }
  $('#persistent').classList.add('hidden');
  startOptimiseBase();
}

function stopWorker() {
  if (ui.worker) { try { ui.worker.terminate(); } catch (e) {} }
  ui.worker = null;
  $('#optRun').classList.add('hidden'); $('#btnOptimise').disabled = false;
}
function resultsStale() { return !ui.results || (ui.results.fullStamp || ui.results.stamp) !== JSON.stringify(buildP().ids); }
// "▼ 12%" style change (lower is better unless up=true), or '' when there's nothing to compare with
function chg(now, before, label, upGood) {
  if (before == null || now == null) return '';
  if (before <= 1e-9) return now <= 1e-9 ? '' : `<span class="${upGood ? 'good' : 'bad'}">${label} ▲</span>`;
  const pct = (now - before) / before * 100;
  if (Math.abs(pct) < 0.5) return `<span class="muted">${label} no change</span>`;
  const good = upGood ? pct > 0 : pct < 0;
  return `<span class="${good ? 'good' : 'bad'}">${pct < 0 ? '▼' : '▲'} ${Math.abs(pct).toFixed(0)}% ${label}</span>`;
}
// Short text summary of one optimiser result
function resultLines(r, R) {
  const cs = state.grid.cellSize, a = cs * cs, B = R.baseline, L = r.space.largest, lines = [];
  const walkGoal = R.goal !== 'space';
  const clearTxt = L.area ? `${fmtM(L.w * cs)} × ${fmtM(L.h * cs)} m clear (${fmtM(L.area * a)} m²)` : 'no clear area';
  if (r.unreach) {
    lines.push(`<span class="bad">⚠ ${r.unreachObjs ? `can’t reach ${r.unreachObjs} object${r.unreachObjs > 1 ? 's' : ''}` : `${r.unreach} blocked leg${r.unreach > 1 ? 's' : ''}`}</span>`);
  }
  if (walkGoal) {
    const bits = [chg(r.cost, B.walk, 'walking'), B.hasWalk ? chg(r.off, B.off, 'off walkway') : ''].filter(Boolean);
    if (bits.length) lines.push(bits.join(' · ') + (B.walk != null ? ` <span class="muted">vs current</span>` : ''));
    if (B.hasWalk) lines.push(`<span class="muted">${fmtM(r.off * cs)} m off walkway per shift</span>`);
    if (B.walk != null && B.hasWalk && r.cost > B.walk + 1e-9 && r.off < B.off - 1e-9) lines.push('<span class="muted">Walks a little further to stay on walkways.</span>');
    if (r.dang > 1e-9) lines.push(`<span class="bad">${fmtM(r.dang * cs)} m through exclusion zones per shift</span>`);
  }
  if (R.goal !== 'walk') {
    const bits = [chg(L.area, B.clear, 'clear area', true), chg(r.space.dead, B.dead, 'dead space')].filter(Boolean);
    if (bits.length) lines.push(bits.join(' · ') + ' <span class="muted">vs current</span>');
    lines.push(`<span class="muted">${clearTxt} · dead space ${fmtM(r.space.dead * a)} m²</span>`);
  }
  state.types.forEach((t, ti) => { if (t.fill && r.fill[ti] != null) lines.push(`Fits <b>${r.fill[ti]} × ${esc(t.name)}</b> <span class="muted">(you asked for ${t.qty})</span>`); });
  if (r.outside) lines.push(`<span class="amber">${r.outside} object${r.outside > 1 ? 's' : ''} outside preferred area</span>`);
  if (r.broken) lines.push(`<span class="bad">${r.broken} placement rule${r.broken > 1 ? 's' : ''} not met</span>`);
  return lines;
}
function resultHead(r, R) {
  const cs = state.grid.cellSize;
  if (R.goal === 'space') return r.space.largest.area ? `${fmtM(r.space.largest.area * cs * cs)} m² clear` : '–';
  return r.blocked ? '–' : fmtM(r.cost * cs) + ' m/shift';
}
function renderResultsBase() {
  const el = $('#results'), R = ui.results;
  if (!R) { el.innerHTML = ''; return; }
  const noBase = R.goal === 'space' ? R.baseline.clear == null : R.baseline.walk == null;
  let h = `<div class="small muted" style="margin-top:10px">${R.list.length} option${R.list.length > 1 ? 's' : ''} found in ${R.secs}s · goal: ${GOALS[R.goal]}${noBase ? ' · set out a complete current layout to see a before/after comparison' : ''}</div>`;
  if (R.fails.length) h += `<div class="small bad">Some searches couldn’t fit everything (${esc(R.fails[0])}).</div>`;
  R.list.forEach((r, i) => {
    h += `<div class="res ${ui.preview && ui.preview.kind === 'opt' && ui.preview.idx === i ? 'on' : ''}"><div class="t"><span>Option ${i + 1}</span><span>${resultHead(r, R)}</span></div>
      ${resultLines(r, R).map(x => `<div class="small">${x}</div>`).join('')}<div class="row" style="margin-top:5px"><button class="btn sm" data-pv="${i}">Preview</button><button class="btn sm primary" data-ap="${i}">Apply</button></div></div>`;
  });
  if (R.list.length > 1 && R.goal !== 'space' && R.baseline.hasWalk) h += `<div class="small muted" style="margin-top:6px">Options are ranked by walking with the walkway rule applied, so one with slightly more walking can rank higher if much less of it is off walkways.</div>`;
  el.innerHTML = h;
  el.querySelectorAll('[data-pv]').forEach(b => b.onclick = () => previewResult(+b.dataset.pv));
  el.querySelectorAll('[data-ap]').forEach(b => b.onclick = () => applyResult(+b.dataset.ap));
}
function renderResults() {
  renderResultsBase();
  if (!uiReady || !ui.results) return;
  const R = ui.results;
  $$('#results .res').forEach((e, k) => {
    const map = resultMap(k),
      ev = core.evaluate(buildP(map)),
      issues = checkLayout(map);
    const line = document.createElement('div');
    line.className = 'small';
    line.style.marginTop = '6px';
    line.textContent =
      `${issues.length} geometric conflicts · ${movedCount(map)} existing objects moved · ${fmtM(ev.space.largest.area * state.grid.cellSize ** 2)} m² largest clear area` +
      (state.jobs.length && !ev.blocked ? ` · ${fmtM(ev.total * state.grid.cellSize)} m/shift` : '');
    e.appendChild(line);
  });
  if (R.draftBaseline)
    $('#results').insertAdjacentHTML(
      'afterbegin',
      '<div class="d-banner">Before layout has unresolved issues. Improvement percentages are withheld; compare the proposed layout itself.</div>',
    );
}

function resultMap(i) {
  const r = ui.results.list[i], map = {};
  ui.results.ids.forEach((id, k) => { if (r.PL[k]) map[id] = { x: r.X[k], y: r.Y[k], r: r.R[k] }; });
  return map;
}
function previewResult(i) {
  if (resultsStale()) { ui.results = null; renderResults(); return toast('Your objects changed since this run. Optimise again.'); }
  if (ui.bgTool) setBgTool(null);
  ui.preview = { kind: 'opt', idx: i, map: resultMap(i) };
  ui.selected = null; ui.placing = null;
  $('#pvApply').textContent = 'Apply this layout';
  const r = ui.results.list[i], cs = state.grid.cellSize;
  const what = ui.results.goal === 'space' ? `largest clear area ${fmtM(r.space.largest.area * cs * cs)} m²` : r.blocked ? 'has blocked legs' : fmtM(r.cost * cs) + ' m walking per shift';
  $('#previewText').innerHTML = `Previewing <b>Option ${i + 1}</b> · ${what}`;
  $('#previewBanner').classList.remove('hidden');
  updateSelTools(); renderResults(); renderSnapshots(); scheduleEval(); render();
}
function exitPreview(silent) {
  ui.preview = null; $('#previewBanner').classList.add('hidden');
  renderSnapshots();
  renderResults(); if (!silent) { scheduleEval(); render(); }
}
function applyResultBase(i) {
  if (resultsStale()) { ui.results = null; renderResults(); return toast('Your objects changed since this run. Optimise again.'); }
  pushUndo();
  // Keep the "before" layout so the improvement can be shown and reversed later
  const curK = mapKey(currentMap());
  let saved = null;
  if (Object.keys(currentMap()).length && !state.snapshots.some(sn => mapKey(snapMap(sn)) === curK))
    saved = saveSnapshot('Before optimise ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), true);
  const map = resultMap(i);
  state.instances.forEach(it => { const p = map[it.id]; if (p) { it.x = p.x; it.y = p.y; it.r = p.r; it.placed = true; } });
  // "Fit as many" units become real objects and the quantity becomes the count that fitted
  let added = 0;
  for (const tmp of ui.results.temp) {
    const p = map[tmp.id];
    if (!p) continue;
    state.instances.push({ id: uid(), typeId: tmp.typeId, x: p.x, y: p.y, r: p.r, placed: true, pinned: false });
    added++;
  }
  if (added) {
    state.types.forEach(t => { if (t.fill) t.qty = state.instances.filter(x => x.typeId === t.id).length; });
    ui.results = null;
  }
  ui.preview = null; $('#previewBanner').classList.add('hidden');
  ui.lastApplied = Date.now();
  validateLayout(); renderResults(); refreshAll();
  toast(`Option ${i + 1} applied` + (saved ? `. Your previous layout is kept as “${saved.name}” in Saved layouts.` : '') + ' · Ctrl+Z to undo');
}
function applyResult(i) {
  if (!ui.results) return;
  const map = resultMap(i),
    issues = checkLayout(map);
  if (issues.length) {
    $('#persistent').textContent = 'This option no longer satisfies the current geometry. Run the optimiser again.';
    $('#persistent').classList.remove('hidden');
    return;
  }
  applyResultBase(i);
  selection.clear();
}
function renderOptSummary() {
  if (!uiReady) return;
  const staged = state.instances.filter(i => !i.placed).length,
    fixed = state.instances.filter(i => i.placed && (i.pinned || typeOf(i).placement === 'wall')).length;
  $('#optCounts').textContent =
    `${state.instances.filter(i => i.placed).length} on floor · ${staged} staged · ${fixed} fixed · ${state.instances.filter(i => i.placed && !i.pinned && typeOf(i).placement !== 'wall').length} movable. Openings stay fixed; other building features can be unfixed in Details.`;
  $('#includeStaged').checked = state.settings.includeStaged !== false;
  $('#moveWeight').value = String(state.settings.moveWeight || 0);
}
