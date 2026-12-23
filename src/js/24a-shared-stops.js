/* ===================== A STOP SHARED OVER ALL OF A KIND =====================
   "Any racking" is the nearest one, so one rack put beside the bench makes a job look short. A job's `spread` lists the kinds
   (type ids) whose stops are shared evenly over every one on the floor. For the measuring and the search such a job becomes one
   job for each, with an equal part of the trips; P.jobOf says which job each came from, and CORE puts the figures together again. */
const MOST_SHARES = 240;
const sharedIn = (j, st) => !!j.spread && j.spread.includes(st) && j.steps.includes(st);
// some of a kind may stand free of the walls and be a type of their own. They are still the same thing to the person fetching from them
const kinName = t => t.name.replace(/ [\d.,]+ × [\d.,]+ m( \d+)?$/, '').replace(/ \(freestanding\)( \d+)?$/, '');   // nor does pulling one longer make it another thing
const kinOf = t => state.types.filter(x => x === t || (kinName(x) === kinName(t) && !x.fill && x.placement !== 'wall'));
const allOf = t => { const ids = new Set(kinOf(t).map(x => x.id)); return state.instances.filter(i => ids.has(i.typeId)); };
const canShare = t => !!t && !t.fill && t.placement !== 'wall' && allOf(t).length > 1;
const cleanSpread = (list, steps, types) => { const out = [...new Set(Array.isArray(list) ? list : [])].filter(id => steps.includes(id) && types.some(t => t.id === id)); return out.length ? out : null; };
// all: count the ones still to be put out as well, as a search puts them on the floor
function spreadJobs(P, all) {
  const plain = P.plainJobs || (P.plainJobs = P.jobs), names = new Map();
  delete P.jobOf; delete P.someShares;
  P.jobs = plain;
  if (!state.jobs.some(j => j.spread && j.spread.length)) return P;
  // a type number that stands for one object only
  const only = i => {
    if (!names.has(i)) { names.set(i, P.types.length); P.aliases[P.types.length] = [i]; P.types.push({ ...P.types[P.instances[i].t], name: nameOf(instById(P.ids[i])) }); }
    return names.get(i);
  };
  P.jobs = []; P.jobOf = [];
  plain.forEach((job, k) => {
    const kinds = [];
    for (const id of new Set((state.jobs[k].spread || []).filter(id => sharedIn(state.jobs[k], id)))) {
      const t = state.types.findIndex(x => x.id === id), kin = new Set(kinOf(state.types[t]).map(x => state.types.indexOf(x))), ids = P.instances.flatMap((it, i) => (kin.has(it.t) && !it.optional && (all || it.placed) ? [i] : []));
      if (ids.length > 1) kinds.push({ t, ids });
    }
    const every = kinds.reduce((n, x) => n * x.ids.length, 1), some = every > MOST_SHARES, len = kinds.length ? kinds[0].ids.length : 1;
    // too many ways to do every one: take some, going through each kind evenly
    const n = !some ? every : kinds.length > 1 && len <= MOST_SHARES ? MOST_SHARES - MOST_SHARES % len : MOST_SHARES;
    if (some) (P.someShares = P.someShares || {})[k] = [n, every];
    for (let c = 0; c < n; c++) {
      let at = c;
      const swap = new Map();
      kinds.forEach((x, m) => {
        const l = x.ids.length, i = !some ? at % l : m === 0 && kinds.length > 1 && l <= n ? c % l : m < 2 ? Math.floor(c * l / n) : c * 7 % l;
        swap.set(x.t, only(x.ids[i])); at = Math.floor(at / l);
      });
      P.jobs.push(n > 1 ? { ...job, freq: job.freq / n, steps: job.steps.map(s => swap.get(s) ?? s) } : job);
      P.jobOf.push(k);
    }
  });
  return P;
}
// change a stop between one, the nearest, and shared over all of its kind
function shareStop(j, k) {
  const st = j.steps[k], it = specificId(st) && instById(specificId(st)), id = it ? it.typeId : st;
  if (!canShare(typeById(id))) return;
  pushUndo();
  if (sharedIn(j, st)) { j.spread = j.spread.filter(x => x !== id); if (!j.spread.length) delete j.spread; }
  else { j.steps = j.steps.map((s, i) => (i === k ? id : s)); j.spread = [...new Set((j.spread || []).concat(id))]; }
  refreshJobs();
}
// one rack out of many was clicked: say so, and offer all of them
function oneOfMany(j) {
  if (j.steps.some(st => sharedIn(j, st))) return '';
  const k = j.steps.findIndex(st => { const it = specificId(st) && instById(specificId(st)), t = it ? typeOf(it) : typeById(st); return canShare(t) && STORED.includes(rowKind(t)); });
  if (k < 0) return '';
  const it = specificId(j.steps[k]) && instById(specificId(j.steps[k])), t = it ? typeOf(it) : typeById(j.steps[k]), n = allOf(t).length;
  return `<div>This counts ${it ? `${esc(nameOf(it))} only` : `only the nearest ${esc(t.name)}`}. <button type="button" class="link" data-a="share" data-k="${k}">Share the trips over all ${n}</button></div>`;
}
