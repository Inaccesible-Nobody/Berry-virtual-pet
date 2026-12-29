const { app, BrowserWindow, Menu, Tray, Notification, globalShortcut, ipcMain, screen, shell, protocol, net, nativeImage, safeStorage, dialog, desktopCapturer, session, powerMonitor } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { Settings } = require('./settings');
const { WinHelper } = require('./win-helper');
const { Spotify, REDIRECT } = require('./spotify');
const { Timers } = require('./timers');
const { sayWhen } = require('./when');
const { Actions } = require('./actions');
const { Brain } = require('./brain');
const { Speech } = require('./speech');
const { Voice, VOICES } = require('./voice');
const { Life } = require('./life');
const { fixedLines } = require('./personality');
const { RoomLink, PORT } = require('./room-link');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');

if (process.env.PET_DATA) app.setPath('userData', process.env.PET_DATA);
const DRY = process.env.PET_DRY_RUN === '1'; // log what would be opened instead of opening it
const SIZE = { width: 300, height: 300 };
const UI = path.join(__dirname, 'ui');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
if (!app.requestSingleInstanceLock()) app.quit(); else app.whenReady().then(start);

let voice, life, room, away = false, hiddenByUser = false, desktopShowing = false, roomClients = 0;
let pet, prefs, tray, settings, brain, speech, spotify, helper, timers, busy = false, dragging = null, glide = null, hotkeyOk = true, typeKeyOk = true, quitting = false, asleep = false, dismissed = false, walkingOff = false;

const send = (channel, ...args) => { if (pet && !pet.isDestroyed()) pet.webContents.send(channel, ...args); };

// Repeats until Berry quits. Once the window is gone, nothing may touch it.
const every = (fn, ms) => { const t = setInterval(() => { if (quitting || pet?.isDestroyed()) return clearInterval(t); fn(); }, ms); return t; };

async function openUrl(url) {
  if (!/^(https?|spotify|whatsapp|ms-settings):/i.test(url)) throw new Error('Blocked link type');
  if (DRY) return console.log('[dry] url', url);
  await shell.openExternal(url);
}

function start() {
  app.setAppUserModelId('desktop-pet');
  protocol.handle('app', (req) => {
    const file = path.normalize(path.join(UI, decodeURIComponent(new URL(req.url).pathname)));
    if (!file.startsWith(UI + path.sep)) return new Response(null, { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  // Only this app's own pages may use the microphone. Everything else is refused.
  const allowed = (perm, url) => perm === 'media' && String(url).startsWith('app://pet');
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(allowed(perm, wc.getURL())));
  session.defaultSession.setPermissionCheckHandler((wc, perm, origin) => allowed(perm, origin));

  const dir = app.getPath('userData');
  settings = new Settings(dir);
  helper = new WinHelper();
  if (DRY) { const real = helper.send.bind(helper); helper.send = (l) => l === 'front' ? Promise.resolve(fs.existsSync(path.join(dir, 'at-desktop')) ? '1 Progman' : '1 SomeApp') : (/^(apps|get|windows)/.test(l) ? real(l) : (console.log('[dry] helper', l), Promise.resolve(40))); }
  const models = app.isPackaged ? path.join(dir, 'models') : path.join(__dirname, '..', 'models');
  speech = new Speech(models);
  voice = new Voice(models, path.join(dir, 'voice-cache'));
  spotify = new Spotify({ dir, openUrl, clientId: () => settings.data.spotifyClientId, crypt: { encrypt: (s) => safeStorage.encryptString(s), decrypt: (b) => safeStorage.decryptString(b) } });
  timers = new Timers(path.join(dir, 'timers.json'), (t) => whenPetReady(() => {
    const r = brain.timerDone(t);
    if (dismissed) return new Notification({ title: settings.data.name, body: r.text }).show();
    callBack(false);
    new Notification({ title: settings.data.name, body: r.text }).show();
    send('say', { ...r, chime: true });
  }));
  timers.onChange = () => { if (prefs && !prefs.isDestroyed()) prefs.webContents.send('reminders', reminders()); };
  const actions = new Actions({ settings, helper, spotify, timers, io: {
    openUrl, folder: (n) => app.getPath(n),
    openPath: async (p) => { if (DRY) return console.log('[dry] path', p); const err = await shell.openPath(p); if (err) throw new Error(err); },
    capture, cacheSize, clearCache, openReminders: () => openPrefs('reminders'),
  } });
  brain = new Brain({ settings, actions });
  life = brain.life = new Life({ settings, emit: (what, item) => whenPetReady(() => {
    if (what === 'item') send('item', item);
    else if (what === 'break') { const r = brain.breakTime(); new Notification({ title: settings.data.name, body: r.text }).show(); if (dismissed) return; callBack(false); send('say', { ...r, chime: true }); }
    else if (what === 'cache' && !dismissed && !away && !asleep) { const mb = cacheSize(); if (mb >= CACHE_LIMIT) { settings.update({ cacheAsked: Date.now() }); send('say', brain.offerClean(mb)); } }
    else if (what === 'walkoff' && !asleep) send('say', brain.walkOff());
  }) });
  every(() => life.tick(30, { idle: powerMonitor.getSystemIdleTime(), busy, away }), 30000);
  room = new RoomLink({ key: roomKey(), onAct: roomAct, onCount: (n) => { roomClients = n; settle(); if (prefs && !prefs.isDestroyed()) prefs.webContents.send('settings', status()); } });
  room.start();
  watchDesktop();
  every(() => { const s = timers.next(true); if (s && s <= 20 && !dismissed) warmVoice(); }, 5000); // so a reminder is spoken on time
  actions.scan().catch((e) => console.error('[apps]', e.message));

  rehearse().catch((e) => console.error('[voice]', e.message));
  createPet(); createTray(); applyHotkey(); wander();
  ensureSpeech();
}

let petReady = false; const waiting = [];
const whenPetReady = (fn) => (petReady ? fn() : waiting.push(fn));

function clamp(x, y) {
  const a = screen.getDisplayNearestPoint({ x: Math.round(x + SIZE.width / 2), y: Math.round(y + SIZE.height / 2) }).workArea;
  return { x: Math.round(Math.max(a.x - 100, Math.min(x, a.x + a.width - SIZE.width + 100))), y: Math.round(Math.max(a.y, Math.min(y, a.y + a.height - SIZE.height))) };
}
// Always pass the full size: moving by position alone makes windows grow on scaled displays.
const place = (x, y) => pet.setBounds({ ...clamp(x, y), ...SIZE });

function createPet() {
  const a = screen.getPrimaryDisplay().workArea;
  const p = settings.data.position || { x: a.x + a.width - SIZE.width, y: a.y + a.height - SIZE.height };
  pet = new BrowserWindow({ ...SIZE, ...clamp(p.x, p.y), transparent: true, frame: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
    alwaysOnTop: true, skipTaskbar: true, hasShadow: false, show: false, title: settings.data.name,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' } });
  pet.setIgnoreMouseEvents(true, { forward: true });
  lockDown(pet);
  pet.loadURL('app://pet/pet.html');
  pet.once('ready-to-show', settle);
  pet.webContents.on('did-finish-load', () => { petReady = true; for (const f of waiting.splice(0)) f(); });
  pet.webContents.on('render-process-gone', () => pet.reload());
  pet.on('close', (e) => { if (!quitting) { e.preventDefault(); pet.hide(); } });
  every(() => { if (pet.isVisible() || inRoom()) { const c = screen.getCursorScreenPoint(), b = pet.getBounds(); send('cursor', { x: c.x - b.x, y: c.y - b.y }); if (inRoom()) { const d = screen.getPrimaryDisplay().bounds; room.send({ cursor: [(c.x - d.x) / d.width, (c.y - d.y) / d.height] }); } } }, 100);
}
function lockDown(win) {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

// ---- where Berry is: on top of your windows, in the room wallpaper, or gone for a rest ----
const inRoom = () => settings.data.useRoom && roomClients > 0 && desktopShowing;
function settle() {
  if (quitting || !pet || pet.isDestroyed()) return;
  const show = !away && !hiddenByUser && !inRoom();
  if (show !== pet.isVisible()) { show ? pet.showInactive() : pet.hide(); send('shown', show); if (DRY) console.log('[dry] window', pet.isVisible() ? 'shown' : 'hidden'); }
  room?.send({ where: away || hiddenByUser ? 'away' : inRoom() ? 'room' : 'desk', name: settings.data.name });
}
function watchDesktop() {
  let asking = false;
  every(async () => {
    if (!roomClients || !settings.data.useRoom || asking) return;
    asking = true;
    try {
      const [pid, cls] = String(await helper.send('front')).split(' ');
      // The taskbar and Berry's own windows do not count as leaving or arriving at the desktop.
      if (Number(pid) !== process.pid && !/^(Shell_|NotifyIcon|TopLevelWindowForOverflow|XamlExplorerHost|#32768)/.test(cls || '')) {
        const now = /^(Progman|WorkerW)$/.test(cls || '');
        if (now !== desktopShowing && !dragging && !glide) { desktopShowing = now; settle(); }
      }
    } catch {} finally { asking = false; }
  }, 700);
}
function roomAct(what) {
  if (what === 'door') return send('say', brain.reply('myRoom', 'annoyed'));
  if (what === 'click') return away || hiddenByUser || walkingOff ? callBack(true) : send('listen', true);
  if (/^item:(juice|beer|smoke)$/.test(what)) { const item = what.slice(5); if (item === 'juice' || settings.data.vices) send('item', item); }
}
function roomKey() {
  const file = path.join(app.getPath('userData'), 'room-key');
  try { const k = fs.readFileSync(file, 'utf8'); if (/^[a-f0-9]{48}$/.test(k)) return k; } catch {}
  const k = crypto.randomBytes(24).toString('hex'); fs.writeFileSync(file, k); return k;
}
function slide(toX, done) {
  clearInterval(glide);
  const from = pet.getBounds(), steps = Math.max(1, Math.round(Math.abs(toX - from.x) / 5)); let i = 0;
  glide = every(() => {
    if (dragging) { clearInterval(glide); glide = null; return; }
    pet.setBounds({ x: Math.round(from.x + ((toX - from.x) * ++i) / steps), y: from.y, ...SIZE });
    if (i >= steps) { clearInterval(glide); glide = null; done?.(); }
  }, 30);
}
const edgeX = () => { const b = pet.getBounds(), a = screen.getDisplayNearestPoint({ x: b.x + 150, y: b.y + 150 }).bounds; return b.x + 150 > a.x + a.width / 2 ? a.x + a.width - 90 : a.x - SIZE.width + 90; };
let home = null;
// When you sent Berry away yourself (asked), only you can bring it back: reminders arrive as plain notifications.
function leave(asked) {
  if (away || walkingOff) return;
  dismissed = asked === true; walkingOff = true;
  const gone = () => { walkingOff = false; away = true; busy = false; settle(); send('gone'); };
  if (!pet.isVisible()) return gone();
  home = pet.getBounds(); slide(edgeX(), gone);
}
function callBack(greet) {
  hiddenByUser = dismissed = false;
  if (walkingOff) { clearInterval(glide); glide = null; walkingOff = false; away = true; } // changed your mind while it was still walking
  if (!away) return settle();
  away = false; send('back');
  const hello = () => { if (greet) send('say', brain.reply('back', 'annoyed')); };
  if (inRoom() || !home) { settle(); return hello(); }
  settle(); const h = home; slide(h.x, () => { place(h.x, h.y); hello(); });
}
// Packs the wallpaper with this PC's private key, ready to drop onto Lively.
function saveRoom() {
  const src = path.join(__dirname, '..', 'wallpaper'), tmp = fs.mkdtempSync(path.join(app.getPath('temp'), 'berry-room-')), zip = path.join(DRY ? app.getPath('userData') : app.getPath('downloads'), `${settings.data.name.replace(/[<>:"/\\|?*.]/g, '') || 'Berry'} room.zip`);
  fs.cpSync(src, tmp, { recursive: true });
  fs.writeFileSync(path.join(tmp, 'link.js'), `window.BERRY_LINK = ${JSON.stringify({ url: `http://127.0.0.1:${PORT}`, key: room.key })};\n`);
  return new Promise((resolve) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Compress-Archive -Path (Join-Path $env:ROOM_SRC "*") -DestinationPath $env:ROOM_ZIP -Force'], { windowsHide: true, env: { ...process.env, ROOM_SRC: tmp, ROOM_ZIP: zip } }, (err) => {
    fs.rmSync(tmp, { recursive: true, force: true });
    if (err) { console.error('[room]', err.message); return resolve({ error: 'Could not save the wallpaper.' }); }
    if (!DRY) shell.showItemInFolder(zip); resolve({ file: zip });
  }));
}

function wander() {
  every(() => {
    if (!settings.data.wander || asleep || busy || dragging || glide || !pet.isVisible() || Math.random() > 0.5) return;
    const from = pet.getBounds(), to = clamp(from.x + (Math.random() - 0.5) * 500, from.y);
    const steps = Math.max(30, Math.round(Math.hypot(to.x - from.x, to.y - from.y) / 1.8));
    let i = 0;
    glide = every(() => {
      if (busy || asleep || dragging || ++i > steps) { clearInterval(glide); glide = null; return; }
      const k = i / steps, e = k * k * (3 - 2 * k);
      place(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e);
    }, 33);
  }, 20000);
}

// ---- the cache: saved voice lines and page files, all of which Berry can make again. Never settings, reminders or models. ----
const CACHE_LIMIT = Number(process.env.PET_CACHE_MB) || 100, TEMP = ['Cache', 'Code Cache'];
function cacheSize() {
  const size = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }).reduce((n, f) => { const p = path.join(d, f.name); try { return n + (f.isDirectory() ? size(p) : fs.statSync(p).size); } catch { return n; } }, 0); } catch { return 0; } };
  return Math.round((voice.size() + TEMP.reduce((n, d) => n + size(path.join(app.getPath('userData'), d)), 0)) / 1048576);
}
async function clearCache() {
  const before = cacheSize(); voice.clear(); await session.defaultSession.clearCache(); await session.defaultSession.clearCodeCaches({});
  return Math.max(0, before - cacheSize());
}

async function capture(file) {
  const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const size = { width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor) };
  const wasVisible = pet.isVisible();
  pet.hide(); // keep the pet out of the picture
  try {
    await new Promise((r) => setTimeout(r, 150));
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size });
    const s = sources.find((x) => x.display_id === String(d.id)) || sources[0];
    if (!s || s.thumbnail.isEmpty()) throw Object.assign(new Error('empty capture'), { friendly: 'Windows would not let me see the screen.' });
    fs.writeFileSync(file, s.thumbnail.toPNG());
  } finally { if (wasVisible) pet.showInactive(); }
}

async function ensureSpeech() {
  if (!speech.installed() || !voice.installed()) {
    const need = [!speech.installed() && 'hearing (about 80 MB)', !voice.installed() && 'voice (about 100 MB)'].filter(Boolean).join(' and ');
    const { response } = await dialog.showMessageBox({ type: 'question', title: settings.data.name, message: 'Download the speech models?',
      detail: `${settings.data.name} needs these to talk with you: ${need}. They come from huggingface.co and download once. Everything runs on this PC.\n\nWithout them, you can still type commands.`,
      buttons: ['Download', 'Not now'], defaultId: 0, cancelId: 1 });
    if (response !== 0) { if (speech.installed()) speech.start().catch(() => {}); return speech.installed(); }
    whenPetReady(() => send('say', { text: 'Downloading my ears and my voice. Give me a minute.', mood: 'thinking', listen: false }));
    try { await Promise.all([speech.start(true), voice.start(true)]); } catch { send('say', { text: "The download didn't work. Check your internet and click me to try again.", mood: 'annoyed', listen: false }); return false; }
    send('say', { text: "I can hear you now. Click me and say something.", mood: 'happy', listen: false });
    return true;
  }
  return true; // the models load when you call, not before: see getReady()
}

// Hearing first, because it is needed first. Both take a couple of seconds, which pass while you are still talking.
const getReady = () => { if (speech.installed()) speech.start().catch(() => {}).then(warmVoice); };
const warmVoice = () => { if (usesKokoro() && settings.data.replyMode !== 'bubble' && voice.installed()) { voice.start().catch(() => {}); voice.calm(false); } };

const talk = () => (away || hiddenByUser || walkingOff ? callBack(true) : send('listen'));
function typeCommand() {
  if (walkingOff) { clearInterval(glide); glide = null; walkingOff = false; }
  away = hiddenByUser = dismissed = false; desktopShowing = false; settle(); pet.show(); pet.focus(); send('type'); warmVoice();
}
function applyHotkey() {
  globalShortcut.unregisterAll();
  const take = (keys, fn) => {
    if (!keys) return true;
    try { if (/\+\d$/.test(keys)) globalShortcut.register(keys.replace(/(\d)$/, 'num$1'), fn); } catch {} // the number pad has its own 0 to 9
    try { return globalShortcut.register(keys, fn); } catch { return false; }
  };
  hotkeyOk = take(settings.data.hotkey, talk); typeKeyOk = settings.data.typeKey !== settings.data.hotkey && take(settings.data.typeKey, typeCommand);
}
function menu() {
  const s = settings.data;
  return Menu.buildFromTemplate([
    { label: away ? `Call ${s.name} back` : 'Talk', accelerator: s.hotkey || undefined, registerAccelerator: false, click: talk },
    { label: 'Type a command', accelerator: s.typeKey || undefined, registerAccelerator: false, click: typeCommand },
    { type: 'separator' },
    { label: 'Speak replies out loud', type: 'checkbox', checked: s.replyMode !== 'bubble', click: (i) => change({ replyMode: i.checked ? 'both' : 'bubble' }) },
    { label: 'Wander around', type: 'checkbox', checked: s.wander, click: (i) => change({ wander: i.checked }) },
    { label: 'Settings', click: () => openPrefs() },
    { label: 'Reminders', click: () => openPrefs('reminders') },
    { type: 'separator' },
    { label: hiddenByUser || away ? `Show ${s.name}` : `Hide ${s.name}`, click: () => { if (hiddenByUser || away) callBack(false); else { hiddenByUser = true; settle(); } } },
  ]);
}
function createTray() {
  tray = new Tray(nativeImage.createFromPath(path.join(UI, 'icon.png')).resize({ width: 32, height: 32 }));
  tray.setToolTip(settings.data.name);
  tray.on('click', () => callBack(away));
  tray.on('right-click', () => tray.popUpContextMenu(menu()));
}
function change(patch) {
  const before = settings.data;
  const now = settings.update(patch);
  if (now.hotkey !== before.hotkey || now.typeKey !== before.typeKey) applyHotkey();
  if (now.name !== before.name) tray.setToolTip(now.name);
  if (now.startWithWindows !== before.startWithWindows) app.setLoginItemSettings({ openAtLogin: now.startWithWindows, path: process.execPath, args: app.isPackaged ? [] : [`"${app.getAppPath()}"`] });
  if (now.voice !== before.voice && usesKokoro() && voice.installed()) voice.start().catch(() => {});
  send('settings', now); settle();
  if (prefs && !prefs.isDestroyed()) prefs.webContents.send('settings', status());
  return status();
}
const status = () => ({ settings: settings.data, spotifyConnected: spotify.connected, redirect: REDIRECT, hotkeyOk, typeKeyOk, speech: speech.state, speechInstalled: speech.installed(), voices: voice.installed() ? VOICES : [], roomConnected: roomClients > 0 });
const usesKokoro = () => !settings.data.voice.startsWith('windows:');

// What the Reminders page shows. Something removed there can be put back until the app closes.
const removed = new Map(), keyOf = (t) => `${t.at}|${t.label || ''}|${t.reminder ? 1 : 0}`;
const reminders = () => [...timers.list].sort((a, b) => a.at - b.at).map((t) => ({ key: keyOf(t), label: t.label || (t.reminder ? 'Reminder' : 'Timer'), when: sayWhen(t.at), timer: !t.reminder }));

function openPrefs(tab) {
  tab = typeof tab === 'string' ? tab : ''; if (prefs && !prefs.isDestroyed()) { if (tab) prefs.webContents.send('tab', tab); prefs.show(); return prefs.focus(); }
  prefs = new BrowserWindow({ width: 820, height: 640, minWidth: 620, minHeight: 480, title: 'Settings', icon: path.join(UI, 'icon.png'), autoHideMenuBar: true, backgroundColor: '#1d1826', show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true } });
  prefs.setMenu(null); lockDown(prefs);
  prefs.once('ready-to-show', () => prefs.show());
  prefs.loadURL('app://pet/settings.html' + (tab ? '#' + tab : ''));
}

// ---- messages from the windows ----
const on = (ch, fn) => ipcMain.on(ch, (e, ...a) => { if (e.senderFrame?.url.startsWith('app://pet/')) fn(...a); });
const handle = (ch, fn) => ipcMain.handle(ch, (e, ...a) => { if (!e.senderFrame?.url.startsWith('app://pet/')) throw new Error('Not allowed'); return fn(...a); });
on('quit', () => app.quit());
on('hover', (over) => { if (!dragging) pet.setIgnoreMouseEvents(!over, { forward: true }); });
on('busy', (b) => { busy = Boolean(b); });
on('asleep', (z) => { asleep = Boolean(z); });
// Dragged or clicked awake. After a click it goes on to listen.
on('wake', (listen) => send('say', { ...brain.reply('woken', 'annoyed'), listen: Boolean(listen) }));
on('menu', () => menu().popup({ window: pet }));
on('drag', (phase) => {
  if (phase === 'start') {
    const c = screen.getCursorScreenPoint(), b = pet.getBounds();
    clearInterval(dragging?.timer);
    dragging = { dx: c.x - b.x, dy: c.y - b.y, timer: every(() => { const p = screen.getCursorScreenPoint(); place(p.x - dragging.dx, p.y - dragging.dy); }, 16) };
  } else if (dragging) { clearInterval(dragging.timer); dragging = null; const { x, y } = pet.getBounds(); settings.update({ position: { x, y } }); }
});
on('open-settings', () => openPrefs());
on('leave', (asked) => leave(asked));
on('view', (v) => { if (roomClients && v && typeof v === 'object') room.send({ mood: String(v.mood), text: v.text == null ? null : String(v.text).slice(0, 400), talking: Boolean(v.talking), amp: Number(v.amp) || 0, level: Number(v.level) || 0, item: String(v.item) }); });
on('open-dashboard', () => openUrl('https://developer.spotify.com/dashboard'));
handle('status', status);
handle('save', change);
handle('reminders', (what, key) => {
  const t = timers.list.find((x) => keyOf(x) === key);
  if (what === 'remove' && t) { removed.set(key, t); timers.remove([t]); }
  if (what === 'undo' && removed.has(key)) { const r = removed.get(key); removed.delete(key); if (r.at > Date.now()) timers.addAt(r.at, r.label, r.reminder); }
  return reminders();
});
handle('can-listen', async () => {
  if (speech.installed() && voice.installed()) { getReady(); return true; }
  return ensureSpeech();
});
const wait = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('too slow')), ms))]);
// Returns null when the Windows voice should be used instead.
const speed = () => +(settings.data.voiceSpeed / settings.data.voicePitch).toFixed(3);
handle('speak', async (text) => {
  if (!usesKokoro() || !voice.installed()) return null;
  try { voice.calm(false); return await wait(voice.speak(String(text).slice(0, 400), settings.data.voice, speed()), 20000); } catch (e) { console.error('[voice]', e.message); return null; }
});
handle('save-room', saveRoom);
// From the moment you send Berry away, reminders stop calling it back.
const reply = async (text) => { const r = await brain.handle(text); dismissed = Boolean(r.asked); return r; };
handle('typed', (text) => reply(String(text).slice(0, 1000)));
// Records Berry's stock lines so they play without a wait. Only while you are away from a plugged-in PC, one every ten seconds, at low priority.
const REST = Number(process.env.PET_REST) || 180; // seconds away before he starts
async function rehearse() {
  const { sentences } = await import('./ui/sentences.mjs'), parts = [...new Set(fixedLines().flatMap(sentences))];
  every(() => {
    if (busy || voice.jobs.size || speech.jobs.size || !usesKokoro() || !voice.installed() || powerMonitor.isOnBatteryPower() || powerMonitor.getSystemIdleTime() < REST) return;
    const next = parts.find((l) => !voice.has(l, settings.data.voice, speed())); if (next) { voice.start().catch(() => {}); voice.calm(true); voice.speak(next, settings.data.voice, speed()).catch(() => {}); }
  }, 10000);
}
handle('heard', async (audio) => {
  if (!(audio instanceof Float32Array) || audio.length > 16000 * 30) throw new Error('Bad audio');
  let text; const began = Date.now();
  try { text = await speech.transcribe(audio); } catch (e) { console.error('[speech]', e.message); return { text: 'My ears stopped working. Try again.', mood: 'annoyed', listen: false }; }
  if (DRY) console.log('[dry] heard', JSON.stringify(text), `${Date.now() - began}ms for ${(audio.length / 16000).toFixed(1)}s of sound`);
  return { heard: text, ...(await reply(text)) };
});
handle('spotify', async (what) => {
  if (what === 'disconnect') { spotify.disconnect(); return status(); }
  try { await spotify.connect(); return status(); } catch (e) { return { ...status(), error: e.friendly || 'Could not connect to Spotify.' }; }
});

app.on('second-instance', () => { if (pet) { callBack(false); openPrefs(); } });
app.on('window-all-closed', () => {});
app.on('before-quit', () => { quitting = true; setTimeout(() => app.exit(0), 3000); }); // never hang around if something refuses to close
process.on('uncaughtException', (e) => { console.error('[main]', e); }); // a line in the log, not a stack of error boxes
app.on('will-quit', () => { globalShortcut.unregisterAll(); helper?.stop(); speech?.stop(); voice?.stop(); room?.stop(); });
