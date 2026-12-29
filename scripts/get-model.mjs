// Downloads the speech model into ./models (about 80 MB, one time only).
import { pipeline, env } from '@huggingface/transformers';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
env.cacheDir = path.join(root, 'models');
const t = await pipeline('automatic-speech-recognition', 'onnx-community/whisper-base.en', { dtype: 'q8' });
await t(new Float32Array(16000));
console.log('Speech model ready.');
process.exit(0);
