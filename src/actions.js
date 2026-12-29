const fs = require('node:fs');
const path = require('node:path');
const { bestMatch, plain, score } = require('./commands');

const SITES = { youtube: 'https://www.youtube.com', gmail: 'https://mail.google.com', google: 'https://www.google.com', 'google drive': 'https://drive.google.com', drive: 'https://drive.google.com',
  'google docs': 'https://docs.google.com', 'google sheets': 'https://sheets.google.com', 'google maps': 'https://maps.google.com', maps: 'https://maps.google.com', 'google calendar': 'https://calendar.google.com',
  calendar: 'https://calendar.google.com', instagram: 'https://www.instagram.com', facebook: 'https://www.facebook.com', twitter: 'https://x.com', x: 'https://x.com', linkedin: 'https://www.linkedin.com',
  reddit: 'https://www.reddit.com', github: 'https://github.com', netflix: 'https://www.netflix.com', 'prime video': 'https://www.primevideo.com', amazon: 'https://www.amazon.in', chatgpt: 'https://chatgpt.com',
  claude: 'https://claude.ai', pinterest: 'https://www.pinterest.com', behance: 'https://www.behance.net', dribbble: 'https://dribbble.com', canva: 'https://www.canva.com', figma: 'https://www.figma.com', notion: 'https://www.notion.so',
  whatsapp: 'https://web.whatsapp.com', spotify: 'https://open.spotify.com' };
const ALIASES = { chrome: 'google chrome', 'vs code': 'visual studio code', vscode: 'visual studio code', code: 'visual studio code', explorer: 'file explorer', files: 'file explorer', edge: 'microsoft edge', calc: 'calculator', 'what sapp': 'whatsapp', 'whats app': 'whatsapp' };
const PLACES = { downloads: 'downloads', documents: 'documents', pictures: 'pictures', desktop: 'desktop', music: 'music', videos: 'videos' };
const KEYS = { next: 176, previous: 177, pause: 179, resume: 179 };

// Drops bracketed asides (birth dates, pronunciations) and keeps it short enough to say out loud.
function shorten(text, max = 220) {
  let t = text.replace(/\s+/g, ' '), before;
  do { before = t; t = t.replace(/\s*\([^()]*\)/g, ''); } while (t !== before);
  t = t.replace(/\s+([,.;])/g, '$1').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max), stop = cut.lastIndexOf('. ');
  return stop > 30 ? cut.slice(0, stop + 1) : cut.replace(/[,;]?\s+\S*$/, '') + '…';
}

// io = { openUrl, openPath, folder(name), capture(file) }: supplied by Electron, or faked in tests.
class Actions {
  constructor({ settings, helper, spotify, timers, io }) { Object.assign(this, { settings, helper, spotify, timers, io }); this.apps = []; this.scanned = 0; }

  async scan() {
    this.scanned = Date.now();
    const list = await this.helper.send('apps');
    this.apps = (Array.isArray(list) ? list : []).filter((a) => a?.name && a?.id && !/uninstall|readme|release notes|website/i.test(a.name));
  }
  findApp(name) { return bestMatch(ALIASES[name] || name, this.apps, (a) => a.name); }

  async resolve(target) {
    const name = plain(target);
    if (!this.apps.length) await this.scan().catch(() => {});
    const folder = name.replace(/ folder$/, '');
    if (PLACES[folder]) return { label: folder, run: () => this.io.openPath(this.io.folder(PLACES[folder])) };
    if (/^(windows |pc |computer )?settings$/.test(name)) return { label: 'Settings', run: () => this.io.openUrl('ms-settings:') };
    let app = this.findApp(name);
    if (app?.score >= 0.99 || (app && ALIASES[name])) return this.appTarget(app.item);
    if (SITES[name]) return { label: target, run: () => this.io.openUrl(SITES[name]) };
    const url = target.trim().toLowerCase().replace(/\s+dot\s+/g, '.');
    if (/^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/\S*)?$/.test(url)) return { label: url, run: () => this.io.openUrl(/^https?:/.test(url) ? url : 'https://' + url) };
    if (!app && Date.now() - this.scanned > 60000) { await this.scan().catch(() => {}); app = this.findApp(name); }
    return app ? this.appTarget(app.item) : null;
  }
  appTarget(app) {
    return { label: app.name, run: (bg) => this.helper.send(`launch ${bg ? 'min' : 'normal'} ${Buffer.from(app.id, 'utf8').toString('base64')}`) };
  }

  async open(target, background) {
    let parts = [target];
    // "Figma and Chrome" is two things, but "Command and Conquer" may be one app.
    if (/,|\band\b/i.test(target) && !(await this.resolve(target))) parts = target.split(/\s*,\s*(?:and\s+)?|\s+and\s+/i).filter(Boolean);
    const opened = [], missing = [];
    for (const p of parts) {
      const t = await this.resolve(p.replace(/^(?:open|the|my)\s+/i, ''));
      if (t) { await t.run(background); opened.push(t.label); } else missing.push(p);
    }
    return { opened, missing };
  }
  async runRoutine(r) {
    const missing = [];
    for (const step of r.steps) {
      try {
        // Full paths and full URLs work here because you typed them in settings yourself.
        if (/^https?:\/\//i.test(step)) await this.io.openUrl(step);
        else if (path.win32.isAbsolute(step)) { if (!fs.existsSync(step)) throw new Error('missing'); await this.io.openPath(step); }
        else { const t = await this.resolve(step); if (!t) throw new Error('missing'); await t.run(r.background); }
      } catch { missing.push(step); }
    }
    return missing;
  }
  google(q) { return this.io.openUrl('https://www.google.com/search?q=' + encodeURIComponent(q)); }
  // A short answer from Wikipedia, or null when it has no page that is clearly about the subject.
  async lookup(subject) {
    const q = new URLSearchParams({ action: 'query', format: 'json', formatversion: 2, generator: 'search', gsrsearch: subject, gsrlimit: 3, prop: 'extracts|pageprops', ppprop: 'disambiguation', exintro: 1, explaintext: 1, exsentences: 2, exlimit: 3 });
    try {
      const signal = AbortSignal.timeout(5000);
      let found;
      // Wikipedia's search sometimes answers with nothing for a page that exists, so an empty reply gets two more tries.
      for (let i = 0; i < 3 && !found?.length; i++) {
        if (i) await new Promise((done) => setTimeout(done, 300));
        const r = await (this.io.fetch || fetch)('https://en.wikipedia.org/w/api.php?' + q, { headers: { 'User-Agent': 'desktop-pet/1.0' }, signal });
        if (!r.ok) return null;
        found = (await r.json()).query?.pages;
      }
      const pages = (found || []).filter((p) => p.extract && !p.pageprops).sort((x, y) => x.index - y.index);
      const page = pages.map((p) => ({ p, s: score(subject, p.title.replace(/\s*\(.*\)$/, '')) })).filter((x) => x.s >= 0.84).sort((x, y) => y.s - x.s || x.p.index - y.p.index)[0]?.p;
      return page ? shorten(page.extract) : null;
    } catch { return null; }
  }
  youtube(q) { return this.io.openUrl('https://www.youtube.com/results?search_query=' + encodeURIComponent(q)); }
  whatsapp(phone, message) { return this.io.openUrl(`whatsapp://send?${phone ? `phone=${phone}&` : ''}text=${encodeURIComponent(message)}`); }

  async play(query, kind) {
    if (!this.spotify.connected) { await this.io.openUrl('spotify:search:' + encodeURIComponent(query)); return { status: 'search' }; }
    const what = await this.spotify.play(query, kind);
    return what ? { status: 'playing', what } : { status: 'none' };
  }
  async media(k) {
    if (this.spotify.connected) { try { return await this.spotify.media(k); } catch (e) { if (k === 'resume') throw e; } }
    return this.helper.send('key ' + KEYS[k]);
  }
  nowPlaying() {
    if (!this.spotify.connected) throw Object.assign(new Error('not connected'), { friendly: 'Connect Spotify in settings and I can tell you.' });
    return this.spotify.nowPlaying();
  }
  volume(verb, n = '') { return this.helper.send(`${verb} ${n}`.trim()); }
  lock() { return this.helper.send('lock'); }
  async screenshot() {
    const dir = path.join(this.io.folder('pictures'), this.settings.data.name.replace(/[<>:"/\\|?*.]/g, '') || 'Pet');
    fs.mkdirSync(dir, { recursive: true });
    const d = new Date(), z = (n) => String(n).padStart(2, '0');
    const file = path.join(dir, `Screenshot ${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}.${z(d.getMinutes())}.${z(d.getSeconds())}.png`);
    await this.io.capture(file);
    return file;
  }
}
module.exports = { Actions, shorten };
