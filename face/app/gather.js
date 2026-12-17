// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 링크와 그림 모아 보기(P18 2026-12-17 14차 4번): 지금 대화의 인터넷 주소와 그림을 한곳에. 화면이 이미 받은 기록(Transcript.pieces)만 훑고 바깥에는 아무것도 묻지 않는다. */
window.Gather = (() => {
  const $ = (s, r = document) => r.querySelector(s), esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let opts = {}, box = null, all = [], kind = '', prev = null;
  const isOpen = () => !!box && !box.hidden;
  function clean(u) {
    u = u.replace(/[.,;:!?'"”’」』…*_]+$/, ''); while (u.endsWith(')') && u.split(')').length > u.split('(').length) u = u.slice(0, -1);
    const m = /^(https?:\/\/[^/?#]*?)[가-힣]/i.exec(u); if (m && !/[가-힣].*\./.test(u.slice(m[1].length).split(/[/?#]/)[0])) u = m[1]; // 「a.com에서」의 조사
    try { const h = new URL(u).hostname; return !h.includes('.') || h === '127.0.0.1' ? '' : u; } catch { return ''; }
  }
  /** 글 하나 → [{ u, t }] */
  function links(text) {
    const out = [], put = (u, t) => { u = clean(u); if (u && !out.some((x) => x.u === u)) out.push({ u, t }); };
    const rest = String(text || '').replace(/```[\s\S]*?(```|$)/g, ' ').replace(/(!?)\[([^\]\n]+)\]\((https?:\/\/(?:[^()\s]|\([^()\s]*\))+)\)/g, (_, pic, t, u) => { put(u, t.replace(/[*`]/g, '')); return ' '; });
    for (const m of rest.matchAll(/https?:\/\/[^\s<>"`\]|]+/gi)) put(m[0], '');
    return out;
  }
  function collect() {
    const seen = new Map(), l = [], add = (key, x) => { const had = seen.get(key); if (had) { if (!had.t && x.t) had.t = x.t; return; } seen.set(key, x); l.push(x); };
    for (const p of opts.pieces()) {
      for (const x of links(p.text)) add(x.u, { k: 'link', u: x.u, t: x.t, i: p.i, me: p.me });
      for (const f of p.pics) add(f.toLowerCase(), { k: 'pic', u: f, t: f.split(/[\\/]/).pop().replace(/^\d{8}[-T]?\d{6,9}-/, ''), i: p.i, me: p.me });
    }
    return l;
  }
  const url = (p) => `/api/file?path=${encodeURIComponent(p)}`;
  function draw() {
    const ws = $('.srch-in', box).value.trim().toLowerCase().split(/\s+/).filter(Boolean), l = all.filter((x) => (!kind || x.k === kind) && ws.every((w) => `${x.t} ${x.u}`.toLowerCase().includes(w)));
    for (const b of box.querySelectorAll('[data-gt-k]')) { const k = b.dataset.gtK, c = k ? all.filter((x) => x.k === k).length : all.length; b.setAttribute('aria-pressed', k === kind); b.textContent = `${{ '': '모두', link: '링크', pic: '그림' }[k]} ${c}`; }
    $('.srch-list', box).innerHTML = l.length ? l.map((x) => `<div class="gt-i">${x.k === 'pic' ? `<button type="button" class="gt-pic" data-gt-z aria-label="${esc(x.t)} 크게 보기"><img src="${url(x.u)}" alt="" loading="lazy"><em>파일이 없어요</em></button>` : ''}<div class="gt-b">${x.k === 'link' ? `<a href="${esc(x.u)}" target="_blank" rel="noreferrer">${esc(x.t || x.u)}</a>${x.t ? `<small>${esc(x.u)}</small>` : ''}` : `<span>${esc(x.t)}</span>`}<small>${x.me ? '내 질문에서' : '답에서'}</small></div><button type="button" class="text-btn outline" data-gt-i="${Number(x.i)}">나온 자리로</button></div>`).join('')
      : `<p class="srch-empty">${all.length ? '찾는 것이 없어요.' : '이 대화에는 아직 링크나 그림이 없어요.'}</p>`;
  }
  function build() {
    box = document.createElement('div'); box.id = 'gather'; box.className = 'srch'; box.hidden = true;
    box.innerHTML = `<div class="srch-box" role="dialog" aria-modal="true" aria-label="링크와 그림"><div class="kp-h"><b>링크와 그림</b><span class="srch-n"></span><button type="button" class="icon-btn" data-gt-x title="닫기 (Esc)" aria-label="닫기">✕</button></div><div class="srch-top"><input type="search" class="srch-in" placeholder="이름이나 주소로 찾기" spellcheck="false" aria-label="링크와 그림에서 찾기"></div><div class="gt-k" role="group" aria-label="종류">${['', 'link', 'pic'].map((k) => `<button type="button" data-gt-k="${k}"></button>`).join('')}</div><div class="srch-list"></div></div>`;
    document.body.appendChild(box); $('.srch-in', box).addEventListener('input', draw);
    $('.srch-list', box).addEventListener('error', (e) => e.target.closest?.('.gt-pic')?.classList.add('gone'), true);
    box.addEventListener('click', (e) => {
      if (e.target === box || e.target.closest('[data-gt-x]')) return void close();
      const k = e.target.closest('[data-gt-k]'), z = e.target.closest('[data-gt-z]'), i = e.target.closest('[data-gt-i]');
      if (k) { kind = k.dataset.gtK; draw(); } else if (z) { const im = $('img', z); if (im.naturalWidth) Zoom.open(im.src); } else if (i) { close(); opts.go(Number(i.dataset.gtI)); }
    });
    box.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); // Esc 는 onEscape 한 길
  }
  function open() { if (!box) build(); prev = document.activeElement; all = collect(); kind = ''; $('.srch-in', box).value = ''; box.hidden = false; draw(); $('.srch-in', box).focus(); }
  function close() { if (!isOpen()) return false; box.hidden = true; (prev?.isConnected && prev.offsetParent ? prev : $('#composer-text'))?.focus?.(); return true; }
  return { init: (o) => { opts = o; }, open, close, isOpen, links };
})();
