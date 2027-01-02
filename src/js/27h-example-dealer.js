/* ===================== EXAMPLE: A LARGE EQUIPMENT DEALER'S SITE =====================
   Workshops, a parts warehouse, offices, yards, parking and truck routes at true sizes, on squares of 1 m.
   Everything here is in true metres from the top left: 1 is 1 m on the ground (the scale agrees with the registered areas of the lots to 0.03%). What each building is for, and the rooms of the first, came from someone who knows such a site. `guess`
   marks what was not known for certain, in the names themselves. */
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
  const shed = (name, x, y, x1, y1, cut) => area('building', name + (/^Small/.test(name) ? q : ''), x, y, x1, y1, cut && { cut });
  // ---------- buildings: the edge of each roof ----------
  const B = {
    west: shed('Institute and machining', 31, 135, 121, 247, [[78, 0, 12, 49], [26, 82, 64, 30]]),
    office: shed('Offices', 119, 131, 202, 173, [[0, 0, 35, 7], [52, 0, 31, 7], [30, 25, 28, 17]]),
    amenities: shed('Lunch room and cafeteria', 137, 195, 188, 222, [[45, 15, 6, 12]]),
    lockers: shed('Bathrooms and lockers', 204, 195, 248, 227),
    main: shed('Parts warehouse', 205, 125, 405, 185),
    parts: shed('Component rebuild centre', 328, 193, 403, 359, [[0, 0, 12, 16], [0, 43, 12, 10], [0, 75, 12, 63], [0, 147, 12, 19], [65, 0, 10, 18], [71, 40, 4, 35], [65, 75, 10, 63], [71, 138, 4, 9], [65, 147, 10, 19]]),
    component: shed('General rebuilds workshop', 431, 193, 472, 279),
    washbays: shed('Two wash bays', 508, 256, 549, 292, [[27, 0, 14, 9], [27, 21, 14, 15]]),
    hire: shed('New machines, paint and track', 471, 320, 583, 354),
    prep: shed('Hydraulics workshop', 99, 229, 156, 286, [[0, 15, 16, 42]]),
    build: shed('General construction and sales', 97, 312, 156, 359, [[0, 0, 18, 18], [0, 44, 18, 3]]),
    wash: shed('Wash bay', 188, 281, 205, 315, [[0, 24, 6, 10]]),
    gate: shed('Gatehouse', 114, 369, 120, 373),
    shedA: shed('Small shed 1', 410, 376, 431, 390), shedB: shed('Small shed 2', 433, 376, 451, 390)
  };
  const stacks = [[406, 110, 410, 181], [414, 112, 417, 181], [426, 110, 430, 181], [439, 112, 444, 181], [454, 116, 458, 181], [469, 118, 474, 175], [484, 121, 488, 175]];
  s.traffic = cleanTraffic({
    areas: [...Object.values(B),
      area('goods', 'Outdoor storage, loading and unloading', 212, 99, 388, 125), area('goods', 'Roofed area', 68, 336, 97, 350),
      area('crane', 'Canopy 1' + q, 217, 103, 240, 125), area('crane', 'Canopy 2' + q, 289, 103, 314, 124), area('crane', 'Canopy 3' + q, 344, 102, 383, 124),
      ...DEALER_SOLIDS.map(([name, x, y, x1, y1, turn]) => area('solid', name, x, y, x1, y1, { ...(turn ? { turn } : {}), ...(name === 'Water tank' ? { cut: [[0, 0, 2, 2], [8, 0, 2, 2], [0, 8, 2, 2], [8, 8, 2, 2]] } : {}) })),
      area('peopleonly', 'Long corridor' + q, 121, 185, 204, 194), area('peopleonly', 'Long corridor, east' + q, 393, 185, 461, 193), area('peopleonly', 'Long corridor, middle' + q, 204, 185, 340, 193),
      area('parkplant', 'Machines on show', 63, 52, 206, 77), ...Object.entries(DEALER_PARKING).flatMap(([who, rows]) => rows.map(r => area('parkcar', who, ...r))),
      ...DEALER_GOODS.map(([name, x, y, x1, y1, turn]) => area('goods', name, x, y, x1, y1, turn && { turn })),
      area('parkplant', 'Excavators', 449, 103, 547, 112, { x: 449 + DX, y: 102.7 + DY, turn: 11 }),
      area('parkplant', 'Machines and large parts, waiting', 511, 144, 557, 180), area('solid', 'Shelters' + q, 507, 182, 553, 188), area('parkplant', 'Machines being pulled down' + q, 507, 193, 573, 210), area('goods', 'Wheels and tracks', 499, 131, 549, 143), area('parkplant', 'Machines waiting for a wash' + q, 506, 235, 584, 246),
      // red on the ground, with room for a truck down the middle: placed by eye
      ...[['by hydraulics', 164, 238, 180, 268], ['by component rebuild', 404, 336, 420, 358], ['by the wash bays', 520, 214, 550, 226], ['by the track shop', 575, 301, 589, 318]].map(([w, x, y, x1, y1]) => area('loading', `Loading zone ${w}${q}`, x, y, x1, y1)),
      area('parkcar', 'More cars, along the road' + q, 210, 377, 300, 388),
      area('parkplant', 'Machines waiting, west', 19, 273, 69, 328), area('parkplant', 'Machines in or out' + q, 19, 333, 65, 355), area('parkplant', 'Hire machines' + q, 181, 318, 204, 354),
      area('testing', 'Trying machines' + q, 608, 258, 642, 292),
      ...stacks.map(([x, y, x1, y1], i) => area('goods', 'Pallet row ' + (i + 1), x, y, x1, y1)),
      area('goods', 'Goods along the fence', 225, 82, 345, 88), area('goods', 'Stacked frames', 314, 229, 325, 345), area('goods', 'Crates', 403, 272, 417, 326), area('goods', 'Parts to be rebuilt', 426, 293, 446, 353),
      area('goods', 'Machines and attachments', 16, 140, 28, 241), area('goods', 'Parts by the shed', 86, 247, 95, 289),
      area('muster', guess ? 'Assembly point (guess)' : '', 41, 377, 61, 390)],
    routes: [
      route('Trucks in by the front gate', 'semi', 8, true, 12, [[-1, 87.8], [211, 86.9], [225, 94.9], [351, 94.3], [451.2, 117.8], [493.2, 123.6]]),
      route('Low loaders through the yard', 'lowloader', 9, true, 4, [[493.2, 123.6], [494, 214.4], [489.6, 287.2], [452.6, 288.4], [453.2, 363.2], [1, 365.1]]),
      route('Round the back', 'heavyrigid', 7, true, 8, [[493.2, 123.6], [540, 124.5], [552, 134], [563, 146], [567, 160], [580, 182], [582, 205], [596.1, 233.9], [593.2, 362.6], [453.2, 363.2]]),
      route('West yard', 'semi', 8, true, 6, [[0, 255.5], [14, 252], [78.4, 252], [78.7, 293], [168.7, 292.6], [169.3, 364.4]]),
      route('Up to the machining workshop', 'forklift', 4.5, true, 40, [[78.4, 252], [78.2, 229.1]]),
      route('Staff cars in', 'car', 6, true, 120, [[274.5, 365], [274.5, 206], [256.5, 206], [256.5, 241.3], [235.2, 241.3], [235.2, 365]]),
      route('Visitors in', 'car', 6, true, 40, [[128.5, 87.3], [128.5, 118.3], [46, 118.3], [46, 101.3], [128.5, 101.3]]),
      route('Forklifts to the pallet rows', 'forklift', 4.5, true, 60, [[421.2, 120], [421.7, 179.8]])],
    crossings: DEALER_CROSSINGS.map(([x, y, width]) => ({ id: 'dc' + ++n, x: x + DX, y: y + DY, width })), barriers: DEALER_BARRIERS.map(pts => ({ id: 'db' + ++n, pts: pts.map(at) })),
    signs: [...DEALER_LIGHTS.map(([x, y]) => sign('light', x, y)), ...[[121, 361], [121, 365.5], [233, 351.5], [275, 351.5]].map(p => sign('boomgate', ...p)), sign('gateboth', 4.9, 80.8), sign('gateboth', 7.4, 374.1), sign('gatein', 204.9, 80), sign('gateboth', 12.5, 261), sign('gateboth', 169.2, 356.4), sign('gateboth', 309.3, 371.8), sign('gatepeople', 162.3, 128), sign('signin', 159.3, 128),
      sign('speed', 29.1, 95.7, { value: 10, unit: 'kmh' }), sign('speed', 441.3, 371.2, { value: 10, unit: 'kmh' }), sign('speed', 211.1, 97.9, { value: 10, unit: 'kmh' }), sign('giveway', 488.3, 128.6), sign('giveway', 459.2, 358.2), sign('giveway', 133, 93.2), sign('giveway', 164.2, 359.4), sign('giveway', 239.8, 359), sign('giveway', 270.2, 359), sign('giveway', 83.4, 254), sign('spill', 110.8, 300.8), sign('spill', 475.7, 299.2)],
    fleet: [{ vehicle: 'semi', count: 12, when: 'All day' }, { vehicle: 'lowloader', count: 4, when: 'Mornings' }, { vehicle: 'car', count: 250, when: 'Start and end of shifts' }, { vehicle: 'forklift', count: 10, when: 'All day' }, { vehicle: 'service', count: 30, when: 'Mornings and afternoons' }],
    info: { limit: '10 km/h', signin: PLAN_EXAMPLES.signin, drivers: PLAN_EXAMPLES.drivers }
  }, cols, rows);
  // ---------- fences, with gaps where the gates are, and the ways people walk ----------
  const along = pts => pts.slice(1).map((p, i) => ({ id: 'df' + ++n, a: at(pts[i]), b: at(p), t: 0.1, fence: true }));
  s.grid.lines = [
    [[13.6, 35.9], [180.5, 35.2], [233.6, 46.9], [298.7, 60.6], [363.9, 76.3], [457.9, 85.9], [544.1, 110.5], [551.2, 118.4], [608.4, 143.1], [644.5, 155.9], [659, 213.7], [670.3, 255.5], [649.7, 306.5], [637, 338.5], [623.3, 370.4], [613.5, 395.4], [460.5, 396.1], [460.5, 399.1], [310.1, 399.7], [309.8, 373]],
    [[309.7, 357], [308.4, 205.2]], [[13.6, 35.9], [7.6, 45.9], [7.8, 67.8], [10.9, 73.8], [22.9, 79.8]],
    [[41.1, 98.6], [11.1, 98.8], [12.3, 247.4]], [[12.5, 271.3], [11.2, 350.1], [27.2, 357.5], [97.2, 357.2]], [[183.2, 357.3], [207.2, 357.2], [206.1, 229.6]], [[206.5, 95.9], [206.8, 124.9]], ...DEALER_FENCES].flatMap(along);
  s.grid.paths = [{ pts: [[245.2, 356.8], [245.2, 229]], w: 2.5 }, { pts: [[225, 356.8], [245.2, 356.8]], w: 1.5 }, { pts: [[86, 98], [86, 129.5]], w: 2 }, { pts: [[155.5, 99], [155.5, 129.5]], w: 2 }, { pts: [[172.5, 99], [172.5, 129.5]], w: 2 }, { pts: [[162.8, 157], [162.8, 184]], w: 3 }, { pts: [[294.3, 194], [294.3, 202]], w: 1.5 }, { pts: [[37.3, 130.1], [203.3, 129.4]], w: 2 },
    // green on the ground in the back yard: placed by eye
    { pts: [[504, 248], [584, 248]], w: 2 }, { pts: [[552, 248], [552, 288]], w: 2 }, { pts: [[505, 190.5], [557, 190.5]], w: 2 }, { pts: [[311.5, 208], [311.5, 346]], w: 1.5 }].map(p => ({ id: 'dp' + ++n, pts: p.pts.map(at), w: p.w }));
  s.ground = DEALER_GROUND.map(([kind, pts, more]) => ({ id: 'dg' + ++n, kind, pts: pts.map(at), ...(more?.w ? { w: more.w } : {}), ...(more?.soft ? { soft: true } : {}) }));
  withFloor(s, () => { layWalls(); });
  // ---------- inside: the floor of each, then its bays, inner walls and doors ----------
  const inside = {};
  for (const [k, a] of Object.entries(B)) {
    const real = s.traffic.areas.find(x => x.id === a.id), f = makeStorey(real, 'Ground', s);
    f.id = a.id + 'g'; inside[k] = f; (s.places = s.places || []).push({ area: a.id, storeys: [f] });
  }
  // a bay from metres inside the building, counted from the corner of its roof
  const bay = (k, name, x, y, w, h, known = false) => {
    const { s: f, ox, oy } = inside[k], g = f.grid, c = g.cellSize, no = f.zones.length + 1, sq = v => Math.round(v / c);
    if (no > MAX_ZONES) return;
    f.zones.push({ id: `${k}z${no}`, name: name + (known ? '' : q), color: ZONE_COLOURS[(no - 1) % ZONE_COLOURS.length] });
    for (let j = sq(oy + y); j < sq(oy + y + h); j++) for (let i = sq(ox + x); i < sq(ox + x + w); i++) if (g.cells[j * g.cols + i] === 1) g.zones[j * g.cols + i] = no;
  };
  const wall = (k, ...lines) => {
    const { s: f, ox, oy } = inside[k];
    f.grid.lines = [...(f.grid.lines || []), ...lines.map(([x, y, x1, y1]) => ({ id: 'dw' + ++n, a: [x + ox, y + oy], b: [x1 + ox, y1 + oy], t: 0.2 }))];
    withFloor(f, () => layWalls());
  };
  // rooms someone told us of have no `guess`: their bays end in true
  for (let i = 0; i < 6; i++) bay('main', `Parts racking ${i + 1}`, 3 + i * 26, 20, 24, 36);
  bay('main', 'Goods in', 3, 2, 76, 15); bay('main', 'Goods out', 82, 2, 75, 15); bay('main', 'Counter and packing', 160, 2, 37, 30); bay('main', 'Tool store', 160, 37, 16, 18); bay('main', 'Supervisors', 179, 37, 19, 18);
  wall('main', [158, 35, 166, 35], [170, 35, 186, 35], [190, 35, 199, 35], [177.5, 35, 177.5, 59], [158, 35, 158, 59]);
  bay('parts', 'Goods in and strip down', 15, 3, 47, 17); bay('parts', 'Clean and inspect', 15, 24, 47, 20);
  for (let i = 0; i < 3; i++) { bay('parts', `Engine rebuild ${i + 1}`, 15, 48 + i * 22, 20, 19); bay('parts', `Transmission rebuild ${i + 1}`, 42, 48 + i * 22, 20, 19); }
  bay('parts', 'Test cells', 15, 114, 47, 26); bay('parts', 'Goods out', 15, 145, 47, 18); bay('parts', 'Plant room', 2, 17, 9, 24);
  for (let i = 0; i < 5; i++) { bay('component', `Strip and rebuild ${i + 1}`, 2, 3 + i * 16, 15, 14); bay('component', `Test and assemble ${i + 1}`, 25, 3 + i * 16, 15, 14); }
  bay('washbays', 'Wash bay 1', 2, 2, 22, 15, true); bay('washbays', 'Wash bay 2', 2, 19, 22, 15, true); wall('washbays', [1, 18, 9, 18], [17, 18, 25, 18]);
  bay('hire', 'New machines workshop', 2, 6, 30, 26, true); bay('hire', 'Paint shop', 36, 6, 25, 14, true); bay('hire', 'Paint booth', 65, 6, 20, 14, true); bay('hire', 'Offices', 36, 27, 49, 5, true); bay('hire', 'Track shop', 89, 6, 21, 26, true);
  wall('hire', [34.5, 1, 34.5, 22.5], [34.5, 26, 34.5, 33], [87, 1, 87, 22.5], [87, 26, 87, 33], [63, 1, 63, 10], [63, 16, 63, 22.5], [34.5, 22.5, 46, 22.5], [50, 22.5, 72, 22.5], [76, 22.5, 87, 22.5], [34.5, 26, 58, 26], [61, 26, 87, 26]);
  for (let i = 0; i < 3; i++) { bay('prep', `Hydraulics bay ${i + 1}`, 19, 3 + i * 18, 15, 16); bay('prep', `Hydraulics bay ${i + 4}`, 40, 3 + i * 18, 15, 16); }
  bay('build', 'Sales', 2, 20, 14, 22, true); for (let i = 0; i < 4; i++) bay('build', `General construction bay ${i + 1}`, i % 2 ? 40 : 21, i < 2 ? 3 : 25, 17, 18);
  wall('build', [18.2, 18, 18.2, 29], [18.2, 33, 18.2, 46]);
  bay('wash', 'Wash bay floor', 2, 2, 13, 20);
  // the first building: the institute to the north, machining below it, and two storeys at the end of the long corridor
  bay('west', 'Institute workshop', 1.5, 2, 6, 45, true); bay('west', 'Office', 20, 2, 20, 16, true); bay('west', 'Foyer', 42, 2, 11, 16, true); bay('west', 'Bathrooms and storage', 56, 2, 21, 16, true); bay('west', 'Courtyard', 40, 22, 37, 14, true);
  bay('west', 'Classroom 1', 13.5, 25, 10, 10, true); bay('west', 'Classroom 2', 28.5, 25, 9, 14, true); bay('west', 'Classroom 3', 14, 41, 10.5, 6, true);
  bay('west', 'Machining and reclamation', 3, 52, 47, 27, true); bay('west', 'Long corridor', 55, 50.5, 33, 6.5, true); bay('west', 'Undercarriage workshop', 3, 86, 20, 23, true); bay('west', 'Technology centre', 55, 60, 33, 20, true);
  wall('west', [8.7, 1, 8.7, 21], [8.7, 24, 8.7, 48.5], [12.5, 1, 12.5, 20], [18.5, 1, 18.5, 20], [41, 1, 41, 8], [41, 11, 41, 20], [54, 1, 54, 8], [54, 11, 54, 20],
    [12.5, 20, 14, 20], [16, 20, 28, 20], [31, 20, 46, 20], [49, 20, 64, 20], [67, 20, 77, 20],
    [38.2, 20, 38.2, 27], [38.2, 30, 38.2, 38], [38.2, 38, 56, 38], [59, 38, 77, 38],
    [12.5, 24, 24.3, 24], [24.3, 24, 24.3, 30], [24.3, 32, 24.3, 36.5], [12.5, 36.5, 24.3, 36.5], [12.5, 24, 12.5, 36.5],
    [27.5, 24, 38.2, 24], [27.5, 24, 27.5, 30], [27.5, 32, 27.5, 42], [27.5, 42, 36, 44.5], [36, 44.5, 53, 44.5],
    [13, 40, 25, 40], [25, 40, 25, 43], [25, 45, 25, 48.5], [13, 40, 13, 48.5],
    [1, 48.5, 26, 48.5], [30, 48.5, 78, 48.5], [53, 38, 53, 51], [53, 54, 53, 81], [53, 58.5, 66, 58.5], [69, 58.5, 89, 58.5], [1, 81.5, 8, 81.5], [16, 81.5, 26, 81.5]);
  {
    // upstairs is only over that end of it
    const a = s.traffic.areas.find(x => x.id === B.west.id), f = makeStorey(a, 'First floor', s), g = f.s.grid, c = g.cellSize;
    for (let y = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++) {
      const X = (x + 0.5) * c - f.ox - 53, Y = (y + 0.5) * c - f.oy - 58, k = y * g.cols + x;
      if (X < 0 || Y < 0) g.cells[k] = 0; else if (g.cells[k] === 1 && (X < c || Y < c)) g.cells[k] = 2;
    }
    f.id = a.id + 'u'; inside.upstairs = f; s.places.find(x => x.area === a.id).storeys.push(f);
  }
  bay('upstairs', 'Lab', 55, 60, 15, 20, true); bay('upstairs', 'Office', 74, 60, 14, 20, true); wall('upstairs', [72, 59, 72, 68], [72, 70, 72, 81]);
  bay('office', 'Reception', 36, 8, 14, 12); bay('office', 'Offices, west', 2, 9, 26, 30); bay('office', 'Offices, east', 60, 9, 22, 30);
  wall('office', [34, 8, 34, 15], [34, 19, 34, 24], [52, 8, 52, 15], [52, 19, 52, 24]);
  bay('amenities', 'Lunch room', 2, 2, 26, 23, true); bay('amenities', 'Cafeteria', 31, 2, 13, 23, true); wall('amenities', [29.5, 1, 29.5, 10], [29.5, 14, 29.5, 27]);
  bay('lockers', 'Bathrooms', 2, 2, 18, 29); bay('lockers', 'Lockers', 23, 2, 17, 29); wall('lockers', [21, 1, 21, 14], [21, 18, 21, 33]);
  for (const [name, x, y, sort] of DEALER_DOORS) { const k = Object.keys(B).find(k => B[k].name.replace(q, '') === name); doorInEdge(s.traffic.areas.find(a => a.id === B[k].id), inside[k], 1, ...at([x, y]), sort || 'roller'); }
  rotCache.clear();
  return s;
}
// where doors go, on the edge of each roof: [building, x, y, sort]
const DEALER_DOORS = [...[225.3, 235.3, 294.3, 307.3, 351.3, 364.3, 377.2].map(x => ['Parts warehouse', x, 124.5]), ['Parts warehouse', 406.4, 140], ['Parts warehouse', 406.6, 165.9], ['Parts warehouse', 264.8, 184.4, 'pedestrian'],
  ['Component rebuild centre', 353.2, 359.6], ['Component rebuild centre', 381.2, 359.5], ['Component rebuild centre', 364.8, 193, 'pedestrian'], ['General rebuilds workshop', 441.5, 278.4], ['General rebuilds workshop', 461.5, 278.4], ['General rebuilds workshop', 472.1, 224.5], ['General rebuilds workshop', 472.3, 251.4], ['General rebuilds workshop', 444.8, 192.7, 'pedestrian'],
  ['Two wash bays', 515.6, 292.1], ['Two wash bays', 527.6, 292], ...[480.9, 495.9, 510.9, 525.9, 540.9, 555.9, 570.9].map(x => ['New machines, paint and track', x, 321]), ['New machines, paint and track', 536.1, 353.8, 'pedestrian'],
  ['Hydraulics workshop', 125.6, 286.8], ['Hydraulics workshop', 145.6, 286.7], ['Hydraulics workshop', 156.2, 240.8], ['Hydraulics workshop', 156.5, 265.7], ['General construction and sales', 97, 343, 'pedestrian'], ['General construction and sales', 125.8, 311.7], ['General construction and sales', 145.8, 311.6], ['General construction and sales', 157.1, 345.5],
  ['Institute and machining', 70.1, 218.2], ['Institute and machining', 92.1, 218.1], ['Institute and machining', 45.3, 247.2], ['Institute and machining', 120.8, 189.1, 'pedestrian'], ['Offices', 162.3, 131, 'pedestrian'], ['Lunch room and cafeteria', 164.9, 194.8, 'pedestrian'], ['Bathrooms and lockers', 224.9, 194.6, 'pedestrian'], ['Wash bay', 187.7, 292.5], ['Gatehouse', 117, 369, 'pedestrian'], ['Small shed 1', 420.3, 375.3], ['Small shed 2', 442.3, 375.2]];
