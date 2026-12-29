// Turns text into Berry's voice, offline, with the Kokoro model.
import { env } from '@huggingface/transformers';
import { KokoroTTS } from 'kokoro-js';
env.cacheDir = process.env.PET_MODELS;
env.allowRemoteModels = process.env.PET_ALLOW_DOWNLOAD === '1';
const port = process.parentPort;
let ready;
const load = () => (ready ??= KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' }).then(async (t) => { await t.generate('Hi.', { voice: 'am_michael' }); return t; }));
load().then(() => port.postMessage({ type: 'ready' }), (e) => port.postMessage({ type: 'failed', error: String(e?.message || e) }));
let line = Promise.resolve(); // one sentence at a time, in order
port.on('message', ({ data }) => { line = line.then(async () => {
  try { const a = await (await load()).generate(data.text, { voice: data.voice, speed: data.speed }); port.postMessage({ id: data.id, result: { audio: a.audio, rate: a.sampling_rate } }); }
  catch (e) { port.postMessage({ id: data.id, error: String(e?.message || e) }); }
}); });
