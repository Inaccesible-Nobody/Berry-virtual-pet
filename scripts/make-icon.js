// Draws src/ui/icon.png from the creature itself: npx electron scripts/make-icon.js
const { app, BrowserWindow } = require('electron'); const fs = require('node:fs'), path = require('node:path');
app.whenReady().then(async () => {
  const ui = path.join(__dirname, '..', 'src', 'ui'), code = fs.readFileSync(path.join(ui, 'penguin.js'), 'utf8').replace('export class', 'class');
  const w = new BrowserWindow({ show: false }); await w.loadURL('data:text/html,<canvas>');
  const url = await w.webContents.executeJavaScript(`(() => { ${code}; const c = document.querySelector('canvas'), g = new Penguin(c, { width: 256, height: 256, scale: 2.7, dpr: 1 }); for (let i = 0; i < 60; i++) g.update(1 / 60); g.item = null; g.draw(); return c.toDataURL(); })()`);
  fs.writeFileSync(path.join(ui, 'icon.png'), Buffer.from(url.split(',')[1], 'base64')); app.quit();
});
