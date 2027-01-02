/* ===================== THE SCREEN =====================
   A tool strip on the left, each tool with its own panel beside it (the list of things, when no tool has one open), a bar along the bottom, and the floor in all the
   rest. How it looks is under body.new-screen in style.css. Nothing here changes the project. */
// side: null, 'step' (a part of the work), 'tool' (what goes with a tool: `panel` says which) or 'compare'. armed: the panel goes when its tool is done.
// lent: a tool of the layout is in use in the middle of the traffic plan, which comes back once it is done
const ns = { list: true, side: null, panel: '', armed: false, lent: false, hand: false, from: null, tool: '', ready: false };
const PANEL_TITLES = { walls: 'Walls and doors', bay: 'Bay', walkway: 'Walkway', buildings: 'Buildings', measure: 'Measure', markup: 'Mark up', ground: 'Ground' };
const SIDE_TITLES = { 1: 'Floor', 2: 'On this plan', 3: 'On this plan', 4: 'Jobs and walking', 5: 'Suggest a layout (experimental)' };
const SIDE_TRAFFIC = { 1: 'Floor', 2: 'Routes and walkways', 3: 'Areas', 4: 'Signs', 5: 'Written plan', 6: 'Print or share' };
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
// `step`: a step of the layout, or 't' and a step of the traffic plan
function openSide(step, focus = true) {
  if (+step === 6) return openVersions();
  ns.byTool = ns.armed = false;
  if (!ns.side) ns.from = opener();
  keepFit(() => {
    ns.side = 'step';
    const t = String(step).startsWith('t'), n = +String(step).replace('t', '');
    if (t || (n === 1 && trafficView())) goTraffic(n); else goStep(n);
  });
  if (focus && !dlgOpen()) $('#sideClose').focus({ preventScroll: true });
}
// what goes with a tool, beside it. once: it goes again when the tool is done
function openPanel(panel, once = false) {
  ns.byTool = ns.armed = false;
  if (!ns.side) ns.from = opener();
  keepFit(() => {
    if (ns.side === 'step' && !trafficView()) goStep(2);
    ns.side = 'tool'; ns.panel = panel;
  });
  drawPanel(); ns.armed = once;
}
// the versions saved, in the top bar
function openVersions() {
  renderSnapshots(); showMenu('#versMenu');
}
// the floor panel of a traffic plan uses the layout's tools. From there to the traffic ones
function toTrafficTools() { ui.tstep = 2; closeSide(); goTraffic(2); }
function closeSide() {
  ns.byTool = ns.armed = false;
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
// jobs or the figures are open: the walking paths are what they are about
const walkingOpen = () => !trafficView() && (ns.side === 'step' && ui.step === 4 || !$('#scorePop').classList.contains('hidden'));
function drawFrame() {
  const b = document.body.classList, list = ns.list && !ns.side;
  b.toggle('ns-list', list);
  b.toggle('ns-side', !!ns.side);
  b.toggle('ns-tool', ns.side === 'tool'); b.toggle('ns-wide', ns.side === 'compare' || ns.side === 'step' && (trafficView() || ui.step !== 1)); b.toggle('ns-pick', ns.side === 'step' && trafficView() && ui.tstep > 1 && ui.tstep < 5 && !!selThing()); b.toggle('ns-cmp', ns.side === 'compare');
  $('#sideTitle').textContent = b.contains('ns-pick') ? thingName(ui.traffic.sel.kind, selThing()) : ns.side === 'compare' ? 'Compare bays' : ns.side === 'tool' ? (ns.panel === 'more' ? moreTitle() : PANEL_TITLES[ns.panel]) : (trafficView() ? SIDE_TRAFFIC : SIDE_TITLES)[viewStep()];
  drawStrip();
}

// a part of the work was opened from somewhere else: the panel follows, once whatever opened it is done
function sideFollows() {
  if (!ns.ready) return;
  if (ns.side === 'compare' && (trafficView() || ui.step !== ns.cmpStep)) ns.side = 'step';   // not for a step that was left just before it opened
  if (!ns.side && trafficView() && ui.tstep === 1 && !site.at && !tut) return openSide('t1', false);   // a traffic plan with no floor yet
  settle(); drawFrame();
}

/* ---------- the strip ---------- */
const LAY_TOOLS = {
  things() {
    if (ns.side) { closeSide(); ns.list = true; return keepFit(() => {}); }
    keepFit(() => (ns.list = !ns.list));
  },
  choose() { calmDown(); closeSide(); if (trafficView()) { ns.lent = false; if (ui.mode !== 'traffic') goTraffic(2); setTool('select'); } else setMode('arrange'); },
  walls() {
    openPanel('walls');
    // the first wall can be drawn at once. Where there are walls already, a door is as likely to be wanted
    if (!onPhone()) startWall();
  },
  bay() { if (onPhone()) return startBay(); openPanel('bay'); startBay(); ns.armed = bay.on; },
  walkway() { lend(); if (!onPhone()) openPanel('walkway'); startPath(); ns.armed = true; },
  buildings() { setMode('arrange'); openPanel('buildings'); },
  floor() { openSide(1); },
  measure() { lend(); if (!onPhone() || !trafficView()) openPanel('measure'); setMode('measure'); ns.armed = ns.side === 'tool'; },
  markup() { lend(); if (!onPhone() || !marking() || !ns.side) openPanel('markup'); startMarkup(); setMarkTool(pens.tool); ns.armed = ns.side === 'tool'; },
  ground() { lend(); if (!onPhone() || !grounding() || !ns.side) openPanel('ground'); startGround(); ns.armed = ns.side === 'tool'; },
};
// whatever was half done with another tool is put down
function calmDown() { if (editShown() && !es.auto) setEditing(false); if (ui.placing) stopPlacing(); }

/* ---------- a tool of the layout, used in the middle of the traffic plan ----------
   Walkways and measuring are the same in both. The traffic plan stays the plan that is open: only ui.mode changes, and it changes back by itself */
function lend() { if (trafficView() && ui.mode === 'traffic') ns.lent = true; }
function giveBack() {
  if (!ns.lent) return;
  ns.lent = false; ns.armed = false;
  if (ns.side === 'tool') keepFit(() => { ns.side = null; });
  if (trafficView() && ui.mode !== 'traffic') goTraffic(Math.max(2, ui.tstep));
}
const lentIdle = () => ns.lent && (!trafficView() || ui.mode === 'arrange' && !wt.on && !pathPicked() && !guidePicked());
// a walkway chosen in the traffic plan, by a press where nothing else is. What is pressed next is the traffic plan's again
function lendPath(at) {
  const p = ui.showWalk && !wallAtPoint(at) && pathAtPoint(at);
  if (!p) return false;
  ns.lent = true; setMode('arrange'); ui.wall = p.id; pathTool.at = null; updateSelTools(); render();
  return true;
}
window.addEventListener('pointerdown', e => {
  if (!ns.lent || e.target !== cv || e.button !== 0 || ui.mode !== 'arrange' || wt.on) return;
  const p = pathPicked(), at = p && metresAt(e);
  if (p && !pathGrip(p, at, e) && !onPath(p, at)) { ui.wall = null; giveBack(); }
}, true);
// what is drawn next is chosen in the panel. On a phone the bar has the kinds, and the floor needs the room
const TRAFFIC_PANELS = { route: 't2', crossing: 't2', area: 't3', sign: 't4', barrier: 't4' };
function trafficPanelFor(tool) { if (TRAFFIC_PANELS[tool] && !onPhone()) { const had = ns.side; openSide(TRAFFIC_PANELS[tool], false); if (!had) ns.byTool = true; } }
function drawStrip() {
  if (!state) return;
  if ($('#toast').classList.contains('show')) placeMessage();
  const m = ui.mode, tool = m === 'traffic' ? ui.traffic.tool : m, traffic = trafficView();
  // choosing any tool puts the hand away
  if (ns.hand && ns.tool !== tool) { ns.tool = tool; return setHand(false); }
  ns.tool = tool;
  if (lentIdle()) return giveBack();
  const at = ns.side === 'tool' ? ns.panel : '';
  if (ns.armed && !{ bay: bay.on, walkway: wt.on && wt.path, measure: m === 'measure' || wt.on && wt.guide, markup: m === 'markup', ground: m === 'ground' }[at]) return closeSide();
  const on = {
    walls: at === 'walls' || wt.on && !wt.guide && !wt.path, bay: bay.on, walkway: wt.on && wt.path, buildings: at === 'buildings' || !traffic && editShown() && !es.auto,
    markup: m === 'markup', ground: m === 'ground', floor: m === 'paint' || !traffic && ns.side === 'step' && ui.step === 1, measure: m === 'measure' || wt.on && wt.guide || !traffic && ns.side === 'step' && ui.step === 4,
  };
  on.choose = !Object.values(on).includes(true) && (traffic ? ui.tstep !== 1 && tool === 'select' || ns.lent : tool === 'arrange');
  for (const b of $$('#strip [data-tool3]')) { const k = b.dataset.tool3; if (k === 'things') continue; b.classList.toggle('on', !!on[k]); b.setAttribute('aria-pressed', !!on[k]); }
  // the walkway tool is not one of the traffic plan's own
  if (traffic) { const b = $('#trafficTools [data-tool=walkway]'); b.classList.toggle('on', on.walkway); b.setAttribute('aria-pressed', on.walkway); }
  editMarks(); drawPanel();
  const things = $('#strip [data-tool3=things]'), open = document.body.classList.contains('ns-list') && m !== 'traffic';
  things.classList.toggle('open', open); things.setAttribute('aria-expanded', open);
}
// what is in use and what can be used, in the panel beside the tools
function drawPanel() {
  if (ns.side !== 'tool') return;
  if (ns.panel === 'more' && !drawMore()) return closeSide();
  $$('#toolPanel [data-panel]').forEach(s => s.classList.toggle('hidden', s.dataset.panel !== ns.panel));
  const draw = wt.on && !wt.guide && !wt.path, lit = { roomLine: draw && !wt.box && !wt.fence, roomFence: draw && !wt.box && wt.fence, roomWalls: draw && wt.box === 'room', roomBlock: draw && wt.box === 'block', roomBay: bay.on,
    drawPath: wt.on && wt.path, btnMoveSite: editShown(), measDistance: ui.mode === 'measure', measGuide: wt.on && wt.guide };
  for (const [id, is] of Object.entries(lit)) { const b = $('#' + id); b.classList.toggle('on', !!is); b.setAttribute('aria-pressed', !!is); }
  $('#roomBuilding').classList.toggle('hidden', !!site.at); $('#roomFile').classList.toggle('hidden', !!site.at); $('#buildingsNone').classList.toggle('hidden', !site.at);
  $('#roomOutside').classList.toggle('hidden', !canGoOutside());
  for (const id of ['#measJobs', '#btnScore']) $(id).classList.toggle('hidden', trafficView());
  if (ns.panel === 'markup') drawMarkPanel();
  if (ns.panel === 'ground') drawGroundPanel();
  const w = $('#pathWide');
  if (document.activeElement !== w) w.value = pathTool.wide;
}

/* ---------- Move about: the middle button's way of moving, with the first button or a finger ---------- */
function setHand(on) {
  ns.hand = on;
  document.body.classList.toggle('ns-hand', on);
  $('#btnHand').classList.toggle('on', on); $('#btnHand').setAttribute('aria-pressed', on);
  drawStrip();
}
function wireHand() {
  const w = $('#canvasWrap');
  $('#btnHand').addEventListener('click', () => setHand(!ns.hand));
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
// pressed again, the button of the panel that is open shuts it and puts its tool away. What was open is noted before anything else hears
// of the press, as some tools are put down by it
let openedBy = '';
function panelOpen() {
  if (ns.side === 'tool') return ns.panel;
  if (ns.side !== 'step') return '';
  return trafficView() ? (ui.mode === 'traffic' && ui.tstep < 5 ? ui.traffic.tool : '') : ui.step === 1 ? 'floor' : '';
}
function startNewScreen() {
  window.addEventListener('click', e => { if (e.target.closest?.('#strip')) openedBy = state ? panelOpen() : ''; }, true);
  for (const b of $$('#strip [data-tool3]')) b.addEventListener('click', e => {
    const k = b.dataset.tool3;
    setHand(false);
    if (k !== 'things' && k !== 'choose') calmDown();
    LAY_TOOLS[openedBy === k ? 'choose' : k]();
    drawStrip();
    if (k === 'things' && !e.detail && document.body.classList.contains('ns-list')) $('#shelfFind').focus();
  });
  // the panels of the tools
  $('#roomBuilding').addEventListener('click', () => askBuilding('add'));
  $('#roomOutside').addEventListener('click', () => askBuilding('outside'));
  $('#btnMoveSite').addEventListener('click', () => (editShown() ? EDIT_ACTS.done() : setEditing(true)));
  $('#measDistance').addEventListener('click', () => {
    stopWall(); setMode('measure'); ns.armed = true;
    if (onPhone()) { ns.armed = false; keepFit(() => { ns.side = null; }); drawFrame(); }   // the floor needs the room
    drawStrip();
  });
  $('#measGuide').addEventListener('click', () => { ns.armed = false; startGuide(); ns.armed = true; drawStrip(); });
  $('#measJobs').addEventListener('click', () => { if (ui.mode === 'measure') setMode('arrange'); openSide(4); });
  $('#pathWide').addEventListener('change', e => { const m = metresTyped(e.target.value); if (m) pathTool.wide = between(Math.round(m * 1000) / 1000, 0.3, 20); e.target.value = pathTool.wide; render(); });
  $('#shelfHere').addEventListener('click', () => openSide(3));
  $('#versMenu > button').addEventListener('click', renderSnapshots);
  $('#projMenu > button').addEventListener('click', renderRecent);
  $$('#trafficTools button').forEach(b => b.addEventListener('click', () => { setHand(false); if (openedBy === b.dataset.tool) return LAY_TOOLS.choose(); trafficPanelFor(b.dataset.tool); }));
  // the top bar, the bar below and the panels
  $$('header [data-side]').forEach(b => b.addEventListener('click', () => openSide(b.dataset.side)));
  $('#menuHelp').addEventListener('click', () => openModal('#helpModal'));
  $('#sideClose').onclick = closeSide;
  $('#shelfClose').onclick = () => { keepFit(() => (ns.list = false)); $('#strip [data-tool3=things]').focus(); };
  $('#wcPlan').addEventListener('click', () => openSide(1, false));
  $('#wtPlan').addEventListener('click', () => openSide('t1', false));
  for (const [el, shut] of [['aside.left', closeSide], ['#strip', closeSide], ['#shelf', () => $('#strip [data-tool3=things]').focus()]]) $(el).addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented || $('.menu.open') || wt.on || bay.on || ui.bgTool || ui.placing || ui.picking || ui.drag) return;
    // just dragged out of the list: Escape lets go of it first
    if (el === '#shelf' && selection.size && e.target.tagName !== 'INPUT') return;
    if (el === '#strip' && (!ns.side || ui.mode === 'measure')) return;
    e.stopPropagation(); shut();
  });
  wireHand();

  // which tool is in use is read off the page, so nothing else has to know about the strip
  const watch = (els, opts, fn) => { const o = new MutationObserver(fn); els.forEach(s => o.observe($(s), opts)); };
  watch(['body'], { attributes: true, attributeFilter: ['class'] }, drawStrip);
  watch(['#trafficTools'], { attributes: true, subtree: true, attributeFilter: ['class'] }, drawStrip);
  watch(['#selTools'], { childList: true, attributes: true, attributeFilter: ['class'] }, drawFrame);
  // once whatever said it has finished changing the bars, a message is placed again
  watch(['#toast', '#paintBadge', '#persistent', '#jobs'], { childList: true }, drawStrip);
  window.addEventListener('resize', drawStrip);

  ns.list = !onPhone();
  ns.ready = true;
  drawFrame();
  settle();
  fitZoom();
}
