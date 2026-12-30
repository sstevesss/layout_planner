/* ---------- when a search finds nothing: what is in the way, and what to do next ---------- */
// The settings that could be keeping things out, each as a change SPOTS can try (and a way to make it for real)
function causeTries(P) {
  const tries = [], cs = state.grid.cellSize;
  if (P.walk.k > 1) {
    const cells = v => v ? Math.max(1, Math.ceil(v / cs - 1e-9)) : 1;
    const v = [...AISLES].reverse().find(a => cells(a) < P.walk.k);
    if (v !== undefined) tries.push({ id: 'walk', kind: 'walk', v, patch: { k: cells(v) } });
  }
  const must = state.types.map((t, k) => k).filter(k => P.types[k].zoneMust && P.instances.some(i => i.t === k));
  must.slice(0, 3).forEach(t => tries.push({ id: 'zone' + t, kind: 'zone', types: [t], patch: { free: [t] } }));
  if (must.length > 1) tries.push({ id: 'zones', kind: 'zone', types: must, patch: { free: must } });
  const roomy = state.types.map((t, k) => k).filter(k => cleanClear(state.types[k].clear) && P.instances.some(i => i.t === k));
  roomy.slice(0, 3).forEach(t => tries.push({ id: 'room' + t, kind: 'room', types: [t], patch: { bare: [t] } }));
  if (roomy.length > 1) tries.push({ id: 'rooms', kind: 'room', types: roomy, patch: { bare: roomy } });
  // only pins people chose: building parts stay where they are
  const pins = P.instances.map((it, i) => i).filter(i => { const it = instById(P.ids[i]); return it && it.placed && it.pinned && !byHand(it); });
  pins.slice(0, 3).forEach(i => tries.push({ id: 'pin' + i, kind: 'pin', at: [i], patch: { unpin: [i] } }));
  if (pins.length > 1) tries.push({ id: 'pins', kind: 'pin', at: pins, patch: { unpin: pins } });
  if (state.grid.cells.includes(3)) tries.push({ id: 'paint', kind: 'paint', patch: { paint: true } });
  return tries;
}
function showNone(P, why, about) {
  if (about.stamp !== searchStamp()) return toast(STALE_SAY);
  const tries = causeTries(P), fix = id => tries.find(t => t.id === id);
  const N = { stamp: about.stamp, ids: P.ids, effort: about.effort, P,
    impossible: why.impossible.map(m => ({ ...m, fixes: m.fixes.map(fix) })), fixes: (why.fixes || []).map(fix), best: null };
  const b = why.best;
  if (b) {
    const map = {};
    P.ids.forEach((id, i) => { if (b.PL[i]) map[id] = foundAt(P.stood, id, b.X[i], b.Y[i], b.R[i]); });
    // only offer to look at it if it passes the same test as any other option, apart from what it leaves out
    const Q = { ...P, instances: P.instances.map((it, i) => b.PL[i] ? it : { ...it, placed: false, pinned: false }) };
    N.best = { n: b.n, total: b.total, left: b.left.map(i => P.ids[i]), map: resultValid(Q, b) ? map : null };
  }
  ui.none = N;
  renderNone();
  $('#persistent').scrollIntoView({ block: 'nearest' });
}
function clearNone() {
  if (!ui.none) return;
  ui.none = null;
  $('#persistent').classList.add('hidden');
  $('#persistent').textContent = '';
  if (ui.preview && ui.preview.kind === 'part') exitPreview(true);
}
const areaName = t => { const id = state.types[t] && state.types[t].zoneId, z = state.zones.find(z => z.id === id); return z ? z.name : 'its area'; };
function causeWords(m, N) {
  const name = kindOf(instById(N.ids[m.i])), t = N.P.instances[m.i].t, cs = state.grid.cellSize, ro = N.P.types[t].rots[0];
  const width = N.P.walk.k > 1 ? ` at least ${fmtM(N.P.walk.k * cs)} m wide` : '';
  return {
    bigger: `${name} is ${fmtM(ro.w * cs)} × ${fmtM(ro.h * cs)} m, which is bigger than the floor either way round.`,
    floor: `There is no clear patch of floor big enough for ${name}.`,
    zone: `${name} must stay inside ‘${areaName(t)}’, and there is no room for it there.`,
    wall: `${name} must have one side against a wall, and no stretch of wall has room for it.`,
    access: `There is nowhere ${name} can go with room left for its working space.`,
    room: `There is nowhere ${name} can go with ${roomShort(state.types[t].clear)} kept clear.`,
    reach: `Nobody could get to ${name}: there is no way to it${width}.`,
    fixed: `Pinned objects and building parts take up every spot where ${name} could go.`,
  }[m.why] || `There is nowhere ${name} can go as things stand.`;
}
// What was tried and did work. `all` = everything fits with it, otherwise just the one object has a spot
function fixWords(f, N, all) {
  const then = all ? 'a layout with everything in was found' : 'there is a spot for it';
  const who = f.at && f.at.map(i => nameOf(instById(N.ids[i]))).join(', ');
  if (f.kind === 'walk') return `With ${f.v ? `a walkway width of ${fmtM(f.v)} m` : 'no minimum walkway width'} instead of ${fmtM(N.P.walk.k * state.grid.cellSize)} m, ${then}. The width is set with the floor, under Walking, once Advanced is chosen in the Menu.`;
  if (f.kind === 'zone') return `If ${f.types.map(t => `${state.types[t].name} may go outside ‘${areaName(t)}’`).join(' and ')}, ${then}.`;
  if (f.kind === 'room') return `Without the space to keep clear around ${f.types.map(t => state.types[t].name).join(' and ')}, ${then}. A smaller space may be enough.`;
  if (f.kind === 'pin') return `With ${who} unpinned, ${then}.`;
  return `If objects may stand on the floor painted keep clear, ${then}.`;
}
function fixButton(f, N) {
  if (f.kind === 'walk') return [f.v ? `Use ${fmtM(f.v)} m and search again` : 'Drop the minimum width and search again', () => changeAndSearch(() => { state.settings.aisle = f.v; })];
  if (f.kind === 'zone') return [f.types.length > 1 ? 'Let them go outside and search again' : `Let ${state.types[f.types[0]].name} go outside and search again`,
    () => changeAndSearch(() => f.types.forEach(t => { state.types[t].zoneStrict = false; }))];
  // how much less is for the person to say, so this opens it rather than changing it
  if (f.kind === 'room') return [`Change the space ${state.types[f.types[0]].name} needs`, () => editScope(N.ids[N.P.instances.findIndex(i => i.t === f.types[0])])];
  if (f.kind === 'pin') return [`Unpin ${f.at.length > 1 ? 'them' : nameOf(instById(N.ids[f.at[0]]))} and search again`,
    () => changeAndSearch(() => f.at.forEach(i => { instById(N.ids[i]).pinned = false; }))];
  return ['Go to the floor painting', () => goStep(1)];
}
function changeAndSearch(change) {
  pushUndo();
  change();
  clearNone();
  refreshAll();
  startOptimise();
}
function leaveOut(id) {
  const name = nameOf(instById(id));
  toast(`${name} is put aside and left out of the search. Undo brings it back.`);
  changeAndSearch(() => { instById(id).placed = false; state.settings.leftOut = leftOut().concat(id); });
}
function renderNone() {
  const N = ui.none, el = $('#persistent'), buttons = [], lines = [];
  const stuck = N.impossible, best = N.best;
  if (stuck.length) {
    for (const m of stuck.slice(0, 4)) lines.push(causeWords(m, N) + (m.fixes.length ? ' ' + fixWords(m.fixes[0], N, false) : ''));
    if (stuck.length > 4) lines.push(`${stuck.length - 4} more can’t go anywhere either.`);
    lines.push('Trying longer will not help with this.');
  } else if (best && best.left.length) {
    lines.push(`The best try got ${best.n} of ${best.total} in. It could not fit: ${listNames(best.left.map(instById))}.`);
    for (const f of N.fixes) lines.push(fixWords(f, N, true));
    if (!N.fixes.length) lines.push('The floor looks too full or too broken up for all of it.');
    lines.push('Not finding a layout is not proof that there is none.');
  } else {
    lines.push('A second look did find room for everything. It has not been improved for walking or space.');
  }
  if (N.P.routeSquares) lines.push(`No object is put on ${keptWords()} (see the traffic plan).`);
  if (!stuck.length && N.effort !== 'thorough') buttons.push(['Try for longer', () => { ui.effortOnce = 'thorough'; clearNone(); startOptimise(); }]);
  if (best && best.map && best.left.length <= Math.max(2, Math.ceil(best.total / 4)))
    buttons.push([best.left.length ? `Look at the one with ${best.n} of ${best.total}` : 'Look at it', previewPart]);
  for (const f of stuck.length ? stuck.flatMap(m => m.fixes).slice(0, 2) : N.fixes) buttons.push(fixButton(f, N));
  // the objects in question: one of each name, the first two
  const about = (stuck.length ? stuck.map(m => N.ids[m.i]) : best ? best.left : []).map(instById);
  for (const it of about.filter((it, k) => about.findIndex(o => kindOf(o) === kindOf(it)) === k).slice(0, 2)) {
    const many = state.instances.filter(i => i.typeId === it.typeId).length > 1;
    buttons.push([`Leave out ${many ? 'one ' : ''}${kindOf(it)}`, () => leaveOut(it.id)]);
    if (it.placed) buttons.push([`Show ${nameOf(it)}`, () => focusItem(it.id)]);
    else if (stuck.length && !stuck.some(m => m.fixes.some(f => f.kind === 'room'))) buttons.push([`Change ${nameOf(it)}`, () => editScope(it.id)]);
  }
  el.innerHTML = `<p><b>No layout found with everything in.</b></p>` + lines.map(t => `<p>${esc(t)}</p>`).join('') + '<div class="row"></div>';
  const row = el.querySelector('.row');
  for (const [label, act] of buttons) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn sm';
    b.textContent = label;
    b.onclick = act;
    row.appendChild(b);
  }
  el.classList.remove('hidden');
}
/* ---------- looking at, and using, the layout that leaves some things out ---------- */
function previewPart() {
  const b = ui.none && ui.none.best;
  if (!b || !b.map) return;
  if (ui.bgTool) setBgTool(null);
  ui.preview = { kind: 'part', map: b.map };
  ui.selected = null; ui.placing = null; selection.clear();
  $('#pvApply').textContent = 'Use this layout';
  $('#previewText').innerHTML = b.left.length
    ? `Looking at a layout that leaves things out: <b>${b.n} of ${b.total} placed</b>. Left out: ${esc(listNames(b.left.map(instById)))}.`
    : `Looking at a layout with <b>everything placed</b>.`;
  $('#previewBanner').classList.toggle('part', !!b.left.length);
  $('#previewBanner').classList.remove('hidden');
  updateSelTools(); renderPlaceNote(); renderSnapshots(); scheduleEval(); render();
}
function applyPart() {
  if (!ui.none || ui.none.stamp !== searchStamp()) { exitPreview(); return toast(STALE_SAY); }
  const { map, left } = ui.none.best, ids = ui.none.ids;
  pushUndo();
    if (Object.keys(currentMap()).length && !state.snapshots.some(sn => sameAsNow(sn)))
    saveSnapshot('Before optimise ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), true);
  for (const id of ids) {
    const it = instById(id);
    if (map[id]) { it.placed = true; putAt(it, map[id].x, map[id].y, map[id].r, map[id].m || null); }
    else it.placed = false;
  }
  exitPreview(true);
  ui.addNote = left.length ? { ids: left.slice() } : null;
  selection.clear();
  clearNone();
  refreshAll();
  toast('This is now your layout. Undo brings the old one back.');
}
