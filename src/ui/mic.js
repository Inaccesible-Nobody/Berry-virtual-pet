// Records one sentence: starts now, ends after a pause. The mic is fully released afterwards.
const VIRTUAL = /virtual|steam|oculus|stereo mix|cable|vb-audio/i;
export async function listMics() {
  const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
  return all.filter((d) => d.deviceId !== 'default' && d.deviceId !== 'communications');
}
// Searching devices is slow, so remember the answer until a device is plugged in or removed.
const chosen = new Map();
navigator.mediaDevices.addEventListener('devicechange', () => chosen.clear());
export function chooseMic(id = 'auto') {
  if (!chosen.has(id)) chosen.set(id, findMic(id).catch((e) => { chosen.delete(id); throw e; }));
  return chosen.get(id);
}
async function findMic(id) {
  const mics = await listMics();
  if (id && id !== 'auto') { const m = mics.find((d) => d.deviceId === id); if (m) return m.deviceId; }
  const all = await navigator.mediaDevices.enumerateDevices();
  const def = all.find((d) => d.kind === 'audioinput' && d.deviceId === 'default');
  if (def && !VIRTUAL.test(def.label)) return 'default';
  return mics.find((d) => !VIRTUAL.test(d.label))?.deviceId; // skip Steam and VR microphones
}
export async function record({ micId, onLevel, signal, onReady }) {
  const deviceId = await chooseMic(micId);
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { ...(deviceId && { deviceId: { exact: deviceId } }), channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  let ctx;
  try {
    if (signal.aborted) return null;
    ctx = new AudioContext({ sampleRate: 16000 });
    await ctx.audioWorklet.addModule('mic-worklet.js');
    const node = new AudioWorkletNode(ctx, 'tap', { numberOfOutputs: 0 });
    ctx.createMediaStreamSource(stream).connect(node);
    const chunks = [];
    onReady?.();
    let floor = 0.004, spoke = 0, quiet = 0, total = 0;
    await new Promise((resolve) => {
      const give = setTimeout(resolve, 15000);
      const end = () => { clearTimeout(give); resolve(); };
      signal.addEventListener('abort', end, { once: true });
      signal.finish = end;
      node.port.onmessage = ({ data }) => {
        chunks.push(data);
        let sum = 0; for (const v of data) sum += v * v;
        const rms = Math.sqrt(sum / data.length), secs = data.length / 16000;
        total += secs; onLevel(Math.min(1, rms * 9));
        const loud = rms > Math.max(0.01, floor * 3);
        if (!loud) floor = floor * 0.95 + rms * 0.05;
        if (loud) { spoke += secs; quiet = 0; } else quiet += secs;
        if (spoke > 0.15 ? quiet > 1.0 : total > 6) end();
        if (total > 14) end();
      };
    });
    if (signal.aborted || spoke < 0.12) return null;
    const out = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
    let i = 0; for (const c of chunks) { out.set(c, i); i += c.length; }
    return out;
  } finally { stream.getTracks().forEach((t) => t.stop()); ctx?.close(); onLevel(0); }
}
