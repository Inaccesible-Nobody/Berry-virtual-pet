const test = require('node:test'); const assert = require('node:assert/strict');
const { Life } = require('../src/life'); const { sanitize } = require('../src/settings'); const { parse } = require('../src/commands'); const { RoomLink } = require('../src/room-link');
const make = (extra) => { const out = []; return { out, life: new Life({ settings: { data: sanitize(extra) }, emit: (...a) => out.push(a), random: () => 0.5 }) }; };
const run = (life, minutes, s) => { for (let i = 0; i < minutes * 2; i++) life.tick(30, s); };
test('reminds you after two hours of work', () => { const { life, out } = make({ breakHours: 2, walkOffs: false }); run(life, 119); assert.ok(!out.some((x) => x[0] === 'break')); run(life, 2); assert.equal(out.filter((x) => x[0] === 'break').length, 1); });
test('a real break resets the clock', () => { const { life, out } = make({ breakHours: 2, walkOffs: false }); run(life, 100); life.tick(30, { idle: 400 }); run(life, 100); assert.ok(!out.some((x) => x[0] === 'break')); });
test('reminder waits while Berry is busy', () => { const { life, out } = make({ breakHours: 1, walkOffs: false }); run(life, 70, { busy: true }); assert.ok(!out.some((x) => x[0] === 'break')); life.tick(30); assert.ok(out.some((x) => x[0] === 'break')); });
test('walks off, but not when switched off or already away', () => { const a = make({ breakHours: 0 }); run(a.life, 101); assert.equal(a.out.filter((x) => x[0] === 'walkoff').length, 1); const b = make({ breakHours: 0, walkOffs: false }); run(b.life, 300); assert.ok(!b.out.some((x) => x[0] === 'walkoff')); const c = make({ breakHours: 0 }); run(c.life, 300, { away: true }); assert.ok(!c.out.some((x) => x[0] === 'walkoff')); });
test('only juice when vices are off', () => { const { life } = make({ vices: false }); life.random = () => 0.95; assert.equal(life.pickItem(), 'juice'); });
test('four jobs in a row is too much, once', () => { const { life } = make(); assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((i) => life.tooMuch(1e6 + i * 1000)), [false, false, false, true, false, false, false, false]); });
for (const [said, want] of [["You're fired", 'fired'], ['You are so useless', 'insulted'], ['I have so much work today', 'workload'], ['We got the client!', 'win'], ["I'm exhausted", 'tired'], ["I'm feeling really stressed", 'sad'], ["I'm bored", 'bored'], ['Have a beer', 'beer']]) test(said, () => assert.equal(parse(said).key, want));
test('ways to send Berry away', () => {
  for (const t of ['Leave', 'go away', 'hide', 'Berry, go hide', 'you can leave now', 'walk off the screen', 'get off my screen', 'get out of here', 'leave the screen until I call you back', 'disappear', "I don't need you right now", 'go to your room', 'take a break']) assert.equal(parse(t, { name: 'Berry' }).intent, 'chat.leave', t);
  for (const t of ['hide the taskbar', 'open Figma', 'leave a message for Mom', 'leave the lights on', 'go to youtube']) assert.notEqual(parse(t, { name: 'Berry' }).intent, 'chat.leave', t);
});
test('leave and serious', () => { assert.equal(parse('Go take a break').intent, 'chat.leave'); assert.equal(parse('I want to die').intent, 'serious'); assert.equal(parse('Play Beer Never Broke My Heart').intent, 'music.play'); });
test('room link needs the key', async (t) => {
  const acts = [], link = new RoomLink({ key: 'k'.repeat(32), onAct: (a) => acts.push(a), onCount: () => {}, port: 47899 }); link.start(); t.after(() => link.stop()); await new Promise((r) => link.server.once('listening', r));
  const u = 'http://127.0.0.1:47899'; assert.equal((await fetch(u + '/act?do=click&key=nope', { method: 'POST' })).status, 403); assert.equal((await fetch(`${u}/act?do=click&key=${'k'.repeat(32)}`, { method: 'POST' })).status, 204); assert.deepEqual(acts, ['click']);
  link.send({ mood: 'happy' }); const r = await fetch(`${u}/events?key=${'k'.repeat(32)}`); const { value } = await r.body.getReader().read(); assert.match(new TextDecoder().decode(value), /"mood":"happy"/);
});
