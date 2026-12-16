// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 업데이트 뒤 「새로운 점」(P18 2026-11-25 4차 5번): 판이 바뀐 뒤 처음 켰을 때 오른쪽 아래에 한 번. 새로 설치한 PC 에는 띄우지 않는다(튜토리얼이 있음).
   새 판을 낼 때 RELEASE 와 ITEMS 를 바꾼다 — RELEASE 는 package.json iris.release 와 같아야 한다(check-round4 가 본다). */
window.WhatsNew = (() => {
  const RELEASE = '2.1.6';
  const ITEMS = [
    { t: '예약이 한 일 모아 보기', s: '예약 결과만 한곳에서 읽어요. 허락을 기다리거나 쉰 예약도 바로 보여요.', go: 'runs' },
    { t: '중요한 답 모아 보기', s: '답 아래 별을 누르면 한곳에 모여요. 대화를 지워도 남고, 골라서 한글 파일로 저장해요.', go: 'keeps' },
    { t: '예약 넓히기', s: '「매달 1일」이나 「폴더에 새 파일이 들어오면」으로도 예약해요. 파일 속 학생 이름도 가려서 보낼 수 있어요.', go: 'sched' },
    { t: '학생 명단으로 이름 가리기', s: '명단에 있는 이름을 보내기 전에 찾아 이름표로 바꿔요. 답은 내 화면에서 원래 이름으로 보여요.', go: 'privacy' },
    { t: '매주 자동 백업', s: '설정과 대화 기록을 암호로 잠가 USB나 다른 드라이브에 저장해요. 켜 두어야 시작해요.', go: 'move' },
    { t: '여러 파일 한꺼번에 맡기기', s: '파일마다 같은 일을 시키고 결과를 표로 모아 엑셀로 저장해요.', go: 'batch' },
    { t: '내 몫을 다 쓰면 알려 주고 멈춰요', s: '계정을 나눠 쓸 때 80%에 미리 알리고, 다 쓰면 「내 몫을 다 썼어요」와 다시 쓸 수 있는 때를 보여 줘요.', go: 'account' },
    { t: '급하면 「이번만 더 쓰기」', s: '그 요청 하나만 보내요. 예전처럼 묻기만 하게 바꿀 수도 있어요.' },
    { t: '다른 AI로 이어 하기', s: '몫이 남은 AI나 로컬 AI로 대화를 넘겨요. 쓰던 글은 그대로예요.' },
    { t: '로컬 AI 추천과 설치', s: '이 컴퓨터에 맞는 무료 AI를 추천하고, 없으면 그 자리에서 받아요.', go: 'local' },
    { t: '예약 실행도 내 몫을 지켜요', s: '몫을 다 쓴 날은 예약을 쉬고 까닭을 남겨요.', go: 'sched' },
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
