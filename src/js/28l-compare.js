/* ===================== COMPARE TWO BAYS =====================
   The figures of two bays side by side, or of one bay now and in a saved layout. No score and no winner: each line is one fact, drawn
   on the floor when it is pointed at. measureBay (28k) does the measuring. The panel is where the side panels are, so the floor stays in view */
const cmp = { a: null, b: '', machine: '', size: [6, 2.5], round: 1, line: 'fit', got: null, timer: null };   // b: 'bay:<id>' or 'snap:<id>'
const CMP_INK = ['#2e5eaa', '#b45309'];
const CMP_FOOT = 'Worked out from the drawing. Height, turning and ground are not checked.';
const cmpOpen = () => ns.side === 'compare' && !!cmp.a;
const cm = v => fmtM(Math.floor(v * 10 + 1e-6) / 10), about = v => fmtM(Math.round(v * 10) / 10);   // room is rounded down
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
  keepFit(() => { ns.side = 'compare'; });
  compareNow();
}
const compareSoon = () => { if (!cmpOpen()) return; clearTimeout(cmp.timer); cmp.timer = setTimeout(compareNow, 150); };
function sizedUp(id, map) {
  if (!zoneIndex(id)) return null;
  const machine = cmp.machine && cmp.machine !== 'size' ? cmp.machine : null, r = measureBay(id, { map, round: cmp.round, machine, size: cmp.machine === 'size' ? cmp.size : null });
  return r && { ...r, words: compareWords(r) };   // names are those of the layout it is in
}
function compareNow() {
  if (!cmpOpen()) return;
  if (!state || ui.preview || !zoneIndex(cmp.a) || !compareWith().some(o => o.key === cmp.b)) { cmp.got = null; return closeSide(); }
  if (cmp.machine && cmp.machine !== 'size' && !instById(cmp.machine)?.placed) cmp.machine = '';
  const [kind, id] = [cmp.b.slice(0, cmp.b.indexOf(':')), cmp.b.slice(cmp.b.indexOf(':') + 1)];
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
  out.way = none ? '–' : r.way ? `${r.way.part ? 'Narrower than that: ' : ''}${cm(r.way.wide)} m wide${r.way.door ? `, through ${name(r.way.door)}` : ''}` : 'No straight way in found';
  out.clear = `${about(r.clear)} of ${about(r.area)} m²`;
  for (const k of ['bench', 'tools']) { const w = r.walks && r.walks[k]; out[k] = none ? '–' : w ? `${about(w.long)} m to ${name(w.id)}` : 'None can be walked to'; }
  out.reach = r.reaching.length ? andList(r.reaching.map(name)) : 'Nothing';
  return out;
}
const CMP_LINES = [['fit', () => (cmp.machine ? 'Does it fit?' : 'Biggest machine that fits')], ['way', () => 'Straight way in'], ['clear', () => 'Clear floor'], ['bench', () => 'Walk to a bench'], ['tools', () => 'Walk to tools'], ['reach', () => 'Zones reaching in']];
// how they differ, in words
function compareDiff(k, [a, b], [A, B]) {
  const say = (x, y, more, unit) => (x == null || y == null ? '' : Math.abs(x - y) < 0.2 ? 'About the same' : `${x > y ? A : B}: ${about(Math.abs(x - y))} ${unit} ${more}`);
  if (k === 'way') return say(a.way?.wide, b.way?.wide, 'wider', 'm');
  if (k === 'clear') return say(a.clear, b.clear, 'more', 'm²');
  if (k === 'bench' || k === 'tools') { const x = a.walks?.[k]?.long, y = b.walks?.[k]?.long; return x == null || y == null ? '' : Math.abs(x - y) < 0.2 ? 'About the same' : `${x < y ? A : B}: ${about(Math.abs(x - y))} m shorter`; }
  return '';
}
function drawComparePanel() {
  const box = $('#cmpDock'), [a, b] = cmp.got, names = [zoneOf(cmp.a).name, cmp.b.startsWith('bay:') ? zoneOf(cmp.b.slice(4)).name : 'As saved'];
  const held = box.contains(document.activeElement) ? document.activeElement.id : '', fits = state.instances.filter(i => i.placed && FITTED.includes(typeOf(i).libraryKey));
  const lines = CMP_LINES.filter(([k]) => k !== 'reach' || a?.reaching.length || b?.reaching.length);
  if (!lines.some(l => l[0] === cmp.line)) cmp.line = 'fit';
  const opt = (v, words, on) => `<option value="${esc(v)}" ${v === on ? 'selected' : ''}>${esc(words)}</option>`;
  box.innerHTML = `<label class="cmpq" for="cmpWith">Compare <b>${esc(names[0])}</b> with</label><select id="cmpWith">${compareWith().map(o => opt(o.key, o.words, cmp.b)).join('')}</select>
    <label class="cmpq" for="cmpMachine">Is there a machine you need to fit?</label><select id="cmpMachine">${opt('', 'No, show the biggest that fits', cmp.machine)}${fits.map(i => opt(i.id, nameOf(i), cmp.machine)).join('')}${opt('size', 'Yes, I’ll type its size', cmp.machine)}</select>
    ${cmp.machine === 'size' ? `<div class="cmpnums"><label>Length <input id="cmpLong" type="number" min="0.5" max="60" step="0.1" value="${cmp.size[0]}"> m</label><label>Width <input id="cmpWide" type="number" min="0.5" max="60" step="0.1" value="${cmp.size[1]}"> m</label></div>` : ''}
    <div class="cmpnums"><label>Room to walk round it <input id="cmpRound" type="number" min="0" max="5" step="0.1" value="${cmp.round}"> m</label></div>
    <div class="cmphead"><span><i style="background:${CMP_INK[0]}"></i>${esc(names[0])}</span><span><i style="background:${CMP_INK[1]}"></i>${esc(names[1])}</span></div>
    ${lines.map(([k, words]) => { const d = a && b ? compareDiff(k, [a, b], names) : ''; return `<button type="button" class="cmpline" id="cmp_${k}" data-line="${k}" aria-pressed="${k === cmp.line}"><b>${words()}</b><span>${esc(a ? a.words[k] : '–')}</span><span>${esc(b ? b.words[k] : 'Not in that layout')}</span>${d ? `<em>${esc(d)}</em>` : ''}</button>`; }).join('')}
    <p class="small muted">Press a line to see it on the floor. ${CMP_FOOT}</p>`;
  if (held) document.getElementById(held)?.focus({ preventScroll: true });
}
// the line pointed at, on both bays. What was saved is drawn dashed
function drawCompare() {
  if (!cmpOpen() || !cmp.got || g !== mainG) return;
  const px = PX, cs = state.grid.cellSize;
  cmp.got.forEach((r, n) => {
    if (!r) return;
    const ink = CMP_INK[n], old = n === 1 && !cmp.b.startsWith('bay:'), trace = (P, shut = true) => { g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x * px, y * px) : g.moveTo(x * px, y * px))); if (shut) g.closePath(); };
    const area = (P, soft = 0.16) => { trace(P); g.globalAlpha = soft; g.fill(); g.globalAlpha = 1; g.stroke(); };
    const words = (t, [x, y]) => { g.font = '700 12px Segoe UI, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(t).width + 10; g.fillStyle = '#fff'; g.globalAlpha = 0.92; g.fillRect(x * px - w / 2, y * px - 9, w, 18); g.globalAlpha = 1; g.fillStyle = ink; g.fillText(t, x * px, y * px); };
    const mid = P => [P.reduce((s, p) => s + p[0], 0) / P.length, P.reduce((s, p) => s + p[1], 0) / P.length];
    const things = ids => { if (!old) for (const id of ids) { const it = instById(id); if (it?.placed) { const [x0, y0, x1, y1] = squareBox(it), c = middleOf(it).map(v => v / cs); trace(boxPoly([x0, y0, x1, y1]).map(p => turnPoint(p, c, tiltOf(it)))); g.lineWidth = 3; g.stroke(); g.lineWidth = 2; } } };
    g.save();
    g.strokeStyle = g.fillStyle = ink; g.lineWidth = 2; g.setLineDash(old ? [6, 4] : []);
    const k = cmp.line, spot = r.spot?.outline || r.fit?.at;
    if (k === 'clear') { const b = bayShape(r.id) || bayBoxOf({ kind: 'zone', id: r.id }); if (b) area(areaOutline(b), 0.1); }
    else if (k === 'reach') things(r.reaching);
    else if (spot) {
      area(spot, k === 'fit' ? 0.2 : 0.08);
      if (k === 'fit') {
        const c = mid(spot), grow = spot.map((p, i) => { const q = spot[(i + 1) % 4], o = spot[(i + 3) % 4], u = (s, t) => { const l = Math.hypot(s[0] - t[0], s[1] - t[1]) || 1; return [(s[0] - t[0]) / l, (s[1] - t[1]) / l]; }, e = u(p, q), f = u(p, o), d = r.round / cs; return [p[0] + (e[0] + f[0]) * d, p[1] + (e[1] + f[1]) * d]; });
        g.setLineDash([3, 4]); g.lineWidth = 1; trace(grow); g.stroke(); g.setLineDash([]); g.lineWidth = 2;
        if (r.fit?.inWay) things(r.fit.inWay);
        words(r.spot ? twoLong(r.fit ? r.fit.size : r.spot.size) : 'Does not fit', c);
      } else if (k === 'way' && r.way) { area(r.way.outline, 0.22); words(`${cm(r.way.wide)} m`, mid(r.way.outline)); }
      else if (r.walks?.[k]) { const w = r.walks[k]; trace(w.path, false); g.lineWidth = 3; g.lineJoin = 'round'; g.stroke(); things([w.id]); words(`${about(w.long)} m`, mid(w.path.slice(-2))); }
    }
    g.restore();
  });
}
function wireCompare() {
  const box = $('#cmpDock'), num = (id, was, least) => { const v = +$(id).value; return v >= least && v <= 60 ? v : was; };
  box.addEventListener('change', e => {
    const id = e.target.id;
    if (id === 'cmpWith') cmp.b = e.target.value;
    else if (id === 'cmpMachine') cmp.machine = e.target.value;
    else if (id === 'cmpRound') cmp.round = Math.min(5, num('#cmpRound', cmp.round, 0));
    else if (id === 'cmpLong' || id === 'cmpWide') cmp.size = [num('#cmpLong', cmp.size[0], 0.5), num('#cmpWide', cmp.size[1], 0.5)];
    if (e.target.tagName === 'SELECT') cmp.line = 'fit';
    setTimeout(compareNow);   // once the next box has the keys, or they would be lost
  });
  const show = e => { const k = e.target.closest('[data-line]')?.dataset.line; if (!k || k === cmp.line) return; cmp.line = k; $$('#cmpDock [data-line]').forEach(b => b.setAttribute('aria-pressed', b.dataset.line === k)); render(); };
  box.addEventListener('pointerdown', show); box.addEventListener('click', show); box.addEventListener('focusin', show);
}
