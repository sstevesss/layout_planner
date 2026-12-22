/* ---------- side panels ---------- */
function renderAreaInfo() {
  const gr = state.grid; let floor = 0, clear = 0, walk = 0;
  for (const v of gr.cells) { if (v === 1) floor++; else if (v === 3) clear++; else if (v === 4) walk++; }
  const a = gr.cellSize * gr.cellSize;
  $('#areaInfo').innerHTML = `1 cell = <b>${gr.cellSize} m</b> · canvas ${gr.cols}×${gr.rows} cells (${fmtM(gr.cols * gr.cellSize)} × ${fmtM(gr.rows * gr.cellSize)} m)<br>Floor ${fmtM(floor * a)} m² · keep clear ${fmtM(clear * a)} m²${walk ? ` · walkway ${fmtM(walk * a)} m²` : ''}`;
  $('#stArea').textContent = `Grid lines: thin = ${gr.cellSize} m cell, bold = 1 m`;
  $('#rsCols').value = gr.cols; $('#rsRows').value = gr.rows;
}
function renderZones() {
  const el = $('#zoneList'), gr = state.grid, a = gr.cellSize * gr.cellSize;
  if (!state.zones.length) { el.innerHTML = '<div class="empty">No named areas yet.</div>'; return; }
  const cnt = new Array(state.zones.length + 1).fill(0);
  for (let k = 0; k < gr.zones.length; k++) if (gr.cells[k] === 1 || gr.cells[k] === 3) cnt[gr.zones[k]]++;
  el.innerHTML = '';
  state.zones.forEach((z, i) => {
    const users = state.types.filter(t => t.zoneId === z.id).length;
    const row = document.createElement('div');
    row.className = 'zrow' + (ui.mode === 'paint' && ui.paintLayer === 'zone' && ui.zonePaint === i + 1 ? ' on' : '');
    row.innerHTML = `<input type="color" value="${z.color}" title="Area colour"><div style="flex:1;min-width:0"><input type="text" value="${esc(z.name)}" style="width:100%">
      <div class="za" title="${users} object type${users === 1 ? '' : 's'} linked to this area">${fmtM(cnt[i + 1] * a)} m²${users ? ' · ' + users + ' linked' : ''}</div></div>
      <button class="btn sm" data-a="paint">✎ Paint</button><button class="iconbtn" data-a="del" title="Delete area">🗑</button>`;
    row.querySelector('input[type=color]').onchange = e => { pushUndo(); z.color = e.target.value; render(); autosave(); };
    row.querySelector('input[type=text]').onchange = e => { pushUndo(); z.name = e.target.value.trim() || 'Area'; renderBank(); render(); updatePaintBadge(); autosave(); };
    row.querySelector('[data-a=paint]').onclick = () => usePaint('zone', i + 1);
    row.querySelector('[data-a=del]').onclick = () => deleteZone(i);
    el.appendChild(row);
  });
  const er = document.createElement('div');
  er.className = 'row'; er.style.marginTop = '6px';
  er.innerHTML = `<button class="btn sm ${ui.mode === 'paint' && ui.paintLayer === 'zone' && ui.zonePaint === 0 ? 'on' : ''}">⌫ Erase areas</button>`;
  er.querySelector('button').onclick = () => usePaint('zone', 0);
  el.appendChild(er);
}
function addZone() {
  if (state.zones.length >= MAX_ZONES) return toast('That’s the maximum number of named areas');
  pushUndo();
  const k = state.zones.length;
  state.zones.push({ id: uid(), name: 'Area ' + (k + 1), color: ZONE_COLOURS[k % ZONE_COLOURS.length] });
  usePaint('zone', k + 1);
  refreshAll();
  toast('Area added. Paint it onto the floor (Fill rect is quickest), then rename it.');
}
async function deleteZone(i) {
  const z = state.zones[i], users = state.types.filter(t => t.zoneId === z.id);
  if (!await ask(`Delete area “${z.name}”?` + (users.length ? ` ${users.length} object type${users.length > 1 ? 's' : ''} will be unlinked from it.` : ''))) return;
  pushUndo();
  const idx = i + 1, zl = state.grid.zones;
  for (let k = 0; k < zl.length; k++) { if (zl[k] === idx) zl[k] = 0; else if (zl[k] > idx) zl[k]--; }
  state.zones.splice(i, 1);
  users.forEach(t => { t.zoneId = null; t.zoneStrict = false; });
  if (ui.paintLayer === 'zone') { if (ui.zonePaint === idx) usePaint('cells', 1); else if (ui.zonePaint > idx) ui.zonePaint--; }
  validateLayout();
  refreshAll();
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
function renderBankBase() {
  renderStarterNote();
  const el = $('#bank'); el.innerHTML = '';
  if (!state.types.length) { el.innerHTML = '<div class="empty">No objects yet. Use <b>+ From library</b> for common items, or <b>✎ Draw your own</b>.</div>'; return; }
  const cs = state.grid.cellSize;
  for (const t of state.types) {
    const mine = state.instances.filter(i => i.typeId === t.id), placed = mine.filter(i => i.placed).length;
    const ro = getRots(t)[0], z = state.zones[zoneIndex(t.zoneId) - 1];
    const tags = [ro.explicit ? 'operator space' : 'any side'];
    if ((t.wall || []).length) tags.push('▮ against wall');
    if ((t.danger || []).length) tags.push(`⚠ exclusion ${fmtM(dangerDepth(t) * cs)} m`);
    if (t.fill) tags.push(`fit as many (min ${t.qty})`);
    if (z) tags.push(`${t.zoneStrict ? 'must be in' : 'prefers'} ${esc(z.name)}`);
    if (t.rotate === false) tags.push('no rotate');
    const card = document.createElement('div'); card.className = 'card obj';
    card.innerHTML = `<canvas></canvas><div>
      <div class="row" style="justify-content:space-between"><span class="name">${esc(t.name)}</span><span class="badge ${t.qty && placed === t.qty ? 'ok' : placed < t.qty ? 'warn' : ''}">${placed}/${t.qty} placed</span></div>
      <div class="small muted">${fmtM(ro.w * cs)} × ${fmtM(ro.h * cs)} m · ${t.cells.length} cells</div>
      <div>${tags.map(x => `<span class="tag">${x}</span>`).join('')}</div>
      <div class="acts"><span class="qty"><button data-a="dec">−</button><input value="${t.qty}" data-a="qty"><button data-a="inc">+</button></span>
      <button class="btn sm" data-a="place" ${placed >= t.qty ? 'disabled' : ''}>Place</button>
      <button class="btn sm" data-a="edit">Edit</button><button class="btn sm" data-a="dup" title="Duplicate">⧉</button><button class="btn sm danger" data-a="del" title="Delete">🗑</button></div></div>`;
    miniPreview(card.querySelector('canvas'), t);
    const setQty = v => { v = Math.max(0, Math.min(50, v | 0)); if (v === t.qty) return; pushUndo(); t.qty = v; syncInstances(t); if (ui.preview) exitPreview(true); refreshAll(); };
    card.querySelector('[data-a=dec]').onclick = () => setQty(t.qty - 1);
    card.querySelector('[data-a=inc]').onclick = () => setQty(t.qty + 1);
    card.querySelector('[data-a=qty]').onchange = e => setQty(+e.target.value);
    card.querySelector('[data-a=place]').onclick = () => startPlacing(t.id);
    card.querySelector('[data-a=edit]').onclick = () => openEditor(t);
    card.querySelector('[data-a=dup]').onclick = () => {
      pushUndo();
      const c = { ...JSON.parse(JSON.stringify(t)), id: uid(), name: t.name + ' (copy)', rev: 0, color: OBJ_COLOURS[state.types.length % OBJ_COLOURS.length] };
      state.types.push(c); syncInstances(c); refreshAll();
    };
    card.querySelector('[data-a=del]').onclick = async () => {
      const usedIn = state.jobs.filter(j => j.steps.includes(t.id)).length + state.rules.filter(r => r.a === t.id || r.b === t.id).length;
      if (!await ask(`Delete “${t.name}”?` + (usedIn ? ` It will also be removed from ${usedIn} job${usedIn > 1 ? 's' : ''}/rule${usedIn > 1 ? 's' : ''}.` : ''))) return;
      pushUndo();
      state.types = state.types.filter(x => x.id !== t.id);
      state.instances = state.instances.filter(i => i.typeId !== t.id);
      state.jobs.forEach(j => { j.steps = j.steps.filter(s => s !== t.id); });
      state.rules = state.rules.filter(r => r.a !== t.id && r.b !== t.id);
      if (ui.preview) exitPreview(true);
      ui.results = null; renderResults();
      refreshAll();
    };
    el.appendChild(card);
  }
}
function renderBank() {
  renderBankBase();
  if (!uiReady) return;
  renderStage();
  const cards = $$('#bank .card.obj');
  cards.forEach((c, k) => {
    const t = state.types[k];
    if (!t) return;
    const del = c.querySelector('[data-a=del]');
    if (del) del.onclick = () => deleteType(t.id);
    const edit = c.querySelector('[data-a=edit]');
    if (edit)
      edit.onclick = () => {
        editorInstance = null;
        openEditor(t);
      };
    const badge = document.createElement('div');
    badge.className = 'small muted';
    badge.textContent =
      (t.layer === 'building' ? 'Building' : 'Contents') +
      ' · ' +
      (t.placement === 'wall' ? 'in wall' : t.placement === 'attached' ? 'against wall' : 'on floor') +
      (t.passage ? ' · passage' : '');
    c.appendChild(badge);
  });
}

function renderJobsBase() {
  const el = $('#jobs'); el.innerHTML = '';
  if (!state.jobs.length) { el.innerHTML = '<div class="empty">No jobs yet. Add one, then build its sequence from your objects.</div>'; return; }
  state.jobs.forEach((j, idx) => {
    const card = document.createElement('div'); card.className = 'card job'; card.style.borderLeftColor = j.color;
    const chips = j.steps.map((s, k) => {
      const t = typeById(s);
      return (k ? '<span class="arr">→</span>' : '') + `<span class="chip" style="background:${t.color};color:${textOn(t.color)}"><span class="n">${k + 1}</span>${esc(t.name)}<span class="cx"><button data-mv="${k},-1" title="Move earlier">◀</button><button data-mv="${k},1" title="Move later">▶</button><button data-rm="${k}" title="Remove">✕</button></span></span>`;
    }).join('') + (j.loop && j.steps.length > 1 ? '<span class="arr" title="Returns to the first object">↩</span>' : '');
    const opts = state.types.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('');
    card.innerHTML = `<div class="top"><input type="color" value="${j.color}" data-a="color" title="Path colour"><input type="text" value="${esc(j.name)}" data-a="name">
      <button class="iconbtn" data-a="vis" title="Show/hide path">${j.visible === false ? '🙈' : '👁'}</button><button class="iconbtn" data-a="dup" title="Duplicate">⧉</button><button class="iconbtn" data-a="del" title="Delete">🗑</button></div>
      <div class="seq">${chips}${state.types.length ? `<select data-a="add"><option value="">+ add step…</option>${opts}</select>` : '<span class="small muted">Add objects to the bank first</span>'}</div>
      <div class="row" style="justify-content:space-between"><span class="row small"><input type="number" min="0" step="1" value="${j.freq}" data-a="freq" style="width:54px"> <span class="muted">× per shift</span>
      <label class="row muted" style="cursor:pointer;margin-left:6px"><input type="checkbox" data-a="loop" ${j.loop ? 'checked' : ''}> return to start</label></span></div>
      <div class="jobdist" id="jd-${j.id}" style="margin-top:4px"></div>`;
    const q = s => card.querySelector(s);
    q('[data-a=color]').onchange = e => { pushUndo(); j.color = e.target.value; refreshAll(); };
    q('[data-a=name]').onchange = e => { pushUndo(); j.name = e.target.value || 'Job'; autosave(); };
    q('[data-a=freq]').onchange = e => { pushUndo(); j.freq = Math.max(0, +e.target.value || 0); scheduleEval(); autosave(); };
    q('[data-a=loop]').onchange = e => { pushUndo(); j.loop = e.target.checked; refreshAll(); };
    q('[data-a=vis]').onclick = () => { j.visible = j.visible === false; renderJobs(); scheduleEval(); autosave(); };
    q('[data-a=dup]').onclick = () => { pushUndo(); state.jobs.splice(idx + 1, 0, { ...JSON.parse(JSON.stringify(j)), id: uid(), name: j.name + ' (copy)', color: JOB_COLOURS[state.jobs.length % JOB_COLOURS.length] }); refreshAll(); };
    q('[data-a=del]').onclick = async () => { if (!await ask(`Delete job “${j.name}”?`)) return; pushUndo(); state.jobs.splice(idx, 1); refreshAll(); };
    const add = q('[data-a=add]');
    if (add) add.onchange = e => { if (!e.target.value) return; pushUndo(); j.steps.push(e.target.value); refreshAll(); };
    card.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { pushUndo(); j.steps.splice(+b.dataset.rm, 1); refreshAll(); });
    card.querySelectorAll('[data-mv]').forEach(b => b.onclick = () => {
      const [k, d] = b.dataset.mv.split(',').map(Number), k2 = k + d;
      if (k2 < 0 || k2 >= j.steps.length) return;
      pushUndo(); [j.steps[k], j.steps[k2]] = [j.steps[k2], j.steps[k]]; refreshAll();
    });
    el.appendChild(card);
  });
  updateJobDistances();
}
function renderJobs() {
  // Let the original renderer wire all controls, then replace specific-unit labels/options.
  const saved = state.jobs;
  state.jobs = saved.map(j => ({ ...j, steps: j.steps.map(st => (specificId(st) ? instById(specificId(st))?.typeId : st)).filter(Boolean) }));
  try {
    renderJobsBase();
  } finally {
    state.jobs = saved;
  }
  $$('#jobs .card.job').forEach((card, k) => {
    const j = state.jobs[k];
    if (!j) return;
    const q = s => card.querySelector(s);
    q('[data-a=color]').onchange = e => {
      pushUndo();
      j.color = e.target.value;
      refreshAll();
    };
    q('[data-a=name]').onchange = e => {
      pushUndo();
      j.name = e.target.value || 'Job';
      refreshAll();
    };
    q('[data-a=freq]').onchange = e => {
      pushUndo();
      j.freq = Math.max(0, Math.min(100000, +e.target.value || 0));
      refreshAll();
    };
    q('[data-a=loop]').onchange = e => {
      pushUndo();
      j.loop = e.target.checked;
      refreshAll();
    };
    q('[data-a=vis]').onclick = () => {
      j.visible = j.visible === false;
      refreshAll();
    };
    q('[data-a=dup]').onclick = () => {
      pushUndo();
      state.jobs.splice(k + 1, 0, { ...clone(j), id: uid(), name: j.name + ' copy' });
      refreshAll();
    };
    q('[data-a=del]').onclick = async () => {
      if (!(await ask('Delete this job?'))) return;
      pushUndo();
      state.jobs.splice(k, 1);
      refreshAll();
    };
    card.querySelectorAll('[data-rm]').forEach(
      b =>
        (b.onclick = () => {
          pushUndo();
          j.steps.splice(+b.dataset.rm, 1);
          refreshAll();
        }),
    );
    card.querySelectorAll('[data-mv]').forEach(
      b =>
        (b.onclick = () => {
          const [a, d] = b.dataset.mv.split(',').map(Number),
            z = a + d;
          if (z < 0 || z >= j.steps.length) return;
          pushUndo();
          [j.steps[a], j.steps[z]] = [j.steps[z], j.steps[a]];
          refreshAll();
        }),
    );
    const add = q('[data-a=add]');
    if (add) {
      add.innerHTML =
        '<option value="">+ add step…</option><optgroup label="Any suitable unit">' +
        state.types.map(t => `<option value="${t.id}">Any ${esc(t.name)}</option>`).join('') +
        '</optgroup><optgroup label="Specific unit">' +
        state.instances.map(i => `<option value="@${i.id}">${esc(nameOf(i))} · ${i.id.slice(-4)}${i.placed ? '' : ' (staged)'}</option>`).join('') +
        '</optgroup>';
      add.onchange = e => {
        if (!e.target.value) return;
        pushUndo();
        j.steps.push(e.target.value);
        refreshAll();
      };
    }
    const seq = q('.seq');
    if (seq) {
      let n = 0;
      for (const chip of [...seq.children]) {
        if (!chip.querySelector('[data-rm]')) continue;
        const st = j.steps[n++];
        const label = specificId(st) ? nameOf(instById(specificId(st))) + ' (specific)' : 'Any ' + (typeById(st)?.name || 'missing');
        for (const node of [...chip.childNodes]) if (node.nodeType === 3) node.textContent = '';
        const span = document.createElement('span');
        span.textContent = label;
        chip.insertBefore(span, chip.querySelector('.cx'));
      }
    }
  });
}

function updateJobDistances() {
  const ev = ui.lastEval; if (!ev) return;
  const cs = state.grid.cellSize;
  state.jobs.forEach((j, k) => {
    const el = document.getElementById('jd-' + j.id); if (!el) return;
    const r = ev.jobs[k];
    if (!r || r.empty) el.innerHTML = 'Add at least two steps to measure walking.';
    else if (r.missing !== undefined) el.innerHTML = `⚠ Place a <b>${esc(state.types[r.missing].name)}</b> to measure this job.`;
    else if (r.unreach) { const nm = i => ev.P.types[ev.P.instances[i].t].name; el.innerHTML = `<span class="bad">⚠ No walkable path: ${esc([...new Set((r.bad || []).map(([a, b]) => nm(a) + ' → ' + nm(b)))].join(', '))}</span>`; }
    else {
      let h = `<b>${fmtM(r.cost * cs)} m</b> per job · <b>${fmtM(r.total * cs)} m</b> per shift`;
      if (ev.hasWalk) h += ` · ${fmtM(r.off * cs)} m off walkway`;
      if (r.dang > 1e-9) h += ` · <span class="bad">${fmtM(r.dang * cs)} m in exclusion zones</span>`;
      el.innerHTML = h;
    }
  });
}
function renderStatsBase() {
  const ev = ui.lastEval, cs = state.grid.cellSize;
  const all = instList(ui.preview ? ui.preview.map : null);
  const total = all.length, placed = ui.preview ? total - ev.invalid.length : state.instances.filter(i => i.placed).length;
  const measurable = ev.jobs.filter(j => j.total !== undefined).length;
  const row = (l, v, cls) => `<div class="stat small"><span class="muted">${l}</span><span${cls ? ` class="${cls}"` : ''}>${v}</span></div>`;
  let h = `<div class="stat"><span>Walking per shift${ui.preview ? ' (preview)' : ''}</span><b>${measurable ? fmtM(ev.total * cs) + ' m' : '–'}</b></div>`;
  if (measurable && ev.hasWalk) {
    h += row('On walkways', ev.total > 0 ? Math.round((1 - ev.offTotal / ev.total) * 100) + '%' : '–');
    h += row('Off walkway', fmtM(ev.offTotal * cs) + ' m per shift');
  }
  if (measurable && ev.dangTotal > 1e-9) h += row('Through exclusion zones', fmtM(ev.dangTotal * cs) + ' m per shift', 'bad');
  h += row('Jobs measured', `${measurable} / ${state.jobs.length}`) + row('Objects placed', `${placed} / ${total}`);
  const sp = ev.space, L = sp.largest;
  h += `<div class="stat" style="margin-top:4px"><span>Largest clear area</span><b style="font-size:13px">${L.area ? `${fmtM(L.w * cs)} × ${fmtM(L.h * cs)} m (${fmtM(L.area * cs * cs)} m²)` : '–'}</b></div>`;
  h += row('Dead space', fmtM(sp.dead * cs * cs) + ' m²', sp.dead ? 'amber' : '') + row('Floor used', Math.round(sp.usedPct * 100) + '%');
  $('#stats').innerHTML = h;
  const w = [], wIds = [];
  if (ev.unreachable && ev.unreachable.length) {
    const cnt = new Map();
    ev.unreachable.forEach(i => { const nm = ev.P.types[ev.P.instances[i].t].name; cnt.set(nm, (cnt.get(nm) || 0) + 1); });
    w.push(`Can’t reach: ${[...cnt].map(([nm, c]) => c > 1 ? `${nm} ×${c}` : nm).join(', ')}. Every object’s operator space needs a walkable route${walkK() > 1 ? ` at least ${fmtM(walkK() * cs)} m wide` : ''}.`);
    wIds[w.length - 1] = ev.unreachable.map(i => ev.P.ids[i]);
  }
  if (ev.walkNarrow && ev.walkNarrow.length) w.push(`${fmtM(ev.walkNarrow.length * cs * cs)} m² of green walkway is narrower than the ${fmtM(walkK() * cs)} m minimum walkway, so people can’t use it.`);
  if (placed < total) w.push(`${total - placed} object${total - placed > 1 ? 's are' : ' is'} not placed yet (the optimiser will place ${total - placed > 1 ? 'them' : 'it'}).`);
  if (ev.blocked) {
    const nm = i => ev.P.types[ev.P.instances[i].t].name, pairs = new Set();
    ev.jobs.forEach(j => (j.bad || []).forEach(([a, b]) => pairs.add(nm(a) + ' ↔ ' + nm(b))));
    w.push(`No walkable path${walkK() > 1 ? ` at the ${fmtM(walkK() * state.grid.cellSize)} m minimum walkway` : ''}: ${[...pairs].slice(0, 4).join(', ')}${pairs.size > 4 ? '…' : ''}. Something is boxed in or its operator space is too tight.`);
  }
  ev.jobs.forEach((r, k) => { if (r.missing !== undefined) w.push(`“${state.jobs[k].name}” needs a ${state.types[r.missing].name} that isn’t placed${state.types[r.missing].qty ? '' : ' (quantity is 0)'}.`); });
  if (ev.zoneOut && ev.zoneOut.length) {
    const names = [...new Set(ev.zoneOut.map(i => ev.P.types[ev.P.instances[i].t].name))];
    w.push(`${ev.zoneOut.length} object${ev.zoneOut.length > 1 ? 's sit' : ' sits'} outside ${ev.zoneOut.length > 1 ? 'their' : 'its'} preferred area: ${names.join(', ')}.`);
    wIds[w.length - 1] = ev.zoneOut.map(i => ev.P.ids[i]);
  }
  if (ev.rulesBroken) w.push(`${ev.rulesBroken} placement rule${ev.rulesBroken > 1 ? 's are' : ' is'} not met (see Placement rules).`);
  if (ev.narrow && ev.narrow.length && walkK() > 1) w.push(`Red hatching marks gaps narrower than the ${fmtM(walkK() * state.grid.cellSize)} m minimum walkway.`);
  $('#warns').innerHTML = w.map((x, i) => wIds[i] ? `<div class="click" data-w="${i}" title="Click to select it on the layout">${esc(x)}<u>Show</u></div>` : `<div>${esc(x)}</div>`).join('');
  $$('#warns [data-w]').forEach(d => d.onclick = () => focusObjects(wIds[+d.dataset.w]));
  updateStrip(ev, measurable, placed, total, w.length);
}
function renderStats() {
  renderStatsBase();
  if (!uiReady) return;
  const issues = checkLayout(ui.preview?.map || null);
  if (issues.length) {
    $('#mWalk').textContent = 'Draft · needs attention';
    $('#mClear').textContent = 'Draft';
    $('#warnBtn').textContent = `⚠ ${issues.length} need attention ▾`;
    $('[id=stats]').insertAdjacentHTML(
      'afterbegin',
      '<div class="d-banner">Draft geometry contains conflicts. Walking and clear-area figures are withheld until these are resolved.</div>',
    );
    $$('.jobdist').forEach(e => (e.textContent = 'Draft layout: resolve geometry conflicts before relying on distances.'));
  } else if (!ui.lastEval?.unreachable?.length) $('#warnBtn').textContent = '✓ No modelled conflicts ▾';
  renderStatus();
}
