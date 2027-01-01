/* ---------- site plan (trace over an image) ---------- */
function loadPlanFile(f) {
  if (!f) return;
  if (!/^image\//.test(f.type)) return toast('That isn’t an image. For a PDF plan, take a screenshot of it and load that.');
  const rd = new FileReader();
  rd.onload = () => {
    const img = new Image();
    img.onload = () => {
      // Downscale big images so saves and autosave stay small
      const sc = Math.min(1, 2000 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * sc)); c.height = Math.max(1, Math.round(img.height * sc));
      const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      pushUndo();
      const cs = state.grid.cellSize;
      state.bg = { src: c.toDataURL('image/jpeg', 0.85), w: c.width, h: c.height, x: 0, y: 0, mpp: state.grid.cols * cs / c.width, opacity: 0.6, show: true };
      ui.showPlan = true;
      setBgImage(); refreshAll();
      setBgTool('cal');
      toast('Plan loaded. Now set its scale: click two points a known distance apart, such as the ends of a wall.');
    };
    img.onerror = () => toast('Couldn’t read that image');
    img.src = rd.result;
  };
  rd.readAsDataURL(f);
}
function setBgTool(t) {
  if (t && !state.bg) return toast('Load a site plan image first');
  ui.bgTool = t; ui.calPts = []; ui.calMouse = null; ui.bgDrag = null;
  if (t) { ui.placing = null; ui.selected = null; cv.style.cursor = t === 'move' ? 'move' : 'crosshair'; }
  else cv.style.cursor = ui.mode === 'paint' ? 'crosshair' : 'default';
  $('#btnPlanCal').classList.toggle('on', t === 'cal');
  $('#btnPlanMove').classList.toggle('on', t === 'move');
  updateSelTools(); updatePaintBadge(); render();
}
function calClick(p) {
  ui.calPts.push(p);
  if (ui.calPts.length < 2) { render(); return; }
  const [a, b] = ui.calPts, cs = state.grid.cellSize, bg = state.bg;
  const dCells = Math.hypot(b.x - a.x, b.y - a.y);
  render();
  if (dCells < 0.5) { ui.calPts = []; render(); return toast('Pick two points further apart'); }
  setTimeout(async () => {
    const val = await dialog({ title: 'Set the plan scale', msg: 'Real distance between the two points, in metres:', input: true, placeholder: 'e.g. 12.5', okText: 'Set scale' });
    const m = parseFloat(String(val || '').replace(',', '.'));
    if (!(m > 0)) { setBgTool(null); return toast('Scale not changed'); }
    pushUndo();
    const u = (a.x - bg.x) * cs / bg.mpp, v = (a.y - bg.y) * cs / bg.mpp;   // first point in image pixels (kept fixed)
    bg.mpp = m / (dCells * cs / bg.mpp);
    bg.x = a.x - u * bg.mpp / cs; bg.y = a.y - v * bg.mpp / cs;
    setBgTool(null); refreshAll();
    const wm = bg.w * bg.mpp, hm = bg.h * bg.mpp;
    const fits = bg.x + wm / cs <= state.grid.cols + 0.5 && bg.y + hm / cs <= state.grid.rows + 0.5;
    toast(`Scale set: the plan is ${fmtM(wm)} × ${fmtM(hm)} m.` + (fits ? ' Paint the floor and draw the walls over it.' : ' It’s bigger than the drawing area, so click “Fit canvas”.'));
  }, 30);
}
function fitCanvasToPlan() {
  const bg = state.bg; if (!bg) return;
  const cs = state.grid.cellSize, gr = state.grid;
  if (bg.x < 0 || bg.y < 0) { pushUndo(); bg.x = Math.max(0, bg.x); bg.y = Math.max(0, bg.y); }
  const nc = Math.min(220, Math.max(gr.cols, Math.ceil(bg.x + bg.w * bg.mpp / cs))), nr = Math.min(220, Math.max(gr.rows, Math.ceil(bg.y + bg.h * bg.mpp / cs)));
  if (nc === gr.cols && nr === gr.rows) { refreshAll(); return toast('The drawing area already covers the plan'); }
  pushUndo();
  resizeGrid(nc, nr);
  toast(nc === 220 || nr === 220 ? 'The drawing area is now as big as it goes. Use a bigger cell size for a plan this large.' : `Drawing area grown to ${fmtM(nc * cs)} × ${fmtM(nr * cs)} m to cover the plan`);
}
function resizeGrid(nc, nr) {
  const gr = state.grid, { lines, paths } = gr;
  if (lines || paths) { gr.lines = []; gr.paths = []; layWalls(gr); }   // off the squares, and on again at the new size
  const cells = new Uint8Array(nc * nr), zones = new Uint8Array(nc * nr);
  for (let y = 0; y < Math.min(nr, gr.rows); y++) for (let x = 0; x < Math.min(nc, gr.cols); x++) { cells[y * nc + x] = gr.cells[y * gr.cols + x]; zones[y * nc + x] = gr.zones[y * gr.cols + x]; }
  state.grid = { cols: nc, rows: nr, cellSize: gr.cellSize, cells, zones };
  // a walkway with no part on the smaller drawing goes
  if (paths) state.grid.paths = paths.filter(p => pathSquares(p, state.grid).length);
  if (lines) state.grid.lines = lines;
  if (lines || paths) layWalls();
  // a bay that is partly off the smaller drawing is the squares that are left
  for (const z of state.zones) if (z.box) { const r = areaRound(z.box); if (r.x + r.w > nc || r.y + r.h > nr) delete z.box; }
  const lost = fitTraffic();
  const n = validateLayout(); fitZoom(); refreshAll();
  if (lost) toast(`${lost} traffic route${lost > 1 ? 's, barriers or areas were' : ', barrier or area was'} outside the smaller drawing and ${lost > 1 ? 'have' : 'has'} been removed. Ctrl+Z brings ${lost > 1 ? 'them' : 'it'} back.`);
  if (n) toast(`${n} object${n > 1 ? 's' : ''} went back to your objects list`);
}
function renderPlan() {
  const bg = state.bg;
  $('#planNone').classList.toggle('hidden', !!bg);
  $('#planCtl').classList.toggle('hidden', !bg);
  $('#btnPlanLoad').textContent = bg ? 'Replace…' : 'Load a picture…';
  if (!bg) return;
  $('#planOp').value = bg.opacity;
  $('#planShow').checked = ui.showPlan && bg.show !== false;
  const wEl = $('#planWm');
  if (document.activeElement !== wEl) wEl.value = (Math.round(bg.w * bg.mpp * 100) / 100);
  $('#planInfo').textContent = `Plan is ${fmtM(bg.w * bg.mpp)} × ${fmtM(bg.h * bg.mpp)} m on the current scale.`;
}
