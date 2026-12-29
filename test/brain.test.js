const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Brain } = require('../src/brain');
const { Actions } = require('../src/actions');
const { Timers } = require('../src/timers');
const { sanitize } = require('../src/settings');
const { Spotify } = require('../src/spotify');

function setup(t, extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pet-')), log = [], rang = [];
  const settings = { data: sanitize({ contacts: [{ name: 'Mom', phone: '+91 98765 43210' }], roastLevel: 0, ...extra }) };
  const helper = { send: async (l) => { if (l === 'apps') return [{ name: 'Google Chrome', id: 'Chrome' }, { name: 'Figma', id: 'fig' }, { name: 'WhatsApp', id: 'wa' }];
    if (l.startsWith('launch')) { const [, s, b] = l.split(' '); log.push(`${s}:${Buffer.from(b, 'base64')}`); return 1; } log.push(l); return 40; } };
  const io = { openUrl: async (u) => log.push(u), openPath: async (p) => log.push('path:' + p), folder: (n) => path.join(dir, n), capture: async (f) => fs.writeFileSync(f, 'x') };
  const timers = new Timers(path.join(dir, 't.json'), (x) => rang.push(x));
  t.after(() => { timers.clear(); fs.rmSync(dir, { recursive: true, force: true }); });
  const actions = new Actions({ settings, helper, spotify: { connected: false }, timers, io });
  return { brain: new Brain({ settings, actions }), log, rang, dir, timers };
}
test('work mode opens Figma and Chrome', async (t) => { const s = setup(t); await s.brain.handle("Let's get the work mode on"); assert.deepEqual(s.log, ['normal:fig', 'normal:Chrome']); });
test('background launch is minimized', async (t) => { const s = setup(t); await s.brain.handle('open chrome in the background'); assert.deepEqual(s.log, ['min:Chrome']); });
test('two things at once', async (t) => { const s = setup(t); await s.brain.handle('open Figma and YouTube'); assert.deepEqual(s.log, ['normal:fig', 'https://www.youtube.com']); });
test('unknown app asks, then googles only on yes', async (t) => {
  const s = setup(t); let r = await s.brain.handle('open flurbo'); assert.equal(r.listen, true); assert.deepEqual(s.log, []);
  await s.brain.handle('no'); assert.deepEqual(s.log, []);
  await s.brain.handle('open flurbo'); await s.brain.handle('Yes.'); assert.match(s.log[0], /google.*flurbo/);
});
test('a new command can replace an answer', async (t) => { const s = setup(t); await s.brain.handle('open flurbo'); await s.brain.handle('open figma'); assert.deepEqual(s.log, ['normal:fig']); });
test('whatsapp asks for what is missing and only drafts', async (t) => {
  const s = setup(t); let r = await s.brain.handle('Send a message'); assert.ok(r.listen); r = await s.brain.handle('Mom.'); assert.ok(r.listen); assert.deepEqual(s.log, []);
  r = await s.brain.handle('running late & hungry'); assert.deepEqual(s.log, ['whatsapp://send?phone=919876543210&text=Running%20late%20%26%20hungry']); assert.match(r.text, /ready to send/);
});
test('unknown contact opens the picker without a number', async (t) => { const s = setup(t); await s.brain.handle('message Priya saying hi'); assert.deepEqual(s.log, ['whatsapp://send?text=Hi']); });
test('timer asks for a length', async (t) => { const s = setup(t); assert.ok((await s.brain.handle('set a timer')).listen); await s.brain.handle('ten minutes'); assert.equal(s.timers.next(), 600); });
test('timer rings once', async (t) => { const s = setup(t); s.timers.add(0.05, null, false); await new Promise((r) => setTimeout(r, 150)); assert.equal(s.rang.length, 1); assert.equal(s.timers.next(), null); });
test('gives up after two misses', async (t) => { const s = setup(t); assert.equal((await s.brain.handle('blah blah')).listen, true); assert.equal((await s.brain.handle('blah blah')).listen, false); });
test('volume and screenshot', async (t) => { const s = setup(t); assert.match((await s.brain.handle('volume 40')).text, /40/); assert.deepEqual(s.log, ['set 40']); await s.brain.handle('take a screenshot'); assert.equal(fs.readdirSync(path.join(s.dir, 'pictures', 'Berry')).length, 1); });
test('settings reject bad input', () => { const s = sanitize({ roastLevel: 99, replyMode: 'x', contacts: [{ name: 'A' }, null], routines: 'no', evil: 1 }); assert.equal(s.roastLevel, 3); assert.equal(s.replyMode, 'both'); assert.deepEqual(s.contacts, []); assert.equal('evil' in s, false); });

test('spotify plays the matching track and refreshes an old sign-in', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const crypt = { encrypt: (s) => Buffer.from(s), decrypt: (b) => b.toString() };
  fs.writeFileSync(path.join(dir, 'spotify.bin'), JSON.stringify({ access_token: 'old', refresh_token: 'r', expires: 0, client: 'cid' }));
  const calls = []; const json = (o, status = 200) => new Response(status === 204 ? null : JSON.stringify(o), { status });
  const fake = async (u, o) => { calls.push([o.method, u, o.body]);
    if (u.includes('/api/token')) return json({ access_token: 'new', expires_in: 3600 });
    if (u.includes('/search')) return json({ tracks: { items: [{ name: 'Song', uri: 'spotify:track:1', artists: [{ name: 'Band' }] }] } });
    if (u.endsWith('/devices')) return json({ devices: [{ id: 'pc', type: 'Computer' }] });
    return json(null, 204); };
  const sp = new Spotify({ dir, clientId: () => 'cid', openUrl: async () => {}, crypt, fetch: fake });
  assert.ok(sp.connected); assert.equal(await sp.play('song by band', 'track'), 'Song by Band');
  const last = calls.at(-1); assert.match(last[1], /play\?device_id=pc/); assert.equal(last[2], '{"uris":["spotify:track:1"]}'); assert.equal(sp.token.refresh_token, 'r');
});
