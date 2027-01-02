/* ---------- projects: each one is kept on its own in this browser ---------- */
// INDEX_KEY: a short list of the projects, made again from the entries whenever the two disagree.
// PROJECT_PREFIX + id: one project each, {rev, changed, data}. rev changes with every save.
// LS_KEY: the single autosave of earlier versions. It is copied to a project once and then left alone.
// OPEN_KEY (sessionStorage): the project this tab has open.
const INDEX_KEY = '5s-layout-projects', PROJECT_PREFIX = '5s-layout-project-', OPEN_KEY = '5s-layout-open-project';
const OLD_ID = 'old';     // LS_KEY itself, while it could not be copied
const held = new Map();   // id -> what this browser could not keep in full. Lasts as long as the tab
let proj = { id: null, rev: null, last: null, status: 'ok', at: '', stopped: '' };
let saveTimer = null, savePending = false, oldCopied = false;
let newerLeft = null;     // the name of a project from a newer version that the start had to pass over

// not uid(): the examples and checks rely on its sequence
const newId = () => Date.now().toString(36) + crypto.getRandomValues(new Uint32Array(1))[0].toString(36);
const keyOf = id => (id === OLD_ID ? LS_KEY : PROJECT_PREFIX + id);
const readKey = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const contentOf = data => JSON.stringify({ ...data, savedAt: undefined });
const nameIn = data => data.name || 'Untitled work area';
function readIndex() { try { const o = JSON.parse(readKey(INDEX_KEY)); return o && Array.isArray(o.projects) ? o : null; } catch (e) { return null; } }
function writeIndex(projects) { try { localStorage.setItem(INDEX_KEY, JSON.stringify({ v: 1, oldCopied, projects })); } catch (e) {} }
function entryIds() {
  const ids = [];
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(PROJECT_PREFIX)) ids.push(k.slice(PROJECT_PREFIX.length)); } } catch (e) {}
  return ids;
}
function readStored(id) {
  const raw = readKey(keyOf(id));
  if (raw === null) return null;
  try {
    const o = JSON.parse(raw), e = id === OLD_ID ? { rev: raw, changed: Date.parse(o.savedAt) || 0, data: o } : o;
    if (newerThanThis(e.data)) return { ...e, newer: true };   // only listed: it is never opened, copied or written to
    if (!e.data.grid) throw 0;
    return e;
  } catch (e) { return { bad: true, rev: raw }; }
}
// the newest we have of a project: what is stored, unless this tab holds more than could be stored
function getEntry(id) {
  const stored = readStored(id), h = held.get(id);
  return h && (!stored || stored.rev === h.base) ? h : stored;
}
// everything in a project, inside its buildings too
const objectsIn = d => [d, ...(d.places || []).flatMap(p => (p.storeys || []).map(f => f.s || f.floor))].reduce((n, f) => n + ((f && f.instances) || []).length, 0);
function lineFor(id, e) {
  if (!e || e.bad) return { id, bad: true, rev: '', name: 'A project that can’t be read', changed: 0, objects: 0 };
  if (e.newer) return { id, rev: e.rev, name: String(nameIn(e.data)), changed: +e.changed || 0, objects: 0, newer: true };
  return { id, rev: e.rev, name: nameIn(e.data), changed: e.changed, objects: objectsIn(e.data) };
}
function indexLine(id) {
  const lines = (readIndex()?.projects || []).filter(p => p.id !== id);
  if (id !== OLD_ID && readKey(keyOf(id)) !== null) lines.push(lineFor(id, readStored(id)));
  writeIndex(lines);
}
function listProjects() {
  const known = new Map((readIndex()?.projects || []).map(p => [p.id, p]));
  const lines = entryIds().map(id => {
    const p = known.get(id), raw = readKey(keyOf(id));
    // (a line for one that says what it needs is made again: another version may have written it)
    return p && p.rev && raw && raw.startsWith(`{"rev":"${p.rev}"`) && !raw.includes('"needs":') ? p : lineFor(id, readStored(id));
  });
  writeIndex(lines);
  const all = new Map(lines.map(p => [p.id, p]));
  if (!oldCopied) { const e = readStored(OLD_ID); if (e && !e.bad) all.set(OLD_ID, lineFor(OLD_ID, e)); }
  for (const [id, h] of held) if (getEntry(id) === h) all.set(id, { ...lineFor(id, h), notSaved: h.unsaved ? 'Not saved in this browser' : 'Saved without the site plan picture' });
  return [...all.values()].sort((a, b) => b.changed - a.changed);
}

// Writes one project. Falls back to leaving out the site plan picture, and remembers what could not be kept
function storeProject(id, data) {
  const before = readStored(id);
  const put = d => {
    const e = { rev: newId(), changed: Date.now(), data: d };
    localStorage.setItem(keyOf(id), JSON.stringify(id === OLD_ID ? d : e));
    if (id === OLD_ID) e.rev = JSON.stringify(d);
    return e;
  };
  let status = 'fail', rev = null;
  keepOlder(id, before, data);
  // never over one from a newer version
  if (!before?.newer) try { rev = put(data).rev; status = 'ok'; held.delete(id); }
  catch (err) {
    const bare = d => (d.sitePlan ? { ...d, sitePlan: { ...d.sitePlan, src: null } } : d);
    const floors = [data, ...(data.places || []).flatMap(p => p.storeys.map(f => f.floor))];
    if (floors.some(d => d.sitePlan && d.sitePlan.src)) try {
      const less = bare(data);
      if (data.places) less.places = data.places.map(p => ({ ...p, storeys: p.storeys.map(f => ({ ...f, floor: bare(f.floor) })) }));
      rev = put(less).rev; status = 'nopic';
      held.set(id, { rev, base: rev, changed: Date.now(), data });
    } catch (err2) {}
  }
  if (status === 'fail') held.set(id, { rev: newId(), base: before ? before.rev : null, changed: Date.now(), data, unsaved: true });
  if (status !== 'fail') indexLine(id);
  return { status, rev };
}

/* ---------- saving the open project ---------- */
function saveNote(text, failed) {
  const e = $('#stSave');
  e.textContent = text;
  e.classList.toggle('failed', !!failed);
  e.title = 'Kept in this browser on this computer only. Save a project file (Ctrl+S) for a copy you can move or share';
}
function showSaveNote() {
  if (tut) return saveNote('Practice project, not saved');
  if (proj.stopped) return saveNote(`Not saved: ${proj.stopped} in another tab`, true);
  const at = proj.at ? ' at ' + proj.at : '';
  if (proj.status === 'ok') saveNote(at ? 'Saved' + at : 'Saved in this browser');
  else if (proj.status === 'nopic') saveNote(`Saved${at}, but not the site plan picture`, true);
  else saveNote('Not saved. Use Projects, Save a backup file', true);
}
function autosave() {
  syncStale();   // everything that changes the project ends up here
  clearTimeout(saveTimer);
  savePending = false;
  if (tut || proj.stopped) return showSaveNote();
  savePending = true;
  saveTimer = setTimeout(saveNow, 600);
}
function saveNow() {
  clearTimeout(saveTimer);
  savePending = false;
  if (tut || proj.stopped || !proj.id) return showSaveNote();
  // another tab copied the earlier autosave across while this one was still writing to it
  if (proj.id === OLD_ID && readIndex()?.oldCopied) { oldCopied = true; proj.id = 'first'; proj.rev = null; remember(); }
  const data = serializeProject(), content = contentOf(data), stored = readStored(proj.id);
  if (proj.rev !== null && !stored) return stopSaving('deleted');
  if (stored && stored.rev !== proj.rev) {
    if (stored.bad || contentOf(stored.data) !== content) return stopSaving('changed');
    Object.assign(proj, { rev: stored.rev, last: content, status: 'ok' });
  }
  if (content !== proj.last) {
    const r = storeProject(proj.id, data);
    Object.assign(proj, { last: content, status: r.status, at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
    if (r.rev) proj.rev = r.rev;
  }
  showSaveNote();
}
const flushSave = () => { if (savePending) saveNow(); };
function retryHeld() {
  for (const [id, h] of [...held]) if (id !== proj.id && getEntry(id) === h) storeProject(id, h.data);
  if (proj.status !== 'ok' && !proj.stopped) { proj.last = null; saveNow(); }
}

/* ---------- two tabs on one project ---------- */
function stopSaving(why) {
  clearTimeout(saveTimer);
  savePending = false;
  proj.stopped = why;
  showTabBar();
  showSaveNote();
}
function showTabBar() {
  const why = tut ? '' : proj.stopped;
  $('#tabBar').classList.toggle('hidden', !why);
  if (!why) return;
  const newer = why === 'changed' && !!readStored(proj.id)?.newer;
  $('#tabUse').classList.toggle('hidden', newer);
  $('#tabText').textContent = why === 'deleted' ? 'This project was deleted in another tab.' : 'This project was also changed in another tab.' + (newer ? ' ' + NEWER_SAYS : '');
  $('#tabUse').textContent = why === 'deleted' ? 'Leave it deleted' : 'Use that version';
}
// is there anything in this tab that is in neither the stored project nor the other tab's?
const ownChanges = () => !!proj.stopped && (proj.status !== 'ok' || contentOf(serializeProject()) !== proj.last);
function checkOtherTab() {
  if (tut || !proj.id) return;
  const stored = readStored(proj.id);
  if (!stored) { if (proj.rev !== null) stopSaving('deleted'); return; }
  if (stored.rev === proj.rev) return;
  if (!stored.bad && contentOf(stored.data) === contentOf(serializeProject())) { proj.rev = stored.rev; return; }
  stopSaving('changed');
}
async function useOtherVersion() {
  const deleted = proj.stopped === 'deleted';
  if (ownChanges() && !await ask('The changes made in this tab have not been saved, and will be lost.', { title: deleted ? 'Leave it deleted?' : 'Use that version?', okText: deleted ? 'Leave it deleted' : 'Use that version', danger: true })) return;
  if (deleted) { held.delete(proj.id); return showAnother(proj.id); }
  // read first: once it is taken on, this tab saves over it
  let s;
  try { s = deserialize(readStored(proj.id).data); }
  catch (err) { showTabBar(); return toast(err.newer ? NEWER_SAYS : 'That version can’t be read. Choose Keep mine as a copy.'); }
  held.delete(proj.id);
  takeOn(proj.id);
  showState(s);
}
function keepMineAsCopy() {
  held.delete(proj.id);
  state.name += ' (copy)';
  $('#projName').value = state.name;
  freshProject();
  showTabBar();
  saveNow();
  toast(`Your version is now “${state.name}”. The other one is under Projects.`);
}

/* ---------- changing project ---------- */
function remember() { try { sessionStorage.setItem(OPEN_KEY, proj.id); } catch (e) {} }
function freshProject(id = newId()) {
  proj = { id, rev: null, last: null, status: 'ok', at: '', stopped: '' };
  remember();
}
// undo belongs to one project
function dropHistory() {
  undoStack.length = redoStack.length = 0;
  nudgeRun = null;
  prunePictures();
  updateUndoBtns();
}
function takeOn(id) {
  dropHistory();
  const stored = readStored(id), e = getEntry(id), h = held.get(id) === e ? e : null;
  const noPicture = e.data.sitePlan && !e.data.sitePlan.src;
  proj = { id, rev: stored ? stored.rev : null, last: null, status: h ? (h.unsaved ? 'fail' : 'nopic') : noPicture ? 'nopic' : 'ok', at: '', stopped: '' };
  remember();
}
// Another project, or new contents, takes the screen. Options and tools belong to what was there before.
// `write` saves it at once; otherwise it is only saved when something changes
function showState(s, write) {
  if (ui.worker) stopWorker();
  if (ui.placing) stopPlacing();
  if (ui.bgTool) setBgTool(null);
  if (ui.preview) exitPreview(true);
  ui.lastApplied = 0; lastPlaced = null;
  if (write) s.snapshots.forEach(sn => (sn.came = true));
  loadState(s, { fit: true });
  startEditing(); lockWhenUsed(); updateSelTools();
  showTabBar();
  proj.last = write || held.get(proj.id)?.unsaved ? null : contentOf(serializeProject());
  if (proj.last === null) saveNow(); else showSaveNote();
}
const stepFor = () => (!state.types.length ? 2 : state.instances.some(i => i.placed) ? 3 : 2);
function blankProject() {
  const s = blankState();
  s.grid = makeRectArea(12, 8, 0.5, 4, true);
  return s;
}
// nothing in it that anyone would miss
function projectEmpty() {
  const g = state.grid, d = blankProject().grid;
  return !state.types.length && !state.instances.length && !state.jobs.length && !state.snapshots.length && !state.rules.length && !state.zones.length && !marks().length && !grounds().length && !state.bg && !hasTraffic() && !site.at && !state.places?.length &&
    g.cols === d.cols && g.rows === d.rows && g.cellSize === d.cellSize && !g.paths && g.cells.every((v, i) => v === d.cells[i]);
}
async function okToLeave() {
  if (!ownChanges()) return true;
  return ask('The changes made in this tab have not been saved, because the project was also changed in another tab. To keep them, press Cancel, then Keep mine as a copy.', { title: 'Leave without saving?', okText: 'Leave them', danger: true });
}
// Before something new arrives: keep the open project as it is, or reuse it if there is nothing in it
async function makeRoom() {
  flushSave();
  if (projectEmpty() && !proj.stopped) { pushUndo(); undoStack.push(blankEntry(undoStack.pop())); return true; }   // the same project, so Undo still works
  if (!await okToLeave()) return false;
  freshProject();
  dropHistory();
  return true;
}
async function openProject(id) {
  flushSave();
  if (id === proj.id || !await okToLeave()) return;
  const e = getEntry(id);
  let s;
  try { s = deserialize(e.data); } catch (err) { return toast(err.newer ? NEWER_SAYS : 'That project can’t be read. It has been left as it is.'); }
  takeOn(id);
  showState(s);
  goSaved();
  toast(`Opened “${state.name}”`);
}
// the open project has gone: show the newest of the others, or an empty one
function showAnother(gone) {
  clearTimeout(saveTimer);
  savePending = false;
  for (const p of listProjects()) {
    if (p.id === gone || p.bad) continue;
    let s;
    try { s = deserialize(getEntry(p.id).data); } catch (e) { continue; }
    takeOn(p.id);
    showState(s);
    return goSaved();
  }
  const s = blankProject();
  freshProject();
  dropHistory();
  showState(s, true);
  goStep(1);
}
async function newProject() {
  if (projectEmpty() && !proj.stopped) return askStart();   // still empty, so it is ready to use
  if (!await makeRoom()) return;
  const s = blankProject();
  showState(s, true);
  ui.view = 'layout';
  goStep(1);
  askStart();
  toast('New project. The one before is under Projects.');
}

// the newest few, in the Projects menu: one press opens one
function renderRecent() {
  const box = $('#projRecent');
  flushSave();
  const list = listProjects().filter(p => !p.bad && !p.newer && p.id !== proj.id).slice(0, 5), day = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const row = (p, words) => `<span><b>${esc(p.name)}</b><small>${words}</small></span>`;
  box.innerHTML = `<div class="prec on">${row({ name: state.name }, 'Open now')}</div>` + list.map(p => `<button type="button" class="prec" data-open="${esc(p.id)}">${row(p, `${day(p.changed)} · ${p.objects} object${p.objects === 1 ? '' : 's'}`)}</button>`).join('');
}
/* ---------- the My projects window ---------- */
function renderProjects() {
  const el = $('#projList'), had = el.contains(document.activeElement) && [document.activeElement.dataset.a, document.activeElement.dataset.id];
  flushSave();
  const list = listProjects();
  if (!list.some(p => p.id === proj.id) && !proj.stopped) list.unshift({ id: proj.id, name: state.name, changed: Date.now(), objects: objectsIn(siteState()), notSaved: 'Not saved in this browser' });
  el.innerHTML = '';
  for (const p of list) {
    const mine = p.id === proj.id && !proj.stopped, name = mine ? state.name : p.name, d = new Date(p.changed);
    const shut = p.bad || (p.newer && !mine), when = p.changed ? `Changed ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}${p.newer ? '' : ` · ${p.objects} object${p.objects === 1 ? '' : 's'}`}` : 'It has been left as it is.';
    const b = (a, i, words, cls = '') => `<button class="btn sm ${cls}" type="button" data-a="${a}" data-id="${esc(p.id)}" aria-label="${words} ${esc(name)}">${icon(i)}${words}</button>`;
    const row = document.createElement('div');
    row.className = 'proj' + (mine ? ' on' : '');
    row.innerHTML = `<div class="pname"><b>${esc(name)}</b>${mine ? '<span class="badge">Open now</span>' : ''}</div><div class="small muted">${when}</div>` +
      (p.newer && !mine ? `<div class="small amber">${NEWER_SAYS}</div>` : '') +
      (p.notSaved ? `<div class="small amber">${p.notSaved}</div>` : '') +
      `<div class="row acts">${mine || shut ? '' : b('open', 'open', 'Open', 'primary')}${shut ? '' : b('copy', 'copy', 'Copy')}${shut || readKey(OLDER_PREFIX + p.id) === null ? '' : b('older', 'copy', 'Copy from before anything was at an angle')}${p.id === OLD_ID ? '' : b('delete', 'trash', 'Delete', 'danger')}</div>`;
    el.appendChild(row);
  }
  if (had) (el.querySelector(`[data-a="${had[0]}"][data-id="${had[1]}"]`) || $('#projModal .modal')).focus();
}
function openProjects() {
  openModal('#projModal');
  renderProjects();
}
function copyProject(id) {
  flushSave();
  const e = getEntry(id), mine = id === proj.id && !proj.stopped;
  if (!mine && (!e || e.bad)) return renderProjects();
  if (!mine && e.newer) { renderProjects(); return toast(NEWER_SAYS); }
  const data = mine ? serializeProject() : clone(e.data);
  data.name = nameIn(data) + ' (copy)';
  const r = storeProject(newId(), data);
  renderProjects();
  toast(r.status === 'ok' ? `Copied as “${data.name}”` : r.status === 'nopic' ? 'Copied, but there was no room to keep the site plan picture' : 'No room to keep the copy. It will be gone when this tab closes.');
}
async function deleteProject(id) {
  // while the two-tabs bar is up, the stored project is the other tab's: this tab keeps what it has on screen
  const mine = id === proj.id && !proj.stopped, name = mine ? state.name : listProjects().find(p => p.id === id)?.name;
  if (name === undefined) return renderProjects();
  if (!await ask(`“${name}” will be removed from this browser. This cannot be undone.`, { title: `Delete “${name}”?`, okText: 'Delete', danger: true })) return;
  if (mine) { clearTimeout(saveTimer); savePending = false; }
  try { localStorage.removeItem(keyOf(id)); localStorage.removeItem(OLDER_PREFIX + id); } catch (e) {}
  held.delete(id);
  indexLine(id);
  if (mine) showAnother(id);
  else if (id === proj.id) stopSaving('deleted');
  retryHeld();
  renderProjects();
  $('#projModal .modal').focus();
  toast(`Deleted “${name}”`);
}

/* ---------- at the start ---------- */
// copies the autosave of earlier versions into a project of its own. LS_KEY itself is only read
function copyOldSave() {
  const raw = readKey(LS_KEY);
  if (raw === null) return 'none';
  let data;
  try { data = JSON.parse(raw); deserialize(data); } catch (e) { return e.newer ? 'newer' : 'bad'; }
  try {
    if (readKey(keyOf('first')) === null) localStorage.setItem(keyOf('first'), JSON.stringify({ rev: 'first', changed: Date.parse(data.savedAt) || Date.now(), data }));
    return 'ok';
  } catch (e) { return 'failed'; }
}
// Opens this tab's project, or the one changed last. Says what it found: 'opened', 'none', 'unreadable' or 'newer'
function startProjects() {
  const index = readIndex();
  oldCopied = index ? !!index.oldCopied : entryIds().length > 0;
  let found = 'none';
  if (!oldCopied) {
    const r = copyOldSave();
    oldCopied = r === 'ok' || r === 'none';
    if (r === 'bad') found = 'unreadable';
  }
  let want = null;
  try { want = sessionStorage.getItem(OPEN_KEY); } catch (e) {}
  const list = listProjects();
  list.sort((a, b) => (b.id === want) - (a.id === want));
  for (const p of list) {
    if (p.newer) { found = 'newer'; newerLeft = newerLeft ?? p.name; continue; }
    if (p.bad) { found = 'unreadable'; continue; }
    let s;
    try { s = deserialize(getEntry(p.id).data); } catch (e) { found = 'unreadable'; continue; }
    takeOn(p.id);
    showState(s);
    return 'opened';
  }
  // a fixed name, so two tabs opened together on a new browser share one project
  freshProject(readKey(keyOf('start')) === null ? 'start' : newId());
  showState(blankProject(), true);
  return found;
}
function wireProjects() {
  $('#btnProjects').onclick = openProjects;
  $('#projRecent').onclick = e => { const b = e.target.closest('[data-open]'); if (b) { closeMenus(); openProject(b.dataset.open); } };
  $('#btnNewProject').onclick = () => newProject();
  $('#projNew').onclick = async () => { closeModals(); await newProject(); };
  $('#projList').onclick = async e => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const { a, id } = b.dataset;
    if (a === 'open') { closeModals(); await openProject(id); }
    else if (a === 'copy') copyProject(id);
    else if (a === 'older') copyOlder(id);
    else await deleteProject(id);
  };
  $('#tabUse').onclick = useOtherVersion;
  $('#tabCopy').onclick = keepMineAsCopy;
  window.addEventListener('storage', e => {
    if (e.key === null || (proj.id && e.key === keyOf(proj.id))) checkOtherTab();
    if (!$('#projModal').classList.contains('hidden') && (e.key === null || e.key.startsWith(PROJECT_PREFIX))) renderProjects();
  });
  // a tab can be closed or put away before the short wait is over
  window.addEventListener('pagehide', flushSave);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSave(); else checkOtherTab(); });
  window.addEventListener('pageshow', checkOtherTab);
  window.addEventListener('beforeunload', e => {
    flushSave();
    if (ownChanges() || [...held].some(([id, h]) => getEntry(id) === h)) { e.preventDefault(); e.returnValue = ''; }
  });
}
