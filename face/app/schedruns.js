// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 예약이 한 일(P18 2026-12-17 8차 1번): 예약 결과만 한곳에서 읽는다. 기록·이름 가리기는 데몬 schedruns.mjs.
   여는 길 = 작업목록 ▾(안 읽은 수) · 예약 설정 · 빠른 찾기(Ctrl+K). */
window.SchedRuns = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ST = { run: ['하는 중', ''], ask: ['허락을 기다려요', 'warn'], done: ['새 결과', 'ok'], rest: ['쉬었어요', 'warn'], fail: ['못 했어요', 'warn'] };
  const F = [['all', '모두'], ['new', '안 읽은 것'], ['need', '확인이 필요한 것']];
  let opts = {}, list = [], box = null, flt = 'all', open_ = new Set(), seq = 0, prev = null;
  const isOpen = () => !!box && !box.hidden;
  const fresh = (r) => !r.read && r.st !== 'run', need = (r) => r.st === 'ask' || (!r.read && (r.st === 'rest' || r.st === 'fail'));
  const base = (p) => String(p).split(/[\\/]/).pop();
  const when = (t) => { const d = new Date(t), n = new Date(), hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; return `${d.toDateString() === n.toDateString() ? '오늘' : `${d.getMonth() + 1}월 ${d.getDate()}일`} ${hm}`; };
  async function call(op, body) { const r = await fetch(`/api/schedule/runs${op}`, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(opts.headers?.() || {}) }, body: body ? JSON.stringify(body) : undefined }); const j = await r.json(); if (!r.ok) throw new Error(j.error || '하지 못했어요.'); return j; }
  async function load() { const my = ++seq; let l = null; try { l = (await call('')).list || []; } catch { return; } if (my === seq) use(l); }
  function use(l) { list = l; const n = list.filter(fresh).length, b = $('#btn-runs'); if (b) b.textContent = `예약이 한 일${n ? ` (${n})` : ''}`; const t = $('#rail .rail-title'); t?.classList.toggle('has-new', n > 0); if (t) t.title = n ? `예약이 한 일 ${n}개를 안 읽었어요` : '작업목록 모양'; if (isOpen()) draw(); }
  function draw() {
    const n = list.filter(fresh).length, l = list.filter((r) => flt === 'all' || (flt === 'new' ? fresh(r) : need(r))), foc = document.activeElement?.dataset?.rn ? `[data-rn="${document.activeElement.dataset.rn}"][data-id="${document.activeElement.dataset.id || ''}"]` : null;
    $('.srch-n', box).textContent = n ? `안 읽은 것 ${n}개` : ''; $('.rn-flt', box).innerHTML = F.map(([k, t]) => `<button type="button" class="cv-chip${flt === k ? ' on' : ''}" data-flt="${k}" aria-pressed="${flt === k}">${t}</button>`).join('');
    $('.srch-list', box).innerHTML = l.length ? l.map((r) => { const on = open_.has(r.id), [t, c] = r.read && r.st === 'done' ? ['읽음', ''] : ST[r.st] || ST.run, txt = Roster.show(r.text), b = (k, s, v = '') => `<button type="button" class="text-btn" data-rn="${k}" data-id="${r.id}"${v}>${s}</button>`;
      return `<section class="rn-i${fresh(r) ? ' new' : ''}"><div class="rn-h"><b>${esc(r.name)}</b><span class="rn-t ${c}">${t}</span><small>${when(r.at)}${r.hid ? ` · 이름·번호 ${r.hid}곳을 가렸어요` : ''}</small></div>${!txt ? '' : on ? `<div class="kp-full">${r.st === 'done' ? Transcript.md(txt) : esc(txt).replace(/\n/g, '<br>')}</div>` : `<p>${esc(txt.replace(/[*#`|]+/g, ' ').replace(/\s+/g, ' ').slice(0, 140))}</p>`}<div class="kp-act">${txt ? b('more', on ? '접기' : '읽기', ` aria-expanded="${on}"`) : ''}${r.files.map((f, i) => b('file', `${esc(Roster.show(base(f)))} 열기`, ` data-n="${i}"`)).join('')}${r.sid ? b('go', r.st === 'ask' ? '확인하러 가기' : r.st === 'run' ? '대화 보기' : '이어서 묻기') : ''}${['rest', 'fail'].includes(r.st) && r.kind !== 'file' ? b('redo', '다시 하기') : ''}</div></section>`; }).join('')
      : `<p class="srch-empty">${list.length ? '여기에 해당하는 것이 없어요.' : '아직 예약이 한 일이 없어요. 설정의 「예약 실행」에서 예약을 만들 수 있어요.'}</p>`;
    if (foc) $(foc, box)?.focus();
  }
  function build() {
    box = document.createElement('div'); box.id = 'runs'; box.className = 'srch'; box.hidden = true;
    box.innerHTML = '<div class="srch-box" role="dialog" aria-modal="true" aria-label="예약이 한 일"><div class="kp-h"><b>예약이 한 일</b><span class="srch-n"></span><button type="button" class="icon-btn" data-rn="close" title="닫기 (Esc)">✕</button></div><div class="srch-ag rn-flt"></div><div class="srch-list"></div><p class="rn-note">읽은 예약 대화는 작업목록에서 빠지고 여기에 남아요. 최근 100개까지 보여요.</p></div>';
    document.body.appendChild(box);
    box.addEventListener('click', (e) => { if (e.target === box) return void close(); const f = e.target.closest('[data-flt]'); if (f) { flt = f.dataset.flt; draw(); return void $(`[data-flt=${flt}]`, box).focus(); } const b = e.target.closest('[data-rn]'); if (b) act(b.dataset.rn, b.dataset.id, b.dataset.n).catch((x) => Dialog.alert(x.message)); });
    box.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
  }
  const read = async (r) => { if (r.read || ['run', 'ask'].includes(r.st)) return; const j = await call('/read', { id: r.id }); seq++; use(j.list); };
  async function act(a, id, n) {
    if (a === 'close') return void close(); const r = list.find((x) => x.id === id); if (!r) return;
    if (a === 'more') { const on = !open_.has(id); on ? open_.add(id) : open_.delete(id); draw(); if (on) await read(r); return; }
    if (a === 'file') { const x = await fetch('/api/open', { method: 'POST', headers: { 'content-type': 'application/json', ...(opts.headers?.() || {}) }, body: JSON.stringify({ path: r.files[Number(n)] }) }); if (!x.ok) throw new Error('파일을 열지 못했어요. 옮겼거나 지웠을 수 있어요.'); return; }
    if (a === 'go') { close(); return opts.go(r.sid); }
    if (a === 'redo') { await read(r); const j = await call('/redo', { id }); seq++; return use(j.list); }
  }
  function open() { if (!box) build(); prev = document.activeElement; box.hidden = false; draw(); load(); $('[data-rn=close]', box).focus(); }
  function close() { if (!isOpen()) return false; box.hidden = true; (prev?.isConnected && prev.offsetParent ? prev : $('#composer-text'))?.focus?.(); return true; }
  return { init: (o) => { opts = o; $('#btn-runs').onclick = open; load(); }, open, close, isOpen, load, reset: () => { list = []; open_.clear(); close(); use([]); load(); } };
})();
