// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 단축키 한눈에(P18 2026-12-17 12차 6번): Ctrl+/. 단축키를 더하거나 바꾸면 이 표와 사용 설명서 10장을 함께 고친다. */
window.Keys = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const ALL = [
    ['대화', [['보내기', 'Enter'], ['줄 바꾸기', 'Shift+Enter'], ['하던 일 멈추기', 'Esc'], ['보낸 요청 다시 불러오기', '↑ ↓'], ['확인 카드에 답하기', '1~9 Y N'], ['이 대화에서 찾기', 'Ctrl+F'], ['목소리로 쓰기', 'Ctrl+M'], ['입력창 크게', 'Ctrl+Shift+E'], ['그림·파일 붙이기', 'Ctrl+V']]],
    ['찾기와 이동', [['새 대화', 'Ctrl+N'], ['폴더 고르기', 'Ctrl+O'], ['빠른 찾기', 'Ctrl+K'], ['지난 대화 검색', 'Ctrl+Shift+F'], ['몇 번째 대화로', 'Ctrl+1~9'], ['이름 바꾸기', 'F2'], ['보던 대화 지우기', 'Delete']]],
    ['화면', [['작업목록 접기와 펴기', 'Ctrl+B'], ['대화와 터미널 바꾸기', 'Ctrl+T'], ['캔버스', 'Ctrl+Shift+K'], ['대시보드', 'Ctrl+D', 'dash'], ['설정', 'Ctrl+,'], ['글자 크게와 작게', 'Ctrl+＋ －'], ['창 내려놓기', 'Ctrl+W', 'host'], ['어디서나 IRIS 부르기', 'Ctrl+Alt+Space', 'host'], ['단축키 보기', 'Ctrl+/']]],
  ];
  let opts = {}, box = null, prev = null;
  const isOpen = () => !!box && !box.hidden;
  function build() {
    box = document.createElement('div'); box.id = 'keys'; box.className = 'srch'; box.hidden = true; document.body.appendChild(box);
    box.addEventListener('click', (e) => { if (e.target === box || e.target.closest('[data-x]')) close(); });
  }
  function open() {
    if (isOpen()) return; if (!box) build(); prev = document.activeElement;
    box.innerHTML = `<div class="srch-box" role="dialog" aria-modal="true" aria-label="단축키"><div class="kp-h"><b>단축키</b><span class="srch-n"></span><button type="button" class="icon-btn" data-x title="닫기 (Esc)" aria-label="닫기">✕</button></div><div class="ky">${ALL.map(([h, l]) => `<section><h4>${h}</h4>${l.filter((x) => !x[2] || opts.has(x[2])).map(([t, k]) => `<p><span>${t}</span><kbd>${k}</kbd></p>`).join('')}</section>`).join('')}</div></div>`;
    box.hidden = false; $('[data-x]', box).focus();
  }
  function close() { if (!isOpen()) return false; box.hidden = true; (prev?.isConnected && prev.offsetParent ? prev : $('#composer-text'))?.focus?.(); return true; }
  function init(o) {
    opts = o; $('#st-keys').onclick = open;
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey && !e.shiftKey && !e.altKey && (e.key === '/' || e.code === 'Slash') && (isOpen() || opts.can())) { e.preventDefault(); if (!close()) open(); return; }
      if (isOpen() && e.key !== 'Escape' && e.code !== 'Escape') { e.stopPropagation(); if (e.key === 'Tab' || e.ctrlKey || e.key === 'Delete') e.preventDefault(); } // 표를 보며 눌러 본 키가 뒤 화면에서 실행되지 않게
    }, true);
  }
  return { init, open, close, isOpen };
})();
