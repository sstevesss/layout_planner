/* ===================== GETTING AROUND WITH THE MOUSE =====================
   The wheel zooms towards the pointer. Holding the middle button takes hold of the floor and moves it. Both work
   whatever tool is in use, and neither changes anything in the project. A click of it, without moving, is the same as Esc:
   it puts down the tool or lets go of what is chosen, and with nothing in hand goes up to the site. */
const NOTCH = Math.log(1.15) / 100;   // one click of a usual wheel is 100, and zooms by 15%
let wheelAim = 0, wheelAt = 0, wheelDue = null, panning = null;

function wireGettingAround() {
  const w = $('#canvasWrap');
  w.addEventListener('wheel', e => {
    // sideways, or with Shift, still scrolls
    if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || !e.deltaY) return;
    e.preventDefault();   // also the browser's own zoom, on Ctrl and the wheel or a pinch
    if (panning) return;
    endZoom();
    const by = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 100 : 1) * (e.ctrlKey && Math.abs(e.deltaY) < 50 ? 6 : 1), now = performance.now();
    if (now - wheelAt > 300 || !wheelAim) wheelAim = ui.px;   // small turns of a touchpad add up
    wheelAt = now;
    const was = wheelAim;
    wheelAim *= Math.exp(-between(by, -300, 300) * NOTCH);
    // a whole click of the wheel always does something, however few points a square has
    if (Math.abs(by) >= 50 && zoomStep(wheelAim) === zoomStep(was)) wheelAim = zoomStep(was) + (by < 0 ? 1 : -1) * (was < 4 || (was === 4 && by > 0) ? 0.25 : 1);
    wheelAim = between(wheelAim, 2, mostPx());
    const first = !wheelDue;
    wheelDue = { x: e.clientX, y: e.clientY };
    if (first) requestAnimationFrame(() => { const p = wheelDue; wheelDue = null; zoomAt(zoomStep(wheelAim), p.x, p.y, true); });
  }, { passive: false });

  // the browser's own middle-button scrolling would fight with this
  w.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); });
  w.addEventListener('pointerdown', e => {
    if (e.button !== 1) return;
    e.preventDefault();
    endZoom();
    panning = { id: e.pointerId, x: e.clientX, y: e.clientY, left: w.scrollLeft, top: w.scrollTop, far: 0, at: performance.now() };
    w.classList.add('panning');
    try { w.setPointerCapture(e.pointerId); } catch (err) { /* the pointer has already gone */ }
  }, true);
  w.addEventListener('pointermove', e => {
    if (!panning || e.pointerId !== panning.id) return;
    panning.far = Math.max(panning.far, Math.hypot(e.clientX - panning.x, e.clientY - panning.y));
    w.scrollLeft = panning.left - (e.clientX - panning.x);
    w.scrollTop = panning.top - (e.clientY - panning.y);
  });
  const stop = e => {
    if (!panning || e.pointerId !== panning.id) return;
    const click = e.type === 'pointerup' && panning.far < 5 && performance.now() - panning.at < 400;
    panning = null; w.classList.remove('panning');
    if (click) cv.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) w.addEventListener(ev, stop);
}
// whole points for a sharp grid, quarters when far out
const zoomStep = v => (v < 4 ? Math.round(v * 4) / 4 : Math.round(v));
wireGettingAround();
window.addEventListener('dragstart', e => { if (!e.target.closest?.('input,textarea')) e.preventDefault(); });   // nothing here is dragged the browser's own way
new ResizeObserver(onceDrawn(() => { if (state) roomRound(); })).observe($('#canvasWrap'));
