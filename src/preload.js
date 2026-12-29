const { contextBridge, ipcRenderer } = require('electron');
const SEND = ['hover', 'busy', 'menu', 'drag', 'open-settings', 'open-dashboard', 'leave', 'view', 'asleep', 'wake', 'quit'];
const INVOKE = ['status', 'save', 'can-listen', 'typed', 'heard', 'spotify', 'speak', 'save-room', 'reminders'];
const LISTEN = ['say', 'listen', 'type', 'settings', 'cursor', 'item', 'gone', 'back', 'shown', 'tab', 'reminders'];
contextBridge.exposeInMainWorld('pet', {
  send: (c, ...a) => { if (SEND.includes(c)) ipcRenderer.send(c, ...a); },
  invoke: (c, ...a) => (INVOKE.includes(c) ? ipcRenderer.invoke(c, ...a) : Promise.reject(new Error('Unknown call'))),
  on: (c, fn) => { if (LISTEN.includes(c)) ipcRenderer.on(c, (_, ...a) => fn(...a)); },
});
