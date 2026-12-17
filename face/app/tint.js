// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 대화에 색 붙이기(P18 2026-12-17 11차 3번): 색 이름과 값은 여기 한 곳(데몬은 이름만 sessions.json 에 둔다 — sessions.mjs COLORS 와 같은 이름).
   모아 보기는 화면에만 있고 저장하지 않는다 — 다시 켰을 때 대화가 사라진 것처럼 보이지 않게. 색마다 이름을 함께 보인다. */
window.Tint = (() => {
  const LIST = [['red', '빨강', '#ef7d7d'], ['orange', '주황', '#f0a860'], ['yellow', '노랑', '#ecd06a'], ['green', '초록', '#74c98f'], ['blue', '파랑', '#78a9f5'], ['purple', '보라', '#b394ee']];
  let only = '';
  const of = (id) => LIST.find((x) => x[0] === id) || null;
  const name = (id) => of(id)?.[1] || '';
  const dot = (id) => `<i class="tint-dot" style="${of(id) ? `background:${of(id)[2]}` : ''}" aria-hidden="true"></i>`;
  const menu = (cur) => `<div class="tint-pick" role="group" aria-label="대화 색">${[['', '없음'], ...LIST].map(([id, n]) => `<button type="button" role="menuitemradio" data-tint="${id}" aria-checked="${(of(cur)?.[0] || '') === id}">${dot(id)}<span>${n}</span></button>`).join('')}</div>`;
  /** 목록 위 색 단추. 붙인 색이 없으면 숨고, 모아 보던 색이 사라지면 모두 보기로 돌아간다. */
  function bar(sessions, redraw) {
    const el = document.querySelector('#tint-bar'), used = LIST.filter(([id]) => sessions.some((s) => s.color === id));
    if (only && !used.some(([id]) => id === only)) only = '';
    el.hidden = !used.length;
    const html = used.length ? [['', '모두'], ...used].map(([id, n]) => `<button type="button" data-only="${id}" aria-pressed="${only === id}">${id ? dot(id) : ''}${n}</button>`).join('') : '';
    if (el._h !== html) { const f = el.contains(document.activeElement) ? document.activeElement.dataset.only : null; el.innerHTML = el._h = html; if (f != null) el.querySelector(`[data-only="${f}"]`)?.focus(); } // 상태 방송마다 다시 그려도 키보드 자리를 지킨다
    el.onclick = (e) => { const b = e.target.closest('[data-only]'); if (b) { only = b.dataset.only; redraw(); } };
  }
  return { name, of, menu, bar, only: () => only, shows: (s) => !only || s.color === only, all: () => { only = ''; } };
})();
