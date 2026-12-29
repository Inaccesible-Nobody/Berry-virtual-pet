const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { bestMatch } = require('./commands');

const REDIRECT = 'http://127.0.0.1:8888/callback';
const SCOPES = 'user-read-playback-state user-modify-playback-state user-read-currently-playing playlist-read-private';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const friendly = (msg) => Object.assign(new Error(msg), { friendly: msg });

// Signs in with PKCE, which needs only the Client ID and never a secret.
class Spotify {
  constructor({ dir, clientId, openUrl, crypt, fetch: f = fetch }) {
    Object.assign(this, { clientId, openUrl, crypt, fetch: f, file: path.join(dir, 'spotify.bin') });
    try { this.token = JSON.parse(crypt.decrypt(fs.readFileSync(this.file))); } catch { this.token = null; }
  }
  get connected() { return Boolean(this.clientId() && this.token?.refresh_token && this.token.client === this.clientId()); }
  save(t) {
    this.token = { access_token: t.access_token, refresh_token: t.refresh_token || this.token?.refresh_token, expires: Date.now() + (t.expires_in - 60) * 1000, client: this.clientId() };
    fs.writeFileSync(this.file, this.crypt.encrypt(JSON.stringify(this.token)));
  }
  disconnect() { this.token = null; fs.rmSync(this.file, { force: true }); }

  async connect() {
    if (!this.clientId()) throw friendly('Add your Spotify Client ID first.');
    this.cancelConnect?.();
    const verifier = crypto.randomBytes(48).toString('base64url');
    const state = crypto.randomBytes(16).toString('hex');
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    const code = await new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => {
        const u = new URL(req.url, REDIRECT);
        if (u.pathname !== '/callback' || u.searchParams.get('state') !== state) { res.writeHead(404).end(); return; }
        const c = u.searchParams.get('code');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' });
        res.end(`<body style="font:18px Segoe UI;display:grid;place-items:center;height:90vh">${c ? 'Spotify is connected. You can close this tab.' : 'Spotify was not connected. You can close this tab.'}`);
        c ? done(resolve, c) : done(reject, friendly('Spotify sign-in was declined.'));
      });
      const timer = setTimeout(() => done(reject, friendly('Spotify sign-in timed out.')), 180000);
      const done = (fn, v) => { clearTimeout(timer); server.close(); this.cancelConnect = null; fn(v); };
      this.cancelConnect = () => done(reject, friendly('Spotify sign-in was restarted.'));
      server.on('error', () => done(reject, friendly('Port 8888 is busy. Close whatever is using it and try again.')));
      server.listen(8888, '127.0.0.1', () => this.openUrl('https://accounts.spotify.com/authorize?' + new URLSearchParams({
        client_id: this.clientId(), response_type: 'code', redirect_uri: REDIRECT, scope: SCOPES, state, code_challenge_method: 'S256', code_challenge: challenge })));
    });
    await this.exchange({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, code_verifier: verifier });
  }
  async exchange(body) {
    const r = await this.fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: this.clientId(), ...body }) });
    if (!r.ok) {
      if (body.grant_type === 'refresh_token' && r.status === 400) this.disconnect();
      throw friendly('Spotify sign-in failed. Reconnect it in settings.');
    }
    this.save(await r.json());
  }
  async api(method, url, body) {
    if (Date.now() > this.token.expires) await (this.refreshing ??= this.exchange({ grant_type: 'refresh_token', refresh_token: this.token.refresh_token }).finally(() => { this.refreshing = null; }));
    const r = await this.fetch('https://api.spotify.com/v1' + url, { method, headers: { Authorization: `Bearer ${this.token.access_token}`, ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(10000) });
    if (r.status === 204) return null;
    const text = await r.text();
    let data = null; try { data = JSON.parse(text); } catch {}
    if (r.ok) return data;
    const reason = data?.error?.reason;
    if (r.status === 401) throw friendly('Spotify needs reconnecting in settings.');
    if (r.status === 403) throw friendly(reason === 'PREMIUM_REQUIRED' ? 'Spotify says this needs Premium.' : "Spotify won't allow that right now.");
    if (r.status === 429) throw friendly('Spotify wants a short break. Try again in a minute.');
    throw Object.assign(new Error(`Spotify ${r.status} ${text.slice(0, 200)}`), { status: r.status, friendly: 'Spotify had a problem with that.' });
  }

  async device() {
    const pick = async () => {
      const list = ((await this.api('GET', '/me/player/devices'))?.devices || []).filter((d) => d.id && !d.is_restricted);
      return list.find((d) => d.is_active) || list.find((d) => d.type === 'Computer') || list[0];
    };
    let d = await pick();
    if (d) return d.id;
    await this.openUrl('spotify:');
    for (let i = 0; i < 12 && !d; i++) { await wait(1200); d = await pick(); }
    if (!d) throw friendly('Spotify is open but not answering. Try again in a moment.');
    return d.id;
  }
  async find(query, kind) {
    const search = async (q, type) => ((await this.api('GET', '/search?' + new URLSearchParams({ q, type, limit: 5 })))?.[type + 's']?.items || []).filter(Boolean);
    if (kind === 'playlist') {
      const mine = ((await this.api('GET', '/me/playlists?limit=50'))?.items || []).filter(Boolean);
      const hit = bestMatch(query, mine, (p) => p.name)?.item;
      if (hit) return hit;
    }
    const by = kind === 'track' && query.match(/^(.+)\s+by\s+(.+)$/i);
    if (by) { const exact = await search(`track:${by[1]} artist:${by[2]}`, 'track'); if (exact[0]) return exact[0]; }
    return (await search(query, kind))[0];
  }
  async play(query, kind) {
    const item = await this.find(query, kind);
    if (!item) return null;
    const device = await this.device();
    await this.api('PUT', `/me/player/play?device_id=${encodeURIComponent(device)}`, kind === 'track' ? { uris: [item.uri] } : { context_uri: item.uri });
    return item.name + (item.artists?.[0] ? ` by ${item.artists[0].name}` : '');
  }
  async media(k) {
    if (k === 'resume') return this.api('PUT', `/me/player/play?device_id=${encodeURIComponent(await this.device())}`);
    if (k === 'pause') return this.api('PUT', '/me/player/pause');
    return this.api('POST', `/me/player/${k}`);
  }
  async nowPlaying() {
    const s = await this.api('GET', '/me/player/currently-playing');
    return s?.is_playing && s.item ? s.item.name + (s.item.artists?.[0] ? ` by ${s.item.artists[0].name}` : '') : null;
  }
}
module.exports = { Spotify, REDIRECT };
