/* ===================== SMALL AND NARROW SCREENS =====================
   What the bars do when they are short of room, and what is said to someone with no keyboard. Nothing in a bar may be cut off
   or lie over something else. fitBars() measures the bar along the bottom and gives up what matters least, one step at a time.
   It measures instead of going by the width of the screen, as names differ in length and lettering is wider on some computers. */
const BAR_STEPS = ['lean', 'trim', 'spare', 'quiet', 'slim', 'bare', 'least'];   // style.css has what each one leaves out, under .bar-lean and so on
// no keyboard to speak of: a phone, or a screen that is only touched
const noKeys = () => onPhone() || matchMedia('(hover:none)').matches;

// words that name a key, as they are said to someone who has none
function touchWords(words) {
  if (!noKeys()) return words;
  return String(words).replace(/ ?\bR turns it(, Esc (puts it back|stops))?\.?/g, '').replace(/ ?\bEsc (stops|puts it back|leaves it out|leaves it where it was)\.?/g, '').replace(/ ?Type a number for an exact length\./g, '')
    .replace(/\bEnter or double-click\b/g, 'A double tap').replace(/\b([Dd]ouble-)?([Cc])lick\b/g, (all, two, c) => (two || '') + (c === 'C' && !two ? 'Tap' : 'tap')).trim();
}
function touchHints() {
  if (!noKeys()) return;
  for (const h of $$('#selTools .hint, #mSay:not(.got)')) {
    const walk = document.createTreeWalker(h, NodeFilter.SHOW_TEXT), all = [];
    while (walk.nextNode()) if (!walk.currentNode.parentElement.closest('b')) all.push(walk.currentNode);   // not the names of things
    for (const n of all) { const to = touchWords(n.data); if (to !== n.data.trim()) n.data = to; }
  }
}

/* ---------- a thing in the hand ---------- */
function turnPlacing() {
  const p = ui.placing;
  if (!p) return;
  if (p.place || p.set) turnHeld();
  else {
    const t = typeById(p.typeId);
    p.r = (p.r + 1) % getRots(t).length;
    if (p.cell) {
      const by = ghostFor(p.id, p.cell, p.r), gp = t.placement === 'wall' ? snapDraft(p.id, by.x, by.y, p.r) : ghostFor(p.id, p.cell, p.r, p.at);
      if (gp.r !== undefined) p.r = gp.r;
      Object.assign(p, onDrawing(instById(p.id), gp.x, gp.y, p.r));
      p.ok = fitsHere(p.id, p.x, p.y, p.r);
    }
    render();
  }
}
// the bar while something waits to be put down. With no keyboard, turning it and putting it back are buttons
function placingBar(el) {
  const p = ui.placing, t = typeById(p.typeId), wall = !p.set && t?.placement === 'wall', name = `<b>${esc(p.set ? p.set.name : t?.name || 'it')}</b>`;
  if (!noKeys()) { el.innerHTML = `<span class="hint">Click ${wall ? wallWord(t) : 'the floor'} to ${p.set ? 'put down' : 'place'} ${name}. <kbd>R</kbd> turns it, <kbd>Esc</kbd> stops.</span>`; return; }
  const deg = p.set ? p.deg : p.r * 90, turns = !wall && (p.set || getRots(t).length > 1);
  const button = (k, i, words) => `<button class="b" type="button" data-hold="${k}">${icon(i)}<span>${words}</span></button>`;
  el.innerHTML = `<span class="hint">Tap ${wall ? wallWord(t) : 'the floor'} to place ${name}${deg ? `, turned ${deg}°` : ''}</span>` + (turns ? button('turn', 'rotate', 'Turn') : '') + button('stop', 'x', 'Put back');
}

/* ---------- the bar along the bottom ---------- */
function fitBars() {
  const b = document.body.classList, bar = $('#toolbar'), tools = $('#selTools'), say = $('#mSay');
  if (!state) return;
  touchHints();
  b.remove(...BAR_STEPS.map(s => 'bar-' + s));
  const cut = e => e && e.clientHeight > 0 && (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1);
  const full = () => bar.offsetWidth && (bar.scrollWidth > bar.clientWidth + 1 || tools.scrollWidth > tools.clientWidth + 1 || [...tools.querySelectorAll('.hint, #mSay')].some(cut));
  for (const s of BAR_STEPS) { if (!full()) return; b.add('bar-' + s); }
  // the two names are beside it already: the distance alone
  if (say?.classList.contains('got') && cut(say)) { const at = say.textContent.lastIndexOf(': '); if (at > 0) { say.title = say.textContent; say.textContent = say.textContent.slice(at + 2); } }
}

/* ---------- the tools along the bottom of a phone: a soft edge where there are more ---------- */
function stripEdges() {
  const s = $('#strip'), more = s.scrollWidth - s.clientWidth;
  s.classList.toggle('more-left', more > 2 && s.scrollLeft > 2);
  s.classList.toggle('more-right', more > 2 && s.scrollLeft < more - 2);
}
function wireSmallScreens() {
  const s = $('#strip'), soon = onceDrawn(stripEdges);
  s.addEventListener('scroll', soon, { passive: true });
  new ResizeObserver(soon).observe(s);
  new MutationObserver(soon).observe($('#trafficTools'), { attributes: true, attributeFilter: ['class'] });
  $('#selTools').addEventListener('click', e => {
    const k = e.target.closest('[data-hold]')?.dataset.hold;
    if (k === 'turn' && ui.placing) { turnPlacing(); updateSelTools(); } else if (k === 'turn' && moving()) turnBuilding(mv.turn + 90);
    else if (k === 'stop') { if (moving()) stopMoving(); else if (ui.placing) stopPlacing(); }
  });
}
wireSmallScreens();
