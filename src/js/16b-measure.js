/* ---------- measure a distance ----------
   An end is an object {id}, a wall square {wall} or a point on the floor {x, y}, all in squares.
   Objects and walls are measured from their edges: the shortest clear gap between the squares drawn. */
ui.measure = null;        // { a, b, hover, down } while the Measure tool is in use
ui.showDragGaps = true;   // the View switch
const measureMap = () => (ui.preview ? ui.preview.map : null);
const measureItems = () => itemsFor(measureMap(), false);
function endAt(f, touch) {
  const g = state.grid, x = between(f.x, 0, g.cols), y = between(f.y, 0, g.rows);
  const c = { x: Math.min(g.cols - 1, Math.floor(x)), y: Math.min(g.rows - 1, Math.floor(y)) };
  let id = instanceAt({ ...c, fx: x, fy: y });
  // a finger is wider than a square: take an object right beside it
  if (!id && touch) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) id = id || instanceAt({ x: c.x + dx, y: c.y + dy });
  if (id) return { id };
  if (g.cells[c.y * g.cols + c.x] === 2) return { wall: c.y * g.cols + c.x };
  return { x: Math.round(x * 2) / 2, y: Math.round(y * 2) / 2 };
}
// the straight stretch of wall through one square: the longer of the one across and the one down
function wallRun(k) {
  const { cols, rows, cells } = state.grid, x = k % cols, y = (k - x) / cols;
  const run = (dx, dy) => {
    const out = [[x, y]];
    for (const way of [1, -1])
      for (let n = 1; ; n++) {
        const a = x + dx * n * way, b = y + dy * n * way;
        if (a < 0 || b < 0 || a >= cols || b >= rows || cells[b * cols + a] !== 2) break;
        out.push([a, b]);
      }
    return out;
  };
  const across = run(1, 0), down = run(0, 1);
  return across.length >= down.length ? across : down;
}
// An end as a list of boxes [x0, y0, x1, y1], with what to call it. null when the object is no longer there
function endShape(end, items) {
  if (!end) return null;
  if (end.id) {
    const o = items.find(o => o.it.id === end.id);
    return o && { kind: 'object', name: nameOf(o.it), o, boxes: o.ro.cells.map(([x, y]) => [o.x + x, o.y + y, o.x + x + 1, o.y + y + 1]) };
  }
  if (end.wall !== undefined) {
    if (state.grid.cells[end.wall] !== 2) return null;
    return { kind: 'wall', name: 'the wall', boxes: wallRun(end.wall).map(([x, y]) => [x, y, x + 1, y + 1]) };
  }
  return { kind: 'point', name: 'a point on the floor', boxes: [[end.x, end.y, end.x, end.y]] };
}
// Shortest way between two lists of boxes: the length in squares and the two points it runs between
function shortest(A, B) {
  const axis = (a0, a1, b0, b1) => {
    if (b0 >= a1) return [b0 - a1, a1, b0];
    if (a0 >= b1) return [a0 - b1, a0, b1];
    const mid = (Math.max(a0, b0) + Math.min(a1, b1)) / 2;
    return [0, mid, mid];
  };
  let best = Infinity, ties = [];
  for (const a of A) for (const b of B) {
    const [dx, ax, bx] = axis(a[0], a[2], b[0], b[2]), [dy, ay, by] = axis(a[1], a[3], b[1], b[3]);
    const d = Math.hypot(dx, dy);
    if (d < best - 1e-9) { best = d; ties = []; }
    if (d < best + 1e-9) ties.push({ dx, dy, a: { x: ax, y: ay }, b: { x: bx, y: by } });
  }
  // many squares can be as close as each other: draw the middle one
  ties.sort((p, q) => p.a.x - q.a.x || p.a.y - q.a.y);
  return { d: best, ...ties[Math.floor(ties.length / 2)] };
}
// Is the real thing narrower than its squares along this gap? Then the real gap can only be bigger
function slack(shape, way) {
  if (shape.kind !== 'object') return false;
  const { t, it, ro, x } = shape.o, s = realSize(t), cs = state.grid.cellSize;
  if (!s || x === undefined) return false;
  const turned = (measureMap()?.[it.id]?.r ?? it.r) % 2;
  const w = turned ? s.d : s.w, d = turned ? s.w : s.d;
  return (way.dx > 0 && w < ro.w * cs - 1e-6) || (way.dy > 0 && d < ro.h * cs - 1e-6);
}
// The measurement between two ends, or null
function measured(a, b, items = measureItems()) {
  const A = endShape(a, items), B = endShape(b, items);
  if (!A || !B) return null;
  const way = shortest(A.boxes, B.boxes), cs = state.grid.cellSize;
  const m = Math.floor(way.d * cs * 100 + 1e-6) / 100;   // never say more than there is
  const least = m > 0 && (slack(A, way) || slack(B, way)) ? 'at least ' : '';
  const length = `${least}${fmtSize(m)} m`;
  const overlap = !m && A.boxes.some(p => B.boxes.some(q => p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3]));
  const both = `${cap(A.name)} and ${B.name}`, solid = A.kind !== 'point' && B.kind !== 'point';
  const words = !m && solid ? `${both} ${overlap ? 'overlap' : 'are touching'}`
    : A.kind === 'point' && B.kind === 'point' ? `Between the two points: ${length}`
    : `${cap(A.name)} to ${B.name}: ${length}${solid ? ' apart' : ''}`;
  return { ...way, m, length, words, A, B };
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

/* ----- pointer ----- */
// While a saved layout is looked at, everything here is about its floor and objects, not today's
function measureDown(e) {
  const seen = looking();
  if (seen) return inLayout(seen, () => measureDown(e));
  const m = ui.measure || (ui.measure = {}), end = endAt(cellAtF(e), e.pointerType === 'touch');
  if (m.a && !m.b && !(end.id && end.id === m.a.id)) { m.b = end; m.hover = null; m.down = null; }
  else if (!m.a || m.b) { m.a = end; m.b = null; m.hover = null; m.down = { x: e.clientX, y: e.clientY, far: e.pointerType === 'touch' ? 12 : 6 }; }
  updateSelTools(); render();
}
const measureMove = e => {
  const seen = looking();
  if (seen) return inLayout(seen, () => measureMove(e));
  const m = ui.measure;
  if (ui.mode !== 'measure' || !m || !m.a || m.b || (!m.down && e.target !== cv)) return;
  m.hover = endAt(cellAtF(e), false);
  render();
};
const measureUp = e => {
  const seen = looking();
  if (seen) return inLayout(seen, () => measureUp(e));
  const m = ui.measure;
  if (ui.mode !== 'measure' || !m || !m.down) return;
  const d = m.down;
  m.down = null;
  if (Math.hypot(e.clientX - d.x, e.clientY - d.y) <= d.far) return;   // a click: the next one is the other end
  const end = endAt(cellAtF(e), e.pointerType === 'touch');
  if (!(end.id && end.id === m.a.id)) m.b = end;
  m.hover = null;
  updateSelTools(); render();
};
window.addEventListener('pointermove', measureMove);
window.addEventListener('pointerup', measureUp);
window.addEventListener('pointercancel', () => { if (ui.measure) ui.measure.down = null; });
function measureEsc() {
  if (ui.measure && ui.measure.a) { ui.measure = {}; updateSelTools(); render(); }
  else setMode('arrange');
}
function distanceTo(id) {
  setMode('measure');
  ui.measure = { a: { id } };
  updateSelTools(); render();
  $('#mTo')?.focus();
}

/* ----- the bar ----- */
function measureBar(el) {
  const seen = looking();
  if (seen) return inLayout(seen, () => measureBar(el));
  const m = ui.measure || {}, items = measureItems();
  if (m.a && !endShape(m.a, items)) { m.a = m.b; m.b = null; }
  if (m.b && !endShape(m.b, items)) m.b = null;
  const got = m.a && m.b ? measured(m.a, m.b, items) : null;
  const pick = (id, label, end, other) => {
    const list = items.filter(o => o.it.id !== other?.id).map(o => [o.it.id, nameOf(o.it)]).sort((a, b) => a[1].localeCompare(b[1], undefined, { numeric: true }));
    const elsewhere = end && !end.id ? `<option value="*" selected>${end.wall !== undefined ? 'The wall' : 'A point'}</option>` : '';
    return `<label class="mpick">${label} <select id="${id}"><option value="">Choose…</option>${elsewhere}${list.map(([v, n]) => `<option value="${v}"${end?.id === v ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  };
  const pair = !(ui.preview && ui.preview.kind === 'snap') && got && got.A.kind === 'object' && got.B.kind === 'object';
  const rule = pair && apartRule(got.A.o.it.typeId, got.B.o.it.typeId);
  const say = got ? got.words : m.a ? 'Now click the other end, or choose it under To.' : 'Click two points, or drag from one to the other.';
  const held = el.contains(document.activeElement) ? document.activeElement.id || document.activeElement.dataset.a : null;
  el.innerHTML = pick('mFrom', 'From', m.a, m.b) + pick('mTo', 'To', m.b, m.a) +
    `<span id="mSay" role="status"${got ? ' class="got"' : ''}>${esc(say)}</span>` +
    (pair ? `<button class="b" type="button" data-a="keep" title="Add a placement rule, so the check list says when they are too close">${icon('pin')}<span>${rule ? `Rule: ${fmtSize(+rule.dist)} m apart` : 'Keep apart…'}</span></button>` : '') +
    (m.a ? `<button class="b" type="button" data-a="unmeasure" title="Clear this measurement (Esc)" aria-label="Clear">${icon('x')}</button>` : '');
  for (const [id, key] of [['mFrom', 'a'], ['mTo', 'b']]) $('#' + id).onchange = e => {
    if (e.target.value === '*') return;
    const now = ui.measure || (ui.measure = {});
    now[key] = e.target.value ? { id: e.target.value } : null;
    now.hover = null;
    updateSelTools(); render();
  };
  if (held) (document.getElementById(held) || el.querySelector(`[data-a="${held}"]`))?.focus();
}

/* ----- keeping a distance: an ordinary "at least" placement rule ----- */
const apartRule = (a, b) => state.rules.find(r => r.kind === 'apart' && ((r.a === a && r.b === b) || (r.a === b && r.b === a)));
async function keepApart() {
  const m = ui.measure, got = m && measured(m.a, m.b);
  if (!got || got.A.kind !== 'object' || got.B.kind !== 'object') return;
  const a = got.A.o.it.typeId, b = got.B.o.it.typeId, old = apartRule(a, b);
  const what = a === b ? `every ${typeById(a).name} and the others` : `every ${typeById(a).name} and every ${typeById(b).name}`;
  const answer = await dialog({ title: 'Keep them apart', msg: `Keep at least how many metres apart? This is for ${what}.`, input: true, value: String(old ? old.dist : 3), okText: 'Keep this distance' });
  if (answer === null) return;
  const dist = parseFloat(String(answer).replace(',', '.'));
  if (!(dist > 0 && dist <= 1000)) return toast('Type a distance in metres, such as 3');
  pushUndo();
  const rule = apartRule(a, b);
  if (rule) Object.assign(rule, { dist, keep: true }); else state.rules.push({ id: uid(), a, b, kind: 'apart', dist, keep: true });
  refreshAll();
  toast(`Rule kept: at least ${fmtSize(dist)} m apart. The check list says when it is broken. Placement rules are on step 4 (Jobs).`);
}
// Distances someone asked to have kept (the Keep apart button) that are not, for the check list. Other placement
// rules stay a note with the figures. Measured as rules always are: between the boxes round the objects
function brokenRules(posMap = null) {
  const kept = state.rules.filter(r => r.keep && r.kind === 'apart');
  if (!kept.length) return [];
  const cs = state.grid.cellSize, items = itemsFor(posMap, false), out = [];
  const box = o => [o.x, o.y, o.x + o.ro.w, o.y + o.ro.h];
  const gap = (p, q) => shortest([box(p)], [box(q)]).d * cs;
  const show = v => fmtSize(Math.floor(v * 100 + 1e-6) / 100);
  for (const r of kept) {
    const A = items.filter(o => o.it.typeId === r.a), B = items.filter(o => o.it.typeId === r.b);
    let worst = null;
    for (const i of A) for (const j of B) {
      const v = i === j ? Infinity : gap(i, j);
      if (v < +r.dist - 1e-9 && (!worst || v < worst.v)) worst = { v, i, j };
    }
    if (worst) out.push(ruleIssue(worst, `${nameOf(worst.i.it)} and ${nameOf(worst.j.it)} are ${show(worst.v)} m apart. Keep at least ${fmtSize(+r.dist)} m apart.`));
  }
  return out;
}
const ruleIssue = ({ i, j }, text) => ({ code: 'rule', ids: [i.it.id, j.it.id], text, severity: 'warning',
  cells: [i, j].flatMap(o => o.ro.cells.map(([x, y]) => [o.x + x, o.y + y])) });

/* ----- drawing ----- */
function drawMeasure() {
  drawDragGaps();
  const m = ui.measure;
  if (ui.mode !== 'measure' || !m || !m.a) return;
  const items = measureItems(), got = measured(m.a, m.b || m.hover, items), px = ui.px;
  g.save();
  g.strokeStyle = g.fillStyle = '#2e5eaa';
  // the two things being measured
  g.lineWidth = 2; g.setLineDash([5, 3]);
  for (const end of [m.a, m.b]) {
    const s = end && !(end.x >= 0) && endShape(end, items);
    if (!s) continue;
    const x0 = Math.min(...s.boxes.map(b => b[0])), y0 = Math.min(...s.boxes.map(b => b[1])), x1 = Math.max(...s.boxes.map(b => b[2])), y1 = Math.max(...s.boxes.map(b => b[3]));
    g.strokeRect(x0 * px - 2, y0 * px - 2, (x1 - x0) * px + 4, (y1 - y0) * px + 4);
  }
  g.setLineDash([]);
  const dot = p => { g.beginPath(); g.arc(p.x * px, p.y * px, 4.5, 0, Math.PI * 2); g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke(); };
  if (got) {
    g.beginPath(); g.moveTo(got.a.x * px, got.a.y * px); g.lineTo(got.b.x * px, got.b.y * px);
    g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke(); g.lineWidth = 2.5; g.strokeStyle = '#2e5eaa'; g.stroke();
    dot(got.a); dot(got.b);
    // beside the line, not on it
    const mx = (got.a.x + got.b.x) / 2 * px, my = (got.a.y + got.b.y) / 2 * px;
    g.font = '600 12px system-ui, sans-serif';
    const w = g.measureText(got.length).width + 14, upright = Math.abs(got.b.y - got.a.y) > Math.abs(got.b.x - got.a.x);
    sizeLabel(got.length, upright ? mx + 9 : mx - w / 2, upright ? my - 10 : my - 27, true);
  } else {
    const s = endShape(m.a, items);
    if (s && s.kind === 'point') dot({ x: m.a.x, y: m.a.y });
  }
  g.restore();
}
// While one object is dragged: the clear gap to the next thing on each side, counted as the sheet counts it
function dragGaps(d) {
  const it = instById(d.id), t = typeOf(it), cs = state.grid.cellSize;
  if (t.placement === 'wall') return [];
  const me = { it, t, ro: getRots(t)[d.r], x: d.x, y: d.y };
  const { blocked } = gapMap(itemsFor(null, true)), out = [];
  const own = new Set(me.ro.cells.map(([x, y]) => (me.x + x) + ',' + (me.y + y)));
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const across = dx !== 0, way = across ? dx : dy, edge = new Map();
    for (const [cx, cy] of me.ro.cells) {
      const x = me.x + cx, y = me.y + cy, line = across ? y : x, at = across ? x : y;
      if (!edge.has(line) || (at - edge.get(line)) * way > 0) edge.set(line, at);
    }
    let best = Infinity, lines = [];
    for (const [line, at] of edge) {
      let n = 0;
      while (n * cs < GAP_MAX_M) {
        const x = across ? at + way * (n + 1) : line, y = across ? line : at + way * (n + 1);
        if (blocked(x, y) || own.has(x + ',' + y)) break;
        n++;
      }
      if (n < best) { best = n; lines = []; }
      if (n === best) lines.push({ line, at });
    }
    if (!best || best * cs >= GAP_MAX_M - 1e-9) continue;
    lines.sort((a, b) => a.line - b.line);
    const l = lines[Math.floor(lines.length / 2)];
    out.push({ across, way, n: best, m: best * cs, from: way > 0 ? l.at + 1 : l.at - best, line: l.line });
  }
  return out;
}
function drawDragGaps() {
  const d = ui.drag;
  ui.dragGaps = d && d.moved && ui.showDragGaps && selection.size <= 1 && !ui.preview ? dragGaps(d) : [];
  if (!ui.dragGaps.length) return;
  const px = ui.px;
  g.save();
  g.setLineDash([]);
  g.font = '600 11px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const q of ui.dragGaps) {
    const a = q.from * px, b = (q.from + q.n) * px, v = (q.line + 0.5) * px, t = Math.min(4, markPx(px) / 3);
    g.beginPath();
    if (q.across) { g.moveTo(a, v); g.lineTo(b, v); g.moveTo(a + .5, v - t); g.lineTo(a + .5, v + t); g.moveTo(b - .5, v - t); g.lineTo(b - .5, v + t); }
    else { g.moveTo(v, a); g.lineTo(v, b); g.moveTo(v - t, a + .5); g.lineTo(v + t, a + .5); g.moveTo(v - t, b - .5); g.lineTo(v + t, b - .5); }
    g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.8)'; g.stroke();
    g.lineWidth = 1; g.strokeStyle = '#374151'; g.stroke();
    const text = `${fmtSize(q.m)} m`, w = g.measureText(text).width + 7;
    const x = q.across ? (a + b) / 2 : v, y = q.across ? v : (a + b) / 2;
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x - w / 2, y - 7.5, w, 15, 4); g.fill();
    g.fillStyle = '#22252b'; g.fillText(text, x, y + .5);
  }
  g.restore();
}
$('#optGaps').onchange = e => { ui.showDragGaps = e.target.checked; render(); };
