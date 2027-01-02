/* What a traffic plan can hold: kinds of vehicle, area, sign and written rule, and reading it safely from saved work.
   Every key here is in people's saved projects: add to the lists, never rename or remove. */
// Widths are examples of a clear route, in metres, one-way and two-way. No Australian guidance gives widths, so the
// screen must always say they are examples to check. `plant` marks mobile plant, `heavy` a truck
const VEHICLES = {
  car: { name: 'Car or ute', group: 'Road vehicles', one: 3, two: 5.5, colour: '#0369a1' },
  service: { name: 'Service ute or van', group: 'Road vehicles', one: 3.5, two: 5.5, colour: '#0e7490' },
  trailer: { name: 'Vehicle with a trailer', group: 'Road vehicles', one: 3.5, two: 6, colour: '#155e75' },
  van: { name: 'Delivery van', group: 'Road vehicles', one: 3.5, two: 5.5, colour: '#1d4ed8' },
  rigid: { name: 'Rigid truck', group: 'Road vehicles', one: 4, two: 7, colour: '#4338ca', heavy: true },
  mediumrigid: { name: 'Medium rigid truck', group: 'Road vehicles', one: 4, two: 7, colour: '#3730a3', heavy: true },
  heavyrigid: { name: 'Heavy rigid truck', group: 'Road vehicles', one: 4, two: 7, colour: '#312e81', heavy: true },
  cranetruck: { name: 'Truck with a crane', group: 'Road vehicles', one: 4, two: 7, colour: '#be185d', heavy: true },
  semi: { name: 'Semi-trailer', group: 'Road vehicles', one: 4.5, two: 8, colour: '#6d28d9', heavy: true },
  lowloader: { name: 'Low loader (float)', group: 'Road vehicles', one: 5, two: 9, colour: '#86198f', heavy: true },
  container: { name: 'Container truck', group: 'Road vehicles', one: 4.5, two: 8, colour: '#5b21b6', heavy: true },
  // `roadtrain` was "B-double or road train", always 26 m. It stays 26 m, so it is the B-double, and real road trains have keys of their own
  roadtrain: { name: 'B-double', group: 'Road vehicles', one: 5, two: 9, colour: '#4c1d95', heavy: true },
  roadtrain2: { name: 'Road train, two trailers', group: 'Road vehicles', one: 5, two: 9, colour: '#581c87', heavy: true },
  roadtrain3: { name: 'Road train, three trailers', group: 'Road vehicles', one: 5, two: 9, colour: '#701a75', heavy: true },
  waste: { name: 'Waste truck', group: 'Road vehicles', one: 4, two: 7, colour: '#4d7c0f', heavy: true },
  fuel: { name: 'Fuel or service truck', group: 'Road vehicles', one: 4, two: 7, colour: '#9f1239', heavy: true },
  emergency: { name: 'Emergency vehicle', group: 'Road vehicles', one: 4, two: 7, colour: '#b91c1c', heavy: true },
  forklift: { name: 'Forklift', group: 'Lifting and handling', one: 3, two: 4.5, colour: '#c2620a', plant: true },
  tug: { name: 'Tow tug', group: 'Lifting and handling', one: 2.5, two: 4, colour: '#6d6a00', plant: true },
  reach: { name: 'Reach truck', group: 'Lifting and handling', one: 3, two: 4.5, colour: '#b45309', plant: true },
  picker: { name: 'Order picker', group: 'Lifting and handling', one: 2.5, two: 4, colour: '#a21caf', plant: true },
  robot: { name: 'Driverless vehicle or robot', group: 'Lifting and handling', one: 2, two: 3.5, colour: '#0f766e', plant: true },
  pallet: { name: 'Pallet truck', group: 'Lifting and handling', one: 1.8, two: 2.8, colour: '#7c3aed', plant: true },
  telehandler: { name: 'Telehandler', group: 'Lifting and handling', one: 4, two: 7, colour: '#a16207', plant: true },
  ewp: { name: 'Elevating work platform', group: 'Lifting and handling', one: 3, two: 5, colour: '#0f766e', plant: true },
  pickcarry: { name: 'Pick and carry crane', group: 'Lifting and handling', one: 4.5, two: 8, colour: '#9d174d', plant: true },
  crane: { name: 'Mobile crane', group: 'Lifting and handling', one: 5, two: 9, colour: '#be123c', plant: true },
  skid: { name: 'Skid steer or compact loader', group: 'Earthmoving machines', one: 3, two: 5, colour: '#92400e', plant: true },
  loader: { name: 'Wheel loader', group: 'Earthmoving machines', one: 5, two: 9, colour: '#854d0e', plant: true },
  excavator: { name: 'Excavator', group: 'Earthmoving machines', one: 5, two: 9, colour: '#713f12', plant: true },
  dozer: { name: 'Dozer', group: 'Earthmoving machines', one: 5.5, two: 10, colour: '#7c2d12', plant: true },
  grader: { name: 'Grader', group: 'Earthmoving machines', one: 4.5, two: 8, colour: '#78350f', plant: true },
  dump: { name: 'Dump truck', group: 'Earthmoving machines', one: 6, two: 11, colour: '#57534e', plant: true },
  plant: { name: 'Other mobile plant', group: 'Other', one: 4, two: 7, colour: '#44403c', plant: true },
  other: { name: 'Other', group: 'Other', one: 3, two: 4.5, colour: '#475569' }
};
// Kinds a version before them would turn into "Other", or drop: a plan with one asks for a version that knows them (needsOf)
const LATER_VEHICLES = ['mediumrigid', 'heavyrigid', 'roadtrain2', 'roadtrain3'];
const laterVehicles = t => !!t && [...(t.routes || []), ...(t.fleet || [])].map(q => q.vehicle).concat((t.areas || []).map(a => a.truck)).some(k => LATER_VEHICLES.includes(k));
// `marker` ones are points on the plan, not road signs
const SIGN_TYPES = { stop: 'Stop', giveway: 'Give way', speed: 'Speed limit', noentry: 'No entry', nopeds: 'No pedestrians', oneway: 'One way',
  horn: 'Sound horn', mirror: 'Mirror', loading: 'Loading area', parking: 'Vehicle parking',
  gatein: 'Vehicle entry', gateout: 'Vehicle exit', gateboth: 'Vehicle entry and exit', gatepeople: 'People’s entry', signin: 'Sign in here',
  radio: 'Radio call point', spotter: 'Spotter stands here', boomgate: 'Boom gate', hump: 'Speed hump', wheelstop: 'Wheel stops',
  light: 'Light', spill: 'Spill kit' };
const MARKER_TYPES = ['gatein', 'gateout', 'gateboth', 'gatepeople', 'signin', 'radio', 'spotter', 'boomgate', 'hump', 'wheelstop', 'light', 'spill'];
// Areas drawn as boxes on the plan. `fill` is how it reads: go (safe for people), stop (keep out), work, park or note
const AREA_KINDS = {
  loading: { name: 'Loading and unloading', group: 'Loading', fill: 'work' },
  dock: { name: 'Loading dock', group: 'Loading', fill: 'work' },
  staging: { name: 'Goods in or out, waiting', group: 'Loading', fill: 'note' },
  driver: { name: 'Driver safety zone', group: 'Loading', fill: 'go' },
  queue: { name: 'Trucks wait here', group: 'Loading', fill: 'park' },
  plantwork: { name: 'Mobile plant working', group: 'Mobile plant', fill: 'work' },
  plantonly: { name: 'Mobile plant only', group: 'Mobile plant', fill: 'stop' },
  reversing: { name: 'Reversing area', group: 'Mobile plant', fill: 'work' },
  turning: { name: 'Turning area', group: 'Mobile plant', fill: 'work' },
  crane: { name: 'Overhead or jib crane', group: 'Workshop and lifting', fill: 'work' },
  lift: { name: 'Lifting area', group: 'Workshop and lifting', fill: 'stop' },
  bay: { name: 'Service or repair bay', group: 'Workshop and lifting', fill: 'work' },
  hotwork: { name: 'Hot work', group: 'Workshop and lifting', fill: 'work' },
  testing: { name: 'Machine testing', group: 'Workshop and lifting', fill: 'stop' },
  racking: { name: 'Racking and aisles', group: 'Warehouse', fill: 'note' },
  picking: { name: 'Picking and packing', group: 'Warehouse', fill: 'go' },
  sorting: { name: 'Conveyor or sorting', group: 'Warehouse', fill: 'work' },
  charging: { name: 'Battery charging', group: 'Warehouse', fill: 'work' },
  peopleonly: { name: 'People only', group: 'People', fill: 'go' },
  nogo: { name: 'No go', group: 'People', fill: 'stop' },
  muster: { name: 'Emergency assembly', group: 'People', fill: 'go' },
  parkcar: { name: 'Parking: cars', group: 'Parking', fill: 'park' },
  parkheavy: { name: 'Parking: heavy vehicles', group: 'Parking', fill: 'park' },
  parkplant: { name: 'Parking: mobile plant', group: 'Parking', fill: 'park' },
  building: { name: 'Building', group: 'Buildings and obstacles', fill: 'solid' },
  solid: { name: 'Solid obstacle', group: 'Buildings and obstacles', fill: 'solid' },
  goods: { name: 'Goods or stockpile', group: 'Other', fill: 'note' },
  danger: { name: 'Dangerous goods', group: 'Other', fill: 'stop' },
  service: { name: 'Fuel or wash', group: 'Other', fill: 'note' },
  overhead: { name: 'Overhead hazard', group: 'Other', fill: 'stop' }
};
const LOAD_WAYS = { forklift: 'Forklift from the side', dock: 'At a dock', tail: 'Tail lift', crane: 'Crane', drive: 'Driven on and off', hand: 'By hand', tip: 'Tipped' };
// what may be written on an area, and the most letters kept. `how` is one of LOAD_WAYS
const AREA_WORDS = { clear: 40, what: 80, who: 120, hours: 60, note: 300 };
// the written plan: [label, most letters]
const INFO_FIELDS = {
  business: ['Business', 100], site: ['Site', 100], address: ['Address', 160], open: ['Opening hours', 100],
  by: ['Prepared by', 100], date: ['Date', 40], review: ['Review date', 40], approved: ['Approved by', 100],
  signin: ['Arriving and signing in', 600], ppe: ['Protective clothing', 300], limit: ['Speed limit', 60], radio: ['Radio channel or phone', 80],
  busy: ['Busiest times', 200], restrict: ['Vehicles not allowed', 200],
  drivers: ['Rules for delivery drivers', 1000], loadrules: ['Loading and unloading rules', 1000], plantrules: ['Mobile plant rules', 1000],
  cranerules: ['Crane and lifting rules', 1000], warerules: ['Dock, racking and picking rules', 1000], bayrules: ['Service and repair bay rules', 600],
  distance: ['Distance people keep from mobile plant', 80], walkrules: ['Rules for people on foot', 600],
  emergency: ['Emergencies and spills', 600], consulted: ['Who was consulted, and when', 400], training: ['Induction and training', 400], notes: ['Notes', 1000]
};
const TRAFFIC_MAX = { routes: 40, points: 100, crossings: 100, signs: 300, barriers: 120, areas: 250, fleet: 30, people: 30, accepted: 60 };
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/* ---------- the data ---------- */
// Everything read from a file, storage or a saved layout comes through here, and so does everything saved.
// Undefined when there is nothing to keep. Damaged items are dropped, damaged values replaced
function cleanTraffic(raw, cols, rows) {
  if (!raw || typeof raw !== 'object') return undefined;
  const list = (v, max) => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object').slice(0, max) : []);
  const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const clampTo = (v, max) => Math.round(Math.max(0, Math.min(max, v)) * 1000) / 1000;
  const ids = new Set();
  const idOf = v => { let id = typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : uid(); while (ids.has(id)) id = uid(); ids.add(id); return id; };
  const points = v => {
    const out = [];
    for (const p of Array.isArray(v) ? v.slice(0, TRAFFIC_MAX.points) : []) {
      if (!Array.isArray(p) || num(p[0]) === null || num(p[1]) === null) continue;
      const q = [clampTo(p[0], cols), clampTo(p[1], rows)], last = out[out.length - 1];
      if (!last || last[0] !== q[0] || last[1] !== q[1]) out.push(q);
    }
    return out.length > 1 ? out : null;
  };
  const words = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : '');
  const width = (v, d, max) => (num(v) === null || v <= 0 ? d : Math.round(Math.max(0.5, Math.min(max, v)) * 100) / 100);
  const routes = list(raw.routes, TRAFFIC_MAX.routes).map(r => {
    const pts = points(r.pts);
    if (!pts) return null;
    const vehicle = has(VEHICLES, r.vehicle) ? r.vehicle : 'other', twoWay = !!r.twoWay;
    const o = { id: idOf(r.id), name: (typeof r.name === 'string' && r.name.trim().slice(0, 60)) || 'Route', vehicle,
      width: width(r.width, VEHICLES[vehicle][twoWay ? 'two' : 'one'], 20), twoWay, pts };
    // times a day it is used, and whether vehicles reverse along it
    if (num(r.often) !== null && r.often > 0) o.often = Math.min(9999, Math.round(r.often));
    if (r.reverse === true) o.reverse = true;
    if (typeof r.from === 'string' && /^[\w-]{1,40}$/.test(r.from)) Object.assign(o, { from: r.from, fromEnd: r.fromEnd ? 1 : 0 });   // carries on from a route on the site
    return o;
  }).filter(Boolean);
  const crossings = list(raw.crossings, TRAFFIC_MAX.crossings).filter(c => num(c.x) !== null && num(c.y) !== null)
    .map(c => ({ id: idOf(c.id), x: clampTo(c.x, cols), y: clampTo(c.y, rows), width: width(c.width, 2, 30) }));
  const signs = list(raw.signs, TRAFFIC_MAX.signs).filter(s => has(SIGN_TYPES, s.type) && num(s.x) !== null && num(s.y) !== null).map(s => {
    const o = { id: idOf(s.id), type: s.type, x: clampTo(s.x, cols), y: clampTo(s.y, rows) };
    if (s.type === 'speed') Object.assign(o, { value: num(s.value) === null ? 10 : Math.max(1, Math.min(99, Math.round(s.value))), unit: s.unit === 'mph' ? 'mph' : 'kmh' });
    if (s.type === 'oneway') o.dir = num(s.dir) === null ? 0 : ((Math.round(s.dir) % 8) + 8) % 8;
    return o;
  });
  const barriers = list(raw.barriers, TRAFFIC_MAX.barriers).map(b => { const pts = points(b.pts); return pts && { id: idOf(b.id), pts }; }).filter(Boolean);
  // a box on whole squares, inside the drawing: x, y, w, h
  const areas = list(raw.areas, TRAFFIC_MAX.areas).filter(a => has(AREA_KINDS, a.kind) && ['x', 'y', 'w', 'h'].every(k => num(a[k]) !== null)).map(a => {
    // a turned one keeps its size, and its middle has to be on the drawing (24d-turned.js)
    const turn = cleanTurn(a.turn);
    const x = turn ? Math.round(a.x * 100) / 100 : Math.max(0, Math.round(a.x)), y = turn ? Math.round(a.y * 100) / 100 : Math.max(0, Math.round(a.y));
    const w = turn ? Math.round(a.w) : Math.min(cols, Math.round(a.x + a.w)) - x, h = turn ? Math.round(a.h) : Math.min(rows, Math.round(a.y + a.h)) - y;
    if (w < 1 || h < 1 || x + w / 2 < 0 || y + h / 2 < 0 || x + w / 2 > cols || y + h / 2 > rows) return null;
    const o = { id: idOf(a.id), kind: a.kind, x, y, w, h };
    if (turn) o.turn = turn;
    if (a.cut && SOLID_KINDS.includes(a.kind)) Object.assign(o, readCut(a.cut, w, h));   // 24f-shapes.js
    if (words(a.name, 60)) o.name = words(a.name, 60);
    if (['loading', 'dock'].includes(a.kind) && has(LOAD_WAYS, a.how)) o.how = a.how;
    // the truck a driver has to see here, and whether people can see over what is kept here
    if (['loading', 'dock'].includes(a.kind) && has(TRUCK_LONG, a.truck)) o.truck = a.truck;
    if (a.tall === true && TALL_KINDS.includes(a.kind)) o.tall = true;
    for (const [k, max] of Object.entries(AREA_WORDS)) if (words(a[k], max)) o[k] = words(a[k], max);
    return o;
  }).filter(Boolean);
  // what comes to the site: a kind of vehicle, how many a day, and when
  const fleet = list(raw.fleet, TRAFFIC_MAX.fleet).filter(f => has(VEHICLES, f.vehicle)).map(f => {
    const o = { id: idOf(f.id), vehicle: f.vehicle };
    if (num(f.count) !== null && f.count > 0) o.count = Math.min(9999, Math.round(f.count));
    if (words(f.when, 80)) o.when = words(f.when, 80);
    if (words(f.note, 200)) o.note = words(f.note, 200);
    return o;
  });
  // who does what: a person or a role, and what they look after
  const people = list(raw.people, TRAFFIC_MAX.people).map(p => ({ id: idOf(p.id), who: words(p.who, 80), duty: words(p.duty, 200) })).filter(p => p.who || p.duty);
  // things to look at that the site has accepted, and why
  const accepted = list(raw.accepted, TRAFFIC_MAX.accepted).map(a => ({ key: words(a.key, 120), mark: words(a.mark, 12), why: words(a.why, 300), who: words(a.who, 80), when: words(a.when, 40) })).filter(a => a.key && a.mark && a.why && a.who);
  // answers to the checklist, by question
  const answers = {};
  if (raw.answers && typeof raw.answers === 'object') for (const [k, v] of Object.entries(raw.answers).slice(0, 100)) {
    if (/^[a-z]{1,30}$/.test(k) && ['yes', 'no', 'na'].includes(v)) answers[k] = v;
  }
  const info = {};
  for (const [k, [, max]] of Object.entries(INFO_FIELDS)) {
    const v = raw.info && typeof raw.info[k] === 'string' ? raw.info[k].slice(0, max) : '';
    if (v.trim()) info[k] = v;
  }
  const out = {};
  if (routes.length) out.routes = routes;
  if (crossings.length) out.crossings = crossings;
  if (signs.length) out.signs = signs;
  if (barriers.length) out.barriers = barriers;
  if (areas.length) out.areas = areas;
  if (fleet.length) out.fleet = fleet;
  if (people.length) out.people = people;
  if (accepted.length) out.accepted = accepted;
  if (Object.keys(answers).length) out.answers = answers;
  if (Object.keys(info).length) out.info = info;
  return Object.keys(out).length ? out : undefined;
}
// the plan with every list present, to work with
const fullTraffic = t => ({ routes: [], crossings: [], signs: [], barriers: [], areas: [], fleet: [], people: [], accepted: [], answers: {}, info: {}, ...(t || {}) });
const trafficNow = () => fullTraffic(state.traffic);
const trafficEdit = () => (state.traffic = fullTraffic(state.traffic));
const trafficSaved = (s = state) => cleanTraffic(s.traffic, s.grid.cols, s.grid.rows);
const hasTraffic = (s = state) => !!trafficSaved(s);
const trafficKey = t => JSON.stringify(t || null);
// the same plan with every position multiplied by k, for another square size
function scaledTraffic(t, k) {
  if (!t) return t;
  const c = JSON.parse(JSON.stringify(fullTraffic(t)));
  for (const r of [...c.routes, ...c.barriers]) r.pts = r.pts.map(([x, y]) => [x * k, y * k]);
  for (const o of [...c.crossings, ...c.signs]) { o.x *= k; o.y *= k; }
  for (const a of c.areas) { a.x *= k; a.y *= k; a.w *= k; a.h *= k; }
  return c;
}
// The drawing has changed size or square size: the plan stays the same distance from the top left corner.
// Says how many routes, barriers and areas no longer had room and were removed
function fitTraffic(k = 1) {
  if (!state.traffic) return 0;
  const before = trafficNow(), after = cleanTraffic(scaledTraffic(state.traffic, k), state.grid.cols, state.grid.rows);
  state.traffic = after;
  const lines = t => t.routes.length + t.barriers.length + t.areas.length;
  return lines(before) - lines(fullTraffic(after));
}
