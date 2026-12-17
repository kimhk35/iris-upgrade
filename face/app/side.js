// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 대화 두 개 나란히(P18 2026-12-17 14차 3번): 지금 대화 오른쪽에 다른 대화를 펴 두고 본다. 옆 대화는 보기만 하고, 보내기는 왼쪽 대화에서만.
   좁은 창에서는 아래에 편다. 캔버스와는 한 번에 하나(canvas.js show). 옆 대화를 왼쪽에서 열면 둘이 자리를 바꾼다. */
window.Side = (() => {
  const $ = (s, r = document) => r.querySelector(s), esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let opts = {}, box = null, wrap = null, view = null, id = null, n = 0, timer = 0, pulling = false, shown = '';
  const isOpen = () => !!id, others = () => opts.list().filter((s) => s.id !== opts.current());
  async function pull() {
    if (!id || pulling || document.hidden || !opts.current()) return; pulling = true; const my = id;
    try {
      const r = await fetch(`/api/sessions/${my}/transcript`, { headers: opts.headers() }), j = await r.json(); if (!r.ok || my !== id) return;
      const l = j.items || []; if (l.length < n) { n = 0; view.clear(); }
      if (l.length > n) { if (n) view.append(l.slice(n), j.meta); else view.render(l, j.meta); n = l.length; opts.read(my, view.lastI()); }
      $('.sd-none', box).hidden = n > 0; view.setBusy(opts.session(my)?.status === 'busy');
    } catch {} finally { pulling = false; if (id && my !== id) pull(); }
  }
  function sync() { // 목록이 바뀔 때마다(main.js render)
    if (!id) return; if (!opts.session(id) || id === opts.current()) return void close();
    const sel = $('select', box), html = others().map((s) => `<option value="${esc(s.id)}">${esc(opts.name(s))}</option>`).join('');
    if (html !== shown) { sel.innerHTML = shown = html; } if (sel.value !== id) sel.value = id;
  }
  function open(to) {
    const l = others(); to = to || l.slice().sort((a, b) => new Date(b.lastAt || b.startedAt) - new Date(a.lastAt || a.startedAt))[0]?.id;
    if (!opts.current()) return; if (!to || to === opts.current()) return void opts.alert('옆에 펼 다른 대화가 아직 없어요.');
    if (Canvas.isOpen()) Canvas.show(false);
    id = to; n = 0; view.clear(); box.hidden = false; wrap.classList.add('sd-on'); fit(); sync(); pull(); if (!timer) timer = setInterval(pull, 1500);
  }
  function close() { if (!id) return false; id = null; n = 0; clearInterval(timer); timer = 0; view.clear(); box.hidden = true; wrap.classList.remove('sd-on', 'sd-low'); return true; }
  /** 왼쪽 대화가 바뀌기 직전: 옆 대화를 고른 것이면 자리를 바꾼다 */
  function onSelect(prev, next) { if (id && next === id) { if (prev && prev !== next && opts.session(prev)) { id = prev; n = 0; shown = ''; view.clear(); setTimeout(pull); } else close(); } }
  const fit = () => wrap.classList.toggle('sd-low', !!id && wrap.clientWidth < 820);
  function init(o) {
    opts = o; wrap = $('#chat-wrap'); box = document.createElement('aside'); box.id = 'side'; box.className = 'sd-box'; box.hidden = true; box.setAttribute('aria-label', '옆에 편 대화');
    box.innerHTML = '<div class="sd-h"><select class="pick" aria-label="옆에 펼 대화"></select><button type="button" class="text-btn outline" data-sd="swap" title="이 대화를 왼쪽으로 옮겨 이어서 물어요">자리 바꾸기</button><button type="button" class="icon-btn" data-sd="x" title="닫기" aria-label="옆 대화 닫기">✕</button></div><p class="sd-none" hidden>아직 주고받은 글이 없어요.</p><div class="sd-chat sub-chat"></div>';
    wrap.appendChild(box); view = Transcript.create(); view.mount($('.sd-chat', box));
    box.addEventListener('click', (e) => { const k = e.target.closest('[data-sd]')?.dataset.sd; if (k === 'x') { close(); opts.focus(); } else if (k === 'swap') opts.go(id); });
    $('select', box).addEventListener('change', (e) => open(e.target.value)); new ResizeObserver(fit).observe(wrap);
  }
  return { init, open, close, sync, onSelect, isOpen, id: () => id };
})();
