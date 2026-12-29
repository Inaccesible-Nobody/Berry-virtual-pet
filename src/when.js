// Finds a date and time in a sentence: "tomorrow at 5 pm", "on 5 January at half past 10", "next Monday morning".
// Returns { day, minutes, dated, timed, rest } or null. `rest` is the sentence without those words.
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, a: 1, an: 1 };
const num = (s) => WORDS[String(s).toLowerCase()] ?? Number(s);
const M = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?', D = '(\\d{1,2})(?:st|nd|rd|th)?', Y = '(?:,?\\s+(\\d{4}))?', H = '(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)';
const PART = { morning: 9 * 60, afternoon: 15 * 60, evening: 18 * 60, night: 21 * 60 };
const midnight = (d, plus = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + plus);

function parseWhen(text, now = new Date(), onDay = null) {
  let t = ` ${text} `, day = onDay, dated = false, minutes = null, part = null, m;
  const take = (re) => { const hit = t.match(re); if (hit) t = t.slice(0, hit.index) + ' ' + t.slice(hit.index + hit[0].length); return hit; };
  const setDay = (d) => { day = d; dated = true; };
  // The year may be left out, and then a date that has passed means next year.
  const calendar = (d, mo, y) => { const make = (yr) => { const x = new Date(yr, mo, d); return x.getMonth() === mo && x.getDate() === d ? x : null; }; let x = make(y || now.getFullYear()); if (x && !y && x < midnight(now)) x = make(now.getFullYear() + 1); if (x) setDay(x); };
  const month = (s) => MONTHS.findIndex((n) => n.startsWith(s.toLowerCase().slice(0, 3)));

  if (take(/\b(?:on )?(?:the )?day after tomorrow\b/i)) setDay(midnight(now, 2));
  else if (take(/\b(?:for |on )?(?:tomorrow|tmrw)\b/i)) setDay(midnight(now, 1));
  else if (take(/\btonight\b/i)) { setDay(midnight(now)); part = 'night'; }
  else if (take(/\b(?:for |on )?today\b/i)) setDay(midnight(now));
  else if ((m = take(/\b(?:in|after) (\d{1,3}|a|an|one|two|three|four|five|six|seven|eight|nine|ten) (days?|weeks?|months?)\b/i))) { const n = num(m[1]); setDay(/^m/i.test(m[2]) ? new Date(now.getFullYear(), now.getMonth() + n, now.getDate()) : midnight(now, n * (/^w/i.test(m[2]) ? 7 : 1))); }
  else if (take(/\bnext week\b/i)) setDay(midnight(now, 7));
  else if ((m = take(new RegExp(`\\b(?:on |for )?(?:the )?${M}\\s+(?:the )?${D}(?!\\d|\\s*(?:[ap]\\.?m\\b|[:.]\\d|o'?clock))${Y}(?![\\w])`, 'i')))) calendar(Number(m[2]), month(m[1]), Number(m[3]));
  else if ((m = take(new RegExp(`\\b(?:on |for )?(?:the )?${D}\\s+(?:of )?${M}${Y}(?![\\w])`, 'i')))) calendar(Number(m[1]), month(m[2]), Number(m[3]));
  else if ((m = take(/\b(?:on |for )?(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}|\d{2}))?\b/))) calendar(Number(m[1]), Number(m[2]) - 1, m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : 0);
  else if ((m = take(/\bon the (\d{1,2})(?:st|nd|rd|th)\b/i))) { const d = Number(m[1]); let x = new Date(now.getFullYear(), now.getMonth(), d); if (x < midnight(now) || x.getDate() !== d) x = new Date(now.getFullYear(), now.getMonth() + 1, d); if (x.getDate() === d) setDay(x); }
  const weekday = take(new RegExp(`\\b(?:on |for )?(?:(?:this|next|coming) )?(${DAYS.join('|')})\\b,?`, 'i')); // with a full date it only repeats it
  const soon = weekday && !dated; if (soon) setDay(midnight(now, (DAYS.indexOf(weekday[1].toLowerCase()) - now.getDay() + 7) % 7));

  if ((m = take(/\b(?:in the |this |at )?(morning|afternoon|evening|night)\b/i))) { part = m[1].toLowerCase(); if (!dated && /this/i.test(m[0])) setDay(midnight(now)); }
  let half = null, h, min = 0;
  if ((m = take(new RegExp(`\\b(?:at |by |around )?(half past|quarter past|quarter to|a quarter past|a quarter to)\\s+${H}\\b(?:\\s*([ap])\\.?\\s?m\\.?(?![a-z]))?`, 'i')))) { h = num(m[2]); min = /half/i.test(m[1]) ? 30 : /past/i.test(m[1]) ? 15 : -15; half = m[3]; }
  else if ((m = take(new RegExp(`(?:\\b(?:at|by|around) )?\\b${H}(?:[:.](\\d{2}))?\\s*([ap])\\.?\\s?m\\.?(?![a-z])`, 'i')))) { h = num(m[1]); min = Number(m[2] || 0); half = m[3]; }
  else if ((m = take(/(?:\b(?:at|by|around) )?\b(\d{1,2}):(\d{2})\b/i))) { h = Number(m[1]); min = Number(m[2]); }
  else if ((m = take(/\b(?:at |by |around )?(noon|midday|midnight)\b/i))) { h = /midnight/i.test(m[1]) ? 24 : 12; half = 'set'; }
  else if ((m = take(new RegExp(`\\b(?:at|by|around)\\s+${H}(?:\\.(\\d{2}))?(?:\\s*o'?clock)?(?!\\w|\\s*(?:percent|%))`, 'i')))) { h = num(m[1]); min = Number(m[2] || 0); }
  if (h != null && h <= 24 && Math.abs(min) < 60) {
    let unsure = false;
    if (half && half !== 'set') h = (h % 12) + (/p/i.test(half) ? 12 : 0);
    else if (!half && h >= 1 && h <= 12) { // "at 5": use the part of the day if one was said, otherwise the likeliest
      if (part) h = part === 'morning' ? h % 12 : h === 12 ? (part === 'night' ? 24 : 12) : h + 12; else { unsure = true; h = h === 12 ? 12 : h < 8 ? h + 12 : h; }
    }
    minutes = h * 60 + min;
    const today = midnight(now);
    if (unsure && (!day || +day === +today) && +today + minutes * 60000 <= +now && h < 12) minutes += 720; // "at 9" said at noon means tonight
  } else if (part) minutes = PART[part];
  if (day == null && minutes == null) return null;
  if (!day) { day = midnight(now); if (stamp(day, minutes) <= +now) day = midnight(now, 1); }
  if (soon && +day === +midnight(now) && (minutes == null || stamp(day, minutes) <= +now)) day = midnight(now, 7); // today's weekday, already over
  return { day, minutes, dated: dated || Boolean(onDay), timed: minutes != null, rest: t.replace(/\s+/g, ' ').trim() };
}
const stamp = (day, minutes) => +new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes);

const clock = (at) => new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(':00', '').replace(/\u202f/g, ' ');
function dayName(at, now = new Date()) {
  const d = new Date(at), away = Math.round((midnight(d) - midnight(now)) / 864e5);
  if (away === 0) return 'today'; if (away === 1) return 'tomorrow'; if (away === -1) return 'yesterday';
  return 'on ' + d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', ...(d.getFullYear() !== now.getFullYear() && Math.abs(away) > 60 ? { year: 'numeric' } : {}) });
}
const sayWhen = (at, now) => `${dayName(at, now)} at ${clock(at)}`;
module.exports = { parseWhen, stamp, sayWhen, dayName, midnight };
