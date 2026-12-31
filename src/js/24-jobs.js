/* ---------- the Jobs step: stops clicked on the floor, their order, how often, and one job followed on the drawing ---------- */
const PER = { shift: 'times a shift', day: 'times a day', week: 'times a week' };
const SHIFTS = { day: 1, week: 5 };
const jobById = id => state.jobs.find(j => j.id === id);
const narrowScreen = () => matchMedia('(max-width:760px),(max-height:520px) and (max-width:900px)').matches;
// a colour no job has, while there is one
function jobColour() {
  const used = c => state.jobs.filter(j => j.color === c).length;
  return JOB_COLOURS.reduce((best, c) => (used(c) < used(best) ? c : best));
}
// What was typed for "how often": kept beside freq (per shift), which is what everything else uses
function cleanOften(o, freq) {
  if (!o || !SHIFTS[o.per] || !Number.isFinite(o.n) || o.n < 0 || o.n > 100000 || !(Number.isInteger(o.shifts) && o.shifts >= 1 && o.shifts <= 100)) return null;
  return Math.abs(o.n / o.shifts - freq) < 1e-9 ? { n: o.n, per: o.per, shifts: o.shifts } : null;
}
const oftenWords = j => { const o = cleanOften(j.often, j.freq); return o ? `×${o.n}/${o.per}` : `×${j.freq}/shift`; };
function setOften(j, n, per, shifts) {
  n = Math.max(0, Math.min(100000, +n || 0));
  shifts = Math.max(1, Math.min(100, Math.round(+shifts) || SHIFTS[per] || 1));
  if (SHIFTS[per]) { j.often = { n, per, shifts }; j.freq = n / shifts; }
  else { delete j.often; j.freq = n; }
}
// Only what a job change can affect, so nothing else is redrawn under the mouse
function refreshJobs() {
  markBase(); renderJobs(); updateUndoBtns(); renderOptSummary(); scheduleEval(); render(); autosave();
}

/* ----- names of stops ----- */
// the name of a walking point in an evaluation: an object, or after them a work area
const nodeName = (ev, i) => i < ev.ctx.n ? nameOf(instById(ev.P.ids[i])) : ev.P.types[ev.P.areas[i - ev.ctx.n].t].name;
// a stop that stays the same however often it is chosen: one particular object, or an area
const oneSpot = st => !!specificId(st) || areaId(st) !== null;
// the named area whose floor this square is, or null
function areaAt(c) {
  const g = state.grid, k = c.y * g.cols + c.x;
  return (inBounds(c) && FLOORISH(g.cells[k]) && state.zones[g.zones[k] - 1]) || null;
}
// the middle of an area in floor squares, for a number on it while nothing is measured
function areaMiddle(zone) {
  const z = zoneIndex(zone.id), g = state.grid;
  let x = 0, y = 0, n = 0;
  for (let k = 0; k < g.zones.length; k++) if (g.zones[k] === z) { x += k % g.cols + 0.5; y += Math.floor(k / g.cols) + 0.5; n++; }
  return n ? [x / n, y / n] : null;
}
function stopInfo(st, j) {
  const area = areaOf(st);
  if (area) return { label: area.name, color: area.color, area: true };
  const id = specificId(st), it = id && instById(id), t = it ? typeOf(it) : typeById(st);
  if (!t) return { label: 'Removed object', color: '#8a8f99', gone: true };
  return { label: it ? nameOf(it) : (j && sharedIn(j, st) ? 'All ' + kinName(t) : 'Any ' + t.name), color: t.color, aside: it ? !it.placed : !state.instances.some(i => i.typeId === t.id && i.placed) };
}

/* ----- drawing the panel ----- */
// Make `a` look like `b`, keeping the elements that are already there, so a click or the cursor is never lost
function morph(a, b) {
  if (a.nodeType === 3) { if (a.data !== b.data) a.data = b.data; return; }
  if (a.nodeType !== 1) return;
  const wasValue = a.getAttribute('value');
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && name !== 'open') a.removeAttribute(name);
  if (!b.hasAttribute('data-keep')) morphChildren(a, b);
  if (a.matches('input[type=checkbox]')) a.checked = b.hasAttribute('checked');
  else if (a.matches('input')) {
    const v = b.getAttribute('value') || '';
    // what is being typed stays, unless the stored value has changed
    if (a.value !== v && (a !== document.activeElement || wasValue !== v)) a.value = v;
  } else if (a.matches('select')) a.value = (b.querySelector('option[selected]') || b.querySelector('option'))?.value ?? '';
}
function morphChildren(a, b) {
  const key = n => (n.nodeType === 1 ? n.getAttribute('data-key') : null);
  const wanted = new Set([...b.childNodes].map(key));
  for (const n of [...a.childNodes]) if (key(n) && !wanted.has(key(n))) n.remove();
  [...b.childNodes].forEach((bn, i) => {
    let an = a.childNodes[i];
    if (key(bn) && (!an || key(an) !== key(bn))) {
      const found = [...a.childNodes].find(n => key(n) === key(bn));
      if (found) a.insertBefore(found, an || null), (an = found);
    }
    if (!an || an.nodeName !== bn.nodeName || key(an) !== key(bn)) a.insertBefore(bn.cloneNode(true), an || null);
    else morph(an, bn);
  });
  while (a.childNodes.length > b.childNodes.length) a.lastChild.remove();
}
const htmlNodes = html => { const t = document.createElement('template'); t.innerHTML = html; return t.content; };

function stepChip(j, st, k) {
  const s = stopInfo(st, j), on = ui.stepSel?.jobId === j.id && ui.stepSel.k === k;
  return (k ? `<span class="arr" data-key="a${k}">${icon('right')}</span>` : '') +
    `<button type="button" class="chip${s.area ? ' area' : ''}${on ? ' on' : ''}${s.aside || s.gone ? ' aside' : ''}" data-key="c${k}" data-k="${k}" aria-pressed="${on}" title="Stop ${k + 1}: ${esc(s.label)}${s.area ? ', an area' : ''}${s.aside ? ', put aside' : ''}. Click to change it, or drag it" style="background:${s.color};color:${textOn(s.color)}"><span class="n">${k + 1}</span><span>${esc(s.label)}${s.aside ? ' (put aside)' : ''}</span></button>`;
}
function stepBar(j) {
  const sel = ui.stepSel;
  if (sel?.jobId !== j.id) return '';
  const b = (a, words, ic, off, tip) => `<button type="button" class="btn sm" data-key="${a}" data-a="${a}" title="${tip}"${off ? ' aria-disabled="true"' : ''}>${ic ? icon(ic) : ''}${words}</button>`;
  const st = j.steps[sel.k], it = specificId(st) && instById(specificId(st)), kind = it ? typeOf(it) : typeById(st), shared = sharedIn(j, st);
  return `<div class="stepbar" data-key="bar" role="group" aria-label="Stop ${sel.k + 1}">` +
    b('earlier', 'Earlier', 'left', sel.k === 0, 'Move this stop earlier (left arrow)') +
    b('later', 'Later', 'right', sel.k === j.steps.length - 1, 'Move this stop later (right arrow)') +
    b('change', 'Change', 'edit', false, 'Click a different object or area for this stop') +
    b('before', 'Add before', 'plus', false, 'Click stops on the floor to go before this one') +
    b('after', 'Add after', 'plus', false, 'Click stops on the floor to go after this one') +
    b('remove', 'Remove', 'trash', false, 'Take this stop out (Delete)') +
    // always there, so that nothing moves as stops are chosen one after another
    b('share', shared ? 'Use the nearest' : 'Share over all', 'group', !canShare(kind), shared ? 'Always go to the nearest one' : canShare(kind) ? 'Share the trips evenly over every one of these' : 'There is only one of these') + '</div>';
}
function addSelect(j) {
  if (!state.types.length && !state.zones.length) return '<span class="small muted" data-key="none">Add some objects first</span>';
  const p = ui.picking?.jobId === j.id ? ui.picking : null;
  const first = p?.mode === 'change' ? 'Change it to…' : 'Add a step…';
  return `<select data-key="add" data-a="add" aria-label="${first.slice(0, -1)} from a list" title="Or choose from a list"><option value="">${first}</option><optgroup label="Whichever is nearest">` +
    state.types.map(t => `<option value="${t.id}">Any ${esc(t.name)}</option>`).join('') +
    '</optgroup>' + (state.types.some(canShare) ? `<optgroup label="Shared evenly over all of them">${state.types.filter(t => canShare(t) && kinOf(t)[0] === t).map(t => `<option value="*${t.id}">All ${esc(kinName(t))}</option>`).join('')}</optgroup>` : '') +
    '<optgroup label="One in particular">' +
    state.instances.map(i => `<option value="@${i.id}">${esc(nameOf(i))}${i.placed ? '' : ' (put aside)'}</option>`).join('') +
    '</optgroup>' + (state.zones.length ? `<optgroup label="Areas">${state.zones.map(z => `<option value="#${esc(z.id)}">${esc(z.name)}</option>`).join('')}</optgroup>` : '') +
    '</select>';
}
function jobCard(j) {
  const picking = ui.picking?.jobId === j.id, only = ui.only === j.id, o = cleanOften(j.often, j.freq), per = o ? o.per : 'shift';
  const h = ui.stepSel?.jobId === j.id && ui.stepSel.h;
  const chips = j.steps.map((st, k) => stepChip(j, st, k)).join('') + (j.loop && j.steps.length > 1 ? `<span class="arr" data-key="loop" title="Goes back to the first one">${icon('loop')}</span>` : '');
  return `<div class="card job${picking ? ' picking' : ''}" data-key="${j.id}" data-job="${j.id}" style="border-left-color:${j.color}">
    <div class="top" data-key="top"><input type="color" value="${j.color}" data-a="color" title="Path colour" aria-label="Path colour"><input type="text" value="${esc(j.name)}" data-a="name" aria-label="Job name">
      <span class="jbtns"><button type="button" class="iconbtn" data-a="vis" title="Show or hide its path" aria-label="Show or hide its path" aria-pressed="${j.visible !== false}">${icon(j.visible === false ? 'eyeoff' : 'eye')}</button><button type="button" class="iconbtn" data-a="dup" title="Copy this job" aria-label="Copy this job">${icon('copy')}</button><button type="button" class="iconbtn" data-a="del" title="Delete this job" aria-label="Delete this job">${icon('trash')}</button></span></div>
    <button type="button" class="btn sm ${picking ? 'on' : 'primary'} pickbtn" data-key="pick" data-a="pick" aria-pressed="${picking}">${icon('route')}Click the stops on the floor</button>
    <div class="seq" data-key="seq"${h ? ` style="min-height:${h}px"` : ''}>${chips}${addSelect(j)}</div>
    ${stepBar(j)}
    <div class="row small" data-key="often"><input type="number" min="0" step="any" value="${o ? o.n : j.freq}" data-a="freq" aria-label="How many times" style="width:62px"><select data-a="per" aria-label="Times a shift, a day or a week">${Object.entries(PER).map(([v, w]) => `<option value="${v}"${v === per ? ' selected' : ''}>${w}</option>`).join('')}</select></div>
    ${o ? `<label class="row small muted" data-key="shifts"><input type="number" min="1" max="100" step="1" value="${o.shifts}" data-a="shifts" style="width:56px"> shifts a ${o.per}</label>` : ''}
    <label class="row small muted loopline" data-key="loopbox"><input type="checkbox" data-a="loop"${j.loop ? ' checked' : ''}> and back to the start</label>
    <div class="jobdist" data-key="dist" data-keep id="jd-${j.id}"></div>
    <div class="jobodd small" data-key="odd" data-keep></div>
    <details class="legs hidden" data-key="legs" data-keep><summary>Leg by leg</summary><ol></ol></details>
    <button type="button" class="btn sm${only ? ' on' : ''}" data-key="only" data-a="only" aria-pressed="${only}">${icon('eye')}Show only this job</button>
  </div>`;
}
function renderJobs() {
  const el = $('#jobs');
  // picking and selection end with the job or step they belong to
  if (ui.picking && !jobById(ui.picking.jobId)) ui.picking = null;
  if (ui.only && !jobById(ui.only)) ui.only = null;
  const sel = ui.stepSel, sj = sel && jobById(sel.jobId);
  if (sel && !sj?.steps.length) ui.stepSel = null;
  else if (sel) {
    sel.k = Math.min(sel.k, sj.steps.length - 1);
    const seq = el.querySelector(`[data-job="${sel.jobId}"] .seq`);
    if (seq?.offsetHeight) sel.h = Math.max(sel.h || 0, seq.offsetHeight);
  }
  const html = state.jobs.length ? state.jobs.map(jobCard).join('') : '<div class="empty" data-key="empty">No jobs yet. Add one, then click the things it visits, in order.</div>';
  morphChildren(el, htmlNodes(html));
  updateJobDistances();
  updatePickBar();
}

/* ----- distances, legs and what looks odd ----- */
const legCache = new WeakMap();
function legPath(ev, a, b) {
  let m = legCache.get(ev);
  if (!m) legCache.set(ev, (m = new Map()));
  const key = a + '-' + b;
  if (!m.has(key)) m.set(key, pathsOf(ev, a, [b])[b] || null);
  return m.get(key);
}
// what is walked on leg i of a job, for one of its shares. A job that can't be walked to the end has no trip: each leg by itself
function walkOf(ev, r, p, i) {
  const s = r.parts ? r.parts[p] : r.seq, W = r.parts ? r.partWalks?.[p] : r.walks, a = s[i], b = s[(i + 1) % s.length];
  return a === b ? null : W ? W[s.slice(0, i).filter((v, c) => v !== s[c + 1]).length] : legPath(ev, a, b);
}
// how long a walk is, in squares: smoothWalk has measured its own
const pathCells = pts => pts.long ?? pts.reduce((s, p, i) => {
  if (!i) return s;
  const dx = Math.abs(p[0] - pts[i - 1][0]), dy = Math.abs(p[1] - pts[i - 1][1]);
  return s + Math.max(dx, dy) + 0.4 * Math.min(dx, dy);
}, 0);
// The legs of job k in the order walked, or null while they can't be measured
function jobLegs(ev, k) {
  const r = ev.jobs[k], j = state.jobs[k];
  if (!r || r.total === undefined || r.seq.length !== j.steps.length) return null;
  const n = r.seq.length, out = [];
  if (r.parts) {   // shared stops: each leg is the average over all of them
    const many = i => (new Set(r.parts.map(s => s[i])).size > 1 ? stopInfo(j.steps[i], j).label : nodeName(ev, r.seq[i]));
    for (let i = 0; i < (j.loop ? n : n - 1); i++) {
      const b = (i + 1) % n;
      let m = 0;
      r.parts.forEach((s, q) => { const pts = walkOf(ev, r, q, i); if (pts) m += pathCells(pts); });
      out.push({ i, from: i + 1, to: b + 1, a: many(i), b: many(b), m: m / r.parts.length * state.grid.cellSize });
    }
    return out;
  }
  for (let i = 0; i < (j.loop ? n : n - 1); i++) {
    const a = r.seq[i], b = r.seq[(i + 1) % n];
    if (a === b) continue;
    const pts = walkOf(ev, r, 0, i);
    if (!pts) return null;
    out.push({ i, from: i + 1, to: (i + 1) % n + 1, a: nodeName(ev, a), b: nodeName(ev, b), m: pathCells(pts) * state.grid.cellSize });
  }
  return out;
}
function updateJobDistances() {
  const ev = ui.lastEval; if (!ev) return;
  const cs = state.grid.cellSize;
  state.jobs.forEach((j, k) => {
    const el = document.getElementById('jd-' + j.id); if (!el) return;
    const card = el.closest('.card'), r = ev.jobs[k];
    let h = '';
    if (!r || r.empty) h = 'Add at least two steps to measure walking.';
    else if (r.missing !== undefined) {
      const t = ev.P.types[r.missing];
      if (t && state.instances.some(i => i.placed && typeOf(i).name === t.name)) h = `Sort out what needs attention at <b>${esc(t.name)}</b> to see the distance.`;
      else if (t) h = r.missing < state.types.length ? `Place a <b>${esc(t.name)}</b> to measure this job.` : `Put <b>${esc(t.name)}</b> back on the floor to measure this job.`;
    } else if (ev.isDraft && !ev.P.asStands) h = 'Fix what needs attention to see the distance.';
    else if (r.unreach) {
      const nm = i => nodeName(ev, i), ends = new Set((r.bad || []).flat());
      h = `<span class="bad">No walkable path: ${esc([...new Set((r.bad || []).map(([a, b]) => nm(a) + ' → ' + nm(b)))].join(', '))}</span>` +
        ev.lostAreas.filter(a => ends.has(a.point)).map(a => `<div class="bad">${esc(areaLostWords(a))}</div>`).join('');
    } else {
      h = `<b>${fmtM(r.cost * cs)} m</b> per job · <b>${fmtM(r.total * cs)} m</b> per shift`;
      if (ev.hasWalk) h += ` · ${fmtM(r.off * cs)} m off walkway`;
      if (r.dang > 1e-9) h += ` · <span class="bad">${fmtM(r.dang * cs)} m in exclusion zones</span>`;
      if (ev.isDraft) h += ' · rough, until what needs attention is fixed';
    }
    if (el.innerHTML !== h) el.innerHTML = h;
    const legs = jobLegs(ev, k);
    const same = [...new Set((legs || []).filter(l => l.m < 0.05).map(l => [l.a, l.b].sort().join(' and ')))];
    const odd = card.querySelector('.jobodd'), words = same.map(p => `<div>${esc(p)} are used from the same spot, so there is nothing to walk between them.</div>`).join('') + oneOfMany(j) +
      (ev.P.someShares?.[k] ? `<div>Worked out from ${ev.P.someShares[k][0]} of the ${ev.P.someShares[k][1].toLocaleString()} ways to go, chosen evenly.</div>` : '');
    if (odd.innerHTML !== words) odd.innerHTML = words;
    const d = card.querySelector('.legs');
    d.classList.toggle('hidden', !legs || !legs.length);
    const rows = (legs || []).slice().sort((x, y) => y.m - x.m);
    morphChildren(d.querySelector('ol'), htmlNodes(rows.map((l, n) =>
      `<li data-key="l${l.i}"><button type="button" data-a="leg" data-leg="${l.i}" title="Show this leg on the drawing"><span>${l.from} to ${l.to}: ${esc(l.a)} to ${esc(l.b)}${n || !l.m ? '' : ' <em>longest</em>'}</span><b>${fmtM(l.m)} m</b></button></li>`).join('')));
  });
}

/* ----- one job on the drawing ----- */
function followedJob() {
  if (ui.step !== 4 || ui.preview) return null;
  const id = ui.picking?.jobId || ui.leg?.jobId || ui.only || ui.hoverJob || ui.stepSel?.jobId || ui.focusJob;
  return (id && jobById(id)) || null;
}
// Called from drawObjects: this job's line with arrows, where the person stands, and the stop numbers
function drawFollow(j, ev) {
  const px = PX, mp = markPx(px), k = state.jobs.indexOf(j), r = ev?.jobs[k], marks = [];
  const seq = r && r.seq && (!ev.isDraft || ev.P.asStands) && r.seq.length === j.steps.length ? r.seq : null;
  const legs = [];
  if (seq) for (let i = 0; i < (j.loop ? seq.length : seq.length - 1); i++) {
    const had = new Set();
    (r.parts || [seq]).forEach((s, p) => {
      const pts = walkOf(ev, r, p, i), key = pts && pts.join();
      if (pts && !had.has(key) && had.add(key)) legs.push({ i, p, pts: pts.map(([x, y]) => [x * px, y * px]) });
    });
  }
  g.save();
  g.lineJoin = g.lineCap = 'round'; g.setLineDash([]);
  const line = (pts, colour, w) => { g.strokeStyle = colour; g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  const lit = ui.leg?.jobId === j.id ? ui.leg.i : -1;
  for (const l of legs.slice().sort((a, b) => (a.i === lit) - (b.i === lit))) {
    const on = l.i === lit, w = Math.max(2, mp * (on ? 0.34 : 0.16));
    if (on) line(l.pts, '#111827', w + 5), line(l.pts, '#ffffff', w + 2);
    g.globalAlpha = lit >= 0 && !on ? 0.35 : 1;
    line(l.pts, j.color, w);
    // small arrows along the way
    const len = l.pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - l.pts[i - 1][0], p[1] - l.pts[i - 1][1]) : 0), 0);
    const count = Math.max(1, Math.round(len / (mp * 5))), s = Math.max(5, mp * 0.4);
    let done = 0, n = 0;
    for (let i = 1; i < l.pts.length && n < count; i++) {
      const [x0, y0] = l.pts[i - 1], [x1, y1] = l.pts[i], d = Math.hypot(x1 - x0, y1 - y0);
      while (n < count && d && done + d >= len * (n + 0.5) / count) {
        const f = (len * (n + 0.5) / count - done) / d, x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f, a = Math.atan2(y1 - y0, x1 - x0);
        g.fillStyle = j.color; g.strokeStyle = '#ffffff'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(x + s * 0.7 * Math.cos(a), y + s * 0.7 * Math.sin(a));
        g.lineTo(x + s * Math.cos(a + 2.5), y + s * Math.sin(a + 2.5));
        g.lineTo(x + s * Math.cos(a - 2.5), y + s * Math.sin(a - 2.5));
        g.closePath(); g.fill(); g.stroke(); n++;
      }
      done += d;
    }
    g.globalAlpha = 1;
  }
  const stops = j.steps.flatMap((st, i) => (seq && r.parts && new Set(r.parts.map(s => s[i])).size > 1 ? r.parts.map((s, p) => [st, i, p, s]).filter((x, q, l) => l.findIndex(y => y[3][i] === x[3][i]) === q) : [[st, i, -1, seq]]));
  stops.forEach(([st, i, p, seq]) => {
    // where the person stands: the end of a leg. Without a measured line, the middle of the object
    const out = legs.find(l => l.i === i && (p < 0 || l.p === p)), into = legs.find(l => (l.i + 1) % j.steps.length === i && (p < 0 || l.p === p));
    let at = out ? out.pts[0] : into ? into.pts[into.pts.length - 1] : null, stand = !!at;
    if (!at && areaOf(st)) {
      const mid = areaMiddle(areaOf(st));
      if (!mid) return;
      at = [mid[0] * px, mid[1] * px];
    }
    if (!at) {
      const id = seq ? ev.P.ids[seq[i]] : specificId(st), it = id && instById(id);
      if (!it || !it.placed) return;
      const ro = getRots(typeOf(it))[it.r];
      at = [(it.x + ro.w / 2) * px, (it.y + ro.h / 2) * px];
    }
    const m = marks.find(m => Math.hypot(m.at[0] - at[0], m.at[1] - at[1]) < mp * 0.6);
    if (m) { if (!m.nums.includes(i + 1)) m.nums.push(i + 1); }
    else marks.push({ at, stand, nums: [i + 1] });
  });
  g.font = '700 12px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const boxes = [], W = state.grid.cols * px, H = state.grid.rows * px;
  for (const m of marks) {
    const [x, y] = m.at;
    if (m.stand) {
      g.fillStyle = j.color; g.strokeStyle = '#ffffff'; g.lineWidth = 2;
      g.beginPath(); g.arc(x, y, Math.max(3.5, mp * 0.22), 0, Math.PI * 2); g.fill(); g.stroke();
    }
    const text = m.nums.join(' '), w = Math.max(18, g.measureText(text).width + 10);
    const bx = between(x + 3, 1, W - w - 1);
    let by = between(y - 20, 1, H - 19);
    while (boxes.some(b => bx < b[0] + b[2] && b[0] < bx + w && by < b[1] + 18 && b[1] < by + 18) && by < H - 37) by += 18;
    boxes.push([bx, by, w]);
    g.fillStyle = '#ffffff'; g.strokeStyle = j.color; g.lineWidth = 2.5;
    g.beginPath(); g.roundRect(bx, by, w, 18, 9); g.fill(); g.stroke();
    g.fillStyle = '#111827'; g.fillText(text, bx + w / 2, by + 10);
  }
  ui.followMarks = marks.map(m => ({ x: m.at[0] / px, y: m.at[1] / px, stand: m.stand, nums: m.nums }));
  g.restore();
}

/* ----- clicking the stops on the floor ----- */
// mode 'add': new stops go in before stop `at`, and what followed stays behind them. 'change': stop `at` is replaced
function startPicking(j, mode = 'add', at = j.steps.length) {
  if (ui.preview) exitPreview(true);
  if (ui.placing) stopPlacing();
  if (ui.mode !== 'arrange' || ui.bgTool) setMode('arrange');
  selection.clear(); ui.selected = null; ui.hoverId = null; ui.leg = null;
  ui.picking = { jobId: j.id, mode, at, tail: j.steps.length - at, base: j.steps.length };
  if (mode === 'add') ui.stepSel = null;
  cv.style.cursor = 'crosshair';
  updateSelTools(); renderJobs(); render();
  if (narrowScreen()) $('#pickBar').scrollIntoView({ block: 'start' });
}
function endPicking() {
  if (!ui.picking) return;
  ui.picking = null;
  cv.style.cursor = 'default';
  updateSelTools(); renderJobs(); render();
}
const insertAt = (j, p) => Math.max(0, Math.min(j.steps.length, p.mode === 'change' ? p.at : j.steps.length - p.tail));
// One stop, clicked or chosen from the list, goes in where picking is. `done`: this change's undo step is taken
function takeStop(j, step, done) {
  const all = step.startsWith('*') && typeById(step.slice(1)) ? step.slice(1) : null;   // chosen from the list as "All …"
  if (all) step = all;
  const p = ui.picking?.jobId === j.id ? ui.picking : null;
  const at = p ? insertAt(j, p) : j.steps.length;
  if (p?.mode === 'change') {
    if (j.steps[at] !== step || all) { if (!done) pushUndo(); j.steps[at] = step; }
    ui.picking = null; cv.style.cursor = 'default';
    ui.stepSel = { jobId: j.id, k: at };
    updateSelTools();
  } else {
    if (oneSpot(step) && j.steps[at - 1] === step) return;   // a second click on the same object or area
    if (!done) pushUndo();
    j.steps.splice(at, 0, step);
  }
  if (all) j.spread = [...new Set((j.spread || []).concat(all))];
  else if (j.spread && typeById(step)) { j.spread = j.spread.filter(x => x !== step); if (!j.spread.length) delete j.spread; }
  if (!done) refreshJobs();
}
function pickStop(c) {
  const id = instanceAt(c);
  // a name being typed is kept before the stop is added
  if (document.activeElement?.closest?.('#jobs')) document.activeElement.blur();
  const area = !id && areaAt(c);
  if (!id && !area) return toast('Click an object, or the floor inside a named area. Other floor is not a stop.');
  takeStop(jobById(ui.picking.jobId), id ? '@' + id : '#' + area.id);
}

/* ----- a new work area, drawn while choosing stops ----- */
// ui.picking.box is there while one is being drawn: corners a and b, and the pointer drawing it
function toggleAreaBox() {
  const p = ui.picking;
  if (!p) return;
  if (!p.box && state.zones.length >= MAX_ZONES) return toast('That’s the maximum number of named areas');
  p.box = p.box ? null : { a: null, b: null };
  ui.hoverId = null;
  cv.style.cursor = 'crosshair';
  updatePickBar(); render();
}
const onFloorGrid = c => ({ x: between(c.x, 0, state.grid.cols - 1), y: between(c.y, 0, state.grid.rows - 1) });
function boxDown(e, c) {
  Object.assign(ui.picking.box, { a: onFloorGrid(c), b: onFloorGrid(c), id: e.pointerId });
  render();
}
function boxMove(e, c) {
  const box = ui.picking.box, b = onFloorGrid(c);
  if (box.id !== e.pointerId || (b.x === box.b.x && b.y === box.b.y)) return;
  box.b = b;
  render();
}
// the box is finished: by letting go, or with Enter
function boxDone() {
  const p = ui.picking, { a, b } = p.box, j = jobById(p.jobId), g0 = state.grid;
  p.box.a = p.box.b = p.box.id = null;
  if (a.x === b.x && a.y === b.y) { render(); return toast('Drag across the floor to make a box round the work.'); }
  const squares = [];
  for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++)
    for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) if (FLOORISH(g0.cells[y * g0.cols + x])) squares.push(y * g0.cols + x);
  if (!squares.length) { render(); return toast('There is no floor in that box.'); }
  const outside = () => checkLayout().filter(i => i.code === 'zone').map(i => i.ids[0]);
  const was = { cells: g0.cells.slice(), zones: g0.zones.slice() }, wrong = new Set(outside());
  pushUndo();
  let n = 1;
  while (state.zones.some(z => z.name === 'Work area ' + n)) n++;
  const zone = { id: uid(), name: 'Work area ' + n, color: ZONE_COLOURS[state.zones.length % ZONE_COLOURS.length] };
  state.zones.push(zone);
  for (const k of squares) g0.zones[k] = state.zones.length;
  baysPainted(was.zones);
  p.box = null;
  // a new area nobody can see would look like nothing happened
  ui.showZones = true;
  $('#optZones').checked = true;
  takeStop(j, '#' + zone.id, true);
  if (ui.picking) ui.picking.made = { step: '#' + zone.id, entry: undoStack[undoStack.length - 1] };
  refreshAll();
  // what it was painted over, and anything that is no longer inside the area it must stay in
  const lost = outside().filter(id => !wrong.has(id)).map(id => nameOf(instById(id)));
  toast([`${zone.name} added.`, coveredWords(was),
    lost.length ? `${andList(lost)} must stay inside an area and ${lost.length > 1 ? 'are' : 'is'} now outside it.` : ''].filter(Boolean).join(' '));
}
// keyboard: arrows move the box, with Shift they size it
function boxKey(e) {
  const box = ui.picking.box, [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!box.a) {
    const r = roomBox() || { x0: 0, y0: 0, x1: state.grid.cols - 1, y1: state.grid.rows - 1 };
    box.a = onFloorGrid({ x: Math.floor((r.x0 + r.x1) / 2) - 1, y: Math.floor((r.y0 + r.y1) / 2) - 1 });
    box.b = onFloorGrid({ x: box.a.x + 2, y: box.a.y + 2 });
  } else if (e.shiftKey) box.b = onFloorGrid({ x: box.b.x + dx, y: box.b.y + dy });
  else {
    const g0 = state.grid;
    const mx = between(dx, -Math.min(box.a.x, box.b.x), g0.cols - 1 - Math.max(box.a.x, box.b.x));
    const my = between(dy, -Math.min(box.a.y, box.b.y), g0.rows - 1 - Math.max(box.a.y, box.b.y));
    box.a = { x: box.a.x + mx, y: box.a.y + my };
    box.b = { x: box.b.x + mx, y: box.b.y + my };
  }
  updatePickBar(); render();
}
function drawAreaBox() {
  const box = ui.picking?.box;
  if (!box?.a || ui.preview) return;
  const px = ui.px, cs = state.grid.cellSize, x = Math.min(box.a.x, box.b.x), y = Math.min(box.a.y, box.b.y);
  const w = Math.abs(box.a.x - box.b.x) + 1, h = Math.abs(box.a.y - box.b.y) + 1;
  g.save();
  g.fillStyle = 'rgba(46,94,170,.2)'; g.fillRect(x * px, y * px, w * px, h * px);
  g.strokeStyle = '#2e5eaa'; g.lineWidth = 2; g.setLineDash([6, 4]); g.strokeRect(x * px + 1, y * px + 1, w * px - 2, h * px - 2);
  g.setLineDash([]);
  sizeLabel(sizeText(w * cs, h * cs), x * px, Math.max(2, y * px - 20), true);
  g.restore();
}
function undoLastStop() {
  const p = ui.picking, j = p && jobById(p.jobId);
  if (!j || p.mode === 'change' || j.steps.length <= p.base) return;
  const at = insertAt(j, p) - 1;
  if (at < 0) return;
  // the last thing done was drawing a new area: the area goes with its stop
  if (p.made && j.steps[at] === p.made.step && undoStack[undoStack.length - 1] === p.made.entry) return undo();
  pushUndo(); j.steps.splice(at, 1); refreshJobs();
}
function updatePickBar() {
  const bar = $('#pickBar'), p = ui.picking, j = p && jobById(p.jobId);
  bar.classList.toggle('hidden', !j);
  if (!j) return;
  const n = j.steps.length, count = `${n} stop${n === 1 ? '' : 's'}`;
  const ask = p.box ? 'drag a box on the floor where the work is. Esc cancels the box.'
    : p.mode === 'change' ? `click the object or area to use for stop ${p.at + 1}.`
    : p.tail && p.at === 0 ? 'click each stop to go at the start, in order.'
    : p.tail ? `click each stop to go after stop ${p.at}, in order.` : 'click each stop in order.';
  const make = $('#pickArea');
  make.setAttribute('aria-pressed', !!p.box);
  make.classList.toggle('on', !!p.box);
  const html = `<b>${esc(j.name)}</b>: ${ask} <span class="muted">${count}</span>`;
  if ($('#pickText').innerHTML !== html) $('#pickText').innerHTML = html;
  $('#pickUndo').classList.toggle('hidden', p.mode === 'change');
  $('#pickUndo').disabled = n <= p.base;
}
function newJob() {
  pushUndo();
  const j = { id: uid(), name: 'Job ' + (state.jobs.length + 1), color: jobColour(), freq: 1, loop: false, visible: true, steps: [] };
  state.jobs.push(j);
  refreshJobs();
  if (state.instances.some(i => i.placed) || state.zones.length) startPicking(j);
  showCard(j.id);
}
// A new or copied job comes into view with its name ready to type. Not on a phone, where the floor matters more
function showCard(id) {
  const name = $(`#jobs [data-job="${id}"] [data-a=name]`);
  if (narrowScreen()) { if (!ui.picking) name.closest('.card').scrollIntoView({ block: 'nearest' }); return; }
  name.closest('.card').scrollIntoView({ block: 'nearest' });
  name.focus({ preventScroll: true });
  name.select();
}

/* ----- changing the order ----- */
const focusChip = (id, k) => $(`#jobs [data-job="${id}"] .chip[data-k="${k}"]`)?.focus({ preventScroll: true });
function selectStep(j, k) {
  ui.stepSel = k === null ? null : { jobId: j.id, k };
  if (ui.picking) endPicking();
  renderJobs(); render();
}
function moveStep(j, k, to) {
  if (to < 0 || to >= j.steps.length || to === k) return;
  const onChip = document.activeElement?.classList.contains('chip');
  if (ui.picking) endPicking();
  pushUndo();
  j.steps.splice(to, 0, j.steps.splice(k, 1)[0]);
  ui.stepSel = { jobId: j.id, k: to, h: ui.stepSel?.jobId === j.id ? ui.stepSel.h : 0 };
  refreshJobs();
  if (onChip) focusChip(j.id, to);
}
function removeStep(j, k) {
  const onChip = document.activeElement?.classList.contains('chip');
  if (ui.picking) endPicking();
  pushUndo();
  j.steps.splice(k, 1);
  // the next stop takes the selection, so the buttons stay where they are
  refreshJobs();
  if (onChip && ui.stepSel) focusChip(j.id, ui.stepSel.k);
}

let chipDrag = null, skipClick = false;
// Where a dragged step would land, as a place between chips (0 to n), or null away from the steps
function dropPlace(seq, x, y) {
  const r = seq.getBoundingClientRect();
  if (x < r.left - 30 || x > r.right + 30 || y < r.top - 30 || y > r.bottom + 30) return null;
  const boxes = [...seq.querySelectorAll('.chip')].map(c => c.getBoundingClientRect());
  const off = b => Math.max(0, b.top - y, y - b.bottom), near = Math.min(...boxes.map(off));
  const row = boxes.map((b, k) => ({ b, k })).filter(o => off(o.b) === near);
  const next = row.find(o => x < o.b.left + o.b.width / 2);
  return next ? next.k : row[row.length - 1].k + 1;
}
function markDrop(seq, at) {
  const chips = [...seq.querySelectorAll('.chip')];
  chips.forEach((c, k) => {
    c.classList.toggle('dropbefore', at === k);
    c.classList.toggle('dropafter', at === chips.length && k === chips.length - 1);
  });
}
function endDrag(drop) {
  const d = chipDrag;
  if (!d) return;
  chipDrag = null;
  d.chip.classList.remove('dragging');
  markDrop(d.seq, null);
  if (!d.moved) return;
  skipClick = true;   // the click that follows a drag is not a click; anything pressed afterwards is
  const j = jobById(d.jobId);
  if (drop && d.at !== null && j) moveStep(j, d.k, d.at > d.k ? d.at - 1 : d.at);
}

function wireJobs() {
  const el = $('#jobs'), jobOf = e => { const c = e.target.closest('[data-job]'); return c && jobById(c.dataset.job); };
  $('#btnNewJob').onclick = newJob;
  $('#pickUndo').onclick = undoLastStop;
  $('#pickDone').onclick = endPicking;
  $('#pickArea').onclick = toggleAreaBox;
  window.addEventListener('pointerup', e => { const box = ui.picking?.box; if (box?.a && box.id === e.pointerId) boxDone(); });
  window.addEventListener('pointercancel', e => { const box = ui.picking?.box; if (box && box.id === e.pointerId) { box.a = box.b = box.id = null; render(); } });
  el.addEventListener('change', e => {
    const j = jobOf(e), a = e.target.dataset.a, v = e.target.value;
    if (!j || !a) return;
    if (a === 'add') {
      if (v) takeStop(j, v), renderJobs();
      return;
    }
    pushUndo();
    const o = cleanOften(j.often, j.freq), per = o ? o.per : 'shift';
    if (a === 'color') j.color = v;
    else if (a === 'name') j.name = v.trim() || 'Job';
    else if (a === 'loop') j.loop = e.target.checked;
    else if (a === 'freq') setOften(j, v, per, o?.shifts);
    else if (a === 'per') setOften(j, o ? o.n : j.freq, v, SHIFTS[v]);
    else if (a === 'shifts') setOften(j, o.n, per, v);
    refreshJobs();
  }, true);   // on the way down, so a change sent straight to a box is seen too
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'), j = jobOf(e);
    if (!b || !j || skipClick || b.getAttribute('aria-disabled') === 'true') return;
    if (b.classList.contains('chip')) {
      const k = +b.dataset.k, on = ui.stepSel?.jobId === j.id && ui.stepSel.k === k;
      selectStep(j, on ? null : k);
      focusChip(j.id, k);
      return;
    }
    const a = b.dataset.a, k = ui.stepSel?.k;
    if (a === 'pick') ui.picking?.jobId === j.id ? endPicking() : startPicking(j);
    else if (a === 'vis') { j.visible = j.visible === false; refreshJobs(); }
    else if (a === 'only') { ui.only = ui.only === j.id ? null : j.id; renderJobs(); render(); }
    else if (a === 'dup') {
      if (ui.picking) endPicking();
      pushUndo();
      const copy = { ...clone(j), id: uid(), name: j.name + ' copy', color: jobColour() };
      state.jobs.splice(state.jobs.indexOf(j) + 1, 0, copy);
      ui.stepSel = null;
      refreshJobs();
      showCard(copy.id);
    } else if (a === 'del') {
      if (!(await ask('Delete this job?'))) return;
      pushUndo();
      state.jobs.splice(state.jobs.indexOf(j), 1);
      refreshJobs();
    } else if (a === 'earlier') moveStep(j, k, k - 1);
    else if (a === 'later') moveStep(j, k, k + 1);
    else if (a === 'share') shareStop(j, b.dataset.k !== undefined ? +b.dataset.k : k);
    else if (a === 'remove') removeStep(j, k);
    else if (a === 'change') startPicking(j, 'change', k);
    else if (a === 'before') startPicking(j, 'add', k);
    else if (a === 'after') startPicking(j, 'add', k + 1);
  });
  for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => (skipClick = false), true);
  el.addEventListener('pointerdown', e => {
    const chip = e.target.closest('.chip');
    if (!chip || e.button !== 0) return;
    chipDrag = { chip, seq: chip.closest('.seq'), jobId: chip.closest('[data-job]').dataset.job, k: +chip.dataset.k, x: e.clientX, y: e.clientY, at: null, moved: false, id: e.pointerId };
  });
  window.addEventListener('pointermove', e => {
    const d = chipDrag;
    if (!d || e.pointerId !== d.id) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
    d.moved = true;
    d.chip.classList.add('dragging');
    d.at = dropPlace(d.seq, e.clientX, e.clientY);
    markDrop(d.seq, d.at);
  });
  window.addEventListener('pointerup', e => { if (chipDrag?.id === e.pointerId) endDrag(true); });
  window.addEventListener('pointercancel', () => endDrag(false));

  // which job to follow: the one pointed at or with the focus
  const follow = change => { const was = followedJob(), leg = JSON.stringify(ui.leg); change(); if (followedJob() !== was || JSON.stringify(ui.leg) !== leg) render(); };
  const legOf = t => { const b = t?.closest?.('[data-leg]'); return b ? { jobId: b.closest('[data-job]').dataset.job, i: +b.dataset.leg } : null; };
  el.addEventListener('pointerover', e => follow(() => { ui.hoverJob = e.target.closest('[data-job]')?.dataset.job || null; ui.leg = legOf(e.target); }));
  el.addEventListener('pointerleave', () => follow(() => { ui.hoverJob = null; ui.leg = legOf(document.activeElement); }));
  el.addEventListener('focusin', e => follow(() => { ui.focusJob = e.target.closest('[data-job]')?.dataset.job || null; ui.leg = legOf(e.target); }));
  el.addEventListener('focusout', e => { if (!el.contains(e.relatedTarget)) follow(() => { ui.focusJob = null; ui.leg = null; }); });
  cv.addEventListener('pointerdown', () => { if (ui.stepSel && !ui.picking) { ui.stepSel = null; renderJobs(); render(); } });

  // before the page's own shortcuts
  window.addEventListener('keydown', e => {
    if (ui.step !== 4 || modalOpen() || $('.menu.open')) return;
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName);
    if (e.key === 'Escape') {
      if (chipDrag?.moved) stop(), endDrag(false);
      else if (ui.picking?.box) stop(), toggleAreaBox();
      else if (ui.picking) stop(), endPicking();
      else if (ui.stepSel) { stop(); const { jobId, k } = ui.stepSel; selectStep(null, null); focusChip(jobId, k); }
      return;
    }
    if (ui.picking?.box && !typing && !e.ctrlKey && !e.metaKey) {
      if (e.key.startsWith('Arrow')) return stop(), boxKey(e);
      if (e.key === 'Enter' && ui.picking.box.a && !e.target.closest('#pickDone,#pickUndo')) return stop(), boxDone();
    }
    const sel = ui.stepSel, j = sel && jobById(sel.jobId);
    if (j && !typing && e.target.closest('#jobs') && !e.ctrlKey && !e.metaKey) {
      const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (by) return stop(), moveStep(j, sel.k, sel.k + by);
      if (e.key === 'Delete') return stop(), removeStep(j, sel.k);
    }
    // while stops are being clicked, the keys that move or change objects do nothing
    if (ui.picking && !typing && (e.key.startsWith('Arrow') || e.key === 'Delete' || e.key === 'Backspace' || ((e.ctrlKey || e.metaKey) && ['a', 'c', 'd', 'v', 'x'].includes(e.key.toLowerCase())))) stop();
  }, true);
  $('#instanceName').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#saveMeta').click(); } });
}
// the Jobs step shows numbered names and one job's line; leaving it ends what was going on there
function jobsStepChanged(n) {
  if (n !== 4) {
    if (ui.picking) { ui.picking = null; cv.style.cursor = 'default'; updateSelTools(); updatePickBar(); }
    if (ui.stepSel) { ui.stepSel = null; renderJobs(); }
    ui.leg = null;
  }
  render();
}
