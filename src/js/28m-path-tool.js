/* ===================== DRAWING AND CHANGING WALKWAYS =====================
   Paint floor > Draw a walkway: click where it starts, click each turn, and finish with a double click, Enter or Done. What is drawn is a
   line with a true width in metres (20e-paths.js). A click on one chooses it: its round points can be dragged, the faint one midway along
   each run puts in another, and a right click on a point takes it away. Pulled anywhere else, all of it moves.
   While drawing, wt.on and wt.path are set, so that everything that keeps out of the way of the wall tool does so here as well. The chosen
   one is ui.wall, as a wall is. The pointer and keys come by way of wireWalls() in 28d-wall-tool.js */
// pts: the points clicked so far. to: where the pointer has the next. at: the point chosen, by its number. wide: how wide the next one is
const pathTool = { pts: [], to: null, typed: '', way: null, down: null, drag: null, at: null, wide: PATH_WIDE, ended: false, labels: [] };
const pathPicked = () => (ui.mode === 'arrange' && !ui.preview && !ui.placing && ui.wall && pathById(ui.wall)) || null;
const pathDrawing = () => wt.on && !!wt.path;
const pathFree = () => !ns.hand && ui.mode === 'arrange' && !ui.preview && !ui.placing && !ui.picking && !ui.bgTool && !bay.on && !mv.id && !editing();

/* ---------- where a point goes ---------- */
/* Onto the middle of a door, a point of another walkway or along its middle, with the side against a wall that is near, or by whole squares from `from`, so that
   what was in line stays in line. w: how wide it is. not: the ones being changed */
function pathPoint(p, alt, w, from = [0, 0], not = []) {
  const mm = q => q.map(v => Math.round(v * 1000) / 1000);
  if (freely(alt)) return { at: mm(p) };
  const cs = state.grid.cellSize, near = 12 / ui.px * cs, rest = walkPaths().filter(o => !not.includes(o));
  const door = doorNear(p, near);
  if (door) return { at: sixths(door.at), on: 'door' };
  // the point of a round corner is off the walkway, so there it is the bend itself
  const end = rest.flatMap(o => { const c = pathCorners(o); return o.pts.filter((q, i) => !c.get(i)?.bend); }).filter(q => farApart(q, p) <= near).sort((q, r) => farApart(q, p) - farApart(r, p))[0];
  if (end) return { at: end.slice(), on: 'end' };
  const step = (v, k) => Math.round((from[k] + Math.round((v - from[k]) / cs) * cs) * 1e6) / 1e6, at = p.map(step);
  const on = rest.map(o => ({ o, ...nearPath(o, p) })).filter(q => q.d <= near).sort((q, r) => q.d - r.d)[0];
  if (on) {
    const flat = on.run === undefined ? undefined : [0, 1].find(k => Math.abs(on.u[k]) > 1 - 1e-9), r = flat !== undefined && pathRuns(on.o)[on.run];   // square to the page: in line with where it came from
    return { at: mm(r ? [0, 1].map(k => (k === flat ? between(at[k], Math.min(r.a[k], r.b[k]), Math.max(r.a[k], r.b[k])) : r.a[k])) : on.at), on: 'path' };
  }
  // up against a wall, or into the corner of two
  const by = wallLines().map(l => ({ l, ...alongLine(l, p) })).filter(q => q.s > -w && q.s < q.n + w).map(q => ({ ...q, off: Math.abs(q.side) - q.l.t / 2 - w / 2 })).filter(q => Math.abs(q.off) <= near).sort((q, r) => Math.abs(q.off) - Math.abs(r.off));
  if (!by.length) return { at };
  const normal = q => { const d = Math.sign(q.side) || 1; return [-(q.l.b[1] - q.l.a[1]) / q.n * d, (q.l.b[0] - q.l.a[0]) / q.n * d]; }, n = normal(by[0]), u = [n[1], -n[0]];
  const flush = [p[0] - n[0] * by[0].off, p[1] - n[1] * by[0].off], other = by.find(q => Math.abs(normal(q)[0] * n[0] + normal(q)[1] * n[1]) < 1e-3);
  if (other) { const m = normal(other); return { at: mm([flush[0] - m[0] * other.off, flush[1] - m[1] * other.off]), on: 'wall' }; }
  const flat = [0, 1].find(k => Math.abs(u[k]) > 1 - 1e-9);
  return { at: mm(flat === undefined ? flush : [0, 1].map(k => (k === flat ? at[k] : flush[k]))), on: 'wall' };
}
const pathClose = (a, b, e, most = 9) => farApart(a, b) <= (e?.pointerType === 'touch' ? 16 : most) / ui.px * state.grid.cellSize;

/* ---------- the tool ---------- */
function startPath() {
  if (ui.preview) exitPreview();
  if (ui.placing) stopPlacing();
  closeBayCard(); deselect(); setMode('arrange');
  closeSide();   // the floor needs the room
  if (wt.on) stopWall();
  showSwitch('#optWalk');
  wt.on = wt.path = true; wt.guide = false; wt.from = wt.to = wt.down = wt.box = null; ui.wall = ui.guide = ui.building = null;
  pathTool.pts = []; pathTool.to = pathTool.way = pathTool.down = pathTool.at = null; pathTool.typed = '';
  cv.style.cursor = 'crosshair'; updateSelTools(); drawStrip(); render();
}
// where the pointer has the next point: that far from the last when a length has been typed
function pathTo(e) {
  const { pts, typed } = pathTool, last = pts[pts.length - 1], raw = onFloorOf(metresAt(e));
  if (pts.length > 2 && !freely(e.altKey) && pathClose(raw, pts[0], e, 12)) return { at: pts[0].slice(), on: 'end' };
  const p = pathPoint(raw, e.altKey, pathTool.wide, last), n = last ? farApart(p.at, last) : 0;
  if (n > 1e-6) pathTool.way = [0, 1].map(k => (p.at[k] - last[k]) / n);
  return pathTyped(typed) || p;
}
function pathTyped(typed) {
  const { pts, way } = pathTool, last = pts[pts.length - 1], m = metresTyped(typed);
  return m && last && way ? { at: onFloorOf(last.map((v, k) => Math.round((v + way[k] * m) * 1e6) / 1e6)) } : null;
}
function addPathPoint(at) {
  const { pts } = pathTool, last = pts[pts.length - 1];
  if (last && farApart(at, last) < PATH_SHORT) return false;
  pts.push(at.slice());
  pathTool.typed = ''; pathTool.way = null;
  if (pts.length > 3 && sameEnd(at, pts[0])) finishPath(); else updateSelTools();
  return true;
}
function pathDown(e) {
  const { pts } = pathTool, last = pts[pts.length - 1], p = pathTo(e);
  // the last point again, as a double click is: that is all of it
  if (pts.length > 1 && !pathTool.typed && (sameEnd(p.at, last) || pathClose(metresAt(e), last, e, 5))) return finishPath();
  pathTool.to = p;
  pathTool.down = { x: e.clientX, y: e.clientY, first: !pts.length };
  addPathPoint(p.at);
  render();
}
function pathNext(e) { pathTool.to = pathTo(e); cv.style.cursor = 'crosshair'; render(); }
function finishPath(pts = pathTool.pts) {
  if (pts.length < 2) return stopWall();
  pushUndo();
  const p = squareEnds({ id: uid(), pts, w: pathTool.wide }), g = state.grid;
  g.paths = [...walkPaths(), p];
  pathTool.pts = []; pathTool.to = pathTool.down = null; pathTool.ended = true;
  stopWall();
  ui.wall = p.id;
  wallsChanged();
  const off = pathSquares(p, g).filter(k => floorUnder(k) === 0).length;
  if (off) toast('Part of this walkway is where there is no floor, so nobody is counted as walking there');
}
// Esc: nothing is kept, unless it is asked for
function leavePath() {
  const { pts } = pathTool, was = state;
  pathTool.pts = []; pathTool.to = pathTool.down = null; stopWall();
  if (pts.length > 1) toastAct('The walkway was not finished, so it is not there.', 'Keep it', () => { if (state === was) finishPath(pts); });
}

/* ---------- changing one ---------- */
const pathMids = p => p.pts.slice(1).map((b, i) => [(p.pts[i][0] + b[0]) / 2, (p.pts[i][1] + b[1]) / 2]);
// the point of the chosen one near here: { i }, or { mid } for the one midway along run `mid`
function pathGrip(p, at, e) {
  const n = pathLoops(p) ? p.pts.length - 1 : p.pts.length, i = p.pts.slice(0, n).findIndex(q => pathClose(q, at, e));
  if (i >= 0) return { i };
  const mid = pathMids(p).findIndex((q, k) => farApart(p.pts[k], p.pts[k + 1]) / state.grid.cellSize * ui.px > 50 && pathClose(q, at, e));
  return mid >= 0 ? { mid } : null;
}
const onPath = (p, at) => { const e = 3 / ui.px * state.grid.cellSize; return pathPieces(p, state.grid, Math.min(0, p.w / 2 - Math.max(p.w / 2, e))).some(P => inShape(P, ...at.map(v => v / state.grid.cellSize))); };
const pathAtPoint = at => (ui.showWalk ? walkPaths().findLast(p => onPath(p, at)) || null : null);
// a loop has its first point twice
function setPathPoint(p, i, at) { const n = p.pts.length - 1, loop = pathLoops(p); p.pts[i] = at.slice(); if (loop && !i) p.pts[n] = at.slice(); if (loop && i === n) p.pts[0] = at.slice(); }
const putPathPoint = (p, i, at) => { const rows = pathRows(p); rows.splice(i, 0, { at: at.slice() }); setPathRows(p, rows); };
function takePathPoint(p, i) {
  if (p.pts.length < 3) return toast('A walkway needs two points. Remove takes all of it away');
  pushUndo();
  changePath(p, () => dropPathRow(p, i), true);
  pathTool.at = null;
  wallsChanged();
}
function dropPathRow(p, i) {
  const rows = pathRows(p), n = rows.length - 1;
  if (pathLoops(p)) { const left = [...rows.slice(i % n + 1, n), ...rows.slice(0, i % n)]; setPathRows(p, left.length > 2 ? [...left, { at: left[0].at.slice() }] : left); }
  else { rows.splice(i, 1); setPathRows(p, rows); }
}
function newPathPoint(p, i, at) { pushUndo(); changePath(p, () => putPathPoint(p, i, at), true); pathTool.at = i; wallsChanged(); }
const pathAsIt = p => ({ ...p, pts: p.pts.map(q => q.slice()), sharp: p.sharp && p.sharp.slice() });

// held while dragging: what is joined at the point that is pulled, or to all of it, stays where it is. Ctrl as with walls, Alt as for everything
const pathApart = e => e.altKey || e.ctrlKey || e.metaKey;
function pathHeld(e) {
  const p = pathPicked(), at = metresAt(e);
  if (!p) return false;
  const grip = pathGrip(p, at, e);
  if (!grip && (instanceAt(cellAt(e)) || wallAtPoint(at) || !onPath(p, at))) { pathTool.at = null; return false; }
  cv.setPointerCapture?.(e.pointerId); document.activeElement?.blur?.();
  pathTool.drag = { p, ...grip, all: !grip, at, from: [e.clientX, e.clientY], was: pathAsIt(p), moved: false };
  return true;
}
function pathMoved(e) {
  const d = pathTool.drag;
  if (!d) {   // which way the pointer looks over one
    if (e.buttons || e.target !== cv || !pathFree() || !walkPaths().length) return false;
    const p = pathPicked(), at = metresAt(e), grip = p && pathGrip(p, at, e), hit = grip ? p : !instanceAt(cellAt(e)) && !wallAtPoint(at) && (p && onPath(p, at) ? p : pathAtPoint(at));
    if (!hit) return false;
    cv.style.cursor = grip ? 'crosshair' : hit === p ? 'move' : 'pointer';
    return true;
  }
  if (!d.moved && Math.hypot(e.clientX - d.from[0], e.clientY - d.from[1]) < 4) return true;
  const { p } = d, at = metresAt(e);
  if (!d.moved) {
    d.moved = true; d.entry = undoEntry();
    if (d.mid !== undefined) { d.i = d.mid + 1; changePath(p, () => putPathPoint(p, d.i, pathMids(p)[d.mid]), true); }
    d.held = joinedTo(p); d.slide = d.all ? pathAnchors(p) : [];   // what is joined goes along
    pathTool.at = d.all ? null : d.i;
  }
  if (d.all) {
    const g = state.grid, cs = g.cellSize, size = [g.cols * cs, g.rows * cs], by = [0, 1].map(k => {
      const v = at[k] - d.at[k], on = d.was.pts.map(q => q[k]);
      return between(freely(e.altKey) ? v : Math.round(v / cs) * cs, Math.min(0, -Math.min(...on)), Math.max(0, size[k] - Math.max(...on)));
    });
    const from = p.pts;
    p.pts = d.was.pts.map(q => q.map((v, k) => Math.round((v + by[k]) * 1e6) / 1e6));
    if (!pathApart(e)) { for (const { i, t } of d.slide) setPathPoint(p, i, nearPath(t, p.pts[i]).at); if (tooShort(p) && !tooShort(d.was)) p.pts = from; }
  } else {
    const n = p.pts.length - 1, loop = pathLoops(p), next = [d.i ? p.pts[d.i - 1] : loop && p.pts[n - 1], p.pts[d.i + 1]].filter(Boolean);
    const to = pathPoint(onFloorOf(at), e.altKey, p.w, next[0], [p, ...(pathApart(e) ? [] : d.held.was.keys())]).at;
    if (next.every(q => farApart(q, to) >= PATH_SHORT)) setPathPoint(p, d.i, to);
  }
  const own = d.all ? null : d.mid !== undefined ? pathMids(d.was)[d.mid] : d.was.pts[d.i];
  bringJoined(d.held, j => pathApart(e) && j.t === p && (!own || sameEnd(j.at, own)));
  layWalls(); markBase(); updateSelTools(); render();
  return true;
}
function pathLetGo(e) {
  const d = pathTool.drag;
  if (pathDrawing()) {
    const down = pathTool.down;
    pathTool.down = null;
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) >= 5) { addPathPoint(pathTo(e).at); if (down.first) finishPath(); }   // dragged out: one run
    render();
    return true;
  }
  if (!d) return false;
  pathTool.drag = null;
  if (d.moved) { pushUndoEntry(d.entry); if (!d.all && isPathEnd(d.p, d.i)) { const n = d.p.pts.length; changePath(d.p, () => squareEnds(d.p), true); if (d.i) pathTool.at = d.i + d.p.pts.length - n; } wallsChanged(); }
  else if (d.mid !== undefined) newPathPoint(d.p, d.mid + 1, pathMids(d.p)[d.mid]);
  else { pathTool.at = d.all ? null : d.i; updateSelTools(); render(); }
  return true;
}
function pathDragBack() {
  const d = pathTool.drag;
  if (!d) return false;
  pathTool.drag = null; pathTool.at = null;
  Object.keys(d.was).forEach(k => { d.p[k] = d.was[k]; });
  if (d.held) d.held.was.forEach((w, o) => Object.assign(o, w));
  layWalls(); markBase(); updateSelTools(); render();
  return true;
}
function pathClicked(at) {
  const p = pathAtPoint(at);
  if (!p) return false;
  deselect(); ui.wall = p.id; pathTool.at = null; updateSelTools(); render();
  return true;
}
function pathKey(e) {
  const t = pathTool, k = e.key;
  if (pathDrawing()) {
    if (k === 'Escape') { if (t.typed) t.typed = ''; else leavePath(); }
    else if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z' && t.pts.length) t.pts.pop();
    else if (e.ctrlKey || e.metaKey || e.altKey) return false;
    else if (k === 'Enter') { const p = pathTyped(t.typed); if (p) { addPathPoint(p.at); t.to = null; } else finishPath(); }
    else if (k === 'Backspace') { if (t.typed) t.typed = t.typed.slice(0, -1); else t.pts.pop(); }
    else if (/^[0-9.,]$/.test(k) && t.pts.length) t.typed += k;
    else return false;
    if (pathDrawing()) { t.to = pathTyped(t.typed) || t.to; updateSelTools(); render(); }
    return true;
  }
  const p = pathPicked();
  if (!p) return false;
  if (k === 'Escape') { if (!pathDragBack()) { if (t.at !== null) { t.at = null; updateSelTools(); render(); } else PATH_ACTS.deselect(); } return true; }
  if ((k !== 'Delete' && k !== 'Backspace') || t.drag) return false;
  if (pathPointAt(p) !== null && p.pts.length > 2) takePathPoint(p, t.at); else PATH_ACTS.delete();
  return true;
}
// the chosen point, if it is still there
const pathPointAt = p => (pathTool.at !== null && pathTool.at < p.pts.length ? pathTool.at : null);

/* ---------- the bars ---------- */
const PATH_ACTS = {
  done() { finishPath(); },
  stop() { leavePath(); },
  async width() {
    const { id, w } = pathPicked(), m = metresTyped(await dialog({ title: 'Width of the walkway', msg: 'Width in metres:', input: true, value: fmtM(w), okText: 'Set width' })), p = pathById(id);
    if (!m || !p || m === w) return;
    if (m < PATH_THIN || m > PATH_BROAD) return toast(`A walkway is from ${PATH_THIN} to ${PATH_BROAD} m wide`);
    pushUndo(); changePath(p, () => { p.w = pathTool.wide = m; }); wallsChanged();
  },
  // the corner chosen, or all of them
  sharp() {
    const p = pathPicked(), { on, make } = pathBends(p), rows = pathRows(p);
    if (!on.length) return;
    pushUndo(); changePath(p, () => { on.forEach(i => { rows[i].sharp = make; }); setPathRows(p, rows); }); wallsChanged();
  },
  // the end chosen comes back until it is clear of what it is joined to
  detach() {
    const p = pathPicked(), i = pathPointAt(p), others = joinedHere(p, i), back = others.length ? clearOf(p, i, others) : null;
    if (!others.length) return;
    if (back === null) return toast('This walkway is too short to take off here. Hold Ctrl and drag its end away');
    const [a, b] = [p.pts[i], p.pts[i ? i - 1 : 1]], n = farApart(a, b);
    pushUndo(); setPathPoint(p, i, a.map((v, k) => Math.round((v + (b[k] - v) * back / n) * 1000) / 1000)); wallsChanged();
    toast('Detached. Drag its end back on to a walkway to join it again');
  },
  unpoint() { const p = pathPicked(), i = pathPointAt(p); if (i !== null) takePathPoint(p, i); },
  delete() {
    const p = pathPicked();
    pushUndo();
    state.grid.paths = walkPaths().filter(o => o !== p); ui.wall = null; pathTool.at = null;
    wallsChanged(); toast('Walkway taken away. Undo brings it back');
  },
  deselect() { ui.wall = null; pathTool.at = null; updateSelTools(); render(); },
};
// which corners a click makes sharp, or round
function pathBends(p) {
  const all = [...pathCorners(p).keys()].filter(i => !(i && i === p.pts.length - 1)), i = pathPointAt(p), on = i !== null && all.includes(i) ? [i] : all;
  return { on, one: on.length === 1, make: on.some(k => !(p.sharp || []).includes(k)) };
}
// [action, icon, words, tooltip, why not], four at most
function pathActs(p) {
  const i = pathPointAt(p), { on, one, make } = pathBends(p), all = one ? '' : 's';
  return [['width', 'ruler', `${fmtM(p.w)} m wide`, 'Type how wide it is'],
    ...(joinedHere(p, i).length ? [['detach', 'detach', 'Detach', 'Take this end off the walkway it is joined to. Or hold Ctrl and drag it']] : [['sharp', make ? 'waysharp' : 'waybend', `${make ? 'Sharp' : 'Round'} corner${all}`, make ? 'Turn sharply here, with no bend' : 'Bend gently, as far as there is room', !on.length && 'A straight walkway has no corners']]),
    ['unpoint', 'minus', 'Remove point', 'Take this point away (Delete, or right-click a point)', p.pts.length < 3 ? 'A walkway needs its two ends' : i === null && 'Click one of its points first'],
    ['delete', 'trash', 'Remove', 'Take this walkway away. Undo brings it back']];
}
const nearPathActs = () => (pathTool.drag ? [] : pathActs(pathPicked()).map(a => ['k', ...a]));
function nearPathShapes(px) {
  const p = pathPicked(), k = px / state.grid.cellSize, runs = pathRuns(p), on = q => q.map(v => v * k), dot = (q, r = 10) => boxRound(q[0] * k, q[1] * k, q[0] * k, q[1] * k, r), i = pathPointAt(p);
  const beside = runs.map(r => dot([(r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2], p.w / 2 * k + 14));
  // the buttons come up by the point that was clicked, even where they lie over some of the walkway
  const by = i !== null ? [dot(p.pts[i], p.w / 2 * k + 8), dot(p.pts[i], p.w / 2 * k + 40)] : [...beside, ...p.pts.map(q => dot(q, p.w / 2 * k + 14))];
  return { own: [...runs.map(r => ({ a: on(r.a), b: on(r.b), r: p.w / 2 * k + 3 })), ...p.pts.map(q => dot(q)), ...pathTool.labels.map(b => boxRound(b.x, b.y, b.x + b.w, b.y + b.h, 3))], by };
}
function pathBar(el) {
  const b = ([a, i, words, tip, no]) => `<button class="b" type="button" data-k="${a}" title="${no || tip}"${no ? ' aria-disabled="true"' : ''}>${icon(i)}<span>${words}</span></button>`;
  if (pathDrawing()) {
    const n = pathTool.pts.length;
    el.innerHTML = `<span class="name">Walkway</span><span class="hint">${n ? `Click each turn. ${n > 1 ? 'Double-click or Done to finish.' : 'Type a number for an exact length.'}` : 'Click where it starts, then each turn.'} Esc leaves.</span>` + (n > 1 ? b(['done', 'check', 'Done', 'Finish the walkway here (Enter)']) : '');
    return true;
  }
  const p = pathPicked();
  if (!p) return false;
  el.innerHTML = '<span class="name">Walkway</span>' + pathActs(p).map(b).join('') + b(['deselect', 'x', 'Deselect', 'Select nothing (Esc)']);
  return true;
}

/* ---------- drawn over the floor ---------- */
// the two sides of it, as lines to draw round what is chosen, in metres
function pathSides(p) {
  const h = p.w / 2, corners = pathCorners(p), runs = pathRuns(p, corners), loop = pathLoops(p), n = p.pts.length - 1;
  return [-1, 1].map(k => {
    const line = [], in_ = q => (q && !q.bend && q.side === k && q.turn < 2.4 ? h * Math.tan(q.turn / 2) : 0);   // on the inner side two runs are cut where they cross
    runs.forEach((r, i) => {
      const q = corners.get(i + 1), at = s => [r.a[0] + r.u[0] * s - r.u[1] * h * k, r.a[1] + r.u[1] * s + r.u[0] * h * k];
      line.push(at(Math.min(r.long, in_(corners.get(i)))), at(Math.max(0, r.long - in_(q))));
      if (q && (i + 1 < n || loop)) line.push(...(q.bend ? cornerArc(q, k * h) : cornerSide(q, k, h)));
    });
    return line;
  });
}
function cornerSide(q, k, h) {
  const { c, u, turn, side } = q;
  if (k === side) return [];
  if (turn <= 1.75) return [cornerPieces(q, h)[0][2]];
  const from = Math.atan2(u[0] * k, -u[1] * k);
  return Array.from({ length: 13 }, (_, i) => [c[0] + h * Math.cos(from + side * turn * i / 12), c[1] + h * Math.sin(from + side * turn * i / 12)]);
}
function pathSays(px, a, b, w, words) {
  const k = px / state.grid.cellSize, n = farApart(a, b) || 1, long = n * k;
  g.font = '600 12px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const wide = g.measureText(words).width + 12;
  if (long < 46) return;
  let u = [(b[1] - a[1]) / n, -(b[0] - a[0]) / n];   // above it, or right of it
  if (u[1] > 1e-6 || (Math.abs(u[1]) <= 1e-6 && u[0] < 0)) u = u.map(v => -v);
  const mid = [(a[0] + b[0]) / 2 * k, (a[1] + b[1]) / 2 * k], far = w / 2 * k + 6 + Math.abs(u[0]) * wide / 2 + Math.abs(u[1]) * 10, W = state.grid.cols * px, H = state.grid.rows * px;
  let x = mid[0] + u[0] * far, y = mid[1] + u[1] * far;
  if (x + wide / 2 > W || y - 10 < 0) { x = mid[0] - u[0] * far; y = mid[1] - u[1] * far; }
  g.fillStyle = '#1e3a8a'; g.beginPath(); g.roundRect(x - wide / 2, y - 10, wide, 20, 5); g.fill(); g.fillStyle = '#fff'; g.fillText(words, x, y);
  pathTool.labels.push({ x: x - wide / 2, y: y - 10, w: wide, h: 20 });
}
function drawPathMarks(px) {
  const k = px / state.grid.cellSize, on = q => q.map(v => v * k), p = pathPicked(), blue = '#2563eb', t = pathTool;
  const line = L => { g.beginPath(); L.forEach((q, i) => (i ? g.lineTo(...on(q)) : g.moveTo(...on(q)))); g.stroke(); };
  const dot = (q, r, full) => { g.beginPath(); g.arc(...on(q), r, 0, Math.PI * 2); g.fillStyle = full ? blue : '#fff'; g.fill(); g.strokeStyle = full ? '#fff' : blue; g.lineWidth = 2; g.stroke(); };
  t.labels = [];
  g.save();
  g.lineJoin = 'round';
  if (pathDrawing()) {
    const pts = [...t.pts, ...(t.to && !(t.pts.length && farApart(t.to.at, t.pts[t.pts.length - 1]) < 1e-6) ? [t.to.at] : [])], ghost = squareEnds({ id: '', pts: pts.slice(), w: t.wide });
    if (pts.length > 1) {
      g.globalAlpha = 0.45; fillPieces(pathPieces(ghost), px, PATH_EDGE); g.globalAlpha = 1;
      g.strokeStyle = blue; g.lineWidth = 1.5; pathSides(ghost).forEach(line);
      ghost.pts.slice(1).forEach((b, i) => pathSays(px, ghost.pts[i], b, t.wide, t.typed && i === ghost.pts.length - 2 && t.to ? `${t.typed} m, then Enter` : `${fmtM(farApart(ghost.pts[i], b))} m`));
    } else if (t.to) { g.globalAlpha = 0.45; g.fillStyle = PATH_EDGE; g.beginPath(); g.arc(...on(t.to.at), t.wide / 2 * k, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; }   // how wide it is going to be
    t.pts.forEach(q => dot(q, 4, true));
    if (t.to) dot(t.to.at, 5, !!t.to.on);
  } else if (p) {
    g.strokeStyle = blue; g.lineWidth = 2; pathSides(p).forEach(line);
    g.globalAlpha = 0.6; g.lineWidth = 1; g.setLineDash([4, 4]); line(p.pts); g.setLineDash([]); g.globalAlpha = 1;
    p.pts.slice(1).forEach((b, i) => pathSays(px, p.pts[i], b, p.w, `${fmtM(farApart(p.pts[i], b))} m`));
    if (!t.drag?.moved) { g.globalAlpha = 0.55; pathMids(p).forEach((q, i) => { if (farApart(p.pts[i], p.pts[i + 1]) * k > 50) dot(q, 4.5); }); g.globalAlpha = 1; }
    p.pts.forEach((q, i) => dot(q, i === pathPointAt(p) ? 7 : 6, i === pathPointAt(p)));
  }
  g.restore();
}

/* ---------- the rest of the pointer ---------- */
function wirePaths() {
  // the second click of the one that finished it is not a way into a bay or a building
  const swallow = e => { if (e.target === cv && (pathDrawing() || pathTool.ended)) { e.preventDefault(); e.stopImmediatePropagation(); } };
  window.addEventListener('pointerdown', () => { pathTool.ended = false; }, true);
  window.addEventListener('dblclick', swallow, true);
  window.addEventListener('click', swallow, true);
  window.addEventListener('pointercancel', () => { pathDragBack(); pathTool.down = null; }, true);
  $('#canvasWrap').addEventListener('contextmenu', e => {
    const p = e.target === cv && !wt.on && pathPicked(), at = p && metresAt(e), grip = p && pathGrip(p, at, e);
    if (!p || (!grip && !onPath(p, at))) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (grip && grip.i !== undefined) return takePathPoint(p, grip.i);
    const run = pathRuns(p).map((r, i) => ({ i, d: Math.abs(alongLine(r, at).side), ...alongLine(r, at) })).filter(r => r.s > 0 && r.s < r.n).sort((q, r) => q.d - r.d)[0];
    if (run) newPathPoint(p, run.i + 1, pointAlong(pathRuns(p)[run.i], run.s));
  }, true);
  $('#selTools').addEventListener('click', e => { const on = e.target.closest('[data-k]'), k = on?.dataset.k; if (on?.getAttribute('aria-disabled')) toast(on.title); else if (k && (pathDrawing() || pathPicked())) PATH_ACTS[k](); });
  $('#drawPath').addEventListener('click', startPath);
}
wirePaths();
