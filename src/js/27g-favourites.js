/* ===================== FAVOURITES: SETS OF THINGS AND WHOLE BAYS =====================
   Things chosen together, or a bay with what is in it, saved under a name. They are first in the list beside the floor and are dragged
   out like any single thing. Once down, each is a thing of its own: changing the favourite later does not touch what was put down.
   They belong to this browser and not to a project, so a file carries them to another computer.
   One is kept in metres from its middle, with the grid it was made on: { id, name, cs, from: [x, y], types, things: [{ t, m, deg, label, note, group }],
   bays: [{ name, color, box } or { name, color, at, squares }] }. A whole building is { id, name, building }, a project file with that one building in it (28i-building-files.js). FAVS_KEY and these names must stay: people have saved work in them. */
const FAVS_KEY = '5s-layout-favourites', FAVS_MOST = 60;
let favs = [];
const favById = k => favs.find(f => 'fav:' + f.id === k);

/* ---------- kept in the browser ---------- */
const favNumber = v => Number.isFinite(v) && Math.abs(v) < 1e4;
const favColour = (c, or) => (/^#[0-9a-f]{3,8}$/i.test(c) ? c : or);
// one as it was saved, or null when it can't be read. The kinds are read the way a project's are
const favBuilt = new Map();   // buildings that have been read, as reading one takes a while
function readBuildingFav(o) {
  const id = String(o.id || uid()).replace(MARKUP, ''), name = String(o.name || 'Building').slice(0, 60), key = JSON.stringify(o.building);
  if (favBuilt.get(id)?.key !== key) {
    const b = buildingsIn(o.building)[0];
    if (!b) return null;
    const line = b.area.w ? areaOutline(b.area) : [[0, 0], [b.W, 0], [b.W, b.D], [0, b.D]], mid = [0, 1].map(k => (Math.min(...line.map(q => q[k])) + Math.max(...line.map(q => q[k]))) / 2);
    favBuilt.set(id, { key, W: b.W, D: b.D, shape: line.map(q => q.map((v, k) => v - mid[k])) });
  }
  const { W, D, shape } = favBuilt.get(id);
  return { id, name, building: o.building, W, D, shape };
}
function readFav(o) {
  try {
    if (o?.building) return readBuildingFav(o);
    if (!o || !(o.cs > 0 && o.cs <= 10) || !Array.isArray(o.things) || !Array.isArray(o.types) || !Array.isArray(o.from) || !o.from.every(favNumber)) return null;
    const types = deserialize({ app: APP_ID, grid: { cols: 1, rows: 1, cellSize: o.cs, data: ['1'] }, types: o.types.map((t, k) => ({ ...t, id: 'k' + k, qty: 0, zoneId: null })) }).types;
    if (types.length !== o.types.length) return null;
    types.forEach((t, k) => { t.color = favColour(t.color, '#4f86c6'); t.id = String(o.types[k].id || uid()).replace(MARKUP, ''); });
    const things = o.things.filter(q => q && types[q.t] && Array.isArray(q.m) && q.m.length === 2 && q.m.every(favNumber) && favNumber(q.deg)).map(q => ({ t: q.t, m: q.m, deg: q.deg, label: String(q.label || ''), note: String(q.note || ''), group: q.group ? String(q.group) : null }));
    const bays = (Array.isArray(o.bays) ? o.bays : []).filter(b => b && (b.box ? ['x', 'y', 'w', 'h'].every(k => favNumber(b.box[k])) && b.box.w > 0 && b.box.h > 0 : Array.isArray(b.at) && b.at.every(favNumber) && Array.isArray(b.squares) && b.squares.length < 5e4 && b.squares.every(q => Array.isArray(q) && q.every(Number.isInteger))))
      .map(b => ({ name: String(b.name || 'Bay').slice(0, 40), color: favColour(b.color, ZONE_COLOURS[0]), ...(b.box ? { box: { x: b.box.x, y: b.box.y, w: b.box.w, h: b.box.h, turn: cleanTurn(+b.box.turn || 0) } } : { at: b.at, squares: b.squares }) }));
    if (!things.length && !bays.length) return null;
    return { id: String(o.id || uid()).replace(MARKUP, ''), name: String(o.name || 'Favourite').slice(0, 60), cs: o.cs, from: o.from, types, things, bays };
  } catch (e) { return null; }
}
let favsRaw = [];   // as they are kept: one that can't be read here is put back as it was, never lost
function readFavs() {
  try { const o = JSON.parse(readKey(FAVS_KEY)); favsRaw = o && Array.isArray(o.list) ? o.list : []; } catch (e) { favsRaw = []; }
  favs = favsRaw.map(readFav).filter(Boolean);
}
// change the list as it is now: another tab may have added to it
function changeFavs(fn) {
  readFavs();
  const list = fn(favsRaw.slice());
  try { localStorage.setItem(FAVS_KEY, JSON.stringify({ v: 1, list })); } catch (e) { toast('This browser has no room left to keep it. Save a project file, then delete an old project.'); return false; }
  readFavs(); renderFavs();
  return true;
}

/* ---------- making one ---------- */
function favOf(name, items, bayIds) {
  const cs = state.grid.cellSize, m = v => Math.round(v * 1e5) / 1e5, shapes = bayIds.map(id => ({ z: zoneOf(id), box: bayShape(id), round: bayBoxOf({ kind: 'zone', id }) }));
  const round = items.map(roundOfItem).concat(shapes.map(({ box, round: r }) => { const q = box ? areaRound(box) : r; return [q.x, q.y, q.x + q.w, q.y + q.h]; }));
  const mid = [0, 1].map(k => (Math.min(...round.map(b => b[k])) + Math.max(...round.map(b => b[k + 2]))) / 2 * cs), types = [...new Set(items.map(typeOf))];
  return { id: newId(), name, cs, from: mid.map(m), types: types.map(({ rev, zoneId, zoneStrict, ...t }) => ({ ...clone(t), qty: 0 })),
    things: items.map(i => ({ t: types.indexOf(typeOf(i)), m: middleOf(i).map((v, k) => m(v - mid[k])), deg: angleOf(i), label: i.label || '', note: i.note || '', group: i.group || null })),
    bays: shapes.map(({ z, box, round: r }) => ({ name: z.name, color: z.color, ...(box ? { box: { x: m(box.x * cs - mid[0]), y: m(box.y * cs - mid[1]), w: m(box.w * cs), h: m(box.h * cs), turn: box.turn || 0 } }
      : { at: [m(r.x * cs - mid[0]), m(r.y * cs - mid[1])], squares: baySquares(z.id).map(([x, y]) => [x - r.x, y - r.y]) }) })) };
}
async function saveFav(items, bayIds) {
  if (!items.length && !bayIds.length) return;
  if (favs.length >= FAVS_MOST) return toast('The list of favourites is full. Take one off it first.');
  const made = favOf('', items, bayIds), one = bayIds.length === 1 ? zoneOf(bayIds[0]).name : items.length === 1 ? nameOf(items[0]) : `Set of ${items.length}`;
  const name = await dialog({ title: 'Save to favourites', msg: `Name for ${favWords(made)}:`, input: true, value: one, okText: 'Save' });
  if (typeof name !== 'string') return;
  made.name = name.trim().slice(0, 60) || one;
  if (changeFavs(list => [...list, made])) toast(`${made.name} is under Favourites, first in the list of things. Drag it out in any project.`);
}
const favWords = f => (f.building ? `${fmtM(f.W)} × ${fmtM(f.D)} m building` : andList([f.things.length && `${f.things.length} thing${f.things.length > 1 ? 's' : ''}`, f.bays.length && (f.bays.length > 1 ? `${f.bays.length} bays` : 'a bay')].filter(Boolean)));

/* ---------- in the list ---------- */
function favPicture(canvas, f) {
  const c = canvas.getContext('2d'), S = 56, dpr = window.devicePixelRatio || 1;
  canvas.width = canvas.height = S * dpr; c.setTransform(dpr, 0, 0, dpr, S / 2 * dpr, S / 2 * dpr);
  if (f.building) {
    const s = (S / 2 - 4) / Math.max(...f.shape.flat().map(Math.abs));
    c.beginPath(); f.shape.forEach(([x, y], k) => c[k ? 'lineTo' : 'moveTo'](x * s, y * s)); c.closePath();
    c.fillStyle = '#cbd5e1'; c.fill(); c.strokeStyle = '#475569'; c.lineWidth = 3; c.stroke();
    return;
  }
  const size = t => { if (t.size) return [t.size.w, t.size.d]; const xs = t.cells.map(q => q[0]), ys = t.cells.map(q => q[1]); return [(Math.max(...xs) - Math.min(...xs) + 1) * f.cs, (Math.max(...ys) - Math.min(...ys) + 1) * f.cs]; };
  const boxes = f.bays.map(b => (b.box ? { ...b.box, color: b.color } : { x: b.at[0], y: b.at[1], w: (Math.max(...b.squares.map(q => q[0])) + 1) * f.cs, h: (Math.max(...b.squares.map(q => q[1])) + 1) * f.cs, color: b.color, turn: 0 }));
  const things = f.things.map(q => { const [w, h] = size(f.types[q.t]); return { x: q.m[0] - w / 2, y: q.m[1] - h / 2, w, h, turn: q.deg, color: f.types[q.t].color, solid: true }; });
  const all = [...boxes, ...things], far = Math.max(0.1, ...all.flatMap(b => areaOutline(b).flat().map(Math.abs))), s = (S / 2 - 3) / far;
  for (const b of all) {
    c.beginPath();
    areaOutline(b).forEach(([x, y], k) => c[k ? 'lineTo' : 'moveTo'](x * s, y * s));
    c.closePath(); c.fillStyle = b.color; c.strokeStyle = b.solid ? 'rgba(15,23,42,.55)' : b.color; c.lineWidth = b.solid ? 1 : 1.5;
    c.globalAlpha = b.solid ? 1 : 0.18; c.fill(); c.globalAlpha = 1; c.stroke();
  }
}
function renderFavs() {
  let box = $('#favList');
  if (!box) { box = document.createElement('div'); box.id = 'favList'; }
  // first in the list once there are any. Until then it is out of the way, at the end
  if (favs.length) $('#shelfList').prepend(box); else $('#shelfList').append(box);
  box.replaceChildren();
  const h = document.createElement('h3');
  h.textContent = h.dataset.g = 'Favourites'; box.appendChild(h);
  if (!favs.length) { const p = document.createElement('p'); p.className = 'small muted favnone'; p.textContent = 'Choose some things or a bay, then press the star, to use them again in any project. Or add one that someone sent you.'; box.appendChild(p); }
  for (const f of favs) {
    const row = document.createElement('div');
    row.className = 'favrow';
    row.innerHTML = `<button type="button" class="shelfitem" data-k="fav:${esc(f.id)}" title="${esc(f.name)}: ${favWords(f)}. Drag it onto the floor"><canvas aria-hidden="true"></canvas><span>${esc(f.name)}</span><small>${favWords(f)}</small></button><button type="button" class="iconbtn" data-fav="${esc(f.id)}" title="Share, rename or take off the list" aria-label="Share ${esc(f.name)}, rename it or take it off the list">${icon('export')}</button>`;
    favPicture(row.querySelector('canvas'), f);
    box.appendChild(row);
  }
  const foot = document.createElement('div');
  foot.className = 'favfoot';
  foot.innerHTML = `<button type="button" class="btn sm" id="favAdd" title="A thing, set, bay or building someone sent you">Add something sent to you</button>${favs.length > 1 ? '<button type="button" class="btn sm" id="favFile" title="Every favourite in one file, to use on another computer">All to a file</button>' : ''}`;
  if (favs.length > 1) foot.lastChild.onclick = favsToFile;
  box.appendChild(foot);
  if ($('#shelfFind').value) filterShelf();
  // the bays among them, beside the Bay tool
  const bays = favs.filter(f => f.bays?.length), at = $('#bayFavs');
  at.innerHTML = '<h3>Or use one again</h3>' + (bays.length ? '' : '<p class="small muted">Bays you keep as favourites are here, to drag onto the floor.</p>');
  for (const f of bays) { const b = box.querySelector(`[data-k="fav:${CSS.escape(f.id)}"]`).cloneNode(true); favPicture(b.querySelector('canvas'), f); at.appendChild(b); }
}

/* ---------- to a file and back ---------- */
function downloadJSON(data, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
  a.download = name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Saved ' + a.download);
}
// `needs` is past anything a version without favourites knows, so that it says so and does not call the file damaged
const favsToFile = () => { readFavs(); downloadJSON({ app: APP_ID, kind: 'favourites', needs: 99, list: favsRaw }, 'Favourites'); };
const isFavFile = o => !!o && o.app === APP_ID && o.kind === 'favourites';
function favsFromFile(o) { try { toast(keepShared(whatCame(o))); } catch (e) { toast(e.message); } }

/* ---------- on a floor with squares of another size ---------- */
const boundsOf = list => { const xs = list.map(q => q[0]), ys = list.map(q => q[1]); return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs) + 1, h: Math.max(...ys) - Math.min(...ys) + 1 }; };
// The same kind on squares of size `cs`: { t, body, all }. A thing with a true size keeps it. A shape drawn in squares is rounded up to whole
// ones, and so is the space round it: `body` and `all` say by how many metres [across, down] the shape, and all of it, grew
function kindOnSquares(t, was, cs) {
  const none = [0, 0];
  if (Math.abs(was - cs) < 1e-9) return { t: clone(t), body: none, all: none };
  const p = LIBRARY.find(q => q.key === t.libraryKey), same = q => JSON.stringify([q.cells, q.access || [], q.wall || [], q.danger || []]);
  if (p && t.size && same(libType(p, t.size.w, t.size.d, 0, t.name, was)) === same(t)) return { t: { ...libType(p, t.size.w, t.size.d, 0, t.name, cs), ...extraProps(t), color: t.color }, body: none, all: none };
  const k = was / cs, b = boundsOf(t.cells), W = Math.ceil(b.w * k - 1e-6), H = Math.ceil(b.h * k - 1e-6);
  // the squares that one square, `v` from the start of a shape `n` long, comes to. Outside the shape it is counted outward from the new edge
  const span = (v, n, N) => {
    const [lo, hi] = v < 0 ? [-Math.ceil(-v * k - 1e-6), -Math.floor((-v - 1) * k + 1e-6)] : v >= n ? [N + Math.floor((v - n) * k + 1e-6), N + Math.ceil((v - n + 1) * k - 1e-6)] : [Math.floor(v * k + 1e-6), Math.ceil((v + 1) * k - 1e-6)];
    return Array.from({ length: hi - lo }, (_, q) => lo + q);
  };
  const over = (list, not) => {
    const seen = new Map();
    for (const [x, y] of list || []) for (const X of span(x - b.x, b.w, W)) for (const Y of span(y - b.y, b.h, H)) if (!not?.has(X + ',' + Y)) seen.set(X + ',' + Y, [X, Y]);
    return [...seen.values()];
  };
  const cells = over(t.cells), own = new Set(cells.map(String)), access = over(t.access, own), danger = over(t.danger, own);
  // only the squares right behind it need a wall
  const wall = over(t.wall, own).filter(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([c, d]) => own.has([x + c, y + d].join())));
  const made = { ...clone(t), cells, access, danger, wall }, A = boundsOf([...t.cells, ...(t.access || []), ...(t.danger || [])]), B = boundsOf([...cells, ...access, ...danger]);
  if (made.size && !realSize(made, cs)) delete made.size;
  const grew = (q, r) => [q.w * cs - r.w * was, q.h * cs - r.h * was].map(v => Math.max(0, v));
  return { t: made, body: made.size ? none : grew(boundsOf(cells), b), all: grew(B, A) };
}
// The set as it goes on squares of size `cs`: { kinds, things, bays }. What grew keeps its left and top edges, and everything past it is
// shoved right or down by as much, so nothing that stood clear comes to overlap. Bays stretch with what is in them
function favOn(f, cs) {
  const made = f.types.map(t => kindOnSquares(t, f.cs, cs)), kinds = made.map(q => q.t);
  if (made.every(q => !q.body[0] && !q.body[1] && !q.all[0] && !q.all[1])) return { kinds, things: f.things, bays: f.bays };
  const things = f.things.map(q => ({ ...q, m: q.m.slice() })), bays = f.bays.map(b => (b.box ? { ...b, box: { ...b.box } } : { ...b, at: b.at.slice() }));
  const e = 1e-4, turned = ([x, y], deg) => { const s = Math.abs(Math.sin(deg * Math.PI / 180)), c = Math.abs(Math.cos(deg * Math.PI / 180)); return [x * c + y * s, x * s + y * c]; };
  // each thing's outlines as they were, of its shape and with the space round it, and how much those grow
  const was = f.things.map(q => {
    const t = f.types[q.t], b = boundsOf(t.cells), mid = [b.x + b.w / 2, b.y + b.h / 2], size = t.size ? [t.size.w, t.size.d] : [b.w * f.cs, b.h * f.cs], a = boundsOf([...t.cells, ...(t.access || []), ...(t.danger || [])]);
    const round = P => { const r = polyRound(P.map(c => turnPoint(c, [0, 0], q.deg))); return [0, 1].map(k => [q.m[k] + r[k], q.m[k] + r[k + 2]]); };
    return { body: round(boxPoly([-size[0] / 2, -size[1] / 2, size[0] / 2, size[1] / 2])), all: round(boxPoly([a.x - mid[0], a.y - mid[1], a.x + a.w - mid[0], a.y + a.h - mid[1]].map(v => v * f.cs))), by: { body: turned(made[q.t].body, q.deg), all: turned(made[q.t].all, q.deg) } };
  });
  for (const k of [0, 1]) {
    const order = was.map((_, i) => i).sort((i, j) => was[i].body[k][0] - was[j].body[k][0]), moved = was.map(() => 0);
    // how far what starts at `v` is shoved by those before it
    const shove = (v, which, upto) => Math.max(0, ...upto.filter(j => was[j][which][k][1] <= v + e).map(j => moved[j] + was[j].by[which][k]));
    order.forEach((i, n) => { const before = order.slice(0, n); moved[i] = Math.max(shove(was[i].body[k][0], 'body', before), shove(was[i].all[k][0], 'all', before)); });
    things.forEach((q, i) => { q.m[k] += moved[i] + was[i].by.body[k] / 2; });
    bays.forEach((b, i) => {
      const src = f.bays[i];
      if (!b.box) { b.at[k] += shove(b.at[k], 'body', order); return; }
      const r = areaRound(src.box), lo = [r.x, r.y][k], hi = lo + [r.w, r.h][k], from = shove(lo, 'body', order), more = Math.max(from, shove(hi, 'body', order), shove(hi, 'all', order)) - from, long = src.box.turn ? null : ['w', 'h'][k];
      b.box[['x', 'y'][k]] += from + (long ? 0 : more / 2);
      if (long) b.box[long] += more; else { b.box.w += more; b.box.h += more; b.box.x -= more / 2; b.box.y -= more / 2; }   // at an angle: more all round
    });
  }
  // its middle is still the middle
  const mid = [0, 1].map(k => { const at = things.map(q => q.m[k]); return at.length ? (Math.min(...at) + Math.max(...at) - Math.min(...f.things.map(q => q.m[k])) - Math.max(...f.things.map(q => q.m[k]))) / 2 : 0; });
  things.forEach(q => { q.m = q.m.map((v, k) => v - mid[k]); });
  bays.forEach(b => { if (b.box) { b.box.x -= mid[0]; b.box.y -= mid[1]; } else b.at = b.at.map((v, k) => v - mid[k]); });
  return { kinds, things, bays, grew: true, from: f.from.map((v, k) => v + mid[k]) };
}

/* ---------- held, and put down ---------- */
// Its things are in the project from here on, as with a single one: undo and saving hear of them once it is down
function takeFav(key) {
  const kept = favById(key), cs = state.grid.cellSize;
  if (!kept) return null;
  if (kept.building) return void takeBuilding(kept);
  const { kinds, ...on } = favOn(kept, cs), f = { ...kept, ...on };
  const entry = undoEntry(), had = new Set(state.types.map(t => t.id)), groups = new Map(), here = kinds.map(kindHere);
  // the name it was given goes with it: one thing by itself, or one bay
  const plain = n => n.replace(/ \d+$/, '').toLowerCase(), own = f.things.length === 1 && !f.bays.length && plain(f.name) !== plain(kinds[f.things[0].t].name) ? f.name : '';
  if (f.bays.length === 1) f.bays = [{ ...f.bays[0], name: f.name.slice(0, 40) }];
  const named = n => { let k = 1, v = n; while (state.instances.some(i => i.label === v)) v = `${n} ${++k}`; return v; };
  const its = f.things.map(q => {
    const t = here[q.t];
    if (q.group && !groups.has(q.group)) groups.set(q.group, uid());
    t.qty++;
    const it = { id: uid(), typeId: t.id, x: 0, y: 0, r: 0, placed: false, pinned: false, label: q.label || (own && named(own)), note: q.note, group: q.group ? groups.get(q.group) : null };
    state.instances.push(it);
    return it;
  });
  carried = { id: its[0]?.id, set: f, its, fresh: here.filter(t => !had.has(t.id)), entry };
  setMode('arrange');
  ui.selected = null; selection.clear(); ui.hoverId = null;
  ui.placing = { id: its[0]?.id, typeId: its[0]?.typeId, set: f, its, deg: 0, r: 0, hasPos: false, ok: false, key: '' };
  cv.style.cursor = 'copy';
  updateSelTools();
  return { placement: '', name: f.name };
}
function favBack(c) {
  const ids = new Set(c.its.map(i => i.id));
  for (const i of c.its) { const t = typeById(i.typeId); if (t && instById(i.id)) t.qty--; }
  state.instances = state.instances.filter(i => !ids.has(i.id));
  state.types = state.types.filter(t => !c.fresh.includes(t));
  autosave();
}
// a bay of the set with the set's middle at `at` (metres): { box, squares }
function favBay(b, set, at, deg) {
  const cs = state.grid.cellSize, turn = p => turnPoint(p, [0, 0], deg).map((v, k) => (v + at[k]) / cs);
  if (b.box) {
    const c = turn([b.box.x + b.box.w / 2, b.box.y + b.box.h / 2]), w = b.box.w / cs, h = b.box.h / cs, box = tidyBox({ x: c[0] - w / 2, y: c[1] - h / 2, w, h, turn: cleanTurn((b.box.turn || 0) + deg) });
    return { box, squares: boxSquares(box) };
  }
  const own = new Set(b.squares.map(String)), n = set.cs, wide = Math.max(...b.squares.map(q => q[0])) + 1, high = Math.max(...b.squares.map(q => q[1])) + 1, squares = [];
  const ends = [[0, 0], [wide, 0], [wide, high], [0, high]].map(([x, y]) => turn([b.at[0] + x * n, b.at[1] + y * n])), xs = ends.map(p => p[0]), ys = ends.map(p => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y < Math.max(...ys); y++) for (let x = Math.floor(Math.min(...xs)); x < Math.max(...xs); x++) {
    const p = turnPoint([(x + 0.5) * cs - at[0], (y + 0.5) * cs - at[1]], [0, 0], -deg);
    if (own.has([Math.floor((p[0] - b.at[0]) / n), Math.floor((p[1] - b.at[1]) / n)].join())) squares.push([x, y]);
  }
  return { box: null, squares };
}
const favBayFits = b => (b.box ? boxFits(b.box) : b.squares.length > 0 && b.squares.every(([x, y]) => bayFree(x, y)));
// Under the pointer, held by its middle. With Snap on it moves by whole squares from where it was saved, so what lined up with the grid still does
function favTo(p, f, alt) {
  const cs = state.grid.cellSize, { cols, rows } = state.grid, set = p.set, base = turnPoint(set.from, [0, 0], p.deg);
  p.f = f; p.alt = alt;
  let at = [f.x * cs, f.y * cs].map((v, k) => (freely(alt) ? v : base[k] + Math.round((v - base[k]) / cs) * cs));
  const lay = () => ({ places: p.its.map((it, k) => { const q = set.things[k], [x, y] = turnPoint(q.m, [0, 0], p.deg); return [it, placeAtAngle({ ...it, placed: true }, at[0] + x, at[1] + y, (q.deg + p.deg) % 360)]; }), bays: set.bays.map(b => favBay(b, set, at, p.deg)) });
  let to = lay();
  const round = to.places.map(([it, q]) => roundAt({ ...it, placed: true }, q)).concat(to.bays.filter(b => b.squares.length).map(b => { const q = b.box ? areaRound(b.box) : null; return q ? [q.x, q.y, q.x + q.w, q.y + q.h] : [Math.min(...b.squares.map(s => s[0])), Math.min(...b.squares.map(s => s[1])), Math.max(...b.squares.map(s => s[0])) + 1, Math.max(...b.squares.map(s => s[1])) + 1]; }));
  const by = [cols, rows].map((far, k) => { const lo = Math.min(...round.map(b => b[k])), hi = Math.max(...round.map(b => b[k + 2])); return lo < 0 ? Math.ceil(-lo - 1e-6) : hi > far ? -Math.ceil(hi - far - 1e-6) : 0; });
  if (by[0] || by[1]) { at = at.map((v, k) => v + by[k] * cs); to = lay(); }
  const key = JSON.stringify([at, p.deg]);
  Object.assign(p, to, { at, x: 0, y: 0, hasPos: true, cell: { x: Math.floor(f.x), y: Math.floor(f.y) } });
  if (key !== p.key) {
    const was = p.its.map(whereIs), ids = new Set(p.its.map(i => i.id));
    p.key = key;
    to.places.forEach(([i, q]) => putPlace(i, q));
    let wrong;
    if (!to.bays.every(favBayFits)) { p.its.forEach((i, k) => putBack(i, was[k])); p.noWall = p.ok = false; return true; }
    try { wrong = errorsOf(checkLayout()).filter(e => e.ids.some(id => ids.has(id))); } finally { p.its.forEach((i, k) => putBack(i, was[k])); }
    // away from a wall is said, but is no reason for red: it may have been saved like that
    p.noWall = wrong.some(e => e.code === 'wall-side'); p.ok = to.bays.every(favBayFits) && !wrong.some(e => e.code !== 'wall-side');
  }
  return true;
}
function drawFavBays(p) {
  g.save();
  p.bays.forEach((b, k) => {
    g.fillStyle = p.set.bays[k].color; g.strokeStyle = favBayFits(b) ? p.set.bays[k].color : '#dc2626'; g.lineWidth = 2;
    g.beginPath();
    if (b.box) { areaOutline(b.box).forEach(([x, y], n) => g[n ? 'lineTo' : 'moveTo'](x * PX, y * PX)); g.closePath(); } else for (const [x, y] of b.squares) g.rect(x * PX, y * PX, PX, PX);
    g.globalAlpha = 0.2; g.fill(); g.globalAlpha = 1; if (b.box) { g.setLineDash([6, 4]); g.stroke(); g.setLineDash([]); }
  });
  g.restore();
}
// A bay let go where not all of it fits goes to the nearest place that takes all of it, if there is one close by. Says how far that is (metres)
const FAV_NEAR = 3;
function favNearest(p) {
  const { f, alt } = p, cs = state.grid.cellSize, n = Math.ceil(FAV_NEAR / cs), from = p.at, tries = [], until = performance.now() + 700;
  for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) if ((x || y) && Math.hypot(x, y) * cs <= FAV_NEAR) tries.push([x, y]);
  tries.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  for (const [x, y] of tries) {
    if (performance.now() > until) break;
    favTo(p, { x: f.x + x, y: f.y + y }, alt);
    if (p.ok) return Math.hypot(p.at[0] - from[0], p.at[1] - from[1]);
  }
  favTo(p, f, alt);
  return 0;
}
function dropFav(p) {
  const moved = !p.ok && p.bays.length && !p.alt ? favNearest(p) : 0, crowded = !p.ok && p.bays.length > 0;
  if (!p.ok && state.settings.strictDrops) return toast('It doesn’t fit there, and View is set to only allow drops that fit');
  pushUndoEntry(carried.entry); carried = null;
  p.places.forEach(([i, q]) => putPlace(i, q));
  let part = 0, none = 0;
  p.bays.forEach((b, k) => {
    const src = p.set.bays[k], fits = favBayFits(b), squares = fits ? b.squares : b.squares.filter(([x, y]) => bayFree(x, y));
    if (!squares.length || state.zones.length >= MAX_ZONES) return void none++;
    if (!fits) part++;
    const z = { id: uid(), name: state.zones.some(q => q.name.toLowerCase() === src.name.toLowerCase()) ? bayName(src.name) : src.name, color: src.color };
    state.zones.push(z);
    layBay(z.id, fits ? b.box : null, squares);
  });
  selection = new Set(p.its.map(i => i.id)); ui.selected = p.its.at(-1)?.id || null;
  ui.placing = null; cv.style.cursor = 'default';
  markBase(); refreshAll();
  const n = p.its.length;
  if (crowded) return toastAct(`${p.set.name} is down, but there is no room for all of it there or close by${none ? ': a bay in it was left out' : part ? ': its bay covers only the free floor' : ''}.`, 'Undo', undo);
  toast(`${p.set.name} is down${moved ? `, ${fmtM(moved)} m from there, where all of it fits` : ''}.${none ? ' A bay in it was left out: there is no free floor for it there.' : part ? ' Its bay covers only the free floor there.' : ''}${p.set.grew ? ` Shapes were rounded up to this floor’s ${fmtM(state.grid.cellSize)} m squares, and the rest moved over to make room.` : ''}${n > 1 ? ' Drag any of them to move them all.' : ''} Undo takes it back`);
}
// from the keyboard: the free place nearest the middle of what is in view, or the middle itself
function dropFavAnywhere(p) {
  const v = $('#canvasWrap').getBoundingClientRect(), r = cv.getBoundingClientRect(), { cols, rows } = state.grid, until = performance.now() + 600;
  const mid = [between(((v.left + v.right) / 2 - r.left) / ui.px, 0, cols), between(((v.top + v.bottom) / 2 - r.top) / ui.px, 0, rows)], tries = [];
  for (let y = 0; y < rows; y += 2) for (let x = 0; x < cols; x += 2) tries.push([x, y]);
  tries.sort((a, b) => Math.hypot(a[0] - mid[0], a[1] - mid[1]) - Math.hypot(b[0] - mid[0], b[1] - mid[1]));
  for (const [x, y] of tries) { favTo(p, { x, y }, false); if (p.ok || performance.now() > until) break; }
  if (!p.ok) favTo(p, { x: mid[0], y: mid[1] }, false);
  dropFav(p);
}
function wireFavs() {
  readFavs(); renderFavs();
  $('#shelfList').addEventListener('click', e => { const b = e.target.closest('[data-fav]'); const f = b && favs.find(q => q.id === b.dataset.fav); if (f) openShare({ fav: f }); });
  window.addEventListener('storage', e => { if (e.key === FAVS_KEY) { readFavs(); renderFavs(); } });
}
wireFavs();
