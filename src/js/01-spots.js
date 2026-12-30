/* ===================== WHERE THINGS GO, AND WHAT IS IN THE WAY =====================
   Like CORE, self-contained: its source is also used in the Web Worker. Everything here gives the same answer
   every time (no Math.random). It only asks CORE whether a spot is allowed; it has no rules of its own about that. */
function SPOTS(core) {
  const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  // How far each square is from a wall (1 = next to one), and which squares are in front of or beside a doorway
  function terrain(ctx) {
    const { cols, rows, N, isWall, P } = ctx;
    const dist = new Int32Array(N).fill(-1), q = [];
    for (let i = 0; i < N; i++) {
      if (isWall[i]) continue;
      const x = i % cols, y = (i - x) / cols;
      if (SIDES.some(([dx, dy]) => { const a = x + dx, b = y + dy; return a < 0 || b < 0 || a >= cols || b >= rows || isWall[b * cols + a]; })) { dist[i] = 1; q.push(i); }
    }
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % cols, y = (i - x) / cols;
      for (const [dx, dy] of SIDES) {
        const a = x + dx, b = y + dy, k = b * cols + a;
        if (a >= 0 && b >= 0 && a < cols && b < rows && !isWall[k] && dist[k] < 0) { dist[k] = dist[i] + 1; q.push(k); }
      }
    }
    // doorways: door objects, and gaps painted in a wall
    const reach = Math.max(1, P.doorReach | 0), door = new Uint8Array(N);
    const mark = (x, y) => { for (let b = Math.max(0, y - reach); b <= Math.min(rows - 1, y + reach); b++) for (let a = Math.max(0, x - reach); a <= Math.min(cols - 1, x + reach); a++) door[b * cols + a] = 1; };
    for (let i = 0; i < ctx.n; i++) if (ctx.PL[i] && P.types[ctx.inst[i].t].doorway) for (const [dx, dy] of ctx.rotOf(i).cells) mark(ctx.X[i] + dx, ctx.Y[i] + dy);
    for (let y = 1; y + 1 < rows; y++) for (let x = 1; x + 1 < cols; x++) {
      const k = y * cols + x;
      if (!isWall[k] && ((isWall[k - 1] && isWall[k + 1]) || (isWall[k - cols] && isWall[k + cols]))) mark(x, y);
    }
    return { dist, door };
  }
  // The side people use it from, as one step [dx,dy], or null when any side will do
  function front(ro) {
    if (!ro.explicit) return null;
    const mid = list => list.reduce((s, p) => [s[0] + p[0] / list.length, s[1] + p[1] / list.length], [0, 0]);
    const a = mid(ro.access), b = mid(ro.cells), dx = a[0] - b[0], dy = a[1] - b[1];
    if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) return null;
    return Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
  }
  // Every spot CORE allows object i (which must not be stamped), best first. `shake` varies the order between attempts
  function candidates(ctx, i, ground, shake) {
    const { cols, rows, P, occ, isWall, zl, X, Y } = ctx, t = ctx.inst[i].t, ty = P.types[t];
    const gap = Math.max(1, (P.walk && P.walk.k) | 0), out = [];
    const near = [];
    for (const r of P.rules || []) {
      const other = r.a === t ? r.b : r.b === t ? r.a : -1;
      if (other < 0) continue;
      const list = [];
      for (let j = 0; j < ctx.n; j++) if (j !== i && ctx.PL[j] && ctx.inst[j].t === other) list.push(j);
      if (list.length) near.push({ kind: r.kind, d: r.d, list });
    }
    const solid = (x, y) => x < 0 || y < 0 || x >= cols || y >= rows || isWall[y * cols + x] ? 2 : occ[y * cols + x] !== -1 ? 1 : 0;
    ty.rots.forEach((ro, r) => {
      if (ro.ends) return;
      const body = new Set(ro.cells.map(([x, y]) => x + ',' + y)), f = front(ro), edges = [];
      for (const [x, y] of ro.cells) for (const [dx, dy] of SIDES) if (!body.has((x + dx) + ',' + (y + dy)))
        edges.push({ x, y, dx, dy, back: !!f && dx === -f[0] && dy === -f[1], front: !!f && dx === f[0] && dy === f[1] });
      for (let y = 0; y + ro.h <= rows; y++) for (let x = 0; x + ro.w <= cols; x++) {
        if (!ctx.fits(i, x, y, r)) continue;
        let score = 0;
        // backs and sides against walls and each other; no slivers too narrow to walk down
        for (const e of edges) {
          if (e.front) continue;
          let ax = x + e.x + e.dx, ay = y + e.y + e.dy;
          const at = solid(ax, ay);
          if (at === 2) score += e.back ? 6 : 3;
          else if (at === 1) score += 2;
          else for (let k = 1; k < gap; k++) if (solid(ax + e.dx * k, ay + e.dy * k)) { score -= 2; break; }
        }
        // operator space looks into the room
        if (f) {
          let room = 0;
          for (let k = 1; k <= 8; k++) { const [ax, ay] = ro.access[0]; if (solid(x + ax + f[0] * k, y + ay + f[1] * k)) break; room++; }
          score += room * 0.25;
        }
        let far = 0, out1 = 0, door = 0;
        for (const [dx, dy] of ro.cells) {
          const k = (y + dy) * cols + x + dx;
          far += Math.max(0, ground.dist[k] - 1);
          if (ty.zone && zl[k] !== ty.zone) out1++;
          if (ground.door[k]) door = 1;
        }
        score -= 4 * far / ro.cells.length;
        score -= 100 * out1 / ro.cells.length + 200 * door;
        for (const rule of near) {
          let best = Infinity;
          for (const j of rule.list) {
            const o = ctx.rotOf(j);
            const gx = Math.max(0, x - (X[j] + o.w), X[j] - (x + ro.w)), gy = Math.max(0, y - (Y[j] + o.h), Y[j] - (y + ro.h));
            best = Math.min(best, Math.hypot(gx, gy));
          }
          if (rule.kind === 'near') score -= 2 * best + 20 * Math.max(0, best - rule.d);
          else score -= 20 * Math.max(0, rule.d - best);
        }
        if (shake) score += shake() * 6;
        out.push([score, x, y, r]);
      }
    });
    return out.sort((a, b) => b[0] - a[0] || a[3] - b[3] || a[2] - b[2] || a[1] - b[1]);
  }
  const model = ctx => core.walkModel(ctx);
  const stuck = ctx => new Set(core.reachCheck(ctx, model(ctx)).unreachable);
  /* Puts object i on the best spot that leaves it, and everything that could be used before, still usable.
     Returns false (and places nothing) if there is none. strict: it must also be possible to walk there. */
  function put(ctx, i, ground, strict, shake) {
    const ok = [];
    for (let j = 0; j < ctx.n; j++) if (j !== i && ctx.PL[j] && ctx.hasAccess(j)) ok.push(j);
    const was = stuck(ctx);
    let fallback = null, tried = 0;
    for (const [, x, y, r] of candidates(ctx, i, ground, shake)) {
      ctx.X[i] = x; ctx.Y[i] = y; ctx.R[i] = r; ctx.PL[i] = 1; ctx.stamp(i, i);
      if (ctx.hasAccess(i) && ok.every(j => ctx.hasAccess(j))) {
        if ([...stuck(ctx)].every(j => was.has(j))) return true;
        if (!fallback) fallback = [x, y, r];
        tried++;
      }
      ctx.stamp(i, -1); ctx.PL[i] = 0;
      if (tried >= (strict ? 40 : 60)) break;
    }
    if (strict || !fallback) return false;
    [ctx.X[i], ctx.Y[i], ctx.R[i]] = fallback; ctx.PL[i] = 1; ctx.stamp(i, i);
    return true;
  }
  // The spot for one new object. Nothing else moves
  function spot(P, i) {
    for (const keep of [true, false]) {
      const Q = { ...P, keepWalksClear: keep, instances: P.instances.map((it, k) => k === i ? { ...it, placed: false } : it) };
      const ctx = core.makeCtx(Q);
      if (put(ctx, i, terrain(ctx), false)) return { x: ctx.X[i], y: ctx.Y[i], r: ctx.R[i] };
    }
    return null;
  }

  // Would object i have a spot if it need not be against a wall? Then the walls are what is full
  function wantsWall(P, i) {
    const t = P.instances[i].t, ty = P.types[t];
    if (ty.inWall || !ty.rots[0].wall.length) return false;
    const free = { ...ty, rots: ty.rots.map(ro => ({ ...ro, wall: [] })) };
    return !!spot({ ...P, types: P.types.map((x, k) => k === t ? free : x) }, i);
  }
  /* Finds a spot for object i by moving one other thing, or two if one is not enough. Nothing pinned, grouped or
     built in is moved. Returns every new place, i first: [{ i, x, y, r }], or null. Gives up after `ms` */
  function makeRoom(P, i, ms) {
    const end = Date.now() + ms, size = k => P.types[P.instances[k].t].rots[0].cells.length, needs = k => P.types[P.instances[k].t].rots[0].wall.length ? 1 : 0;
    const may = P.instances.map((it, k) => k).filter(k => k !== i && P.instances[k].placed && !P.instances[k].pinned && !P.instances[k].fixed && !P.types[P.instances[k].t].inWall)
      .sort((a, b) => needs(a) - needs(b) || size(a) - size(b) || a - b);
    const attempt = lift => {
      const Q = { ...P, keepWalksClear: true, instances: P.instances.map((it, k) => k === i || lift.includes(k) ? { ...it, placed: false } : it) };
      const ctx = core.makeCtx(Q), ground = terrain(ctx);
      for (const k of [i, ...lift]) if (!put(ctx, k, ground, true)) return null;
      return [i, ...lift].map(k => ({ i: k, x: ctx.X[k], y: ctx.Y[k], r: ctx.R[k] }));
    };
    for (const a of may) { const got = attempt([a]); if (got) return got; if (Date.now() > end) return null; }
    for (let a = 0; a < may.length; a++) for (let b = a + 1; b < may.length; b++) {
      const got = attempt([may[b], may[a]].sort((x, y) => needs(y) - needs(x) || size(y) - size(x)));
      if (got) return got;
      if (Date.now() > end) return null;
    }
    return null;
  }

  /* ---------- what is in the way, after a search has found nothing ---------- */
  const held = it => it.pinned && it.placed;
  const toPlace = P => P.instances.map((it, i) => i).filter(i => !P.instances[i].optional && !held(P.instances[i]));
  // the same problem with everything that may move taken off the floor
  const cleared = P => ({ ...P, instances: P.instances.map(it => held(it) ? it : { ...it, placed: false }) });
  // Is there any spot at all for object i with nothing but the fixed things on the floor?
  function canStand(P, i) {
    const ctx = core.makeCtx(cleared(P));
    return put(ctx, i, terrain(ctx), true);
  }
  // Why there is none: the first requirement, added one at a time, that leaves no spot
  function whyNot(P, i) {
    const bare = { ...P, instances: [{ ...P.instances[i], placed: false, pinned: false }], rules: [], openOwner: null, cells: P.baseCells || P.cells };
    const t = P.instances[i].t, ty = P.types[t];
    const found = (patch, needWall, needAccess, needReach, needRoom) => {
      // `room` (space to keep clear round it) is only asked for once everything before it has been met
      const type = { ...ty, ...patch, rots: ty.rots.map(ro => ({ ...ro, wall: needWall ? ro.wall : [], room: needRoom ? ro.room : [] })) };
      const Q = { ...bare, types: P.types.map((x, k) => k === t ? type : x) }, ctx = core.makeCtx(Q);
      for (let r = 0; r < (type.turns || type.rots.length); r++) for (let y = 0; y < ctx.rows; y++) for (let x = 0; x < ctx.cols; x++) {
        if (!ctx.fits(0, x, y, r)) continue;
        if (!needAccess) return true;
        ctx.X[0] = x; ctx.Y[0] = y; ctx.R[0] = r; ctx.PL[0] = 1; ctx.stamp(0, 0);
        const good = ctx.hasAccess(0) && (!needReach || !core.reachCheck(ctx, model(ctx)).unreachable.length);
        ctx.stamp(0, -1); ctx.PL[0] = 0;
        if (good) return true;
      }
      return false;
    };
    const anywhere = { zoneMust: false };
    if (!found(anywhere, false, false, false)) {
      let x0 = P.cols, y0 = P.rows, x1 = -1, y1 = -1;
      for (let k = 0; k < P.cells.length; k++) if (P.cells[k] === 1) { const x = k % P.cols, y = (k - x) / P.cols; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      return ty.inWall || ty.rots.some(ro => ro.w <= x1 - x0 + 1 && ro.h <= y1 - y0 + 1) ? 'floor' : 'bigger';
    }
    if (!found({}, false, false, false)) return 'zone';
    if (!found({}, true, false, false)) return 'wall';
    if (!found({}, true, true, false)) return 'access';
    if (!found({}, true, true, false, true)) return 'room';
    if (!found({}, true, true, true, true)) return 'reach';
    return 'fixed';
  }
  /* Tries to get everything in, packing against the walls, for up to `ms`. Returns the best attempt:
     the most objects, then the most floor covered. Each new attempt puts what was left out first.
     The first attempt is finished however long it takes, unless `limit` says when to give up altogether. */
  function pack(P, ms, limit) {
    const t0 = Date.now(), want = toPlace(P), base = cleared(P), ctx = core.makeCtx(base);
    let seed = 1;
    const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
    const size = i => ctx.P.types[ctx.inst[i].t].rots[0].cells.length;
    const hard = i => { const ty = P.types[ctx.inst[i].t]; return (ty.zoneMust ? 1 : 0) + (ty.rots[0].wall.length ? 1 : 0) + ((ty.rots[0].room || []).length ? 1 : 0); };
    let order = want.slice().sort((a, b) => hard(b) - hard(a) || size(b) - size(a) || a - b), best = null;
    for (let attempt = 0; attempt < 500; attempt++) {
      ctx.clearOcc();
      for (let i = 0; i < ctx.n; i++) { ctx.PL[i] = held(base.instances[i]) ? 1 : 0; if (ctx.PL[i]) ctx.stamp(i, i); }
      const ground = terrain(ctx), left = [];
      let area = 0, cut = false;
      for (const i of order) {
        if (Date.now() - t0 > (best ? ms : limit || Infinity)) { cut = true; break; }
        if (put(ctx, i, ground, true, attempt ? rnd : null)) area += size(i);
        else left.push(i);
      }
      if (cut) break;
      const n = want.length - left.length;
      if (!best || n > best.n || (n === best.n && area > best.area))
        best = { n, area, total: want.length, left: left.slice(), X: Array.from(ctx.X), Y: Array.from(ctx.Y), R: Array.from(ctx.R), PL: Array.from(ctx.PL) };
      if (!left.length || Date.now() - t0 > ms) break;
      const rest = order.filter(i => !left.includes(i));
      // what didn't fit goes first next time, and the others change places now and then
      for (let k = rest.length - 1; k > 0; k--) if (rnd() < 0.3) { const j = Math.floor(rnd() * (k + 1)); [rest[k], rest[j]] = [rest[j], rest[k]]; }
      order = left.concat(rest);
    }
    return best;
  }
  /* The changes that would let everything in. `tries` come from the page: { id, patch } where patch is
     { k } a narrower walkway, { free: [type] } areas no longer "must", { unpin: [instance] }, { paint: true },
     { bare: [type] } without the space they keep clear */
  function relax(P, patch) {
    return {
      ...P,
      walk: patch.k ? { ...P.walk, k: patch.k } : P.walk,
      types: patch.free ? P.types.map((ty, t) => patch.free.includes(t) ? { ...ty, zoneMust: false } : ty)
        : patch.bare ? P.types.map((ty, t) => patch.bare.includes(t) ? { ...ty, rots: ty.rots.map(ro => ({ ...ro, room: [] })) } : ty) : P.types,
      instances: patch.unpin ? P.instances.map((it, i) => patch.unpin.includes(i) ? { ...it, pinned: false, placed: false } : it) : P.instances,
      cells: patch.paint ? P.cells.map(v => v === 3 ? 1 : v) : P.cells,
      baseCells: patch.paint && P.baseCells ? P.baseCells.map(v => v === 3 ? 1 : v) : P.baseCells,
    };
  }
  // Looks, in order: objects that can't go anywhere; how many can be got in; a setting that keeps the rest out
  function explain(P, tries, ms) {
    const t0 = Date.now(), budget = ms || 2600, want = toPlace(P);
    const impossible = [], seen = new Set();
    for (const i of want) {
      const t = P.instances[i].t;
      if (seen.has(t)) continue;
      seen.add(t);
      if (canStand(P, i)) continue;
      const why = whyNot(P, i), mine = { i, why, fixes: [] };
      for (const fix of tries) {
        if (Date.now() - t0 > budget) break;
        if (canStand(relax(P, fix.patch), i)) { mine.fixes.push(fix.id); break; }
      }
      impossible.push(mine);
    }
    if (impossible.length) return { impossible };
    const best = pack(P, budget * 0.45), fixes = [];
    if (best && best.left.length) for (const fix of tries) {
      const spare = budget - (Date.now() - t0);
      if (spare < 150 || fixes.length === 2) break;
      const got = pack(relax(P, fix.patch), Math.min(350, spare), spare);
      if (got && !got.left.length) fixes.push(fix.id);
    }
    return { impossible, best, fixes };
  }
  return { spot, makeRoom, wantsWall, explain, pack, canStand, whyNot, relax, terrain, candidates };
}
let spotsLib = null;
const spots = () => spotsLib || (spotsLib = SPOTS(core));
