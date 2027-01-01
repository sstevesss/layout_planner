/* ---------- undo ---------- */
const undoStack = [], redoStack = [];
// Undo entries leave the site plan picture out. Each picture is kept here once, and entries name it
const pictures = new Map(), pictureIds = new Map();
let pictureNo = 0;
let nudgeRun = null;   // arrow presses that share one undo step
function undoEntry() {
  const o = serialize(true), src = state.bg && state.bg.src;
  delete o.snapshots;   // Undo and Redo never touch saved layouts
  if (src && o.sitePlan) {
    let id = pictureIds.get(src);
    if (!id) { id = 'p' + ++pictureNo; pictureIds.set(src, id); pictures.set(id, src); }
    o.sitePlan.pic = id;
  }
  return JSON.stringify(site.at ? { onFloor: site.at, ...o } : o);
}
// forget pictures that no undo or redo entry names, counting those a lesson has set aside
function prunePictures() {
  const used = new Set();
  for (const list of [undoStack, redoStack, tut?.undo || [], tut?.redo || []])
    for (const s of list) { const at = s.lastIndexOf('"pic":"'); if (at >= 0) used.add(s.slice(at + 7, s.indexOf('"', at + 7))); }
  pruneInsides([undoStack, redoStack, tut?.undo || [], tut?.redo || []].flat()); pruneStoreySteps([undoStack, redoStack, tut?.undo || [], tut?.redo || []].flat());
  for (const [id, src] of pictures) if (!used.has(id)) { pictures.delete(id); pictureIds.delete(src); }
}
function pushUndo() { if (ui.preview && ui.preview.kind === 'snap') exitPreview();   // nothing is changed while looking
  pushUndoEntry(undoEntry()); }
function pushUndoEntry(entry) { undoStack.push(entry); if (undoStack.length > 60) undoStack.shift(); redoStack.length = 0; nudgeRun = null; prunePictures(); updateUndoBtns(); }
// what was selected stays selected, if it is still on this floor, so that the next change can follow at once
function keepSelected(run) {
  const one = ui.selected, all = [...selection], mode = ui.mode;
  run();
  const here = id => state.instances.some(i => i.id === id && i.placed);
  if (mode !== 'arrange' || ui.mode !== mode || ui.preview) return;
  selection = new Set(all.filter(here));
  ui.selected = here(one) ? one : null;
  updateSelTools(); render();
}
function undo() {
  if (carried) stopPlacing();
  if (!undoStack.length) return toast('Nothing to undo');
  const step = undoStack.pop();
  if (storeyStepOf(step)) return swapStoreys(step, redoStack, 'Undone');   // 23c-storeys.js
  if (!goToStep(step)) return updateUndoBtns();
  redoStack.push(reverseEntry(step));
  keepSelected(() => restoreFrom(step));
  nudgeRun = null;
  prunePictures();
  updateUndoBtns();
  toast('Undone');
}
// The one exception: saved layouts that came in with a file or example opened into an empty project go when
// that step is undone, and return with Redo. Ones saved here are never touched
const blankEntry = json => json.replace('{', '{"blank":true,');
function reverseEntry(step) {
  let back = undoEntry();
  if (step.startsWith('{"blank":true,')) {
    const came = state.snapshots.filter(sn => sn.came);
    state.snapshots = state.snapshots.filter(sn => !sn.came);
    back = back.replace('{', () => `{"bring":${JSON.stringify(came)},`);
  } else if (step.startsWith('{"bring":')) {
    for (const sn of JSON.parse(step).bring) if (!state.snapshots.some(x => x.id === sn.id)) state.snapshots.push(sn);
    back = blankEntry(back);
  } else if (insideOf(step)) back = keepInside(insides.get(insideOf(step)).area)(back);   // 24g-reshape.js
  return back;
}
/* ---------- refresh pipeline ---------- */
function refreshAll() {
  if (carried && (!ui.placing || ui.placing.id !== carried.id)) backOnShelf();
  ui.pointed = null;
  tidyWishes();
  lockWhenUsed();
  followDoors();   // walkways that end at a door (20g-path-doors.js)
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
  updateUndoBtns();
  scheduleEval();
  render();
  autosave();
  renderOptSummary();
  renderTraffic();
  renderPlaceSwitches();
  $('#strict').checked = !!state.settings.strictDrops;
  syncSnap();
}

let evalTimer = null;
function scheduleEval() { clearTimeout(evalTimer); evalTimer = setTimeout(evalNow, 40); }
// Evaluate a position map (null = live layout) and work out drawable walking paths
function evalForBase(map) {
  const P = standingP(map, true), ev = figures(P);
  trueApart(ev, map);
  ev.P = P;
  const visible = state.jobs.filter(j => j.visible !== false);
  const bySrc = new Map();
  ev.jobs.forEach((jr, k) => {
    if (!jr.legs || jr.walks || state.jobs[k].visible === false) return;
    for (const [a, b] of jr.legs) if (a !== b) { if (!bySrc.has(a)) bySrc.set(a, new Set()); bySrc.get(a).add(b); }
  });
  const pm = new Map();
  bySrc.forEach((tg, a) => { const r = pathsOf(ev, a, [...tg]); tg.forEach(b => pm.set(a + '-' + b, r[b])); });
  ev.paths = [];
  ev.jobs.forEach((jr, k) => {
    const job = state.jobs[k];
    if (!jr.legs || job.visible === false) return;
    const legs = jr.walks ? jr.walks.filter(w => w.length > 1) : [];
    if (!jr.walks) for (const [a, b] of jr.legs) { if (a === b) continue; const p = pm.get(a + '-' + b); if (p) legs.push(p); }
    ev.paths.push({ name: job.name, color: job.color, freq: job.freq, legs, slot: visible.indexOf(job), nVis: visible.length });
  });
  return ev;
}
function evalFor(map) {
  const ev = evalForBase(map);
  ev.issues = checkLayout(map);
  const wrong = errorsOf(ev.issues);
  if (wrong.length && !onlyOffWall(wrong)) {
    if (!ev.P.asStands) ev.paths = [];
    ev.isDraft = true;   // the lines and figures show on the screen as rough ones. Not on a sheet, and nothing is compared with them
  }
  return ev;
}

const measurable = ev => !ev.isDraft && ev.jobs.some(j => j.total !== undefined) && !ev.blocked && ev.jobs.every(j => j.empty || j.total !== undefined);
// Everything except object positions that changes an evaluation (used to cache saved-layout figures)
const modelKey = () => ui.baseVer + JSON.stringify([state.types.map(t => [t.id, t.rev, t.qty, t.rotate, t.zoneId, t.zoneStrict, t.clear]),
  state.jobs.map(j => [j.freq, j.loop, j.steps]), state.rules, state.settings, state.zones.length]);
const snapCache = new Map();
function evalNow() {
  lookInsideSoon(); compareSoon();
  renderGoal();   // what Auto picks follows the jobs
  const seen = looking();
  ui.lastEval = inLayout(seen, () => evalFor(ui.preview ? ui.preview.map : null));
  const cur = ui.preview ? figures(standingP(undefined, true)) : ui.lastEval;
  ui.current = cur;
  ui.currentTotal = measurable(cur) ? cur.total : null;
  ui.snapStats = {};
  const mk = modelKey();
  if (snapCache.size > 200) snapCache.clear();
  for (const sn of state.snapshots) {
    // one that keeps everything is measured on its own floor with its own jobs, and only once
    if (sn.kept) { ui.snapStats[sn.id] = figuresFor(sn); continue; }
    const map = snapMap(sn), key = mk + '|' + mapKey(map);
    let st = snapCache.get(key);
    if (!st) {
      const ev = figures(standingP(map, true));
      st = { total: measurable(ev) ? ev.total : null, off: ev.offTotal, dang: ev.dangTotal, hasWalk: ev.hasWalk, clear: ev.space.largest.area,
        invalid: ev.invalid.length, placed: Object.keys(map).length - ev.invalid.length };
      snapCache.set(key, st);
    }
    const stale = !!sn.v8meta && !sameModel(sn.v8meta), draft = errorsOf(checkLayout(map)).length > 0;
    if (stale || draft) st = { ...st, total: null, stale, draft };
    ui.snapStats[sn.id] = st;
  }
  // the lists beside the floor belong to the project, so they are left alone while a saved layout is up
  if (seen) inLayout(seen, renderStats);
  else { renderStats(); updateJobDistances(); updateRuleStatus(); }
  renderSnapshots(); renderBanner(); renderTraffic(); render();
}
