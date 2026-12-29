// Speaks a reply sentence by sentence, so the first words come quickly, and moves the beak to the sound.
export function createVoice({ api, cfg, onAmp, onTalk }) {
  let ctx, turn = 0, source = null, wake = null;
  const sentences = (t) => (t.match(/[^.!?]+(?:[.!?]+["')]*|$)\s*/g) || [t]).reduce((a, s) => { a.length && a[a.length - 1].length < 14 ? (a[a.length - 1] += s) : a.push(s); return a; }, []).map((s) => s.trim()).filter((s) => /[\p{L}\p{N}]/u.test(s));
  function windowsVoice(text) {
    return new Promise((resolve) => {
      const all = speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en')), u = new SpeechSynthesisUtterance(text);
      u.voice = all.find((v) => 'windows:' + v.name === cfg().voice) || all[0] || null; u.rate = 1.05 * cfg().voiceSpeed; u.pitch = cfg().voicePitch;
      const end = () => { clearTimeout(guard); onTalk(false); wake = null; resolve(); }, guard = setTimeout(end, 3000 + text.length * 120);
      wake = end; onAmp(null); u.onstart = () => onTalk(true); u.onend = u.onerror = end; speechSynthesis.speak(u);
    });
  }
  function play({ audio, rate }) {
    return new Promise((resolve) => {
      ctx ??= new AudioContext(); ctx.resume();
      const buf = ctx.createBuffer(1, audio.length, rate); buf.copyToChannel(audio, 0);
      const s = source = ctx.createBufferSource(), an = ctx.createAnalyser(), data = new Float32Array(512); an.fftSize = 512;
      s.buffer = buf; s.playbackRate.value = cfg().voicePitch; s.connect(an).connect(ctx.destination); onTalk(true);
      const beat = setInterval(() => { an.getFloatTimeDomainData(data); let sum = 0; for (const v of data) sum += v * v; onAmp(Math.min(1, Math.sqrt(sum / data.length) * 7)); }, 40);
      const end = () => { clearInterval(beat); onTalk(false); onAmp(0); wake = null; resolve(); };
      wake = end; s.onended = end; s.start();
    });
  }
  return {
    stop() { turn++; try { source?.stop(); } catch {} source = null; speechSynthesis.cancel(); wake?.(); onTalk(false); },
    async speak(text) {
      const mine = ++turn, parts = sentences(text); let next = api.invoke('speak', parts[0]);
      for (let i = 0; i < parts.length; i++) {
        const clip = await next; if (mine !== turn) return;
        if (!clip) return windowsVoice(parts.slice(i).join(' '));
        next = i + 1 < parts.length ? api.invoke('speak', parts[i + 1]) : null;
        await play(clip); if (mine !== turn) return;
      }
    },
  };
}
