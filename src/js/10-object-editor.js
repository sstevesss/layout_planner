/* ---------- object editor ---------- */
const ed = { E: 16, body: new Set(), access: new Set(), wall: new Set(), danger: new Set(), tool: 'body', editing: null, painting: false, epx: 22 };
const key = (x, y) => x + ',' + y;
const unkey = k => k.split(',').map(Number);
const DANGER_MAX_M = 5;
const dangerMaxCells = () => Math.max(1, Math.ceil(DANGER_MAX_M / state.grid.cellSize - 1e-9));
// Largest distance (cells, Chebyshev) from the body to any danger cell of a type
function dangerDepth(t) {
  let m = 0;
  for (const [x, y] of t.danger || []) {
    let d = Infinity;
    for (const [bx, by] of t.cells) { const c = Math.max(Math.abs(x - bx), Math.abs(y - by)); if (c < d) d = c; }
    if (d > m) m = d;
  }
  return m;
}
function openEditorBase(t, asNew) {
  ed.size = t && t.size ? { ...t.size } : null;
  ed.editing = asNew ? null : (t || null); ed.body = new Set(); ed.access = new Set(); ed.wall = new Set(); ed.danger = new Set(); ed.tool = 'body';
  $('#edTitle').textContent = ed.editing ? 'Edit object' : t ? 'Customise new object' : 'New object';
  $('#edName').value = t ? t.name : '';
  depthChoices(state.grid.cellSize);
  $('#edColor').value = t ? t.color : OBJ_COLOURS[state.types.length % OBJ_COLOURS.length];
  $('#edQty').value = t ? t.qty : 1;
  $('#edRot').checked = t ? t.rotate !== false : true;
  $('#edFillMax').checked = !!(t && t.fill);
  $('#edZone').innerHTML = '<option value="">No named area</option>' + state.zones.map(z => `<option value="${z.id}">${esc(z.name)}</option>`).join('');
  $('#edZone').value = t && t.zoneId && zoneIndex(t.zoneId) ? t.zoneId : '';
  $('#edZoneRule').value = t && t.zoneStrict ? 'must' : 'prefer';
  $('#edZone').disabled = !state.zones.length;
  $('#edZoneNote').textContent = state.zones.length ? (document.body.classList.contains('simple') ? 'Better layouts try to keep it in this area.' : '“Prefer” nudges it into the area. “Must” is a hard rule.') : 'There are no named areas yet. They are added with the floor.';
  syncZoneRule();
  if (t) {
    const all = t.cells.concat(t.access, t.wall || [], t.danger || []);
    let mx = Infinity, my = Infinity, Mx = -Infinity, My = -Infinity;
    for (const [x, y] of all) { mx = Math.min(mx, x); my = Math.min(my, y); Mx = Math.max(Mx, x); My = Math.max(My, y); }
    const w = Mx - mx + 1, h = My - my + 1;
    ed.E = Math.max(16, Math.max(w, h) + 4);
    const ox = Math.floor((ed.E - w) / 2) - mx, oy = Math.floor((ed.E - h) / 2) - my;
    t.cells.forEach(([x, y]) => ed.body.add(key(x + ox, y + oy)));
    t.access.forEach(([x, y]) => ed.access.add(key(x + ox, y + oy)));
    (t.wall || []).forEach(([x, y]) => ed.wall.add(key(x + ox, y + oy)));
    (t.danger || []).forEach(([x, y]) => ed.danger.add(key(x + ox, y + oy)));
  } else {
    ed.E = 16;
    fillRectEditor(2, 1);
  }
  ed.near = null;
  setRoom('ed', t && t.clear);
  setEdTool('body'); sizeEditor();
  openModal('#objModal');   // so focus goes back to where it came from
  // start in the name field, unless someone is already typing in another one
  setTimeout(() => { if (!$('#objModal').contains(document.activeElement) || !document.activeElement.matches('input,select,textarea')) $('#edName').focus(); }, 30);
}
function openEditor(t, asNew) {
  openEditorBase(t, asNew);
  const props = extraProps(t || {});
  $('#layer').value = props.layer;
  $('#placement').value = props.placement;
  $('#passage').checked = props.passage;
  $('#defaultFixed').checked = props.defaultFixed;
  $('#purpose').value = props.clearancePurpose;
  $('#typeNote').value = props.note;
  $('#edQty').disabled = !!editorInstance;
  renderEditor();   // the real size depends on where it sits
}

// the side buttons add 1, 2 or 3 squares; on 0.1 m squares that is next to nothing, so offer metres
function depthChoices(cs) {
  const fine = cs < 0.25;
  $('#edDepth').innerHTML = [1, 2, 3].map(n => { const k = fine ? cellsUp(n * 0.5, cs) : n; return `<option value="${k}"${n === 2 ? ' selected' : ''}>${fine ? `${n * 0.5} m` : `${n} square${n > 1 ? 's' : ''}`}</option>`; }).join('');
}
function syncZoneRule() { $('#edZoneRule').disabled = !$('#edZone').value; }
function sizeEditor() {
  const c = $('#edCanvas'), dpr = window.devicePixelRatio || 1;
  ed.epx = Math.max(6, Math.floor(400 / ed.E));
  const S = ed.E * ed.epx;
  c.width = S * dpr; c.height = S * dpr; c.style.width = S + 'px'; c.style.height = S + 'px';
  c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
  renderEditor();
}
function fillRectEditor(wm, dm) {
  const cs = state.grid.cellSize;
  const w = cellsUp(wm, cs), h = cellsUp(dm, cs);
  ed.E = Math.max(16, Math.max(w, h) + 8);
  ed.body = new Set(); ed.access = new Set(); ed.wall = new Set(); ed.danger = new Set();
  const ox = Math.floor((ed.E - w) / 2), oy = Math.floor((ed.E - h) / 2) - 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) ed.body.add(key(ox + x, oy + y));
}
function adjacentToBody(x, y) { return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => ed.body.has(key(x + dx, y + dy))); }
function nearBody(x, y, depth) {
  for (let dy = -depth; dy <= depth; dy++) for (let dx = -depth; dx <= depth; dx++)
    if (Math.abs(dx) + Math.abs(dy) <= depth && ed.body.has(key(x + dx, y + dy))) return true;
  return false;
}
// Within d cells (Chebyshev, i.e. including diagonals) of the body
// how far from the body operator space can be painted: 3 squares, or 1.5 m where squares are small
const accessReach = () => Math.max(3, state.grid.cellSize < 0.25 ? cellsUp(1.5, state.grid.cellSize) : 3);
function chebNear(x, y, d) {
  for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) if (ed.body.has(key(x + dx, y + dy))) return true;
  return false;
}
// Grow the editor canvas (and shift everything) so all the given cells fit with a 1-cell margin
function ensureFits(add) {
  let minx = 1, miny = 1, maxx = 0, maxy = 0;
  add.forEach(([x, y]) => { minx = Math.min(minx, x); miny = Math.min(miny, y); maxx = Math.max(maxx, x - ed.E + 2); maxy = Math.max(maxy, y - ed.E + 2); });
  if (minx >= 1 && miny >= 1 && maxx <= 0 && maxy <= 0) return;
  const sx = Math.max(0, 1 - minx), sy = Math.max(0, 1 - miny);
  const shift = s => { const n = new Set(); s.forEach(k => { const [x, y] = unkey(k); n.add(key(x + sx, y + sy)); }); return n; };
  ed.body = shift(ed.body); ed.access = shift(ed.access); ed.wall = shift(ed.wall); ed.danger = shift(ed.danger);
  add.forEach(p => { p[0] += sx; p[1] += sy; });
  ed.E += Math.max(sx + Math.max(0, maxx), sy + Math.max(0, maxy));
  sizeEditor();
}
// Enclosure check: can the operator reach every work-zone cell without crossing the body or the danger zone?
function dangerEnclosed() {
  if (!ed.danger.size) return '';
  const all = [...ed.body, ...ed.access, ...ed.danger, ...ed.wall].map(unkey);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  all.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
  x0--; y0--; x1++; y1++;
  const W = x1 - x0 + 1, H = y1 - y0 + 1, seen = new Uint8Array(W * H), q = [];
  const blocked = (x, y) => ed.body.has(key(x, y)) || ed.danger.has(key(x, y));
  for (let x = x0; x <= x1; x++) for (const y of [y0, y1]) q.push([x, y]);
  for (let y = y0; y <= y1; y++) for (const x of [x0, x1]) q.push([x, y]);
  while (q.length) {
    const [x, y] = q.pop();
    if (x < x0 || y < y0 || x > x1 || y > y1) continue;
    const i = (y - y0) * W + (x - x0);
    if (seen[i] || blocked(x, y)) continue;
    seen[i] = 1;
    q.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  const reached = k => { const [x, y] = unkey(k); return seen[(y - y0) * W + (x - x0)]; };
  if (ed.access.size) return [...ed.access].every(reached) ? '' : 'The exclusion zone surrounds the working space, so the operator would have to walk through it. Leave the operator side open.';
  // No painted work zone: some free side must be left outside the danger zone
  const sides = [];
  ed.body.forEach(k => { const [x, y] = unkey(k); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = key(x + dx, y + dy); if (!ed.body.has(n) && !ed.wall.has(n)) sides.push(n); } });
  return sides.some(k => !ed.danger.has(k) && reached(k)) ? '' : 'The exclusion zone covers every side, so nobody could use this object. Add a working space or leave one side open.';
}
function renderEditor() {
  const c = $('#edCanvas').getContext('2d'), p = ed.epx, E = ed.E, col = $('#edColor').value, cs = state.grid.cellSize;
  $('#lgBody').style.background = col; $('#lgZone').style.background = col + '55';
  c.clearRect(0, 0, E * p, E * p);
  c.fillStyle = '#fff'; c.fillRect(0, 0, E * p, E * p);
  // Hint where the current tool can paint
  if (ed.tool === 'access' || ed.tool === 'wall' || ed.tool === 'danger') {
    c.fillStyle = ed.tool === 'access' ? '#f0fdf4' : ed.tool === 'wall' ? '#f3f4f6' : '#fef2f2';
    const dm = dangerMaxCells();
    for (let y = 0; y < E; y++) for (let x = 0; x < E; x++) {
      if (ed.body.has(key(x, y))) continue;
      const ok = ed.tool === 'access' ? nearBody(x, y, accessReach()) : ed.tool === 'wall' ? adjacentToBody(x, y) : chebNear(x, y, dm);
      if (ok) c.fillRect(x * p, y * p, p, p);
    }
  }
  c.strokeStyle = '#e5e7eb'; c.lineWidth = 1; c.beginPath();
  for (let i = 0; i <= E; i++) { c.moveTo(i * p + 0.5, 0); c.lineTo(i * p + 0.5, E * p); c.moveTo(0, i * p + 0.5); c.lineTo(E * p, i * p + 0.5); }
  c.stroke();
  const major = Math.max(1, Math.round(1 / cs));
  c.strokeStyle = '#cbd0d8'; c.beginPath();
  for (let i = 0; i <= E; i += major) { c.moveTo(i * p + 0.5, 0); c.lineTo(i * p + 0.5, E * p); c.moveTo(0, i * p + 0.5); c.lineTo(E * p, i * p + 0.5); }
  c.stroke();
  c.fillStyle = patternFor(c, 'danger');
  ed.danger.forEach(k => { const [x, y] = unkey(k); c.fillRect(x * p + 1, y * p + 1, p - 1, p - 1); });
  c.strokeStyle = '#dc2626'; c.lineWidth = 1;
  ed.danger.forEach(k => { const [x, y] = unkey(k); c.strokeRect(x * p + 1.5, y * p + 1.5, p - 2, p - 2); });
  c.fillStyle = col;
  ed.body.forEach(k => { const [x, y] = unkey(k); c.fillRect(x * p + 1, y * p + 1, p - 1, p - 1); });
  ed.access.forEach(k => {
    const [x, y] = unkey(k);
    c.fillStyle = col; c.globalAlpha = 0.28; c.fillRect(x * p + 1, y * p + 1, p - 1, p - 1); c.globalAlpha = 1;
    c.strokeStyle = col; c.setLineDash([3, 2]); c.strokeRect(x * p + 2.5, y * p + 2.5, p - 4, p - 4); c.setLineDash([]);
  });
  ed.wall.forEach(k => {
    const [x, y] = unkey(k);
    c.fillStyle = '#1f2937'; c.fillRect(x * p + 1, y * p + 1, p - 1, p - 1);
    c.strokeStyle = '#6b7280'; c.lineWidth = 1; c.beginPath();
    for (let d = -p; d < p; d += 5) { c.moveTo(x * p + Math.max(0, d), y * p + Math.max(0, -d)); c.lineTo(x * p + Math.min(p, p + d), y * p + Math.min(p, p - d)); }
    c.stroke();
  });
  const cells = n => `${n} square${n === 1 ? '' : 's'}`;
  let info = `<b>${ed.body.size}</b> square${ed.body.size === 1 ? '' : 's'}`;
  if (ed.body.size) {
    let mx = Infinity, my = Infinity, Mx = -Infinity, My = -Infinity;
    ed.body.forEach(k => { const [x, y] = unkey(k); mx = Math.min(mx, x); my = Math.min(my, y); Mx = Math.max(Mx, x); My = Math.max(My, y); });
    info += ` · footprint ${fmtM((Mx - mx + 1) * cs)} × ${fmtM((My - my + 1) * cs)} m (1 square = ${cs} m)`;
    const real = realSize({ cells: [...ed.body].map(unkey).map(([x, y]) => [x - mx, y - my]), size: ed.size, placement: $('#placement').value }, cs);
    if (real && (differs(real.w, (Mx - mx + 1) * cs) || differs(real.d, (My - my + 1) * cs))) info += ` · real size ${sizeText(real.w, real.d)}`;
  }
  info += ed.access.size ? ` · working space ${cells(ed.access.size)}` : ' · no working space (any free side)';
  if (ed.wall.size) info += ` · wall side ${fmtM(ed.wall.size * cs)} m`;
  if (ed.danger.size) info += ` · exclusion zone ${fmtM(ed.danger.size * cs * cs)} m²`;
  const enc = dangerEnclosed();
  $$('#objModal [data-danger]').forEach(b => {
    const on = sideIsSet(...b.dataset.danger.split(',').map(Number));
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
  });
  if (enc) info += `<div class="bad" style="margin-top:4px">${esc(enc)}</div>`;
  $('#edInfo').innerHTML = info;
}
function edPaint(e) {
  const r = $('#edCanvas').getBoundingClientRect(), px = r.width / ed.E, x = Math.floor((e.clientX - r.left) / px), y = Math.floor((e.clientY - r.top) / px);
  if (x < 0 || y < 0 || x >= ed.E || y >= ed.E) return;
  const k = key(x, y);
  if (ed.tool === 'body') { ed.body.add(k); ed.access.delete(k); ed.wall.delete(k); ed.danger.delete(k); }
  else if (ed.tool === 'access') { if (!ed.body.has(k) && nearBody(x, y, accessReach())) { ed.access.add(k); ed.wall.delete(k); ed.danger.delete(k); } }
  else if (ed.tool === 'wall') { if (!ed.body.has(k) && adjacentToBody(x, y)) { ed.wall.add(k); ed.access.delete(k); ed.danger.delete(k); } }
  else if (ed.tool === 'danger') { if (!ed.body.has(k) && chebNear(x, y, dangerMaxCells())) { ed.danger.add(k); ed.access.delete(k); ed.wall.delete(k); } }
  else { ed.body.delete(k); ed.access.delete(k); ed.wall.delete(k); ed.danger.delete(k); }
  renderEditor();
}
function addSide(dx, dy) {
  if (!ed.body.size) return toast('Paint the body first');
  const depth = +$('#edDepth').value;
  const add = [];
  ed.body.forEach(k => {
    const [x, y] = unkey(k);
    if (ed.body.has(key(x + dx, y + dy))) return;
    for (let d = 1; d <= depth; d++) { const nx = x + dx * d, ny = y + dy * d; if (ed.body.has(key(nx, ny)) || ed.wall.has(key(nx, ny))) break; add.push([nx, ny]); }
  });
  if (!add.length) return toast('That side is already a wall side. Toggle it off first.');
  ensureFits(add);
  add.forEach(([x, y]) => { ed.access.add(key(x, y)); ed.danger.delete(key(x, y)); });
  renderEditor();
}
// Toggle a whole side of the body as "against a wall"
function toggleWallSide(dx, dy) {
  if (!ed.body.size) return toast('Paint the body first');
  const cand = [];
  ed.body.forEach(k => {
    const [x, y] = unkey(k), nx = x + dx, ny = y + dy;
    if (!ed.body.has(key(nx, ny)) && nx >= 0 && ny >= 0 && nx < ed.E && ny < ed.E) cand.push(key(nx, ny));
  });
  const allOn = cand.length && cand.every(k => ed.wall.has(k));
  cand.forEach(k => { if (allOn) ed.wall.delete(k); else { ed.wall.add(k); ed.access.delete(k); ed.danger.delete(k); } });
  renderEditor();
}
const dangerDepthCells = () => Math.min(dangerMaxCells(), Math.max(1, Math.ceil(+$('#edDDepth').value / state.grid.cellSize - 1e-9)));
// The squares out from one side of the body, `depth` deep (never over the body, wall side or work zone)
function sideStrip(dx, dy, depth) {
  const add = [], seen = new Set();
  ed.body.forEach(k => {
    const [x, y] = unkey(k);
    if (ed.body.has(key(x + dx, y + dy))) return;
    for (let d = 1; d <= depth; d++) {
      const nx = x + dx * d, ny = y + dy * d, nk = key(nx, ny);
      if (ed.body.has(nk)) break;
      if (ed.access.has(nk) || ed.wall.has(nk) || seen.has(nk)) continue;
      seen.add(nk); add.push([nx, ny]);
    }
  });
  return add;
}
// Is this side's exclusion zone exactly the distance in the box?
function sideIsSet(dx, dy) {
  if (!(+$('#edDDepth').value > 0)) return false;
  const want = sideStrip(dx, dy, dangerDepthCells());
  return want.length > 0 && sideStrip(dx, dy, dangerMaxCells()).filter(([x, y]) => ed.danger.has(key(x, y))).length === want.length &&
    want.every(([x, y]) => ed.danger.has(key(x, y)));
}
// Sets one side to the distance in the box, whatever it was. Pressed again at that distance, it clears the side.
function toggleDangerSide(dx, dy) {
  if (!ed.body.size) return toast('Paint the body first');
  if (!(+$('#edDDepth').value > 0)) { $('#edDDepth').focus(); return toast('Type a distance first'); }
  const add = sideStrip(dx, dy, dangerDepthCells());
  if (!add.length) return toast('That side is taken by the working space or wall side');
  const was = sideIsSet(dx, dy);
  sideStrip(dx, dy, dangerMaxCells()).forEach(([x, y]) => ed.danger.delete(key(x, y)));
  if (!was) {
    ensureFits(add);
    add.forEach(([x, y]) => ed.danger.add(key(x, y)));
  }
  renderEditor();
}
// Danger zone all round the body, leaving the work zone and the approach in line with it open
function dangerAllRound() {
  if (!ed.body.size) return toast('Paint the body first');
  const depth = dangerDepthCells();
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  ed.body.forEach(k => { const [x, y] = unkey(k); bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x); by1 = Math.max(by1, y); });
  // Work-zone spans per side, e.g. front: x range of work-zone cells below the body
  const span = { f: null, b: null, l: null, r: null };
  const ext = (s, v) => s ? [Math.min(s[0], v), Math.max(s[1], v)] : [v, v];
  ed.access.forEach(k => {
    const [x, y] = unkey(k);
    if (y > by1) span.f = ext(span.f, x); if (y < by0) span.b = ext(span.b, x);
    if (x < bx0) span.l = ext(span.l, y); if (x > bx1) span.r = ext(span.r, y);
  });
  const inLine = (x, y) => (span.f && y > by1 && x >= span.f[0] && x <= span.f[1]) || (span.b && y < by0 && x >= span.b[0] && x <= span.b[1]) ||
    (span.l && x < bx0 && y >= span.l[0] && y <= span.l[1]) || (span.r && x > bx1 && y >= span.r[0] && y <= span.r[1]);
  const add = [];
  for (let y = by0 - depth; y <= by1 + depth; y++) for (let x = bx0 - depth; x <= bx1 + depth; x++) {
    const k = key(x, y);
    if (ed.body.has(k) || ed.access.has(k) || ed.wall.has(k) || inLine(x, y) || !chebNear(x, y, depth)) continue;
    add.push([x, y]);
  }
  if (!add.length) return;
  ensureFits(add);
  ed.danger = new Set(add.map(([x, y]) => key(x, y)));
  renderEditor();
}
// Number of spots where a type could legally sit on an empty floor (walls, zones, work zone ignored for other objects)
function legalSpots(typeId) {
  const P = buildP(), t = state.types.findIndex(x => x.id === typeId);
  const ctx = core.makeCtx(P);
  return ctx.constrained(t) ? ctx.anchors(t).length / 3 : Infinity;
}
function saveEditorBase() {
  lastStarterMessage = '';
  const name = $('#edName').value.trim();
  if (!name) { $('#edName').focus(); return toast('Give the object a name'); }
  if (!ed.body.size) return toast('Paint at least one body square');
  const acc = [...ed.access].map(unkey).filter(([x, y]) => !ed.body.has(key(x, y)) && nearBody(x, y, 3));
  const wal = [...ed.wall].map(unkey).filter(([x, y]) => !ed.body.has(key(x, y)) && adjacentToBody(x, y));
  const dm = dangerMaxCells();
  const dan = [...ed.danger].map(unkey).filter(([x, y]) => { const k = key(x, y); return !ed.body.has(k) && !ed.access.has(k) && !ed.wall.has(k) && chebNear(x, y, dm); });
  const enclosed = dangerEnclosed();
  const room = readRoom('ed');
  if (room === false) return;
  const body = [...ed.body].map(unkey);
  let mx = Infinity, my = Infinity;
  body.forEach(([x, y]) => { mx = Math.min(mx, x); my = Math.min(my, y); });
  const rel = arr => arr.map(([x, y]) => [x - mx, y - my]);
  const cells = rel(body), access = rel(acc), wall = rel(wal), danger = rel(dan);
  pushUndo();
  const qty = Math.max(0, Math.min(50, +$('#edQty').value | 0));
  const zoneId = $('#edZone').value || null, zoneStrict = !!zoneId && $('#edZoneRule').value === 'must';
  const props = { name, color: $('#edColor').value, qty, rotate: $('#edRot').checked, cells, access, wall, danger, fill: $('#edFillMax').checked, zoneId, zoneStrict };
  let t = ed.editing;
  if (t) Object.assign(t, props, { rev: (t.rev || 0) + 1 });
  else { t = { id: uid(), ...props, rev: 0 }; state.types.push(t); }
  if (room) t.clear = room; else delete t.clear;
  if (!ed.editing && ed.near && typeById(ed.near.b)) state.rules.push({ id: uid(), a: t.id, b: ed.near.b, kind: 'near', dist: ed.near.dist });
  // keep the real size only while the shape is still the rectangle made from it
  t.size = ed.size;
  if (!realSize({ ...t, placement: $('#placement').value })) delete t.size;
  syncInstances(t);
  const nr = getRots(t).length;
  state.instances.forEach(i => { if (i.typeId === t.id && i.r >= nr) putAt(i, i.x, i.y, 0); });
  const n = validateLayout();
  if (ui.preview) exitPreview(true);
  closeModals();
  refreshAll();
  if (enclosed) toast('Saved, but check it: ' + enclosed);
  else if (legalSpots(t.id) === 0) {
    const bits = [wall.length ? 'its wall side' : '', zoneStrict ? 'its “must stay inside” area' : '', room ? 'its space to keep clear' : ''].filter(Boolean).join(' and ');
    toast(`Heads up: there’s no checked position on the current floor “${name}” can fit with ${bits}. Check the area touches a wall, or loosen a rule.`);
  } else toast(n ? `Saved. ${n} placed unit${n > 1 ? 's' : ''} no longer fit the new rules and went back to your objects list.` : lastStarterMessage || `“${name}” saved to your objects`);
}
function saveEditor() {
  const was = ed.editing,
    instance = editorInstance;
  // Save through the original editor, preserving undo as a single transaction.
  if (instance && was) {
    const it = instById(instance);
    if (!it) return;
    const before = undoEntry();
    const t = detachItem(instance);
    ed.editing = t;
    $('#edQty').value = 1;
    saveEditorBase();
    if ($('#objModal').classList.contains('hidden')) {
      undoStack.pop();
      undoStack.push(before);
    } else {
      state.types = state.types.filter(x => x.id !== t.id);
      it.typeId = was.id;
      was.qty++;
      ed.editing = was;
      return;
    }
  } else saveEditorBase();
  if (!$('#objModal').classList.contains('hidden')) return;
  const t = instance ? typeOf(instById(instance)) : was || state.types[state.types.length - 1];
  if (t) {
    Object.assign(t, {
      layer: $('#layer').value,
      placement: $('#placement').value,
      passage: $('#passage').checked,
      defaultFixed: $('#defaultFixed').checked,
      clearancePurpose: $('#purpose').value,
      note: $('#typeNote').value,
    });
    if (t.placement === 'attached' && !t.wall.length) {
      const w = Math.max(...t.cells.map(c => c[0])) + 1;
      t.wall = backCells(w);
      t.rev++;
    }
    if (!was) state.instances.filter(i => i.typeId === t.id).forEach(i => (i.pinned = t.defaultFixed));
  }
  editorInstance = null;
  $('#edQty').disabled = false;
  refreshAll();
  toast('Saved. Nothing has moved. Check anything marked to fix.');
}

function setEdTool(t) { ed.tool = t; $$('#edTools button').forEach(b => b.classList.toggle('on', b.dataset.t === t)); renderEditor(); }
