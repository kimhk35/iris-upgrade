// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 짧은 말로 이어 묻기(P18 2026-12-17 13차 2번): 마지막 답 아래 단추. 입력창에 넣기만 하고 보내지 않는다. 단추 글자는 data-t + CSS(대화 안 찾기에 안 걸리게). */
window.Follow = (() => {
  const LIST = [['더 짧게', '방금 답을 세 문장으로 줄여 줘.'], ['더 쉽게', '방금 답을 초등학생도 알 수 있게 쉽게 설명해 줘.'], ['예를 들어', '방금 답에 생활 속 예를 두 가지 들어 줘.'], ['표로', '방금 답을 표로 정리해 줘.'], ['한 일 확인', '내가 부탁한 것을 하나씩 나눠서 정말 됐는지 직접 열어 보고 확인해 줘. 고치지는 말고, 한 줄에 하나씩 「- [됨] 항목: 확인한 방법」 꼴로 적어 줘. 표시는 [됨], [안 됨], [모름] 가운데 하나만 써 줘.']];
  let el = null, opts = {}, root = null;
  function sync() {
    const l = root.querySelectorAll('.msg.user, .msg.assistant'), last = l[l.length - 1], at = opts.ready() && last?.classList.contains('assistant') && last.closest('#chat') ? last : null;
    if (!at) return void el.remove(); if (el.parentElement === at && at.lastElementChild === el) return;
    const low = root.scrollTop + root.clientHeight >= root.scrollHeight - 40; at.appendChild(el); if (low) root.scrollTop = root.scrollHeight;
  }
  function init(o) {
    opts = o; root = document.querySelector('#chat'); el = document.createElement('div'); el.className = 'follow'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', '이어 묻기');
    el.innerHTML = LIST.map(([n, t], i) => `<button type="button" data-fw="${i}" data-t="${n}" aria-label="${n}" title="입력창에 넣기: ${t}"></button>`).join('');
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-fw]'); if (b) { e.stopPropagation(); Ask.put(LIST[Number(b.dataset.fw)][1]); } });
    new MutationObserver(() => sync()).observe(root, { childList: true });
  }
  return { init, sync };
})();
