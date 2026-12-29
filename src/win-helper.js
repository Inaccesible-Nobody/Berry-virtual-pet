const { spawn } = require('node:child_process');
const path = require('node:path');
const readline = require('node:readline');

// Keeps one PowerShell process alive so volume and launching respond quickly.
class WinHelper {
  constructor() { this.queue = []; }
  start() {
    const script = path.join(__dirname, 'win-helper.ps1').replace('app.asar', 'app.asar.unpacked');
    const p = this.proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    readline.createInterface({ input: p.stdout }).on('line', (l) => {
      let msg; try { msg = JSON.parse(l); } catch { return; }
      const job = this.queue.shift(); if (!job) return;
      clearTimeout(job.timer);
      msg.ok ? job.resolve(msg.value) : job.reject(new Error(msg.error));
    });
    p.stderr.on('data', (d) => console.error('[win-helper]', String(d).trim()));
    p.stdin.on('error', () => {});
    const gone = (why) => {
      if (this.proc !== p) return;
      this.proc = null;
      if (this.queue.length) console.error('[win-helper] stopped with work waiting:', why);
      for (const j of this.queue.splice(0)) { clearTimeout(j.timer); j.reject(new Error('Windows helper stopped')); }
    };
    p.on('exit', gone); p.on('error', gone);
  }
  send(line) {
    if (!this.proc) this.start();
    return new Promise((resolve, reject) => {
      // On a timeout the reply order can no longer be trusted, so restart the helper.
      const timer = setTimeout(() => this.proc?.kill(), 20000);
      this.queue.push({ resolve, reject, timer });
      this.proc.stdin.write(line.replace(/[\r\n]/g, ' ') + '\n');
    });
  }
  stop() { this.proc?.kill(); }
}
module.exports = { WinHelper };
