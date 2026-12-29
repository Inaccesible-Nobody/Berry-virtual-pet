const fs = require('node:fs');
// Timers survive a restart. One that ran out while the pet was closed goes off on the next start.
class Timers {
  constructor(file, onDone) {
    this.file = file; this.onDone = onDone; this.list = []; this.handles = new Map();
    let saved = []; try { saved = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
    for (const t of Array.isArray(saved) ? saved : []) if (Number.isFinite(t?.at)) { this.list.push(t); this.arm(t); }
  }
  save() { fs.writeFileSync(this.file, JSON.stringify(this.list)); }
  arm(t) {
    const left = t.at - Date.now();
    this.handles.set(t, setTimeout(() => {
      if (t.at - Date.now() > 50) return this.arm(t);
      this.handles.delete(t); this.list = this.list.filter((x) => x !== t); this.save(); this.onDone(t);
    }, Math.max(0, Math.min(left, 2 ** 31 - 1))));
  }
  add(seconds, label, reminder) { const t = { at: Date.now() + seconds * 1000, label, reminder }; this.list.push(t); this.arm(t); this.save(); }
  next() { return this.list.length ? Math.max(1, Math.round((Math.min(...this.list.map((t) => t.at)) - Date.now()) / 1000)) : null; }
  clear() { const n = this.list.length; for (const h of this.handles.values()) clearTimeout(h); this.handles.clear(); this.list = []; this.save(); return n; }
}
module.exports = { Timers };
