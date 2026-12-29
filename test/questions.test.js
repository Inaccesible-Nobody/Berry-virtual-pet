const test = require('node:test'), assert = require('node:assert/strict');
const { parse } = require('../src/commands'), { Brain } = require('../src/brain'), { Actions } = require('../src/actions');
const p = (t) => parse(t, { name: 'Berry' });

test('questions open Google with the full question', async () => {
  for (const t of ['Who is Virat Kohli?', "Berry, what's a black hole?", 'who invented mango juice', 'How tall is Mount Everest?', "What's the weather in Pune today?", "What's the time in London?", 'How do I fix my laptop?']) {
    assert.equal(p(t).intent, 'question', t);
    const urls = [], brain = new Brain({ settings: { data: { name: 'Berry', roastLevel: 1, contacts: [], routines: [] } }, actions: new Actions({ io: { openUrl: async (u) => urls.push(u) } }) });
    await brain.handle(t); assert.deepEqual(urls, ['https://www.google.com/search?q=' + encodeURIComponent(p(t).query)]);
  }
});
test('small talk and commands are not questions', () => {
  for (const [t, i] of [['who are you', 'chat.who'], ["what's up", 'chat.howareyou'], ['how are you', 'chat.howareyou'], ['what time is it', 'chat.time'], ["what's the time", 'chat.time'], ['what day is it', 'chat.date'], ["what's the date today", 'chat.date'],
    ['what can you do', 'chat.help'], ['what song is this', 'music.what'], ['how much time is left on the timer', 'timer.status'], ['what the hell', 'react'], ['have a beer', 'react'], ['go to sleep', 'chat.sleep'], ['go to bed', 'chat.sleep'], ['open what if', 'open']]) assert.equal(p(t).intent, i, t);
});
test('searches', () => {
  for (const [t, q] of [['Tell me about the Taj Mahal', 'the Taj Mahal'], ['search for cheap flights', 'cheap flights'], ['search up red pandas', 'red pandas'], ['search on google for red pandas', 'red pandas'], ['look up red pandas online', 'red pandas'], ['search the web for lamps', 'lamps']]) assert.deepEqual(p(t), { intent: 'google', query: q }, t);
});
