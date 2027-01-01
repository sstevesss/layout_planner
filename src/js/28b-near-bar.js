/* ===================== THE CARD BESIDE WHAT IS CHOSEN =====================
   Its name, its size (press it to type another) and four words: what is done most to it, More, and Remove always last. It is the one
   thing allowed over the floor, so it keeps off what is chosen, its handles and, where there is room, whatever stands round it. It goes
   with the thing as the view moves and is away while anything is dragged. More opens everything else in the panel (28p-more.js).
   A bay has a card of its own, which looks the same (28c-bay-tool.js). */
const nb = { el: null, key: '', spot: '', hold: null, due: 0, typing: '' };
const NB_GAP = 18, NB_EDGE = 6;

// an act is [data name, action, icon, words, tooltip, why not]. Each keeps its place from one thing to the next: what can't be used is grey and says why
const moreAct = ['m', 'more', 'more', 'More', 'Everything else you can do with this'];
const removeAct = (d, tip = 'Remove it. Undo brings it back') => [d, 'delete', 'trash', 'Remove', tip];
// what is done by one: the same for the card and for the panel
function runAct(d, a) {
  if (d === 'w') { if (wallPicked()) WALL_ACTS[a](); } else if (d === 'k') { if (pathPicked()) PATH_ACTS[a](); } else if (d === 'g') { if (guidePicked()) GUIDE_ACTS[a](); }
  else if (d === 'a') SEL_ACTIONS[a](); else if (d === 'b') { if (buildingPicked()) BUILDING_ACTS[a](); } else if (d === 'ed') { if (buildingPicked()) EDIT_ACTS[a](); }
  else if (d === 't') { if (selThing()) TRAFFIC_ACTS[a](); } else if (d === 'y') { if (bay.id) BAY_ACTS[a](); } else if (a === 'more') openMore();
}
// size: { say, label, boxes: [[label, metres]], set(numbers) }. With no set it is only said
function pickedCard() {
  if (!state || ui.preview || ui.placing || ui.picking || ui.bgTool || na.from) return null;
  if (ui.mode === 'traffic') return ui.traffic.draft ? null : trafficCard();
  if (ui.mode !== 'arrange' || wt.on || wt.drag || bay.on || moving()) return null;
  const its = chosen();
  return its.length ? thingCard(its) : buildingPicked() ? (es.piece ? null : areaCard(buildingPicked(), false)) : pathPicked() ? (pathTool.drag ? null : pathCard(pathPicked())) : guidePicked() ? guideCard(guidePicked()) : wallPicked() ? wallCard(wallPicked()) : null;
}
function thingCard(its) {
  const one = its.length === 1 && its[0], ids = new Set(its.map(i => i.id)), bays = baysBoxed().length, acts = selActs(its, true), of = k => { const [a, i, words, tip, , no] = acts.find(x => x[0] === k); return ['a', a, i, words, tip, no]; };
  return { name: one ? nameOf(one).replace(SIZE_END, '') : `${its.length} things${bays ? ` and ${bays} ${bays > 1 ? 'bays' : 'bay'}` : ''}`, flag: checkLayout().filter(x => !onlyNote(x) && x.ids.some(id => ids.has(id))).length,
    size: one && canResize(one) ? thingSize(one) : null, acts: [of('rotate'), of('duplicate'), moreAct, removeAct('a')] };
}
function thingSize(it) {
  const t = typeOf(it), q = turned(it), { w, d } = ownSize(it), inWall = t.placement === 'wall';
  return { say: inWall ? `${fmtSize(w)} m wide` : floorSize(t, it, getRots(t)[it.r]) + (tiltOf(it) ? ' · ' + tiltWords(angleOf(it)) : ''), boxes: inWall ? [['Width', w]] : q ? [['Across', d], ['Down', w]] : [['Across', w], ['Down', d]],
    set: ([a, b]) => sizeThing(it, inWall ? { w: a, d } : q ? { w: b, d: a } : { w: a, d: b }) };
}
const metresBox = (label, m, set, say = `${fmtM(m)} m`) => ({ say, boxes: [[label, m]], set: ([v]) => set(v) });
function wallCard(l) {
  const at = cornerPicked() && joinedAt(cornerPicked()), copy = ['w', 'copy', 'copy', 'Copy', 'Another the same, beside it'], alone = at && !meetingAt(l[cornerPicked().k], l).length;
  return { name: l.fence ? 'Fence' : wallIsBlock(l) ? 'Block' : 'Wall', size: metresBox('Length', wallLong(l), m => wallToLength(l, m), `${fmtM(wallLong(l))} m long`),
    acts: [...(wallIsBlock(l) ? [copy] : at ? [['w', 'detach', 'detach', 'Detach', DETACH_TIP], ['w', 'uncorner', 'minus', 'Remove corner', 'Make one straight wall of the two that meet here', alone && 'No other wall ends here, so there is no corner to remove']]
      : [l.fence ? ['w', 'door', 'gate', 'Add gate', 'Then click where in the fence it goes'] : ['w', 'door', 'door', 'Add door', 'Then click where in the wall it goes'], ['w', 'corner', 'plus', 'Add corner', 'Put a corner in the middle']]), moreAct, removeAct('w')] };
}
function pathCard(p) {
  const i = pathPointAt(p), { on, one, make } = pathBends(p);
  return { name: 'Walkway', size: metresBox('Width', p.w, m => pathToWidth(p, m), `${fmtM(p.w)} m wide`), acts: [
    joinedHere(p, i).length ? ['k', 'detach', 'detach', 'Detach', 'Take this end off the walkway it is joined to. Or hold Ctrl and drag it'] : ['k', 'sharp', make ? 'waysharp' : 'waybend', `${make ? 'Sharp' : 'Round'} corner${one ? '' : 's'}`, make ? 'Turn sharply here, with no bend' : 'Bend gently, as far as there is room', !on.length && 'A straight walkway has no corners'],
    i !== null && p.pts.length > 2 ? ['k', 'unpoint', 'minus', 'Remove corner', 'Take this corner away. Or right-click it'] : ['k', 'corner', 'plus', 'Add corner', 'Put a corner in the longest stretch'], moreAct, removeAct('k')] };
}
const guideCard = l => ({ name: 'Guide line', size: metresBox('Length', lineLong(l), m => changeGuide(l, pointAlong(l, Math.max(LINE_LEAST, m))), `${fmtM(lineLong(l))} m long`),
  acts: [['g', 'angle', 'angle', `${guideTurn(l)}°`, `Type its angle, counted from ${l.from ? 'what it starts on' : 'straight across the page'}`], ['g', 'next', 'plus', 'Next line', 'Draw another from its far end'], ['g', 'clear', 'erase', 'Clear all', 'Remove every guide line. Undo brings them back', guides().length < 2 && 'This is the only one'], removeAct('g')] });
// a building, or any area of the traffic plan. In Layout its acts are BUILDING_ACTS and EDIT_ACTS, in Traffic TRAFFIC_ACTS
function areaCard(a, traffic) {
  const cs = state.grid.cellSize, size = `${fmtM(a.w * cs)} × ${fmtM(a.h * cs)} m`, free = traffic ? areaLoose(a) : editing(), inside = goesIn(a) && !site.at;
  return { name: traffic ? thingName('area', a) : placeName(a), size: { say: size + (a.turn ? ' · ' + tiltWords(a.turn) : ''), ...(free && a.kind !== 'building' && !a.cut ? { boxes: [['Across', a.w * cs], ['Down', a.h * cs]], set: v => areaToSize(a, ...v) } : {}) },
    acts: [[traffic ? 't' : 'b', traffic ? 'goIn' : 'open', 'open', inside ? 'Go inside' : 'Look closer', inside ? 'See and plan the inside. Or double-click it' : 'Fill the screen with this area', !canOpen(a) && 'There is nothing to plan in here'],
      !free ? [traffic ? 't' : 'b', traffic ? 'editThis' : 'move', 'move', 'Move', 'Move or turn it: unlocks buildings and areas, with this one chosen'] : [traffic ? 't' : 'ed', traffic ? 'turnArea' : 'turn', 'rotate', 'Turn', 'Turn it 15 degrees. Or drag its round handle. R turns it a quarter', traffic && !areaTurns(a) && 'A building is turned with Move'],
      moreAct, removeAct(traffic ? 't' : 'ed')] };
}
function trafficCard() {
  const o = selThing();
  if (!o) return null;
  const { kind, pt } = ui.traffic.sel, name = thingName(kind, o), copy = ['t', 'copy', 'copy', 'Copy', 'Another the same, beside it'];
  if (kind === 'area') return areaCard(o, true);
  const point = pt !== undefined && o.pts?.length > 2 ? ['t', 'removePoint', 'minus', 'Remove point', 'Take this point away. Or right-click it'] : ['t', 'addPoint', 'plus', 'Add point', 'Put a point in the longest stretch, to pull it round a corner'];
  if (kind === 'route') return { name, size: metresBox('Width', o.width, m => changeThing(r => (r.width = between(m, 0.5, 20))), `${fmtM(o.width)} m wide`), acts: [point, ['t', 'room', 'route', 'Room it takes', 'Show the ground this truck covers, and what is in its way', !truckOf(o) && 'Only for trucks: choose which truck under More', ui.truckRoom.on], moreAct, removeAct('t')] };
  if (kind === 'barrier') return { name, acts: [point, copy, moreAct, removeAct('t')] };
  return { name, size: kind === 'crossing' ? metresBox('Width', o.width, m => changeThing(c => (c.width = between(m, 0.5, 30))), `${fmtM(o.width)} m wide`) : null,
    acts: [['t', 'turnSign', 'rotate', 'Turn', 'Turn the arrow', o.type !== 'oneway' && (kind === 'crossing' ? 'A crossing turns with its route' : 'Only a one-way arrow can be turned')], copy, moreAct, removeAct('t')] };
}
const nearKey = () => ui.mode + ':' + (ui.mode === 'traffic' ? ui.traffic.sel?.id : chosen().map(i => i.id).join() || ui.wall || ui.guide || ui.building);

/* ---------- where it goes. Everything here is in points on the drawing ---------- */
const boxRound = (x0, y0, x1, y1, by = 0) => ({ x0: x0 - by, y0: y0 - by, x1: x1 + by, y1: y1 + by });
// does box q touch s: another box, or a line { a, b, r } that reaches r to each side
function nearHits(q, s) {
  if (!s.a) return q.x0 < s.x1 && q.x1 > s.x0 && q.y0 < s.y1 && q.y1 > s.y0;
  let from = 0, to = 1;
  for (const [p, d, lo, hi] of [[s.a[0], s.b[0] - s.a[0], q.x0 - s.r, q.x1 + s.r], [s.a[1], s.b[1] - s.a[1], q.y0 - s.r, q.y1 + s.r]]) {
    if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return false; continue; }
    const m = (lo - p) / d, n = (hi - p) / d;
    from = Math.max(from, Math.min(m, n)); to = Math.min(to, Math.max(m, n));
  }
  return from <= to;
}
// how far box q is from the nearest of these
const nearFar = (q, own) => Math.min(...own.map(s => {
  const b = s.a ? boxRound(Math.min(s.a[0], s.b[0]), Math.min(s.a[1], s.b[1]), Math.max(s.a[0], s.b[0]), Math.max(s.a[1], s.b[1]), s.r) : s;
  return Math.hypot(Math.max(0, b.x0 - q.x1, q.x0 - b.x1), Math.max(0, b.y0 - q.y1, q.y0 - b.y1));
}));
// `own` must stay clear, `round` should, each with how much it matters; `by` are the boxes to stand beside, best first
function nearShapes() {
  const px = ui.px, own = [], by = [], round = [], picked = ui.mode === 'traffic' ? [] : chosen();
  const boxOf = (it, r = it.r) => { if (tiltOf(it)) { const [a, b, c, d] = roundOfItem(it); return boxRound(a * px, b * px, c * px, d * px); } const ro = getRots(typeOf(it))[r]; return boxRound(it.x * px, it.y * px, (it.x + ro.w) * px, (it.y + ro.h) * px); };
  for (const it of state.instances) if (it.placed && !picked.includes(it)) round.push([boxOf(it), 5]);
  if (picked.length) {
    const all = picked.map(it => boxOf(it));
    own.push(...all.map(b => boxRound(b.x0, b.y0, b.x1, b.y1, 5)));
    const one = handleItem(), many = turnTogether(), grip = many && turnHandle(...many);
    if (grip) own.push(boxRound(grip.x, grip.y, grip.x, grip.y, 10));
    if (one) own.push(...handlesOf(one).map(h => boxRound(h.x, h.y, h.x, h.y, 8)));
    if (all.length > 1) by.push({ x0: Math.min(...all.map(b => b.x0)), y0: Math.min(...all.map(b => b.y0)), x1: Math.max(...all.map(b => b.x1)), y1: Math.max(...all.map(b => b.y1)) });
    by.push(...all.slice(0, 30));
    // the sizes written above and below the one picked last
    const last = picked.find(i => i.id === ui.selected), b = last && boxOf(last), ro = last && getRots(typeOf(last))[last.r];
    if (b) round.push([boxRound(b.x0, b.y0 - 36, b.x0 + 90, b.y0), 2]);
    if (b && (typeOf(last).access.length || (ro.room || []).length)) round.push([boxRound(b.x0, b.y1, b.x0 + 170, b.y1 + 36), 2]);
    // clear of how it will stand once turned, so that Turn can be pressed again without moving the mouse
    if (all.length === 1) round.push([boxOf(picked[0], (picked[0].r + 1) % getRots(typeOf(picked[0])).length), 0.8]);
  } else if (ui.mode !== 'traffic' && buildingPicked()) { const a = buildingPicked(), q = areaRound(a), b = boxRound(q.x * px, q.y * px, (q.x + q.w) * px, (q.y + q.h) * px, 6), k = editing() && bayKnob(a); own.push(b); by.push(b); if (k) own.push(boxRound(k[0] * px, k[1] * px, k[0] * px, k[1] * px, 12));
  } else if (ui.mode !== 'traffic' && guidePicked()) { const l = guidePicked(), k = px / state.grid.cellSize, [a, b] = [l.a, l.b].map(p => p.map(v => v * k)), mid = a.map((v, i) => (v + b[i]) / 2); own.push({ a, b, r: 12 }); by.push(boxRound(...mid, ...mid, 20), boxRound(...b, ...b, 12), boxRound(...a, ...a, 12));
  } else if (ui.mode !== 'traffic') { const w = nearWallShapes(px); own.push(...w.own); by.push(...w.by);
  } else {
    const t = trafficNow(), sel = ui.traffic.sel, spots = signSpots(t.signs, px), size = signSize(px) / 2 + 6;
    const add = (kind, o, shapes, beside, much) => { if (o.id === sel.id && kind === sel.kind) { own.push(...shapes); by.push(...beside); } else if (much) round.push(...shapes.map(s => [s, much])); };
    t.signs.forEach((s, n) => { const b = boxRound(spots[n][0] * px, spots[n][1] * px, spots[n][0] * px, spots[n][1] * px, size); add('sign', s, [b], [b], 5); });
    for (const c of t.crossings) {
      const f = crossingFrame(c), w = Math.abs(f.ux) * f.hl + Math.abs(f.uy) * f.hw, h = Math.abs(f.uy) * f.hl + Math.abs(f.ux) * f.hw, b = boxRound((f.x - w) * px, (f.y - h) * px, (f.x + w) * px, (f.y + h) * px, 6);
      add('crossing', c, [b], [b], 3);
    }
    for (const a of t.areas) { const q = areaRound(a), b = boxRound(q.x * px, q.y * px, (q.x + q.w) * px, (q.y + q.h) * px, 9); add('area', a, [b], [b], 0);
      const k = a.id === sel.id && areaTurns(a) && bayKnob(a);
      if (k) own.push(boxRound(k[0] * px, k[1] * px, k[0] * px, k[1] * px, 12));
      const half = thingName('area', a).length * 3.5 + 6, mid = (b.x0 + b.x1) / 2;   // only its name matters: the rest is floor
      if (sel.kind !== 'area' || a.id !== sel.id) round.push([boxRound(mid - half, b.y0, mid + half, b.y0 + 34), 2]);
    }
    for (const [kind, list] of [['route', t.routes], ['barrier', t.barriers]]) for (const o of list) {
      const r = Math.max(kind === 'route' ? halfWidth(o) * px : 0, 10), at = p => boxRound(p[0] * px, p[1] * px, p[0] * px, p[1] * px, r), segs = segsOf(o.pts);
      add(kind, o, segs.map(({ a, b }) => ({ a: a.map(v => v * px), b: b.map(v => v * px), r })), [...segs.map(({ a, b }) => at([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])), ...o.pts.map(at)], 1);
      if (o.id !== sel.id) round.push(...segs.map(({ a, b }) => [{ a: a.map(v => v * px), b: b.map(v => v * px), r: 8 }, 1.5]));   // the middle, with its name and arrows, most of all
    }
  }
  for (const o of ui.wishTags || []) round.push([boxRound(o.x, o.y, o.x + o.w, o.y + o.h), 3]);   // the words on the near and apart lines
  // what a message has just pointed to
  if (ui.pointed) round.push(...ui.pointed.slice(0, 80).map(([x, y]) => [boxRound(x * px, y * px, (x + 1) * px, (y + 1) * px), 5]));
  return { own, by, round };
}
// the best place for a card w by h with all of it in `view`. With no room clear of what is chosen it lies over as little of it as can be
function nearSpot(w, h, view) {
  const { own, by, round } = nearShapes(), inside = (x, y) => x >= view.x0 - 0.5 && y >= view.y0 - 0.5 && x + w <= view.x1 + 0.5 && y + h <= view.y1 + 0.5;
  const open = (x, y) => { const q = boxRound(x, y, x + w, y + h, 3); return inside(x, y) && !own.some(s => nearHits(q, s)) ? q : null; };
  if (nb.hold) { const x = nb.hold.x - view.left, y = nb.hold.y - view.top; if (inside(x, y)) return { x, y, spot: nb.spot }; }
  let best = null;
  const inX = x => between(x, view.x0, view.x1 - w), inY = y => between(y, view.y0, view.y1 - h), G = NB_GAP;
  by.forEach((b, n) => {
    if (!nearHits(view, b)) return;
    const midX = inX((b.x0 + b.x1 - w) / 2), midY = inY((b.y0 + b.y1 - h) / 2);
    [[midX, b.y1 + G], [midX, b.y0 - G - h], [b.x1 + G, midY], [b.x0 - G - w, midY], [inX(b.x0), b.y1 + G], [inX(b.x1 - w), b.y1 + G], [inX(b.x1 + G), inY(b.y1 + G)], [inX(b.x0 - G - w), inY(b.y1 + G)],
      [midX, b.y1 + G + 40], [midX, b.y0 - G - 40 - h],
      ...[-1, 1].flatMap(s => [b.x0 - G - w, b.x1 + G].map(x => [x, inY(midY + s * (h / 2 + 12))]))].forEach(([x, y], k) => {
      const q = open(x, y);
      if (!q) return;
      const spot = n + '/' + k;   // it stays on the side it is on unless another is a good deal better
      const cost = round.reduce((s, [shape, much]) => s + (nearHits(q, shape) ? much : 0), 0) + k * 0.1 + Math.min(n, 20) * 0.02 + nearFar(q, own) / 100 - (spot === nb.spot ? 0.6 : 0);
      if (!best || cost < best.cost) best = { x, y, spot, cost };
    });
  });
  if (best || !by.some(b => nearHits(view, b))) return best;
  const lap = (q, s) => { const b = s.a ? boxRound(Math.min(s.a[0], s.b[0]), Math.min(s.a[1], s.b[1]), Math.max(s.a[0], s.b[0]), Math.max(s.a[1], s.b[1]), s.r) : s; return Math.max(0, Math.min(q.x1, b.x1) - Math.max(q.x0, b.x0)) * Math.max(0, Math.min(q.y1, b.y1) - Math.max(q.y0, b.y0)); };
  for (const [k, y] of [view.y1 - h, view.y0, (view.y0 + view.y1 - h) / 2].entries()) for (const [n, x] of [(view.x0 + view.x1 - w) / 2, view.x1 - w, view.x0].entries()) {
    const q = boxRound(x, y, x + w, y + h), cost = own.reduce((s, o) => s + lap(q, o), 0) + k * 40 + n * 20;
    if (!best || cost < best.cost) best = { x, y, spot: `in/${k}${n}`, cost };
  }
  return best;
}

/* ---------- showing it ---------- */
// asked for by every redraw and every scroll; done once before the screen is painted
function nearBar() { if (nb.el && !nb.due) nb.due = requestAnimationFrame(() => { nb.due = 0; placeNear(); placeBayCard(); }); }
function hideNear(handled) {
  const held = nb.el.contains(document.activeElement);
  nb.el.classList.add('hidden');
  if (held && !handled) $('#strip [data-tool3=choose]').focus({ preventScroll: true });
}
const actHtml = ([d, a, i, words, tip, no, on], c = 'b') => `<button class="${c}${on ? ' on' : ''}" type="button"${on === undefined ? '' : ` aria-pressed="${!!on}"`} data-${d}="${a}" title="${no || tip}"${no ? ' aria-disabled="true"' : ''}>${icon(i)}<span>${words}</span></button>`;
const typedM = v => String(Math.round(v * 1000) / 1000);
function sizeHtml(size) {
  if (!size) return '';
  if (!size.boxes) return `<span class="csaid">${size.say}</span>`;
  if (nb.typing !== nb.key) return `<button class="csize" type="button" title="Type another" aria-label="Size: ${size.say}">${size.say}</button>`;
  return `<form class="ctype">${size.boxes.map(([label, m], k) => `<input type="text" inputmode="decimal" maxlength="9" data-k="${k}" data-was="${typedM(m)}" value="${typedM(m)}" aria-label="${label} in metres">`).join(' × ')} m <button class="btn sm primary" type="submit">Set</button></form>`;
}
function placeNear() {
  const el = nb.el, card = pickedCard();
  if (!card) {
    nb.key = nb.spot = nb.typing = ''; nb.hold = null;
    if (!el.classList.contains('hidden')) hideNear(false);
    return;
  }
  const key = nearKey(), held = ui.drag || ui.traffic.drag;
  // away while something is dragged, and while the button is still down on something just chosen
  if (ui.resize || ui.turning || ui.band?.on || held && (held.moved || key !== nb.key)) return hideNear(true);
  if (key !== nb.key) { if (nb.typing !== key) nb.typing = ''; nb.key = key; nb.spot = ''; nb.hold = null; }
  const html = `<div class="ctop"><span class="cname" title="${esc(card.name)}">${esc(card.name)}</span>${card.flag ? `<button class="cflag" type="button" title="See what needs attention" aria-label="${card.flag} to look at">${icon('warn')}${card.flag}</button>` : ''}${sizeHtml(card.size)}</div><div class="crow">${card.acts.map(a => actHtml(a)).join('')}</div>`;
  if (nb.html !== html) {
    const on = document.activeElement, was = el.contains(on) && on.textContent;
    el.innerHTML = nb.html = html;
    if (was) ([...el.querySelectorAll('button')].find(b => b.textContent === was) || el.querySelector('.crow button')).focus({ preventScroll: true });
  }
  el.classList.remove('hidden');
  const w = $('#canvasWrap'), v = w.getBoundingClientRect(), r = cv.getBoundingClientRect(), x0 = v.left + w.clientLeft - r.left, y0 = v.top + w.clientTop - r.top;
  const at = nearSpot(el.offsetWidth, el.offsetHeight, { left: r.left, top: r.top, x0: x0 + NB_EDGE, y0: y0 + NB_EDGE, x1: x0 + w.clientWidth - NB_EDGE, y1: y0 + w.clientHeight - NB_EDGE });
  if (!at) return hideNear(false);   // what is chosen is out of sight
  nb.spot = at.spot;
  el.style.left = Math.round(r.left + at.x) + 'px'; el.style.top = Math.round(r.top + at.y) + 'px';
}
/* ---------- typing a size in the card ---------- */
function typeSize() {
  if (!pickedCard()?.size?.boxes) return;
  nb.typing = nearKey(); placeNear();
  const first = nb.el.querySelector('.ctype input');
  if (first) { first.focus({ preventScroll: true }); first.select(); }
}
// what was typed is done. Nothing changed: the box is only put away
function keepTyped() {
  const form = nb.typing && nb.el.querySelector('.ctype'), size = form && pickedCard()?.size;
  nb.typing = '';
  if (!size?.boxes) return;
  const boxes = [...form.querySelectorAll('input')], m = boxes.map((i, k) => (i.value === i.dataset.was ? size.boxes[k][1] : metresTyped(i.value)));
  if (m.some(v => !v)) toast('Type a size in metres, such as 2.4'); else if (boxes.some(i => i.value !== i.dataset.was)) size.set(m);
  nearBar();
}
function wireNearBar() {
  const el = nb.el = document.createElement('div'), w = $('#canvasWrap');
  el.id = 'nearBar'; el.className = 'plate hidden';
  el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'What is chosen');
  w.after(el);   // next after the floor for the Tab key too
  el.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || b.type === 'submit') return;
    if (b.getAttribute('aria-disabled')) return toast(b.title);
    if (b.classList.contains('csize')) return typeSize();
    if (b.classList.contains('cflag')) return openReview();
    const [d, a] = Object.entries(b.dataset)[0], r = el.getBoundingClientRect();
    keepTyped();
    nb.hold = e.detail && ['rotate', 'turn', 'turnSign', 'turnArea'].includes(a) ? { x: r.left, y: r.top } : null;
    runAct(d, a);
    nearBar();
  });
  // it stays put after a turn until the mouse has left all of it: the gaps between the symbols count as part of it
  window.addEventListener('pointermove', e => {
    if (!nb.hold) return;
    const r = el.getBoundingClientRect();
    if (e.clientX < r.left - 4 || e.clientX > r.right + 4 || e.clientY < r.top - 4 || e.clientY > r.bottom + 4) { nb.hold = null; nearBar(); }
  });
  el.addEventListener('submit', e => { e.preventDefault(); keepTyped(); cv.focus?.({ preventScroll: true }); });
  el.addEventListener('focusin', e => { if (e.target.dataset.k !== undefined && e.target.tagName === 'INPUT') e.target.select(); });
  el.addEventListener('keydown', e => { if (e.target.tagName !== 'INPUT') return; e.stopPropagation(); if (e.key === 'Escape') { nb.typing = ''; placeNear(); el.querySelector('.csize')?.focus({ preventScroll: true }); } });
  window.addEventListener('pointerdown', e => { if (nb.typing && !el.contains(e.target)) keepTyped(); }, true);
  // the wheel zooms the floor here as it does beside it
  el.addEventListener('wheel', e => { e.preventDefault(); nb.hold = null; w.dispatchEvent(new WheelEvent('wheel', e)); }, { passive: false });
  w.addEventListener('scroll', nearBar, { passive: true });
  for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, nearBar);
  const size = new ResizeObserver(onceDrawn(nearBar));
  size.observe(w); size.observe(cv);
}
wireNearBar();
