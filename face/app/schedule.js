// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 예약 실행 화면(설정 → 세션 기본값) · 놓친 예약 물음(P18 2026-11-24 고도화 9번). 규칙·권한은 데몬 schedule.mjs. */
window.Schedule = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const D = ['일', '월', '화', '수', '목', '금', '토'], AG = { claude: 'Claude', codex: 'Codex', gemini: 'Gemini', local: '로컬' };
  let opts = {}, host = null, list = [], edit = null, asking = false, folders = [];
  const call = async (op, body) => { const r = await fetch(`/api/schedule${op}`, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(opts.headers?.() || {}) }, body: body ? JSON.stringify(body) : undefined }); const j = await r.json(); if (!r.ok) throw new Error(j.error || '하지 못했어요.'); return j; };
  const base = (p) => String(p || '').split(/[\\/]/).filter(Boolean).pop() || '';
  const when = (s) => s.kind === 'file' ? `${base(s.cwd)}에 새 파일이 들어오면` : s.kind === 'month' ? `매달 ${s.day ? `${s.day}일` : '말일'} ${s.time}` : `${!s.days.length ? '매일' : String(s.days) === '1,2,3,4,5' ? '평일' : `매주 ${s.days.map((d) => D[d]).join('·')}`} ${s.time}`;
  const date = (t) => { const d = new Date(t); return `${d.getMonth() + 1}월 ${d.getDate()}일(${D[d.getDay()]}) ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  async function load(ask) { try { list = (await call('')).list || []; } catch { list = []; } draw(); if (ask) missed(); }
  function draw() {
    if (!host || (edit && host.contains(document.activeElement))) return;
    const rows = list.map((s) => `<div class="st-opt sch"><span class="st-opt-text">${esc(s.name)}<small>${esc(when(s))} ${s.kind === 'file' ? '' : `· ${esc(base(s.cwd))} `}· ${AG[s.agent] || esc(s.agent)}${s.enabled && s.next ? ` · 다음 ${date(s.next)}` : ''}</small>${s.lastError ? `<small class="sch-err">${esc(s.lastError)}</small>` : ''}</span><span class="st-line">${s.kind === 'file' ? '' : `<button type="button" class="text-btn outline" data-sc="run" data-id="${s.id}">지금 해 보기</button>`}<button type="button" class="text-btn outline" data-sc="edit" data-id="${s.id}">고치기</button><input class="sw" type="checkbox" data-sc="on" data-id="${s.id}" aria-label="${esc(s.name)} 켜기"${s.enabled ? ' checked' : ''}></span></div>`).join('');
    host.innerHTML = `${rows || '<p class="st-hint">아직 예약이 없어요.</p>'}${edit ? form() : '<div class="sch-add"><button type="button" class="text-btn outline" data-sc="new">＋ 예약 더하기</button> <button type="button" class="text-btn" data-sc="runs">예약이 한 일 보기</button></div>'}<p class="st-hint">IRIS가 켜져 있을 때만 실행하고 구독 사용량을 씁니다. 보는 사람이 없으므로 작업 폴더의 파일을 만들고 고치는 데까지만 저절로 하고, 그 밖의 명령이 필요하면 멈추고 확인을 기다립니다.</p>`;
  }
  function form() {
    const e = edit, file = e.kind === 'file'; if (file && e.agent === 'local') { e.agent = 'claude'; e.model = ''; } const models = opts.agents?.()[e.agent]?.models || [];
    return `<div class="sch-form"><div class="sch-days sch-kind" role="group" aria-label="언제 할까요">${[['week', '요일·매일'], ['month', '매달'], ['file', '새 파일이 들어오면']].map(([k, t]) => `<button type="button" class="cv-chip${e.kind === k ? ' on' : ''}" data-kind="${k}" aria-pressed="${e.kind === k}">${t}</button>`).join('')}</div><label class="tl-l">이름<input class="tl-in" data-f="name" maxlength="40" value="${esc(e.name)}"></label><label class="tl-l">보낼 요청<textarea class="tl-in" data-f="prompt" rows="4" maxlength="8000">${esc(e.prompt)}</textarea></label>
      <label class="tl-l">${file ? '지켜볼 폴더' : '작업 폴더'}<input class="tl-in" data-f="cwd" list="sch-dirs" spellcheck="false" value="${esc(e.cwd)}"><datalist id="sch-dirs">${folders.map((f) => `<option value="${esc(f)}">`).join('')}</datalist></label>
      <div class="sch-row">${file ? `<label class="tl-l">파일 종류<select class="tl-in" data-f="exts"><option value="doc">한글·워드·PDF</option><option value="all"${e.exts === 'all' ? ' selected' : ''}>모든 문서</option></select></label>` : `${e.kind === 'month' ? `<label class="tl-l">며칠<select class="tl-in" data-f="day">${[...Array(31).keys()].map((i) => `<option value="${i + 1}"${Number(e.day) === i + 1 ? ' selected' : ''}>${i + 1}일</option>`).join('')}<option value="0"${Number(e.day) === 0 ? ' selected' : ''}>말일</option></select></label>` : ''}<label class="tl-l">시각<input class="tl-in" type="time" data-f="time" value="${esc(e.time)}"></label>`}<label class="tl-l">AI<select class="tl-in" data-f="agent">${Object.keys(opts.agents?.() || AG).filter((a) => !file || a !== 'local').map((a) => `<option value="${a}"${a === e.agent ? ' selected' : ''}>${AG[a] || a}</option>`).join('')}</select></label><label class="tl-l">모델<select class="tl-in" data-f="model">${models.map((m) => `<option value="${esc(m.id)}"${m.id === e.model ? ' selected' : ''}>${esc(m.label)}</option>`).join('')}</select></label></div>
      ${file ? '<p class="st-hint">이 폴더에 바로 들어온 새 파일만 봐요. 이미 있던 파일과 아래 폴더는 보지 않고, 하루 5번까지만 해요. 결과는 「IRIS 결과」 폴더에 넣어요.</p><label class="pv-given"><input type="checkbox" data-hide' + (e.hide ? ' checked' : '') + (Roster.count() || e.hide ? '' : ' disabled') + '> 파일 속 학생 이름 가리기</label><p class="st-hint">' + (e.hide ? '글자만 뽑아 명단의 이름을 이름표로 바꾼 뒤 보내요. 표 모양과 그림은 AI가 보지 못하고, 스캔한 파일은 건너뛰어요. 명단에 없는 이름은 가려지지 않아요.' : Roster.count() ? '꺼져 있으면 AI가 파일을 직접 열어 이름이 그대로 보여요.' : '이름을 가리려면 설정의 「개인정보·기록」에서 학생 명단을 먼저 넣어 주세요. 지금은 파일 속 이름이 그대로 AI에게 보여요.') + '</p>' : e.kind === 'month' ? `<p class="st-hint">${Number(e.day) > 28 ? '그 날짜가 없는 달에는 그달의 마지막 날에 해요.' : ''}</p>` : `<div class="sch-days" role="group" aria-label="요일(고르지 않으면 매일)">${D.map((n, i) => `<button type="button" class="cv-chip${e.days.includes(i) ? ' on' : ''}" data-day="${i}" aria-pressed="${e.days.includes(i)}">${n}</button>`).join('')}<small>고르지 않으면 매일</small></div>`}
      <div class="tl-foot">${e.id ? '<button type="button" class="text-btn danger" data-sc="del">지우기</button>' : ''}<span class="cv-sp"></span><button type="button" class="text-btn" data-sc="cancel">취소</button><button type="button" class="text-btn accent" data-sc="save">저장</button></div></div>`;
  }
  function read() { for (const i of host.querySelectorAll('[data-f]')) edit[i.dataset.f] = i.value; }
  const redraw = () => { document.activeElement?.blur?.(); draw(); };
  async function act(b) {
    const a = b.dataset.sc, s = list.find((x) => x.id === b.dataset.id);
    try {
      if (a === 'new' || a === 'edit') { try { folders = ((await (await fetch('/api/folders')).json()).recent || []).map((r) => r.path || r.cwd || r).filter((x) => typeof x === 'string').slice(0, 12); } catch {} edit = s ? {  ...s, time: s.time || '08:00', day: s.day ?? 1, exts: s.exts || 'doc', days: [...s.days] } : { name: '', prompt: opts.draft?.() || '', cwd: opts.cwd?.() || folders[0] || '', time: '08:00', kind: 'week', day: 1, exts: 'doc', hide: Roster.count() > 0, days: [], agent: 'claude', model: '', effort: '', enabled: true }; redraw(); return $('[data-f=name]', host)?.focus(); }
      if (a === 'runs') return SchedRuns.open();
      if (a === 'cancel') { edit = null; return redraw(); }
      if (a === 'save') { read(); const safe = await PrivacyCheck.check(edit.prompt); if (safe == null) return; edit.prompt = safe; await call('/save', edit); edit = null; document.activeElement?.blur?.(); return load(); }
      if (a === 'del') { if (!(await Dialog.confirm(`예약 「${edit.name}」을 지울까요?`, { okLabel: '지우기', danger: true }))) return; await call('/remove', { id: edit.id }); edit = null; document.activeElement?.blur?.(); return load(); }
      if (a === 'on') { await call('/save', { ...s, enabled: b.checked }); return load(); }
      if (a === 'run') { if (!(await Dialog.confirm(`「${s.name}」을 지금 새 대화로 실행할까요?`, { okLabel: '실행' }))) return; await call('/answer', { id: s.id, go: true }); return load(); }
    } catch (e) { Dialog.alert(e.message); load(); }
  }
  /** 놓친 예약: 하나씩 묻는다(저절로 돌리지 않음) */
  async function missed() {
    if (asking) return; asking = true;
    try { for (const s of list.filter((x) => x.missedAt && x.enabled)) { const f = s.kind === 'file' ? s.waiting : null; if (f && !f.length) continue; const go = await Dialog.confirm(f ? `IRIS가 꺼진 사이 「${base(s.cwd)}」에 파일 ${f.length}개가 들어왔어요.\n\n${f.slice(0, 5).join('\n')}${f.length > 5 ? `\n외 ${f.length - 5}개` : ''}\n\n「${s.name}」 예약을 지금 할까요?` : `IRIS가 꺼져 있어 놓친 예약이 있어요.\n\n${s.name}\n${date(s.missedAt)}\n\n지금 실행할까요?`, { title: f ? '새로 들어온 파일' : '놓친 예약', okLabel: '지금 실행', cancelLabel: '건너뛰기' }); await call('/answer', { id: s.id, go }).catch(() => {}); } }
    finally { asking = false; load(); }
  }
  function init(o) {
    opts = o; host = $('#st-sched');
    host?.addEventListener('click', (e) => { const d = e.target.closest('[data-day]'); if (d) { read(); const k = Number(d.dataset.day); edit.days = edit.days.includes(k) ? edit.days.filter((x) => x !== k) : [...edit.days, k].sort(); return redraw(); } const kd = e.target.closest('[data-kind]'); if (kd) { read(); edit.kind = kd.dataset.kind; redraw(); return $(`[data-kind=${edit.kind}]`, host)?.focus(); } const b = e.target.closest('button[data-sc]'); if (b) act(b); });
    host?.addEventListener('change', (e) => { if (e.target.matches('[data-hide]')) { read(); edit.hide = e.target.checked; redraw(); return $('[data-hide]', host)?.focus(); } if (e.target.dataset.sc === 'on') return act(e.target); if (e.target.dataset.f === 'agent') { read(); edit.model = ''; redraw(); } if (e.target.dataset.f === 'day') { read(); redraw(); $('[data-f=day]', host)?.focus(); } });
    setTimeout(() => load(true), 6000);
  }
  return { init, onChange: () => load(true), refresh: () => load() };
})();
