// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 대화 안에서 찾기 · 내 질문으로 바로 가기(P18 2026-12-17 9차 1번): Ctrl+F. 지금 보는 대화만 — 모든 대화는 search.js(Ctrl+Shift+F).
   글을 바꾸지 않고 CSS 하이라이트로 칠한다(말풍선 DOM·복사·별에 영향 없음). 요청·답·중간 답만 보고, 생각·도구 결과·수식은 건너뛴다. */
window.Find = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const WHERE = '.msg.user .bubble, .msg.assistant .bubble, .step-text';
  let opts = {}, bar = null, chat = null, hits = [], at = 0, sid = null, timer = 0, typing = false, mo = null;
  const isOpen = () => !!bar && !bar.hidden;
  const paintable = () => !!(window.CSS?.highlights && window.Highlight);

  function rangesIn(el, re) {
    const nodes = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, (n) => n.parentElement.closest('.katex') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT);
    let all = ''; for (let n = w.nextNode(); n; n = w.nextNode()) { nodes.push({ n, at: all.length }); all += n.data; }
    const spot = (pos, end) => { let k = nodes.length - 1; while (k > 0 && (end ? nodes[k].at >= pos : nodes[k].at > pos)) k--; return [nodes[k].n, pos - nodes[k].at]; };
    return [...all.matchAll(re)].map((m) => { const r = document.createRange(); r.setStart(...spot(m.index, false)); r.setEnd(...spot(m.index + m[0].length, true)); return r; });
  }
  /** jump = 첫 자리로 옮긴다(글을 고쳤을 때). 새 글이 와서 다시 찾을 때는 보던 자리를 지킨다. */
  function run(jump) {
    clearTimeout(timer); timer = 0; typing = false; if (!isOpen()) return;
    const q = $('#fd-q').value.trim(); hits = [];
    if (q) { Transcript.showAll(); const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'), 'gi'); for (const el of chat.querySelectorAll(WHERE)) hits.push(...rangesIn(el, re)); }
    at = jump ? 0 : Math.max(0, Math.min(at, hits.length - 1)); draw(jump);
  }
  function draw(move) {
    const q = $('#fd-q').value.trim();
    $('#fd-n').textContent = !q ? '' : hits.length ? `${at + 1} / ${hits.length}` : '없어요';
    $('#fd-up').disabled = $('#fd-dn').disabled = hits.length < 2;
    if (paintable()) { CSS.highlights.set('iris-find', new Highlight(...hits)); CSS.highlights.set('iris-find-on', new Highlight(...hits.slice(at, at + 1))); const on = CSS.highlights.get('iris-find-on'); on.priority = 1; }
    if (move && hits[at]) go(hits[at]);
  }
  function go(r) {
    window.Outline?.open(r.startContainer);
    for (let d = r.startContainer.parentElement.closest('details'); d; d = d.parentElement?.closest('details')) d.open = true;
    const a = r.getBoundingClientRect(), b = chat.getBoundingClientRect(); chat.scrollTop += a.top - b.top - b.height / 3;
  }
  const step = (d) => { if (typing) return run(true); if (timer) run(false); // 새 글 때문에 기다리던 것이면 자리를 지킨 채 다시 찾고 옮긴다
    if (hits.length) { at = (at + d + hits.length) % hits.length; draw(true); } };

  function ask(show) {
    const box = $('#fd-list'); box.hidden = !show; $('#fd-ask').setAttribute('aria-expanded', String(show)); if (!show) return;
    const l = Transcript.questions();
    box.innerHTML = l.length ? l.map((x, n) => `<button type="button" data-q="${Number(x.i)}"><b>${n + 1}</b><span>${esc(x.text)}</span></button>`).join('') : '<p>아직 보낸 질문이 없어요.</p>';
    box.scrollTop = box.scrollHeight;
  }
  function build() {
    chat = $('#chat'); bar = document.createElement('div'); bar.id = 'find'; bar.hidden = true; bar.setAttribute('role', 'search');
    bar.innerHTML = `<input id="fd-q" type="search" placeholder="이 대화에서 찾기" aria-label="이 대화에서 찾기" spellcheck="false" autocomplete="off"><span id="fd-n" aria-live="polite"></span><button type="button" class="text-btn outline" id="fd-up" title="이전 (Shift+Enter)">이전</button><button type="button" class="text-btn outline" id="fd-dn" title="다음 (Enter)">다음</button><button type="button" class="text-btn outline" id="fd-ask" aria-expanded="false" aria-controls="fd-list">내 질문 ▾</button><button type="button" class="icon-btn small" id="fd-x" title="닫기 (Esc)" aria-label="닫기">✕</button><div id="fd-list" hidden></div>`;
    $('#chat-wrap').before(bar);
    $('#fd-q').addEventListener('input', () => { clearTimeout(timer); typing = true; timer = setTimeout(() => run(true), 150); });
    bar.addEventListener('keydown', (e) => {
      if (e.target.id === 'fd-q' && e.key === 'Enter' && !e.isComposing) { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
      if (e.key !== 'Escape' && !e.ctrlKey) e.stopPropagation(); // Esc 는 onEscape 한 길
    });
    $('#fd-up').onclick = () => step(-1); $('#fd-dn').onclick = () => step(1); $('#fd-x').onclick = () => { ask(false); close(); };
    $('#fd-ask').onclick = () => ask($('#fd-list').hidden);
    $('#fd-list').onclick = (e) => { const b = e.target.closest('[data-q]'); if (b) { ask(false); Transcript.reveal(Number(b.dataset.q)); } };
    document.addEventListener('pointerdown', (e) => { if (isOpen() && !e.target.closest('#fd-list, #fd-ask')) ask(false); });
    mo = new MutationObserver((ms) => {
      if (opts.current() !== sid) return void shut(); // 다른 대화로 옮겼다
      if (!timer && $('#fd-q').value.trim() && ms.some((m) => !m.target.closest?.('.steps-live'))) timer = setTimeout(() => run(false), 400);
    });
  }
  function open(withAsk) {
    if (!opts.can?.()) return; if (!bar) build();
    sid = opts.current(); if (!isOpen()) { bar.hidden = false; mo.observe(chat, { childList: true, subtree: true }); run(false); }
    $('#fd-q').focus(); $('#fd-q').select(); if (withAsk) ask(true);
  }
  function shut() { bar.hidden = true; ask(false); mo.disconnect(); clearTimeout(timer); timer = 0; typing = false; hits = []; if (paintable()) { CSS.highlights.delete('iris-find'); CSS.highlights.delete('iris-find-on'); } $('#fd-q').value = ''; }
  function close() { if (!isOpen()) return false; if (!$('#fd-list').hidden) { ask(false); $('#fd-ask').focus(); return true; } shut(); $('#composer-text')?.focus(); return true; }
  function init(o) {
    opts = o; $('#btn-find').onclick = () => open();
    document.addEventListener('keydown', (e) => { if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f' && opts.can()) { e.preventDefault(); open(); } });
  }
  return { init, open, close, isOpen };
})();
