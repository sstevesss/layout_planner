/* ===================== STOREYS =====================
   A building can have several floors, each a storey of its place. Stairs, lifts and ramps go through all of them: they
   are ordinary objects with the same id on every storey, and the floor you are leaving passes them on to the others. */
const JOINERS = ['stairs', 'lift', 'ramp'];
const isJoiner = t => JOINERS.includes(t.libraryKey);
const MAX_STOREYS = 12;

// take one kind of object, and every step that goes to it, off a floor
function dropType(s, id) {
  const gone = new Set([id, ...s.instances.filter(i => i.typeId === id).map(i => i.id)]);
  s.types = s.types.filter(t => t.id !== id);
  s.instances = s.instances.filter(i => i.typeId !== id);
  (s.jobs || []).forEach(j => (j.steps = j.steps.filter(x => !gone.has(x) && !gone.has(specificId(x)))));
  s.rules = (s.rules || []).filter(r => r.a !== id && r.b !== id);
}
// the same stairs on another storey: same ids and the same spot in the building, on that floor's own squares
function passJoiners(from, to) {
  const a = from.s, b = to.s, ca = a.grid.cellSize, cb = b.grid.cellSize, mine = a.types.filter(isJoiner), ids = new Set(mine.map(t => t.id));
  b.types.filter(t => isJoiner(t) && !ids.has(t.id)).forEach(t => dropType(b, t.id));
  for (const t of mine) {
    let copy = JSON.parse(JSON.stringify(t));
    if (Math.abs(ca - cb) > 1e-9) {
      const p = LIBRARY.find(x => x.key === t.libraryKey), box = t.size || { w: p.w, d: p.d };
      copy = { ...libType(p, box.w, box.d, t.qty, t.name, cb), id: t.id, color: t.color };
    }
    const at = b.types.findIndex(x => x.id === t.id);
    copy.rev = (at >= 0 ? b.types[at].rev || 0 : 0) + 1;
    if (at >= 0) b.types[at] = copy; else b.types.push(copy);
    b.instances = b.instances.filter(i => i.typeId !== t.id).concat(a.instances.filter(i => i.typeId === t.id).map(i => {
      const { m, ...rest } = i, was = trueAt(i, t, ca);
      const n = putAt(rest, Math.round((i.x * ca - from.ox + to.ox) / cb), Math.round((i.y * ca - from.oy + to.oy) / cb), i.r);
      if (was) setTrueAt(n, was.x - from.ox + to.ox, was.y - from.oy + to.oy, copy, cb, was.a || 0);
      return n;
    }));
  }
}
// called as a floor inside a place is left
function shareJoiners(at) {
  const from = storeyAt(at), place = at && placeOf(at.area);
  if (!from || place.storeys.length < 2) return;
  for (const f of place.storeys) if (f !== from) { passJoiners(from, f); forgetPictures(f); }
}

/* ---------- Undo ----------
   Adding or removing a storey is one step. The step only has a number: which storeys there were, which was open and the bay gone into are
   kept here, whole, so one that comes back has everything on it, and earlier steps made on it still find it */
const storeySteps = new Map();
let storeyStepNo = 0;
const storeyStepOf = step => { const m = /^\{"storeys":(\d+)/.exec(step); return m ? +m[1] : 0; };
function storeyEntry(area) {
  storeySteps.set(++storeyStepNo, { area, storeys: placeOf(area).storeys.slice(), open: site.at && site.at.area === area ? site.at.storey : null, bay: ui.focus && { ...ui.focus } });
  return JSON.stringify({ storeys: storeyStepNo });
}
function pruneStoreySteps(steps) { const used = new Set(steps.map(storeyStepOf)); for (const k of storeySteps.keys()) if (!used.has(k)) storeySteps.delete(k); }
// goes back to the storeys a step names. `other` is the list the way back goes on: Redo's for Undo, and Undo's for Redo
function swapStoreys(step, other, said) {
  const want = storeySteps.get(storeyStepOf(step)), place = want && placeOf(want.area);
  if (!place) { updateUndoBtns(); return toast('That change was in a place that is no longer here'); }
  other.push(storeyEntry(want.area));
  // one that is still here may have been made again since, for a new shape of its building
  const now = place.storeys, list = want.storeys.map(f => now.find(q => q.id === f.id) || f), back = list.filter(f => !now.includes(f));
  const open = list.find(f => f.id === want.open) || back[0] || list[0];
  place.storeys = [...now, ...back];
  goFloor({ area: want.area, storey: open.id });
  place.storeys = list;
  ui.focus = want.bay && bayBoxOf(want.bay) ? { ...want.bay } : null;
  nudgeRun = null;
  prunePictures();
  renderPlaceBar();
  fitZoom();
  refreshAll();
  toast(said);
}

const storeyName = n => (n ? 'Level ' + n : 'Ground');
// the lowest one, once it is in use, is the building itself: it is not offered for removal
const storeyStays = () => { const at = site.at, place = at && placeOf(at.area); return !place || place.storeys.length < 2 || (place.storeys[0].id === at.storey && floorUsed(state)); };
function addStorey() {
  const place = site.at && placeOf(site.at.area), a = place && areaOnSite(place.area);
  if (!a || a.kind !== 'building' || place.storeys.length >= MAX_STOREYS) return false;
  let n = place.storeys.length;
  while (place.storeys.some(f => f.name === storeyName(n))) n++;
  const f = makeStorey(a, storeyName(n)), entry = storeyEntry(place.area);
  place.storeys.push(f);
  goStorey(f.id);
  pushUndoEntry(entry);
  toast(state.types.some(isJoiner) ? `${f.name} added. The stairs, lifts and ramps come up with it` : `${f.name} added. Join it with stairs, a lift or a ramp from the object library`,
    { label: 'Undo', run: () => { if (undoStack[undoStack.length - 1] === entry) undo(); else toast('Something else has changed since. Use the Undo button at the top.'); } });
  return true;
}
const goStorey = id => !!site.at && site.at.storey !== id && fadeWhile(() => goFloor({ area: site.at.area, storey: id }));
function stepStorey(by) {
  const all = site.at ? placeOf(site.at.area).storeys : [], to = all[all.findIndex(f => f.id === site.at.storey) + by];
  return !!to && goStorey(to.id);
}
async function renameStorey() {
  const f = storeyAt(site.at);
  const name = f && await dialog({ title: 'Rename this storey', msg: 'Name', input: true, value: f.name, okText: 'Rename' });
  if (!name || !name.trim()) return;
  f.name = name.trim().slice(0, 40);
  renderPlaceBar();
  autosave();
}
// the one that is open
async function removeStorey() {
  const at = site.at, place = at && placeOf(at.area), f = storeyAt(at);
  if (!f || storeyStays()) return;
  const n = state.instances.filter(i => !isJoiner(typeOf(i))).length;
  if (n && (!await ask(`${f.name} has ${n} object${n > 1 ? 's' : ''} on it. Undo brings it back.`, { title: `Remove ${f.name}?`, okText: 'Remove', danger: true }) || !sameSpot(at, site.at))) return;
  const k = place.storeys.indexOf(f), entry = storeyEntry(at.area);
  if (!goFloor({ area: at.area, storey: place.storeys[k ? k - 1 : 1].id })) return;
  place.storeys.splice(k, 1);
  pushUndoEntry(entry);
  renderPlaceBar();
  autosave();
  toast(`${f.name} removed. Undo brings it back.`);
}
function renderStoreys(a) {
  const place = a && a.kind === 'building' && placeOf(a.id), all = place ? place.storeys : [];
  $('#storeyBits').classList.toggle('hidden', !place);
  $('#storeySeg').classList.toggle('hidden', all.length < 2);
  $('#storeyName').classList.toggle('hidden', all.length < 2);
  $('#placeBar').classList.toggle('floors', all.length > 1);   // a row of its own under the project's name, so that nothing is cut off
  renderStoreyDrop();
  const open = place && storeyAt(site.at);
  if (open) $('#storeyName').title = `Rename ${open.name}`, $('#storeyName').setAttribute('aria-label', `Rename ${open.name}`);
  $('#storeyAdd').classList.toggle('hidden', all.length >= MAX_STOREYS);
  $('#storeySeg').replaceChildren(...all.map(f => {
    const b = document.createElement('button'), on = f.id === site.at.storey;
    b.type = 'button'; b.textContent = f.name; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    b.onclick = () => { if (goStorey(f.id)) $('#storeySeg .on')?.focus(); };
    return b;
  }));
}
// it says which one goes: the one that is open
function renderStoreyDrop() {
  const f = storeyAt(site.at), b = $('#storeyDrop');
  b.classList.toggle('hidden', !f || storeyStays());
  b.lastChild.textContent = f ? 'Remove ' + f.name : '';
}
function wireStoreys() {
  $('#storeyAdd').onclick = addStorey;
  $('#storeyName').onclick = renameStorey;
  $('#storeyDrop').onclick = removeStorey;
}
