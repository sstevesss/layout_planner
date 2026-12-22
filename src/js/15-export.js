/* ---------- export / print ---------- */
function exportSources() {
  const o = [{ key: 'current', label: 'Current layout' }];
  if (ui.results && !resultsStale()) ui.results.list.forEach((r, i) => o.push({ key: 'opt:' + i, label: 'Option ' + (i + 1) }));
  state.snapshots.forEach(sn => o.push({ key: 'snap:' + sn.id, label: 'Saved: ' + sn.name }));
  return o;
}
function mapFor(key) {
  if (key === 'current') return currentMap();
  if (key.startsWith('opt:')) return resultMap(+key.slice(4));
  const sn = state.snapshots.find(x => 'snap:' + x.id === key);
  return sn ? snapMap(sn) : {};
}
const labelFor = key => (exportSources().find(o => o.key === key) || { label: key }).label.replace(/^Saved: /, '');
function contentBBox() {
  const { cols, rows, cells } = state.grid;
  let x0 = cols, y0 = rows, x1 = -1, y1 = -1;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (cells[y * cols + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return { x0: 0, y0: 0, x1: cols - 1, y1: rows - 1 };
  return { x0: Math.max(0, x0 - 1), y0: Math.max(0, y0 - 1), x1: Math.min(cols - 1, x1 + 1), y1: Math.min(rows - 1, y1 + 1) };
}
function openExport() {
  if (ui.bgTool) setBgTool(null);
  const src = exportSources();
  const opt = (sel) => src.map(o => `<option value="${o.key}" ${o.key === sel ? 'selected' : ''}>${esc(o.label)}</option>`).join('');
  let main = 'current';
  if (ui.preview && ui.preview.kind === 'opt') main = 'opt:' + ui.preview.idx;
  const befores = state.snapshots.filter(sn => mapKey(snapMap(sn)) !== mapKey(mapFor(main)));
  const before = befores.length ? 'snap:' + befores[befores.length - 1].id : '';
  $('#exMain').innerHTML = opt(main);
  $('#exBefore').innerHTML = '<option value="">Nothing (single layout)</option>' + opt(before);
  $('#exTitle').value = state.name;
  $('#exPlan').disabled = !state.bg; $('#exPlan').checked = !!state.bg && ui.showPlan;
  openModal('#expModal');
  updateExportPreview();
}
function exportOpts() {
  return { main: $('#exMain').value, before: $('#exBefore').value || null, title: $('#exTitle').value.trim() || state.name,
    paths: $('#exPaths').checked, zones: $('#exZones').checked, grid: $('#exGrid').checked, plan: $('#exPlan').checked, legend: $('#exLegend').checked, clear: $('#exClear').checked };
}
let exTimer = null;
function updateExportPreview() {
  clearTimeout(exTimer);
  exTimer = setTimeout(() => {
    const o = exportOpts();
    if (o.before === o.main) { $('#exInfo').innerHTML = '<span class="amber">“Compare with” is the same layout. Pick another, or choose Nothing.</span>'; }
    const c = composeExport(o), p = $('#exPrev');
    p.width = c.width; p.height = c.height;
    p.getContext('2d').drawImage(c, 0, 0);
    if (o.before !== o.main) $('#exInfo').textContent = `${c.width} × ${c.height} px · prints landscape on one page`;
    ui.lastExport = c;
  }, 60);
}
function composeExportBase(o) {
  const cs = state.grid.cellSize, keys = o.before && o.before !== o.main ? [o.before, o.main] : [o.main];
  const panels = keys.map((k, i) => { const map = mapFor(k), ev = evalFor(map); return { key: k, map, ev, label: labelFor(k), role: keys.length > 1 ? (i ? 'After' : 'Before') : '', total: measurable(ev) ? ev.total : null }; });
  const bb = contentBBox(), bw = bb.x1 - bb.x0 + 1, bh = bb.y1 - bb.y0 + 1;
  const px = Math.max(6, Math.min(40, Math.floor((keys.length > 1 ? 820 : 1400) / bw)));
  const pw = bw * px, ph = bh * px, M = 36, GAP = 40, HEAD = 88, PT = 72, SB = 40;
  const W = Math.max(1100, M * 2 + pw * keys.length + GAP * (keys.length - 1));
  const tmp = document.createElement('canvas').getContext('2d');
  const legend = o.legend ? buildLegend(panels, tmp) : null;
  const H = HEAD + 20 + PT + ph + SB + (legend ? legend.h + 16 : 0) + 34;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const G = c.getContext('2d');
  G.fillStyle = '#fff'; G.fillRect(0, 0, W, H);
  // header
  G.fillStyle = '#1f2937'; G.fillRect(0, 0, W, HEAD);
  G.fillStyle = '#f5b400'; G.fillRect(0, HEAD - 5, W, 5);
  G.textBaseline = 'alphabetic'; G.textAlign = 'left';
  G.fillStyle = '#fff'; G.font = '700 26px Segoe UI, Arial, sans-serif'; G.fillText(o.title, M, 42);
  G.fillStyle = '#d1d5db'; G.font = '14px Segoe UI, Arial, sans-serif';
  const k = walkK();
  const hw = panels[0].ev.hasWalk, lvl = walkLevel();
  G.fillText(`5S layout · ${new Date().toLocaleDateString()} · 1 grid cell = ${cs} m · walkways ≥ ${fmtM(k * cs)} m · ${state.settings.diagonal ? 'diagonal walking' : 'grid walking'}${hw ? ' · walkway rule: ' + WALK_LEVELS[lvl].name : ''}`, M, 68, W * 0.55);
  const a2 = cs * cs, onPct = ev => ev.total > 0 ? Math.round((1 - ev.offTotal / ev.total) * 100) + '%' : '–';
  const spaceHead = resolveGoal() === 'space' || panels.some(p => p.total == null);
  if (keys.length > 1 && !o.noComparison) {
    const [b, a] = panels;
    let big = '', small = '', good = true;
    if (!spaceHead && b.total > 0 && a.total != null) {
      const pct = (a.total - b.total) / b.total * 100;
      good = pct <= 0; big = `Walking ${pct <= 0 ? '▼' : '▲'} ${Math.abs(pct).toFixed(0)}%`;
      small = `${fmtM(b.total * cs)} m → ${fmtM(a.total * cs)} m per shift`;
      if (hw) small += ` · on walkways ${onPct(b.ev)} → ${onPct(a.ev)}`;
      if (b.ev.dangTotal > 1e-9 || a.ev.dangTotal > 1e-9) small += ` · exclusion zones ${fmtM(b.ev.dangTotal * cs)} → ${fmtM(a.ev.dangTotal * cs)} m`;
    } else {
      const c0 = b.ev.space.largest.area, c1 = a.ev.space.largest.area;
      if (c0 > 0) { const pct = (c1 - c0) / c0 * 100; good = pct >= 0; big = `Clear area ${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct).toFixed(0)}%`; }
      small = `Largest clear area ${fmtM(c0 * a2)} → ${fmtM(c1 * a2)} m² · dead space ${fmtM(b.ev.space.dead * a2)} → ${fmtM(a.ev.space.dead * a2)} m²`;
    }
    G.textAlign = 'right';
    if (big) { G.fillStyle = good ? '#86efac' : '#fca5a5'; G.font = '700 28px Segoe UI, Arial, sans-serif'; G.fillText(big, W - M, 42); }
    G.fillStyle = '#d1d5db'; G.font = '14px Segoe UI, Arial, sans-serif';
    G.fillText(small, W - M, 68, W * 0.44);
    G.textAlign = 'left';
  }
  // panels
  const totalW = pw * keys.length + GAP * (keys.length - 1), y0 = HEAD + 20;
  let x = Math.round((W - totalW) / 2);
  for (const p of panels) {
    G.fillStyle = '#111827'; G.font = '700 18px Segoe UI, Arial, sans-serif';
    G.fillText((p.role ? p.role + ': ' : '') + p.label, x, y0 + 20, pw);
    G.fillStyle = '#4b5563'; G.font = '14px Segoe UI, Arial, sans-serif';
    const pe = p.ev, L = pe.space.largest;
    let st = p.total != null ? `${fmtM(p.total * cs)} m walking per shift` : state.jobs.length ? 'Walking not measurable (unplaced or blocked objects)' : 'No jobs';
    if (p.total != null && pe.hasWalk) st += ` · ${onPct(pe)} on walkways (${fmtM(pe.offTotal * cs)} m off)`;
    if (p.total != null && pe.dangTotal > 1e-9) st += ` · ${fmtM(pe.dangTotal * cs)} m through exclusion zones`;
    let st2 = `Largest clear area ${L.area ? `${fmtM(L.w * cs)} × ${fmtM(L.h * cs)} m (${fmtM(L.area * a2)} m²)` : '–'} · dead space ${fmtM(pe.space.dead * a2)} m² · floor used ${Math.round(pe.space.usedPct * 100)}%`;
    if (pe.rulesBroken) st2 += ` · ${pe.rulesBroken} rule${pe.rulesBroken > 1 ? 's' : ''} not met`;
    if (pe.invalid.length) st2 += ` · ${pe.invalid.length} object${pe.invalid.length > 1 ? 's' : ''} no longer fit`;
    if (pe.unreachable.length) st2 += ` · ${pe.unreachable.length} can’t be reached`;
    G.fillText(st, x, y0 + 40, pw);
    G.fillText(st2, x, y0 + 58, pw);
    G.save(); G.translate(x, y0 + PT); G.beginPath(); G.rect(0, 0, pw, ph); G.clip(); G.translate(-bb.x0 * px, -bb.y0 * px);
    drawScene(G, px, { items: itemsFor(p.map, false), ev: p.ev, paths: o.paths, zones: o.zones, grid: o.grid, plan: o.plan, clear: o.clear });
    G.restore();
    G.strokeStyle = '#9ca3af'; G.lineWidth = 1; G.strokeRect(x + 0.5, y0 + PT + 0.5, pw - 1, ph - 1);
    scaleBar(G, x, y0 + PT + ph + 22, px, pw);
    x += pw + GAP;
  }
  if (legend) legend.draw(G, M, y0 + PT + ph + SB + 8, W - 2 * M);
  G.fillStyle = '#9ca3af'; G.font = '11px Segoe UI, Arial, sans-serif'; G.textAlign = 'left';
  G.fillText('Generated with the 5S Layout Planner. Walking distances follow walkable paths between operator spaces, weighted by job frequency.', M, H - 14);
  return c;
}
// Problems that don't stop the figures, but make "Everything fits" wrong
function otherProblems(ev) {
  const n = ev.rulesBroken, far = ev.unreachable.length;
  return [n && `${n} placement rule${n > 1 ? 's are' : ' is'} not met`, far && `${far} object${far > 1 ? 's' : ''} can’t be reached`].filter(Boolean).join(' and ');
}
function composeExport(o) {
  const keys = o.before && o.before !== o.main ? [o.before, o.main] : [o.main];
  const found = keys.map(k => mapIssues(k)), all = found.flat();
  const issues = errorsOf(all).length ? all : [];
  // exclusion zones on walkways don't spoil the figures, but the sheet says so
  const zones = found.map(list => list.filter(i => i.code === 'danger-walk').length);
  const sayZones = n => n ? `${n} exclusion zone${n > 1 ? 's cover' : ' covers'} a walkway or keep-clear area` : 'no exclusion zone covers a walkway or keep-clear area';
  const warning = !zones.some(n => n) ? ''
    : zones.length > 1 ? `Before: ${sayZones(zones[0])}. After: ${sayZones(zones[1])}.` : `${sayZones(zones[0])}. Sort this out before using the layout.`;
  const other = otherProblems(evalFor(mapFor(o.main)));   // of the last picture: the plan itself
  const stale = 'The objects or jobs have changed since a layout was saved, so the walking figures are left out.';
  const changed = keys.some(k => {
    if (!k.startsWith('snap:')) return false;
    const sn = state.snapshots.find(s => 'snap:' + s.id === k);
    return sn?.v8meta && !sameModel(sn.v8meta);
  });
  // The original compositor must not show a reduction percentage for a conflicting baseline.
  const saved = state.jobs;
  if (issues.length || changed) state.jobs = [];
  let base;
  try {
    base = composeExportBase({ ...o, noComparison: !!(issues.length || changed) });
  } finally {
    state.jobs = saved;
  }
  const out = document.createElement('canvas');
  out.width = base.width;
  out.height = base.height + 70;
  const G = out.getContext('2d');
  G.drawImage(base, 0, 0);
  const alert = issues.length || warning || other;
  G.fillStyle = alert ? '#fff7ed' : '#f1f5f9';
  G.fillRect(0, base.height, out.width, 70);
  G.fillStyle = alert ? '#9a3412' : '#334155';
  G.font = 'bold 15px Arial';
  G.fillText(
    issues.length
      ? `ROUGH DRAFT · ${issues.length} thing${issues.length > 1 ? 's' : ''} to fix, so the walking figures are left out.`
      : [other && other + '.', warning].filter(Boolean).join(' ') || (changed ? stale : 'Everything fits on the drawing. Check real sizes and site rules.'),
    24,
    base.height + 27,
  );
  G.font = '12px Arial';
  G.fillText((!issues.length && (warning || other) && changed ? stale + ' ' : '') + 'A planning aid, not a safety check. Objects that are put aside are not shown.', 24, base.height + 50);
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
function buildLegend(panels, M) {
  const cs = state.grid.cellSize, RH = 22, two = panels.length > 1;
  const jobs = state.jobs.map((j, k) => ({ j, vals: panels.map(p => p.ev.jobs[k]) }));
  const objs = state.types.filter(t => t.qty > 0);
  const key = [['wall', 'Wall / blocked'], ['clear', 'Keep clear'], ['wallside', 'Against-wall edge']];
  const hw = hasWalkCells(), anyDanger = state.types.some(t => t.qty > 0 && (t.danger || []).length);
  if (hw) key.push(['walk', 'Green walkway']);
  if (anyDanger) key.push(['danger', 'Exclusion zone']);
  if (state.types.some(t => t.qty > 0 && t.clear)) key.push(['room', 'Space to keep clear']);
  if (walkK() > 1 || hw) key.push(['narrow', `Too narrow to walk (< ${fmtM(walkK() * cs)} m)`]);
  key.push(['path', 'Walking path (thicker = more often)']);
  if (hw && walkLevel() > 0) key.push(['offdash', 'Off walkway (dashed)']);
  if (anyDanger) key.push(['dangpath', 'Through exclusion zone (red dashed)']);
  const zk = state.zones.length + key.length + (state.zones.length ? 1 : 0);
  const rows = Math.max(jobs.length, objs.length, zk, 1);
  const h = 30 + rows * RH;
  const draw = (G, x, y, w) => {
    const cw = [w * 0.42, w * 0.31, w * 0.27];
    const cx = [x, x + cw[0], x + cw[0] + cw[1]];
    G.fillStyle = '#f9fafb'; G.fillRect(x - 12, y - 8, w + 24, h + 8);
    G.textBaseline = 'middle'; G.textAlign = 'left';
    G.fillStyle = '#6b7280'; G.font = '700 12px Segoe UI, Arial, sans-serif';
    G.fillText(two ? 'JOBS (m per shift, before → after)' : 'JOBS (m per shift)', cx[0], y + 8);
    G.fillText('OBJECTS', cx[1], y + 8);
    G.fillText(state.zones.length ? 'AREAS & KEY' : 'KEY', cx[2], y + 8);
    G.font = '13px Segoe UI, Arial, sans-serif';
    jobs.forEach((r, i) => {
      const yy = y + 30 + i * RH;
      G.strokeStyle = r.j.color; G.lineWidth = 4; G.lineCap = 'round'; G.beginPath(); G.moveTo(cx[0], yy); G.lineTo(cx[0] + 20, yy); G.stroke(); G.lineCap = 'butt';
      G.fillStyle = '#111827'; G.fillText(`${r.j.name}  ×${r.j.freq}/shift`, cx[0] + 28, yy, cw[0] - (hw ? (two ? 270 : 170) : 170));
      const txt = r.vals.map(v => v && v.total !== undefined ? fmtM(v.total * cs) + ' m' + (hw ? ` (${fmtM(v.offTotal * cs)} off)` : '') + (v.dang > 1e-9 ? ` ⚠${fmtM(v.dangTotal * cs)}` : '') : '–').join(' → ');
      G.textAlign = 'right'; G.fillStyle = '#374151'; G.fillText(txt, cx[0] + cw[0] - 20, yy); G.textAlign = 'left';
    });
    objs.forEach((t, i) => {
      const yy = y + 30 + i * RH, z = state.zones[zoneIndex(t.zoneId) - 1];
      G.fillStyle = t.color; G.fillRect(cx[1], yy - 7, 14, 14);
      if ((t.wall || []).length) { G.fillStyle = '#111827'; G.fillRect(cx[1], yy - 7, 14, 3); }
      G.fillStyle = '#111827';
      let s = `${t.name} ×${t.qty}`;
      if (z) s += ` · ${t.zoneStrict ? 'in' : 'prefers'} ${z.name}`;
      G.fillText(s, cx[1] + 22, yy, cw[1] - 30);
    });
    let i = 0;
    state.zones.forEach(z => {
      const yy = y + 30 + (i++) * RH;
      G.globalAlpha = 0.25; G.fillStyle = z.color; G.fillRect(cx[2], yy - 7, 14, 14); G.globalAlpha = 1;
      G.strokeStyle = z.color; G.lineWidth = 2; G.strokeRect(cx[2] + 1, yy - 6, 12, 12);
      G.fillStyle = '#111827'; G.fillText(z.name, cx[2] + 22, yy, cw[2] - 30);
    });
    if (state.zones.length) i++;
    key.forEach(([kd, label]) => {
      const yy = y + 30 + (i++) * RH;
      if (kd === 'wall') { G.fillStyle = '#4b5563'; G.fillRect(cx[2], yy - 7, 14, 14); }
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
  const c = composeExport(exportOpts());
  c.toBlob(b => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = ($('#exTitle').value || state.name || '5S layout').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') + '.png';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    toast('Downloaded ' + a.download);
  }, 'image/png');
}
function printExport() {
  const c = composeExport(exportOpts()), img = $('#printImg');
  img.onload = () => { img.onload = null; setTimeout(() => window.print(), 50); };
  img.src = c.toDataURL('image/png');
}
