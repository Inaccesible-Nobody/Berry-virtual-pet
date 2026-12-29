const fs = require('node:fs');
// Timers survive a restart. One that ran out while the pet was closed goes off on the next start.
class Timers {
  constructor(file, onDone) {
    this.file = file; this.onDone = onDone; this.list = []; this.handles = new Map();
    let saved = []; try { saved = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
    for (const t of Array.isArray(saved) ? saved : []) if (Number.isFinite(t?.at)) { this.list.push(t); this.arm(t); }
  }
  save() { fs.writeFileSync(this.file, JSON.stringify(this.list)); this.onChange?.(); }
  arm(t) {
    const left = t.at - Date.now();
    this.handles.set(t, setTimeout(() => {
      if (t.at - Date.now() > 50) return this.arm(t);
      this.handles.delete(t); this.list = this.list.filter((x) => x !== t); this.save(); this.onDone(t);
    }, Math.max(0, Math.min(left, 30000)) /* short steps, so a PC that slept still rings on time */));
  }
  add(seconds, label, reminder) { return this.addAt(Date.now() + seconds * 1000, label, reminder); }
  addAt(at, label, reminder) { const t = { at, label, reminder }; this.list.push(t); this.arm(t); this.save(); return t; }
  reminders() { return this.list.filter((t) => t.reminder).sort((a, b) => a.at - b.at); }
  next(any = false) { const l = !any && this.list.some((t) => !t.reminder) ? this.list.filter((t) => !t.reminder) : this.list; return l.length ? Math.max(1, Math.round((Math.min(...l.map((t) => t.at)) - Date.now()) / 1000)) : null; }
  remove(gone) { for (const t of gone) { clearTimeout(this.handles.get(t)); this.handles.delete(t); } this.list = this.list.filter((t) => !gone.includes(t)); this.save(); return gone.length; }
  clearTimers() { return this.remove(this.list.filter((t) => !t.reminder)); } // never touches reminders
  clear() { return this.remove([...this.list]); }
}
module.exports = { Timers };
