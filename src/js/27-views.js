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
  renderSafety();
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
  fitZoom();   // the top bar may be a different height with these steps
}

// the figures above the floor, in the traffic view
function trafficStrip() {
  if (!state || !trafficView()) return;
  const t = trafficNow(), n = workIssues().length + lookInside().length, b = $('#tmLook');
  // the whole site: a route that carries on through a door is one route
  const inside = insideFloors().map(f => fullTraffic(f.s.traffic));
  for (const [id, own, more] of [['#tmRoutes', t.routes.length, q => q.routes.filter(r => !r.from).length], ['#tmAreas', t.areas.length, q => q.areas.length], ['#tmSigns', t.signs.length, q => q.signs.length]]) {
    const n = inside.reduce((s, q) => s + more(q), 0);
    $(id).textContent = own + n;
    $(id).parentElement.title = n ? `${own} out on the site, ${n} inside its buildings` : '';
  }
  b.innerHTML = n ? `${icon('warn')}${n} to look at` : `${icon('info')}Nothing listed to look at`;
  b.classList.toggle('warnOn', n > 0);
  bayStatus();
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
// A floor for the inside of one of an example's buildings, walls all round, the same shape makeStorey gives.
// `things` are [library key, name, width, depth (m), where each one goes], a spot being [x, y, side its front faces]
function exampleInside(site, a, things, traffic) {
  const cs = site.grid.cellSize, margin = 4, s = blankState();
  s.grid = makeRectArea((a.w - 2) * cs, (a.h - 2) * cs, cs, margin, true);
  s.settings.aisle = site.settings.aisle;
  withFloor(s, () => {
    const FRONT = { down: [0, 1], left: [-1, 0], up: [0, -1], right: [1, 0] };
    things.forEach(([key, name, w, d, spots], n) => {
      const t = libType(LIBRARY.find(q => q.key === key), w, d, spots.length, name, cs);
      t.id = `${a.id}t${n}`;
      s.types.push(t);
      spots.forEach(([x, y, side], k) => {
        // the turn whose working space, or else whose longer side, lies the way asked
        const rots = getRots(t), mid = l => l.reduce((m, c) => [m[0] + c[0] / l.length, m[1] + c[1] / l.length], [0, 0]);
        const faces = ro => { if (!ro.access.length) return 0; const [fx, fy] = mid(ro.access), [bx, by] = mid(ro.cells); return (fx - bx) * FRONT[side][0] + (fy - by) * FRONT[side][1]; };
        const wide = side === 'up' || side === 'down';
        const r = rots.map((ro, i) => [i, faces(ro) + ((ro.w >= ro.h) === wide ? 0.1 : 0)]).sort((m, n) => n[1] - m[1])[0][0];
        s.instances.push({ id: `${t.id}i${k}`, typeId: t.id, x, y, r, placed: true, pinned: !!t.defaultFixed });
      });
    });
    rotCache.clear();
  });
  if (traffic) s.traffic = cleanTraffic(traffic, s.grid.cols, s.grid.rows);
  return { area: a.id, storeys: [{ id: a.id + 'g', name: 'Ground', ox: margin * cs, oy: margin * cs, s }] };
}
// A finished example: an industrial workshop with a yard, trucks, a forklift, a crane and service bays
function exampleSite() {
  const cols = 120, rows = 80, s = blankState(), cells = new Array(cols * rows).fill(1);
  const fill = (x0, y0, x1, y1, v) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) cells[y * cols + x] = v; };
  fill(56, 41, 58, 78, 4); fill(54, 41, 55, 42, 4); fill(59, 44, 97, 46, 4);
  s.name = 'Example workshop site';
  s.grid = { ...s.grid, cols, rows, cellSize: 0.5, cells, zones: new Array(cols * rows).fill(0) };
  let n = 0;
  const area = (kind, name, x, y, w, h, more) => ({ id: 'ea' + ++n, kind, x, y, w, h, ...(name ? { name } : {}), ...more });
  const sign = (type, x, y, more) => ({ id: 'es' + ++n, type, x, y, ...more });
  const forklift = { vehicle: 'forklift', width: 4.5, twoWay: true, often: 30 };
  const workshop = area('building', 'Workshop', 8, 6, 49, 35), shed = area('building', 'Store shed', 104, 20, 13, 16);
  s.traffic = cleanTraffic({
    routes: [
      { id: 'er1', name: 'Trucks in and out', vehicle: 'rigid', width: 7, twoWay: true, often: 6, pts: [[120, 58], [84, 58], [84, 30]] },
      { id: 'er2', name: 'Forklift run', ...forklift, pts: [[57, 24], [66, 24]] }],
    crossings: [], barriers: [{ id: 'eb1', pts: [[60, 48], [60, 70]] }],
    signs: [sign('gatein', 116, 48), sign('gateout', 116, 68), sign('gatepeople', 57, 78), sign('signin', 63, 74), sign('speed', 104, 67, { value: 10, unit: 'kmh' }),
      sign('spotter', 96, 36), sign('radio', 119, 18), sign('light', 100, 42), sign('horn', 58, 32)],
    areas: [workshop, area('loading', 'Goods in and out', 62, 8, 28, 24, { how: 'forklift', what: 'Pallets, parts and machines', who: 'Forklift driver and spotter' }), area('driver', '', 94, 24, 8, 8), shed,
      area('parkcar', 'Staff and visitor cars', 8, 56, 26, 18), area('parkplant', 'Mobile plant', 38, 56, 16, 18), area('turning', '', 94, 3, 22, 15), area('queue', '', 98, 70, 16, 8)],
    fleet: [{ vehicle: 'rigid', count: 6, when: 'Mornings' }, { vehicle: 'service', count: 8, when: 'All day' }, { vehicle: 'van', count: 10, when: 'All day' },
      { vehicle: 'forklift', count: 2, when: 'All day' }, { vehicle: 'pickcarry', count: 1, when: 'When needed' }, { vehicle: 'loader', count: 2, when: 'In for service' }],
    info: { limit: '10 km/h', signin: PLAN_EXAMPLES.signin, drivers: PLAN_EXAMPLES.drivers }
  }, cols, rows);
  // inside, a square of the floor is the site's square less 4 across and 2 down in the workshop, 100 and 16 in the shed
  s.places = [
    exampleInside(s, workshop, [
      ['roller', 'Roller door', 5, 0.5, [[52, 17, 'left']]],
      ['pedestrian', 'Pedestrian door', 1, 0.5, [[50, 38, 'up']]],
      ['table', 'Desk', 2, 1, [[8, 8, 'down'], [16, 8, 'down']]],
      ['cupboard', 'Cupboard', 1, 0.5, [[20, 5, 'down']]],
      ['bench', 'Workbench', 2, 1, [[30, 5, 'down'], [36, 5, 'down'], [42, 5, 'down']]],
      ['cab', 'Tool cabinet', 1, 0.5, [[50, 5, 'down']]],
      ['drill', 'Pillar drill', 0.5, 0.5, [[51, 9, 'left']]],
      ['washer', 'Parts washer', 1.5, 1, [[50, 12, 'left']]],
      ['rack', 'Racking', 3, 1, [[5, 36, 'up'], [11, 36, 'up'], [17, 36, 'up']]],
      ['ute', 'Ute in for service', 5.5, 2, [[33, 29, 'down']]]
    ], {
      routes: [{ id: 'er3', name: 'Forklift run', ...forklift, from: 'er2', fromEnd: 0, pts: [[52, 22], [30, 22]] }],
      areas: [area('peopleonly', 'Office', 6, 6, 18, 10), area('crane', 'Overhead crane', 29, 6, 21, 11), area('bay', 'Service bays', 29, 27, 21, 9), area('goods', 'Parts racks', 5, 28, 20, 10)],
      signs: [sign('spill', 27, 35), sign('gatein', 49, 19), sign('gatepeople', 49, 35), sign('speed', 49, 25, { value: 5, unit: 'kmh' })]
    }),
    exampleInside(s, shed, [
      ['roller', 'Roller door', 4, 0.5, [[4, 8, 'right']]],
      ['rack', 'Racking', 3, 1, [[14, 5, 'left'], [14, 11, 'left']]],
      ['shelf', 'Shelving', 1.5, 0.5, [[5, 18, 'up'], [8, 18, 'up']]]
    ])];
  return s;
}
// and a warehouse: docks along one wall, racking, picking and packing, forklifts and order pickers
function exampleWarehouse() {
  const cols = 120, rows = 84, s = blankState(), cells = new Array(cols * rows).fill(1);
  const fill = (x0, y0, x1, y1, v) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) cells[y * cols + x] = v; };
  fill(6, 4, 92, 48, 2); fill(7, 5, 91, 47, 1);
  for (const x of [40, 52, 64]) fill(x, 48, x + 6, 48, 1);
  fill(92, 24, 92, 26, 1); fill(63, 24, 119, 26, 4); fill(60, 5, 62, 26, 4);
  s.name = 'Example warehouse';
  s.grid = { ...s.grid, cols, rows, cellSize: 0.5, cells, zones: new Array(cols * rows).fill(0) };
  let n = 0;
  const area = (kind, name, x, y, w, h, more) => ({ id: 'wa' + ++n, kind, x, y, w, h, ...(name ? { name } : {}), ...more });
  const sign = (type, x, y, more) => ({ id: 'ws' + ++n, type, x, y, ...more });
  s.traffic = cleanTraffic({
    routes: [
      { id: 'wr1', name: 'Trucks to the docks', vehicle: 'semi', width: 8, twoWay: true, often: 40, pts: [[120, 72], [40, 72]] },
      { id: 'wr2', name: 'Forklift run', vehicle: 'forklift', width: 4.5, twoWay: true, often: 200, pts: [[22, 32], [86, 32]] },
      { id: 'wr3', name: 'Order pickers', vehicle: 'picker', width: 4, twoWay: true, often: 100, pts: [[12, 14], [54, 14]] }],
    crossings: [], barriers: [{ id: 'wb1', pts: [[60, 27], [90, 27]] }],
    signs: [sign('gatein', 117, 62), sign('gateout', 117, 81), sign('gatepeople', 117, 22), sign('signin', 96, 29), sign('speed', 104, 80, { value: 10, unit: 'kmh' }),
      sign('horn', 34, 38), sign('spill', 88, 45), sign('light', 82, 54)],
    areas: [area('racking', 'Racking', 9, 6, 48, 20), area('picking', '', 65, 6, 25, 14), area('staging', 'Goods waiting', 37, 38, 36, 8),
      area('dock', 'Docks 1 to 3', 38, 50, 34, 14, { how: 'dock', what: 'Pallets and parcels', who: 'Dock staff' }), area('charging', '', 9, 37, 18, 9),
      area('queue', '', 6, 66, 24, 12), area('parkcar', 'Staff cars', 96, 4, 22, 14), area('muster', '', 98, 34, 18, 9)],
    fleet: [{ vehicle: 'semi', count: 40, when: 'All day' }, { vehicle: 'container', count: 4, when: 'Mornings' }, { vehicle: 'van', count: 60, when: 'Afternoons' },
      { vehicle: 'forklift', count: 6, when: 'All day' }, { vehicle: 'picker', count: 4, when: 'All day' }],
    info: { limit: '10 km/h', signin: PLAN_EXAMPLES.signin, drivers: PLAN_EXAMPLES.drivers, warerules: PLAN_EXAMPLES.warerules }
  }, cols, rows);
  return s;
}
async function loadExampleSite(make = exampleSite) {
  if (!await makeRoom()) return;
  const s = make();
  s.settings.uiMode = state.settings.uiMode;
  showState(s, true);
  goTraffic(2);
  fitZoom();
  toast('Example loaded. It has a few things left to look at on purpose: try the buttons in the list.');
}
// brings the list of things to look at to the top of the panel, and opens the panel if it is shut
function openLook() {
  const n = ui.tstep === 1 || ui.tstep === 5 ? 6 : ui.tstep;
  goTraffic(n);
  if (ns.on) openSide('t' + n, false);
  $('#tpLook').closest('section,.card,div:has(> h2)').scrollIntoView({ block: 'start' });
}
function wireViews() {
  wireSafety();
  for (const [id, make] of [['#wtExample', exampleSite], ['#menuExampleSite', exampleSite], ['#wtWarehouse', exampleWarehouse], ['#menuWarehouse', exampleWarehouse]])
    $(id).onclick = () => { closeMenus(); closeModals(); loadExampleSite(make); };
  $('#tmLook').onclick = openLook;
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
  $('#btnTraffic').onclick = () => { if (!trafficView()) goTraffic(projectEmpty() ? 1 : 2); else if (ns.on && ui.tstep === 1) toTrafficTools(); };
  $('#menuTraffic').onclick = () => { closeMenus(); if (trafficView()) goLayout(); else $('#btnTraffic').click(); };
  $$('#trafficPanel [data-pick]').forEach(b => (b.onclick = () => setTool(b.dataset.pick)));
}
