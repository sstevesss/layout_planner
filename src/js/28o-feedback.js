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

/* ---------- the text: the same headings in the same order every time, so that answers can be gathered and counted ---------- */
// as it can go in an email: one kind of line end, and nothing that is not writing
const feedbackWords = t => String(t).replace(/\r\n?|[\u2028\u2029]/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '').replace(/\p{Cs}/gu, '\ufffd').trim();
// what someone typed stands in from the edge, so it can't be taken for a heading
const feedbackSaid = t => { const w = feedbackWords(t || ''); return w ? ['Words:', ...w.split('\n').map(l => '  ' + l)] : ['Words: none']; };
const feedbackDay = d => d.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });
const feedbackSubject = () => `Layout Planner feedback, ${feedbackDay(new Date())}`;
// which build this is: the same for everyone who has the same page (tests/feedback.py works it out from index.html)
let fbBuild = '';
function feedbackBuild() {
  if (fbBuild) return fbBuild;
  const code = document.querySelector('script').textContent;
  let h = 0x811c9dc5;
  for (let i = 0; i < code.length; i++) h = Math.imul(h ^ code.charCodeAt(i), 0x01000193);
  return fbBuild = (h >>> 0).toString(16).padStart(8, '0');
}
function feedbackBrowser(ua = navigator.userAgent) {
  const b = [['Edge', /Edg\w*\/(\d+)/], ['Opera', /OPR\/(\d+)/], ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/], ['Chrome', /(?:Chrome|CriOS)\/(\d+)/], ['Safari', /Version\/(\d+).*Safari/]].find(([, r]) => r.test(ua));
  const on = [['Android', /Android/], ['iPhone or iPad', /iPhone|iPad/], ['Windows', /Windows/], ['Mac', /Mac OS/], ['Linux', /Linux|CrOS/]].find(([, r]) => r.test(ua));
  return `${b ? `${b[0]} ${ua.match(b[1])[1]}` : 'Not known'} on ${on ? on[0] : 'something else'}`;
}
function feedbackText() {
  const out = ['Layout Planner feedback', `Date: ${feedbackDay(new Date())}`, `Questions set: ${FEEDBACK_ASKS.date}`, ''];
  FEEDBACK_ASKS.list.forEach((q, i) => out.push(`${i + 1}. ${q.ask}`, `Ticked: ${(fbGiven.picks[q.id] || []).join('; ') || 'none'}`, ...feedbackSaid(fbGiven.words[q.id]), ''));
  out.push(`${FEEDBACK_ASKS.list.length + 1}. Anything else?`, ...feedbackSaid(fbGiven.more), '',
    'About the app', `Version: ${UNDERSTANDS}, build ${feedbackBuild()}`, `Browser: ${feedbackBrowser()}`, `Screen: ${screen.width} by ${screen.height}, window ${innerWidth} by ${innerHeight}`,
    `View: ${trafficView() ? 'Traffic' : 'Layout'}, ${site.at ? 'inside a building' : 'the whole plan'}, ${state.settings.uiMode === 'advanced' ? 'advanced' : 'simple'} settings`);
  return out.join('\n');
}

/* ---------- the email as a file ----------
   Plain MIME. X-Unsent makes Outlook open it as one still to be sent. All that people type goes in the body, in base64, so none of it can become
   a heading line of the email; mailHeader would stop it as well. */
const MAIL_BIG = 15;   // MB: many work mail systems stop at 20 to 25
const MAIL_LINK_LONG = 1900;   // letters in a mailto link: Windows and some mail programs cut off or refuse longer ones
function base64Lines(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 57) out += btoa(String.fromCharCode(...bytes.subarray(i, i + 57))) + '\r\n';
  return out;
}
const utf8Of = t => new TextEncoder().encode(t);
function mailHeader(name, value) {
  const v = feedbackWords(value).replace(/\s+/g, ' ');
  if (/^[ -~]*$/.test(v) && !v.includes('=?') && name.length + v.length < 74) return `${name}: ${v}\r\n`;
  const parts = [''];   // other letters go in pieces of their own, each a line and none cut through a letter
  for (const c of v) { if (utf8Of(parts[parts.length - 1] + c).length > 39) parts.push(''); parts[parts.length - 1] += c; }
  return `${name}: ${parts.map(p => `=?UTF-8?B?${base64Lines(utf8Of(p)).trim()}?=`).join('\r\n ')}\r\n`;
}
const mailText = text => `Content-Type: text/plain; charset="utf-8"\r\nContent-Transfer-Encoding: base64\r\n\r\n${base64Lines(utf8Of(feedbackWords(text).replace(/\n/g, '\r\n') + '\r\n'))}`;
// `files` go along with it: { name, type, bytes }. Their names are ours, never typed. No line of base64 can look like the line between parts
function feedbackMail(subject, text, files = []) {
  const top = `To: \r\n${mailHeader('Subject', subject)}X-Unsent: 1\r\nMIME-Version: 1.0\r\n`, line = '=_Layout_Planner_part';
  if (!files.length) return top + mailText(text);
  const parts = [mailText(text), ...files.map(f => `Content-Type: ${f.type}; name="${f.name}"\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: attachment; filename="${f.name}"\r\n\r\n${base64Lines(f.bytes)}`)];
  return `${top}Content-Type: multipart/mixed; boundary="${line}"\r\n\r\n${parts.map(p => `--${line}\r\n${p}\r\n`).join('')}--${line}--\r\n`;
}
// the floor that is open, as the sheet under Share draws it, with what is inside its buildings
async function feedbackPicture() {
  const c = composeExport({ sheet: 'layout', routes: hasTraffic(), main: 'current', before: null, title: state.name, say: '', part: null, paths: true, zones: true, grid: true, guides: false, near: true,
    plan: !!state.bg && ui.showPlan, legend: true, clear: false, sizes: false, gaps: false, narrow: true, changes: false, within: true, inside: false });
  const b = await new Promise(done => c.toBlob(done, 'image/png'));
  return { name: 'plan.png', type: 'image/png', bytes: new Uint8Array(await b.arrayBuffer()) };
}
// only what is ticked
async function feedbackFiles() {
  const out = [];
  if ($('#fbPicture').checked) out.push(await feedbackPicture());
  if ($('#fbProject').checked) out.push({ name: 'project.json', type: 'application/json', bytes: utf8Of(JSON.stringify(serializeProject(), null, 1)) });
  return out;
}
async function downloadFeedback() {
  const a = document.createElement('a'), d = new Date();
  let mail;
  $('#fbFile').disabled = true;
  try { mail = feedbackMail(feedbackSubject(), feedbackText(), await feedbackFiles()); }
  catch (e) { return feedbackSays('The picture or the project could not be put in, so nothing was downloaded. Untick them and try again.'); }
  finally { $('#fbFile').disabled = false; }
  const big = mail.length / 1e6;
  a.href = URL.createObjectURL(new Blob([mail], { type: 'message/rfc822' }));
  a.download = `Layout_Planner_feedback_${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.eml`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  feedbackSays(`Downloaded. Open it, put the address you were given in the To line, and send it.${big > MAIL_BIG ? ` It is ${Math.round(big)} MB, which some email programs won’t send. If so, leave out the project file.` : ''}`);
}

/* ---------- the window: the questions, then the email they make ---------- */
function feedbackSays(t) { $('#fbSays').textContent = t; if (t) $('#fbSays').scrollIntoView({ block: 'nearest' }); }
function showFeedbackPage(mail) {
  for (const s of ['#fbPage', '.fbask']) $(`#feedModal ${s}`).classList.toggle('hidden', mail);
  for (const s of ['#fbMail', '.fbsend']) $(`#feedModal ${s}`).classList.toggle('hidden', !mail);
  feedbackSays('');
  if (mail) showFeedbackMail();
  $('#feedModal .mb').scrollTop = 0;
  $('#feedModal .modal').focus({ preventScroll: true });
}
function showFeedbackMail() {
  const text = feedbackText(), link = `mailto:?subject=${encodeURIComponent(feedbackSubject())}&body=${encodeURIComponent(text.replace(/\n/g, '\r\n'))}`, fits = link.length <= MAIL_LINK_LONG;
  $('#fbText').textContent = text;
  $('#fbLink').classList.toggle('hidden', !fits);
  if (fits) $('#fbLink').href = link; else $('#fbLink').removeAttribute('href');
  $('#fbOther').textContent = fits ? 'Copy it and paste it into a new email, or let this start one in your usual email program.' : 'Copy it, start a new email and paste it in.';
  if ($('#fbPicture').checked || $('#fbProject').checked) $('#fbOther').textContent += ' What you ticked above only goes with the download.';
}
function openFeedback() {
  showFeedbackAsks();
  $('#fbPicture').checked = $('#fbProject').checked = false;   // asked afresh each time
  openModal('#feedModal');
  showFeedbackPage(false);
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
  $('#fbNext').onclick = () => { keepFeedback(); showFeedbackPage(true); };
  $('#fbBack').onclick = () => showFeedbackPage(false);
  $('#fbFile').onclick = downloadFeedback;
  $('#fbPicture').onchange = $('#fbProject').onchange = () => { feedbackSays(''); showFeedbackMail(); };
  $('#fbCopy').onclick = async () => feedbackSays(await copyWords(feedbackText()) ? 'Copied. Paste it into a new email, to the address you were given.' : 'This browser won’t let it be copied. Choose the words above with the mouse and copy them.');
}
wireFeedback();
