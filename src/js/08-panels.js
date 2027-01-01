/* ---------- side panels ---------- */
function renderAreaInfo() {
  const gr = state.grid; let floor = 0, clear = 0, walk = 0;
  for (const v of gr.cells) { if (v === 1) floor++; else if (v === 3) clear++; else if (v === 4) walk++; }
  const a = gr.cellSize * gr.cellSize;
  $('#areaInfo').innerHTML = `Floor ${fmtM(floor * a)} m²${clear ? ` · keep clear ${fmtM(clear * a)} m²` : ''}${walk ? ` · green walkway ${fmtM(walk * a)} m²` : ''}<br>1 square is ${gr.cellSize} m`;
  brushSizes(gr.cellSize);
  if (!['rsCols', 'rsRows'].includes(document.activeElement?.id)) { $('#rsCols').value = fmtSize(gr.cols * gr.cellSize); $('#rsRows').value = fmtSize(gr.rows * gr.cellSize); }
}
// brushes are counted in squares, so say how wide each is, and offer wider ones where squares are small
function brushSizes(cs) {
  const el = $('#brushSize');
  if (el.dataset.cs === String(cs)) return;
  el.dataset.cs = cs;
  el.innerHTML = [1, 2, 3, 5, ...(cs < 0.5 ? [10] : []), ...(cs < 0.25 ? [20] : [])]
    .map(n => `<option value="${n}">${n} square${n > 1 ? 's' : ''} (${fmtSize(n * cs)} m)</option>`).join('');
  if (!el.querySelector(`option[value="${ui.brush}"]`)) ui.brush = 1;
  el.value = ui.brush;
}
async function deleteZone(i) {
  const z = state.zones[i], users = state.types.filter(t => t.zoneId === z.id);
  const stops = state.jobs.reduce((s, j) => s + j.steps.filter(st => areaId(st) === z.id).length, 0);
  const went = `${stops} job stop${stops > 1 ? 's' : ''} there`;
  if (!await ask(`Take away the bay “${z.name}”? What stands in it stays.` + (users.length ? ` ${users.length} object type${users.length > 1 ? 's' : ''} will be unlinked from it.` : '') + (stops ? ` ${went} will be taken out.` : ''))) return;
  pushUndo();
  if (stops) {
    endPicking();
    ui.stepSel = null;
    state.jobs.forEach(j => (j.steps = j.steps.filter(st => areaId(st) !== z.id)));
  }
  const idx = i + 1, zl = state.grid.zones;
  for (let k = 0; k < zl.length; k++) { if (zl[k] === idx) zl[k] = 0; else if (zl[k] > idx) zl[k]--; }
  state.zones.splice(i, 1);
  users.forEach(t => { t.zoneId = null; t.zoneStrict = false; });
  validateLayout();
  refreshAll();
  const after = undoStack[undoStack.length - 1];
  toast(stops ? `‘${z.name}’ taken away, and the ${went} taken out.${wishesGone()} Undo brings them back.` : `‘${z.name}’ taken away.${wishesGone()} Undo brings it back.`, { label: 'Undo', run: () => { if (undoStack[undoStack.length - 1] === after) undo(); else toast('Something else has changed since. Use Undo at the top'); } });
}
function miniPreview(canvas, t) {
  const c = canvas.getContext('2d'), S = 56, dpr = window.devicePixelRatio || 1;
  canvas.width = S * dpr; canvas.height = S * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const wall = t.wall || [], danger = t.danger || [], all = t.cells.concat(t.access, wall, danger);
  let mx = Infinity, my = Infinity, Mx = -Infinity, My = -Infinity;
  for (const [x, y] of all) { mx = Math.min(mx, x); my = Math.min(my, y); Mx = Math.max(Mx, x); My = Math.max(My, y); }
  const w = Mx - mx + 1, h = My - my + 1, s = Math.max(2, Math.floor((S - 8) / Math.max(w, h)));
  const ox = Math.floor((S - w * s) / 2), oy = Math.floor((S - h * s) / 2);
  c.fillStyle = patternFor(c, 'danger');
  for (const [x, y] of danger) c.fillRect(ox + (x - mx) * s, oy + (y - my) * s, s, s);
  c.fillStyle = t.color; c.globalAlpha = 0.25;
  for (const [x, y] of t.access) c.fillRect(ox + (x - mx) * s, oy + (y - my) * s, s, s);
  c.globalAlpha = 1;
  for (const [x, y] of t.cells) c.fillRect(ox + (x - mx) * s, oy + (y - my) * s, s, s);
  c.fillStyle = '#1f2937';
  for (const [x, y] of wall) c.fillRect(ox + (x - mx) * s, oy + (y - my) * s, s, s);
}
function renderBank() {
  renderStarterNote();
  renderStage();
  const el = $('#bank'); el.innerHTML = '';
  if (!state.types.length) { el.innerHTML = '<div class="empty">Nothing here yet. Pick common things with <b>All things</b>, or add <b>Just a box</b>.</div>'; return; }
  const cs = state.grid.cellSize;
  for (const t of state.types) {
    const mine = state.instances.filter(i => i.typeId === t.id), placed = mine.filter(i => i.placed).length;
    const ro = getRots(t)[0], z = state.zones[zoneIndex(t.zoneId) - 1], tags = [];
    if (t.layer === 'building') tags.push('building');
    if (t.placement === 'wall') tags.push(t.passage ? 'in a wall, walk through' : 'in a wall');
    if ((t.wall || []).length || t.placement === 'attached') tags.push('against a wall');
    if ((t.danger || []).length) tags.push(`${fmtM(dangerDepth(t) * cs)} m exclusion zone`);
    if (cleanClear(t.clear)) tags.push(`keep clear: ${roomShort(t.clear)}`);
    if (t.fill) tags.push(`fit as many (at least ${t.qty})`);
    if (z) tags.push(`${t.zoneStrict ? 'must be in' : 'prefers'} ${esc(z.name)}`);
    if (t.rotate === false) tags.push('can’t turn');
    const card = document.createElement('div'); card.className = 'card obj';
    card.innerHTML = `<canvas></canvas><div>
      <div class="row" style="justify-content:space-between"><span class="name">${esc(t.name)}</span><span class="badge ${t.qty && placed === t.qty ? 'ok' : placed < t.qty ? 'warn' : ''}">${placed} of ${t.qty} placed</span></div>
      <div class="small muted objsize">${cardSize(t, ro.w * cs, ro.h * cs, ro.explicit)}</div>
      <div>${tags.map(x => `<span class="tag">${x}</span>`).join('')}${ruleTags(t)}</div></div>
      <div class="acts"><span class="qty"><button data-a="dec" title="One fewer" aria-label="One fewer">−</button><input value="${t.qty}" data-a="qty" inputmode="numeric" aria-label="How many"><button data-a="inc" title="One more" aria-label="One more">+</button></span>
      <button class="btn sm" data-a="place" title="${placed >= t.qty ? 'All of these are on the floor' : 'Click the floor to place one'}" ${placed >= t.qty ? 'disabled' : ''}>Place</button>
      <button class="btn sm" data-a="edit" title="Change size, shape and working space">Edit</button><button class="iconbtn" data-a="dup" title="Make a copy to change" aria-label="Copy">${icon('copy')}</button><button class="iconbtn" data-a="del" title="Delete all of these" aria-label="Delete">${icon('trash')}</button></div>`;
    miniPreview(card.querySelector('canvas'), t);
    const q = a => card.querySelector(`[data-a=${a}]`);
    const setQty = v => { v = Math.max(0, Math.min(50, v | 0)); if (v === t.qty) return; const more = v > t.qty; pushUndo(); t.qty = v; syncInstances(t); if (ui.preview) exitPreview(true); refreshAll(); if (more) toast(lastStarterMessage); };
    q('dec').onclick = () => setQty(t.qty - 1);
    q('inc').onclick = () => setQty(t.qty + 1);
    q('qty').onchange = e => setQty(+e.target.value);
    q('place').onclick = () => startPlacing(t.id);
    q('edit').onclick = () => { editorInstance = null; openEditor(t); };
    q('dup').onclick = () => {
      pushUndo();
      const c = { ...clone(t), id: uid(), name: t.name + ' (copy)', rev: 0, color: OBJ_COLOURS[state.types.length % OBJ_COLOURS.length] };
      state.types.push(c); syncInstances(c); refreshAll(); toast(lastStarterMessage);
    };
    q('del').onclick = () => deleteType(t.id);
    card.querySelectorAll('[data-a=rule]').forEach(b => (b.onclick = () => showRules(b.dataset.rule)));
    el.appendChild(card);
  }
}

function renderStatsBase() {
  const ev = ui.lastEval, cs = state.grid.cellSize;
  const all = instList(ui.preview ? ui.preview.map : null);
  const total = all.length, placed = ui.preview ? all.filter(i => ui.preview.map[i.id]).length - ev.invalid.length : state.instances.filter(i => i.placed).length;
  const measurable = ev.jobs.filter(j => j.total !== undefined).length;
  const row = (l, v, cls) => `<div class="stat small"><span class="muted">${l}</span><span${cls ? ` class="${cls}"` : ''}>${v}</span></div>`;
  let h = `<div class="stat"><span>Walking per shift${ui.preview ? ' (preview)' : ''}</span><b>${measurable ? fmtM(ev.total * cs) + ' m' : '–'}</b></div>`;
  if (measurable && ev.isDraft) h += '<div class="small amber" style="margin:-2px 0 4px">Rough, until what needs attention is fixed. It is left off printed sheets.</div>';
  if (!state.jobs.length && !ui.preview) h += '<button class="btn sm" type="button" data-addjob style="margin:2px 0 6px">Add a job to measure walking</button>';
  if (measurable) h += '<div class="small muted" style="margin:-2px 0 6px">Counts the whole trip of each job, walking round things between stops too.</div>';
  if (measurable && ev.hasWalk) {
    h += row('On walkways', ev.total > 0 ? Math.round((1 - ev.offTotal / ev.total) * 100) + '%' : '–');
    h += row('Off walkway', fmtM(ev.offTotal * cs) + ' m per shift');
  }
  if (measurable && ev.dangTotal > 1e-9) h += row('Through exclusion zones', fmtM(ev.dangTotal * cs) + ' m per shift', 'bad');
  h += row('Jobs measured', `${measurable} / ${state.jobs.length}`) + row('Objects placed', `${placed} / ${total}`);
  const sp = ev.space, L = sp.largest;
  h += `<div class="stat" style="margin-top:4px"><span>Largest clear area</span><b style="font-size:13px">${L.area ? `${fmtM(L.w * cs)} × ${fmtM(L.h * cs)} m (${fmtM(L.area * cs * cs)} m²)` : '–'}</b></div>`;
  h += row('Gaps too narrow to use', fmtM(sp.dead * cs * cs) + ' m²', sp.dead ? 'amber' : '') + row('Floor used', Math.round(sp.usedPct * 100) + '%');
  $('#stats').innerHTML = h;
  const w = [], wIds = [];
  for (const a of ev.lostAreas) w.push(areaLostWords(a));
  if (ev.unreachable && ev.unreachable.length) {
    const cnt = new Map();
    ev.unreachable.forEach(i => { const nm = ev.P.types[ev.P.instances[i].t].name; cnt.set(nm, (cnt.get(nm) || 0) + 1); });
    w.push(`Can’t reach: ${[...cnt].map(([nm, c]) => c > 1 ? `${nm} ×${c}` : nm).join(', ')}. Every object’s working space needs a walkable route${walkK() > 1 ? ` at least ${fmtM(walkK() * cs)} m wide` : ''}.`);
    wIds[w.length - 1] = ev.unreachable.map(i => ev.P.ids[i]);
  }
  if (ev.walkNarrow && ev.walkNarrow.length) w.push(`${fmtM((ev.walkNarrowArea ?? ev.walkNarrow.length) * cs * cs)} m² of green walkway is narrower than the ${fmtM(walkK() * cs)} m minimum walkway, so people can’t use it.`);
  if (placed < total) w.push(`${total - placed} object${total - placed > 1 ? 's are' : ' is'} not placed yet (Find better layouts will ${leftOut().length ? `try all but the ${leftOut().length} left out` : `place ${total - placed > 1 ? 'them' : 'it'}`}).`);
  if (ev.blocked) {
    const nm = i => i < ev.ctx.n ? ev.P.types[ev.P.instances[i].t].name : nodeName(ev, i), pairs = new Set();
    ev.jobs.forEach(j => (j.bad || []).forEach(([a, b]) => pairs.add(nm(a) + ' and ' + nm(b))));
    w.push(`No walkable path${walkK() > 1 ? ` at the ${fmtM(walkK() * state.grid.cellSize)} m minimum walkway` : ''}: ${[...pairs].slice(0, 4).join(', ')}${pairs.size > 4 ? '…' : ''}. Clear a way between them.`);
  }
  ev.jobs.forEach((r, k) => {
    const t = r.missing !== undefined && ev.P.types[r.missing];
    if (t) w.push(`“${state.jobs[k].name}” needs ${r.missing < state.types.length ? 'a ' : ''}${t.name}, which isn’t placed${state.types[r.missing]?.qty === 0 ? ' (quantity is 0)' : ''}.`);
  });
  if (ev.zoneOut && ev.zoneOut.length) {
    const names = [...new Set(ev.zoneOut.map(i => ev.P.types[ev.P.instances[i].t].name))];
    w.push(`${ev.zoneOut.length} object${ev.zoneOut.length > 1 ? 's sit' : ' sits'} outside ${ev.zoneOut.length > 1 ? 'their' : 'its'} preferred area: ${names.join(', ')}.`);
    wIds[w.length - 1] = ev.zoneOut.map(i => ev.P.ids[i]);
  }
  if (ev.rulesBroken) w.push(`${ev.rulesBroken} distance${ev.rulesBroken > 1 ? 's' : ''} not kept (see Measure, Near or apart).`);
  if (ev.narrow && ev.narrow.length && walkK() > 1) w.push(`Red hatching marks gaps narrower than the ${fmtM(walkK() * state.grid.cellSize)} m minimum walkway.`);
  const tall = (ev.issues || []).filter(onlyNote);
  if (tall.length) { w.push(tall.length > 1 ? `${tall.length} racks stand away from any wall. If they are tall, see that they are fixed to the floor.` : tall[0].text); wIds[w.length - 1] = tall.flatMap(i => i.ids); }
  const over = overBayLine(ui.preview?.map || null);
  if (over.length) { w.push(overLineWords(over)); wIds[w.length - 1] = over.map(o => o.it.id); }
  $('#warns').innerHTML = w.map((x, i) => wIds[i] ? `<button type="button" class="click" data-w="${i}" title="Select it on the layout">${esc(x)}<u>Show</u></button>` : `<div>${esc(x)}</div>`).join('');
  $$('#warns [data-w]').forEach(d => d.onclick = () => focusObjects(wIds[+d.dataset.w]));
  updateStrip(ev, measurable, placed, total, w.length);
}
// Racking and the like can stand away from a wall. One click says so, for the ones that do
const ON_WALLS = ['ext', 'firstaid', 'sink'];   // these really do need one
function offerFreestanding(issues, box = $('#warns')) {
  const ids = [...new Set(issues.filter(i => i.code === 'wall-side').flatMap(i => i.ids))].filter(id => { const t = typeOf(instById(id)); return t.placement !== 'attached' && !ON_WALLS.includes(t.libraryKey); });
  if (!ids.length) return;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn sm'; if (box.id === 'warns') b.id = 'standFree';
  b.textContent = ids.length > 1 ? `These ${ids.length} stand on their own, not against a wall` : `${nameOf(instById(ids[0]))} stands on its own, not against a wall`;
  b.onclick = () => { closeMenus(); standFree(ids); };
  box.append(b);
}
function standFree(ids) {
  pushUndo();
  const byType = new Map();
  ids.map(instById).filter(Boolean).forEach(i => byType.set(i.typeId, (byType.get(i.typeId) || []).concat(i)));
  for (const [id, its] of byType) {
    let t = typeById(id);
    if (its.length < state.instances.filter(i => i.typeId === id).length) {   // the others stay against their walls
      const old = t, same = state.types.find(x => x !== old && !(x.wall || []).length && !x.fill && kinName(x) === kinName(old) && JSON.stringify([x.cells, x.access, x.danger, x.clear]) === JSON.stringify([old.cells, old.access, old.danger, old.clear]));
      old.qty -= its.length;
      // the ones that stood free before are the same thing: one kind, not two
      if (same) { same.qty += its.length; its.forEach(i => (i.typeId = same.id)); continue; }
      t = { ...clone(old), id: uid(), qty: its.length, fill: false, name: uniqueName(old.name + ' (freestanding)'), rev: 0 };
      state.types.push(t);
      its.forEach(i => (i.typeId = t.id));
    }
    t.wall = [];
    t.rev = (t.rev || 0) + 1;
  }
  refreshAll();
  toast('Done. Better layouts may stand it anywhere now');
}
function renderStats() {
  renderStatsBase();
  const all = checkLayout(ui.preview?.map || null), issues = all.filter(i => !onlyNote(i));
  if (!ui.preview) offerFreestanding(all);
  // warnings alone count as things to fix, but the figures stay
  const far = brokenRules(ui.preview?.map || null).length;   // distances not kept are things to fix too
  if (!errorsOf(issues).length) { if (issues.length + far) setCheckButton(issues.length + far + cantReach(ui.lastEval), 0); }
  else {
    setCheckButton(issues.length + far, 0);
    $('#stats').insertAdjacentHTML(
      'afterbegin',
      '<div class="d-banner">Some things don’t fit yet, so these figures can’t be relied on. Fix what needs attention first.</div>',
    );
    $$('.jobdist').forEach(e => (e.textContent = 'Fix what needs attention to see the distance.'));
  }
}
