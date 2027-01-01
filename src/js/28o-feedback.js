/* ===================== SEND FEEDBACK =====================
   Menu, Send feedback: a few questions, then an email ready to send. Nothing is sent from here and no address is kept here: the person puts in
   the one they were given. To ask something else, change FEEDBACK_ASKS and its date; an answer stays with its question's `id`, so give a new
   question a new one. `picks` are the easy choices, any number of them, or one only with `one`. */
const FEEDBACK_ASKS = {
  date: '1 January 2027',
  list: [
    { id: 'trying', ask: 'What were you trying to do, and where did you get stuck?', one: true, picks: ['It went well', 'I got there in the end', 'I gave up'], words: 'Such as: put the hoist beside the door, but it kept jumping away' },
    { id: 'machines', ask: 'Which machines come in, and with what fitted?', picks: ['Excavator', 'Loader or backhoe', 'Skid steer', 'Forklift or telehandler', 'Truck', 'Trailer', 'Ute or van'], words: 'Such as: excavators with the rock breaker still on' },
    { id: 'apart', ask: 'What must never stand side by side?', picks: ['Hot work and fuel or gas', 'Battery charging and sparks', 'Clean work and dusty work', 'People and moving machines'], words: 'Anything else that must be kept apart' },
    { id: 'blocks', ask: 'What blocks a bay most?', picks: ['A machine waiting for parts', 'Pallets and deliveries', 'Tools and stands left out', 'Parked vehicles', 'Hoses and leads', 'Scrap and rubbish'], words: 'What it is, and how long it stays' },
    { id: 'boss', ask: 'What does the boss ask before saying yes?', picks: ['What it costs', 'How long it takes', 'Is it safe', 'What work stops meanwhile', 'What it saves'], words: 'In their words, if you remember' }
  ]
};
const FEEDBACK_KEY = '5s-layout-feedback', FEEDBACK_LONG = 4000;   // sessionStorage: what was typed, for this tab only
let fbGiven = { picks: {}, words: {}, more: '' };

function readFeedback() {
  try {
    const o = JSON.parse(sessionStorage.getItem(FEEDBACK_KEY)) || {}, text = v => (typeof v === 'string' ? v.slice(0, FEEDBACK_LONG) : '');
    for (const q of FEEDBACK_ASKS.list) {
      fbGiven.picks[q.id] = q.picks.filter(c => Array.isArray(o.picks?.[q.id]) && o.picks[q.id].includes(c));
      fbGiven.words[q.id] = text(o.words?.[q.id]);
    }
    fbGiven.more = text(o.more);
  } catch (e) {}
}
// what is in the window, kept as it is typed so that shutting it loses nothing
function keepFeedback() {
  $$('#fbAsks fieldset').forEach(f => {
    fbGiven.picks[f.dataset.ask] = [...f.querySelectorAll('input:checked')].map(i => i.value);
    fbGiven.words[f.dataset.ask] = f.querySelector('textarea').value;
  });
  fbGiven.more = $('#fbMore').value;
  try { sessionStorage.setItem(FEEDBACK_KEY, JSON.stringify(fbGiven)); } catch (e) {}
}
function showFeedbackAsks() {
  $('#fbAsks').innerHTML = FEEDBACK_ASKS.list.map(q => `<fieldset data-ask="${q.id}"><legend>${esc(q.ask)}</legend>
    <div class="fbpicks">${q.picks.map(c => `<label><input type="checkbox" value="${esc(c)}"${(fbGiven.picks[q.id] || []).includes(c) ? ' checked' : ''}>${esc(c)}</label>`).join('')}</div>
    <textarea rows="2" maxlength="${FEEDBACK_LONG}" aria-label="${esc(q.ask)} In your words" placeholder="${esc(q.words)}"></textarea></fieldset>`).join('');
  $$('#fbAsks fieldset').forEach(f => { f.querySelector('textarea').value = fbGiven.words[f.dataset.ask] || ''; });
  $('#fbMore').value = fbGiven.more;
}
function openFeedback() {
  showFeedbackAsks();
  openModal('#feedModal');
  $('#feedModal .mb').scrollTop = 0;
}

function wireFeedback() {
  readFeedback();
  $('#menuFeedback').addEventListener('click', openFeedback);
  $('#fbMore').maxLength = FEEDBACK_LONG;
  $('#fbPage').addEventListener('input', e => {
    const f = e.target.closest('fieldset'), q = f && FEEDBACK_ASKS.list.find(a => a.id === f.dataset.ask);
    if (q?.one && e.target.checked) f.querySelectorAll('input').forEach(i => { i.checked = i === e.target; });
    keepFeedback();
  });
  $('#fbClear').onclick = async () => {
    if (!await ask('Clear everything you ticked and typed here?', { title: 'Clear your answers?', okText: 'Clear' })) return;
    fbGiven = { picks: {}, words: {}, more: '' };
    showFeedbackAsks(); keepFeedback();
  };
}
wireFeedback();
