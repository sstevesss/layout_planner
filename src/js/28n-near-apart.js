/* ===================== NEAR AND APART, WITH A REASON =====================
   A wish is between two places: a thing (a door is one), a bay or named area, or an area on the traffic plan. It says how much it
   matters, in plain words, and why: "Welding and fuel: keep apart, sparks".
   state.wishes is a list of { id, a, b, want, why }. An end is 'thing:<id>', 'zone:<id>' or 'area:<id>'; `want` is a key of WISH_WANTS;
   `why` is a list of a few words each. Both ends are on the one floor. Nothing here changes what the optimiser looks for. */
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
function askWish(a, b) {
  const was = wishBetween(a, b);
  if (!was && wishes().length >= WISH_MOST) return toast(`A plan holds up to ${WISH_MOST} of these. Take one away first`);
  na.pair = [a, b]; na.want = was ? was.want : ''; na.why = was ? was.why.slice() : [];
  drawAsk(was);
}
function drawAsk(was = wishBetween(...na.pair)) {
  const { want, why } = na, [a, b] = na.pair.map(wishName), held = document.activeElement?.dataset?.wish;
  const own = why.filter(x => !whyFor(want).includes(x)), chip = x => `<button class="btn" type="button" data-wish="why:${esc(x)}" aria-pressed="${why.includes(x)}">${esc(cap(x))}</button>`;
  wishWindow(`${a} and ${b}`, `<div class="wishpick">${Object.keys(WISH_ASK).map(k => `<button class="btn big" type="button" data-wish="want:${k}" aria-pressed="${want === k}"><b>${WISH_WANTS[k]}</b><span class="small muted">${WISH_ASK[k]}</span></button>`).join('')}</div>` +
    (want && !WISH_ASK[want] ? `<p class="small muted">Now: ${WISH_WANTS[want].toLowerCase()}.</p>` : '') +
    (want ? `<p class="wishwhy">Why? <span class="muted">You can leave this out</span></p><div class="row">${[...whyFor(want), ...own].map(chip).join('')}</div><label class="wishown small muted">Or in your own words <input type="text" id="wishOwn" maxlength="${WHY_LONG}"></label>` : ''),
    (was ? `<button class="btn danger" type="button" data-wish="drop:${esc(was.id)}">${icon('trash')}Take away</button><div class="spacer"></div>` : '') + `<button class="btn" type="button" data-wish="close">Cancel</button><button class="btn primary" type="button" data-wish="save"${want ? '' : ' disabled'}>Done</button>`);
  if (held) [...na.el.querySelectorAll('[data-wish]')].find(x => x.dataset.wish === held)?.focus();
}
function saveWish() {
  const own = $('#wishOwn')?.value || '', why = cleanWhy([...na.why, own]), [a, b] = na.pair, was = wishBetween(a, b);
  if (!na.want) return;
  if (!wishEnd(a) || !wishEnd(b)) return closeModals();
  closeModals();
  if (was && was.want === na.want && JSON.stringify(was.why) === JSON.stringify(why)) return na.about !== null && listWishes(na.about);
  pushUndo();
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

/* ---------- the list: of one place, or (with '') of all of them ---------- */
function listWishes(ref) {
  const list = ref ? wishesAbout(new Set([ref])) : wishes();
  na.about = ref;
  const two = ref ? '' : `<div class="row wishadd"><select data-wish="a" aria-label="One place"><option value="">One place…</option>${wishOptions()}</select><span>and</span><select data-wish="b" aria-label="The other place"><option value="">The other…</option>${wishOptions()}</select><button class="btn" type="button" data-wish="pair">${icon('plus')}Add</button></div>`;
  wishWindow(ref ? `${wishName(ref)}: near or apart` : 'Near and apart', (list.length ? `<ul class="wishlist">${list.map(w => `<li><div><b>${esc(ref ? wishName(w.a === ref ? w.b : w.a) : `${wishName(w.a)} and ${wishName(w.b)}`)}</b><span>${esc(cap(wishWords(w)))}</span></div><button class="btn sm" type="button" data-wish="edit:${esc(w.id)}">Change</button><button class="iconbtn" type="button" data-wish="drop:${esc(w.id)}" title="Take away" aria-label="Take away">${icon('trash')}</button></li>`).join('')}</ul>` : '<p class="muted">Say which places should be near each other or kept apart, and why. Nothing is moved for you.</p>') +
    (tooManyMust(list) ? `<p class="small muted">${WISH_MANY}</p>` : '') + two,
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
  } else if (is('edit')) { const w = wishes().find(x => x.id === v); if (w) askWish(w.a, w.b); } else if (is('drop')) {
    dropWish(v);
    if (na.about !== null) listWishes(na.about); else closeModals();
  } else if (k === 'pair') {
    const [a, b] = ['a', 'b'].map(x => na.el.querySelector(`select[data-wish=${x}]`).value);
    if (!a || !b || a === b) toast('Choose two different places'); else askWish(a, b);
  }
}
function wireWishes() {
  const el = na.el = document.createElement('div');
  el.className = 'mback hidden'; el.id = 'nearModal';
  el.innerHTML = `<div class="modal" style="width:560px"><div class="mh"><span></span><button class="iconbtn" data-close aria-label="Close" title="Close">${icon('x')}</button></div><div class="mb"></div><div class="mf"></div></div>`;
  document.body.appendChild(el);
  el.addEventListener('click', wishClick);
  el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'wishOwn') { e.preventDefault(); saveWish(); } });
  $('#nearList').onclick = () => { closeMenus(); listWishes(''); };
  // the click on the other place: nothing else on the floor sees it
  const mine = e => wishPicking() && e.target === cv && !ns.hand && !e.button;
  for (const ev of ['pointerdown', 'pointerup', 'dblclick']) window.addEventListener(ev, e => { if (mine(e)) { e.stopImmediatePropagation(); if (ev === 'pointerdown') e.preventDefault(); } }, true);
  window.addEventListener('click', e => { if (mine(e)) { e.stopImmediatePropagation(); otherWish(refAt(cellAtF(e))); } }, true);
  window.addEventListener('pointermove', e => { if (mine(e) && !e.buttons) { const c = refAt(cellAtF(e)); cv.style.cursor = c && c !== na.from ? 'pointer' : 'crosshair'; } });
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && wishPicking() && !modalOpen()) { e.preventDefault(); e.stopImmediatePropagation(); stopWish(); } }, true);
}
wireWishes();
