// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
// 작은 질문 칸(Ctrl+Alt+Space) · 화면 일부 찍기(P18 2026-12-17 13차). 둘 다 이 폴더의 quick.html · shot.html 만 연다(바깥 주소 없음).
// 찍은 그림은 파일로 남기지 않고 화면(페이지)에만 돌려준다 — 고른 부분만 첨부가 된다.
const { BrowserWindow, globalShortcut, ipcMain, screen, desktopCapturer } = require('electron');
const path = require('node:path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = ({ getWin, showWindow, closing }) => {
  const KEY = 'Control+Alt+Space', prefs = { contextIsolation: true, sandbox: true, nodeIntegration: false, preload: path.join(__dirname, 'pop-preload.cjs') };
  const lock = (w) => { w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-navigate', (e) => e.preventDefault()); };
  const fromMain = (e) => { const w = getWin(); return !!w && !w.isDestroyed() && e.sender === w.webContents; };

  // ---- 작은 질문 칸 ----
  let quick = null, css = {}, on = false;
  const W = 600, HT = 118;
  async function openQuick() {
    if (closing()) return; if (quick && !quick.isDestroyed() && quick.isVisible()) { quick.hide(); return; }
    if (!quick || quick.isDestroyed()) {
      quick = new BrowserWindow({ width: W, height: HT, frame: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, show: false, title: 'IRIS에게 묻기', backgroundColor: css.surface || '#171b24', webPreferences: prefs });
      lock(quick); quick.on('blur', () => { if (!quick.isDestroyed()) quick.hide(); }); quick.on('closed', () => { quick = null; });
      await quick.loadFile(path.join(__dirname, 'quick.html'));
    }
    const a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea; quick.setBounds({ x: Math.round(a.x + (a.width - W) / 2), y: Math.round(a.y + a.height * 0.26), width: W, height: HT });
    quick.webContents.send('iris:quick-show', css); quick.show(); quick.focus();
  }
  ipcMain.handle('iris:quick-set', (e, o) => {
    if (!fromMain(e)) return false; css = o?.css && typeof o.css === 'object' ? o.css : {}; on = !!o?.on;
    if (!on) { if (globalShortcut.isRegistered(KEY)) globalShortcut.unregister(KEY); return true; }
    return globalShortcut.isRegistered(KEY) || globalShortcut.register(KEY, openQuick); // 다른 프로그램이 쓰는 단축키면 false
  });
  ipcMain.handle('iris:quick-open', (e) => { if (fromMain(e)) openQuick(); });
  const fromQuick = (e) => !!quick && !quick.isDestroyed() && e.sender === quick.webContents;
  ipcMain.on('iris:quick-hide', (e) => { if (fromQuick(e)) quick.hide(); });
  ipcMain.on('iris:quick-send', async (e, t) => {
    const text = String(t || '').trim().slice(0, 20000); if (!fromQuick(e) || !text || closing()) return; quick.hide(); showWindow();
    const w = getWin(); for (let i = 0; i < 40 && w && !w.isDestroyed() && w.webContents.isLoading(); i++) await sleep(250);
    if (w && !w.isDestroyed()) w.webContents.send('iris:quick-ask', text);
  });

  // ---- 화면 일부 찍기 ----
  let busy = false;
  async function take() {
    const win = getWin(); if (busy || !win || win.isDestroyed() || closing()) return null; busy = true; const over = []; let onDone = null, t = 0;
    try {
      win.setOpacity(0); await sleep(250); // IRIS 창이 가린 곳까지 찍히게 잠시 비쳐 보이게
      const shots = []; for (const d of screen.getAllDisplays()) {
        const l = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor) } });
        const s = l.find((x) => x.display_id === String(d.id)) || (l.length === 1 ? l[0] : null); if (s && !s.thumbnail.isEmpty()) shots.push({ d, img: s.thumbnail });
      }
      if (!shots.length) return { error: true };
      const near = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).id;
      const pick = new Promise((res) => { onDone = (e, r) => { const x = over.find((o) => !o.w.isDestroyed() && o.w.webContents === e.sender); if (x) res(r ? { ...r, img: x.img } : null); }; ipcMain.on('iris:shot-done', onDone); t = setTimeout(() => res(null), 120000); });
      for (const { d, img } of shots) {
        const w = new BrowserWindow({ ...d.bounds, frame: false, resizable: false, movable: false, minimizable: false, skipTaskbar: true, enableLargerThanScreen: true, hasShadow: false, show: false, title: 'IRIS 화면 찍기', backgroundColor: '#000000', webPreferences: prefs });
        over.push({ w, img }); lock(w); w.setAlwaysOnTop(true, 'screen-saver'); w.setBounds(d.bounds); await w.loadFile(path.join(__dirname, 'shot.html')); w.webContents.send('iris:shot-show', `data:image/jpeg;base64,${img.toJPEG(88).toString('base64')}`); w.show(); if (d.id === near) w.focus();
      }
      const r = await pick; if (!r) return null; const n = (v) => Math.max(0, Number(v) || 0); if (n(r.w) < 8 || n(r.h) < 8) return { small: true };
      const z = r.img.getSize(), kx = z.width / n(r.vw), ky = z.height / n(r.vh), x = Math.min(z.width - 1, Math.round(n(r.x) * kx)), y = Math.min(z.height - 1, Math.round(n(r.y) * ky));
      return { png: r.img.crop({ x, y, width: Math.max(1, Math.min(z.width - x, Math.round(r.w * kx))), height: Math.max(1, Math.min(z.height - y, Math.round(r.h * ky))) }).toPNG() };
    } catch { return { error: true }; } finally {
      clearTimeout(t); if (onDone) ipcMain.removeListener('iris:shot-done', onDone); for (const o of over) if (!o.w.isDestroyed()) o.w.destroy();
      if (!win.isDestroyed()) { win.setOpacity(1); win.focus(); win.webContents.focus(); } busy = false;
    }
  }
  ipcMain.handle('iris:shot-take', (e) => (fromMain(e) ? take() : null));
};
