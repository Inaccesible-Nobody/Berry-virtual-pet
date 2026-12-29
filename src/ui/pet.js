import { record, chooseMic } from './mic.js';
import { Penguin } from './penguin.js';
import { createVoice } from './say.js';
const api = window.pet, $ = (id) => document.getElementById(id);
const bubble = $('bubble'), typebox = $('typebox'), typed = $('typed');
let cfg = (await api.invoke('status')).settings;
let session = null, turn = 0, hideTimer, napTimer, state = 'idle';

const SIZES = { small: 0.85, medium: 1.1, large: 1.5 };
const berry = new Penguin($('goo'), { width: 300, height: 190, calm: matchMedia('(prefers-reduced-motion: reduce)').matches });
const resize = () => { berry.scale = SIZES[cfg.size]; document.body.style.setProperty('--tall', `${Math.round(berry.tall)}px`); };
resize();
const mood = (m) => { document.body.dataset.mood = m; if (berry.mood !== m) berry.poke(m === 'annoyed' ? 7 : -5); if ((berry.mood === 'sleeping') !== (m === 'sleeping')) api.send('asleep', m === 'sleeping'); berry.mood = m; };
// Ends a nap for good and complains about it. Returns false if Berry was not asleep.
function wake(thenListen) { if (berry.mood !== 'sleeping') return false; clearTimeout(napTimer); mood('shocked'); api.send('wake', thenListen); return true; }
const voice = createVoice({ api, cfg: () => cfg, onAmp: (a) => { berry.amp = a; }, onTalk: (on) => { berry.talking = on; } });
const setState = (s) => { state = s; api.send('busy', s !== 'idle' || !typebox.hidden); };
function show(text, ms) {
  clearTimeout(hideTimer);
  bubble.hidden = true; void bubble.offsetWidth;
  bubble.textContent = text; bubble.hidden = false;
  if (ms) hideTimer = setTimeout(() => { bubble.hidden = true; }, ms);
}
// Settles down after `ms`, then naps only if left alone for an hour.
function rest(ms = 4000) {
  clearTimeout(napTimer);
  napTimer = setTimeout(() => { if (state === 'idle') { mood('idle'); napTimer = setTimeout(() => { if (state === 'idle') mood('sleeping'); }, 3600000); } }, ms);
}

function chime() {
  const ctx = new AudioContext();
  [660, 880, 1320].forEach((f, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.16;
    o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.5);
  });
  setTimeout(() => ctx.close(), 1500);
}

async function respond(r) {
  const mine = ++turn;
  voice.stop();
  if (r.item) berry.item = r.item;
  setState('talking');
  const reading = Math.max(3500, r.text.length * 75);
  // Voice-only mode still shows questions, so you know it is waiting for an answer.
  // The bubble and the pose wait for the voice, and the words appear as they are said. Until then it shows three dots.
  let revealed = false, whole = false;
  const reveal = (text = r.text) => {
    if (whole || mine !== turn) return; whole = text === r.text;
    if (revealed) { if (cfg.replyMode !== 'voice' || r.listen) bubble.textContent = text; return; }
    revealed = true; mood(r.mood || 'happy'); if (cfg.replyMode !== 'voice' || r.listen) show(text, 0); else bubble.hidden = true;
  };
  if (cfg.replyMode === 'bubble') reveal(); else setTimeout(() => { if (!revealed && mine === turn && (bubble.hidden || bubble.textContent !== '…')) { mood('thinking'); show('…', 0); } }, 350);
  if (r.chime) { chime(); await new Promise((f) => setTimeout(f, 700)); }
  if (cfg.replyMode !== 'bubble') await voice.speak(r.text, reveal); else if (r.listen) await new Promise((f) => setTimeout(f, Math.min(1800, reading / 2)));
  if (mine !== turn) return;
  reveal();
  if (!r.listen) { clearTimeout(hideTimer); hideTimer = setTimeout(() => { bubble.hidden = true; }, cfg.replyMode === 'bubble' ? reading : 2500); }
  if (r.leave) { mood('leaving'); hideTimer = setTimeout(() => { bubble.hidden = true; }, 1500); return api.send('leave', Boolean(r.asked)); }
  setState('idle');
  if (r.listen && !r.typed) return listen(true);
  if (r.listen) return openType();
  if (r.mood !== 'sleeping') rest(r.mood === 'music' ? 9000 : r.mood === 'shocked' ? 2500 : 4000); else clearTimeout(napTimer);
}

async function listen(followUp = false) {
  if (session) return session.finish?.();
  const mine = ++turn;
  voice.stop(); clearTimeout(napTimer); typebox.hidden = true;
  const ctl = new AbortController(); session = ctl.signal; session.stop = () => ctl.abort();
  setState('listening');
  try {
    if (!(await api.invoke('can-listen'))) { session = null; setState('idle'); return openType(); }
    if (!followUp) show('One sec…');
    const audio = await record({ micId: cfg.micId, signal: session, onReady: () => { mood('listening'); if (!followUp) show('Listening…'); }, onLevel: (l) => { berry.level += (l - berry.level) * 0.5; } });
    session = null;
    if (mine !== turn) return;
    if (!audio) { setState('idle'); return respond(await api.invoke('typed', '')); }
    setState('thinking'); mood('thinking'); show('…');
    const r = await api.invoke('heard', audio);
    if (mine === turn) respond(r);
  } catch (e) {
    session = null; console.error(e);
    if (mine !== turn) return;
    const text = e.name === 'NotAllowedError' ? 'Windows is blocking my microphone. Check Privacy settings.' : /NotFound|Overconstrained|NotReadable/.test(e.name) ? "I can't use that microphone. Pick another one in settings." : 'Something went wrong while listening.';
    respond({ text, mood: 'annoyed' });
  }
}
function openType() { session?.stop(); voice.stop(); turn++; typebox.hidden = false; setState('idle'); typed.value = ''; typed.focus(); }
typebox.addEventListener('submit', async (e) => {
  e.preventDefault(); const text = typed.value.trim(); if (!text) return;
  typebox.hidden = true; const mine = ++turn; setState('thinking'); mood('thinking');
  const r = await api.invoke('typed', text); if (mine === turn) respond({ ...r, typed: true });
});
addEventListener('keydown', (e) => { if (e.key === 'Escape') { typebox.hidden = true; bubble.hidden = true; session?.stop(); voice.stop(); turn++; session = null; setState('idle'); mood('idle'); } });
bubble.addEventListener('click', () => { bubble.hidden = true; voice.stop(); });

// The window is click-through except over the pet and its bubble.
let over = false, down = null;
addEventListener('mousemove', (e) => {
  const now = Boolean(document.elementFromPoint(e.clientX, e.clientY)?.closest('.hit')) || Boolean(down);
  if (now !== over) { over = now; api.send('hover', over); }
});
document.addEventListener('mouseleave', () => { if (!down && over) { over = false; api.send('hover', false); } });
$('body').addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  down = { x: e.screenX, y: e.screenY, moved: false }; e.target.setPointerCapture(e.pointerId); berry.poke(4);
});
$('body').addEventListener('pointermove', (e) => {
  if (down && !down.moved && Math.hypot(e.screenX - down.x, e.screenY - down.y) > 5) { down.moved = true; berry.held = true; api.send('drag', 'start'); wake(false); }
});
const release = (e) => {
  if (!down) return; const { moved } = down; down = null;
  if (moved) { berry.held = false; berry.splat(); api.send('drag', 'end'); if (state === 'idle') rest(1000); } else if (e.type === 'pointerup') wake(true) || listen();
};
$('body').addEventListener('pointerup', release); $('body').addEventListener('pointercancel', release);
addEventListener('contextmenu', (e) => { e.preventDefault(); api.send('menu'); });

api.on('cursor', ({ x, y }) => {
  const dx = x - 150, dy = y - (300 - 70 * berry.scale), d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 90);
  berry.lookX = (dx / d) * k; berry.lookY = (dy / d) * k;
});
(function blink() { berry.blinking = true; setTimeout(() => { berry.blinking = false; }, 130); setTimeout(blink, 2500 + Math.random() * 4500); })();

// Full frame rate while something is happening, 30 fps while resting to save battery.
let before = performance.now(), wx = screenX, wy = screenY, movedAt = 0;
let shown = true;
api.on('shown', (s) => { shown = s; });
(function frame(now) {
  requestAnimationFrame(frame);
  if (screenX !== wx || screenY !== wy) { berry.push(screenX - wx, screenY - wy); wx = screenX; wy = screenY; movedAt = now; }
  if (!shown) { before = now; return; } // nothing to draw while Berry is in the room or away
  if (state === 'idle' && now - movedAt > 1500 && now - before < 30) return;
  berry.update(Math.max(0, now - before) / 1000); before = now; berry.draw();
})(before);

// Tell the room wallpaper what to show, whenever something changes.
let told = '';
setInterval(() => {
  const v = { mood: berry.mood, text: bubble.hidden ? null : bubble.textContent, talking: berry.talking, amp: berry.talking ? Math.round((berry.amp || 0) * 10) / 10 : 0, level: Math.round(berry.level * 10) / 10, item: berry.item };
  const now = JSON.stringify(v); if (now !== told) { told = now; api.send('view', v); }
}, 80);
api.on('item', (i) => { if (state === 'idle') { berry.item = i; berry.poke(3); } });
api.on('gone', () => { bubble.hidden = true; setState('idle'); });
api.on('back', () => { turn++; mood('idle'); setState('idle'); rest(3000); });

api.on('say', (r) => { if (session) session.stop(); session = null; respond(r); });
api.on('listen', (clicked) => { (clicked && wake(true)) || listen(); });
api.on('type', openType);
api.on('settings', (s) => { cfg = s; resize(); });
chooseMic(cfg.micId).catch(() => {}); // look up the microphone now so the first click is quick (this does not turn it on)
rest(1000);
