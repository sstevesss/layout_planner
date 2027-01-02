/* ===================== MORE: EVERYTHING ELSE FOR WHAT IS CHOSEN =====================
   The panel beside the tools, opened from the card on the floor (28b-near-bar.js). It follows what is chosen, and goes when nothing is.
   Numbers to type first, then what can be done, in groups. Only what can be done with this is listed.
   In Traffic the panels of the traffic plan are the rest: they have the kind, the width, the hours and so on (trafficMore adds to them). */
const mp = { key: '', html: '' };
// numbers: [label, metres or degrees, unit, set]. groups: [heading, [acts]], the acts as on the card
function moreOf() {
  if (bay.id) return bayMore();
  const card = ui.mode === 'traffic' ? null : pickedCard(), its = chosen();
  if (!card) return null;
  const more = its.length ? thingMore(its) : buildingPicked() ? areaMore(buildingPicked()) : pathPicked() ? pathMore(pathPicked()) : wallPicked() ? wallMore(wallPicked()) : null;
  return more && { key: nearKey(), name: card.name, ...more };
}
const moreTitle = () => moreOf()?.name || 'More';
function thingMore(its) {
  const one = its.length === 1 && its[0], all = selActs(its, true).filter(a => !a[5]), t = one && typeOf(one), many = one ? state.instances.filter(i => i.typeId === one.typeId).length : 0;
  const of = (...ks) => ks.flatMap(k => all.filter(a => a[0] === k).map(([a, i, words, tip, on]) => ['a', a, i, words, tip, false, on])), size = one && canResize(one) && ownSize(one), every = () => $('#moreAll')?.checked;
  return {
    numbers: [...(size ? [['Width', size.w, 'm', v => sizeThing(one, { w: v, d: size.d }, every())], ...(t.placement === 'wall' ? [] : [['Depth', size.d, 'm', v => sizeThing(one, { w: size.w, d: v }, every())]])] : []), ...(one && canTurn(one) ? [['Angle', angleOf(one), '°', v => angleThing(one, v)]] : [])],
    all: size && many > 1 ? `Change all ${many} of them` : '',
    groups: [['Place it', of('row', 'measure', 'near', 'pin', 'group', 'ungroup')], ['Keep it', of('favourite', 'aside')], ['What it is', of('edit', 'details')]],
  };
}
function wallMore(l) {
  const at = cornerPicked() && joinedAt(cornerPicked());
  return { numbers: [['Length', wallLong(l), 'm', v => wallToLength(l, v)], ['Thickness', l.t, 'm', v => wallToThick(l, v)], ['Angle', wallDegrees(l), '°', v => wallToAngle(l, v)]],
    note: 'Length is measured between the walls it joins. To set the angle from another wall, click the angle between them.',
    groups: [['Change it', wallIsBlock(l) ? [] : [['w', 'kind', l.fence ? 'wall' : 'fence', l.fence ? 'Make it a wall' : 'Make it a fence', l.fence ? 'Nobody sees through a wall' : 'A fence is seen through, not walked through'],
      ...(at ? [['w', 'door', l.fence ? 'gate' : 'door', l.fence ? 'Add gate' : 'Add door', 'Then click where it goes']] : [['w', 'copy', 'copy', 'Copy', 'Another the same, beside it']])]]] };
}
function pathMore(p) {
  const { on, one, make } = pathBends(p);
  return { numbers: [['Width', p.w, 'm', v => pathToWidth(p, v)]], note: 'Click one of its corners first to change that corner alone.',
    groups: [['Corners', [...(on.length ? [['k', 'sharp', make ? 'waysharp' : 'waybend', `${make ? 'Sharp' : 'Round'} corner${one ? '' : 's'}`, make ? 'Turn sharply, with no bend' : 'Bend gently, as far as there is room']] : []), ['k', 'corner', 'plus', 'Add corner', 'Put a corner in the longest stretch']]]] };
}
function areaMore(a) {
  const free = editing(), building = a.kind === 'building', whole = goesIn(a) && !site.at;
  return { numbers: free ? [['Angle', turnSaid(a.turn || 0), '°', v => turnHere(v)]] : [], note: free ? '' : 'Its place, angle and shape are locked, so nobody shifts it by accident.',
    groups: [['Change it', [...(free ? [] : [['b', 'move', 'move', 'Move, turn or reshape', 'Unlocks buildings and areas, with this one chosen']]), ...(free && canShape(a) ? [['ed', 'add', 'plus', 'Add a piece', 'Drag a box onto its side, for an L or a T'], ['ed', 'cut', 'minus', 'Cut a piece out', 'Drag a box over a corner or side']] : []), ...(building ? [['b', 'name', 'edit', 'Name', 'Change its name']] : [])]],
      ['Place it', [['b', 'near', 'near', 'Near or apart', 'Say what this should be near, or kept apart from, and why']]],
      ['Keep it', whole ? [['b', 'file', 'export', 'Keep or share', 'This building and everything inside it: keep it in Favourites, or send it to someone']] : []]] };
}
function bayMore() {
  const s = bayShape(bay.id), z = zoneOf(bay.id);
  if (!z) return null;
  return { key: 'bay:' + bay.id, name: z.name, numbers: s ? [['Angle', s.turn || 0, '°', v => turnBay(v)]] : [],
    groups: [['Place it', [...(bayLoose() ? [] : [['y', 'edit', 'move', 'Move or resize', 'Unlocks buildings and bays, with this one chosen']]), ['y', 'near', 'near', 'Near or apart', 'Say what this bay should be near, or kept apart from, and why'], ['y', 'compare', 'ruler', 'Compare', 'Put its figures beside another bay’s: what fits, the way in, the walks']]],
      ['Keep it', [...(bayThings(bay.id).length || bayThings(bay.id, true).length ? [['y', 'bare', 'plus', 'Empty copy', 'The same size beside this one, with nothing in it']] : []), ['y', 'fav', 'star', 'Favourite', 'This bay and what is in it, for any project'], ['y', 'send', 'export', 'Send', 'This bay and what is in it, to someone']]]] };
}
// what the panels of the traffic plan have no field for
function trafficMore(o, kind) {
  if (!o || kind !== 'area') return '';
  return rowsHtml([...(goesIn(o) && !site.at ? [['t', 'file', 'export', 'Keep or share', 'This building and everything inside it: keep it in Favourites, or send it to someone']] : []), ...(areaTurns(o) ? [['t', 'areaAngle', 'angle', o.turn ? `Angle: ${tiltWords(o.turn)}` : 'Angle', 'Type the angle it is at']] : []),
    ['t', 'near', 'near', 'Near or apart', 'Say what this should be near, or kept apart from, and why']]);
}
const rowsHtml = acts => acts.map(([d, a, i, words, tip, , on]) => `<button class="prow${on ? ' on' : ''}" type="button" title="${tip}" data-${d}="${a}"${on !== undefined && a === 'pin' ? ` aria-pressed="${!!on}"` : ''}>${icon(i)}<span>${words}</span></button>`).join('');

/* ---------- showing it ---------- */
function openMore() {
  if (ui.mode === 'traffic') { openSide({ area: 't3', sign: 't4', barrier: 't4' }[ui.traffic.sel?.kind] || 't2'); $('#trafficPanel .pbody').scrollTop = 0; return; }
  if (moreOf()) openPanel('more');
}
const sayNumber = (v, unit) => String(unit === '°' ? Math.round(v * 10) / 10 : Math.round(v * 1000) / 1000);
// false when there is nothing it could be about
function drawMore() {
  const m = moreOf(), el = $('#morePanel');
  if (!m) return false;
  const html = (m.numbers || []).map(([label, , unit], k) => `<label class="pline"><span>${label}</span><span><input type="text" inputmode="decimal" maxlength="9" data-n="${k}" aria-label="${label} in ${unit === 'm' ? 'metres' : 'degrees'}"> ${unit}</span></label>`).join('')
    + (m.all ? `<label class="pline all"><span><input type="checkbox" id="moreAll"> ${m.all}</span></label>` : '') + (m.note ? `<p class="small muted">${m.note}</p>` : '')
    + m.groups.filter(g => g[1].length).map(([head, acts]) => `<h3>${head}</h3>${rowsHtml(acts)}`).join('');
  if (mp.html !== m.key + html) { const on = el.contains(document.activeElement) && document.activeElement.dataset.n; mp.html = m.key + html; el.innerHTML = html; if (on) el.querySelector(`[data-n="${on}"]`)?.focus(); }
  for (const i of el.querySelectorAll('[data-n]')) { const [, v, unit] = m.numbers[i.dataset.n]; if (document.activeElement !== i || i.dataset.was === undefined || i.value === i.dataset.was) i.value = i.dataset.was = sayNumber(v, unit); }
  return true;
}
function wireMore() {
  const el = $('#morePanel');
  el.addEventListener('click', e => { const b = e.target.closest('.prow'); if (b) { runAct(...Object.entries(b.dataset)[0]); drawStrip(); } });
  el.addEventListener('change', e => {
    const i = e.target, m = i.dataset.n && moreOf();
    if (!m) return;
    const [, , unit, set] = m.numbers[i.dataset.n], v = unit === 'm' ? metresTyped(i.value) : parseFloat(i.value.replace(',', '.').replace('\u2212', '-'));
    i.dataset.was = i.value;
    if (v === null || !Number.isFinite(v)) toast(unit === 'm' ? 'Type a length in metres, such as 2.4' : 'Type the angle in degrees, such as 30'); else set(v);
    drawStrip();
  });
  el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.n) { e.preventDefault(); e.target.blur(); e.target.focus(); e.target.select(); } });
}
wireMore();
wireMarkup();   // its file is joined early, as saved things are read while the app starts
wireGround();
