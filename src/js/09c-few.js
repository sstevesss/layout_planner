/* ===================== MOVE ONLY A FEW THINGS =====================
   A search of its own, for "How much may move?". It starts from the layout as it is and tries single moves,
   swaps and pairs, one step at a time, keeping the best few at each step. Like CORE and SPOTS, FEW is
   self-contained (its source goes into the Web Worker), asks CORE what is allowed, and uses no random numbers:
   only the time limit can change what it finds. The ordinary search does not use it and is unchanged. */
function FEW(core, spots) {
  const SWAP_SPREAD = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
  function search(P, onProgress) {
    const prm = P.params, limit = prm.limit, goal = prm.goal, t0 = Date.now(), end = t0 + (prm.ms || 4500);
    const n = P.instances.length;
    let ctx = core.makeCtx(P);
    const { cols, rows, N } = ctx;
    const X0 = ctx.X.slice(), Y0 = ctx.Y.slice(), R0 = ctx.R.slice(), here = ctx.PL.slice();
    // waiting objects are put out first, on good spots. Putting one out is not a move
    const free = [];
    const out = P.instances.map((it, i) => ({ i, size: P.types[it.t].rots[0].cells.length })).filter(o => !here[o.i] && !P.instances[o.i].optional)
      .sort((a, b) => b.size - a.size);
    let Q = P;
    for (const { i } of out) {
      const at = spots.spot(Q, i);
      if (!at) continue;
      Q = { ...Q, instances: Q.instances.map((it, k) => k === i ? { ...it, x: at.x, y: at.y, r: at.r, placed: true } : it) };
      free.push(i);
    }
    ctx = core.makeCtx({ ...Q, keepWalksClear: P.keepWalksClear });
    const PL = ctx.PL, all = [];
    for (let i = 0; i < n; i++) if (PL[i]) all.push(i);
    const movable = all.filter(i => !P.instances[i].pinned || !here[i]);
    const jobs = goal === 'space' ? [] : P.jobs.filter(j => j.freq > 0 && j.steps.length >= 2);
    const rules = (P.rules || []).length > 0;
    const soft = all.filter(i => { const ty = P.types[P.instances[i].t]; return ty.zone && !ty.zoneMust; });
    const byType = P.types.map(() => []);
    for (const i of all) byType[P.instances[i].t].push(i);
    for (const [t, ids] of Object.entries(P.aliases || {})) byType[+t] = ids.filter(i => PL[i]);
    core.addAreas(ctx, byType);
    const used = new Uint8Array(n + ctx.na);
    for (const j of jobs) for (const t of j.steps) for (const i of byType[t]) used[i] = 1;
    const jobsOf = i => jobs.filter(j => j.steps.some(t => byType[t].includes(i)));

    /* ----- states ----- */
    const nRot = i => P.types[P.instances[i].t].turns || P.types[P.instances[i].t].rots.length;
    function load(S, without) {
      ctx.X.set(S.X); ctx.Y.set(S.Y); ctx.R.set(S.R);
      ctx.clearOcc();
      for (const i of all) if (!without || !without.includes(i)) ctx.stamp(i, i);
    }
    // is object j, where it stands, breaking a rule? (leaves the stamps as they were, unless things overlap)
    function faulty(S, j) {
      load(S, [j]);
      const why = ctx.fitsReason(j, S.X[j], S.Y[j], S.R[j]);
      ctx.stamp(j, j);
      return !!why || !ctx.hasAccess(j);
    }
    // S with some objects put elsewhere: [[i, x, y, r], ...]. null if that would break anything
    function put(S, moves) {
      const moving = moves.map(m => m[0]);
      if (S.bad.size) load(S, moving); else { load(S); for (const i of moving) ctx.stamp(i, -1); }
      for (const [i, x, y, r] of moves) {
        if (!ctx.fits(i, x, y, r)) return null;
        ctx.X[i] = x; ctx.Y[i] = y; ctx.R[i] = r;
        ctx.stamp(i, i);
      }
      for (const i of all) if ((moving.includes(i) || !S.bad.has(i)) && !ctx.hasAccess(i)) return null;
      const T = { X: ctx.X.slice(), Y: ctx.Y.slice(), R: ctx.R.slice(), bad: new Set() };
      // anything already wrong that was not moved may have been put right, or not
      for (const j of S.bad) if (!moving.includes(j) && faulty(T, j)) T.bad.add(j);
      return T;
    }
    const isMoved = (S, i) => !!here[i] && (S.X[i] !== X0[i] || S.Y[i] !== Y0[i] || S.R[i] !== R0[i]);
    const movedIn = S => all.filter(i => isMoved(S, i));
    const keyOf = S => all.map(i => S.X[i] + ',' + S.Y[i] + ',' + S.R[i]).join(';');
    function penalty() {
      let p = 0;
      for (const i of soft) p += ctx.zoneOut(i);
      p *= prm.zoneW;
      if (rules) p += prm.ruleW * core.ruleCheck(ctx, byType, false).viol;
      p += core.areaShift(ctx, jobs);
      return p;
    }
    // the true score of a state. Things to fix count before everything else
    function score(S) {
      load(S);
      const wm = core.walkModel(ctx), rc = core.reachCheck(ctx, wm);
      let walk = 0, legs = 0, sp = null;
      if (jobs.length) { const mj = core.measureJobs(ctx, jobs, byType, used, wm); walk = mj.wtotal; legs = mj.unreachLegs; }
      if (goal !== 'walk') sp = core.spaceEval(ctx, wm, rc);
      S.wrong = S.bad.size + rc.unreachable.length + legs;
      S.obj = penalty() + walk + (goal === 'walk' ? 0 : goal === 'space' ? sp.score : prm.lambda * sp.score);
      return S;
    }
    const better = (a, b) => a.wrong - b.wrong || a.obj - b.obj || a.count - b.count;

    /* ----- the start ----- */
    const start = { X: ctx.X.slice(), Y: ctx.Y.slice(), R: ctx.R.slice(), bad: new Set() };
    for (const i of all) if (faulty(start, i)) start.bad.add(i);
    score(start);
    start.count = 0;
    const pools = Array.from({ length: limit + 1 }, () => []), seen = new Set([keyOf(start)]);
    pools[0].push(start);
    const KEEP = 24;
    let tried = 0;
    function keep(T) {
      const count = movedIn(T).length;
      if (count > limit) return;
      const key = keyOf(T);
      if (seen.has(key)) return;
      seen.add(key);
      score(T);
      T.count = count;
      tried++;
      const pool = pools[count];
      if (pool.length < KEEP || better(T, pool[pool.length - 1]) < 0) {
        pool.push(T);
        pool.sort(better);
        if (pool.length > KEEP) pool.pop();
      }
    }

    /* ----- quick guesses, to decide what to measure properly first ----- */
    const stands = [];
    // Distances from everything used in jobs, with object i lifted off the floor
    function fieldsWithout(S, i) {
      if (!jobs.length) return null;
      load(S, [i]);
      ctx.PL[i] = 0;
      const wm = core.walkModel(ctx), TD = core.trueDist(ctx, used, wm, true);
      ctx.PL[i] = 1;
      return { TD, g: (wm.g || 1) / 20, k: wm.k };
    }
    // the walking if i stood where it is stamped now: the fields, read at its new working spot
    function walkGuess(F, i, mine) {
      if (!F) return 0;
      ctx.standCells(i, stands);
      const { TD, g, k } = F;
      const to = a => {
        if (a === i) return 0;
        const f = TD.kept && TD.kept.dists[TD.kept.ix[a]];
        let d = 0x3fffffff;
        if (f) for (const c of stands) for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) { const q = c - dy * cols - dx; if (q >= 0 && f[q] < d) d = f[q]; }
        return d >= 0x3fffffff ? 1e6 : d * g;
      };
      const D = (a, b) => a === b ? 0 : a === i ? to(b) : b === i ? to(a) : Math.min(1e6, TD.D(a, b));
      let s = 0;
      for (const j of mine) s += j.freq * Math.min(1e7, core.jobEval(j.steps, byType, D, j.loop).cost);
      return s;
    }
    const clear = new Uint8Array(N);
    function spaceGuess(i) {
      for (let c = 0; c < N; c++) clear[c] = ctx.placeable[c] && ctx.occ[c] === -1 && !ctx.dcnt[c] ? 1 : 0;
      for (const o of all) {
        const ro = ctx.rotOf(o);
        if (ro.explicit) for (const [dx, dy] of ro.access) { const x = ctx.X[o] + dx, y = ctx.Y[o] + dy; if (x >= 0 && y >= 0 && x < cols && y < rows) clear[y * cols + x] = 0; }
      }
      return ctx.exposedOf(i) - ctx.contactsOf(i) - core.largestRect(clear, cols, rows).area;
    }
    function guess(F, i, mine) {
      let v = penalty();
      if (goal !== 'space') v += walkGuess(F, i, mine) + 0.001 * (ctx.exposedOf(i) - ctx.contactsOf(i));
      if (goal !== 'walk') v += (goal === 'space' ? 1 : prm.lambda) * spaceGuess(i);
      return v;
    }
    // every spot object i could go to from S, with a guess at how good each is
    function spotsFor(S, i, F) {
      const A = ctx.anchors(P.instances[i].t), mine = jobsOf(i), list = [];
      const clean = !S.bad.size;
      if (clean) load(S, [i]);
      for (let q = 0; q < A.length; q += 3) {
        const x = A[q], y = A[q + 1], r = A[q + 2];
        if (x === S.X[i] && y === S.Y[i] && r === S.R[i]) continue;
        if (!clean) load(S, [i]);
        if (!ctx.fits(i, x, y, r)) continue;
        ctx.X[i] = x; ctx.Y[i] = y; ctx.R[i] = r;
        ctx.stamp(i, i);
        if (ctx.allAccessOK() || !clean) list.push({ i, x, y, r, v: guess(F, i, mine) });
        ctx.stamp(i, -1);
        ctx.X[i] = S.X[i]; ctx.Y[i] = S.Y[i]; ctx.R[i] = S.R[i];
      }
      return list.sort((a, b) => a.v - b.v);
    }
    // one more thing moved, from S. Each object's best guesses take turns, so all get a look
    function singles(S, until) {
      const lists = [];
      const order = movable.slice().sort((a, b) => (S.bad.has(b) - S.bad.has(a)) || (used[b] - used[a]));
      for (const i of order) {
        if (!isMoved(S, i) && movedIn(S).length >= limit && !free.includes(i)) continue;
        lists.push(spotsFor(S, i, fieldsWithout(S, i)));
        if (Date.now() > until) break;
      }
      for (let k = 0; ; k++) {
        let any = false;
        for (const list of lists) {
          const c = list[k];
          if (!c) continue;
          any = true;
          const T = put(S, [[c.i, c.x, c.y, c.r]]);
          if (T) keep(T);
          if (Date.now() > until) return;
        }
        if (!any) return;
      }
    }
    // two objects change places
    function swaps(S, until) {
      const named = new Set(Object.values(P.aliases || {}).flat());
      for (let a = 0; a < movable.length; a++) for (let b = a + 1; b < movable.length; b++) {
        const i = movable[a], j = movable[b];
        if (P.instances[i].t === P.instances[j].t && !named.has(i) && !named.has(j)) continue;
        const ro = ix => P.types[P.instances[ix].t].rots;
        const at = (ix, jx, r) => { const me = ro(ix)[r], was = ro(jx)[S.R[jx]]; return [Math.round(S.X[jx] + was.w / 2 - me.w / 2), Math.round(S.Y[jx] + was.h / 2 - me.h / 2)]; };
        let found = false;
        for (let ri = 0; ri < nRot(i) && !found; ri++) for (let rj = 0; rj < nRot(j) && !found; rj++) for (const [dx, dy] of SWAP_SPREAD) {
          const [xi, yi] = at(i, j, ri), [xj, yj] = at(j, i, rj);
          const T = put(S, [[i, xi + dx, yi + dy, ri], [j, xj + dx, yj + dy, rj]]);
          if (T) { keep(T); found = dx === 0 && dy === 0; break; }
        }
        if (Date.now() > until) return;
      }
    }
    // one object takes the place another is in, and that one goes to the best spot left
    function ejects(S, until) {
      for (const i of movable) {
        const F = fieldsWithout(S, i), mine = jobsOf(i);
        for (const j of movable) {
          if (i === j) continue;
          const A = ctx.anchors(P.instances[i].t), list = [];
          const other = new Set(P.types[P.instances[j].t].rots[S.R[j]].cells.map(([x, y]) => (S.X[j] + x) + (S.Y[j] + y) * cols));
          load(S, [i, j]);
          for (let q = 0; q < A.length; q += 3) {
            const x = A[q], y = A[q + 1], r = A[q + 2];
            if (!P.types[P.instances[i].t].rots[r].cells.some(([dx, dy]) => other.has((x + dx) + (y + dy) * cols)) || !ctx.fits(i, x, y, r)) continue;
            ctx.X[i] = x; ctx.Y[i] = y; ctx.R[i] = r;
            ctx.stamp(i, i);
            list.push({ x, y, r, v: guess(F, i, mine) });
            ctx.stamp(i, -1);
          }
          list.sort((a, b) => a.v - b.v);
          for (const c of list.slice(0, 2)) {
            // where j could go once i is there
            const T = { X: S.X.slice(), Y: S.Y.slice(), R: S.R.slice(), bad: new Set(S.bad) };
            T.X[i] = c.x; T.Y[i] = c.y; T.R[i] = c.r;
            for (const d of spotsFor(T, j, fieldsWithout(T, j)).slice(0, 3)) {
              const U = put(S, [[i, c.x, c.y, c.r], [j, d.x, d.y, d.r]]);
              if (U) keep(U);
            }
            if (Date.now() > until) return;
          }
        }
      }
    }

    /* ----- one step at a time ----- */
    for (let k = 0; k < limit && Date.now() < end; k++) {
      const stepEnd = Date.now() + (end - Date.now()) / (limit - k);
      const from = pools[k].slice(0, k ? KEEP : 1);
      for (let f = 0; f < from.length; f++) {
        // best first: a big floor gets through fewer of them, a small one all
        const until = Math.min(stepEnd, Date.now() + Math.max(150, (stepEnd - Date.now()) / (from.length - f)));
        const S = from[f];
        if (limit - k >= 2) {
          const half = Date.now() + (until - Date.now()) * 0.6;
          singles(S, half);
          swaps(S, Date.now() + (until - Date.now()) * 0.3);
          ejects(S, until);
        } else singles(S, until);
        if (onProgress) onProgress({ frac: Math.min(1, (Date.now() - t0) / (end - t0)), moves: k + 1 });
        if (Date.now() > stepEnd) break;
      }
    }

    /* ----- what to offer ----- */
    const enough = goal === 'space' ? 0.5 : Math.max(1e-6, 0.005 * Math.abs(start.obj));
    const beats = (a, b) => a.wrong < b.wrong || (a.wrong === b.wrong && a.obj < b.obj - enough);
    const found = pools.slice(1).flat().filter(S => beats(S, start)).sort(better);
    const picks = [];
    const sameThings = (a, b) => movedIn(a).join() === movedIn(b).join();
    // of those as good as the best, the one that moves least
    if (found.length) picks.push(found.filter(S => !beats(found[0], S)).sort((a, b) => a.count - b.count || better(a, b))[0]);
    // then the best with fewer moves, if that is nearly the point, and then other choices of things to move
    for (let k = 1; found.length && k < picks[0].count && picks.length < 3; k++) {
      const S = found.find(S => S.count === k);
      if (S) picks.push(S);
    }
    for (const S of found) {
      if (picks.length >= 3) break;
      if (!picks.some(p => sameThings(p, S) || (p.count < S.count && !beats(S, p)))) picks.push(S);
    }
    // nothing to move, but there are things to put out
    if (!picks.length && free.length) picks.push(start);
    picks.sort(better);
    const fullJobs = P.jobs.filter(j => j.freq > 0 && j.steps.length >= 2);
    const results = picks.map(S => {
      load(S);
      const wm = core.walkModel(ctx), rc = core.reachCheck(ctx, wm), sp = core.spaceEval(ctx, wm, rc);
      const u = new Uint8Array(n + ctx.na);
      for (const j of fullJobs) for (const t of j.steps) for (const i of byType[t]) u[i] = 1;
      const mj = fullJobs.length ? core.measureJobs(ctx, fullJobs, byType, u, wm) : null;
      const fill = {};
      for (const i of all) fill[P.instances[i].t] = (fill[P.instances[i].t] || 0) + 1;
      return { X: Array.from(S.X), Y: Array.from(S.Y), R: Array.from(S.R), PL: Array.from(PL), obj: S.obj, wrong: S.wrong,
        cost: mj ? mj.total : 0, wcost: mj ? mj.wtotal : 0, off: mj ? mj.offTotal : 0, dang: mj ? mj.dangTotal : 0, blocked: mj ? mj.blocked : 0,
        outside: soft.filter(i => ctx.zoneOut(i) > 0).length, broken: rules ? core.ruleCheck(ctx, byType, false).broken : 0,
        unreach: rc.unreachable.length, unreachObjs: rc.unreachable.length, fill,
        space: { largest: sp.largest, dead: sp.dead, usedPct: sp.usedPct, exposed: sp.exposed, score: sp.score } };
    });
    return { results, fails: [], goal, wrongBefore: start.wrong, tried };
  }
  return { search };
}
let fewLib = null;
const few = () => fewLib || (fewLib = FEW(core, spots()));

/* ---------- on the page ---------- */
ui.mayMove = 0;   // 0: anything
const thingsWord = k => k === 1 ? '1 thing' : k + ' things';
// The same search button, with a limit on how much may move
function searchFew({ goal, baseline, finely, zoneW, ruleW, totalF }) {
  const limit = ui.mayMove, P = prepareSearch(buildP(), true);
  P.params = { limit, ms: 4500, goal, zoneW, ruleW, lambda: 0.5 * totalF };
  addGaps(P);
  P.gapHome = true;
  const ids = P.ids.slice(), stamp = searchStamp(), from = mapKey(currentMap()), t0 = performance.now();
  const wrong = errorsOf(checkLayout()).length;
  const finish = res => {
    stopWorker();
    const list = res.results.filter(r => wrong || noWorse(r, goal, baseline)).filter(r => {
      const map = {};
      ids.forEach((id, k) => { if (r.PL[k]) map[id] = foundAt(P.stood, id, r.X[k], r.Y[k], r.R[k]); });
      return errorsOf(checkLayout(map)).length <= wrong;
    });
    ui.results = { gaps: !!P.gaps, list, ids, stood: P.stood, stamp, temp: [], goal, baseline, finely, secs: ((performance.now() - t0) / 1000).toFixed(1), fails: [], draftBaseline: !!wrong,
      walksUnmet: false,
      // standing on a vehicle route is something the search moves away from, not something to fix
      few: { limit, from, wrongBefore: P.routeSquares ? wrong : res.wrongBefore } };
    showFinely(ui.results);
    renderResults();
    if (ui.results.list.length && !resultsStale()) previewResult(0);
  };
  const fail = msg => { stopWorker(); toast('The search stopped: ' + msg); };
  const inline = () => {
    $('#optMsg').textContent = 'Running (the page may pause briefly)…';
    setTimeout(() => { try { finish(few().search(P, null)); } catch (e) { fail(e.message); } }, 60);
  };
  $('#optRun').classList.remove('hidden'); $('#btnOptimise').disabled = true; $('#optBar').style.width = '0%'; $('#optMsg').textContent = 'Starting…';
  let w = null;
  try { w = new Worker(URL.createObjectURL(new Blob([workerSource()], { type: 'text/javascript' }))); } catch (e) { w = null; }
  if (!w) { ui.worker = { terminate() {} }; inline(); return; }
  ui.worker = w;
  w.onmessage = e => {
    const m = e.data;
    if (m.type === 'progress') { $('#optBar').style.width = Math.round(m.p.frac * 100) + '%'; $('#optMsg').textContent = `Trying moves of ${thingsWord(m.p.moves)}…`; }
    else if (m.type === 'done') finish(m.res);
    else if (m.type === 'error') fail(m.message);
  };
  w.onerror = ev => { ev.preventDefault(); w.terminate(); inline(); };
  w.postMessage({ few: P });
}
// The objects on the floor that an option puts somewhere else, and the waiting ones it puts out
function fewChanges(map) {
  const moved = [], out = [];
  for (const it of state.instances) {
    const p = map[it.id];
    if (!p) continue;
    if (!it.placed) out.push(it);
    else if (p.x !== it.x || p.y !== it.y || p.r !== it.r) moved.push(it);
  }
  return { moved, out };
}
const andList = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || '';
function fewWords(map) {
  const { moved, out } = fewChanges(map), say = [];
  say.push(moved.length ? 'Moves ' + andList(moved.map(nameOf)) : 'Moves nothing');
  if (out.length) say.push('puts out ' + andList(out.map(nameOf)));
  return say.join(' · ');
}
// What the list of options says above them
function fewNotes(R) {
  const { limit, wrongBefore } = R.few, at = thingsWord(limit);
  if (!R.list.length)
    return `<div class="d-banner" id="fewNone">Nothing better found by moving ${at}.${wrongBefore ? ' That is not enough to fix what needs attention: try a higher limit.' : ''}</div>`;
  return wrongBefore && R.list.every(r => r.wrong) ? `<div class="d-banner">Nothing found that fixes everything by moving at most ${at}. Try a higher limit.</div>` : '';
}
// While an option is looked at: where each moved thing stands now, and an arrow to where it would go
function drawWas() {
  if (!ui.preview || ui.preview.kind !== 'opt' || !ui.results?.few) return;
  const px = ui.px, map = ui.preview.map;
  g.save();
  for (const it of fewChanges(map).moved) {
    const t = typeOf(it), to = map[it.id], [x0, y0, x1, y1] = roundOfItem(it), [p0, q0, p1, q1] = bodyRound({ t, ro: getRots(t)[to.r], x: to.x, y: to.y, off: NOT_OFF });
    g.strokeStyle = '#111827'; g.lineWidth = 1.5; g.setLineDash([4, 3]);
    g.strokeRect(x0 * px + 1, y0 * px + 1, (x1 - x0) * px - 2, (y1 - y0) * px - 2);
    g.setLineDash([]);
    g.strokeStyle = '#2e5eaa'; g.lineWidth = 3;
    g.strokeRect(p0 * px - 2, q0 * px - 2, (p1 - p0) * px + 4, (q1 - q0) * px + 4);
    const ax = (x0 + x1) / 2 * px, ay = (y0 + y1) / 2 * px, bx = (p0 + p1) / 2 * px, by = (q0 + q1) / 2 * px;
    const len = Math.hypot(bx - ax, by - ay);
    if (len < px) continue;
    const ang = Math.atan2(by - ay, bx - ax), head = 9;
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by);
    g.lineWidth = 4.5; g.strokeStyle = '#fff'; g.stroke(); g.lineWidth = 2; g.strokeStyle = '#111827'; g.stroke();
    g.beginPath(); g.moveTo(bx, by);
    g.lineTo(bx - head * Math.cos(ang - 0.5), by - head * Math.sin(ang - 0.5)); g.lineTo(bx - head * Math.cos(ang + 0.5), by - head * Math.sin(ang + 0.5));
    g.closePath(); g.fillStyle = '#111827'; g.fill();
    const where = 'was here';
    if ((x1 - x0) * px > 52) { g.font = '600 11px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.fillStyle = '#111827'; g.fillText(where, ax, y1 * px - 2); }
  }
  g.restore();
}
$('#keepRows').onchange = e => { pushUndo(); if (e.target.checked) delete state.settings.rows; else state.settings.rows = false; autosave(); syncStale(); updateUndoBtns(); };
$('#keepGaps').onchange = e => { pushUndo(); if (e.target.checked) delete state.settings.gaps; else state.settings.gaps = false; autosave(); syncStale(); updateUndoBtns(); };
$('#mayMove').onchange = e => { ui.mayMove = +e.target.value; renderOptSummary(); syncStale(); };
