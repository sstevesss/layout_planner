/* ---------- optimise ---------- */
function workerSource() {
  return `const core=(${CORE.toString()})(),spots=(${SPOTS.toString()})(core),few=(${FEW.toString()})(core,spots);
onmessage=e=>{try{const d=e.data,res=d.few?few.search(d.few,p=>postMessage({type:'progress',p})):d.explain?spots.explain(d.explain,d.tries):core.optimise(d,p=>postMessage({type:'progress',p}));postMessage({type:'done',res});}
catch(err){postMessage({type:'error',message:String(err&&err.message||err)});}};`;
}
// How many searches to run at once. Each starts from its own luck, so the best of several varies far less than one.
// About half of what the computer can do at once, so that it stays usable
let noCrew = false;   // no background searches here: one at a time, and the page waits, so no extra looks either
const crewSize = () => noCrew ? 1 : Math.max(1, Math.min(6, Math.floor((navigator.hardwareConcurrency || 2) / 2)));
// One background search for each message. done(results of those that finished); inline() when there can be none in the background.
// ui.worker stands for all of them, so Cancel stops them together
function runCrew(msgs, { progress, done, inline, fail }) {
  const team = [], got = [], fracs = msgs.map(() => 0), t0 = performance.now();
  let left = msgs.length, late = 0, over = false, broke = '', url = '';
  const mine = { terminate() { over = true; clearTimeout(late); team.forEach(w => w.terminate()); URL.revokeObjectURL(url); } };
  const alone = () => { noCrew = true; mine.terminate(); inline(); };
  const end = () => { if (over) return; mine.terminate(); done(got); };
  const lost = why => { broke = broke || why; if (--left) return; if (got.length) end(); else if (!over) { mine.terminate(); fail(broke); } };
  ui.worker = mine;
  try {
    url = URL.createObjectURL(new Blob([workerSource()], { type: 'text/javascript' }));
    msgs.forEach(() => team.push(new Worker(url)));
  } catch (e) { if (!team.length) return alone(); left = team.length; }
  team.forEach((w, i) => {
    w.onmessage = e => {
      if (over) return;
      const m = e.data;
      if (m.type === 'progress') { fracs[i] = m.p.frac; progress?.(m.p, fracs.reduce((a, b) => a + b, 0) / team.length); }
      else if (m.type === 'error') lost(m.message);
      else if (m.type === 'done') {
        fracs[i] = 1;
        got.push(m.res);
        if (!--left) return end();
        // one that is held up does not keep the rest waiting: it gets half as long again
        if (!late && m.res.results.length) late = setTimeout(end, Math.max(500, (performance.now() - t0) / 2));
      }
    };
    w.onerror = e => { e.preventDefault(); if (over) return; if (left === 1 && !got.length && !broke) return alone(); lost(''); };
    w.postMessage(msgs[i]);
  });
}
// what several searches found, as if one had, in the order the search itself uses
const joinFound = list => list.length === 1 ? list[0] : { ...list[0], fails: list.flatMap(r => r.fails), results: list.flatMap(r => r.results).sort((a, b) => a.unreach - b.unreach || a.obj - b.obj) };
// Jobs the optimiser can use (2+ steps and a frequency above 0)
const usableJobs = () => state.jobs.filter(j => (+j.freq || 0) > 0 && j.steps.filter(s => areaOf(s) || typeById(specificId(s) ? instById(specificId(s))?.typeId : s)).length >= 2);
function resolveGoal() {
  const g0 = GOALS[state.settings.goal] ? state.settings.goal : 'auto';
  if (g0 !== 'auto') return g0;
  return usableJobs().length ? 'walk' : 'space';
}
let lastFound = null;   // the best of the last search, so that pressing the button again never gives less
function startOptimiseBase() {
  if (ui.worker) return;
  if (ui.preview) exitPreview();
  const P = prepareSearch(buildP());
  if (!P.instances.length) return toast('Add some objects first');
  const goal = resolveGoal();
  const usable = P.jobs.filter(j => j.steps.length >= 2 && j.freq > 0);
  if (goal !== 'space' && !usable.length) return toast('Add a job with two or more steps and a frequency above 0, or set the goal to Maximise open space');
  const ev = core.evaluate(standingP());   // the live layout (ui.lastEval may still be a preview)
  const allPlaced = state.instances.every(i => i.placed);
  const baseOK = allPlaced && ev && !ev.invalid.length && !errorsOf(checkLayout()).length;
  const walkOK = baseOK && !ev.blocked && ev.jobs.every(j => j.empty || j.total !== undefined) && ev.jobs.some(j => j.total !== undefined);
  // open space is compared on the floor the search uses, where vehicle routes and areas are kept clear
  const spaceNow = baseOK ? openSpace(null, true) : null;
  const baseline = {
    walk: walkOK ? ev.total : null, off: walkOK ? ev.offTotal : null, dang: walkOK ? ev.dangTotal : null,
    clear: baseOK ? spaceNow.largest.area : null, dead: baseOK ? spaceNow.dead : null, hasWalk: ev ? ev.hasWalk : false,
    out: ev && ev.zoneOut ? ev.zoneOut.length : 0
  };
  const finely = baseOK ? fineFigures(null) : null;   // the same, as it is shown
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
  if (!ui.mayMove) addGaps(P);
  // "Prefer zone" penalty: an object fully outside its zone costs this many metres of walking per job run.
  // Rules: each cell a rule is out by costs ~10 cells of walking per job run, so rules win unless impossible.
  // Space mode has no walking to compare with, so penalties are set against the space score (cells) instead.
  // Balanced sets them against both, or a bigger clear space would be bought by moving things out of their areas.
  const zoneW = goal === 'space' ? zp * 30 : totalF * zp / cs + (goal === 'balanced' ? totalF * zp * 1.25 / (cs * cs) : 0);
  const ruleW = goal === 'space' ? 50 : totalF * 10;
  if (ui.mayMove) { clearNone(); return searchFew({ goal, baseline, finely, zoneW, ruleW, totalF }); }
  const effort = ui.effortOnce || $('#effort').value;
  ui.effortOnce = null;
  clearNone();
  P.params = { moveWeight: +state.settings.moveWeight || 0, ...EFFORT[effort], fromCurrent: $('#fromCurrent').checked, zoneW, ruleW, tidyW: 0.05 * totalF, lambda: 0.5 * totalF };
  const ids = P.ids.slice(), stamp = searchStamp(), draftBaseline = !!errorsOf(checkLayout()).length;
  const t0 = performance.now();
  let tight = '', looks = 0, found = false;
  const pool = [], again = lastFound && lastFound.stamp === stamp && !temp.length ? lastFound.list : [];
  const finish = res => {
    res.results = res.results.filter(r => resultValid(P,r));
    stopWorker();
    // Nothing keeps the exclusion zones off the walkways: search again without that rule, and say so
    if (!res.results.length && P.keepWalksClear && P.types.some(t => t.rots.some(r => r.danger.length))) { P.keepWalksClear = false; return search(); }
    // nor is there always room for the walking room
    if (P.gaps) {
      found = found || res.results.length > 0;
      pool.push(...res.results.filter(r => noWorse(r, goal, baseline)));
      // one search can be unlucky, or leave a bay with no way to it: look again, unless each look is slow
      const quick = performance.now() - t0 < 15000, most = pool.length ? 8 : found ? 5 : 2;
      if (++looks < most && quick && (!pool.length || performance.now() - t0 < (tidyTogether() ? 4000 : 1500) || Math.min(...pool.map(r => cutOffCount(r, ids))) > 0)) return search();   // a quick one has time for several looks
      // first the walking room goes, then the clear floor inside the doors
      if (!pool.length) { tight = tight || (found ? 'worse' : 'full'); dropGaps(P); P.keepWalksClear = true; looks = 0; found = false; return search(); }
      res.results = looks > 1 || pool.length > 3 ? bestOf(pool, goal, ids, 0.5 * totalF, P, ruleW, Math.max(3, crewSize() - 1)) : pool;
    }
    if (res.results.length && !temp.length) return tidyUp(P, res, { ids, goal, baseline, again, params: { zoneW, ruleW, lambda: 0.5 * totalF } }, show, fail);
    show(res);
  };
  const show = res => {
    stopWorker();
    const secs = ((performance.now() - t0) / 1000).toFixed(1);
    if (!res.results.length) { ui.results = null; renderResults(); return lookForCause(P, res, { stamp, effort, baseline, ids }); }
    ui.results = { gaps: !!P.gaps && !tight, gapsDropped: tight, list: res.results.slice(0, 3), ids, stood: P.stood, stamp, temp, goal, baseline, finely, secs, fails: res.fails, draftBaseline, walksUnmet: !P.keepWalksClear };
    showFinely(ui.results);
    if (lastFound && lastFound.stamp === stamp && !temp.length) keepBefore(ui.results, lastFound.shown, 0.5 * totalF);
    lastFound = temp.length ? null : { stamp, list: ui.results.list.map(r => r.raw || r), shown: ui.results.list[0] };
    renderResults();
    if (!resultsStale()) previewResult(0);   // something may have changed while it was searching
  };
  const fail = msg => { stopWorker(); toast('The search stopped: ' + msg); };
  const runInline = () => {
    $('#optMsg').textContent = 'Running (the page may pause briefly)…';
    setTimeout(() => { try { finish(core.optimise(P, null)); } catch (e) { fail(e.message); } }, 60);
  };
  let seeded = false;
  // Nothing was found: work out why, in the background, where Cancel still stops it
  const lookForCause = (P, res, about) => {
    doorFacts(P);
    const tries = causeTries(P);
    const done = why => {
      stopWorker();
      // The second look got everything in where the search did not: search again, starting from there
      const b = why.best;
      if (b && !b.left.length && !seeded && !P.params.moveWeight && about.stamp === searchStamp()) {
        seeded = true;
        P.instances = P.instances.map((it, i) => b.PL[i] ? { ...it, x: b.X[i], y: b.Y[i], r: b.R[i], placed: true } : it);
        P.params = { ...P.params, fromCurrent: true };
        return search();
      }
      showNone(P, why, about);
    };
    const inline = () => setTimeout(() => { if (ui.worker !== mine) return; try { done(spots().explain(P, tries)); } catch (e) { fail(e.message); } }, 60);
    $('#optRun').classList.remove('hidden'); $('#btnOptimise').disabled = true; $('#optBar').style.width = '100%';
    $('#optMsg').textContent = 'Nothing fitted everything. Working out what is in the way…';
    let mine = null;
    try { mine = new Worker(URL.createObjectURL(new Blob([workerSource()], { type: 'text/javascript' }))); } catch (e) { mine = null; }
    if (!mine) { mine = ui.worker = { terminate() {} }; inline(); return; }
    ui.worker = mine;
    mine.onmessage = e => { const m = e.data; if (m.type === 'done') done(m.res); else if (m.type === 'error') fail(m.message); };
    mine.onerror = e => { e.preventDefault(); mine.terminate(); inline(); };
    mine.postMessage({ explain: P, tries });
  };
  const search = () => {
  $('#optRun').classList.remove('hidden'); $('#btnOptimise').disabled = true; $('#optBar').style.width = '0%'; $('#optMsg').textContent = 'Starting…';
  runCrew(Array(crewSize()).fill(P), {
    progress: (p, frac) => { $('#optBar').style.width = Math.round(frac * 100) + '%'; $('#optMsg').textContent = `Trying ideas, round ${p.restart} of ${p.restarts}…`; },
    done: list => finish(joinFound(list)), inline: runInline, fail });
  };
  search();
}
function startOptimise() {
  if (ui.worker) return;
  const issues = errorsOf(checkLayout()),
    fixed = it => it && (it.pinned || typeOf(it).placement === 'wall' || !!tiltOf(it));
  const blocked = issues.filter(i => i.ids.every(id => fixed(instById(id))));
  const stagedBuildings = state.instances.filter(i => !i.placed && typeOf(i).layer === 'building');
  if (blocked.length || stagedBuildings.length) {
    $('#persistent').textContent = stagedBuildings.length
      ? 'Some doors, windows or other building parts are put aside. Place them first, because the search won’t guess where they go.'
      : (blocked.some(i => i.ids.some(id => tiltOf(instById(id)))) ? 'Some pinned or angled objects are in the way, and searches leave those where they are. Move them first.' : 'Some pinned objects are in each other’s way. Move or unpin them first.');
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
// Everything a set of options depends on. Not where the movable objects are: after applying one option
// the others can still be looked at.
function searchStamp() {
  const g = state.grid, s = state.settings, staged = s.includeStaged !== false;
  // the floor and area layers can be 220 x 220 cells, so keep a short number (FNV-1a) instead of the cells
  const hash = a => { let h = 2166136261; for (let i = 0; i < a.length; i++) h = Math.imul(h ^ a[i], 16777619); return h >>> 0; };
  return JSON.stringify([g.cols, g.rows, g.cellSize, hash(g.cells), hash(g.zones), state.zones.map(z => z.id),
    state.types.map(t => [t.id, t.cells, t.access || [], t.wall || [], t.danger || [], t.qty, !!t.fill, t.rotate !== false,
      t.zoneId || '', !!(t.zoneId && t.zoneStrict), t.layer === 'building', t.placement === 'wall', !!t.passage, t.clear || 0]),
    state.jobs.map(j => [j.steps, +j.freq || 0, !!j.loop, ...(j.spread ? [j.spread] : [])]),
    trafficNow().routes.map(r => [r.pts, r.width]), keptAreas().map(a => [a.x, a.y, a.w, a.h]),
    (state.rules || []).map(r => [r.a, r.b, r.kind, +r.dist]),
    +s.aisle || 0, !!s.diagonal, +s.walkwayLevel || 0, s.goal || 'auto', +s.moveWeight || 0, staged, leftOut(), ui.mayMove, s.gaps !== false, s.rows !== false,
    state.instances.map(i => {
      const t = typeById(i.typeId), tilt = t && i.placed && i.m ? tiltOf(i) : 0, fixed = i.pinned || (t || {}).placement === 'wall' || tilt;
      return [i.id, i.typeId, !!i.pinned, !staged && !!i.placed, fixed && i.placed ? [i.x, i.y, i.r, ...(tilt ? [i.m.x, i.m.y, tilt] : [])] : 0];
    })]);
}
// Options that move only a few things also depend on where everything stood: applying one puts the rest out of date
function resultsStale() { return !ui.results || ui.results.stamp !== searchStamp() || (!!ui.results.few && ui.results.few.from !== mapKey(currentMap())); }
// Called after every change. Redraws the options only when they go out of date, or come back.
function syncStale() {
  if (ui.none && ui.none.stamp !== searchStamp()) clearNone();
  const R = ui.results;
  if (!R || resultsStale() === !!R.stale) return;
  if (!R.stale && ui.preview && ui.preview.kind === 'opt') { exitPreview(); updateSelTools(); }
  else renderResults();
}
/* The search measures on the grid. What is shown is measured again as the open layout is (figures in 13b-fine-walking.js), before and
   after alike, so that a figure does not change when an option is applied */
function fineFigures(map) {
  const ev = figures(standingP(map)), walked = !ev.blocked && ev.jobs.every(j => j.empty || j.total !== undefined), space = openSpace(map);
  return { cost: ev.total, off: ev.offTotal, dang: ev.dangTotal, walked, space };
}
function showFinely(R) {
  const was = R.finely;
  if (!FINE.on) return;
  const all = R.list.map((r, i) => (r.blocked ? null : fineFigures(resultMap(i))));
  if (all.some((f, i) => f && !f.walked && R.goal !== 'space' && !R.list[i].unreach)) return;   // they do not agree on what can be walked: leave it as found
  R.list = R.list.map((r, i) => (all[i] ? { ...r, raw: r, cost: all[i].walked ? all[i].cost : r.cost, off: all[i].off, dang: all[i].dang, space: { ...r.space, ...all[i].space } } : r));
  if (was) R.baseline = { ...R.baseline, walk: R.baseline.walk == null ? null : was.cost, off: R.baseline.off == null ? null : was.off, dang: R.baseline.dang == null ? null : was.dang, clear: was.space.largest.area, dead: was.space.dead };
  // better on the grid by less than the grid can tell may be no better at all: such an option is not one to offer
  if (was && !R.draftBaseline) { const better = R.list.filter(r => noWorse(r, R.goal, R.baseline)); R.list = better.length || R.few ? better : R.list.slice(0, 1); }
}
// The button was pressed again: what came first before stays first unless the new one is as good by the figures shown, or fits better.
// bestOf sees to the same by the search's own figures, which can put two close ones the other way round
function keepBefore(R, before, lambda) {
  const now = R.list[0], of = r => (R.goal === 'space' ? -r.space.largest.area : R.goal === 'balanced' ? r.cost + lambda * ((r.space.exposed || 0) - r.space.largest.area) : r.cost);
  if (!before || !now || of(now) <= of(before) + 1e-6 || cutOffCount(now, R.ids) < cutOffCount(before, R.ids) || (now.broken || 0) + (now.outside || 0) < (before.broken || 0) + (before.outside || 0)) return;
  const key = r => [r.X, r.Y, r.R].map(a => Array.from(a).join()).join('|');
  R.list = [before, ...R.list.filter(r => key(r) !== key(before))].slice(0, 3);
}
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
    lines.push(`<span class="bad">${r.unreachObjs ? `can’t reach ${r.unreachObjs} object${r.unreachObjs > 1 ? 's' : ''}` : `${r.unreach} blocked leg${r.unreach > 1 ? 's' : ''}`}</span>`);
  }
  if (walkGoal || (B.walk != null && !r.blocked)) {
    // no walking at all means things are used from the same spot, which the card says; it is not a saving to boast of
    const bits = [r.cost * cs < 0.05 ? '' : chg(r.cost, B.walk, 'walking'), B.hasWalk ? chg(r.off, B.off, 'off walkway') : ''].filter(Boolean);
    if (bits.length) lines.push(bits.join(' · ') + (B.walk != null ? ` <span class="muted">compared with before the search</span>` : ''));
    if (B.hasWalk) lines.push(`<span class="muted">${fmtM(r.off * cs)} m off walkway per shift</span>`);
    if (B.walk != null && B.hasWalk && r.cost > B.walk + 1e-9 && r.off < B.off - 1e-9) lines.push('<span class="muted">Walks a little further to stay on walkways.</span>');
    if (r.dang > 1e-9) lines.push(`<span class="bad">${fmtM(r.dang * cs)} m through exclusion zones per shift</span>`);
  }
  if (R.goal !== 'walk') {
    const bits = [chg(L.area, B.clear, 'clear area', true), chg(r.space.dead, B.dead, 'gaps too narrow to use')].filter(Boolean);
    if (bits.length) lines.push(bits.join(' · ') + ' <span class="muted">compared with before the search</span>');
    lines.push(`<span class="muted">${clearTxt} · gaps too narrow to use ${fmtM(r.space.dead * a)} m²</span>`);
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
// The figures on each card, worked out while the options still match the project
function resultCards(R) {
  let unmet = false;
  const cards = R.list.map((r, k) => {
    const map = resultMap(k), issues = checkLayout(map).filter(i => !onlyNote(i)), n = issues.length, moved = movedCount(map),
      L = openSpace(map).largest.area * state.grid.cellSize ** 2;
    if (issues.some(i => i.code === 'danger-walk')) unmet = true;
    const lines = [...resultLines(r, R), ...believeLines(r, R, map)], stays = state.traffic ? leftOnRoutes(map) : [];
    if (stays.length) lines.push(`<span class="amber">Leaves ${esc(andList(stays.map(nameOf)))} on ${keptWords()}</span>`);
    return { head: resultHead(r, R), lines,
      moves: R.few ? esc(fewWords(map)) + (n ? ` · ${n} to fix` : '') : `Moves ${moved} object${moved === 1 ? '' : 's'}` + (R.goal === 'walk' ? ` · ${fmtM(L)} m² largest clear area` : '') + (n ? ` · ${n} to fix` : '') };
  });
  return { cards, unmet: R.walksUnmet && unmet };
}
function renderResults() {
  const el = $('#results'), R = ui.results;
  if (!R) { el.innerHTML = ''; return; }
  const stale = (R.stale = resultsStale());
  // once out of date the old figures are kept: the project they were worked out from has gone
  if (!stale) R.shown = resultCards(R);
  const shown = R.shown || { cards: R.list.map(r => ({ head: resultHead(r, R), lines: resultLines(r, R), moves: '' })) };
  const noBase = R.goal === 'space' ? R.baseline.clear == null : R.baseline.walk == null;
  let h = '';
  if (stale) h += `<div class="d-banner" id="staleNote">Something has changed since this search, so these may no longer fit.<div class="row" style="margin-top:6px"><button class="btn sm" type="button" id="searchAgain">Search again</button></div></div>`;
  if (R.few) h += fewNotes(R);
  if (R.draftBaseline && R.list.length) h += '<div class="d-banner">Your layout had things to fix before the search, so these can’t be compared with it.</div>';
  if (shown.unmet) h += '<div class="d-banner">No layout keeps every exclusion zone off the walkways, so check these.</div>';
  if (R.list.length) h += `<div class="small muted" style="margin-top:10px">${R.list.length} option${R.list.length > 1 ? 's' : ''} found in ${R.secs}s · goal: ${GOALS[R.goal]}${R.few ? ` · moving at most ${thingsWord(R.few.limit)}` : ''}${noBase ? ' · set out a complete current layout to see a before/after comparison' : ''}</div>`;
  if (R.list.length && !stale) h += assumedNote(R);
  if (R.fails.length) h += `<div class="small muted">Some tries ran out of room for ${esc(R.fails[0])}.${R.list.some(r => { const m = optionMap(r, R.ids, R.stood); return state.instances.some(i => !m[i.id]); }) ? ' Some of these leave things out.' : ' The options here have everything in.'}</div>`;
  const off = stale ? 'disabled' : '';
  shown.cards.forEach((c, i) => {
    h += `<div class="res ${stale ? 'stale' : ''} ${ui.preview && ui.preview.kind === 'opt' && ui.preview.idx === i ? 'on' : ''}"><div class="t"><span>Option ${i + 1}</span><span>${c.head}</span></div>
      ${c.lines.map(x => `<div class="small">${x}</div>`).join('')}<div class="small muted">${c.moves}</div><div class="row" style="margin-top:5px"><button class="btn sm" data-pv="${i}" ${off}>Look</button><button class="btn sm primary" data-ap="${i}" ${off}>Apply</button></div></div>`;
  });
  if (R.list.length > 1 && R.goal !== 'space' && R.baseline.hasWalk) h += `<div class="small muted" style="margin-top:6px">Options are ranked by walking with the walkway rule applied, so one with slightly more walking can rank higher if much less of it is off walkways.</div>`;
  el.innerHTML = h;
  el.querySelectorAll('[data-pv]').forEach(b => b.onclick = () => previewResult(+b.dataset.pv));
  el.querySelectorAll('[data-ap]').forEach(b => b.onclick = () => applyResult(+b.dataset.ap));
  if (stale) $('#searchAgain').onclick = startOptimise;
  if ($('#tryFew')) $('#tryFew').onclick = () => { ui.mayMove = 2; renderOptSummary(); startOptimise(); };
}

function resultMap(i) {
  const r = ui.results.list[i], map = {};
  ui.results.ids.forEach((id, k) => { if (r.PL[k]) map[id] = foundAt(ui.results.stood, id, r.X[k], r.Y[k], r.R[k]); });
  return map;
}
const STALE_SAY = 'Something has changed since this search. Search again.';
function previewResult(i) {
  if (ui.mode === 'traffic') return;   // a search that ends while the traffic plan is open waits in step 5
  if (resultsStale()) { syncStale(); return toast(STALE_SAY); }
  if (ui.bgTool) setBgTool(null);
  ui.preview = { kind: 'opt', idx: i, map: resultMap(i) };
  ui.selected = null; ui.placing = null;
  $('#pvApply').textContent = 'Apply this layout';
  const r = ui.results.list[i], cs = state.grid.cellSize;
  const what = ui.results.goal === 'space' ? `largest clear area ${fmtM(r.space.largest.area * cs * cs)} m²` : r.blocked ? 'has blocked legs' : fmtM(r.cost * cs) + ' m/shift walking';
  $('#previewText').innerHTML = `Looking at <b>option ${i + 1}</b> · ${what}`;
  $('#previewBanner').classList.remove('hidden');
  updateSelTools(); renderResults(); renderSnapshots(); scheduleEval(); render();
}
function exitPreview(silent) {
  ui.preview = null; $('#previewBanner').classList.add('hidden'); $('#previewBanner').classList.remove('part');
  renderSnapshots();
  updateSelTools();
  renderPlaceNote();
  renderResults(); if (!silent) { scheduleEval(); render(); }
}
function applyResultBase(i) {
  pushUndo();
  // Keep the "before" layout so the improvement can be shown and reversed later
    let saved = null;
  if (Object.keys(currentMap()).length && !state.snapshots.some(sn => sameAsNow(sn)))
    saved = saveSnapshot('Before optimise ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), true);
  const map = resultMap(i);
  state.instances.forEach(it => { const p = map[it.id]; if (p) { it.placed = true; putAt(it, p.x, p.y, p.r, p.m || null); } });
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
  toast(`Option ${i + 1} is now your layout` + (saved ? ``+ `. The old one is in Saved layouts as “${saved.name}”.` : '') + ' · Ctrl+Z to undo');
}
function applyResult(i) {
  if (!ui.results) return;
  if (resultsStale()) { syncStale(); return toast(STALE_SAY); }
  const map = resultMap(i),
    issues = errorsOf(checkLayout(map));
  if (issues.length) {
    $('#persistent').textContent = 'This option no longer fits, because something changed. Search again.';
    $('#persistent').classList.remove('hidden');
    return;
  }
  applyResultBase(i);
  selection.clear();
}
function renderOptSummary() {
  const staged = state.instances.filter(i => !i.placed).length,
    fixed = state.instances.filter(i => i.placed && (i.pinned || typeOf(i).placement === 'wall')).length,
    out = leftOut().length;
  $('#optCounts').textContent =
    `${state.instances.filter(i => i.placed).length} on the floor, ${state.instances.filter(i => i.placed && !i.pinned && typeOf(i).placement !== 'wall').length} can move. ${fixed ? fixed + ' pinned or in a wall. ' : ''}${staged ? staged + ' put aside' + (out ? ` (${out} left out of searches)` : '') + '.' : ''}`;
  $('#includeStaged').checked = state.settings.includeStaged !== false;
  $('#moveWeight').value = String(state.settings.moveWeight || 0);
  // a limit does this better, and the effort and starting point are settled by it
  $('#mayMove').value = String(ui.mayMove);
  renderGapChoice();
  for (const id of ['#moveWeight', '#effort', '#fromCurrent']) $(id).disabled = !!ui.mayMove;
}
