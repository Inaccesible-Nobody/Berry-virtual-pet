const test = require('node:test');
const assert = require('node:assert/strict');
const { parse, parseDuration, yesNo, bestMatch } = require('../src/commands');
const ctx = { name: 'Berry', contacts: [{ name: 'Mom', phone: '1' }, { name: 'Rahul Shah', phone: '2' }], routines: [{ name: 'Work mode', phrase: 'work mode', steps: ['Figma'] }] };

const cases = [
  ["Let's get the work mode on.", { intent: 'routine', name: 'Work mode' }],
  ['Open YouTube.', { intent: 'open', target: 'YouTube', background: false }],
  ['Hey Berry, open Chrome in the background', { intent: 'open', target: 'Chrome', background: true }],
  ['Hey Barry, can you open Figma please?', { intent: 'open', target: 'Figma' }],
  ['Search YouTube for lo-fi beats.', { intent: 'youtube', query: 'lo-fi beats' }],
  ['Open YouTube and play cat videos', { intent: 'youtube', query: 'cat videos' }],
  ['Play Blinding Lights on YouTube', { intent: 'youtube', query: 'Blinding Lights' }],
  ['Play Blinding Lights by The Weeknd on Spotify.', { intent: 'music.play', query: 'Blinding Lights by The Weeknd', kind: 'track' }],
  ['Play Blinding Lights on Spatifei', { intent: 'music.play', query: 'Blinding Lights' }],
  ['Play my chill playlist', { intent: 'music.play', query: 'chill', kind: 'playlist' }],
  ['Play songs by Arijit Singh', { intent: 'music.play', query: 'Arijit Singh', kind: 'artist' }],
  ['Play something', { intent: 'music.play', query: null }],
  ['Play music', { intent: 'music.resume' }], ['Pause the music.', { intent: 'music.pause' }], ['Stop', { intent: 'cancel' }],
  ['Next song', { intent: 'music.next' }], ['Skip this song', { intent: 'music.next' }], ['Previous track', { intent: 'music.previous' }],
  ["What's this song?", { intent: 'music.what' }],
  ['Set the volume to forty', { intent: 'volume.set', level: 40 }], ['Volume 65%', { intent: 'volume.set', level: 65 }],
  ['Turn the volume down by twenty', { intent: 'volume.step', by: -20 }], ['Turn it up', { intent: 'volume.step', by: 10 }], ['Turn the volume down to 20', { intent: 'volume.set', level: 20 }],
  ['Mute', { intent: 'volume.mute', on: true }], ['Unmute', { intent: 'volume.mute', on: false }],
  ['Set a timer for ten minutes', { intent: 'timer.set', seconds: 600 }], ['Set a timer', { intent: 'timer.set', seconds: null }], ['Set a twenty-five minute timer', { intent: 'timer.set', seconds: 1500 }],
  ['Remind me to call the client in half an hour', { intent: 'timer.set', seconds: 1800, label: 'call the client' }],
  ['Remind me in 5 minutes to drink water', { intent: 'timer.set', seconds: 300, label: 'drink water' }],
  ['Cancel the timer', { intent: 'timer.cancel' }], ['How much time is left?', { intent: 'timer.status' }],
  ['Take a screenshot', { intent: 'screenshot' }], ['Lock my PC.', { intent: 'lock' }],
  ["Text mom I'll be late.", { intent: 'whatsapp', to: 'Mom', message: "I'll be late" }],
  ['Send a WhatsApp message to Rahul Shah saying the files are ready', { intent: 'whatsapp', to: 'Rahul Shah', message: 'the files are ready' }],
  ['Send hello to mom on WhatsApp', { intent: 'whatsapp', to: 'mom', message: 'hello' }],
  ['Tell mom that dinner is at eight', { intent: 'whatsapp', to: 'Mom', message: 'dinner is at eight' }],
  ['Text mom to open the door and play music', { intent: 'whatsapp', to: 'Mom', message: 'to open the door and play music' }],
  ['Send a message', { intent: 'whatsapp', to: null, message: null }], ['Message Priya', { intent: 'whatsapp', to: 'Priya', message: null }],
  ['Open WhatsApp', { intent: 'open', target: 'WhatsApp' }], ['Tell me a joke', { intent: 'chat.joke' }],
  ['Google the best biryani near me', { intent: 'google', query: 'the best biryani near me' }], ['Search for desk lamps', { intent: 'google', query: 'desk lamps' }],
  ['Delete my downloads', { intent: 'notyet' }], ['Shut down the computer', { intent: 'notyet' }], ['Shut up', { intent: 'chat.shutup' }],
  ['Roast me', { intent: 'chat.roast' }], ['What time is it?', { intent: 'chat.time' }], ['Never mind', { intent: 'cancel' }],
  ['[BLANK_AUDIO]', { intent: 'silence' }], ['Purple elephants sideways', { intent: 'unknown' }], ['Hey Berry', { intent: 'chat.hello' }],
];
for (const [said, want] of cases) test(said, () => { const got = parse(said, ctx); for (const k in want) assert.deepEqual(got[k], want[k], JSON.stringify(got)); });

test('durations', () => {
  assert.equal(parseDuration('an hour and 20 minutes'), 4800); assert.equal(parseDuration('one and a half hours'), 5400);
  assert.equal(parseDuration('ninety seconds'), 90); assert.equal(parseDuration('a while'), null);
});
test('yes and no', () => { assert.equal(yesNo('Yeah, go on'), true); assert.equal(yesNo('No thanks'), false); assert.equal(yesNo('open chrome'), null); });
test('app matching', () => {
  const apps = ['Google Chrome', 'Google Chrome Dev Tools', 'Figma', 'Visual Studio Code', 'Notepad'];
  assert.equal(bestMatch('chrome', apps).item, 'Google Chrome'); assert.equal(bestMatch('figma', apps).item, 'Figma');
  assert.equal(bestMatch('sigma', apps)?.item, 'Figma'); assert.equal(bestMatch('photoshop', apps), null);
});
