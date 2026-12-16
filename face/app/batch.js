// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 여러 파일 한꺼번에 맡기기 화면(P18 2026-12-16 6차 3번). 일은 데몬 batch.mjs 가 하므로 이 창을 닫아도 이어진다. 원본은 그대로, 여기서 올리는 것은 이 PC 안의 사본이다. */
window.Batch = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const OK = /\.(hwpx?|docx?|pptx?|xlsx?|pdf|txt|md|csv)$/i, MAX = 50, KEY = 'iris.batch';
  let box = null, opts = {}, files = [], job = null, fresh = false, busy = '', given = true;
  const isOpen = () => !!box && !box.hidden;
  const saved = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } };
  const H = () => ({ 'content-type': 'application/json', ...(opts.headers?.() || {}) });
  async function call(path, body) { const r = await fetch(`/api/batch${path}`, body ? { method: 'POST', headers: H(), body: JSON.stringify(body) } : { headers: opts.headers?.() || {} }); const j = await r.json(); if (!r.ok) throw new Error(j.error || '하지 못했어요.'); return j; }
  const cols = () => [...new Set($('#bt-cols', box).value.split(/[,\n]/).map((x) => x.trim()).filter(Boolean))];

  function build() {
    box = document.createElement('div'); box.id = 'batch'; box.className = 'cmp'; box.hidden = true;
    box.innerHTML = `<div class="cmp-box bt-box" role="dialog" aria-modal="true" aria-label="여러 파일 한꺼번에 맡기기">
      <div class="cmp-head"><b>여러 파일 한꺼번에 맡기기</b><span class="cmp-folder" id="bt-ai"></span><span class="cv-sp"></span><button type="button" class="icon-btn" data-b="close" title="닫기 (Esc)">✕</button></div>
      <div class="bt-body"><div id="bt-new">
        <div class="bt-row"><label class="text-btn outline bt-file">폴더 고르기<input type="file" id="bt-dir" webkitdirectory multiple></label><label class="text-btn outline bt-file">파일 고르기<input type="file" id="bt-pick" multiple></label><span id="bt-count"></span></div>
        <div id="bt-files" class="bt-files"></div>
        <label class="tl-l" for="bt-ask">파일마다 할 일</label><textarea id="bt-ask" class="bt-q bt-ask" rows="3" spellcheck="false" placeholder="예: 감상문을 읽고 잘한 점과 고칠 점을 한 문장씩 적어 줘."></textarea>
        <label class="tl-l" for="bt-cols">표에 넣을 칸 (쉼표로 나눠 적기)</label><input id="bt-cols" class="tl-in" spellcheck="false">
        <label class="pv-given" id="bt-givenrow"><input type="checkbox" id="bt-given" checked> 성 없이 적힌 학생 이름도 가리기</label>
        <p class="cmp-note">파일 수만큼 사용량이 들어요. 먼저 하나만 해 보고 마음에 들면 나머지를 맡기세요.</p></div>
        <p id="bt-note" class="bt-note" role="status" hidden></p><div class="bt-tbl"><table id="bt-table"></table></div></div>
      <div class="cmp-foot bt-foot"></div></div>`;
    document.body.appendChild(box);
    box.addEventListener('click', (e) => { const b = e.target.closest('[data-b]'); if (b && !b.disabled) act(b.dataset.b, b.dataset.i).catch((x) => Dialog.alert(x.message)); });
    box.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    for (const id of ['#bt-dir', '#bt-pick']) $(id, box).addEventListener('change', (e) => { take([...e.target.files], id === '#bt-dir'); e.target.value = ''; });
    $('#bt-files', box).addEventListener('change', (e) => { const i = e.target.dataset.f; if (i != null) { files[i].on = e.target.checked; draw(); } });
    $('#bt-given', box).addEventListener('change', (e) => { given = e.target.checked; });
    const s = saved(); $('#bt-ask', box).value = s.ask || ''; $('#bt-cols', box).value = s.cols || '잘한 점, 고칠 점';
  }
  function take(list, dir) {
    const good = list.filter((f) => OK.test(f.name) && !f.name.startsWith('~$') && f.size > 0 && f.size <= 50e6 && (!dir || (f.webkitRelativePath || '').split('/').length <= 2)).sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }));
    if (!good.length) return void Dialog.alert('할 수 있는 파일이 없어요.\n한글·워드·PPT·엑셀·PDF·글 파일을 골라 주세요.');
    files = good.slice(0, MAX).map((f) => ({ f, name: f.name, on: true })); fresh = true; draw(true);
    if (good.length > MAX) Dialog.alert(`파일이 ${good.length}개예요. 한 번에 ${MAX}개까지라 앞의 ${MAX}개만 골랐어요.`);
  }
  const btn = (b, t, cls = 'outline', off = false) => `<button type="button" class="text-btn ${cls}" data-b="${b}"${off ? ' disabled' : ''}>${t}</button>`;
  function draw(list = false) {
    if (!box) return; const isNew = fresh || !job, n = files.filter((x) => x.on).length;
    $('#bt-new', box).hidden = !isNew; $('#bt-ai', box).textContent = isNew ? opts.pick().label : `${job.modelLabel} · 파일 ${job.files.length}개`;
    $('#bt-givenrow', box).hidden = !opts.roster() || !opts.privacy() || opts.pick().agent === 'local';
    if (isNew) {
      $('#bt-count', box).textContent = files.length ? `${files.length}개 가운데 ${n}개 고름` : '한 번에 50개까지. 하위 폴더는 보지 않아요';
      if (list) $('#bt-files', box).innerHTML = files.map((x, i) => `<label><input type="checkbox" data-f="${i}"${x.on ? ' checked' : ''}><span>${esc(x.name)}</span></label>`).join('');
    }
    const note = $('#bt-note', box), t = isNew ? busy : job.on ? `${job.files.length}개 가운데 ${Math.max(1, job.files.findIndex((f) => f.st === 'run') + 1)}번째를 하고 있어요. 이 창을 닫아도 계속해요.` : job.note; note.textContent = t || ''; note.hidden = !t; note.classList.toggle('warn', !isNew && !job.on && job.warn);
    const tb = $('#bt-table', box); tb.hidden = isNew;
    if (!isNew) tb.innerHTML = `<thead><tr><th>파일</th>${job.cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${job.files.map((f, i) => `<tr><td>${esc(f.name)}${f.cut ? '<small>길어서 앞부분만 봤어요</small>' : ''}</td>${f.st === 'done' ? f.row.map((c) => `<td>${esc(opts.show(c))}</td>`).join('') : `<td colspan="${job.cols.length}" class="${f.st === 'bad' ? 'bad' : 'dim'}">${f.st === 'bad' ? `${esc(f.err)}${job.on ? '' : ` <button type="button" class="text-btn outline" data-b="again" data-i="${i}">다시 하기</button>`}` : f.st === 'run' ? '읽는 중…' : '기다리는 중'}</td>`}</tr>`).join('')}</tbody>`;
    const left = isNew ? 0 : job.files.filter((f) => f.st === 'wait').length, done = isNew ? 0 : job.files.filter((f) => f.st === 'done').length;
    $('.bt-foot', box).innerHTML = isNew ? `${job ? btn('back', '지난 결과 보기') : ''}<span class="cv-sp"></span>${btn('all', `고른 ${n || ''}${n ? '개 ' : '파일 '}모두 하기`, 'outline', !n || !!busy)}${btn('one', '먼저 하나만 해 보기', 'accent', !n || !!busy)}`
      : job.on ? `<span class="cv-sp"></span>${btn('stop', '멈추기', 'accent')}` : `${btn('new', '새로 맡기기')}${btn('clear', '결과 지우기')}<span class="cv-sp"></span>${done ? btn('xlsx', '엑셀로 저장') : ''}${left ? btn('rest', `남은 ${left}개 하기`, 'accent') : ''}`;
  }
  async function load() { try { const j = (await call('')).job; const first = !job; job = j; if (first && j && !files.length) fresh = false; if (isOpen()) draw(); } catch {} }
  async function begin(one) {
    const ask = $('#bt-ask', box).value.trim(), c = cols(), go = files.filter((x) => x.on); if (!ask) throw new Error('파일마다 할 일을 적어 주세요.'); if (!c.length || c.length > 6) throw new Error('표에 넣을 칸을 1개에서 6개까지 적어 주세요.');
    const p = opts.pick(); if (!(await opts.gate(p.agent))) return;
    if (!one && go.length > 1 && !(await Dialog.confirm(`파일 ${go.length}개를 차례로 할까요?\n파일마다 대화를 하나씩 열어 ${go.length}번 물어보는 만큼 사용량이 들어요.`, { okLabel: '모두 하기' }))) return;
    if (job && job.files.some((f) => f.st === 'done') && !(await Dialog.confirm('새로 맡기면 지난 결과 표는 지워져요.\n필요하면 먼저 엑셀로 저장해 주세요.', { okLabel: '새로 맡기기' }))) return;
    const want = await PrivacyAsk(ask, p.agent); if (want == null) return;
    try { localStorage.setItem(KEY, JSON.stringify({ ask, cols: $('#bt-cols', box).value })); } catch {}
    try {
      const up = []; for (const [i, x] of go.entries()) { busy = `파일을 준비하는 중… ${i + 1}/${go.length}`; draw(); const ext = (x.name.match(/\.[A-Za-z0-9]{1,5}$/) || [''])[0]; const r = await fetch('/api/upload', { method: 'POST', headers: { 'x-file-name': encodeURIComponent(`여러파일-${i + 1}${ext}`) }, body: x.f }); const j = await r.json(); if (!r.ok) throw new Error(j.error); up.push({ name: x.name, path: j.path }); }
      job = (await call('/start', { ask: want, cols: c, files: up, one, given, over: true, ...p })).job; fresh = false; files = [];
    } finally { busy = ''; draw(true); }
  }
  const PrivacyAsk = async (t, agent) => (agent === 'local' || !opts.privacy() ? t : PrivacyCheck.check(t));
  async function act(a, i) {
    if (a === 'close') return void close(); if (a === 'one' || a === 'all') return begin(a === 'one');
    if (a === 'new') { fresh = true; return draw(true); } if (a === 'back') { fresh = false; return draw(); }
    if (a === 'stop') { job = (await call('/stop', {})).job; return draw(); }
    if (a === 'rest' || a === 'again') { if (!(await opts.gate(job.agent))) return; job = (await call('/go', a === 'again' ? { only: [Number(i)], over: true } : { over: true })).job; return draw(); }
    if (a === 'clear') { if (!(await Dialog.confirm('결과 표를 지울까요? 원본 파일은 그대로예요.', { okLabel: '지우기', danger: true }))) return; job = (await call('/clear', {})).job; fresh = true; return draw(true); }
    if (a === 'xlsx') { const j = await call('/xlsx', {}); const yes = await Dialog.confirm(`다운로드 폴더에 저장했어요.\n${j.name}`, { okLabel: '열기', cancelLabel: '닫기' }); if (yes) await fetch('/api/open', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: j.path }) }); }
  }
  async function open() { if (!box) build(); box.hidden = false; draw(true); await load(); draw(true); $('[data-b="close"]', box).focus(); }
  function close() { if (!isOpen()) return false; box.hidden = true; $('#composer-text')?.focus(); return true; }
  let was = false;
  async function onChange() { await load(); const on = !!job?.on; if (was && !on && !isOpen()) Notify.external({ title: job?.warn ? '여러 파일 맡기기가 멈췄거나 못 한 것이 있어요' : '맡긴 파일을 마쳤어요', sub: job?.note || '', status: job?.warn ? 'attention' : 'idle', force: true }); was = on; }
  return { init: (o) => { opts = o; }, open, close, isOpen, onChange, reset: () => { job = null; files = []; fresh = false; close(); } };
})();
