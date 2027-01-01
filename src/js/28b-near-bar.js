/* ===================== TURN, COPY AND TAKE AWAY, BESIDE THE THING =====================
   What is chosen has a few symbols on part of a circle right beside it, each with its name on hover (a row with words where there is no hovering). It is the one thing allowed over the floor, so it keeps
   off what is chosen, its handles and, where there is room, whatever stands round it. It goes with the thing as the view moves
   and is away while anything is dragged. The buttons run the same actions as the bar along the bottom, which leaves these
   out only while they are here (body.ns-near). With no place for it, they are along the bottom again. */
const nb = { el: null, key: '', spot: '', hold: null, due: 0 };
const NB_GAP = 18, NB_EDGE = 6;

// what goes with the things chosen: [data name, action, icon, words, tooltip, why not]. Each keeps its place from one thing to the next: what can't
// be used is grey and says why. Four at most
function nearActs() {
  if (!state || ui.preview || ui.placing || ui.picking || ui.bgTool || na.from) return [];
  if (ui.mode === 'traffic') {
    const o = selThing();
    if (!o || ui.traffic.draft) return [];
    const { kind } = ui.traffic.sel;
    return [...(kind === 'area' ? [...nearGoIn('t', 'goIn', o), !areaLoose(o) ? ['t', 'editThis', 'move', 'Move or turn', 'Unlock buildings and zones, with this one chosen'] : ['t', 'turnArea', 'rotate', 'Turn', 'Turn it 15 degrees. Or drag its round handle. R turns it a quarter', !areaTurns(o) && 'A building is turned in Edit site']] : []),
      ...(kind === 'sign' ? [['n', 'arrow', 'rotate', 'Turn', 'Turn the arrow', o.type !== 'oneway' && 'Only a one-way arrow can be turned']] : []),
      ['t', 'delete', 'trash', 'Take away', 'Remove it from the plan. Undo brings it back']];
  }
  const its = ui.mode === 'arrange' ? chosen() : [];
  if (!its.length && buildingPicked() && !editing() && !moving()) return [...nearGoIn('b', 'open', buildingPicked()), ['b', 'move', 'move', 'Move or turn', 'Unlock buildings and zones, with this one chosen']];
  if (!its.length) return ui.mode === 'arrange' ? nearWallActs() : [];
  return selActs(its, true).filter(([a]) => ['rotate', 'duplicate', 'row', 'delete'].includes(a)).map(([a, i, words, tip, , no]) => ['a', a, i, a === 'delete' ? 'Take away' : words, tip, no]);
}
// inside a building there is nothing further to go into, so there it is left out for all of them
const nearGoIn = (d, a, o) => (site.at ? [] : [[d, a, 'open', 'Go in', 'See and plan the inside. Or double-click it', !goesIn(o) && 'There is no inside to plan here']]);
const nearKey = () => ui.mode + ':' + (ui.mode === 'traffic' ? ui.traffic.sel?.id : chosen().map(i => i.id).join() || ui.wall || ui.building);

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
  } else if (ui.mode !== 'traffic' && buildingPicked()) { const q = areaRound(buildingPicked()), b = boxRound(q.x * px, q.y * px, (q.x + q.w) * px, (q.y + q.h) * px, 6); own.push(b); by.push(b);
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
// the best place for a bar w by h with all of it in `view`, or null. An `arc` lies the other way, h by w, when it is beside and not above or below
function nearSpot(W, H, view, arc = false) {
  let w = W, h = H;
  const lie = side => { w = side ? H : W; h = side ? W : H; };
  const { own, by, round } = nearShapes(), open = (x, y) => { const q = boxRound(x, y, x + w, y + h, 3); return x >= view.x0 - 0.5 && y >= view.y0 - 0.5 && x + w <= view.x1 + 0.5 && y + h <= view.y1 + 0.5 && !own.some(s => nearHits(q, s)) ? q : null; };
  if (arc) lie(nb.side);
  if (nb.hold && open(nb.hold.x - view.left, nb.hold.y - view.top)) return { x: nb.hold.x - view.left, y: nb.hold.y - view.top, spot: nb.spot, side: nb.side };
  let best = null;
  by.forEach((b, n) => {
    if (!nearHits(view, b)) return;
    for (const side of arc ? ['', 'side'] : ['']) {
    lie(side && arc);
    const inX = x => between(x, view.x0, view.x1 - w), inY = y => between(y, view.y0, view.y1 - h), midX = inX((b.x0 + b.x1 - w) / 2), midY = inY((b.y0 + b.y1 - h) / 2), G = NB_GAP;
    [[midX, b.y1 + G], [midX, b.y0 - G - h], [b.x1 + G, midY], [b.x0 - G - w, midY], [inX(b.x0), b.y1 + G], [inX(b.x1 - w), b.y1 + G], [inX(b.x1 + G), inY(b.y1 + G)], [inX(b.x0 - G - w), inY(b.y1 + G)],
      [midX, b.y1 + G + 40], [midX, b.y0 - G - 40 - h]].forEach(([x, y], k) => {
      if (arc && (k === 2 || k === 3) !== !!side) return;
      const q = open(x, y);
      if (!q) return;
      const spot = n + '/' + k;   // it stays on the side it is on unless another is a good deal better
      const cost = round.reduce((s, [shape, much]) => s + (nearHits(q, shape) ? much : 0), 0) + k * 0.1 + Math.min(n, 20) * 0.02 + nearFar(q, own) / 100 - (spot === nb.spot ? 0.6 : 0);
      if (!best || cost < best.cost) best = { x, y, spot, cost, side: !side ? '' : k === 2 ? 'right' : 'left', up: !side && y + h / 2 < (b.y0 + b.y1) / 2 };
    });
    }
  });
  return best;
}

/* ---------- showing it ---------- */
// asked for by every redraw and every scroll; done once before the screen is painted
function nearBar() { if (nb.el && !nb.due) nb.due = requestAnimationFrame(() => { nb.due = 0; placeNear(); placeBayCard(); }); }
// The symbols lie on part of a circle round the thing: the ones in the middle furthest out
const ARC_FAR = 74;   // how far round the circle is, in points
const arcOut = (k, n) => { const x = (k - (n - 1) / 2) * 38; return ARC_FAR - Math.sqrt(Math.max(0, ARC_FAR * ARC_FAR - x * x)); };   // how far in from the middle one
const arcDrop = n => Math.round(arcOut(0, n));
function layArc(el, arc, side, up, wide, high) {
  el.classList.toggle('arc', arc);
  el.style.width = arc ? (side ? high : wide) + 'px' : ''; el.style.height = arc ? (side ? wide : high) + 'px' : '';
  if (!arc) return [...el.children].forEach(b => { b.style.left = b.style.top = ''; });
  el.dataset.side = side || (up ? 'up' : 'down');
  const all = [...el.children], n = all.length, drop = arcDrop(n);
  all.forEach((b, k) => {
    const along = 4 + k * 38, out = arcOut(k, n), far = side === 'left' || (!side && up) ? out : drop - out;
    b.style.left = (side ? far + 2 : along) + 'px'; b.style.top = (side ? along : far + 2) + 'px';
  });
}
function hideNear(handled) {
  const held = nb.el.contains(document.activeElement);
  nb.el.classList.add('hidden');
  document.body.classList.toggle('ns-near', handled);
  if (held && !handled) $('#strip [data-tool3=choose]').focus({ preventScroll: true });
}
function placeNear() {
  const el = nb.el, acts = nearActs();
  if (!acts.length) {
    nb.key = nb.spot = ''; nb.hold = null;
    if (!el.classList.contains('hidden') || document.body.classList.contains('ns-near')) hideNear(false);
    return;
  }
  const key = nearKey(), held = ui.drag || ui.traffic.drag;
  // away while something is dragged, and while the button is still down on something just chosen
  if (ui.resize || ui.turning || ui.band?.on || held && (held.moved || key !== nb.key)) return hideNear(true);
  if (key !== nb.key) { nb.key = key; nb.spot = ''; nb.hold = null; }
  const html = acts.map(([d, a, i, words, tip, no]) => `<button class="b" type="button" data-${d}="${a}" aria-description="${no || tip}"${no ? ' aria-disabled="true"' : ''}>${icon(i)}<span data-tip="${no || tip}">${words}</span></button>`).join('');
  if (nb.html !== html) {
    const was = el.contains(document.activeElement) && document.activeElement.textContent;
    el.innerHTML = nb.html = html;
    if (was) ([...el.children].find(b => b.textContent === was) || el.firstElementChild).focus({ preventScroll: true });
  }
  el.classList.remove('hidden');
  const w = $('#canvasWrap'), v = w.getBoundingClientRect(), r = cv.getBoundingClientRect(), x0 = v.left + w.clientLeft - r.left, y0 = v.top + w.clientTop - r.top;
  const arc = !matchMedia('(hover:none)').matches, n = acts.length, wide = n * 38 + 6, high = 40 + arcDrop(n);   // with no pointer to hover with, a row with its words
  const at = nearSpot(arc ? wide : el.offsetWidth, arc ? high : el.offsetHeight, { left: r.left, top: r.top, x0: x0 + NB_EDGE, y0: y0 + NB_EDGE, x1: x0 + w.clientWidth - NB_EDGE, y1: y0 + w.clientHeight - NB_EDGE }, arc);
  if (!at) return hideNear(false);
  nb.spot = at.spot; nb.side = at.side || '';
  if (nb.hold) at.up = nb.up;
  nb.up = !!at.up;
  layArc(el, arc, nb.side, nb.up, wide, high);
  el.style.left = Math.round(r.left + at.x) + 'px'; el.style.top = Math.round(r.top + at.y) + 'px';
  document.body.classList.add('ns-near');
}
// the name shown on hover is moved to where all of it can be read
function keepLabelsIn(el) {
  const fit = e => {
    const b = e.target.closest?.('.b'), s = b?.querySelector('.tip') || b?.querySelector('span');
    if (!s || getComputedStyle(s).position !== 'absolute') return;
    s.style.translate = '';
    const r = s.getBoundingClientRect(), q = b.getBoundingClientRect(), W = innerWidth - 6, H = innerHeight - 6;
    const x = r.left < 6 ? 6 - r.left : r.right > W ? W - r.right : 0, y = r.bottom > H ? q.top - 5 - r.bottom : r.top < 6 ? q.bottom + 5 - r.top : 0;
    if (x || y) s.style.translate = `${x}px ${y}px`;
  };
  el.addEventListener('pointerover', fit); el.addEventListener('focusin', fit);
}
function wireNearBar() {
  const el = nb.el = document.createElement('div'), w = $('#canvasWrap');
  el.id = 'nearBar'; el.className = 'plate hidden';
  el.setAttribute('role', 'toolbar'); el.setAttribute('aria-label', 'Turn, copy or take away what is chosen');
  w.after(el);   // next after the floor for the Tab key too
  el.addEventListener('click', e => {
    const b = e.target.closest('button'), d = b?.dataset;
    if (!b) return;
    if (b.getAttribute('aria-disabled')) return toast(b.getAttribute('aria-description'));
    const r = el.getBoundingClientRect();
    nb.hold = e.detail && (d.a === 'rotate' || d.n || d.t === 'turnArea') ? { x: r.left, y: r.top } : null;
    if (d.w) { if (wallPicked()) WALL_ACTS[d.w](); } else if (d.k) PATH_ACTS[d.k](); else if (d.a) SEL_ACTIONS[d.a](); else if (d.b) { if (buildingPicked()) BUILDING_ACTS[d.b](); } else if (d.t) TRAFFIC_ACTS[d.t](); else $('#tpTurnBtn').click();
    nearBar();
  });
  // it stays put after a turn until the mouse has left all of it: the gaps between the symbols count as part of it
  window.addEventListener('pointermove', e => {
    if (!nb.hold) return;
    const r = el.getBoundingClientRect();
    if (e.clientX < r.left - 4 || e.clientX > r.right + 4 || e.clientY < r.top - 4 || e.clientY > r.bottom + 4) { nb.hold = null; nearBar(); }
  });
  keepLabelsIn(el);
  // the wheel zooms the floor here as it does beside it
  el.addEventListener('wheel', e => { e.preventDefault(); nb.hold = null; w.dispatchEvent(new WheelEvent('wheel', e)); }, { passive: false });
  w.addEventListener('scroll', nearBar, { passive: true });
  for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, nearBar);
  const size = new ResizeObserver(onceDrawn(nearBar));
  size.observe(w); size.observe(cv);
}
wireNearBar();
