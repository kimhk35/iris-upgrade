// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
// 작은 질문 칸 · 화면 찍기 덮개(13차)의 다리. 글과 네모 하나만 보낸다.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('irisPop', {
  onQuick: (cb) => { ipcRenderer.on('iris:quick-show', (_e, css) => cb(css || {})); }, send: (t) => ipcRenderer.send('iris:quick-send', String(t)), hide: () => ipcRenderer.send('iris:quick-hide'),
  onShot: (cb) => { ipcRenderer.on('iris:shot-show', (_e, url) => cb(String(url))); }, done: (r) => ipcRenderer.send('iris:shot-done', r),
});
