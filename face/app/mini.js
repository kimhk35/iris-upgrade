// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 작은 창으로 띄우기(P18 2026-12-17 12차 2번): 보던 대화만 남기고 창을 줄여 다른 창 위에 둔다. 크기·맨 위 고정은 electron/main.cjs setMini 가 한다.
   설치한 IRIS 창에서만(브라우저로 열었거나 창 프로그램이 옛 판이면 단추가 없다). 대화가 없어지거나 설정을 열면 원래 크기로 돌아온다. */
window.Mini = (() => {
  const can = () => typeof window.irisHost?.mini === 'function'; let on = false, opts = {};
  function paint() { const b = document.querySelector('#btn-mini'), t = on ? '원래 크기로' : '작은 창으로 띄우기'; document.documentElement.classList.toggle('mini', on); b.title = t; b.setAttribute('aria-label', t); b.setAttribute('aria-pressed', String(on)); }
  async function set(v) {
    if (!can() || v === on || (v && !opts.ready())) return false;
    on = v; paint(); opts.change?.(v);
    try { if (await window.irisHost.mini(v) !== v && v && on) { on = false; paint(); } } catch { if (v) { on = false; paint(); } }
    return true;
  }
  function init(o) {
    opts = o; const b = document.querySelector('#btn-mini'); b.hidden = !can(); if (!can()) return;
    b.onclick = () => set(!on); window.irisHost.mini(false).catch(() => { b.hidden = true; }); // 작은 채로 화면을 새로 읽었으면 원래 크기로
    window.irisHost.onMini?.((v) => { if (v !== on) { on = v; paint(); opts.change?.(v); } });
  }
  return { init, set, can, isOn: () => on };
})();
