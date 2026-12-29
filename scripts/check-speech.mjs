// Transcribes the sample recordings and shows what the pet would do.
import { pipeline, env } from '@huggingface/transformers'; import fs from 'node:fs'; import { createRequire } from 'node:module';
const { parse } = createRequire(import.meta.url)('../src/commands.js'); const { DEFAULTS } = createRequire(import.meta.url)('../src/settings.js');
env.cacheDir = new URL('../models', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'); env.allowRemoteModels = false;
const t = await pipeline('automatic-speech-recognition', 'onnx-community/whisper-base.en', { dtype: 'q8', session_options: { intraOpNumThreads: 4 } });
const dir = process.argv[2];
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.wav'))) {
  const b = fs.readFileSync(`${dir}/${f}`), at = b.indexOf('data') + 8, pcm = new Int16Array(b.buffer.slice(b.byteOffset + at, b.byteOffset + at + ((b.length - at) & ~1)));
  const s = Date.now(), { text } = await t(Float32Array.from(pcm, (v) => v / 32768), { max_new_tokens: 96 });
  console.log(`${Date.now() - s}ms |${text} | ${JSON.stringify(parse(text, { ...DEFAULTS, contacts: [{ name: 'Mom', phone: '1' }] }))}`);
}
process.exit(0);
