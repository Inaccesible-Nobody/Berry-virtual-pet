// Berry's own schedule: when to nag you about a break, wander off, or change drinks.
// tick() is called with the time that passed and how long you have been away from the keyboard.
class Life {
  constructor({ settings, emit, random = Math.random }) { Object.assign(this, { settings, emit, random, worked: 0, untilWalkOff: 0, untilItem: 0, recent: [], calmUntil: 0 }); this.plan(); this.untilItem = this.between(5, 9); }
  between(a, b) { return (a + this.random() * (b - a)) * 60; }
  plan() { this.untilWalkOff = this.between(70, 130); }
  // Once a day, checks whether the cache has grown. After an offer, waits a week.
  cacheDue(now = Date.now()) { if (now - (this.checked || 0) < 864e5 || now - (this.settings.data.cacheAsked || 0) < 7 * 864e5) return false; this.checked = now; return true; }
  tick(seconds, { idle = 0, busy = false, away = false } = {}) {
    const c = this.settings.data;
    if (idle >= 300) { this.worked = 0; return; } // you already took a break
    this.worked += seconds;
    if ((this.untilItem -= seconds) <= 0) { this.untilItem = this.between(6, 12); this.emit('item', this.pickItem()); }
    if (busy) return;
    if (c.breakHours && this.worked >= c.breakHours * 3600) { this.worked = 0; this.untilWalkOff = Math.max(this.untilWalkOff, 600); this.emit('break'); return; }
    if (!away && this.worked >= 600 && this.cacheDue()) { this.emit('cache'); return; }
    if (away || !c.walkOffs) return;
    if ((this.untilWalkOff -= seconds) <= 0) { this.plan(); this.emit('walkoff'); }
  }
  pickItem() { const r = this.random(); return !this.settings.data.vices || r < 0.6 ? 'juice' : r < 0.82 ? 'beer' : 'smoke'; }
  // True once you have called four or five times within 45 minutes. Then the count starts over.
  nagged(now = Date.now()) {
    this.calls = (this.calls || []).filter((t) => now - t < 45 * 60000); this.calls.push(now); this.patience ??= this.random() < 0.5 ? 4 : 5;
    if (this.calls.length < this.patience) return false;
    this.calls = []; this.patience = null; return true;
  }
  // True when you have piled on four or more jobs within a minute and a half.
  tooMuch(now = Date.now()) {
    this.recent = this.recent.filter((t) => now - t < 90000); this.recent.push(now);
    if (this.recent.length < 4 || now < this.calmUntil) return false;
    this.recent = []; this.calmUntil = now + 10 * 60000; return true;
  }
}
module.exports = { Life };
