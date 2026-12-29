const test = require('node:test'), assert = require('node:assert/strict');
const { parse } = require('../src/commands'), { Brain } = require('../src/brain'), { Actions, shorten } = require('../src/actions');
const p = (t) => parse(t, { name: 'Berry' });

test('questions', () => {
  for (const [t, subject] of [['Who is Virat Kohli?', 'Virat Kohli'], ["Berry, what's a black hole?", 'black hole'], ['Tell me about the Taj Mahal', 'Taj Mahal'], ['who invented mango juice', null], ['How tall is Mount Everest?', null],
    ['Who is the president of France?', null], ["What's the weather in Pune today?", null], ["What's the time in London?", null], ['How do I fix my laptop?', null]]) {
    const r = p(t); assert.equal(r.intent, 'question', t); assert.equal(r.subject, subject, t);
  }
});
test('small talk and commands are not questions', () => {
  for (const [t, i] of [['who are you', 'chat.who'], ["what's up", 'chat.howareyou'], ['how are you', 'chat.howareyou'], ['what time is it', 'chat.time'], ["what's the time", 'chat.time'], ['what day is it', 'chat.date'], ["what's the date today", 'chat.date'],
    ['what can you do', 'chat.help'], ['what song is this', 'music.what'], ['how much time is left on the timer', 'timer.status'], ['what the hell', 'react'], ['have a beer', 'react'], ['open what if', 'open']]) assert.equal(p(t).intent, i, t);
});
test('searches', () => {
  for (const [t, q] of [['search for cheap flights', 'cheap flights'], ['search up red pandas', 'red pandas'], ['search on google for red pandas', 'red pandas'], ['look up red pandas online', 'red pandas'], ['search the web for lamps', 'lamps']]) assert.deepEqual(p(t), { intent: 'google', query: q }, t);
});
const make = (pages, ok = true) => {
  const urls = [], a = new Actions({ io: { openUrl: async (u) => urls.push(u), fetch: async () => { if (!ok) throw new Error('offline'); return { ok: true, json: async () => ({ query: { pages } }) }; } } });
  return { urls, brain: new Brain({ settings: { data: { name: 'Berry', roastLevel: 1, contacts: [], routines: [] } }, actions: a }) };
};
test('answers from Wikipedia, otherwise opens Google', async () => {
  const hit = make([{ index: 1, title: 'Black hole', extract: 'A black hole is a region of spacetime (see below).' }]);
  assert.equal((await hit.brain.handle('what is a black hole')).text, 'Wikipedia says: A black hole is a region of spacetime.'); assert.equal(hit.urls.length, 0);
  for (const m of [make([{ index: 1, title: 'Paris', extract: 'Paris is a city.' }]), make([], false), make([{ index: 1, title: 'Capital of France', extract: 'may refer to', pageprops: { disambiguation: '' } }])]) {
    await m.brain.handle('what is the capital of France'); assert.match(m.urls[0], /google\.com\/search\?q=what%20is%20the%20capital%20of%20France$/);
  }
});
test('an empty reply from Wikipedia is tried again', async () => {
  let calls = 0;
  const a = new Actions({ io: { fetch: async () => ({ ok: true, json: async () => (++calls < 3 ? {} : { query: { pages: [{ index: 1, title: 'Black hole', extract: 'Very dense.' }] } }) }) } });
  assert.equal(await a.lookup('black hole'), 'Very dense.'); assert.equal(calls, 3);
});
test('long answers are cut cleanly', () => {
  assert.equal(shorten('A cat (Felis (catus)), is a small animal kept as a pet. ' + 'It sleeps '.repeat(40)), 'A cat, is a small animal kept as a pet.');
  const long = shorten('word '.repeat(100)); assert.ok(long.length <= 221); assert.match(long, /word…$/);
});
