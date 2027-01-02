/* ===================== APP / UI ===================== */
'use strict';
const core = CORE();
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const icon = n => `<svg class="ic"><use href="#i-${n}"/></svg>`;
const APP_ID = '5S Layout Planner', FILE_VERSION = 4, LS_KEY = '5s-layout-planner-autosave-v1';
// A project may carry a whole number `needs`: what a version has to understand to open it and lose nothing. No `needs` is 0.
// 1: true positions beside the squares (02d-true-place.js). 2: things at any angle (02e-angles.js). 3: turned buildings (24d-turned.js). 4: any area turned. 6: fences (20c-wall-lines.js). 7: walkways as lines (20e-paths.js). 5: buildings of other shapes (24f-shapes.js). 8: kinds of truck added in January 2027 (24b-traffic-data.js), near and apart (28n-near-apart.js). 9: markup (03c-markup.js). 10: ground (03d-ground.js). Raise UNDERSTANDS with whatever starts to write a higher number
// for whatever watches sizes: once the page has settled, not in the middle of it, or the browser complains of a loop
const onceDrawn = fn => { let due = 0; return () => { due = due || requestAnimationFrame(() => { due = 0; fn(); }); }; };
const UNDERSTANDS = 10, NEWER_SAYS = 'Made with a newer version. Update to open it.';
const tooNew = n => n !== undefined && n !== null && !(+n <= UNDERSTANDS);
const newerThanThis = o => !!o && (tooNew(o.needs) || (Array.isArray(o.places) ? o.places : []).some(p => (Array.isArray(p?.storeys) ? p.storeys : []).some(f => tooNew(f?.floor?.needs))));
const EFFORT = {
  quick: { iters: 15000, restarts: 3, polish: 120 },
  standard: { iters: 50000, restarts: 4, polish: 300 },
  thorough: { iters: 120000, restarts: 6, polish: 500 }
};
const OBJ_COLOURS = ['#4f86c6', '#e07a5f', '#81b29a', '#9b72cf', '#f2a541', '#3d9eaa', '#c75d8e', '#8d7b68', '#5c6bc0', '#6ab04c'];
const JOB_COLOURS = ['#e11d48', '#2563eb', '#059669', '#d97706', '#7c3aed', '#0891b2', '#db2777', '#65a30d'];
const ZONE_COLOURS = ['#0ea5e9', '#22c55e', '#a855f7', '#f97316', '#ec4899', '#14b8a6', '#eab308', '#6366f1'];
const CELL_NAMES = ['Outside', 'Floor', 'Wall / blocked', 'Keep clear', 'Green walkway'];
const PAINT_NAMES = ['Erase (outside)', 'Floor', 'Wall / blocked', 'Keep clear', 'Green walkway'];
// Walkway rule levels: cost multiplier for a step taken off a green walkway
const WALK_LEVELS = [
  { name: 'Visual only', mult: 1, note: 'Walkways are shown and reported, but don’t change the paths.' },
  { name: 'Relaxed (workshop)', mult: 1.25, note: 'Paths use walkways when it costs little extra walking.' },
  { name: 'Prefer walkways', mult: 1.5, note: 'Paths go a bit out of their way to stay on walkways.' },
  { name: 'Strong preference', mult: 2, note: 'Paths take a clear detour to stay on walkways.' },
  { name: 'Very strong', mult: 4, note: 'Paths only leave walkways when there’s no sensible walkway route.' },
  { name: 'Mandatory (forklift yard)', mult: 10, note: 'Paths only leave walkways for the last stretch to a working space. Off-walkway metres are reported as exposure.' }
];
const GOALS = { auto: 'Auto', walk: 'Minimise walking', balanced: 'Balanced', space: 'Maximise open space' };
const FILL_CAP = 200;
const MAX_ZONES = 35;
const WHY = {
  bounds: 'it goes off the edge of the canvas',
  floor: 'part of it is not on open floor',
  overlap: 'it overlaps another object',
  wall: 'its wall side isn’t flush against a wall',
  zone: 'it has to stay inside its bay',
  access: 'it would block a working space',
  danger: 'an exclusion zone is in the way',
  room: 'there is not the space to keep clear around it'
};
const uid = () => Math.random().toString(36).slice(2, 10);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtM = v => (v >= 100 ? Math.round(v).toLocaleString() : (Math.round(v * 10) / 10).toLocaleString());
let state = null;
let lastStarterMessage = '', starterFor = '';
const STARTER_LIMIT = 5;
const ui = {
  mode: 'paint', paintVal: 1, paintShape: 'brush', brush: 1, px: 16,
  showPaths: false, showZones: true, showAccess: false, showSpaces: true, showRoom: false, showWalk: true, showKeep: true, showDanger: true, showNarrow: true, showGrid: true, showGuides: true, showMarks: true, showGround: true, groundShow: 45, showNear: false,
  showPlan: true, selected: null, hoverId: null, drag: null, placing: null, painting: null, rect: null,
  preview: null, results: null, worker: null, lastEval: null, baseVer: 0,
  bgTool: null, calPts: [], calMouse: null, bgDrag: null, bgImg: null, bgSrc: null, snapStats: {}, currentTotal: null,
  showRoofs: true, showInside: true, showClear: false, flash: null, addNote: null, none: null, effortOnce: null, current: null, step: 1, view: 'layout', tstep: 2, wantView: null, askedBefore: false, lastApplied: 0, lastMoved: 0
};
const AISLES = [0, 0.5, 0.6, 0.75, 0.9, 1, 1.2, 1.5, 1.8, 2, 2.5, 3];
