/* ===================== GROUND =====================
   What a yard or site is made of: road, hardstand, gravel, earth, grass, trees, water. Drawn under everything else, so that routes, areas
   and buildings lie on it. It never takes up room and nothing is refused because of it, but the traffic plan says when a vehicle goes
   over ground that may not carry it.
   state.ground, from the bottom up: { id, kind, pts, w?, soft? }. pts in metres: the corners of an area or, with w (metres wide), the
   middle of a strip such as a road. soft: its corners are rounded. Where two lie over each other the later one is what is there.
   Drawn with ui.mode 'ground' */
const GROUND_KINDS = {
  road: { name: 'Sealed road', tint: '#8b919b', edge: '#6b727d' },
  hard: { name: 'Hardstand', tint: '#cfcdc7', edge: '#a9a69e' },
  gravel: { name: 'Gravel', tint: '#d9c8a2', edge: '#ab9565' },
  earth: { name: 'Bare earth', tint: '#c79c6c', edge: '#9c7243' },
  grass: { name: 'Grass', tint: '#a3c981', edge: '#75a04f' },
  trees: { name: 'Trees or garden', tint: '#79a962', edge: '#527f3e' },
  water: { name: 'Water', tint: '#82bde0', edge: '#4f94be' }
};
const GROUND_MOST = 400, GROUND_POINTS = 300, GROUND_WIDE = 8;   // GROUND_WIDE: a strip to begin with, in metres
// kind: what is drawn next. pick: changing what is there. strip, w, soft: how the next is drawn. draft: its corners so far. press: a press that may become a box
const gt = { kind: 'road', pick: false, strip: false, w: GROUND_WIDE, soft: false, draft: null, press: null, sel: null, drag: null, cursor: null };
const grounds = () => (state && state.ground) || [];
const grounding = () => ui.mode === 'ground';
const groundPicked = () => (grounding() && gt.sel && grounds().find(q => q.id === gt.sel)) || null;
const groundSaved = () => (grounds().length ? { ground: grounds().map(q => ({ ...q, pts: q.pts.map(p => p.slice()) })) } : {});
// how strongly it shows, under Show: 1 as it is in life, 0 a plain white floor. Only how the plan looks: what it warns of stays the same
const groundSeen = () => (ui.showGround ? ui.groundShow / 100 : 0);
function paler(hex, by) { const c = hexToRgb(hex); return `rgb(${c.map(v => Math.round(255 + (v - 255) * by)).join(',')})`; }
const cleanWide = v => Math.round(Math.max(0.5, Math.min(100, v)) * 100) / 100;
function readGround(list) {
  const num = v => Number.isFinite(v) && Math.abs(v) < 1e5, seen = new Set();
  return (Array.isArray(list) ? list : []).slice(0, GROUND_MOST).filter(q => q && Object.hasOwn(GROUND_KINDS, q.kind) && Array.isArray(q.pts) && q.pts.length >= (num(q.w) ? 2 : 3) && q.pts.every(p => Array.isArray(p) && p.length === 2 && p.every(num))).map(q => {
    let id = String(q.id || uid()); if (seen.has(id)) id = uid();
    seen.add(id);
    return { id, kind: q.kind, pts: q.pts.slice(0, GROUND_POINTS).map(p => p.slice()), ...(num(q.w) ? { w: cleanWide(q.w) } : {}), ...(q.soft ? { soft: true } : {}) };
  });
}

/* ---------- what is where ---------- */
const offMiddle = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
function onGround(q, p) {
  if (q.w) {
    // its two ends are cut square, as they are drawn
    const past = (end, next) => (p[0] - end[0]) * (next[0] - end[0]) + (p[1] - end[1]) * (next[1] - end[1]) < 0, n = q.pts.length;
    return q.pts.some((a, i) => i && offMiddle(p, q.pts[i - 1], a) <= q.w / 2 && !(i === 1 && past(q.pts[0], a)) && !(i === n - 1 && past(a, q.pts[i - 1])));
  }
  let on = false;
  for (let i = 0, j = q.pts.length - 1; i < q.pts.length; j = i++) { const [ax, ay] = q.pts[i], [bx, by] = q.pts[j]; if (ay > p[1] !== by > p[1] && p[0] < (bx - ax) * (p[1] - ay) / (by - ay) + ax) on = !on; }
  return on;
}
const groundAt = (p, list = grounds()) => { for (let i = list.length - 1; i >= 0; i--) if (onGround(list[i], p)) return list[i]; return null; };

/* ---------- drawing it ---------- */
const groundTiles = new WeakMap();
// a plain tint with a few marks of its own, so that it can be told apart without its colour
function groundPaint(G, kind, seen) {
  let had = groundTiles.get(G);
  if (!had) groundTiles.set(G, had = {});
  const key = kind + seen;
  if (had[key]) return had[key];
  const t = document.createElement('canvas'), c = t.getContext('2d'), tint = paler(GROUND_KINDS[kind].tint, seen), edge = paler(GROUND_KINDS[kind].edge, seen);
  t.width = t.height = 32;
  c.fillStyle = tint; c.fillRect(0, 0, 32, 32); c.fillStyle = c.strokeStyle = edge; c.lineWidth = 1; c.globalAlpha = 0.75;
  const line = (...p) => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
  if (kind === 'gravel') for (const [x, y] of [[4, 6], [15, 3], [26, 9], [9, 17], [21, 20], [3, 27], [14, 29], [28, 28]]) c.fillRect(x, y, 2, 2);
  if (kind === 'earth') { line(3, 8, 10, 8); line(19, 15, 27, 15); line(7, 25, 13, 25); }
  if (kind === 'grass') for (const [x, y] of [[6, 10], [22, 7], [14, 22], [28, 26]]) line(x - 2, y - 4, x, y, x + 2, y - 4);
  if (kind === 'trees') for (const [x, y] of [[8, 9], [24, 23]]) { c.beginPath(); c.arc(x, y, 5, 0, Math.PI * 2); c.stroke(); }
  if (kind === 'water') for (const [x, y] of [[3, 9], [17, 24]]) { c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 3, y - 4, x + 6, y); c.quadraticCurveTo(x + 9, y + 4, x + 12, y); c.stroke(); }
  return (had[key] = G.createPattern(t, 'repeat'));
}
// k: points for each metre
function groundPath(G, q, k) {
  const P = q.pts.map(([x, y]) => [x * k, y * k]), n = P.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], most = Math.max(8, q.w || 0) * k;
  G.beginPath();
  if (!q.soft || n < 3) { P.forEach((p, i) => (i ? G.lineTo(...p) : G.moveTo(...p))); if (!q.w) G.closePath(); return; }
  const round = (a, b, c) => G.arcTo(...b, ...c, Math.min(most, groundBend(a, b, c)));
  if (q.w) { G.moveTo(...P[0]); for (let i = 1; i < n - 1; i++) round(P[i - 1], P[i], P[i + 1]); G.lineTo(...P[n - 1]); return; }
  G.moveTo(...mid(P[n - 1], P[0]));
  for (let i = 0; i < n; i++) round(P[(i + n - 1) % n], P[i], P[(i + 1) % n]);
  G.closePath();
}
// the widest bend that uses no more than half of each side beside the corner
function groundBend(a, b, c) {
  const u = Math.hypot(a[0] - b[0], a[1] - b[1]), v = Math.hypot(c[0] - b[0], c[1] - b[1]);
  if (!u || !v) return 0;
  const cos = ((a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1])) / u / v;
  return Math.min(u, v) / 2 * Math.sqrt((1 - cos) / Math.max(1e-6, 1 + cos));
}
function drawGround(G, k, list = grounds(), seen = groundSeen()) {
  if (!list.length || !seen) return;
  G.save(); G.lineJoin = 'round'; G.setLineDash([]);
  // pieces of one kind that follow each other are one surface: their edges first, so that none shows where they meet
  for (let i = 0; i < list.length;) {
    let j = i; while (j < list.length && list[j].kind === list[i].kind) j++;
    const run = list.slice(i, j), edge = paler(GROUND_KINDS[list[i].kind].edge, seen), paint = groundPaint(G, list[i].kind, seen);
    for (const q of run) { groundPath(G, q, k); G.strokeStyle = edge; G.lineWidth = (q.w ? q.w * k : 0) + 2; G.stroke(); }
    for (const q of run) { groundPath(G, q, k); if (q.w) { G.strokeStyle = paint; G.lineWidth = q.w * k; G.stroke(); } else { G.fillStyle = paint; G.fill(); } }
    i = j;
  }
  G.restore();
}
// a patch of it, for the key of a printed sheet
function groundMark(G, kind, x, y, w, h) { G.fillStyle = groundPaint(G, kind, groundSeen()); G.fillRect(x, y, w, h); G.strokeStyle = paler(GROUND_KINDS[kind].edge, Math.max(0.6, groundSeen())); G.lineWidth = 1; G.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); }
// what is being drawn or changed, over the floor
function drawGroundMarks() {
  if (!grounding()) return;
  const k = ui.px / state.grid.cellSize, q = groundPicked(), now = draftGround(true), one = now || q;
  g.save(); g.setLineDash([]);
  if (now || gt.drag?.moved) { g.globalAlpha = 0.8; drawGround(g, k, [one], Math.max(0.5, groundSeen())); g.globalAlpha = 1; }
  if (one) {
    g.strokeStyle = '#2e5eaa'; g.lineWidth = 2; g.setLineDash([6, 4]); groundPath(g, { ...one, soft: false }, k); g.stroke(); g.setLineDash([]);
    const dot = ([x, y], r) => { g.beginPath(); g.arc(x * k, y * k, r, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 2; g.stroke(); };
    if (!now) for (const p of middles(one)) if (p.long * k > 40) dot(p.at, 3.5);
    (now ? gt.draft || [] : one.pts).forEach(p => dot(p, 6));
    // the length of the side being drawn or pulled
    const P = one.pts, i = now ? P.length - 1 : gt.drag?.moved && gt.drag.corner >= 0 ? gt.drag.corner : -1;
    if (i >= 0) for (const j of now && gt.draft ? [i - 1] : one.w ? [i - 1, i + 1] : [(i + P.length - 1) % P.length, (i + 1) % P.length]) {
      if (!P[j]) continue;
      const long = farApart(P[i], P[j]);
      if (long * k > 30) textPlate(g, fmtSize(Math.round(long * 10) / 10) + ' m', (P[i][0] + P[j][0]) / 2 * k, (P[i][1] + P[j][1]) / 2 * k, 11);
    }
  }
  g.restore();
}
const middles = q => q.pts.map((p, i) => [p, q.pts[i + 1] || (q.w ? null : q.pts[0]), i]).filter(s => s[1]).map(([a, b, i]) => ({ at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], after: i, long: farApart(a, b) }));
// the one being drawn, as it would be if it ended at the pointer
function draftGround(live) {
  const how = { id: 'new', kind: gt.kind, ...(gt.strip ? { w: gt.w } : {}), ...(gt.soft ? { soft: true } : {}) };
  if (gt.press?.moved) { const [a, b] = [gt.press.from, gt.cursor]; return { ...how, pts: gt.strip ? [a, b] : [a, [b[0], a[1]], b, [a[0], b[1]]] }; }
  if (!gt.draft) return null;
  const last = gt.draft[gt.draft.length - 1], more = live && gt.cursor && farApart(last, gt.cursor) > 0.05 ? [gt.cursor] : [];
  return { ...how, pts: gt.draft.concat(more) };
}

/* ---------- the tool ---------- */
function groundChanged() { markBase(); refreshAll(); drawGroundPanel(); updateSelTools(); }
function setGround(list) { if (list.length) state.ground = list; else delete state.ground; groundChanged(); }
function startGround() {
  if (ui.preview) exitPreview();
  if (ui.placing) stopPlacing();
  stopWall(); deselect(); ui.wall = ui.guide = ui.building = null;
  // what is drawn must be seen
  if (!ui.showGround) { $('#optGround').checked = true; $('#optGround').dispatchEvent(new Event('change')); }
  if (ui.groundShow < 15) { $('#groundShow').value = 45; $('#groundShow').dispatchEvent(new Event('change')); }
  setMode('ground');
  cv.style.cursor = gt.pick ? 'default' : 'crosshair';
}
function dropGroundDraft() { const had = !!(gt.draft || gt.press || gt.drag); if (gt.drag) gt.drag.q.pts = gt.drag.pts; if (gt.drag?.hid) markBase(); gt.draft = gt.press = gt.drag = gt.cursor = null; return had; }
function endGround() { dropGroundDraft(); gt.sel = null; }
// a corner goes to a corner that is there, or lines up with the squares. Alt, or Snap switched off: just where it is put
function groundSnap(e, but = null) {
  const p = metresAt(e), cs = state.grid.cellSize, near = 10 * cs / ui.px;
  if (freely(e.altKey)) return p.map(v => Math.round(v * 100) / 100);
  let best = null, far = near;
  for (const q of grounds()) for (const c of q.pts) { const d = c === but ? Infinity : farApart(c, p); if (d < far) { far = d; best = c; } }
  for (const l of state.grid.lines || []) for (const c of [l.a, l.b]) { const d = farApart(c, p); if (d < far) { far = d; best = c; } }
  return best ? best.slice() : p.map(v => Math.round(v / cs) * cs).map(v => Math.round(v * 1000) / 1000);
}
function keepGroundDraft() {
  const q = draftGround(false); dropGroundDraft();
  if (!q || q.pts.length < (q.w ? 2 : 3)) { render(); updateSelTools(); return false; }
  if (grounds().length >= GROUND_MOST) { toast(`A floor holds ${GROUND_MOST} pieces of ground at most.`); return false; }
  pushUndo(); q.id = uid(); gt.sel = q.id;
  setGround([...grounds(), q]);
  return true;
}
function groundGrip(q, p, touch) {
  const near = (touch ? 16 : 9) * state.grid.cellSize / ui.px, corner = q.pts.findIndex(c => farApart(c, p) <= near);
  if (corner >= 0) return { corner };
  const m = middles(q).find(s => s.long * ui.px / state.grid.cellSize > 40 && farApart(s.at, p) <= near);
  return m ? { add: m.after + 1, at: m.at } : null;
}
function groundDown(e) {
  if (e.button !== 0 || gt.press || gt.drag) return;
  e.preventDefault();
  const p = metresAt(e), touch = e.pointerType === 'touch', was = groundPicked();
  if (!gt.draft) {
    const grip = was && groundGrip(was, p, touch), q = grip ? was : gt.pick ? groundAt(p) : null;
    if (gt.pick || grip) {
      gt.sel = q ? q.id : null;
      if (q) gt.drag = { q, pts: q.pts.map(c => c.slice()), corner: grip ? grip.corner ?? -1 : -1, add: grip?.add, from: p, at: [e.clientX, e.clientY], id: e.pointerId };
      drawGroundPanel(); updateSelTools(); return render();
    }
  }
  gt.cursor = groundSnap(e);
  gt.press = { from: gt.cursor, at: [e.clientX, e.clientY], id: e.pointerId };
  gt.sel = null; render();
}
function groundMove(e) {
  const d = gt.drag || gt.press, far = d && Math.hypot(e.clientX - d.at[0], e.clientY - d.at[1]) > 4;
  if (gt.drag) {
    if (d.id !== e.pointerId || !d.moved && !far) return;
    if (!d.moved) {
      d.moved = true; d.undo = undoEntry();
      if (d.add) { d.q.pts.splice(d.add, 0, d.from); d.corner = d.add; }
      d.hid = true; markBase();   // drawn over the floor until it is let go, so that the rest is not drawn again at every step
    }
    if (d.corner >= 0) d.q.pts[d.corner] = groundSnap(e, d.q.pts[d.corner]);
    else {
      const p = metresAt(e), cs = state.grid.cellSize, step = freely(e.altKey) ? 0.01 : cs, by = [0, 1].map(i => Math.round((p[i] - d.from[i]) / step) * step);
      d.q.pts = d.pts.map(c => c.map((v, i) => Math.round((v + by[i]) * 1000) / 1000));
    }
    return render();
  }
  if (gt.press) { if (gt.press.id !== e.pointerId) return; if (far && !gt.draft) gt.press.moved = true; gt.cursor = groundSnap(e); return render(); }
  if (gt.draft) { gt.cursor = groundSnap(e); return render(); }
  const q = groundPicked(), grip = e.target === cv && q && groundGrip(q, metresAt(e));
  if (e.target === cv) cv.style.cursor = grip ? 'move' : gt.pick ? (groundAt(metresAt(e)) ? 'pointer' : 'default') : 'crosshair';
}
function groundUp(e) {
  if (gt.drag) {
    const d = gt.drag; if (d.id !== e.pointerId) return;
    gt.drag = null;
    if (!d.moved) return render();
    pushUndoEntry(d.undo); return groundChanged();
  }
  const s = gt.press;
  if (!s || s.id !== e.pointerId) return;
  if (s.moved) { const [a, b] = [s.from, gt.cursor]; if (gt.strip ? farApart(a, b) < 0.5 : Math.min(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) < 0.1) { dropGroundDraft(); return render(); } return keepGroundDraft(); }
  gt.press = null;
  const near = 12 * state.grid.cellSize / ui.px, p = s.from, D = gt.draft;
  // a second click on the last corner, or one on the first, ends it
  if (D && (farApart(D[D.length - 1], p) <= near / 2 || !gt.strip && D.length > 2 && farApart(D[0], p) <= near)) return void keepGroundDraft();
  gt.draft = (D || []).concat([p]);
  render(); updateSelTools();
}
function groundCornerOff(q, i) {
  if (q.pts.length <= (q.w ? 2 : 3)) return toast(q.w ? 'A strip needs its two ends.' : 'An area needs three corners.');
  pushUndo(); q.pts.splice(i, 1); groundChanged();
}
function removeGround() { const q = groundPicked(); if (!q) return false; pushUndo(); gt.sel = null; setGround(grounds().filter(o => o !== q)); return true; }
function groundOrder(top) { const q = groundPicked(); if (!q) return; const rest = grounds().filter(o => o !== q); pushUndo(); setGround(top ? [...rest, q] : [q, ...rest]); }
// how the next is drawn, or the one chosen is
function groundHow(how) {
  const q = groundPicked();
  if (q) {
    pushUndo();
    if (how.kind) q.kind = how.kind;
    if (how.w && q.w) q.w = how.w;
    if ('soft' in how) { if (how.soft) q.soft = true; else delete q.soft; }
    groundChanged();
  }
  if (how.w) gt.w = how.w;
  if ('soft' in how) gt.soft = how.soft;
  if (!q && how.kind) gt.kind = how.kind;
  drawGroundPanel(); render();
}
function groundBar(el) {
  const q = groundPicked();
  if (gt.draft) return void (el.innerHTML = `<span class="hint">${gt.strip ? 'Click along it.' : 'Click each corner.'} ${gt.strip ? 'Click the last point again' : 'Click the first corner'} to finish.</span><button class="b" type="button" data-ground="done">${icon('check')}<span>Finish</span></button>`);
  if (!q) return void (el.innerHTML = `<span class="hint">${gt.pick ? 'Click a piece of ground to change it.' : gt.strip ? 'Drag along it, or click point by point.' : 'Drag out a box, or click corner by corner.'}</span>`);
  el.innerHTML = `<button class="b" type="button" data-ground="under" title="Put it under the rest of the ground">${icon('down')}<span>To the bottom</span></button><button class="b" type="button" data-ground="over" title="Put it over the rest of the ground">${icon('up')}<span>To the top</span></button><button class="b" type="button" data-ground="remove">${icon('trash')}<span>Remove</span></button><span class="hint">Pull a corner. Right-click one to take it out.</span>`;
}
function drawGroundPanel() {
  const box = $('#groundPanel');
  if (!box || box.classList.contains('hidden')) return;
  const q = groundPicked(), press = (b, is) => { b.classList.toggle('on', is); b.setAttribute('aria-pressed', is); };
  $$('#groundPanel [data-kind]').forEach(b => press(b, grounding() && (gt.pick ? q?.kind : gt.kind) === b.dataset.kind));
  press($('#groundPick'), grounding() && gt.pick);
  $('#groundShape').classList.toggle('hidden', gt.pick);
  $$('#groundShape [data-strip]').forEach(b => press(b, gt.strip === (b.dataset.strip === '1')));
  const strip = q ? !!q.w : gt.strip && !gt.pick, w = $('#groundWide');
  $('#groundWideRow').classList.toggle('hidden', !strip);
  if (document.activeElement !== w) w.value = q?.w || gt.w;
  $('#groundSoftRow').classList.toggle('hidden', gt.pick && !q);
  $('#groundSoft').checked = q ? !!q.soft : gt.soft;
  $('#groundKindHead').textContent = gt.pick && q ? 'This is' : 'What to draw';
}
function groundTool(pick) { dropGroundDraft(); gt.pick = pick; if (!grounding()) startGround(); cv.style.cursor = pick ? 'default' : 'crosshair'; updateSelTools(); drawGroundPanel(); render(); }
function wireGround() {
  $('#groundKinds').insertAdjacentHTML('afterbegin', Object.entries(GROUND_KINDS).map(([k, v]) => `<button type="button" class="tile" data-kind="${k}"><canvas width="36" height="24" aria-hidden="true"></canvas><span>${v.name}</span></button>`).join(''));
  $$('#groundKinds [data-kind]').forEach(b => {
    const c = b.querySelector('canvas').getContext('2d'); c.fillStyle = groundPaint(c, b.dataset.kind, 0.7); c.fillRect(0, 0, 36, 24);
    b.addEventListener('click', () => { const q = groundPicked(); if (q && gt.pick) return groundHow({ kind: b.dataset.kind }); gt.sel = null; gt.kind = b.dataset.kind; groundTool(false); if (onPhone()) { ns.armed = false; keepFit(() => { ns.side = null; }); drawFrame(); } });
  });
  $('#groundPick').addEventListener('click', () => groundTool(true));
  $$('#groundShape [data-strip]').forEach(b => b.addEventListener('click', () => { gt.strip = b.dataset.strip === '1'; gt.soft = gt.strip; gt.sel = null; groundTool(false); }));
  $('#groundWide').addEventListener('change', e => { const v = parseFloat(e.target.value); if (v > 0) groundHow({ w: cleanWide(v) }); e.target.blur(); drawGroundPanel(); });
  $('#groundSoft').addEventListener('change', e => groundHow({ soft: e.target.checked }));
  window.addEventListener('pointermove', e => { if (grounding()) groundMove(e); });
  window.addEventListener('pointerup', e => { if (grounding()) groundUp(e); });
  window.addEventListener('pointercancel', () => { if (grounding() && dropGroundDraft()) render(); });
  cv.addEventListener('dblclick', e => { if (grounding()) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  $('#canvasWrap').addEventListener('contextmenu', e => {
    if (!grounding()) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (gt.draft) { gt.draft.pop(); if (!gt.draft.length) gt.draft = null; updateSelTools(); return render(); }
    const q = groundPicked(), i = q ? groundGrip(q, metresAt(e))?.corner ?? -1 : -1;
    if (i >= 0) groundCornerOff(q, i);
  }, true);
  $('#selTools').addEventListener('click', e => { const a = e.target.closest('[data-ground]')?.dataset.ground; if (a === 'remove') removeGround(); else if (a === 'done') keepGroundDraft(); else if (a) groundOrder(a === 'over'); });
  window.addEventListener('keydown', e => {
    if (!grounding() || modalOpen() || dlgOpen() || $('.menu.open') || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) && e.target.type !== 'checkbox') return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.key === 'Escape') { stop(); if (!dropGroundDraft()) { if (gt.sel) gt.sel = null; else { LAY_TOOLS.choose(); return drawStrip(); } } updateSelTools(); drawGroundPanel(); render(); }
    else if (e.key === 'Enter' && gt.draft && e.target.tagName !== 'BUTTON') { stop(); keepGroundDraft(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { stop(); if (gt.draft) { gt.draft.pop(); if (!gt.draft.length) gt.draft = null; updateSelTools(); render(); } else removeGround(); }
  }, true);
}

/* ---------- what it means for the traffic plan ---------- */
const SOFT_GROUND = ['gravel', 'earth', 'grass', 'trees'], BOGS = ['earth', 'grass', 'trees'];
const SMALL_WHEELS = ['forklift', 'reach', 'picker', 'pallet', 'tug', 'robot'];
// where a route goes over ground that may not carry its vehicle, as squares
function softUnder(r) {
  const list = grounds(), cs = state.grid.cellSize, small = SMALL_WHEELS.includes(r.vehicle), soft = small ? SOFT_GROUND : VEHICLES[r.vehicle].heavy ? BOGS : [], out = { soft: [], kinds: new Set(), water: [] };
  if (!list.length) return out;
  const boxed = list.map(q => { const X = q.pts.map(p => p[0]), Y = q.pts.map(p => p[1]), e = (q.w || 0) / 2; return [q, Math.min(...X) - e, Math.min(...Y) - e, Math.max(...X) + e, Math.max(...Y) + e]; }).reverse();
  for (const [x, y] of routeSquares(r)) {
    if (!pointInBand(x + 0.5, y + 0.5, { ...r, width: r.width * 0.8 })) continue;   // a wheel over the edge of the road is not a way across the grass
    const X = (x + 0.5) * cs, Y = (y + 0.5) * cs, q = boxed.find(b => X >= b[1] && X <= b[3] && Y >= b[2] && Y <= b[4] && onGround(b[0], [X, Y]))?.[0];
    if (!q) continue;
    if (q.kind === 'water') out.water.push([x, y]); else if (soft.includes(q.kind)) { out.soft.push([x, y]); out.kinds.add(q.kind); }
  }
  return out;
}
function groundIssues(t, add) {
  if (!grounds().length) return;
  const m2 = state.grid.cellSize ** 2;
  for (const r of t.routes) {
    const u = softUnder(r), on = [...u.kinds].map(k => GROUND_KINDS[k].name.toLowerCase());
    if (u.water.length * m2 >= 1) add(4, 'water:' + r.id, `${quoted(r.name)} goes through water.`, u.water);
    if (u.soft.length * m2 >= 2) add(5, 'soft:' + r.id, `${quoted(r.name)} goes over ${andList(on)}.`, u.soft, null,
      SMALL_WHEELS.includes(r.vehicle) ? 'Most forklifts are made for hard, level ground. Check yours, or seal the way.' : 'Heavy vehicles can sink in soft ground, most of all after rain. Check that it carries them.');
  }
}
