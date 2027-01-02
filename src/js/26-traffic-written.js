/* ===================== TRAFFIC PLAN: THE WRITTEN PLAN, THE CHECKLIST AND THE PRINTED PAGES =====================
   What is typed and ticked lives in state.traffic (info, fleet, people, answers). The data is in 24b. */

/* ---------- the whole site: what is inside the buildings counts in the site's plan ----------
   Each floor keeps its own drawing and its own written answers. From the site they are read together, each saying where it
   is, and the same words are said once. Nothing is copied from one floor to another. */
// every floor of every place on the site, in order: { at, s, name }. None from inside a place: its plan is that floor's
function insideFloors() {
  if (site.at) return [];
  return (state.places || []).flatMap(p => {
    const a = areaOnSite(p.area);
    return a ? p.storeys.map(f => ({ at: { area: p.area, storey: f.id }, s: f.s, name: thingName('area', a) + (p.storeys.length > 1 ? ', ' + f.name : '') })) : [];
  });
}
// run something as if that floor were the one open, so that its checks see the rest of the site round it
function onStorey(f, fn) {
  const was = site;
  site = { root: siteState(), at: f.at };
  try { return withFloor(f.s, fn); } finally { site = was; }
}
// is there anything on it to show: things standing there, painted walkway or keep-clear floor, or some of the traffic plan.
// A door shows on the site already, and stairs alone are how the floor is reached
const hasInside = f => trafficDrawn(fullTraffic(f.s.traffic)) || f.s.grid.cells.some(v => v === 3 || v === 4) ||
  withFloor(f.s, () => state.instances.some(i => i.placed && typeOf(i).placement !== 'wall' && !isJoiner(typeOf(i))));
const insideDrawn = () => insideFloors().filter(hasInside);
// what a floor's plan says, floor by floor: the open one first, with no name
const byFloor = (t, floors, pick) => [['', pick(t)], ...floors.map(f => [f.name, pick(fullTraffic(f.s.traffic))])];
// the same words on several floors are said once. `where` is empty when the open floor has them
function onceEach(list) {
  const seen = new Map();
  for (const [where, words] of list) {
    const v = String(words || '').trim();
    if (v) (seen.get(v) || seen.set(v, []).get(v)).push(where);
  }
  return [...seen].map(([v, where]) => ({ v, where: where.includes('') ? '' : andList(where) }));
}
const inPlace = m => (m.where ? `In ${m.where}:${m.v.includes('\n') ? '\n' : ' '}${m.v}` : m.v);
// a written answer as it stands for the whole site
function wholeInfo(k, t = trafficNow(), floors = insideFloors()) {
  const all = onceEach(byFloor(t, floors, q => q.info[k]));
  // the name, address and dates of the site need no building's name before them when only one floor has them
  if (all.length === 1 && PLAN_GROUPS[0].fields.includes(k)) return all[0].v;
  return all.map(inPlace).join('\n');
}
// vehicles or people from every floor. The same line again on another floor is left out: { row, where }
function wholeList(list, keys, t = trafficNow(), floors = insideFloors()) {
  const seen = new Set();
  return byFloor(t, floors, q => q[list]).flatMap(([where, rows]) => {
    const key = r => JSON.stringify(keys.map(k => r[k] || '')), add = rows.filter(r => !seen.has(key(r)));
    rows.forEach(r => seen.add(key(r)));
    return add.map(row => ({ row, where }));
  });
}
const wholeFleet = (t, floors) => wholeList('fleet', ['vehicle', 'count', 'when', 'note'], t, floors);
const wholePeople = (t, floors) => wholeList('people', ['who', 'duty'], t, floors).filter(({ row }) => row.who.trim() || row.duty.trim());
// the speed limit as written, or as the signs show it, with any other shown inside a building
function wholeLimit(t, typed, drawn) {
  const own = wholeInfo('limit', t, typed), out = [own || speedWords(t).join(', ')];
  for (const f of drawn) {
    const words = speedWords(fullTraffic(f.s.traffic)).join(', ');
    if (words && !(f.s.traffic && f.s.traffic.info && f.s.traffic.info.limit)) out.push(`In ${f.name}: ${words}`);
  }
  return out.filter(Boolean).join('\n');
}
// which part of the plan this is, when it is not all of it
function coverWords(leftOut = []) {
  if (site.at) {
    const p = placeOf(site.at.area), a = areaOnSite(site.at.area);
    return `${placeName(a)}${p.storeys.length > 1 ? ', ' + storeyAt(site.at).name : ''} only, part of a larger site`;
  }
  return leftOut.length ? `What is inside ${andList(leftOut.map(f => f.name))} is left out` : '';
}

/* ---------- the written plan: folding groups in the panel ---------- */
const PLAN_GROUPS = [
  { title: 'About the site', fields: ['business', 'site', 'address', 'open', 'by', 'date', 'review', 'approved'] },
  { title: 'What comes here', list: 'fleet' },
  { title: 'Arriving', fields: ['signin', 'ppe', 'limit', 'radio', 'busy', 'restrict'] },
  { title: 'Drivers and loading', fields: ['drivers', 'loadrules'] },
  { title: 'Mobile plant and people on foot', fields: ['plantrules', 'distance', 'walkrules'] },
  { title: 'Cranes, lifting and repair bays', fields: ['cranerules', 'bayrules'] },
  { title: 'Docks, racking and picking', fields: ['warerules'] },
  { title: 'Who does what', list: 'people' },
  { title: 'Emergencies and training', fields: ['emergency', 'consulted', 'training'] },
  { title: 'Notes', fields: ['notes'] }
];
// how many lines each long box shows
const LONG_FIELDS = { signin: 4, drivers: 7, loadrules: 8, plantrules: 7, cranerules: 7, warerules: 7, bayrules: 5, walkrules: 6, emergency: 5, consulted: 3, training: 4, notes: 4, restrict: 2, busy: 2 };
const DATE_FIELDS = ['date', 'review'];
// short examples to edit, never rules: the business decides wherever there is ___
const PLAN_EXAMPLES = {
  signin: 'Stop at ___ and go no further.\nReport to ___ and sign in.\nOn your first visit, do the site induction.\nCall ___ before you drive to the loading area.\nSign out before you leave.',
  drivers: 'Follow the speed limit and the marked routes.\nSign in before you load or unload.\nWait in the waiting area until you are called.\nBefore loading: engine off, park brake on, keys with ___.\nStand in the driver safety zone while a machine loads or unloads your truck.\nDo not reverse without ___.\nPassengers, children and pets stay in the cab or off site: ___.',
  loadrules: 'Load and unload only in the marked loading areas.\nCheck the ground and the load before you start.\nThe truck is braked and cannot roll before anyone goes near it.\nOnly the operator and ___ are in the area. Everyone else stays out.\nThe driver stays in the driver safety zone, where the operator can see them and they can see the load. Can’t see, can’t load.\nNever lift a load over a person or an occupied cab.\nIf the operator cannot see, they stop until a spotter is there.\nCheck the load is secure before the truck leaves.',
  plantrules: 'Only trained people with the right licence or ticket use mobile plant.\nKeys are kept ___.\nDo the pre-start check before use.\nGive way to people on foot. Stop if you lose sight of them.\nCarry loads low while travelling.\nSound the horn at doorways and blind corners.\nNo passengers unless the machine has a seat for them.\nPark in the marked area, forks or bucket down and key out.',
  cranerules: 'Only trained people with the right licence or ticket use cranes and sling loads.\nLifting gear is checked before use and is right for the load.\nKeep everyone else out of the lifting area.\nNever stand or walk under a raised load.\nOne person, ___, gives the signals.\nLook for overhead lines, pipes and lights before lifting or raising a boom.\nLower the load and secure the hook before leaving the crane.',
  warerules: 'The truck is held at the dock by ___ until loading is finished and the driver is told.\nDock doors are shut or guarded when no truck is there.\nWhile a forklift works in an aisle, people on foot stay out of it.\nRacks are loaded no heavier than the sign on them says.\nReport any damaged rack to ___ and stop using it.\nPick from the marked places and keep the aisles clear.\nCharge batteries only in the charging area.',
  bayrules: 'Vehicles move in and out at walking pace, with a spotter when ___.\nBefore work starts: engine off, brake on, wheels chocked, keys with ___.\nNever work under a raised vehicle or machine unless it is properly supported.\nCheck everyone is clear before starting an engine or moving anything.\nKeep the walkway past the bay free.',
  walkrules: 'Stay on the marked walkways and cross at the crossings.\nWear ___ outside the office.\nBefore going near a machine, wait until the operator has seen you and stopped.\nNever walk behind a reversing vehicle or under a raised load.\nDo not use a phone while walking near vehicles.\nVisitors stay with ___.',
  emergency: 'In an emergency call ___.\nRaise the alarm by ___.\nStop vehicles and plant, switch off and keep the way clear for emergency vehicles.\nGo to the emergency assembly area.\nSpills: the spill kit is at ___. Tell ___.',
  training: 'Everyone is inducted in this plan before starting work, including visitors and drivers.\nOperators are trained and licensed for each machine they use.\nThe plan is talked through again after any change, and every ___.'
};
const planDate = d => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const vehicleOptions = () => [...new Set(Object.values(VEHICLES).map(v => v.group))].map(g =>
  `<optgroup label="${g}">${Object.entries(VEHICLES).filter(([, v]) => v.group === g).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('')}</optgroup>`).join('');

function fieldHtml(k) {
  const [label, max] = INFO_FIELDS[k], id = 'tpInfo_' + k;
  let box;
  if (LONG_FIELDS[k]) box = `<textarea id="${id}" rows="${LONG_FIELDS[k]}" maxlength="${max}" data-info="${k}"></textarea>`;
  else box = `<input type="text" id="${id}" maxlength="${max}" data-info="${k}">`;
  if (DATE_FIELDS.includes(k)) box = `<div class="tpdate">${box}<button type="button" class="btn sm" data-pick="${k}" aria-label="Pick ${label.toLowerCase()} from a calendar">Pick</button><input type="date" id="tpDay_${k}" data-day="${k}" tabindex="-1" aria-hidden="true" aria-label="${label}, from a calendar"></div>`;
  const example = PLAN_EXAMPLES[k] ? `<button type="button" class="btn sm tpex" data-starter="${k}">Start with an example</button>` : '';
  const hint = k === 'distance' ? '<div class="small muted">No distance is given as a rule. Decide what your machines need.</div>' : '';
  return `<div class="tpf"><label for="${id}">${label}</label>${box}${example}${hint}<div class="small muted hidden" data-also="${k}"></div></div>`;
}
function groupHtml(g, i) {
  const body = g.fields ? g.fields.map(fieldHtml).join('')
    : g.list === 'fleet' ? '<div id="tpFleet"></div><div class="btnrow"><button type="button" class="btn sm" data-add="fleet">Add a vehicle</button><button type="button" class="btn sm" data-add="drawn">Add those on the drawing</button></div>'
    : '<div id="tpPeople"></div><div class="btnrow"><button type="button" class="btn sm" data-add="people">Add a person or role</button></div>';
  const also = g.list ? `<div class="small muted hidden" data-also-list="${g.list}"></div>` : '';
  return `<details class="tpfold" data-group="${i}"${i ? '' : ' open'}><summary><span>${g.title}</span><span class="tpcount"></span></summary><div>${body}${also}</div></details>`;
}
const fleetRow = f => `<div class="tprow" data-row="${esc(f.id)}"><div class="tpline"><select data-k="vehicle" aria-label="Vehicle">${vehicleOptions()}</select>
  <input type="number" data-k="count" min="1" max="9999" step="1" aria-label="How many a day" placeholder="A day" inputmode="numeric">
  <button type="button" class="iconbtn" data-remove="fleet" aria-label="Remove this vehicle" title="Remove">${icon('x')}</button></div>
  <input type="text" data-k="when" maxlength="80" aria-label="When it comes" placeholder="When, e.g. mornings">
  <input type="text" data-k="note" maxlength="200" aria-label="Note about this vehicle" placeholder="Note"></div>`;
const peopleRow = p => `<div class="tprow" data-row="${esc(p.id)}"><div class="tpline"><input type="text" data-k="who" maxlength="80" aria-label="Person or role" placeholder="Person or role">
  <button type="button" class="iconbtn" data-remove="people" aria-label="Remove this person or role" title="Remove">${icon('x')}</button></div>
  <input type="text" data-k="duty" maxlength="200" aria-label="What they look after" placeholder="Looks after"></div>`;
// only what differs is written, so the box being typed in is never disturbed
const putValue = (el, v) => { if (el !== document.activeElement && el.value !== v) el.value = v; };
function renderRows(box, list, html) {
  const ids = list.map(x => x.id).join(' ');
  if (box.dataset.ids !== ids) { box.innerHTML = list.map(html).join(''); box.dataset.ids = ids; }
  list.forEach((item, i) => box.children[i].querySelectorAll('[data-k]').forEach(el => putValue(el, String(item[el.dataset.k] ?? ''))));
}
const drawnKinds = (t, floors = insideFloors()) => [...new Set(byFloor(t, floors, q => q.routes).flatMap(([, l]) => l.map(r => r.vehicle)))]
  .filter(v => !wholeFleet(t, floors).some(f => f.row.vehicle === v));
function renderCounts(t, floors = insideFloors()) {
  PLAN_GROUPS.forEach((g, i) => {
    const el = $(`#tpInfo [data-group="${i}"] .tpcount`);
    let words;
    if (g.fields) words = `${g.fields.filter(k => (t.info[k] || '').trim()).length} of ${g.fields.length} filled in`;
    else {
      const n = g.list === 'fleet' ? t.fleet.length : t.people.filter(p => p.who.trim() || p.duty.trim()).length;
      words = n ? `${n} listed` : 'none listed';
    }
    el.textContent = words;
  });
  for (const k of Object.keys(PLAN_EXAMPLES)) $(`#tpInfo [data-starter="${k}"]`).classList.toggle('hidden', byFloor(t, floors, q => q.info[k]).some(([, v]) => (v || '').trim()));
}
// what the panel covers, and under each box what is written inside a building as well, so that it is not written twice
function renderInside(t, floors) {
  const used = floors.filter(f => hasInside(f) || f.s.traffic), cover = $('#tpCover');
  cover.textContent = site.at ? `This is the plan of ${coverWords().replace(' only, part', ' only. It is part')}. Go back to the site for the whole plan.`
    : used.length ? `This is the plan of the whole site. What is inside ${andList(used.map(f => f.name))} counts too.` : '';
  cover.classList.toggle('hidden', !cover.textContent);
  const short = v => (v.length > 90 ? v.slice(0, 88).trim() + '…' : v);
  const note = (el, words) => { el.textContent = words; el.classList.toggle('hidden', !words); };
  for (const el of $$('#tpInfo [data-also]')) {
    const k = el.dataset.also;
    note(el, onceEach(byFloor(t, floors, q => q.info[k])).filter(m => m.where).map(m => `Also printed, from ${m.where}: ${short(m.v)}`).join(' '));
  }
  const listed = (rows, words) => [...new Set(rows.filter(r => r.where).map(r => r.where))].map(w => `Also listed in ${w}: ${andList(rows.filter(r => r.where === w).map(r => words(r.row)))}.`).join(' ');
  note($('#tpInfo [data-also-list="fleet"]'), listed(wholeFleet(t, floors), v => VEHICLES[v.vehicle].name));
  note($('#tpInfo [data-also-list="people"]'), listed(wholePeople(t, floors), p => p.who || p.duty));
}
// how much of it there is, for the card at the top of Print or share. Sharing never waits for it
function drawWrittenCard() {
  const show = hasTraffic() || trafficView();
  $('#exWritten').classList.toggle('hidden', !show);
  if (!show) return;
  const t = trafficNow(), floors = insideFloors(), keys = Object.keys(INFO_FIELDS);
  const done = keys.filter(k => wholeInfo(k, t, floors)).length + (wholeFleet(t, floors).length > 0) + (wholePeople(t, floors).length > 0);
  $('#exWrittenSays').textContent = done ? `${done} of ${keys.length + 2} parts filled in. Checklist: ${checkCount(checkAnswers(t, floors))}.` : 'Nothing filled in yet. You can share without it.';
  $('#exWrittenGo').textContent = done ? 'Carry on with it' : 'Fill it in';
}
// the form, beside the drawing
function openWritten() {
  closeModals(); ns.lent = false;
  if (ui.mode !== 'traffic') goTraffic(2);
  setTool('select'); openSide('t5');
  $('#tpShare').focus();
}
function renderWritten() {
  const t = trafficNow(), floors = insideFloors();
  for (const k of Object.keys(INFO_FIELDS)) putValue($('#tpInfo_' + k), t.info[k] || '');
  renderRows($('#tpFleet'), t.fleet, fleetRow);
  renderRows($('#tpPeople'), t.people, peopleRow);
  $('#tpInfo [data-add="drawn"]').classList.toggle('hidden', !drawnKinds(t).length);
  renderCounts(t, floors);
  renderInside(t, floors);
  renderChecklist(t, floors);
}
// One Undo step for each visit to a box, however much is typed. What is typed is saved as it goes
let typingIn = null;
function typed(key, change) {
  if (typingIn !== key) { pushUndo(); typingIn = key; }
  change(trafficEdit());
  autosave();
  renderCounts(trafficNow());
}
function setInfo(t, k, v) { if (v) t.info[k] = v; else delete t.info[k]; }
function setRow(t, list, id, k, v) {
  const row = t[list].find(x => x.id === id);
  if (!row) return;
  if (k === 'count') { const n = Math.round(+v); if (n > 0) row.count = Math.min(9999, n); else delete row.count; }
  else row[k] = v;
}
function addRows(list, rows) {
  if (trafficNow()[list].length + rows.length > TRAFFIC_MAX[list]) return toast(`A plan holds up to ${TRAFFIC_MAX[list]} of these.`);
  pushUndo();
  trafficEdit()[list].push(...rows);
  refreshAll();
  document.querySelector(`#trafficPanel [data-row="${CSS.escape(rows[0].id)}"] [data-k]`)?.focus();
}
function wireWritten() {
  const box = $('#tpInfo');
  box.innerHTML = PLAN_GROUPS.map(groupHtml).join('');
  box.insertAdjacentHTML('beforebegin', '<p class="small muted hidden" id="tpCover" role="status"></p>');
  box.addEventListener('input', e => {
    const el = e.target;
    if (el.dataset.info) typed(el.id, t => setInfo(t, el.dataset.info, el.value));
    else if (el.dataset.k) {
      const list = el.closest('#tpFleet') ? 'fleet' : 'people', id = el.closest('[data-row]').dataset.row;
      typed(list + id + el.dataset.k, t => setRow(t, list, id, el.dataset.k, el.value));
    }
  });
  box.addEventListener('change', e => {
    const day = e.target.dataset.day;
    if (day && e.target.value) {
      const [y, m, d] = e.target.value.split('-').map(Number);
      pushUndo();
      setInfo(trafficEdit(), day, planDate(new Date(y, m - 1, d)));
      $('#tpInfo_' + day).value = trafficNow().info[day];
    }
    typingIn = null;
    refreshAll();
  });
  box.addEventListener('focusout', () => { typingIn = null; });
  box.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const { starter: example, add, remove, pick } = b.dataset;
    if (example) {
      if ((trafficNow().info[example] || '').trim()) return;
      pushUndo();
      setInfo(trafficEdit(), example, PLAN_EXAMPLES[example]);
      $('#tpInfo_' + example).value = PLAN_EXAMPLES[example];
      refreshAll();
      $('#tpInfo_' + example).focus({ preventScroll: true });
    } else if (add === 'fleet') addRows('fleet', [{ id: uid(), vehicle: 'rigid' }]);
    else if (add === 'drawn') addRows('fleet', drawnKinds(trafficNow()).map(vehicle => ({ id: uid(), vehicle })));
    else if (add === 'people') addRows('people', [{ id: uid(), who: '', duty: '' }]);
    else if (remove) {
      const id = b.closest('[data-row]').dataset.row;
      pushUndo();
      const t = trafficEdit();
      t[remove] = t[remove].filter(x => x.id !== id);
      refreshAll();
      $(`#tpInfo [data-add="${remove}"]`).focus({ preventScroll: true });
    } else if (pick) {
      const day = $('#tpDay_' + pick);
      try { day.showPicker(); } catch { day.focus(); day.click(); }
    }
  });
  // Space and Enter open a group rather than reaching the drawing tools
  $('#trafficPanel').addEventListener('keydown', e => { if (e.target.tagName === 'SUMMARY' && (e.key === ' ' || e.key === 'Enter')) e.stopPropagation(); });
  wireChecklist();
}

/* ---------- the checklist ---------- */
const NSW = 'SafeWork NSW', VIC = 'WorkSafe Victoria', GOOD = 'Good practice';
const CHECKLIST = [
  ['Site and entry', [
    ['gates', 'Are the ways in and out for vehicles marked?', NSW],
    ['entry', 'Can people on foot get in without using the vehicle way in?', NSW],
    ['signin', 'Do visitors and drivers know to sign in and be inducted?', NSW],
    ['before', 'Are drivers and contractors told the site rules before they arrive?', NSW],
    ['road', 'If a truck has to reverse to or from a public road, is there a traffic controller? (Does not apply if none do.)', NSW]]],
  ['People on foot', [
    ['walkways', 'Do people on foot have marked walkways?', NSW],
    ['barriers', 'Are barriers, bollards or gates used where people are close to vehicles?', NSW],
    ['crossings', 'Is there a marked crossing wherever a walkway meets a vehicle route?', GOOD],
    ['hivis', 'Is it written down what protective clothing, such as hi-vis, people wear?', NSW],
    ['distance', 'Is there a set distance people keep from mobile plant?', NSW]]],
  ['Routes and reversing', [
    ['reversing', 'Has reversing been removed or cut down, for example with one-way routes or a turning area?', VIC],
    ['reversearea', 'Where vehicles must reverse, is there a marked reversing area or a spotter?', NSW],
    ['sight', 'Are blind corners and doorways dealt with, for example with mirrors, vision panels or a horn?', NSW]]],
  ['Loading and unloading', [
    ['bays', 'Is there a marked place for loading and unloading?', NSW],
    ['driverzone', 'Is there a driver safety zone marked for loading?', VIC],
    ['seeload', 'Can drivers see their parked truck and load from the driver safety zone? Can’t see, can’t load.', GOOD],
    ['ground', 'Is each loading area flat, firm, well lit and clear of overhead lines?', NSW],
    ['braked', 'Is every vehicle braked and unable to move while it is loaded or unloaded?', NSW],
    ['waiting', 'Do drivers have somewhere to wait, away from the loading?', GOOD]]],
  ['Mobile plant', [
    ['licences', 'Do operators hold the licence or training each machine needs?', NSW],
    ['plantareas', 'Are areas where mobile plant works marked, with other people kept out?', VIC]]],
  ['Cranes, lifting and repair bays', [
    ['lifting', 'Are people kept out from under cranes, hoists and raised loads?', GOOD],
    ['overheads', 'Are overhead lines, pipes and low doorways marked for cranes and tall machines?', GOOD],
    ['bayclear', 'Are vehicles kept from moving while people work on, under or beside them?', GOOD]]],
  ['Docks, racking and picking', [
    ['docks', 'Are trucks held in place at docks until loading is finished, and open dock edges guarded?', GOOD],
    ['aisles', 'Are people on foot kept out of aisles where forklifts are working?', GOOD],
    ['racks', 'Are racks signed with their load limit, protected from knocks and checked for damage?', GOOD],
    ['charging', 'Is there a marked place for charging or changing batteries?', GOOD]]],
  ['Parking', [
    ['parking', 'Is car parking kept apart from heavy vehicles and mobile plant?', NSW]]],
  ['Signs, light and surface', [
    ['speed', 'Is there a speed limit, shown with signs?', NSW],
    ['light', 'Is there enough light wherever vehicles and people move, including at night?', VIC],
    ['assembly', 'Is there an emergency assembly area?', NSW],
    ['spills', 'Is there a plan and a kit for spills?', NSW]]],
  ['People and review', [
    ['consulted', 'Have workers been asked about this plan?', NSW],
    ['induction', 'Is everyone, visitors included, inducted in this plan?', VIC],
    ['roles', 'Is someone named as responsible for the plan?', GOOD],
    ['review', 'Is a date set to review the plan? Review it sooner after a change, incident or near miss.', NSW]]]
];
const CHECK_ITEMS = CHECKLIST.flatMap(([, list]) => list.map(([key, text, source]) => ({ key, text, source })));
const ANSWERS = { yes: 'Yes', no: 'No', na: 'Does not apply' };
const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;
// What the drawing and the written plan can say about each question: key -> [answer, words].
// An answer is given only where they settle the whole question, or prove a gap. Where they show part of it,
// the answer is null and the words are a hint for the person who has to look
function checkAuto(t = trafficNow()) {
  const out = {};
  const yes = (k, words) => (out[k] = ['yes', words]), no = (k, words) => (out[k] = ['no', words]);
  const hint = (k, words) => (out[k] = out[k] || [null, words]);
  const points = (...types) => t.signs.filter(s => types.includes(s.type)).length;
  const areas = (...kinds) => t.areas.filter(a => kinds.includes(a.kind));
  const filled = field => !!(t.info[field] || '').trim();
  const written = (key, field) => { if (filled(field)) yes(key, `‘${INFO_FIELDS[field][0]}’ is filled in`); };
  const said = (key, field, check) => { if (filled(field)) hint(key, `‘${INFO_FIELDS[field][0]}’ is filled in. ${check}`); };
  const marked = (key, n, one, more) => { if (n) yes(key, `${many(n, one, more)} on the drawing`); };
  const onDrawing = (key, n, check, one, more) => { if (n) hint(key, `On the drawing: ${many(n, one, more)}. ${check}`); };

  const ins = points('gatein', 'gateboth'), outs = points('gateout', 'gateboth'), gates = points('gatein', 'gateout', 'gateboth');
  if (ins && outs) marked('gates', gates, 'vehicle entry or exit', 'vehicle entries and exits');
  else onDrawing('gates', gates, ins ? 'No way out is marked.' : 'No way in is marked.', 'vehicle entry or exit', 'vehicle entries or exits');
  onDrawing('entry', points('gatepeople'), 'Check it does not cross the vehicle way in.', 'people’s entry', 'people’s entries');
  onDrawing('signin', points('signin'), 'Check visitors and drivers are told to go there.', 'sign-in point');
  said('signin', 'signin', 'Check visitors and drivers are told.');
  if (hasWalkCells()) hint('walkways', 'On the drawing: some green walkway is painted. Check it goes everywhere people walk.');
  onDrawing('barriers', t.barriers.length, 'Check everywhere people are close to vehicles.', 'barrier');
  if (t.routes.length && hasWalkCells()) {
    const frames = t.crossings.map(crossingFrame), bare = t.routes.reduce((n, r) => n + bareWalkways(r, frames).length, 0);
    if (bare) no('crossings', `${many(bare, 'place')} where a route meets a walkway with no crossing`);
    else onDrawing('crossings', t.crossings.length, 'Check every place people cross, drawn or not.', 'crossing');
  }
  written('hivis', 'ppe');
  written('distance', 'distance');
  const backing = t.routes.filter(r => r.reverse).length;
  onDrawing('reversing', areas('turning').length, 'Check where vehicles still reverse.', 'turning area');
  if (t.routes.length && !backing && t.routes.every(r => !r.twoWay)) hint('reversing', 'On the drawing: every route is one-way. Check where vehicles still reverse.');
  const helped = areas('reversing').length + points('spotter');
  if (backing && !helped) no('reversearea', 'a route is marked as reversing, with no reversing area or spotter');
  else onDrawing('reversearea', helped, 'Check every place a vehicle reverses.', 'reversing area or spotter', 'reversing areas and spotters');
  onDrawing('sight', points('mirror', 'horn'), 'Check every blind corner and doorway.', 'mirror or horn sign', 'mirrors and horn signs');
  marked('bays', areas('loading', 'dock').length, 'loading area');
  marked('charging', areas('charging').length, 'battery charging area');
  said('docks', 'warerules', 'Check it covers holding trucks and guarding edges.');
  said('aisles', 'warerules', 'Check it covers people in aisles.');
  said('racks', 'warerules', 'Check the racks themselves.');
  if (areas('driver').length) marked('driverzone', areas('driver').length, 'driver safety zone');
  else if (areas('loading', 'dock').length) no('driverzone', 'loading is marked with no driver safety zone');
  if (areas('driver').length && areas('loading', 'dock').length) {
    const views = sightLines(t), blind = views.filter(s => !s.ok).length;
    if (blind) no('seeload', `the view of ${many(blind, 'loading area')} is blocked`);
    else hint('seeload', 'On the drawing nothing blocks the view. Check on site, with a truck there.');
  }
  onDrawing('waiting', areas('queue').length, 'Check it is away from the loading.', 'truck waiting area');
  onDrawing('plantareas', areas('plantwork', 'plantonly').length, 'Check every place plant works, and that others are kept out.', 'mobile plant area');
  onDrawing('lifting', areas('crane', 'lift').length, 'Check people are kept out while loads are raised.', 'crane or lifting area');
  onDrawing('overheads', areas('overhead').length, 'Check inside and outside for others.', 'overhead hazard');
  said('bayclear', 'bayrules', 'Check it is done.');
  const cars = areas('parkcar'), big = areas('parkheavy', 'parkplant');
  if (cars.some(c => big.some(b => areasTouch(c, b)))) no('parking', 'car parking touches heavy vehicle or plant parking');
  else onDrawing('parking', cars.length + big.length, 'Check where people really park.', 'parking area');
  onDrawing('speed', points('speed'), 'Check drivers see it on every way in.', 'speed limit sign');
  marked('assembly', areas('muster').length, 'emergency assembly area');
  onDrawing('spills', points('spill'), 'Check the plan for spills too.', 'spill kit');
  said('spills', 'emergency', 'Check it covers spills and there is a kit.');
  said('consulted', 'consulted', 'Check workers were asked.');
  said('induction', 'training', 'Check it has happened.');
  if (t.people.some(p => p.who.trim())) hint('roles', '‘Who does what’ names someone. Check who answers for the plan.');
  else said('roles', 'approved', 'Check who answers for the plan.');
  written('review', 'review');
  return out;
}
const FROM_PLAN = { yes: 'Shown on the plan', no: 'The plan shows a gap' };
// What the drawings of every floor say together. A gap on any floor is a gap; else one floor settling it settles it
function autoFor(t, floors) {
  const found = [['', checkAuto(t)], ...floors.map(f => [f.name, onStorey(f, () => checkAuto(trafficNow()))])];
  if (found.length === 1) return found[0][1];
  const twoWay = byFloor(t, floors, q => q.routes).some(([, l]) => l.some(r => r.twoWay || r.reverse)), out = {};
  for (const { key } of CHECK_ITEMS) {
    const all = found.filter(([, a]) => a[key] && !(twoWay && a[key][1].includes('every route is one-way'))).map(([where, a]) => [where, ...a[key]]);
    if (!all.length) continue;
    const value = ['no', 'yes'].find(v => all.some(q => q[1] === v)) || null, said = onceEach(all.filter(q => q[1] === value).map(([where, , words]) => [where, words]));
    out[key] = [value, value ? said.map(m => (m.where ? `in ${m.where}, ${m.v}` : m.v)).join('; ')
      : said.map(m => (m.where ? `In ${m.where}: ${m.v.replace(/^On the drawing: /, '')}` : m.v)).join(' ')];
  }
  return out;
}
// Each question with the answer that stands: the person's own if there is one, else one given inside a building, else
// what the drawings settle. `floors` are those whose drawings are counted; an answer given on any floor is kept
function checkAnswers(t = trafficNow(), floors = insideFloors(), typed = floors) {
  const auto = autoFor(t, floors);
  return CHECK_ITEMS.map(q => {
    const own = t.answers[q.key], [found, words] = auto[q.key] || [null, ''];
    const given = typed.map(f => [f.name, f.s.traffic && f.s.traffic.answers && f.s.traffic.answers[q.key]]).filter(([, v]) => v);
    const inside = given.some(([, v]) => v === 'no') ? 'no' : given.length ? given[0][1] : undefined, has = own || inside;
    const why = !words ? '' : !found ? words : !has ? `${FROM_PLAN[found]}: ${words}.` : has === found ? `On the plan: ${words}.` : `The plan suggests ${ANSWERS[found]}: ${words}.`;
    const also = Object.keys(ANSWERS).filter(v => v !== own).map(v => [v, given.filter(g => g[1] === v).map(g => g[0])]).filter(([, l]) => l.length)
      .map(([v, l]) => `Answered ${ANSWERS[v]} in ${andList(l)}.`);
    return { ...q, own, inside, found, value: has || found, why: [why, ...also].filter(Boolean).join(' ') };
  });
}
function checkCount(list) {
  const done = list.filter(q => q.value).length, bad = list.filter(q => q.value === 'no').length;
  return `${done} of ${list.length} answered` + (bad ? `, ${bad} to sort out` : '');
}
function wireChecklist() {
  $('#tpCheck').innerHTML = CHECKLIST.map(([group, list]) => `<details class="tpfold" data-check="${esc(group)}"><summary><span>${group}</span><span class="tpcount"></span></summary><div>` +
    list.map(([key, text, source]) => `<div class="tpq" data-q="${key}"><div class="tpqt" id="tpq_${key}">${text}</div><div class="tpsrc">${source}</div>
      <div class="tpans" role="group" aria-labelledby="tpq_${key}">${Object.entries(ANSWERS).map(([v, label]) => `<button type="button" class="btn sm" data-a="${v}" aria-pressed="false">${label}</button>`).join('')}</div>
      <div class="tpwhy small muted"></div></div>`).join('') + '</div></details>').join('');
  $('#tpCheck').addEventListener('click', e => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const key = b.closest('[data-q]').dataset.q;
    pushUndo();
    const t = trafficEdit();
    // pressing one's own answer again takes it back
    if (t.answers[key] === b.dataset.a) delete t.answers[key];
    else t.answers[key] = b.dataset.a;
    refreshAll();
  });
}
function renderChecklist(t, floors) {
  const all = checkAnswers(t, floors);
  $('#tpCheckCount').textContent = checkCount(all);
  for (const [group, list] of CHECKLIST) {
    const keys = list.map(q => q[0]);
    $(`#tpCheck [data-check="${group}"] .tpcount`).textContent = checkCount(all.filter(q => keys.includes(q.key))).replace(' answered', '');
  }
  for (const q of all) {
    const row = $(`#tpCheck [data-q="${q.key}"]`);
    row.querySelectorAll('[data-a]').forEach(b => {
      const on = q.value === b.dataset.a;
      b.classList.toggle('on', on && !!q.own);
      b.classList.toggle('seen', on && !q.own);
      b.setAttribute('aria-pressed', on);
    });
    row.classList.toggle('bad', q.value === 'no');
    row.querySelector('.tpwhy').textContent = q.why;
  }
}

/* ---------- printed pages ---------- */
const TRAFFIC_FOOT = 'A planning aid. Check it against your own risk assessment and site rules.';
function wrapText(G, text, width) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let row = '';
    for (const word of para.split(' ')) {
      const next = row ? row + ' ' + word : word;
      if (row && G.measureText(next).width > width) { out.push(row); row = word; } else row = next;
    }
    // a single word longer than the line is broken
    while (G.measureText(row).width > width && row.length > 1) {
      let n = row.length - 1;
      while (n > 1 && G.measureText(row.slice(0, n)).width > width) n--;
      out.push(row.slice(0, n)); row = row.slice(n);
    }
    out.push(row);
  }
  return out;
}
// A4 at 150 dots to the inch (A3 for a bigger drawing), with room for the printer's edges
const PAPER = { a4: [1240, 1754], a3: [1754, 2480] };
const PM = 60, PHEAD = 142, PFOOT = 66;
const pageFont = (size, bold) => `${bold ? '700 ' : ''}${size}px Segoe UI, Arial, sans-serif`;
function say(G, text, x, y, size = 21, bold, colour = '#111827', max) {
  G.font = pageFont(size, bold); G.fillStyle = colour; G.textAlign = 'left'; G.textBaseline = 'middle';
  if (max === undefined) G.fillText(text, x, y); else G.fillText(text, x, y, max);
}
function ruled(G, x, y, w) { G.strokeStyle = '#9ca3af'; G.lineWidth = 1.5; G.beginPath(); G.moveTo(x, y); G.lineTo(x + w, y); G.stroke(); }
// A run of pages of one kind. y is where the next thing goes; need() starts another page when it would not fit
function pageFlow(all, name, { land = false, a3 = false } = {}) {
  const [a, b] = PAPER[a3 ? 'a3' : 'a4'], W = land ? b : a, H = land ? a : b;
  const f = { W, H, width: W - 2 * PM, bottom: H - PFOOT };
  f.page = () => {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const G = c.getContext('2d');
    G.fillStyle = '#fff'; G.fillRect(0, 0, W, H);
    all.push({ canvas: c, name, land, a3, more: f.G !== undefined });
    f.G = G; f.y = PHEAD;
  };
  f.need = (h, again) => { if (f.y + h > f.bottom) { f.page(); if (again) again(); return true; } return false; };
  f.heading = (text, room = 80) => {
    f.need(56 + room);
    say(f.G, text, PM, f.y + 22, 28, true);
    f.G.fillStyle = '#f5b400'; f.G.fillRect(PM, f.y + 42, f.width, 4);
    f.y += 62;
  };
  f.label = (text, x = PM, y = f.y) => say(f.G, text.toUpperCase(), x, y + 12, 17, true, '#4b5563');
  // a label and what was written under it, or lines to write on
  f.field = (label, value, blanks = 1, x = PM, w = f.width) => {
    // lines to write on stay together under their label
    f.need((value || '').trim() ? 30 + 34 : 28 + blanks * 38);
    f.label(label, x); f.y += 28;
    if ((value || '').trim()) {
      f.G.font = pageFont(21);
      for (const line of wrapText(f.G, value.trim(), w)) {
        f.need(30, () => { f.label(label + ' (continued)', x); f.y += 28; });
        say(f.G, line, x, f.y + 14, 21, false, '#111827', w); f.y += 30;
      }
      f.y += 16;
    } else {
      for (let i = 0; i < blanks; i++) { f.need(40); ruled(f.G, x, f.y + 28, w); f.y += 38; }
      f.y += 8;
    }
  };
  // fields side by side, two to a row
  f.pair = (items) => {
    const w = (f.width - 40) / 2;
    for (let i = 0; i < items.length; i += 2) {
      const two = items.slice(i, i + 2);
      f.G.font = pageFont(21);
      const rows = two.map(([, v]) => ((v || '').trim() ? wrapText(f.G, v.trim(), w) : ['']));
      const h = 28 + Math.max(...rows.map(r => r.length)) * 30 + 14;
      f.need(h);
      two.forEach(([label, v], side) => {
        const x = PM + side * (w + 40);
        f.label(label, x);
        if (!(v || '').trim()) ruled(f.G, x, f.y + 58, w);
        else { f.G.font = pageFont(21); rows[side].forEach((line, k) => say(f.G, line, x, f.y + 42 + k * 30, 21, false, '#111827', w)); }
      });
      f.y += h;
    }
  };
  // columns as parts of the width; blank rows are left to write on
  f.table = (title, heads, parts, rows, blanks = 3) => {
    const total = parts.reduce((s, p) => s + p, 0), widths = parts.map(p => (p / total) * f.width);
    const xs = widths.map((_, i) => PM + widths.slice(0, i).reduce((s, w) => s + w, 0));
    const head = () => {
      f.G.fillStyle = '#eef0f3'; f.G.fillRect(PM, f.y, f.width, 36);
      heads.forEach((h, i) => say(f.G, h, xs[i] + 8, f.y + 19, 18, true, '#111827', widths[i] - 12));
      f.y += 36;
    };
    f.need(36 + 44 + (title ? 34 : 0));
    if (title) { f.label(title); f.y += 34; }
    head();
    const body = rows.length ? rows : Array.from({ length: blanks }, () => heads.map(() => ''));
    for (const row of body) {
      f.G.font = pageFont(19);
      const cells = row.map((v, i) => wrapText(f.G, String(v ?? ''), widths[i] - 16));
      const h = Math.max(rows.length ? 40 : 52, Math.max(...cells.map(c => c.length)) * 26 + 14);
      f.need(h, head);
      f.G.font = pageFont(19);
      cells.forEach((lines, i) => lines.forEach((line, k) => say(f.G, line, xs[i] + 8, f.y + 20 + k * 26, 19, false, '#111827', widths[i] - 16)));
      ruled(f.G, PM, f.y + h, f.width);
      f.y += h;
    }
    f.y += 26;
  };
  f.page();
  return f;
}
// the bar along the top and the foot of every page
function finishPages(all, title, cover = '') {
  const review = wholeInfo('review').split('\n')[0];
  all.forEach((p, i) => {
    const G = p.canvas.getContext('2d'), W = p.canvas.width, H = p.canvas.height;
    G.setTransform(1, 0, 0, 1, 0, 0); G.globalAlpha = 1; G.setLineDash([]);
    G.fillStyle = '#1f2937'; G.fillRect(PM, 34, W - 2 * PM, 82);
    G.fillStyle = '#f5b400'; G.fillRect(PM, 112, W - 2 * PM, 6);
    const due = 'Review by: ' + (review || '______________');
    G.font = pageFont(20, true);
    const dueW = Math.min(G.measureText(due).width, W / 3);
    say(G, title, PM + 20, 62, 32, true, '#fff', W - 2 * PM - 60 - dueW);
    say(G, `Traffic management plan · ${p.name}${p.more ? ' (continued)' : ''}${cover ? ' · ' + cover : ''}`, PM + 20, 96, 19, false, '#d1d5db', W - 2 * PM - 40);
    G.textAlign = 'right'; G.fillStyle = '#fff'; G.font = pageFont(20, true); G.textBaseline = 'middle';
    G.fillText(due, W - PM - 20, 62, dueW);
    say(G, TRAFFIC_FOOT, PM, H - 36, 17, false, '#4b5563', W - 2 * PM - 180);
    G.textAlign = 'right'; G.fillText(`Page ${i + 1} of ${all.length}`, W - PM, H - 36);
  });
}

/* ----- the drawing ----- */
// how an area of this kind looks, for the key: a small whole one, with its picture if it has one
const areaSwatch = (G, kind, x, y) => drawAreaPatch(G, x, y - 13, 40, 26, kind);
// the part of the drawing to show: the floor, and anything of the plan on or beyond it
function planBox(t) {
  const bb = trafficBox(t), { cols, rows } = state.grid;
  for (const a of t.areas.map(areaRound)) {
    bb.x0 = Math.max(0, Math.min(bb.x0, Math.floor(a.x))); bb.y0 = Math.max(0, Math.min(bb.y0, Math.floor(a.y)));
    bb.x1 = Math.min(cols - 1, Math.max(bb.x1, Math.ceil(a.x + a.w) - 1)); bb.y1 = Math.min(rows - 1, Math.max(bb.y1, Math.ceil(a.y + a.h) - 1));
  }
  return bb;
}
// The floor with the plan on it, drawn `zoom` times larger than on screen so that the lettering reads on paper.
// Areas go under the routes. `extra` draws on top, in the drawing's own squares
function drawPlan(G, t, bb, px, zoom, x, y, o, items, areas, extra) {
  const bw = bb.x1 - bb.x0 + 1, bh = bb.y1 - bb.y0 + 1;
  G.save();
  G.translate(x, y); G.scale(zoom, zoom);
  // the floor is cut off at its edge; the plan may run a little past it, so that no name at the edge is cut in half
  const within = (side, down) => { G.save(); G.beginPath(); G.rect(-side, -down, bw * px + 2 * side, bh * px + 2 * down); G.clip(); G.translate(-bb.x0 * px, -bb.y0 * px); };
  within(0, 0);
  const quiet = items.map(i => ({ ...i, t: { ...i.t, color: '#d9dce1' }, ro: { ...i.ro, room: [], danger: [], roomEdges: [], dangerEdges: [] } }));
  drawObjects(G, px, { items: quiet, grid: o.grid, plan: o.plan, zones: true, paths: false });   // bays with their names, so that a page can say which one
  drawOpenings(G, px, { items });
  G.restore();
  within(32, 20);
  const sg = g, sp = PX, whole = state.traffic, plate = textPlate, names = [];
  g = G; PX = px;
  // every name plate is moved inside the picture if it would hang over an edge, and remembered in drawing squares
  const ox = bb.x0 * px, oy = bb.y0 * px, floor = G.getTransform().inverse();   // taken before anything moves G
  textPlate = (H, text, tx, ty, font = 11, ...rest) => {
    const here = floor.multiply(H.getTransform()), at = here.transformPoint({ x: tx, y: ty });
    H.font = pageFont(font, true);
    const half = H.measureText(text).width / 2 + 4, high = font / 2 + 3;
    // a sign's name hangs under it; at the foot of the picture it goes above, not over the sign
    const flip = tx === 0 && ty > 0 && at.y + high > oy + bh * px, wanted = flip ? here.transformPoint({ x: tx, y: -ty }) : at;
    const cx = Math.max(ox + half + 1, Math.min(ox + bw * px - half - 1, wanted.x)), cy = Math.max(oy + high + 1, Math.min(oy + bh * px - high - 1, wanted.y));
    names.push({ x: cx - half, y: cy - high, w: half * 2, h: high * 2 });
    plate(H, text, tx + (cx - at.x) / here.a, ty + (cy - at.y) / here.d, font, ...rest);
  };
  try {
    if (whole) state.traffic = { ...whole, areas };   // the driver's sheet shows only some, under its own names
    drawTraffic(G, px, { taken: names });
    if (extra) extra(names);
  } finally { state.traffic = whole; g = sg; PX = sp; textPlate = plate; }
  G.restore();
  G.strokeStyle = '#9ca3af'; G.lineWidth = 1; G.strokeRect(0.5, 0.5, bw * px - 1, bh * px - 1);
  G.restore();
}
// Where the number of a thing to look at goes: on one of its own squares, nearest their middle, clear of names,
// signs and other numbers if any of them is
function markSpot(cells, px, taken) {
  const mx = cells.reduce((s, q) => s + q[0], 0) / cells.length, my = cells.reduce((s, q) => s + q[1], 0) / cells.length;
  const spots = [...cells].sort((a, b) => Math.hypot(a[0] - mx, a[1] - my) - Math.hypot(b[0] - mx, b[1] - my)).map(q => ({ x: (q[0] + 0.5) * px, y: (q[1] + 0.5) * px }));
  const free = s => !taken.some(r => s.x + 10 > r.x && s.x - 10 < r.x + r.w && s.y + 10 > r.y && s.y - 10 < r.y + r.h);
  // then just beside the squares
  const beside = spots.slice(0, 12).flatMap(s => [[22, 0], [-22, 0], [0, -22], [0, 22]].map(([dx, dy]) => ({ x: s.x + dx, y: s.y + dy })));
  return spots.find(free) || beside.find(free) || spots[0];
}
function keyEntries(t, issues) {
  const key = [];
  for (const v of Object.keys(VEHICLES)) if (t.routes.some(r => r.vehicle === v)) key.push([VEHICLES[v].name + ' route', 'route', v]);
  if (t.crossings.length) key.push(['Crossing', 'crossing']);
  if (t.barriers.length) key.push(['Barrier', 'barrier']);
  if (hasWalkCells()) key.push(['Green walkway (people)', 'walk']);
  key.push(['Wall / blocked', 'wall']);
  if (wallLines().some(l => l.fence)) key.push(['Fence', 'fence']);
  if (state.grid.cells.includes(3)) key.push(['Keep clear', 'clear']);
  if (groundSeen()) for (const k of Object.keys(GROUND_KINDS)) if (grounds().some(q => q.kind === k)) key.push([GROUND_KINDS[k].name, 'ground', k]);
  for (const k of Object.keys(AREA_KINDS)) if (t.areas.some(a => a.kind === k)) key.push([AREA_KINDS[k].name, 'area', k]);
  for (const type of Object.keys(SIGN_TYPES)) {
    const s = t.signs.find(s => s.type === type), n = t.signs.filter(s => s.type === type).length;
    if (s) key.push([SIGN_TYPES[type] + (MARKER_TYPES.includes(type) && n > 1 ? ` (${n})` : ''), 'sign', s]);
  }
  if (issues.some(i => i.cells.length)) key.push(['Thing to look at', 'issue']);
  return key;
}
function keyMark(G, kind, arg, sx, y) {
  if (kind === 'route') {
    G.fillStyle = VEHICLES[arg].colour; G.globalAlpha = 0.26; G.fillRect(sx, y - 11, 40, 22); G.globalAlpha = 1;
    G.strokeStyle = VEHICLES[arg].colour; G.lineWidth = 2; G.strokeRect(sx + 1, y - 10, 38, 20);
    G.setLineDash([6, 4]); G.beginPath(); G.moveTo(sx, y); G.lineTo(sx + 40, y); G.stroke(); G.setLineDash([]);
  } else if (kind === 'crossing') {
    G.fillStyle = '#1f2937'; for (let k = 0; k < 4; k++) G.fillRect(sx + 8, y - 11 + k * 6, 24, 3);
    G.strokeStyle = '#111827'; G.lineWidth = 1; G.strokeRect(sx + 8, y - 12, 24, 24);
  } else if (kind === 'barrier') {
    G.lineWidth = 8; G.strokeStyle = '#facc15'; G.beginPath(); G.moveTo(sx, y); G.lineTo(sx + 40, y); G.stroke();
    G.setLineDash([6, 6]); G.strokeStyle = '#111827'; G.stroke(); G.setLineDash([]);
  } else if (kind === 'sign') {
    G.save(); G.translate(sx + 20, y); drawSignFace(G, arg, 26); G.restore();
  } else if (kind === 'issue') {
    G.save(); G.translate(sx + 20, y); G.scale(1.4, 1.4); issueMark(G, 0, 0, 1); G.restore();
  } else if (kind === 'area') areaSwatch(G, arg, sx, y);
  else if (kind === 'fence') fenceMark(G, sx + 4, y, 32);
  else if (kind === 'ground') groundMark(G, arg, sx, y - 11, 40, 22);
  else {
    G.fillStyle = kind === 'walk' ? '#bbf7d0' : kind === 'wall' ? '#4b5563' : patternFor(G, 'clear');
    G.fillRect(sx + 9, y - 11, 22, 22);
    G.strokeStyle = kind === 'walk' ? '#16a34a' : '#9ca3af'; G.lineWidth = 1.5; G.strokeRect(sx + 9.5, y - 10.5, 21, 21);
  }
}
const speedWords = t => {
  const speeds = new Map();
  for (const s of t.signs) if (s.type === 'speed') speeds.set(signWords(s), (speeds.get(signWords(s)) || 0) + 1);
  return speeds.size ? [...speeds].map(([v, n]) => `${v} (${n} sign${n > 1 ? 's' : ''})`) : [];
};
// What there is to say about one floor: its things to look at, what the site accepted and what was not checked
function floorFacts(f) {
  const facts = () => {
    const ev = evalFor(null);
    return { issues: trafficIssues(ev), accepted: acceptedIssues(ev), not: notChecked(), draft: ev.isDraft && usableJobs().length > 0, routes: trafficNow().routes.length };
  };
  return { floor: f, ...(f ? onStorey(f, facts) : facts()) };
}
// The things to look at on every floor, numbered through: what stops the plan working, then safety. One that lies on two
// floors, or concerns the whole site, is said once. With more than one floor, each line says which it is on
function siteList(facts) {
  const many = facts.length > 1, seen = new Set(), wide = [];
  const prefix = (f, i) => (!many || SITE_WIDE.includes(i.key) ? '' : f.floor ? f.floor.name + ': ' : i.wide ? '' : 'Out on the site: ');
  const once = i => { if (!isWide(i)) return true; if (seen.has(i.key)) return false; seen.add(i.key); return true; };
  for (const f of facts) for (const i of f.issues) if (once(i)) wide.push({ f, i, safety: isSafety(i), text: prefix(f, i) + i.text });
  const list = [...wide.filter(q => !q.safety), ...wide.filter(q => q.safety)].map((q, n) => ({ ...q, n: n + 1 }));
  seen.clear();
  const accepted = [];
  for (const f of facts) for (const i of f.accepted) if (once(i)) accepted.push(`${prefix(f, i)}${i.text} Reason: ${i.by.why} (${i.by.who}, ${i.by.when})`);
  return { list, accepted };
}
/* From the site, the lists on the screen count what is inside the buildings too, as the print does: what the traffic plan has to
   look at (list), and what does not fit in the layout (fits). Going through every floor takes a moment on a big site, so it is
   done once for both when things have settled, and the last answer stands until then. */
let insideLook = { root: null, list: [], fits: [] }, insideTimer = 0;
const lookInside = () => (site.at || insideLook.root !== siteState() ? [] : insideLook.list);
const fitsInside = () => (site.at || insideLook.root !== siteState() ? [] : insideLook.fits);
function lookInsideSoon() { clearTimeout(insideTimer); insideTimer = setTimeout(lookInsideNow, 120); }
function lookInsideNow() {
  if (!state || site.at || ui.preview) return;
  const was = JSON.stringify([lookInside(), fitsInside()]), floors = insideFloors(), told = new Set();
  // a zone through a doorway is said on both floors, but it is one thing to fix
  const first = (i, here) => { const k = acrossKey(i, here), is = !k || !told.has(k); if (k) told.add(k); return is; };
  if (floors.length) (ui.lastEval?.issues || checkLayout()).forEach(i => first(i, ''));
  const facts = floors.map(f => onStorey(f, () => {
    const drawn = hasInside(f), ev = drawn || state.instances.some(i => i.placed) ? evalFor(null) : null;
    return { floor: f, drawn, issues: drawn ? trafficIssues(ev) : [], accepted: [],
      fits: ev ? layoutFaults(ev).filter(i => !onlyNote(i) && first(i, placeName(areaOnSite(f.at.area)))).map(i => ({ at: f.at, name: f.name, text: i.text, ids: i.ids, cells: i.cells || [] })) : [] };
  }));
  const drawn = facts.filter(f => f.drawn);
  insideLook = { root: siteState(), fits: facts.flatMap(f => f.fits),
    list: !drawn.length ? [] : siteList([{ floor: null, issues: trafficIssues(), accepted: [] }, ...drawn]).list.filter(q => q.f.floor && !q.safety)
      .map(q => ({ at: q.f.floor.at, name: q.f.floor.name, key: q.i.key, text: q.i.text })) };
  if (JSON.stringify([insideLook.list, insideLook.fits]) === was) return;
  renderTraffic();
  checkButtonAgain();
}
// the same words for one problem between two floors, whichever of them it was found from (see reachIssues). '' for any other
function acrossKey(i, here) {
  const [, kind, other] = /^reach-(in|out|on|room|need|walk|floor):(.*)$/s.exec(i.code) || [], id = i.ids[0];
  return { in: `zone ${other} ${id}`, out: `zone ${id} ${other}`, on: 'on ' + [id, other].sort().join(' '), room: `room ${other} ${id}`, need: `room ${id} ${other}`,
    walk: `walk ${other} ${here}`, floor: `walk ${id} ${other}` }[kind] || '';
}
const insideNames = list => [...new Set(list.map(q => q.name))];
// "1 inside Workshop and 2 inside Store shed"
const insideWords = list => andList(insideNames(list).map(n => `${list.filter(q => q.name === n).length} inside ${n}`));
function insideHtml() {
  const list = lookInside();
  return insideNames(list).map(n => `<h3 class="inhead">Inside ${esc(n)}</h3>` + list.map((q, k) => (q.name !== n ? '' :
    `<div class="tpissue"><button type="button" class="where" data-in="${k}" data-key="in:${esc(q.at.storey + q.key)}">${esc(q.text)}</button><button type="button" class="btn sm" data-in="${k}">Go in and look</button></div>`)).join('')).join('');
}
// the same for the layout's check list
function insideFits(el) {
  const list = fitsInside();
  el.insertAdjacentHTML('beforeend', insideNames(list).map(n => `<h3 class="inhead">Inside ${esc(n)}</h3>` + list.map((q, k) => (q.name !== n ? '' :
    `<div class="d-issue"><div><button type="button" class="d-where" data-in="${k}">${esc(q.text)}</button></div><div class="row"><button type="button" class="btn sm" data-in="${k}">Go in and look</button></div></div>`)).join('')).join(''));
  el.querySelectorAll('[data-in]').forEach(b => (b.onclick = () => { closeMenus(); goLookInside(list[b.dataset.in]); }));
}
function goLookInside(q) {
  const a = q && areaOnSite(q.at.area), f = a && storeyAt(q.at);
  if (f) zoomWhile(a, f, () => {
    const went = goFloor(q.at);
    if (went && q.key) lookAt(q.key);
    else if (went) { const id = q.ids.find(i => instById(i)?.placed); if (id) focusItem(id); pointAt(q.cells); }
    return went;
  });
}
// One floor's drawing with its key, speed limits and tables, on a page of its own. `numbers` are its things to look at.
// Called with that floor open
function drawingSheet(all, o, { name, heading, numbers, routeName }) {
  const t = trafficNow(), cs = state.grid.cellSize, bb = o.marks ? boxWithMarks(planBox(t)) : planBox(t);
  const f = pageFlow(all, name, { land: true, a3: !!o.a3 }), G = f.G;
  if (heading) f.heading(heading);
  const key = keyEntries(t, numbers), limits = speedWords(t);
  const KEY = 380, GAP = 30, availH = f.bottom - f.y - 56;
  // the key is one column, or two when it is long
  const under = 56 + Math.max(1, limits.length) * 30, step = 36;
  const two = key.length * step + 40 + under > availH + 40, keyW = two ? KEY * 1.55 : KEY;
  const availW = f.width - keyW - GAP, bw = bb.x1 - bb.x0 + 1, bh = bb.y1 - bb.y0 + 1, big = o.a3 ? 2 : 1.7, fits = Math.min(40, availW / big / bw, availH / big / bh);
  // a square is never under 2 points. On a very large site everything is drawn smaller instead, so that it stays on the page
  const px = Math.max(2, fits), zoom = big * fits / px, pw = bw * px * zoom, ph = bh * px * zoom;
  const x0 = PM + Math.max(0, Math.round((availW - pw) / 2)), top = f.y + 4;
  const items = itemsFor(currentMap(), false);
  drawPlan(G, t, bb, px, zoom, x0, top, o, items, t.areas, names => {
    const z = signSize(px), taken = [...names, ...t.signs.map(s => ({ x: s.x * px - z / 2, y: s.y * px - z / 2, w: z, h: z }))];
    // areas marked on another floor that reach onto this one
    if (o.inside !== false) drawAreasAcross(false);
    numbers.forEach(i => {
      if (!i.cells.length) return;
      const at = markSpot(i.cells, px, taken);
      issueMark(G, at.x, at.y, i.n);
      taken.push({ x: at.x - 9, y: at.y - 9, w: 18, h: 18 });
    });
    if (o.marks) drawMarksOnSheet(G, px, bb, 1.2 / zoom);
  });
  G.save(); G.translate(x0, top + ph + 34); G.scale(1.6, 1.6); scaleBar(G, 0, 0, px, pw / 1.6); G.restore();
  say(G, `1 grid square = ${cs} m`, x0 + Math.min(pw, availW) - 240, top + ph + 34, 18, false, '#4b5563', 240);

  const sx = f.W - PM - keyW, perCol = two ? Math.ceil(key.length / 2) : key.length, colW = two ? keyW / 2 : keyW, ky = top - 4;
  f.label('Key', sx, ky);
  key.forEach(([label, kind, arg], i) => {
    const x = sx + Math.floor(i / perCol) * colW, y = ky + 46 + (i % perCol) * step;
    keyMark(G, kind, arg, x, y);
    say(G, label, x + 52, y, 19, false, '#111827', colW - 58);
  });
  let y = ky + 46 + perCol * step + 8;
  f.label('Speed limits', sx, y); y += 42;
  for (const line of limits.length ? limits : ['None shown on the plan']) { say(G, line, sx, y, 20, false, '#111827', keyW); y += 30; }

  f.y = Math.max(top + ph + 68, y + 10);
  const notes = o.marks ? markNotes(bb) : [];
  if (notes.length) {
    const block = notesBlock(notes, f.width, G, 20);
    f.need(90); f.label('Notes on the drawing'); f.y += 38;
    for (const q of block.rows) { f.need(block.high(q)); block.line(f.G, q, PM, f.y); f.y += block.high(q); }
    f.y += 12;
  }
  if (t.routes.length) f.table('Vehicle routes', ['Name', 'Vehicle', 'Width (example)', 'Direction'], [4, 3, 2, 2],
    t.routes.map(r => [routeName(r), VEHICLES[r.vehicle].name, `${fmtSize(r.width)} m`, (r.twoWay ? 'Two-way' : 'One-way') + (r.reverse ? ', reversing' : '')]));
  if (t.areas.length) f.table('Areas', ['Kind', 'Name', 'What', 'How', 'Who may enter', 'Hours', 'Note'], [4, 3, 3, 3, 3, 2, 4],
    t.areas.map(a => [AREA_KINDS[a.kind].name, a.name || '', a.what || '', LOAD_WAYS[a.how] || '', a.who || '', a.hours || '', [a.clear && `Clear height: ${a.clear}`, a.note].filter(Boolean).join('. ')]));
  return f;
}
// a route that carries on through a door is one route: each drawing of it says where the rest is
function routeNamer(floors) {
  return r => {
    if (r.from) return `${r.name} (comes in from outside)`;
    const into = floors.filter(f => fullTraffic(f.s.traffic).routes.some(q => q.from === r.id)).map(f => f.name);
    return into.length ? `${r.name} (carries on inside ${andList(into)})` : r.name;
  };
}
function drawingPages(all, o) {
  const floors = o.inside === false ? [] : insideDrawn(), t = trafficNow(), routeName = routeNamer(floors);
  const facts = [null, ...floors].map(floorFacts), { list, accepted } = siteList(facts);
  const here = f => list.filter(q => q.f.floor === f).map(q => ({ ...q.i, n: q.n }));
  const f = drawingSheet(all, o, { name: 'Drawing and key', numbers: here(null), routeName });

  const notes = list.filter(q => !q.safety), safety = list.filter(q => q.safety);
  const none = facts.some(q => q.routes) ? 'Nothing found that stops the plan working. Check it on site as well.' : 'No vehicle routes are drawn.';
  const extra = facts.filter(q => q.draft).map(q => ({ n: 0, text: (q.floor ? q.floor.name + ': w' : 'W') + 'alking paths were not checked against the routes, because the layout has things to fix.' }));
  f.need(90);
  f.label('Things to look at'); f.y += 38;
  const item = note => {
    f.G.font = pageFont(20);
    const lines = wrapText(f.G, note.text, f.width - 44);
    f.need(lines.length * 28 + 8);
    if (note.n) { f.G.save(); f.G.translate(PM + 14, f.y + 14); f.G.scale(1.35, 1.35); issueMark(f.G, 0, 0, note.n); f.G.restore(); }
    for (const line of lines) { say(f.G, line, PM + (note.n ? 40 : 0), f.y + 14, 20); f.y += 28; }
    f.y += 8;
  };
  [...(notes.length ? notes : [{ n: 0, text: none }]), ...extra].forEach(item);
  const more = (title, lines) => {
    if (!lines.length) return;
    f.need(90); f.y += 12; f.label(title); f.y += 38;
    for (const text of lines) { f.G.font = pageFont(20); const w = wrapText(f.G, text, f.width); f.need(w.length * 28 + 8); for (const line of w) { say(f.G, line, PM, f.y + 14, 20); f.y += 28; } f.y += 8; }
  };
  if (safety.length) { f.need(90); f.y += 12; f.label('Safety'); f.y += 38; safety.forEach(item); }
  more('Accepted by the site', accepted);
  more('Not checked by the planner', [...new Set(facts.flatMap(q => q.not))]);
  // then each building, with the same numbers on it
  for (const floor of floors) onStorey(floor, () => {
    const numbers = here(floor);
    const page = drawingSheet(all, o, { name: `Inside ${floor.name}`, heading: `Inside ${floor.name}`, numbers, routeName });
    if (numbers.some(q => q.cells.length)) {
      page.need(40);
      say(page.G, 'The numbers on this drawing are in the list of things to look at, after the site’s drawing.', PM, page.y + 14, 19, false, '#4b5563', page.width);
    }
  });
}
// one line for each floor: what of the traffic plan is marked there
function markedRows(floors) {
  const inside = new Set((state.places || []).map(p => p.area)), name = routeNamer(floors);
  const row = (where, carried) => {
    const t = trafficNow(), points = new Map();
    for (const s of t.signs) { const w = thingName('sign', s); points.set(w, (points.get(w) || 0) + 1); }
    const count = (n, one) => (n ? many(n, one) : '');
    return [where, t.routes.filter(r => !carried || !r.from).map(r => `${name(r)}: ${VEHICLES[r.vehicle].name.toLowerCase()}`).join('\n'),
      t.areas.filter(a => carried || !inside.has(a.id)).map(a => thingName('area', a) + (a.name ? ` (${AREA_KINDS[a.kind].name.toLowerCase()})` : '')).join(', '),
      [...[...points].map(([w, n]) => (n > 1 ? `${w} (${n})` : w)), count(t.crossings.length, 'crossing'), count(t.barriers.length, 'barrier'), hasWalkCells() ? 'Green walkway' : ''].filter(Boolean).join(', ')];
  };
  const rows = [row('Out on the site', false), ...floors.map(f => onStorey(f, () => row(f.name, true)))];
  return rows.map(r => (r.slice(1).some(Boolean) ? r : [r[0], '', 'Nothing of the traffic plan is marked', '']));
}

/* ----- the written plan ----- */
function writtenPages(all, o) {
  const t = trafficNow(), f = pageFlow(all, 'Written plan'), typed = insideFloors(), drawn = o.inside === false ? [] : insideDrawn();
  const value = k => wholeInfo(k, t, typed);
  const field = (k, blanks, label = INFO_FIELDS[k][0]) => f.field(label, value(k), blanks);
  const limit = wholeLimit(t, typed, drawn);
  f.heading('About the site');
  f.pair(['business', 'site', 'address', 'open', 'by', 'date', 'review', 'approved'].map(k => [INFO_FIELDS[k][0], value(k)]));
  if (drawn.length) {
    f.heading('What is marked where', 160);
    f.table('', ['Where', 'Vehicle routes', 'Areas', 'Signs, points and walkways'], [2, 4, 4, 4], markedRows(drawn));
  }
  f.heading('What comes here', 120);
  f.table('', ['Vehicle', 'How many a day', 'When', 'Note'], [4, 2, 3, 4], wholeFleet(t, typed).map(({ row: v, where }) => [VEHICLES[v.vehicle].name + (where ? ` (in ${where})` : ''), v.count || '', v.when || '', v.note || '']), 3);
  f.heading('Arriving', 160);
  field('signin', 3);
  f.pair([[INFO_FIELDS.ppe[0], value('ppe')], [INFO_FIELDS.limit[0], limit], [INFO_FIELDS.radio[0], value('radio')], [INFO_FIELDS.busy[0], value('busy')]]);
  field('restrict', 1);
  f.heading('Drivers and loading', 160);
  field('drivers', 4); field('loadrules', 4);
  f.heading('Mobile plant and people on foot', 160);
  field('plantrules', 4); field('distance', 1); field('walkrules', 3);
  f.heading('Cranes, lifting and repair bays', 160);
  field('cranerules', 4); field('bayrules', 3);
  f.heading('Docks, racking and picking', 160);
  field('warerules', 4);
  f.heading('Who does what', 120);
  f.table('', ['Person or role', 'Looks after'], [2, 5], wholePeople(t, typed).map(({ row: p, where }) => [where ? `${p.who} (in ${where})`.trim() : p.who, p.duty]), 3);
  f.heading('Emergencies and training', 160);
  field('emergency', 2); field('consulted', 1); field('training', 1);
  f.heading('Notes', 120);
  f.field('Notes', value('notes'), 3);
  f.heading('Sign-off', 190);
  for (const [label, name] of [['Prepared by', value('by')], ['Approved by', value('approved')]]) {
    const w = f.width;
    f.label(label, PM); f.label('Signature', PM + w * 0.45); f.label('Date', PM + w * 0.77);
    if (name) say(f.G, name, PM, f.y + 56, 22, false, '#111827', w * 0.42);
    ruled(f.G, PM, f.y + 76, w * 0.42); ruled(f.G, PM + w * 0.45, f.y + 76, w * 0.29); ruled(f.G, PM + w * 0.77, f.y + 76, w * 0.23);
    f.y += 96;
  }
}

/* ----- the checklist ----- */
function checklistPages(all, o) {
  const f = pageFlow(all, 'Checklist'), list = checkAnswers(trafficNow(), o.inside === false ? [] : insideFloors(), insideFloors()), BOX = [f.width - 240, f.width - 160, f.width - 70], textW = f.width - 280;
  const heads = () => {
    ['Yes', 'No', 'Does not apply'].forEach((h, i) => { f.G.font = pageFont(16, true); f.G.textAlign = 'center'; f.G.textBaseline = 'middle'; f.G.fillStyle = '#4b5563'; f.G.fillText(h, PM + BOX[i] + 12, f.y + 10, i === 2 ? 130 : 70); });
    f.y += 30;
  };
  say(f.G, checkCount(list), PM, f.y + 10, 21, true); f.y += 34;
  say(f.G, 'A solid box was ticked by a person. A dashed box with a grey tick is only what the plan shows: check it.', PM, f.y + 8, 17, false, '#4b5563', f.width); f.y += 30;
  heads();
  for (const [group, items] of CHECKLIST) {
    if (f.need(130)) heads();
    say(f.G, group, PM, f.y + 20, 24, true);
    f.G.fillStyle = '#f5b400'; f.G.fillRect(PM, f.y + 38, f.width, 3);
    f.y += 50;
    for (const [key] of items) {
      const q = list.find(x => x.key === key);
      f.G.font = pageFont(20);
      const lines = wrapText(f.G, q.text, textW);
      f.G.font = pageFont(16);
      const why = wrapText(f.G, q.source + (q.why ? ' · ' + q.why : ''), textW);
      const h = lines.length * 26 + why.length * 21 + 14 + (q.value === 'no' ? 40 : 0);
      f.need(h, heads);
      let y = f.y + 14;
      for (const line of lines) { say(f.G, line, PM, y, 20); y += 26; }
      for (const line of why) { say(f.G, line, PM, y - 2, 16, false, '#4b5563'); y += 21; }
      ['yes', 'no', 'na'].forEach((v, i) => {
        const x = PM + BOX[i], top = f.y + 3;
        const shown = q.value === v && !q.own && !q.inside;
        f.G.strokeStyle = '#111827'; f.G.lineWidth = 1.5; f.G.setLineDash(shown ? [5, 3] : []); f.G.strokeRect(x, top, 24, 24); f.G.setLineDash([]);
        if (shown) f.G.strokeStyle = '#6b7280';
        if (q.value === v) { f.G.lineWidth = 3.5; f.G.beginPath(); f.G.moveTo(x + 4, top + 13); f.G.lineTo(x + 10, top + 19); f.G.lineTo(x + 21, top + 4); f.G.stroke(); }
      });
      if (q.value === 'no') { say(f.G, 'What will be done:', PM, y + 14, 18, true); ruled(f.G, PM + 190, y + 24, f.width - 190); }
      ruled(f.G, PM, f.y + h - 3, f.width);
      f.y += h + 4;
    }
  }
}

/* ----- the driver's sheet: one page, no names of staff ----- */
// what a driver needs to find, and the words put on it
const DRIVER_AREAS = { building: 'Building', solid: 'Obstacle', loading: 'Load here', dock: 'Loading dock', queue: 'Wait here', driver: 'Drivers stand here', nogo: 'No go', lift: 'Lifting: keep out', peopleonly: 'People only', muster: 'Assembly point', parkheavy: 'Truck parking' };
const DRIVER_POINTS = { gatein: 'Way in', gateout: 'Way out', gateboth: 'Way in and out', signin: 'Sign in' };
function driverPages(all, o) {
  const t = trafficNow(), f = pageFlow(all, 'Driver’s sheet'), G = f.G, typed = insideFloors(), drawn = o.inside === false ? [] : insideDrawn();
  const info = Object.fromEntries(Object.keys(INFO_FIELDS).map(k => [k, wholeInfo(k, t, typed)]));
  const has = (...types) => t.signs.some(s => types.includes(s.type));
  const of = kind => t.areas.filter(a => a.kind === kind);
  const marked = words => `Follow the drawing to “${words}”.`;
  // loading and waiting places inside a building are named too: the drawing on this page is of the site
  const within = kind => drawn.map(d => {
    const list = fullTraffic(d.s.traffic).areas.filter(a => a.kind === kind).map(a => (a.name || DRIVER_AREAS[kind]) + (a.hours ? ` (${a.hours})` : ''));
    return list.length ? `Inside ${d.name}: ${list.join('; ')}.` : '';
  }).filter(Boolean);
  const names = kind => [outside(kind), ...within(kind)].filter(Boolean).join(' ');
  const outside = kind => {
    const list = of(kind).filter(a => a.name || a.hours).map(a => (a.name || DRIVER_AREAS[kind]) + (a.hours ? ` (${a.hours})` : ''));
    return list.length ? list.join('; ') + '. See the drawing.' : of(kind).length ? marked(DRIVER_AREAS[kind]) : '';
  };
  const where = [
    ['Come in', has('gatein') ? marked('Way in') : has('gateboth') ? marked('Way in and out') : ''],
    ['Sign in', info.signin || (has('signin') ? marked('Sign in') : '')],
    ['Wait', names('queue')], ['Load or unload', [names('loading'), names('dock')].filter(Boolean).join(' ')], ['Stand while loading', names('driver')],
    ['Leave', has('gateout') ? marked('Way out') : has('gateboth') ? marked('Way in and out') : '']
  ];
  const facts = [['Speed limit', wholeLimit(t, typed, drawn).replace(/ \(\d+ signs?\)/g, '')], ['Radio or phone', info.radio || ''], ['Wear', info.ppe || '']];
  const place = [info.site || info.business || '', info.address || ''].filter(Boolean).join(' · ');
  const rules = (info.drivers || '').trim(), emergency = [(info.emergency || '').trim(), of('muster').length ? 'Assembly point: see the drawing.' : ''].filter(Boolean).join('\n');

  // the words are measured first, at the largest lettering that leaves the drawing room
  const half = (f.width - 40) / 2;
  let size, layout;
  for (size of [23, 21, 19, 17, 15]) {
    G.font = pageFont(size);
    const lh = Math.round(size * 1.35), wrap = (s, w) => (s.trim() ? wrapText(G, s.trim(), w) : null);
    const left = where.map(([label, v]) => ({ label, lines: wrap(v, half - 190) }));
    const right = facts.map(([label, v]) => ({ label, lines: wrap(v, half - 180) }));
    const hOf = list => list.reduce((s, x) => s + (x.lines ? x.lines.length : 1) * lh + 14, 0);
    const ruleLines = rules ? wrapText(G, rules, f.width - 20) : null, emerLines = emergency ? wrapText(G, emergency, f.width - 20) : null;
    // the drawing's margin, the two headings, both lists and both blocks with theirs
    const h = 24 + 44 + Math.max(hOf(left), hOf(right)) + 6 + (50 + (ruleLines ? ruleLines.length * lh : 4 * 40)) + (50 + (emerLines ? emerLines.length * lh : 40)) + 12;
    layout = { lh, left, right, ruleLines, emerLines, h };
    if (f.bottom - f.y - h - (place ? 44 : 0) >= 520) break;
  }
  if (place) { say(G, place, PM, f.y + 16, 26, true, '#111827', f.width); f.y += 44; }
  const drawH = Math.max(360, Math.min(760, f.bottom - f.y - layout.h));
  const bb = planBox(t), bw = bb.x1 - bb.x0 + 1, bh = bb.y1 - bb.y0 + 1, fits = Math.min(40, f.width / 1.7 / bw, (drawH - 10) / 1.7 / bh);
  const px = Math.max(2, fits), zoom = 1.7 * fits / px, pw = bw * px * zoom;
  const areas = t.areas.filter(a => DRIVER_AREAS[a.kind]).map(a => ({ ...a, name: DRIVER_AREAS[a.kind] }));
  const whole = state.traffic;
  // only what a driver looks for: the ways in and out, sign in and the speed limit
  if (whole) state.traffic = { ...whole, signs: (whole.signs || []).filter(s => DRIVER_POINTS[s.type] || ['speed', 'stop', 'giveway', 'noentry', 'oneway'].includes(s.type)) };
  try {
    drawPlan(G, fullTraffic(state.traffic), bb, px, zoom, PM + (f.width - pw) / 2, f.y, { grid: false, plan: o.plan }, [], areas, () => {
      for (const s of t.signs) if (DRIVER_POINTS[s.type]) textPlate(G, DRIVER_POINTS[s.type].toUpperCase(), s.x * px, s.y * px - signSize(px) / 2 - 10, 13);
    });
  } finally { state.traffic = whole; }
  f.y += bh * px * zoom + 24;

  const { lh, left, right } = layout;
  f.label('Where to go', PM); f.label('While you are here', PM + half + 40); f.y += 44;
  const column = (list, x, lab) => {
    let y = f.y;
    for (const item of list) {
      say(G, item.label, x, y + lh / 2, size, true, '#111827', lab - 8);
      if (!item.lines) { ruled(G, x + lab, y + lh - 2, half - lab); y += lh + 14; continue; }
      for (const line of item.lines) { say(G, line, x + lab, y + lh / 2, size, false, '#111827', half - lab); y += lh; }
      y += 14;
    }
    return y;
  };
  f.y = Math.max(column(left, PM, 190), column(right, PM + half + 40, 180)) + 6;
  // what does not fit on the page is said to be missing, never cut off unnoticed
  const block = (label, lines, blanks) => {
    if (f.y + 40 + lh > f.bottom) return;
    G.fillStyle = '#f5b400'; G.fillRect(PM, f.y, f.width, 3);
    f.y += 10; f.label(label); f.y += 32;
    if (!lines) { for (let i = 0; i < blanks && f.y + 40 <= f.bottom; i++) { ruled(G, PM, f.y + 28, f.width); f.y += 40; } return; }
    for (let i = 0; i < lines.length; i++) {
      if (f.y + 2 * lh > f.bottom && i < lines.length - 1) { say(G, 'There is more: ask for the full plan when you sign in.', PM, f.y + lh / 2, size, true); f.y += lh; return; }
      say(G, lines[i], PM, f.y + lh / 2, size, false, '#111827', f.width); f.y += lh;
    }
    f.y += 8;
  };
  block('Rules for drivers', layout.ruleLines, 4);
  block('In an emergency', layout.emerLines, 1);
}

/* ----- the pages asked for ----- */
const PLAN_PAGES = { draw: drawingPages, plan: writtenPages, check: checklistPages, driver: driverPages };
// The first page chosen, as a canvas; all of them are in its `pages`
function composeTraffic(o) {
  const all = [], want = o.pages || { draw: true, plan: true, check: true, driver: true };
  for (const [k, make] of Object.entries(PLAN_PAGES)) if (want[k]) make(all, o);
  finishPages(all, o.title, coverWords(o.inside === false ? insideDrawn() : []));
  const first = all.length ? all[0].canvas : Object.assign(document.createElement('canvas'), { width: 4, height: 3 });
  first.pages = all;
  return first;
}
// the Share window shows every page, one under another
function showPlanPages(canvas, pages) {
  const G = canvas.getContext('2d'), W = Math.max(4, ...pages.map(p => p.canvas.width / 2)), gap = 24;
  canvas.width = W;
  canvas.height = Math.max(3, pages.reduce((s, p) => s + p.canvas.height / 2 + gap, -gap));
  G.fillStyle = '#9ca3af'; G.fillRect(0, 0, canvas.width, canvas.height);
  let y = 0;
  for (const p of pages) { G.drawImage(p.canvas, (W - p.canvas.width / 2) / 2, y, p.canvas.width / 2, p.canvas.height / 2); y += p.canvas.height / 2 + gap; }
}
function downloadPlan(name) {
  const pages = composeExport(exportOpts()).pages;
  pages.forEach((p, i) => p.canvas.toBlob(b => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = `${name}_traffic_${i + 1}_${p.name.replace(/[^\w ]+/g, '').replace(/\s+/g, '_')}.png`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }, 'image/png'));
  toast(`Downloading ${many(pages.length, 'picture')}`);
}
// Each page keeps its own paper size and way up. Back to the ordinary single picture with clearPrintPages
function setPrintPages(pages) {
  clearPrintPages();
  const style = document.createElement('style');
  style.id = 'printPagesCss';
  const size = { a4: [210, 297], a3: [297, 420] };
  const kinds = new Map(pages.map(p => [`pg-${p.a3 ? 'a3' : 'a4'}-${p.land ? 'l' : 'p'}`, p]));
  style.textContent = '@media print{' + [...kinds].map(([k, p]) => {
    const [a, b] = size[p.a3 ? 'a3' : 'a4'], w = p.land ? b : a, h = p.land ? a : b;
    return `@page ${k}{size:${p.a3 ? 'A3' : 'A4'} ${p.land ? 'landscape' : 'portrait'};margin:0}#printArea img.${k}{page:${k};display:block;width:${w}mm;height:${h - 1}mm;max-width:100%;max-height:100%;object-fit:contain;margin:0 auto;break-inside:avoid}`;
  }).join('') + '#printArea img+img{break-before:page}#printImg.pg-off{display:none}}';
  document.head.appendChild(style);
  return pages.map((p, i) => {
    const img = i ? document.createElement('img') : $('#printImg');
    img.alt = `${p.name}, page ${i + 1}`;
    img.className = `pg-${p.a3 ? 'a3' : 'a4'}-${p.land ? 'l' : 'p'}`;
    if (i) { img.dataset.more = '1'; $('#printArea').appendChild(img); }
    return img;
  });
}
function clearPrintPages() {
  $('#printPagesCss')?.remove();
  $$('#printArea img[data-more]').forEach(i => i.remove());
  const img = $('#printImg');
  img.className = ''; img.alt = '';
}
function printPlan() {
  const pages = composeExport(exportOpts()).pages;
  if (!pages.length) return;
  const imgs = setPrintPages(pages);
  Promise.all(imgs.map((img, i) => new Promise(done => { img.onload = () => { img.onload = null; done(); }; img.src = pages[i].canvas.toDataURL('image/png'); })))
    .then(() => setTimeout(() => window.print(), 50));
}
