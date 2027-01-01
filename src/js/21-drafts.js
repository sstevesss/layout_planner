let selection = new Set(),
  lastPlaced = null,
  reviewIssues = [],
  editorInstance = null,
  loadingState = false,
  altHeld = false;
const clone = o => JSON.parse(JSON.stringify(o));
// A name the person gave. Otherwise the type's name, numbered when there is more than one of it
const nameOf = it => (it ? it.label || (typeById(it.typeId)?.name || 'Object') + unitNumber(it) : 'Object');
// The same without the number, for messages that count things of a kind ("2 × Bicycle")
const kindOf = it => it.label || typeOf(it).name;
// Numbers go in the order things were added, and are remembered so that removing one leaves the others alone.
// They are not saved: after a reload they count from 1 again
const unitNumbers = new Map();
function unitNumber(it) {
  const same = state.instances.filter(i => i.typeId === it.typeId), key = i => i.typeId + ':' + i.id;
  if (same.length < 2 || !same.some(i => i.id === it.id)) return '';
  let top = Math.max(0, ...same.map(i => unitNumbers.get(key(i)) || 0));
  for (const i of same) if (!unitNumbers.has(key(i))) unitNumbers.set(key(i), ++top);
  return ' ' + unitNumbers.get(key(it));
}
// What is written on an object: a given name anywhere, numbers only on screen in the Jobs step
function drawnName(it, onScreen) {
  if (it.label) return { name: it.label };
  return { num: onScreen && ui.step === 4 && typeById(it.typeId) ? unitNumber(it) : '' };
}
const typeOf = it => typeById(it.typeId);
const extraProps = t => ({
  layer: t.layer || 'contents',
  placement: t.placement || 'floor',
  passage: !!t.passage,
  defaultFixed: !!t.defaultFixed,
  clearancePurpose: t.clearancePurpose || 'Operator space',
  note: t.note || '',
  // only when set: saved layouts hold fingerprints made from this, and theirs must still match
  ...(cleanClear(t.clear) ? { clear: cleanClear(t.clear) } : {}),
});
function hideModal(id) {
  $('#' + id).classList.add('hidden');
}
function selectedItems() {
  return [...selection].map(instById).filter(Boolean);
}
function focusItem(id) {
  const it = instById(id);
  if (!it) return;
  if (ui.preview) exitPreview(true);
  setMode('arrange');
  ui.selected = id;
  selection = new Set([id]);
  
  if (!it.placed) {
    if ($('#stage').offsetParent) $('#stage').scrollIntoView({ block: 'nearest' });
    else toast(`${nameOf(it)} is under Things, On this plan.`);
  } else {
    const r = getRots(typeOf(it))[it.r];
    showSpot((it.x + r.w / 2) * ui.px, (it.y + r.h / 2) * ui.px);
  }
  updateSelTools();
  render();
}
// is every square of this opening on a wall?
function inWallAt(id, x, y, r) {
  const g = state.grid;
  return getRots(typeOf(instById(id)))[r].cells.every(([dx, dy]) => x + dx >= 0 && y + dy >= 0 && x + dx < g.cols && y + dy < g.rows && g.cells[(y + dy) * g.cols + x + dx] === 2);
}
// The closest place, within about 1.2 m (two squares on coarse grids), where the whole of a door or window is in wall. It turns to suit
// the wall, with the side it is used from on the floor rather than outside. On its way from the list it also catches
// from 48 pixels off, however far out the drawing is zoomed
function nearestWall(t, x, y, r) {
  const g = state.grid, rots = getRots(t), limit = Math.max(2, 1.2 / g.cellSize, carried ? 48 / ui.px : 0) + 0.5, reach = Math.ceil(limit), from = rots[r] || rots[0];
  const cx = x + from.w / 2, cy = y + from.h / 2;
  const at = (x, y) => (x >= 0 && y >= 0 && x < g.cols && y < g.rows ? g.cells[y * g.cols + x] : 0);
  let best = null;
  rots.forEach((ro, rr) => {
    const x0 = Math.round(cx - ro.w / 2), y0 = Math.round(cy - ro.h / 2);
    for (let yy = y0 - reach; yy <= y0 + reach; yy++)
      for (let xx = x0 - reach; xx <= x0 + reach; xx++) {
        if (!ro.cells.every(([dx, dy]) => at(xx + dx, yy + dy) === 2)) continue;
        const away = Math.abs(xx + ro.w / 2 - cx) + Math.abs(yy + ro.h / 2 - cy);
        if (away > limit) continue;
        let cost = away + (rr === r ? 0 : 0.3);
        if (ro.explicit) cost += 1000 * ro.access.filter(([dx, dy]) => { const v = at(xx + dx, yy + dy); return v === 0 || v === 2; }).length / ro.access.length;
        if (!best || cost < best.cost) best = { x: xx, y: yy, r: rr, cost };
      }
  });
  return best;
}
function snapDraft(id, x, y, r, bypass = false) {
  const it = instById(id),
    t = it && typeOf(it);
  if (!t) return { x, y, r };
  // not partly in a wall (Alt puts it exactly where it is held)
  const clear = (bx, by) => { if (bypass) return { x: bx, y: by, r }; const [dx, dy] = offWalls([{ it, x: bx, y: by, r }], x - bx, y - by); return { x: bx + dx, y: by + dy, r }; };
  if ((bypass || state.settings.snap === false) && t.placement === 'wall') return { x: Math.round(x), y: Math.round(y), r };
  if (bypass || state.settings.snap === false) return clear(Math.round(x), Math.round(y));
  if (t.placement === 'wall') {
    const best = nearestWall(t, x, y, r);
    if (best) return best;
  } else {
    // It lands on the nearest square. Zoomed far out a square is only a few pixels, so there edges also catch
    // within 5 pixels. Never back to where it came from: that would look as if it had been refused. Alt bypasses it
    const reach = Math.min(1, 5 / ui.px), free = (a, to, from) => a !== from || to === from;
    const ro = getRots(t)[r];
    let bx = Math.round(x),
      by = Math.round(y),
      dx = reach,
      dy = reach;
    const tx = bx,
      ty = by;
    for (const other of state.instances) {
      if (!other.placed || other.id === id || selection.has(other.id)) continue;
      const o = getRots(typeOf(other))[other.r];
      for (const a of [other.x, other.x + o.w, other.x - ro.w])
        if (Math.abs(a - x) <= dx && free(a, tx, it.placed ? it.x : null)) {
          bx = a;
          dx = Math.abs(a - x);
        }
      for (const a of [other.y, other.y + o.h, other.y - ro.h])
        if (Math.abs(a - y) <= dy && free(a, ty, it.placed ? it.y : null)) {
          by = a;
          dy = Math.abs(a - y);
        }
    }
    return clear(bx, by);
  }
  return { x, y, r };
}
// everything that moves in this drag, the one under the pointer first
const dragged = d => [d.id, ...(selection.has(d.id) ? [...selection] : []).filter(id => id !== d.id)].map(instById).filter(i => i && i.placed);
// Would all of it fit there? Things moved together are not in each other's way
function dragFits(d, x, y) {
  const its = dragged(d);
  if (its.length < 2) return fitsHere(d.id, x, y, d.r);
  const was = its.map(whereIs), dx = x - its[0].x, dy = y - its[0].y;
  its.forEach((i, k) => putAt(i, i.x + dx, i.y + dy, k ? i.r : d.r));
  try { const bad = new Set(errorsOf(checkLayout()).flatMap(i => i.ids)); return !its.some(i => bad.has(i.id)); }
  finally { its.forEach((i, k) => putBack(i, was[k])); }
}
function commitDraftDrag(d) {
  if (d.places) return commitPlaces(d);
  const it = instById(d.id),
    ids = selection.has(d.id) ? [...selection] : [d.id],
    to = dragTarget(d, d.x, d.y),
    dx = to.x - it.x,
    dy = to.y - it.y;
  if (!dx && !dy && d.r === it.r) return render();
  if (
    state.settings.strictDrops &&
    !dragFits(d, to.x, to.y)
  ) {
    toast('That doesn’t fit there, and View is set to only allow drops that fit');
    return;
  }
  const amiss = openingAmiss(it);
  pushUndo();
  for (const id of ids) {
    const o = instById(id);
    if (o && o.placed) putAt(o, o.x + dx, o.y + dy, id === d.id ? d.r : o.r);
  }
  if (selection.has(d.id)) baysGo(dx, dy);
  ui.lastMoved = Date.now();
  refreshAll();
  sayOpenings([instById(d.id)], amiss);
}
function duplicateSelected() {
  const items = selectedItems().length ? selectedItems() : [instById(ui.selected)].filter(Boolean);
  if (!items.length) return;
  pushUndo();
  selection.clear();
  const at = copyBeside(items), ends = new Map();
  for (const it of items) {
    const t = typeOf(it);
    t.qty++;
    const n = putAt({ ...clone(it), id: uid(), pinned: false, group: null, label: it.label ? it.label + ' copy' : '' }, at.get(it).x, at.get(it).y, it.r);
    state.instances.push(n);
    selection.add(n.id);
    ui.selected = n.id;
    lastCopied = [it.id, n.id];
    ends.set(thingRef(it.id), thingRef(n.id));
  }
  copyWishes(ends);
  refreshAll();
}
// Where copies go when there is no room beside: one square down and right, or up and left at the edge, together and on the drawing
function copyPlaces(items) {
  const on = items.filter(i => i.placed), { cols, rows } = state.grid;
  const step = (lo, hi) => { const d = between(1, lo, hi); return d === 0 && lo <= -1 ? -1 : d; };
  const boxes = on.map(it => ({ it, b: bodyBox(it, it.r) }));
  const lx = Math.max(...boxes.map(({ it, b }) => -it.x - b.x0)), hx = Math.min(...boxes.map(({ it, b }) => cols - 1 - it.x - b.x1));
  const ly = Math.max(...boxes.map(({ it, b }) => -it.y - b.y0)), hy = Math.min(...boxes.map(({ it, b }) => rows - 1 - it.y - b.y1));
  const dx = step(lx, hx), dy = step(ly, hy);
  return new Map(items.map(it => [it, it.placed ? onDrawing(it, it.x + dx, it.y + dy, it.r) : { x: it.x + 1, y: it.y + 1 }]));
}
function groupSelected() {
  const items = selectedItems();
  if (items.length < 2) return toast('Choose two or more first: drag a box round them, or Shift-click each');
  pushUndo();
  const group = uid();
  items.forEach(i => (i.group = group));
  refreshAll();
}
function ungroupSelected() {
  pushUndo();
  selectedItems().forEach(i => (i.group = null));
  refreshAll();
}
function deleteItem(...ids) {
  const gone = ids.map(instById).filter(Boolean);
  if (!gone.length) return;
  pushUndo();
  for (const it of gone) {
    const t = typeOf(it);
    state.instances = state.instances.filter(i => i !== it);
    t.qty = Math.max(0, t.qty - 1);
    state.jobs.forEach(j => (j.steps = j.steps.filter(s => s !== '@' + it.id)));
    selection.delete(it.id);
    if (ui.selected === it.id) ui.selected = null;
    if (!t.qty && !state.instances.some(i => i.typeId === t.id)) dropType(state, t.id);   // or its card would stay as "0 of 0"
  }
  refreshAll();
}
// Jobs and rules that would lose something if these objects went: a stop at one of them, or at a kind with no other
function usedBy(items) {
  const ids = new Set(items.map(i => i.id));
  const last = t => state.instances.every(i => i.typeId !== t || ids.has(i.id));
  const types = new Set(items.map(i => i.typeId).filter(last));
  return {
    jobs: state.jobs.filter(j => j.steps.some(s => ids.has(specificId(s)) || types.has(s))).length,
    rules: state.rules.filter(r => types.has(r.a) || types.has(r.b)).length,
  };
}
// The Delete key and the Delete button: remove the selected objects, asking first if a job or rule uses one
async function askDelete() {
  const items = selectedItems().length ? selectedItems() : [instById(ui.selected)].filter(Boolean);
  if (!items.length) return;
  const what = items.length === 1 ? nameOf(items[0]) : `${items.length} objects`, use = usedBy(items);
  const says = [
    use.jobs && `${use.jobs} job${use.jobs > 1 ? 's stop' : ' stops'} there.`,
    use.rules && `${use.rules} distance${use.rules > 1 ? 's' : ''} to keep ${use.rules > 1 ? 'are' : 'is'} about ${items.length === 1 ? 'it' : 'them'}.`,
  ].filter(Boolean);
  const ids = items.map(i => i.id);
  if (says.length && !await ask(`${says.join(' ')} Delete ${what}?`, { title: `Delete ${what}?`, okText: 'Delete', danger: true })) return;
  deleteItem(...ids);
  const after = undoStack[undoStack.length - 1];
  toast(`Deleted ${what}.${wishesGone()} Undo brings ${items.length === 1 ? 'it' : 'them'} back.`, { label: 'Undo', run: () => { if (undoStack[undoStack.length - 1] === after) undo(); else toast('Something else has changed since. Use the Undo button at the top.'); } });
}
function deleteType(tid) {
  const t = typeById(tid);
  if (!t) return;
  dialog({
    title: `Delete ${t.name}?`,
    msg: `This removes every ${t.name} from the project, and from any jobs and rules. Undo brings them back.`,
    okText: 'Delete',
    cancelText: 'Cancel',
    danger: true,
  }).then(v => {
    if (v === null) return;
    pushUndo();
    const ids = state.instances.filter(i => i.typeId === tid).map(i => i.id);
    state.instances = state.instances.filter(i => i.typeId !== tid);
    state.types = state.types.filter(t => t.id !== tid);
    state.jobs.forEach(j => (j.steps = j.steps.filter(st => st !== tid && !ids.some(id => st === '@' + id))));
    state.rules = state.rules.filter(r => r.a !== tid && r.b !== tid);
    refreshAll();
  });
}
function renderStage() {
  const el = $('#stageList');
  if (!el) return;
  el.innerHTML = '';
  const waiting = state.instances.filter(i => !i.placed);
  $('#stageCount').textContent = waiting.length;
  for (const it of waiting) {
    const row = document.createElement('div');
    row.className = 'stage-item';
    const c = document.createElement('canvas');
    miniPreview(c, typeOf(it));
    row.appendChild(c);
    const span = document.createElement('span');
    const out = leftOut().includes(it.id);
    span.textContent = nameOf(it) + (out ? ' (left out of searches)' : '');
    row.appendChild(span);
    if (out) {
      const back = document.createElement('button');
      back.type = 'button';
      back.className = 'btn sm';
      back.textContent = 'Include';
      back.setAttribute('aria-label', `Include ${nameOf(it)} in searches again`);
      back.onclick = () => { pushUndo(); state.settings.leftOut = leftOut().filter(id => id !== it.id); refreshAll(); };
      row.appendChild(back);
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn sm';
    b.textContent = 'Place';
    b.onclick = () => {
      ui.selected = it.id;
      startPlacing(it.typeId);
      if (ui.placing) ui.placing.id = it.id;
    };
    row.appendChild(b);
    const e = document.createElement('button');
    e.type = 'button';
    e.className = 'btn sm';
    e.textContent = 'Name';
    e.onclick = () => openDetails(it.id);
    row.appendChild(e);
    el.appendChild(row);
  }
  if (!waiting.length) el.textContent = 'Nothing here. Drag something onto this box to take it off the floor for now.';
}
// Why something can't be reached, with the width actually in use (chosen or not) and where it is set
function noWayWords(name) {
  const w = walkK() > 1 ? ` at least ${fmtM(walkK() * state.grid.cellSize)} m wide` : '';
  return `${name} can’t be reached: there is no way to it${w}.` + (w ? ' How narrow a way people use is under Measure, Jobs.' : '') +
    (state.instances.some(i => i.placed && isDoor(typeOf(i)) && !typeOf(i).passage) ? ' A roller door is not counted as a way in on foot: add a pedestrian door, or tick “people can walk through” when you edit it.' : '');
}
// the objects and work areas nobody can get to
const cantReach = ev => (ev.unreachable || []).length + (ev.lostAreas || []).length;
// a work area in a job that can't be walked to
const areaLostWords = a => a.full
  ? `There is no free floor to stand on in ‘${a.name}’, so walking there can’t be measured. Move something off it, or paint more of the area.`
  : noWayWords(`The middle of ‘${a.name}’`);
// Everything that counts as something to fix on the open floor. Whether a thing can be got to is only said once the rest fits
function layoutFaults(ev, map = null) {
  const out = checkLayout(map);
  if (!map && ev && !errorsOf(out).length) {
    const cols = state.grid.cols;
    for (const a of ev.lostAreas || [])
      out.push({ code: 'route', ids: [], text: areaLostWords(a), severity: 'error', cells: a.squares.map(c => [c % cols, Math.floor(c / cols)]) });
    for (const i of ev.unreachable || []) out.push({ code: 'route', ids: [ev.P.ids[i]], text: noWayWords(nameOf(instById(ev.P.ids[i]))), severity: 'error' });
  }
  return out.concat(brokenRules(map));
}
// The list behind the button at the bottom left: what stops the plan working, softer notes, then one safety idea (25d-safety.js)
function openCheck() { drawCheck(); showMenu('#checkMenu'); }
const openReview = openCheck;
function drawCheck() {
  const traffic = trafficView();
  $('#reviewList').classList.toggle('hidden', traffic); $('#warns').classList.toggle('hidden', traffic); $('#tpLook').classList.toggle('hidden', !traffic);
  if (traffic) renderLook(); else drawReview();
  renderSafety();
}
function drawReview() {
  const seen = looking();
  // nothing in the list can be acted on while looking at a saved layout
  if (seen) return inLayout(seen, () => { drawReview(); $$('#reviewList button').forEach(b => b.remove()); });
  reviewIssues = layoutFaults(ui.current, ui.preview ? ui.preview.map : null);
  if (!ui.preview) reviewIssues.push(...noWayIn());
  const el = $('#reviewList');
  el.innerHTML = '';
  const waits = ui.preview ? 0 : state.instances.filter(i => !i.placed).length, shut = ui.preview ? 0 : shutRoutes().length;
  const line = (words, label, run) => { const d = document.createElement('div'), b = document.createElement('button'); d.className = 'd-issue row'; d.append(words); b.type = 'button'; b.className = 'btn sm'; b.textContent = label; b.onclick = () => { closeMenus(); run(); }; d.append(b); return d; };
  if (!ui.preview) offerFreestanding(reviewIssues, el);
  const inside = !ui.preview && fitsInside().length > 0;
  if (!reviewIssues.length && !shut)
    el.innerHTML = inside ? '<p>Nothing to fix out on the site.</p>' : '<p><b>Everything fits.</b> This checks the drawing only, not safety. Check real sizes, access and site rules yourself.</p>';
  for (const issue of reviewIssues) {
    const d = document.createElement('div');
    d.className = 'd-issue';
    const text = document.createElement('div'), row = document.createElement('div');
    text.textContent = issue.text;
    row.className = 'row';
    if (issue.cells?.length) {
      const show = document.createElement('button');
      show.type = 'button';
      show.className = 'd-where';
      show.textContent = issue.text;
      show.title = 'Show the squares on the drawing';
      show.onclick = () => { closeMenus(); if (issue.ids.length) focusItem(issue.ids[0]); pointAt(issue.cells); };
      text.textContent = '';
      text.appendChild(show);
    }
    d.append(text, row);
    for (const id of issue.ids) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn sm';
      b.textContent = issue.ids.length > 1 ? 'Show ' + nameOf(instById(id)) : 'Show'; b.setAttribute('aria-label', 'Show ' + nameOf(instById(id)));
      b.onclick = () => {
        closeMenus();
        focusItem(id);
        pointAt(issue.cells);
      };
      row.appendChild(b);
    }
    // the one the message is about: it is named first
    const id = issue.ids.find(i => issue.text.startsWith(nameOf(instById(i)))) || issue.ids[0];
    if (id) {
      const its = nameOf(instById(id));
      for (const [label, action] of [
        ['Edit', () => editScope(id)],
        [
          'Put aside',
          () => {
            closeMenus();
            focusItem(id);
            const name = nameOf(instById(id));
            removeSelected();
            toast(`${name} is put aside. It is under Things, On this plan.`);
          },
        ],
      ]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn sm';
        b.textContent = issue.ids.length > 1 ? `${label} ${its}` : label; b.setAttribute('aria-label', `${label} ${its}`);
        b.onclick = () => { closeMenus(); action(); };
        row.appendChild(b);
      }
    }
    el.appendChild(d);
  }
  if (shut) el.append(line(`${shut > 1 ? `${shut} vehicle routes are` : 'A vehicle route is'} blocked.`, 'See it in Traffic', () => { goTraffic(2); openCheck(); }));
  if (waits) el.append(line(`${waits} ${waits > 1 ? 'things are' : 'thing is'} not on the floor.`, 'Show', () => { showWaiting(); openSide(3, false); }));
  if (inside) insideFits(el);
}
// The squares a message is about, outlined until something changes or the floor is clicked
function pointAt(cells) {
  ui.pointed = cells?.length ? cells : null;
  render();
  const c = ui.pointed?.[0];
  // bring them into view on a floor bigger than the window
  if (c) showSpot((c[0] + 0.5) * ui.px, (c[1] + 0.5) * ui.px);
}
function drawPointed() {
  if (!ui.pointed || ui.preview) return;
  const px = ui.px, set = new Set(ui.pointed.map(c => c.join()));
  g.save();
  g.setLineDash([]);
  g.fillStyle = 'rgba(245,158,11,.5)';
  g.beginPath();
  for (const key of set) {
    const [x, y] = key.split(',').map(Number);
    g.fillRect(x * px, y * px, px, px);
    for (const [dx, dy, ax, ay, bx, by] of [[0, -1, 0, 0, 1, 0], [0, 1, 0, 1, 1, 1], [-1, 0, 0, 0, 0, 1], [1, 0, 1, 0, 1, 1]])
      if (!set.has((x + dx) + ',' + (y + dy))) { g.moveTo((x + ax) * px, (y + ay) * px); g.lineTo((x + bx) * px, (y + by) * px); }
  }
  g.lineWidth = 5; g.strokeStyle = '#111827'; g.stroke();
  g.lineWidth = 2.5; g.strokeStyle = '#fbbf24'; g.stroke();
  g.restore();
}
function openDetails(id) {
  const it = instById(id);
  if (!it) return;
  $('#metaId').value = id;
  $('#instanceName').value = it.label || '';
  $('#instanceName').placeholder = it.label ? typeOf(it).name : nameOf(it);
  $('#instanceNote').value = it.note || '';
  $('#fixed').checked = it.pinned;
  const t = typeOf(it);
  $('#why').textContent = t.placement === 'wall' ? `It sits in a wall. People ${t.passage ? 'can' : 'can’t'} walk through it, and finding better layouts never moves it.` : '';
  openModal('#metaModal');
}
async function editScope(id) {
  const it = instById(id);
  if (!it) return;
  const t = typeOf(it),
    many = state.instances.filter(i => i.typeId === t.id).length;
  editorInstance = null;
  if (many > 1) {
    const answer = await dialog({
      title: `Change one ${t.name}, or all of them?`,
      msg: `There are ${many} in this project.`,
      okText: 'Just this one',
      cancelText: `All ${many}`,
    });
    if (answer !== null) {
      editorInstance = id;
    }
  }
  openEditor(t);
}
function detachItem(id) {
  const it = instById(id),
    old = typeOf(it);
  const t = { ...clone(old), id: uid(), qty: 1, fill: false, name: old.name + ' (changed)', rev: 0 };
  old.qty = Math.max(0, old.qty - 1);
  state.types.push(t);
  it.typeId = t.id;
  return t;
}
function pickStack(c) {
  const hits = state.instances.filter(
    it =>
      it.placed && (!ui.layer || ui.layer === 'all' || typeOf(it).layer === ui.layer) && cellsOf(it).some(([x, y]) => x === c.x && y === c.y),
  );
  if (hits.length < 2) return;
  const list = $('#stackList');
  list.innerHTML = '';
  hits.forEach(it => {
    const b = document.createElement('button');
    b.className = 'btn big';
    b.type = 'button';
    b.textContent = nameOf(it);
    b.onclick = () => {
      hideModal('stackModal');
      focusItem(it.id);
    };
    list.appendChild(b);
  });
  openModal('#stackModal');
}
function wireDrafts() {
  // any click, or any other key, ends a run of arrow presses
  window.addEventListener('pointerdown', () => (nudgeRun = null), true);
  cv.addEventListener('pointerdown', () => (ui.pointed = null), true);
  window.addEventListener('keydown', e => { if (!e.key.startsWith('Arrow') && e.key !== 'Shift') nudgeRun = null; }, true);
  const setting = (id, set) => ($(id).onchange = e => { set(e.target); autosave(); });
  setting('#strict', t => (state.settings.strictDrops = t.checked));
  setting('#snap', t => setSnap(t.checked));
  wireFree();
  setting('#includeStaged', t => (state.settings.includeStaged = t.checked));
  setting('#moveWeight', t => (state.settings.moveWeight = +t.value));
  $('#simple').onclick = openQuickAdd;
  $('#qadd').onclick = () => makeQuick(false);
  $('#qcustom').onclick = () => makeQuick(true);
  $('#saveMeta').onclick = () => {
    const it = instById($('#metaId').value);
    if (!it) return;
    pushUndo();
    it.label = $('#instanceName').value.trim();
    it.note = $('#instanceNote').value;
    it.pinned = $('#fixed').checked;
    closeModals();
    refreshAll();
  };
  $('#placement').onchange = e => {
    if (e.target.value === 'wall') {
      $('#layer').value = 'building';
      $('#defaultFixed').checked = true;
    }
  };
  cv.addEventListener('dblclick', e => {
    if (ui.mode === 'arrange' && !ui.preview && !ui.picking) pickStack(cellAt(e));
  });
  // dropping something on the "put aside" list puts it aside
  window.addEventListener('pointerup', e => {
    if (!ui.drag) return;
    const r = $('#stage').getBoundingClientRect();
    if (r.width && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
      ui.drag = null;
      removeSelected();
    }
  }, true);
  $('#canvasWrap').addEventListener('scroll', () => { if (tut) tutTick(); });
}
// presses close together are one Undo
function nudgeUndo(on) {
  const key = on.map(i => i.id).sort().join(), now = Date.now();
  if (!(nudgeRun && nudgeRun.key === key && now - nudgeRun.at < 1500)) pushUndo();
  nudgeRun = { key, at: now };
}
function nudge(dx, dy) {
  const its = selectedItems().length ? selectedItems() : [instById(ui.selected)].filter(Boolean);
  if (!its.length || ui.mode !== 'arrange' || ui.preview) return false;
  const on = its.filter(i => i.placed);
  if (on.length && freely() && !on.some(i => typeOf(i).placement === 'wall')) return nudgeExactly(on, dx, dy);
  [dx, dy] = keepOnDrawing(on.map(it => ({ it })), dx, dy);
  if (!on.length || (!dx && !dy)) return true;   // at the edge it simply stops
  if (state.settings.strictDrops && on.some(i => !fitsHere(i.id, i.x + dx, i.y + dy, i.r))) {
    toast('That doesn’t fit there, and View is set to only allow drops that fit');
    return true;
  }
  nudgeUndo(on);
  on.forEach(i => putAt(i, i.x + dx, i.y + dy, i.r));
  baysGo(dx, dy);
  ui.lastMoved = Date.now();
  refreshAll();
  return true;
}
