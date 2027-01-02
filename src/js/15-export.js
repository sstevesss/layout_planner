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
/* What the two sides are called: by the names people gave them. Before and After are only for a layout saved as the ‘before’ of a change, and
   for one with no name of its own. { short } is for headings and lists, { full } for over the picture */
function sheetSides(from, to) {
  const sn = key => (key.startsWith('snap:') ? snapFor(key) : null), a = sn(from), b = sn(to);
  const plain = s => autoSaved(s) || /^(layout \d+|saved layout)$/i.test(s.name.trim()), side = (short, key) => ({ short, full: labelFor(key).toLowerCase() === short.toLowerCase() ? short : `${short}: ${labelFor(key)}` });
  if (!a || !(/before/i.test(a.name) || plain(a) && to === 'current')) return [from, to].map(key => ({ short: labelFor(key), full: labelFor(key) }));
  return [side('Before', from), b && !plain(b) || to.startsWith('opt:') ? { short: labelFor(to), full: labelFor(to) } : side('After', to)];
}
const shortSide = s => (s.length > 30 ? s.slice(0, 29).trim() + '…' : s);

/* ---------- a sheet of one bay ----------
   `part` is the bay: { kind, id }, as ui.focus. It is a view of its floor (PLAN.md, "One plan, many views"): what is round it is still drawn, faded,
   what reaches in is drawn in full, and the figures say they are the bay's */
const partOf = o => (o.part ? { kind: o.part.split(':')[0], id: o.part.slice(o.part.indexOf(':') + 1) } : null);
const partKey = ref => (ref ? ref.kind + ':' + ref.id : '');
// where the bay is on the floor in place: { x, y, w, h, line } in squares, or null where there is no such bay
function partHere(ref) {
  const box = bayBoxOf(ref);
  if (!box) return null;
  const own = ref.kind === 'area' ? trafficNow().areas.find(a => a.id === ref.id) : bayShape(ref.id), r = own || box;
  const k = ref.kind === 'zone' && !own && zoneIndex(ref.id), { cols, zones } = state.grid;
  return { ...box, wide: r.w, deep: r.h, line: own ? areaOutline(own) : bayCorners(box),
    has: ([x, y]) => (k ? zones[Math.floor(y) * cols + Math.floor(x)] === k : own.cut ? inArea(own, x, y) : inBox(own, [x, y])) };
}
const itemMiddle = i => { const [a, b, c, d] = bodyRound(i); return [(a + c) / 2, (b + d) / 2]; };
// the things in it, by where their middle is, and the squares outside it that are taken up by what stands in it or reaches in
function partItems(b, items) {
  const { cols, rows } = state.grid, mine = new Set(), out = new Set(), inn = (x, y) => b.has([x + 0.5, y + 0.5]);
  for (const i of items) {
    if (i.t.placement !== 'wall' && b.has(itemMiddle(i))) mine.add(i.it.id);
    const all = [...i.ro.cells, ...i.ro.danger, ...(i.ro.room || [])].map(([x, y]) => [i.x + x, i.y + y]);
    if (all.some(([x, y]) => inn(x, y))) for (const [x, y] of all) if (!inn(x, y) && x >= 0 && y >= 0 && x < cols && y < rows) out.add(y * cols + x);
  }
  return { mine, out };
}
// the largest clear area inside the bay, by the same rules as that of the whole floor
function partClear(b, map) {
  const P = standingP(map, true);
  P.cells = P.cells.slice();
  for (let k = 0; k < P.cells.length; k++) if (P.cells[k] === 1 && !b.has([k % P.cols + 0.5, Math.floor(k / P.cols) + 0.5])) P.cells[k] = 3;
  return figures(P).space.largest;
}
function drawPartVeil(G, px, p) {
  const { cols, rows } = state.grid, b = p.part, trace = () => { b.line.forEach(([x, y], i) => (i ? G.lineTo(x * px, y * px) : G.moveTo(x * px, y * px))); G.closePath(); };
  G.save();
  G.beginPath(); G.rect(0, 0, cols * px, rows * px); trace();
  for (const k of p.out) G.rect((k % cols) * px, Math.floor(k / cols) * px, px, px);
  G.fillStyle = 'rgba(255,255,255,.62)'; G.fill('evenodd');
  G.beginPath(); trace(); G.strokeStyle = '#2e5eaa'; G.lineWidth = 2; G.stroke();
  G.restore();
}
const partName = ref => bayBoxOf(ref)?.name || 'This bay';
const partCover = ref => `${partName(ref)} only, part of ${site.at ? placeName(areaOnSite(site.at.area)) : 'a larger plan'}`;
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
// What the sheet leads with is for the person to say. Kept while the page is open, with its project
let sheetSay = { of: null, text: '' };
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
  $('#exSay').value = sheetSay.of === proj.id ? sheetSay.text : '';
  // one bay of the floor, and the one that is open to begin with
  const bays = ui.preview ? [] : baysHere();
  $('#exPart').replaceChildren(new Option(site.at ? 'All of ' + placeName(areaOnSite(site.at.area)) : 'The whole plan', ''), ...bays.map(({ ref, box }) => new Option(partKey(ref) === partKey(ui.focus) ? `This bay: ${box.name}` : `Bay: ${box.name}`, partKey(ref))));
  $('#exPart').value = bays.some(({ ref }) => partKey(ref) === partKey(ui.focus)) ? partKey(ui.focus) : '';
  $('#exPartRow').classList.toggle('hidden', !bays.length);
  $('#exRoutes').checked = hasTraffic();   // the sheet shows what the screen shows
  $('#exPlan').disabled = !state.bg; $('#exPlan').checked = !!state.bg && ui.showPlan;
  $('#exChanges').disabled = !before;
  sendChoices();
  drawWrittenCard();
  openModal('#expModal');
  updateExportPreview();
}
function exportOpts() {
  return { sheet: hasTraffic() ? $('#exSheet').value : 'layout', routes: $('#exRoutes').checked, main: $('#exMain').value, before: $('#exBefore').value || null, title: $('#exTitle').value.trim() || state.name, say: $('#exSay').value.trim(), part: $('#exPart').value || null,
    paths: $('#exPaths').checked, zones: $('#exZones').checked, grid: $('#exGrid').checked, guides: guides().length > 0 && $('#exGuides').checked, marks: marks().length > 0 && $('#exMarks').checked, near: $('#exNear').checked, plan: $('#exPlan').checked, legend: $('#exLegend').checked, clear: $('#exClear').checked, sizes: $('#exSizes').checked, gaps: $('#exGaps').checked, narrow: $('#exNarrow').checked, changes: $('#exChanges').checked,
    pages: { draw: $('#exPgDraw').checked, plan: $('#exPgPlan').checked, check: $('#exPgCheck').checked, driver: $('#exPgDriver').checked }, a3: $('#exA3').checked, within: $('#exWithin').checked, inside: $('#exInside').checked };
}
let exTimer = null;
function updateExportPreview() {
  clearTimeout(exTimer);
  exTimer = setTimeout(() => {
    const o = exportOpts(), plan = o.sheet === 'traffic';
    // only what that sheet uses is offered
    $$('#expModal [data-sheet]').forEach(el => el.classList.toggle('hidden', el.dataset.sheet !== o.sheet || (el.id === 'exRoutesRow' && !hasTraffic()) || (el.id === 'exGuidesRow' && !guides().length) || (el.id === 'exNearRow' && !wishes().length && !(!site.at && (state.places || []).some(q => q.storeys.some(f => f.s.wishes)))) || (el.id === 'exWithinRow' && (site.at || !(state.places || []).length))));
    $('#exInfo').textContent = '';
    $('#exMarksRow').classList.toggle('hidden', !marks().length);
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
  const ref = partOf(o), asIs = ref && partHere(ref), csNow = state.grid.cellSize;
  return run(() => {
    const map = mapFor(key), ev = evalFor(map), drawn = instList(map).filter(i => map[i.id]).map(i => typeOf(i)), cs = state.grid.cellSize, { cols, rows } = state.grid;
    // a layout saved before the bay was marked out is shown at the same spot
    const here = ref && partHere(ref), k = csNow / cs, q = here || (asIs && { x: asIs.x * k, y: asIs.y * k, w: asIs.w * k, h: asIs.h * k, wide: asIs.wide * k, deep: asIs.deep * k, line: asIs.line.map(p => p.map(v => v * k)), has: ([x, y]) => asIs.has([x / k, y / k]) });
    const part = q || null, items = itemsFor(map, false), pad = 1.5 / cs;
    const bb = part ? { x0: Math.max(0, Math.floor(part.x - pad)), y0: Math.max(0, Math.floor(part.y - pad)), x1: Math.min(cols, Math.ceil(part.x + part.w + pad)) - 1, y1: Math.min(rows, Math.ceil(part.y + part.h + pad)) - 1 } : o.marks && key === 'current' ? boxWithMarks(contentBBox()) : contentBBox();
    const { mine, out } = part ? partItems(part, items) : { mine: null, out: null };
    const looks = checkLayout(map).filter(i => i.ids.some(id => map[id] && (!mine || mine.has(id))));
    const count = t => (mine ? items.filter(i => i.t.id === t.id && mine.has(i.it.id)).length : t.qty);
    return {
      part, mine, out, notThen: !!part && !here, clear: part ? partClear(part, map) : null, looks: [...new Set(looks.map(i => i.text))],
      key, map, ev, run, bb, jobsLeftOut: !!o.noComparison && had, bw: bb.x1 - bb.x0 + 1, bh: bb.y1 - bb.y0 + 1, cs, jobs: part ? [] : state.jobs, types: part ? state.types.map(t => ({ ...t, qty: count(t) })) : state.types, zones: part ? state.zones.filter(z => ref.kind === 'zone' && z.id === ref.id) : state.zones,
      total: !part && measurable(ev) ? ev.total : null, jobsKey: part ? '' : jobsKey(), sizes: o.sizes ? sizeRows(map, mine) : null,
      fences: wallLines().some(l => l.fence), ground: groundSeen() ? grounds().map(q => q.kind) : [], walk: hasWalkCells(), offdash: hasWalkCells() && walkLevel() > 0, narrow: walkK() > 1 || hasWalkCells(), narrowM: walkK() * state.grid.cellSize,
      danger: state.types.some(t => count(t) > 0 && (t.danger || []).length), room: state.types.some(t => count(t) > 0 && t.clear), used: drawn.length
    };
  });
}
function composeExportBase(o) {
  const cs = state.grid.cellSize, keys = o.before && o.before !== o.main ? [o.before, o.main] : [o.main];
  const sides = keys.length > 1 ? sheetSides(...keys) : [{ short: labelFor(o.main), full: labelFor(o.main) }], ref = partOf(o), called = ref ? partName(ref) : '';
  const panels = keys.map((k, i) => Object.assign(sheetPanel(k, o), { key: k, label: sides[i].full, short: shortSide(sides[i].short) }));
  const two = keys.length > 1, main = panels[panels.length - 1];
  for (const p of panels) p.shut = p.run(() => shutRoutes(p.ev, p.map).map(i => i.text));
  // both pictures at one scale
  const fine = Math.min(...panels.map(p => p.cs)), across = Math.max(...panels.map(p => p.bw * p.cs / fine));
  const unit = Math.max(6, Math.min(40, Math.floor((two ? 820 : 1400) / across + 1e-9))) / fine;
  panels.forEach(p => { p.px = +(unit * p.cs).toFixed(4); p.pw = Math.ceil(p.bw * p.px); p.ph = Math.ceil(p.bh * p.px); });
  const ph = Math.max(...panels.map(p => p.ph)), M = 36, GAP = 40, TOP = 88, SHUT = panels.some(p => p.shut.length) ? 18 : 0, PT = (o.sizes ? 94 : 72) + SHUT, SB = 40;
  const totalW = panels.reduce((s, p) => s + p.pw, 0) + GAP * (keys.length - 1);
  const W = Math.max(1100, M * 2 + totalW);
  const tmp = document.createElement('canvas').getContext('2d');
  const jobsDiffer = two && !o.noComparison && panels[0].jobsKey !== main.jobsKey, between = two ? `(${panels[0].short} → ${main.short})` : '';
  const changes = two && o.changes ? changeBlock(`WHAT CHANGED ${between}`, changeLines(o.before, o.main, ref && { ref, ids: new Set(panels.flatMap(p => [...p.mine || []])) }), W - 2 * M, tmp) : null;
  const numbers = two && o.changes ? changeBlock(`THE FIGURES ${between}`, figureLines(...panels, jobsDiffer, o.noComparison), W - 2 * M, tmp) : null;
  // every triangle on the drawings is in the key, and what each is about is written out
  const looks = [...new Set(panels.flatMap(p => p.looks))], most = 6;
  const marked = looks.length ? changeBlock('MARKED WITH A TRIANGLE', looks.length > most ? [...looks.slice(0, most - 1), `And ${looks.length - most + 1} more.`] : looks, W - 2 * M, tmp) : null;
  const wished = o.near === false ? [] : main.run(() => wishLines(main.ev, main.map, main.part && ref, main.mine)), nearBlock = wished.length ? changeBlock(`NEAR AND APART${two ? ` (${main.short})` : ''}`, wished, W - 2 * M, tmp) : null;
  const mine = o.marks && main.key === 'current' ? main.run(() => markNotes(main.bb)) : [], notes = mine.length ? notesBlock(mine, W - 2 * M, tmp) : null;
  // what the person has to say comes first. With nothing typed there is nothing there
  tmp.font = '700 24px Segoe UI, Arial, sans-serif';
  const said = o.say ? wrapText(tmp, o.say, W - 2 * M) : [], HEAD = TOP + (said.length ? said.length * 31 + 18 : 0);
  const legend = o.legend ? buildLegend(panels, jobsDiffer, o.narrow !== false) : null;
  // one table of sizes, or one for each side when they differ
  const tables = [];
  if (main.sizes?.length) {
    const both = two && JSON.stringify(panels[0].sizes) !== JSON.stringify(main.sizes);
    for (const p of both ? [main, panels[0]] : [main]) if (p.sizes.length) tables.push({ rows: p.sizes, h: sizeTableHeight(p.sizes), head: 'SIZES AND NUMBERS' + (two ? ` (${p === main ? labelFor(p.key) : p.label})` : '') });
  }
  const table = tables.reduce((s, t) => s + t.h, 0);
  const H = HEAD + 20 + PT + ph + SB + (notes ? notes.h : 0) + (changes ? changes.h : 0) + (numbers ? numbers.h : 0) + (marked ? marked.h : 0) + (nearBlock ? nearBlock.h : 0) + (legend ? legend.h + 16 : 0) + table + 34;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const G = c.getContext('2d');
  G.fillStyle = '#fff'; G.fillRect(0, 0, W, H);
  // header
  G.fillStyle = '#1f2937'; G.fillRect(0, 0, W, TOP);
  G.fillStyle = '#f5b400'; G.fillRect(0, TOP - 5, W, 5);
  G.textBaseline = 'alphabetic'; G.textAlign = 'left';
  G.fillStyle = '#fff'; G.font = '700 26px Segoe UI, Arial, sans-serif'; G.fillText(o.title, M, 42);
  // a picture of one building or one bay says so
  if (site.at || ref) {
    const after = M + G.measureText(o.title).width + 16;
    G.fillStyle = '#f5b400'; G.font = '700 15px Segoe UI, Arial, sans-serif'; G.fillText(ref ? partCover(ref) : coverWords(), after, 42, Math.max(200, W - M - after));
  }
  G.fillStyle = '#d1d5db'; G.font = '14px Segoe UI, Arial, sans-serif';
  const k = walkK();
  const hw = panels[0].ev.hasWalk, lvl = walkLevel();
  // how walking is measured is only said where walking is
  G.fillText(`Layout · ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} · 1 grid square = ${cs} m · walkways ≥ ${fmtM(k * cs)} m${!noWalkWords() && !ref ? ` · ${state.settings.diagonal ? 'diagonal walking' : 'grid walking'}${hw ? ' · walkway rule: ' + WALK_LEVELS[lvl].name : ''}` : ''}`, M, 68, W * 0.55);
  G.fillStyle = '#111827'; G.font = '700 24px Segoe UI, Arial, sans-serif';
  said.forEach((line, i) => G.fillText(line, M, TOP + 34 + i * 31));
  const onPct = ev => ev.total > 0 ? Math.round((1 - ev.offTotal / ev.total) * 100) + '%' : '–';
  // panels
  const y0 = HEAD + 20;
  let x = Math.round((W - totalW) / 2);
  for (const p of panels) p.run(() => {
    const { pw, px, bb } = p, cs = p.cs, a2 = cs * cs;
    G.fillStyle = '#111827'; G.font = '700 18px Segoe UI, Arial, sans-serif';
    G.fillText(p.label, x, y0 + 20, pw);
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
    if (p.part) {   // what does not fit is said at the foot, for the bay and for the rest
      st = `${called} ${fmtM(p.part.wide * cs)} × ${fmtM(p.part.deep * cs)} m · ${many(p.mine.size, 'thing')} in it${p.notThen ? ' · not marked out as a bay in this layout' : ''}`;
      st2 = p.clear.area ? `Largest clear area in it ${fmtM(p.clear.w * cs)} × ${fmtM(p.clear.h * cs)} m (${fmtM(p.clear.area * a2)} m²)` : 'No clear area in it';
    }
    if (unfit && !p.part) st2 += ` · ${unfit} ${unfit > 1 ? 'things do' : 'thing does'} not fit`;
    if (!p.part && cantReach(pe)) st2 += ` · ${cantReach(pe)} can’t be reached`;
    if (st) G.fillText(st, x, y0 + 40, pw);
    G.fillText(st2, x, y0 + (st ? 58 : 40), pw);
    if (p.shut.length) { G.fillStyle = '#b91c1c'; G.font = '600 14px Segoe UI, Arial, sans-serif'; G.fillText('To sort out first: ' + p.shut[0] + (p.shut.length > 1 ? ` And ${p.shut.length - 1} more.` : ''), x, y0 + 76, pw); }
    G.save(); G.translate(x, y0 + PT); G.beginPath(); G.rect(0, 0, pw, p.ph); G.clip(); G.translate(-bb.x0 * px, -bb.y0 * px);
    drawScene(G, px, { items: itemsFor(p.map, false), ev: p.ev, paths: o.paths, zones: o.zones, grid: o.grid, plan: o.plan, clear: o.clear, narrow: o.narrow, guides: o.guides, traffic: o.routes ? 'full' : undefined });
    if (p.part) drawPartVeil(G, px, p);
    if (o.marks && p.key === 'current') drawMarksOnSheet(G, px, bb, Math.max(1.2, Math.min(2.5, pw / 1400)));
    if (o.gaps) drawGaps(G, px, itemsFor(p.map, false));
    G.restore();
    if (o.sizes && !p.part) drawRoomSize(G, x, y0 + PT, px, bb);
    G.strokeStyle = '#9ca3af'; G.lineWidth = 1; G.strokeRect(x + 0.5, y0 + PT + 0.5, pw - 1, p.ph - 1);
    scaleBar(G, x, y0 + PT + p.ph + 22, px, pw);
    x += pw + GAP;
  });
  let y = y0 + PT + ph + SB;
  for (const block of [notes, changes, numbers, marked, nearBlock]) if (block) { block.draw(G, M, y); y += block.h; }
  if (legend) { legend.draw(G, M, y + 8, W - 2 * M); y += legend.h + 16; }
  for (const t of tables) { drawSizeTable(G, M, y + 4, W - 2 * M, t.rows, t.head, o.gaps); y += t.h; }
  G.fillStyle = '#9ca3af'; G.font = '11px Segoe UI, Arial, sans-serif'; G.textAlign = 'left';
  G.fillText('Made with the Layout Planner.' + (noWalkWords() ? '' : ' Walking distances follow walkable paths between working spaces and round the things in the way, weighted by job frequency.'), M, H - 14);
  return c;
}
// The figures of both sides, plainly: which way is better is for the reader to say
function figureLines(b, a, jobsDiffer, noComparison) {
  const m2 = (p, n) => fmtM(n * p.cs * p.cs), line = (name, was, is, unit) => `${name}: ${was === is ? `${is}${unit}, the same` : `${was} → ${is}${unit}`}`, out = [];
  if (a.part) return [line('Things in it', String(b.mine.size), String(a.mine.size), ''), line('Largest clear area in it', m2(b, b.clear.area), m2(a, a.clear.area), ' m²')];
  if (!noComparison && jobsDiffer) out.push(JOBS_DIFFER);
  else if (!noComparison && b.total != null && a.total != null) {
    out.push(line('Walking per shift', fmtM(b.total * b.cs), fmtM(a.total * a.cs), ' m'));
    if (b.ev.hasWalk || a.ev.hasWalk) out.push(line('Of that, off walkways', fmtM(b.ev.offTotal * b.cs), fmtM(a.ev.offTotal * a.cs), ' m'));
    if (b.ev.dangTotal > 1e-9 || a.ev.dangTotal > 1e-9) out.push(line('Of that, through exclusion zones', fmtM(b.ev.dangTotal * b.cs), fmtM(a.ev.dangTotal * a.cs), ' m'));
  }
  out.push(line('Largest clear area', m2(b, b.ev.space.largest.area), m2(a, a.ev.space.largest.area), ' m²'));
  if (b.ev.space.dead || a.ev.space.dead) out.push(line('Gaps too narrow to use', m2(b, b.ev.space.dead), m2(a, a.ev.space.dead), ' m²'));
  out.push(line('Floor used', Math.round(b.ev.space.usedPct * 100) + '%', Math.round(a.ev.space.usedPct * 100) + '%', ''));
  return out;
}
// A list under a heading, such as "What changed", in two columns. Long lines wrap rather than being squeezed
function changeBlock(heading, lines, w, M) {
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
    G.fillText(heading, x, y + 8, w);
    G.fillStyle = '#111827'; G.font = '13px Segoe UI, Arial, sans-serif';
    rows.forEach((r, i) => G.fillText(r, x + (i < half ? 0 : col + 24), y + 30 + (i < half ? i : i - half) * RH, col));
    G.textBaseline = 'alphabetic';
  } };
}
// Problems that don't stop the figures, but make "Everything fits" wrong
function otherProblems(ev) {
  const n = ev.rulesBroken, far = ev.unreachable.length, lost = ev.lostAreas.map(a => `‘${a.name}’`);
  return [n && `${n} distance${n > 1 ? 's' : ''} not kept`, far && `${far} object${far > 1 ? 's' : ''} can’t be reached`, lost.length && `${andList(lost)} can’t be reached`].filter(Boolean).join(' and ');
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
    : zones.length > 1 ? (([a, b]) => `${shortSide(a.short)}: ${sayZones(zones[0])}. ${shortSide(b.short)}: ${sayZones(zones[1])}.`)(sheetSides(...keys)) : `${sayZones(zones[0])}. Sort this out before using the layout.`;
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
  const alert = issues.length || warning || other, ref = partOf(o);
  // a sheet of one bay says what is wrong in it, and that there is more elsewhere
  const mine = ref && issues.length ? new Set(keys.flatMap(k => atKey(k, map => { const b = partHere(ref); return b ? [...partItems(b, itemsFor(map, false)).mine] : []; }))) : null;
  const inIt = mine ? issues.filter(i => (i.ids || []).some(id => mine.has(id))).length : 0, off = issues.length - inIt, fix = n => `${n} thing${n > 1 ? 's' : ''} to fix`;
  G.fillStyle = alert ? '#fff7ed' : '#f1f5f9';
  G.fillRect(0, base.height, out.width, 70);
  G.fillStyle = alert ? '#9a3412' : '#334155';
  G.font = 'bold 15px Arial';
  G.fillText(
    mine ? `Draft · ${inIt ? fix(inIt) + ' in this bay' : 'nothing to fix in this bay'}${off ? `, ${off} elsewhere` : ''}.`
      : issues.length
      ? `Draft · ${issues.length} thing${issues.length > 1 ? 's' : ''} to fix${state.jobs.length ? ', so the walking figures are left out' : ''}.`
      : [other && other + '.', warning].filter(Boolean).join(' ') || (changed ? stale : `Everything ${aside || ref ? 'shown ' : ''}fits on the drawing. Check real sizes and site rules.`),
    24,
    base.height + 27,
  );
  G.font = '12px Arial';
  G.fillText((!issues.length && (warning || other) && changed ? stale + ' ' : '') + 'A planning aid, not a safety check. ' + (aside && !ref ? `Left out because ${aside > 1 ? 'they are' : 'it is'} put aside: ${listNames(asideItems)}.` : 'Objects that are put aside are not shown.'), 24, base.height + 50);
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
    return { t, qty: !here ? `×${t.qty} (${panels[0].short === 'Before' ? 'before' : panels[0].short} only)` : was && was.qty !== t.qty ? `×${was.qty} → ×${t.qty}` : `×${t.qty}` };
  });
  const zones = order(p => p.zones), any = k => panels.some(p => p[k]);
  const key = [['wall', 'Wall / blocked'], ['clear', 'Keep clear'], ['wallside', 'Against-wall edge']];
  if (panels.some(p => p.fences)) key.splice(1, 0, ['fence', 'Fence']);
  for (const k of Object.keys(GROUND_KINDS)) if (panels.some(p => p.ground.includes(k))) key.push(['ground:' + k, GROUND_KINDS[k].name]);
  const hw = any('walk'), anyDanger = any('danger');
  if (hw) key.push(['walk', 'Green walkway']);
  if (anyDanger) key.push(['danger', 'Exclusion zone']);
  if (any('room')) key.push(['room', 'Space to keep clear']);
  if (narrow && any('narrow')) key.push(['narrow', `Too narrow to walk (< ${fmtM(main.narrowM)} m)`]);
  if (!noWalkWords()) key.push(['path', 'Walking path (thicker = more often)']);
  if (panels.some(p => p.looks.length)) key.push(['look', 'Something to look at']);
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
    const ways = two && panels[0].short !== 'Before' ? `${panels[0].short} → ${main.short}` : 'before → after';
    if (!noWalkWords() && !main.part) G.fillText(two ? `JOBS (m per shift, ${ways}${jobsDiffer ? '; the jobs differ' : ''})` : 'JOBS (m per shift)', cx[0], y + 8, cw[0] - 20);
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
      if (kd.startsWith('ground:')) groundMark(G, kd.slice(7), cx[2], yy - 7, 14, 14);
      else if (kd === 'fence') fenceMark(G, cx[2], yy, 14);
      else if (kd === 'look') lookMark(G, cx[2] + 7, yy);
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
const ownBefore = sn => /before|^version \d+$/i.test(sn.name) && !autoSaved(sn) && sn.name !== 'Current state (before 5S)';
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
function sizeRows(map, only = null) {
  const cs = state.grid.cellSize, drawn = instList(map).filter(i => map[i.id] && (!only || only.has(i.id)));
  return state.types.map(t => {
    const on = drawn.filter(i => i.typeId === t.id).length, aside = only ? 0 : state.instances.filter(i => i.typeId === t.id && !map[i.id]).length;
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
  if (a) out.push(`‘${shortSide(sheetSides(o.before, o.main)[0].short)}’ has ${many(a)}.`);
  if (b) out.push(`This layout has ${many(b)}.`);
  const stale = [o.main, ...(two ? [o.before] : [])].some(k => { const sn = state.snapshots.find(s => 'snap:' + s.id === k); return sn?.v8meta && !sn.kept && !sameModel(sn.v8meta); });
  if (a || b) out.push('The sheet will be marked as a rough draft' + (state.jobs.length ? ', without walking figures.' : '.'));
  else if (stale) out.push('The objects or jobs have changed since a layout was saved, so the sheet leaves out the walking figures.');
  return out.join(' ');
}
