import { sentences } from './sentences.mjs';
import { trim, pace } from './pace.mjs';
// Speaks a reply sentence by sentence, so the first words come quickly, and moves the beak to the sound.
export function createVoice({ api, cfg, onAmp, onTalk }) {
  let ctx, turn = 0, source = null, wake = null, closing;
  // The speakers take a moment to open, so that starts early. They are let go after a quiet spell, which also lets the PC sleep.
  const open = () => { clearTimeout(closing); ctx ??= new AudioContext(); return ctx.state === 'running' ? null : ctx.resume(); };
  const close = () => { clearTimeout(closing); closing = setTimeout(() => { if (!source) ctx?.suspend(); }, 15000); };
  function windowsVoice(text, heard) {
    return new Promise((resolve) => {
      const all = speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en')), u = new SpeechSynthesisUtterance(text);
      u.voice = all.find((v) => 'windows:' + v.name === cfg().voice) || all[0] || null; u.rate = 1.05 * cfg().voiceSpeed; u.pitch = cfg().voicePitch;
      let marks = false; const end = () => { clearTimeout(guard); onTalk(false); wake = null; resolve(); }, guard = setTimeout(end, 3000 + text.length * 120);
      wake = end; onAmp(null); u.onstart = () => { heard(text.match(/^\S+/)[0].length); onTalk(true); setTimeout(() => { if (!marks) heard(text.length); }, 900); }; // some voices never say which word they are on
      u.onboundary = (e) => { if (e.name === 'word') { marks = true; heard(e.charIndex + (text.slice(e.charIndex).match(/^\S+/)?.[0].length || 0)); } }; u.onend = u.onerror = end; speechSynthesis.speak(u);
    });
  }
  // heard(n) is called as each word reaches your ears, with how much of the sentence has been said.
  async function play({ audio, rate }, text, heard, mine) {
    await open();
    if (mine !== turn) return;
    return new Promise((resolve) => {
      const buf = ctx.createBuffer(1, audio.length, rate); buf.copyToChannel(audio, 0);
      const s = source = ctx.createBufferSource(), an = ctx.createAnalyser(), data = new Float32Array(512); an.fftSize = 512;
      s.buffer = buf; s.playbackRate.value = cfg().voicePitch; s.connect(an).connect(ctx.destination); onTalk(true);
      const [a, b] = trim(audio, rate), words = pace(text), t0 = ctx.currentTime + 0.02, speech = Math.max(0.1, ((b - a) / rate - 0.2) / cfg().voicePitch); let said = 0;
      const follow = setInterval(() => { const t = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) - t0; let n = said; while (n < words.length && t >= words[n].at * speech) n++; if (n > said) { said = n; heard(words[n - 1].end); } }, 15);
      const beat = setInterval(() => { an.getFloatTimeDomainData(data); let sum = 0; for (const v of data) sum += v * v; onAmp(Math.min(1, Math.sqrt(sum / data.length) * 7)); }, 40);
      const end = () => { clearInterval(beat); clearInterval(follow); if (mine === turn && said < words.length) heard(text.length); onTalk(false); onAmp(0); wake = source = null; close(); resolve(); };
      wake = end; s.onended = end; s.start(t0, a / rate, (b - a) / rate);
    });
  }
  return {
    stop() { turn++; try { source?.stop(); } catch {} source = null; speechSynthesis.cancel(); wake?.(); onTalk(false); },
    // onWords() gets the text said so far, each time a word is heard.
    async speak(text, onWords = () => {}) {
      const mine = ++turn, parts = sentences(text), upTo = (i) => (n) => onWords([...parts.slice(0, i), parts.slice(i).join(' ').slice(0, n)].join(' ')); const made = [], make = (i) => (i < parts.length ? (made[i] ??= api.invoke('speak', parts[i])) : null); make(0); open();
      for (let i = 0; i < parts.length; i++) {
        const clip = await make(i); if (mine !== turn) return;
        if (!clip) return windowsVoice(parts.slice(i).join(' '), upTo(i));
        make(i + 1); make(i + 2); // stay ahead, so there is no pause in between
        await play(clip, parts[i], upTo(i), mine); if (mine !== turn) return;
      }
    },
  };
}
