// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 로컬 AI 추천·설치 창(P18 2026-12-16): 이 컴퓨터에 맞는 모델을 추천하고, 받은 것은 바로 쓰고, 없으면 그 자리에서 받는다(데몬 localsetup.mjs).
   여는 곳 = 내 몫을 다 썼을 때 「다른 AI로 이어 하기」 · 꺼진 「로컬」 단추 · 설정 「세션 기본값」 · 빠른 찾기. 창을 닫아도 설치는 이어지고 끝나면 알린다. */
window.LocalSetup = (() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const FIT = { fast: '빠르게 돌아가요', slow: '돌아가지만 느려요', no: '이 컴퓨터엔 무리예요' };
  const STEP = { check: '준비하는 중', app: '로컬 AI 프로그램(Ollama)을 받는 중', install: '프로그램을 설치하는 중', start: '프로그램을 켜는 중', model: '모델을 받는 중' };
  const gb = (n) => `${n.toFixed(1)}GB`;
  let box = null, use = null, info = null, job = null, prev = null, all = false;
  const isOpen = () => !!box && !box.hidden;
  async function load() { try { info = await (await fetch('/api/localai')).json(); job = info.job; } catch { info = { failed: true }; } draw(); }
  function progress() {
    const p = job.pct || 0, count = job.step === 'app' || job.step === 'model';
    return `<div class="ls-job" role="status"><b>${STEP[job.step] || '준비하는 중'}${count ? ` · ${p}%` : ''}</b><div class="tp-track"><i style="width:${count ? p : 100}%"></i></div>
      <small>창을 닫아도 계속돼요. 끝나면 알려 드려요.</small>${job.step === 'install' ? '' : '<button type="button" class="text-btn" data-ls="cancel">그만두기</button>'}</div>`;
  }
  function draw() {
    if (!box) return; const b = box.querySelector('.ls-body'), keep = b.scrollTop;
    if (!info) { b.innerHTML = '<p class="ls-p">이 컴퓨터를 살펴보는 중이에요.</p>'; return; }
    if (info.failed) { b.innerHTML = '<p class="ls-p">정보를 읽지 못했어요. 창을 닫고 다시 열어 주세요.</p>'; return; }
    const run = job?.state === 'run', pc = info.pc, extra = info.installed ? 0 : info.appGB;
    const row = (m, own) => { const star = m.id === (own ? info.ownedRec : info.rec);
      return `<div class="ls-row${star ? ' rec' : ''}"><span><b>${esc(m.name)}</b>${star ? '<em>추천</em>' : ''}<small>${gb(m.gb)} · ${FIT[m.fit]}${m.note ? ` · ${esc(m.note)}` : ''}</small></span>${own ? `<button type="button" class="text-btn ${star ? 'accent' : 'outline'}" data-ls="use" data-id="${esc(m.id)}"${info.running ? '' : ' disabled'}>이 AI 쓰기</button>`
        : `<button type="button" class="text-btn ${star ? 'accent' : 'outline'}" data-ls="get" data-id="${esc(m.id)}"${run || m.fit === 'no' ? ' disabled' : ''}>받기 (${gb(m.gb + extra)})</button>`}</div>`; };
    const own = [...info.owned].sort((a, c) => (c.id === info.ownedRec) - (a.id === info.ownedRec)), more = [...info.more].sort((a, c) => (c.id === info.rec) - (a.id === info.rec));
    const shown = all ? own : own.slice(0, 4);
    b.innerHTML = `<p class="ls-p">로컬 AI는 이 컴퓨터 안에서만 도는 무료 AI예요. 구독 한도를 쓰지 않고, 글이 밖으로 나가지 않아요. 대화와 글쓰기만 할 수 있고 파일은 고치지 못해요.</p>
      <p class="ls-pc">이 컴퓨터: 그래픽카드 메모리 ${pc.vramGB ? `${Math.round(pc.vramGB)}GB` : '확인 안 됨'} · 메모리 ${Math.round(pc.ramGB)}GB${pc.freeGB == null ? '' : ` · 남은 저장 공간 ${Math.floor(pc.freeGB)}GB`}</p>
      ${run ? progress() : job?.state === 'error' ? `<p class="ls-err" role="alert">${esc(job.error)}</p>` : ''}
      ${info.installed && !info.running && !run ? '<div class="ls-row rec"><span><b>로컬 AI 프로그램이 꺼져 있어요</b><small>켜면 받아 둔 모델을 쓸 수 있어요.</small></span><button type="button" class="text-btn accent" data-ls="on">켜기</button></div>' : ''}
      ${own.length ? `<h4>바로 쓸 수 있는 AI</h4>${shown.map((m) => row(m, true)).join('')}${own.length > shown.length ? `<button type="button" class="text-btn" data-ls="all">${own.length - shown.length}개 더 보기</button>` : ''}` : ''}
      ${more.length ? `<h4>${own.length ? '더 받을 수 있는 AI' : '받을 수 있는 AI'}</h4>${!own.length && !info.rec ? '<p class="ls-p">이 컴퓨터는 메모리가 작아 로컬 AI를 권하지 않아요.</p>' : ''}${info.installed ? '' : `<p class="ls-p">처음이라 로컬 AI 프로그램(Ollama, ${gb(info.appGB)})도 함께 받아 설치해요. 설치하면 윈도를 켤 때 Ollama도 함께 켜져요.</p>`}${more.map((m) => row(m, false)).join('')}` : ''}`;
    b.scrollTop = keep;
  }
  const post = async (op, body) => { const r = await fetch(`/api/localai/${op}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) }); const j = await r.json(); if (!r.ok) throw new Error(j.error || '하지 못했어요.'); return j; };
  async function act(b) {
    const a = b.dataset.ls;
    try {
      if (a === 'x') return void close();
      if (a === 'all') { all = true; return draw(); }
      if (a === 'use') { const f = use, id = b.dataset.id; close(); return void f?.(id); }
      if (a === 'cancel') return void await post('cancel');
      b.disabled = true; await post('start', { model: a === 'get' ? b.dataset.id : null });
    } catch (e) { job = { state: 'error', error: e.message }; draw(); }
  }
  function open(o = {}) {
    use = o.use || null; info = null; all = false; prev = document.activeElement;
    if (!box) {
      box = document.createElement('div'); box.className = 'dlg ls'; box.id = 'local-setup';
      box.innerHTML = '<div class="dlg-box ls-box" role="dialog" aria-modal="true" aria-label="로컬 AI"><div class="ls-h"><b>로컬 AI 추천과 설치</b><button type="button" class="icon-btn small" data-ls="x" title="닫기" aria-label="닫기">✕</button></div><div class="ls-body"></div></div>';
      box.addEventListener('click', (e) => { if (e.target === box) return void close(); const b = e.target.closest('[data-ls]'); if (b && !b.disabled) act(b); });
      box.addEventListener('keydown', (e) => { if (e.key !== 'Tab') return; const bs = [...box.querySelectorAll('button:not(:disabled)')], k = bs.indexOf(document.activeElement); e.preventDefault(); bs[(k + (e.shiftKey ? -1 : 1) + bs.length) % bs.length]?.focus(); });
      document.body.appendChild(box);
    }
    box.hidden = false; draw(); box.querySelector('[data-ls=x]').focus(); load();
  }
  function close() { if (!isOpen()) return false; box.hidden = true; try { (prev?.isConnected ? prev : document.querySelector('#composer-text'))?.focus(); } catch {} return true; }
  /** 데몬 방송 */
  function onJob(j) {
    const ended = j.state !== 'run'; job = j;
    if (isOpen()) { if (ended) load(); else if (info && !info.failed) draw(); }
    else if (j.state === 'done') Notify.external({ title: '로컬 AI를 쓸 수 있어요', sub: '입력창 위에서 「로컬」을 고르면 돼요.', force: true });
    else if (j.state === 'error') Notify.external({ title: '로컬 AI를 설치하지 못했어요', sub: j.error, status: 'attention', force: true });
  }
  return { open, close, isOpen, onJob };
})();
