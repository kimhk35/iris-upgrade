// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 긴 답의 목차와 접기(P18 2026-12-17 12차 1번). 제목이 셋 이상이면 목차, 길면 「답 접기」. 저절로 접지 않는다.
   단추 글자는 DOM 에 넣지 않고 data-t 를 CSS 로 보인다 — 대화 안 찾기·복사에 섞이지 않게. 접은 자리 = localStorage iris.folds(대화 → 기록 번호). */
window.Outline = (() => {
  const KEY = 'iris.folds', LONG = 700; let opts = {}, chat = null, folds = {}, raf = 0;
  try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); if (o && typeof o === 'object') folds = o; } catch {}
  const attr = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const isHead = (h) => /^H[2-7]$/.test(h.tagName);
  const heads = (b) => [...b.querySelectorAll(':scope > .toc-b > *')].filter(isHead);

  /** 답 말풍선 하나를 그린 직후(transcript.js bubble) */
  function dress(el, it, text) {
    const b = el.querySelector('.bubble'), hs = [...b.children].filter(isHead), toc = hs.length >= 3;
    if (toc) {
      const body = document.createElement('div'); body.className = 'toc-b'; body.append(...b.childNodes);
      const top = Math.min(...hs.map((h) => +h.tagName[1])), nav = document.createElement('nav'); nav.className = 'toc'; nav.setAttribute('aria-label', '이 답의 목차');
      nav.innerHTML = hs.map((h, k) => { const t = attr(h.textContent.trim()); return `<button type="button" data-toc="${k}" data-t="${t}" aria-label="${t}" title="${t}"${+h.tagName[1] > top ? ' class="toc-2"' : ''}></button>`; }).join('');
      b.classList.add('has-toc'); b.append(nav, body);
    }
    if (!toc && text.length < LONG) return;
    const f = document.createElement('button'); f.type = 'button'; f.className = 'fold-btn'; f.dataset.fold = ''; el.querySelector(':scope > .ts').append(f);
    put(el, (folds[opts.key?.()] || []).includes(Number(it.i)));
  }
  function put(el, on) { const f = el.querySelector('[data-fold]'), t = on ? '답 펼치기' : '답 접기'; el.classList.toggle('folded', on); f.dataset.t = t; f.setAttribute('aria-label', t); f.setAttribute('aria-expanded', String(!on)); }
  function set(el, on) {
    put(el, on); const k = opts.key(), i = Number(el.dataset.i); if (!k) return;
    const l = (folds[k] || []).filter((x) => x !== i); delete folds[k]; if (on) l.push(i); if (l.length) folds[k] = l.slice(-200); // 지우고 다시 넣어 요즘 것이 뒤로
    const ks = Object.keys(folds); for (const x of ks.slice(0, Math.max(0, ks.length - 200))) delete folds[x];
    try { localStorage.setItem(KEY, JSON.stringify(folds)); } catch {}
  }
  /** 찾기·모아 둔 답이 접힌 답 속을 가리키면 펼친다 */
  function open(n) { const el = (n?.nodeType === 1 ? n : n?.parentElement)?.closest('.msg.folded'); if (el) set(el, false); }

  function spot() { // 읽고 있는 제목 표시 — 화면에 걸친 답만
    raf = 0; const c = chat.getBoundingClientRect(), end = chat.scrollTop + chat.clientHeight >= chat.scrollHeight - 4;
    for (const b of chat.querySelectorAll('.msg:not(.folded) > .has-toc')) {
      const r = b.getBoundingClientRect(); if (r.bottom < c.top || r.top > c.bottom) continue;
      let k = 0; heads(b).forEach((h, i) => { if (h.getBoundingClientRect().top < c.top + 60) k = i; });
      if (end && went && b.contains(went)) k = Math.max(k, heads(b).indexOf(went)); // 맨 끝이라 더 못 올린 제목도 누른 것으로
      b.querySelectorAll('.toc button').forEach((x, i) => { if (i === k) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); });
    }
  }
  let went = null;
  const soon = () => { if (!raf) raf = requestAnimationFrame(spot); };
  function init(o) {
    opts = o; chat = o.chat; chat.addEventListener('scroll', soon); chat.addEventListener('wheel', () => { went = null; }, { passive: true });
    new ResizeObserver(() => { chat.classList.toggle('slim', chat.clientWidth < 820); soon(); }).observe(chat);
    new MutationObserver(soon).observe(chat, { childList: true, subtree: true });
    chat.addEventListener('click', (e) => {
      const t = e.target.closest('[data-toc]');
      if (t) { went = heads(t.closest('.bubble'))[Number(t.dataset.toc)]; chat.scrollTop += went.getBoundingClientRect().top - chat.getBoundingClientRect().top - 14; soon(); return; }
      const f = e.target.closest('[data-fold]'), el = (f || e.target.closest('.folded > .bubble'))?.closest('.msg'); if (!el || (!f && String(getSelection()))) return;
      const on = !el.classList.contains('folded'); set(el, on);
      if (on) { const d = el.getBoundingClientRect().top - chat.getBoundingClientRect().top; if (d < 0) chat.scrollTop += d - 14; } // 접어서 보던 자리를 잃지 않게
    });
  }
  return { init, dress, open };
})();
