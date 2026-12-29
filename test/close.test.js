const test = require('node:test'), assert = require('node:assert/strict');
const { parse } = require('../src/commands'), { Brain } = require('../src/brain'), { Actions } = require('../src/actions');
const p = (t) => parse(t, { name: 'Berry' });

test('close commands', () => {
  for (const [t, target] of [["Close Spotify, if it's open.", 'Spotify'], ['close spotify if its open', 'Spotify'], ['can you close Spatifei please', 'Spotify'], ['quit the Figma app', 'Figma'], ['shut down Spotify', 'Spotify'], ['close Chrome and Figma', 'Chrome and Figma'], ['close it', null], ['close', null]]) assert.deepEqual(p(t), { intent: 'close', target }, t);
  for (const t of ['shut down', 'shut down the computer', 'close everything', 'shut down my pc']) assert.equal(p(t).intent, 'notyet', t);
  assert.equal(p('close yourself').intent, 'chat.leave');
});
const win = (h, title, ...names) => ({ h: String(h), pid: h, class: 'X', title, names });
function make({ spotify = 0, stubborn = [] } = {}) {
  let open = [win(1, 'Inbox', 'chrome', 'Google Chrome', 'Google Chrome'), win(2, 'Docs', 'chrome', 'Google Chrome', 'Google Chrome'), win(3, 'x', 'WhatsApp.Root', 'WhatsApp.Root', 'WhatsApp.Root'), win(4, 'Calculator', 'ApplicationFrameHost', 'Application Frame Host', 'Microsoft® Windows® Operating System'), win(5, 'Program Manager', 'explorer', 'Windows Explorer', 'y'), win(6, 'Untitled', 'Figma', 'Figma', 'Figma')];
  const log = [], helper = { send: async (l) => { log.push(l); if (l === 'windows') return open; if (l === 'endspotify') return spotify; const ids = l.split(' ').slice(1); open = open.filter((w) => !ids.includes(w.h) || stubborn.includes(w.h)); return 1; } };
  const brain = new Brain({ settings: { data: { name: 'Berry', roastLevel: 0, contacts: [], routines: [] } }, actions: new Actions({ helper, io: {} }) });
  return { brain, log, sent: () => log.filter((l) => l.startsWith('close')) };
}
test('closes every window of the right app only', async () => {
  for (const [t, sent, text] of [['close chrome', 'close 1 2', 'Closed Google Chrome.'], ['close whatsapp', 'close 3', 'Closed WhatsApp.'], ['close calc', 'close 4', 'Closed Calculator.']]) { const m = make(); assert.equal((await m.brain.handle(t)).text, text); assert.deepEqual(m.sent(), [sent]); }
  const two = make(); assert.equal((await two.brain.handle('close Chrome and Figma')).text, 'Closed Google Chrome and Figma.');
});
test('nothing is closed when the app is not open', async () => {
  for (const [t, text] of [['close photoshop', "Photoshop isn't open."], ['close file explorer', "File explorer isn't open."], ["close Spotify if it's open", "Spotify isn't open."]]) { const m = make(); assert.equal((await m.brain.handle(t)).text, text); assert.deepEqual(m.sent(), []); }
  const y = make(); assert.match((await y.brain.handle('close youtube')).text, /browser tab/); assert.deepEqual(y.sent(), []);
});
test('spotify hidden in the tray is closed too', async () => { assert.equal((await make({ spotify: 4 }).brain.handle('close spotify')).text, 'Closed Spotify.'); });
test('an app asking about unsaved work is left alone', async () => { assert.match((await make({ stubborn: ['6'] }).brain.handle('close figma')).text, /still open/); });
