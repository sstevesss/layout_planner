/* ===================== THE SCREEN =====================
   A tool strip on the left, a list that closes or a side panel in its place, a bar along the bottom, and the floor in all the
   rest. How it looks is under body.new-screen in style.css. Nothing here changes the project. */
const ns = { list: true, side: null, hand: false, from: null, tool: '', ready: false };   // side: null, 'step' or 'safe'
const SIDE_TITLES = { 1: 'Floor and site plan', 2: 'Things on the plan', 3: 'Things on the plan', 4: 'Jobs and walking', 5: 'Better layouts (experimental)', 6: 'Saved layouts' };
const SIDE_TRAFFIC = { 1: 'Floor and site plan', 2: 'Routes and walkways', 3: 'Areas', 4: 'Signs', 5: 'Written plan', 6: 'Print or share' };
const onPhone = () => innerWidth <= 760;

/* ---------- the list and the side panel: one place, one at a time ---------- */
// The floor stays where it is on the screen when something opens or shuts beside it. If all of it (or of the bay) could be
// seen and no longer can, it moves over just enough, or is made smaller when there is no room. Shutting puts that back
let eased = null;
function keepFit(change) {
  const w = $('#canvasWrap'), px = ui.px, was = cv.getBoundingClientRect(), grid = state.grid;
  // how much of a side is over the edge of the view: left, top, right, bottom
  const over = gap => {
    const v = w.getBoundingClientRect(), r = cv.getBoundingClientRect(), b = bayBox() || { x: 0, y: 0, w: state.grid.cols, h: state.grid.rows };
    const x = r.left + b.x * ui.px, y = r.top + b.y * ui.px;
    return [v.left + gap - x, v.top + gap - y, x + b.w * ui.px - (v.left + w.clientWidth - gap), y + b.h * ui.px - (v.top + w.clientHeight - gap)];
  };
  const put = (left, top) => { const r = cv.getBoundingClientRect(); w.scrollLeft += r.left - left; w.scrollTop += r.top - top; };
  const whole = over(-1).every(o => o <= 0), W0 = w.clientWidth;
  change();
  drawFrame();
  if (state.grid !== grid || ui.px !== px) return;   // another floor, or fitted already
  roomRound();
  // moved or zoomed by hand since: that is the view they want
  if (eased && (eased.grid !== grid || eased.now !== px || Math.hypot(eased.at.left - was.left, eased.at.top - was.top) > 2)) eased = null;
  if (eased && w.clientWidth >= eased.W - 1) {
    const e = eased;
    eased = null;
    if (ui.px !== e.px) { ui.px = e.px; sizeCanvas(); }
    return put(e.left, e.top);
  }
  put(was.left, was.top);
  if (!whole) return;
  const [l, t, r, b] = over(8);
  if (Math.max(l, t, r, b) <= 0) return;
  if (l + r > 0 || t + b > 0) fitZoom();
  else {
    const c = cv.getBoundingClientRect();
    put(c.left + Math.max(0, l) - Math.max(0, r), c.top + Math.max(0, t) - Math.max(0, b));
  }
  eased = { ...(eased || { px, grid, W: W0, left: was.left, top: was.top }), now: ui.px, at: cv.getBoundingClientRect() };
}
// `step`: a step of the layout, 't' and a step of the traffic plan, or 'safe'
function openSide(step, focus = true) {
  ns.byTool = false;
  if (!ns.side) ns.from = opener();
  keepFit(() => {
    ns.side = step === 'safe' ? 'safe' : 'step';
    if (step === 'safe') return;
    const t = String(step).startsWith('t'), n = +String(step).replace('t', '');
    if (t || (n === 1 && trafficView())) goTraffic(n); else goStep(n);
  });
  if (focus && !dlgOpen()) $('#sideClose').focus({ preventScroll: true });
}
// the floor panel of a traffic plan uses the layout's tools. From there to the traffic ones
function toTrafficTools() { ui.tstep = 2; closeSide(); goTraffic(2); }
function closeSide() {
  ns.byTool = false;
  if (!ns.side) return;
  const held = $('aside.left').contains(document.activeElement);
  keepFit(() => {
    ns.side = null;
    // painting goes on without the panel. Anything else a step had going, such as clicking a job's stops, ends with it
    if (ui.mode === 'paint' || ui.bgTool) return;
    if (!trafficView()) goStep(2); else if (ui.tstep === 1) goTraffic(2);
  });
  if (held) (ns.from?.isConnected && ns.from.getClientRects().length ? ns.from : $('#strip .tool')).focus({ preventScroll: true });
  ns.from = null;
}
// the Jobs step draws its own marks on the floor: not while its panel is shut
function settle() { if (!ns.side && !trafficView() && ui.step === 4 && !ui.picking) goStep(2); }
function drawFrame() {
  const b = document.body.classList, list = ns.list && !ns.side;
  if (ns.side === 'safe' && $('#safeDock').classList.contains('hidden')) ns.side = null;
  b.toggle('ns-list', list);
  b.toggle('ns-side', !!ns.side);
  b.toggle('ns-safe', ns.side === 'safe'); b.toggle('ns-cmp', ns.side === 'compare');
  $('#sideTitle').textContent = ns.side === 'safe' ? 'Safety' : ns.side === 'compare' ? 'Compare bays' : (trafficView() ? SIDE_TRAFFIC : SIDE_TITLES)[viewStep()];
  drawStrip();
}

// a part of the work was opened from somewhere else: the panel follows, once whatever opened it is done
function sideFollows() {
  if (!ns.ready) return;
  if (ns.side === 'safe' || ns.side === 'compare') ns.side = 'step';
  if (!ns.side && trafficView() && ui.tstep === 1 && !site.at && !tut) return openSide('t1', false);   // a traffic plan with no floor yet
  settle(); drawFrame();
}

/* ---------- the strip ---------- */
const LAY_TOOLS = {
  things() {
    if (ui.mode === 'traffic') return keepFit(() => { goLayout(); ns.side = null; ns.list = true; });
    if (ns.side) { if (trafficView()) goLayout(); closeSide(); ns.list = true; return keepFit(() => {}); }
    keepFit(() => (ns.list = !ns.list));
  },
  choose() { if (editShown() && !es.auto) setEditing(false); if (ui.placing) stopPlacing(); if (ui.mode === 'traffic') setTool('select'); else setMode('arrange'); },
  hand() { setHand(!ns.hand); },
  door() {
    if (ui.preview) exitPreview();
    // out on a site the walls are those of its buildings
    const sheds = site.at || state.grid.cells.includes(2) ? [] : fullTraffic(state.traffic).areas.filter(a => a.kind === 'building');
    if (sheds.length === 1) return startSiteDoor(sheds[0].id);
    if (sheds.length) { openSide('t3'); setTool('select'); return toast('Click the building the door is for, then Add a door in the panel'); }
    if (!state.grid.cells.includes(2)) return toast('A door goes in a wall, and there are no walls yet. Walls draws some.');
    takeFromShelf('pedestrian');
    toast('Now click a wall. Wider doors are at the top of Things. Esc puts it back.');
  },
  route() { goTraffic(2); setTool('route'); trafficPanelFor('route'); },
  paint() { openSide(1, false); setMode('paint'); },
  measure() { if (ui.placing) stopPlacing(); setMode('measure'); },
  guide() { startGuide(); },
  safe() { if (ns.side === 'safe') closeSide(); else openSide('safe'); },
};
// what is drawn next is chosen in the panel. On a phone the bar has the kinds, and the floor needs the room
const TRAFFIC_PANELS = { route: 't2', crossing: 't2', walkway: 't2', area: 't3', sign: 't4', barrier: 't4' };
function trafficPanelFor(tool) { if (TRAFFIC_PANELS[tool] && !onPhone()) { const had = ns.side; openSide(TRAFFIC_PANELS[tool], false); if (!had) ns.byTool = true; } }
function drawStrip() {
  if (!state) return;
  if ($('#toast').classList.contains('show')) placeMessage();
  const m = ui.mode, tool = m === 'traffic' ? ui.traffic.tool : m, door = !!(ui.siteDoor || ui.placing?.wallOnly);
  // choosing any tool puts the hand away
  if (ns.hand && ns.tool !== tool) { ns.tool = tool; return setHand(false); }
  ns.tool = tool;
  $('#roomMenu > button').classList.toggle('on', bay.on);
  $('#wallMenu > button').classList.toggle('on', wt.on && !wt.guide && !wt.path);
  const on = { hand: ns.hand, door: !ns.hand && door, choose: !ns.hand && !editShown() && !door && !bay.on && !wt.on && (tool === 'select' || tool === 'arrange'), paint: !ns.hand && (tool === 'paint' || wt.on && !!wt.path), measure: !ns.hand && tool === 'measure', guide: !ns.hand && wt.on && wt.guide };
  for (const [k, is] of Object.entries(on)) { const b = $(`#strip [data-tool3=${k}]`); b.classList.toggle('on', is); b.setAttribute('aria-pressed', is); }
  editMarks();
  const things = $('#strip [data-tool3=things]'), open = document.body.classList.contains('ns-list') && m !== 'traffic';
  things.classList.toggle('open', open); things.setAttribute('aria-expanded', open);
  // the words of the one safety suggestion are in the panel; here only that there is one
  const safe = $('#strip [data-tool3=safe]'), dock = $('#safeDock'), says = dock.querySelector('.shead .muted')?.textContent || '';
  safe.classList.toggle('hidden', dock.classList.contains('hidden'));
  safe.classList.toggle('has', !!dock.querySelector('.snote'));
  safe.title = says; safe.setAttribute('aria-label', 'Safety: ' + says); safe.setAttribute('aria-expanded', ns.side === 'safe');
}

/* ---------- Move about: the middle button's way of moving, with the first button or a finger ---------- */
function setHand(on) {
  ns.hand = on;
  document.body.classList.toggle('ns-hand', on);
  drawStrip();
}
function wireHand() {
  const w = $('#canvasWrap');
  w.addEventListener('pointerdown', e => {
    if (!ns.hand || e.button !== 0) return;
    e.preventDefault(); e.stopImmediatePropagation();
    endZoom();
    // at: long ago, so that letting go without moving is not taken for a click of the wheel, which goes up a step
    panning = { id: e.pointerId, x: e.clientX, y: e.clientY, left: w.scrollLeft, top: w.scrollTop, far: 0, at: -1e9 };
    w.classList.add('panning');
    try { w.setPointerCapture(e.pointerId); } catch (err) { /* the pointer has already gone */ }
  }, true);
  window.addEventListener('keydown', e => {
    if (!ns.hand || modalOpen() || $('.menu.open') || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    const by = { ArrowLeft: [-60, 0], ArrowRight: [60, 0], ArrowUp: [0, -60], ArrowDown: [0, 60] }[e.key];
    if (by) w.scrollBy(...by); else if (e.key === 'Escape') setHand(false); else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  $('#shelfList').addEventListener('pointerdown', () => ns.hand && setHand(false));
  $('#shelfList').addEventListener('click', () => ns.hand && setHand(false), true);
}

/* ---------- where a message goes: in a part of the bars with no buttons, never over the tools or the floor ----------
   The top bar first (the project's name may be under it for a moment), then the bottom bar, then the foot of the list or panel.
   Where none has the room, and on most phones, it lies along the very edge of the floor. Nothing is ever cut off to make it fit */
function freeRuns(bar) {
  const b = bar.getBoundingClientRect(), trail = $('#placeBar').getBoundingClientRect(), tools = $('header .tools').getBoundingClientRect();
  const split = bar.tagName === 'HEADER' && trail.height && trail.top >= tools.bottom - 6 ? trail.top - 2 : 0;   // the trail has a row of its own
  const taken = [...bar.querySelectorAll('button,select,input,b,#bayNote,#pickText,#previewText,#paintBadge,#stSave.failed')]
    .filter(e => (e.id !== 'projName' || e === document.activeElement) && !e.closest('.dd,#scorePop,#pvChanges')).map(e => e.getBoundingClientRect()).filter(r => r.width);
  return (split ? [[b.top, split], [split, b.bottom]] : [[b.top, b.bottom]]).map(([top, bottom]) => {
    let from = b.left + 6, best = { w: 0 };
    const upTo = x => { if (x - from > best.w) best = { x: from, w: x - from, y: top, h: bottom - top }; };
    for (const r of taken.filter(r => r.bottom > top + 1 && r.top < bottom - 1).sort((p, q) => p.left - q.left)) { upTo(Math.min(r.left, b.right) - 6); from = Math.max(from, r.right + 6); }
    upTo(b.right - 6);
    return best;
  }).filter(r => r.w > 120);
}
function placeMessage() {
  const t = $('#toast'), column = [$('#shelf'), $('aside.left')].map(e => e.getBoundingClientRect()).find(r => r.height > 200), floor = $('#canvasWrap').getBoundingClientRect();
  if (toastBy) {
    t.style.left = '0px'; t.style.maxWidth = '330px';
    t.style.left = between(toastBy[0] + 14, 8, innerWidth - t.offsetWidth - 8) + 'px';
    t.style.bottom = between(innerHeight - toastBy[1] + 14, 8, innerHeight - t.offsetHeight - 8) + 'px';
    return;
  }
  const spots = [...freeRuns($('header')), ...freeRuns($('footer'))];
  if (column && !onPhone()) spots.push({ x: column.left + 8, w: column.width - 16, y: 0, h: ($('#shelfMore').getBoundingClientRect().top || column.bottom) - 6, low: true });
  const wide = floor.width - 16;
  spots.push({ x: floor.left + 8, w: wide, y: floor.top, h: floor.height - 6, low: true, last: true });
  for (const s of spots) {
    t.style.left = '0px';   // measured where nothing squeezes it
    t.style.maxWidth = Math.min(560, s.w) + 'px';
    const w = t.offsetWidth, h = t.offsetHeight;
    if (!s.last && (h > s.h || t.scrollWidth > t.clientWidth)) continue;
    t.style.left = (s.low ? s.x : s.x + s.w - w) + 'px';
    const guide = s.last && $('#tutCoach').getClientRects()[0], over = guide && guide.bottom > s.y + s.h - h && guide.top < s.y + s.h;   // the guide of a lesson is there: the top edge
    t.style.bottom = innerHeight - (over ? s.y + 6 + h : s.low ? s.y + s.h : s.y + (s.h + h) / 2) + 'px';
    return;
  }
}

/* ---------- start ---------- */
function startNewScreen() {
  for (const b of $$('#strip [data-tool3]')) if (LAY_TOOLS[b.dataset.tool3]) b.addEventListener('click', e => {
    const k = b.dataset.tool3;
    if (k !== 'hand' && k !== 'things' && k !== 'safe') setHand(false);
    LAY_TOOLS[k]();
    drawStrip();
    if (k === 'things' && !e.detail && document.body.classList.contains('ns-list')) $('#shelfFind').focus();
  });
  // Walls, and Bay or building. The strip can scroll, so their choices are placed on the page and not in it
  for (const id of ['#wallMenu', '#roomMenu']) $(id + ' > button').addEventListener('click', e => {
    setHand(false);
    $('#roomBuilding').classList.toggle('hidden', !!site.at); $('#roomFile').classList.toggle('hidden', !!site.at);
    $('#roomOutside').classList.toggle('hidden', !canGoOutside());
    const r = e.currentTarget.getBoundingClientRect(), s = $(id + ' .dd').style;
    s.left = (onPhone() ? 8 : r.right + 8) + 'px'; s.top = onPhone() ? 'auto' : r.top + 'px'; s.bottom = onPhone() ? innerHeight - r.top + 8 + 'px' : 'auto';
  });
  // a barrier is part of the traffic plan, as a route is
  $('#roomBarrier').addEventListener('click', () => { goTraffic(2); setTool('barrier'); trafficPanelFor('barrier'); });
  $('#roomBuilding').addEventListener('click', () => askBuilding('add'));
  $('#roomOutside').addEventListener('click', () => askBuilding('outside'));
  $$('#trafficTools button').forEach(b => b.addEventListener('click', () => { setHand(false); trafficPanelFor(b.dataset.tool); }));
  // the Menu, the bar and the panels
  $$('header [data-side]').forEach(b => b.addEventListener('click', () => openSide(b.dataset.side)));
  $('#storeyAdd').title = 'Add a storey';   // its words do not fit here
  $('#menuHelp').addEventListener('click', () => openModal('#helpModal'));
  $('#menuFigures').addEventListener('click', e => { e.stopPropagation(); $('#scorePop').classList.remove('hidden'); });
  $('#sideClose').onclick = closeSide;
  $('#shelfClose').onclick = () => { keepFit(() => (ns.list = false)); $('#strip [data-tool3=things]').focus(); };
  $('#btnDetails').onclick = () => openSide({ area: 't3', sign: 't4', barrier: 't4' }[ui.traffic.sel?.kind] || 't2');
  $('#mPlacedBtn').addEventListener('click', () => openSide(3, false));
  $('#wcPlan').addEventListener('click', () => openSide(1, false));
  $('#wtPlan').addEventListener('click', () => openSide('t1', false));
  for (const [el, shut] of [['aside.left', closeSide], ['#shelf', () => $('#strip [data-tool3=things]').focus()]]) $(el).addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented || $('.menu.open') || ui.bgTool || ui.placing || ui.picking || ui.drag) return;
    // just dragged out of the list: Escape lets go of it first
    if (el === '#shelf' && selection.size && e.target.tagName !== 'INPUT') return;
    e.stopPropagation(); shut();
  });
  wireHand();

  // which tool is in use is read off the page, so nothing else has to know about the strip
  const watch = (els, opts, fn) => { const o = new MutationObserver(fn); els.forEach(s => o.observe($(s), opts)); };
  watch(['body'], { attributes: true, attributeFilter: ['class'] }, drawStrip);
  watch(['#trafficTools'], { attributes: true, subtree: true, attributeFilter: ['class'] }, drawStrip);
  watch(['#selTools', '#safeDock'], { childList: true, attributes: true, attributeFilter: ['class'] }, drawFrame);
  // once whatever said it has finished changing the bars, a message is placed again
  watch(['#toast', '#paintBadge', '#persistent', '#reviewList', '#jobs'], { childList: true }, drawStrip);
  window.addEventListener('resize', drawStrip);

  ns.list = !onPhone();
  ns.ready = true;
  drawFrame();
  settle();
  fitZoom();
}
