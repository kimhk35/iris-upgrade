// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 어디서나 IRIS 부르기 · 화면 일부 찍기(P18 2026-12-17 13차 3·4번)의 화면 쪽. 창과 단축키는 electron/pop.cjs. 설치한 IRIS 창에서만(브라우저면 단추가 없다). */
window.Quick = (() => {
  const H = window.irisHost, can = () => typeof H?.quickSet === 'function', canShot = () => typeof H?.shot === 'function'; let last = '', ok = true, want = false, opts = {};
  async function set(on) {
    if (!can()) return; want = on; const c = getComputedStyle(document.documentElement), css = Object.fromEntries(['base', 'surface', 'ink', 'ink-2', 'line-2', 'iris'].map((k) => [k, c.getPropertyValue('--' + k).trim()])), key = JSON.stringify([on, css]); if (key === last) return; last = key;
    try { ok = await H.quickSet({ on, css }); } catch { ok = false; last = ''; } document.dispatchEvent(new CustomEvent('iris:quick'));
  }
  const open = () => H?.quickOpen?.();
  async function shot() {
    if (!canShot()) return; let r; try { r = await H.shot(); } catch { r = { error: true }; }
    if (r?.error) return opts.alert('화면을 찍지 못했어요. 잠시 뒤 다시 해 보세요.'); if (!r) return; if (r.small) return opts.note('조금 더 크게 끌어 주세요');
    const d = new Date(), p = (n) => String(n).padStart(2, '0'); await opts.attach(new File([r.png], `screen-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.png`, { type: 'image/png' }));
  }
  function init(o) { opts = o; const b = document.querySelector('#btn-shot'); b.hidden = !canShot(); b.onclick = shot; H?.onQuickAsk?.((t) => opts.ask(t)); }
  return { init, set, open, shot, can, canShot, state: () => ({ on: want, ok }) };
})();
