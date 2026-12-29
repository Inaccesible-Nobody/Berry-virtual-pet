import { listMics, record } from './mic.js';
import { createVoice } from './say.js';
const api = window.pet, $ = (id) => document.getElementById(id);
let st = await api.invoke('status');
const ATTITUDE = ['Polite', 'Mildly sassy', 'Sarcastic', 'Savage'];
let savedTimer, gone = []; // gone: reminders removed on this visit
async function save(patch) { render(await api.invoke('save', patch)); $('saved').textContent = 'Saved'; clearTimeout(savedTimer); savedTimer = setTimeout(() => { $('saved').textContent = ''; }, 1500); }

function tab(id) {
  if (id !== 'reminders' && gone.length) { gone = []; api.invoke('reminders').then(showReminders); }
  document.querySelectorAll('section').forEach((s) => s.classList.toggle('on', s.id === id));
  document.querySelectorAll('nav button').forEach((b) => (b.dataset.tab === id ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
}
document.querySelectorAll('nav button').forEach((b) => b.addEventListener('click', () => tab(b.dataset.tab)));

const fields = document.querySelectorAll('[data-key]');
fields.forEach((f) => f.addEventListener('change', () => save({ [f.dataset.key]: f.type === 'checkbox' ? f.checked : f.value })));
document.querySelector('[data-key=roastLevel]').addEventListener('input', (e) => { $('roastText').textContent = ATTITUDE[e.target.value]; });

function render(s) {
  st = s; const c = s.settings;
  document.title = `${c.name} settings`;
  fields.forEach((f) => { if (f !== document.activeElement || f.type === 'checkbox') f.type === 'checkbox' ? (f.checked = c[f.dataset.key]) : (f.value = c[f.dataset.key]); });
  $('roastText').textContent = ATTITUDE[c.roastLevel];
  for (const k of ['hotkey', 'typeKey']) { $(k).value = c[k].replace('Control', 'Ctrl').replaceAll('+', ' + ') || 'None'; $(k + 'Text').textContent = s[k + 'Ok'] ? 'Click the box, then press keys. Backspace clears it.' : 'This shortcut is already in use. Pick a different one.'; }
  $('roomState').textContent = s.roomConnected ? 'Connected. The room wallpaper is running.' : 'Not connected yet.';
  $('redirect').textContent = s.redirect;
  $('spState').textContent = s.spotifyConnected ? 'Connected. Ask for any song.' : 'Not connected. Song requests open in Spotify search until you connect.';
  $('spOff').hidden = !s.spotifyConnected; $('spConnect').textContent = s.spotifyConnected ? 'Reconnect' : 'Connect Spotify';
}

async function mics() {
  const sel = $('mic'); sel.replaceChildren(new Option('Automatic', 'auto'));
  for (const m of await listMics()) sel.add(new Option(m.label || 'Microphone', m.deviceId));
  sel.value = st.settings.micId; if (sel.selectedIndex < 0) sel.value = 'auto';
}
$('mic').addEventListener('change', (e) => save({ micId: e.target.value }));
navigator.mediaDevices.addEventListener('devicechange', mics);
$('test').addEventListener('click', async () => {
  $('test').disabled = true; $('testText').textContent = 'Listening…';
  try { const a = await record({ micId: $('mic').value, signal: new AbortController().signal, onLevel: (l) => { $('level').value = l; } }); $('testText').textContent = a ? 'Heard you clearly.' : "Didn't hear anything. Try another microphone."; }
  catch { $('testText').textContent = "Couldn't open this microphone."; }
  $('test').disabled = false; mics();
});
const speaker = createVoice({ api, cfg: () => st.settings, onAmp: () => {}, onTalk: () => {} });
const TRY = ["I can't do this anymore. You keep working, I'm going to go take a rest.", 'Two hours straight. Touch some grass, have some coffee.', 'You called? I was having the best day of my life.', "Bold words from someone who needs a penguin to open Chrome."]; let tryNo = 0;
function voices() {
  const sel = $('ttsVoice'); sel.replaceChildren();
  const group = (label, list) => { if (!list.length) return; const g = document.createElement('optgroup'); g.label = label; list.forEach(([v, n]) => g.append(new Option(n, v))); sel.append(g); };
  group('Natural', st.voices); group('Windows (robotic)', speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en')).map((v) => ['windows:' + v.name, v.name.replace('Microsoft ', '')]));
  sel.value = st.settings.voice; if (sel.selectedIndex < 0) sel.selectedIndex = 0;
}
speechSynthesis.addEventListener('voiceschanged', voices);
async function preview() { speaker.stop(); $('previewText').textContent = 'Warming up…'; const line = TRY[tryNo++ % TRY.length]; setTimeout(() => { $('previewText').textContent = `“${line}”`; }, 400); await speaker.speak(line); }
$('preview').addEventListener('click', preview);
$('ttsVoice').addEventListener('change', async (e) => { await save({ voice: e.target.value }); preview(); });
$('saveRoom').addEventListener('click', async () => { $('saveRoom').disabled = true; $('roomError').textContent = ''; const r = await api.invoke('save-room'); $('saveRoom').disabled = false; if (r.error) $('roomError').textContent = r.error; else $('saved').textContent = 'Saved to Downloads'; });

let sure; // the first click asks, the second one quits
$('quit').addEventListener('click', () => { if (sure) return api.send('quit'); $('quit').textContent = 'Yes, quit'; sure = setTimeout(() => { sure = null; $('quit').textContent = 'Quit'; }, 4000); });

for (const id of ['hotkey', 'typeKey']) $(id).addEventListener('keydown', (e) => {
  if (e.key === 'Tab') return; e.preventDefault();
  if (e.key === 'Backspace') return save({ [id]: '' });
  const key = e.code === 'Space' ? 'Space' : /^Key[A-Z]$/.test(e.code) ? e.code[3] : /^Digit\d$/.test(e.code) ? e.code[5] : /^F\d+$/.test(e.code) ? e.code : null;
  const mods = [e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift'].filter(Boolean);
  if (key && (mods.length || key[0] === 'F' && key.length > 1)) save({ [id]: [...mods, key].join('+') });
});

$('spDash').addEventListener('click', () => api.send('open-dashboard'));
$('spOff').addEventListener('click', async () => render(await api.invoke('spotify', 'disconnect')));
$('spConnect').addEventListener('click', async () => {
  $('spError').textContent = ''; $('spConnect').disabled = true; $('spState').textContent = 'Finish signing in using your browser…';
  await api.invoke('save', { spotifyClientId: document.querySelector('[data-key=spotifyClientId]').value });
  const s = await api.invoke('spotify', 'connect'); render(s); $('spError').textContent = s.error || ''; $('spConnect').disabled = false;
});

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const field = (text, input, cls = '') => el('label', { className: cls }, text, input);
function contact(c = { name: '', phone: '' }) {
  const n = el('input', { value: c.name }), p = el('input', { value: c.phone, placeholder: '91 98765 43210' });
  const box = el('div', { className: 'item' }, field('Name', n), field('Number with country code', p), el('button', { textContent: 'Remove', onclick: () => { box.remove(); saveContacts(); } }));
  box.read = () => ({ name: n.value, phone: p.value }); n.onchange = p.onchange = saveContacts; $('contactList').append(box); return n;
}
const saveContacts = () => save({ contacts: [...$('contactList').children].map((x) => x.read()) });
function routine(r = { name: '', phrase: '', steps: [], background: false }) {
  const n = el('input', { value: r.name }), p = el('input', { value: r.phrase, placeholder: 'work mode' }), s = el('textarea', { value: r.steps.join('\n'), placeholder: 'Figma\nChrome\nhttps://mail.google.com' }), b = el('input', { type: 'checkbox', checked: r.background });
  const box = el('div', { className: 'item routine' }, field('Name', n), field('When I say', p), el('button', { textContent: 'Remove', onclick: () => { box.remove(); saveRoutines(); } }), field('Open these', s, 'wide'), el('label', { className: 'check' }, b, 'Open minimized in the background'));
  box.read = () => ({ name: n.value, phrase: p.value, steps: s.value.split('\n'), background: b.checked }); [n, p, s, b].forEach((i) => { i.onchange = saveRoutines; }); $('routineList').append(box); return n;
}
const saveRoutines = () => save({ routines: [...$('routineList').children].map((x) => x.read()) });
$('addContact').addEventListener('click', () => contact().focus()); $('addRoutine').addEventListener('click', () => routine().focus());

// Removing is instant, and Undo stays on the row until you leave the page.
function showReminders(list) {
  const rows = [...list, ...gone.filter((g) => !list.some((r) => r.key === g.key)).map((g) => ({ ...g, off: true }))].sort((a, b) => Number(a.key.split('|')[0]) - Number(b.key.split('|')[0]));
  $('noReminders').hidden = rows.length > 0;
  $('reminderList').replaceChildren(...rows.map((r) => {
    const act = async () => { const id = r.off ? 'undo' : 'remove'; gone = gone.filter((g) => g.key !== r.key); if (!r.off) gone.push(r); showReminders(await api.invoke('reminders', id, r.key)); [...$('reminderList').children].find((x) => x.dataset.key === r.key)?.querySelector('button').focus(); };
    const row = el('div', { className: 'row' + (r.off ? ' off' : '') }, el('span', {}, r.label, el('small', { textContent: r.off ? 'Removed' : r.when[0].toUpperCase() + r.when.slice(1) + (r.timer ? ' (timer)' : '') })), el('button', { textContent: r.off ? 'Undo' : 'Remove', ariaLabel: `${r.off ? 'Undo removing' : 'Remove'} ${r.label}`, onclick: act }));
    row.dataset.key = r.key; return row;
  }));
}
api.on('reminders', showReminders); api.on('tab', (id) => { if ($(id)) tab(id); });

render(st); st.settings.contacts.forEach(contact); st.settings.routines.forEach(routine);
tab(location.hash === '#reminders' ? 'reminders' : 'general'); showReminders(await api.invoke('reminders')); mics(); voices(); api.on('settings', render);
