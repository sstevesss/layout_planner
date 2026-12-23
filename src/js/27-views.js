/* ===================== LAYOUT OR TRAFFIC =====================
   One drawing, two ways of working on it. ui.view says which steps are along the top. The project keeps the last one
   chosen in settings.view, so it opens the same way next time. */
const TRAFFIC_STEPS = [
  { name: 'Site', intro: 'Type in the size of the site, or trace a site plan or a photo from above. Then paint in walls, fences and buildings.' },
  { name: 'Routes', intro: 'Draw each way that vehicles go, the walkways people use, and where they cross.' },
  { name: 'Areas', intro: 'Mark where loading, parking, reversing and mobile plant happen, and where drivers and other people wait safely.' },
  { name: 'Signs', intro: 'Add ways in and out, signs, barriers and other points on the site.' },
  { name: 'Written plan', intro: 'Fill in the rules and details that go with the drawing. Anything left empty prints as a line to write on.' },
  { name: 'Share', intro: 'Go through the things to look at, then print the plan or save it as a file.' }
];
const trafficView = () => ui.view === 'traffic';
// which steps are done, for the ticks along the top
function trafficDone() {
  const t = trafficNow();
  return { 1: state.grid.cells.includes(1), 2: t.routes.length > 0, 3: t.areas.length > 0, 4: t.signs.length + t.barriers.length > 0,
    5: Object.values(t.info).filter(v => v.trim()).length > 4, 6: false };
}
function keepView(v) {
  if ((state.settings.view || 'layout') === v) return;
  if (v === 'traffic') state.settings.view = v; else delete state.settings.view;
  autosave();
}
function goTraffic(n) {
  n = Math.max(1, Math.min(6, n | 0));
  ui.view = 'traffic';
  ui.tstep = n;
  if (n === 1) goStep(1);   // the floor is drawn with the same tools
  else {
    enterTraffic();
    $$('#trafficPanel [data-tstep]').forEach(el => el.classList.toggle('offstep', !el.dataset.tstep.split(' ').includes(String(n))));
    $('#trafficPanel .pbody').scrollTop = 0;
    renderTraffic();
  }
  const s = TRAFFIC_STEPS[n - 1];
  $(n === 1 ? '#stepTitle' : '#tpTitle').textContent = s.name;
  $(n === 1 ? '#stepIntro' : '#tpIntro').textContent = s.intro;
  keepView('traffic');
  viewChanged();
}
function goLayout() {
  ui.view = 'layout';
  keepView('layout');
  goStep(ui.step);
}
// the step buttons, Back and Next follow whichever view is open
const viewStep = () => (trafficView() ? ui.tstep : ui.step);
const goViewStep = n => (trafficView() ? goTraffic(n) : goStep(n));
function viewChanged() {
  document.body.classList.toggle('tview', trafficView());
  trafficStrip();
  const on = trafficView(), n = viewStep(), names = on ? TRAFFIC_STEPS : STEPS;
  $$('#steps .step').forEach((b, k) => (b.querySelector('.sl').textContent = names[k].name));
  for (const [id, is] of [['#btnLayout', !on], ['#btnTraffic', on]]) { $(id).classList.toggle('on', is); $(id).setAttribute('aria-pressed', is); }
  $('#menuTrafficWords').textContent = on ? 'Back to the layout' : 'Traffic plan';
  $('#navBack').disabled = n === 1;
  $('#navNext').classList.toggle('hidden', n === 6);
  if (n < 6) $('#navNext').innerHTML = `Next: ${names[n].name}${icon('right')}`;
  renderSteps();
  fitHeader();
}
// a project opens in the view it was last used in
function goSaved() {
  const want = ui.wantView || state.settings.view;
  ui.wantView = null;
  if (want === 'traffic') goTraffic(hasTraffic() ? 2 : 1);
  else goStep(stepFor());
}

// the figures above the floor, in the traffic view
function trafficStrip() {
  if (!state || !trafficView()) return;
  const t = trafficNow(), n = trafficIssues().length, b = $('#tmLook');
  $('#tmRoutes').textContent = t.routes.length;
  $('#tmAreas').textContent = t.areas.length;
  $('#tmSigns').textContent = t.signs.length;
  b.innerHTML = n ? `${icon('warn')}${n} to look at` : `${icon('info')}Nothing listed to look at`;
  b.classList.toggle('warnOn', n > 0);
}

/* ---------- the first question ---------- */
function showStart(which) {
  $('#startAsk').classList.toggle('hidden', !!which);
  $('#startLayout').classList.toggle('hidden', which !== 'layout');
  $('#startTraffic').classList.toggle('hidden', which !== 'traffic');
  $('#startFoot').classList.toggle('hidden', !which);
  $('#startTitle').textContent = which === 'layout' ? 'Arrange a layout' : which === 'traffic' ? 'Plan the traffic' : 'What are you planning?';
}
function askStart() {
  showStart(null);
  openModal('#welcomeModal');
  $('#wqLayout').focus();
}
function pickStart(which) {
  // an open project is not touched: this only shows the ways to start
  if (projectEmpty()) { if (which === 'traffic') goTraffic(1); else { ui.view = 'layout'; keepView('layout'); goStep(1); } }
  showStart(which);
  $(which === 'traffic' ? '#wtMeasure' : '#wcTut').focus();
}
function wireViews() {
  $('#tmLook').onclick = () => {
    goTraffic(ui.tstep === 1 || ui.tstep === 5 ? 6 : ui.tstep);
    $('#tpLook').scrollIntoView({ block: 'nearest' });
  };
  $('#wqLayout').onclick = () => pickStart('layout');
  $('#wqTraffic').onclick = () => pickStart('traffic');
  $('#wqOpen').onclick = () => { closeModals(); openProjects(); };
  $('#startBack').onclick = () => { showStart(null); $('#wqLayout').focus(); };
  $('#btnWelcome').onclick = askStart;
  // sites are bigger than work areas: a square of 1 m, and a yard's size to change
  $('#wtMeasure').onclick = () => {
    closeModals(); goTraffic(1); $('#btnNewArea').click();
    $('#naCS').value = '1'; $('#naL').value = 60; $('#naW').value = 40; $('#naM').value = 2; floorNote();
  };
  $('#wtPlan').onclick = () => { closeModals(); goTraffic(1); $('#planFile').click(); };
  $('#wtLayout').onclick = () => { closeModals(); ui.wantView = 'traffic'; openProjects(); };
  $('#btnLayout').onclick = goLayout;
  $('#btnTraffic').onclick = () => { if (!trafficView()) goTraffic(projectEmpty() ? 1 : 2); };
  $('#menuTraffic').onclick = () => { closeMenus(); if (trafficView()) goLayout(); else $('#btnTraffic').click(); };
  $$('#trafficPanel [data-pick]').forEach(b => (b.onclick = () => setTool(b.dataset.pick)));
}
