const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { ModelProcess } = require('./model-process');

const VOICES = [
  ['am_fenrir', 'Fenrir: deep and cocky (American)'], ['am_michael', 'Michael: warm and dry (American)'], ['am_puck', 'Puck: cheeky (American)'], ['am_onyx', 'Onyx: low and tired of you (American)'], ['am_eric', 'Eric: casual (American)'],
  ['bm_george', 'George: posh and unimpressed (British)'], ['bm_fable', 'Fable: storyteller (British)'], ['bm_lewis', 'Lewis: gravelly (British)'],
  ['af_heart', 'Heart: friendly (American)'], ['af_bella', 'Bella: confident (American)'], ['bf_emma', 'Emma: crisp (British)'],
];
const KEEP = 500;

// Remembers recordings, so a line Berry has said before plays instantly.
class Voice extends ModelProcess {
  constructor(dir, cacheDir) { super(dir, 'voice-worker.mjs', 5); this.cacheDir = cacheDir; fs.mkdirSync(cacheDir, { recursive: true }); }
  installed() { return fs.existsSync(path.join(this.dir, 'onnx-community', 'Kokoro-82M-v1.0-ONNX', 'onnx', 'model_quantized.onnx')); }
  fileFor(text, voice, speed) { return path.join(this.cacheDir, createHash('sha1').update(`${voice}|${speed}|${text}`).digest('hex') + '.pcm'); }
  has(text, voice, speed) { return fs.existsSync(this.fileFor(text, voice, speed)); }
  async speak(text, voice, speed) {
    if (!VOICES.some(([id]) => id === voice)) voice = VOICES[0][0];
    const file = this.fileFor(text, voice, speed);
    try { const b = fs.readFileSync(file); fs.utimes(file, new Date(), new Date(), () => {}); return { audio: new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), rate: 24000 }; } catch {}
    const out = await this.run({ text, voice, speed });
    fs.writeFile(file, Buffer.from(out.audio.buffer, out.audio.byteOffset, out.audio.byteLength), () => this.trim());
    return out;
  }
  size() { return fs.readdirSync(this.cacheDir).reduce((n, f) => { try { return n + fs.statSync(path.join(this.cacheDir, f)).size; } catch { return n; } }, 0); }
  clear() { for (const f of fs.readdirSync(this.cacheDir)) if (f.endsWith('.pcm')) fs.rmSync(path.join(this.cacheDir, f), { force: true }); }
  trim() {
    const all = fs.readdirSync(this.cacheDir).map((f) => path.join(this.cacheDir, f)); if (all.length <= KEEP) return;
    const old = all.map((f) => [f, fs.statSync(f).mtimeMs]).sort((a, b) => a[1] - b[1]).slice(0, all.length - KEEP + 30); for (const [f] of old) fs.rm(f, { force: true }, () => {});
  }
}
module.exports = { Voice, VOICES };
