const { utilityProcess } = require('electron');
const os = require('node:os');
const path = require('node:path');

// Runs a speech model in its own process, and frees its memory after a quiet spell.
class ModelProcess {
  constructor(dir, script, idleMinutes = 10) { Object.assign(this, { dir, script, idleMs: Number(process.env.PET_SPEECH_IDLE_MS) || idleMinutes * 60000, jobs: new Map(), id: 0, state: 'off' }); }
  start(allowDownload = false) {
    if (this.proc) return this.ready;
    this.state = 'loading';
    const p = this.proc = utilityProcess.fork(path.join(__dirname, this.script), [], { serviceName: 'Pet ' + this.script, env: { ...process.env, PET_MODELS: this.dir, PET_ALLOW_DOWNLOAD: allowDownload ? '1' : '0' } });
    this.ready = new Promise((resolve, reject) => {
      p.on('message', (m) => {
        if (m.type === 'ready') { this.state = 'ready'; this.rest(); resolve(); }
        else if (m.type === 'failed') { this.state = 'off'; reject(new Error(m.error)); p.kill(); }
        else { const j = this.jobs.get(m.id); this.jobs.delete(m.id); this.rest(); m.error ? j?.reject(new Error(m.error)) : j?.resolve(m.result); }
      });
      p.on('exit', () => {
        if (this.proc === p) { this.proc = null; this.state = 'off'; clearTimeout(this.idle); }
        const err = new Error(this.script + ' stopped'); reject(err);
        for (const j of this.jobs.values()) j.reject(err); this.jobs.clear();
      });
    });
    this.ready.catch((e) => console.error(`[${this.script}]`, e.message));
    return this.ready;
  }
  async run(job) {
    clearTimeout(this.idle); await this.start(); clearTimeout(this.idle);
    return new Promise((resolve, reject) => { const id = ++this.id; this.jobs.set(id, { resolve, reject }); this.proc.postMessage({ id, ...job }); });
  }
  // Background work gives way to whatever you are doing.
  calm(on) { try { if (this.proc?.pid) os.setPriority(this.proc.pid, on ? os.constants.priority.PRIORITY_LOW : os.constants.priority.PRIORITY_NORMAL); } catch {} }
  rest() { clearTimeout(this.idle); this.idle = setTimeout(() => { if (!this.jobs.size) this.stop(); }, this.idleMs); }
  stop() { this.proc?.kill(); }
}
module.exports = { ModelProcess };
