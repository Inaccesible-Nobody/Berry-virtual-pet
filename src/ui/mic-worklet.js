registerProcessor('tap', class extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(800); this.n = 0; }
  process([input]) {
    const ch = input[0]; if (!ch) return true;
    for (const v of ch) { this.buf[this.n++] = v; if (this.n === 800) { this.port.postMessage(this.buf.slice()); this.n = 0; } }
    return true;
  }
});
