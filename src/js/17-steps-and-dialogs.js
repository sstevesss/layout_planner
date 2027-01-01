/* ===================== v5: steps, simple mode, library, dialogs, score strip ===================== */
const STEPS = [
  { name: 'Floor', intro: 'Type in the size of your area, or trace a site plan. Then add pillars, keep-clear spots and walkways.' },
  { name: 'Objects', intro: 'Everything in this plan, on the floor or put aside.' },
  { name: 'Current layout', intro: 'Everything in this plan, on the floor or put aside.' },
  { name: 'Jobs', intro: 'Optional. Say what people walk between, and how often, to cut the walking. Skip it if you just want open floor.' },
  { name: 'Improve', intro: 'Get suggestions for better layouts. Look at each one, then apply the one you like. Your old layout is kept.' },
  { name: 'Share', intro: 'Make a before-and-after sheet, and save a file you can come back to.' }
];
function goStep(n) {
  n = Math.max(1, Math.min(6, n | 0));
  // step 1 of the traffic plan is this same floor step
  if (n !== 1 || ui.tstep !== 1 || tut) ui.view = 'layout';
  if (ui.mode === 'traffic') leaveTraffic();
  ui.step = n;
  const s = STEPS[n - 1];
  $('#stepIntro').innerHTML = s.intro;
  $$('aside.left [data-steps]').forEach(el => el.classList.toggle('hidden', !el.dataset.steps.split(',').includes(String(n))));
  renderPlaceSwitches();   // Draw a building belongs to the site's first step
  if (n !== 1) { if (ui.bgTool) setBgTool(null); if (ui.mode === 'paint') setMode('arrange'); }
  $('.pbody').scrollTop = 0;
  viewChanged(); jobsStepChanged(n);
}
/* ---------- in-app dialogs (replace prompt / confirm / alert) ---------- */
let dlgResolve = null, dlgFrom = null;
const dlgOpen = () => !$('#dlgModal').classList.contains('hidden');
function dialog(o) {
  return new Promise(res => {
    if (dlgResolve) dlgResolve(null);
    if (!dlgOpen()) dlgFrom = opener();
    dlgResolve = res;
    $('#dlgTitle').textContent = o.title || 'Please confirm';
    $('#dlgMsg').textContent = o.msg || '';
    $('#dlgInput').setAttribute('aria-label', o.msg || o.title || 'Answer');
    const box = $('#dlgModal .modal');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', $('#dlgTitle').textContent);
    const inp = $('#dlgInput');
    inp.classList.toggle('hidden', !o.input); inp.value = o.value || ''; inp.placeholder = o.placeholder || '';
    $('#dlgOk').textContent = o.okText || 'OK';
    $('#dlgOk').className = 'btn ' + (o.danger ? 'dangerfill' : 'primary');
    $('#dlgCancel').classList.toggle('hidden', o.cancelText === null);
    $('#dlgCancel').textContent = o.cancelText || 'Cancel';
    $('#dlgOther').classList.toggle('hidden', !o.otherText);
    $('#dlgOther').textContent = o.otherText || 'Other choice';
    $('#dlgOther').onclick = () => dlgDone('other');
    $('#dlgModal').classList.remove('hidden');
    // not if someone has already moved to Cancel: Enter would then do the thing they were backing out of
    setTimeout(() => { if (!$('#dlgModal').contains(document.activeElement)) (o.input ? inp : $('#dlgOk')).focus(); }, 30);
  });
}
function dlgDone(ok) {
  const r = dlgResolve, inp = $('#dlgInput');
  dlgResolve = null;
  const val = inp.classList.contains('hidden') ? true : inp.value;
  $('#dlgModal').classList.add('hidden');
  if (dlgFrom?.isConnected) dlgFrom.focus({ preventScroll: true });
  if (r) r(ok === 'other' ? ok : ok ? val : null);
}
const ask = (msg, o = {}) => dialog({ msg, ...o }).then(v => v !== null);
/* ---------- redo ---------- */
function restoreFrom(json) {
  const cols = state.grid.cols, rows = state.grid.rows;
  const o = JSON.parse(json), s = deserialize(o);
  putInside(json);
  s.snapshots = state.snapshots;
  if (s.bg) s.bg.src = pictures.get(o.sitePlan.pic) || null;
  loadState(s, { keepResults: true, fit: false, same: true });
  if (s.grid.cols !== cols || s.grid.rows !== rows) fitZoom();
}
function redo() {
  if (!redoStack.length) return toast('Nothing to redo');
  const step = redoStack.pop();
  if (storeyStepOf(step)) return swapStoreys(step, undoStack, 'Redone');
  if (!goToStep(step)) return updateUndoBtns();
  undoStack.push(reverseEntry(step));
  restoreFrom(step);
  nudgeRun = null;
  prunePictures();
  updateUndoBtns();
  toast('Redone');
}
function updateUndoBtns() {
  const u = $('#btnUndo'), r = $('#btnRedo');
  if (u) u.disabled = !undoStack.length;
  if (r) r.disabled = !redoStack.length;
}
/* ---------- score strip ---------- */
function updateStrip(ev, nMeas, placed, total, nWarn) {

  setCheckButton(cantReach(ev), nWarn);
  if (!trafficView()) renderSafety();
}
// One button for everything there is to look at, in both plans: what stops the plan working first, then how many safety ideas there are.
// `fix` and `notes` are the open floor's. From the site, what is inside the buildings is added
let lastCheck = [0, 0];
function setCheckButton(fix, notes) { oneLook(() => drawCheckButton(fix, notes)); }
function drawCheckButton(fix, notes) {
  lastCheck = [fix, notes];
  const b = $('#warnBtn'), traffic = trafficView(), inside = ui.preview ? [] : traffic ? lookInside() : fitsInside(), way = traffic || ui.preview ? 0 : noWayIn().length, shut = traffic || ui.preview ? 0 : shutRoutes().length;
  const n = (traffic ? workIssues().length : fix + way + shut) + inside.length, ideas = safetyOn() ? safetyNotes().filter(i => !safety.later.has(i.key)).length : 0;
  const words = n ? `${n} to look at` : traffic ? 'Nothing to look at' : notes ? `Fits, ${notes} note${notes > 1 ? 's' : ''}` : 'Everything fits', idea = ideas ? `${ideas} safety idea${ideas > 1 ? 's' : ''}` : '';
  b.innerHTML = `${icon(n ? 'warn' : notes && !traffic ? 'info' : 'check')}<span>${words}</span>${ideas ? `<i class="ideas">${icon('safety')}${ideas}</i>` : ''}`;
  b.title = inside.length ? `${insideWords(inside)}${n > inside.length ? `, ${n - inside.length} out on the site` : ''}` : 'See what was checked, and anything to fix';
  b.setAttribute('aria-label', words + (idea ? `, ${idea}` : ''));
  b.classList.toggle('warnOn', n > 0);
  if ($('#checkMenu').classList.contains('open')) drawCheck();
  bayStatus();
}
function checkButtonAgain() { setCheckButton(...lastCheck); }
// From "Objects placed 10 of 12" to the ones that are waiting
function showWaiting() {
  if (ui.preview) exitPreview();
  goStep(3);
  const el = $('#stage');
  el.scrollIntoView({ block: 'center' });
  (el.querySelector('button') || el).focus({ preventScroll: true });
}
function focusObjects(ids) {
  $('#scorePop').classList.add('hidden');
  if (ui.preview) return toast('Go back to the current layout to select it');
  const id = (ids || []).find(x => { const it = instById(x); return it && it.placed; });
  if (!id) return;
  if (ui.placing) stopPlacing();
  setMode('arrange');
  ui.selected = id; updateSelTools(); render();
  toast('Selected: ' + nameOf(instById(id)));
}
