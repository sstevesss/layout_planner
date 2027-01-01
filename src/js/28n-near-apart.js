/* ===================== NEAR AND APART, WITH A REASON =====================
   A wish is between two places: a thing (a door is one), a bay, or an area on the traffic plan. It says how much it
   matters, in plain words, and why: "Welding and fuel: keep apart, sparks".
   state.wishes is a list of { id, a, b, want, why }. An end is 'thing:<id>', 'zone:<id>' or 'area:<id>'; `want` is a key of WISH_WANTS;
   `why` is a list of a few words each. Both ends are on the one floor. Nothing in a wish changes what the optimiser looks for.
   Between two things a distance in metres can be given as well. That is a rule (state.rules): for every one of the two kinds, kept by a
   search, and said in the check list when a distance apart is not kept. Rules are listed here with the wishes */
const WISH_NEEDS = 8, WISH_MOST = 100, WHY_MOST = 4, WHY_LONG = 60;
// Muther's closeness ratings in plain words. Three are offered; the others are understood when a file has them
const WISH_WANTS = { must: 'Must be near', better: 'Better near', nice: 'Nice to have near', any: 'Does not matter', apart: 'Keep apart' };
const na = { gone: 0 };

const wishes = () => (state && state.wishes) || [];
const thingRef = id => 'thing:' + id, zoneRef = id => 'zone:' + id, areaRef = id => 'area:' + id;
const refKind = ref => ref.slice(0, ref.indexOf(':')), refId = ref => ref.slice(ref.indexOf(':') + 1);
// what an end stands for on this floor, or undefined
function wishEnd(ref, s = state) {
  const id = refId(ref), list = { thing: s.instances, zone: s.zones, area: fullTraffic(s.traffic).areas }[refKind(ref)];
  return list && list.find(o => o.id === id);
}
const wishBetween = (a, b, list = wishes()) => list.find(w => (w.a === a && w.b === b) || (w.a === b && w.b === a));

/* ---------- kept with the layout ---------- */
const wishesSaved = () => (wishes().length ? { wishes: wishes().map(w => ({ id: w.id, a: w.a, b: w.b, want: w.want, why: w.why.slice() })) } : {});
const wishNeeds = o => (o && Array.isArray(o.wishes) && o.wishes.length ? WISH_NEEDS : 0);
const cleanWhy = list => [...new Set((Array.isArray(list) ? list : []).filter(x => typeof x === 'string').map(x => x.replace(/\s+/g, ' ').trim().slice(0, WHY_LONG)).filter(Boolean))].slice(0, WHY_MOST);
// from a file, which may hold anything: only wishes between two places that are there, one for each pair
function readWishes(list, s) {
  const out = [];
  for (const w of Array.isArray(list) ? list.slice(0, 1000) : []) {
    if (out.length >= WISH_MOST) break;
    if (!w || typeof w.a !== 'string' || typeof w.b !== 'string' || w.a === w.b || !Object.hasOwn(WISH_WANTS, w.want)) continue;
    if (!wishEnd(w.a, s) || !wishEnd(w.b, s) || wishBetween(w.a, w.b, out)) continue;
    out.push({ id: typeof w.id === 'string' && w.id ? w.id : uid(), a: w.a, b: w.b, want: w.want, why: cleanWhy(w.why) });
  }
  return out;
}
// those of today that can be said of another floor: for a saved layout that has none of its own
const wishesFor = s => wishes().filter(w => wishEnd(w.a, s) && wishEnd(w.b, s));
// a saved layout with none of its own says nothing about them, as with the traffic plan
const sameWishes = sn => !sn.kept?.wishes || JSON.stringify(inLayout(sn, wishesSaved)) === JSON.stringify(wishesSaved());

// After a change: a wish goes with the place it was about, and is said to have gone
function tidyWishes() {
  if (!state.wishes) return;
  const left = state.wishes.filter(w => wishEnd(w.a) && wishEnd(w.b)), n = state.wishes.length - left.length;
  if (!n) return;
  if (left.length) state.wishes = left; else delete state.wishes;
  na.gone += n;
  setTimeout(() => { if (na.gone) toast(wishesGone().trim() + ' Undo brings back both.'); }, 0);   // unless what took the place away says it
}
function wishesGone() {
  const n = na.gone;
  na.gone = 0;
  return n ? ` ${n === 1 ? 'A near or apart wish' : n + ' near or apart wishes'} about it went too.` : '';
}
/* Copies. `to` says which end became which. A wish between two things copied together is copied with them. One to something else is
   copied only when it says keep apart, as sparks come from the copy too, or when what was copied is no longer here (cut and paste) */
function copyWishes(to, from = wishes()) {
  const more = [];
  for (const w of from) {
    const a = to.get(w.a), b = to.get(w.b);
    if ((!a && !b) || (!(a && b) && w.want !== 'apart' && wishEnd(a ? w.a : w.b))) continue;
    const c = { ...w, id: uid(), a: a || w.a, b: b || w.b, why: w.why.slice() };
    if (wishEnd(c.a) && wishEnd(c.b) && !wishBetween(c.a, c.b) && !wishBetween(c.a, c.b, more)) more.push(c);
  }
  if (more.length) state.wishes = wishes().concat(more).slice(0, WISH_MOST);
}
const wishesAbout = refs => wishes().filter(w => refs.has(w.a) || refs.has(w.b));

/* ---------- what the places are called, and which there are ---------- */
function wishName(ref) {
  const o = wishEnd(ref), kind = refKind(ref);
  return !o ? 'Something taken away' : kind === 'thing' ? nameOf(o).replace(SIZE_END, '') : kind === 'zone' ? o.name : planAreaName(o);
}
// the thing under a point of the floor, in squares, or else the smallest bay or area there
function refAt({ x, y }) {
  const c = { x: Math.floor(x), y: Math.floor(y) };
  if (!inBounds(c)) return null;
  const id = instanceAt({ ...c, fx: x, fy: y });
  if (id) return thingRef(id);
  const z = state.zones[state.grid.zones[c.y * state.grid.cols + c.x] - 1], found = trafficNow().areas.filter(a => fromPolys(areaPolys(a), x, y) < 1e-6).map(a => [areaRef(a.id), a.w * a.h]);
  if (z) found.push([zoneRef(z.id), state.grid.zones.reduce((n, v) => n + (v === zoneIndex(z.id)), 0)]);
  return found.sort((a, b) => a[1] - b[1])[0]?.[0] || null;
}
function wishOptions(not) {
  const on = state.instances.filter(i => i.placed), things = l => l.map(i => thingRef(i.id)), door = i => isDoor(typeOf(i));
  return [['Bays and areas', [...state.zones.map(z => zoneRef(z.id)), ...trafficNow().areas.map(a => areaRef(a.id))]], ['Things', things(on.filter(i => !door(i)))], ['Doors', things(on.filter(door))]].map(([head, refs]) => {
    const list = refs.filter(r => r !== not).map(r => [r, wishName(r)]).sort((a, b) => a[1].localeCompare(b[1], undefined, { numeric: true }));
    return list.length ? `<optgroup label="${head}">${list.map(([r, n]) => `<option value="${esc(r)}">${esc(n)}</option>`).join('')}</optgroup>` : '';
  }).join('');
}

/* ---------- saying it: one place, then the other, then how they should stand ----------
   While the other place is being clicked na.from is the first, and ui.mode is 'near' so that no other tool takes the click. From the
   traffic plan it stays 'traffic' */
Object.assign(na, { from: null, mode: '', pair: null, want: '', why: [], about: null, el: null });
const wishPicking = () => !!na.from && !!state && ui.mode === na.mode && !!wishEnd(na.from);
function pickWish(ref) {
  closeModals();
  na.about = null;
  $('#toast').classList.remove('show');   // it would lie over what to do next
  if (ui.preview) exitPreview();
  if (ui.placing) stopPlacing();
  closeBayCard();
  na.from = ref;
  na.mode = ui.mode === 'traffic' ? 'traffic' : 'near';
  if (na.mode === 'near') setMode('near'); else updateSelTools();
  cv.style.cursor = 'crosshair';
  render();
}
function stopWish() {
  if (!na.from) return;
  const was = na.mode;
  na.from = null;
  if (ui.mode === 'near') setMode('arrange'); else if (ui.mode === was) { cv.style.cursor = 'default'; updateSelTools(); }
  render();
}
function wishBar(el) {
  if (na.from && !wishPicking()) { na.from = null; if (ui.mode === 'near') ui.mode = 'arrange'; }
  if (!na.from) return false;
  el.classList.remove('measuring');
  el.innerHTML = `<span class="name">${esc(wishName(na.from))}</span><span class="hint" role="status">Now click the other place: a thing, a bay or a door</span><select data-wish="other" aria-label="Or choose the other place from a list"><option value="">Or choose it here…</option>${wishOptions(na.from)}</select><button class="b" type="button" data-wish="stop" title="Stop (Esc)" aria-label="Stop">${icon('x')}<span>Stop</span></button>`;
  el.querySelector('select').onchange = e => { if (e.target.value) otherWish(e.target.value); };
  el.querySelector('button').onclick = stopWish;
  return true;
}
function otherWish(ref) {
  const from = na.from;
  if (!ref) return toast('Click a thing, a bay or a door. Esc stops');
  if (ref === from) return toast('That is the one you began with. Click the other place');
  stopWish();
  askWish(from, ref);
}
// For what is chosen: two things go straight to the question. One that has wishes shows them first
function wishesOf(...refs) {
  na.about = null;
  if (refs.length === 2) return askWish(...refs);
  if (wishesAbout(new Set(refs)).length) listWishes(refs[0]); else pickWish(refs[0]);
}

const WISH_ASK = { must: 'People go between them all the time', better: 'It helps, when there is room', apart: 'One is bad for the other' };
const WISH_WHY = { near: ['fetched all day', 'people watch over it', 'work goes from one to the other'], apart: ['sparks', 'noise', 'dust', 'fumes'] };
const whyFor = want => WISH_WHY[want === 'apart' ? 'apart' : 'near'];
const WISH_MANY = 'Most of these say must. Keep that for the few that stop the work when they are far apart: with too many, nothing stands out.';
const tooManyMust = list => list.length >= 4 && list.filter(w => w.want === 'must').length * 2 > list.length;
function wishWindow(title, body, foot) {
  const open = !na.el.classList.contains('hidden');
  na.el.querySelector('.mh span').textContent = title;
  na.el.querySelector('.mb').innerHTML = body;
  na.el.querySelector('.mf').innerHTML = foot;
  if (!open) openModal('#nearModal'); else na.el.querySelector('.modal').setAttribute('aria-label', title);
}
// the kinds of thing at the two ends, when a distance can be kept between them
const ruleEnds = pair => { const t = pair.map(r => refKind(r) === 'thing' && wishEnd(r)?.typeId); return t[0] && t[1] ? t : null; };
const ruleFor = ([a, b], kind) => state.rules.find(r => r.kind === kind && ((r.a === a && r.b === b) || (r.a === b && r.b === a)));
const ruleKind = want => (want === 'apart' ? 'apart' : 'near');
const everyOf = ([a, b]) => (a === b ? `Every ${typeById(a).name}` : `Every ${typeById(a).name} and every ${typeById(b).name}`);
function askWish(a, b, want = '') {
  const was = wishBetween(a, b);
  if (!was && wishes().length >= WISH_MOST) return toast(`A plan holds up to ${WISH_MOST} of these. Take one away first`);
  na.pair = [a, b]; na.want = want || (was ? was.want : ''); na.why = was ? was.why.slice() : [];
  drawAsk(was);
  if (want) $('#wishFar')?.focus();
}
function drawAsk(was = wishBetween(...na.pair)) {
  const ends = ruleEnds(na.pair), rule = ends && na.want && ruleFor(ends, ruleKind(na.want)), { want, why } = na, [a, b] = na.pair.map(wishName), held = document.activeElement?.dataset?.wish;
  const own = why.filter(x => !whyFor(want).includes(x)), chip = x => `<button class="btn" type="button" data-wish="why:${esc(x)}" aria-pressed="${why.includes(x)}">${esc(cap(x))}</button>`;
  wishWindow(`${a} and ${b}`, `<div class="wishpick">${Object.keys(WISH_ASK).map(k => `<button class="btn big" type="button" data-wish="want:${k}" aria-pressed="${want === k}"><b>${WISH_WANTS[k]}</b><span class="small muted">${WISH_ASK[k]}</span></button>`).join('')}</div>` +
    (want && !WISH_ASK[want] ? `<p class="small muted">Now: ${WISH_WANTS[want].toLowerCase()}.</p>` : '') +
    (want ? `<p class="wishwhy">Why? <span class="muted">You can leave this out</span></p><div class="row">${[...whyFor(want), ...own].map(chip).join('')}</div><label class="wishown small muted">Or in your own words <input type="text" id="wishOwn" maxlength="${WHY_LONG}"></label>${ends ? `<label class="wishown">${want === 'apart' ? 'At least' : 'No more than'} <input type="text" inputmode="decimal" id="wishFar" value="${rule ? fmtPlain(+rule.dist) : ''}" style="width:80px"> m <span class="small muted">You can leave this out. It counts for ${esc(everyOf(ends).replace('Every', 'every'))}.</span></label>` : ''}` : ''),
    (was ? `<button class="btn danger" type="button" data-wish="drop:${esc(was.id)}">${icon('trash')}Take away</button><div class="spacer"></div>` : '') + `<button class="btn" type="button" data-wish="close">Cancel</button><button class="btn primary" type="button" data-wish="save"${want ? '' : ' disabled'}>Done</button>`);
  if (held) [...na.el.querySelectorAll('[data-wish]')].find(x => x.dataset.wish === held)?.focus();
}
function saveWish() {
  const own = $('#wishOwn')?.value || '', why = cleanWhy([...na.why, own]), [a, b] = na.pair, was = wishBetween(a, b);
  if (!na.want) return;
  if (!wishEnd(a) || !wishEnd(b)) return closeModals();
  const ends = ruleEnds(na.pair), kind = ruleKind(na.want), typed = ($('#wishFar')?.value || '').trim(), dist = typed ? metresTyped(typed) : 0;
  if (typed && !(dist > 0 && dist <= 1000)) { toast('Type a distance in metres, such as 3'); return $('#wishFar').focus(); }
  const rule = ends && ruleFor(ends, kind), other = ends && ruleFor(ends, kind === 'apart' ? 'near' : 'apart');
  const far = !!ends && ((rule ? +rule.dist : 0) !== dist || !!(other && was && was.want !== na.want));
  closeModals();
  if (!far && was && was.want === na.want && JSON.stringify(was.why) === JSON.stringify(why)) return na.about !== null && listWishes(na.about);
  pushUndo();
  if (far) {
    state.rules = state.rules.filter(r => r !== (dist ? null : rule) && !(other && was && r === other));
    if (dist && rule) { rule.dist = dist; if (kind === 'apart') rule.keep = true; } else if (dist) state.rules.push({ id: uid(), a: ends[0], b: ends[1], kind, dist, ...(kind === 'apart' ? { keep: true } : {}) });
  }
  const w = { id: was ? was.id : uid(), a: was ? was.a : a, b: was ? was.b : b, want: na.want, why };
  state.wishes = was ? wishes().map(x => (x === was ? w : x)) : [...wishes(), w];
  refreshAll();
  if (na.about !== null) return listWishes(na.about);
  toast(`${wishName(w.a)} and ${wishName(w.b)}: ${wishWords(w)}.${w.want === 'must' && tooManyMust(wishes()) ? ' ' + WISH_MANY : ''}`, { label: 'See all', run: () => listWishes('') });
}
function dropWish(id) {
  const w = wishes().find(x => x.id === id);
  if (!w) return;
  const names = `${wishName(w.a)} and ${wishName(w.b)}`;
  pushUndo();
  state.wishes = wishes().filter(x => x !== w);
  if (!state.wishes.length) delete state.wishes;
  refreshAll();
  toast(`${names}: taken away. Undo brings it back`);
}
// "keep apart, sparks and fumes"
const wishWords = w => WISH_WANTS[w.want].toLowerCase() + (w.why.length ? ', ' + andList(w.why) : '');

// how a rule stands now: 'Met: closest is 3.2 m'
function ruleSaid(r) {
  const st = ui.lastEval?.rules?.[state.rules.filter(x => typeById(x.a) && typeById(x.b) && +x.dist >= 0).indexOf(r)], cs = state.grid.cellSize;
  return !st || st.na ? '' : `<span class="${st.ok ? 'good' : 'amber'}">${st.ok ? 'Met' : 'Not yet'}: ${r.kind === 'near' ? 'the furthest is' : 'the closest is'} ${fmtM(st.worst * cs)} m</span>`;
}
function dropRule(id) { pushUndo(); state.rules = state.rules.filter(r => r.id !== id); refreshAll(); toast('That distance is taken away. Undo brings it back'); }

/* ---------- the list: of one place, or (with '') of all of them ---------- */
function listWishes(ref) {
  const list = ref ? wishesAbout(new Set([ref])) : wishes();
  na.about = ref;
  const kind = ref && refKind(ref) === 'thing' ? wishEnd(ref)?.typeId : null, rules = state.rules.filter(r => typeById(r.a) && typeById(r.b) && (!ref || r.a === kind || r.b === kind));
  const two = ref ? '' : `<div class="row wishadd"><select data-wish="a" aria-label="One place"><option value="">One place…</option>${wishOptions()}</select><span>and</span><select data-wish="b" aria-label="The other place"><option value="">The other…</option>${wishOptions()}</select><button class="btn" type="button" data-wish="pair">${icon('plus')}Add</button></div>`;
  wishWindow(ref ? `${wishName(ref)}: near or apart` : 'Near or apart', (rules.length ? `<ul class="wishlist">${rules.map(r => `<li><div><b>${esc(everyOf([r.a, r.b]))}</b><span>${r.kind === 'near' ? 'No more than' : 'At least'} ${fmtPlain(+r.dist)} m apart</span>${ruleSaid(r)}</div><button class="iconbtn" type="button" data-wish="norule:${esc(r.id)}" title="Take away" aria-label="Take away">${icon('trash')}</button></li>`).join('')}</ul>` : '') + (list.length ? `<ul class="wishlist">${list.map(w => `<li><div><b>${esc(ref ? wishName(w.a === ref ? w.b : w.a) : `${wishName(w.a)} and ${wishName(w.b)}`)}</b><span>${esc(cap(wishWords(w)))}</span>${wishSaid(w)}</div><button class="btn sm" type="button" data-wish="edit:${esc(w.id)}">Change</button><button class="iconbtn" type="button" data-wish="drop:${esc(w.id)}" title="Take away" aria-label="Take away">${icon('trash')}</button></li>`).join('')}</ul>` : rules.length ? '' : '<p class="muted">Say which places should be near each other or kept apart, and why. Nothing is moved for you.</p>') +
    (list.length ? `<p class="small muted">${wishGuide()}</p>` : '') + (tooManyMust(list) ? `<p class="small muted">${WISH_MANY}</p>` : '') + two,
    (ref ? `<button class="btn" type="button" data-wish="more">${icon('plus')}Another for ${esc(wishName(ref))}</button><button class="btn" type="button" data-wish="all">See all</button><div class="spacer"></div>` : '') + '<button class="btn primary" type="button" data-wish="close">Done</button>');
}
function wishClick(e) {
  const k = e.target.closest('button[data-wish]')?.dataset.wish;
  if (!k) return;
  const v = k.slice(k.indexOf(':') + 1), is = s => k.startsWith(s + ':');
  if (k === 'close') return closeModals();
  if (k === 'save') return saveWish();
  if (k === 'more') return pickWish(na.about);
  if (k === 'all') return listWishes('');
  if (is('want')) {
    if ((na.want === 'apart') !== (v === 'apart')) na.why = na.why.filter(x => !whyFor(na.want).includes(x));   // sparks are no reason to be near
    const own = $('#wishOwn')?.value;
    na.want = v;
    drawAsk();
    if (own) $('#wishOwn').value = own;
  } else if (is('why')) {
    na.why = na.why.includes(v) ? na.why.filter(x => x !== v) : [...na.why, v].slice(-WHY_MOST);
    const own = $('#wishOwn').value;
    drawAsk(); $('#wishOwn').value = own;
  } else if (is('edit')) { const w = wishes().find(x => x.id === v); if (w) askWish(w.a, w.b); } else if (is('norule')) { dropRule(v); listWishes(na.about || ''); } else if (is('drop')) {
    dropWish(v);
    if (na.about !== null) listWishes(na.about); else closeModals();
  } else if (k === 'pair') {
    const [a, b] = ['a', 'b'].map(x => na.el.querySelector(`select[data-wish=${x}]`).value);
    if (!a || !b || a === b) toast('Choose two different places'); else askWish(a, b);
  }
}
/* ---------- is it so? ----------
   Near is measured as people walk, round walls and things and through doors, on the same fine squares as the jobs. Apart is measured straight,
   edge to edge, as sparks and noise do not walk; a wall between the two keeps them apart as well, however close they are.
   Nobody knows a distance in metres that is right everywhere, so far and close go by the size of the floor, and every list says so */
const WISH_PART = 1 / 3, wishSeen = new WeakMap();
const wishFar = () => { const r = roomBox(), g = state.grid; return (r ? Math.max(r.x1 - r.x0, r.y1 - r.y0) + 1 : Math.max(g.cols, g.rows)) * g.cellSize * WISH_PART; };
const wishGuide = () => `Far and close go by the size of this floor: a third of its longer side, ${fmtM(wishFar())} m here. That is a guide for comparing, not a rule.`;
// the outlines of an end, in squares. Empty when it is put aside
function endPolys(ref, items) {
  const o = wishEnd(ref), kind = refKind(ref);
  if (!o) return [];
  if (kind === 'area') return areaPolys(o);
  if (kind === 'zone') return o.box ? [areaOutline(o.box)] : boxesOf(baySquares(o.id)).map(b => boxPoly(b));
  const s = endShape({ id: o.id }, items);
  return s ? s.polys || s.boxes.map(polyOfBox) : [];
}
// Is there a wall all the way between? Asked of the shortest way and of the way from middle to middle. An open doorway and a fence are no wall
function wallsBetween(A, B, way, items, ends) {
  const cs = state.grid.cellSize, { cols } = state.grid, mid = L => { const q = polyRound(L.flat()); return { x: (q[0] + q[2]) / 2, y: (q[1] + q[3]) / 2 }; };
  const walls = wallLines().filter(l => !l.fence).map(lineOutline).concat(trafficNow().areas.filter(a => SOLID_KINDS.includes(a.kind) && !ends.includes(areaRef(a.id))).flatMap(areaPolys));
  const doors = items.filter(o => isDoor(o.t)).flatMap(o => { const on = lineOf(o.it, o); return on ? [lineStrip(on.l, on.s - on.half, on.s + on.half, on.l.t + 0.02, cs)] : endPolys(thingRef(o.it.id), items); });
  const stops = ({ x, y }) => (inBounds({ x: Math.floor(x), y: Math.floor(y) }) && floorUnder(Math.floor(y) * cols + Math.floor(x)) === 2 || (walls.length > 0 && fromPolys(walls, x, y) < 1e-6)) && !(doors.length && fromPolys(doors, x, y) < 1e-6);
  return [[way.a, way.b], [mid(A), mid(B)]].every(([p, q]) => {
    const n = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) * cs / 0.05);
    for (let i = 1; i < n; i++) if (stops({ x: p.x + (q.x - p.x) * i / n, y: p.y + (q.y - p.y) * i / n })) return true;
    return false;
  });
}
// where someone can stand at an end: places for a walker on the squares `ev` was worked out on
function standsAtEnd(ref, polys, ev) {
  const { cols, rows } = ev.ctx, { valid, k } = ev.wm, by = ev.fine || 1, i = refKind(ref) === 'thing' ? ev.P.ids.indexOf(refId(ref)) : -1, out = new Set();
  const cells = i >= 0 && ev.ctx.PL[i] ? ev.ctx.standCells(i, []) : fineIn({ polys }, by).filter(([x, y]) => x >= 0 && y >= 0 && x < cols && y < rows).map(([x, y]) => y * cols + x);
  const take = far => { for (const c of cells) { const x = c % cols, y = (c - x) / cols; for (let b = Math.max(0, y - k + 1 - far); b <= Math.min(rows - 1, y + far); b++) for (let a = Math.max(0, x - k + 1 - far); a <= Math.min(cols - 1, x + far); a++) if (valid[b * cols + a]) out.add(b * cols + a); } };
  take(0);
  if (!out.size && i < 0) take(Math.ceil(0.5 / state.grid.cellSize * by));   // an area with no floor of its own, such as a building: right beside it
  return out;
}
// The shortest walk between two sets of places, as a line in squares with its length in `long`. Null when there is no way
function wayOnFoot(ev, from, to) {
  const { cols, rows } = ev.ctx, wm = ev.wm, { valid, wO, wD, diag, k } = wm, N = cols * rows, far = new Int32Array(N).fill(2147483647), back = new Int32Array(N).fill(-1);
  let most = 1;
  for (let p = 0; p < N; p++) if (valid[p]) most = Math.max(most, wO[p], wD[p]);
  const turn = Array.from({ length: most + 1 }, () => []);   // what is so far away, by its distance
  let left = from.size, end = -1;
  for (const p of from) { far[p] = 0; turn[0].push(p); }
  for (let d = 0; left && end < 0; d++) {
    const now = turn[d % (most + 1)];
    for (let n = 0; n < now.length; n++) {
      const p = now[n];
      left--;
      if (far[p] !== d) continue;
      if (to.has(p)) { end = p; break; }
      const x = p % cols, y = (p - x) / cols, L = x > 0 && valid[p - 1], R = x < cols - 1 && valid[p + 1], U = y > 0 && valid[p - cols], D = y < rows - 1 && valid[p + cols];
      const go = (q, w) => { if (d + w < far[q]) { far[q] = d + w; back[q] = p; turn[(d + w) % (most + 1)].push(q); left++; } };
      if (L) go(p - 1, wO[p - 1]); if (R) go(p + 1, wO[p + 1]); if (U) go(p - cols, wO[p - cols]); if (D) go(p + cols, wO[p + cols]);
      if (diag) for (const [ok, q] of [[L && U, p - cols - 1], [R && U, p - cols + 1], [L && D, p + cols - 1], [R && D, p + cols + 1]]) if (ok && valid[q]) go(q, wD[q]);
    }
    now.length = 0;
  }
  if (end < 0) return null;
  const pts = [];
  for (let p = end; p >= 0; p = back[p]) pts.push([p % cols + k / 2, Math.floor(p / cols) + k / 2, wm.inD[p] ? 2 : wm.hasWalk && !wm.onW[p] ? 1 : 0]);
  return smoothWalk(ev, pts.reverse(), ev.fine || 1);
}
/* { met, words, line } for a wish as things stand in `ev` and `items`; met is null when there is nothing to say. Null before anything is worked out.
   Worked out once for each evaluation, and only when it is to be shown */
function wishState(w, ev = ui.lastEval, items = measureItems()) {
  if (!ev || !ev.wm || !wishEnd(w.a) || !wishEnd(w.b)) return null;
  if (!wishSeen.has(ev)) wishSeen.set(ev, new Map());
  const had = wishSeen.get(ev), key = [w.a, w.b, w.want].join();
  if (!had.has(key)) had.set(key, wishNow(w, ev, items));
  return had.get(key);
}
function wishNow(w, ev, items) {
  const A = endPolys(w.a, items), B = endPolys(w.b, items), cs = state.grid.cellSize, far = wishFar();
  if (!A.length || !B.length) return { met: null, words: `${wishName(A.length ? w.b : w.a)} is not on the floor now`, line: null };
  const way = shortestOutline(A, B), gap = Math.max(0, way.d) * cs, straight = [[way.a.x, way.a.y], [way.b.x, way.b.y]];
  if (w.want === 'any') return { met: null, words: `${fmtM(gap)} m apart`, line: straight };
  if (w.want === 'apart') {
    const wall = gap > 0.01 && wallsBetween(A, B, way, items, [w.a, w.b]), met = wall || gap >= far;
    return { met, line: straight, words: gap <= 0.01 ? 'Not yet: they are right together' : `${met ? 'Met' : 'Not yet'}: ${fmtM(gap)} m apart${wall ? ', with a wall between' : met ? '' : ', close for this floor'}` };
  }
  if (way.d <= 1e-6 && (refKind(w.a) !== 'thing' || refKind(w.b) !== 'thing')) return { met: true, words: 'Met: one is in the other, or right beside it', line: refKind(w.a) === 'thing' ? [straight[0], straight[0]] : [straight[1], straight[1]] };
  const walk = wayOnFoot(ev, standsAtEnd(w.a, A, ev), standsAtEnd(w.b, B, ev));
  if (!walk) return { met: false, words: 'Not yet: there is no way on foot between them', line: straight };
  const long = walk.long * cs, met = long <= far;
  return { met, words: `${met ? 'Met' : 'Not yet'}: ${long < 0.05 ? 'right beside each other' : `${fmtM(long)} m on foot`}${met ? '' : ', far for this floor'}`, line: walk.length > 1 ? walk : straight };
}
function wishSaid(w) {
  const s = wishState(w);
  return s ? `<span class="${s.met === null ? 'muted' : s.met ? 'good' : 'amber'}">${esc(s.words)}</span>` : '';
}

/* ---------- seeing it: for what is chosen, and for all of them with the View switch ---------- */
const WISH_INK = { met: '#2f7540', not: '#8a5206', none: '#62666f' };   // on the floor, which is light in either look
function wishesShown() {
  if (!wishes().length || pulling() || ui.traffic.drag?.moved || ui.placing || na.from) return [];
  if (ui.showNear) return wishes();
  if (ui.preview) return [];
  return wishesAbout(new Set(ui.mode === 'traffic' ? (ui.traffic.sel?.kind === 'area' ? [areaRef(ui.traffic.sel.id)] : []) : bay.id ? [zoneRef(bay.id)] : ui.mode === 'arrange' ? chosen().slice(0, 2).map(i => thingRef(i.id)) : []));
}
function drawWishes() {
  const list = wishesShown();
  ui.wishTags = [];
  if (!list.length) return;
  const px = ui.px, items = measureItems(), v = $('#canvasWrap').getBoundingClientRect(), r = cv.getBoundingClientRect(), W = Math.min(state.grid.cols * px, v.right - r.left), H = Math.min(state.grid.rows * px, v.bottom - r.top), X = Math.max(0, v.left - r.left), Y = Math.max(0, v.top - r.top);
  const all = list.map(w => ({ w, s: wishState(w, ui.lastEval, items) })).filter(o => o.s && o.s.line);
  g.save();
  g.lineCap = g.lineJoin = 'round';
  for (const { w, s } of all) {
    const P = s.line.map(p => [p[0] * px, p[1] * px]), ink = WISH_INK[s.met === null ? 'none' : s.met ? 'met' : 'not'], trace = () => { g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
    g.setLineDash([]); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 6; trace();
    // near is a line of steps, apart a plain one with a bar at each end
    g.strokeStyle = ink; g.lineWidth = 2.5; g.setLineDash(w.want === 'apart' ? [] : [1, 7]); if (w.want !== 'apart') g.lineWidth = 4; trace(); g.setLineDash([]);
    for (const [p, q] of [[P[0], P[1]], [P[P.length - 1], P[P.length - 2]]]) {
      const n = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, x = (q[1] - p[1]) / n * 7, y = -(q[0] - p[0]) / n * 7;
      g.beginPath();
      if (w.want === 'apart') { g.lineWidth = 2.5; g.moveTo(p[0] - x, p[1] - y); g.lineTo(p[0] + x, p[1] + y); g.stroke(); } else { g.fillStyle = ink; g.arc(p[0], p[1], 4.5, 0, 7); g.fill(); }
    }
  }
  // what the words should stay off: things, with the sizes written by the one chosen
  const over = state.instances.filter(i => i.placed).map(i => { const [a, b, c, d] = roundOfItem(i), up = selection.has(i.id) ? 42 : 0; return { x: a * px - up / 3, y: b * px - up, w: (c - a) * px + up, h: (d - b) * px + up * 1.7 }; });
  // the words, by the middle of each line or the nearest part of it in view, and off each other
  for (const { w, s } of all) {
    const ink = WISH_INK[s.met === null ? 'none' : s.met ? 'met' : 'not'], head = cap(wishWords(w)), P = s.line.map(p => [p[0] * px, p[1] * px]), on = [];
    P.forEach((p, i) => { if (i) for (let n = Math.max(1, Math.ceil(Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) / 12)), k = 0; k <= n; k++) on.push([P[i - 1][0] + (p[0] - P[i - 1][0]) * k / n, P[i - 1][1] + (p[1] - P[i - 1][1]) * k / n]); });
    const half = on.length / 2, seen = on.map((p, i) => [Math.abs(i - half), p]).filter(([, [x, y]]) => x >= X && y >= Y && x <= W && y <= H).sort((a, b) => a[0] - b[0]);
    if (!seen.length) continue;
    g.font = '600 12.5px system-ui, sans-serif';
    const first = g.measureText(head).width;
    g.font = '12.5px system-ui, sans-serif';
    const w2 = Math.max(first, g.measureText(s.words).width) + 18, h = 38, hits = (q, o, by) => q.x < o.x + o.w + by && o.x < q.x + w2 + by && q.y < o.y + o.h + by && o.y < q.y + h + by;
    // over as few things as can be, close to the middle, and never over the words of another
    let best = null;
    for (const [off, [mx, my]] of seen.filter((_, i) => i % 3 === 0).slice(0, 24)) for (const [x, y] of [[mx - w2 / 2, my + 10], [mx - w2 / 2, my - h - 10], [mx + 12, my - h / 2], [mx - w2 - 12, my - h / 2], [mx - w2 / 2, my + 54], [mx - w2 / 2, my - h - 54]]) {
      const q = { x: between(x, X + 3, Math.max(X + 3, W - w2 - 3)), y: between(y, Y + 3, Math.max(Y + 3, H - h - 3)) };
      const cost = off * 0.15 + Math.hypot(q.x - x, q.y - y) / 20 + 4 * over.filter(o => hits(q, o, 2)).length + 100 * ui.wishTags.filter(o => hits(q, o, 4)).length + (y > my + 50 || y < my - h - 50 ? 2 : 0);
      if (!best || cost < best.cost - 1e-9) best = { ...q, cost };
    }
    const { x, y } = best;
    ui.wishTags.push({ id: w.id, x, y, w: w2, h, words: [head, s.words] });
    g.fillStyle = '#fff'; g.strokeStyle = ink; g.lineWidth = 1.5; g.beginPath(); g.roundRect(x, y, w2, h, 9); g.fill(); g.stroke();
    g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#22252b'; g.font = '600 12.5px system-ui, sans-serif'; g.fillText(head, x + 9, y + 12);
    g.fillStyle = ink; g.font = '12.5px system-ui, sans-serif'; g.fillText(s.words, x + 9, y + 27);
  }
  g.restore();
}
/* ---------- on a printed sheet: a short list, whatever View shows ----------
   Called with the layout of the sheet in place. `part`: the bay a sheet is of, and `mine` the things in it: then only what touches the bay is
   listed, its other end in or out of it */
function wishLines(ev, map, part = null, mine = null) {
  const items = itemsFor(map, false), here = part && `${part.kind}:${part.id}`, on = ref => ref === here || (refKind(ref) === 'thing' && mine.has(refId(ref)));
  const list = part ? wishes().filter(w => on(w.a) || on(w.b)) : wishes(), rank = Object.keys(WISH_WANTS), order = w => (w.want === 'apart' ? 0.5 : rank.indexOf(w.want));
  const lines = [...list].sort((a, b) => order(a) - order(b)).map(w => { const s = wishState(w, ev, items); return `${wishName(w.a)} and ${wishName(w.b)}: ${wishWords(w)}.${s ? ` ${s.words}.` : ''}`; });
  if (lines.length) lines.push(wishGuide());
  // what is inside the buildings is said on their own sheets
  const inside = part || site.at ? [] : (state.places || []).map(p => [areaOnSite(p.area), p.storeys.reduce((n, f) => n + (f.s.wishes || []).length, 0)]).filter(([a, n]) => a && n);
  for (const [a, n] of inside) lines.push(`${n} more inside ${placeName(a)}, on its own sheet.`);
  return lines;
}
function wireWishes() {
  const el = na.el = document.createElement('div');
  el.className = 'mback hidden'; el.id = 'nearModal';
  el.innerHTML = `<div class="modal" style="width:560px"><div class="mh"><span></span><button class="iconbtn" data-close aria-label="Close" title="Close">${icon('x')}</button></div><div class="mb"></div><div class="mf"></div></div>`;
  document.body.appendChild(el);
  el.addEventListener('click', wishClick);
  el.addEventListener('keydown', e => { if (e.key === 'Enter' && ['wishOwn', 'wishFar'].includes(e.target.id)) { e.preventDefault(); saveWish(); } });
  $('#optNear').onchange = e => { ui.showNear = e.target.checked; render(); if (ui.showNear && !wishes().length) toast('Nothing has been said yet about what should be near or apart', { label: 'Say one', run: () => listWishes('') }); };
  $('#nearList').onclick = () => { closeMenus(); listWishes(''); };
  // the click on the other place: nothing else on the floor sees it
  const mine = e => wishPicking() && e.target === cv && !ns.hand && !e.button;
  for (const ev of ['pointerdown', 'pointerup', 'dblclick']) window.addEventListener(ev, e => { if (mine(e)) { e.stopImmediatePropagation(); if (ev === 'pointerdown') e.preventDefault(); } }, true);
  window.addEventListener('click', e => { if (mine(e)) { e.stopImmediatePropagation(); otherWish(refAt(cellAtF(e))); } }, true);
  window.addEventListener('pointermove', e => { if (mine(e) && !e.buttons) { const c = refAt(cellAtF(e)); cv.style.cursor = c && c !== na.from ? 'pointer' : 'crosshair'; } });
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && wishPicking() && !modalOpen()) { e.preventDefault(); e.stopImmediatePropagation(); stopWish(); } }, true);
}
wireWishes();
