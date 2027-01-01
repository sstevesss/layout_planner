/* ===================== MARKUP =====================
   Notes drawn over the plan, as with pens on a printed copy: for talking about a plan, and for handing one back with what should change.
   They are never part of the plan. Nothing is blocked, measured, counted or walked round because of one, and they stay where they are
   when things move. They go with the file, and on the sheet when asked for.
   state.marks, one list for each floor: { id, kind, color, px, pts, text?, len?, open? }. kind is one of MARK_KINDS. pts in metres: points along
   a pen line, the two ends of a line or arrow, two corners of a box or oval, where a label or text starts. px: how wide the line is, or how tall
   a label's letters are, in points of the screen. It is the same however far in the view is: only where the ink is goes by the plan.
   A label is a small round sign until it is pointed at; a click pins it open (open), which goes with the file. On paper all are open.
   Text is only its letters, always there, in the lines it was typed in.
   The ink is a layer of its own, the canvas #ink over the floor's: drawing on it never draws the floor again.
   Drawn with ui.mode 'markup' */
const MARK_KINDS = ['pen', 'high', 'line', 'arrow', 'box', 'oval', 'label', 'text'];
const MARK_COLOURS = { Red: '#dc2626', Orange: '#ea580c', Yellow: '#facc15', Green: '#16a34a', Blue: '#2563eb', Purple: '#9333ea', Black: '#111827' };
// how wide, in points: the least, the most, and to begin with. By what is drawn
const MARK_WIDE = { line: [1, 40, 4], high: [4, 60, 18], label: [10, 60, 18], text: [10, 60, 16] };
const MARK_WORDS = { label: 200, text: 2000 };   // the kinds that are words, and the most letters
const MARK_MOST = 3000, MARK_POINTS = 1500;
const wideFor = kind => (MARK_WIDE[kind] ? kind : 'line');
// tool: a kind, or 'pick' or 'rub'. now: the one being drawn, raw: every point the pointer gave for it. sel: the id of the one chosen. drag: it being moved. box: the words being typed
const pens = { tool: 'pen', color: MARK_COLOURS.Red, high: MARK_COLOURS.Yellow, px: { line: MARK_WIDE.line[2], high: MARK_WIDE.high[2], label: MARK_WIDE.label[2], text: MARK_WIDE.text[2] }, len: true, now: null, raw: [], sel: null, drag: null, rub: null, box: null, over: null };   // over: the label pointed at
const marks = () => (state && state.marks) || [];
const marking = () => ui.mode === 'markup';
const markById = id => marks().find(m => m.id === id);
const markPicked = () => (marking() && pens.sel ? markById(pens.sel) : null);
const markCopy = m => ({ ...m, pts: m.pts.map(p => p.slice()) });
const marksSaved = () => (marks().length ? { marks: marks().map(markCopy) } : {});
const widthIn = (kind, v) => { const [least, most, usual] = MARK_WIDE[wideFor(kind)]; return Number.isFinite(v) ? between(Math.round(v), least, most) : usual; };
function readMarks(list) {
  const num = v => Number.isFinite(v) && Math.abs(v) < 1e5, seen = new Set();
  return (Array.isArray(list) ? list : []).slice(0, MARK_MOST).filter(m => m && MARK_KINDS.includes(m.kind) && Array.isArray(m.pts) && m.pts.length && m.pts.every(p => Array.isArray(p) && p.length === 2 && p.every(num)) && (!MARK_WORDS[m.kind] || typeof m.text === 'string' && m.text.trim())
    && (['pen', 'high', 'label', 'text'].includes(m.kind) || m.pts.length === 2)).map(m => {
    let id = String(m.id || uid()); if (seen.has(id)) id = uid();
    seen.add(id);
    return { id, kind: m.kind, color: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : MARK_COLOURS.Red, px: widthIn(m.kind, m.px), pts: m.pts.slice(0, MARK_POINTS).map(p => p.slice()),
      ...(MARK_WORDS[m.kind] ? { text: m.text.trim().slice(0, MARK_WORDS[m.kind]) } : {}), ...(m.kind === 'label' && m.open === true ? { open: true } : {}), ...(m.len ? { len: true } : {}) };
  });
}

/* ---------- drawing them ---------- */
const markFont = z => `600 ${z}px system-ui, "Segoe UI", sans-serif`;
const MARK_SIGN = 26, MARK_LINE = 320;   // points: how big a label's sign is, and how long its lines may be when open
const labelOpen = m => !!(m.open || pens.over === m.id || pens.sel === m.id);
// where a label's plate is when open, in points: its lines, its letters' height and its box. `pin`: with room for the pin. `right`: no
// further than this, which moves it to the left
function labelBox(G, m, k, by = 1, pin = false, right = Infinity) {
  const z = m.px * by, pad = z * 0.4;
  G.save(); G.font = markFont(z);
  const rows = wrapText(G, m.text, Math.max(MARK_LINE * by, z * 12)), w = Math.max(...rows.map(t => G.measureText(t).width)) + pad * 2 + (pin ? 24 : 0);
  G.restore();
  const x = m.pts[0][0] * k;
  return { z, pad, rows, x: Math.max(Math.min(x, right - w), Math.min(x, 0)), y: m.pts[0][1] * k, w, h: rows.length * z * 1.2 + pad };
}
const TEXT_LINE = 1.3;   // from one line to the next, in letters' heights
function textBox(G, m, k, by = 1) {
  const z = m.px * by, rows = m.text.split('\n');
  G.save(); G.font = markFont(z);
  const w = Math.max(...rows.map(t => G.measureText(t).width));
  G.restore();
  return { z, rows, x: m.pts[0][0] * k, y: m.pts[0][1] * k, w, h: rows.length * z * TEXT_LINE };
}
// as it is on the screen now: its sign, or its plate
function labelShown(m, k) {
  if (!labelOpen(m)) return { sign: true, x: m.pts[0][0] * k, y: m.pts[0][1] * k, w: MARK_SIGN, h: MARK_SIGN };
  const w = $('#canvasWrap'), over = pens.over === m.id && !pens.drag;
  return labelBox(mainG, m, k, 1, over, over && !m.open ? w.scrollLeft + w.clientWidth - cv.offsetLeft - 8 : Infinity);
}
// a round sign in the label's colour: lines of writing, or a letter that stands for it on paper
function drawLabelSign(G, m, q, letter = '') {
  const R = q.w / 2, X = q.x + R, Y = q.y + R;
  G.setLineDash([]); G.lineCap = 'round';
  G.beginPath(); G.arc(X, Y, R - 1, 0, 7); G.fillStyle = m.color; G.fill(); G.lineWidth = 2; G.strokeStyle = '#ffffff'; G.stroke();
  G.strokeStyle = m.color === MARK_COLOURS.Yellow ? '#111827' : '#ffffff';
  if (letter) { G.fillStyle = G.strokeStyle; G.font = markFont(R * 1.15); G.textAlign = 'center'; G.textBaseline = 'middle'; return G.fillText(letter, X, Y + R * 0.06); }
  G.beginPath(); for (const [y, x] of [[-4, 5], [0, 5], [4, 1]]) { G.moveTo(X - 5, Y + y); G.lineTo(X + x, Y + y); } G.stroke();
}
// a drawing pin: filled when it holds the label open
function drawLabelPin(G, x, y, on, ink) {
  G.save(); G.translate(x, y); G.rotate(on ? 0 : 0.6); G.lineWidth = 1.5; G.lineJoin = G.lineCap = 'round'; G.strokeStyle = G.fillStyle = ink;
  G.beginPath(); G.moveTo(-3, -7); G.lineTo(3, -7); G.lineTo(2, -2); G.lineTo(5, 2); G.lineTo(-5, 2); G.lineTo(-2, -2); G.closePath(); if (on) G.fill(); G.stroke();
  G.beginPath(); G.moveTo(0, 2); G.lineTo(0, 7); G.stroke(); G.restore();
}
// k: points for a metre. by: how many points of the drawing make one of the screen's
// shown: where a label is on the screen. Without it, it is open
function drawMark(G, m, k, by = 1, shown = null) {
  const at = p => [p[0] * k, p[1] * k], w = m.px * by, P = m.pts.map(at), [a, b] = P;
  G.save();
  G.strokeStyle = G.fillStyle = m.color; G.lineWidth = w; G.lineCap = G.lineJoin = 'round'; G.setLineDash([]);
  if (m.kind === 'label') {
    const q = shown || labelBox(G, m, k, by), ink = m.color === MARK_COLOURS.Yellow ? '#111827' : m.color;
    if (q.sign) { drawLabelSign(G, m, q); return G.restore(); }
    G.fillStyle = '#ffffff'; G.lineWidth = Math.max(1, q.z / 10);
    G.beginPath(); G.roundRect(q.x, q.y, q.w, q.h, q.z * 0.25); G.fill(); G.stroke();
    G.fillStyle = ink; G.font = markFont(q.z); G.textAlign = 'left'; G.textBaseline = 'middle';
    q.rows.forEach((t, i) => G.fillText(t, q.x + q.pad, q.y + q.pad / 2 + q.z * (1.2 * i + 0.65)));
    if (shown && pens.over === m.id && !pens.drag) drawLabelPin(G, q.x + q.w - 14, q.y + q.h / 2, m.open, ink);
  } else if (m.kind === 'text') {
    const q = textBox(G, m, k, by);
    G.font = markFont(q.z); G.textAlign = 'left'; G.textBaseline = 'middle';
    q.rows.forEach((t, i) => G.fillText(t, q.x, q.y + q.z * TEXT_LINE * (i + 0.5)));
  } else if (m.kind === 'box' || m.kind === 'oval') {
    const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), W = Math.abs(a[0] - b[0]), H = Math.abs(a[1] - b[1]);
    G.beginPath();
    if (m.kind === 'box') G.rect(x, y, W, H); else G.ellipse(x + W / 2, y + H / 2, W / 2, H / 2, 0, 0, 7);
    G.stroke();
  } else {
    if (m.kind === 'high') { G.globalAlpha *= 0.4; G.lineCap = 'butt'; }
    let end = b;
    if (m.kind === 'arrow') {
      const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / n, (b[1] - a[1]) / n], head = Math.min(n, Math.max(9 * by, w * 4));
      end = [b[0] - u[0] * head * 0.8, b[1] - u[1] * head * 0.8];   // the line stops inside the head, which comes to a point
      G.beginPath(); G.moveTo(...b);
      for (const s of [1, -1]) G.lineTo(b[0] - u[0] * head - u[1] * s * head * 0.45, b[1] - u[1] * head + u[0] * s * head * 0.45);
      G.closePath(); G.fill();
    }
    G.beginPath(); G.moveTo(...a);
    if (m.kind === 'arrow' || m.kind === 'line') G.lineTo(...end);
    else if (P.length < 3) G.lineTo(...(b || [a[0] + 0.01, a[1]]));
    else { for (let i = 1; i < P.length - 1; i++) G.quadraticCurveTo(...P[i], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2); G.lineTo(...P[P.length - 1]); }
    G.stroke();
    if (m.kind === 'line' && m.len) textPlate(G, markLength(m), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 12 * by);
  }
  G.restore();
}
const markLength = m => `${fmtM(Math.hypot(m.pts[1][0] - m.pts[0][0], m.pts[1][1] - m.pts[0][1]))} m`;
/* ---------- on paper ---------- */
// Nothing opens on paper, so a short label is written where it is. One that would cover more of the drawing than this, in points of the
// screen, is a letter there, with its words under the drawing. Letters, as the traffic plan numbers what there is to look at
const MARK_NOTE = 230;
const onSheet = (m, bb, cs) => { const [x, y] = m.pts[0].map(v => v / cs); return x >= bb.x0 && y >= bb.y0 && x <= bb.x1 + 1 && y <= bb.y1 + 1; };
const letterFor = n => (n > 25 ? letterFor(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + n % 26);
// [{ m, letter }] of those, in the order they are read. bb: the squares on the sheet
function markNotes(bb) {
  const cs = state.grid.cellSize, row = m => Math.round(m.pts[0][1] / cs / Math.max(1, (bb.y1 - bb.y0) / 12));
  return marks().filter(m => m.kind === 'label' && onSheet(m, bb, cs)).filter(m => { const q = labelBox(mainG, m, 1); return q.rows.length > 1 || q.w > MARK_NOTE; })
    .sort((a, b) => row(a) - row(b) || a.pts[0][0] - b.pts[0][0]).map((m, i) => ({ m, letter: letterFor(i) }));
}
// room on the sheet for all that is drawn over the plan
function boxWithMarks(bb) {
  const { cols, rows, cellSize: cs } = state.grid, out = { ...bb };
  for (const m of marks()) for (const [x, y] of m.pts) {
    if (!(x >= 0 && y >= 0 && x <= cols * cs && y <= rows * cs)) continue;
    out.x0 = Math.min(out.x0, Math.floor(x / cs)); out.y0 = Math.min(out.y0, Math.floor(y / cs)); out.x1 = Math.max(out.x1, Math.min(cols, Math.ceil(x / cs)) - 1); out.y1 = Math.max(out.y1, Math.min(rows, Math.ceil(y / cs)) - 1);
  }
  return out;
}
function drawMarksOnSheet(G, px, bb, by) {
  const k = px / state.grid.cellSize, notes = new Map(markNotes(bb).map(n => [n.m.id, n.letter]));
  for (const m of marks()) {
    if (notes.has(m.id)) drawLabelSign(G, m, { x: m.pts[0][0] * k, y: m.pts[0][1] * k, w: MARK_SIGN * by }, notes.get(m.id));
    else drawMark(G, m, k, by, m.kind === 'label' ? labelBox(G, m, k, by, false, (bb.x1 + 1) * px - 4) : null);
  }
}
// the words under the drawing. draw(G, x, y) has the letter and its lines; h is the height
function notesBlock(notes, w, G, size = 13) {
  const RH = Math.round(size * 1.5), R = Math.round(size * 0.8);
  G.font = `${size}px Segoe UI, Arial, sans-serif`;
  const rows = notes.map(n => ({ ...n, lines: wrapText(G, n.m.text, w - R * 2 - 12) })), high = q => q.lines.length * RH + 8;
  return { h: 34 + rows.reduce((s, q) => s + high(q), 0), rows, high, line(G, q, x, y) {
    drawLabelSign(G, q.m, { x, y: y + RH / 2 - R, w: R * 2 }, q.letter);
    G.font = `${size}px Segoe UI, Arial, sans-serif`; G.fillStyle = '#111827'; G.textAlign = 'left'; G.textBaseline = 'middle';
    q.lines.forEach((t, i) => G.fillText(t, x + R * 2 + 12, y + RH * (i + 0.5)));
  }, draw(G, x, y) {
    G.textBaseline = 'middle'; G.textAlign = 'left'; G.fillStyle = '#4b5563'; G.font = '700 12px Segoe UI, Arial, sans-serif';
    G.fillText('NOTES ON THE DRAWING', x, y + 8, w); y += 24;
    for (const q of rows) { this.line(G, q, x, y); y += high(q); }
    G.textBaseline = 'alphabetic';
  } };
}
// in a picture of the screen, as they are there
function drawMarks(G, px, cs) { for (const m of marks()) drawMark(G, m, px / cs, 1, m.kind === 'label' ? labelShown(m, px / cs) : null); }

/* ---------- the layer ---------- */
// The canvas is a little larger than the view and lies in the same scrolling room as the floor, so the two move as one. It is laid
// again when the view comes near its edge, and after every drawing of the floor
const INK_SPARE = 240;
const ink = { el: null, G: null, due: 0, box: null };
function inkSoon() { if (!ink.due) ink.due = requestAnimationFrame(() => { ink.due = 0; drawInk(); }); }
function drawInk() {
  if (!state) return;
  const seen = looking();
  if (seen) return inLayout(seen, drawInk);
  const none = !marking() && !ui.showMarks || !marks().length && !pens.now;
  if (!ink.el) {
    if (none) return;
    ink.el = document.createElement('canvas'); ink.el.id = 'ink'; ink.el.setAttribute('aria-hidden', 'true');
    ink.G = ink.el.getContext('2d'); $('#canvasWrap').append(ink.el);
  }
  ink.el.classList.toggle('hidden', none);
  ink.box = null;
  if (none) return;
  const w = $('#canvasWrap'), dpr = window.devicePixelRatio || 1, X = cv.offsetLeft, Y = cv.offsetTop, all = [Math.max(w.clientWidth, X * 2 + cv.offsetWidth), Math.max(w.clientHeight, Y * 2 + cv.offsetHeight)];
  const x = Math.floor(Math.max(0, w.scrollLeft - INK_SPARE)), y = Math.floor(Math.max(0, w.scrollTop - INK_SPARE));
  const W = Math.floor(Math.min(all[0], w.scrollLeft + w.clientWidth + INK_SPARE) - x), H = Math.floor(Math.min(all[1], w.scrollTop + w.clientHeight + INK_SPARE) - y);
  if (!(W > 0 && H > 0)) return;
  const { el, G } = ink, cw = Math.round(W * dpr), ch = Math.round(H * dpr);
  if (el.width !== cw || el.height !== ch) { el.width = cw; el.height = ch; el.style.width = W + 'px'; el.style.height = H + 'px'; }
  el.style.left = x + 'px'; el.style.top = y + 'px';
  ink.box = { x, y, W, H, all };
  G.setTransform(dpr, 0, 0, dpr, 0, 0); G.clearRect(0, 0, W, H);
  G.translate(X - x, Y - y);
  drawMarkup(G, [x - X, y - Y, x - X + W, y - Y + H]);
}
// the view has moved: nothing to do while the ink laid still covers it
function inkMoved() {
  const b = ink.box, w = $('#canvasWrap');
  if (!b) return;
  const near = (from, to, view, len, most) => (from > 0 && view < from + 40) || (to < most - 1 && view + len > to - 40);
  if (near(b.x, b.x + b.W, w.scrollLeft, w.clientWidth, b.all[0]) || near(b.y, b.y + b.H, w.scrollTop, w.clientHeight, b.all[1])) drawInk();
}
// with the one being drawn, and the one chosen. view: the part of the floor it is for, in points
function drawMarkup(g, view) {
  const k = ui.px / state.grid.cellSize, gone = pens.rub ? pens.rub.ids : null;
  // the one pointed at lies over the others
  for (const m of marks().slice().sort((a, b) => (a.id === pens.over) - (b.id === pens.over))) {
    if (pens.box?.id === m.id) continue;
    const [x0, y0, x1, y1] = markBounds(m, k).map(v => v * k), by = m.px * 3 + 60;
    if (x1 + by < view[0] || x0 - by > view[2] || y1 + by < view[1] || y0 - by > view[3]) continue;
    g.save(); if (gone && gone.has(m.id)) g.globalAlpha = 0.15; drawMark(g, m, k, 1, m.kind === 'label' ? labelShown(m, k) : null); g.restore();
  }
  if (pens.now) { drawMark(g, pens.now, k); if (pens.now.kind === 'line' && !pens.now.len) textPlate(g, markLength(pens.now), pens.now.pts[1][0] * k, pens.now.pts[1][1] * k - 18, 12); }
  const m = markPicked();
  if (!m) return;
  const [x0, y0, x1, y1] = markBounds(m, k).map(v => v * k);
  g.save();
  g.strokeStyle = '#2e5eaa'; g.lineWidth = 1.5; g.setLineDash([5, 4]); g.strokeRect(x0 - 6, y0 - 6, x1 - x0 + 12, y1 - y0 + 12);
  g.setLineDash([]); g.fillStyle = '#ffffff';
  for (const p of markGrips(m)) { g.beginPath(); g.arc(p[0] * k, p[1] * k, 6, 0, 7); g.fill(); g.stroke(); }
  g.restore();
}
const markGrips = m => (['line', 'arrow', 'box', 'oval'].includes(m.kind) ? m.pts : []);
function markBounds(m, k) {   // metres
  if (MARK_WORDS[m.kind]) { const q = m.kind === 'text' ? textBox(mainG, m, k) : labelShown(m, k); return [q.x, q.y, q.x + q.w, q.y + q.h].map(v => v / k); }
  const xs = m.pts.map(p => p[0]), ys = m.pts.map(p => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/* ---------- finding one under the pointer ---------- */
const toRun = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], n = dx * dx + dy * dy, t = n ? between(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / n, 0, 1) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
function markRuns(m) {
  const [a, b] = m.pts;
  if (m.kind === 'box') { const c = [b[0], a[1]], d = [a[0], b[1]]; return [[a, c], [c, b], [b, d], [d, a]]; }
  if (m.kind === 'oval') { const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, at = i => [x + Math.abs(a[0] - b[0]) / 2 * Math.cos(i * Math.PI / 16), y + Math.abs(a[1] - b[1]) / 2 * Math.sin(i * Math.PI / 16)]; return Array.from({ length: 32 }, (_, i) => [at(i), at(i + 1)]); }
  return m.pts.length < 2 ? [[a, a]] : m.pts.slice(1).map((p, i) => [m.pts[i], p]);
}
function markAt(p, touch) {
  const k = ui.px / state.grid.cellSize, near = (touch ? 14 : 7) / k;
  const on = pens.over && markById(pens.over);   // what is open over others is the one meant
  return [...marks(), ...(on ? [on] : [])].findLast(m => {
    if (MARK_WORDS[m.kind]) { const [x0, y0, x1, y1] = markBounds(m, k); return p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1; }
    return markRuns(m).some(([a, b]) => toRun(p, a, b) <= near + m.px / 2 / k);
  }) || null;
}

/* ---------- labels that open ---------- */
// when one can be opened or pinned: with nothing else in hand that the press could be meant for
const labelsListen = () => !!state && ui.showMarks && marks().length > 0 && !looking() && !ui.preview && !ns.hand && !pens.box && !pens.now && !pens.drag && (marking() ? ['label', 'pick', 'rub'].includes(pens.tool)
  : (ui.mode === 'arrange' || ui.mode === 'traffic' && ui.traffic.tool === 'select') && !ui.placing && !ui.picking && !ui.bgTool && !wt.on && !bay.on && !moving() && !ui.drag && !ui.traffic.drag);
const overInkRoom = e => e.target === cv || e.target === $('#canvasWrap');   // an open label can reach past the edge of the floor
function labelUnder(e) { const m = overInkRoom(e) && labelsListen() ? markAt(metresAt(e), e.pointerType === 'touch') : null; return m?.kind === 'label' ? m : null; }
function overLabel(id) {
  if (pens.over === id) return;
  pens.over = id; $('#canvasWrap').classList.toggle('onlabel', !!id); inkSoon();
}
function pinLabel(m) { if (m.open) delete m.open; else m.open = true; autosave(); updateSelTools(); inkSoon(); }

window.addEventListener('pointermove', e => { if (pens.over && !overInkRoom(e) || !e.buttons && e.pointerType !== 'touch') overLabel(labelUnder(e)?.id || null); }, true);
// Heard here, before any other file: a label lies over everything, so a press on one is for nothing under it.
// Outside Mark up, a click on a label pins it or folds it, and does nothing to the plan under it
let labelPress = 0;
window.addEventListener('pointerdown', e => {
  labelPress = 0;
  const m = !marking() && e.button === 0 && !e.shiftKey && labelUnder(e);
  if (!m) return;
  e.preventDefault(); e.stopImmediatePropagation(); labelPress = Date.now();
  pinLabel(m); overLabel(e.pointerType === 'touch' ? null : m.id);
}, true);
for (const k of ['click', 'dblclick']) window.addEventListener(k, e => { if (labelPress && overInkRoom(e) && Date.now() - labelPress < 800) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);

/* ---------- the pointer ---------- */
const mm3 = p => p.map(v => Math.round(v * 1e4) / 1e4);   // fine enough for the furthest in
const markInk = () => (pens.tool === 'high' ? pens.high : pens.color);
function setMarks(list) { state.marks = list; if (!list.length) delete state.marks; if (pens.sel && !markById(pens.sel)) pens.sel = null; marksChanged(); }
function marksChanged() { autosave(); updateSelTools(); drawMarkPanel(); inkSoon(); }
// a straight line goes along, up or at 45 degrees when it is nearly so already. Alt: exactly where the pointer is
function markEnd(a, p, kind, e) {
  if (e.altKey || !['line', 'arrow'].includes(kind)) return p;
  const n = Math.hypot(p[0] - a[0], p[1] - a[1]), deg = Math.atan2(p[1] - a[1], p[0] - a[0]) * 180 / Math.PI, near = Math.round(deg / 45) * 45;
  return Math.abs(deg - near) > 4 ? p : [a[0] + n * Math.cos(near * Math.PI / 180), a[1] + n * Math.sin(near * Math.PI / 180)];
}
function markDown(e) {
  if (e.button !== 0 || pens.now || pens.drag || pens.rub) return;
  e.preventDefault();
  const p = metresAt(e), touch = e.pointerType === 'touch';
  if (pens.box) return keepLabel();   // a press away from the words keeps them, and starts nothing else
  if (MARK_WORDS[pens.tool]) { const m = markAt(p, touch); return m?.kind === pens.tool ? typeLabel(m.pts[0], m) : typeLabel(p); }
  try { cv.setPointerCapture(e.pointerId); } catch (err) { /* the pointer has already gone */ }
  if (pens.tool === 'rub') { pens.rub = { ids: new Set(), id: e.pointerId }; return markMove(e); }
  if (pens.tool === 'pick') {
    const was = markPicked(), near = (touch ? 16 : 9) / ui.px * state.grid.cellSize, grip = was ? markGrips(was).findIndex(q => farApart(q, p) <= near) : -1, m = grip >= 0 ? was : markAt(p, touch);
    pens.sel = m ? m.id : null;
    if (m) pens.drag = { m, grip, from: p, pts: m.pts.map(q => q.slice()), at: [e.clientX, e.clientY], id: e.pointerId };
    updateSelTools(); drawMarkPanel(); return inkSoon();
  }
  pens.sel = null;
  pens.now = { id: uid(), kind: pens.tool, color: markInk(), px: pens.px[wideFor(pens.tool)], pts: ['pen', 'high'].includes(pens.tool) ? [p] : [p, p.slice()], ...(pens.tool === 'line' && pens.len ? { len: true } : {}) };
  pens.raw = [p];
  pens.press = { at: [e.clientX, e.clientY], id: e.pointerId };
  inkSoon();
}
function markMove(e) {
  if (pens.rub && pens.rub.id === e.pointerId) { const m = markAt(metresAt(e), e.pointerType === 'touch'); if (m) { pens.rub.ids.add(m.id); inkSoon(); } return; }
  const d = pens.drag;
  if (d && d.id === e.pointerId) {
    if (!d.moved && Math.hypot(e.clientX - d.at[0], e.clientY - d.at[1]) < 4) return;
    if (!d.moved) { d.moved = true; d.entry = undoEntry(); }
    const p = metresAt(e);
    if (d.grip >= 0) d.m.pts[d.grip] = mm3(markEnd(d.pts[1 - d.grip], p, d.m.kind, e)); else d.m.pts = d.pts.map(q => mm3([q[0] + p[0] - d.from[0], q[1] + p[1] - d.from[1]]));
    return inkSoon();
  }
  if (!pens.now || pens.press.id !== e.pointerId) return;
  const { kind, pts } = pens.now;
  if (kind === 'pen' || kind === 'high') { const all = e.getCoalescedEvents?.() || []; for (const q of all.length ? all : [e]) pens.raw.push(metresAt(q)); pens.now.pts = inkLine(pens.raw, state.grid.cellSize / ui.px); }
  else pts[1] = markEnd(pts[0], metresAt(e), kind, e);
  inkSoon();
}
function markUp(e) {
  if (pens.rub && pens.rub.id === e.pointerId) { const { ids } = pens.rub; pens.rub = null; if (ids.size) { pushUndo(); setMarks(marks().filter(m => !ids.has(m.id))); } return inkSoon(); }
  if (pens.drag && pens.drag.id === e.pointerId) { const d = pens.drag; pens.drag = null; if (d.moved) { pushUndoEntry(d.entry); marksChanged(); } return; }
  if (!pens.now || pens.press.id !== e.pointerId) return;
  const m = pens.now, free = m.kind === 'pen' || m.kind === 'high', far = Math.hypot(e.clientX - pens.press.at[0], e.clientY - pens.press.at[1]);
  pens.now = null;
  // a click is not a line or a box. With the pen it is a dot
  if (!free && far < 5) { inkSoon(); return toast('Press and drag to draw it'); }
  if (marks().length >= MARK_MOST) { inkSoon(); return toast('There is no room for more markup on this floor. Rub some out first'); }
  m.pts = m.pts.map(mm3);
  pushUndo(); setMarks([...marks(), m]);
}
function leaveMark() { const d = pens.drag; if (d) d.m.pts = d.pts; const any = d || pens.now || pens.rub; pens.drag = pens.now = pens.rub = null; if (any) inkSoon(); return !!any; }
// A smooth line from where the pointer was. It is given in whole points of the screen, which shows as steps once looked at closer:
// so points are taken at even spaces along it, and each is moved to the middle of those round it. The ends stay. one: metres for a point
function inkLine(raw, one) {
  let pts = [raw[0]], left = 2 * one;
  for (let i = 1; i < raw.length; i++) {
    let a = raw[i - 1]; const b = raw[i]; let n = farApart(a, b);
    while (n >= left) { const t = left / n; a = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; pts.push(a); n -= left; left = 2 * one; }
    left -= n;
  }
  const end = raw[raw.length - 1];
  if (farApart(end, pts[pts.length - 1]) > one / 10) pts.push(end);
  for (let go = 0; go < 2; go++) pts = pts.map((p, i) => {
    const r = Math.min(3, i, pts.length - 1 - i);
    let x = 0, y = 0, sum = 0;
    for (let d = -r; d <= r; d++) { const q = pts[i + d], by = r + 1 - Math.abs(d); x += q[0] * by; y += q[1] * by; sum += by; }
    return [x / sum, y / sum];
  });
  do pts = pts.filter((p, i) => !(i % 2) || i === pts.length - 1); while (pts.length > MARK_POINTS);
  return pts;
}

/* ---------- words ---------- */
// typed where they will be. m: the label being changed
function typeLabel(at, m = null) {
  const kind = m ? m.kind : pens.tool === 'text' ? 'text' : 'label', free = kind === 'text';
  const q = m || { pts: [at], px: pens.px[kind], color: pens.color, text: '' }, k = ui.px / state.grid.cellSize, r = cv.getBoundingClientRect(), z = Math.max(12, q.px), box = document.createElement(free ? 'textarea' : 'input');
  if (!free) box.type = 'text';
  box.maxLength = MARK_WORDS[kind]; box.id = 'markWords'; box.className = kind; box.setAttribute('aria-label', free ? 'Text on the plan' : 'Words on the label'); box.placeholder = free ? 'Type here' : 'Type, then Enter'; box.value = q.text;
  box.style.fontSize = z + 'px'; box.style.color = q.color === MARK_COLOURS.Yellow ? '' : q.color;
  box.style.left = between(r.left + at[0] * k, 4, innerWidth - 220) + 'px'; box.style.top = between(r.top + at[1] * k, 4, innerHeight - z * 2) + 'px';
  // text is typed just where it will be: the box is its dashed edge, and grows with it
  const grow = () => { const b = textBox(mainG, { px: z, pts: [[0, 0]], text: box.value || 'Type here' }, 1); box.style.width = b.w + z + 'px'; box.style.height = b.h + 4 + 'px'; };
  if (free) { grow(); box.addEventListener('input', grow); }
  pens.box = { el: box, at: mm3(at), id: m?.id, kind, px: q.px, color: q.color };
  pens.sel = null;
  box.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && (!free || e.ctrlKey || e.metaKey) || e.key === 'Escape' && free) { e.preventDefault(); keepLabel(); } else if (e.key === 'Escape') { e.preventDefault(); dropLabel(); } });
  box.addEventListener('blur', () => { if (pens.box?.el === box) keepLabel(); });
  document.body.append(box);
  inkSoon();
  setTimeout(() => { if (pens.box?.el === box) { box.focus(); box.select(); } });
}
function dropLabel() { const b = pens.box; pens.box = null; if (b) { b.el.remove(); inkSoon(); } return b; }
function keepLabel() {
  const b = pens.box;
  if (!b) return;
  const text = b.el.value.trim(), m = b.id && markById(b.id);
  dropLabel();
  if (m ? text === m.text : !text) return;
  pushUndo();
  const id = uid();
  if (!m) { if (b.kind === 'label') pens.over = id; return setMarks([...marks(), { id, kind: b.kind, color: b.color, px: b.px, pts: [b.at], text }]); }   // open until the pointer moves away
  if (!text) return setMarks(marks().filter(o => o !== m));
  m.text = text; marksChanged();
}

/* ---------- the tool and its panel ---------- */
const MARK_HINTS = { pen: 'Press and draw.', high: 'Press and draw over what matters.', line: 'Press and drag. It straightens when nearly level.', arrow: 'Drag from the words to what they are about.', box: 'Drag it out, corner to corner.', oval: 'Drag it out, corner to corner.', label: 'Click where the words go. Click a label to change its words.', text: 'Click where it goes and type. Click away when done.', rub: 'Press on markup to rub it out. The plan is not touched.', pick: 'Click markup to choose it, then drag it.' };
function startMarkup() {
  if (ui.preview) exitPreview();
  if (ui.placing) stopPlacing();
  stopWall(); deselect(); ui.wall = ui.guide = ui.building = null;
  if (!ui.showMarks) { ui.showMarks = true; $('#optMarks').checked = true; $('#optMarks').dispatchEvent(new Event('change')); }
  setMode('markup');
  cv.style.cursor = 'crosshair';
}
function endMarkup() { keepLabel(); leaveMark(); pens.sel = null; }
function setMarkTool(tool) {
  keepLabel(); pens.tool = tool; if (tool !== 'pick') pens.sel = null;
  if (!marking()) startMarkup();
  cv.style.cursor = tool === 'pick' ? 'default' : 'crosshair';
  updateSelTools(); drawMarkPanel(); inkSoon();
}
// a colour or width set with markup chosen changes that too. A slide of the width is one step of Undo
function setMarkInk({ color, px }) {
  const m = markPicked(), kind = m ? m.kind : pens.tool;
  if (color) {
    if (m) { pushUndo(); m.color = color; }
    pens[kind === 'high' ? 'high' : 'color'] = color;
  }
  if (px) {
    if (m) { pens.slide = pens.slide || undoEntry(); m.px = widthIn(kind, px); }
    pens.px[wideFor(kind)] = widthIn(kind, px);
  }
  if (m) marksChanged(); else drawMarkPanel();
}
function endSlide() { const was = pens.slide; pens.slide = null; if (was) { pushUndoEntry(was); marksChanged(); } }
function removeMark() { const m = markPicked(); if (!m) return false; pushUndo(); setMarks(marks().filter(o => o !== m)); return true; }
async function clearMarks() {
  const n = marks().length;
  if (!n || !await ask(`All ${n} pieces of markup on this floor go. The plan itself stays as it is. Undo brings them back.`, { title: 'Clear the markup?', okText: 'Clear it', danger: true })) return;
  pushUndo(); setMarks([]);
}
function markBar(el) {
  const m = markPicked();
  if (!m) return void (el.innerHTML = `<span class="hint">${MARK_HINTS[pens.tool]}</span>`);
  el.innerHTML = `${MARK_WORDS[m.kind] ? `<button class="b" type="button" data-mark="words">${icon('edit')}<span>Change words</span></button>` : ''}${m.kind === 'label' ? `<button class="b" type="button" data-mark="pin" aria-pressed="${!!m.open}" title="Open all the time, for everyone who opens this file. Otherwise it opens when pointed at">${icon('pin')}<span>${m.open ? 'Fold up' : 'Keep open'}</span></button>` : ''}<button class="b" type="button" data-mark="remove">${icon('trash')}<span>Remove</span></button><span class="hint">Drag it to move it.</span>`;
}
// other floors with markup on them, so that none is missed
function markedElsewhere() {
  const root = siteState(), out = [];
  if (site.at && root.marks?.length) out.push({ name: 'The site', n: root.marks.length, at: null });
  for (const p of root.places || []) for (const f of p.storeys) {
    const a = areaOnSite(p.area), n = f.s.marks?.length;
    if (a && n && !(site.at && site.at.area === p.area && site.at.storey === f.id)) out.push({ name: placeName(a) + (p.storeys.length > 1 ? ', ' + f.name : ''), n, at: { area: p.area, storey: f.id } });
  }
  return out;
}
function drawMarkPanel() {
  const box = $('#markPanel');
  if (!box || box.classList.contains('hidden')) return;
  const m = markPicked(), ink = m ? m.color : markInk(), press = (b, is) => { b.classList.toggle('on', is); b.setAttribute('aria-pressed', is); };
  $$('#markPanel [data-draw]').forEach(b => press(b, marking() && b.dataset.draw === pens.tool));
  $$('#markPanel [data-ink]').forEach(b => press(b, b.dataset.ink === ink));
  const kind = m ? m.kind : pens.tool, [least, most] = MARK_WIDE[wideFor(kind)], wide = $('#markWide'), px = m ? m.px : pens.px[wideFor(kind)];
  wide.min = least; wide.max = most; wide.value = px;
  $('#markWideSays').textContent = px + ' px'; wide.setAttribute('aria-valuetext', px + ' pixels');
  $('#markWideName').textContent = MARK_WORDS[kind] ? 'Letter height' : 'Line width';
  $('#markWideRow').classList.toggle('hidden', !m && ['rub', 'pick'].includes(kind));
  $('#markLen').checked = pens.len;
  $('#markLenRow').classList.toggle('hidden', pens.tool !== 'line');
  $('#markClear').disabled = !marks().length;
  const list = markedElsewhere();
  $('#markElse').innerHTML = list.length ? `<h3>Markup on other floors</h3>${list.map((q, i) => `<button type="button" class="prow" data-go="${i}"><span>${esc(q.name)}<small>${q.n} ${q.n === 1 ? 'piece' : 'pieces'}</small></span></button>`).join('')}` : '';
  $$('#markElse [data-go]').forEach(b => (b.onclick = () => { const q = list[b.dataset.go]; goFloor(q.at); }));
}
function wireMarkup() {
  $('#markInks').innerHTML = Object.entries(MARK_COLOURS).map(([name, c]) => `<button type="button" data-ink="${c}" title="${name}" aria-label="${name}"><i style="background:${c}"></i></button>`).join('');
  $$('#markPanel [data-draw]').forEach(b => b.addEventListener('click', () => {
    setMarkTool(b.dataset.draw);
    if (onPhone()) { ns.armed = false; keepFit(() => { ns.side = null; }); drawFrame(); }   // the floor needs the room
  }));
  $$('#markPanel [data-ink]').forEach(b => b.addEventListener('click', () => setMarkInk({ color: b.dataset.ink })));
  const wide = $('#markWide');
  wide.addEventListener('input', () => setMarkInk({ px: +wide.value }));
  wide.addEventListener('change', endSlide);
  wide.addEventListener('pointerup', () => setTimeout(() => wide.blur()));   // so that Delete and Undo go to the markup again
  $('#canvasWrap').addEventListener('scroll', inkMoved, { passive: true });
  new ResizeObserver(() => { if (ink.box) inkSoon(); }).observe($('#canvasWrap'));
  $('#markLen').addEventListener('change', e => { pens.len = e.target.checked; });
  $('#markClear').addEventListener('click', clearMarks);
  window.addEventListener('pointermove', e => { if (marking() && (pens.now || pens.drag || pens.rub)) markMove(e); });
  window.addEventListener('pointerup', e => { if (marking()) markUp(e); });
  window.addEventListener('pointercancel', leaveMark);
  cv.addEventListener('dblclick', e => { if (!marking()) return; e.preventDefault(); e.stopImmediatePropagation(); const m = pens.tool === 'pick' && markAt(metresAt(e)); if (MARK_WORDS[m?.kind]) typeLabel(m.pts[0], m); }, true);
  $('#selTools').addEventListener('click', e => { const a = e.target.closest('[data-mark]')?.dataset.mark, m = markPicked(); if (a === 'remove') removeMark(); else if (a === 'pin' && m) pinLabel(m); else if (a === 'words' && m) typeLabel(m.pts[0], m); });
  // where the plan is moved or zoomed under the words being typed, they are kept first
  $('#canvasWrap').addEventListener('scroll', () => { if (pens.box && document.activeElement === pens.box.el) keepLabel(); });
  window.addEventListener('keydown', e => {
    if (!marking() || modalOpen() || dlgOpen() || $('.menu.open') || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.key === 'Escape') { stop(); if (leaveMark()) return; if (pens.sel) { pens.sel = null; updateSelTools(); drawMarkPanel(); return inkSoon(); } LAY_TOOLS.choose(); drawStrip(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { stop(); removeMark(); }
  }, true);
}
