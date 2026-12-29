const test = require('node:test'), assert = require('node:assert/strict');
const { understand, remark } = require('../src/commands'), { Brain } = require('../src/brain'), { Life } = require('../src/life'), { LINES } = require('../src/personality');
const u = (t) => understand(t, { name: 'Berry', contacts: [], routines: [{ name: 'Work mode', phrase: 'work mode', steps: [] }] });
test('orders buried in chatter', () => {
  for (const [t, want] of [['I was kidding, go away', 'chat.leave'], ['i was kidding go away', 'chat.leave'], ["okay okay I'm sorry, open Figma", 'open'], ["you're useless, close Spotify", 'close'], ["I'm so bored, play some music", 'music.resume'], ['bro just open chrome', 'open'], ['Whatever open figma', 'open'], ['ugh pause the music', 'music.pause'], ['I want you to pause the music', 'music.pause'], ['whatever, mute it', 'volume.mute'], ["go away, I'm serious", 'chat.leave'], ["leave, I'm not joking", 'chat.leave'], ["ugh, fine, set a timer for ten minutes", 'timer.set'], ['I need you to lock my pc', 'lock'], ['hey listen, never mind', 'cancel'], ['shut up and play some music', 'chat.shutup']]) assert.equal(u(t).intent, want, t);
  assert.equal(u("close Spotify, I'm done with it").target, 'Spotify'); assert.equal(u('open Figma because I have work').target, 'Figma'); assert.equal(u('open Figma, Chrome and Notion').target, 'Figma, Chrome and Notion');
});
test('chatter that is not an order', () => {
  for (const t of ['I need to leave', "I don't want you to open chrome", 'I had to close the shop yesterday', "please don't open chrome", 'she said you play too much', 'I was kidding', 'my game would not open']) assert.ok(['unknown', 'react'].includes(u(t).intent), t + ' -> ' + u(t).intent);
});
test('remarks', () => { for (const [t, k] of [['I was kidding', 'kidding'], ["I'll uninstall you", 'threat'], ['why are you so rude', 'mad'], ["I'm smarter than you", 'better'], ['you walk funny', 'comeback'], ['blah blah', null], ['prove it', 'prove']]) assert.equal(remark(t), k, t); });
const make = (level = 2, life) => { const log = []; const b = new Brain({ settings: { data: { name: 'Berry', roastLevel: level, contacts: [], routines: [], hotkey: 'Control+Alt+B' } }, actions: { open: async (t) => { log.push(t); return { opened: [t], missing: [] }; } } }); b.life = life; return { b, log }; };
test('bickering keeps listening, takes commands, and ends', async () => {
  const { b, log } = make(); let r = await b.handle('you walk funny'); assert.ok(r.listen); assert.ok(LINES.comeback.includes(r.text));
  r = await b.handle('blah blah'); assert.ok(LINES.comeback.includes(r.text)); r = await b.handle('fine, open Figma'); assert.deepEqual(log, ['Figma']); assert.equal(r.listen, false);
  r = await b.handle('you are so stupid'); assert.ok(r.listen); r = await b.handle(''); assert.ok(LINES.lastWord.includes(r.text)); assert.equal(r.listen, false);
  for (let i = 0; i < 4; i++) assert.ok((await b.handle('no you')).listen); r = await b.handle('no you'); assert.equal(r.listen, false); assert.ok(LINES.argueDone.includes(r.text));
  assert.equal((await make(0).b.handle('you walk funny')).mood, 'confused');
});
test('grumbles after four or five calls in 45 minutes, and still does the job', async () => {
  const life = new Life({ settings: { data: {} }, emit() {}, random: () => 0.9 }); let now = 1e9; life.tooMuch = () => false; const real = life.nagged.bind(life); life.nagged = () => real(now);
  const { b, log } = make(2, life), grumbled = (r) => LINES.nagged.some((l) => r.text.startsWith(l)); const said = [];
  for (let i = 0; i < 5; i++) { now += 8 * 60000; said.push(grumbled(await b.handle('open Figma'))); } assert.deepEqual(said, [false, false, false, false, true]); assert.equal(log.length, 5);
  for (let i = 0; i < 6; i++) { now += 20 * 60000; assert.equal(grumbled(await b.handle('open Figma')), false); }
});
