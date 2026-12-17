// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 보내기 취소(P18 2026-12-17 14차 2번): 설정에서 켠 때만. 보내기 전에 5초 기다리고, 그동안 글은 입력창에 그대로 있다(AI 에게 가지 않음).
   글·첨부·폴더·대화가 바뀌면 보내지 않는다 — 마지막 확인은 main.js submit() 이 한 번 더 한다. */
window.SendUndo = (() => {
  const SEC = 5; let on = null, opts = {}, box = null;
  function end(go) { if (!on) return false; const w = on; on = null; clearInterval(w.timer); box.hidden = true; opts.textarea.readOnly = false; w.res(go); return true; }
  function wait() {
    if (on) return Promise.resolve(false);
    return new Promise((res) => {
      let n = SEC; const show = () => { box.querySelector('b').textContent = n; };
      on = { res, timer: setInterval(() => { if (--n <= 0) end(true); else show(); }, 1000) };
      show(); box.hidden = false; opts.textarea.readOnly = true;
    });
  }
  function cancel() { if (!end(false)) return false; opts.textarea.focus(); return true; }
  function init(o) {
    opts = o; box = document.querySelector('#send-undo');
    box.innerHTML = '<span><b aria-hidden="true"></b>초 뒤에 보내요</span><button type="button" class="text-btn" data-ud="now">지금 보내기</button><button type="button" class="text-btn accent" data-ud="no">보내기 취소</button>';
    box.addEventListener('click', (e) => { const k = e.target.closest('[data-ud]')?.dataset.ud; if (k === 'now') end(true); else if (k === 'no') cancel(); });
    o.textarea.addEventListener('input', () => end(false));
  }
  return { init, wait, cancel, drop: () => end(false), isOn: () => !!on };
})();
