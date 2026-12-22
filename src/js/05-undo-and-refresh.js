/* ---------- undo ---------- */
const undoStack = [], redoStack = [];
// Undo entries leave the site plan picture out. Each picture is kept here once, and entries name it
const pictures = new Map(), pictureIds = new Map();
let pictureNo = 0;
let nudgeRun = null;   // arrow presses that share one undo step
function undoEntry() {
  const o = serialize(true), src = state.bg && state.bg.src;
  if (src && o.sitePlan) {
    let id = pictureIds.get(src);
    if (!id) { id = 'p' + ++pictureNo; pictureIds.set(src, id); pictures.set(id, src); }
    o.sitePlan.pic = id;
  }
  return JSON.stringify(o);
}
// forget pictures that no undo or redo entry names, counting those a lesson has set aside
function prunePictures() {
  const used = new Set();
  for (const list of [undoStack, redoStack, tut?.undo || [], tut?.redo || []])
    for (const s of list) { const at = s.lastIndexOf('"pic":"'); if (at >= 0) used.add(s.slice(at + 7, s.indexOf('"', at + 7))); }
  for (const [id, src] of pictures) if (!used.has(id)) { pictures.delete(id); pictureIds.delete(src); }
}
function pushUndo() { undoStack.push(undoEntry()); if (undoStack.length > 60) undoStack.shift(); redoStack.length = 0; nudgeRun = null; prunePictures(); updateUndoBtns(); }
function undo() {
  if (!undoStack.length) return toast('Nothing to undo');
  redoStack.push(undoEntry());
  restoreFrom(undoStack.pop());
  nudgeRun = null;
  prunePictures();
  updateUndoBtns();
  toast('Undone');
}
/* ---------- refresh pipeline ---------- */
function refreshAll() {
  ui.pointed = null;
  markBase();
  renderBank();
  renderJobs();
  renderRules();
  renderZones();
  renderAreaInfo();
  renderPlan();
  renderWalk();
  renderGoal();
  renderSnapshots();
  updateSelTools();
  updatePaintBadge();
  renderSteps();
  updateUndoBtns();
  scheduleEval();
  render();
  autosave();
  renderOptSummary();
  $('#strict').checked = !!state.settings.strictDrops;
  $('#snap').checked = state.settings.snap !== false;
}

let evalTimer = null;
function scheduleEval() { clearTimeout(evalTimer); evalTimer = setTimeout(evalNow, 40); }
// Evaluate a position map (null = live layout) and work out drawable walking paths
function evalForBase(map) {
  const P = buildP(map), ev = core.evaluate(P);
  ev.P = P;
  const visible = state.jobs.filter(j => j.visible !== false);
  const bySrc = new Map();
  ev.jobs.forEach((jr, k) => {
    if (!jr.legs || state.jobs[k].visible === false) return;
    for (const [a, b] of jr.legs) if (a !== b) { if (!bySrc.has(a)) bySrc.set(a, new Set()); bySrc.get(a).add(b); }
  });
  const cache = { wm: ev.pathCache.wm, kept: ev.pathCache.kept }, pm = new Map();
  bySrc.forEach((tg, a) => { const r = core.pathsFrom(ev.ctx, a, [...tg], cache); tg.forEach(b => pm.set(a + '-' + b, r[b])); });
  ev.paths = [];
  ev.jobs.forEach((jr, k) => {
    const job = state.jobs[k];
    if (!jr.legs || job.visible === false) return;
    const legs = [];
    for (const [a, b] of jr.legs) { if (a === b) continue; const p = pm.get(a + '-' + b); if (p) legs.push(p); }
    ev.paths.push({ color: job.color, freq: job.freq, legs, slot: visible.indexOf(job), nVis: visible.length });
  });
  return ev;
}
function evalFor(map) {
  const ev = evalForBase(map);
  ev.issues = checkLayout(map);
  if (errorsOf(ev.issues).length) {
    ev.paths = [];
    ev.isDraft = true;
  }
  return ev;
}

const measurable = ev => !ev.isDraft && ev.jobs.some(j => j.total !== undefined) && !ev.blocked && ev.jobs.every(j => j.empty || j.total !== undefined);
// Everything except object positions that changes an evaluation (used to cache saved-layout figures)
const modelKey = () => ui.baseVer + JSON.stringify([state.types.map(t => [t.id, t.rev, t.qty, t.rotate, t.zoneId, t.zoneStrict, t.clear]),
  state.jobs.map(j => [j.freq, j.loop, j.steps]), state.rules, state.settings, state.zones.length]);
const snapCache = new Map();
function evalNow() {
  ui.lastEval = evalFor(ui.preview ? ui.preview.map : null);
  const cur = ui.preview ? core.evaluate(buildP()) : ui.lastEval;
  ui.current = cur;
  ui.currentTotal = measurable(cur) ? cur.total : null;
  ui.snapStats = {};
  const mk = modelKey();
  if (snapCache.size > 200) snapCache.clear();
  for (const sn of state.snapshots) {
    const map = snapMap(sn), key = mk + '|' + mapKey(map);
    let st = snapCache.get(key);
    if (!st) {
      const ev = core.evaluate(buildP(map));
      st = { total: measurable(ev) ? ev.total : null, off: ev.offTotal, dang: ev.dangTotal, hasWalk: ev.hasWalk, clear: ev.space.largest.area,
        invalid: ev.invalid.length, placed: Object.keys(map).length - ev.invalid.length };
      snapCache.set(key, st);
    }
    if (errorsOf(checkLayout(map)).length || (sn.v8meta && !sameModel(sn.v8meta))) st={...st,total:null,isDraft:true};
    ui.snapStats[sn.id] = st;
  }
  renderStats(); updateJobDistances(); updateRuleStatus(); renderSnapshots(); render();
}
