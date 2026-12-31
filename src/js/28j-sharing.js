/* ===================== SHARING ONE THING BETWEEN PEOPLE =====================
   A favourite (a thing, a set, a bay or a whole building) goes to someone else as text to paste or as a .json file, and comes back in by one
   button, Add from a file. What it is, is said by what is in it: things, sets and bays go as a favourites file with one in it, and a building
   as the project file that 28i-building-files.js makes, so versions without this read both.
   Nothing that comes in is kept as it came: it is read, cut down to what this version knows, tried, and only then put in the list. */
const SHARE_MOST = 1e7, SHARE_LONG = 2e4;   // characters: the most that is read, and where a file is easier to send than text

/* ---------- going out ---------- */
function shareData(f) {
  if (!f.building) return { app: APP_ID, kind: 'favourites', needs: 99, list: [favsRaw.find(q => String(q.id) === f.id) || f] };
  const o = clone(f.building), a = (o.traffic?.areas || []).find(q => q.kind === 'building');
  o.name = f.name; if (a) a.name = f.name.slice(0, 40);
  return o;
}
async function copyWords(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {}
  // where the browser keeps that from a page opened as a file
  const box = document.createElement('textarea');
  box.value = text; box.setAttribute('aria-hidden', 'true'); box.style.cssText = 'position:fixed;left:0;top:0;opacity:0';
  $('#shareModal .modal').appendChild(box); box.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) {}
  box.remove();
  return ok;
}

/* ---------- coming in: strict, and in plain words ---------- */
// `s` as if it were the project that is open
function asOpen(s, fn) {
  const was = state, at = site;
  state = s; site = { root: null, at: null };
  try { return fn(); } finally { state = was; site = at; }
}
const squaresSound = l => !l || (l.length <= 5e4 && l.every(c => Array.isArray(c) && c.length === 2 && c.every(v => Number.isInteger(v) && Math.abs(v) <= 2 * MAX_SQUARES)));
function kindSound(t) {
  if (![t.cells, t.access, t.wall, t.danger].every(squaresSound)) return false;
  const b = boundsOf(t.cells);
  return b.w <= MAX_SQUARES && b.h <= MAX_SQUARES;
}
// a favourite cut down to what is known, or null when it could not be put down
function soundFav(q) {
  const f = readFav(q);
  if (!f) return null;
  if (f.building) { try { const [b] = soundBuildings(f.building); return b && { id: f.id, name: f.name, building: b.building }; } catch (e) { return null; } }
  if (f.things.length !== q.things.length || f.bays.length !== (q.bays || []).length) return null;   // part of it could not be read
  if (f.things.length > 2000 || f.types.length > 500 || !f.types.every(kindSound)) return null;
  const far = MAX_SQUARES * 1.5, near = p => p.every(v => Math.abs(v) <= far);
  if (!f.things.every(i => near(i.m)) || !f.bays.every(b => (b.box ? near([b.box.x, b.box.y, b.box.w, b.box.h]) : near(b.at) && squaresSound(b.squares)))) return null;
  f.types.forEach(t => { t.name = t.name.slice(0, 80); });
  f.things.forEach(i => { i.label = i.label.slice(0, 80); i.note = i.note.slice(0, 1000); });
  try { favOn(f, f.cs); favOn(f, 0.5); } catch (e) { return null; }
  return f;
}
const GRID_SOUND = g => !!g && +g.cols > 0 && +g.rows > 0 && +g.cols <= 1000 && +g.rows <= 1000 && !(g.cellSize != null && !(+g.cellSize >= 0.05 && +g.cellSize <= 10));
const BROKEN = 'Part of it is damaged, so nothing was added. Ask for it again.';
// every building in a project file: [{ name, building }]
function soundBuildings(data) {
  const floors = (Array.isArray(data.places) ? data.places : []).flatMap(p => (Array.isArray(p?.storeys) ? p.storeys : []));
  if (![data.grid, ...floors.map(f => f?.floor?.grid)].every(GRID_SOUND)) throw new Error(BROKEN);
  const s = deserialize(data);
  if ((s.places || []).flatMap(p => p.storeys).length !== floors.length) throw new Error(BROKEN);
  // each floor is tried: all that is on it is looked up and checked as if it were open
  for (const q of [s, ...(s.places || []).flatMap(p => p.storeys.map(f => f.s))]) {
    if (!q.types.every(kindSound)) throw new Error(BROKEN);
    try { asOpen(q, checkLayout); } catch (e) { throw new Error(BROKEN); }
  }
  const ids = fullTraffic(s.traffic).areas.filter(a => a.kind === 'building').map(a => a.id);
  if (ids.length) return ids.map(id => asOpen(s, () => ({ name: placeName(areaOnSite(id)), building: buildingProject(id) })));
  return buildingsIn(data).map(b => ({ name: b.name, building: asOpen(s, serializeProject) }));
}
// { list, bad }: what can go in the list, and how many could not
function whatCame(data) {
  if (!data || typeof data !== 'object' || data.app !== APP_ID) throw new Error('That isn’t from Layout Planner, so nothing was added.');
  if (isFavFile(data)) {
    const all = Array.isArray(data.list) ? data.list : [], list = all.slice(0, FAVS_MOST).map(soundFav).filter(Boolean);
    if (!list.length) throw new Error(all.length ? BROKEN : 'There is nothing in that to add.');
    return { list, bad: all.length - list.length };
  }
  const list = soundBuildings(data).map(b => ({ id: newId(), name: String(b.name || 'Building').slice(0, 60), building: b.building }));
  if (!list.length) throw new Error('There is no building or floor drawn in that file.');
  return { list, bad: 0 };
}
// text as people send it: with words round it, or with its quotes made curly by a chat or mail program
function readShared(text) {
  if (text.length > SHARE_MOST) throw new Error('That is far too big to be one of these, so it was not read.');
  const from = text.indexOf('{'), to = text.lastIndexOf('}'), body = from >= 0 && to > from ? text.slice(from, to + 1) : '';
  for (const t of [text, body, body.replace(/[\u201c\u201d]/g, '"').replace(/\u00a0/g, ' ')]) { try { return JSON.parse(t); } catch (e) {} }
  throw new Error(from >= 0 ? 'Part of it is missing. Copy all of it, from the first { to the last }, or ask for the file.' : 'That isn’t from Layout Planner, so nothing was added.');
}
const sameFav = (a, b) => { const plain = f => JSON.stringify(f.building ? [f.name, f.building] : [f.name, f.cs, f.types.map(({ id, ...t }) => t), f.things, f.bays], (k, v) => (k === 'savedAt' ? undefined : v)); return !!a.building === !!b.building && plain(a) === plain(b); };
// puts them in the list and gives the words to say
function keepShared({ list, bad }) {
  readFavs();
  const fresh = list.filter(f => !favs.some(q => sameFav(q, f))), space = Math.max(0, FAVS_MOST - favsRaw.length), add = fresh.slice(0, space);
  if (!fresh.length) return list.length > 1 ? 'Those are in your Favourites already.' : `${list[0].name} is in your Favourites already.`;
  if (!add.length) throw new Error('Your Favourites are full. Take some off the list first.');
  const used = new Set(favsRaw.map(q => String(q?.id)));
  add.forEach(f => { if (used.has(f.id)) f.id = newId(); used.add(f.id); });
  if (!changeFavs(l => [...l, ...add])) throw new Error('This browser has no room left to keep it. Delete an old project under Menu, My projects, then try again.');
  $(`#favList [data-k="fav:${CSS.escape(add[0].id)}"]`)?.scrollIntoView({ block: 'nearest' });
  const left = bad + fresh.length - add.length;
  return `${add.length > 1 ? `${add.length} are` : `${add[0].name} is`} in your Favourites, ready to drag onto the floor.${left ? ` ${left} could not be added.` : ''}`;
}

/* ---------- a building from the list ---------- */
function takeBuilding(f) {
  if (site.at) return void toast('Go back to the site first, then drag the building in there');
  const was = editing(), [b] = buildingsIn(f.building);
  holdBuilding({ ...b, name: f.name });
  if (mv.fresh) mv.fresh.wasEdit = was;
}
function carryBuilding(e) { const p = cellAtF(e); buildingTo(p.x - mv.w / 2, p.y - mv.h / 2); }

/* ---------- the two windows ---------- */
let sharing = null;   // { fav } from the list, or { area } a building on the site
function openShare(what) {
  sharing = what;
  const f = what.fav, name = f ? f.name : placeName(areaOnSite(what.area));
  $('#shareModal .mh').firstChild.textContent = `Share ${name}`;
  $('#shName').value = name; $('#shareModal .nameof').classList.toggle('hidden', !f);
  $('#shKeep').classList.toggle('hidden', !!f); $('#shOff').classList.toggle('hidden', !f);
  $('#shSays').textContent = '';
  openModal('#shareModal');
}
// the favourite as it is to be sent, under the name in the box
function sharedNow() {
  if (!sharing.fav) return { name: placeName(areaOnSite(sharing.area)), building: buildingProject(sharing.area) };
  const f = favs.find(q => q.id === sharing.fav.id), name = $('#shName').value.trim().slice(0, 60);
  if (f && name && name !== f.name) changeFavs(l => l.map(q => (String(q?.id) === f.id ? { ...q, name } : q)));
  return favs.find(q => q.id === sharing.fav.id) || sharing.fav;
}
function wireSharing() {
  const says = t => { $('#shSays').textContent = t; }, wrong = t => { $('#adSays').textContent = t; };
  $('#shCopy').onclick = async () => {
    const text = JSON.stringify(shareData(sharedNow()));
    if (!await copyWords(text)) return says('This browser won’t let it be copied. Download the file instead.');
    says(`Copied. Paste it into a message. They copy all of it, press Add from a file under Favourites, and paste it there.${text.length > SHARE_LONG ? ' It is long, so sending the file may be easier.' : ''}`);
  };
  $('#shFile').onclick = () => { const f = sharedNow(); downloadJSON(shareData(f), f.name); says('Downloaded. Send them the file. They press Add from a file under Favourites, and choose it.'); };
  $('#shKeep').onclick = () => { try { says(keepShared({ list: [{ id: newId(), ...sharedNow() }], bad: 0 })); } catch (e) { says(e.message); } };
  $('#shOff').onclick = () => { const f = sharing.fav; closeModals(); changeFavs(l => l.filter(q => String(q?.id) !== f.id)); toast(`${f.name} is off the list. What was put down from it stays.`); };
  $('#shDone').onclick = () => { if (sharing.fav) sharedNow(); closeModals(); };
  $('#shName').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#shDone').click(); } });

  const add = text => { try { const words = keepShared(whatCame(readShared(text))); closeModals(); toast(words); } catch (e) { wrong(e.message); } };
  $('#adPick').onclick = () => $('#adFile').click();
  $('#adFile').onchange = e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (f.size > SHARE_MOST) return wrong('That is far too big to be one of these, so it was not read.');
    f.text().then(add, () => wrong('That file could not be read.'));
  };
  $('#adText').addEventListener('input', () => wrong(''));
  $('#adOk').onclick = () => { const t = $('#adText').value.trim(); if (t) add(t); else wrong('Choose a file, or paste what you were sent.'); };
  $('#shelfList').addEventListener('click', e => { if (e.target.closest('#favAdd')) { $('#adText').value = ''; wrong(''); openModal('#addModal'); } });
}
wireSharing();
