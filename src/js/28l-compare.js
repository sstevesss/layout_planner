/* ===================== COMPARE TWO BAYS =====================
   The figures of two bays side by side, or of one bay now and in a saved layout. No score and no winner: each line is one fact, drawn
   on the floor when it is pointed at. measureBay (28k) does the measuring. The panel is where the side panels are, so the floor stays in view */
const cmp = { a: null, b: '', machine: '', size: [6, 2.5], round: 1, line: 'fit', got: null, timer: null, why: {} };   // b: 'bay:<id>' or 'snap:<id>'
const CMP_INK = ['#2e5eaa', '#b45309'];
const CMP_FOOT = 'Worked out from the drawing. Height, turning and ground are not checked.';
const cmpOpen = () => ns.side === 'compare' && !!cmp.a;
const cm = v => fmtM(Math.floor(v * 10 + 1e-6) / 10), about = v => fmtM(Math.round(v * 10) / 10);   // room is rounded down
const upTen = v => fmtM(Math.ceil(v * 10 - 0.11) / 10), machineLong = s => `${upTen(s[0])} × ${upTen(s[1])} m`;   // a machine is never said to be smaller than it is
const roughly = () => { const v = Math.max(0, ...(cmp.got || []).map(r => (r && r.rough) || 0)); return v ? ` On a floor this big, figures are good to about ${cm(v * 2)} m.` : ''; };
const twoLong = s => `${cm(s[0])} × ${cm(s[1])} m`;

function compareWith() {
  const here = zoneIndex(cmp.a);
  return [...state.zones.filter((z, i) => i + 1 !== here && bayBoxOf({ kind: 'zone', id: z.id })).map(z => ({ key: 'bay:' + z.id, words: z.name })),
    ...state.snapshots.slice().reverse().map(s => ({ key: 'snap:' + s.id, words: `${zoneOf(cmp.a).name}, as saved in “${s.name}”` }))];
}
function openCompare(id) {
  cmp.a = id;
  const list = compareWith();
  if (!list.length) { cmp.a = null; return toast('There is nothing to compare it with yet. Draw another bay, drag one from Favourites, or save this layout and then change it.'); }
  if (!list.some(o => o.key === cmp.b)) cmp.b = list[0].key;
  cmp.line = 'fit'; cmp.got = null;
  ns.byTool = false;
  if (!ns.side) ns.from = opener();
  ns.cmpStep = ui.step;
  keepFit(() => { ns.side = 'compare'; });
  compareNow();
}
const compareSoon = () => { if (!cmpOpen()) return; clearTimeout(cmp.timer); cmp.timer = setTimeout(compareNow, 150); };
function sizedUp(id, map) {
  if (!zoneIndex(id)) return null;
  const machine = cmp.machine && cmp.machine !== 'size' ? cmp.machine : null, r = measureBay(id, { map, round: cmp.round, machine, size: cmp.machine ? cmp.sized : null });
  return r && { ...r, words: compareWords(r) };   // names are those of the layout it is in
}
function compareNow() {
  if (!cmpOpen()) return;
  if (!state || ui.preview || !zoneIndex(cmp.a) || !compareWith().some(o => o.key === cmp.b)) { cmp.got = null; return closeSide(); }
  if (cmp.machine && cmp.machine !== 'size' && !instById(cmp.machine)?.placed) cmp.machine = '';
  const [kind, id] = [cmp.b.slice(0, cmp.b.indexOf(':')), cmp.b.slice(cmp.b.indexOf(':') + 1)];
  cmp.sized = cmp.machine === 'size' ? cmp.size : cmp.machine ? sizeOfMachine(instById(cmp.machine)) : null;   // the same machine for both, even if a saved layout has it another size
  cmp.got = [sizedUp(cmp.a, null), kind === 'bay' ? sizedUp(id, null) : atKey(cmp.b, map => sizedUp(cmp.a, map))];
  drawComparePanel();
  render();
}
// what each line says of one bay
function compareWords(r) {
  const name = i => nameOf(instById(i)), out = {}, f = r.fit;
  if (!f) out.fit = r.most ? `Up to about ${twoLong(r.most.size)}` : 'No room for one';
  else if (f.ok) out.fit = 'Fits';
  else if (f.inWay && f.inWay.length) out.fit = `Not as it is. Fits if you move ${f.inWay.length > 3 ? f.inWay.length + ' things' : andList(f.inWay.map(name))}`;
  else {
    const s = f.short, up = v => fmtM(Math.ceil(v * 10 - 1e-6) / 10), long = s.long > 0.05 ? s.long : null, wide = s.wide > 0.05 ? s.wide : null;
    out.fit = long && (!wide || long <= wide) ? `${up(long)} m too long` : wide ? `${up(wide)} m too wide` : 'Does not fit';
  }
  const none = !r.spot;
  out.way = none ? '–' : r.way ? `${r.way.part ? `For one up to ${cm(r.wayUpTo)} m wide: ` : ''}${r.way.part ? '' : cm(r.way.wide) + ' m wide, '}${about(r.way.drive)} m from ${r.way.door ? name(r.way.door) : 'the edge of the floor or a route'}` : 'No straight way in found';
  out.clear = `${about(r.clear)} of ${about(r.area)} m²`;
  for (const k of ['bench', 'tools']) { const w = r.walks && r.walks[k]; out[k] = none ? '–' : w ? `${about(w.long)} m to ${name(w.id)}${r.parked ? `, from ${name(r.parked)}` : ''}` : 'None can be walked to'; }
  out.reach = r.reaching.length ? andList(r.reaching.map(name)) : 'Nothing';
  return out;
}
const CMP_LINES = [['fit', () => (cmp.machine ? 'Does it fit?' : 'Biggest machine that fits')], ['way', () => 'Straight way in'], ['clear', () => 'Clear floor'], ['bench', () => 'Machine to a bench'], ['tools', () => 'Machine to tools'], ['reach', () => 'Zones reaching in']];
// how they differ, in words
function compareDiff(k, [a, b], [A, B]) {
  const say = (x, y, more, unit) => (x == null || y == null ? '' : Math.abs(x - y) < 0.2 ? 'About the same' : `${x > y ? A : B}: ${about(Math.abs(x - y))} ${unit} ${more}`);
  if (k === 'way') { const x = a.way?.drive, y = b.way?.drive; return x == null || y == null ? '' : Math.abs(x - y) < 0.2 ? 'About as far to drive' : `${x < y ? A : B}: ${about(Math.abs(x - y))} m less to drive`; }
  if (k === 'clear') return say(a.clear, b.clear, 'more', 'm²');
  if (k === 'bench' || k === 'tools') { const x = a.walks?.[k]?.long, y = b.walks?.[k]?.long; return x == null || y == null ? '' : Math.abs(x - y) < 0.2 ? 'About the same' : `${x < y ? A : B}: ${about(Math.abs(x - y))} m shorter`; }
  return '';
}
const inWhich = i => { const [x, y] = middleOf(i), cs = state.grid.cellSize, z = state.zones[state.grid.zones[Math.floor(y / cs) * state.grid.cols + Math.floor(x / cs)] - 1]; return z ? `, in ${z.name}` : ''; };
const CMP_JOB = 'Vehicles and machines parked there count as the job, not as in the way. Walks go from the side of the machine to where you stand.';
const compareNames = () => [zoneOf(cmp.a).name, cmp.b.startsWith('bay:') ? zoneOf(cmp.b.slice(4)).name : 'As saved'];
function drawComparePanel() {
  const box = $('#cmpDock'), [a, b] = cmp.got, names = compareNames();
  const held = box.contains(document.activeElement) ? document.activeElement.id : '', fits = state.instances.filter(i => i.placed && FITTED.includes(typeOf(i).libraryKey));
  const lines = CMP_LINES.filter(([k]) => k !== 'reach' || a?.reaching.length || b?.reaching.length);
  if (!lines.some(l => l[0] === cmp.line)) cmp.line = 'fit';
  const opt = (v, words, on) => `<option value="${esc(v)}" ${v === on ? 'selected' : ''}>${esc(words)}</option>`;
  box.innerHTML = `<label class="cmpq" for="cmpWith">Compare <b>${esc(names[0])}</b> with</label><select id="cmpWith">${compareWith().map(o => opt(o.key, o.words, cmp.b)).join('')}</select>
    <label class="cmpq" for="cmpMachine">Is there a machine you need to fit?</label><select id="cmpMachine">${opt('', 'No, show the biggest that fits', cmp.machine)}${fits.map(i => opt(i.id, nameOf(i) + inWhich(i), cmp.machine)).join('')}${opt('size', 'Yes, I’ll type its size', cmp.machine)}</select>
    ${cmp.machine === 'size' ? `<div class="cmpnums"><label>Length <input id="cmpLong" type="number" min="0.5" max="60" step="0.1" value="${cmp.size[0]}"> m</label><label>Width <input id="cmpWide" type="number" min="0.5" max="60" step="0.1" value="${cmp.size[1]}"> m</label></div>` : ''}
    <div class="cmpnums"><label>Room to walk round it <input id="cmpRound" type="number" min="0" max="5" step="0.1" value="${cmp.round}"> m</label></div>
    <div class="cmphead"><span><i style="background:${CMP_INK[0]}"></i>${esc(names[0])}</span><span><i style="background:${CMP_INK[1]}"></i>${esc(names[1])}</span></div>
    ${lines.map(([k, words]) => { const d = a && b ? compareDiff(k, [a, b], names) : ''; return `<button type="button" class="cmpline" id="cmp_${k}" data-line="${k}" aria-pressed="${k === cmp.line}"><b>${words()}</b><span>${esc(a ? a.words[k] : '–')}</span><span>${esc(b ? b.words[k] : 'Not in that layout')}</span>${d ? `<em>${esc(d)}</em>` : ''}</button>`; }).join('')}
    <button type="button" class="btn" id="cmpSheet">${icon('print')}Sheet for the boss</button><p class="small muted">Press a line to see it on the floor. ${CMP_JOB} ${CMP_FOOT}${roughly()}</p>`;
  if (held) document.getElementById(held)?.focus({ preventScroll: true });
}
// the line pointed at, on both bays. What was saved is drawn dashed
function drawCompare() {
  if (!cmpOpen() || !cmp.got || g !== mainG) return;
  cmp.got.forEach((r, n) => { if (r) drawFinding(r, n, cmp.line, n === 1 && !cmp.b.startsWith('bay:')); });
}
// one line of one bay, on the floor being drawn. A saved layout may have been on other squares. `bare`: without the machine's outline
function drawFinding(r, n, k, old, bare = false) {
    const cs = state.grid.cellSize, px = PX * r.cs / cs, ink = CMP_INK[n], trace = (P, shut = true) => { g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x * px, y * px) : g.moveTo(x * px, y * px))); if (shut) g.closePath(); };
    const area = (P, soft = 0.16) => { trace(P); g.globalAlpha = soft; g.fill(); g.globalAlpha = 1; g.stroke(); };
    const words = (t, [x, y]) => { g.font = '700 12px Segoe UI, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(t).width + 10; g.fillStyle = '#fff'; g.globalAlpha = 0.92; g.fillRect(x * px - w / 2, y * px - 9, w, 18); g.globalAlpha = 1; g.fillStyle = ink; g.fillText(t, x * px, y * px); };
    const mid = P => [P.reduce((s, p) => s + p[0], 0) / P.length, P.reduce((s, p) => s + p[1], 0) / P.length];
    const things = ids => { if (!old) for (const id of ids) { const it = instById(id); if (it?.placed) { const [x0, y0, x1, y1] = squareBox(it), c = middleOf(it).map(v => v / cs); g.beginPath(); boxPoly([x0, y0, x1, y1]).map(p => turnPoint(p, c, tiltOf(it))).forEach(([x, y], i) => (i ? g.lineTo(x * PX, y * PX) : g.moveTo(x * PX, y * PX))); g.closePath(); g.lineWidth = 3; g.stroke(); g.lineWidth = 2; } } };
    g.save();
    g.strokeStyle = g.fillStyle = ink; g.lineWidth = 2; g.setLineDash(old ? [6, 4] : []);
    const spot = r.spot?.outline || r.fit?.at;
    if (k === 'clear') { const b = bayShape(r.id) || bayBoxOf({ kind: 'zone', id: r.id }); if (b) area(areaOutline(b), 0.1); }
    else if (k === 'reach') things(r.reaching);
    else if (spot) {
      if (!bare && !(r.from && (k === 'bench' || k === 'tools'))) area(spot, k === 'fit' ? 0.2 : 0.08);
      if (k === 'fit') {
        const c = mid(spot), grow = spot.map((p, i) => { const q = spot[(i + 1) % 4], o = spot[(i + 3) % 4], u = (s, t) => { const l = Math.hypot(s[0] - t[0], s[1] - t[1]) || 1; return [(s[0] - t[0]) / l, (s[1] - t[1]) / l]; }, e = u(p, q), f = u(p, o), d = r.round / r.cs; return [p[0] + (e[0] + f[0]) * d, p[1] + (e[1] + f[1]) * d]; });
        g.setLineDash([3, 4]); g.lineWidth = 1; trace(grow); g.stroke(); g.setLineDash([]); g.lineWidth = 2;
        if (r.fit?.inWay) things(r.fit.inWay);
        words(r.spot ? (r.fit ? machineLong(r.fit.size) : twoLong(r.spot.size)) : 'Does not fit', c);
      } else if (k === 'way' && r.way) { area(r.way.outline, 0.22); // written near the machine: the far end may be a long way off
        const c = mid(spot), o = mid(r.way.outline), d = r.way.outline.map((p, i, l) => mid([p, l[(i + 1) % 4]])).sort((p, q) => Math.hypot(p[0] - c[0], p[1] - c[1]) - Math.hypot(q[0] - c[0], q[1] - c[1]))[0], n1 = Math.hypot(o[0] - d[0], o[1] - d[1]) || 1, t = Math.min(1, 1.6 / r.cs / n1);
        words(`${cm(r.way.wide)} m`, [d[0] + (o[0] - d[0]) * t, d[1] + (o[1] - d[1]) * t]); }
      else if (r.walks?.[k]) { const w = r.walks[k]; trace(w.path, false); g.lineWidth = 3; g.lineJoin = 'round'; g.stroke(); things([w.id].concat(r.parked && !bare ? [r.parked] : [])); words(`${about(w.long)} m`, mid(w.path.slice(-2))); }
    }
    g.restore();
}
function wireCompare() {
  const box = $('#cmpDock'), num = (id, was, least) => { const v = $(id).value.trim() === '' ? NaN : +$(id).value; return v >= least && v <= 60 ? v : was; };
  box.addEventListener('change', e => {
    const id = e.target.id;
    if (id === 'cmpWith') cmp.b = e.target.value;
    else if (id === 'cmpMachine') cmp.machine = e.target.value;
    else if (id === 'cmpRound') cmp.round = Math.min(5, num('#cmpRound', cmp.round, 0));
    else if (id === 'cmpLong' || id === 'cmpWide') cmp.size = [num('#cmpLong', cmp.size[0], 0.5), num('#cmpWide', cmp.size[1], 0.5)];
    if (e.target.tagName === 'SELECT') cmp.line = 'fit';
    setTimeout(compareNow);   // once the next box has the keys, or they would be lost
  });
  box.addEventListener('click', e => { if (e.target.closest('#cmpSheet')) openCompareSheet(); });
  $('#cmpWhy').addEventListener('input', () => { cmp.why[whyKey()] = $('#cmpWhy').value; clearTimeout(cmp.sheetTimer); cmp.sheetTimer = setTimeout(showCompareSheet, 250); });
  $('#cmpPng').onclick = () => savePicture(composeCompare(), compareTitle().replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') || 'Bays');
  $('#cmpPrint').onclick = () => printPicture(composeCompare());
  const show = e => { const k = e.target.closest('[data-line]')?.dataset.line; if (!k || k === cmp.line) return; cmp.line = k; $$('#cmpDock [data-line]').forEach(b => b.setAttribute('aria-pressed', b.dataset.line === k)); render(); };
  box.addEventListener('pointerdown', show); box.addEventListener('click', show); box.addEventListener('focusin', show);
}

/* ---------- the sheet for the boss: both bays at one scale, the lines, and why ---------- */
// the reason is kept for each pair while the page is open. It is not in the project
const whyKey = () => cmp.a + '|' + cmp.b;
const compareTitle = () => { const n = compareNames(); return cmp.b.startsWith('bay:') ? `${n[0]} and ${n[1]}` : `${n[0]}, now and as saved in “${snapFor(cmp.b)?.name || ''}”`; };
function openCompareSheet() {
  compareNow();   // figures from this moment
  if (!cmp.got) return;
  $('#cmpWhy').value = cmp.why[whyKey()] || '';
  openModal('#cmpModal');
  showCompareSheet();
}
function showCompareSheet() {
  if (!cmpOpen() || !cmp.got) return;
  const c = composeCompare(), p = $('#cmpPrev');
  p.width = c.width; p.height = c.height; p.getContext('2d').drawImage(c, 0, 0);
}
function composeCompare() {
  const W = 1400, M = 36, GAP = 40, HEAD = 88, half = (W - 2 * M - GAP) / 2, names = compareNames(), saved = !cmp.b.startsWith('bay:'), font = (w, n) => `${w} ${n}px Segoe UI, Arial, sans-serif`;
  // what is round each bay is in the picture as well: neighbours and the way in count
  const at = n => fn => (n && saved ? atKey(cmp.b, fn) : fn(null));
  const views = cmp.got.map((r, n) => r && at(n)(() => {
    const cs = state.grid.cellSize, b = bayShape(r.id) || bayBoxOf({ kind: 'zone', id: r.id }), q = areaRound(b), e = 2 / cs, far = 8 / cs;
    // the way in and the walks as well, as far as 8 m from the bay
    const pts = [...(r.way ? r.way.outline : []), ...['bench', 'tools'].flatMap(k => r.walks?.[k]?.path || [])], xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), out = 0.6 / cs;
    const x0 = Math.max(0, q.x - far, Math.min(q.x - e, ...xs.map(v => v - out))), y0 = Math.max(0, q.y - far, Math.min(q.y - e, ...ys.map(v => v - out)));
    return { cs, x0, y0, w: Math.min(state.grid.cols, q.x + q.w + far, Math.max(q.x + q.w + e, ...xs.map(v => v + out))) - x0, h: Math.min(state.grid.rows, q.y + q.h + far, Math.max(q.y + q.h + e, ...ys.map(v => v + out))) - y0 };
  }));
  const shown = views.filter(Boolean), unit = Math.min(60, ...shown.map(v => half / (v.w * v.cs)), ...shown.map(v => 460 / (v.h * v.cs))), tall = Math.ceil(Math.max(...shown.map(v => v.h * v.cs)) * unit);
  const T = document.createElement('canvas').getContext('2d'), cols = [M, M + 250, M + 640, M + 1030], wide = [240, 375, 375, W - M - cols[3]], [a, b] = cmp.got;
  const rows = CMP_LINES.filter(([k]) => k !== 'reach' || a?.reaching.length || b?.reaching.length).map(([k, words]) => {
    T.font = font(400, 15);
    const cells = [a ? a.words[k] : '–', b ? b.words[k] : 'Not in that layout', a && b ? compareDiff(k, [a, b], names) : ''].map((t, i) => wrapText(T, t, wide[i + 1] - 8));
    return { head: words(), cells, h: Math.max(...cells.map(l => l.length)) * 20 + 14 };
  });
  const why = (cmp.why[whyKey()] || '').trim(), said = why ? (T.font = font(400, 16), wrapText(T, why, W - 2 * M - 32)) : [], box = Math.max(96, said.length * 22 + 52);
  const top = HEAD + 58, table = top + 30 + tall + 54, end = table + 30 + rows.reduce((s, r) => s + r.h, 0), H = end + 24 + box + 40;
  const c = document.createElement('canvas'); c.width = W; c.height = Math.ceil(H);
  const G = c.getContext('2d'), text = (t, x, y, f, ink, max) => { G.font = f; G.fillStyle = ink; G.fillText(t, x, y, max); };
  G.fillStyle = '#fff'; G.fillRect(0, 0, W, H); G.fillStyle = '#1f2937'; G.fillRect(0, 0, W, HEAD); G.fillStyle = '#f5b400'; G.fillRect(0, HEAD - 5, W, 5);
  G.textAlign = 'left'; G.textBaseline = 'alphabetic';
  text(compareTitle(), M, 42, font(700, 26), '#fff', W - 2 * M);
  text(`${state.name}${site.at ? ' · ' + coverWords() : ''} · ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`, M, 68, font(400, 14), '#d1d5db', W - 2 * M);
  const fit = (a || b).fit, it = cmp.machine && cmp.machine !== 'size' && instById(cmp.machine);
  text(fit ? `Machine to fit: ${it ? nameOf(it) + ', ' : ''}${machineLong(fit.size)}, with ${fmtM(cmp.round)} m to walk round it` : `The biggest machine that fits, with ${fmtM(cmp.round)} m to walk round it`, M, HEAD + 34, font(600, 16), '#111827', W - 2 * M);
  views.forEach((v, n) => {
    const x = M + n * (half + GAP);
    G.fillStyle = CMP_INK[n]; G.fillRect(x, top + 5, 12, 12);
    text(names[n] + (cmp.got[n] ? `, ${about(cmp.got[n].w)} × ${about(cmp.got[n].h)} m` : ''), x + 20, top + 17, font(700, 18), '#111827', half - 20);
    if (!v) return text('Not in that layout', x, top + 60, font(400, 15), '#4b5563');
    const px = unit * v.cs, w = v.w * px, h = v.h * px, y = top + 30, r = cmp.got[n];
    at(n)(map => {
      G.save(); G.translate(x, y); G.beginPath(); G.rect(0, 0, w, h); G.clip(); G.translate(-v.x0 * px, -v.y0 * px);
      drawScene(G, px, { items: itemsFor(map || currentMap(), false), zones: true, grid: true, access: true, paths: false, narrow: false });
      const sg = g, sp = PX;
      g = G; PX = px;
      try { if (r.way) drawFinding(r, n, 'way', false, true); drawFinding(r, n, 'fit', false); for (const k of ['bench', 'tools']) if (r.walks?.[k]) drawFinding(r, n, k, false, true); if (r.reaching.length) drawFinding(r, n, 'reach', false); } finally { g = sg; PX = sp; }
      G.restore();
      G.strokeStyle = '#9ca3af'; G.lineWidth = 1; G.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      if (n === views.findIndex(Boolean)) scaleBar(G, x, top + 30 + tall + 22, px, half);
    });
  });
  G.textAlign = 'left'; G.textBaseline = 'alphabetic';
  names.concat('The difference').forEach((t, i) => text(t, cols[i + 1], table + 18, font(700, 15), CMP_INK[i] || '#111827', wide[i + 1] - 8));
  let y = table + 30;
  for (const r of rows) {
    G.fillStyle = '#d1d5db'; G.fillRect(M, y, W - 2 * M, 1);
    text(r.head, M, y + 22, font(600, 15), '#111827', wide[0]);
    r.cells.forEach((l, i) => l.forEach((t, k) => text(t, cols[i + 1], y + 22 + k * 20, font(400, 15), '#111827')));
    y += r.h;
  }
  G.strokeStyle = '#6b7280'; G.lineWidth = 1.5; G.strokeRect(M, end + 24, W - 2 * M, box);
  text('Which would you use, and why?', M + 16, end + 48, font(700, 16), '#111827');
  said.forEach((t, k) => text(t, M + 16, end + 74 + k * 22, font(400, 16), '#111827'));
  text(`${CMP_JOB} ${CMP_FOOT}${roughly()} “Straight way in” tries straight lines only.`, M, H - 12, font(400, 13), '#4b5563', W - 2 * M);
  return c;
}
