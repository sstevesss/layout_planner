let selection = new Set(),
  lastPlaced = null,
  reviewIssues = [],
  editorInstance = null,
  loadingState = false,
  uiReady = false,
  altHeld = false;
const clone = o => JSON.parse(JSON.stringify(o));
const nameOf = it => (it ? it.label || typeById(it.typeId)?.name || 'Object' : 'Object');
const typeOf = it => typeById(it.typeId);
const extraProps = t => ({
  layer: t.layer || 'contents',
  placement: t.placement || 'floor',
  passage: !!t.passage,
  defaultFixed: !!t.defaultFixed,
  clearancePurpose: t.clearancePurpose || 'Operator space',
  note: t.note || '',
});
function makeModal(id, title, body, footer = '') {
  const e = document.createElement('div');
  e.className = 'mback hidden';
  e.id = id;
  e.innerHTML = `<div class="modal"><div class="mh">${title}<button type="button" class="iconbtn" data-hide aria-label="Close">✕</button></div><div class="mb">${body}</div>${footer ? `<div class="mf">${footer}</div>` : ''}</div>`;
  e.addEventListener('click', ev => {
    if (ev.target === e || ev.target.closest('[data-hide]')) e.classList.add('hidden');
  });
  document.body.appendChild(e);
  return e;
}
function showModal(id) {
  $('#' + id).classList.remove('hidden');
}
function hideModal(id) {
  $('#' + id).classList.add('hidden');
}
function selectedItems() {
  return [...selection].map(instById).filter(Boolean);
}
function focusItem(id) {
  const it = instById(id);
  if (!it) return;
  if (ui.preview) exitPreview(true);
  setMode('arrange');
  ui.selected = id;
  selection = new Set([id]);
  goStep(3);
  if (!it.placed) {
    $('#stage').scrollIntoView({ block: 'nearest' });
  } else {
    const r = getRots(typeOf(it))[it.r],
      wrap = $('#canvasWrap');
    wrap.scrollTo({
      left: Math.max(0, (it.x + r.w / 2) * ui.px - wrap.clientWidth / 2),
      top: Math.max(0, (it.y + r.h / 2) * ui.px - wrap.clientHeight / 2),
      behavior: 'smooth',
    });
  }
  updateSelTools();
  render();
}
function snapDraft(id, x, y, r, bypass = false) {
  const it = instById(id),
    t = it && typeOf(it);
  if (!t) return { x, y, r };
  if (bypass || state.settings.snap === false) return { x, y, r };
  if (t.placement === 'wall') {
    let best = null;
    const rots = getRots(t);
    for (let rr = 0; rr < rots.length; rr++) {
      const ro = rots[rr];
      for (let yy = y - 2; yy <= y + 2; yy++)
        for (let xx = x - 2; xx <= x + 2; xx++) {
          if (
            !ro.cells.every(
              ([dx, dy]) =>
                xx + dx >= 0 &&
                yy + dy >= 0 &&
                xx + dx < state.grid.cols &&
                yy + dy < state.grid.rows &&
                state.grid.cells[(yy + dy) * state.grid.cols + xx + dx] === 2,
            )
          )
            continue;
          const cost = Math.abs(xx - x) + Math.abs(yy - y) + (rr === r ? 0 : 0.3);
          if (!best || cost < best.cost) best = { x: xx, y: yy, r: rr, cost };
        }
    }
    if (best) return best;
  } else {
    // Gentle edge alignment, at most one grid cell. Alt bypasses it.
    const ro = getRots(t)[r];
    let bx = x,
      by = y,
      dx = 1.1,
      dy = 1.1;
    for (const other of state.instances) {
      if (!other.placed || other.id === id || selection.has(other.id)) continue;
      const o = getRots(typeOf(other))[other.r];
      for (const a of [other.x, other.x + o.w, other.x - ro.w])
        if (Math.abs(a - x) < dx) {
          bx = a;
          dx = Math.abs(a - x);
        }
      for (const a of [other.y, other.y + o.h, other.y - ro.h])
        if (Math.abs(a - y) < dy) {
          by = a;
          dy = Math.abs(a - y);
        }
    }
    return { x: bx, y: by, r };
  }
  return { x, y, r };
}
function commitDraftDrag(d) {
  const it = instById(d.id),
    ids = selection.has(d.id) ? [...selection] : [d.id],
    dx = d.x - it.x,
    dy = d.y - it.y;
  if (
    state.settings.strictDrops &&
    ids.some(id => {
      const o = instById(id);
      return !canPlace(id, o.x + dx, o.y + dy, id === d.id ? d.r : o.r);
    })
  ) {
    toast('Group move conflicts with the strict-drop setting.');
    return;
  }
  pushUndo();
  for (const id of ids) {
    const o = instById(id);
    if (o && o.placed) {
      o.x += dx;
      o.y += dy;
      if (id === d.id) o.r = d.r;
    }
  }
  ui.lastMoved = Date.now();
  refreshAll();
}
function duplicateSelected() {
  const items = selectedItems().length ? selectedItems() : [instById(ui.selected)].filter(Boolean);
  if (!items.length) return;
  pushUndo();
  selection.clear();
  for (const it of items) {
    const t = typeOf(it);
    t.qty++;
    const n = { ...clone(it), id: uid(), x: it.x + 1, y: it.y + 1, pinned: false, group: null, label: it.label ? it.label + ' copy' : '' };
    state.instances.push(n);
    selection.add(n.id);
    ui.selected = n.id;
  }
  refreshAll();
}
function groupSelected() {
  const items = selectedItems();
  if (items.length < 2) return toast('Shift-click two or more objects, then Group.');
  pushUndo();
  const group = uid();
  items.forEach(i => (i.group = group));
  refreshAll();
}
function ungroupSelected() {
  pushUndo();
  selectedItems().forEach(i => (i.group = null));
  refreshAll();
}
function deleteItem(id) {
  const it = instById(id);
  if (!it) return;
  pushUndo();
  const t = typeOf(it);
  state.instances = state.instances.filter(i => i.id !== id);
  t.qty = Math.max(0, t.qty - 1);
  state.jobs.forEach(j => (j.steps = j.steps.filter(s => s !== '@' + id)));
  selection.delete(id);
  if (ui.selected === id) ui.selected = null;
  refreshAll();
}
function deleteType(tid) {
  const t = typeById(tid);
  if (!t) return;
  dialog({
    title: 'Delete object type?',
    msg: `Delete ${t.name} and all its instances? Undo can restore them.`,
    okText: 'Delete type',
    cancelText: 'Cancel',
    danger: true,
  }).then(v => {
    if (v === null) return;
    pushUndo();
    const ids = state.instances.filter(i => i.typeId === tid).map(i => i.id);
    state.instances = state.instances.filter(i => i.typeId !== tid);
    state.types = state.types.filter(t => t.id !== tid);
    state.jobs.forEach(j => (j.steps = j.steps.filter(st => st !== tid && !ids.some(id => st === '@' + id))));
    state.rules = state.rules.filter(r => r.a !== tid && r.b !== tid);
    refreshAll();
  });
}
function renderStage() {
  const el = $('#stageList');
  if (!el) return;
  el.innerHTML = '';
  const waiting = state.instances.filter(i => !i.placed);
  $('#stageCount').textContent = waiting.length;
  for (const it of waiting) {
    const row = document.createElement('div');
    row.className = 'stage-item';
    const c = document.createElement('canvas');
    miniPreview(c, typeOf(it));
    row.appendChild(c);
    const span = document.createElement('span');
    span.textContent = nameOf(it);
    row.appendChild(span);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn sm';
    b.textContent = 'Place';
    b.onclick = () => {
      ui.selected = it.id;
      startPlacing(it.typeId);
      if (ui.placing) ui.placing.id = it.id;
    };
    row.appendChild(b);
    const e = document.createElement('button');
    e.type = 'button';
    e.className = 'btn sm';
    e.textContent = 'Details';
    e.onclick = () => openDetails(it.id);
    row.appendChild(e);
    el.appendChild(row);
  }
  if (!waiting.length) el.textContent = 'Nothing put aside. Drop here to stage an object, or use Put aside.';
}
function openReview() {
  reviewIssues = checkLayout(ui.preview ? ui.preview.map : null);
  const ev = ui.current;
  if (!ui.preview && ev?.unreachable?.length && !reviewIssues.length) {
    for (const i of ev.unreachable) {
      const id = ev.P.ids[i];
      reviewIssues.push({
        code: 'route',
        ids: [id],
        text: `${nameOf(instById(id))} has no usable access route at the selected walkway width.`,
        severity: 'error',
      });
    }
  }
  const el = $('#reviewList');
  el.innerHTML = '';
  if (!reviewIssues.length)
    el.innerHTML = '<p>No modelled conflicts found. This is not a safety certification. Verify real dimensions, access and site requirements.</p>';
  for (const issue of reviewIssues) {
    const d = document.createElement('div');
    d.className = 'd-issue';
    const text = document.createElement('div');
    text.textContent = issue.text;
    d.appendChild(text);
    for (const id of issue.ids) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn sm';
      b.textContent = 'Show ' + nameOf(instById(id));
      b.onclick = () => {
        hideModal('reviewModal');
        focusItem(id);
      };
      d.appendChild(b);
    }
    const id = issue.ids[0];
    if (id) {
      for (const [label, action] of [
        ['Edit clearance', () => editScope(id)],
        [
          'Put aside',
          () => {
            hideModal('reviewModal');
            focusItem(id);
            removeSelected();
          },
        ],
      ]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn sm';
        b.textContent = label;
        b.onclick = action;
        d.appendChild(b);
      }
    }
    el.appendChild(d);
  }
  showModal('reviewModal');
}
function renderStatus() {
  if (!uiReady || !state) return;
  const issues = checkLayout(ui.preview ? ui.preview.map : null);
  const e = $('#status');
  e.classList.toggle('draft', !!issues.length);
  $('#modeLabel').textContent = ui.preview
    ? 'Previewing ' + (ui.preview.kind === 'opt' ? 'option ' + (ui.preview.idx + 1) : 'saved layout')
    : 'Editing current layout';
  $('#issueCount').textContent = issues.length ? `${issues.length} need attention` : 'No geometric conflicts';
  $('#editCurrent').classList.toggle('hidden', !ui.preview);
  $('#selectionCount').textContent = selection.size > 1 ? selection.size + ' selected' : '';
}
function openDetails(id) {
  const it = instById(id);
  if (!it) return;
  $('#metaId').value = id;
  $('#instanceName').value = it.label || '';
  $('#instanceNote').value = it.note || '';
  $('#fixed').checked = it.pinned;
  const t = typeOf(it);
  $('#why').textContent =
    `${t.layer === 'building' ? 'Building feature' : 'Movable contents'} · ${t.placement === 'wall' ? 'in a wall' : t.placement === 'attached' ? 'attached to a wall' : 'on the floor'} · ${t.passage ? 'passage allowed' : 'blocks passage'}. ${it.pinned ? 'Fixed during optimisation.' : 'Can be moved by the optimiser.'} ${t.placement === 'wall' ? 'Openings stay fixed during optimisation so the building is not silently redesigned.' : ''}`;
  showModal('metaModal');
}
async function editScope(id) {
  const it = instById(id);
  if (!it) return;
  const t = typeOf(it),
    many = state.instances.filter(i => i.typeId === t.id).length;
  editorInstance = null;
  if (many > 1) {
    const answer = await dialog({
      title: 'Edit this object or its type?',
      msg: `${t.name} has ${many} instances. Edit just this object, or all instances of the type?`,
      okText: 'This object only',
      cancelText: 'All of this type',
    });
    if (answer !== null) {
      editorInstance = id;
    }
  }
  openEditor(t);
}
function detachItem(id) {
  const it = instById(id),
    old = typeOf(it);
  const t = { ...clone(old), id: uid(), qty: 1, fill: false, name: old.name + ' (individual)', rev: 0 };
  old.qty = Math.max(0, old.qty - 1);
  state.types.push(t);
  it.typeId = t.id;
  return t;
}
function placeQuickBar() {
  const box = $('#quick');
  if (!box) return;
  const it = instById(ui.selected);
  if (!it || !it.placed || ui.preview || ui.mode !== 'arrange' || ui.drag || ui.placing || tut) {
    box.classList.add('hidden');
    return;
  }
  const r = cv.getBoundingClientRect(),
    ro = getRots(typeOf(it))[it.r];
  box.classList.remove('hidden');
  $('#quickName').textContent = nameOf(it) + (selection.size > 1 ? ` · ${selection.size} selected` : '');
  const x = Math.max(12, Math.min(innerWidth - box.offsetWidth - 12, r.left + (it.x + ro.w) * ui.px + 12)),
    y = Math.max(110, Math.min(innerHeight - box.offsetHeight - 20, r.top + it.y * ui.px));
  box.style.left = x + 'px';
  box.style.top = y + 'px';
}
function pickStack(c) {
  const hits = state.instances.filter(
    it =>
      it.placed && (!ui.layer || ui.layer === 'all' || typeOf(it).layer === ui.layer) && cellsOf(it).some(([x, y]) => x === c.x && y === c.y),
  );
  if (hits.length < 2) return;
  const list = $('#stackList');
  list.innerHTML = '';
  hits.forEach(it => {
    const b = document.createElement('button');
    b.className = 'btn big';
    b.type = 'button';
    b.textContent = nameOf(it) + ' · ' + it.id.slice(-4);
    b.onclick = () => {
      hideModal('stackModal');
      focusItem(it.id);
    };
    list.appendChild(b);
  });
  showModal('stackModal');
}
function addDraftUi() {
  const status = document.createElement('div');
  status.id = 'status';
  status.innerHTML =
    '<span id="modeLabel">Editing current layout</span><span id="issueCount"></span><span id="selectionCount"></span><button class="btn sm" type="button" id="review">Review</button><button class="btn sm hidden" type="button" id="editCurrent">Back to current</button><label><input type="checkbox" id="strict"> Prevent conflicting drops</label><label><input type="checkbox" id="snap" checked> Snap (Alt bypasses)</label>';
  $('#scoreStrip').before(status);
  status.insertAdjacentHTML(
    'beforeend',
    '<label>Select layer <select id="layerSelect"><option value="all">All</option><option value="contents">Contents</option><option value="building">Building</option></select></label><label>Grid lines <select id="gridDensity"><option value="1">Every cell</option><option value="2">Every 2 cells</option><option value="5">Every 5 cells</option></select></label>',
  );
  $('#layerSelect').onchange = e => {
    ui.layer = e.target.value;
    ui.selected = null;
    selection.clear();
    render();
  };
  $('#gridDensity').onchange = e => {
    ui.gridEvery = +e.target.value;
    markBase();
    render();
  };
  const stage = document.createElement('div');
  stage.id = 'stage';
  stage.innerHTML = '<h3>Staging · <span id="stageCount">0</span> put aside</h3><div id="stageList"></div>';
  $('#bank').before(stage);
  const quick = document.createElement('div');
  quick.id = 'quick';
  quick.className = 'hidden';
  quick.innerHTML =
    '<div class="caption" id="quickName"></div>' +
    [
      ['Rotate', 'rotate'],
      ['Duplicate', 'duplicate'],
      ['Details / why?', 'details'],
      ['Edit', 'edit'],
      ['Fix / unfix', 'fix'],
      ['Put aside', 'stage'],
      ['Delete instance', 'delete'],
      ['Group', 'group'],
      ['Ungroup', 'ungroup'],
    ]
      .map(([l, a]) => `<button class="btn sm" type="button" data-act="${a}">${l}</button>`)
      .join('');
  document.body.appendChild(quick);
  const persistent = document.createElement('div');
  persistent.id = 'persistent';
  persistent.className = 'hidden';
  $('#btnOptimise').before(persistent);
  const opt = document.createElement('div');
  opt.id = 'optSummary';
  opt.innerHTML =
    '<div id="optCounts"></div><label><input id="includeStaged" type="checkbox" checked> Include staged contents in the search</label><label>Disruption preference <select id="moveWeight"><option value="0">Best score, any number of moves</option><option value="20">Prefer fewer moves</option><option value="100">Strongly prefer fewer moves</option></select></label><div>Preferences are soft. Hard geometry, access and fixed positions remain mandatory.</div>';
  $('#btnOptimise').before(opt);
  const props = document.createElement('div');
  props.id = 'editorProps';
  props.innerHTML =
    '<b>Placement and purpose</b><label for="layer">Layer</label><select id="layer"><option value="contents">Contents</option><option value="building">Building</option></select><label for="placement">Placement</label><select id="placement"><option value="floor">On floor</option><option value="wall">In a wall (opening)</option><option value="attached">Attached to wall</option></select><label><input type="checkbox" id="passage"> Allows pedestrian passage through its body</label><label><input type="checkbox" id="defaultFixed"> New instances fixed by default</label><label for="purpose">Shaded access-space purpose</label><select id="purpose"><option>Operator space</option><option>Maintenance access</option><option>Door approach / swing clearance</option></select><label for="typeNote">Type note / assumptions</label><textarea id="typeNote" rows="2" style="width:100%"></textarea><p class="small muted">For door swing, reserve the actual swept area with the access-space drawing tool. Library sizes and clearances are examples, not verified requirements.</p>';
  $('#objModal .edgrid > div:last-child').prepend(props);
  makeModal(
    'reviewModal',
    'Needs attention',
    '<p>Checking never moves or removes objects. Fix issues when you are ready.</p><div id="reviewList"></div>',
  );
  makeModal(
    'metaModal',
    'Object details and behaviour',
    '<input id="metaId" type="hidden"><div class="d-form"><label for="instanceName">Individual name</label><input id="instanceName" maxlength="100"><label for="instanceNote">Individual notes</label><textarea id="instanceNote" maxlength="2000"></textarea><label for="fixed">Position</label><label><input id="fixed" type="checkbox"> Fixed during optimisation</label><div class="wide" id="why"></div></div>',
    '<button class="btn" type="button" data-hide>Cancel</button><button class="btn primary" type="button" id="saveMeta">Save details</button>',
  );
  makeModal(
    'quickModal',
    'Add a simple object',
    '<div class="d-form"><label for="qname">Name</label><input id="qname" maxlength="100"><label for="qw">Width (m)</label><input id="qw" type="number" min="0.1" max="50" step="0.1"><label for="qd">Depth (m)</label><input id="qd" type="number" min="0.1" max="50" step="0.1"><label for="qqty">Quantity</label><input id="qqty" type="number" min="1" max="50"><label for="qside">Working side</label><select id="qside"><option value="front">Front · 1 m example access space</option><option value="any">Any free side</option></select></div><p class="small muted">Sizes round to the project grid. Custom shape opens the full editor.</p>',
    '<button class="btn" type="button" id="qcustom">Custom shape…</button><button class="btn primary" type="button" id="qadd">Add object</button>',
  );
  makeModal('stackModal', 'Choose an overlapping object', '<div id="stackList"></div>');
  makeModal(
    'changesModal',
    'v8 · Working with drafts',
    '<div id="changes"><h3>Arrange first, check when ready</h3><p>Conflicting drops are allowed by default. Orange outlines and Review identify issues. Nothing is removed by checking. Enable Prevent conflicting drops for stricter editing.</p><h3>Staging</h3><p>New contents auto-place if a checked spot exists; otherwise they wait visibly in staging. Building features wait for manual placement. Put aside keeps an instance; Delete instance removes one; deleting a type removes all its copies.</p><h3>Building openings</h3><p>Doors, windows and roller doors sit directly in walls. They overlay, never erase, the wall. Passage is independent of placement. Snap or rotate to face the approach space inside. Openings remain fixed during optimisation; move them manually for proposed building changes.</p><h3>Select and edit</h3><p>Shift-click for multiple selection. Group keeps a set together during manual dragging. Double-click stacked objects to choose one. Alt bypasses wall/edge snapping. The grid remains the model resolution. Details names an individual unit. Edit offers individual or type-wide changes.</p><h3>Optimisation</h3><p>Movable draft conflicts can be repaired by the search. Fixed conflicts must be resolved first. Choose whether staged contents are included. Fewer-moves is a soft objective, not a guarantee of the minimum possible moves. Grouping is a manual editing aid; the optimiser may rearrange group members.</p><h3>Trustworthy comparisons</h3><p>Draft geometry withholds unreliable walking/space figures. Exported drafts are labelled. A saved Before is not overwritten by previews. Changed model assumptions invalidate walking comparisons. No modelled conflicts is not a safety certification.</p><h3>Recovery</h3><p>Use Save project file for durable backups. Autosave is browser-local. Lessons keep your original project aside and offer recovery after interruption. v8 opens directly in this tab; there is no popup launcher.</p></div>',
  );
  const changes = document.createElement('button');
  changes.className = 'hbtn';
  changes.type = 'button';
  changes.textContent = 'v8 guide';
  changes.onclick = () => showModal('changesModal');
  $('#btnHelp').before(changes);
  const add = document.createElement('button');
  add.className = 'btn';
  add.type = 'button';
  add.textContent = '+ Simple object';
  add.id = 'simple';
  add.onclick = openQuickAdd;
  $('#btnNewObj').before(add);
  $('#btnNewObj').textContent = 'Custom shape…';
  const again = document.createElement('button');
  again.className = 'btn sm';
  again.type = 'button';
  again.id = 'placeAnother';
  again.textContent = 'Place another';
  again.onclick = () => {
    const id = lastPlaced || instById(ui.selected)?.typeId;
    if (!id) return toast('Place or select an object first.');
    const waiting = state.instances.find(i => i.typeId === id && !i.placed);
    if (waiting) startPlacing(id);
    else {
      pushUndo();
      const t = typeById(id);
      t.qty++;
      syncInstances(t, false);
      startPlacing(id);
      refreshAll();
    }
  };
  $('#selTools').appendChild(again);
  $('#review').onclick = openReview;
  $('#warnBtn').onclick = openReview;
  $('#editCurrent').onclick = () => exitPreview(true);
  $('#strict').onchange = e => {
    state.settings.strictDrops = e.target.checked;
    autosave();
  };
  $('#snap').onchange = e => {
    state.settings.snap = e.target.checked;
    autosave();
  };
  $('#includeStaged').onchange = e => {
    state.settings.includeStaged = e.target.checked;
    autosave();
  };
  $('#moveWeight').onchange = e => {
    state.settings.moveWeight = +e.target.value;
    autosave();
  };
  $('#saveMeta').onclick = () => {
    const it = instById($('#metaId').value);
    if (!it) return;
    pushUndo();
    it.label = $('#instanceName').value.trim();
    it.note = $('#instanceNote').value;
    it.pinned = $('#fixed').checked;
    hideModal('metaModal');
    refreshAll();
  };
  $('#qadd').onclick = () => makeQuick(false);
  $('#qcustom').onclick = () => makeQuick(true);
  quick.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const id = ui.selected;
    const actions = {
      rotate: rotateSelected,
      duplicate: duplicateSelected,
      details: () => openDetails(id),
      edit: () => editScope(id),
      fix: () => {
        pushUndo();
        const items = selectedItems().length ? selectedItems() : [instById(id)];
        const on = !items.every(i => i.pinned);
        items.forEach(i => (i.pinned = on));
        refreshAll();
      },
      stage: removeSelected,
      delete: () => deleteItem(id),
      group: groupSelected,
      ungroup: ungroupSelected,
    };
    actions[b.dataset.act]?.();
  });
  cv.addEventListener('dblclick', e => {
    if (ui.mode === 'arrange' && !ui.preview) pickStack(cellAt(e));
  });
  // Dropping onto the staging panel is explicit and never interpreted as a floor position.
  window.addEventListener(
    'pointerup',
    e => {
      if (!ui.drag) return;
      const r = stage.getBoundingClientRect();
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
        ui.drag = null;
        removeSelected();
      }
    },
    true,
  );
  document.addEventListener('keydown', e => {
    if (e.target.matches('input,textarea,select') || $$('.mback').some(e => !e.classList.contains('hidden'))) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      duplicateSelected();
    }
    if (e.key === 'Escape') selection.clear();
  });
  $('#canvasWrap').addEventListener('scroll', () => {
    placeQuickBar();
    if (tut) tutTick();
  });
  $('#placement').onchange = e => {
    if (e.target.value === 'wall') {
      $('#layer').value = 'building';
      $('#defaultFixed').checked = true;
    }
  };
  $('#libDesc').insertAdjacentHTML(
    'afterend',
    '<p class="small muted">Example dimensions and clearances only. Verify against your actual equipment and site requirements.</p>',
  );
}
function addBoxStyles() {
  const s = document.createElement('style');
  s.textContent = `
.ctoolbar,#quick{display:none!important}#box{position:fixed;z-index:38;top:108px;right:14px;width:290px;max-width:calc(100vw - 28px);background:var(--panel);border:1px solid #cbd5e1;border-radius:11px;box-shadow:0 8px 30px #0f172a2e;overflow:hidden}#box.left{left:14px;right:auto}#box.free{left:var(--x);top:var(--y);right:auto}#box.collapsed #body{display:none}#box.collapsed{width:190px}#head{display:flex;align-items:center;gap:6px;padding:8px 9px;background:#1f2937;color:#fff;cursor:move;user-select:none;touch-action:none}#head b{font-size:12px;letter-spacing:.04em}#head .spacer{flex:1}#head button{border:0;background:transparent;color:#d1d5db;padding:2px 5px;cursor:pointer;border-radius:4px}#head button:hover{background:#374151;color:#fff}#body{padding:9px}.tb-row{display:flex;gap:5px;align-items:center;flex-wrap:wrap}.tb-row+.tb-row{margin-top:6px}.tb-row .btn{font-size:12px;padding:5px 7px}.tb-row .btn.on{background:#1f2937;color:#fff}.tb-label{font-size:10.5px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);font-weight:700;margin-bottom:5px}.tb-divider{border:0;border-top:1px dotted #94a3b8;margin:9px 0}.tb-empty,.tb-hint{font-size:11px;color:var(--muted);line-height:1.4}.tb-name{font-size:13px;font-weight:700;flex:1}.tb-warn{font-size:11px;color:#92400e;background:#fef3c7;border:1px solid #f59e0b;border-radius:9px;padding:1px 6px}#dockMenu{position:absolute;right:8px;top:38px;background:#fff;border:1px solid #cbd5e1;border-radius:7px;box-shadow:0 6px 20px #0002;padding:4px;z-index:3}#dockMenu button{display:block;width:100%;border:0;background:none;text-align:left;padding:6px 10px;border-radius:4px;cursor:pointer}#dockMenu button:hover{background:#f1f5f9}@media(max-width:760px){#box{top:auto!important;bottom:34px;right:8px;width:270px;max-height:60vh;overflow:auto}#box.left{left:8px;right:auto}}`;
  document.head.appendChild(s);
}
function saveBoxPlace() {
  const b = $('#box'),
    r = b.getBoundingClientRect(),
    dock = b.classList.contains('free') ? 'free' : b.classList.contains('left') ? 'left' : 'right';
  localStorage.setItem('5s-v81-box', JSON.stringify({ dock, x: Math.round(r.left), y: Math.round(r.top) }));
}
function dockBox(d) {
  const b = $('#box');
  b.className = d === 'left' ? 'left' : d === 'free' ? 'free' : '';
  if (d === 'free') {
    const r = b.getBoundingClientRect();
    b.style.setProperty('--x', Math.max(6, r.left) + 'px');
    b.style.setProperty('--y', Math.max(56, r.top) + 'px');
  }
  saveBoxPlace();
}
function syncViews() {
  const b = $('#box');
  if (!b) return;
  const v = { paths: ui.showPaths, zones: ui.showZones, plan: ui.showPlan, access: ui.showAccess, clear: ui.showClear, grid: ui.showGrid };
  b.querySelectorAll('[data-view]').forEach(x => (x.checked = !!v[x.dataset.view]));
}
function renderSelection() {
  const b = $('#box');
  if (!b || !state) return;
  b.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('on', x.dataset.mode === ui.mode));
  const c = $('#context'),
    its = selectedItems().length ? selectedItems() : [instById(ui.selected)].filter(Boolean);
  if (!its.length || ui.mode !== 'arrange' || ui.preview) {
    c.innerHTML = '<div class="tb-empty">Select an object to show its actions. Shift-click adds to the selection.</div>';
    return;
  }
  const ids = new Set(its.map(i => i.id)),
    n = checkLayout().filter(x => x.ids.some(id => ids.has(id))).length;
  c.innerHTML = `<div class="tb-row"><span class="tb-name">${esc(its.length > 1 ? its.length + ' objects selected' : nameOf(its[0]))}</span>${n ? `<span class="tb-warn">⚠ ${n}</span>` : ''}</div><div class="tb-row"><button class="btn" data-a="rotate">⟳ Rotate</button><button class="btn" data-a="fix">${its.every(i => i.pinned) ? 'Unfix' : 'Fix'}</button><button class="btn" data-a="duplicate">⧉ Duplicate</button><button class="btn" data-a="details">Details</button><button class="btn" data-a="edit">Edit</button></div><div class="tb-row"><button class="btn" data-a="group">Group</button><button class="btn" data-a="ungroup">Ungroup</button><button class="btn" data-a="stage">Put aside</button><button class="btn danger" data-a="delete">Delete instance</button></div><div class="tb-hint">Arrow keys nudge 1 cell; Shift + arrow nudges 5. Blue = selected. Amber = needs attention.</div>`;
  c.querySelectorAll('[data-a]').forEach(
    x =>
      (x.onclick = () => {
        const a = x.dataset.a,
          id = ui.selected;
        if (a === 'rotate') rotateSelected();
        if (a === 'fix') {
          pushUndo();
          const on = !its.every(i => i.pinned);
          its.forEach(i => (i.pinned = on));
          refreshAll();
        }
        if (a === 'duplicate') duplicateSelected();
        if (a === 'details') openDetails(id);
        if (a === 'edit') editScope(id);
        if (a === 'group') groupSelected();
        if (a === 'ungroup') ungroupSelected();
        if (a === 'stage') removeSelected();
        if (a === 'delete') deleteItem(id);
        renderSelection();
      }),
  );
}
function addToolBox() {
  const b = document.createElement('div');
  b.id = 'box';
  b.innerHTML = `<div id="head"><b>LAYOUT TOOLS</b><span class="spacer"></span><button id="dock">Dock</button><button id="reset">↺</button><button id="collapse">−</button></div><div id="dockMenu" class="hidden"><button data-d="left">Dock left</button><button data-d="right">Dock right</button><button data-d="free">Float here</button></div><div id="body"><div class="tb-label">Mode</div><div class="tb-row"><button class="btn" data-mode="arrange">✥ Move objects</button><button class="btn" data-mode="paint">✎ Paint floor</button></div><div class="tb-row"><button class="btn" id="view">👁 View</button><button class="btn" data-z="out">−</button><button class="btn" data-z="fit">Fit</button><button class="btn" data-z="in">+</button></div><div id="viewPanel" class="hidden"><label class="d-check"><input type="checkbox" data-view="paths"> Walking paths</label><label class="d-check"><input type="checkbox" data-view="zones"> Named areas</label><label class="d-check"><input type="checkbox" data-view="plan"> Site plan</label><label class="d-check"><input type="checkbox" data-view="access"> Access spaces</label><label class="d-check"><input type="checkbox" data-view="clear"> Largest clear area</label><label class="d-check"><input type="checkbox" data-view="grid"> Grid</label></div><hr class="tb-divider"><div class="tb-label">Selection</div><div id="context"></div></div>`;
  document.body.appendChild(b);
  const menu = $('#dockMenu');
  $('#dock').onclick = e => {
    e.stopPropagation();
    menu.classList.toggle('hidden');
  };
  menu.querySelectorAll('[data-d]').forEach(
    x =>
      (x.onclick = () => {
        dockBox(x.dataset.d);
        menu.classList.add('hidden');
      }),
  );
  $('#reset').onclick = () => {
    b.style.removeProperty('--x');
    b.style.removeProperty('--y');
    dockBox('right');
  };
  $('#collapse').onclick = () => {
    b.classList.toggle('collapsed');
    $('#collapse').textContent = b.classList.contains('collapsed') ? '+' : '−';
  };
  b.querySelectorAll('[data-mode]').forEach(
    x =>
      (x.onclick = () => {
        if (ui.placing) stopPlacing();
        setMode(x.dataset.mode);
        renderSelection();
      }),
  );
  b.querySelector('[data-z="out"]').onclick = () => zoom(0.8);
  b.querySelector('[data-z="fit"]').onclick = fitZoom;
  b.querySelector('[data-z="in"]').onclick = () => zoom(1.25);
  $('#view').onclick = () => $('#viewPanel').classList.toggle('hidden');
  b.querySelectorAll('[data-view]').forEach(
    x =>
      (x.onchange = () => {
        const k = x.dataset.view;
        if (k === 'paths') ui.showPaths = x.checked;
        if (k === 'zones') ui.showZones = x.checked;
        if (k === 'plan') ui.showPlan = x.checked;
        if (k === 'access') ui.showAccess = x.checked;
        if (k === 'clear') ui.showClear = x.checked;
        if (k === 'grid') ui.showGrid = x.checked;
        markBase();
        renderPlan();
        render();
        syncViews();
      }),
  );
  let drag = null;
  const h = $('#head');
  h.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    const r = b.getBoundingClientRect();
    drag = [e.clientX - r.left, e.clientY - r.top];
    h.setPointerCapture(e.pointerId);
    b.className = 'free';
  });
  h.addEventListener('pointermove', e => {
    if (!drag) return;
    b.style.setProperty('--x', Math.max(6, Math.min(innerWidth - b.offsetWidth - 6, e.clientX - drag[0])) + 'px');
    b.style.setProperty('--y', Math.max(56, Math.min(innerHeight - b.offsetHeight - 30, e.clientY - drag[1])) + 'px');
  });
  h.addEventListener('pointerup', () => {
    drag = null;
    saveBoxPlace();
  });
  try {
    const p = JSON.parse(localStorage.getItem('5s-v81-box'));
    if (p) {
      if (p.dock === 'free') {
        b.className = 'free';
        b.style.setProperty('--x', p.x + 'px');
        b.style.setProperty('--y', p.y + 'px');
      } else b.className = p.dock === 'left' ? 'left' : '';
    }
  } catch (e) {}
  syncViews();
  renderSelection();
}
function nudge(dx, dy) {
  const its = selectedItems().length ? selectedItems() : [instById(ui.selected)].filter(Boolean);
  if (!its.length || ui.mode !== 'arrange' || ui.preview) return false;
  if (state.settings.strictDrops && its.some(i => !canPlace(i.id, i.x + dx, i.y + dy, i.r))) {
    toast('Nudge blocked by Prevent conflicting drops.');
    return true;
  }
  pushUndo();
  its.forEach(i => {
    if (i.placed) {
      i.x += dx;
      i.y += dy;
    }
  });
  ui.lastMoved = Date.now();
  refreshAll();
  return true;
}
document.addEventListener(
  'keydown',
  e => {
    if (e.defaultPrevented || e.target.matches('input,textarea,select') || $$('.mback').some(x => !x.classList.contains('hidden'))) return;
    const d = e.shiftKey ? 5 : 1,
      ds = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
    if (ds && nudge(...ds)) e.preventDefault();
  },
  true,
);
