// Runs speech recognition in its own process so the pet never stutters.
import { pipeline, env } from '@huggingface/transformers';
env.cacheDir = process.env.PET_MODELS;
env.allowRemoteModels = process.env.PET_ALLOW_DOWNLOAD === '1';
const port = process.parentPort;
let ready;
// The two "enable" switches give memory back between uses.
const load = () => (ready ??= pipeline('automatic-speech-recognition', 'onnx-community/whisper-base.en', { dtype: 'q8', session_options: { intraOpNumThreads: 4, enableCpuMemArena: false, enableMemPattern: false } }));
load().then(() => port.postMessage({ type: 'ready' }), (e) => port.postMessage({ type: 'failed', error: String(e?.message || e) }));
port.on('message', async ({ data }) => {
  try {
    const t = await load();
    const out = await t(data.audio, { max_new_tokens: 96 });
    port.postMessage({ id: data.id, result: (Array.isArray(out) ? out[0] : out).text.trim() });
  } catch (e) { port.postMessage({ id: data.id, error: String(e?.message || e) }); }
});
