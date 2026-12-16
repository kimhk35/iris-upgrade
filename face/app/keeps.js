// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 모아 둔 답(P18 2026-12-16 7차 1번): 답 아래 별 → 한곳에 모으기. 글 전체를 데몬(keeps.mjs)이 따로 저장해 대화를 지워도 남는다.
   여는 길 = 작업목록 ▾ · 빠른 찾기(Ctrl+K). 고른 답은 대화 내보내기(export.js)와 같은 길로 파일이 된다. */
window.Keeps = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const AG = { claude: 'Claude', codex: 'Codex', gemini: 'Gemini', local: '로컬' };
  const STAR = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="m8 1.9 1.9 3.9 4.2.6-3 3 .7 4.2L8 11.6l-3.8 2 .7-4.2-3-3 4.2-.6z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>';
  let opts = {}, list = [], box = null, picked = new Set(), full = new Set(), fmt = 'hwpx', hide = true, busy = false, seq = 0, prev = null;
  const isOpen = () => !!box && !box.hidden;
  async function call(op, body) { const r = await fetch(`/api/keeps${op}`, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(opts.headers?.() || {}) }, body: body ? JSON.stringify(body) : undefined }); const j = await r.json(); if (!r.ok) throw new Error(j.error || '하지 못했어요.'); return j; }
  async function load() { const my = ++seq; let l = []; try { l = (await call('')).list || []; } catch {} if (my === seq) use(l); }
  function use(l) { list = l; const ids = new Set(l.map((x) => x.id)); for (const s of [picked, full]) for (const id of s) if (!ids.has(id)) s.delete(id); paint(); if (isOpen()) draw(); }
  const refOf = (s) => s?.sessionId || s?.id;
  const had = (i, t) => { const ref = refOf(opts.current?.()); return list.find((x) => x.ref === ref && x.i === Number(i) && x.t === String(t || '')); };
  const look = (on) => [String(on), on ? '모아 둔 답에서 빼기' : '이 답 모아 두기'];
  /** 답 말풍선에 넣는 별(transcript.js) */
  const star = (it) => { if (it.i == null) return ''; const [on, t] = look(!!had(it.i, it.t)); return `<button type="button" class="copy-btn keep-btn" data-keep="${Number(it.i)}" data-t="${esc(it.t || '')}" aria-pressed="${on}" aria-label="${t}" title="${t}">${STAR}</button>`; };
  function paint() { for (const b of document.querySelectorAll('[data-keep]')) { const [on, t] = look(!!had(b.dataset.keep, b.dataset.t)); b.setAttribute('aria-pressed', on); b.title = t; b.setAttribute('aria-label', t); } }
  async function toggle(b) { const s = opts.current(); if (!s || busy) return; busy = true; try { const x = had(b.dataset.keep, b.dataset.t); const j = await call(x ? '/remove' : '/add', x ? { id: x.id } : { sid: s.id, i: Number(b.dataset.keep) }); seq++; use(j.list); } catch (e) { Dialog.alert(e.message); } finally { busy = false; } }

  const when = (t) => new Date(t || 0).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });
  const home = (x) => opts.sessions().find((s) => refOf(s) === x.ref);
  const seen = () => { const ws = $('.srch-in', box).value.trim().toLowerCase().split(/\s+/).filter(Boolean); return list.filter((x) => { const h = Roster.show(`${x.title} ${x.text}`).toLowerCase(); return ws.every((w) => h.includes(w)); }); };
  function draw() {
    const l = seen(), n = picked.size; $('.srch-n', box).textContent = list.length ? `${list.length}개` : '';
    $('.srch-list', box).innerHTML = l.length ? l.map((x) => { const s = home(x), t = Roster.show(x.text), on = full.has(x.id); return `<section class="kp-i"><input type="checkbox" data-kp="pick" data-id="${x.id}" aria-label="고르기"${picked.has(x.id) ? ' checked' : ''}><div class="kp-b"><small>${esc(Roster.show(x.title) || '이름 없는 대화')} · ${AG[x.agent] || esc(x.agent)} · ${when(x.at)}${s ? '' : ' · 목록에서 지운 대화'}</small>${on ? `<div class="kp-full">${Transcript.md(t)}</div>` : `<p>${esc(t.replace(/[*#`|]+/g, ' ').replace(/\s+/g, ' ').slice(0, 170))}</p>`}<div class="kp-act"><button type="button" class="text-btn" data-kp="more" data-id="${x.id}" aria-expanded="${on}">${on ? '접기' : '전체 보기'}</button>${s ? `<button type="button" class="text-btn" data-kp="go" data-id="${x.id}">대화로 가기</button>` : ''}<button type="button" class="text-btn" data-kp="del" data-id="${x.id}">빼기</button></div></div></section>`; }).join('')
      : `<p class="srch-empty">${list.length ? '찾는 답이 없어요.' : '아직 모아 둔 답이 없어요. 대화에서 답 아래의 별을 눌러 보세요.'}</p>`;
    const b = $('[data-kp=save]', box); b.disabled = !n || busy; b.textContent = busy ? '만드는 중…' : n ? `고른 답 ${n}개 저장` : '고른 답 저장';
  }
  function build() {
    box = document.createElement('div'); box.id = 'keeps'; box.className = 'srch'; box.hidden = true;
    box.innerHTML = `<div class="srch-box" role="dialog" aria-modal="true" aria-label="모아 둔 답"><div class="kp-h"><b>모아 둔 답</b><span class="srch-n"></span><button type="button" class="icon-btn" data-kp="close" title="닫기 (Esc)">✕</button></div><div class="srch-top"><input type="search" class="srch-in" placeholder="모아 둔 답에서 찾기" spellcheck="false" aria-label="모아 둔 답에서 찾기"></div><div class="srch-list"></div>
      <div class="kp-foot"><label><input type="checkbox" data-kp="hide" checked> 이름·번호 가리기</label><span class="cv-sp"></span><select class="tl-in" data-kp="fmt" aria-label="파일 형식"><option value="hwpx">한글</option><option value="docx">워드</option><option value="html">HTML</option></select><button type="button" class="text-btn accent" data-kp="save"></button></div></div>`;
    document.body.appendChild(box);
    box.addEventListener('click', (e) => { if (e.target === box) return void close(); const b = e.target.closest('button[data-kp]'); if (b) act(b.dataset.kp, b.dataset.id).catch((x) => Dialog.alert(x.message)); });
    box.addEventListener('change', (e) => { const k = e.target.dataset.kp; if (k === 'pick') { e.target.checked ? picked.add(e.target.dataset.id) : picked.delete(e.target.dataset.id); draw(); $(`[data-kp=pick][data-id="${e.target.dataset.id}"]`, box)?.focus(); } if (k === 'hide') hide = e.target.checked; if (k === 'fmt') fmt = e.target.value; });
    $('.srch-in', box).addEventListener('input', draw);
    box.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); // Esc 는 onEscape 한 길
  }
  async function act(a, id) {
    const x = list.find((k) => k.id === id);
    if (a === 'close') return void close();
    if (a === 'more') { full.has(id) ? full.delete(id) : full.add(id); draw(); return void $(`[data-kp=more][data-id="${id}"]`, box)?.focus(); }
    if (a === 'go') { const s = home(x); close(); return s ? opts.go(s.id, x.i) : undefined; }
    if (a === 'del') { if (!home(x) && !(await Dialog.confirm('이 답을 뺄까요?\n대화가 목록에 없어 다시 모을 수 없어요.', { okLabel: '빼기', danger: true }))) return; const j = await call('/remove', { id }); seq++; return use(j.list); }
    if (a === 'save') { busy = true; draw(); try { await ChatExport.saveAs('모아 둔 답', list.filter((k) => picked.has(k.id)).map((k) => ({ who: 'ai', head: `${k.title || '이름 없는 대화'} · ${when(k.at)}`, text: k.text })), { format: fmt, hidden: hide }); } finally { busy = false; draw(); } }
  }
  function open() { if (!box) build(); prev = document.activeElement; box.hidden = false; draw(); load(); $('.srch-in', box).focus(); }
  function close() { if (!isOpen()) return false; box.hidden = true; (prev?.isConnected && prev.offsetParent ? prev : $('#composer-text'))?.focus?.(); return true; }
  function init(o) { opts = o; $('#btn-keeps').onclick = open; document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-keep]'); if (b) toggle(b); }); load(); }
  return { init, open, close, isOpen, load, star, reset: () => { list = []; picked.clear(); full.clear(); close(); load(); } };
})();
