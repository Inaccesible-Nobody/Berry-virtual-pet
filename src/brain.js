const { understand, remark, parseDuration, yesNo, isCancel, clean, bestMatch } = require('./commands');
const { say } = require('./personality');
const { parseWhen, stamp, sayWhen, dayName, midnight } = require('./when');

const duration = (s) => {
  const part = (n, u) => (n ? `${n} ${u}${n === 1 ? '' : 's'}` : '');
  return [part(Math.floor(s / 3600), 'hour'), part(Math.floor((s % 3600) / 60), 'minute'), part(Math.round(s % 60), 'second')].filter(Boolean).join(' ');
};
const pretty = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Decides what to do with a sentence, remembers a question it asked, and builds the reply.
// `actions` does the real work, so tests can pass in a fake one.
class Brain {
  constructor({ settings, actions }) { this.settings = settings; this.actions = actions; this.pending = null; this.misses = 0; this.arguing = 0; }
  get cfg() { return this.settings.data; }
  line(key, vars = {}) { return say(key, { name: this.cfg.name, ...vars }, this.cfg.roastLevel); }
  reply(key, mood = 'happy', vars) { return { text: this.line(key, vars), mood, listen: false }; }
  ask(key, vars, handler) { this.pending = handler; return { text: this.line(key, vars), mood: 'confused', listen: true }; }

  async handle(text) {
    const pending = this.pending, arguing = this.arguing;
    this.arguing = 0;
    this.pending = null;
    try {
      if (pending) {
        if (isCancel(text)) return this.reply('cancel', 'idle');
        if (!clean(text)) return this.reply('silence', 'annoyed');
        const r = await pending(clean(text, this.cfg.name));
        if (r) { this.misses = 0; return r; }
      }
      let cmd = understand(text, this.cfg);
      // "Delete the second one", right after hearing the list
      const drop = this.listed && Date.now() - this.listed.at < 180000 && ['unknown', 'notyet'].includes(cmd.intent) && clean(text, this.cfg.name).match(/^(?:.*\b)?(?:delete|remove|cancel|drop|clear|erase)\s+(.+)$/i);
      if (drop) return this.unplan({ what: drop[1] }, this.listed.list.filter((t) => this.actions.timers.list.includes(t)));
      if (arguing && cmd.intent === 'silence') return this.reply('lastWord', 'happy');
      if (['unknown', 'react'].includes(cmd.intent) && this.cfg.roastLevel > 0) {
        const key = cmd.intent === 'react' ? (['insulted', 'fired'].includes(cmd.key) ? cmd.key : null) : remark(text) || (arguing ? 'comeback' : null);
        if (key) return this.bicker(key, arguing + 1);
      }
      if (cmd.intent !== 'unknown') this.misses = 0;
      const r = await this.run(cmd);
      // Piling on jobs gets a reaction, but never in place of a question.
      if (this.life && !/^(chat|react|serious|cancel|silence|unknown)/.test(cmd.intent) && this.life.tooMuch() && !r.listen) { r.text += ' ' + this.line('overload'); r.mood = 'shocked'; }
      else if (this.life && !pending && !arguing && this.cfg.roastLevel > 0 && !/^(chat|react|serious|cancel|silence|unknown|notyet)/.test(cmd.intent) && this.life.nagged() && !r.listen) r.text = this.line('nagged') + ' ' + r.text;
      return r;
    } catch (e) {
      console.error('[brain]', e);
      return { text: this.line('error', { what: e.friendly || 'Something broke on my side.' }), mood: 'annoyed', listen: false };
    }
  }

  async run(c) {
    const a = this.actions;
    switch (c.intent) {
      case 'silence': return this.reply('silence', 'annoyed');
      case 'cancel': return this.reply('cancel', 'idle');
      case 'notyet': return this.reply('notyet', 'annoyed');
      case 'routine': {
        const r = this.cfg.routines.find((x) => (x.name || x.phrase) === c.name);
        const missing = await a.runRoutine(r);
        const out = this.reply('routine', 'happy', { what: pretty(r.name) });
        if (r.steps.length >= 3) { out.text = this.line('bigRoutine', { what: pretty(r.name), n: r.steps.length }); out.mood = 'shocked'; }
        if (missing.length) { out.text += ` I couldn't find ${missing.join(' or ')}, though.`; out.mood = 'confused'; }
        return out;
      }
      case 'open': return this.open(c);
      case 'close': return c.target ? this.close(c.target) : this.ask('closeAsk', {}, (t) => this.close(t.replace(/^(?:close|the|my)\s+/i, '')));
      case 'google': await a.google(c.query); return this.reply('google', 'happy', { what: c.query });
      case 'question': await a.google(c.query); return this.reply('google', 'happy', { what: c.query[0].toLowerCase() + c.query.slice(1) });
      case 'youtube': await a.youtube(c.query); return this.reply('youtube', 'happy', { what: c.query });
      case 'music.play': return c.query ? this.play(c) : this.ask('playAsk', {}, (t) => this.play({ query: t.replace(/^play\s+/i, ''), kind: 'track' }));
      case 'music.pause': case 'music.resume': case 'music.next': case 'music.previous': {
        const k = c.intent.slice(6); await a.media(k); return this.reply(k, k === 'pause' ? 'idle' : 'music');
      }
      case 'music.what': { const w = await a.nowPlaying(); return w ? this.reply('now', 'music', { what: w }) : this.reply('nowNothing', 'idle'); }
      case 'volume.set': return this.reply('volume', 'happy', { n: await a.volume('set', c.level) });
      case 'volume.step': return this.reply('volume', 'happy', { n: await a.volume('step', c.by) });
      case 'volume.get': return this.reply('volume', 'idle', { n: await a.volume('get') });
      case 'volume.mute': await a.volume('mute', c.on ? 1 : 0); return this.reply(c.on ? 'mute' : 'unmute', 'idle');
      case 'screenshot': await a.screenshot(); return this.reply('screenshot');
      case 'lock': setTimeout(() => a.lock(), 1200); return this.reply('lock', 'idle');
      case 'timer.set': return this.timer(c);
      case 'timer.cancel': return this.reply(a.timers.clearTimers() ? 'timerCancelled' : 'timerNone', 'idle');
      case 'timer.status': { const s = a.timers.next(); return s ? this.reply('timerStatus', 'idle', { what: duration(s) }) : this.reply('timerNone', 'idle'); }
      case 'plan.add': {
        if (c.seconds) return this.keep(c.label, Date.now() + c.seconds * 1000, c.google);
        const known = c.google && !c.when && c.label && this.findPlan(c.label, a.timers.reminders());
        return known ? this.keep(known.label, known.at, true) : this.plan(c.label, c.when, c.google);
      }
      case 'cache': { const mb = a.io.cacheSize(); return mb < 1 ? this.reply('cacheEmpty', 'idle') : this.askClean('cacheAsk', mb); }
      case 'plan.google': return this.toGoogle(c.pick);
      case 'plan.list': return this.agenda(c);
      case 'plan.cancel': return this.unplan(c);
      case 'plan.open': a.io.openReminders(); return this.reply('planOpen', 'happy');
      case 'plan.repeat': return this.reply('noRepeat', 'confused');
      case 'whatsapp': return this.whatsapp(c);
      case 'chat.time': return { text: `It's ${new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}.`, mood: 'idle', listen: false };
      case 'chat.date': return { text: `It's ${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}.`, mood: 'idle', listen: false };
      case 'serious': return { text: this.line('serious'), mood: 'idle', listen: false };
      case 'react': return { ...this.reply(c.key, c.mood), item: c.item && (c.item === 'juice' || this.cfg.vices) ? c.item : undefined };
      case 'chat.leave': return { ...this.reply('leaveAsked', 'annoyed', { how: this.cfg.hotkey ? `Press ${this.cfg.hotkey.replace(/CommandOrControl/, 'Control').replace(/\+/g, ' ')}` : 'Click my tray icon' }), leave: true, asked: true };
      case 'chat.sleep': return this.reply('sleep', 'sleeping');
      case 'chat.shutup': return this.reply('shutup', 'annoyed');
      case 'chat.roast': case 'chat.joke': case 'chat.who': case 'chat.help': case 'chat.thanks': case 'chat.hello': case 'chat.howareyou':
        return this.reply(c.intent.slice(5), 'happy');
      default:
        if (++this.misses >= 2) { this.misses = 0; return this.reply('giveup', 'annoyed'); }
        return { text: this.line('unknown', { text: c.text }), mood: 'confused', listen: true };
    }
  }

  // Argues back and keeps listening for your answer, for a few rounds. Any command still works in between.
  bicker(key, round) {
    const over = round >= 5, r = this.reply(over ? 'argueDone' : key, key === 'sweet' || key === 'better' ? 'happy' : key === 'really' || key === 'fired' || key === 'threat' ? 'shocked' : 'annoyed');
    this.arguing = over ? 0 : round; this.misses = 0; r.listen = !over; return r;
  }

  async open(c) {
    const { opened, missing } = await this.actions.open(c.target, c.background);
    if (missing.length) {
      const what = missing.join(' and ');
      return this.ask('openAsk', { what }, async (t) => {
        const y = yesNo(t);
        if (y === true) { await this.actions.google(what); return this.reply('google', 'happy', { what }); }
        return y === false ? this.reply('cancel', 'idle') : null;
      });
    }
    return this.reply(c.background ? 'openbg' : 'open', 'happy', { what: opened.join(' and ') });
  }

  async close(target) {
    const { closed, missing, stuck, sites } = await this.actions.close(target), and = (l) => l.join(' and '), away = missing.filter((x) => !sites.includes(x)), out = [];
    if (closed.length) out.push(this.line('close', { what: and(closed) }));
    if (stuck.length) out.push(this.line('closeStuck', { what: and(stuck) }));
    if (sites.length) out.push(this.line('closeSite', { what: and(sites) }));
    if (away.length) out.push(this.line('closeNone', { what: pretty(and(away)), verb: away.length > 1 ? "aren't" : "isn't" }));
    return { text: out.join(' '), mood: stuck.length || sites.length ? 'confused' : closed.length ? 'happy' : 'idle', listen: false };
  }

  async play(c) {
    const r = await this.actions.play(c.query, c.kind);
    if (r.status === 'playing') return this.reply('play', 'music', { what: r.what });
    if (r.status === 'none') return this.reply('playNone', 'confused', { what: c.query });
    return this.reply('playSearch', 'music', { what: c.query });
  }

  timer(c) {
    const set = (seconds) => {
      this.actions.timers.add(seconds, c.label, c.reminder);
      return this.reply(c.reminder ? 'reminderSet' : 'timerSet', 'happy', { what: duration(seconds) });
    };
    if (c.seconds) return set(c.seconds);
    return this.ask('timerAsk', {}, (t) => {
      const s = parseDuration(t) || (/^\d+$/.test(t.trim()) ? Number(t) * 60 : null);
      return s ? set(s) : null;
    });
  }

  // Nothing is deleted without a clear yes.
  askClean(key, n, until = Infinity) {
    return this.ask(key, { n, how: this.cfg.hotkey ? `Press ${this.cfg.hotkey.replace(/\+/g, ' ')}` : 'Click me' }, async (t) => {
      const y = Date.now() < until ? yesNo(t) : null; return y === true ? this.reply('cacheGone', 'happy', { n: await this.actions.io.clearCache() }) : y === false ? this.reply('cacheKept', 'idle') : null;
    });
  }
  // Berry brings it up himself. The microphone stays off until you call.
  offerClean(n) { return { ...this.askClean('cacheOffer', n, Date.now() + 15 * 60000), listen: false }; }

  // Saves a reminder, asking for whatever is missing first. It stays with Berry unless you said Google.
  plan(what, when, google) {
    const read = (t, day) => parseWhen(/^\d{1,2}([:.]\d{2})?$/.test(t.trim()) ? 'at ' + t : t, new Date(), day);
    if (!when) return this.ask('planWhen', {}, (t) => { const w = read(t); if (w) return this.plan(what, w, google); const s = parseDuration(t); return s ? this.keep(what, Date.now() + s * 1000, google) : null; });
    if (!when.timed) return this.ask('planTime', { when: dayName(when.day) }, (t) => {
      if (/\b(any ?time|whenever|doesnt matter|you (pick|choose|decide))\b/i.test(t.replace(/'/g, ''))) return this.plan(what, { ...when, minutes: 540, timed: true }, google);
      const w = read(t, when.day); return w?.timed ? this.plan(what, w, google) : null;
    });
    if (!what) return this.ask('planWhat', {}, (t) => this.plan(t.replace(/^(?:remind me )?(?:to|about|that)\s+/i, ''), when, google));
    const at = stamp(when.day, when.minutes);
    if (at <= Date.now()) return this.ask('planPast', { when: sayWhen(at) }, (t) => { const w = read(t); return w ? this.plan(what, w, google) : null; });
    return this.keep(what, at, google);
  }
  async keep(what, at, google) {
    what = pretty(what || 'Reminder');
    if (google) await this.actions.googleEvent(what, at); else this.lastPlan = this.actions.timers.addAt(at, what, true);
    return this.reply(google ? 'planGoogle' : 'planSet', 'happy', { what, when: sayWhen(at) });
  }
  // Copies a reminder Berry already has to Google Calendar: the last one added, or the one you name.
  toGoogle(pick) {
    const l = this.actions.timers.reminders(), t = !pick && l.includes(this.lastPlan) ? this.lastPlan : l.length === 1 ? l[0] : null;
    if (t) return this.keep(t.label, t.at, true);
    if (!l.length) return this.ask('planWhat', {}, (x) => this.plan(x.replace(/^(?:to|about|that)\s+/i, ''), null, true));
    return this.ask('planOne', {}, (x) => { const hit = this.findPlan(x, l); return hit ? this.keep(hit.label, hit.at, true) : this.reply('planNotFound', 'confused', { what: x }); });
  }
  findPlan(what, l) { return bestMatch(what, l, (t) => t.label || '', 0.6)?.item || l.find((t) => (t.label || '').toLowerCase().includes(what.toLowerCase().replace(/^the | (?:reminder|task|one)$/g, ''))); }
  agenda({ day, week }) {
    const now = new Date(), from = day ? +day : 0, to = day ? +midnight(day, 1) : week ? +midnight(now, 7) : Infinity;
    const l = this.actions.timers.reminders().filter((t) => t.at >= from && t.at < to), scope = day ? ' ' + dayName(day) : week ? ' in the next seven days' : '';
    if (!l.length) return this.reply('planNone', 'idle', { scope });
    this.listed = { at: Date.now(), list: l };
    const first = l.slice(0, 3).map((t) => `${pretty(sayWhen(t.at).replace(/^on /, ''))}, ${t.label || 'a reminder'}.`), more = l.length - first.length;
    return { text: `${l.length === 1 ? 'One thing' : l.length + ' things'}${scope || ' coming up'}. ${first.join(' ')}${more ? ` And ${more} more. Say open my reminders to see them all.` : ''}`, mood: l.length > 3 ? 'shocked' : 'happy', listen: false };
  }
  // Removes reminders: all of them, or the ones you describe by name, number, day or time. Always asks first.
  unplan({ all, what }, l = this.actions.timers.reminders()) {
    if (!l.length) return this.reply('planNone', 'idle', { scope: '' });
    const T = this.actions.timers, name = (t) => t.label || 'a reminder', join = (x) => (x.length > 1 ? `${x.slice(0, -1).join(', ')} and ${x.at(-1)}` : x[0]);
    const confirm = (gone) => this.ask('planSure', { what: gone.length === 1 ? `"${name(gone[0])}", ${sayWhen(gone[0].at)}` : gone.length === l.length && l.length > 3 ? `all ${gone.length} reminders` : `${gone.length} reminders: ${join(gone.map(name))}` }, (t) => {
      const y = yesNo(t); if (y === false) return this.reply('planKept', 'idle'); if (y !== true) return null;
      T.remove(gone); return this.reply('planGone', 'idle', { what: gone.length === 1 ? pretty(name(gone[0])) : `${gone.length} reminders` });
    });
    const hits = all ? l : what ? this.selectPlans(what, l) : l.length === 1 ? l : [];
    if (hits.length) return confirm(hits);
    const some = l.slice(0, 5).map((t, i) => `${i + 1}, ${name(t)}, ${sayWhen(t.at)}.`).join(' ') + (l.length > 5 ? ` And ${l.length - 5} more.` : '');
    return this.ask(what ? 'planMissing' : 'planWhich', { what, list: some }, (t) => { const x = this.selectPlans(t, l); return x.length ? confirm(x) : null; });
  }
  selectPlans(text, l) {
    const s = text.toLowerCase().replace(/[.!?"]/g, '').trim(); if (/^(all|both|everything|them all|them|every one|all of (them|it)|both of them)$/.test(s)) return l;
    const NTH = { first: 1, '1st': 1, one: 1, second: 2, '2nd': 2, two: 2, third: 3, '3rd': 3, three: 3, fourth: 4, '4th': 4, four: 4, fifth: 5, '5th': 5, five: 5 };
    const one = (x) => {
      const m = x.match(/^(?:the )?(?:number |no )?(\w+?)(?: one| reminder)?$/), n = m && (NTH[m[1]] || (/^\d$/.test(m[1]) ? Number(m[1]) : 0));
      if (m?.[1] === 'last') return [l.at(-1)]; if (n) return l[n - 1] ? [l[n - 1]] : [];
      const w = parseWhen(x.replace(/^(?:the )?(?=\d)/, 'at ')) , bare = w && !w.rest.replace(/\b(the|one|ones|reminder|for|at|on)\b/g, '').trim();
      if (bare) return l.filter((t) => { const d = new Date(t.at); return (!w.dated || +midnight(d) === +midnight(w.day)) && (!w.timed || (d.getHours() * 60 + d.getMinutes()) % 720 === w.minutes % 720); });
      const hit = x.length > 2 && this.findPlan(x, l); return hit ? [hit] : [];
    };
    const whole = one(s); if (whole.length) return whole;
    const parts = s.split(/\s*(?:,|\band\b)\s*/).filter(Boolean).map(one); return parts.every((x) => x.length) ? l.filter((t) => parts.flat().includes(t)) : [];
  }

  async whatsapp(c) {
    if (!c.to) return this.ask('waWho', {}, (t) => this.whatsapp({ ...c, to: t.replace(/^(?:to|message|text)\s+/i, '') }));
    if (!c.message) return this.ask('waWhat', {}, (t) => this.whatsapp({ ...c, message: t }));
    const contact = bestMatch(c.to, this.cfg.contacts, (x) => x.name, 0.7)?.item;
    const message = pretty(c.message);
    await this.actions.whatsapp(contact?.phone || null, message);
    return contact ? this.reply('waReady', 'happy', { what: contact.name }) : this.reply('waUnknown', 'confused', { what: c.to });
  }

  breakTime() { return { ...this.reply('break', 'happy', { n: this.cfg.breakHours === 1 ? 'an hour' : `${this.cfg.breakHours} hours` }), item: 'juice' }; }
  walkOff() { return { ...this.reply('walkOff', 'annoyed'), leave: true }; }
  timerDone(t) {
    if (t.reminder && Date.now() - t.at > 120000) return this.reply('planLate', 'shocked', { what: t.label || 'a reminder', when: sayWhen(t.at) });
    return t.reminder && t.label ? this.reply('reminderDone', 'happy', { what: t.label }) : this.reply('timerDone', 'happy');
  }
}
module.exports = { Brain, duration };
