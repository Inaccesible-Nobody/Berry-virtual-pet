const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { understand } = require('../src/commands'), { stamp, sayWhen } = require('../src/when'), { Brain } = require('../src/brain'), { Timers } = require('../src/timers'), { Actions } = require('../src/actions'), { Settings } = require('../src/settings');
const now = new Date(2026, 11, 30, 13, 0); // Wednesday 30 December 2026, 1 pm
const at = (y, m, d, h, min = 0) => +new Date(y, m - 1, d, h, min), u = (t) => understand(t, { name: 'Berry', now, contacts: [], routines: [] });
const L = 'plan phase 2';
test('dated reminders', () => {
  for (const [t, label, when] of [['Remind me to plan phase 2 tomorrow at 5 p.m.', L, at(2026, 12, 31, 17)], ['remind me tomorrow at 5 to plan phase 2', L, at(2026, 12, 31, 17)], ['Tomorrow at 5 PM, remind me to plan phase 2', L, at(2026, 12, 31, 17)], ['Remind me on January 5th at 10:30 a.m. to plan phase 2', L, at(2027, 1, 5, 10, 30)],
    ['remind me to plan phase 2 on 5 January 2027 at 9', L, at(2027, 1, 5, 9)], ['remind me to plan phase 2 on 5 January 10 am', L, at(2027, 1, 5, 10)], ['remind me to plan phase 2 January 5 at noon', L, at(2027, 1, 5, 12)], ['Remind me about the client call on Friday at 3', 'the client call', at(2027, 1, 1, 15)], ['remind me to stretch at 9', 'stretch', at(2026, 12, 30, 21)], ['remind me to stretch at 11 am', 'stretch', at(2026, 12, 31, 11)],
    ['remind me to call mom tonight', 'call mom', at(2026, 12, 30, 21)], ['remind me to call mom tonight at 8', 'call mom', at(2026, 12, 30, 20)], ['remind me next Monday morning to send invoices', 'send invoices', at(2027, 1, 4, 9)], ['remind me to pay rent in 3 days at half past 6 in the evening', 'pay rent', at(2027, 1, 2, 18, 30)], ['remind me to pay rent on 5/1 at 17:45', 'pay rent', at(2027, 1, 5, 17, 45)],
    ['Add a task to plan phase 2 on Saturday at 4 PM', L, at(2027, 1, 2, 16)], ['add plan phase 2 to my tasks for tomorrow at 6 pm', L, at(2026, 12, 31, 18)], ['schedule a client meeting for the day after tomorrow at 11', 'a client meeting', at(2027, 1, 1, 11)], ['set a reminder for tomorrow at 7 a.m. to go running', 'go running', at(2026, 12, 31, 7)], ['okay fine, remind me to plan phase 2 tomorrow at 5 pm', L, at(2026, 12, 31, 17)], ['remind me tomorrow at 5 pm to search on google', 'search on google', at(2026, 12, 31, 17)], ['remind me on Wednesday at 9 am to plan phase 2', L, at(2027, 1, 6, 9)]]) {
    const r = u(t); assert.equal(r.intent, 'plan.add', t); assert.equal(r.label, label, t); assert.ok(!r.google, t); assert.ok(r.when, t); assert.equal(new Date(stamp(r.when.day, r.when.minutes)).toString(), new Date(when).toString(), t);
  }
  const d = u('remind me to plan phase 2 on Friday'); assert.equal(d.when.timed, false); assert.equal(u('remind me to plan phase 2').when, null); assert.equal(u('remind me to drink water every day at 9').intent, 'plan.repeat');
  assert.deepEqual([u('remind me to call Raj in an hour').seconds, u('remind me to call Raj in an hour').label], [3600, 'call Raj']);
});
test('schedule questions and cancelling', () => {
  for (const t of ["What's my schedule?", 'what are my upcoming tasks', 'do I have any upcoming tasks', 'What do I have tomorrow?', 'show me my tasks', 'what do I have to do today', 'am I free on Friday', "what's coming up", 'tell me my schedule', 'any reminders']) assert.equal(u(t).intent, 'plan.list', t);
  assert.equal(+u('what do I have tomorrow').day, at(2026, 12, 31, 0)); assert.equal(u("what's my schedule").day, null); assert.equal(u('what is my schedule this week').week, true);
  assert.deepEqual(u('cancel the reminder to plan phase 2'), { intent: 'plan.cancel', all: false, what: L }); assert.equal(u('remove plan phase 2 from my tasks').what, L); assert.equal(u('cancel all my reminders').all, true);
  for (const [t, i] of [['cancel the timer', 'timer.cancel'], ['remind me to cancel the timer tomorrow at 5 pm', 'plan.add'], ['open google calendar', 'open'], ['open my calendar', 'open'], ["what's the time", 'chat.time'], ['what is a schedule', 'question']]) assert.equal(u(t).intent, i, t);
});
test('many ways to ask for and delete reminders', () => {
  for (const t of ['list all reminders', 'tell me all the reminders', 'which reminders are stored', 'how many reminders do I have', 'do I have any reminders', 'could you show me the reminders', 'I want to see my reminders', 'what did I ask you to remind me', 'what have you saved', 'what do you have to remind me about', 'reminders', 'my reminders', 'remind me what I have to do', 'what is on my list', 'okay, list out my reminders', 'can you list them out, my reminders please', 'are there any reminders for tomorrow']) assert.equal(u(t).intent, 'plan.list', t);
  assert.equal(u('open my reminders').intent, 'plan.open'); assert.equal(u('open to do').intent, 'open');
  for (const [t, what] of [['delete a reminder', null], ['I would like to delete some reminders', null], ['delete some of my reminders', null], ['delete my reminders', null], ['delete the first and second reminder', 'first and second'], ['remove the reminder for tomorrow', 'tomorrow'], ["don't remind me about rent", 'rent'], ['stop reminding me to pay rent', 'pay rent'], ['can you please delete the rent reminder', 'rent']]) { const r = u(t); assert.equal(r.intent, 'plan.cancel', t); assert.equal(r.what, what, t); assert.equal(r.all, false, t); }
  for (const t of ['delete all reminders', 'clear my reminders', 'I want to delete all my reminders']) assert.equal(u(t).all, true, t);
  assert.equal(u('remind me to send reminders tomorrow at 5 pm').intent, 'plan.add');
});
test('delete by number, name, day or several at once', async (t) => {
  const { brain, timers } = setup(t), day = (n, h) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(h, 0, 0, 0); return +d; }, fill = () => { timers.clear(); timers.addAt(day(1, 17), 'Pay rent', true); timers.addAt(day(2, 10), 'Do math', true); timers.addAt(day(3, 9), 'Call Mom', true); timers.add(600, null, false); }, left = () => timers.reminders().map((x) => x.label);
  const cut = async (...says) => { fill(); let r; for (const s of says) r = await brain.handle(s); return [left(), r.text]; };
  let r = (fill(), await brain.handle('I would like to delete some reminders')); assert.ok(r.listen); assert.match(r.text, /1, Pay rent.*2, Do math.*3, Call Mom/);
  assert.deepEqual((await cut('delete a reminder', 'the second one', 'yes'))[0], ['Pay rent', 'Call Mom']); assert.deepEqual((await cut('delete a reminder', 'one and three', 'yes'))[0], ['Do math']); assert.deepEqual((await cut('delete the math reminder', 'yes'))[0], ['Pay rent', 'Call Mom']); assert.deepEqual((await cut('delete a reminder', 'number 2', 'no'))[0].length, 3);
  assert.deepEqual((await cut('remove the reminder for tomorrow', 'yes'))[0], ['Do math', 'Call Mom']); assert.deepEqual((await cut('delete the 5 pm reminder', 'yes'))[0], ['Do math', 'Call Mom']); assert.deepEqual((await cut('delete all reminders', 'yes'))[0], []); assert.equal(timers.list.length, 1, 'a running timer is left alone');
  assert.deepEqual((await cut('do I have any reminders', 'delete the last one', 'yes'))[0], ['Pay rent', 'Do math']); const [l, text] = await cut('delete the dentist reminder', 'rent', 'yes'); assert.deepEqual(l, ['Do math', 'Call Mom']);
  fill(); assert.match((await brain.handle('delete the dentist reminder')).text, /Which one|don't have/i);
});
test('Google only when asked by name', () => {
  for (const [t, label] of [['Add plan phase 2 to Google tomorrow at 5 PM', L], ['add a reminder to google to plan phase 2 tomorrow at 5 pm', L], ['Add a reminder to plan phase 2 tomorrow at 5 p.m. to Google Calendar.', L], ['add a google reminder to plan phase 2 tomorrow at 5 pm', L], ['remind me to plan phase 2 tomorrow at 5 pm and add it to google', L], ['remind me on google to plan phase 2 tomorrow at 5 pm', L], ['Put plan phase 2 in my Google Calendar for tomorrow at 5 PM', L], ['schedule plan phase 2 tomorrow at 5 pm on google calendar', L], ['bro just add a task to google to plan phase 2 tomorrow at 5 pm', L]]) {
    const r = u(t); assert.equal(r.intent, 'plan.add', t); assert.equal(r.google, true, t); assert.equal(r.label, label, t); assert.equal(stamp(r.when.day, r.when.minutes), at(2026, 12, 31, 17), t);
  }
  for (const t of ['add this to google', 'add that to Google Calendar', 'also add it to google', 'put that reminder on google', 'okay add this to google']) assert.deepEqual(u(t), { intent: 'plan.google' }, t);
  assert.equal(u('add my reminders to google').pick, true); assert.equal(u('add rent to google').google, true);
  for (const [t, i] of [['google flight prices', 'google'], ['open google', 'open'], ['open google calendar', 'open'], ['search google for penguins', 'google'], ['add a task to email the google team on Friday at 3', 'plan.add']]) { assert.equal(u(t).intent, i, t); assert.ok(!u(t).google, t); }
  assert.ok(!u('schedule a call on google meet tomorrow at 5 pm').google);
});
test('fills in Google Calendar and leaves saving to you', async (t) => {
  const { brain, timers, urls } = setup(t); await brain.handle('remind me to pay rent on 5 January 2099 at 10 am'); assert.equal(urls.length, 0); assert.match((await brain.handle('add that to google')).text, /press Save/);
  const q = new URL(urls[0]).searchParams; assert.equal(q.get('text'), 'Pay rent'); assert.equal(q.get('dates'), '20990105T100000/20990105T103000'); assert.ok(q.get('ctz')); assert.equal(timers.reminders().length, 1);
  await brain.handle('add dentist to google'); let r = await brain.handle('tomorrow'); assert.ok(r.listen); await brain.handle('4 pm'); assert.match(new URL(urls[1]).searchParams.get('dates'), /T160000/); assert.equal(timers.reminders().length, 1, 'Google ones stay out of the local list');
  await brain.handle('remind me to nap on 6 January 2099 at 3 pm'); await brain.handle('add the rent reminder to google'); assert.equal(new URL(urls[2]).searchParams.get('text'), 'Pay rent'); r = await brain.handle('add my reminders to google'); assert.ok(r.listen); await brain.handle('nap'); assert.equal(new URL(urls[3]).searchParams.get('text'), 'Nap');
});
function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-')), rang = [], timers = new Timers(path.join(dir, 't.json'), (x) => rang.push(x)); t.after(() => { timers.clear(); fs.rmSync(dir, { recursive: true, force: true }); });
  const urls = [], actions = new Actions({ settings: { data: {} }, helper: {}, spotify: {}, timers, io: { openUrl: async (x) => { urls.push(x); } } });
  return { dir, rang, timers, urls, brain: new Brain({ settings: { data: { name: 'Berry', roastLevel: 0, contacts: [], routines: [] } }, actions }) };
}
test('asks for what is missing, lists, and confirms before removing', async (t) => {
  const { brain, timers } = setup(t); let r = await brain.handle('remind me to plan phase 2'); assert.ok(r.listen); r = await brain.handle('tomorrow'); assert.match(r.text, /What time/); r = await brain.handle('5 p.m.'); assert.match(r.text, /tomorrow at 5 PM/); assert.equal(r.listen, false);
  await brain.handle('set a timer for ten minutes'); await brain.handle('cancel the timer'); assert.equal(timers.reminders().length, 1);
  assert.match((await brain.handle("what's my schedule")).text, /One thing coming up\. Tomorrow at 5 PM, Plan phase 2\./); assert.match((await brain.handle('what do I have tomorrow')).text, /One thing tomorrow/); assert.match((await brain.handle('what do I have today')).text, /nothing scheduled today/);
  r = await brain.handle('cancel the phase 2 reminder'); assert.ok(r.listen); await brain.handle('no'); assert.equal(timers.reminders().length, 1); await brain.handle('cancel the phase 2 reminder'); await brain.handle('yes'); assert.equal(timers.reminders().length, 0);
  assert.match((await brain.handle('remind me to nap on 1 January 2020 at 5 pm')).text, /already passed/);
});
test('rings only at its time, survives a restart, and owns up when late', async (t) => {
  const { dir, rang, timers, brain } = setup(t); timers.addAt(Date.now() + 400, 'soon', true); timers.addAt(Date.now() + 864e5, 'later', true); await new Promise((r) => setTimeout(r, 200)); assert.equal(rang.length, 0); await new Promise((r) => setTimeout(r, 400)); assert.deepEqual(rang.map((x) => x.label), ['soon']);
  fs.writeFileSync(path.join(dir, 'u.json'), JSON.stringify([{ at: Date.now() - 36e5, label: 'pay rent', reminder: true }, { at: Date.now() + 864e5, label: 'later', reminder: true }])); const late = [], T = new Timers(path.join(dir, 'u.json'), (x) => late.push(x)); await new Promise((r) => setTimeout(r, 60)); assert.equal(late.length, 1); assert.equal(T.reminders().length, 1); assert.match(brain.timerDone(late[0]).text, /missed a reminder.*pay rent/); T.clear();
});
test('old shortcut moves to Ctrl+0 once', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hk-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); const f = path.join(dir, 'settings.json');
  fs.writeFileSync(f, '{"hotkey":"Control+Alt+B","name":"Berry"}'); assert.equal(new Settings(dir).data.hotkey, 'Control+0'); fs.writeFileSync(f, '{"hotkey":"Alt+Q"}'); assert.equal(new Settings(dir).data.hotkey, 'Alt+Q');
  new Settings(dir).update({ hotkey: 'Control+Alt+B' }); assert.equal(new Settings(dir).data.hotkey, 'Control+Alt+B');
});
test('bubble words keep pace with the voice', async () => {
  const { trim, pace } = await import('../src/ui/pace.mjs'), rate = 24000, a = new Float32Array(rate * 2); for (let i = rate * 0.25; i < rate * 1.5; i++) a[i] = 0.3; const [x, y] = trim(a, rate); assert.ok(Math.abs(x / rate - 0.23) < 0.01); assert.ok(Math.abs(y / rate - 1.68) < 0.01);
  assert.deepEqual(trim(new Float32Array(100), rate), [0, 100]); const line = "Fine. I'll do it, then.", w = pace(line); assert.equal(w[0].at, 0); assert.ok(w.every((q, i) => !i || q.at > w[i - 1].at) && w.at(-1).at < 1); assert.equal(line.slice(0, w.at(-1).end), line);
});
test('clears the cache only after a yes', async () => {
  let cleared = 0; const io = { cacheSize: () => 42, clearCache: async () => { cleared++; return 40; } }, b = new Brain({ settings: { data: { name: 'Berry', roastLevel: 2, contacts: [], routines: [], hotkey: 'Control+0' } }, actions: { io } });
  let r = await b.handle('clear your cache'); assert.ok(r.listen); assert.match(r.text, /42/); await b.handle('no'); assert.equal(cleared, 0); await b.handle('yes'); assert.equal(cleared, 0, 'a stray yes does nothing');
  await b.handle('Berry, clean up your cache files'); r = await b.handle('yes please'); assert.equal(cleared, 1); assert.match(r.text, /40/);
  r = b.offerClean(120); assert.equal(r.listen, false); assert.match(r.text, /120.*Control 0/); await b.handle('yes'); assert.equal(cleared, 2); assert.notEqual(u('clear chrome cache').intent, 'cache');
});
test('checks the cache once a day and waits a week after offering', () => {
  const { Life } = require('../src/life'), settings = { data: {} }, l = new Life({ settings, emit() {} }), d = 864e5; assert.ok(l.cacheDue(100 * d)); assert.ok(!l.cacheDue(100.5 * d)); assert.ok(l.cacheDue(101 * d)); settings.data.cacheAsked = 101 * d; assert.ok(!l.cacheDue(107 * d)); assert.ok(l.cacheDue(108.1 * d));
});
test('long sentences are spoken in parts, with every word kept', async () => {
  const { sentences } = await import('../src/ui/sentences.mjs'); const { LINES } = require('../src/personality');
  const help = sentences(LINES.help[0]); assert.ok(help.length > 2 && help[0].length < 75, help.join(' | ')); for (const l of Object.values(LINES).flat()) assert.equal(sentences(l).join(' ').replace(/\s+/g, ' '), l.replace(/\s+/g, ' ').trim(), l);
  assert.deepEqual(sentences('It is 10:30, and 1,000 fish.'), ['It is 10:30, and 1,000 fish.']);
});
