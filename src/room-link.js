const http = require('node:http');
const { timingSafeEqual } = require('node:crypto');
const PORT = Number(process.env.PET_PORT) || 47823;

// A private line between Berry and the wallpaper on this PC. It only listens on this computer,
// and only answers a wallpaper that has the secret key saved inside it.
class RoomLink {
  constructor({ key, onAct, onCount, port = PORT }) { Object.assign(this, { key, onAct, onCount, port, clients: new Set(), last: {} }); }
  start() {
    this.server = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1'), head = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Private-Network': 'true', 'Access-Control-Allow-Methods': 'GET, POST' };
      if (req.method === 'OPTIONS') return res.writeHead(204, head).end();
      const given = Buffer.from(u.searchParams.get('key') || ''), want = Buffer.from(this.key);
      if (given.length !== want.length || !timingSafeEqual(given, want)) return res.writeHead(403).end();
      if (req.method === 'GET' && u.pathname === '/events') {
        res.writeHead(200, { ...head, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
        this.clients.add(res); this.onCount(this.clients.size); res.write(`data: ${JSON.stringify(this.last)}\n\n`);
        res.on('close', () => { this.clients.delete(res); this.onCount(this.clients.size); });
      } else if (req.method === 'POST' && u.pathname === '/act') { res.writeHead(204, head).end(); this.onAct(u.searchParams.get('do')); } else res.writeHead(404, head).end();
    });
    this.server.on('error', (e) => console.error('[room]', e.message));
    this.server.listen(this.port, '127.0.0.1');
    this.beat = setInterval(() => { for (const c of this.clients) c.write(': hi\n\n'); }, 15000);
  }
  send(patch) { Object.assign(this.last, patch); for (const c of this.clients) c.write(`data: ${JSON.stringify(patch)}\n\n`); }
  stop() { clearInterval(this.beat); for (const c of this.clients) c.end(); this.server?.close(); }
}
module.exports = { RoomLink, PORT };
