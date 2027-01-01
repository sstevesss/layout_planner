/* ===================== EXAMPLE: A LARGE EQUIPMENT DEALER'S SITE =====================
   Workshops, a parts warehouse, offices, yards, parking and truck routes at true sizes, on squares of 1 m.
   Everything here is in true metres from the top left: 1 is 1 m on the ground (the scale agrees with the registered areas of the lots to 0.03%). `guess` marks what was not known for certain, in the names themselves. */
function exampleDealer(guess = false) {
  const DX = -1, DY = -18, cols = 702, rows = 392, s = blankState(), q = guess ? ' (guess)' : '';
  const at = ([x, y]) => [x + DX, y + DY];
  s.name = 'Example equipment dealer';
  // the ground that belongs to the site, with the way in from the street
  const land = [[2.7, 407], [-0.1, 79.9], [5.6, 43.9], [11.5, 32.9], [24.5, 23.9], [182.4, 24.2], [297.6, 48.7], [435.9, 78], [525, 97.6], [597.1, 108.2], [662.1, 111.9], [699.3, 257.4], [649.3, 380.3], [639.6, 406.3]].map(at);
  const inLand = (x, y) => { let on = false; for (let i = 0, j = land.length - 1; i < land.length; j = i++) { const [ax, ay] = land[i], [bx, by] = land[j]; if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) on = !on; } return on; };
  const cells = new Uint8Array(cols * rows);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) cells[y * cols + x] = inLand(x + 0.5, y + 0.5) ? 1 : 0;
  s.grid = { ...s.grid, cols, rows, cellSize: 1, cells, zones: new Uint8Array(cols * rows) };
  let n = 0;
  const area = (kind, name, x, y, x1, y1, more) => ({ id: 'da' + ++n, kind, x: x + DX, y: y + DY, w: x1 - x, h: y1 - y, ...(name ? { name } : {}), ...more });
  const sign = (type, x, y, more) => ({ id: 'ds' + ++n, type, x: x + DX, y: y + DY, ...more });
  const route = (name, vehicle, width, twoWay, often, pts) => ({ id: 'dr' + ++n, name, vehicle, width, twoWay, often, pts: pts.map(at) });
  const shed = (name, x, y, x1, y1, cut) => area('building', name + q, x, y, x1, y1, cut && { cut });
  // ---------- buildings: the edge of each roof ----------
  const B = {
    west: shed('Rebuild workshop', 31, 135, 121, 247, [[78, 0, 12, 49], [26, 82, 64, 30]]),
    office: shed('Offices', 119, 131, 202, 173, [[0, 0, 35, 7], [52, 0, 31, 7], [30, 25, 28, 17]]),
    amenities: shed('Lunch room and lockers', 137, 195, 188, 222, [[45, 15, 6, 12]]),
    training: shed('Training rooms', 204, 195, 248, 227),
    main: shed('Main workshop', 205, 125, 405, 185),
    parts: shed('Parts warehouse', 328, 193, 403, 359, [[0, 0, 12, 16], [0, 43, 12, 10], [0, 75, 12, 63], [0, 147, 12, 19], [65, 0, 10, 18], [71, 40, 4, 35], [65, 75, 10, 63], [71, 138, 4, 9], [65, 147, 10, 19]]),
    component: shed('Component workshop', 431, 193, 472, 279),
    paint: shed('Paint shop', 508, 256, 549, 292, [[27, 0, 14, 9], [27, 21, 14, 15]]),
    hire: shed('Hire and used machines', 471, 320, 583, 354),
    prep: shed('New machine preparation', 99, 229, 156, 286, [[0, 15, 16, 42]]),
    wash: shed('Wash and fabrication', 68, 312, 156, 359, [[0, 0, 47, 18], [0, 18, 29, 7], [0, 38, 29, 9], [29, 44, 18, 3]]),
    store: shed('Store', 188, 281, 205, 315, [[0, 24, 6, 10]]),
    shedA: shed('Small shed 1', 410, 376, 431, 390), shedB: shed('Small shed 2', 433, 376, 451, 390)
  };
  const stacks = [[406, 110, 410, 181], [414, 112, 417, 181], [426, 110, 430, 181], [439, 112, 444, 181], [454, 116, 458, 181], [469, 118, 474, 175], [484, 121, 488, 175]];
  s.traffic = cleanTraffic({
    areas: [...Object.values(B),
      area('crane', 'Canopy 1' + q, 217, 103, 240, 125), area('crane', 'Canopy 2' + q, 289, 103, 314, 124), area('crane', 'Canopy 3' + q, 344, 102, 383, 124),
      area('solid', 'Pond', 18, 39, 62, 58), area('solid', 'Pond', 75, 39, 126, 49), area('solid', 'Water tanks' + q, 154, 374, 179, 391), area('solid', 'Weighbridge island' + q, 102, 369, 134, 374),
      area('peopleonly', 'Covered link' + q, 121, 185, 204, 194), area('peopleonly', 'Covered link, east' + q, 393, 185, 461, 193), area('peopleonly', 'Covered link, middle' + q, 204, 185, 340, 193),
      area('parkplant', 'Machines on show', 63, 52, 206, 77), area('parkcar', 'Visitor and staff cars', 36, 98, 204, 128), area('parkcar', 'Staff cars', 208, 232, 302, 356),
      area('parkplant', 'Excavators', 449, 103, 547, 112, { x: 449 + DX, y: 102.7 + DY, turn: 11 }),
      area('parkplant', 'Machines and large parts, waiting', 500, 144, 573, 204), area('goods', 'Wheels and tracks', 499, 131, 552, 143), area('parkplant', 'Machines being worked on' + q, 506, 223, 584, 251),
      area('parkplant', 'Machines waiting, west', 19, 273, 69, 328), area('parkplant', 'Machines in or out' + q, 19, 333, 65, 355), area('parkplant', 'Hire machines' + q, 181, 318, 204, 354),
      area('goods', 'Gravel yard: tyres and steel', 598, 159, 646, 254), area('testing', 'Hardstand for trying machines' + q, 614, 264, 644, 358, { turn: 18 }),
      ...stacks.map(([x, y, x1, y1], i) => area('goods', 'Pallet row ' + (i + 1), x, y, x1, y1)),
      area('goods', 'Goods along the fence', 225, 82, 345, 88), area('goods', 'Stacked frames', 310, 229, 321, 345), area('goods', 'Crates', 403, 272, 417, 326), area('goods', 'Parts to be rebuilt', 426, 293, 446, 353),
      area('goods', 'Containers', 13, 139, 28, 241), area('goods', 'Parts by the shed', 86, 247, 95, 289),
      area('muster', guess ? 'Assembly point (guess)' : '', 41, 377, 61, 390)],
    routes: [
      route('Trucks in by the front gate', 'semi', 8, true, 12, [[-1, 87.8], [211, 86.9], [225, 94.9], [351, 94.3], [451.2, 117.8], [493.2, 123.6]]),
      route('Low loaders through the yard', 'lowloader', 8, true, 4, [[493.2, 123.6], [494, 214.4], [489.6, 287.2], [452.6, 288.4], [453.2, 363.2], [1, 365.1]]),
      route('Round the back', 'heavyrigid', 7, true, 8, [[493.2, 123.6], [555.3, 127.4], [577.4, 142.2], [578.9, 204.1], [596.1, 233.9], [593.2, 362.6], [453.2, 363.2]]),
      route('West yard', 'semi', 8, true, 6, [[0, 259.4], [78.4, 259], [78.7, 293], [168.7, 292.6], [169.3, 364.4]]),
      route('Up to the rebuild workshop', 'forklift', 4.5, true, 40, [[78.4, 259], [78.2, 229.1]]),
      route('Staff cars in', 'car', 6, true, 120, [[275.3, 363.9], [275, 338]]),
      route('Visitors in', 'car', 6, true, 40, [[128, 87.3], [128.2, 113.2], [59.2, 113.5]]),
      route('Forklifts to the pallet rows', 'forklift', 4.5, true, 60, [[421.2, 120], [421.7, 179.8]])],
    crossings: [], barriers: [],
    signs: [sign('gateboth', 4.9, 80.8), sign('gateboth', 7.4, 374.1), sign('gatein', 204.9, 80), sign('gateboth', 12.5, 265.3), sign('gateboth', 169.2, 356.4), sign('gateboth', 309.3, 371.8), sign('gatepeople', 162.3, 128), sign('signin', 159.3, 128),
      sign('speed', 29.1, 95.7, { value: 10, unit: 'kmh' }), sign('speed', 441.3, 371.2, { value: 10, unit: 'kmh' }), sign('speed', 211.1, 97.9, { value: 10, unit: 'kmh' }), sign('giveway', 488.3, 128.6), sign('giveway', 459.2, 358.2), sign('giveway', 133, 93.2), sign('giveway', 164.2, 359.4), sign('giveway', 270.2, 359), sign('giveway', 83.4, 254), sign('spill', 110.8, 300.8), sign('spill', 475.7, 299.2)],
    fleet: [{ vehicle: 'semi', count: 12, when: 'All day' }, { vehicle: 'lowloader', count: 4, when: 'Mornings' }, { vehicle: 'car', count: 250, when: 'Start and end of shifts' }, { vehicle: 'forklift', count: 10, when: 'All day' }, { vehicle: 'service', count: 30, when: 'Mornings and afternoons' }],
    info: { limit: '10 km/h', signin: PLAN_EXAMPLES.signin, drivers: PLAN_EXAMPLES.drivers }
  }, cols, rows);
  // ---------- fences, with gaps where the gates are, and the ways people walk ----------
  const along = pts => pts.slice(1).map((p, i) => ({ id: 'df' + ++n, a: at(pts[i]), b: at(p), t: 0.1, fence: true }));
  s.grid.lines = [
    [[13.6, 35.9], [180.5, 35.2], [233.6, 46.9], [298.7, 60.6], [363.9, 76.3], [457.9, 85.9], [544.1, 110.5], [551.2, 118.4], [608.4, 143.1], [644.5, 155.9], [659, 213.7], [670.3, 255.5], [649.7, 306.5], [637, 338.5], [623.3, 370.4], [613.5, 395.4], [460.5, 396.1], [460.5, 399.1], [310.1, 399.7], [309.8, 373]],
    [[309.7, 357], [308.4, 205.2]], [[13.6, 35.9], [7.6, 45.9], [7.8, 67.8], [10.9, 73.8], [22.9, 79.8]],
    [[41.1, 98.6], [11.1, 98.8], [12.3, 247.4]], [[12.5, 271.3], [11.2, 350.1], [27.2, 357.5], [97.2, 357.2]], [[183.2, 357.3], [207.2, 357.2], [206.1, 229.6]], [[206.5, 95.9], [206.8, 124.9]]].flatMap(along);
  s.grid.paths = [{ pts: [[246.7, 356.1], [245.7, 230.4]], w: 2.5 }, { pts: [[37.3, 130.1], [203.3, 129.4]], w: 2 }].map(p => ({ id: 'dp' + ++n, pts: p.pts.map(at), w: p.w }));
  withFloor(s, () => { layWalls(); });
  // ---------- inside: the floor of each, then its bays, inner walls and doors ----------
  const inside = {};
  for (const [k, a] of Object.entries(B)) {
    const real = s.traffic.areas.find(x => x.id === a.id), f = makeStorey(real, 'Ground', s);
    f.id = a.id + 'g'; inside[k] = f; (s.places = s.places || []).push({ area: a.id, storeys: [f] });
  }
  // a bay from metres inside the building, counted from the corner of its roof
  const bay = (k, name, x, y, w, h) => {
    const { s: f, ox, oy } = inside[k], g = f.grid, c = g.cellSize, no = f.zones.length + 1, sq = v => Math.round(v / c);
    if (no > MAX_ZONES) return;
    f.zones.push({ id: `${k}z${no}`, name: name + q, color: ZONE_COLOURS[(no - 1) % ZONE_COLOURS.length] });
    for (let j = sq(oy + y); j < sq(oy + y + h); j++) for (let i = sq(ox + x); i < sq(ox + x + w); i++) if (g.cells[j * g.cols + i] === 1) g.zones[j * g.cols + i] = no;
  };
  const wall = (k, ...lines) => {
    const { s: f, ox, oy } = inside[k];
    f.grid.lines = [...(f.grid.lines || []), ...lines.map(([x, y, x1, y1]) => ({ id: 'dw' + ++n, a: [x + ox, y + oy], b: [x1 + ox, y1 + oy], t: 0.2 }))];
    withFloor(f, () => layWalls());
  };
  for (let i = 0; i < 14; i++) bay('main', `Service bay ${i + 1}`, 3 + i * 14, 2, 13, 22);
  for (let i = 0; i < 11; i++) bay('main', `Service bay ${i + 15}`, 3 + i * 14, 37, 13, 18);
  bay('main', 'Tool store', 158, 37, 18, 18); bay('main', 'Supervisors', 178, 37, 21, 18);
  wall('main', [157, 36, 200, 36], [177, 36, 177, 58], [157, 36, 157, 58]);
  bay('parts', 'Parts racking', 15, 24, 47, 84); bay('parts', 'Large parts', 15, 112, 47, 30); bay('parts', 'Goods in', 15, 146, 22, 18); bay('parts', 'Goods out', 40, 146, 22, 18); bay('parts', 'Counter and packing', 15, 3, 47, 17); bay('parts', 'Goods lift and plant', 2, 17, 9, 24);
  for (let i = 0; i < 5; i++) { bay('component', `Strip and rebuild ${i + 1}`, 2, 3 + i * 16, 15, 14); bay('component', `Test and assemble ${i + 1}`, 25, 3 + i * 16, 15, 14); }
  bay('paint', 'Blast and prepare', 2, 2, 22, 15); bay('paint', 'Spray booth', 2, 19, 22, 15); wall('paint', [1, 18, 9, 18], [17, 18, 25, 18]);
  for (let i = 0; i < 7; i++) bay('hire', `Hire bay ${i + 1}`, 3 + i * 15, 3, 14, 20);
  bay('hire', 'Hire office', 50, 25, 30, 6);
  for (let i = 0; i < 3; i++) { bay('prep', `Preparation bay ${i + 1}`, 19, 3 + i * 18, 15, 16); bay('prep', `Preparation bay ${i + 4}`, 40, 3 + i * 18, 15, 16); }
  bay('wash', 'Wash bay', 3, 26, 40, 10); bay('wash', 'Welding and fabrication', 49, 3, 36, 19); bay('wash', 'Line boring and machining', 49, 25, 36, 18);
  wall('wash', [46, 23.5, 60, 23.5], [70, 23.5, 88, 23.5]);
  bay('west', 'Engines', 3, 3, 35, 40); bay('west', 'Clean room', 42, 20, 34, 16); bay('west', 'Transmissions', 3, 49, 50, 30); bay('west', 'Hydraulics', 57, 52, 30, 27); bay('west', 'Goods for rebuild', 3, 86, 20, 23);
  wall('west', [1, 46, 30, 46], [40, 46, 78, 46], [41, 19, 41, 38], [41, 19, 78, 19], [41, 38, 66, 38], [72, 38, 78, 38]);
  bay('office', 'Reception', 36, 8, 14, 12); bay('office', 'Sales and hire', 2, 9, 26, 30); bay('office', 'Offices', 60, 9, 22, 30);
  wall('office', [34, 8, 34, 15], [34, 19, 34, 24], [52, 8, 52, 15], [52, 19, 52, 24]);
  bay('amenities', 'Lunch room', 2, 2, 26, 23); bay('amenities', 'Lockers and showers', 31, 2, 13, 23); wall('amenities', [29.5, 1, 29.5, 10], [29.5, 14, 29.5, 27]);
  bay('training', 'Classrooms', 2, 2, 18, 29); bay('training', 'Training workshop', 23, 2, 17, 29); wall('training', [21, 1, 21, 14], [21, 18, 21, 33]);
  for (const [name, x, y, sort] of DEALER_DOORS) { const k = Object.keys(B).find(k => B[k].name === name + q); doorInEdge(s.traffic.areas.find(a => a.id === B[k].id), inside[k], 1, ...at([x, y]), sort || 'roller'); }
  rotCache.clear();
  return s;
}
// where doors go, on the edge of each roof: [building, x, y, sort]
const DEALER_DOORS = [...[225.3, 235.3, 294.3, 307.3, 351.3, 364.3, 377.2].map(x => ['Main workshop', x, 124.5]), ['Main workshop', 406.4, 140], ['Main workshop', 406.6, 165.9], ['Main workshop', 264.8, 184.4, 'pedestrian'],
  ['Parts warehouse', 353.2, 359.6], ['Parts warehouse', 381.2, 359.5], ['Parts warehouse', 364.8, 193, 'pedestrian'], ['Component workshop', 441.5, 278.4], ['Component workshop', 461.5, 278.4], ['Component workshop', 472.1, 224.5], ['Component workshop', 472.3, 251.4], ['Component workshop', 444.8, 192.7, 'pedestrian'],
  ['Paint shop', 515.6, 292.1], ['Paint shop', 527.6, 292], ...[480.9, 495.9, 510.9, 525.9, 540.9, 555.9, 570.9].map(x => ['Hire and used machines', x, 321]), ['Hire and used machines', 536.1, 353.8, 'pedestrian'],
  ['New machine preparation', 125.6, 286.8], ['New machine preparation', 145.6, 286.7], ['New machine preparation', 156.2, 240.8], ['New machine preparation', 156.5, 265.7], ['Wash and fabrication', 68.1, 343.9], ['Wash and fabrication', 125.8, 311.7], ['Wash and fabrication', 145.8, 311.6], ['Wash and fabrication', 157.1, 345.5],
  ['Rebuild workshop', 70.1, 218.2], ['Rebuild workshop', 92.1, 218.1], ['Rebuild workshop', 45.3, 247.2], ['Rebuild workshop', 120.8, 189.1, 'pedestrian'], ['Offices', 162.3, 131, 'pedestrian'], ['Lunch room and lockers', 164.9, 194.8, 'pedestrian'], ['Training rooms', 224.9, 194.6, 'pedestrian'], ['Store', 187.7, 292.5], ['Small shed 1', 420.3, 375.3], ['Small shed 2', 442.3, 375.2]];
