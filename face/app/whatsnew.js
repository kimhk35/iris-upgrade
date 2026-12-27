// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 업데이트 뒤 「새로운 점」(P18 2026-11-25 4차 5번): 판이 바뀐 뒤 처음 켰을 때 오른쪽 아래에 한 번. 새로 설치한 PC 에는 띄우지 않는다(튜토리얼이 있음).
   새 판을 낼 때 RELEASE 와 ITEMS 를 바꾼다 — RELEASE 는 package.json iris.release 와 같아야 한다(check-round4 가 본다). */
window.WhatsNew = (() => {
  const RELEASE = '2.1.7';
  const ITEMS = [
    { t: '할 일 진행판', s: '긴 일을 맡기면 할 일과 끝난 것이 대화 옆에 보여요. 새로 여는 대화부터 보여요.' },
    { t: '모든 대화 한눈에', s: '왼쪽 위 「작업목록 ▾」에서 열어요. 내 답을 기다리는 대화에 그 자리에서 답해요.', go: 'board' },
    { t: '멈춤과 헛돌기 알림', s: '같은 일이 네 번 연달아 안 되거나 10분 넘게 조용하면 알려요.', go: 'privacy' },
    { t: '한 일 기록', s: '대화의 ⋯ 에서 AI가 읽고 고치고 실행한 것을 쉬운 말로 봐요.' },
    { t: 'AI가 켜 둔 프로그램', s: '일이 끝났는데 켜져 있는 프로그램을 알려 주고, 골라서 꺼요.', go: 'progs' },
    { t: '부탁마다 쓴 양', s: '답 아래에 걸린 시간, 바꾼 파일 수, 쓴 양이 한 줄로 보여요.' },
    { t: '오류를 쉬운 말로', s: '영어 오류 대신 무슨 일인지와 할 일을 알려 줘요.' },
    { t: '바꾼 것 되돌리기', s: '답 아래에서 이번에 바뀐 파일을 보고, 골라서 되돌려요.' },
    { t: '여러 부탁 되돌리기', s: '몇 번 전 모습으로 한꺼번에 돌아가요. 직접 고친 파일은 건드리지 않아요.' },
    { t: '계획 먼저 보기', s: '입력창의 목록 단추를 켜고 보내면, 파일은 그대로 두고 계획부터 보여 줘요.' },
    { t: '위험한 일은 먼저 묻기', s: '파일 지우기나 인터넷에 올리기 앞에서 멈추고 물어요. Claude에서만 돼요.', go: 'privacy' },
    { t: '비밀 파일 지키기', s: '비밀번호나 열쇠가 든 파일을 열려고 하면 물어요. Claude에서만 돼요.', go: 'privacy' },
    { t: '건드리지 말 것 정하기', s: '잠근 파일과 폴더는 AI가 읽기만 해요.', go: 'privacy' },
    { t: '연습 폴더에서 해 보기', s: '새 대화에서 켜면 복사본에서만 일해요. 마음에 드는 파일만 진짜 폴더에 넣어요.' },
    { t: '한 일 확인표', s: '답 아래 「한 일 확인」을 누르면 됨 · 안 됨 · 모름으로 나눠 보여 줘요.' },
    { t: '같은 폴더에서 겹치면 알리기', s: '다른 AI가 일하는 폴더면 먼저 물어요. 앞일이 끝난 뒤 시작할 수도 있어요.', go: 'privacy' },
    { t: '사용량이 다시 차면 이어 하기', s: '다시 차는 때를 알려 주고, 맡겨 두면 그때 이어서 해요.', go: 'privacy' },
  ];
  const KEY = 'iris.release.seen';
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let el = null, opts = {};
  function close() { if (!el) return false; el.remove(); el = null; return true; }
  function show() {
    close();
    el = document.createElement('aside'); el.className = 'wn'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '새로운 점');
    el.innerHTML = `<div class="wn-h"><b>${esc(RELEASE)} 새로운 점</b><button type="button" class="icon-btn small" data-x title="닫기">✕</button></div><ul>${ITEMS.map((x, i) => `<li><span><b>${esc(x.t)}</b><small>${esc(x.s)}</small></span>${x.go ? `<button type="button" class="text-btn outline" data-go="${i}">보러 가기</button>` : ''}</li>`).join('')}</ul>`;
    el.addEventListener('click', (e) => { if (e.target.closest('[data-x]')) return void close(); const b = e.target.closest('[data-go]'); if (b) { const g = ITEMS[Number(b.dataset.go)].go; close(); opts.go?.(g); } });
    document.body.appendChild(el);
  }
  /** hello 때마다 불러도 한 번만. updated = 방금 업데이트됨, used = 이미 쓰던 PC(대화가 있음), busy = 튜토리얼이 떠 있음. */
  function maybe({ updated = false, used = false, busy = false } = {}) {
    if (window.__cap) return false; // 설명서 그림 찍기
    let seen = null; try { seen = localStorage.getItem(KEY); } catch { return false; }
    if (seen === RELEASE || busy) return false;
    try { localStorage.setItem(KEY, RELEASE); } catch { return false; }
    if (!seen && !updated && !used) return false; // 새로 설치한 PC
    show(); return true;
  }
  return { init: (o) => { opts = o; }, maybe, show, close, release: RELEASE, count: ITEMS.length };
})();
