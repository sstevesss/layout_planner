/* ---------- saved layouts (snapshots) ---------- */
function currentMap() { const m = {}; state.instances.forEach(i => { if (i.placed) m[i.id] = { x: i.x, y: i.y, r: i.r }; }); return m; }
function snapMap(sn) { const m = {}; for (const it of state.instances) { const p = sn.pos[it.id]; if (p) m[it.id] = p; } return m; }
const mapKey = m => Object.keys(m).sort().map(k => k + ':' + m[k].x + ',' + m[k].y + ',' + m[k].r).join('|');
function saveSnapshotBase(name, silent) {
  const pos = currentMap();
  if (!Object.keys(pos).length) { if (!silent) toast('Place some objects first'); return null; }
  if (!silent) pushUndo();
  const sn = { id: uid(), name: name || 'Layout ' + (state.snapshots.length + 1), created: new Date().toISOString(), pos };
  state.snapshots.push(sn);
  if (!silent) { refreshAll(); toast(`Saved “${sn.name}”. Rename it in the list.`); }
  return sn;
}
function saveSnapshot(name, silent) {
  const r = saveSnapshotBase(name, silent);
  if (r) {
    r.v8meta = { fingerprint: fingerprint(), issues: errorsOf(checkLayout()).length };
    autosave();
  }
  return r;
}

function renderSnapshots() {
  const el = $('#snapList'); if (!el) return;
  if (!state.snapshots.length) { el.innerHTML = '<div class="empty">No saved layouts yet.</div>'; return; }
  const cs = state.grid.cellSize, curK = mapKey(currentMap()), focus = document.activeElement;
  if (focus && focus.dataset && focus.dataset.snapname) return;   // don't redraw while typing a name
  el.innerHTML = '';
  state.snapshots.forEach((sn, k) => {
    const st = ui.snapStats[sn.id] || {}, isCur = mapKey(snapMap(sn)) === curK;
    const noJobs = !usableJobs().length;
    let val = st.total == null ? (noJobs ? '' : '<span class="muted">–</span>') : `<b>${fmtM(st.total * cs)} m</b>`;
    if (st.total != null && ui.currentTotal != null && st.total > 0 && !isCur) {
      const pct = (ui.currentTotal - st.total) / st.total * 100;
      val += ` <span class="small ${pct <= 0 ? 'good' : 'bad'}" title="Current layout compared with this one">now ${pct <= 0 ? '▼' : '▲'}${Math.abs(pct).toFixed(0)}%</span>`;
    }
    if(st.isDraft)val='<span class="amber">Can’t be compared: it has things to fix, or the objects or jobs have changed since</span>';
    const d = new Date(sn.created);
    const row = document.createElement('div');
    row.className = 'snap' + (ui.preview && ui.preview.kind === 'snap' && ui.preview.id === sn.id ? ' on' : '');
    // the name has a line to itself, so it is never cut short by the buttons
    row.innerHTML = `<input type="text" value="${esc(sn.name)}" title="${esc(sn.name)}" data-snapname="1" aria-label="Layout name">
      <div class="small muted" style="margin-top:3px">${val} <span class="muted">${val ? '/shift · ' : ''}${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>${isCur ? ' · <span class="good">same as current</span>' : ''}${st.isDraft ? '' : snapExtra(st)}${st.invalid ? ` · <span class="amber">${st.invalid} no longer fit</span>` : ''}</div>
      <div class="row acts"><button class="btn sm" data-a="view" title="Look at this layout">${icon('eye')}Look</button><button class="btn sm" data-a="restore" title="Make this the current layout">Restore</button><button class="iconbtn" data-a="del" title="Delete this saved layout" aria-label="Delete this saved layout">${icon('trash')}</button></div>`;
    const inp = row.querySelector('input');
    inp.onchange = () => { pushUndo(); sn.name = inp.value.trim() || 'Saved layout'; autosave(); renderSnapshots(); };
    inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); };
    row.querySelector('[data-a=view]').onclick = () => previewSnapshot(sn.id);
    row.querySelector('[data-a=restore]').onclick = () => restoreSnapshot(sn.id);
    row.querySelector('[data-a=del]').onclick = async () => { if (!await ask(`Delete saved layout “${sn.name}”?`)) return; pushUndo(); if (ui.preview && ui.preview.id === sn.id) exitPreview(true); state.snapshots.splice(k, 1); refreshAll(); };
    el.appendChild(row);
  });
}
function snapExtra(st) {
  const cs = state.grid.cellSize, bits = [];
  if (st.total != null && st.hasWalk && st.total > 0) bits.push(`${Math.round((1 - st.off / st.total) * 100)}% on walkways (${fmtM(st.off * cs)} m off)`);
  if (st.total != null && st.dang > 1e-9) bits.push(`<span class="bad">${fmtM(st.dang * cs)} m in exclusion zones</span>`);
  if (st.clear != null) bits.push(`clear ${fmtM(st.clear * cs * cs)} m²`);
  return bits.length ? '<br>' + bits.join(' · ') : '';
}
function previewSnapshot(id) {
  const sn = state.snapshots.find(x => x.id === id); if (!sn) return;
  if (ui.placing) stopPlacing();
  ui.preview = { kind: 'snap', id, map: snapMap(sn) };
  ui.selected = null;
  const st = ui.snapStats[id] || {};
  $('#previewText').innerHTML = `Viewing saved layout <b>${esc(sn.name)}</b>` + (st.total != null ? ` · ${fmtM(st.total * state.grid.cellSize)} m walking per shift` : '');
  $('#pvApply').textContent = 'Restore this layout';
  $('#previewBanner').classList.remove('hidden');
  updateSelTools(); renderResults(); renderSnapshots(); scheduleEval(); render();
}
function restoreSnapshot(id) {
  const sn = state.snapshots.find(x => x.id === id); if (!sn) return;
  pushUndo();
  state.instances.forEach(it => { const p = sn.pos[it.id]; if (p) { it.x = p.x; it.y = p.y; it.r = p.r; it.placed = true; } else { it.placed = false; it.pinned = false; } });
  ui.preview = null; $('#previewBanner').classList.add('hidden');
  const n = validateLayout();
  renderResults(); refreshAll();
  toast(`Restored “${sn.name}”` + (n ? `. ${n} object${n > 1 ? 's' : ''} no longer fit and went back to your objects list.` : '') + ' · Ctrl+Z to undo');
}
