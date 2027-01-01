/* ===================== DOORS SHARED WITH THE SITE =====================
   A door in an outside wall of a building's lowest storey also shows on the building out on the site. It is kept once, as the
   object inside; the site works out where it is. A route that ends at one can carry on on the other side: the route inside
   has `from` (the site route's id) and `fromEnd` (0 its start, 1 its end), and the two keep the same vehicle and trips. */
const isDoor = t => t.placement === 'wall' && t.libraryKey !== 'window';   // vehicles or people go through it
// the doors of a place, in the site's squares: a box over the edge of the area, and the middle of the opening on that edge
function siteDoors(a) {
  const p = a.kind === 'building' && placeOf(a.id), f = p && p.storeys[0];
  if (!f) return [];
  const s = f.s, cs = s.grid.cellSize, cs0 = siteState().grid.cellSize, out = [];
  withFloor(s, () => {
    for (const i of s.instances) {
      const t = i.placed && s.types.find(x => x.id === i.typeId);
      if (!t || !isDoor(t)) continue;
      const rots = getRots(t), ro = rots[Math.min(i.r, rots.length - 1)];
      const x = (i.x * cs - f.ox) / cs0, y = (i.y * cs - f.oy) / cs0, w = ro.w * cs / cs0, h = ro.h * cs / cs0;
      const cx = x + w / 2, cy = y + h / 2, flat = ro.w >= ro.h;
      // the outside wall it is in: the edge it lies along. One in an inner wall is no way in from the site
      const k = flat ? 1 : 0, along = flat ? cx : cy, off = e => Math.abs(e.a[k] - (flat ? cy : cx));
      const e = areaEdges(a).filter(e => ['top', 'bottom'].includes(e.side) === flat && along >= Math.min(e.a[1 - k], e.b[1 - k]) && along <= Math.max(e.a[1 - k], e.b[1 - k])).sort((m, n) => off(m) - off(n))[0];
      if (!e || off(e) * cs0 > 1.2) continue;
      const side = e.side, mid = flat ? [a.x + cx, a.y + e.a[1]] : [a.x + e.a[0], a.y + cy];
      out.push({ id: i.id, name: nameOf(i), area: a.id, side, flat, at: mid, mid: turnedWith(a, mid), ...(a.turn ? { turned: a } : {}), wide: flat ? w : h, inside: [i.x + ro.w / 2, i.y + ro.h / 2] });
    }
  });
  return out;
}
const allSiteDoors = () => fullTraffic(siteState().traffic).areas.flatMap(siteDoors);
// is this site square in the opening of one of the building's doors, no more than 2 m in?
function inSiteDoor(doors, x, y) {
  const m = siteState().grid.cellSize, deep = Math.max(1, 2 / m);
  return doors.some(d => {
    const [along, off] = byDoor(d, x + 0.5, y + 0.5);
    return Math.abs(along) <= d.wide / 2 + 1 && Math.abs(off) <= deep;
  });
}
function drawSiteDoors(G, px, a) {
  if (site.at) return;
  const doors = siteDoors(a), t = Math.max(4, 0.5 / state.grid.cellSize * px);
  withTurn(G, px, a, () => {
  G.save();
  for (const d of doors) {
    const x = d.at[0] * px, y = d.at[1] * px, w = d.wide * px;
    const box = d.flat ? [x - w / 2, d.side === 'top' ? y - 1 : y - t + 1, w, t] : [d.side === 'left' ? x - 1 : x - t + 1, y - w / 2, t, w];
    G.fillStyle = '#dbeafe'; G.strokeStyle = '#0369a1'; G.lineWidth = Math.max(1, markPx(px) * 0.08);
    G.fillRect(...box); G.strokeRect(...box);
  }
  G.restore();
  });
}

/* ---------- a door added from the site ---------- */
async function startSiteDoor(area) {
  const sort = await dialog({ title: 'Add a door', msg: 'Which sort of door?', okText: 'Roller door, 4 m', otherText: 'Pedestrian door, 1 m' });
  if (!sort || site.at || !areaOnSite(area)) return;
  ui.siteDoorSort = sort === 'other' ? 'pedestrian' : 'roller';
  ui.siteDoor = area;
  cv.style.cursor = 'crosshair';
  toast('Click the edge of the building where the door goes. Esc to stop');
}
function endSiteDoor() { ui.siteDoor = null; cv.style.cursor = 'default'; }
// puts one on the edge nearest to this spot. f: the storey it goes in, cs0: the site's square in metres. False when there is no room
function doorInEdge(a, f, cs0, sx, sy, sort) {
  const cs = f.s.grid.cellSize;
  // the nearest point on the edge, then half a wall in
  [sx, sy] = unturned(a, [sx, sy]);
  const { side, at } = areaEdges(a).map(({ side, a: p, b: q }) => {
    const at = [a.x + between(sx - a.x, Math.min(p[0], q[0]), Math.max(p[0], q[0])), a.y + between(sy - a.y, Math.min(p[1], q[1]), Math.max(p[1], q[1]))];
    return { side, at, d: Math.hypot(sx - at[0], sy - at[1]) };
  }).sort((m, n) => m.d - n.d)[0];
  const mx = ((at[0] - a.x) * cs0 + f.ox) / cs + (side === 'left' ? 0.5 : side === 'right' ? -0.5 : 0), my = ((at[1] - a.y) * cs0 + f.oy) / cs + (side === 'top' ? 0.5 : side === 'bottom' ? -0.5 : 0);
  return withFloor(f.s, () => {
    const preset = LIBRARY.find(l => l.key === sort), t = libType(preset, preset.w, preset.d, 1, uniqueName(preset.name));
    const r = side === 'top' || side === 'bottom' ? 0 : 1;
    for (const back of [0, 1, -1, 2, -2, 3, -3, 4, -4].map(k => k * 2)) {   // a door too near a corner slides along to fit
      const ro = getRots(t)[r], bx = mx + (r ? 0 : back), by = my + (r ? back : 0), best = nearestWall(t, bx - ro.w / 2, by - ro.h / 2, r);
      const now = best && getRots(t)[best.r];
      if (!best || (now.w >= now.h) !== (r === 0)) continue;
      const taken = new Set(state.instances.filter(i => i.placed).flatMap(i => cellsOf(i).map(String)));
      if (now.cells.some(([dx, dy]) => taken.has(String([best.x + dx, best.y + dy])))) continue;
      state.types.push(t);
      syncInstances(t, false);
      Object.assign(putAt(state.instances.find(i => i.typeId === t.id), best.x, best.y, best.r), { placed: true, pinned: true });
      return true;
    }
    return false;
  });
}
function addSiteDoor(area, sx, sy, sort = 'roller') {
  const a = areaOnSite(area), root = siteState();
  if (!a || site.at) return false;
  let p = placeOf(area);
  if (!p) (root.places = root.places || []).push(p = { area, storeys: [makeStorey(a, 'Ground')] });
  const f = p.storeys[0], cs0 = root.grid.cellSize;
  const step = JSON.stringify({ onFloor: { area, storey: f.id }, ...JSON.parse(withFloor(f.s, undoEntry)) });
  const done = doorInEdge(a, f, cs0, sx, sy, sort);
  if (!done) { toast(sort === 'roller' ? 'There is no room for a 4 m door there. Open the building to add a smaller one' : 'There is no room for a door there'); return false; }
  pushUndoEntry(step);
  forgetPictures(f);
  refreshAll();
  toast(sort === 'roller' ? 'Roller door added, 4 m wide. Open the building to change its size' : 'Pedestrian door added, 1 m wide');
  return true;
}

/* ---------- routes that go through ---------- */
// site routes with an end at a door of this building: [{ route, end, door }]
function routesAtDoors(area) {
  const a = areaOnSite(area), doors = a ? siteDoors(a) : [], m = siteState().grid.cellSize, out = [];
  if (doors.length) for (const route of fullTraffic(siteState().traffic).routes) for (const end of [0, 1]) {
    const [x, y] = route.pts[end ? route.pts.length - 1 : 0];
    const door = doors.find(d => { const [along, off] = byDoor(d, x, y); return Math.abs(along) <= d.wide / 2 + 0.5 && Math.abs(off) * m <= 2; });
    if (door) out.push({ route, end, door });
  }
  return out;
}
const onLowest = () => !!site.at && placeOf(site.at.area).storeys[0].id === site.at.storey;
// the ones that nothing carries on from yet, on the floor that is open
function routesToCarryOn() {
  if (!onLowest()) return [];
  const have = new Set(fullTraffic(state.traffic).routes.filter(r => r.from).map(r => r.from + r.fromEnd));
  return routesAtDoors(site.at.area).filter(x => !have.has(x.route.id + x.end));
}
function carryOn({ route, end, door }) {
  goTraffic(2);
  Object.assign(ui.traffic.next, { vehicle: route.vehicle, width: route.width, twoWay: route.twoWay });
  setTool('route');
  ui.traffic.draft = { kind: 'route', pts: [door.inside.slice()], from: route.id, fromEnd: end };
  trafficChanged();
  toast(`Click along the way it goes inside, from ${door.name}. Double-click to finish`);
}
// what a new route takes from the one it carries on
function carriedFrom(d) {
  const r = d.from && fullTraffic(siteState().traffic).routes.find(x => x.id === d.from);
  if (!r) return {};
  // one-way and leaving the building: it was drawn from the door, but is driven towards it
  return { name: r.name, vehicle: r.vehicle, width: r.width, twoWay: r.twoWay, ...(r.often ? { often: r.often } : {}), from: r.id, fromEnd: d.fromEnd, ...(!r.twoWay && !d.fromEnd ? { pts: d.pts.slice().reverse() } : {}) };
}
// the floor being left passes the vehicle, direction and trips on to the other side
function shareRoutes(at) {
  const outside = fullTraffic(siteState().traffic).routes, byId = new Map(outside.map(r => [r.id, r]));
  const same = (to, r) => { for (const k of ['name', 'vehicle', 'twoWay', 'often']) if (r[k] === undefined) delete to[k]; else to[k] = r[k]; };
  for (const p of siteState().places || []) {
    const f = p.storeys[0], open = at && at.area === p.area;
    if (at && (!open || f.id !== at.storey)) continue;
    for (const r of fullTraffic(f.s.traffic).routes) {
      if (!r.from) continue;
      const o = byId.get(r.from);
      if (!o) { delete r.from; delete r.fromEnd; } else if (open) same(o, r); else same(r, o);
    }
    if (!at) forgetPictures(f);
  }
}
function wireDoors() {
  $('#tpDoor').onclick = () => startSiteDoor(selThing().id);
  cv.addEventListener('pointerdown', e => {
    if (!ui.siteDoor) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const p = cellAtF(e), area = ui.siteDoor;
    endSiteDoor();
    addSiteDoor(area, p.x, p.y, ui.siteDoorSort);
  }, true);
  window.addEventListener('keydown', e => { if (ui.siteDoor && e.key === 'Escape') { e.stopImmediatePropagation(); endSiteDoor(); toast('Stopped'); } }, true);
}
