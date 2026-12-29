// Turns text into Berry's voice, offline, with the Kokoro model.
import { env, StyleTextToSpeech2Model, AutoTokenizer } from '@huggingface/transformers';
import { KokoroTTS } from 'kokoro-js';
env.cacheDir = process.env.PET_MODELS;
env.allowRemoteModels = process.env.PET_ALLOW_DOWNLOAD === '1';
const port = process.parentPort;
let ready;
const MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX';
// Four threads: measured faster than letting it use every core, for less than half the processor time.
const load = () => (ready ??= Promise.all([StyleTextToSpeech2Model.from_pretrained(MODEL, { dtype: 'q8', device: 'cpu', session_options: { intraOpNumThreads: 4 } }), AutoTokenizer.from_pretrained(MODEL)])
  .then(async ([model, tokenizer]) => { const t = new KokoroTTS(model, tokenizer); if (process.env.PET_ALLOW_DOWNLOAD === '1') await t.generate('Hi.', { voice: 'am_michael' }); return t; }));
load().then(() => port.postMessage({ type: 'ready' }), (e) => port.postMessage({ type: 'failed', error: String(e?.message || e) }));
let line = Promise.resolve(); // one sentence at a time, in order
port.on('message', ({ data }) => { line = line.then(async () => {
  try { const a = await (await load()).generate(data.text, { voice: data.voice, speed: data.speed }); port.postMessage({ id: data.id, result: { audio: a.audio, rate: a.sampling_rate } }); }
  catch (e) { port.postMessage({ id: data.id, error: String(e?.message || e) }); }
}); });
