/* ---------- export / print ---------- */
function exportSources() {
  const o = [{ key: 'current', label: 'Current layout' }];
  if (ui.results && !resultsStale()) ui.results.list.forEach((r, i) => o.push({ key: 'opt:' + i, label: 'Option ' + (i + 1) }));
  state.snapshots.forEach(sn => o.push({ key: 'snap:' + sn.id, label: autoSaved(sn) ? `Saved by the planner before a change, ${whenText(sn.created)}` : 'Saved: ' + sn.name }));
  return o;
}
function mapFor(key) {
  if (key === 'current') return currentMap();
  if (key.startsWith('opt:')) return resultMap(+key.slice(4));
  const sn = snapFor(key);
  return sn ? posIn(sn) : {};
}
const labelFor = key => (exportSources().find(o => o.key === key) || { label: key }).label.replace(/^Saved: /, '');
function contentBBox() {
  const { cols, rows, cells } = state.grid;
  let x0 = cols, y0 = rows, x1 = -1, y1 = -1;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (cells[y * cols + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return { x0: 0, y0: 0, x1: cols - 1, y1: rows - 1 };
  return { x0: Math.max(0, x0 - 1), y0: Math.max(0, y0 - 1), x1: Math.min(cols - 1, x1 + 1), y1: Math.min(rows - 1, y1 + 1) };
}
// The heading typed for the sheet. It names a project that has no name yet; otherwise it is only kept for the next time this opens
let sheetTitle = null;
function keepSheetTitle() {
  const title = $('#exTitle').value.trim();
  if (title && state.name === blankState().name) { state.name = title; $('#projName').value = title; autosave(); }
  sheetTitle = title && title !== state.name ? { of: state.name, title } : null;
}
// with no jobs the sheet says nothing about walking
function noWalkWords() { return !state.jobs.length; }
function openExport() {
  if (ui.bgTool) setBgTool(null);
  // the traffic plan is only offered when there is one, and is chosen when coming from its panel
  $('#exSheetRow').classList.toggle('hidden', !hasTraffic());
  $('#exSheet').value = hasTraffic() && ui.mode === 'traffic' ? 'traffic' : 'layout';
  const src = exportSources();
  const opt = (sel, not) => src.filter(o => o.key !== not).map(o => `<option value="${o.key}" ${o.key === sel ? 'selected' : ''}>${esc(o.label)}</option>`).join('');
  let main = 'current';
  if (ui.preview && ui.preview.kind === 'opt') main = 'opt:' + ui.preview.idx;
  // only ever compared with something of their own choosing
  const same = sn => main === 'current' ? sameAsNow(sn) : mapKey(posIn(sn)) === mapKey(mapFor(main)) && (!sn.kept || contentKey(sn) === nowKey());
  const befores = state.snapshots.filter(sn => ownBefore(sn) && !same(sn));
  const before = befores.length ? 'snap:' + befores[befores.length - 1].id : '';
  $('#exMain').innerHTML = opt(main);
  $('#exBefore').innerHTML = '<option value="">Nothing (single layout)</option>' + opt(before, main);
  $('#exTitle').value = sheetTitle && sheetTitle.of === state.name ? sheetTitle.title : state.name;
  $('#exRoutes').checked = hasTraffic();   // the sheet shows what the screen shows
  $('#exPlan').disabled = !state.bg; $('#exPlan').checked = !!state.bg && ui.showPlan;
  $('#exChanges').disabled = !before;
  sendChoices();
  openModal('#expModal');
  updateExportPreview();
}
function exportOpts() {
  return { sheet: hasTraffic() ? $('#exSheet').value : 'layout', routes: $('#exRoutes').checked, main: $('#exMain').value, before: $('#exBefore').value || null, title: $('#exTitle').value.trim() || state.name,
    paths: $('#exPaths').checked, zones: $('#exZones').checked, grid: $('#exGrid').checked, guides: guides().length > 0 && $('#exGuides').checked, plan: $('#exPlan').checked, legend: $('#exLegend').checked, clear: $('#exClear').checked, sizes: $('#exSizes').checked, gaps: $('#exGaps').checked, narrow: $('#exNarrow').checked, changes: $('#exChanges').checked,
    pages: { draw: $('#exPgDraw').checked, plan: $('#exPgPlan').checked, check: $('#exPgCheck').checked, driver: $('#exPgDriver').checked }, a3: $('#exA3').checked, within: $('#exWithin').checked, inside: $('#exInside').checked };
}
let exTimer = null;
function updateExportPreview() {
  clearTimeout(exTimer);
  exTimer = setTimeout(() => {
    const o = exportOpts(), plan = o.sheet === 'traffic';
    // only what that sheet uses is offered
    $$('#expModal [data-sheet]').forEach(el => el.classList.toggle('hidden', el.dataset.sheet !== o.sheet || (el.id === 'exRoutesRow' && !hasTraffic()) || (el.id === 'exGuidesRow' && !guides().length) || (el.id === 'exWithinRow' && (site.at || !(state.places || []).length))));
    $('#exInfo').textContent = '';
    $('#exInsideRow').classList.toggle('hidden', !plan || !insideDrawn().length);
    $('#exChanges').disabled = !o.before || o.before === o.main;
    if (!plan && o.before === o.main) { $('#exInfo').innerHTML = '<span class="amber">“Compare with” is the same layout. Pick another, or choose Nothing.</span>'; }
    $('#exWarn').textContent = plan ? '' : exportWarning(o);
    const c = composeExport(o), p = $('#exPrev');
    if (plan) showPlanPages(p, c.pages);
    else { p.width = c.width; p.height = c.height; p.getContext('2d').drawImage(c, 0, 0); }
    const n = plan ? c.pages.length : 1;
    $('#exPng').disabled = $('#exPrint').disabled = !n;
    $('#exPng').lastChild.textContent = n > 1 ? 'Download pictures' : 'Download picture';
    if (plan) $('#exInfo').textContent = n ? `${many(n, 'page')} · each downloads as its own picture` : 'Tick at least one page.';
    else if (o.before !== o.main) $('#exInfo').textContent = `${c.width} × ${c.height} px · prints on one page`;
    ui.lastExport = c;
  }, 60);
}
// Each picture on the sheet is drawn and measured in its own setting: a saved layout on its own floor with its own objects and jobs
function sheetPanel(key, o) {
  const sn = key.startsWith('snap:') ? snapFor(key) : null;
  const had = inLayout(sn, () => state.jobs.length > 0);
  const run = fn => inLayout(sn, () => {
    const jobs = state.jobs;
    if (o.noComparison) state.jobs = [];   // no walking figures, so no jobs
    try { return fn(); } finally { state.jobs = jobs; }
  });
  return run(() => {
    const map = mapFor(key), ev = evalFor(map), bb = contentBBox(), drawn = instList(map).filter(i => map[i.id]).map(i => typeOf(i));
    return {
      key, map, ev, run, bb, jobsLeftOut: !!o.noComparison && had, bw: bb.x1 - bb.x0 + 1, bh: bb.y1 - bb.y0 + 1, cs: state.grid.cellSize, jobs: state.jobs, types: state.types, zones: state.zones,
      total: measurable(ev) ? ev.total : null, jobsKey: jobsKey(), sizes: o.sizes ? sizeRows(map) : null,
      fences: wallLines().some(l => l.fence), walk: hasWalkCells(), offdash: hasWalkCells() && walkLevel() > 0, narrow: walkK() > 1 || hasWalkCells(), narrowM: walkK() * state.grid.cellSize,
      danger: state.types.some(t => t.qty > 0 && (t.danger || []).length), room: state.types.some(t => t.qty > 0 && t.clear), used: drawn.length
    };
  });
}
function composeExportBase(o) {
  const cs = state.grid.cellSize, keys = o.before && o.before !== o.main ? [o.before, o.main] : [o.main];
  const panels = keys.map((k, i) => Object.assign(sheetPanel(k, o), { label: labelFor(k), role: keys.length > 1 ? (i ? 'After' : 'Before') : '' }));
  const two = keys.length > 1, main = panels[panels.length - 1];
  for (const p of panels) p.shut = p.run(() => shutRoutes(p.ev, p.map).map(i => i.text));
  // both pictures at one scale
  const fine = Math.min(...panels.map(p => p.cs)), across = Math.max(...panels.map(p => p.bw * p.cs / fine));
  const unit = Math.max(6, Math.min(40, Math.floor((two ? 820 : 1400) / across + 1e-9))) / fine;
  panels.forEach(p => { p.px = +(unit * p.cs).toFixed(4); p.pw = Math.ceil(p.bw * p.px); p.ph = Math.ceil(p.bh * p.px); });
  const ph = Math.max(...panels.map(p => p.ph)), M = 36, GAP = 40, HEAD = 88, SHUT = panels.some(p => p.shut.length) ? 18 : 0, PT = (o.sizes ? 94 : 72) + SHUT, SB = 40;
  const totalW = panels.reduce((s, p) => s + p.pw, 0) + GAP * (keys.length - 1);
  const W = Math.max(1100, M * 2 + totalW);
  const tmp = document.createElement('canvas').getContext('2d');
  const changes = two && o.changes ? changeBlock(changeLines(o.before, o.main), W - 2 * M, tmp) : null;
  const jobsDiffer = two && !o.noComparison && panels[0].jobsKey !== main.jobsKey;
  const legend = o.legend ? buildLegend(panels, jobsDiffer, o.narrow !== false) : null;
  // one table of sizes, or one for each side when they differ
  const tables = [];
  if (main.sizes?.length) {
    const both = two && JSON.stringify(panels[0].sizes) !== JSON.stringify(main.sizes);
    for (const p of both ? [main, panels[0]] : [main]) if (p.sizes.length) tables.push({ rows: p.sizes, h: sizeTableHeight(p.sizes), head: 'SIZES AND NUMBERS' + (two ? ` (${p === main ? '' : 'Before: '}${p.label})` : '') });
  }
  const table = tables.reduce((s, t) => s + t.h, 0);
  const H = HEAD + 20 + PT + ph + SB + (changes ? changes.h : 0) + (legend ? legend.h + 16 : 0) + table + 34;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const G = c.getContext('2d');
  G.fillStyle = '#fff'; G.fillRect(0, 0, W, H);
  // header
  G.fillStyle = '#1f2937'; G.fillRect(0, 0, W, HEAD);
  G.fillStyle = '#f5b400'; G.fillRect(0, HEAD - 5, W, 5);
  G.textBaseline = 'alphabetic'; G.textAlign = 'left';
  G.fillStyle = '#fff'; G.font = '700 26px Segoe UI, Arial, sans-serif'; G.fillText(o.title, M, 42);
  // a picture of one building says so
  if (site.at) {
    const after = M + G.measureText(o.title).width + 16;
    G.fillStyle = '#f5b400'; G.font = '700 15px Segoe UI, Arial, sans-serif'; G.fillText(coverWords(), after, 42, Math.max(200, W * 0.55 - after));
  }
  G.fillStyle = '#d1d5db'; G.font = '14px Segoe UI, Arial, sans-serif';
  const k = walkK();
  const hw = panels[0].ev.hasWalk, lvl = walkLevel();
  // how walking is measured is only said where walking is
  G.fillText(`Layout · ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} · 1 grid square = ${cs} m · walkways ≥ ${fmtM(k * cs)} m${!noWalkWords() ? ` · ${state.settings.diagonal ? 'diagonal walking' : 'grid walking'}${hw ? ' · walkway rule: ' + WALK_LEVELS[lvl].name : ''}` : ''}`, M, 68, W * 0.55);
  const onPct = ev => ev.total > 0 ? Math.round((1 - ev.offTotal / ev.total) * 100) + '%' : '–';
  const spaceHead = resolveGoal() === 'space' || panels.some(p => p.total == null);
  if (two && !o.noComparison) {
    const [b, a] = panels;
    let big = '', small = '', good = true;
    if (!spaceHead && b.total > 0 && a.total != null && !jobsDiffer) {
      const was = b.total * b.cs, is = a.total * a.cs, pct = (is - was) / was * 100;
      good = pct <= 0; big = Math.abs(pct) < 0.5 ? 'Same walking' : `Walking ${pct <= 0 ? '▼' : '▲'} ${Math.abs(pct).toFixed(0)}%`;
      small = `${fmtM(was)} m → ${fmtM(is)} m per shift`;
      if (hw) small += ` · on walkways ${onPct(b.ev)} → ${onPct(a.ev)}`;
      if (b.ev.dangTotal > 1e-9 || a.ev.dangTotal > 1e-9) small += ` · exclusion zones ${fmtM(b.ev.dangTotal * b.cs)} → ${fmtM(a.ev.dangTotal * a.cs)} m`;
    } else {
      const c0 = b.ev.space.largest.area * b.cs * b.cs, c1 = a.ev.space.largest.area * a.cs * a.cs;
      if (c0 > 0) { const pct = (c1 - c0) / c0 * 100; good = pct >= 0; big = Math.abs(pct) < 0.5 ? 'Same largest clear area' : `Largest clear area ${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct).toFixed(0)}%`; }
      small = `Largest clear area ${fmtM(c0)} → ${fmtM(c1)} m² · gaps too narrow to use ${fmtM(b.ev.space.dead * b.cs * b.cs)} → ${fmtM(a.ev.space.dead * a.cs * a.cs)} m²`;
    }
    G.textAlign = 'right';
    if (big) { G.fillStyle = main.shut.length ? '#fcd34d' : good ? '#86efac' : '#fca5a5'; G.font = '700 28px Segoe UI, Arial, sans-serif'; G.fillText(big, W - M, 42); }
    G.fillStyle = '#d1d5db'; G.font = '14px Segoe UI, Arial, sans-serif';
    if (jobsDiffer) { G.fillStyle = '#fcd34d'; G.fillText('The jobs differ, so the walking totals aren’t like for like.', W - M, 68, W * 0.44); if (!big) G.fillText(small, W - M, 42, W * 0.44); }
    else G.fillText(small, W - M, 68, W * 0.44);
    G.textAlign = 'left';
  }
  // panels
  const y0 = HEAD + 20;
  let x = Math.round((W - totalW) / 2);
  for (const p of panels) p.run(() => {
    const { pw, px, bb } = p, cs = p.cs, a2 = cs * cs;
    G.fillStyle = '#111827'; G.font = '700 18px Segoe UI, Arial, sans-serif';
    G.fillText((p.role ? p.role + ': ' : '') + p.label, x, y0 + 20, pw);
    G.fillStyle = '#4b5563'; G.font = '14px Segoe UI, Arial, sans-serif';
    const pe = p.ev, L = pe.space.largest;
    let st = p.total != null ? `${fmtM(p.total * cs)} m walking per shift` : p.jobsLeftOut ? 'Walking figures left out: see the foot of the sheet' : state.jobs.length ? 'Walking not measurable (unplaced or blocked objects)' : noWalkWords() ? '' : 'No jobs';
    if (p.total != null && pe.hasWalk) st += ` · ${onPct(pe)} on walkways (${fmtM(pe.offTotal * cs)} m off)`;
    if (p.total != null && pe.dangTotal > 1e-9) st += ` · ${fmtM(pe.dangTotal * cs)} m through exclusion zones`;
    let st2 = `Largest clear area ${L.area ? `${fmtM(L.w * cs)} × ${fmtM(L.h * cs)} m (${fmtM(L.area * a2)} m²)` : '–'} · gaps too narrow to use ${fmtM(pe.space.dead * a2)} m²` + (pe.space.usedPct >= 0.005 ? ` · floor used ${Math.round(pe.space.usedPct * 100)}%` : '');
    if (pe.rulesBroken) st2 += ` · ${pe.rulesBroken} rule${pe.rulesBroken > 1 ? 's' : ''} not met`;
    // the figures go by whole squares. What only shares a square with something, at its true size or angle, does fit
    // Room to work and reach are counted on their own
    const wrong = pe.invalid.length ? new Set(errorsOf(checkLayout(p.map)).filter(i => !/access/.test(i.code)).flatMap(i => i.ids)) : null, unfit = pe.invalid.filter(i => wrong.has(pe.P.ids[i])).length;
    if (unfit) st2 += ` · ${unfit} ${unfit > 1 ? 'things do' : 'thing does'} not fit`;
    if (cantReach(pe)) st2 += ` · ${cantReach(pe)} can’t be reached`;
    if (st) G.fillText(st, x, y0 + 40, pw);
    G.fillText(st2, x, y0 + (st ? 58 : 40), pw);
    if (p.shut.length) { G.fillStyle = '#b91c1c'; G.font = '600 14px Segoe UI, Arial, sans-serif'; G.fillText('To sort out first: ' + p.shut[0] + (p.shut.length > 1 ? ` And ${p.shut.length - 1} more.` : ''), x, y0 + 76, pw); }
    G.save(); G.translate(x, y0 + PT); G.beginPath(); G.rect(0, 0, pw, p.ph); G.clip(); G.translate(-bb.x0 * px, -bb.y0 * px);
    drawScene(G, px, { items: itemsFor(p.map, false), ev: p.ev, paths: o.paths, zones: o.zones, grid: o.grid, plan: o.plan, clear: o.clear, narrow: o.narrow, guides: o.guides, traffic: o.routes ? 'full' : undefined });
    if (o.gaps) drawGaps(G, px, itemsFor(p.map, false));
    G.restore();
    if (o.sizes) drawRoomSize(G, x, y0 + PT, px, bb);
    G.strokeStyle = '#9ca3af'; G.lineWidth = 1; G.strokeRect(x + 0.5, y0 + PT + 0.5, pw - 1, p.ph - 1);
    scaleBar(G, x, y0 + PT + p.ph + 22, px, pw);
    x += pw + GAP;
  });
  let y = y0 + PT + ph + SB;
  if (changes) { changes.draw(G, M, y); y += changes.h; }
  if (legend) { legend.draw(G, M, y + 8, W - 2 * M); y += legend.h + 16; }
  for (const t of tables) { drawSizeTable(G, M, y + 4, W - 2 * M, t.rows, t.head, o.gaps); y += t.h; }
  G.fillStyle = '#9ca3af'; G.font = '11px Segoe UI, Arial, sans-serif'; G.textAlign = 'left';
  G.fillText('Made with the Layout Planner.' + (noWalkWords() ? '' : ' Walking distances follow walkable paths between working spaces and round the things in the way, weighted by job frequency.'), M, H - 14);
  return c;
}
// The "What changed" list, in two columns. Long lines wrap rather than being squeezed
function changeBlock(lines, w, M) {
  const RH = 19, col = (w - 24) / 2;
  M.font = '13px Segoe UI, Arial, sans-serif';
  const rows = [];
  for (const line of lines) {
    let row = '• ';
    for (const word of line.split(' ')) {
      const next = row.trim() === '•' ? row + word : row + ' ' + word;
      if (M.measureText(next).width > col && row.trim() !== '•') { rows.push(row); row = '   ' + word; } else row = next;
    }
    rows.push(row);
  }
  // down the first column then the second, breaking only between lines
  let half = Math.ceil(rows.length / 2);
  while (half < rows.length && !rows[half].startsWith('•')) half++;
  const h = 34 + Math.max(half, 1) * RH;
  return { h, rows, draw(G, x, y) {
    G.textBaseline = 'middle'; G.textAlign = 'left';
    G.fillStyle = '#4b5563'; G.font = '700 12px Segoe UI, Arial, sans-serif';
    G.fillText('WHAT CHANGED (Before → After)', x, y + 8);
    G.fillStyle = '#111827'; G.font = '13px Segoe UI, Arial, sans-serif';
    rows.forEach((r, i) => G.fillText(r, x + (i < half ? 0 : col + 24), y + 30 + (i < half ? i : i - half) * RH, col));
    G.textBaseline = 'alphabetic';
  } };
}
// Problems that don't stop the figures, but make "Everything fits" wrong
function otherProblems(ev) {
  const n = ev.rulesBroken, far = ev.unreachable.length, lost = ev.lostAreas.map(a => `‘${a.name}’`);
  return [n && `${n} placement rule${n > 1 ? 's are' : ' is'} not met`, far && `${far} object${far > 1 ? 's' : ''} can’t be reached`, lost.length && `${andList(lost)} can’t be reached`].filter(Boolean).join(' and ');
}
// what is inside buildings is a choice of the sheet's own, whatever View shows on the screen
function composeExport(o) {
  sheetInside = o.sheet !== 'traffic' && !!o.within;
  try { return composeSheet(o); } finally { sheetInside = null; }
}
function composeSheet(o) {
  if (o.sheet === 'traffic') return composeTraffic(o);
  const keys = o.before && o.before !== o.main ? [o.before, o.main] : [o.main];
  const found = keys.map(k => mapIssues(k)), all = found.flat();
  const issues = errorsOf(all).length ? all : [];
  // exclusion zones on walkways don't spoil the figures, but the sheet says so
  const zones = found.map(list => list.filter(i => i.code === 'danger-walk').length);
  const sayZones = n => n ? `${n} exclusion zone${n > 1 ? 's cover' : ' covers'} a walkway or keep-clear area` : 'no exclusion zone covers a walkway or keep-clear area';
  const warning = !zones.some(n => n) ? ''
    : zones.length > 1 ? `Before: ${sayZones(zones[0])}. After: ${sayZones(zones[1])}.` : `${sayZones(zones[0])}. Sort this out before using the layout.`;
  const other = otherProblems(atKey(o.main, evalFor));   // of the last picture: the plan itself
  const stale = 'The objects or jobs have changed since a layout was saved, so the walking figures are left out.';
  const changed = keys.some(k => {
    if (!k.startsWith('snap:')) return false;
    const sn = state.snapshots.find(s => 'snap:' + s.id === k);
    return sn?.v8meta && !sn.kept && !sameModel(sn.v8meta);
  });
  // no walking figures, and no percentage, against a baseline that can't be trusted
  const base = composeExportBase({ ...o, noComparison: !!(issues.length || changed) });
  const out = document.createElement('canvas');
  out.width = base.width;
  out.height = base.height + 70;
  const G = out.getContext('2d');
  G.drawImage(base, 0, 0);
  const asideItems = atKey(o.main, map => state.instances.filter(i => !map[i.id] && typeOf(i))), aside = asideItems.length;
  const alert = issues.length || warning || other;
  G.fillStyle = alert ? '#fff7ed' : '#f1f5f9';
  G.fillRect(0, base.height, out.width, 70);
  G.fillStyle = alert ? '#9a3412' : '#334155';
  G.font = 'bold 15px Arial';
  G.fillText(
    issues.length
      ? `Draft · ${issues.length} thing${issues.length > 1 ? 's' : ''} to fix${state.jobs.length ? ', so the walking figures are left out' : ''}.`
      : [other && other + '.', warning].filter(Boolean).join(' ') || (changed ? stale : `Everything ${aside ? 'shown ' : ''}fits on the drawing. Check real sizes and site rules.`),
    24,
    base.height + 27,
  );
  G.font = '12px Arial';
  G.fillText((!issues.length && (warning || other) && changed ? stale + ' ' : '') + 'A planning aid, not a safety check. ' + (aside ? `Left out because ${aside > 1 ? 'they are' : 'it is'} put aside: ${listNames(asideItems)}.` : 'Objects that are put aside are not shown.'), 24, base.height + 50);
  return out;
}

function scaleBar(G, x, y, px, maxW) {
  const cs = state.grid.cellSize, per = px / cs;
  let L = 0.5;
  for (const v of [0.5, 1, 2, 5, 10, 20, 50, 100]) if (v * per <= maxW * 0.3) L = v;
  const len = L * per;
  G.strokeStyle = '#111827'; G.lineWidth = 2;
  G.beginPath(); G.moveTo(x, y - 5); G.lineTo(x, y + 5); G.moveTo(x, y); G.lineTo(x + len, y); G.moveTo(x + len, y - 5); G.lineTo(x + len, y + 5); G.stroke();
  G.fillStyle = '#111827'; G.font = '12px Segoe UI, Arial, sans-serif'; G.textBaseline = 'middle'; G.textAlign = 'left';
  G.fillText(`${L} m`, x + len + 8, y + 1);
  G.textBaseline = 'alphabetic';
}
function buildLegend(panels, jobsDiffer, narrow = true) {
  const RH = 22, two = panels.length > 1, main = panels[panels.length - 1], others = panels.slice(0, -1);
  // everything on either side, the side being shown first
  const union = pick => [...new Map([main, ...others].flatMap(p => pick(p)).reverse().map(x => [x.id, x])).values()].reverse();
  const order = pick => { const all = union(pick), mine = pick(main).map(x => x.id); return [...mine.map(id => all.find(x => x.id === id)), ...all.filter(x => !mine.includes(x.id))]; };
  const jobs = order(p => p.jobs).map(j => ({ j, vals: panels.map(p => { const k = p.jobs.findIndex(x => x.id === j.id); return k < 0 ? null : { v: p.ev.jobs[k], cs: p.cs }; }) }));
  const objs = order(p => p.types.filter(t => t.qty > 0)).map(t => {
    const was = two && panels[0].types.find(x => x.id === t.id && x.qty > 0), here = main.types.some(x => x.id === t.id && x.qty > 0);
    return { t, qty: !here ? `×${t.qty} (before only)` : was && was.qty !== t.qty ? `×${was.qty} → ×${t.qty}` : `×${t.qty}` };
  });
  const zones = order(p => p.zones), any = k => panels.some(p => p[k]);
  const key = [['wall', 'Wall / blocked'], ['clear', 'Keep clear'], ['wallside', 'Against-wall edge']];
  if (panels.some(p => p.fences)) key.splice(1, 0, ['fence', 'Fence']);
  const hw = any('walk'), anyDanger = any('danger');
  if (hw) key.push(['walk', 'Green walkway']);
  if (anyDanger) key.push(['danger', 'Exclusion zone']);
  if (any('room')) key.push(['room', 'Space to keep clear']);
  if (narrow && any('narrow')) key.push(['narrow', `Too narrow to walk (< ${fmtM(main.narrowM)} m)`]);
  if (!noWalkWords()) key.push(['path', 'Walking path (thicker = more often)']);
  if (any('offdash')) key.push(['offdash', 'Off walkway (dashed)']);
  if (anyDanger) key.push(['dangpath', 'Through exclusion zone (red dashed)']);
  const zk = zones.length + key.length + (zones.length ? 1 : 0);
  const rows = Math.max(jobs.length, objs.length, zk, 1);
  const h = 30 + rows * RH;
  const draw = (G, x, y, w) => {
    const cw = [w * 0.42, w * 0.31, w * 0.27];
    const cx = [x, x + cw[0], x + cw[0] + cw[1]];
    G.fillStyle = '#f9fafb'; G.fillRect(x - 12, y - 8, w + 24, h + 8);
    G.textBaseline = 'middle'; G.textAlign = 'left';
    G.fillStyle = '#6b7280'; G.font = '700 12px Segoe UI, Arial, sans-serif';
    if (!noWalkWords()) G.fillText(two ? `JOBS (m per shift, before → after${jobsDiffer ? '; the jobs differ' : ''})` : 'JOBS (m per shift)', cx[0], y + 8);
    G.fillText('OBJECTS', cx[1], y + 8);
    G.fillText(zones.length ? 'AREAS & KEY' : 'KEY', cx[2], y + 8);
    G.font = '13px Segoe UI, Arial, sans-serif';
    jobs.forEach((r, i) => {
      const yy = y + 30 + i * RH;
      G.strokeStyle = r.j.color; G.lineWidth = 4; G.lineCap = 'round'; G.beginPath(); G.moveTo(cx[0], yy); G.lineTo(cx[0] + 20, yy); G.stroke(); G.lineCap = 'butt';
      G.fillStyle = '#111827'; G.fillText(`${r.j.name}  ${oftenWords(r.j)}`, cx[0] + 28, yy, cw[0] - (hw ? (two ? 270 : 170) : 170));
      const txt = r.vals.map(x => { const v = x && x.v; return v && v.total !== undefined ? fmtM(v.total * x.cs) + ' m' + (hw ? ` (${fmtM(v.offTotal * x.cs)} off)` : '') + (v.dang > 1e-9 ? ` ⚠${fmtM(v.dangTotal * x.cs)}` : '') : '–'; }).join(' → ');
      G.textAlign = 'right'; G.fillStyle = '#374151'; G.fillText(txt, cx[0] + cw[0] - 20, yy); G.textAlign = 'left';
    });
    objs.forEach(({ t, qty }, i) => {
      const yy = y + 30 + i * RH, z = zones.find(z => z.id === t.zoneId);
      G.fillStyle = t.color; G.fillRect(cx[1], yy - 7, 14, 14);
      if ((t.wall || []).length) { G.fillStyle = '#111827'; G.fillRect(cx[1], yy - 7, 14, 3); }
      G.fillStyle = '#111827';
      let s = `${t.name} ${qty}`;
      if (z) s += ` · ${t.zoneStrict ? 'in' : 'prefers'} ${z.name}`;
      G.fillText(s, cx[1] + 22, yy, cw[1] - 30);
    });
    let i = 0;
    zones.forEach(z => {
      const yy = y + 30 + (i++) * RH;
      G.globalAlpha = 0.25; G.fillStyle = z.color; G.fillRect(cx[2], yy - 7, 14, 14); G.globalAlpha = 1;
      G.strokeStyle = z.color; G.lineWidth = 2; G.strokeRect(cx[2] + 1, yy - 6, 12, 12);
      G.fillStyle = '#111827'; G.fillText(z.name, cx[2] + 22, yy, cw[2] - 30);
    });
    if (zones.length) i++;
    key.forEach(([kd, label]) => {
      const yy = y + 30 + (i++) * RH;
      if (kd === 'fence') fenceMark(G, cx[2], yy, 14);
      else if (kd === 'wall') { G.fillStyle = '#4b5563'; G.fillRect(cx[2], yy - 7, 14, 14); }
      else if (kd === 'clear' || kd === 'narrow') { G.fillStyle = patternFor(G, kd); G.fillRect(cx[2], yy - 7, 14, 14); G.strokeStyle = '#d1d5db'; G.lineWidth = 1; G.strokeRect(cx[2] + 0.5, yy - 6.5, 13, 13); }
      else if (kd === 'wallside') { G.fillStyle = '#e07a5f'; G.fillRect(cx[2], yy - 4, 14, 10); G.fillStyle = '#111827'; G.fillRect(cx[2], yy - 7, 14, 4); }
      else if (kd === 'walk') { G.fillStyle = '#bbf7d0'; G.fillRect(cx[2], yy - 7, 14, 14); G.strokeStyle = '#16a34a'; G.lineWidth = 1.5; G.strokeRect(cx[2] + 0.75, yy - 6.25, 12.5, 12.5); }
      else if (kd === 'danger') { G.fillStyle = patternFor(G, 'danger'); G.fillRect(cx[2], yy - 7, 14, 14); G.strokeStyle = '#dc2626'; G.lineWidth = 1.5; G.setLineDash([3, 2]); G.strokeRect(cx[2] + 0.75, yy - 6.25, 12.5, 12.5); G.setLineDash([]); }
      else if (kd === 'room') { G.fillStyle = ROOM_FILL; G.fillRect(cx[2], yy - 7, 14, 14); G.strokeStyle = ROOM_LINE; G.lineWidth = 1.5; G.setLineDash([3, 2]); G.strokeRect(cx[2] + 0.75, yy - 6.25, 12.5, 12.5); G.setLineDash([]); }
      else if (kd === 'offdash' || kd === 'dangpath') { G.strokeStyle = kd === 'offdash' ? '#e11d48' : '#dc2626'; G.lineWidth = 3; G.setLineDash([5, 4]); G.beginPath(); G.moveTo(cx[2], yy); G.lineTo(cx[2] + 16, yy); G.stroke(); G.setLineDash([]); }
      else { G.strokeStyle = '#e11d48'; G.lineWidth = 3; G.beginPath(); G.moveTo(cx[2], yy + 4); G.lineTo(cx[2] + 7, yy + 4); G.lineTo(cx[2] + 7, yy - 4); G.lineTo(cx[2] + 13, yy - 4); G.stroke(); }
      G.fillStyle = '#111827'; G.fillText(label, cx[2] + 22, yy, cw[2] - 30);
    });
    G.textBaseline = 'alphabetic';
  };
  return { h, draw };
}
function downloadPNG() {
  const o = exportOpts(), name = ($('#exTitle').value || state.name || 'Layout').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_');
  if (o.sheet === 'traffic') return downloadPlan(name);
  savePicture(composeExport(o), name);
}
function savePicture(c, name) {
  c.toBlob(b => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = name + '.png';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    toast('Downloaded ' + a.download);
  }, 'image/png');
}
function printExport() {
  if (exportOpts().sheet === 'traffic') return printPlan();
  printPicture(composeExport(exportOpts()));
}
function printPicture(c) {
  clearPrintPages();
  const img = $('#printImg');
  img.onload = () => { img.onload = null; setTimeout(() => window.print(), 50); };
  img.src = c.toDataURL('image/png');
}
/* ---------- sizes and gaps on the sheet. Both can be switched off, which leaves the sheet as it was ---------- */
const FLOORISH = v => v === 1 || v === 3 || v === 4;
// a ‘Before’ the person saved themselves: not one the planner or an example saved for them
const autoSaved = sn => /^Before optimise/.test(sn.name);
const ownBefore = sn => /before/i.test(sn.name) && !autoSaved(sn) && sn.name !== 'Current state (before 5S)';
const whenText = iso => { const d = new Date(iso); return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`; };

// inside the walls: the box round everything that is floor
function roomBox() {
  const { cols, cells } = state.grid;
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  cells.forEach((v, i) => { if (!FLOORISH(v)) return; const x = i % cols, y = (i - x) / cols; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  if (x1 < 0) return null;
  // a wall line takes only part of a square: the floor goes on to its face, and to the middle of a fence
  const cs = state.grid.cellSize, r = { x0, y0, x1, y1 };
  for (const l of wallLines()) {
    const up = Math.abs(l.a[0] - l.b[0]) < 1e-6, k = up ? 0 : 1, j = 1 - k, at = l.a[k] / cs, half = (l.fence ? 0 : l.t) / 2 / cs, lo = up ? 'x0' : 'y0', hi = up ? 'x1' : 'y1';
    const from = Math.min(l.a[j], l.b[j]) / cs, to = Math.max(l.a[j], l.b[j]) / cs, [c, d] = up ? [y0, y1 + 1] : [x0, x1 + 1];
    if (!up && Math.abs(l.a[1] - l.b[1]) > 1e-6 || to <= c || from >= d) continue;
    const was = { x0, y0, x1, y1 }, face0 = at + half, face1 = at - half;
    if (face0 < was[lo] && face0 > was[lo] - 1.001) r[lo] = Math.min(r[lo], face0);
    if (face1 > was[hi] + 1 && face1 < was[hi] + 2.001) r[hi] = Math.max(r[hi], face1 - 1);
  }
  return r;
}
// one row for each kind of object: its size, how many are drawn, and how many are put aside
function sizeRows(map) {
  const cs = state.grid.cellSize, drawn = instList(map).filter(i => map[i.id]);
  return state.types.map(t => {
    const on = drawn.filter(i => i.typeId === t.id).length, aside = state.instances.filter(i => i.typeId === t.id && !map[i.id]).length;
    if (!on && !aside) return null;
    const s = realSize(t), w = Math.max(...t.cells.map(c => c[0])) - Math.min(...t.cells.map(c => c[0])) + 1,
      d = Math.max(...t.cells.map(c => c[1])) - Math.min(...t.cells.map(c => c[1])) + 1;
    let size = s ? sizeText(s.w, s.d) : sizeText(w * cs, d * cs) + (t.cells.length === w * d ? '' : ' overall');
    if (t.placement === 'wall') size = `${fmtSize(s ? s.w : w * cs)} m wide`;
    return { name: t.name, color: t.color, size, on, aside };
  }).filter(Boolean);
}
const SIZE_COLS = 3, SIZE_ROW = 20;
const sizeTableHeight = rows => 52 + Math.ceil(rows.length / SIZE_COLS) * SIZE_ROW;
function drawSizeTable(G, x, y, w, rows, heading, gaps) {
  const col = w / SIZE_COLS;
  G.textBaseline = 'middle'; G.textAlign = 'left';
  G.fillStyle = '#4b5563'; G.font = '700 12px Segoe UI, Arial, sans-serif';
  G.fillText(heading, x, y + 6);
  rows.forEach((r, i) => {
    const cx = x + (i % SIZE_COLS) * col, cy = y + 28 + Math.floor(i / SIZE_COLS) * SIZE_ROW;
    G.fillStyle = r.color; G.fillRect(cx, cy - 6, 12, 12); G.strokeStyle = '#111827'; G.lineWidth = 1; G.strokeRect(cx + 0.5, cy - 5.5, 11, 11);
    G.fillStyle = '#111827'; G.font = '13px Segoe UI, Arial, sans-serif';
    G.textAlign = 'left'; G.fillText(r.name, cx + 18, cy, col * 0.42);
    G.fillText(r.size, cx + 24 + col * 0.42, cy, col * 0.32);
    G.textAlign = 'right'; G.fillText(`×${r.on}` + (r.aside ? ` (+${r.aside} put aside)` : ''), cx + col - 16, cy, col * 0.26 - 24);
  });
  G.textAlign = 'left'; G.fillStyle = '#4b5563'; G.font = '12px Segoe UI, Arial, sans-serif';
  G.fillText('Sizes are width × depth, and things are drawn at that size.' + (gaps ? ' Gaps are measured between the things themselves.' : ''), x, y + 34 + Math.ceil(rows.length / SIZE_COLS) * SIZE_ROW, w);
  G.textBaseline = 'alphabetic';
}
// the room's overall length above its picture, and width down the left
function drawRoomSize(G, x, y, px, bb) {
  const r = roomBox(); if (!r) return;
  const cs = state.grid.cellSize, a = x + (r.x0 - bb.x0) * px, b = x + (r.x1 + 1 - bb.x0) * px, c = y + (r.y0 - bb.y0) * px, d = y + (r.y1 + 1 - bb.y0) * px;
  const ty = y - 8, lx = x - 9;
  G.strokeStyle = '#111827'; G.lineWidth = 1.5;
  G.beginPath();
  G.moveTo(a, ty); G.lineTo(b, ty); G.moveTo(a, ty - 5); G.lineTo(a, ty + 5); G.moveTo(b, ty - 5); G.lineTo(b, ty + 5);
  G.moveTo(lx, c); G.lineTo(lx, d); G.moveTo(lx - 5, c); G.lineTo(lx + 5, c); G.moveTo(lx - 5, d); G.lineTo(lx + 5, d);
  G.stroke();
  G.fillStyle = '#111827'; G.font = '700 13px Segoe UI, Arial, sans-serif'; G.textAlign = 'center'; G.textBaseline = 'alphabetic';
  G.fillText(`${fmtSize((r.x1 - r.x0 + 1) * cs)} m`, (a + b) / 2, ty - 5);
  G.save(); G.translate(lx - 6, (c + d) / 2); G.rotate(-Math.PI / 2); G.fillText(`${fmtSize((r.y1 - r.y0 + 1) * cs)} m`, 0, 0); G.restore();
  G.textAlign = 'left';
}

// The clear distance from each side of each object to the next thing that way: a wall, the edge of the floor
// or another object. From the things themselves, not their squares. Openings in walls are part of the wall.
const GAP_MAX_M = 3;
function gapMap(items) {
  const { cols, rows, cells } = state.grid, solid = items.filter(o => o.t.placement !== 'wall' && !o.t.door).map(o => ({ ...o, boxes: bodyBoxes(o) }));
  return { solid, shut: (x, y) => x < 0 || y < 0 || x >= cols || y >= rows || !FLOORISH(cells[y * cols + x]) };
}
/* The gap on each side of one thing, in squares: { across, way, n, from, lines }. n is how wide it is and `from` where it starts. `lines` are
   the rows (or columns) it is that wide on: each is where to draw it, half a square up, so a whole row is its own number */
function gapsBeside(me, solid, shut) {
  const cs = state.grid.cellSize, most = GAP_MAX_M / cs, near = 1e-6, out = [];
  for (const [across, way] of [[true, -1], [true, 1], [false, -1], [false, 1]]) {
    const u = across ? 0 : 1, v = 1 - u, edge = new Map();   // along the gap, and across it. For each row of the object, its outermost edge that way
    for (const b of me.boxes) for (let line = Math.floor(b[v] + near); line < b[v + 2] - near; line++) {
      const at = way > 0 ? b[u + 2] : b[u], lo = Math.max(b[v], line), hi = Math.min(b[v + 2], line + 1), was = edge.get(line);
      if (!was || (at - was.at) * way > near) edge.set(line, { at, lo, hi });
      else if (Math.abs(at - was.at) <= near) { was.lo = Math.min(was.lo, lo); was.hi = Math.max(was.hi, hi); }
    }
    let best = most, lines = [];
    for (const [line, { at, lo, hi }] of edge) {
      // the floor stops at the first square that is not floor
      let k = way > 0 ? Math.floor(at + near) : Math.ceil(at - near) - 1;
      while (Math.abs((way > 0 ? k : k + 1) - at) < best + 1 && !shut(across ? k : line, across ? line : k)) k += way;
      let n = Math.max(0, ((way > 0 ? k : k + 1) - at) * way), mid = (lo + hi) / 2;
      for (const o of solid) if (o.it !== me.it) for (const b of o.boxes) {
        const p = Math.max(lo, b[v]), q = Math.min(hi, b[v + 2]), d = way > 0 ? b[u] - at : at - b[u + 2];
        if (q - p <= near || d >= n || (way > 0 ? b[u + 2] : -b[u]) <= at * way + near) continue;
        n = Math.max(0, d); mid = (p + q) / 2;
      }
      if (n < best - near) { best = n; lines = []; }
      if (n < best + near) lines.push({ line: Math.round((mid - 0.5) * 1e6) / 1e6, at });
    }
    if (best * cs < 0.005 || best >= most - near || !lines.length) continue;
    const start = l => (way > 0 ? l.at : l.at - best), from = start(lines[0]);
    out.push({ across, way, n: Math.round(best * 1e6) / 1e6, m: Math.round(best * cs * 1e6) / 1e6, from: Math.round(from * 1e6) / 1e6, lines: lines.filter(l => Math.abs(start(l) - from) < near).map(l => l.line).sort((a, b) => a - b) });
  }
  return out;
}
function findGaps(items) {
  const { solid, shut } = gapMap(items), found = new Map(), row = l => Math.floor(l + 0.5 + 1e-6);
  for (const o of solid) for (const { across, from, n, m, lines } of gapsBeside(o, solid, shut)) {
    const id = `${across ? 'h' : 'v'}:${from.toFixed(4)}:${n.toFixed(4)}:`, rows = lines.map(row);
    // the same space seen from the object on the other side is one gap
    if (![...found.keys()].some(k => k.startsWith(id) && found.get(k).lines.some(l => rows.includes(row(l))))) found.set(id + lines[0], { across, from, n, m, lines });
  }
  return [...found.values()].sort((a, b) => a.m - b.m || a.from - b.from || a.lines[0] - b.lines[0]);
}
// Draws the gaps over a picture whose top left square is (0, 0) at x, y. The smallest go first, and one whose
// number has no clear space to sit in, or would run into another, is left out. Returns those drawn
function drawGaps(G, px, items) {
  const { solid, shut } = gapMap(items), used = [], drawn = [];
  const hits = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const clear = box => {
    for (let y = Math.floor((box.y + 1) / px); y <= Math.floor((box.y + box.h - 1) / px); y++)
      for (let x = Math.floor((box.x + 1) / px); x <= Math.floor((box.x + box.w - 1) / px); x++) if (shut(x, y)) return false;
    if (solid.some(o => o.boxes.some(([a, b, c, d]) => a * px <= box.x + box.w - 1 && c * px > box.x + 1 && b * px <= box.y + box.h - 1 && d * px > box.y + 1))) return false;
    return !used.some(u => hits(u, box));
  };
  G.save();
  G.font = '700 12px Segoe UI, Arial, sans-serif'; G.textAlign = 'center'; G.textBaseline = 'middle';
  for (const g of findGaps(items)) {
    const text = `${fmtSize(g.m)} m`, long = Math.ceil(G.measureText(text).width) + 6, short = 15;
    const mid = (g.lines[0] + g.lines[g.lines.length - 1]) / 2;
    let at = null;
    for (const line of [...g.lines].sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))) {
      const u = (g.from + g.n / 2) * px, v = (line + 0.5) * px;
      const a = g.from * px, b = (g.from + g.n) * px;
      const rule = g.across ? { x: a, y: v - 1, w: b - a, h: 2 } : { x: v - 1, y: a, w: 2, h: b - a };
      if (used.some(o => hits(o, rule))) continue;
      // upright across a narrow gap when flat would not fit
      for (const turned of g.across ? [false, true] : [false]) {
        const w = turned ? short : long, h = turned ? long : short;
        const box = g.across ? { x: u - w / 2, y: v - h / 2, w, h } : { x: v - w / 2, y: u - h / 2, w, h };
        if ((g.across ? w : h) + 4 <= b - a && clear(box)) { at = { box, turned, a, b, v }; break; }
      }
      if (at) break;
    }
    if (!at) continue;
    const { box, turned, a, b, v } = at, t = Math.min(4, markPx(px) / 2);
    G.strokeStyle = '#111827'; G.lineWidth = 1;
    G.beginPath();
    if (g.across) { G.moveTo(a, v); G.lineTo(b, v); G.moveTo(a + 0.5, v - t); G.lineTo(a + 0.5, v + t); G.moveTo(b - 0.5, v - t); G.lineTo(b - 0.5, v + t); }
    else { G.moveTo(v, a); G.lineTo(v, b); G.moveTo(v - t, a + 0.5); G.lineTo(v + t, a + 0.5); G.moveTo(v - t, b - 0.5); G.lineTo(v + t, b - 0.5); }
    G.stroke();
    G.fillStyle = '#fff'; G.fillRect(box.x, box.y, box.w, box.h);
    G.fillStyle = '#111827';
    G.save(); G.translate(box.x + box.w / 2, box.y + box.h / 2); if (turned) G.rotate(-Math.PI / 2); G.fillText(text, 0, 1); G.restore();
    used.push(box, g.across ? { x: a, y: v - 1, w: b - a, h: 2 } : { x: v - 1, y: a, w: 2, h: b - a });
    drawn.push({ ...g, text, box });
  }
  G.restore();
  return drawn;
}
// Shown in the Share window before anything is downloaded: why a sheet will be a rough draft
function exportWarning(o) {
  const out = [], two = o.before && o.before !== o.main;
  const things = k => errorsOf(mapIssues(k)).length, many = n => `${n} thing${n > 1 ? 's' : ''} to fix`;
  const a = two ? things(o.before) : 0, b = things(o.main);
  if (a) out.push(`The ‘Before’ has ${many(a)}.`);
  if (b) out.push(`This layout has ${many(b)}.`);
  const stale = [o.main, ...(two ? [o.before] : [])].some(k => { const sn = state.snapshots.find(s => 'snap:' + s.id === k); return sn?.v8meta && !sn.kept && !sameModel(sn.v8meta); });
  if (a || b) out.push('The sheet will be marked as a rough draft' + (state.jobs.length ? ', without walking figures.' : '.'));
  else if (stale) out.push('The objects or jobs have changed since a layout was saved, so the sheet leaves out the walking figures.');
  return out.join(' ');
}
