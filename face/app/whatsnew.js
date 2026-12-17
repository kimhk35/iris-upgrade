// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 업데이트 뒤 「새로운 점」(P18 2026-11-25 4차 5번): 판이 바뀐 뒤 처음 켰을 때 오른쪽 아래에 한 번. 새로 설치한 PC 에는 띄우지 않는다(튜토리얼이 있음).
   새 판을 낼 때 RELEASE 와 ITEMS 를 바꾼다 — RELEASE 는 package.json iris.release 와 같아야 한다(check-round4 가 본다). */
window.WhatsNew = (() => {
  const RELEASE = '2.1.6';
  const ITEMS = [
    { t: '붙인 그림 미리 보기', s: '붙인 그림이 작은 그림으로 보여요. 누르면 크게 보고, ✕ 로 빼요.' },
    { t: '대화 두 개 나란히', s: '작업목록에서 대화의 ⋯ 「옆에 나란히 펴기」를 누르면 두 대화를 같이 봐요.' },
    { t: '링크와 그림 모아 보기', s: '대화의 ⋯ 「링크와 그림」에서 나온 주소와 그림을 한눈에 봐요.' },
    { t: '답을 그림으로', s: '답 아래 그림 단추를 누르면 한 장으로 만들어 복사하거나 저장해요.' },
    { t: '표 정렬과 찾기', s: '답에 나온 표의 제목 칸을 누르면 차례대로 줄을 서요. 긴 표에는 찾기 칸이 있어요.' },
    { t: '보내기 취소', s: '설정에서 켜면 보낸 뒤 5초 동안 되돌릴 수 있어요. 처음에는 꺼져 있어요.', go: 'session' },
    { t: '켜면 저절로 새 판', s: '다음 판부터는 IRIS를 켤 때 저절로 설치돼요. 쓰는 중이면 먼저 물어봐요.', go: 'about' },
    { t: '캔버스 손질', s: '다른 파일이 바뀌어도 보던 화면이 그대로 있어요. ⋯ 「목록에서 빼기」도 생겼어요.' },
    { t: '다음 질문 줄 세우기', s: '답하는 동안 질문을 적고 Enter를 누르면 줄을 서요. 답이 끝나면 차례로 보내요.' },
    { t: '짧은 말로 이어 묻기', s: '답 아래 「더 짧게 · 더 쉽게 · 예를 들어 · 표로」를 누르면 입력창에 들어가요.' },
    { t: '어디서나 IRIS 부르기', s: '다른 프로그램을 쓰다가 Ctrl+Alt+Space 를 누르면 작은 질문 칸이 떠요.', go: 'quick' },
    { t: '화면 일부 찍어서 묻기', s: '클립 단추의 「화면 일부 찍기」로 궁금한 곳을 끌어 고르면 그림이 붙어요.' },
    { t: '대화에 메모 붙이기', s: '대화의 ⋯ 「메모」에 나만 보는 쪽지를 적어요. AI에게 보내지 않아요.' },
    { t: '나중에 다시 보기', s: '대화의 ⋯ 에서 때를 고르면 그때 알려 주고 목록 맨 위로 올라와요.' },
    { t: '긴 답의 목차와 접기', s: '제목이 여러 개인 답에는 목차가 붙어요. 다 읽은 긴 답은 「답 접기」로 줄여 둬요.' },
    { t: '작은 창으로 띄우기', s: '대화 위쪽의 작은 창 단추를 누르면 다른 창 위에 떠 있어요.' },
    { t: '새 답 표시', s: '안 읽은 대화에 점이 남고, 열면 「여기부터 새 답」이 보여요.' },
    { t: '날짜별로 묶기', s: '작업목록 ▾ 에서 오늘 · 어제 · 지난 7일로 나눠 봐요.' },
    { t: '알림 소리', s: '답이 끝나면 고른 소리가 울려요. 처음에는 꺼져 있어요.', go: 'notify' },
    { t: '단축키 한눈에 보기', s: 'Ctrl+/ 를 누르면 쓸 수 있는 단축키가 한 장에 나와요.', go: 'keys' },
    { t: '고른 글로 바로 묻기', s: '답에서 궁금한 부분을 끌어 고르고 「이 부분 묻기」를 누르면 입력창에 인용돼요.' },
    { t: '질문 고쳐 다시 묻기', s: '보낸 질문 아래 연필을 누르면 그 글이 입력창에 다시 들어와요.' },
    { t: '대화에 색 붙이기', s: '작업목록에서 대화의 ⋯를 눌러 색을 고르고, 같은 색만 모아 볼 수 있어요.' },
    { t: '입력창 크게', s: '긴 글을 쓸 때 입력창의 펼치기 단추나 Ctrl+Shift+E를 눌러요.' },
    { t: '대화 폭과 줄 사이', s: '내 눈에 편하게 좁게 · 보통 · 넓게로 바꿔요.', go: 'design' },
    { t: '지운 대화 되돌리기', s: '지운 직후 「되돌리기」를 누르거나, 작업목록 ▾ 「최근 지운 대화」에서 30일 안에 되살려요.', go: 'trash' },
    { t: '그림 크게 · 코드와 표만 복사', s: '대화 속 그림을 누르면 커져요. 표는 엑셀에 붙이면 칸이 나뉘어 들어가요.' },
    { t: '낮과 밤에 다른 테마', s: '낮에는 밝게, 밤에는 어둡게 저절로 바뀌어요. 켜 두어야 시작해요.', go: 'design' },
    { t: '맨 아래로 · 새 답', s: '위쪽을 읽는 동안 새 답이 오면 단추로 알려 주고, 누르면 바로 가요.' },
    { t: '대화 안에서 찾기', s: 'Ctrl+F로 낱말을 찾고, 「내 질문」에서 골라 그 자리로 바로 가요.' },
    { t: '답 읽어 주기', s: '답 아래 스피커를 누르면 소리로 읽어요. 글은 컴퓨터 밖으로 나가지 않아요.' },
    { t: '방해 금지 시간', s: '정한 시간에는 알림을 멈추고, 지난 뒤 모아서 알려 줘요. 켜 두어야 시작해요.', go: 'notify' },
    { t: '중요한 답 모아 보기', s: '답 아래 별을 누르면 한곳에 모여요. 대화를 지워도 남고, 골라서 한글 파일로 저장해요.', go: 'keeps' },
    { t: '매주 자동 백업', s: '설정과 대화 기록을 암호로 잠가 USB나 다른 드라이브에 저장해요. 켜 두어야 시작해요.', go: 'move' },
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
