/* ===================== MARKUP =====================
   Notes drawn over the plan, as with pens on a printed copy: for talking about a plan, and for handing one back with what should change.
   They are never part of the plan. Nothing is blocked, measured, counted or walked round because of one, and they stay where they are
   when things move. They go with the file, and on the sheet when asked for.
   state.marks, one list for each floor: { id, kind, color, w, pts, text?, len? }. kind is one of MARK_KINDS. pts in metres: every point
   of a pen line, the two ends of a line or arrow, two corners of a box or oval, where a label starts. w: how thick in metres, or how
   tall a label's letters are: as it looked at the zoom it was drawn at, so that it grows and shrinks with the plan as ink does.
   Drawn with ui.mode 'markup' */
const MARK_KINDS = ['pen', 'high', 'line', 'arrow', 'box', 'oval', 'label'];
const MARK_COLOURS = { Red: '#dc2626', Orange: '#ea580c', Yellow: '#facc15', Green: '#16a34a', Blue: '#2563eb', Purple: '#9333ea', Black: '#111827' };
const MARK_THICK = { thin: [2, 14], medium: [4, 18], thick: [8, 26] };   // points on the screen: a line, and the letters of a label
const MARK_MOST = 3000, MARK_POINTS = 1500, MARK_LEAST = 11;             // the last: letters are never drawn smaller than this
// tool: a kind, or 'pick' or 'rub'. now: the one being drawn. sel: the id of the one chosen. drag: it being moved. box: the words being typed
const pens = { tool: 'pen', color: MARK_COLOURS.Red, high: MARK_COLOURS.Yellow, thick: 'medium', len: true, now: null, sel: null, drag: null, rub: null, box: null };
const marks = () => (state && state.marks) || [];
const marking = () => ui.mode === 'markup';
const markById = id => marks().find(m => m.id === id);
const markPicked = () => (marking() && pens.sel ? markById(pens.sel) : null);
const markCopy = m => ({ ...m, pts: m.pts.map(p => p.slice()) });
const marksSaved = () => (marks().length ? { marks: marks().map(markCopy) } : {});
function readMarks(list) {
  const num = v => Number.isFinite(v) && Math.abs(v) < 1e5, seen = new Set();
  return (Array.isArray(list) ? list : []).slice(0, MARK_MOST).filter(m => m && MARK_KINDS.includes(m.kind) && Array.isArray(m.pts) && m.pts.length && m.pts.every(p => Array.isArray(p) && p.length === 2 && p.every(num)) && (m.kind !== 'label' || typeof m.text === 'string' && m.text.trim())
    && (['pen', 'high', 'label'].includes(m.kind) || m.pts.length === 2)).map(m => {
    let id = String(m.id || uid()); if (seen.has(id)) id = uid();
    seen.add(id);
    return { id, kind: m.kind, color: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : MARK_COLOURS.Red, w: num(m.w) && m.w > 0 ? Math.min(m.w, 1000) : 0.1, pts: m.pts.slice(0, MARK_POINTS).map(p => p.slice()),
      ...(m.kind === 'label' ? { text: m.text.trim().slice(0, 200) } : {}), ...(m.len ? { len: true } : {}) };
  });
}

/* ---------- drawing them ---------- */
const markFont = z => `600 ${z}px system-ui, "Segoe UI", sans-serif`;
// where a label's plate is, in points: its letters' height and its box
function labelBox(G, m, k) {
  const z = Math.max(MARK_LEAST, m.w * k), pad = z * 0.4;
  G.save(); G.font = markFont(z);
  const w = G.measureText(m.text).width;
  G.restore();
  return { z, pad, x: m.pts[0][0] * k, y: m.pts[0][1] * k, w: w + pad * 2, h: z * 1.2 + pad };
}
function drawMark(G, m, k) {   // k: points for a metre
  const at = p => [p[0] * k, p[1] * k], w = Math.max(1, m.w * k), P = m.pts.map(at), [a, b] = P;
  G.save();
  G.strokeStyle = G.fillStyle = m.color; G.lineWidth = w; G.lineCap = G.lineJoin = 'round'; G.setLineDash([]);
  if (m.kind === 'label') {
    const q = labelBox(G, m, k);
    G.fillStyle = '#ffffff'; G.lineWidth = Math.max(1, q.z / 10);
    G.beginPath(); G.roundRect(q.x, q.y, q.w, q.h, q.z * 0.25); G.fill(); G.stroke();
    G.fillStyle = m.color === MARK_COLOURS.Yellow ? '#111827' : m.color; G.font = markFont(q.z); G.textAlign = 'left'; G.textBaseline = 'middle';
    G.fillText(m.text, q.x + q.pad, q.y + q.h / 2 + q.z * 0.05);
  } else if (m.kind === 'box' || m.kind === 'oval') {
    const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), W = Math.abs(a[0] - b[0]), H = Math.abs(a[1] - b[1]);
    G.beginPath();
    if (m.kind === 'box') G.rect(x, y, W, H); else G.ellipse(x + W / 2, y + H / 2, W / 2, H / 2, 0, 0, 7);
    G.stroke();
  } else {
    if (m.kind === 'high') { G.globalAlpha *= 0.4; G.lineCap = 'butt'; }
    let end = b;
    if (m.kind === 'arrow') {
      const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / n, (b[1] - a[1]) / n], head = Math.min(n, Math.max(9, w * 4));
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
    if (m.kind === 'line' && m.len) textPlate(G, markLength(m), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 12);
  }
  G.restore();
}
const markLength = m => `${fmtM(Math.hypot(m.pts[1][0] - m.pts[0][0], m.pts[1][1] - m.pts[0][1]))} m`;
function drawMarks(G, px, cs) { for (const m of marks()) drawMark(G, m, px / cs); }
// on the screen: with the one being drawn, and the one chosen. Asked for last, over everything else
function drawMarkup() {
  if (!marking() && !ui.showMarks || !marks().length && !pens.now) return;
  const k = ui.px / state.grid.cellSize, gone = pens.rub ? pens.rub.ids : null;
  for (const m of marks()) { if (pens.box?.id === m.id) continue; g.save(); if (gone && gone.has(m.id)) g.globalAlpha = 0.15; drawMark(g, m, k); g.restore(); }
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
  if (m.kind === 'label') { const q = labelBox(g, m, k); return [q.x, q.y, q.x + q.w, q.y + q.h].map(v => v / k); }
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
  return marks().findLast(m => {
    if (m.kind === 'label') { const [x0, y0, x1, y1] = markBounds(m, k); return p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1; }
    return markRuns(m).some(([a, b]) => toRun(p, a, b) <= near + m.w / 2);
  }) || null;
}

/* ---------- the pointer ---------- */
const mm3 = p => p.map(v => Math.round(v * 1000) / 1000);
// how thick, in metres, at this zoom
const markWide = (kind, thick = pens.thick) => MARK_THICK[thick][kind === 'label' ? 1 : 0] * (kind === 'high' ? 4 : 1) / ui.px * state.grid.cellSize;
const markInk = () => (pens.tool === 'high' ? pens.high : pens.color);
function setMarks(list) { state.marks = list; if (!list.length) delete state.marks; if (pens.sel && !markById(pens.sel)) pens.sel = null; marksChanged(); }
function marksChanged() { autosave(); updateSelTools(); drawMarkPanel(); render(); }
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
  if (pens.tool === 'label') { const m = markAt(p, touch); return m?.kind === 'label' ? typeLabel(m.pts[0], m) : typeLabel(p); }
  try { cv.setPointerCapture(e.pointerId); } catch (err) { /* the pointer has already gone */ }
  if (pens.tool === 'rub') { pens.rub = { ids: new Set(), id: e.pointerId }; return markMove(e); }
  if (pens.tool === 'pick') {
    const was = markPicked(), near = (touch ? 16 : 9) / ui.px * state.grid.cellSize, grip = was ? markGrips(was).findIndex(q => farApart(q, p) <= near) : -1, m = grip >= 0 ? was : markAt(p, touch);
    pens.sel = m ? m.id : null;
    if (m) pens.drag = { m, grip, from: p, pts: m.pts.map(q => q.slice()), at: [e.clientX, e.clientY], id: e.pointerId };
    updateSelTools(); drawMarkPanel(); return render();
  }
  pens.sel = null;
  pens.now = { id: uid(), kind: pens.tool, color: markInk(), w: markWide(pens.tool), pts: ['pen', 'high'].includes(pens.tool) ? [p] : [p, p.slice()], ...(pens.tool === 'line' && pens.len ? { len: true } : {}) };
  pens.press = { at: [e.clientX, e.clientY], id: e.pointerId };
  render();
}
function markMove(e) {
  if (pens.rub && pens.rub.id === e.pointerId) { const m = markAt(metresAt(e), e.pointerType === 'touch'); if (m) { pens.rub.ids.add(m.id); render(); } return; }
  const d = pens.drag;
  if (d && d.id === e.pointerId) {
    if (!d.moved && Math.hypot(e.clientX - d.at[0], e.clientY - d.at[1]) < 4) return;
    if (!d.moved) { d.moved = true; d.entry = undoEntry(); }
    const p = metresAt(e);
    if (d.grip >= 0) d.m.pts[d.grip] = mm3(markEnd(d.pts[1 - d.grip], p, d.m.kind, e)); else d.m.pts = d.pts.map(q => mm3([q[0] + p[0] - d.from[0], q[1] + p[1] - d.from[1]]));
    return render();
  }
  if (!pens.now || pens.press.id !== e.pointerId) return;
  const { kind, pts } = pens.now;
  if (kind === 'pen' || kind === 'high') for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const p = metresAt(q); if (farApart(p, pts[pts.length - 1]) * ui.px / state.grid.cellSize >= 1.5) pts.push(p); }
  else pts[1] = markEnd(pts[0], metresAt(e), kind, e);
  render();
}
function markUp(e) {
  if (pens.rub && pens.rub.id === e.pointerId) { const { ids } = pens.rub; pens.rub = null; if (ids.size) { pushUndo(); setMarks(marks().filter(m => !ids.has(m.id))); } return render(); }
  if (pens.drag && pens.drag.id === e.pointerId) { const d = pens.drag; pens.drag = null; if (d.moved) { pushUndoEntry(d.entry); marksChanged(); } return; }
  if (!pens.now || pens.press.id !== e.pointerId) return;
  const m = pens.now, free = m.kind === 'pen' || m.kind === 'high', far = Math.hypot(e.clientX - pens.press.at[0], e.clientY - pens.press.at[1]);
  pens.now = null;
  // a click is not a line or a box. With the pen it is a dot
  if (!free && far < 5) { render(); return toast('Press and drag to draw it'); }
  if (marks().length >= MARK_MOST) { render(); return toast('There is no room for more markup on this floor. Rub some out first'); }
  if (free) m.pts = thinned(m.pts, 0.6 / ui.px * state.grid.cellSize).slice(0, MARK_POINTS);
  m.pts = m.pts.map(mm3);
  pushUndo(); setMarks([...marks(), m]);
}
function leaveMark() { const d = pens.drag; if (d) d.m.pts = d.pts; const any = d || pens.now || pens.rub; pens.drag = pens.now = pens.rub = null; if (any) render(); return !!any; }
// fewer points for the same line: those closer than `by` to a straight run are left out
function thinned(pts, by) {
  const keep = new Set([0, pts.length - 1]), todo = [[0, pts.length - 1]];
  while (todo.length) {
    const [a, b] = todo.pop(); let far = by, at = -1;
    for (let i = a + 1; i < b; i++) { const d = toRun(pts[i], pts[a], pts[b]); if (d > far) { far = d; at = i; } }
    if (at > 0) { keep.add(at); todo.push([a, at], [at, b]); }
  }
  return pts.filter((p, i) => keep.has(i));
}

/* ---------- words ---------- */
// typed where they will be. m: the label being changed
function typeLabel(at, m = null) {
  const q = m || { pts: [at], w: markWide('label'), color: pens.color, text: '' }, k = ui.px / state.grid.cellSize, r = cv.getBoundingClientRect(), z = between(q.w * k, 14, 40), box = document.createElement('input');
  box.type = 'text'; box.maxLength = 200; box.id = 'markWords'; box.setAttribute('aria-label', 'Words on the label'); box.placeholder = 'Type, then Enter'; box.value = q.text;
  box.style.fontSize = z + 'px'; box.style.color = q.color === MARK_COLOURS.Yellow ? '' : q.color;
  box.style.left = between(r.left + at[0] * k, 4, innerWidth - 220) + 'px'; box.style.top = between(r.top + at[1] * k, 4, innerHeight - z * 2) + 'px';
  pens.box = { el: box, at: mm3(at), id: m?.id, w: q.w, color: q.color };
  pens.sel = null;
  box.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); keepLabel(); } else if (e.key === 'Escape') { e.preventDefault(); dropLabel(); } });
  box.addEventListener('blur', () => { if (pens.box?.el === box) keepLabel(); });
  document.body.append(box);
  render();
  setTimeout(() => { if (pens.box?.el === box) { box.focus(); box.select(); } });
}
function dropLabel() { const b = pens.box; pens.box = null; if (b) { b.el.remove(); render(); } return b; }
function keepLabel() {
  const b = pens.box;
  if (!b) return;
  const text = b.el.value.trim(), m = b.id && markById(b.id);
  dropLabel();
  if (m ? text === m.text : !text) return;
  pushUndo();
  if (!m) return setMarks([...marks(), { id: uid(), kind: 'label', color: b.color, w: b.w, pts: [b.at], text }]);
  if (!text) return setMarks(marks().filter(o => o !== m));
  m.text = text; marksChanged();
}

/* ---------- the tool and its panel ---------- */
const MARK_HINTS = { pen: 'Press and draw.', high: 'Press and draw over what matters.', line: 'Press and drag. It straightens when nearly level.', arrow: 'Drag from the words to what they are about.', box: 'Drag it out, corner to corner.', oval: 'Drag it out, corner to corner.', label: 'Click where the words go. Click a label to change it.', rub: 'Press on markup to rub it out. The plan is not touched.', pick: 'Click markup to choose it, then drag it.' };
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
  updateSelTools(); drawMarkPanel(); render();
}
// a colour or thickness pressed with markup chosen changes that too
function setMarkInk(change) {
  const m = markPicked();
  if (m) { pushUndo(); if (change.color) m.color = change.color; if (change.thick) m.w = markWide(m.kind, change.thick); }
  if (change.color) pens[(m ? m.kind : pens.tool) === 'high' ? 'high' : 'color'] = change.color;
  if (change.thick) pens.thick = change.thick;
  if (m) marksChanged(); else drawMarkPanel();
}
function removeMark() { const m = markPicked(); if (!m) return false; pushUndo(); setMarks(marks().filter(o => o !== m)); return true; }
async function clearMarks() {
  const n = marks().length;
  if (!n || !await ask(`All ${n} pieces of markup on this floor go. The plan itself stays as it is. Undo brings them back.`, { title: 'Clear the markup?', okText: 'Clear it', danger: true })) return;
  pushUndo(); setMarks([]);
}
function markBar(el) {
  const m = markPicked();
  if (!m) return void (el.innerHTML = `<span class="hint">${MARK_HINTS[pens.tool]}</span>`);
  el.innerHTML = `${m.kind === 'label' ? `<button class="b" type="button" data-mark="words">${icon('edit')}<span>Change words</span></button>` : ''}<button class="b" type="button" data-mark="remove">${icon('trash')}<span>Remove</span></button><span class="hint">Drag it to move it.</span>`;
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
  $$('#markPanel [data-thick]').forEach(b => press(b, b.dataset.thick === pens.thick));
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
  $$('#markPanel [data-thick]').forEach(b => b.addEventListener('click', () => setMarkInk({ thick: b.dataset.thick })));
  $('#markLen').addEventListener('change', e => { pens.len = e.target.checked; });
  $('#markClear').addEventListener('click', clearMarks);
  window.addEventListener('pointermove', e => { if (marking() && (pens.now || pens.drag || pens.rub)) markMove(e); });
  window.addEventListener('pointerup', e => { if (marking()) markUp(e); });
  window.addEventListener('pointercancel', leaveMark);
  cv.addEventListener('dblclick', e => { if (!marking()) return; e.preventDefault(); e.stopImmediatePropagation(); const m = pens.tool === 'pick' && markAt(metresAt(e)); if (m?.kind === 'label') typeLabel(m.pts[0], m); }, true);
  $('#selTools').addEventListener('click', e => { const a = e.target.closest('[data-mark]')?.dataset.mark, m = markPicked(); if (a === 'remove') removeMark(); else if (a === 'words' && m) typeLabel(m.pts[0], m); });
  // where the plan is moved or zoomed under the words being typed, they are kept first
  $('#canvasWrap').addEventListener('scroll', () => { if (pens.box && document.activeElement === pens.box.el) keepLabel(); });
  window.addEventListener('keydown', e => {
    if (!marking() || modalOpen() || dlgOpen() || $('.menu.open') || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.key === 'Escape') { stop(); if (leaveMark()) return; if (pens.sel) { pens.sel = null; updateSelTools(); drawMarkPanel(); return render(); } LAY_TOOLS.choose(); drawStrip(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { stop(); removeMark(); }
  }, true);
}
