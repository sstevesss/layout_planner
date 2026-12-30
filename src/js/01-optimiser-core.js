/* ===================== OPTIMISER CORE =====================
   Self-contained: this function's source is also used to spin up the Web Worker.
   Cell values: 0 outside, 1 floor, 2 wall/blocked, 3 keep clear (walkable, no objects),
   4 green walkway (walkable, no objects, not a wall).
   Zone layer: 0 none, k = zone k (1-based). */
function CORE() {
  const UNREACH = 1e9;
  const cmp = (p, q) => p[0] - q[0] || p[1] - q[1];
  // Step weights (orthogonal / diagonal) for a step that ends OFF a walkway, per walkway level.
  // On a walkway a step always costs the base 20 / 28. Danger zones multiply by DANGER_X on top.
  const OFF_O = [20, 25, 30, 40, 80, 200], OFF_D = [28, 35, 42, 56, 112, 280], DANGER_X = 20;
  function perimeter(cells) {
    const body = new Set(cells.map(([x, y]) => x + ',' + y));
    const out = [], seen = new Set();
    for (const [x, y] of cells) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = (x + dx) + ',' + (y + dy);
        if (!body.has(k) && !seen.has(k)) { seen.add(k); out.push([x + dx, y + dy]); }
      }
    }
    return out;
  }
  // Unique rotations of a shape (+ its work zone, wall-side and danger cells), normalised so the body starts at 0,0
  // `room` is space to keep clear (boards, doors, lifting): just floor, not a hazard, so people may walk through it
  function buildRots(cells, access, allowRotate, wall, danger, room) {
    const out = [], seen = new Set();
    let c = cells.map(p => p.slice()), a = access.map(p => p.slice()), w = (wall || []).map(p => p.slice()), d = (danger || []).map(p => p.slice()), m = (room || []).map(p => p.slice());
    const nRot = allowRotate ? 4 : 1;
    for (let r = 0; r < nRot; r++) {
      if (r > 0) {
        c = c.map(([x, y]) => [-y, x]); a = a.map(([x, y]) => [-y, x]);
        w = w.map(([x, y]) => [-y, x]); d = d.map(([x, y]) => [-y, x]); m = m.map(([x, y]) => [-y, x]);
      }
      let mx = Infinity, my = Infinity;
      for (const [x, y] of c) { if (x < mx) mx = x; if (y < my) my = y; }
      const cc = c.map(([x, y]) => [x - mx, y - my]);
      let aa = a.map(([x, y]) => [x - mx, y - my]);
      const ww = w.map(([x, y]) => [x - mx, y - my]);
      const explicit = aa.length > 0;
      // Danger cells never sit on the body, wall side or the object's own painted work zone
      const block = new Set(cc.concat(ww, explicit ? aa : []).map(([x, y]) => x + ',' + y));
      const dd = d.map(([x, y]) => [x - mx, y - my]).filter(([x, y]) => !block.has(x + ',' + y));
      if (!explicit) aa = perimeter(cc);
      const mm = m.map(([x, y]) => [x - mx, y - my]);
      const key = JSON.stringify([cc.slice().sort(cmp), aa.slice().sort(cmp), ww.slice().sort(cmp), dd.slice().sort(cmp), mm.slice().sort(cmp)]);
      if (seen.has(key)) continue;
      seen.add(key);
      let wd = 0, ht = 0;
      for (const [x, y] of cc) { if (x + 1 > wd) wd = x + 1; if (y + 1 > ht) ht = y + 1; }
      // Explicit work zone: the worker stands at the zone cell closest to the zone's centre
      let stand = null;
      if (explicit) {
        let sx = 0, sy = 0;
        for (const [x, y] of aa) { sx += x; sy += y; }
        sx /= aa.length; sy /= aa.length;
        let bd = Infinity;
        for (const p of aa) { const q = (p[0] - sx) ** 2 + (p[1] - sy) ** 2; if (q < bd - 1e-9) { bd = q; stand = [p]; } }
      }
      // Bounding box of the danger zone (relative), used by the fast optimiser stage
      let dbox = null;
      if (dd.length) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const [x, y] of dd) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
        dbox = [x0, y0, x1 + 1, y1 + 1];
      }
      out.push({ cells: cc, access: aa, w: wd, h: ht, explicit, stand, wall: ww, danger: dd, dbox, room: mm });
    }
    return out;
  }
  // How far an exclusion zone gets: it spreads out from the body, stops at walls and carries on through doorways.
  // `solid(x, y)` says whether a square stops it. Parts drawn apart from the body stay, as no wall cut them off.
  function clipReach(ro, x, y, solid) {
    if (!ro.danger.some(([a, b]) => solid(x + a, y + b))) return ro.danger;
    const id = (a, b) => (a + 512) * 4096 + b + 512, all = new Set(ro.danger.map(([a, b]) => id(a, b)));
    const spread = stop => {
      const seen = new Set(), q = ro.cells.slice();
      for (const [a, b] of q) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = id(a + i, b + j);
        if (!all.has(k) || seen.has(k) || (stop && solid(x + a + i, y + b + j))) continue;
        seen.add(k); q.push([a + i, b + j]);
      }
      return seen;
    };
    const got = spread(true), could = spread(false);
    return ro.danger.filter(([a, b]) => got.has(id(a, b)) || (!could.has(id(a, b)) && !solid(x + a, y + b)));
  }

  function makeCtx(P) {
    const cols = P.cols, rows = P.rows, N = cols * rows;
    const placeable = new Uint8Array(N), walkable = new Uint8Array(N), isWall = new Uint8Array(N), isWalk = new Uint8Array(N);
    let nWalk = 0;
    for (let i = 0; i < N; i++) {
      const v = P.cells[i];
      placeable[i] = v === 1 ? 1 : 0;
      walkable[i] = (v === 1 || v === 3 || v === 4) ? 1 : 0;
      isWall[i] = (v === 0 || v === 2) ? 1 : 0;
      if (v === 4) { isWalk[i] = 1; nWalk++; }
    }
    const zl = P.zones || new Uint8Array(N);
    const inst = P.instances, n = inst.length;
    const occ = new Int32Array(N).fill(-1);
    const dcnt = new Int32Array(N);          // how many placed objects' danger zones cover each cell
    const ST = new Uint8Array(n);            // stamped flag (keeps danger counts balanced)
    // Space to keep clear. Nothing is counted when no object has any, so those searches run as they always did.
    const anyRoom = P.types.some(t => t.rots.some(r => r.room && r.room.length));
    const anyGap = !!P.gaps, gcnt = new Int32Array(anyGap ? N : 0);   // for a search: how many placed objects want walking room on each cell
    const rcnt = new Int32Array(anyRoom ? N : 0);     // how many placed objects need each cell kept clear
    const bodies = new Int32Array(anyRoom || anyGap ? N : 0);   // how many placed bodies are on each cell (doors aside)
    // Real floor, inside the room. A door in a wall counts, a window or a closed door does not.
    const isFloor = k => {
      const v = (P.baseCells || P.cells)[k];
      if (v === 1 || v === 3 || v === 4) return true;
      const o = P.openOwner ? P.openOwner[k] : -1;
      return o >= 0 && !!P.types[P.instances[o].t].passage;
    };
    const wallCells = P.baseCells || P.cells, someWall = wallCells.includes(2);
    const stops = (x, y) => {
      if (x < 0 || y < 0 || x >= cols || y >= rows) return false;
      const k = y * cols + x, o = P.openOwner ? P.openOwner[k] : -1;
      return wallCells[k] === 2 && !(o >= 0 && P.types[P.instances[o].t].opens);
    };
    const clipped = new Map();   // for each shape, by where it stands
    function dangerAt(ro, x, y) {
      if (!someWall || !ro.danger.length) return ro.danger;
      let m = clipped.get(ro);
      if (!m) clipped.set(ro, m = new Map());
      const k = y * cols + x;
      let d = m.get(k);
      if (!d) m.set(k, d = clipReach(ro, x, y, stops));
      return d;
    }
    const beyond = P.beyond && new Set(P.beyond);   // squares past a doorway that are floor all the same
    function roomOnFloor(ro, x, y) {
      for (const [dx, dy] of ro.room) {
        const ax = x + dx, ay = y + dy;
        if ((ax < 0 || ay < 0 || ax >= cols || ay >= rows || !isFloor(ay * cols + ax)) && !(beyond && beyond.has(ax + ',' + ay))) return false;
      }
      return true;
    }
    const X = new Int32Array(n), Y = new Int32Array(n), R = new Int32Array(n);
    const PL = new Uint8Array(n), PIN = new Uint8Array(n);
    inst.forEach((it, i) => {
      X[i] = it.x | 0; Y[i] = it.y | 0; PL[i] = it.placed ? 1 : 0; PIN[i] = it.pinned ? 1 : 0;
      R[i] = Math.min(it.r | 0, P.types[it.t].rots.length - 1);
    });
    const rotOf = i => P.types[inst[i].t].rots[R[i]];
    // Wall-side cells must be wall, outside, or off the canvas
    function wallOK(ro, x, y) {
      for (const [dx, dy] of ro.wall) {
        const ax = x + dx, ay = y + dy;
        if (ax < 0 || ay < 0 || ax >= cols || ay >= rows) continue;
        if (!isWall[ay * cols + ax]) return false;
      }
      return true;
    }
    // Callers must unstamp object i before asking (its own danger zone would otherwise count)
    function fitsReason(i, x, y, r) {
      const ty = P.types[inst[i].t], ro = ty.rots[r];
      if (!ro) return 'bounds';
      const e = ro.ends;   // one at an angle: how far its squares go, from x, y
      if (e ? x + e[0] < 0 || y + e[1] < 0 || x + e[2] > cols || y + e[3] > rows : x < 0 || y < 0 || x + ro.w > cols || y + ro.h > rows) return 'bounds';
      const zm = ty.zoneMust ? ty.zone : 0;
      let inDanger = false, inRoom = false;
      // what is pinned, or (gapHome) has not moved, may stand as close to things as it does now
      const gapped = anyGap && !ty.inWall && !(inst[i].placed && (inst[i].pinned || (P.gapHome && P.instances[i].x === x && P.instances[i].y === y && P.instances[i].r === r)));
      // Only for a search: keepWalksClear stops anything it may move putting its exclusion zone on a walkway (4) or
      // keep-clear area (3). Pinned objects stay where they are, so they are let off.
      const clearOfWalks = P.keepWalksClear && !(inst[i].pinned && inst[i].placed);
      for (const [dx, dy] of ro.cells) {
        const k = (y + dy) * cols + x + dx;
        if (ty.inWall ? !P.baseCells || P.baseCells[k] !== 2 : !placeable[k]) return 'floor';
        if (P.openOwner && P.openOwner[k] >= 0 && P.openOwner[k] !== i) return 'overlap';
        if (zm && zl[k] !== zm) return 'zone';
        if (P.roomOf && inst[i].room && P.roomOf[k] !== inst[i].room) return 'zone';
        const o = occ[k];
        if (o !== -1 && o !== i) return 'overlap';
        if (dcnt[k]) inDanger = true;
        if (anyRoom && !ty.inWall && rcnt[k]) inRoom = true;
        if (gapped && gcnt[k]) inRoom = true;
      }
      if (ro.wall.length && !wallOK(ro, x, y)) return 'wall';
      if (inDanger) return 'danger';
      if (inRoom) return 'room';
      if (anyRoom && ro.room.length) {
        if (!roomOnFloor(ro, x, y)) return 'room';
        for (const [dx, dy] of ro.room) if (x + dx >= 0 && x + dx < cols && bodies[(y + dy) * cols + x + dx]) return 'room';
      }
      if (gapped && ro.gap) for (const [dx, dy] of ro.gap) {
        const ax = x + dx, ay = y + dy;
        if (ax >= 0 && ay >= 0 && ax < cols && ay < rows && bodies[ay * cols + ax]) return 'room';
      }
      for (const [dx, dy] of dangerAt(ro, x, y)) {
        const ax = x + dx, ay = y + dy;
        if (ax < 0 || ay < 0 || ax >= cols || ay >= rows) continue;
        if (clearOfWalks && (P.baseCells[ay * cols + ax] === 3 || P.baseCells[ay * cols + ax] === 4)) return 'walkzone';
        const o = occ[ay * cols + ax];
        if (o !== -1 && o !== i) return 'danger';
      }
      return '';
    }
    const fits = (i, x, y, r) => fitsReason(i, x, y, r) === '';
    // Positions satisfying floor / wall / must-zone rules, ignoring other objects (cached per type)
    const anc = [];
    function anchors(t) {
      if (anc[t]) return anc[t];
      const ty = P.types[t], zm = ty.zoneMust ? ty.zone : 0, list = [];
      ty.rots.forEach((ro, r) => {
        if (ro.ends) return;   // only for the one that stands like that
        for (let y = 0; y + ro.h <= rows; y++) for (let x = 0; x + ro.w <= cols; x++) {
          let ok = true;
          for (const [dx, dy] of ro.cells) {
            const k = (y + dy) * cols + x + dx;
            if ((ty.inWall ? !P.baseCells || P.baseCells[k] !== 2 : !placeable[k]) || (P.openOwner && P.openOwner[k] >= 0 && P.instances[P.openOwner[k]].t !== t) || (zm && zl[k] !== zm)) { ok = false; break; }
          }
          if (ok && ro.wall.length && !wallOK(ro, x, y)) ok = false;
          if (ok && anyRoom && ro.room.length && !roomOnFloor(ro, x, y)) ok = false;
          if (ok) list.push(x, y, r);
        }
      });
      return (anc[t] = list);
    }
    const constrained = t => { const ty = P.types[t]; return !!((ty.zoneMust && ty.zone) || ty.rots[0].wall.length || (anyRoom && ty.rots[0].room.length)); };
    // Fraction of a "prefer zone" object's body sitting outside its zone
    function zoneOut(i) {
      const ty = P.types[inst[i].t];
      if (!ty.zone || ty.zoneMust || !PL[i]) return 0;
      const ro = rotOf(i);
      let out = 0;
      for (const [dx, dy] of ro.cells) if (zl[(Y[i] + dy) * cols + X[i] + dx] !== ty.zone) out++;
      return out / ro.cells.length;
    }
    function stamp(i, val) {
      const ro = rotOf(i), x = X[i], y = Y[i];
      if (!P.types[inst[i].t].passage) for (const [dx, dy] of ro.cells) { const ax=x+dx,ay=y+dy;if(ax>=0&&ay>=0&&ax<cols&&ay<rows)occ[ay*cols+ax] = val; }
      const on = val !== -1;
      if (on === !!ST[i]) return;
      ST[i] = on ? 1 : 0;
      const d = on ? 1 : -1;
      if (anyRoom || anyGap) {
        const add = (list, cnt) => {
          for (const [dx, dy] of list) {
            const ax = x + dx, ay = y + dy;
            if (ax >= 0 && ay >= 0 && ax < cols && ay < rows) cnt[ay * cols + ax] += d;
          }
        };
        if (anyRoom) add(ro.room, rcnt);
        if (anyGap && ro.gap) add(ro.gap, gcnt);
        if (!P.types[inst[i].t].inWall) add(ro.cells, bodies);
      }
      if (!ro.danger.length) return;
      for (const [dx, dy] of dangerAt(ro, x, y)) {
        const ax = x + dx, ay = y + dy;
        if (ax >= 0 && ay >= 0 && ax < cols && ay < rows) dcnt[ay * cols + ax] += d;
      }
    }
    function freeAccess(i, out, ignoreDanger) {
      const ro = rotOf(i), x = X[i], y = Y[i];
      out.length = 0;
      for (const [dx, dy] of (P.types[inst[i].t].passage && !ro.explicit ? ro.access.concat(ro.cells) : ro.access)) {
        const ax = x + dx, ay = y + dy;
        if (ax < 0 || ay < 0 || ax >= cols || ay >= rows) continue;
        const k = ay * cols + ax;
        if (walkable[k] && occ[k] === -1 && (ignoreDanger || dcnt[k] === 0)) out.push(k);
      }
      return out;
    }
    /* Work areas named in jobs have no body and block nothing. P.areas holds { t: the type number standing for
       the area in jobs, z: its zone number }, and area k is walking point n + k, after the objects. */
    const areas = P.areas || [], na = areas.length, areaLists = [];
    // The area's floor, nearest to its centre of mass first
    function areaSquares(k) {
      if (areaLists[k]) return areaLists[k];
      const list = [];
      let sx = 0, sy = 0;
      for (let c = 0; c < N; c++) if (zl[c] === areas[k].z && walkable[c]) { list.push(c); sx += c % cols; sy += Math.floor(c / cols); }
      sx /= list.length; sy /= list.length;
      const far = c => Math.round(((c % cols - sx) ** 2 + (Math.floor(c / cols) - sy) ** 2) * 1e6);
      return (areaLists[k] = list.sort((a, b) => far(a) - far(b) || a - b));
    }
    // where the person stands for area k: the free square of it nearest the middle, or -1
    const areaStand = k => { for (const c of areaSquares(k)) if (occ[c] === -1) return c; return -1; };
    // Cells a worker walks to when using object i
    function standCells(i, out) {
      if (i >= n) { out.length = 0; const c = areaStand(i - n); if (c >= 0) out.push(c); return out; }
      const ro = rotOf(i);
      if (!ro.stand) return freeAccess(i, out);
      out.length = 0;
      const ax = X[i] + ro.stand[0][0], ay = Y[i] + ro.stand[0][1];
      if (ax >= 0 && ay >= 0 && ax < cols && ay < rows) { const k = ay * cols + ax; if (walkable[k] && occ[k] === -1 && dcnt[k] === 0) out.push(k); }
      return out;
    }
    const tmp = [];
    // Painted work zone must be entirely clear (and outside every danger zone); otherwise any one free side will do
    const hasAccess = (i, ignoreDanger) => {
      const f = freeAccess(i, tmp, ignoreDanger).length;
      return rotOf(i).explicit ? f === rotOf(i).access.length : f > 0;
    };
    function allAccessOK() {
      for (let i = 0; i < n; i++) if (PL[i] && !hasAccess(i)) return false;
      return true;
    }
    // Why allAccessOK() fails: 'danger' if a work position is only blocked by a danger zone
    function accessReason() {
      let why = '';
      for (let i = 0; i < n; i++) if (PL[i] && !hasAccess(i)) { if (hasAccess(i, true)) return 'danger'; why = 'access'; }
      return why;
    }
    function clearOcc() { occ.fill(-1); dcnt.fill(0); ST.fill(0); rcnt.fill(0); bodies.fill(0); }
    function rebuildOcc() {
      clearOcc();
      for (let i = 0; i < n; i++) if (PL[i]) stamp(i, i);
    }
    // Body edges of object i that face open floor (not a wall, another object's body or a zone edge)
    function exposedOf(i) {
      const ro = rotOf(i), x0 = X[i], y0 = Y[i];
      let e = 0;
      for (const [dx, dy] of ro.cells) {
        const x = x0 + dx, y = y0 + dy, k = y * cols + x, z = zl[k];
        if (x > 0) { const q = k - 1; if (occ[q] === -1 && !isWall[q] && zl[q] === z) e++; }
        if (x < cols - 1) { const q = k + 1; if (occ[q] === -1 && !isWall[q] && zl[q] === z) e++; }
        if (y > 0) { const q = k - cols; if (occ[q] === -1 && !isWall[q] && zl[q] === z) e++; }
        if (y < rows - 1) { const q = k + cols; if (occ[q] === -1 && !isWall[q] && zl[q] === z) e++; }
      }
      return e;
    }
    // Body edges of i touching another object's body
    function contactsOf(i) {
      const ro = rotOf(i), x0 = X[i], y0 = Y[i];
      let e = 0;
      for (const [dx, dy] of ro.cells) {
        const x = x0 + dx, y = y0 + dy, k = y * cols + x;
        if (x > 0) { const o = occ[k - 1]; if (o !== -1 && o !== i) e++; }
        if (x < cols - 1) { const o = occ[k + 1]; if (o !== -1 && o !== i) e++; }
        if (y > 0) { const o = occ[k - cols]; if (o !== -1 && o !== i) e++; }
        if (y < rows - 1) { const o = occ[k + cols]; if (o !== -1 && o !== i) e++; }
      }
      return e;
    }
    // Walker positions (k x k, top-left) that count as ON a walkway: more than half the cells under it are walkway
    const onWalkCache = {};
    function onWalkPos(k) {
      if (onWalkCache[k]) return onWalkCache[k];
      const out = new Uint8Array(N);
      if (nWalk) {
        const W = cols + 1, S = new Int32Array(W * (rows + 1));
        for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++)
          S[(y + 1) * W + x + 1] = isWalk[y * cols + x] + S[y * W + x + 1] + S[(y + 1) * W + x] - S[y * W + x];
        const need = Math.floor(k * k / 2) + 1;
        for (let y = 0; y + k <= rows; y++) for (let x = 0; x + k <= cols; x++)
          if (S[(y + k) * W + x + k] - S[y * W + x + k] - S[(y + k) * W + x] + S[y * W + x] >= need) out[y * cols + x] = 1;
      }
      return (onWalkCache[k] = out);
    }
    rebuildOcc();
    return { P, cols, rows, N, placeable, walkable, isWall, isWalk, nWalk, inst, n, occ, dcnt, X, Y, R, PL, PIN,
      rotOf, fits, fitsReason, anchors, constrained, zoneOut, zl, stamp, freeAccess, standCells, hasAccess, allAccessOK,
      accessReason, rebuildOcc, clearOcc, exposedOf, contactsOf, onWalkPos, areas, na, areaSquares, areaStand };
  }
  // Unplaces anything breaking a rule. Returns bad indices.
  function validate(ctx) {
    const bad = [];
    ctx.clearOcc();
    for (let i = 0; i < ctx.n; i++) {
      if (!ctx.PL[i]) continue;
      // asStands: the planner found nothing wrong by true sizes, so nothing is left out for sharing a square (never set for a search)
      if (ctx.P.asStands || ctx.fits(i, ctx.X[i], ctx.Y[i], ctx.R[i])) ctx.stamp(i, i);
      else { ctx.PL[i] = 0; bad.push(i); }
    }
    let changed = true;
    while (changed) {
      changed = false;
      for (let i = 0; i < ctx.n; i++) {
        if (ctx.PL[i] && !(ctx.P.asStands && ctx.rotOf(i).explicit) && !ctx.hasAccess(i)) { ctx.PL[i] = 0; ctx.stamp(i, -1); bad.push(i); changed = true; }
      }
    }
    return bad;
  }
  /* ---------- Walking model ----------
     A walker is a k x k square (k = minimum walkway width in cells). Positions are the walker's top-left cell;
     a position is valid when every cell under the walker is walkable and free. The walker "reaches" a stand cell
     when a valid position covers it. Moves are 4-way (base 20) or also diagonal (base 28, no corner cutting).
     A step that ends off a green walkway costs more (walkway level); one that ends touching a danger zone
     costs DANGER_X times more again. Shortest paths use Dial's bucket algorithm with 8192 circular buckets
     (the largest single step is 280 x 20 = 5600). Real, off-walkway and danger lengths are tracked alongside. */
  const INF = 0x3fffffff;
  function walkSettings(P) {
    const S = P.walk || {};
    return { k: Math.max(1, S.k | 0 || 1), diag: !!S.diag, level: Math.max(0, Math.min(5, S.level | 0)) };
  }
  /* On fine squares (P.round) a person is round, k across, so that a gap is as wide at an angle as it is square on. For each row of the
     k x k block, the squares of it they take up: [from, to). A little over a half more than the radius would lose the last square */
  const ROUNDS = {};
  function roundRows(k) {
    if (ROUNDS[k]) return ROUNDS[k];
    const out = [], r2 = (k / 2 - 0.5 + 0.03) ** 2;
    for (let y = 0; y < k; y++) {
      const dy = y + 0.5 - k / 2;
      let n = 0;
      for (let x = 0; x < k; x++) if ((x + 0.5 - k / 2) ** 2 + dy * dy <= r2) n++;
      out.push([(k - n) / 2, (k + n) / 2]);
    }
    return (ROUNDS[k] = out);
  }
  function roundValid(ctx, free, k) {
    const { cols, rows, N } = ctx, run = new Int32Array(N), out = new Uint8Array(N), R = roundRows(k).map(([a, b], y) => [y * cols + b - 1, b - a]).filter(q => q[1] > 0);
    for (let y = 0; y < rows; y++) for (let x = 0, n = 0; x < cols; x++) run[y * cols + x] = n = free[y * cols + x] ? n + 1 : 0;   // free squares in a row up to here
    for (let y = 0; y + k <= rows; y++) for (let x = 0; x + k <= cols; x++) {
      const p = y * cols + x;
      let ok = 1;
      for (let i = 0; i < R.length; i++) if (run[p + R[i][0]] < R[i][1]) { ok = 0; break; }
      out[p] = ok;
    }
    return out;
  }
  function agentValid(ctx, k, ignoreOcc) {
    const { cols, rows, N, walkable, occ } = ctx;
    const free = new Uint8Array(N);
    for (let i = 0; i < N; i++) free[i] = walkable[i] && (ignoreOcc || occ[i] === -1) ? 1 : 0;
    if (k === 1) return free;
    if (ctx.P.round) return roundValid(ctx, free, k);
    const W = cols + 1, S = new Int32Array(W * (rows + 1));
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++)
      S[(y + 1) * W + x + 1] = (free[y * cols + x] ? 0 : 1) + S[y * W + x + 1] + S[(y + 1) * W + x] - S[y * W + x];
    const valid = new Uint8Array(N);
    for (let y = 0; y + k <= rows; y++) for (let x = 0; x + k <= cols; x++)
      if (S[(y + k) * W + x + k] - S[y * W + x + k] - S[(y + k) * W + x] + S[y * W + x] === 0) valid[y * cols + x] = 1;
    return valid;
  }
  // Walker positions whose k x k square touches any danger cell
  function dangerPos(ctx, k) {
    const { cols, rows, N, dcnt } = ctx;
    const out = new Uint8Array(N);
    let any = false;
    for (let i = 0; i < N; i++) if (dcnt[i]) { any = true; break; }
    if (!any) return { inD: out, any };
    const W = cols + 1, S = new Int32Array(W * (rows + 1));
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++)
      S[(y + 1) * W + x + 1] = (dcnt[y * cols + x] ? 1 : 0) + S[y * W + x + 1] + S[(y + 1) * W + x] - S[y * W + x];
    for (let y = 0; y + k <= rows; y++) for (let x = 0; x + k <= cols; x++)
      if (S[(y + k) * W + x + k] - S[y * W + x + k] - S[(y + k) * W + x] + S[y * W + x] > 0) out[y * cols + x] = 1;
    return { inD: out, any };
  }
  // Everything the shortest-path search needs for the current layout
  function walkModel(ctx) {
    const { k, diag, level } = walkSettings(ctx.P), N = ctx.N;
    const hasWalk = ctx.nWalk > 0, lev = hasWalk ? level : 0;
    const valid = agentValid(ctx, k);
    const onW = ctx.onWalkPos(k);
    const { inD, any } = dangerPos(ctx, k);
    const wO = new Int32Array(N), wD = new Int32Array(N);
    const gcd = (a, b) => b ? gcd(b, a % b) : a;
    // Divide all weights by their common factor so the bucket queue has fewer empty buckets to step over
    const g = gcd(gcd(20, 28), gcd(OFF_O[lev], OFF_D[lev]));
    const bo = 20 / g, bd = 28 / g, oo = OFF_O[lev] / g, od = OFF_D[lev] / g;
    for (let p = 0; p < N; p++) {
      let o = bo, d = bd;
      if (lev && !onW[p]) { o = oo; d = od; }
      if (inD[p]) { o *= DANGER_X; d *= DANGER_X; }
      wO[p] = o; wD[p] = d;
    }
    return { k, diag, level: lev, hasWalk, anyDanger: any, valid, onW, inD, wO, wD, g, M: OFF_O[lev] / 20 };
  }
  // Valid walker positions that cover any of the given cells
  function coversOf(ctx, valid, k, cellsIn) {
    const { cols } = ctx, out = [], seen = new Set();
    for (const c of cellsIn) {
      const cx = c % cols, cy = (c - cx) / cols;
      for (let py = cy - k + 1; py <= cy; py++) for (let px = cx - k + 1; px <= cx; px++) {
        if (px < 0 || py < 0) continue;
        const p = py * cols + px;
        if (valid[p] && !seen.has(p)) { seen.add(p); out.push(p); }
      }
    }
    return out;
  }
  const NB = 8192, MASK = NB - 1;
  // Bucket queue as typed-array linked lists (no per-push allocation). Pool grows if a search needs more entries.
  const HEAD = new Int32Array(NB).fill(-1);
  let POOL = new Int32Array(1 << 16), NEXT = new Int32Array(1 << 16);
  /* Shortest paths from srcs. wm: { valid, diag, wO, wD, onW, inD, hasWalk }.
     acc (optional): { real, off, dang, org } Int32Arrays filled along the chosen path (base units, 20 per cell).
     tmask/tcount (optional): stop as soon as every target position is settled. */
  // `from`: how far each of srcs is already, where they do not all start level; srcs is then in order of it, nearest first
  function dial(ctx, wm, srcs, dist, par, acc, tmask, tcount, from) {
    const { cols, rows } = ctx, { valid, diag, wO, wD, onW, inD } = wm, hw = !!wm.hasWalk;
    dist.fill(INF);
    if (par) par.fill(-1);
    HEAD.fill(-1);
    const real = acc && acc.real, off = acc && acc.off, dang = acc && acc.dang, org = acc && acc.org;
    let top = 0, pending = 0, cur = 0, k = 0;
    let pool = POOL, next = NEXT;
    const push = (to, d) => {
      if (top === pool.length) {
        const np = new Int32Array(pool.length * 2), nn = new Int32Array(pool.length * 2);
        np.set(pool); nn.set(next); POOL = pool = np; NEXT = next = nn;
      }
      const bi = d & MASK;
      pool[top] = to; next[top] = HEAD[bi]; HEAD[bi] = top; top++; pending++;
    };
    let fed = 0;
    const feed = () => { for (; fed < srcs.length && from[fed] <= cur; fed++) if (from[fed] < dist[srcs[fed]]) { dist[srcs[fed]] = from[fed]; if (par) par[srcs[fed]] = -1; push(srcs[fed], from[fed]); } };
    if (from) { cur = from[0]; feed(); }
    else for (const s of srcs) {
      if (dist[s] !== 0) {
        dist[s] = 0; push(s, 0);
        if (real) { real[s] = 0; off[s] = 0; dang[s] = 0; }
        if (org) org[s] = s;
      }
    }
    const relax = (to, w, base) => {
      const nd = cur + w;
      if (nd < dist[to]) {
        dist[to] = nd;
        if (par) par[to] = k;
        if (real) { real[to] = real[k] + base; off[to] = off[k] + (hw && !onW[to] ? base : 0); dang[to] = dang[k] + (inD[to] ? base : 0); }
        if (org) org[to] = org[k];
        push(to, nd);
      }
    };
    while (pending > 0) {
      const bi = cur & MASK, e = HEAD[bi];
      if (e < 0) { cur++; if (from) feed(); continue; }
      HEAD[bi] = next[e]; pending--;
      k = pool[e];
      if (dist[k] !== cur) continue;
      if (tmask && tmask[k] && --tcount === 0) return;
      const x = k % cols, y = (k - x) / cols;
      const L = x > 0 && valid[k - 1], Rt = x < cols - 1 && valid[k + 1], U = y > 0 && valid[k - cols], D = y < rows - 1 && valid[k + cols];
      if (L) relax(k - 1, wO[k - 1], 20);
      if (Rt) relax(k + 1, wO[k + 1], 20);
      if (U) relax(k - cols, wO[k - cols], 20);
      if (D) relax(k + cols, wO[k + cols], 20);
      if (diag) {
        if (L && U && valid[k - cols - 1]) relax(k - cols - 1, wD[k - cols - 1], 28);
        if (Rt && U && valid[k - cols + 1]) relax(k - cols + 1, wD[k - cols + 1], 28);
        if (L && D && valid[k + cols - 1]) relax(k + cols - 1, wD[k + cols - 1], 28);
        if (Rt && D && valid[k + cols + 1]) relax(k + cols + 1, wD[k + cols + 1], 28);
      }
    }
  }
  /* Distance matrices (in cells) between the stand points of used objects:
     W weighted (what the optimiser minimises), RL real length, OF off-walkway length, DG danger length. */
  function trueDist(ctx, used, wm, keep) {
    const { n, N } = ctx, k = wm.k, points = n + ctx.na;
    const ix = new Int32Array(points).fill(-1), list = [];
    for (let i = 0; i < points; i++) if ((i >= n || ctx.PL[i]) && used[i]) { ix[i] = list.length; list.push(i); }
    const m = list.length;
    const cov = list.map(i => coversOf(ctx, wm.valid, k, ctx.standCells(i, [])));
    const W = new Float64Array(m * m).fill(UNREACH), RL = new Float64Array(m * m), OF = new Float64Array(m * m), DG = new Float64Array(m * m);
    // Every walker position that is a target for some object: the search can stop once all are settled
    const tmask = new Uint8Array(N);
    let tcount = 0;
    for (const c of cov) for (const p of c) if (!tmask[p]) { tmask[p] = 1; tcount++; }
    const g = wm.g || 1, kept = keep && m * N <= 2e6 ? { ix, dists: [], pars: [] } : null;
    const cols = ctx.cols, onW = wm.onW, inD = wm.inD, hw = !!wm.hasWalk;
    if (m) {
      let dist = new Int32Array(N), par = new Int32Array(N);
      for (let a = 0; a < m; a++) {
        if (!cov[a].length) continue;
        if (kept) { dist = new Int32Array(N); par = new Int32Array(N); kept.dists[a] = dist; kept.pars[a] = par; }
        dial(ctx, wm, cov[a], dist, par, null, tmask, tcount);
        for (let b = 0; b < m; b++) {
          if (!cov[b].length) continue;
          let best = -1, bd = INF;
          for (const p of cov[b]) if (dist[p] < bd) { bd = dist[p]; best = p; }
          if (best < 0) continue;
          // Real, off-walkway and danger lengths along the chosen path (each step counts at its end position)
          let rl = 0, of = 0, dg = 0;
          for (let p = best, pp = par[p]; pp !== -1; p = pp, pp = par[p]) {
            const d = p - pp, base = (d === 1 || d === -1 || d === cols || d === -cols) ? 20 : 28;
            rl += base;
            if (hw && !onW[p]) of += base;
            if (inD[p]) dg += base;
          }
          const q = a * m + b;
          W[q] = bd * g / 20; RL[q] = rl / 20; OF[q] = of / 20; DG[q] = dg / 20;
        }
      }
    }
    const q = (a, b) => (ix[a] < 0 || ix[b] < 0) ? -1 : ix[a] * m + ix[b];
    const D = (a, b) => { if (a === b) return 0; const t = q(a, b); return t < 0 ? UNREACH : W[t]; };
    return { W, RL, OF, DG, q, D, m, kept, covOf: i => cov[ix[i]] };
  }
  /* One trip through the places of a job, in order. Each leg starts from where the last one ended, so walking round
     a thing to its other side counts. It is the shortest such trip; for a loop, one that also ends where it began.
     Returns lengths in squares, and the squares walked on each leg, or null when a place can't be reached. */
  const TRIP = { par: [], dist: null, mask: null, apart: false };   // apart: each leg by itself, as v8.1 counted. Only the checks that compare with it set this
  function trip(ctx, wm, places, loop, covOf) {
    const { N, cols } = ctx, stops = places.filter((p, i) => !i || p !== places[i - 1]);
    if (loop && stops.length > 1 && stops[0] === stops[stops.length - 1]) stops.pop();
    const legs = stops.length < 2 ? 0 : stops.length - (loop ? 0 : 1);
    if (!legs) return { w: 0, real: 0, off: 0, dang: 0, walks: [] };
    if (!TRIP.dist || TRIP.dist.length !== N) { TRIP.par = []; TRIP.dist = new Int32Array(N); TRIP.mask = new Uint8Array(N); }
    const { par, dist, mask } = TRIP;
    // out from these squares through every stop; back come the shortest length, its squares and where it began and ended
    const go = (start, end) => {
      let at = start, far = start.map(() => 0);
      for (let l = 0; l < legs; l++) {
        const last = l === legs - 1, to = last && end ? end : covOf(stops[(l + 1) % stops.length]), P = par[l] || (par[l] = new Int32Array(N));
        let count = 0;
        for (const p of to) if (!mask[p]) { mask[p] = 1; count++; }
        dial(ctx, wm, at, dist, P, null, mask, count, far);
        for (const p of to) mask[p] = 0;
        const got = [...new Set(to)].filter(p => dist[p] < INF).sort((a, b) => dist[a] - dist[b] || a - b);
        if (!got.length) return null;
        at = got; far = got.map(p => dist[p]);
      }
      const walks = [];
      let p = at[0];
      const ended = p;
      for (let l = legs - 1; l >= 0; l--) {
        const w = [p];
        while (par[l][p] !== -1) w.push(p = par[l][p]);
        walks[l] = w.reverse();
      }
      return { cost: far[0], walks, began: p, ended };
    };
    let best = go([...new Set(covOf(stops[0]))], null);
    if (!best) return null;
    if (loop && best.began !== best.ended) {
      const a = go([best.began], [best.began]), b = go([best.ended], [best.ended]);
      best = a && (!b || a.cost <= b.cost) ? a : b;
      if (!best) return null;
    }
    let real = 0, off = 0, dang = 0;
    for (const w of best.walks) for (let i = 1; i < w.length; i++) {
      const d = Math.abs(w[i] - w[i - 1]), step = d === 1 || d === cols ? 20 : 28;
      real += step;
      if (wm.hasWalk && !wm.onW[w[i]]) off += step;
      if (wm.inD[w[i]]) dang += step;
    }
    return { w: best.cost * (wm.g || 1) / 20, real: real / 20, off: off / 20, dang: dang / 20, walks: best.walks };
  }
  function legsApart(TD, w, legs) {
    const s = { w, real: 0, off: 0, dang: 0 };
    for (const [a, b] of legs) if (a !== b) { const q = TD.q(a, b); s.real += TD.RL[q]; s.off += TD.OF[q]; s.dang += TD.DG[q]; }
    return s;
  }
  // squares walked, as walker-centre points: see pathsFrom
  const walkPoints = (ctx, wm, w) => w.map(p => [p % ctx.cols + wm.k / 2, Math.floor(p / ctx.cols) + wm.k / 2, wm.inD[p] ? 2 : wm.hasWalk && !wm.onW[p] ? 1 : 0]);
  // Coverage count of cells by a set of walker positions (difference array)
  function coverage(ctx, pos, k) {
    const { cols, rows, N } = ctx, W = cols + 1, Dd = new Int32Array(W * (rows + 1));
    for (let p = 0; p < N; p++) if (pos[p]) {
      const x = p % cols, y = (p - x) / cols;
      Dd[y * W + x]++; Dd[y * W + x + k]--; Dd[(y + k) * W + x]--; Dd[(y + k) * W + x + k]++;
    }
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * W + x;
      if (x > 0) Dd[i] += Dd[i - 1];
      if (y > 0) Dd[i] += Dd[i - W];
      if (x > 0 && y > 0) Dd[i] -= Dd[i - W - 1];
    }
    const out = new Uint8Array(N);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (Dd[y * W + x] > 0) out[y * cols + x] = 1;
    return out;
  }
  // Free walkable cells no walker of the minimum width can stand on (shown as "too narrow")
  function narrowCells(ctx, wm) {
    const { k } = wm, { N, walkable, occ } = ctx, out = [];
    if (k === 1) return out;
    const cv = coverage(ctx, wm.valid, k);
    for (let c = 0; c < N; c++) if (walkable[c] && occ[c] === -1 && !cv[c]) out.push(c);
    return out;
  }
  // Green walkway cells that no valid on-walkway walker position covers (too narrow to be used as a walkway)
  function walkNarrowCells(ctx, wm) {
    const out = [];
    if (!ctx.nWalk) return out;
    const { N, isWalk } = ctx, pos = new Uint8Array(N);
    for (let p = 0; p < N; p++) pos[p] = wm.valid[p] && wm.onW[p] ? 1 : 0;
    const cv = coverage(ctx, pos, wm.k);
    for (let c = 0; c < N; c++) if (isWalk[c] && !cv[c]) out.push(c);
    return out;
  }
  /* ---------- Reachability ----------
     Every placed object's work position must be reachable by the walker, all within one connected area. */
  function reachCheck(ctx, wm) {
    const P = ctx.P;
    const { cols, rows, N, n, PL, PIN } = ctx, { valid, k, diag } = wm;
    const comp = new Int32Array(N).fill(-1), q = new Int32Array(N);
    const sizes = [];
    let nc = 0;
    for (let s = 0; s < N; s++) {
      if (!valid[s] || comp[s] !== -1) continue;
      let h = 0, t = 0;
      q[t++] = s; comp[s] = nc;
      while (h < t) {
        const p = q[h++], x = p % cols, y = (p - x) / cols;
        const L = x > 0 && valid[p - 1], Rt = x < cols - 1 && valid[p + 1], U = y > 0 && valid[p - cols], D = y < rows - 1 && valid[p + cols];
        const push = r => { if (comp[r] === -1) { comp[r] = nc; q[t++] = r; } };
        if (L) push(p - 1); if (Rt) push(p + 1); if (U) push(p - cols); if (D) push(p + cols);
        if (diag) {
          if (L && U && valid[p - cols - 1]) push(p - cols - 1);
          if (Rt && U && valid[p - cols + 1]) push(p - cols + 1);
          if (L && D && valid[p + cols - 1]) push(p + cols - 1);
          if (Rt && D && valid[p + cols + 1]) push(p + cols + 1);
        }
      }
      sizes.push(t); nc++;
    }
    const objComps = [], count = new Int32Array(nc), pinCount = new Int32Array(nc);
    const tmp = [];
    for (let i = 0; i < n; i++) {
      if (!PL[i]) { objComps.push(null); continue; }
      const cs = new Set();
      for (const p of coversOf(ctx, valid, k, ctx.standCells(i, tmp))) cs.add(comp[p]);
      objComps.push(cs);
      cs.forEach(c => { count[c]++; if (PIN[i]) pinCount[c]++; });
    }
    let main = -1;
    for (let c = 0; c < nc; c++) {
      if (main < 0 || pinCount[c] > pinCount[main] || (pinCount[c] === pinCount[main] && (count[c] > count[main] || (count[c] === count[main] && sizes[c] > sizes[main])))) main = c;
    }
    const unreachable = [];
    // For a search: what has to stay in a walled room only has to be reachable in there. People may not use its roller door
    const home = {};
    if (P.roomOf) {
      const at = new Int32Array(nc);
      for (let p = 0; p < N; p++) if (comp[p] >= 0 && P.roomOf[p]) at[comp[p]] = P.roomOf[p];
      for (let c = 0; c < nc; c++) if (at[c] && (home[at[c]] === undefined || count[c] > count[home[at[c]]] || (count[c] === count[home[at[c]]] && sizes[c] > sizes[home[at[c]]]))) home[at[c]] = c;
    }
    for (let i = 0; i < n; i++) if (PL[i] && !(main >= 0 && objComps[i].has(main)) && !(P.instances[i].room && objComps[i].has(home[P.instances[i].room]))) unreachable.push(i);
    return { comp, main, unreachable };
  }
  /* ---------- Space ----------
     Clear cell: floor, no body, not in a painted work zone, not in a danger zone. */
  function largestRect(mask, cols, rows) {
    const h = new Int32Array(cols), st = new Int32Array(cols + 1);
    let best = { area: 0, x: 0, y: 0, w: 0, h: 0 };
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) h[x] = mask[y * cols + x] ? h[x] + 1 : 0;
      let top = 0;
      for (let x = 0; x <= cols; x++) {
        const cur = x < cols ? h[x] : 0;
        while (top > 0 && h[st[top - 1]] >= cur) {
          const hh = h[st[--top]], left = top > 0 ? st[top - 1] + 1 : 0, w = x - left, a = hh * w;
          if (a > best.area) best = { area: a, x: left, y: y - hh + 1, w, h: hh };
        }
        st[top++] = x;
      }
    }
    return best;
  }
  function spaceEval(ctx, wm, rc, detail) {
    const { cols, rows, N, n, PL, occ, dcnt, placeable, zl } = ctx;
    const clear = new Uint8Array(N);
    const kept = ctx.P.keptClear;   // squares under vehicle routes and kept areas: things may stand there, but it is not open space
    for (let c = 0; c < N; c++) clear[c] = placeable[c] && occ[c] === -1 && !dcnt[c] && !(kept && kept[c]) ? 1 : 0;
    let exposed = 0;
    for (let i = 0; i < n; i++) {
      if (!PL[i]) continue;
      exposed += ctx.exposedOf(i);
      const ro = ctx.rotOf(i);
      if (!ro.explicit) continue;
      for (const [dx, dy] of ro.access) {
        const ax = ctx.X[i] + dx, ay = ctx.Y[i] + dy;
        if (ax >= 0 && ay >= 0 && ax < cols && ay < rows) clear[ay * cols + ax] = 0;
      }
    }
    // Dead space: clear cells not covered by a walker position in the main walkable area
    const mainPos = new Uint8Array(N);
    let main = rc.main;
    if (main < 0) {
      const sz = {};
      for (let p = 0; p < N; p++) if (rc.comp[p] >= 0) sz[rc.comp[p]] = (sz[rc.comp[p]] || 0) + 1;
      let bs = 0;
      for (const c in sz) if (sz[c] > bs) { bs = sz[c]; main = +c; }
    }
    for (let p = 0; p < N; p++) if (rc.comp[p] === main && main >= 0) mainPos[p] = 1;
    const cv = coverage(ctx, mainPos, wm.k);
    let dead = 0, nClear = 0, floor = 0;
    for (let c = 0; c < N; c++) {
      if (placeable[c]) floor++;
      if (!clear[c]) continue;
      nClear++;
      if (!cv[c]) dead++;
    }
    const largest = largestRect(clear, cols, rows);
    const nz = ctx.P.zoneCount || 0;
    const zones = [];
    let zoneSum = 0;
    if (nz) {
      const m = new Uint8Array(N);
      for (let z = 0; z <= nz; z++) {
        for (let c = 0; c < N; c++) m[c] = clear[c] && zl[c] === z ? 1 : 0;
        const r = largestRect(m, cols, rows);
        zones.push(r);
        if (z > 0) zoneSum += r.area;
      }
    }
    const score = exposed + dead * 3 - largest.area - (nz ? zoneSum * 0.5 : 0);
    return { score, exposed, dead, largest, zones, clear: nClear, floor, used: floor - nClear, usedPct: floor ? (floor - nClear) / floor : 0 };
  }
  /* ---------- Placement rules (keep near / keep apart) ----------
     Distance = straight-line gap between object footprints' bounding boxes, in cells. */
  function gapBetween(ctx, a, b) {
    const ra = ctx.rotOf(a), rb = ctx.rotOf(b);
    const ax0 = ctx.X[a], ay0 = ctx.Y[a], ax1 = ax0 + ra.w, ay1 = ay0 + ra.h;
    const bx0 = ctx.X[b], by0 = ctx.Y[b], bx1 = bx0 + rb.w, by1 = by0 + rb.h;
    const dx = Math.max(0, ax0 - bx1, bx0 - ax1), dy = Math.max(0, ay0 - by1, by0 - ay1);
    return Math.sqrt(dx * dx + dy * dy);
  }
  // For a search only: do i and j stand in one row? Turned the same way, fronts in line and no more than `gap` between them, or back to back
  function inRow(ctx, i, j, gap) {
    const a = ctx.rotOf(i), b = ctx.rotOf(j), dx = ctx.X[j] - ctx.X[i], dy = ctx.Y[j] - ctx.Y[i];
    if (!a.front || !b.front || a.w !== b.w || a.h !== b.h) return false;
    const flat = a.front[0] === 0;   // it faces up or down the drawing, so its row runs across
    const along = flat ? dx : dy, off = flat ? dy : dx, long = flat ? a.w : a.h, deep = flat ? a.h : a.w;
    if (a.front.join() === b.front.join()) return off === 0 && Math.abs(along) >= long && Math.abs(along) - long <= gap;
    // backs touching: j is behind i, which faces the other way
    return gap === 0 && along === 0 && a.front[0] === -b.front[0] && a.front[1] === -b.front[1] && off === -deep * (flat ? a.front[1] : a.front[0]);
  }
  // how many separate rows a family stands in
  function rowCount(ctx, ids, gap) {
    const up = ids.map((_, k) => k), root = k => { while (up[k] !== k) k = up[k] = up[up[k]]; return k; };
    let n = ids.length;
    for (let p = 0; p < ids.length; p++) for (let q = p + 1; q < ids.length; q++) if (inRow(ctx, ids[p], ids[q], gap)) { const u = root(p), v = root(q); if (u !== v) { up[u] = v; n--; } }
    return n;
  }
  // Returns total violation (cells) and per-rule status
  function ruleCheck(ctx, byPlaced, detail) {
    const rules = ctx.P.rules || [];
    let viol = 0, broken = 0;
    const status = detail ? [] : null;
    for (const r of rules) {
      if (r.kind === 'row') {
        const ids = r.of.flatMap(t => byPlaced[t] || []);
        if (ids.length > 1) viol += r.w * (rowCount(ctx, ids, r.gap) - 1);
        if (detail) status.push({ na: true });
        continue;
      }
      if (r.kind === 'pull') {   // towards the nearest of several kinds, for a search only
        const to = r.to.flatMap(t => byPlaced[t] || []);
        if (to.length) for (const i of byPlaced[r.a] || []) viol += r.w * Math.max(0, Math.min(...to.map(j => gapBetween(ctx, i, j))) - r.d);
        if (detail) status.push({ na: true });
        continue;
      }
      const A = byPlaced[r.a] || [], B = byPlaced[r.b] || [];
      if (!A.length || !B.length || (r.a === r.b && A.length < 2)) { if (detail) status.push({ na: true }); continue; }
      let v = 0, worst = r.kind === 'near' ? 0 : Infinity;
      if (r.kind === 'near') {
        for (const i of A) {
          let m = Infinity;
          for (const j of B) if (j !== i) { const gp = gapBetween(ctx, i, j); if (gp < m) m = gp; }
          if (m === Infinity) continue;
          if (m > worst) worst = m;
          if (m > r.d) v += m - r.d;
        }
      } else {
        for (const i of A) for (const j of B) {
          if (i === j || (r.a === r.b && j < i)) continue;
          const gp = gapBetween(ctx, i, j);
          if (gp < worst) worst = gp;
          if (gp < r.d) v += r.d - gp;
        }
      }
      if (v > 1e-9) broken++;
      viol += v;
      if (detail) status.push({ ok: v <= 1e-9, worst });
    }
    return { viol, broken, status };
  }
  // Per-step DP fallback (only when a job has too many unit combinations)
  function jobDP(steps, byType, D, loop) {
    const k = steps.length;
    const starts = loop ? byType[steps[0]] : null;
    let best = Infinity, bestSeq = null;
    const nStarts = loop ? starts.length : 1;
    for (let si = 0; si < nStarts; si++) {
      let prevIds = loop ? [starts[si]] : byType[steps[0]];
      let prevC = new Array(prevIds.length).fill(0);
      const back = [];
      for (let s = 1; s < k; s++) {
        const curIds = byType[steps[s]];
        const cc = new Array(curIds.length), bp = new Array(curIds.length);
        for (let qi = 0; qi < curIds.length; qi++) {
          let m = Infinity, arg = 0;
          for (let p = 0; p < prevIds.length; p++) {
            const v = prevC[p] + D(prevIds[p], curIds[qi]);
            if (v < m) { m = v; arg = p; }
          }
          cc[qi] = m; bp[qi] = arg;
        }
        back.push({ ids: prevIds, bp });
        prevIds = curIds; prevC = cc;
      }
      for (let qi = 0; qi < prevIds.length; qi++) {
        const v = prevC[qi] + (loop ? D(prevIds[qi], starts[si]) : 0);
        if (v < best) {
          best = v;
          const seq = new Array(k);
          seq[k - 1] = prevIds[qi];
          let idx = qi;
          for (let s = k - 1; s >= 1; s--) { const b = back[s - 1]; idx = b.bp[idx]; seq[s - 1] = b.ids[idx]; }
          bestSeq = seq;
        }
      }
    }
    return { cost: best, seq: bestSeq };
  }
  // Cost of one run of a job. Repeated object types in a job use the SAME unit, choosing the best combination.
  function jobEval(steps, byType, D, loop) {
    const k = steps.length;
    for (let s = 0; s < k; s++) {
      const l = byType[steps[s]];
      if (!l || !l.length) return { cost: Infinity, seq: null, missing: steps[s] };
    }
    if (k === 0) return { cost: 0, seq: [] };
    if (k === 1) return { cost: 0, seq: [byType[steps[0]][0]] };
    const uniq = [...new Set(steps)];
    const lists = uniq.map(t => byType[t]);
    let combos = 1;
    for (const l of lists) combos *= l.length;
    if (combos > 2000) return jobDP(steps, byType, D, loop);
    const pos = new Map(uniq.map((t, i) => [t, i]));
    const su = steps.map(t => pos.get(t));
    const cur = new Array(uniq.length);
    let best = Infinity, bestChoice = null;
    for (let c = 0; c < combos; c++) {
      let rem = c;
      for (let u = 0; u < uniq.length; u++) { const L = lists[u]; cur[u] = L[rem % L.length]; rem = Math.floor(rem / L.length); }
      let s = 0;
      for (let i = 1; i < k; i++) { s += D(cur[su[i - 1]], cur[su[i]]); if (s >= best) break; }
      if (s < best && loop) s += D(cur[su[k - 1]], cur[su[0]]);
      if (s < best) { best = s; bestChoice = cur.slice(); }
    }
    return { cost: best, seq: steps.map((t, i) => bestChoice[su[i]]) };
  }
  function legsOf(seq, loop) {
    const legs = [];
    for (let i = 1; i < seq.length; i++) legs.push([seq[i - 1], seq[i]]);
    if (loop && seq.length > 1) legs.push([seq[seq.length - 1], seq[0]]);
    return legs;
  }
  // Evaluate the layout as given (for the score panel and spaghetti paths)
  /* Walking figures for a set of jobs on the current layout. Unit choice uses the weighted cost;
     reported lengths are real (cells). */
  function measureJobs(ctx, jobs, byType, used, wm, keep) {
    const TD = trueDist(ctx, used, wm, keep);
    const out = [];
    let wt = 0, rt = 0, ot = 0, dt = 0, blocked = 0, unreachLegs = 0;
    for (const job of jobs) {
      if (job.steps.length < 2) { out.push({ empty: true }); continue; }
      const r = jobEval(job.steps, byType, TD.D, job.loop);
      if (r.cost === Infinity) { out.push({ missing: r.missing }); continue; }
      const legs = legsOf(r.seq, job.loop);
      let unreach = 0;
      const bad = [];
      for (const [a, b] of legs) {
        if (a === b) continue;
        const q = TD.q(a, b);
        if (q < 0 || TD.W[q] >= UNREACH) { unreach++; bad.push([a, b]); }
      }
      if (unreach) { blocked++; unreachLegs += unreach; out.push({ seq: r.seq, legs, unreach, bad }); continue; }
      const f = job.freq, { w, real, off, dang, walks } = TRIP.apart ? legsApart(TD, r.cost, legs)
        : trip(ctx, wm, r.seq, job.loop, TD.covOf) || legsApart(TD, r.cost, legs);   // no way round from side to side, as at a hatch in a wall: things are handed through
      out.push({ cost: real, total: real * f, wcost: w, wtotal: w * f, off, offTotal: off * f, dang, dangTotal: dang * f, seq: r.seq, legs, unreach: 0, ...(keep && walks ? { walks: walks.map(l => walkPoints(ctx, wm, l)) } : {}) });
      wt += w * f; rt += real * f; ot += off * f; dt += dang * f;
    }
    return { jobs: out, wtotal: wt, total: rt, offTotal: ot, dangTotal: dt, blocked, unreachLegs, kept: TD.kept };
  }
  // in the lists of what can do each step, a work area is its own walking point
  function addAreas(ctx, byType) { ctx.areas.forEach((a, k) => { byType[a.t] = [ctx.n + k]; }); }
  /* For the searches only: how far objects have pushed people from the middle of the work areas, over the legs
     that go there. Added to what a layout costs, so that nothing is gained by standing things on a work area
     to move where people stand. The walking reported is always the measured one. */
  function areaShift(ctx, jobs) {
    if (!ctx.na) return 0;
    const { cols } = ctx, S = walkSettings(ctx.P), M = OFF_O[ctx.nWalk ? S.level : 0] / 20, shift = new Map();
    ctx.areas.forEach((a, k) => {
      const mid = ctx.areaSquares(k)[0], at = ctx.areaStand(k);
      if (at < 0) return;   // nowhere to stand: the leg is blocked, which counts for far more
      const dx = Math.abs(at % cols - mid % cols), dy = Math.abs(Math.floor(at / cols) - Math.floor(mid / cols));
      shift.set(a.t, (S.diag ? Math.max(dx, dy) + 0.4142 * Math.min(dx, dy) : dx + dy) * M);
    });
    let s = 0;
    for (const j of jobs) for (const [a, b] of legsOf(j.steps, j.loop)) if (a !== b) s += j.freq * ((shift.get(a) || 0) + (shift.get(b) || 0));
    return s;
  }
  // the figures of the shares of each job, put together as one
  function joinShares(jobs, jobOf) {
    const by = [];
    jobs.forEach((r, i) => (by[jobOf[i]] = by[jobOf[i]] || []).push(r));
    return by.map(parts => {
      if (parts.length === 1) return parts[0];
      const odd = parts.find(r => r.empty || r.missing !== undefined);
      if (odd) return odd;
      const seen = new Set(), legs = parts.flatMap(r => r.legs).filter(l => !seen.has(l.join()) && seen.add(l.join())), seqs = parts.map(r => r.seq);
      const unreach = parts.reduce((s, r) => s + r.unreach, 0);
      if (unreach) return { seq: seqs[0], legs, unreach, bad: parts.flatMap(r => r.bad || []), parts: seqs };
      const sum = k => parts.reduce((s, r) => s + r[k], 0), out = { seq: seqs[0], legs, unreach: 0, parts: seqs };
      if (parts.every(r => r.walks)) {
        out.partWalks = parts.map(r => r.walks);
        const had = new Set();   // for drawing: each way walked once
        out.walks = parts.flatMap(r => r.walks).filter(w => { const key = w.join(); return !had.has(key) && had.add(key); });
      }
      for (const k of ['cost', 'wcost', 'off', 'dang']) out[k] = sum(k) / parts.length;
      for (const k of ['total', 'wtotal', 'offTotal', 'dangTotal']) out[k] = sum(k);
      return out;
    });
  }
  // Evaluate the layout as given (for the score panel and spaghetti paths)
  function evaluate(P) {
    const ctx = makeCtx(P), n = ctx.n;
    const invalid = validate(ctx);
    const byPlaced = P.types.map(() => []);
    for (let i = 0; i < n; i++) if (ctx.PL[i]) byPlaced[ctx.inst[i].t].push(i);
    for (const [t,ids] of Object.entries(P.aliases || {})) byPlaced[+t]=ids.filter(i=>ctx.PL[i]);
    addAreas(ctx, byPlaced);
    const used = new Uint8Array(n + ctx.na);
    for (const j of P.jobs) for (const t of j.steps) for (const i of byPlaced[t]) used[i] = 1;
    const wm = walkModel(ctx);
    const mj = measureJobs(ctx, P.jobs, byPlaced, used, wm, true);
    const zoneOutList = [];
    for (let i = 0; i < n; i++) if (ctx.PL[i] && ctx.zoneOut(i) > 0) zoneOutList.push(i);
    const rules = ruleCheck(ctx, byPlaced, true);
    const rc = reachCheck(ctx, wm);
    const space = spaceEval(ctx, wm, rc, true);
    // work areas nobody can get to, as objects are listed in unreachable
    const lostAreas = [];
    ctx.areas.forEach((a, k) => {
      const at = ctx.standCells(n + k, []);
      if (!coversOf(ctx, wm.valid, wm.k, at).some(p => rc.comp[p] === rc.main)) lostAreas.push({ point: n + k, name: P.types[a.t].name, full: !at.length, squares: ctx.areaSquares(k) });
    });
    return { lostAreas, ctx, wm, invalid, jobs: P.jobOf ? joinShares(mj.jobs, P.jobOf) : mj.jobs, total: mj.total, wtotal: mj.wtotal, offTotal: mj.offTotal, dangTotal: mj.dangTotal, blocked: mj.blocked,
      zoneOut: zoneOutList, rules: rules.status, rulesBroken: rules.broken, narrow: narrowCells(ctx, wm), walkNarrow: walkNarrowCells(ctx, wm),
      hasWalk: wm.hasWalk, level: wm.level, unreachable: rc.unreachable, space, pathCache: { wm, kept: mj.kept } };
  }
  // Walking paths from object a to each target, as walker-centre points in cell units [[x, y, flag], ...]
  // flag: 0 on walkway (or no walkways in the project), 1 off walkway, 2 touching a danger zone
  function pathsFrom(ctx, a, targets, cache) {
    const { N, cols } = ctx;
    if (!cache.wm) cache.wm = walkModel(ctx);
    const wm = cache.wm, k = wm.k;
    const out = {};
    let dist, par;
    const kp = cache.kept, ka = kp ? kp.ix[a] : -1;
    if (ka >= 0 && kp.dists[ka]) { dist = kp.dists[ka]; par = kp.pars[ka]; }
    else {
      const src = coversOf(ctx, wm.valid, k, ctx.standCells(a, []));
      if (!src.length) return out;
      dist = new Int32Array(N); par = new Int32Array(N);
      dial(ctx, wm, src, dist, par, null);
    }
    for (const b of targets) {
      const dst = coversOf(ctx, wm.valid, k, ctx.standCells(b, []));
      let best = -1, bd = INF;
      for (const p of dst) if (dist[p] < bd) { bd = dist[p]; best = p; }
      if (best < 0) { out[b] = null; continue; }
      const pts = [];
      for (let p = best; p !== -1; p = par[p]) {
        const x = p % cols;
        pts.push([x + k / 2, (p - x) / cols + k / 2, wm.inD[p] ? 2 : wm.hasWalk && !wm.onW[p] ? 1 : 0]);
      }
      out[b] = pts.reverse();
    }
    return out;
  }
  /* ---------- Optimiser: simulated annealing on a fast estimate, then polish on the true model ----------
     Goals: 'walk' (weighted walking + penalties + tidiness of objects not in jobs),
            'balanced' (walking + lambda x SpaceScore), 'space' (SpaceScore + penalties). */
  function optimise(P, onProgress) {
    const ctx = makeCtx(P);
    const { n, cols, rows, N, X, Y, R, PL, PIN } = ctx;
    const types = P.types, prm = P.params, goal = P.goal === 'space' || P.goal === 'balanced' ? P.goal : 'walk';
    const nrots = i => types[ctx.inst[i].t].turns || types[ctx.inst[i].t].rots.length;   // `turns`: those after it are for things at an angle, which stay put
    const rot = (i, r) => types[ctx.inst[i].t].rots[r];
    const OPT = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (ctx.inst[i].optional) { OPT[i] = 1; PL[i] = 0; }
    ctx.rebuildOcc();
    validate(ctx);
    const fixed = new Uint8Array(n);
    for (let i = 0; i < n; i++) fixed[i] = (PIN[i] && PL[i] && !OPT[i]) ? 1 : 0;
    let allCur = true;
    for (let i = 0; i < n; i++) if (!OPT[i] && !PL[i]) allCur = false;
    const cur = { X: X.slice(), Y: Y.slice(), R: R.slice(), PL: PL.slice() };
    const reqMovable = [];
    for (let i = 0; i < n; i++) if (!fixed[i] && !OPT[i]) reqMovable.push(i);
    let movable = reqMovable.slice();
    // A current layout that only breaks the walkway rule can still be the starting point, with those objects moved
    const mend = !!P.keepWalksClear && reqMovable.every(i => ctx.inst[i].placed);
    const hasReq = types.map(() => false);
    for (let i = 0; i < n; i++) if (!OPT[i]) hasReq[ctx.inst[i].t] = true;
    for (const [t,ids] of Object.entries(P.aliases || {})) hasReq[+t]=ids.some(i=>!OPT[i]);
    for (const a of ctx.areas) hasReq[a.t] = true;
    const points = n + ctx.na;   // the objects, then the work areas
    const jobs = goal === 'space' ? [] : P.jobs
      .map(j => ({ freq: j.freq, loop: j.loop, steps: j.steps.filter(t => hasReq[t]) }))
      .filter(j => j.steps.length >= 2 && j.freq > 0);
    const inJob = types.map(() => false);
    for (const j of jobs) for (const t of j.steps) inJob[t] = true;
    // Index of placed instances per type, and which are used by jobs (rebuilt when optional units are added)
    const byType = types.map(() => []);
    const used = new Uint8Array(points);
    let usedCount = 0, placedList = [], tidyList = [];
    function reindex() {
      for (const l of byType) l.length = 0;
      used.fill(0); usedCount = 0; placedList = []; tidyList = [];
      for (let i = 0; i < n; i++) {
        if (!PL[i]) continue;
        const t = ctx.inst[i].t;
        byType[t].push(i); placedList.push(i);
        if (inJob[t] || Object.entries(P.aliases || {}).some(([a,ids])=>inJob[+a]&&ids.includes(i))) { used[i] = 1; usedCount++; } else tidyList.push(i);
      }
      for (const [t,ids] of Object.entries(P.aliases || {})) byType[+t]=ids.filter(i=>PL[i]);
      addAreas(ctx, byType);
      ctx.areas.forEach((a, k) => { if (inJob[a.t]) { used[n + k] = 1; usedCount++; } });
    }
    const placeCells = [];
    for (let k = 0; k < N; k++) if (ctx.placeable[k]) placeCells.push(k);
    if (!placeCells.length) throw new Error('There is no floor area to place objects on.');
    const rnd = m => (Math.random() * m) | 0;
    const pick = arr => arr[rnd(arr.length)];
    const isCon = new Uint8Array(n);
    for (let i = 0; i < n; i++) isCon[i] = ctx.constrained(ctx.inst[i].t) ? 1 : 0;
    const softList = [];
    for (let i = 0; i < n; i++) { const ty = types[ctx.inst[i].t]; if (ty.zone && !ty.zoneMust) softList.push(i); }
    const WS = walkSettings(P), diag = WS.diag, lev = ctx.nWalk ? WS.level : 0, M = OFF_O[lev] / 20;
    // Soft penalties scale with the walkway multiplier so they aren't swamped at high levels
    const zoneW = (+prm.zoneW || 0) * M, ruleW = (+prm.ruleW || 0) * M;
    const tidyW = goal === 'walk' ? (+prm.tidyW || 0) : 0, lambda = goal === 'balanced' ? (+prm.lambda || 0) : goal === 'space' ? 1 : 0;
    const hasRules = (P.rules || []).length > 0;
    function pen() {
      let p = 0;
      for (const i of softList) p += ctx.zoneOut(i);
      p *= zoneW;
      if (hasRules) p += ruleW * ruleCheck(ctx, byType, false).viol;
      if (ctx.na) p += areaShift(ctx, jobs);
      return p;
    }
    // ---- fast walking estimate ----
    // Walkways: distance from every cell to the nearest usable walkway (empty floor, objects ignored)
    let dW = null, nw = null;
    if (lev > 0 && jobs.length) {
      const k = WS.k, valid0 = agentValid(ctx, k, true), onW = ctx.onWalkPos(k), pos = new Uint8Array(N);
      for (let p = 0; p < N; p++) pos[p] = valid0[p] && onW[p] ? 1 : 0;
      const srcMask = coverage(ctx, pos, k), srcs = [];
      for (let c = 0; c < N; c++) if (srcMask[c] && ctx.walkable[c]) srcs.push(c);
      if (srcs.length) {
        const wm0 = { valid: ctx.walkable, diag, wO: new Int32Array(N).fill(20), wD: new Int32Array(N).fill(28), onW, inD: new Uint8Array(N), hasWalk: false };
        const dist = new Int32Array(N), org = new Int32Array(N).fill(-1);
        dial(ctx, wm0, srcs, dist, null, { org });
        dW = new Float64Array(N); nw = org;
        for (let c = 0; c < N; c++) dW[c] = dist[c] >= INF ? -1 : dist[c] / 20;
      }
    }
    const octD = (ax, ay, bx, by) => {
      let dx = ax - bx, dy = ay - by;
      if (dx < 0) dx = -dx;
      if (dy < 0) dy = -dy;
      return diag ? (dx > dy ? dx + 0.4142 * dy : dy + 0.4142 * dx) : dx + dy;
    };
    function est(ka, kb) {
      const ax = ka % cols, ay = (ka - ax) / cols, bx = kb % cols, by = (kb - bx) / cols;
      let e = octD(ax, ay, bx, by);
      if (!dW) return e;
      e *= M;
      const wa = dW[ka], wb = dW[kb];
      if (wa >= 0 && wb >= 0) {
        const na = nw[ka], nb = nw[kb], nax = na % cols, nbx = nb % cols;
        const e2 = (wa + wb) * M + octD(nax, (na - nax) / cols, nbx, (nb - nbx) / cols);
        if (e2 < e) e = e2;
      }
      return e;
    }
    const faX = [], faY = [], faK = [], faTmp = [];
    for (let i = 0; i < points; i++) { faX.push([]); faY.push([]); faK.push([]); }
    const memo = new Float64Array(points * points);
    // Danger boxes of placed objects (absolute, in cells)
    const dBox = [];
    function refreshAccess() {
      for (let i = 0; i < points; i++) {
        if (!used[i]) continue;
        ctx.standCells(i, faTmp);
        const ax = faX[i], ay = faY[i], ak = faK[i];
        ax.length = 0; ay.length = 0; ak.length = 0;
        for (const k of faTmp) { const x = k % cols; ax.push(x); ay.push((k - x) / cols); ak.push(k); }
      }
      dBox.length = 0;
      for (const i of placedList) {
        const b = ctx.rotOf(i).dbox;
        if (b) dBox.push(i, X[i] + b[0], Y[i] + b[1], X[i] + b[2], Y[i] + b[3]);
      }
    }
    // Does segment (x0,y0)-(x1,y1) cross box [bx0,bx1] x [by0,by1]? (Liang-Barsky)
    function segHits(x0, y0, x1, y1, bx0, by0, bx1, by1) {
      let t0 = 0, t1 = 1;
      const dx = x1 - x0, dy = y1 - y0;
      const p = [-dx, dx, -dy, dy], q = [x0 - bx0, bx1 - x0, y0 - by0, by1 - y0];
      for (let s = 0; s < 4; s++) {
        if (p[s] === 0) { if (q[s] < 0) return false; }
        else {
          const r = q[s] / p[s];
          if (p[s] < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
          else { if (r < t0) return false; if (r < t1) t1 = r; }
        }
      }
      return true;
    }
    function Dm(a, b) {
      if (a === b) return 0;
      const key = a * points + b;
      let v = memo[key];
      if (v >= 0) return v;
      v = UNREACH;
      const AK = faK[a], BK = faK[b];
      let ba = -1, bb = -1;
      for (let p = 0; p < AK.length; p++) {
        for (let q = 0; q < BK.length; q++) {
          const d = est(AK[p], BK[q]);
          if (d < v) { v = d; ba = p; bb = q; }
        }
      }
      if (ba >= 0 && dBox.length) {
        const x0 = faX[a][ba] + 0.5, y0 = faY[a][ba] + 0.5, x1 = faX[b][bb] + 0.5, y1 = faY[b][bb] + 0.5;
        for (let s = 0; s < dBox.length; s += 5) {
          const j = dBox[s];
          if (j === a || j === b) continue;
          if (segHits(x0, y0, x1, y1, dBox[s + 1], dBox[s + 2], dBox[s + 3], dBox[s + 4]))
            v += roundBox(x0, y0, x1, y1, dBox[s + 1], dBox[s + 2], dBox[s + 3], dBox[s + 4]) * M;
        }
      }
      memo[key] = v; memo[b * points + a] = v;
      return v;
    }
    // The extra walk to get past an exclusion zone: round its nearest corner, or through it at DANGER_X if that is less
    function roundBox(x0, y0, x1, y1, l, t, r, b) {
      const len = (ax, ay, bx, by) => { const p = Math.abs(ax - bx), q = Math.abs(ay - by); return p > q ? p + 0.4142 * q : q + 0.4142 * p; };
      const past = (cx, cy) => len(x0, y0, cx, cy) + len(cx, cy, x1, y1);
      return Math.min(Math.min(r - l, b - t) * (DANGER_X - 1), Math.min(past(l, t), past(r, t), past(l, b), past(r, b)) - len(x0, y0, x1, y1));
    }
    // The largest clear rectangle as it stands, found the same way as in spaceEval
    const clearMask = new Uint8Array(N);
    function largestNow() {
      const { occ, dcnt, placeable } = ctx;
      for (let c = 0; c < N; c++) clearMask[c] = placeable[c] && occ[c] === -1 && !dcnt[c] ? 1 : 0;
      for (let i = 0; i < n; i++) {
        if (!PL[i]) continue;
        const ro = ctx.rotOf(i);
        if (!ro.explicit) continue;
        for (const [dx, dy] of ro.access) {
          const ax = X[i] + dx, ay = Y[i] + dy;
          if (ax >= 0 && ay >= 0 && ax < cols && ay < rows) clearMask[ay * cols + ax] = 0;
        }
      }
      return largestRect(clearMask, cols, rows).area;
    }
    const exposedSum = list => { let e = 0; for (const i of list) e += ctx.exposedOf(i); return e; };
    function disruption() { if (!prm.moveWeight) return 0;let m=0;for(let i=0;i<n;i++){const o=P.instances[i];if(o.placed&&PL[i]&&(X[i]!==o.x||Y[i]!==o.y||R[i]!==o.r))m++;}return m*prm.moveWeight; }
    function costM() {
      let s = pen() + disruption();
      if (jobs.length) {
        refreshAccess();
        memo.fill(-1);
        for (const j of jobs) s += j.freq * jobEval(j.steps, byType, Dm, j.loop).cost;
      }
      if (tidyW && tidyList.length) s += tidyW * exposedSum(tidyList);
      if (lambda) s += lambda * (exposedSum(placedList) - largestNow());
      return s;
    }
    // True model: exact walking (weighted), reachability, space
    function costT(full) {
      const wm = walkModel(ctx);
      let s = 0, u = 0, mj = null;
      const list = full || jobs;
      if (list.length) {
        let us = used;
        if (full && !jobs.length) { us = new Uint8Array(points); for (const j of full) for (const t of j.steps) for (const i of byType[t]) us[i] = 1; }
        mj = measureJobs(ctx, list, byType, us, wm);
        if (jobs.length) { s = mj.wtotal; u += mj.unreachLegs; }
      }
      const rc = reachCheck(ctx, wm);
      u += rc.unreachable.length;
      const p = pen() + disruption();
      let obj = s + p, sp = null;
      if (tidyW && tidyList.length) obj += tidyW * exposedSum(tidyList);
      if (lambda || full) sp = spaceEval(ctx, wm, rc);
      if (lambda) obj += lambda * sp.score;
      let outside = 0;
      for (const i of softList) if (ctx.zoneOut(i) > 0) outside++;
      const broken = hasRules ? ruleCheck(ctx, byType, false).broken : 0;
      return { cost: obj, walk: s, pen: p, outside, broken, unreach: u, unreachObjs: rc.unreachable.length, mj, sp };
    }
    // ---- moves ----
    let lastUndo = null;
    function undoLast() {
      if (!lastUndo) return;
      for (const e of lastUndo) ctx.stamp(e[0], -1);
      for (const e of lastUndo) { X[e[0]] = e[1]; Y[e[0]] = e[2]; R[e[0]] = e[3]; }
      for (const e of lastUndo) ctx.stamp(e[0], e[0]);
      lastUndo = null;
    }
    function relocate(i, x, y, r) {
      const ox = X[i], oy = Y[i], or = R[i];
      ctx.stamp(i, -1);
      if (ctx.fits(i, x, y, r)) {
        X[i] = x; Y[i] = y; R[i] = r;
        ctx.stamp(i, i);
        if (ctx.allAccessOK()) { lastUndo = [[i, ox, oy, or]]; return true; }
        ctx.stamp(i, -1);
        X[i] = ox; Y[i] = oy; R[i] = or;
      }
      ctx.stamp(i, i);
      return false;
    }
    function swap(i, j) {
      const oxi = X[i], oyi = Y[i], ori = R[i], oxj = X[j], oyj = Y[j], orj = R[j];
      const ri = rot(i, ori), rj = rot(j, orj);
      const nxi = Math.round(oxj + rj.w / 2 - ri.w / 2), nyi = Math.round(oyj + rj.h / 2 - ri.h / 2);
      const nxj = Math.round(oxi + ri.w / 2 - rj.w / 2), nyj = Math.round(oyi + ri.h / 2 - rj.h / 2);
      ctx.stamp(i, -1); ctx.stamp(j, -1);
      let ok = false;
      if (ctx.fits(i, nxi, nyi, ori)) {
        X[i] = nxi; Y[i] = nyi; ctx.stamp(i, i);
        if (ctx.fits(j, nxj, nyj, orj)) {
          X[j] = nxj; Y[j] = nyj; ctx.stamp(j, j);
          if (ctx.allAccessOK()) ok = true; else ctx.stamp(j, -1);
        }
        if (!ok) ctx.stamp(i, -1);
      }
      if (ok) { lastUndo = [[i, oxi, oyi, ori], [j, oxj, oyj, orj]]; return true; }
      X[i] = oxi; Y[i] = oyi; X[j] = oxj; Y[j] = oyj;
      ctx.stamp(i, i); ctx.stamp(j, j);
      return false;
    }
    // where i would stand in a row with j: beside it either way, or behind it back to back. [x, y, r] for each
    const families = (P.rules || []).filter(r => r.kind === 'row');
    const familyOf = i => families.find(f => f.of.includes(ctx.inst[i].t));
    function besides(f, i, j) {
      const b = ctx.rotOf(j), out = [];
      if (!b.front) return out;
      const flat = b.front[0] === 0, turns = P.types[ctx.inst[i].t].rots;
      const turned = (fx, fy) => turns.findIndex(a => a.front && a.front[0] === fx && a.front[1] === fy && a.w === b.w && a.h === b.h);
      const r = turned(b.front[0], b.front[1]), step = (flat ? b.w : b.h) + f.space;
      if (r >= 0) for (const by of [step, -step]) out.push([X[j] + (flat ? by : 0), Y[j] + (flat ? 0 : by), r]);
      const q = f.gap === 0 ? turned(-b.front[0], -b.front[1]) : -1;
      if (q >= 0) out.push([X[j] - b.front[0] * b.w, Y[j] - b.front[1] * b.h, q]);
      return out;
    }
    const matesOf = (f, i) => { const all = []; for (let j = 0; j < n; j++) if (j !== i && PL[j] && f.of.includes(ctx.inst[j].t)) all.push(j); return all; };
    function joinRow() {
      const f = pick(families), mine = movable.filter(i => f.of.includes(ctx.inst[i].t));
      if (!mine.length) return false;
      const i = pick(mine), all = matesOf(f, i);
      if (!all.length) return false;
      const at = besides(f, i, pick(all));
      if (!at.length) return false;
      const [x, y, r] = pick(at);
      return relocate(i, x, y, r);
    }
    // a whole row moves together: a few squares, or to anywhere on the floor
    function shiftRow() {
      const f = pick(families), mine = movable.filter(i => f.of.includes(ctx.inst[i].t));
      if (mine.length < 2) return false;
      const row = [pick(mine)];
      for (let q = 0; q < row.length; q++) for (const j of mine) if (!row.includes(j) && inRow(ctx, row[q], j, f.gap)) row.push(j);
      if (row.length < 2) return false;
      const far = Math.random() < 0.35, dx = far ? rnd(cols) - X[row[0]] : rnd(7) - 3, dy = far ? rnd(rows) - Y[row[0]] : rnd(7) - 3;
      if (!dx && !dy) return false;
      const was = row.map(i => [i, X[i], Y[i], R[i]]), put = [];
      for (const i of row) ctx.stamp(i, -1);
      let ok = true;
      for (const i of row) {
        if (!ctx.fits(i, X[i] + dx, Y[i] + dy, R[i])) { ok = false; break; }
        X[i] += dx; Y[i] += dy; ctx.stamp(i, i); put.push(i);
      }
      if (ok && ctx.allAccessOK()) { lastUndo = was; return true; }
      for (const i of put) ctx.stamp(i, -1);
      for (const e of was) { X[e[0]] = e[1]; Y[e[0]] = e[2]; }
      for (const e of was) ctx.stamp(e[0], e[0]);
      return false;
    }
    function randomMove() {
      if (!movable.length) return false;
      if (families.length) { const q = Math.random(); if (q < 0.2 ? joinRow() : q < 0.35 && shiftRow()) return true; }
      const m = Math.random();
      if (m < 0.18 && movable.length > 1) {
        for (let t = 0; t < 6; t++) {
          const i = pick(movable), j = pick(movable);
          if (i !== j && ctx.inst[i].t !== ctx.inst[j].t) return swap(i, j);
        }
      }
      const i = pick(movable), nr = nrots(i), ro = rot(i, R[i]);
      // Wall-backed / must-zone objects: jump between valid spots about half the time
      if (isCon[i] && Math.random() < 0.45) {
        const A = ctx.anchors(ctx.inst[i].t);
        if (A.length) { const a = rnd(A.length / 3) * 3; return relocate(i, A[a], A[a + 1], A[a + 2]); }
      }
      if (m < 0.6 || (m < 0.75 && nr < 2)) {
        let dx = rnd(7) - 3, dy = rnd(7) - 3;
        if (!dx && !dy) dx = Math.random() < 0.5 ? -1 : 1;
        return relocate(i, X[i] + dx, Y[i] + dy, R[i]);
      }
      if (m < 0.75) {
        const r = (R[i] + 1 + rnd(nr - 1)) % nr, nro = rot(i, r);
        return relocate(i, X[i] + Math.floor((ro.w - nro.w) / 2), Y[i] + Math.floor((ro.h - nro.h) / 2), r);
      }
      const r = rnd(nr), nro = rot(i, r), k = pick(placeCells), b = pick(nro.cells);
      return relocate(i, (k % cols) - b[0], Math.floor(k / cols) - b[1], r);
    }
    // ---- initial placement ----
    function tryPut(i, x, y, r) {
      if (!ctx.fits(i, x, y, r)) return false;
      X[i] = x; Y[i] = y; R[i] = r; PL[i] = 1;
      ctx.stamp(i, i);
      if (ctx.allAccessOK()) return true;
      ctx.stamp(i, -1); PL[i] = 0;
      return false;
    }
    function placeOne(i) {
      // beside one of its kind that is already out, if it can be
      const f = families.length && familyOf(i);
      if (f && Math.random() < 0.85) for (const j of matesOf(f, i)) for (const [x, y, r] of besides(f, i, j)) if (tryPut(i, x, y, r)) return true;
      const nr = nrots(i);
      if (isCon[i]) {
        const A = ctx.anchors(ctx.inst[i].t);
        if (!A.length) return false;
        for (let a = 0; a < 600; a++) { const q = rnd(A.length / 3) * 3; if (tryPut(i, A[q], A[q + 1], A[q + 2])) return true; }
        for (let q = 0; q < A.length; q += 3) if (tryPut(i, A[q], A[q + 1], A[q + 2])) return true;
        return false;
      }
      for (let a = 0; a < 600; a++) {
        const r = rnd(nr), ro = rot(i, r), k = pick(placeCells), b = pick(ro.cells);
        if (tryPut(i, (k % cols) - b[0], Math.floor(k / cols) - b[1], r)) return true;
      }
      for (let r = 0; r < nr; r++)
        for (let y = 0; y < rows; y++)
          for (let x = 0; x < cols; x++) if (tryPut(i, x, y, r)) return true;
      return false;
    }
    function initRandom() {
      ctx.clearOcc();
      for (let i = 0; i < n; i++) {
        if (fixed[i]) { X[i] = cur.X[i]; Y[i] = cur.Y[i]; R[i] = cur.R[i]; PL[i] = 1; ctx.stamp(i, i); }
        else PL[i] = 0;
      }
      const order = reqMovable.slice();
      for (let a = order.length - 1; a > 0; a--) { const b = rnd(a + 1); [order[a], order[b]] = [order[b], order[a]]; }
      // Most constrained first (fewest legal spots), then largest first
      const spots = i => isCon[i] ? ctx.anchors(ctx.inst[i].t).length : Infinity;
      const size = i => rot(i, 0).cells.length + (rot(i, 0).room || []).length;
      order.sort((a, b) => (spots(a) - spots(b)) || (size(b) - size(a)));
      for (const i of order) if (!placeOne(i)) return i;
      return -1;
    }
    const snap = () => ({ X: X.slice(), Y: Y.slice(), R: R.slice(), PL: PL.slice() });
    function restore(s) { X.set(s.X); Y.set(s.Y); R.set(s.R); PL.set(s.PL); ctx.rebuildOcc(); }
    // ---- "as many as fit": greedily add optional units where they add the fewest exposed edges ----
    function greedyFill(deadline) {
      const done = new Set();
      let added = 0;
      for (let i = 0; i < n; i++) {
        if (!OPT[i] || PL[i]) continue;
        const t = ctx.inst[i].t;
        if (done.has(t)) continue;
        if (Date.now() > deadline) break;
        const A = ctx.anchors(t), cand = [];
        PL[i] = 1;
        for (let q = 0; q < A.length; q += 3) {
          const x = A[q], y = A[q + 1], r = A[q + 2];
          if (!ctx.fits(i, x, y, r)) continue;
          X[i] = x; Y[i] = y; R[i] = r;
          ctx.stamp(i, i);
          if (ctx.allAccessOK()) cand.push([ctx.exposedOf(i) - ctx.contactsOf(i) + Math.random() * 0.01, x, y, r]);
          ctx.stamp(i, -1);
        }
        PL[i] = 0;
        cand.sort((a, b) => a[0] - b[0]);
        let ok = false;
        for (let c = 0; c < cand.length && c < 80; c++) {
          const [, x, y, r] = cand[c];
          X[i] = x; Y[i] = y; R[i] = r; PL[i] = 1;
          ctx.stamp(i, i);
          const rc = reachCheck(ctx, walkModel(ctx));
          if (!rc.unreachable.length) { ok = true; break; }
          ctx.stamp(i, -1); PL[i] = 0;
          if (Date.now() > deadline) break;
        }
        if (ok) added++; else done.add(t);
      }
      return added;
    }
    // ---- main loop ----
    const results = [], fails = [];
    const restarts = Math.max(1, prm.restarts | 0), iters = Math.max(100, prm.iters | 0);
    const hasOpt = OPT.some(v => v);
    const fullJobs = P.jobs.map(j => ({ freq: j.freq, loop: j.loop, steps: j.steps.filter(t => hasReq[t]) })).filter(j => j.steps.length >= 2 && j.freq > 0);
    const polishFor = () => Math.max(20, Math.min(prm.polish | 0, Math.floor(4e8 / (Math.max(1, usedCount) * N))));
    for (let rs = 0; rs < restarts; rs++) {
      const base = rs / restarts, span = 1 / restarts;
      movable = reqMovable.slice();
      let started = false;
      if (rs === 0 && prm.fromCurrent && (allCur || mend)) { restore(cur); started = reqMovable.every(i => PL[i] || placeOne(i)); }
      if (!started) {
        let f = -1;
        for (let tries = 0; tries < 8; tries++) { f = initRandom(); if (f < 0) break; }
        if (f >= 0) { fails.push(types[ctx.inst[f].t].name); continue; }
      }
      reindex();
      let c = costM(), best = c, bestS = snap();
      // The fast search uses an estimate, so every so often confirm the best layout with the true model
      // (walkway width, boxed-in objects, reachability, space). Unworkable "bests" are discarded.
      let pending = false, feasS = null, feasT = Infinity;
      const t0 = costT();
      if (t0.unreach === 0) { feasS = bestS; feasT = t0.cost; }
      const verify = () => {
        const cs = snap();
        restore(bestS);
        const t = costT();
        restore(cs);
        const ok = t.unreach === 0;
        if (ok) { if (t.cost < feasT) { feasS = bestS; feasT = t.cost; } }
        else { best = c; bestS = cs; }
        pending = !ok;
      };
      let sum = 0, cnt = 0;
      for (let s = 0; s < 80; s++) {
        if (randomMove()) { const d = costM() - c; if (d > 0) { sum += d; cnt++; } undoLast(); }
      }
      const T0 = cnt ? sum / cnt : 1, T1 = T0 * 0.002;
      for (let it = 0; it < iters; it++) {
        if (movable.length && randomMove()) {
          const T = T0 * Math.pow(T1 / T0, it / iters);
          const c2 = costM(), d = c2 - c;
          if (d <= 0 || Math.random() < Math.exp(-d / T)) {
            c = c2;
            if (c < best - 1e-9) { best = c; bestS = snap(); pending = true; }
          } else undoLast();
        }
        if (pending && it % 400 === 399) verify();
        if (it % 2500 === 0 && onProgress) onProgress({ frac: base + span * 0.8 * it / iters, restart: rs + 1, restarts });
      }
      if (pending) verify();
      restore(feasS || bestS);
      const runPolish = (budget, f0, f1) => {
        let tc = costT();
        for (let p = 0; p < budget; p++) {
          if (!randomMove()) continue;
          const t2 = costT();
          if (t2.unreach < tc.unreach || (t2.unreach === tc.unreach && t2.cost < tc.cost - 1e-9)) tc = t2;
          else undoLast();
          if (p % 25 === 0 && onProgress) onProgress({ frac: base + span * (f0 + (f1 - f0) * p / budget), restart: rs + 1, restarts });
        }
        return tc;
      };
      const pol = polishFor();
      runPolish(pol, 0.8, hasOpt ? 0.9 : 1);
      if (hasOpt) {
        const added = greedyFill(Date.now() + 2000);
        if (added) {
          reindex();
          movable = [];
          for (let i = 0; i < n; i++) if (PL[i] && !fixed[i]) movable.push(i);
          runPolish(Math.max(10, Math.round(pol * 0.2)), 0.9, 1);
        }
      }
      const fin = costT(fullJobs);
      const fill = {};
      for (let i = 0; i < n; i++) if (PL[i]) fill[ctx.inst[i].t] = (fill[ctx.inst[i].t] || 0) + 1;
      const sp = fin.sp, mj = fin.mj;
      let nOpt = 0;
      for (let i = 0; i < n; i++) if (OPT[i] && PL[i]) nOpt++;
      results.push({ X: Array.from(X), Y: Array.from(Y), R: Array.from(R), PL: Array.from(PL), obj: fin.cost, nOpt,
        cost: mj ? mj.total : 0, wcost: mj ? mj.wtotal : 0, off: mj ? mj.offTotal : 0, dang: mj ? mj.dangTotal : 0, blocked: mj ? mj.blocked : 0,
        pen: fin.pen, outside: fin.outside, broken: fin.broken, unreach: fin.unreach, unreachObjs: fin.unreachObjs, fill,
        space: { largest: sp.largest, dead: sp.dead, usedPct: sp.usedPct, exposed: sp.exposed, score: sp.score } });
      if (onProgress) onProgress({ frac: base + span, restart: rs + 1, restarts });
    }
    results.sort((a, b) => a.unreach - b.unreach || a.obj - b.obj);
    const uniq = [];
    for (const r of results) {
      if (!uniq.some(u => u.X.join() === r.X.join() && u.Y.join() === r.Y.join() && u.R.join() === r.R.join() && u.PL.join() === r.PL.join())) uniq.push(r);
    }
    return { results: uniq.slice(0, 3), fails, goal };
  }
  return { UNREACH, buildRots, clipReach, makeCtx, validate, evaluate, pathsFrom, optimise, legsOf, walkModel, trueDist, TRIP, dial, agentValid, reachCheck, spaceEval, largestRect, measureJobs, jobEval, ruleCheck, rowCount, addAreas, areaShift };
}
