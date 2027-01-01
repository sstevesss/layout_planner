/* ===================== SAFETY =====================
   One idea at a time, always in the same place: under what there is to look at, behind the button at the bottom left (openCheck in
   21-drafts.js), which always says how many there are. It never covers the floor or stops the work. It is dealt with in a click: do it,
   leave it for later, or say it is not needed. What is left for later comes back on the last step. */
const safety = { later: new Set(), all: false, step: '' };
// which notes belong with which step of the traffic plan, so the one shown fits what is being done
const SAFETY_STEPS = { 2: ['beside', 'backwalk', 'reversing', 'bend', 'overhead', 'undercrane', 'walkcrane', 'hump'],
  3: ['nodriver', 'driverin', 'walkto', 'spark', 'keepclear', 'nomuster'], 4: ['speed', 'nopeopleentry'] };
// the layout's own notes. They wait until there is something on the floor
function layoutNotes() {
  const placed = state.instances.filter(i => i.placed), skip = state.settings.safeSkip || [];
  if (placed.length < 3) return [];
  const has = key => state.types.some(t => t.libraryKey === key), notes = [];
  const add = key => () => { openLibrary(); selectLib(key); $('#libGrid .on')?.scrollIntoView({ block: 'center' }); };
  if (!state.grid.cells.includes(3)) notes.push({ key: 'lay-clear', text: 'No floor is marked keep clear.', hint: 'Exits, switchboards and extinguishers need room in front.', fix: { label: 'Paint keep clear', run: () => { goStep(1); usePaint(3); } } });
  if (!has('ext')) notes.push({ key: 'lay-ext', text: 'No fire extinguisher is on the plan.', hint: 'Add yours, so nothing ends up in front of it.', fix: { label: 'Add one', run: add('ext') } });
  if (!has('firstaid')) notes.push({ key: 'lay-aid', text: 'No first aid kit is on the plan.', hint: 'Add it, so people can find it.', fix: { label: 'Add one', run: add('firstaid') } });
  return notes.filter(n => !skip.includes(n.key));
}
// every note for the view that is open, the most useful now first: what is picked, then this step's, then the rest
function safetyNotes() {
  if (!trafficView()) return layoutNotes();
  const kind = i => i.key.split(':')[0], sel = ui.traffic.sel, o = sel && selThing();
  const rank = i => (sel && i.key.endsWith(':' + sel.id)) || (o && sel.kind === 'area' && isLoading(o) && kind(i) === 'nodriver') ? 0 : (SAFETY_STEPS[ui.tstep] || []).includes(kind(i)) ? 1 : 2;
  return trafficIssues().filter(isSafety).map((i, n) => [rank(i), n, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(q => q[2]);
}
function noteHtml(i, layout) {
  const on = !layout && ui.traffic.look === i.key, k = esc(i.key), typing = !layout && ui.traffic.accepting === i.key;
  return `<div class="snote${on ? ' on' : ''}">${layout || !i.cells.length ? `<p>${esc(i.text)}</p>` : `<button type="button" class="where" data-look="${k}" data-key="s:${k}" aria-pressed="${on}" title="Show where">${esc(i.text)}</button>`}
    ${i.hint ? `<p class="small muted">${esc(i.hint)}</p>` : ''}${typing ? acceptHtml(i) : `<div class="sacts">${i.fix ? `<button type="button" class="btn sm on" data-do="${k}" data-key="do:${k}">${esc(i.fix.label)}</button>` : ''}` +
    `${safety.all ? '' : `<button type="button" class="btn sm" data-later="${k}" data-key="later">Later</button>`}` +
    `<button type="button" class="btn sm quiet" ${layout ? `data-skip="${k}"` : `data-accept="${k}"`} data-key="no:${k}">Not needed${layout ? '' : '…'}</button></div>`}</div>`;
}
// there is something on the floor to have ideas about, and no lesson is open
const safetyOn = () => !!state && !tut && !ui.preview && (trafficView() ? trafficDrawn() || trafficIssues().length > 0 : state.instances.filter(i => i.placed).length >= 3);
function renderSafety() {
  const box = $('#safeDock');
  if (!state || !box) return;
  if (safety.press) { safety.wait = true; return; }   // redrawn between press and release, a button would lose the click
  const traffic = trafficView(), show = safetyOn();
  box.classList.toggle('hidden', !show);
  if (!show) return;
  // the last step brings back what was left for later, once each time it is opened
  const step = (traffic ? 't' : 'l') + viewStep();
  if (step !== safety.step && viewStep() === 6) safety.later.clear();
  safety.step = step;
  const notes = safetyNotes(), now = notes.filter(i => !safety.later.has(i.key)), first = now[0];
  const held = box.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  const form = box.querySelector('form'), typed = form && form.dataset.keyForm === ui.traffic.accepting ? [form.elements.why.value, form.elements.who.value] : null;
  const not = traffic ? notChecked() : [], n = notes.length;
  const words = !n ? 'Nothing more to suggest from the drawing' : !first ? `${n} left for later` : n === 1 ? '' : `1 of ${n}`;
  const html = `<div class="shead">${icon('safety')}<h3>${first && !safety.all ? 'A safety idea' : 'Safety'}</h3><span class="small muted" role="status">${words}</span>
      <button type="button" class="btn sm quiet" data-all data-key="all" aria-expanded="${safety.all}">${safety.all ? 'Show less' : n > 1 || !first && n ? 'See all' : 'More'}</button></div>` +
    (safety.all ? `<div class="sall">${notes.map(i => noteHtml(i, !traffic)).join('')}` +
      (traffic ? `<h3>Add to the plan</h3><div class="tpadds">${SAFETY_ADDS.map(([tool, kind, name]) => `<button type="button" class="btn sm" data-add="${tool}" data-kind="${kind}" data-key="add:${tool}${kind}">${icon('plus')}${name}</button>`).join('')}</div>` : '') +
      (not.length ? `<h3>Not checked by the planner</h3><ul class="small">${not.map(q => `<li>${esc(q)}</li>`).join('')}</ul>` : '') +
      (!traffic && !n ? '<p class="small muted">Check on site as well: a drawing can’t show everything.</p>' : '') + '</div>'
      : first ? noteHtml(first, !traffic) : '');
  if (html === safety.html) return;
  box.innerHTML = safety.html = html;
  if (typed && box.querySelector('form')) { const f = box.querySelector('form').elements; f.why.value = typed[0]; f.who.value = typed[1]; }
  if (held) (box.querySelector(`[data-key="${CSS.escape(held)}"]`) || box.querySelector('[data-key]'))?.focus({ preventScroll: true });
}
function wireSafety() {
  const letGo = () => { safety.press = false; if (safety.wait) { safety.wait = false; renderSafety(); } };
  $('#safeDock').addEventListener('pointerdown', () => (safety.press = true));
  $('#safeDock').addEventListener('click', () => (safety.press = false), true);
  for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, () => { if (safety.press) setTimeout(letGo); });   // after the click
  $('#safeDock').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset, find = k => safetyNotes().find(i => i.key === k);
    if ('all' in d) { safety.all = !safety.all; return renderSafety(); }
    if (d.do) { safety.all = false; closeMenus(); const i = find(d.do); if (i) i.fix.run(); return renderSafety(); }
    if (d.later) { safety.later.add(d.later); return checkButtonAgain(); }
    if (d.skip) { pushUndo(); state.settings.safeSkip = [...(state.settings.safeSkip || []), d.skip]; refreshAll(); return; }
    if (d.add) {
      safety.all = false; closeMenus();
      if (ui.tstep === 1 || ui.tstep > 4) goTraffic(d.add === 'area' ? 3 : 2);
      startTool(d.add, d.kind || undefined);
      return renderSafety();
    }
    if ('accept' in d) { ui.traffic.accepting = d.accept || null; renderTraffic(); renderSafety(); $('#safeDock form textarea')?.focus(); return; }
    if (d.look) { closeMenus(); lookAt(d.look); }
  });
  $('#safeDock').addEventListener('submit', submitReason);
}
function submitReason(e) {
  e.preventDefault();
  const f = e.target, by = f.elements;
  if (!acceptIssue(f.dataset.keyForm, by.why.value, by.who.value)) toast('Say why, and who decided.');
}
