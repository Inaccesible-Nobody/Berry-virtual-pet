const { parseWhen } = require('./when');
// Turns a spoken or typed sentence into { intent, ...details }.
// Pure functions only, so everything here can be tested without the app.

const UNITS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

function wordsToNumbers(text) {
  const tens = Object.keys(TENS).join('|');
  const units = Object.keys(UNITS).join('|');
  return text
    .replace(new RegExp(`\\b(${tens})[\\s-]+(${units})\\b`, 'gi'), (_, a, b) => TENS[a.toLowerCase()] + UNITS[b.toLowerCase()])
    .replace(new RegExp(`\\b(${tens})\\b`, 'gi'), (w) => TENS[w.toLowerCase()])
    .replace(new RegExp(`\\b(${units})\\b`, 'gi'), (w) => UNITS[w.toLowerCase()])
    .replace(/\b(?:a|one|1) hundred\b/gi, '100');
}

function parseDuration(text) {
  const t = wordsToNumbers(text.toLowerCase())
    .replace(/half an hour/g, '30 minutes')
    .replace(/(\d+) and a half (hour|minute)s?/g, (_, n, u) => `${Number(n) + 0.5} ${u}s`)
    .replace(/\b(an?) (hour|minute|second)/g, '1 $2');
  let total = 0;
  for (const m of t.matchAll(/(\d+(?:\.\d+)?)[\s-]*(hours?|hrs?|minutes?|mins?|seconds?|secs?)\b/g)) {
    total += Number(m[1]) * (m[2][0] === 'h' ? 3600 : m[2][0] === 'm' ? 60 : 1);
  }
  return total > 0 ? Math.round(total) : null;
}

const DURATION = /(?:for |in |after )?(?:(?:half an hour)|(?:(?:\d+(?:\.\d+)?|an?|[a-z]+(?:[\s-][a-z]+)?)(?: and a half)?[\s-]*(?:hours?|hrs?|minutes?|mins?|seconds?|secs?)))(?:(?: and)? (?:\d+|[a-z]+(?:[\s-][a-z]+)?) (?:minutes?|mins?|seconds?|secs?))?/i;

const plain = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function clean(text, name) {
  let t = String(text).replace(/\[[^\]]*\]|\([^)]*\)|♪/g, ' ').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
  t = t.replace(/[.!?,;\s]+$/, '');
  if (name) {
    // Speech recognition may hear "Barry" for "Berry", so allow one letter of difference.
    const m = t.match(/^(hey|hi|hello|ok|okay|yo)?[,\s]*([\p{L}\p{N}]+)([,.!]?)\s+(?=\S)/iu);
    if (m) {
      const exact = m[2].toLowerCase() === name.toLowerCase();
      const near = (m[1] || m[3]) && name.length > 3 && distance(m[2].toLowerCase(), name.toLowerCase()) <= 1;
      if (exact || near) t = t.slice(m[0].length);
    }
  }
  let before;
  do {
    before = t;
    t = t.replace(/^(?:hey|okay|ok|so|um+|uh+|please|now|just|can you|could you|would you|will you|i want you to|i need you to|i want to|let's|go ahead and)[,\s]+(?=\S)/i, '');
    t = t.replace(/[,\s]+(?:please|for me|thanks|thank you)$/i, '');
  } while (t !== before);
  return t;
}

const yesNo = (text) => {
  const t = plain(text);
  if (/^(yes|yeah|yep|yup|sure|ok|okay|do it|go ahead|please do|of course|go for it|correct|right)\b/.test(t)) return true;
  if (/^(no|nope|nah|dont|do not|cancel|stop|never ?mind|forget it)\b/.test(t)) return false;
  return null;
};
const isCancel = (text) => /^(cancel|stop|never ?mind|forget it|forget about it|nothing|leave it)$/.test(plain(clean(text)));

function parseMessage(t, contacts) {
  const known = [...contacts].map((c) => c.name).filter(Boolean).sort((a, b) => b.length - a.length);
  const result = (to, message) => ({ intent: 'whatsapp', to: to?.trim() || null, message: message?.trim() || null });
  const trimmed = t.replace(/\s+(?:on|via|through|using|over) whats\s?app$/i, '');
  const viaWhatsapp = trimmed !== t;
  let m = trimmed.match(/^tell\s+(.+)$/i);
  if (m) {
    const c = known.find((n) => new RegExp(`^${escapeRe(n)}\\b`, 'i').test(m[1]));
    if (!c && !viaWhatsapp) return null;
    if (c) return result(c, m[1].slice(c.length).replace(/^[,\s]+(?:that\s+)?/i, ''));
    const w = m[1].match(/^(\S+)\s+(?:that\s+)?(.+)$/i);
    return w ? result(w[1], w[2]) : result(m[1]);
  }
  m = trimmed.match(/^(?:(?:send|write|type|draft)\s+)?(?:(?:a|an|the)\s+)?(?:(?:whats\s?app|text|new)\s+)?(?:message|text|whats\s?app|msg)\b(?:\s+(.*))?$/i);
  if (m) {
    let rest = (m[1] || '').replace(/^(?:message\s+)?(?:to\s+)?/i, '');
    if (!rest) return result();
    const s = rest.match(/^(.+?)[,:]?\s+(?:saying(?: that)?|that says|which says|and say(?: that)?|telling (?:him|her|them)(?: that)?)[,:]?\s+(.+)$/i);
    if (s) return result(s[1], s[2]);
    if (/^saying\s+/i.test(rest)) return result(null, rest.replace(/^saying\s+/i, ''));
    const c = known.find((n) => new RegExp(`^${escapeRe(n)}\\b`, 'i').test(rest));
    if (c) return result(c, rest.slice(c.length).replace(/^[,:\s]+(?:that\s+)?/i, ''));
    return result(rest);
  }
  m = trimmed.match(/^send\s+(.+)\s+to\s+(.+)$/i);
  if (m && (viaWhatsapp || known.some((n) => plain(n) === plain(m[2])))) return result(m[2], m[1]);
  return null;
}

const label = (s) => {
  let l = s.replace(/\s+/g, ' ').replace(/\s+,/g, ',').trim(), before;
  do { before = l; l = l.replace(/^(?:to|about|that|for|of|called|named|saying|i need to|i have to|me to|[,:])\s*(?=\s|$|\S)(?<=\s|[,:]|^\w+)/i, (x) => (/[\s,:]$/.test(x) || x === l ? '' : x)).replace(/(?:\s+(?:on|at|for|by|in|to|this|and)|[,:.])$/i, '').trim(); } while (l !== before);
  return /^(this|that|it|something|a thing)?$/i.test(l) ? null : l;
};

function parsePlan(t, p, now) {
  let m;
  if (/^(clear|clean|delete|empty|wipe|remove|free|flush|reset)\b.*\b(cache|cash|temp(orary)? files|junk( files)?)\b/.test(p) && !/\b(chrome|browser|windows|pc|edge|recycle)\b/.test(p) || /^how (big|large|much) is (your|the) (cache|cash)\b/.test(p)) return { intent: 'cache' };
  const LIST = '(?:schedule|tasks?|task list|reminders?|to-?\\s?do(?:s| list)?|agenda|calendar|plans?|list)';
  // Taking something off
  const want = t.replace(/^(?:(?:i(?:'d| would)?(?: really)? (?:like|want|love|need) to|(?:can|could|will|would) you|please|let's)\s+)+/i, ''), first = plain(want);
  if ((m = want.match(/^(?:don'?t|do not|stop|no need to|you don'?t (?:have|need) to)\s+remind(?:ing)? me(?:\s+(?:about|to|of|that))?\b\s*(.*)$/i))) return { intent: 'plan.cancel', all: false, what: label(m[1]) };
  if (/^(cancel|clear|remove|delete|drop|forget|erase|scrap|get rid of)\b/.test(first) && /\b(reminders?|tasks?|schedule|to ?do( list)?|agenda)\b/.test(first)) {
    const what = label(want.replace(/^(?:get rid of|\S+)\s+/i, '').replace(new RegExp(`\\s*\\b(?:from|off|on|in)\\s+(?:my|the)\\s+${LIST}$`, 'i'), '').replace(/^(?:(?:a few|a couple|some|any|one|all|every|both|my|the|that|this|of|an?)\b\s*)+/i, '').replace(/\b(?:reminders?|tasks?|schedule|agenda|to-?\s?do(?: list)?)\b/i, ' '));
    return { intent: 'plan.cancel', all: !what && (/\b(all|every|everything|both)\b/.test(first) || /^clear\b/.test(first)), what };
  }
  // Seeing it
  if (/^(open|launch|bring up|pull up)\s+(?:up )?(?:my |the |your )?(?:list of )?(reminders?|schedule|agenda)( list| page)?$/.test(first)) return { intent: 'plan.open' };
  if (/^((my|the|all|upcoming|all my) )*(reminders|tasks|schedule|agenda|to ?do list)$/.test(first) || /^remind me (what|which|of what|about what)\b.*\b(i have|i need|i got|do i|to do|coming|my (tasks|reminders|schedule|day))\b/.test(first) ||
      /^(what|which|whats)\b.*\b(remind me|reminding me|reminders|on my (list|schedule|agenda|plate))\b/.test(first) || /^(what have you|what did you|what do you have) (saved|save|stored|noted|written down)\b/.test(first) ||
      /\breminders\b/.test(first) && /^(how many|do|are|is|have|any|show|list|read|tell|give|see|view|check|hear|look at|go through|let me|display|say)\b/.test(first)) {
    const w = parseWhen(t, now); return { intent: 'plan.list', day: w?.dated ? w.day : null, week: /\b(this|next) week\b/.test(p) };
  }
  // Google Calendar, only when it is asked for by name
  let google = false;
  const APPS = '(?!\\s+(?:meet|drive|docs?|sheets?|slides|forms|maps|ads|chrome|photos|search|pay|play|home|maps)\\b)', CAL = "google(?:'s)?(?:\\s+(?:calend[ae]r|tasks?|reminders?|schedule))", ADD = /^(?:also |now |then |and )?(?:add|put|save|send|create|make|set|schedule|sync|copy|move)\b/i;
  const strip = (re, by = ' ') => { if (!google && re.test(t)) { google = true; t = t.replace(re, by).replace(/\s+/g, ' ').trim(); } };
  const there = `(?:to|on|in|into|onto|with|using|via)\\s+(?:my |the )?`;
  if (/\bgoogle\b/i.test(t)) {
    if (/\bremind me\b/i.test(t)) {
      strip(new RegExp(`[\\s,]*(?:\\band )?(?:also )?\\b(?:add|put|save) (?:it|this|that) (?:also |too )?${there}google(?: calend[ae]r| tasks)?\\b`, 'i')); strip(new RegExp(`\\bremind me ${there}google${APPS}(?: calend[ae]r| tasks)?\\b`, 'i'), 'remind me'); strip(new RegExp(`\\b(?:on|in|using|via)\\s+(?:my |the )?${CAL}\\b`, 'i')); strip(new RegExp(`^${there}google${APPS}(?: calend[ae]r| tasks)?\\b,?`, 'i'));
    } else if (ADD.test(t)) {
      strip(new RegExp(`\\s*\\b${there}(?:${CAL}|google${APPS})\\b`, 'i')); strip(/\bgoogle(?: calend[ae]r)?\s+(?=(?:reminder|event|task|entry)\b)/i, '');
    }
    if (google) t = t.replace(/^(?:also|now|then|and)\s+/i, '').replace(/\b(?:too|also|as well|please)$/i, '').trim();
  }
  if (google && (m = t.match(/^\w+\s+(?:(?:this|that|it|them|these|those)(?: (?:one|reminder|task|event)s?)?|(?:the|my) (?:last |latest )?(?:one|reminder|task|event))?$/i))) return { intent: 'plan.google' };
  if (google && /^\w+\s+(?:all )?(?:of )?(?:my |the )?(?:reminders|tasks|schedule)$/i.test(t)) return { intent: 'plan.google', pick: true };

  // Adding something
  let body = null;
  if ((m = t.match(/^(.*?)\bremind me\b\s*(.*)$/i))) { const before = m[1] && parseWhen(m[1], now); if (!m[1] || (before && !before.rest.replace(/[,\s]|on|at/g, ''))) body = `${m[2]} ${m[1]}`; }
  if (body == null && ((m = t.match(new RegExp(`^(?:add|set|create|make|put|new)\\s+(?:up\\s+)?(?:(?:a|an|the|new|another)\\s+)*(?:reminder|task|to-?\\s?do)\\b\\s*(.*)$`, 'i'))) || (m = t.match(new RegExp(`^(?:add|put)\\s+(.+?)\\s+(?:to|on|in)\\s+(?:my|the)\\s+${LIST}\\b(.*)$`, 'i'))) || (m = t.match(/^schedule\s+(.+)$/i)))) body = `${m[1]} ${m[2] || ''}`;
  if (body == null && google) body = t.replace(/^\w+\s+(?:(?:an?|the) )?(?:new )?(?:(?:event|entry)\b\s*)?/i, '');
  if (body != null) {
    if (/\b(every|each) (day|morning|evening|night|week|month|year|hour|mon|tues|wednes|thurs|fri|satur|sun)|\bdaily\b|\bweekly\b/i.test(body)) return { intent: 'plan.repeat' };
    const when = parseWhen(body, now);
    if (when) return { intent: 'plan.add', label: label(when.rest), when, ...(google && { google }) };
    const d = body.match(DURATION), seconds = d ? parseDuration(d[0]) : null;
    if (seconds) return { intent: google ? 'plan.add' : 'timer.set', seconds, label: label(body.replace(d[0], ' ')), ...(google ? { google } : { reminder: true }) };
    return { intent: 'plan.add', label: label(body), when: null, ...(google && { google }) };
  }
  // Asking about it
  if (/^(open|launch|start|close|play|google|search)\b/.test(p)) return null;
  if (/\bmy (schedule|tasks?|reminders?|to ?dos?( list)?|agenda|day|plans?|calendar)\b/.test(p) && /^(what|whats|show|tell|read|list|check|how|do|is|give|any|whens|when|my)\b/.test(p) || /\b(upcoming|pending|scheduled) (tasks?|reminders?|things?|events?)\b/.test(p) || /^(any|what|show|list|read)( are)?( the)? (tasks|reminders)\b/.test(p) ||
      /^(what|whats|do|is|anything|am|what else)\b.*\b(do i have|have i got|i have (anything|something)|i have to do|coming up|planned|scheduled|on for|am i doing|i free|i busy)\b/.test(p) || /^whats next( for me)?$/.test(p)) {
    const w = parseWhen(t, now); return { intent: 'plan.list', day: w?.dated ? w.day : null, week: /\b(this|next) week\b/.test(p) };
  }
  return null;
}

// "Close Spotify, I'm done with it" is about Spotify, not about being done.
const dropReason = (s) => s.replace(/[,.;]\s*(?:i|i'm|i've|im|it|it's|because|cause|cuz|you|we|that|that's|this|my)\b.*$/i, '').replace(/\s+(?:because|cause|cuz|since i|as i)\b.*$/i, '');

function parse(text, { name = '', contacts = [], routines = [], now = new Date() } = {}) {
  const t = clean(text, name);
  const p = plain(t);
  if (!p) return { intent: 'silence' };

  for (const r of routines) {
    const phrase = plain(r.phrase || '');
    if (phrase && ` ${p} `.includes(` ${phrase} `)) return { intent: 'routine', name: r.name || r.phrase };
  }
  if (isCancel(t)) return { intent: 'cancel' };

  let m;
  // Messages first: their text may contain any other command word.
  const msg = parseMessage(t, contacts);
  if (msg) return msg;
  // Checked on the full sentence, and never answered with a joke.
  if (/\b(kill myself|want to die|end my life|suicid\w*|hurt myself|self harm)\b/.test(plain(text))) return { intent: 'serious' };

  // Reminders with a date, and questions about what is coming up
  const plan = parsePlan(t, p, now);
  if (plan) return plan;

  // Timers
  if (/\b(cancel|stop|clear|remove|delete)\b.*\b(timers?|alarm)\b/.test(p)) return { intent: 'timer.cancel' };
  if (/\b(how (long|much time)|time left)\b.*\b(left|timer|remaining)\b/.test(p)) return { intent: 'timer.status' };
  if (/\btimer\b/.test(p) || /^(set|start) (an? )?alarm (for|in)\b/.test(p)) return { intent: 'timer.set', seconds: parseDuration(t), label: null, reminder: false };

  // YouTube
  if ((m = t.match(/^open youtube and (?:play|search(?: for)?|find|look up)\s+(.+)$/i)) ||
      (m = t.match(/^(?:search|look on|check)\s+youtube\s+(?:for\s+)?(.+)$/i)) ||
      (m = t.match(/^(?:play|search(?: for)?|find|look up|show me|watch)\s+(.+?)\s+(?:on|in|from)\s+youtube$/i)) ||
      (m = t.match(/^youtube\s+(.+)$/i))) return { intent: 'youtube', query: m[1] };

  // Volume
  if (/^(unmute|sound on|turn (the )?(sound|volume) (back )?on)\b/.test(p)) return { intent: 'volume.mute', on: false };
  if (/^(mute|silence|shut up|be quiet|turn (the )?(sound|volume) off)\b/.test(p)) {
    return /^(shut up|be quiet|silence)/.test(p) ? { intent: 'chat.shutup' } : { intent: 'volume.mute', on: true };
  }
  if (/\bvolume\b/.test(p) || /^(louder|quieter|softer|turn it (up|down))\b/.test(p)) {
    const n = wordsToNumbers(p).match(/\b(\d{1,3})\b/);
    const down = /\b(down|lower|decrease|reduce|quieter|softer)\b/.test(p);
    const up = /\b(up|raise|increase|louder|higher)\b/.test(p);
    if (/\b(max|maximum|full)\b/.test(p)) return { intent: 'volume.set', level: 100 };
    if (/\bhalf\b/.test(p)) return { intent: 'volume.set', level: 50 };
    if (n && (/\bto\b/.test(p) || !(up || down))) return { intent: 'volume.set', level: Math.min(100, Number(n[1])) };
    if (up || down) return { intent: 'volume.step', by: (down ? -1 : 1) * (n ? Math.min(100, Number(n[1])) : 10) };
    return { intent: 'volume.get' };
  }

  // Music (speech recognition often mangles "Spotify", so accept anything close)
  if (/^(whats|what is|what|which|who is|whos) (song )?(is )?(this|playing|singing)( song| playing| this)?( right now| now)?$/.test(p) || /^whats this song/.test(p)) return { intent: 'music.what' };
  if (/^(pause|stop|hold)( the| my)?( music| song| spotify| playback| track| playing| it)?$/.test(p) || /^stop playing/.test(p)) return { intent: 'music.pause' };
  if (/^(next|skip)( the| this| to the next)?( song| track| one| it)?$/.test(p) || /^play (the )?next/.test(p)) return { intent: 'music.next' };
  if (/^(previous|go back|last)( the)?( song| track| one)?$/.test(p) || /^play (the )?(previous|last) (song|track|one)/.test(p)) return { intent: 'music.previous' };
  if (/^(resume|continue|unpause|play)( the| my| some)?( music| song| spotify| playback| track| playing| it)?$/.test(p)) return { intent: 'music.resume' };
  if ((m = t.match(/^(?:play|put on|queue up)\s+(.+?)(?:\s+(?:on|in|from|using)\s+sp[aeo]t[a-z]*f[a-z]*)?$/i)) ||
      (m = t.match(/^(?:open spotify and play|spotify play|search spotify for)\s+(.+)$/i))) {
    let q = m[1];
    if (/^(something|anything|a song|a track)$/i.test(q)) return { intent: 'music.play', query: null, kind: 'track' };
    let kind = 'track';
    const k = q.match(/^(?:the |my |a |an )?(playlist|album|artist|song|track)\s+(?:called |named )?(.+)$/i) || null;
    const tail = q.match(/^(?:the |my |a |an |some )?(.+?)\s+(playlist|album)$/i);
    if (k) { kind = k[1].toLowerCase(); q = k[2]; } else if (tail) { kind = tail[2].toLowerCase(); q = tail[1]; }
    else if (/^(?:songs|music|something|some songs|some music) (?:by|from) /i.test(q)) { kind = 'artist'; q = q.replace(/^.*?\b(?:by|from) /i, ''); }
    if (kind === 'song') kind = 'track';
    return { intent: 'music.play', query: q, kind };
  }

  // Send Berry away
  if (/^(go away|get lost|take (a|your) (break|rest)|go (and )?(rest|take a break|get some rest)|you can (go|rest)( now)?|leave me alone|bye|goodbye|see you)\b/.test(p)) return { intent: 'chat.leave' };
  if (/^(you can |you should |you may |just |now )*(leave|hide|disappear|vanish|shoo|scram|buzz off|run along|go hide|go home|go to your room|hide yourself|(walk|step|go|get|run|move|clear) (off|out|away)|get out of here)( (from |off |of )?(the|my|this) (screen|desktop|way|sight|face))?( (for now|now|for a while|for a bit|until i call( you)?( back)?))?$/.test(p) || /^i (dont|do not) need you\b/.test(p)) return { intent: 'chat.leave' };

  // Close an app
  if (p !== 'shut down' && (m = t.match(/^(?:close|quit|exit|kill|shut(?: down)?|end)\b\s*(.*)$/i)) && !/^(?:(?:the|my|this) )?(?:pc|computer|laptop|system|windows|down)?$/i.test(m[1] || 'app')) {
    const target = dropReason(m[1] || '').replace(/[,\s]+(?:if|when|in case)\s+(?:it|its|it's|it is|they|they're|they are|that|that's)\b.*$/i, '').replace(/^(?:down|out of|out)\s+/i, '').replace(/^(?:the|my)\s+/i, '')
      .replace(/\s+(?:app|application|window|windows|program)$/i, '').replace(/\bsp[aeo]t[a-z]*f[a-z]*/i, 'Spotify');
    if (/^(everything|all|all of (them|it)|all (the |my )?(apps|windows|programs))$/i.test(target)) return { intent: 'notyet' };
    if (name && [plain(name), 'yourself'].includes(plain(target))) return { intent: 'chat.leave' };
    return { intent: 'close', target: /^(it|this|that|app|window)?$/i.test(target) ? null : target };
  }

  // PC
  if (/\b(take|grab|capture)\b.*\b(screenshot|screen shot|screen)\b/.test(p) || /^screen ?shot$/.test(p)) return { intent: 'screenshot' };
  if (/^lock( (the|my|this))?( (pc|computer|laptop|screen|system|it))?$/.test(p)) return { intent: 'lock' };
  if (/^(delete|remove|erase|shut ?down|restart|reboot|format|uninstall|download|install|email|send)\b/.test(p)) return { intent: 'notyet' };

  if (/^(go to (sleep|bed)|take a nap)\b/.test(p)) return { intent: 'chat.sleep' };

  // Open things
  if ((m = t.match(/^(?:open|launch|start|run|bring up|pull up|go to|show me)(?:\s+up)?\s+(.+)$/i))) {
    const background = /\s+(?:in|on) (?:the )?background$|\s+minimi[sz]ed$|\s+quietly$/i;
    const target = dropReason(m[1]).replace(background, '').replace(/^(?:the|my)\s+/i, '').replace(/\s+(?:app|application|website|site)$/i, '');
    return { intent: 'open', target, background: background.test(m[1]) };
  }

  // Web search
  if ((m = t.match(/^(?:google|search(?: (?:on )?google| (?:on )?the web| (?:on )?the internet| online| up)?(?: for)?|look up)\s+(.+)$/i))) return { intent: 'google', query: m[1].replace(/\s+(?:on|in) (?:google|the web|the internet)$|\s+online$/i, '') };
  // Questions. Anything about Berry itself, the clock or the calendar is small talk, handled below.
  const local = /\b(you|youre|your|yourself|what the hell|whats up|commands)\b/.test(p) || /\bwhat(s| is)? (the |todays |is )?(time|date|day)( is it)?( now| right now| today)?$/.test(p);
  if ((m = t.match(/^tell me about\s+(.+)$/i)) && !local) return { intent: 'google', query: m[1] };
  if (!local && /^(who|whos|whom|whose|what|whats|when|whens|where|wheres|why|how|hows|which|is|are|was|were|does|did|will|has|do (?:i|we|they|people)) \S+/.test(p)) return { intent: 'question', query: t };

  // Small talk and reactions
  if (/\b(youre|you are) fired\b/.test(p)) return { intent: 'react', key: 'fired', mood: 'shocked' };
  if (/\b(you suck|hate you|shame on you)\b|\b(youre|you are|you) (so |such an? |an? |really )*(stupid|idiot|useless|dumb|ugly|annoying|fat|lazy|trash|slow)\b/.test(p)) return { intent: 'react', key: 'insulted', mood: 'annoyed' };
  if (/\bdeadlines?\b|\b(a lot of|lots of|so much|so many|too much|too many|tons of|loads of) (work|tasks|things|stuff|projects|meetings)\b/.test(p)) return { intent: 'react', key: 'workload', mood: 'shocked' };
  if (/\b(i got|we got|i won|we won|i finished|we finished|i passed|im done with|i completed|we closed)\b/.test(p)) return { intent: 'react', key: 'win', mood: 'happy' };
  if (/\b(tired|exhausted|sleepy|burnt out|burned out)\b/.test(p)) return { intent: 'react', key: 'tired', mood: 'idle' };
  if (/\b(im|i am|feeling|feel) (so |really |very |a bit |kind of )*(sad|stressed|depressed|lonely|anxious|down|upset|overwhelmed)\b/.test(p)) return { intent: 'react', key: 'sad', mood: 'idle' };
  if (/\bbored\b/.test(p)) return { intent: 'react', key: 'bored', mood: 'annoyed' };
  if (/\b(guess what|no way|oh my god|omg|what the hell|holy)\b/.test(p)) return { intent: 'react', key: 'gasp', mood: 'shocked' };
  if (/\b(cheers|have a (beer|drink)|beer)\b/.test(p)) return { intent: 'react', key: 'beer', mood: 'idle', item: 'beer' };
  if (/\b(smoke|cigarette)\b/.test(p)) return { intent: 'react', key: 'smoke', mood: 'idle', item: 'smoke' };
  if (/\b(juice|frooti|mango)\b/.test(p)) return { intent: 'react', key: 'juice', mood: 'idle', item: 'juice' };
  if (/\b(what can you do|help|what are your commands)\b/.test(p)) return { intent: 'chat.help' };
  if (/\bwhat(s| is)? (the )?time\b|\bwhat time\b/.test(p)) return { intent: 'chat.time' };
  if (/\bwhat(s| is)? (the |todays )?(date|day)\b|\bwhat day\b/.test(p)) return { intent: 'chat.date' };
  if (/\broast\b|\binsult me\b/.test(p)) return { intent: 'chat.roast' };
  if (/\bjoke\b|\bmake me laugh\b/.test(p)) return { intent: 'chat.joke' };
  if (/\b(who are you|your name|what are you)\b/.test(p)) return { intent: 'chat.who' };
  if (/\bhow are you\b|\bhow you doing\b|\bwhats up\b/.test(p)) return { intent: 'chat.howareyou' };
  if (/\b(thanks|thank you|good job|nice one|well done|love you)\b/.test(p)) return { intent: 'chat.thanks' };
  if (/^(go to sleep|sleep|good ?night|take a nap|nap time)\b/.test(p)) return { intent: 'chat.sleep' };
  if (/^(hi|hello|hey|yo|good (morning|afternoon|evening))\b/.test(p)) return { intent: 'chat.hello' };
  if (name && p === plain(name)) return { intent: 'chat.hello' };
  return { intent: 'unknown', text: t };
}

// ---- casual sentences ----
const isJob = (c) => !/^(silence|unknown|react|question|notyet|serious)$/.test(c.intent) && (!c.intent.startsWith('chat.') || /^chat\.(leave|sleep|shutup|time|date|roast|joke)$/.test(c.intent));
const STARTS = /\b(?:open|launch|close|quit|play|pause|resume|skip|search|google|look up|clear (?:your|the|my|all)|(?:delete|remove|cancel) (?:the|my|that|a|all|some)|add (?:this|that|it|an?|the|my)|schedule an?|set (?:a|an|the)|remind me|mute|unmute|volume|turn (?:it|the)|take a|lock|go away|go to (?:sleep|bed)|get (?:out|off|lost)|leave|hide|shut up|be quiet)\b/gi;
// Only words that lead into an order count, so "I need to leave" is not one but "I was kidding just leave" is.
const LEADS = /\b(?:you to|(?:can|could|would|will) you|please|and|then|now|just|kidding|joking|ok|okay|fine|so|but|sorry|lets|alright|well|serious|seriously|anyway|actually|already|bro|dude|man|buddy|berry|whatever|ugh|hey|listen|look|yeah|yes|no|nah)$/;
const REFUSED = /\b(?:dont|do not|didnt|never|not|wont|cant)(?: (?:want|need|ask|asked|tell|told|like|have))?(?: you)?(?: to| just)?$/;

// Like parse(), but also finds an order buried in chatter: "I was kidding, go away".
function understand(text, ctx = {}) {
  const whole = parse(text, ctx);
  if (whole.intent !== 'unknown' && whole.intent !== 'react') return whole;
  const t = clean(text, ctx.name), parts = t.split(/[,.!?;]+\s+|\s+-+\s+/).filter(Boolean);
  const tries = parts.length > 1 ? [...parts.slice(1).map((_, i) => parts.slice(i + 1).join(', ')), ...parts] : [];
  for (const s of tries) { const c = parse(s, ctx); if (isJob(c)) return c; }
  for (const m of t.matchAll(STARTS)) {
    const before = plain(t.slice(0, m.index)); if (!before || !LEADS.test(before) || REFUSED.test(before)) continue;
    const c = parse(t.slice(m.index), ctx); if (isJob(c)) return c;
  }
  return whole;
}

// What kind of remark this is, for the comeback. Null means it was probably a command Berry did not get.
const REMARKS = [
  ['kidding', /\b(kidding|joking|just a joke|messing with you|jk)\b/], ['sorry', /\b(sorry|apologi[sz]e|my bad|forgive me)\b/],
  ['threat', /\b(delete|uninstall|replace|remove|sell|kill|destroy|get rid of|cook|eat) you\b|\byoure (gone|out)\b/], ['sweet', /\b(love|like|missed|miss|adore) you\b|\byou( are|re)? (so |very |really |the |pretty |actually )*(cute|funny|smart|best|awesome|amazing|sweet|cool|adorable|nice|great)\b|\bgood (boy|bird|penguin)\b/],
  ['mad', /\b(are|why are) you (so |being )?(mad|angry|upset|rude|mean|grumpy|moody|like this)\b/], ['doJob', /\b(do your (job|work)|do something|work for once|youre supposed to|you have to|you should|just do it|listen to me|do as i say)\b/],
  ['better', /\b(better|smarter|funnier|cooler|faster) than you\b|\bi win\b|\bi won this\b/], ['liar', /\b(liar|lying|you lie|thats not true|not true|wrong|no you (dont|didnt|arent|cant|wont)|yes you (do|did|are|can|will))\b/],
  ['prove', /\b(prove it|show me then|i dare you|make me|try me)\b/], ['whatever', /^(whatever|ok(ay)? then|if you say so|sure|fine|right|yeah right|so what|who cares|i dont care)\b/],
  ['really', /^(really|seriously|excuse me|what|huh|wow|oh|come on|are you serious|are you kidding( me)?|how dare you)\b/], ['doing', /\bwhat are you (doing|up to)\b|\bwhere (are|were) you\b/],
];
function remark(text) { const p = plain(text); const hit = REMARKS.find(([, re]) => re.test(p)); return hit ? hit[0] : /\b(you|youre|your|yourself|penguin)\b/.test(p) ? 'comeback' : null; }

// ---- fuzzy name matching (apps and contacts) ----
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

function score(query, candidate) {
  const q = plain(query), c = plain(candidate);
  if (!q || !c) return 0;
  if (q === c || q.replace(/ /g, '') === c.replace(/ /g, '')) return 1;
  const cw = c.split(' '), qw = q.split(' ');
  if (q.length > 2 && qw.every((w) => cw.includes(w))) return 0.9 - Math.min(0.1, (cw.length - qw.length) * 0.02);
  if (q.length > 3 && c.startsWith(q)) return 0.8;
  return (1 - distance(q, c) / Math.max(q.length, c.length)) * 0.95;
}

function bestMatch(query, items, key = (x) => x, min = 0.74) {
  let best = null, top = min;
  for (const item of items) {
    const s = score(query, key(item));
    if (s > top || (s === top && best && key(item).length < key(best).length)) { best = item; top = s; }
  }
  return best && { item: best, score: top };
}

module.exports = { parse, understand, remark, parseDuration, yesNo, isCancel, clean, plain, bestMatch, score };
