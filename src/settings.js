const fs = require('node:fs');
const path = require('node:path');

const DEFAULTS = {
  name: 'Berry',
  replyMode: 'both',          // bubble | voice | both
  roastLevel: 2,              // 0 polite, 1 mild, 2 sassy, 3 savage
  voice: 'am_fenrir',         // a Kokoro voice, or 'windows:<name>'
  voiceSpeed: 1,
  voicePitch: 1.06,           // above 1 is higher and more cartoonish
  breakHours: 2,              // 0 = never remind
  walkOffs: true,
  useRoom: true,              // live in the room wallpaper while the desktop is showing
  vices: true,                // beer and cigarettes as well as juice
  micId: 'auto',
  hotkey: 'Control+0',
  typeKey: 'Control+1',
  cacheAsked: 0,
  hotkeyMoved: true,          // the shortcut used to be Ctrl+Alt+B; see below
  size: 'small',              // small | medium | large
  wander: true,
  startWithWindows: false,
  spotifyClientId: '',
  contacts: [],               // { name, phone }
  routines: [{ name: 'Work mode', phrase: 'work mode', steps: ['Figma', 'Chrome'], background: false }],
  position: null,
};

const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const RULES = {
  name: (v) => str(v, 24) || DEFAULTS.name,
  replyMode: (v) => (['bubble', 'voice', 'both'].includes(v) ? v : 'both'),
  roastLevel: (v) => Math.max(0, Math.min(3, Math.round(Number(v)) || 0)),
  voice: (v) => str(v) || DEFAULTS.voice,
  voiceSpeed: (v) => Math.max(0.7, Math.min(1.4, Number(v) || 1)),
  voicePitch: (v) => Math.max(0.8, Math.min(1.3, Number(v) || 1)),
  breakHours: (v) => ([0, 1, 1.5, 2, 2.5, 3].includes(Number(v)) ? Number(v) : 2),
  walkOffs: Boolean,
  vices: Boolean,
  useRoom: Boolean,
  micId: (v) => str(v, 300) || 'auto',
  hotkey: (v) => str(v, 60),
  typeKey: (v) => str(v, 60),
  cacheAsked: (v) => Math.max(0, Number(v) || 0),
  hotkeyMoved: () => true,
  size: (v) => (['small', 'medium', 'large'].includes(v) ? v : 'small'),
  wander: Boolean,
  startWithWindows: Boolean,
  spotifyClientId: (v) => str(v, 64).replace(/[^a-zA-Z0-9]/g, ''),
  contacts: (v) => (Array.isArray(v) ? v : []).map((c) => ({ name: str(c?.name, 60), phone: str(c?.phone, 30).replace(/\D/g, '') })).filter((c) => c.name && c.phone),
  routines: (v) => (Array.isArray(v) ? v : []).map((r) => ({
    name: str(r?.name, 60) || str(r?.phrase, 60), phrase: str(r?.phrase, 80), background: Boolean(r?.background),
    steps: (Array.isArray(r?.steps) ? r.steps : []).map((s) => str(s, 400)).filter(Boolean).slice(0, 20),
  })).filter((r) => r.phrase && r.steps.length),
  position: (v) => (v && Number.isFinite(v.x) && Number.isFinite(v.y) ? { x: Math.round(v.x), y: Math.round(v.y) } : null),
};

function sanitize(input) {
  const out = {};
  for (const key of Object.keys(DEFAULTS)) out[key] = RULES[key](input && key in input ? input[key] : structuredClone(DEFAULTS[key]));
  return out;
}

class Settings {
  constructor(dir) {
    fs.mkdirSync(dir, { recursive: true });
    this.file = path.join(dir, 'settings.json');
    let saved = {};
    try { saved = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch (e) {
      if (e.code !== 'ENOENT') { try { fs.copyFileSync(this.file, this.file + '.broken'); } catch {} }
    }
    if (saved?.hotkey === 'Control+Alt+B' && !saved.hotkeyMoved) saved.hotkey = DEFAULTS.hotkey; // once, for people who never changed it
    this.data = sanitize(saved);
  }
  update(patch) {
    this.data = sanitize({ ...this.data, ...patch });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
    return this.data;
  }
}
module.exports = { Settings, sanitize, DEFAULTS };
