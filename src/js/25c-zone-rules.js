/* What each kind of area allows, and the checks that come from it. Agreed by the foreman, lean and safety panel.
   They point things out from the drawing. None of them shows that a site is safe, and no distance is ever made up. */
// who a vehicle route may not go through, with the vehicles that belong there anyway
const PEOPLE_ZONES = { peopleonly: [], driver: [], muster: [], nogo: [], testing: [], picking: ['picker', 'pallet', 'robot'], lift: ['crane', 'cranetruck', 'pickcarry', 'telehandler'] };
// work happens here, so a route may end here but not pass through
const WORK_ZONES = ['loading', 'dock', 'bay', 'charging', 'service', 'danger'];
// plant works here: nobody walks through it to get to the driver safety zone
const PLANT_ZONES = ['plantwork', 'plantonly', 'lift', 'testing'];
// machines that can reach up, or carry high
const REACHING_UP = ['cranetruck', 'lowloader', 'container', 'forklift', 'reach', 'picker', 'telehandler', 'ewp', 'crane', 'pickcarry', 'loader', 'excavator', 'dump'];
const SPARK_ZONES = ['danger', 'service', 'charging'];
// nobody should be walking here, and a driver should not be waiting here
const NO_WALKING = ['loading', 'dock', 'plantwork', 'plantonly', 'reversing', 'nogo', 'lift', 'testing'];
const NO_WAITING = ['loading', 'dock', 'plantwork', 'plantonly', 'reversing', 'crane', 'lift', 'testing'];
/* Which areas count past the walls of a building (20b-whole-site.js), and what stops them:
   line   someone drew a line for people to stay out of. It means what it covers, whatever walls are under it
   above  a load goes over the roof, so walls don't stop it from outside. Under a roof the walls do, and a doorway lets it out
   door   what happens on the floor: sparks, fumes, machines and forklifts. Walls stop it, a doorway lets it through
   A kind that is not here stays on its own floor. It is a place for something (parking, racking, people), not something that
   reaches. An overhead hazard is above the roof, so nothing inside can touch it. */
const AREA_REACH = { nogo: 'line', crane: 'above', lift: 'above', danger: 'door', hotwork: 'door', testing: 'door', charging: 'door', service: 'door',
  loading: 'door', dock: 'door', plantwork: 'door', plantonly: 'door', reversing: 'door' };
const isPlant = r => !!VEHICLES[r.vehicle].plant, isBig = r => isPlant(r) || !!VEHICLES[r.vehicle].heavy;
const boxInside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;

// A loading area with no room to load its truck, either way round: as long as the truck and 3.5 m wide, whatever the class (service bays
// in AS 2890.2:2018, read first hand). A guide, so it only warns. Not for repair bays. Docks are left out: the truck may stand outside
const LOAD_WIDE = 3.5;
function tooSmallFor(a) {
  if (a.kind !== 'loading' || (a.how === 'hand' && !a.truck)) return false;
  const cs = state.grid.cellSize, w = a.w * cs + 0.01, h = a.h * cs + 0.01, k = truckFor(a), l = TRUCK_LONG[k];
  return !((w >= l && h >= LOAD_WIDE) || (h >= l && w >= LOAD_WIDE));
}
// How wide a road is where a truck turns, a guide from AS 2890.2:2018, table 3.1: the inside radius it is for, one way, two-way, and two-way where
// drivers can't see each other. Only what the table gives: nothing for tighter bends, low loaders or three trailers. A rigid truck of no class goes by the heavy one
const HEAVY_BEND = ['a heavy rigid truck', '40 to 49', 4.5, 7.4, 8.7], SEMI_BEND = ['a semi-trailer', '40 to 49', 5.2, 8.1, 10.1];
const ROAD_BENDS = { mediumrigid: ['a medium rigid truck', '25 to 39', 4.2, 7.1, 8.1], heavyrigid: HEAVY_BEND, rigid: HEAVY_BEND, cranetruck: HEAVY_BEND, waste: HEAVY_BEND, fuel: HEAVY_BEND,
  semi: SEMI_BEND, container: SEMI_BEND, roadtrain: ['a B-double', '60 to 79', 4.8, 7.7, 9.3], roadtrain2: ['a road train with two trailers', '70 to 89', 5.1, 8, 9.9] };
// the points where a route turns 30 degrees or more within 20 m, so that a curve drawn with many points counts too
function routeBends(r) {
  const legs = segsOf(r.pts).map(({ a, b }) => ({ b, dir: Math.atan2(b[1] - a[1], b[0] - a[0]), long: Math.hypot(b[0] - a[0], b[1] - a[1]) * state.grid.cellSize })), out = [];
  for (let i = 0; i + 1 < legs.length; i++) {
    let turn = 0, far = 0;
    for (let j = i + 1; j < legs.length && far <= 20; far += legs[j++].long) {
      const d = legs[j].dir - legs[j - 1].dir;
      turn += Math.atan2(Math.sin(d), Math.cos(d));
      if (Math.abs(turn) > Math.PI / 6 - 1e-6) { for (let k = i; k < j; k++) if (!out.includes(legs[k].b)) out.push(legs[k].b); break; }
    }
  }
  return out;
}
// does the middle line of a route go through an area without either end stopping there?
function passesThrough(r, a) {
  const reach = halfWidth(r) + 1, ends = [r.pts[0], r.pts[r.pts.length - 1]];
  if (ends.some(p => byArea(a, p, reach))) return false;
  return segsOf(r.pts).some(({ a: p, b: q }) => {
    const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) * 2));
    for (let i = 0; i <= n; i++) if (inArea(a, p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n)) return true;
    return false;
  });
}
// does a barrier or a wall lie between these two points?
function partedBy(x0, y0, x1, y1, t, solid) {
  const side = (ax, ay, bx, by, x, y) => Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax));
  for (const b of t.barriers) for (const { a, b: q } of segsOf(b.pts))
    if (side(x0, y0, x1, y1, ...a) !== side(x0, y0, x1, y1, ...q) && side(...a, ...q, x0, y0) !== side(...a, ...q, x1, y1)) return true;
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2)), cols = state.grid.cols;
  for (let i = 1; i < n; i++) { const x = Math.floor(x0 + (x1 - x0) * i / n), y = Math.floor(y0 + (y1 - y0) * i / n); if (onDrawingSquare(x, y) && solid[y * cols + x] === 2) return true; }
  return false;
}
// places where people walk or stand right beside a route with nothing between. Where the walkway crosses is not beside
function besideRoute(r, t, solid) {
  const { cols, cellSize } = state.grid, under = new Set(routeSquares(r).map(String)), hw = halfWidth(r), near = Math.max(1, Math.round(0.5 / cellSize)) + 0.01, found = [];
  const people = t.areas.filter(a => PEOPLE_ZONES[a.kind] && ['peopleonly', 'driver', 'muster', 'picking'].includes(a.kind) && !PEOPLE_ZONES[a.kind].includes(r.vehicle));
  const walks = (x, y) => onDrawingSquare(x, y) && solid[y * cols + x] === 4;
  const seen = new Set(), look = Math.ceil(near);
  for (const key of under) {
    const [x, y] = key.split(',').map(Number);
    for (let dy = -look; dy <= look; dy++) for (let dx = -look; dx <= look; dx++) {
      const a = x + dx, b = y + dy, k = a + ',' + b;
      if (seen.has(k) || under.has(k) || !onDrawingSquare(a, b)) continue;
      seen.add(k);
      if (!walks(a, b) && !people.some(z => inArea(z, a, b))) continue;
      const at = nearestRoute(a + 0.5, b + 0.5, [r]);
      if (at.d > hw + near || at.t <= 0 || at.t >= 1) continue;
      // a walkway that goes on under the route here is a crossing
      const ox = Math.sign(at.x - a - 0.5), oy = Math.sign(at.y - b - 0.5);
      let across = false;
      if (walks(a, b)) for (let s = 1; s <= look + 1; s++) if ((under.has((a + ox * s) + ',' + b) && walks(a + ox * s, b)) || (under.has(a + ',' + (b + oy * s)) && walks(a, b + oy * s))) across = true;
      if (across || partedBy(a + 0.5, b + 0.5, at.x, at.y, t, solid)) continue;
      found.push([a, b]);
    }
  }
  return patches(found).filter(p => p.length > 1 && Math.max(...[0, 1].map(i => Math.max(...p.map(c => c[i])) - Math.min(...p.map(c => c[i])) + 1)) * cellSize >= 1).flat();
}
// Can the driver walk from the truck to a safety zone without crossing vehicles or plant? Says what is in the way, or null.
// Nothing is said when there is no way to walk there at all, as the drawing may be missing a door
function driverWalk(a, zones, t, solid) {
  const { cols, rows } = state.grid, frames = t.crossings.map(crossingFrame), risky = new Map();
  for (const r of t.routes) for (const [x, y] of routeSquares(r)) if (!inArea(a, x, y) && !frames.some(f => inFrame(x + 0.5, y + 0.5, f, 0.5))) risky.set(x + ',' + y, quoted(r.name));
  for (const z of t.areas) if (PLANT_ZONES.includes(z.kind)) for (const [x, y] of areaSquares(z)) if (!inArea(a, x, y)) risky.set(x + ',' + y, quoted(thingName('area', z)));
  const bodies = new Set();
  for (const o of itemsFor(null, false)) if (o.t.placement !== 'wall') for (const [dx, dy] of o.ro.cells) bodies.add((o.x + dx) + ',' + (o.y + dy));
  const open = new Set();
  for (const o of itemsFor(null, false)) if (o.t.placement === 'wall' && o.t.passage) for (const [dx, dy] of o.ro.cells) open.add((o.x + dx) + ',' + (o.y + dy));
  const walk = careful => {
    const queue = areaSquares(a), seen = new Uint8Array(cols * rows);
    for (const [x, y] of queue) seen[y * cols + x] = 1;
    for (const [x, y] of queue) {
      if (zones.some(z => inArea(z, x, y))) return true;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const p = x + dx, q = y + dy, k = p + ',' + q;
        if (!onDrawingSquare(p, q) || seen[q * cols + p] || bodies.has(k)) continue;
        const v = solid[q * cols + p];
        if (((v === 0 || v === 2) && !open.has(k)) || (careful && risky.has(k))) continue;
        seen[q * cols + p] = 1; queue.push([p, q]);
      }
    }
    return false;
  };
  if (walk(true) || !walk(false)) return null;
  // the straight way over shows what they would cross
  const z = zones[0], from = [a.x + a.w / 2, a.y + a.h / 2], to = [z.x + z.w / 2, z.y + z.h / 2], n = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) * 2), names = new Set(), cells = [];
  for (let i = 0; i <= n; i++) { const c = [Math.floor(from[0] + (to[0] - from[0]) * i / n), Math.floor(from[1] + (to[1] - from[1]) * i / n)], k = String(c); if (risky.has(k)) { names.add(risky.get(k)); cells.push(c); } }
  return { names: [...names], cells };
}
// What on the open floor an area from another floor does not go with, by the same rules as on one floor. `squares` are the ones it takes in.
// Each: { rule, rank, things: [{ said, cells }], does: [for one, for more] }
function reachedBy(a, squares) {
  const t = trafficNow(), { cols, cells } = state.grid, on = new Set(squares.map(([x, y]) => y * cols + x)), out = [], inIt = ([x, y]) => on.has(y * cols + x);
  const add = (rank, rule, things, does, tail, hint) => { if (things.length) out.push({ rank, rule, things, does, tail, hint }); };
  const routes = t.routes.map(r => ({ said: quoted(r.name), pts: r.pts, width: r.width, from: r.from, r, cells: routeSquares(r).filter(c => inIt(c) && pointInBand(c[0] + 0.5, c[1] + 0.5, { ...r, width: r.width - 0.02 })) })).filter(q => q.cells.length);
  // goes through without either end stopping there
  const past = routes.filter(({ r, cells: c }) => c.some(([x, y]) => nearestRoute(x + 0.5, y + 0.5, [r]).d < 0.75) &&
    ![r.pts[0], r.pts[r.pts.length - 1]].some(([x, y]) => squares.some(([p, q]) => Math.hypot(Math.max(p - x, 0, x - p - 1), Math.max(q - y, 0, y - q - 1)) <= halfWidth(r) + 1)));
  const painted = v => { const c = squares.filter(([x, y]) => cells[y * cols + x] === v); return c.length ? [{ said: v === 4 ? 'A green walkway' : 'Floor marked keep clear', cells: c }] : []; };
  const areas = kinds => t.areas.filter(b => kinds.includes(b.kind)).map(b => ({ said: quoted(thingName('area', b)), kind: b.kind, cells: areaSquares(b), b })).filter(q => q.cells.some(inIt));
  if (PEOPLE_ZONES[a.kind]) add(1, 'through', routes.filter(q => !PEOPLE_ZONES[a.kind].includes(q.r.vehicle)), ['goes through', 'go through']);
  if (a.kind === 'plantonly') add(3, 'plantonly', routes.filter(q => !VEHICLES[q.r.vehicle].plant), ['is not for mobile plant, but goes through', 'are not for mobile plant, but go through']);
  if (WORK_ZONES.includes(a.kind)) add(3, 'workthrough', past, ['drives through', 'drive through'], ' without stopping there.', 'Send through traffic another way, so nobody passes while work is going on.');
  if (a.kind === 'crane') { add(6, 'undercrane', past, ['goes under', 'go under'], '. Keep vehicles out while it lifts.'); add(6, 'walkcrane', painted(4), ['goes under'], '. Keep people out while it lifts.'); }
  if (NO_WALKING.includes(a.kind)) add(2, 'walkarea', painted(4), ['goes through']);
  if (NO_WAITING.includes(a.kind)) add(2, 'driverin', areas(['driver']), ['overlaps', 'overlap'], '. A driver needs to wait clear of it.');
  if (a.kind === 'hotwork') add(1, 'spark', areas(SPARK_ZONES), ['is in reach of', 'are in reach of'], '. Keep sparks and flames away from fuel, gas and batteries.');
  if (SPARK_ZONES.includes(a.kind)) add(1, 'spark', areas(['hotwork']), ['reaches', 'reach'], '. Keep sparks and flames away from fuel, gas and batteries.');
  if (a.kind === 'danger') add(3, 'keepclear', painted(3), ['is covered by']);
  return out;
}
// the warnings that come from what each area is for. `add` is trafficIssues' own
function zoneIssues(t, add, on, draw) {
  const called = a => quoted(thingName('area', a)), ofKind = (...kinds) => t.areas.filter(a => kinds.includes(a.kind)), solid = solidCells();
  for (const r of t.routes) {
    const q = quoted(r.name), beside = isBig(r) ? besideRoute(r, t, solid) : [];
    if (beside.length) add(2, 'beside:' + r.id, `People are right beside ${q} with nothing between.`, beside, draw('barrier', null, 'Draw a barrier'), 'Move the route or the people apart first. If you can’t, put a barrier there.');
    const through = ofKind(...WORK_ZONES).filter(a => passesThrough(r, a));
    if (through.length) add(3, 'workthrough:' + r.id, `${q} drives through ${someOf(through.map(called))} without stopping there.`, through.flatMap(a => on(r, a)), null, 'Send through traffic another way, so nobody passes while work is going on.');
    const under = ofKind('crane').filter(a => on(r, a).length && passesThrough(r, a));
    if (under.length) add(6, 'undercrane:' + r.id, `${q} goes under ${someOf(under.map(called))}. Keep vehicles out while it lifts.`, under.flatMap(a => on(r, a)));
    const over = REACHING_UP.includes(r.vehicle) ? ofKind('overhead').filter(a => on(r, a).length) : [];
    if (over.length) add(2, 'overhead:' + r.id, `${q} goes under ${someOf(over.map(a => called(a) + (a.clear ? ` (clear height: ${a.clear})` : '')))}. Check the height with the boom, mast, tray or load raised.`, over.flatMap(a => on(r, a)));
    const guide = ROAD_BENDS[r.vehicle], wide = guide && guide[r.twoWay ? 3 : 2], bends = guide && r.width < wide - 0.001 ? routeBends(r) : [];
    if (bends.length) add(5, 'bend:' + r.id, `${q} is ${fmtSize(r.width)} m wide and bends, where a truck needs more room. As a guide, ${guide[0]} needs ${fmtSize(wide)} m in a gentle bend${r.twoWay ? ` (${fmtSize(guide[4])} m where drivers can’t see each other)` : ''} and more in a tight one.`,
      routeSquares(r).filter(([x, y]) => bends.some(p => Math.hypot(x + 0.5 - p[0], y + 0.5 - p[1]) <= halfWidth(r) + 1)),
      { label: `Make it ${fmtSize(wide)} m wide`, run: () => { pushUndo(); trafficEdit().routes.find(o => o.id === r.id).width = wide; refreshAll(); } },
      `A gentle bend here is ${guide[1]} m in radius at its inside edge. For a tighter one, check the turning path of your truck.`);
    if (r.reverse) {
      const { cols, cells } = state.grid, walked = on(r, { x: 0, y: 0, w: state.grid.cols, h: state.grid.rows }).filter(([x, y]) => cells[y * cols + x] === 4);
      if (walked.length) add(1, 'backwalk:' + r.id, `Vehicles reverse along ${q} where people walk.`, walked, null, 'A driver reversing can’t see people behind. Move the walkway, or change the route so nobody has to reverse.');
    }
  }
  const under = ofKind('crane').map(a => [a, areaSquares(a).filter(([x, y]) => state.grid.cells[y * state.grid.cols + x] === 4)]).filter(([, c]) => c.length);
  if (under.length) add(6, 'walkcrane', `A green walkway goes under ${someOf(under.map(([a]) => called(a)))}. Keep people out while it lifts.`, under.flatMap(([, c]) => c));
  const small = ofKind('loading').filter(tooSmallFor);
  for (const a of small) add(2, 'small:' + a.id, `${called(a)} is too small to load its truck (${truckSpace(truckFor(a, t))}, ${a.truck ? 'an example size' : 'an example size, from the longest on its routes'}). As a guide, allow ${TRUCK_LONG[truckFor(a, t)]} × ${LOAD_WIDE} m.`, areaSquares(a), null, 'Allow room for the machine that loads it as well.');
  const zones = ofKind('driver'), clear = zones.filter(z => !solidAreas(t).some(b => areaWithin(z, b)));
  if (clear.length) for (const a of t.areas.filter(isLoading)) {
    const bad = driverWalk(a, clear, t, solid);
    if (bad) add(2, 'walkto:' + a.id, `To get from ${called(a)} to a driver safety zone, a driver who has parked has to cross ${bad.names.length ? someOf(bad.names) : 'a vehicle route or plant area'} away from a crossing.`, bad.cells,
      draw('area', 'driver', 'Draw a nearer driver safety zone'));
  }
  for (const a of ofKind('hotwork')) {
    const by = ofKind(...SPARK_ZONES).filter(b => areasTouch(a, b));
    if (by.length) add(1, 'spark:' + a.id, `${called(a)} touches ${someOf(by.map(called))}. Keep sparks and flames away from fuel, gas and batteries.`, areaSquares(a));
  }
  // painted keep clear means exits, switchboards and extinguishers
  const { cols, cells } = state.grid, keep = ([x, y]) => cells[y * cols + x] === 3;
  const blocked = [...t.routes.map(r => [quoted(r.name), on(r, { x: 0, y: 0, w: cols, h: state.grid.rows }).filter(keep)]),
    ...t.areas.filter(a => parked(a) || ['goods', 'staging', 'racking', 'building', 'solid', 'danger'].includes(a.kind)).map(a => [called(a), areaSquares(a).filter(keep)])].filter(([, c]) => c.length);
  if (blocked.length) add(3, 'keepclear', `${someOf(blocked.map(([n]) => n))} ${blocked.length > 1 ? 'cover' : 'covers'} floor marked keep clear.`, blocked.flatMap(([, c]) => c));
  for (const b of solidAreas(t)) {
    const n = t.areas.filter(a => a !== b && !SOLID_KINDS.includes(a.kind) && areaWithin(a, b)).length + t.routes.filter(r => r.pts.every(([x, y]) => inArea(b, x, y))).length;
    if (n) add(0, 'inside:' + b.id, `Things are drawn inside ${called(b)}, which is solid. Draw a building you work in as walls with doorways.`, areaSquares(b));
  }
}

// The planner is for organising the work first. The main list says whether the plan works: does it fit, can vehicles get
// there, do routes and walkways clash. These are the safety notes: see 25d-safety.js
const SAFETY_CHECKS = ['beside', 'bend', 'overhead', 'undercrane', 'walkcrane', 'backwalk', 'reversing', 'walkto', 'spark', 'keepclear', 'nodriver', 'driverin', 'hump', 'nomuster', 'nopeopleentry', 'speed'];
// hard rules: always in the main list. A site can write down its reason, but the line stays
const HARD_RULES = ['sight', 'through', 'solid'];
const isHard = i => HARD_RULES.includes(i.key.split(':')[0]);
const isSafety = i => SAFETY_CHECKS.includes(i.key.split(':')[0]);
// routes nothing can drive along as drawn, with things where `map` has them. The layout and its printed sheet say so too
const shutRoutes = (ev, map = null) => allTrafficIssues(ev, map).filter(i => ['wall', 'into', 'solid'].includes(i.key.split(':')[0]) && !acceptedFor(trafficNow(), i));
const workIssues = () => trafficIssues().filter(i => !isSafety(i));

/* ---------- accepted, with a reason ---------- */
// Something that concerns more than one floor is accepted once for them all: a line that lies across two floors (`wide`, with a mark
// for how both sides stand, see acrossIssues), and what a site needs only one of. It is kept on the floor it was accepted on
const SITE_WIDE = ['noentrance', 'nopeopleentry', 'nomuster', 'speed'];
const isWide = i => !!i.wide || SITE_WIDE.includes(i.key);
function otherFloors() {
  const root = siteState();
  return (root.places || []).length ? [{ s: root, at: null }, ...root.places.flatMap(p => p.storeys.map(f => ({ s: f.s, at: { area: p.area, storey: f.id } })))].filter(f => f.s !== state) : [];
}
const anyFloor = fn => fn(trafficNow()) || otherFloors().some(f => f.s.traffic && fn(fullTraffic(f.s.traffic)));
const markOf = i => { if (i.mark) return i.mark; let h = 7; for (const c of i.text + JSON.stringify(i.cells)) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36); };
const acceptedIn = (t, i) => ((t && t.accepted) || []).find(a => a.key === i.key && a.mark === markOf(i));
const acceptedFor = (t, i) => acceptedIn(t, i) || (isWide(i) ? otherFloors().map(f => acceptedIn(f.s.traffic, i)).find(Boolean) : undefined);
// what is still open: anything accepted comes back if the drawing changes there
function trafficIssues(ev = ui.lastEval) { const t = trafficNow(), all = allTrafficIssues(ev); return t.accepted.length || all.some(isWide) ? all.filter(i => isHard(i) || !acceptedFor(t, i)) : all; }
function acceptedIssues(ev = ui.lastEval) { const t = trafficNow(); return t.accepted.length || otherFloors().length ? allTrafficIssues(ev).map(i => ({ ...i, by: acceptedFor(t, i) })).filter(i => i.by) : []; }
function acceptIssue(key, why, who) {
  const i = trafficIssues().find(q => q.key === key);
  if (!i || !why.trim() || !who.trim()) return false;
  pushUndo();
  const t = trafficEdit();
  t.accepted = t.accepted.filter(a => a.key !== key).slice(-(TRAFFIC_MAX.accepted - 1)).concat({ key, mark: markOf(i), why: why.trim().slice(0, 300), who: who.trim().slice(0, 80), when: planDate(new Date()) });
  ui.traffic.accepting = ui.traffic.look = null;
  refreshAll();
  return true;
}
function reopenIssue(key) {
  const i = allTrafficIssues().find(q => q.key === key), far = i && isWide(i) ? otherFloors().filter(f => acceptedIn(f.s.traffic, i)) : [];
  // Undo goes to the floor the reason was on
  if (!far.length || trafficNow().accepted.some(a => a.key === key)) pushUndo();
  else pushUndoEntry(JSON.stringify({ ...JSON.parse(withFloor(far[0].s, undoEntry)), onFloor: far[0].at || undefined }));
  for (const s of [state, ...far.map(f => f.s)]) if (s.traffic && s.traffic.accepted) s.traffic.accepted = s.traffic.accepted.filter(a => a.key !== key);
  refreshAll();
}

/* ---------- what the planner has not looked at ---------- */
function notChecked(t = trafficNow()) {
  if (!trafficDrawn(t)) return [];
  const out = [], loads = t.areas.filter(isLoading);
  out.push('Blind corners and doorways: walk the site and look.');
  if (loads.length) out.push('A parked truck hides its own far side. Check the driver can see both sides if it is loaded from both.');
  if (loads.length && t.areas.some(a => a.kind === 'driver')) out.push('Whether the person loading can see the driver. A raised load or mast can hide them.');
  if (loads.some(a => a.kind === 'dock')) out.push('Whether the truck fits at a dock.');
  if (t.areas.some(a => a.kind === 'driver') && t.areas.some(isLoading)) out.push('How far drivers stand from the load.');
  if (t.areas.some(a => [...SPARK_ZONES, 'hotwork', 'muster'].includes(a.kind))) out.push('How far fuel, dangerous goods, hot work, charging and the assembly area are from each other.');
  if (t.areas.some(a => a.kind === 'overhead')) out.push('Whether any machine fits under an overhead hazard.');
  if (t.routes.length) out.push('Whether vehicles can make the turns.');
  return out;
}
// for the printed plan: what the site decided to live with
const acceptedLines = (ev = ui.lastEval) => acceptedIssues(ev).map(i => `${i.text} Reason: ${i.by.why} (${i.by.who}, ${i.by.when})`);
function acceptHtml(i) {
  const by = isHard(i) && acceptedFor(trafficNow(), i);
  if (by) return doneHtml({ ...i, by });
  if (ui.traffic.accepting !== i.key) return `<button type="button" class="btn sm" data-accept="${esc(i.key)}" data-key="accept:${esc(i.key)}">${isHard(i) ? 'Give a reason…' : 'Accept…'}</button>`;
  return `<form class="tpaccept" data-key-form="${esc(i.key)}"><label>Why it is accepted<textarea rows="2" maxlength="300" name="why" required></textarea></label><label>Who decided<input type="text" maxlength="80" name="who" required></label>
    <div class="btnrow"><button type="submit" class="btn sm">Save</button><button type="button" class="btn sm" data-accept="">Cancel</button></div></form>`;
}
// what makes a plan safer, one click from being drawn
const SAFETY_ADDS = [['crossing', '', 'Crossing'], ['barrier', '', 'Barrier'], ['area', 'driver', 'Driver safety zone'], ['area', 'peopleonly', 'People only area'], ['area', 'nogo', 'No go area'], ['area', 'muster', 'Assembly area'], ['sign', 'speed', 'Speed sign']];
const doneHtml = i => `<p class="small">Accepted: ${esc(i.by.why)} (${esc(i.by.who)}, ${esc(i.by.when)})</p><button type="button" class="btn sm" data-reopen="${esc(i.key)}" data-key="reopen:${esc(i.key)}">Take the reason off</button>`;
function acceptedHtml() {
  const done = acceptedIssues().filter(i => !isHard(i)), open = k => (ui.traffic.open[k] ? 'open' : '');
  return (done.length ? `<details class="tpfold" ${open('accepted')} data-fold="accepted"><summary>Accepted by your site <span class="tpcount">${done.length}</span></summary><div>${done.map(i =>
      `<div class="tpdone"><p>${esc(i.text)}</p>${doneHtml(i)}</div>`).join('')}</div></details>` : '');
}
