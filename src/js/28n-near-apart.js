/* ===================== NEAR AND APART, WITH A REASON =====================
   A wish is between two places: a thing (a door is one), a bay or named area, or an area on the traffic plan. It says how much it
   matters, in plain words, and why: "Welding and fuel: keep apart, sparks".
   state.wishes is a list of { id, a, b, want, why }. An end is 'thing:<id>', 'zone:<id>' or 'area:<id>'; `want` is a key of WISH_WANTS;
   `why` is a list of a few words each. Both ends are on the one floor. Nothing here changes what the optimiser looks for. */
const WISH_NEEDS = 8, WISH_MOST = 100, WHY_MOST = 4, WHY_LONG = 60;
// Muther's closeness ratings in plain words. Three are offered; the others are understood when a file has them
const WISH_WANTS = { must: 'Must be near', better: 'Better near', nice: 'Nice to have near', any: 'Does not matter', apart: 'Keep apart' };
const na = { gone: 0 };

const wishes = () => (state && state.wishes) || [];
const thingRef = id => 'thing:' + id, zoneRef = id => 'zone:' + id, areaRef = id => 'area:' + id;
const refKind = ref => ref.slice(0, ref.indexOf(':')), refId = ref => ref.slice(ref.indexOf(':') + 1);
// what an end stands for on this floor, or undefined
function wishEnd(ref, s = state) {
  const id = refId(ref), list = { thing: s.instances, zone: s.zones, area: fullTraffic(s.traffic).areas }[refKind(ref)];
  return list && list.find(o => o.id === id);
}
const wishBetween = (a, b, list = wishes()) => list.find(w => (w.a === a && w.b === b) || (w.a === b && w.b === a));

/* ---------- kept with the layout ---------- */
const wishesSaved = () => (wishes().length ? { wishes: wishes().map(w => ({ id: w.id, a: w.a, b: w.b, want: w.want, why: w.why.slice() })) } : {});
const wishNeeds = o => (o && Array.isArray(o.wishes) && o.wishes.length ? WISH_NEEDS : 0);
const cleanWhy = list => [...new Set((Array.isArray(list) ? list : []).filter(x => typeof x === 'string').map(x => x.replace(/\s+/g, ' ').trim().slice(0, WHY_LONG)).filter(Boolean))].slice(0, WHY_MOST);
// from a file, which may hold anything: only wishes between two places that are there, one for each pair
function readWishes(list, s) {
  const out = [];
  for (const w of Array.isArray(list) ? list.slice(0, 1000) : []) {
    if (out.length >= WISH_MOST) break;
    if (!w || typeof w.a !== 'string' || typeof w.b !== 'string' || w.a === w.b || !Object.hasOwn(WISH_WANTS, w.want)) continue;
    if (!wishEnd(w.a, s) || !wishEnd(w.b, s) || wishBetween(w.a, w.b, out)) continue;
    out.push({ id: typeof w.id === 'string' && w.id ? w.id : uid(), a: w.a, b: w.b, want: w.want, why: cleanWhy(w.why) });
  }
  return out;
}
// those of today that can be said of another floor: for a saved layout that has none of its own
const wishesFor = s => wishes().filter(w => wishEnd(w.a, s) && wishEnd(w.b, s));
// a saved layout with none of its own says nothing about them, as with the traffic plan
const sameWishes = sn => !sn.kept?.wishes || JSON.stringify(inLayout(sn, wishesSaved)) === JSON.stringify(wishesSaved());

// After a change: a wish goes with the place it was about, and is said to have gone
function tidyWishes() {
  if (!state.wishes) return;
  const left = state.wishes.filter(w => wishEnd(w.a) && wishEnd(w.b)), n = state.wishes.length - left.length;
  if (!n) return;
  if (left.length) state.wishes = left; else delete state.wishes;
  na.gone += n;
  setTimeout(() => { if (na.gone) toast(wishesGone().trim() + ' Undo brings back both.'); }, 0);   // unless what took the place away says it
}
function wishesGone() {
  const n = na.gone;
  na.gone = 0;
  return n ? ` ${n === 1 ? 'A near or apart wish' : n + ' near or apart wishes'} about it went too.` : '';
}
/* Copies. `to` says which end became which. A wish between two things copied together is copied with them. One to something else is
   copied only when it says keep apart, as sparks come from the copy too, or when what was copied is no longer here (cut and paste) */
function copyWishes(to, from = wishes()) {
  const more = [];
  for (const w of from) {
    const a = to.get(w.a), b = to.get(w.b);
    if ((!a && !b) || (!(a && b) && w.want !== 'apart' && wishEnd(a ? w.a : w.b))) continue;
    const c = { ...w, id: uid(), a: a || w.a, b: b || w.b, why: w.why.slice() };
    if (wishEnd(c.a) && wishEnd(c.b) && !wishBetween(c.a, c.b) && !wishBetween(c.a, c.b, more)) more.push(c);
  }
  if (more.length) state.wishes = wishes().concat(more).slice(0, WISH_MOST);
}
const wishesAbout = refs => wishes().filter(w => refs.has(w.a) || refs.has(w.b));
