// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* IRIS 클라이언트: 레일(작업목록) · 무대(별의 구 / 대화 / 터미널) · 도크(폴더 → 에이전트·모델·사고깊이 → 요청).
   터미널 방식 그대로: 사용자가 조합을 고르고 세션을 열면 그 세션에서 쭉 쓴다. 자동 판정 없음. */
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const STATUS_KO = { busy: '작업 중', idle: '대기', attention: '확인 필요', exited: '종료됨', dead: '재개 가능', orphan: '외부 소유', delegated: '보조 작업 중', waiting: '보조 응답 대기' };
  /** 겉보기 상태(v2.40, 2026-09-11): 데몬 상태가 '대기'인데 살아 있는 보조(서브에이전트)가 있으면 초록으로 그리지 않는다.
   *  running이 하나라도 있으면 'delegated'(보라 고리), running은 없고 quiet(60초 조용, 완료 미확정)만 남았으면 'waiting'(노란 고리, v2.40.1 — 조용하다고 끝난 게 아니다).
   *  데몬 상태(rec.status)는 터미널 화면 판정·Esc 중단에 묶여 있어 손대지 않고, 점·글자만 이 값으로 그린다. */
  // 배경 작업(v2.80, 2026-10-07): 데몬이 {type:'bg'} 로 주는 아직 안 끝난 배경 명령·감시(코덱스 위임 포함). 메인·보조가 쉬어도 이게 남으면
  // 초록(완료)이 아니라 'delegated'(파란 도는 고리 · "배경 작업 중 ⁺N")로 그린다 — 사용자 신고 "아직 안 끝났는데 초록불".
  const bgMap = new Map();
  const bgN = (id) => (bgMap.get(id) || []).length;
  const liveN = (id) => SubPanel.alive(id) + bgN(id); // 살아 있는 일 = 보조(running+quiet) + 배경 작업
  // 무엇이 몇 분째 도는지(v2.81, 2026-10-07 사용자 신고 "끝났는데 핀이 돌아 헷갈린다"): 툴팁·대화 아래 띠가 쓰는 한 줄씩.
  const bgLines = (id) => (bgMap.get(id) || []).map(b => {
    const min = Math.max(0, Math.floor((Date.now() - (Date.parse(b.t) || Date.now())) / 60000));
    return `${b.kind === 'monitor' ? '감시' : '배경 명령'} · ${b.desc || b.id} · ${min}분째`;
  });
  const viewStatus = (s) => (Safe.waiting(s) ? 'attention' : s.status !== 'idle' ? s.status : (SubPanel.running(s.id) || bgN(s.id)) ? 'delegated' : SubPanel.alive(s.id) ? 'waiting' : 'idle');
  const statusText = (s) => {
    const v = viewStatus(s);
    if (v === 'delegated') return `${SubPanel.running(s.id) ? STATUS_KO.delegated : '배경 작업 중'} ⁺${liveN(s.id)}`;
    return v === 'waiting' ? `${STATUS_KO[v]} ⁺${SubPanel.alive(s.id)}` : (STATUS_KO[v] || v);
  };
  const AGENT_KO = { claude: 'Claude', codex: 'Codex', gemini: 'Gemini', local: '로컬 AI' };
  let sessions = [], current = null, ws = null, term = null, fit = null, mode = 'chat', AGENTS = null, ACCT = null;
  let folder = null;                 // 새 요청 모드에서 고른 폴더
  let setupMode = 'new';             // 'new' = 새 세션 조합 / 'switch' = 열린 세션의 조합 바꾸기
  let renaming = null;               // 이름 바꾸는 중 { id, cancel } — 그동안 render()가 목록·머리 제목을 다시 그리지 않는다(v2.85)
  const sel = loadSel();             // { agent, model:{claude,codex}, effort:{claude,codex}, readOnly }
  const api = async (method, path, body) => { const r = await fetch(path, { method, headers: { 'Content-Type': 'application/json', ...Profile.headers() }, body: body ? JSON.stringify(body) : undefined }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.statusText); return j; };
  const shortPath = (p) => p.split(/[\\/]/).filter(Boolean).slice(-1)[0] || p;
  const cur = () => sessions.find(s => s.id === current) || null;
  const PERM_KO = { bypassPermissions: '전부 허용', acceptEdits: '편집 자동 허용', auto: '자동', dontAsk: '묻지 않음', manual: '매번 묻기', plan: '계획만', never: '승인 없음', 'on-request': '필요 시 승인', 'read-only': '읽기 전용', 'workspace-write': '작업 폴더 쓰기', 'danger-full-access': '전체 접근' };
  const permText = (r) => [r.permission, r.approval, r.sandbox].filter(Boolean).map(k => PERM_KO[k] || k).join(' · ');
  const effTxt = (e) => (e ? ` · ${e}` : ''); // Gemini 는 사고깊이가 모델 이름에 들어 있어 빈 값(P18)
  const label = (r) => r ? `${AGENT_KO[r.agent] || r.agent} ${r.modelLabel || r.model}${effTxt(r.effort)}${permText(r) ? ' · ' + permText(r) : ''}` : '';

  IrisStars.mount($('#iris'));
  Transcript.mount($('#chat'));

  // ---------- 조합 선택 상태(마지막 선택 기억) ----------
  // 세팅 진행 막대(v2.65, 가이드 v14 0-6): 데몬이 _agent\setup\setup-progress.json 을 읽어 보낸다. 없으면 숨김, 전부 끝나면 잠시 보이고 숨김.
  let setupHideTimer = null;
  function renderSetupBar(p) { // 아래 renderSetup(에이전트·모델 줄)과 이름이 같아 이 막대가 그려지지 않던 것(2026-11-25)
    const bar = document.getElementById('setup-bar'); if (!bar) return;
    clearTimeout(setupHideTimer);
    if (!p || !p.total) { bar.hidden = true; return; }
    const st = { pending: '·', running: '▶', done: '✓', skipped: '–', blocked: '!' };
    document.getElementById('sb-title').textContent = p.title || 'IRIS 세팅';
    document.getElementById('sb-count').textContent = `${p.done}/${p.total} · ${p.pct}%`;
    document.getElementById('sb-fill').style.width = `${p.pct}%`;
    document.getElementById('sb-fill').className = 'sb-fill' + (p.blocked ? ' blocked' : p.complete ? ' complete' : '');
    document.getElementById('sb-steps').innerHTML = p.stages.map((s) => `<span class="sb-step ${s.status}" title="${esc(s.note || '')}">${st[s.status] || '·'} ${esc(s.label)}</span>`).join('');
    const now = document.getElementById('sb-now');
    now.textContent = p.blocked ? `멈춤: ${p.blocked.label}${p.blocked.note ? ` — ${p.blocked.note}` : ''}` : p.complete ? '세팅이 모두 끝났습니다.' : p.current ? `지금: ${p.current.label}` : '다음 단계를 기다리는 중';
    bar.hidden = false;
    if (p.complete) setupHideTimer = setTimeout(() => { bar.hidden = true; }, 5 * 60 * 1000);
  }
  function loadSel() { try { const s = JSON.parse(localStorage.getItem('iris.sel') || 'null'); if (s && s.model && s.effort) return { permission: '', approval: '', sandbox: '', ...s }; } catch {} return { agent: 'claude', model: { claude: 'opus', codex: 'gpt-6.1-sol', gemini: 'gemini-4-argon-medium' }, effort: { claude: 'high', codex: 'medium', gemini: '' }, permission: '', approval: '', sandbox: '' }; }
  function saveSel() { try { localStorage.setItem('iris.sel', JSON.stringify(sel)); } catch {} }
  // 새 세션 기본 에이전트 = 설치기가 고른 주도 에이전트(사용자가 한 번이라도 고르기 전까지만). 코덱스만 로그인한 PC 가 클로드로 서지 않게(2026-09-19).
  // v2.90: 에이전트 목록(/api/agents)보다 hello 가 먼저 오면 AGENTS 가 아직 null — 예전엔 여기서 오류가 나 hello 처리 전체가 멈췄다
  // (코덱스가 주도인 설치에서 목록·튜토리얼이 안 그려짐). 목록이 오면 그때 적용한다.
  let pendingLead = null;
  function applyLeadAgent(h) {
    const lead = h && h.leadAgent;
    if (!AGENTS) { if (lead) pendingLead = h; return; }
    let saved = null; try { saved = localStorage.getItem('iris.sel'); } catch {}
    if (!lead || saved || !AGENTS[lead] || sel.agent === lead) return;
    sel.agent = lead; renderSetup();
  }
  const flushLead = () => { if (pendingLead && AGENTS) { const h = pendingLead; pendingLead = null; applyLeadAgent(h); } };
  // 권한 기본값은 설정(⚙ → 권한 기본값)에서 온다
  function currentSel() { const st = Settings.get(); return { agent: sel.agent, model: sel.model[sel.agent], effort: sel.effort[sel.agent], permission: sel.agent === 'claude' ? (st.permission || '') : '', approval: sel.agent === 'codex' ? (st.approval || '') : '', sandbox: sel.agent === 'codex' ? (st.sandbox || '') : '', mode: sel.agent === 'gemini' ? (st.geminiMode ?? 'bypass') : '' }; } // Gemini 기본 = 다른 AI 와 같은 「전부 허용」(P18)
  const fill = (el, list, val) => { el.innerHTML = list.map(o => `<option value="${esc(o.id)}">${esc(o.label)}</option>`).join(''); el.value = val ?? ''; };
  const AGENT_NAME = { claude: 'Claude', codex: 'Codex', gemini: 'Gemini', local: '로컬 AI' };
  // v2.96.2(2026-10-27 사용자 결정, 옛 v2.76 한 줄 안내 대체): 입력창 위 긴 안내 글은 없앴다. 프로그램이 없거나 계정이 0개인
  // 에이전트 버튼은 **비활성**(누를 수 없음) + 마우스를 올리면 짧은 말풍선. 고른 쪽이 꺼지면 켜진 쪽으로 옮긴다. 둘 다 꺼지면 막지 않는다(할 수 있는 게 없어짐).
  const OFF_TIP = { local: '로컬 AI 프로그램(Ollama)이 꺼져 있거나 받은 모델이 없음 — 누르면 이 컴퓨터에 맞는 무료 AI를 추천하고 설치합니다', missing: '프로그램 없음 — IRIS 설치 파일을 다시 실행하면 받습니다', account: '계정 연결 안 됨 — 대시보드에서 계정을 추가하면 켜집니다', gemini: 'Gemini 프로그램(agy) 없음 — IRIS 설치 파일을 다시 열어 구독 고르기에서 「Google AI Pro(Gemini)」를 고르면 받고 구글 로그인까지 합니다' };
  function agentOff() {
    const off = {};
    for (const k of ACCT?.missing || []) if (AGENTS[k]) off[k] = 'missing';
    const acc = ACCT?.accounts;
    if (acc) for (const k of Object.keys(AGENTS)) if (!off[k] && acc[k] === 0) off[k] = 'account';
    return Object.keys(off).length >= Object.keys(AGENTS).length ? {} : off;
  }
  function renderSetup() {
    if (!AGENTS) return;
    const off = agentOff();
    for (const b of document.querySelectorAll('.seg-agent .seg-btn')) {
      const k = b.dataset.agent; b.hidden = !AGENTS[k];
      // disabled 속성 대신 aria-disabled + 누름 무시: disabled 버튼은 마우스 사건을 안 받아 말풍선이 안 뜰 수 있다
      b.setAttribute('aria-disabled', off[k] ? 'true' : 'false'); b.classList.toggle('no-account', !!off[k]); b.title = off[k] ? `${AGENT_NAME[k] || k} · ${OFF_TIP[(k === 'gemini' || k === 'local') && off[k] === 'missing' ? k : off[k]]}` : '';
    }
    if (!AGENTS[sel.agent] || (off[sel.agent] && setupMode !== 'switch')) { const on = Object.keys(AGENTS).find(k => !off[k]); if (on && on !== sel.agent) { sel.agent = on; saveSel(); } }
    const a = AGENTS[sel.agent];
    const model = a.models.find(m => m.id === sel.model[sel.agent]) || a.models.find(m => m.id === a.default.model);
    const efforts = model.efforts || a.efforts;
    const effort = a.efforts.slice(0, a.efforts.indexOf(sel.effort[sel.agent]) + 1).reverse().find(e => efforts.includes(e)) || a.default.effort;
    if (sel.model[sel.agent] !== model.id || sel.effort[sel.agent] !== effort) {
      sel.model[sel.agent] = model.id; sel.effort[sel.agent] = effort; saveSel();
    }
    for (const b of document.querySelectorAll('.seg-agent .seg-btn')) b.classList.toggle('active', b.dataset.agent === sel.agent);
    const sm = $('#sel-model'); sm.innerHTML = a.models.map(m => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join(''); sm.value = sel.model[sel.agent];
    const se = $('#sel-effort'); se.innerHTML = efforts.map(e => `<option value="${esc(e)}">${esc(e)}</option>`).join(''); se.value = sel.effort[sel.agent]; se.hidden = !efforts.length; // Gemini: 깊이 칸 없음
    const s = cur();
    // 세션 모드에서는 조합 줄을 감춘다. 입력창의 조합 아이콘을 누르면 '이어가기' 모드로 나타난다.
    $('#setup').hidden = !!s && setupMode !== 'switch';
    $('#setup').classList.toggle('switching', setupMode === 'switch');
    $('#btn-folder').hidden = setupMode === 'switch'; $('#btn-compare').hidden = !!s;
    $('#setup-apply').hidden = setupMode !== 'switch'; $('#setup-cancel').hidden = setupMode !== 'switch';
    $('#btn-tune').hidden = !s; $('#btn-tune').classList.toggle('active', setupMode === 'switch');
    document.dispatchEvent(new CustomEvent('iris:agent'));
  }
  document.querySelectorAll('.seg-agent .seg-btn').forEach(b => b.onclick = () => { if (b.getAttribute('aria-disabled') === 'true') { if (b.dataset.agent === 'local') openLocal(); return; } sel.agent = b.dataset.agent; saveSel(); renderSetup(); });
  $('#sel-model').onchange = (e) => { sel.model[sel.agent] = e.target.value; saveSel(); renderSetup(); };
  $('#sel-effort').onchange = (e) => { sel.effort[sel.agent] = e.target.value; saveSel(); };
  $('#btn-tune').onclick = () => {
    const s = cur(); if (!s) return;
    if (setupMode === 'switch') { setupMode = 'new'; renderSetup(); return; }
    setupMode = 'switch'; sel.agent = s.agent; sel.model[s.agent] = s.model; sel.effort[s.agent] = s.effort; renderSetup(); $('#sel-model').focus();
  };
  $('#setup-cancel').onclick = () => { setupMode = 'new'; renderSetup(); };
  $('#setup-apply').onclick = async () => {
    const s = cur(); if (!s) return; const c = currentSel();
    const to = `${AGENT_KO[c.agent]} ${$('#sel-model').selectedOptions[0]?.textContent}${effTxt(c.effort)}`;
    const cross = c.agent !== s.agent;
    // 로컬 AI 대화를 다른 AI 로 이어 가면 앞 대화가 밖으로 나간다 — 모르고 하지 않게
    if (cross && !(await shareGate([c.agent]))) return; // 넘기면 그 AI 로 첫 요청이 나간다
    if (cross && s.agent === 'local' && !(await Dialog.confirm(`이 대화는 지금까지 이 컴퓨터 안에만 있었어요.\n${AGENT_NAME[c.agent] || c.agent}(으)로 이어 가면 앞 대화 내용이 AI 회사 서버로 보내져요. 계속할까요?`, { okLabel: '보내고 이어 가기', danger: true }))) return;
    if (!cross && !s.sessionId) { await Dialog.alert('첫 메시지를 보낸 뒤에 바꿀 수 있습니다.'); return; }
    const msg = cross
      ? `${AGENT_KO[s.agent]} → ${to}\n\n다른 에이전트라 같은 세션을 그대로 잇지는 못하고, 지금까지의 대화를 글로 묶어 새 ${AGENT_KO[c.agent]} 세션의 첫 요청으로 넘깁니다(최근 8천 자). 계속할까요?`
      : `${to}으로 같은 대화를 다시 엽니다(현재 프로세스 종료). 계속할까요?`;
    if (!(await Dialog.confirm(msg, { okLabel: '계속' }))) return;
    try {
      await api('POST', `/api/sessions/${s.id}/switch`, { agent: c.agent, model: c.model, expectModel: expectOf(c), effort: c.effort, permission: c.permission, approval: c.approval, sandbox: c.sandbox, mode: c.mode });
      setupMode = 'new'; renderSetup(); if (cross) { Transcript.clear(); setTimeout(() => loadTranscript(s.id), 1500); }
    } catch (e) { Dialog.alert(e.message); }
  };

  // ---------- 연결 ----------
  function connect() {
    ws = new WebSocket(`ws://${location.host}/ws`);
    ws.onopen = () => { $('#link-dot').className = 'link-dot ok'; send({ type: 'profile', token: Profile.token() }); if (current && current !== 'preview') attach(current); };
    ws.onclose = () => { $('#link-dot').className = 'link-dot bad'; setTimeout(connect, 1500); };
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.type === 'hello') { sessions = visibleOnly(m.sessions); if (m.subs) for (const [id, l] of Object.entries(m.subs)) SubPanel.setList(id, l); bgMap.clear(); if (m.bg) for (const [id, l] of Object.entries(m.bg)) bgMap.set(id, l); if (Array.isArray(m.modules)) setModules(m.modules); if (m.update) Settings.setUpdate(m.update); if (m.updateResult) Settings.showUpdateResult(m.updateResult); renderSetup(m.setup); Handoff.apply(m.handoff); applyLeadAgent(m.handoff); Tutorial.maybeOpen(m.handoff); if (m.mem) MemGauge.onSample(m.mem); if (m.auth) Settings.setAuth(m.auth); render(); setTimeout(() => WhatsNew.maybe({ updated: !!m.updateResult?.items?.some((i) => i.ok), used: sessions.length > 0, busy: Tutorial.isOpen() }), 1800); }
      else if (m.type === 'shutdown') showQuitting();                                                       // 전부 종료 시작(v2.97) — 어느 창·탭이 시작했든 「종료하는 중」
      else if (m.type === 'mem') MemGauge.onSample(m.s);                                                    // 메모리 계기판(v2.78): 2초마다 실제 RAM·커밋
      else if (m.type === 'setup') renderSetupBar(m.progress);                                                // 세팅 진행 막대(v2.65)
      else if (m.type === 'handoff') { Handoff.apply(m); Tutorial.maybeOpen(m); }                                                     // 인수 안내 카드(설치 패키지 v2, Task 21)
      else if (m.type === 'auth') Settings.onAuth(m);                                                      // 인증(v2.84): 열쇠 만료 상태·갱신 진행
      else if (m.type === 'update') Settings.onUpdate(m);                                                  // 업데이트(v2.58): 확인 결과·내려받기 진행
      else if (m.type === 'finalize') {                                                                   // 세팅 마무리 자동 실행(v2.60): 시작·결과 토스트
        if (m.phase === 'start') Notify.push({ title: '세팅 마무리를 시작합니다', sub: '세션을 잠시 닫고 마무리 절차를 돌린 뒤 같은 자리에서 이어 엽니다. 복구 문구 창이 뜨면 안내대로 적어 두세요.', status: 'busy', force: true });
        else if (m.phase === 'ready') Notify.push({ title: '세팅 마무리 완료', sub: '세션을 이어 열었습니다. 비서가 나머지 검사와 보고를 계속합니다.', status: 'idle', force: true });
        else if (m.phase === 'pending') Notify.push({ title: '세팅 마무리가 아직 남았습니다', sub: (m.result?.explanation || '') + ' — 10분 뒤 다시 시도합니다.', status: 'attention', force: true });
        else if (m.phase === 'error' || m.phase === 'resume-failed') Notify.push({ title: '세팅 마무리 오류', sub: m.error || '', status: 'attention', force: true });
      }
      else if (m.type === 'modules') setModules(m.list);                                                   // 모듈 콘센트: 상태·panel·배지
      else if (m.type === 'tools') window.ToolsView?.onTools(m);                                          // 도구 설치·제거 진행(판 B, 2026-11-10)
      else if (m.type === 'module-notify') Notify.external({ id: `mod:${m.module}:${m.target || ''}`, title: m.title, sub: m.sub });
      else if (m.type === 'subagents') SubPanel.setList(m.id, m.list);        // 보조 작업 목록(칩·⁺N·서랍 탭, 2026-09-11)
      else if (m.type === 'subtranscript') SubPanel.onTranscript(m);          // 서랍이 보고 있는 보조의 기록
      else if (m.type === 'bg') { bgMap.set(m.id, Array.isArray(m.list) ? m.list : []); render(); Notify.onSubs(m.id, liveN(m.id), SubPanel.list(m.id).length, sessions.find(x => x.id === m.id)); } // 배경 작업(v2.80)
      else if (m.type === 'sessions') { sessions = visibleOnly(m.list); render(); Safe.ring(sessions); Watch.ring(sessions); }
      else if (m.type === 'starts') Flow.onStarts(); else if (m.type === 'clash') Flow.clash(m); // 16차
      else if (m.type === 'programs') Watch.onPrograms(); // 17차
      else if (m.type === 'turns') Safe.onTurns(m.id); // 바꾼 파일(15차)
      else if (m.type === 'status') { const s = sessions.find(x => x.id === m.id); if (s) { s.status = m.status; if (m.status === 'busy' || m.done) s.lastAt = Date.now(); Unread.done(m, current); render(); if (m.id === current) { Transcript.setBusy(m.status === 'busy'); Follow.sync(); Safe.sync(); Flow.sync(); Watch.sync(); } Queue.onStatus(m); Notify.onStatus(m, s, liveN(m.id)); } }
      else if (m.type === 'replay') { if (m.id === current && term) { term.reset(); term.write(m.data); } }
      else if (m.type === 'output') { if (m.id === current && term) term.write(m.data); }
      else if (m.type === 'localai') LocalSetup.onJob(m.job);
      else if (m.type === 'backup') Backup.onChange(m);
      else if (m.type === 'schedule') { Schedule.onChange(); if (m.rested) Notify.external({ title: '내 몫을 다 써서 예약 하나를 쉬었어요', sub: '설정의 「예약」에서 다시 할 수 있는 때를 볼 수 있어요.', status: 'attention', force: true }); }
      else if (m.type === 'transcript') { if (m.id === current) { if (m.reset) Transcript.render(m.items, m.meta); else Transcript.append(m.items, m.meta); readNow(); afterTranscript(m.meta); Canvas.onItems(m.id, m.items, !!m.reset, cur()?.cwd); Watch.onItems(); } }
      else if (m.type === 'activity') { if (m.id === current) { const s = cur(); if (s?.status === 'busy') Transcript.setBusy(true, m.text); } }
      else if (m.type === 'prompt') { const s = sessions.find(x => x.id === m.id); if (s) { s.prompt = m.prompt; if (m.id === current) Approval.render(s); } } // 확인 카드(v2.43): 노란불의 질문·선택지
      else if (m.type === 'agents') { AGENTS = m.agents; if (m.status) ACCT = m.status; renderSetup(); flushLead(); } // v2.76: 계정 수·프로그램 없음이 바뀜 → 버튼 옆 안내 다시 그림
    };
  }
  const send = (o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };

  // ---------- 그리기 ----------
  // 작업목록 순서: 사용자가 끌어서 정한 순서(localStorage 'iris.order' = id 배열). 모르는 세션(새 세션)은 데몬 순서대로 뒤에 붙는다.
  // sessions 배열 자체를 정렬해 두므로 Ctrl+1~9 번호와 화면 순서가 같다.
  const ORDER_KEY = 'iris.order';
  const loadOrder = () => { try { const a = JSON.parse(localStorage.getItem(ORDER_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
  const saveOrder = () => { try { localStorage.setItem(ORDER_KEY, JSON.stringify(sessions.map(s => s.id))); } catch {} };
  const natural = new Map(); // 데몬이 준 차례 — 날짜별·폴더별로 묶었다가 한 줄로 되돌리면 이 차례로(12차)
  function sortSessions() {
    const order = loadOrder(), at = (s, i) => natural.get(s.id) ?? natural.size + i; sessions = sessions.map((s, i) => ({ s, k: at(s, i) })).sort((a, b) => a.k - b.k).map((x) => x.s);
    if (order.length) {
      const rank = new Map(order.map((id, i) => [id, i]));
      sessions = sessions.map((s, i) => ({ s, k: rank.has(s.id) ? rank.get(s.id) : order.length + i })).sort((a, b) => a.k - b.k).map(x => x.s);
    }
    if (grouped() === 'date') sessions = sessions.map((s) => ({ s, d: dayOf(s) })).sort((a, b) => a.d - b.d).map((x) => x.s); // 같은 묶음 안 순서는 그대로
    else if (grouped()) { const first = new Map(); for (const s of sessions) { const g = groupOf(s); if (!first.has(g)) first.set(g, first.size); } sessions = sessions.map((s, i) => ({ s, i })).sort((a, b) => first.get(groupOf(a.s)) - first.get(groupOf(b.s)) || a.i - b.i).map((x) => x.s); } // 같은 폴더끼리 — 화면 차례와 Ctrl+1~9 가 같게
    { const at = (s) => Later.due(s) ? 0 : s.pinned ? 1 : 2; sessions = [0, 1, 2].flatMap((k) => sessions.filter((s) => at(s) === k)); } // 다시 볼 때가 된 것(13차) → 고정 → 나머지
    // 고정(P18 2026-11-19)은 맨 위 묶음 — 묶음 안 순서는 끌어 놓은 순서 그대로
  }
  // 폴더별로 묶기(P18 2026-11-25 4차 6번): 작업목록 ▾ 에서 고름. 접은 폴더는 기억하고, 보고 있는 대화는 접혀 있어도 보인다.
  const grouped = () => { const g = Settings.get().railGroup; return g === 'folder' || g === 'date' ? g : ''; };
  const dayOf = (s) => DayGroup.of(s.lastAt || s.startedAt); // 날짜별로(12차) — 마지막으로 주고받은 때
  const groupOf = (s) => grouped() === 'date' ? `date:${dayOf(s)}` : String(s.cwd || '').replace(/[\\/]+$/, '').toLowerCase();
  let folded = new Set(); try { folded = new Set(JSON.parse(localStorage.getItem('iris.railFold') || '[]')); } catch {}
  function groupHead(list, s, from) {
    const g = groupOf(s), mine = sessions.slice(from).filter((x) => !x.pinned && !Later.due(x) && groupOf(x) === g), shut = folded.has(g);
    const st = mine.some((x) => viewStatus(x) === 'attention') ? 'attention' : mine.some((x) => viewStatus(x) === 'busy') ? 'busy' : '', byDay = grouped() === 'date', news = mine.some((x) => Unread.has(x.id));
    const h = document.createElement('li'); h.className = `sgroup sfold-h${shut ? ' shut' : ''}`;
    h.innerHTML = `<button type="button" aria-expanded="${!shut}" title="${byDay ? '' : esc(s.cwd)}"><i aria-hidden="true">▾</i><span>${byDay ? DayGroup.NAMES[dayOf(s)] : esc(shortPath(s.cwd))}</span>${shut && st ? `<span class="dot ${st}"></span>` : ''}${shut && news ? '<b class="snew" role="img" aria-label="새 답 있음"></b>' : ''}<small>${mine.length}</small></button>`;
    h.firstChild.onclick = () => { if (shut) folded.delete(g); else folded.add(g); try { localStorage.setItem('iris.railFold', JSON.stringify([...folded].slice(-200))); } catch {} render(); };
    list.appendChild(h);
  }
  for (const b of document.querySelectorAll('[data-group]')) b.addEventListener('click', () => { Settings.setRailGroup(b.dataset.group); render(); });
  let dragId = null;
  function moveSession(fromId, toId, after) {
    if (!fromId || !toId || fromId === toId) return;
    const from = sessions.findIndex(s => s.id === fromId); if (from < 0) return;
    const [rec] = sessions.splice(from, 1);
    let to = sessions.findIndex(s => s.id === toId); if (to < 0) { sessions.splice(from, 0, rec); return; }
    if (after) to += 1;
    sessions.splice(to, 0, rec); saveOrder(); render();
  }
  function render() {
    try { IvHint.sync(); } catch {}   // 인터뷰 안내 띠(P18) — 아래에서 정의, 첫 그리기 땐 아직 없을 수 있음
    sortSessions();
    const list = $('#session-list'); Tint.bar(sessions, render); const tinted = !!Tint.only(); // 색으로 모아 보는 동안은 묶음 머리 없이 그 색만(11차)
    if (!renaming) { list.innerHTML = ''; // 이름을 고치는 동안은 목록을 다시 그리지 않는다(상태 방송마다 입력칸이 날아가지 않게, v2.85)
    const dueN = sessions.filter(Later.due).length, pinnedN = sessions.filter(s => s.pinned && !Later.due(s)).length, topN = dueN + pinnedN; const byFolder = grouped(); let lastG = null;
    for (const b of document.querySelectorAll('[data-group]')) b.setAttribute('aria-checked', String(b.dataset.group === byFolder));
    sessions.forEach((s, i) => {
      // 고정 묶음 머리(P18 2026-11-19): 고정한 대화가 있을 때만 「고정됨」·「대화」 두 머리를 넣는다
      if (!Tint.shows(s)) return;
      const due = Later.due(s), top = due || s.pinned, headT = tinted || !topN ? '' : i === 0 && dueN ? '다시 볼 대화' : i === dueN && pinnedN ? '고정됨' : i === topN && !byFolder ? '대화' : '';
      if (headT) { const h = document.createElement('li'); h.className = 'sgroup'; h.textContent = headT; list.appendChild(h); }
      if (!tinted && byFolder && !top) { const g = groupOf(s); if (g !== lastG) { lastG = g; groupHead(list, s, i); } if (folded.has(g) && s.id !== current) return; }
      const li = document.createElement('li'); li.className = 'srow' + (s.id === current ? ' active' : '') + (Unread.has(s.id) ? ' unread' : '') + (s.pinned ? ' pinned' : ''); li.dataset.id = s.id; li.draggable = true; const tint = Tint.of(s.color); if (tint) { li.classList.add('tinted'); li.style.setProperty('--tint', tint[2]); }
      li.innerHTML = `<span class="dot ${viewStatus(s)}" title="${statusText(s)}"></span>
        <span class="sname" title="${esc(`${s.title || shortPath(s.cwd)}\n(두 번 클릭 · F2 = 이름 바꾸기)`)}"><span class="stitle">${esc(s.title || shortPath(s.cwd))}</span>${Unread.has(s.id) ? '<b class="snew" role="img" aria-label="새 답 있음" title="새 답이 있어요"></b>' : ''}${liveN(s.id) ? `<span class="subn${SubPanel.running(s.id) || bgN(s.id) ? '' : ' quiet'}" title="${esc([`살아 있는 보조 작업 ${SubPanel.alive(s.id)}개(실행 중 ${SubPanel.running(s.id)}) · 배경 작업 ${bgN(s.id)}개`, ...bgLines(s.id)].join('\n'))}">⁺${liveN(s.id)}</span>` : ''}</span><span class="sside"><span class="sidx"${due ? ' title="다시 볼 때예요"' : s.pinned ? ' title="고정됨"' : ''}>${due ? Icons.svg('clock', 13) : s.pinned ? Icons.svg('pin', 13) : i + 1 - topN}</span><button class="srename" title="이름 바꾸기 (F2)" aria-label="이름 바꾸기">${Icons.svg('pencil', 14)}</button><button class="smore" title="고정 · 이름 바꾸기 · 삭제 (오른쪽 클릭도 됨)" aria-label="메뉴">${Icons.svg('more', 14)}</button></span>
        <span class="smeta"><span class="chip ${s.agent}">${AGENT_KO[s.agent]}</span> ${tint ? `<span class="stint">${tint[1]}</span> · ` : ''}${due ? '<span class="slater">다시 볼 때예요</span> · ' : s.later ? `<span class="slater" title="이때 다시 알려 줘요">${Later.label(s.later)} 다시 보기</span> · ` : ''}${Queue.size(s.id) ? `<span class="sline">줄 세운 질문 ${Queue.size(s.id)}</span> · ` : ''}${s.note ? '<span class="snote" title="나만 보는 메모가 있어요">메모</span> · ' : ''}${s.id !== current && Drafts.has(s.id) ? '<span class="sdraft" title="보내지 않은 글이 있어요">쓰던 글</span> · ' : ''}${s.title && !(byFolder === 'folder' && !top) ? `<span class="sfold" title="${esc(s.cwd)}">${esc(shortPath(s.cwd))}</span> · ` : ''}${esc(s.modelLabel || s.model)}${effTxt(esc(s.effort || ''))}${permText(s) ? ' · ' + esc(permText(s)) : ''} · ${statusText(s)}</span>`;
      li.onclick = () => { if (s.id === current && setupMode === 'new') return; select(s.id); }; // 이미 보는 줄은 다시 그리지 않는다 — 두 번 클릭의 둘째 클릭이 사라진 줄에 떨어지지 않게(v2.85)
      li.querySelector('.srename').onclick = (e) => { e.stopPropagation(); startRename(s.id, li.querySelector('.stitle')); }; // 연필(v2.86) = 선택하지 않고 그 자리에서 고친다
      li.querySelector('.smore').onclick = (e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); RowMenu.open(s.id, r.right, r.bottom + 4); }; // ⋯ 줄 메뉴(P18 2026-11-19)
      li.oncontextmenu = (e) => { e.preventDefault(); RowMenu.open(s.id, e.clientX, e.clientY); };
      // 끌어서 순서 바꾸기(HTML5 DnD): 놓는 위치는 대상 행의 위/아래 절반으로 판단
      li.ondragstart = (e) => { dragId = s.id; li.classList.add('dragging'); try { e.dataTransfer.setData('text/plain', s.id); e.dataTransfer.effectAllowed = 'move'; } catch {} };
      li.ondragend = () => { dragId = null; list.querySelectorAll('.srow').forEach(r => r.classList.remove('dragging', 'drop-before', 'drop-after')); };
      li.ondragover = (e) => { if (!dragId || dragId === s.id) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; const r = li.getBoundingClientRect(); const after = e.clientY > r.top + r.height / 2; li.classList.toggle('drop-before', !after); li.classList.toggle('drop-after', after); };
      li.ondragleave = () => li.classList.remove('drop-before', 'drop-after');
      li.ondrop = (e) => { if (!dragId) return; e.preventDefault(); const r = li.getBoundingClientRect(); moveSession(dragId, s.id, e.clientY > r.top + r.height / 2); dragId = null; };
      list.appendChild(li);
    }); }
    $('#rail-count').textContent = sessions.length ? `${sessions.length}` : '';
    const endedN = endedSessions().length; $('#btn-clean').hidden = !endedN; $('#btn-clean').title = `${tinted ? `「${Tint.name(Tint.only())}」 색 중 ` : ''}끝난 대화 ${endedN}개를 목록에서 지우기(고정한 대화는 남김)`;
    if (current && current !== 'preview' && !cur()) current = null;
    if (!cur()) Mini.set(false);
    $('#view').hidden = !current;
    IrisStars.setDim(!!current);
    IrisStars.setEnergy(sessions.some(s => s.status === 'busy' || viewStatus(s) === 'delegated') ? 0.7 : 0);
    renderComposer(); renderSetup();
    if (current && current !== 'preview') renderHead();
    Memo.sync(cur()?.id || null); Queue.draw(); Follow.sync(); Side.sync(); Safe.sync(); Flow.sync(); Watch.sync(); // 13차 · 15차 · 16차 · 17차
  }
  function renderHead() {
    const s = cur(); if (!s) return;
    $('#vh-dot').className = 'dot ' + viewStatus(s);
    if (!renaming) { $('#vh-title').textContent = s.title || shortPath(s.cwd); $('#vh-title').title = `${s.title ? `${s.title}\n${s.cwd}` : s.cwd}\n(누르면 이름 바꾸기 · F2)`; }
    $('#vh-combo').textContent = `${s.title ? shortPath(s.cwd) + ' · ' : ''}${label(s)} · ${statusText(s)}`; $('#vh-combo').title = [$('#vh-combo').textContent, s.cwd, s.cmdline || '', ...bgLines(s.id)].join('\n'); // 첫 줄 = 말줄임 전 전체 글(v2.82)
    if (s.status !== 'busy') $('#activity').hidden = true;
    const dead = s.status === 'dead' || s.status === 'exited' || s.status === 'orphan';
    $('#dead-bar').hidden = !dead; $('#dead-resume').textContent = s.resumeCmd || '(재개 명령 없음)';
    // 곧바로 끝난 까닭(v2.98): 데몬이 화면 마지막 줄에서 고른 원인. 글로만 넣는다(HTML 아님).
    $('#dead-reason').hidden = !(dead && s.exitReason); $('#dead-reason').textContent = dead && s.exitReason ? `원인: ${/[가-힣]/.test(s.exitReason) ? '' : `${Plain.error(s.exitReason)?.t || ''} `}${s.exitReason}` : '';
    $('#btn-close').title = dead ? '기록 지우기' : '이 세션 종료(PID 기준)';
    Approval.render(s); // 노란불 + prompt 있을 때만 카드가 보인다(상태가 바뀌면 함께 내려감)
  }
  // 배경 작업은 파란 도는 고리 + ⁺N·머리 툴팁으로만 보인다 — 대화 아래 띠(v2.81)는 v2.81.2 에서 사용자 요청으로 뺐다.
  setInterval(() => { const s = cur(); if (s && bgN(s.id)) { renderHead(); } }, 30000); // 툴팁의 'N분째'를 30초마다 새로
  function renderComposer() {
    Drafts.sync(current); // 입력칸의 글은 대화마다 따로(drafts.js)
    const s = cur(); const fb = $('#btn-folder'); const fn = $('#folder-name'); const ta = $('#composer-text');
    if (s) { fb.className = 'folder-btn locked'; fn.textContent = shortPath(s.cwd); fb.title = `이 세션의 폴더: ${s.cwd} — 누르면 다른 폴더에서 새 요청`; ta.placeholder = ''; }
    else if (folder) { fb.className = 'folder-btn picked'; fn.textContent = folder.name; fb.title = folder.path; ta.placeholder = ''; }
    else { fb.className = 'folder-btn'; fn.textContent = '폴더'; fb.title = '폴더 고르기 (Ctrl+O)'; ta.placeholder = '폴더를 고르고 요청을 적어 주세요'; }
  }

  // ---------- 세션 이름 바꾸기(v2.85): 사이드바 이름·머리 제목 두 번 클릭 → 그 자리 입력칸 ----------
  // Enter = 저장 · Esc·바깥 클릭 = 취소 · 빈칸 저장 = 자동 이름으로 되돌림. 저장은 데몬(source=user)이 하므로 자동 이름이 덮지 않는다.
  // 입력칸의 키는 문서로 올려 보내지 않는다(확인 카드 1~9·단축키가 먹지 않게). Esc 는 Electron 중계로도 오므로 onEscape() 맨 앞에서도 취소만 한다.
  function startRename(id, host) {
    const s = sessions.find(x => x.id === id); if (!s || !host || renaming) return;
    const row = host.closest('.srow'); if (row) row.draggable = false; // 고치는 동안은 끌어서 순서 바꾸기를 끈다(글자 선택 가능)
    const input = document.createElement('input');
    input.className = 'rename-in'; input.maxLength = 48; input.spellcheck = false; input.autocomplete = 'off';
    input.value = s.title || ''; input.placeholder = '빈칸 = 자동 이름';
    let done = false;
    const finish = async (save) => {
      if (done) return; done = true; renaming = null;
      const v = input.value.replace(/\s+/g, ' ').trim();
      if (save && v !== (s.title || '')) {
        try {
          const r = await fetch(`/api/sessions/${id}/title`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...Profile.headers() }, body: JSON.stringify({ title: v }) });
          const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.statusText);
          const t = sessions.find(x => x.id === id); if (t) { t.title = j.title; t.titleSource = j.titleSource; }
        } catch (e) { Dialog.alert('이름을 바꾸지 못했습니다: ' + e.message); }
      }
      render();
    };
    renaming = { id, cancel: () => finish(false) };
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.isComposing || e.keyCode === 229) return; // 한글 조합 중 Enter 는 조합 확정용
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      else if (e.key === 'Escape') { e.preventDefault(); lastEscAt = Date.now(); finish(false); } // 곧 올 Electron 중계 Esc 가 작업 중단으로 새지 않게
    });
    input.addEventListener('blur', () => finish(false));
    for (const ev of ['click', 'dblclick', 'mousedown']) input.addEventListener(ev, (e) => e.stopPropagation()); // 줄 클릭(세션 선택)으로 번지지 않게
    host.replaceChildren(input); input.focus(); input.select();
  }
  $('#session-list').addEventListener('dblclick', (e) => {
    const row = e.target.closest('.srow'); if (!row || !e.target.closest('.sname')) return;
    e.preventDefault(); startRename(row.dataset.id, row.querySelector('.stitle'));
  });
  // 머리 제목(v2.86): 한 번 클릭·연필로도 고친다(두 번 클릭은 첫 클릭에서 이미 열림). 입력칸은 제목 자리에만 — 연필은 CSS 로 숨는다.
  const renameHead = (e) => { if (current && current !== 'preview') { e.preventDefault(); startRename(current, $('#vh-title')); } };
  $('#vh-title').addEventListener('click', renameHead);
  $('#vh-rename').addEventListener('click', renameHead);
  // F2(v2.86, 윈도 탐색기와 같은 키): 보고 있는 세션 이름 — 사이드바 줄이 보이면 거기서, 사이드바를 접었으면 머리 제목에서.
  // 대화 보기에서만 — 터미널 보기의 F2 는 xterm 이 CLI 로 보낸다.
  function renameCurrentByKey() {
    if (!current || current === 'preview' || renaming || mode !== 'chat') return false;
    const t = $(`#session-list .srow[data-id="${current}"] .stitle`); // 접힌 사이드바는 줄(점)만 남고 이름이 숨으므로 이름 칸이 보이는지로 고른다
    startRename(current, t && t.offsetParent ? t : $('#vh-title')); return true;
  }

  // ---------- 고정 · 삭제(P18 2026-11-19 사용자 요청) ----------
  // 삭제 = 목록에서만(사용자 결정): Claude·Codex·Gemini 가 각자 가진 원래 기록 파일은 남는다. 도는 대화는 확인 뒤 끄고(DELETE = PID 트리만) 지운다.
  // 메뉴는 ⋯ 단추·오른쪽 클릭으로 뜨고, 바깥을 누르거나 Esc(onEscape 맨 앞)면 닫힌다. 모든 확인은 페이지 Dialog(네이티브 confirm 금지).
  function isEnded(s) { return s.status === 'dead' || s.status === 'exited'; }
  function endedSessions() { return sessions.filter(s => !s.pinned && isEnded(s) && Tint.shows(s)); } // 색으로 모아 보는 동안은 보이는 것만
  async function setColor(id, color) {
    const s = sessions.find(x => x.id === id); if (!s) return;
    try { const j = await api('POST', `/api/sessions/${id}/color`, { color }); s.color = j.color; render(); }
    catch (e) { Dialog.alert('색을 바꾸지 못했습니다: ' + e.message); }
  }
  async function togglePin(id) {
    const s = sessions.find(x => x.id === id); if (!s) return;
    try { const j = await api('POST', `/api/sessions/${id}/pin`, { pinned: !s.pinned }); s.pinned = !!j.pinned; render(); }
    catch (e) { Dialog.alert('고정을 바꾸지 못했습니다: ' + e.message); }
  }
  async function deleteSession(id) {
    const s = sessions.find(x => x.id === id); if (!s) return;
    const name = s.title || shortPath(s.cwd), alive = !isEnded(s);
    const msg = `「${name}」 대화를 목록에서 지울까요?${alive ? '\n지금 작업 중인 대화라 먼저 끕니다(이 대화의 프로그램만).' : ''}\n각 AI 의 원래 기록 파일은 남아 있어요.`;
    if (!(await Dialog.confirm(msg, { okLabel: '지우기', danger: true }))) return;
    try {
      const j = alive ? await api('DELETE', `/api/sessions/${id}`) : await api('POST', `/api/sessions/${id}/forget`);
      sessions = sessions.filter(x => x.id !== id); if (current === id) goHome(); else render(); Drafts.forget(id); Queue.forget(id);
      Trash.offer([j.trash], `「${name}」 대화를 지웠어요`);
    } catch (e) { Dialog.alert('지우지 못했습니다: ' + e.message); }
  }
  async function postCard(id, what, body) { return api('POST', `/api/sessions/${id}/${what}`, body); } // 메모 · 나중에 다시 보기(13차)
  async function cleanEnded() {
    const list = endedSessions(); if (!list.length) return;
    if (!(await Dialog.confirm(`${Tint.only() ? `「${Tint.name(Tint.only())}」 색을 붙인 ` : ''}끝난 대화 ${list.length}개를 목록에서 지울까요?\n고정한 대화와 작업 중인 대화는 남겨요. 각 AI 의 원래 기록 파일도 남아 있어요.`, { okLabel: `${list.length}개 지우기`, danger: true }))) return;
    let fail = 0; const bin = [];
    for (const s of list) { try { const j = await api('POST', `/api/sessions/${s.id}/forget`); bin.push(j.trash); sessions = sessions.filter(x => x.id !== s.id); } catch { fail++; } }
    Trash.offer(bin, `끝난 대화 ${bin.length}개를 지웠어요`);
    if (list.some(s => s.id === current) && !cur()) goHome(); else render();
    if (fail) Dialog.alert(`${fail}개는 지우지 못했습니다(그사이 다시 켜졌을 수 있어요).`);
  }
  $('#btn-clean').onclick = cleanEnded;
  const RowMenu = (() => {
    let el = null, forId = null;
    const close = () => { if (!el) return false; el.remove(); el = null; forId = null; return true; };
    function open(id, x, y, later) {
      close(); const s = sessions.find(v => v.id === id); if (!s) return; forId = id;
      el = document.createElement('div'); el.className = 'row-menu'; el.setAttribute('role', 'menu');
      const item = (act, icon, text, danger) => `<button type="button" role="menuitem" data-act="${act}"${danger ? ' class="danger"' : ''}>${Icons.svg(icon, 15)}<span>${text}</span></button>`;
      if (later) el.innerHTML = `<p class="row-menu-h">언제 다시 볼까요?</p>${Later.choices().map(([t, at]) => `<button type="button" role="menuitem" data-later="${at}">${Icons.svg('clock', 15)}<span>${t}</span></button>`).join('')}${s.later ? `<hr><button type="button" role="menuitem" data-later="0">${Icons.svg('redo', 15)}<span>그만두기 (${Later.label(s.later)})</span></button>` : ''}`;
      else el.innerHTML = item('pin', 'pin', s.pinned ? '고정 풀기' : '맨 위에 고정') + item('rename', 'pencil', '이름 바꾸기') + item('memo', 'book', s.note ? '메모 보기' : '메모 붙이기') + item('later', 'clock', '나중에 다시 보기') + (current && current !== 'preview' && id !== current ? item('side', 'side', '옆에 나란히 펴기') : '') + Tint.menu(s.color) + '<hr>' + item('delete', 'trash', '삭제', true);
      el.addEventListener('click', (e) => {
        const c = e.target.closest('button[data-tint]'); if (c) { e.stopPropagation(); const sid = forId; close(); setColor(sid, c.dataset.tint); return; }
        const t = e.target.closest('button[data-later]'); if (t) { e.stopPropagation(); const sid = forId, at = Number(t.dataset.later); close(); Later.set(sid, at); if (at) Notify.push({ title: `${Later.label(at)}에 다시 알려 드릴게요`, sub: '그때 작업목록 맨 위로 올라와요', status: 'idle', force: true }); return; }
        const b = e.target.closest('button[data-act]'); if (!b) return; e.stopPropagation(); const act = b.dataset.act, sid = forId; close();
        if (act === 'pin') togglePin(sid);
        else if (act === 'side') { if (Settings.isOpen()) Settings.hide(); setMode('chat'); Side.open(sid); }
        else if (act === 'memo') { setMode('chat'); Memo.open(sid); }
        else if (act === 'later') open(sid, x, y, true);
        else if (act === 'delete') deleteSession(sid);
        else if (act === 'rename') { const t = $(`#session-list .srow[data-id="${sid}"] .stitle`); if (t) startRename(sid, t); }
      });
      document.body.appendChild(el);
      const r = el.getBoundingClientRect(); // 화면 밖으로 나가지 않게
      el.style.left = Math.max(8, Math.min(x - (x > innerWidth / 2 ? r.width : 0), innerWidth - r.width - 8)) + 'px';
      el.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
      el.querySelector('button').focus();
    }
    document.addEventListener('mousedown', (e) => { if (el && !el.contains(e.target)) close(); }, true);
    addEventListener('blur', close); addEventListener('resize', close);
    return { open, close, isOpen: () => !!el };
  })();
  // Delete 키 = 보고 있는 대화 지우기(확인 창). 입력칸·터미널에서는 글자 지우기이므로 건드리지 않는다.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Delete' || e.ctrlKey || e.altKey || e.shiftKey || !current || current === 'preview' || renaming) return;
    const a = document.activeElement; if (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.closest?.('.xterm'))) return;
    e.preventDefault(); deleteSession(current);
  });

  // ---------- 세션 선택 / 새 요청 모드 ----------
  // 새 답 표시(12차 3번, app/unread.js): newAt = 안 읽은 채로 연 대화의 「어디까지 읽었나」
  let newAt = null, awayMark = false;
  function readNow() { // 글이 새로 붙은 뒤: 보고 있으면 여기까지 읽음, 창이 뒤에 있으면 마지막으로 본 곳 다음에 줄
    if (!current || current === 'preview') return;
    if (Unread.here()) { awayMark = false; Unread.read(current, Transcript.lastI()); } else if (!awayMark) awayMark = Transcript.markNew(Unread.at(current), false);
  }
  const backHere = () => { if (!current || current === 'preview' || !Unread.here()) return; awayMark = false; Later.seen(current); const had = Unread.has(current); Unread.read(current, Transcript.lastI()); if (had) render(); };
  addEventListener('focus', backHere); document.addEventListener('visibilitychange', backHere);
  let today = new Date().toDateString(); setInterval(() => { const d = new Date().toDateString(); if (d !== today) { today = d; if (grouped() === 'date') render(); } }, 60000); // 자정을 넘기면 날짜 묶음을 다시
  function select(id) { Side.onSelect(current, id); current = id; Later.seen(id); awayMark = false; newAt = Unread.has(id) ? Unread.at(id) : null; Unread.read(id); const pickd = sessions.find(x => x.id === id); if (pickd && !Tint.shows(pickd)) Tint.all(); Notify.seen(id); setupMode = 'new'; Canvas.onSession(id, sessions.find(x => x.id === id)?.cwd); ensureTerm(); render(); attach(id); SubPanel.onSession(id); if (mode === 'term') term.focus(); else $('#composer-text').focus(); }
  function goHome() { current = null; setupMode = 'new'; Canvas.onSession(null); send({ type: 'detach' }); SubPanel.onSession(null); Transcript.clear(); Approval.render(null); render(); $('#composer-text').focus(); }
  let revealTo = null; // 지난 대화 검색에서 고른 자리 { id, i }
  function attach(id) { send({ type: 'attach', id }); setTimeout(doFit, 50); loadTranscript(id); }
  async function loadTranscript(id) {
    Transcript.clear(); $('#vh-usage').textContent = ''; $('#vh-mwarn').hidden = true; $('#activity').hidden = true;
    try { const j = await api('GET', `/api/sessions/${id}/transcript`); if (id !== current) return; Transcript.render(j.items || [], j.meta); if (newAt != null) { Transcript.markNew(newAt, revealTo?.id !== id); newAt = null; } if (Unread.here()) Unread.read(id, Transcript.lastI()); if (revealTo?.id === id) { const r = revealTo; revealTo = null; requestAnimationFrame(() => Transcript.reveal(r.i)); } Transcript.setBusy(cur()?.status === 'busy'); Follow.sync(); afterTranscript(j.meta); Canvas.onItems(id, j.items || [], true, cur()?.cwd); } catch (e) { console.warn('transcript', e); }
  }
  // 컨텍스트 사용률 = 마지막 요청의 입력 토큰 ÷ 컨텍스트 창(코덱스는 기록값, 클로드는 모델 추정)
  // 🔴 모델 이름 = 실제 모델(v2.102, 사용자 지정): 세션 기록의 실제 응답 모델이 고른 모델과 다르면 머리에 경고.
  // 기대값 = 데몬이 CLI 에 넘긴 정확한 이름(modelActual). 그 전 판 세션은 표시 이름(「Fable 5.1」)에서 만든다.
  // 고른 순간 화면에 보이던 모델의 정확한 이름 — 데몬이 그 사이 목록이 바뀌었으면(자동 업데이트) 실행하지 않고 다시 고르게 한다(v2.102 코덱스 검토 3번)
  const expectOf = (c) => AGENTS[c.agent]?.models?.find((m) => m.id === c.model)?.actual ?? null;
  const normModel = (x) => String(x || '').toLowerCase().replace(/\[1m\]$/, '').replace(/-\d{8}$/, '');
  function expectedModel(s) {
    if (!s) return null;
    if (s.modelActual) return s.modelActual;
    if (s.agent === 'codex') return s.model || null;
    const m = String(s.modelLabel || '').match(/^(Opus|Sonnet|Fable|Haiku) (\d+(?:\.\d+)?)/);
    return m ? `claude-${m[1].toLowerCase()}-${m[2].replace('.', '-')}` : null;
  }
  function checkModel(meta) {
    const el = $('#vh-mwarn'), s = cur(), act = meta?.model, exp = expectedModel(s);
    const bad = !!(exp && act && act !== '<synthetic>' && normModel(exp) !== normModel(act));
    el.hidden = !bad;
    if (bad) { el.textContent = `모델 불일치 · 실제 ${act}`; el.title = `고른 모델: ${s.modelLabel || s.model} (${exp})\n실제 응답한 모델: ${act}\n\nIRIS 가 보여 준 이름과 실제 모델이 다릅니다. 새 세션을 열면 그 PC 의 실제 모델 이름으로 다시 맞춰집니다.`; }
  }
  function afterTranscript(meta) {
    checkModel(meta);
    const u = meta?.usage, w = meta?.window; const el = $('#vh-usage');
    if (!u) { el.textContent = ''; return; }
    const pct = w ? Math.min(100, Math.round(u.in / w * 100)) : null;
    el.textContent = pct == null ? `입력 ${fmtK(u.in)}` : `컨텍스트 ${pct}%`;
    el.title = `${meta.model || ''} · 마지막 입력 ${fmtK(u.in)} 토큰 / 창 ${w ? fmtK(w) : '?'} · 출력 ${fmtK(u.out)}`;
    el.classList.toggle('warn', pct != null && pct >= 70); el.classList.toggle('bad', pct != null && pct >= 90);
  }
  const fmtK = (n) => n >= 1000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1) + 'k' : String(n || 0);

  // ---------- 터미널 ----------
  function ensureTerm() {
    if (term) return;
    term = new Terminal({ fontFamily: '"Cascadia Code", "Cascadia Mono", "D2Coding", Consolas, monospace', fontSize: 13, theme: { background: '#070910' }, cursorBlink: true, allowProposedApi: true, scrollback: 5000 });
    fit = new FitAddon.FitAddon(); term.loadAddon(fit); term.open($('#term'));
    term.onData((d) => { if (current && d === '\x1b' && cur()?.status === 'busy') Queue.hold(current); if (current) send({ type: 'input', id: current, data: d }); });
    new ResizeObserver(() => doFit()).observe($('#term-wrap'));
  }
  function doFit() { if (!term || !current || mode !== 'term') return; try { fit.fit(); send({ type: 'resize', id: current, cols: term.cols, rows: term.rows }); } catch {} }
  function setMode(m) {
    mode = m; $('#view').dataset.mode = m; $('#term-wrap').hidden = m !== 'term';
    $('#btn-mode-chat').classList.toggle('active', m === 'chat'); $('#btn-mode-term').classList.toggle('active', m === 'term');
    if (m === 'term') setTimeout(() => { doFit(); term?.focus(); }, 30); else $('#composer-text').focus();
  }
  $('#btn-mode-chat').onclick = () => setMode('chat'); $('#btn-mode-term').onclick = () => setMode('term');

  // ---------- 폴더 ----------
  FolderPicker.init({ onPick: (f) => { folder = { path: f.path, rel: f.rel, name: f.name }; if (current) { Drafts.carry(null); current = null; setupMode = 'new'; Canvas.onSession(null); send({ type: 'detach' }); Transcript.clear(); } render(); $('#composer-text').focus(); } });
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const relOf = (p) => {
    const root = Settings.health()?.root;
    if (!root) return p;
    const pattern = '^' + root.split(/[\\/]/).filter(Boolean).map(escRe).join('[\\\\/]') + '[\\\\/]?';
    return p.replace(new RegExp(pattern, 'i'), '');
  };
  $('#btn-folder').onclick = () => FolderPicker.toggle(cur() ? relOf(cur().cwd) : folder?.rel);

  // ---------- 첨부: 사진·파일(업로드 → 경로 삽입) · 카메라 · 음성(준비 중) ----------
  const attachments = [];
  const PIC_RE = /\.(png|jpe?g|gif|webp|bmp|svg)$/i; // 붙인 그림은 작은 그림으로(14차)
  $('#attach-list').addEventListener('error', (e) => e.target.closest?.('.attach')?.classList.remove('pic'), true); // 못 여는 그림은 이름으로
  function renderAttach() { $('#attach-list').innerHTML = attachments.map((a, i) => `<span class="attach${PIC_RE.test(a.path) ? ' pic' : ''}">${PIC_RE.test(a.path) ? `<button type="button" class="attach-see" data-see aria-label="${esc(a.name)} 크게 보기" title="${esc(a.name)}"><img src="/api/file?path=${encodeURIComponent(a.path)}" alt=""></button>` : ''}<code title="${esc(a.path)}">${esc(a.name)}</code><button data-i="${i}" title="빼기" aria-label="${esc(a.name)} 빼기">✕</button></span>`).join(''); SendUndo.drop(); }
  $('#attach-list').addEventListener('click', (e) => { const z = e.target.closest('[data-see]'); if (z) { const im = z.querySelector('img'); if (im.naturalWidth) Zoom.open(im.src); return; } const b = e.target.closest('button'); if (b) { attachments.splice(Number(b.dataset.i), 1); renderAttach(); Drafts.stash(); } });
  async function upload(file, name) {
    const r = await fetch('/api/upload', { method: 'POST', headers: { 'x-file-name': encodeURIComponent(name || file.name) }, body: file });
    const j = await r.json(); if (!r.ok) throw new Error(j.error || r.statusText);
    attachments.push({ name: name || file.name, path: j.path }); renderAttach(); Drafts.stash();
  }
  $('#btn-photo').onclick = () => $('#file-in').click();
  $('#btn-file').onclick = () => $('#file-any').click();
  const UPLOAD_MAX = 50 * 1024 * 1024; // 데몬 /api/upload 한도와 같다
  async function uploadAll(files) {
    for (const f of files) {
      if (f.size > UPLOAD_MAX) { await Dialog.alert(`50MB를 넘는 파일은 첨부할 수 없습니다: ${f.name}`); continue; }
      try { await upload(f); } catch (err) { await Dialog.alert(err.message); }
    }
  }
  for (const id of ['#file-in', '#file-any']) $(id).addEventListener('change', async (e) => { await uploadAll([...e.target.files]); e.target.value = ''; });
  // 끌어다 놓기 첨부(v2.85): 창 어디에 놓든 버튼 첨부와 같은 길(uploadAll)로 들어간다.
  // 'Files' 가 실린 끌기만 받는다 — 사이드바 줄 순서 바꾸기(창 안 끌기)는 여기서 무시된다.
  // Electron 은 놓은 파일을 막지 않으면 창 전체를 그 파일로 이동(file://)해 버리므로 기본 동작을 문서 단계에서 항상 막는다.
  // 안내 막(#drop-hint)은 창 전체를 덮어 미리보기 iframe 이 놓기를 가로채지 못하게 하고, dragover 가 250ms 끊기면 내린다(dragleave 짝 세기보다 튼튼).
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  let dropHideTimer = 0;
  const dropHint = (on) => { clearTimeout(dropHideTimer); if (on) { $('#drop-hint').hidden = false; dropHideTimer = setTimeout(() => dropHint(false), 250); } else $('#drop-hint').hidden = true; };
  for (const ev of ['dragenter', 'dragover']) document.addEventListener(ev, (e) => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; dropHint(true); });
  document.addEventListener('drop', async (e) => {
    if (!hasFiles(e)) return; e.preventDefault(); dropHint(false);
    // DataTransfer 는 이 처리기가 끝나면 비워지므로 파일·폴더 구분을 먼저 동기로 뽑아 둔다
    const picked = [...(e.dataTransfer.items || [])].filter(it => it.kind === 'file').map(it => ({ file: it.getAsFile(), dir: !!it.webkitGetAsEntry?.()?.isDirectory })).filter(x => x.file);
    const dirs = picked.filter(x => x.dir).map(x => x.file.name);
    if (dirs.length) await Dialog.alert(`폴더는 첨부할 수 없습니다(파일만 가능): ${dirs.join(', ')}`);
    await uploadAll(picked.filter(x => !x.dir).map(x => x.file));
    if (mode === 'chat') $('#composer-text').focus();
  });
  // 붙여넣기 첨부(Ctrl+V): 클립보드에 글 없이 파일·그림만 있을 때(화면 캡처, 복사한 그림)만 끌어다 놓기와 같은 uploadAll 로 보낸다.
  // 글이 함께 실리면(엑셀 칸 복사 = 글 + 칸 그림) 평소 붙여넣기 그대로. 터미널 보기(xterm·CLI 의 붙여넣기)와 한 줄 입력칸(이름 바꾸기 등)은 건드리지 않는다.
  // 캡처 그림은 늘 image.png 로 오고 데몬 저장 이름은 초 단위라, 같은 초에 두 번 붙여도 겹치지 않게 밀리초까지 붙인 이름으로 바꾼다.
  document.addEventListener('paste', async (e) => {
    const cd = e.clipboardData, files = [...(cd?.files || [])];
    if (!files.length || cd.getData('text/plain') || e.target.closest?.('#term-wrap') || e.target.tagName === 'INPUT') return;
    e.preventDefault();
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 19).replace('.', '-'); // 20261105-053012-345
    await uploadAll(files.map((f, i) => /^image\.\w+$/i.test(f.name) ? new File([f], `paste-${stamp}${files.length > 1 ? `-${i + 1}` : ''}.${f.name.split('.').pop()}`, { type: f.type }) : f));
    if (mode === 'chat') $('#composer-text').focus();
  });
  let camStream = null;
  $('#btn-cam').onclick = async () => { try { camStream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: false }); $('#cam-video').srcObject = camStream; $('#cam').hidden = false; } catch (err) { Dialog.alert('카메라를 열 수 없습니다: ' + err.message); } };
  function camStop() { camStream?.getTracks().forEach(t => t.stop()); camStream = null; $('#cam').hidden = true; }
  $('#cam-cancel').onclick = camStop;
  $('#cam-shot').onclick = async () => {
    const v = $('#cam-video'); const c = document.createElement('canvas'); c.width = v.videoWidth || 1280; c.height = v.videoHeight || 720; c.getContext('2d').drawImage(v, 0, 0);
    const blob = await new Promise(r => c.toBlob(r, 'image/png')); camStop();
    try { await upload(blob, `camera-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`); } catch (err) { Dialog.alert(err.message); }
  };
  // 🎤 음성 입력(app/voice.js): 녹음 → 데몬 로컬 위스퍼 → 글이 입력창에 들어옴(자동 전송 없음). 녹음·전사 중엔 보내기 잠금.
  Voice.init({ textarea: $('#composer-text'), button: $('#btn-mic'), strip: $('#voice-strip'), folderHint: () => shortPath(cur()?.cwd || folder?.path || ''), onBusy: (b) => { $('#btn-send').disabled = b; } });
  const withAttachments = (text) => attachments.length ? `${text}\n\n[첨부 파일]\n${attachments.map(a => a.path).join('\n')}` : text;

  // ---------- 오른쪽 서랍(대시보드·모듈 화면 공용) ----------
  // 서랍은 하나, 안에 무엇을 보일지는 key 로 구분: 'dash' = TeamClaude 대시보드(선택 기능), 'mod:<이름>' = 모듈 화면(계약 v1 panel 주소).
  // 대시보드는 도구가 있는 PC에서만(features.dashboard). 모듈 버튼은 데몬이 준 목록(features.modules / ws modules)에서만 생긴다.
  let DASH_URL = 'http://127.0.0.1:3457/';
  let dashEnabled = true;
  let modules = [];                 // ModuleInfo[] — 데몬이 준 그대로
  let drawerKey = null;             // 지금 서랍이 보여 주는 것
  let railAutoHidden = false;       // 모듈 서랍이 작업목록을 대신 접었는가(v2.57, 2026-09-13 사용자 결정: 모듈 화면과 작업목록이 이중으로 보이지 않게)
  const PANEL_RE = /^http:\/\/127\.0\.0\.1:\d+\//;  // 모듈이 준 panel 주소는 로컬 127.0.0.1 뿐이어야 신뢰(콘센트가 신뢰 못 할 값을 줄 수 있음)
  const fr = $('#dash-frame');
  // 대시보드가 IRIS 테마를 따라가게(P18 2026-11-19 사용자 결정): 서랍에 대시보드가 실릴 때·테마를 바꿀 때 지금 테마 색을 보낸다.
  // 색 값만 담긴 말이라 받는 쪽을 가리지 않는다('*'). 대시보드는 「IRIS 따라가기」일 때만 쓴다.
  const postDashTheme = () => {
    if (drawerKey !== 'dash' || !fr.contentWindow) return;
    const th = Registry.THEMES.find((t) => t.id === document.documentElement.dataset.irisTheme) || Registry.THEMES[0];
    try { fr.contentWindow.postMessage({ type: 'iris-theme', id: th.id, vars: th.vars }, '*'); } catch {}
  };
  fr.addEventListener('load', postDashTheme);
  document.addEventListener('iris:theme', postDashTheme);
  fetch('/api/health').then(r => r.json()).then((h) => {
    const f = h?.features; if (!f) return;
    MemGauge.setFeatures(f.memory);
    if (f.dashPort) DASH_URL = `http://127.0.0.1:${f.dashPort}/`;
    if (f.dashboard === false) { dashEnabled = false; $('#limits').hidden = true; if (drawerKey === 'dash') closeDrawer(); }
    if (Array.isArray(f.modules)) setModules(f.modules);
  }).catch(() => {});
  async function ensureDash() {
    try { const r = await fetch('/api/dash/ensure', { method: 'POST' }); const d = await r.json().catch(() => ({})); return { alive: r.ok, started: !!d.started, port: d.port }; }
    catch { return { alive: null, started: false }; }
  }
  const dashUrl = (port) => port ? `http://127.0.0.1:${port}/` : DASH_URL;
  async function loadDash(force) { const d = await ensureDash(); if (force || d.started || !fr.src || fr.src === 'about:blank') fr.src = dashUrl(d.port); }
  let drawerCloseTimer = 0;
  function openDrawer(key, { title, url, ext = true }) {
    // 서랍은 한 번에 하나(v2.96.2, 2026-10-27 사용자 신고): 설정 서랍(z 21)이 열려 있으면 대시보드·모듈 서랍(z 20)이 그 밑에 깔려 안 바뀐 것처럼 보였다
    if (Settings.isOpen()) Settings.hide();
    const d = $('#dash'); clearTimeout(drawerCloseTimer);
    const switched = drawerKey !== key;
    if (switched) { fr.src = 'about:blank'; }
    drawerKey = key; $('#dash-title').textContent = title; $('#dash-ext').hidden = !ext;
    $('#limits').classList.toggle('active', key === 'dash');
    for (const b of $('#mod-btns').querySelectorAll('.mod-btn')) b.classList.toggle('active', key === `mod:${b.dataset.mod}`);
    d.hidden = false; requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add('open')));
    // 모듈 서랍(mod:*)은 작업목록을 접고 연다. 사용자가 이미 접어 둔 것이면 손대지 않고(닫을 때도 그대로), 우리가 접은 것만 닫을 때 되돌린다.
    if (key.startsWith('mod:') && !$('#app').classList.contains('rail-hidden')) { $('#app').classList.add('rail-hidden'); railAutoHidden = true; }
    if (key === 'dash') loadDash(switched); else if (url && (switched || fr.src !== url)) loadFrame(url);
  }
  // 모듈 화면 넣기 + 빈 서랍 지킴이(v2.56.1): src 를 넣고도 load 가 4초 안에 안 오면(모듈 프로세스가 방금 다시 떠서 첫 연결이
  // 끊긴 경우 등) 한 번 더 넣는다. 그래도 안 뜨면 머리의 ↻ 가 남아 있다.
  let frameWatch = 0;
  function loadFrame(url) {
    clearTimeout(frameWatch);
    let loaded = false;
    const onLoad = () => { loaded = true; fr.removeEventListener('load', onLoad); };
    fr.addEventListener('load', onLoad);
    fr.src = url;
    frameWatch = setTimeout(() => { if (!loaded && !$('#dash').hidden && fr.src === url) { fr.src = 'about:blank'; requestAnimationFrame(() => { fr.src = url; }); } }, 4000);
  }
  function closeDrawer() {
    const d = $('#dash'); if (d.hidden) return;
    d.classList.remove('open'); $('#limits').classList.remove('active');
    for (const b of $('#mod-btns').querySelectorAll('.mod-btn')) b.classList.remove('active');
    drawerCloseTimer = setTimeout(() => { if (!d.classList.contains('open')) d.hidden = true; }, 360);
    drawerKey = null; ta.focus();   // 서랍을 닫으면 초점은 반드시 입력창으로(iframe 초점 잔류 → "입력 불가" 재발 방지)
    if (railAutoHidden) { railAutoHidden = false; $('#app').classList.remove('rail-hidden'); }   // 우리가 접은 작업목록만 다시 편다
  }
  const drawerOpenFor = (key) => !$('#dash').hidden && drawerKey === key;
  function toggleDash(force) {
    const open = force ?? !drawerOpenFor('dash');
    if (open && !dashEnabled) return;   // 도구 없는 PC: Ctrl+D 도 조용히 무시
    open ? openDrawer('dash', { title: 'My Agent 대시보드', url: DASH_URL }) : closeDrawer();
  }
  function openModule(name) {
    const m = modules.find(x => x.name === name); if (!m || !m.panel || !PANEL_RE.test(m.panel)) return false;
    drawerOpenFor(`mod:${name}`) ? closeDrawer() : openDrawer(`mod:${name}`, { title: m.label, url: m.panel, ext: false });
    return true;
  }
  // ---- 헤더 모듈 버튼(v2.56, 2026-09-13 사용자 결정): 데몬이 주는 목록 = 공식 카탈로그 + 설치 여부 + 콘센트 상태 → 미설치 모듈도 항상 버튼이 있다. 세 상태:
  //   absent(installed:false) = 흐림 + 오른쪽 아래 ↓ 점, 누르면 확인 → 설치(POST /api/catalog/:name/install) → 설치 중 고리 → 실행되면 서랍 자동 열림(pendingOpen, 60초 한도)
  //   ready(실행 중 + 127.0.0.1 panel) = 전과 같음(배지, 서랍 열기)
  //   off(설치됐지만 멈춤·실패·맞지 않음·동의 필요·panel 거부·아직 panel 없음) = 흐림 + ! 표(실행 중이 아닐 때), 누르면 설정 → 확장 모듈 절
  // 아이콘은 module.json.icon 이름을 app/icons.js 에서 찾고(모르면 plug) 모듈이 준 문자열은 HTML 에 넣지 않는다(v2.52). 옛 데몬(⏻ 전)은 installed 없이 설치된 것만 주므로 그대로 installed 로 본다.
  const MOD_STATUS_KO = { running: '실행 중', stopped: '멈춤', failed: '실패', incompatible: '맞지 않음', 'grade-unsupported': '동의 필요' };
  const pendingOpen = new Map();    // name → timer: 헤더에서 설치한 모듈이 처음 실행되면 서랍을 연다
  const isInstalling = (name) => { try { return !!window.Settings?.isInstalling?.(name); } catch { return false; } };
  function modState(m) {
    if (m.installed === false) return 'absent';
    return (m.status === 'running' && !!m.panel && PANEL_RE.test(m.panel)) ? 'ready' : 'off';
  }
  function modTitle(m, state) {
    if (isInstalling(m.name)) return `${m.label} · 설치 중…`;
    if (state === 'absent') return `${m.label} · 미설치 — 누르면 설치`;
    const head = `${m.label} v${m.version}${m.official ? ' · 공식' : ' · 비공식'}`;
    if (state === 'ready') return head;
    if (m.panel && !PANEL_RE.test(m.panel)) return `${head} · panel address rejected — 누르면 설정`;
    if (m.status === 'running') return `${head} · 시작 중… — 누르면 설정`;
    return `${head} · ${MOD_STATUS_KO[m.status] || m.status}${m.reason ? ': ' + m.reason : ''} — 누르면 설정`;
  }
  function setModules(list) {
    modules = Array.isArray(list) ? list : [];
    renderModules();
    for (const [name, t] of pendingOpen) { const m = modules.find(x => x.name === name); if (m && modState(m) === 'ready') { clearTimeout(t); pendingOpen.delete(name); if (!drawerOpenFor(`mod:${name}`)) openModule(name); } }
    if (drawerKey?.startsWith('mod:') && !modules.some(m => `mod:${m.name}` === drawerKey && m.panel && PANEL_RE.test(m.panel))) closeDrawer(); // 보던 모듈이 죽거나 panel 이 거부되면 서랍도 닫힘
    try { window.Settings?.refreshModules?.(); } catch {}
  }
  function renderModules() {
    const host = $('#mod-btns');
    host.innerHTML = modules.map(m => {
      const state = modState(m), busy = isInstalling(m.name);
      const n = state === 'ready' ? (Number(m.badge) || 0) : 0;
      const cls = ['mod-btn', 'icon-btn', state, busy ? 'installing' : '', state === 'off' && m.status !== 'running' ? 'warn' : '', drawerOpenFor(`mod:${m.name}`) ? 'active' : ''].filter(Boolean).join(' ');
      return `<button class="${cls}" data-mod="${esc(m.name)}" ${busy ? 'disabled' : ''} title="${esc(modTitle(m, state))}">${Icons.svg(m.icon)}${n > 0 ? `<span class="mod-badge">${n > 99 ? '99+' : n}</span>` : ''}</button>`;
    }).join('');
    for (const b of host.querySelectorAll('.mod-btn')) b.onclick = () => modClick(b.dataset.mod);
  }
  function modClick(name) {
    const m = modules.find(x => x.name === name); if (!m || isInstalling(name)) return;
    const state = modState(m);
    if (state === 'ready') openModule(name);
    else if (state === 'absent') installModule(name);
    else openSettingsModules();
  }
  function openSettingsModules() {
    if (!Settings.isOpen()) Settings.show('mods'); else Settings.showPane('mods'); // v2.87: 설정은 묶음별로 보이므로 「확장 모듈」 묶음을 연다
  }
  async function installModule(name) {
    const m = modules.find(x => x.name === name); if (!m || m.installed !== false || isInstalling(name)) return;
    if (!(await Dialog.confirm(`${m.label}을(를) 설치할까요?\n최신 릴리스를 내려받아 서명을 확인한 뒤 설치합니다. 설치 뒤 자동으로 시작됩니다.`, { okLabel: '설치' }))) return;
    clearTimeout(pendingOpen.get(name)); pendingOpen.set(name, setTimeout(() => pendingOpen.delete(name), 60000));
    renderModules();
    const ok = await (window.Settings?.installModule ? Settings.installModule(name) : installFallback(name));
    if (!ok) { clearTimeout(pendingOpen.get(name)); pendingOpen.delete(name); }
    renderModules();
  }
  async function installFallback(name) { // Settings 가 설치를 못 맡을 때만(같은 판이면 오지 않는 길). 실패 알림은 여기서.
    try { const r = await fetch(`/api/catalog/${encodeURIComponent(name)}/install`, { method: 'POST' }); const d = await r.json().catch(() => ({})); if (!r.ok) { Dialog.alert(`설치 실패: ${d.error || r.status}`); return false; } return true; }
    catch (e) { Dialog.alert(`설치 실패: ${e.message}`); return false; }
  }
  window.addEventListener('iris:mod-installing', renderModules); // 설정 화면에서 설치를 시작·끝냈을 때도 헤더 고리를 맞춘다
  $('#limits').onclick = () => toggleDash(); $('#dash-close').onclick = () => closeDrawer();
  $('#dash-reload').onclick = () => { if (drawerKey === 'dash') loadDash(true); else if (drawerKey) { const u = fr.src; fr.src = 'about:blank'; requestAnimationFrame(() => { fr.src = u; }); } };
  $('#dash-ext').onclick = () => { if (drawerKey === 'dash') window.open(fr.src || DASH_URL, '_blank'); else if (drawerKey === 'manual') window.open(MANUAL_URL, '_blank'); };
  // 사용 설명서(P18, 2026-11-20): 설정 → 업데이트·정보 「사용 설명서」 → 대시보드와 같은 서랍(원본 = P18 manual\, build.mjs 가 app/manual 로 복사)
  const MANUAL_URL = '/app/manual/manual.html';
  document.addEventListener('iris:manual', () => openDrawer('manual', { title: 'IRIS 사용 설명서', url: MANUAL_URL }));

  // ---------- 보내기: 세션이 있으면 그 세션으로, 없으면 고른 폴더·조합으로 새 세션 ----------
  const ta = $('#composer-text');
  // ---------- 공유 계정 내 몫을 다 썼을 때(P18 2026-12-16 5차, 사용자 결정 = 다 쓰면 멈추기 — 11-12 의 「막지 않음」을 대체) ----------
  // 「멈추기」(cfg.shareStop, 기본 켬) = 「이번만 더 쓰기」를 눌러야 그 요청 하나만 나간다. 끄면 예전처럼 묻기만. 하던 일은 끊지 않는다.
  // 몫은 어림값(1분마다 · 동시에 쓰면 많게 잡힘)이라 완전히 잠그지 않는다. 터미널 화면에 직접 친 글은 거치지 않는다.
  const shareOthers = (agent) => { const off = agentOff(); return Object.keys(AGENTS || {}).filter((k) => k !== agent && !off[k] && !LocalUse.status(k).over); };
  /** 보내도 되면 true. move = 막혔을 때 다른 AI 로 이어 하기 단추를 보일 에이전트 */
  async function shareGate(agents, { move = null, both = false } = {}) {
    const over = [...new Set(agents)].map((a) => ({ a, j: LocalUse.status(a) })).filter((x) => x.j.over); if (!over.length) return true;
    const stop = Settings.get().shareStop !== false, canMove = !!move;
    const rows = over.map(({ a, j }) => `<p><b>${esc(AGENT_NAME[a] || a)}</b> 계정을 ${LocalUse.people()}명이 나눠 쓰고 있어요. 한 사람 몫은 ${LocalUse.P(j.quota)}인데 ${j.why === 'h5' ? '5시간 한도에서' : '이번 주에'} <b>${LocalUse.P(j.why === 'h5' ? j.h5 : j.week)}</b>를 썼어요.</p><p>${esc(ShareJudge.again(j))}</p>`).join('');
    const tail = `${both ? '<p>두 AI에 함께 물으면 더 많이 써요.</p>' : ''}<p>${stop ? '쓴 글은 그대로 남아 있어요.' : '더 쓰면 다른 선생님들이 쓸 양이 줄어요. 그래도 보낼까요?'}</p>`;
    const MOVE = '다른 AI로 이어 하기';
    const r = await Dialog.choose(stop
      ? { title: '내 몫을 다 썼어요', html: rows + tail, confirm: canMove, cancelLabel: '닫기', extraLabel: '이번만 더 쓰기', okLabel: canMove ? MOVE : '알겠어요' }
      : { title: '내 몫을 다 썼어요', html: rows + tail, extraLabel: canMove ? MOVE : '', okLabel: '그래도 보내기' });
    if (r === (stop ? 'extra' : 'ok')) return true;
    if (canMove && r === (stop ? 'ok' : 'extra')) await shareMove(move);
    return false;
  }
  /** 몫이 남은 AI 고르기 → 첫 화면이면 AI 만 바꾸고, 대화 중이면 「조합 바꾸기」와 같은 길로 넘긴다(쓰던 글은 그대로) */
  async function shareMove(agent) {
    const list = shareOthers(agent); if (!list.length) return openLocal(); // 이어 할 AI 가 없으면 로컬 AI 추천·설치로
    const left = (k) => { const j = LocalUse.status(k); return k === 'local' ? '이 컴퓨터 안에서만 도는 AI · 한도 없음' : j.s ? `내 몫 ${LocalUse.P(Math.max(j.week, j.h5))} / ${LocalUse.P(j.quota)}` : k === 'codex' ? '내 몫 측정 준비 중' : '내 몫을 재지 않는 계정'; };
    let pick = list[0]; const on = (e) => { if (e.target.name === 'share-ai') pick = e.target.value; };
    document.addEventListener('change', on);
    const r = await Dialog.choose({ title: '어떤 AI로 이어 할까요?', html: `<div class="share-pick" role="radiogroup">${list.map((k, i) => `<label><input type="radio" name="share-ai" value="${esc(k)}"${i ? '' : ' checked'}><span><b>${esc(AGENT_NAME[k] || k)}</b><small>${esc(left(k))}</small></span></label>`).join('')}</div>`, extraLabel: '로컬 AI 추천 보기', okLabel: '이 AI로' });
    document.removeEventListener('change', on); if (r === 'extra') return openLocal(); if (r === 'ok') await moveTo(pick);
  }
  const openLocal = () => LocalSetup.open({ use: (id) => moveTo('local', id) });
  /** 그 AI 로 바꾼다 — 첫 화면이면 고르기만, 대화 중이면 「조합 바꾸기」와 같은 길(확인 창 포함)로 넘긴다 */
  async function moveTo(agent, model) {
    if (Settings.isOpen()) Settings.hide();
    const s = cur(), before = sel.agent; if (s && setupMode !== 'switch' && s.agent === agent && (!model || s.model === model)) return void ta.focus();
    if (s) setupMode = 'switch';
    sel.agent = agent; if (model) sel.model[agent] = model; saveSel(); renderSetup();
    if (s) { await $('#setup-apply').onclick(); if (setupMode === 'switch') { setupMode = 'new'; sel.agent = before; saveSel(); renderSetup(); } } // 그만두었거나 실패
    ta.focus();
  }
  ta.addEventListener('input', autoGrow);
  Drafts.init({ textarea: ta, files: attachments, profile: () => Profile.me()?.id || '', onLoad: () => { autoGrow(); renderAttach(); try { History.reset(); } catch {} } });
  function autoGrow() { if (Ask.isBig()) { ta.style.height = Ask.height() + 'px'; return; } ta.style.height = 'auto'; ta.style.height = Math.min(190, ta.scrollHeight) + 'px'; }
  // 고른 글로 묻기 · 질문 고쳐 다시 묻기 · 입력창 크게(P18 11차, app/ask.js)
  Ask.init({ textarea: ta, grow: autoGrow, key: () => Drafts.key(), can: () => mode === 'chat' && ![Dialog, Zoom, Gather, AnswerPic, Safe, Settings, Search, Keeps, Trash, Keys, Palette, Compare, Tutorial, FolderPicker].some((x) => x.isOpen()),
    attach: (paths) => { for (const p of paths) if (!attachments.some((a) => a.path === p)) attachments.push({ name: p.split(/[\\/]/).pop(), path: p }); renderAttach(); Drafts.stash(); },
    note: (t) => Notify.push({ title: t, sub: '', status: 'idle', force: true }) });
  Transcript.useAgain(Ask.again);
  async function submit() {
    let typed = ta.value.replace(/\r\n/g, '\n').trim();
    let text = withAttachments(typed); if (!text.trim()) return;
    const btn = $('#btn-send'); if (btn.disabled) return;
    const s = cur(), draftKey = Drafts.key(); // 보내는 사이 다른 대화로 옮겨도 그 대화의 글을 지우지 않게
    let line = s && (s.status === 'busy' || Queue.running(s.id)); // 답하는 중이면 줄에 세운다(13차)
    const who = s?.agent || currentSel().agent; if (!line && !(await shareGate([who], { move: who }))) { ta.focus(); return; }
    // 개인정보 확인(P18 2026-11-24 사용자 선택 4번): 글만 이 화면에서 검사, 막지 않고 고르게 — 가린 글은 요청문·이력 모두 가린 채로
    if (Settings.get().privacyCheck !== false && (s?.agent || currentSel().agent) !== 'local') { // 로컬 AI 는 이 컴퓨터 밖으로 나가지 않는다
      btn.disabled = true; let safe; const busyTip = setTimeout(() => { $('#attach-list').insertAdjacentHTML('beforeend', '<span class="attach" id="pv-busy">첨부 살피는 중…</span>'); }, attachments.length ? 400 : 1e9);
      try { safe = await PrivacyCheck.checkAll(typed, attachments.slice()); } catch (e) { Dialog.alert(e.message); return; } finally { clearTimeout(busyTip); $('#pv-busy')?.remove(); btn.disabled = false; }
      if (safe == null) { ta.focus(); return; }
      typed = safe.text; text = safe.paths.length ? `${typed}\n\n[첨부 파일]\n${safe.paths.join('\n')}` : typed;
      if (cur()?.id !== s?.id) return; // 확인하는 사이 다른 대화로 옮겼으면 보내지 않는다
    }
    if (Settings.get().sendUndo === true && !line && (s || folder)) { // 보내기 취소(14차): 기다리는 사이 무엇이든 바뀌면 보내지 않는다
      const mark = () => JSON.stringify([current, ta.value, attachments.map((a) => a.path), s ? '' : [folder?.path, currentSel()]]), was = mark();
      btn.disabled = true; let go; try { go = await SendUndo.wait(); } finally { btn.disabled = false; } if (!go || mark() !== was) return;
      line = s && (cur().status === 'busy' || Queue.running(s.id));
    }
    // 같은 폴더에서 다른 AI 가 일하는 중(16차): 끝나면 시작 · 연습 폴더 · 그냥 하기
    let how = 'go'; if (!line && (s || folder)) {
      btn.disabled = true; try { how = await Flow.gate(s, s?.cwd || folder.path, { ...Safe.extra(s), agent: who }); } finally { btn.disabled = false; } if (!how) { ta.focus(); return; } if (cur()?.id !== s?.id) return;
      if (how === 'practice') Safe.setPractice(true); line = s && (cur().status === 'busy' || Queue.running(s.id)); if (line) how = 'go';
    }
    try {
      btn.disabled = true; btn.classList.add('busy');
      History.push(typed);
      if (line) { if (!Queue.add(s.id, text)) throw new Error('다음 질문은 20개까지 세울 수 있어요.'); }
      else if (s && how === 'wait') { await Flow.wait(s, { text, ...Safe.extra(s) }); Safe.sent(s); }
      else if (s) {
        const sent = await api('POST', `/api/sessions/${s.id}/send`, { text, ...Safe.extra(s) }); Safe.sent(s);
        if (cur()?.id === s.id) { Transcript.markNew(null); Transcript.pend(text); } // 터미널처럼 보낸 즉시 요청문 + "요청 전달 중"을 그린다(기록파일을 기다리지 않음)
        // 끝난 대화였으면 데몬이 다시 열며 보냈다(P18) — 조용히 지나가지 않고 한 줄 알린다
        if (sent?.resumed) Notify.push({ title: '끝난 대화를 다시 열었어요', sub: '보낸 글이 첫 요청으로 들어갑니다. 여는 데 몇 초 걸려요.', status: 'idle', force: true });
      } else {
        if (!folder) { FolderPicker.show(); return; }
        const c = currentSel();
        const ask = { cwd: folder.path, agent: c.agent, model: c.model, expectModel: expectOf(c), effort: c.effort, permission: c.permission, approval: c.approval, sandbox: c.sandbox, mode: c.mode, prompt: text, ...Safe.extra(null) };
        if (how === 'wait') { await Flow.wait(null, ask); Safe.sent(null); }
        else { const rec = await api('POST', '/api/sessions', ask); Safe.sent(null);
        Drafts.sent(draftKey);
        select(rec.id);
        Transcript.prime(text); } // 기록파일이 생기기 전에도 요청문 + "세션 여는 중"을 바로 보여 준다(멈춘 것처럼 보이지 않게)
      }
      Drafts.sent(draftKey); Ask.setBig(false); autoGrow();
      setTimeout(() => LocalUse.refresh(true), 4000);
    } catch (e) { Dialog.alert(e.message); }
    finally { btn.disabled = false; btn.classList.remove('busy'); }
  }
  $('#btn-send').onclick = submit;
  // ---------- 계정 공유(한 구독 계정을 여럿이 나눠 쓰기) · 이 PC 사용량(P18) ----------
  // 머리줄 칩 = 「계정 공유 · 혼자 사용」 / 「계정 공유 · 4명 · 내 몫 18% / 25%」(지금 고른 에이전트의 주간 몫, 계정 사용률 ÷ N —
  // 데몬 share.mjs 가 이 PC 가 일하는 동안 늘어난 사용률을 쌓음). 몫의 80% 부터 노랑, 넘으면 빨강. 1분마다.
  // 2026-11-20 사용자 요청 「잘 안 보임 · 말풍선」: 칩을 누르면 작은 창(사람 수 －/＋ · 내 몫 막대 · 설명 말풍선), 설정은 계정·보안 「계정 공유」.
  const LocalUse = (() => {
    let last = null, share = null;
    const fmt = (t) => t >= 1e6 ? (t / 1e6).toFixed(1) + 'M' : t >= 1e3 ? Math.round(t / 1e3) + 'K' : String(t);
    const P = (v) => `${Math.round((v || 0) * 100)}%`;
    const people = () => Math.max(1, Number(Settings.get().sharePeople) || 1);
    const agentNow = () => cur()?.agent || sel?.agent || 'claude';
    /** 그 에이전트 계정에서 내 몫을 넘었나 → { over, week, h5, quota } (사람 수 1 이거나 측정값 없으면 over=false) */
    function status(agent = agentNow()) {
      const s = share?.[ShareJudge.provider(agent)]; return { ...ShareJudge.judge(s, people()), s };
    }
    // 80%·다 씀을 넘는 순간 한 번 알린다(일하는 도중에도). 내려가면(새 주·새 5시간) 다시 알릴 수 있게 지운다.
    const TOLD = 'iris.share.told';
    function tell() {
      if (!share || window.__cap) return;
      let told = {}; try { told = JSON.parse(localStorage.getItem(TOLD) || '{}') || {}; } catch {}
      for (const agent of ['claude', 'codex']) {
        const j = status(agent), level = !j.s ? 0 : j.over ? (j.why === 'week' ? 3 : 2) : j.near ? 1 : 0, was = told[agent] || 0; if (level === was) continue;
        told[agent] = level; if (level < was) continue;
        const name = AGENT_NAME[agent], stop = Settings.get().shareStop !== false;
        if (level === 1) Notify.external({ title: `${name} 내 몫이 얼마 안 남았어요`, sub: `${P(j.quota)} 가운데 ${P(Math.max(j.week, j.h5))}를 썼어요. 큰 일은 나눠서 맡겨 주세요.`, status: 'attention', force: true });
        else Notify.external({ title: `${name} ${level === 3 ? '이번 주' : '5시간'} 내 몫을 다 썼어요`, sub: `${ShareJudge.again(j)}${stop ? ' 하던 일은 끝까지 마쳐요.' : ''}`, status: 'attention', force: true });
      }
      try { localStorage.setItem(TOLD, JSON.stringify(told)); } catch {}
    }
    /** 입력창 위 띠: 지금 고른 AI 의 내 몫이 얼마 안 남았거나 다 썼을 때 */
    function band(st) {
      const el = $('#share-band'); if (!el) return;
      el.hidden = !(st.over || st.near); if (el.hidden) { el.innerHTML = ''; return; }
      el.classList.toggle('over', st.over);
      const html = st.over ? `<span><b>${st.why === 'h5' ? '5시간' : '이번 주'} 내 몫을 다 썼어요</b><small>${esc(ShareJudge.again(st))}</small></span><button type="button" class="text-btn outline" data-share="move">다른 AI로 이어 하기</button>`
        : `<span><b>내 몫이 얼마 안 남았어요</b><small>${P(st.quota)} 가운데 ${P(Math.max(st.week, st.h5))}를 썼어요.</small></span>`;
      if (el.innerHTML !== html) el.innerHTML = html; // 같은 글을 다시 읽어 주지 않게
    }
    $('#share-band')?.addEventListener('click', (e) => { if (e.target.closest('[data-share=move]')) shareMove(agentNow()); });
    const ICON = '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><circle cx="9" cy="8" r="3.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="17" cy="9" r="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M15.5 14.2c2.6-.3 4.6 1.3 5 4.3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
    function draw() {
      const el = $('#local-usage'); if (!el || !last) return;
      const n = people(), st = status();
      el.hidden = false; band(st);
      el.classList.remove('over', 'near');
      el.classList.toggle('shared', n >= 2);
      let txt;
      if (n >= 2 && st.s) { txt = st.over ? `${n}명 · 내 몫을 다 썼어요` : `${n}명 · 내 몫 ${P(st.week)} / ${P(st.quota)}`; el.classList.toggle('over', st.over); el.classList.toggle('near', !st.over && st.near); }
      else txt = n >= 2 ? `${n}명 · 측정 준비 중` : '혼자 사용';
      el.innerHTML = `${ICON}<b>계정 공유</b><span>${esc(txt)}</span>`;
      // 입력창 위 배지(같은 값을 짧게): 나눠 쓰면 「내 몫 18% / 25%」, 혼자면 「오늘 N번」
      const dk = $('#dock-usage');
      if (dk) { dk.hidden = false; dk.className = `dock-usage${el.classList.contains('over') ? ' over' : el.classList.contains('near') ? ' near' : ''}`;
        dk.innerHTML = `${ICON}<span>${esc(n >= 2 ? (st.s ? (st.over ? '내 몫을 다 썼어요' : `내 몫 ${P(st.week)} / ${P(st.quota)}`) : `${n}명 · 측정 준비 중`) : `오늘 ${last.today.requests}번`)}</span>`; }
      if (TeamPop.isOpen()) TeamPop.render();
    }
    async function refresh(force) {
      try { last = await (await fetch('/api/usage/local' + (force ? '?force=1' : ''))).json(); } catch {}
      try { share = await (await fetch('/api/usage/share')).json(); } catch {}
      draw(); tell();
    }
    refresh(); setInterval(refresh, 60000);
    document.addEventListener('iris:cfg-change', draw);
    document.addEventListener('iris:share-refresh', () => refresh());
    let seen = ''; document.addEventListener('iris:agent', () => { const a = agentNow(); if (a !== seen) { seen = a; draw(); } }); // 대화·AI 를 바꾸면 그 AI 의 몫으로
    return { refresh, draw, status, people, P, fmt, data: () => ({ last, share }) };
  })();

  // 「계정 공유」 작은 창 — 칩 아래에 뜬다. 바깥 누르기·Esc(onEscape 맨 앞)로 닫힘.
  const TeamPop = (() => {
    let box = null;
    const isOpen = () => !!box && !box.hidden;
    const bar = (label, mine, quota, account, tip) => {
      const w = Math.min(100, Math.round((mine || 0) / (quota || 1) * 100)), cls = (mine || 0) >= quota ? 'over' : (mine || 0) >= quota * 0.8 ? 'near' : '';
      return `<div class="tp-bar"><div class="tp-bar-h"><span>${label} <i class="tip-i" tabindex="0" data-tip="${esc(tip)}">i</i></span><b>${LocalUse.P(mine)} / ${LocalUse.P(quota)}</b></div>
        <div class="tp-track"><i class="${cls}" style="width:${w}%"></i></div><small>계정 전체 ${LocalUse.P(account)} 사용</small></div>`;
    };
    function render() {
      if (!box) return;
      const n = LocalUse.people(), { last, share } = LocalUse.data(), q = 1 / n;
      const acct = (name, key) => { const s = share?.[key]; if (!s) return ''; const j = ShareJudge.judge(s, n); return `<div class="tp-acct"><div class="tp-acct-h">${name}</div>
        ${bar('주간 내 몫', j.week, q, s.accountWeek, `이번 주 이 PC가 쓴 양이에요. 한 사람 몫(한도의 ${LocalUse.P(q)})과 견줘요. 매주 한도가 새로 시작되면 0부터예요.`)}
        ${bar('5시간 내 몫', j.h5, q, s.account5h, '최근 5시간 동안 이 PC가 쓴 양이에요. 5시간 한도도 사람 수로 똑같이 나눠요.')}${j.over ? `<p class="tp-done">내 몫을 다 썼어요. ${esc(ShareJudge.again(j))}</p>` : ''}</div>`; };
      const body = n >= 2
        ? ((share?.anthropic || share?.codex) ? acct('Claude 계정', 'anthropic') + acct('Codex 계정', 'codex')
          : `<p class="tp-note">아직 잴 값이 없어요. 계정 대시보드(중계기)가 돌아가는 PC에서 AI에게 일을 시키면 몇 분 안에 채워져요. <i class="tip-i" tabindex="0" data-tip="내 몫은 계정 대시보드가 알려 주는 계정 사용률로 계산해요. 대시보드가 없는 PC에서는 잴 수 없어서 오늘 요청 횟수만 보여요.">i</i></p>`)
        : '<p class="tp-note">지금은 혼자 쓰는 계정으로 되어 있어요. 구독 계정을 다른 선생님과 함께 쓰면 사람 수를 올려 주세요. 한도를 사람 수로 나눈 만큼이 「내 몫」이 돼요.</p>';
      box.innerHTML = `<div class="tp-head"><b>계정 공유</b> <i class="tip-i" tabindex="0" data-tip="구독 계정 하나를 여럿이 쓸 때, 한도를 사람 수로 나눠 한 사람 몫을 정해요. 몫을 다 쓰면 보내기를 멈춰요 — 급하면 「이번만 더 쓰기」로 보낼 수 있어요. 설정에서 묻기만 하게 바꿀 수 있어요.">i</i></div>
        <div class="tp-people"><span>이 계정을 쓰는 사람</span><div class="tp-step"><button type="button" data-tp="-" aria-label="한 명 줄이기">－</button><b>${n}명</b><button type="button" data-tp="+" aria-label="한 명 늘리기">＋</button></div></div>
        <div class="tp-quota">${n >= 2 ? `한 사람 몫 = 한도의 <b>${LocalUse.P(q)}</b>` : '혼자 사용 — 몫을 세지 않아요'}</div>
        ${body}
        <div class="tp-today">이 PC 오늘 요청 ${last?.today?.requests ?? 0}번 · ${LocalUse.fmt(last?.today?.tokens || 0)} 토큰 · 이번 주 ${last?.week?.requests ?? 0}번</div>
        <div class="tp-foot"><button type="button" class="text-btn outline" data-tp="more">자세히(설정)</button></div>`;
    }
    let anchor = null;
    function open(at) {
      anchor = at || $('#local-usage');
      if (!box) {
        box = document.createElement('div'); box.id = 'team-pop'; box.className = 'team-pop'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', '계정 공유');
        document.body.appendChild(box);
        box.addEventListener('click', (e) => {
          const b = e.target.closest('[data-tp]'); if (!b) return;
          if (b.dataset.tp === 'more') { close(); Settings.show('account'); setTimeout(() => $('.st-team')?.scrollIntoView({ block: 'center' }), 80); return; }
          Settings.setSharePeople(LocalUse.people() + (b.dataset.tp === '+' ? 1 : -1)); render();
        });
      }
      render(); box.hidden = false;
      const r = anchor.getBoundingClientRect(), up = r.bottom + box.offsetHeight + 16 > window.innerHeight; // 입력창 쪽 배지면 위로 연다
      box.style.top = `${Math.round(up ? r.top - box.offsetHeight - 8 : r.bottom + 8)}px`;
      box.style.left = `${Math.round(Math.max(12, Math.min(window.innerWidth - box.offsetWidth - 12, r.left + r.width / 2 - box.offsetWidth / 2)))}px`;
      anchor.setAttribute('aria-expanded', 'true'); Tip.hide();
    }
    function close() { if (!isOpen()) return false; box.hidden = true; anchor?.setAttribute('aria-expanded', 'false'); return true; }
    for (const id of ['#local-usage', '#dock-usage']) $(id)?.addEventListener('click', (e) => (isOpen() && anchor === e.currentTarget ? close() : open(e.currentTarget)));
    document.addEventListener('pointerdown', (e) => { if (isOpen() && !e.target.closest('#team-pop, #local-usage, #dock-usage')) close(); });
    return { open, close, isOpen, render };
  })();

  // 폴더 만들기 인터뷰 안내 띠(P18 2026-11-20 「스킵해도 나중에 다시」): 내 작업 폴더(R)가 없고 첫 화면일 때만. × = 다시 안 뜸.
  const IvHint = (() => {
    const KEY = 'iris.ivHint.off'; let hasRoles = true;
    const off = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
    function sync() { const el = $('#iv-hint'); if (el) el.hidden = hasRoles || off() || !!current || Tutorial.isOpen(); }
    async function check() { try { const r = await (await fetch('/api/tutorial/existing')).json(); hasRoles = !!r?.roles?.length; } catch { hasRoles = true; } sync(); }
    $('#iv-hint')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-iv]'); if (!b) return;
      if (b.dataset.iv === 'go') return Tutorial.interview();
      try { localStorage.setItem(KEY, '1'); } catch {} Tip.hide(); sync();
    });
    check(); setInterval(check, 120000);
    return { sync, check };
  })();

  // 말풍선 — data-tip 이 있는 것에 마우스를 올리거나(바로) 키보드로 고르면 뜬다. 창 가장자리에서 넘치지 않게 위·아래를 고른다.
  const Tip = (() => {
    const el = document.createElement('div'); el.className = 'tip-bubble'; el.setAttribute('role', 'tooltip'); el.hidden = true; document.body.appendChild(el);
    let curT = null;
    function show(t) {
      const text = t?.getAttribute('data-tip'); if (!text) return;
      curT = t; el.textContent = text; el.hidden = false;
      const r = t.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
      const below = r.top < h + 16;
      el.classList.toggle('below', below);
      el.style.left = `${Math.round(Math.max(10, Math.min(window.innerWidth - w - 10, r.left + r.width / 2 - w / 2)))}px`;
      el.style.top = `${Math.round(below ? r.bottom + 10 : r.top - h - 10)}px`;
      el.style.setProperty('--ax', `${Math.round(r.left + r.width / 2 - parseFloat(el.style.left))}px`);
    }
    function hide() { el.hidden = true; curT = null; }
    document.addEventListener('mouseover', (e) => { const t = e.target.closest?.('[data-tip]'); if (t && t !== curT) show(t); else if (!t && curT) hide(); });
    document.addEventListener('focusin', (e) => { const t = e.target.closest?.('[data-tip]'); if (t) show(t); });
    document.addEventListener('focusout', hide);
    document.addEventListener('scroll', hide, true);
    return { show, hide };
  })();
  function interrupt() { const s = cur(); if (!s || s.status !== 'busy') return; Queue.hold(s.id); send({ type: 'input', id: s.id, data: '\x1b' }); }
  document.addEventListener('click', (e) => { if (e.target.closest('.stop-btn')) interrupt(); });

  // ---------- 입력 이력(터미널의 ↑/↓처럼) — 보낸 요청문을 기억해 ↑로 되부른다(2026-09-10) ----------
  // 저장: localStorage 'iris.history' 최근 200개(연속 중복 제외). ↑ = 캐럿이 첫 줄에 있을 때 이전 요청문, ↓ = 마지막 줄에서 다음(끝까지 가면 쓰던 글 복원).
  const History = (() => {
    const KEY = 'iris.history', MAX = 200; let list = []; let idx = -1, draft = '';
    try { list = JSON.parse(localStorage.getItem(KEY) || '[]'); if (!Array.isArray(list)) list = []; } catch { list = []; }
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch {} };
    const put = (v) => { ta.value = v; ta.selectionStart = ta.selectionEnd = v.length; autoGrow(); };
    return {
      push(text) { if (!text) return; if (list[list.length - 1] !== text) { list.push(text); if (list.length > MAX) list = list.slice(-MAX); save(); } idx = -1; },
      reset() { idx = -1; },
      up() { if (!list.length) return false; if (idx === -1) { draft = ta.value; idx = list.length; } if (idx === 0) return true; idx -= 1; put(list[idx]); return true; },
      down() { if (idx === -1) return false; idx += 1; if (idx >= list.length) { idx = -1; put(draft); } else put(list[idx]); return true; },
      list: () => list.slice(),
    };
  })();
  ta.addEventListener('input', () => History.reset());
  // Enter = 보내기 · Ctrl+Enter / Shift+Enter = 줄바꿈 · ↑/↓ = 이력 · 한글 조합 중 키는 무시
  ta.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'ArrowUp' && !e.altKey && !e.ctrlKey && !e.shiftKey) { if (ta.value.slice(0, ta.selectionStart).includes('\n')) return; if (History.up()) e.preventDefault(); return; }
    if (e.key === 'ArrowDown' && !e.altKey && !e.ctrlKey && !e.shiftKey) { if (ta.value.slice(ta.selectionEnd).includes('\n')) return; if (History.down()) e.preventDefault(); return; }
    if (e.key !== 'Enter') return;
    if (e.ctrlKey || e.shiftKey) { e.preventDefault(); const p = ta.selectionStart, q = ta.selectionEnd; ta.value = ta.value.slice(0, p) + '\n' + ta.value.slice(q); ta.selectionStart = ta.selectionEnd = p + 1; autoGrow(); return; }
    e.preventDefault(); submit();
  });

  // ---------- 세션 닫기 · 전부 종료 · 레일 · 단축키 ----------
  $('#btn-close').onclick = async () => {
    const s = cur(); if (!s) return;
    const alive = !(s.status === 'dead' || s.status === 'exited');
    if (alive && !(await Dialog.confirm(`${shortPath(s.cwd)} 세션(${label(s)})을 종료할까요? PID ${s.pid} 트리만 종료됩니다.`, { okLabel: '종료', danger: true }))) return;
    try { const j = alive ? await api('DELETE', `/api/sessions/${s.id}`) : await api('POST', `/api/sessions/${s.id}/forget`); goHome(); Trash.offer([j.trash], `「${s.title || shortPath(s.cwd)}」 대화를 ${alive ? '끝내고 목록에서 지웠어요' : '지웠어요'}`); } catch (e) { Dialog.alert(e.message); }
  };
  $('#btn-forget').onclick = () => $('#btn-close').click();
  // 죽은 카드 그 자리에서 재개(v2.42): 데몬이 같은 세션 id로 --resume / codex resume 을 띄운다. 세션 id를 모르는 카드(첫 메시지 전)는 데몬이 400으로 거절.
  $('#btn-resume').onclick = async () => {
    const s = cur(); if (!s) return; const btn = $('#btn-resume'); btn.disabled = true;
    try { await api('POST', `/api/sessions/${s.id}/resume`, {}); } catch (e) { Dialog.alert(e.message); } finally { btn.disabled = false; }
  };
  $('#btn-copy-resume').onclick = () => { const t = cur()?.resumeCmd; if (t) navigator.clipboard?.writeText(t); };
  $('#btn-home').onclick = goHome;
  // 전부 종료(v2.97): ⏻·창 ×·트레이가 같은 절차 — Electron 이면 메인의 quitAll() 한 길, 브라우저 모드면 여기서 같은 API(?wait=1)를 부른다.
  const liveSessions = () => sessions.filter(s => !['dead', 'exited', 'orphan'].includes(s.status));
  const workingSessions = () => sessions.filter(s => ['busy', 'attention', 'delegated', 'waiting'].includes(viewStatus(s)));
  function showQuitting(text) {
    let el = $('#quitting');
    if (!el) { el = document.createElement('div'); el.id = 'quitting'; el.className = 'dlg quitting'; el.innerHTML = '<div class="dlg-box" role="alertdialog" aria-live="polite"><div class="dlg-title">IRIS 종료</div><div id="quitting-msg" class="dlg-msg"></div></div>'; document.body.appendChild(el); }
    $('#quitting-msg').textContent = text || `세션 ${liveSessions().length}개와 그 세션이 띄운 로컬 MCP 를 끝내고 확인하는 중입니다…\n끝나면 창이 닫힙니다.`;
    el.hidden = false;
  }
  const hideQuitting = () => { const el = $('#quitting'); if (el) el.hidden = true; };
  async function quitAll() {
    if (window.irisHost?.quitAll) { showQuitting(); return window.irisHost.quitAll(); }
    showQuitting();
    try {
      const r = await api('POST', '/api/shutdown?wait=1');
      const rep = r.report || {};
      showQuitting(rep.ok ? 'IRIS 를 종료했습니다. 이 탭을 닫아도 됩니다.'
        : `IRIS 를 종료했지만 일부를 확인하지 못했습니다.\n${(rep.survivors || []).map(p => `· PID ${p.pid} ${p.name || ''}`).join('\n')}${rep.verified === false ? '\n· 세션 아래 프로그램(MCP)까지 확인하지 못했습니다.' : ''}\n자세한 기록: state\\shutdown-report.json`);
    } catch (e) { showQuitting(`종료 결과를 받지 못했습니다(${e.message}). 세션이 아직 실행 중일 수 있습니다.`); }
  }
  $('#btn-shutdown').onclick = async () => { if (!(await Dialog.confirm(`세션 ${liveSessions().length}개와 그 세션이 띄운 로컬 MCP 를 끝내고 IRIS 를 종료할까요?\n대화 기록은 남고, 다음에 카드에서 「↻ 여기서 재개」로 이어 갈 수 있습니다.`, { okLabel: '전부 종료', danger: true }))) return; quitAll(); };
  // 창 × (Electron): 작업 중인 세션이 있을 때만 묻는다 — 대기 중 세션뿐이면 바로 닫는다(닫을 때마다 확인 창을 늘리지 않음)
  window.irisHost?.onCloseRequest?.(async () => {
    const w = workingSessions(); if (!w.length) return true;
    return Dialog.confirm(`작업 중인 세션 ${w.length}개가 있습니다.\n창을 닫으면 IRIS 의 모든 세션과 그 세션이 띄운 로컬 MCP 가 종료됩니다. 대화 기록은 남습니다.\n(세션을 살려 두려면 최소화하세요)`, { okLabel: '닫고 종료', danger: true });
  });
  window.irisHost?.onQuitting?.(() => showQuitting());
  window.irisHost?.onQuitCancel?.(() => hideQuitting());
  $('#btn-rail').onclick = () => { railAutoHidden = false; $('#app').classList.toggle('rail-hidden'); };   // 사용자가 직접 누르면 그 뜻을 존중(서랍 닫을 때 되돌리지 않음)
  // 작업목록 너비: 오른쪽 가장자리를 끌어 조절(180~560px), localStorage 'iris.railW'. 두 번 클릭 = 기본값(248). 접힌 상태에서는 끌지 않는다.
  (() => {
    const app = $('#app'), grip = $('#rail-resize'); if (!grip) return;
    const RAIL_MIN = 180, RAIL_MAX = 560, RAIL_DEF = 248;
    const apply = (w) => { app.style.setProperty('--rail-w', `${w}px`); };
    try { const w = Number(localStorage.getItem('iris.railW')); if (w >= RAIL_MIN && w <= RAIL_MAX) apply(w); } catch {}
    grip.onpointerdown = (e) => {
      if (app.classList.contains('rail-hidden') || e.button !== 0) return;
      e.preventDefault(); grip.setPointerCapture(e.pointerId); app.classList.add('resizing');
      const startX = e.clientX, startW = $('#rail').getBoundingClientRect().width; let w = startW;
      const move = (ev) => { w = Math.max(RAIL_MIN, Math.min(RAIL_MAX, Math.round(startW + ev.clientX - startX))); apply(w); };
      const up = () => { grip.onpointermove = null; grip.onpointerup = grip.onpointercancel = null; app.classList.remove('resizing'); try { localStorage.setItem('iris.railW', String(w)); } catch {} }; // 터미널 크기는 #term-wrap의 ResizeObserver가 맞춘다
      grip.onpointermove = move; grip.onpointerup = grip.onpointercancel = up;
    };
    grip.ondblclick = () => { apply(RAIL_DEF); try { localStorage.setItem('iris.railW', String(RAIL_DEF)); } catch {} };
  })();
  document.addEventListener('keydown', (e) => {
    // 확인 카드(v2.43): 대화 보기에서 카드가 떠 있고 입력창이 비어 있으면 숫자·y·n 한 글자 = 그 선택지(터미널과 같은 키)
    if (mode === 'chat' && !Settings.isOpen() && !FolderPicker.isOpen() && Approval.handleKey(e)) return;
    if (e.ctrlKey && e.key.toLowerCase() === 'n') { e.preventDefault(); goHome(); FolderPicker.show(); }
    if (e.ctrlKey && e.key.toLowerCase() === 'o') { e.preventDefault(); $('#btn-folder').click(); }
    if (e.ctrlKey && e.key.toLowerCase() === 'b') { e.preventDefault(); $('#btn-rail').click(); }
    if (e.ctrlKey && e.key.toLowerCase() === 'd') { e.preventDefault(); toggleDash(); }
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'm') { e.preventDefault(); const first = modules.find(x => x.catalog !== false) || modules[0]; if (first) modClick(first.name); } // 첫 카탈로그 모듈: 미설치 → 설치 확인 · 실행 중 → 서랍 · 멈춤 → 설정
    if (e.ctrlKey && !e.altKey && ['=', '+', '-', '0'].includes(e.key) && Settings.fontStep) { e.preventDefault(); Settings.fontStep(e.key === '0' ? 0 : e.key === '-' ? -10 : 10); } // 글자 크기
    if (e.ctrlKey && e.key === ',') { e.preventDefault(); Settings.isOpen() ? Settings.hide() : Settings.show(); }
    if (e.key === 'F2' && !e.ctrlKey && !e.altKey && !Settings.isOpen() && !FolderPicker.isOpen() && renameCurrentByKey()) { e.preventDefault(); return; }
    if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'm' && mode !== 'term') { e.preventDefault(); Voice.toggle(); }
    // Esc: 페이지 keydown(초점이 페이지 안일 때)과 Electron 메인의 before-input-event 중계(초점이 미리보기 iframe 안이라
    // keydown이 이 문서에 오지 않을 때) 두 길로 들어온다 → 한 함수(onEscape)로 처리, 같은 키를 두 번 처리하지 않게 300ms 가드.
    // e.code 도 보는 이유: 한글 IME가 키를 가로채면 e.key가 'Process'로 올 수 있다.
    if (e.key === 'Escape' || e.code === 'Escape') { e.preventDefault(); onEscape(); return; }
    if (e.ctrlKey && e.key.toLowerCase() === 't' && current) { e.preventDefault(); setMode(mode === 'term' ? 'chat' : 'term'); }
    if (e.ctrlKey && /^[1-9]$/.test(e.key)) { const s = sessions.filter((x) => !x.pinned && !Later.due(x))[Number(e.key) - 1]; if (s) { e.preventDefault(); select(s.id); } }
  });
  let lastEscAt = 0;
  function onEscape() {
    if (!Dialog.ownsEscape() && !Zoom.isOpen() && SendUndo.cancel()) { lastEscAt = Date.now(); return; } // 보내기 기다리는 중 = 취소만(14차)
    if (!Dialog.ownsEscape() && Zoom.close()) { lastEscAt = Date.now(); return; } // 크게 본 그림 = 닫기만(두 길로 온 같은 Esc 는 한 번으로)
    if (!Dialog.ownsEscape() && LocalSetup.close()) return;
    const now = Date.now(); if (now - lastEscAt < 300) return; lastEscAt = now;
    if (renaming) { renaming.cancel(); return; }      // 이름 고치는 중 Esc = 고치기 취소만(작업 중단 아님, v2.85)
    if (Dialog.ownsEscape()) return;                   // 확인 창을 닫는 Esc 는 그 창의 것(작업 중단으로 새지 않게, P18 2026-11-24)
    if (Ask.close()) return;                           // 「이 부분 묻기」 단추 = 감추기만(중단 아님)
    if (Watch.close()) return;                         // 지켜보기 창(17차)
    if (Safe.close()) return;                          // 바꾼 파일 창(15차)
    if (Menu.close()) return;                          // ⋯ · 첨부 작은 메뉴
    if (Templates.close() || ChatExport.close()) return; // 서식함 · 내보내기 작은 창
    if (Palette.close() || Keys.close()) return;       // 빠른 찾기(Ctrl+K) · 단축키(Ctrl+/)
    if (Compare.isOpen()) { Compare.close(); return; } // 두 AI 견주기 = 닫기만(대화는 계속)
    if (Gather.close() || AnswerPic.close()) return;   // 링크와 그림 · 답을 그림으로(14차)
    if (Keeps.close() || Trash.close()) return;        // 모아 둔 답 · 최근 지운 대화
    if (Search.close()) return;                        // 지난 대화 검색 = 닫기만
    if (!Settings.isOpen() && Find.close()) return;    // 대화 안에서 찾기 = 닫기만(중단 아님)
    if (DocView.escape()) return;                      // 슬라이드 전체 화면 = Esc 로 닫기만(작업 중단 아님, P18 2026-11-24)
    if (RowMenu.close()) return;                       // 줄 메뉴(⋯)가 떠 있으면 Esc = 메뉴만 닫기(P18 2026-11-19)
    if (Memo.escape()) return;                         // 메모를 쓰던 중이면 Esc = 메모에서 나오기만(13차)
    if (TeamPop.close()) return;                       // 「계정 공유」 작은 창이 떠 있으면 Esc = 창만 닫기(P18 2026-11-20)
    if (Tutorial.isOpen()) { Tutorial.back(); return; } // 튜토리얼 위에서 Esc = 그 안의 한 단계 뒤로만(크게 보기 닫기·역할 다시 고르기) — 작업 중단으로 새지 않는다(v2.90 → v2.93)
    if (Voice.cancel()) return;                       // 🎤 녹음 중 Esc = 녹음 버림
    if (Settings.isOpen() && window.OntologyView?.back?.()) return; // 온톨로지에서 역할을 골랐거나 검색 중이면 Esc = 한 단계 뒤로만(서랍은 그대로, v2.91)
    if (Settings.isOpen()) { Settings.hide(); return; }
    if (MemGauge.isOpen()) { MemGauge.close(); return; } // 메모리 계기판 펼침 = Esc 로 닫기만(중단 아님)
    if (!$('#dash').hidden) { closeDrawer(); return; }
    if (SubPanel.isOpen()) { SubPanel.close(); ta.focus(); return; } // 보조 작업 서랍이 열려 있으면 Esc = 서랍만 닫힘(중단 아님)
    if (!$('#cam').hidden) { camStop(); return; }
    if (FolderPicker.isOpen()) { FolderPicker.hide(); return; }
    if (setupMode === 'switch') { setupMode = 'new'; renderSetup(); return; }
    if (Ask.setBig(false)) return;                     // 크게 펼친 입력창 = 작게만(중단은 한 번 더)
    // 확인 카드가 떠 있으면 Esc = 터미널과 같게 취소 키(ESC)를 그 세션에 보낸다(v2.43)
    if (mode === 'chat' && Approval.isOpen() && Approval.choose('\x1b')) { ta.focus(); return; }
    // 대화 화면에서도 터미널처럼 Esc = 진행 중인 작업 중단(작업 중인 세션에만 ESC 키를 보낸다). 터미널 화면은 xterm이 직접 보낸다.
    if (mode === 'chat' && cur()?.status === 'busy') { interrupt(); ta.focus(); return; }
    ta.focus();
  }
  // Electron 창: 메인이 잡은 Esc(초점이 어느 프레임에 있든)를 받는다. 브라우저 모드(irisHost 없음)면 keydown 한 길만.
  window.irisHost?.onEscape?.(() => { if (mode === 'term') return; onEscape(); });
  // 미리보기 iframe(PDF 뷰어 등)이 막 삽입되며 초점을 가져가면 입력창으로 되돌린다(삽입 4초 안에만 — 사용자가 직접 누른 미리보기는 그대로).
  window.addEventListener('blur', () => setTimeout(() => {
    const a = document.activeElement; if (!a || a.tagName !== 'IFRAME' || !a.closest('#chat, #canvas')) return; // 캔버스 미리보기도(P18 2026-11-24)
    const born = Number(a.dataset.born || 0); if (born && Date.now() - born < 4000) ta.focus();
  }, 0));

  // ---------- 꾸미기 설정 + 사용량 배터리 (app/settings.js) ----------
  Settings.init({ calm: () => !liveSessions().length && !ta.value.trim() && !attachments.length && !Dialog.isOpen() && !Tutorial.isOpen(), liveCount: () => liveSessions().length, sessionCount: () => sessions.length, onShow: () => { closeDrawer(); Mini.set(false); } }); // 서랍은 한 번에 하나 — 설정을 열면 대시보드·모듈 서랍은 닫는다
  // ---------- 작업 완료 알림(app/notify.js, 2026-09-11): 데몬 status(done) → 오른쪽 아래 작은 알림(+창이 뒤면 OS 알림). 누르면 그 세션으로. ----------
  MemGauge.init({ notify: (n) => Notify.push(n), pick: (id) => { if (sessions.some(s => s.id === id)) select(id); } }); // 메모리 계기판(v2.78)
  Notify.init({ onPick: (id) => { if (String(id).startsWith('mod:')) { openModule(String(id).split(':')[1]); return; } if (sessions.some(s => s.id === id)) select(id); }, current: () => current, enabled: () => Settings.get().notifyDone !== false, osEnabled: () => Settings.get().notifyOs !== false, quiet: () => Settings.get(), ring: (force) => Chime.play(Settings.get().sound, Settings.get().soundVol, force), known: (id) => sessions.some(s => s.id === id) });
  // ---------- 보조 작업(서브에이전트) 칩·서랍(app/subagents.js, 2026-09-11): 목록이 바뀌면 작업목록의 ⁺N을 다시 그린다 ----------
  // v2.40: 실행 중인 보조 수가 바뀌면 겉보기 상태(보조 작업 중)도 바뀌고, 보류해 둔 완료 알림의 해소 여부를 Notify가 판단한다.
  Approval.init({ send, current: () => current, onTerm: () => setMode('term') }); // 확인 카드(v2.43)
  // 인수 안내 카드(설치 패키지 v2, Task 21): 메신저 안내 카드는 그 모듈 서랍을 함께 펼친다.
  Handoff.init({ onOpenModule: (name) => { if (!drawerOpenFor(`mod:${name}`)) openModule(name); } });
  // 첫 실행 튜토리얼(v2.90): 「첫 대화 해 보기」 = 그 폴더를 고른 새 요청 화면 + 예시 문장을 채워 두기만(보내기는 사용자).
  Tutorial.init({ onFirstChat: ({ path: p, rel, name, agent, text }) => {
    if (current) goHome();
    folder = { path: p, rel, name };
    if (AGENTS[agent] && sel.agent !== agent) { sel.agent = agent; saveSel(); renderSetup(); }
    render(); const ta2 = $('#composer-text'); ta2.value = text; ta2.dispatchEvent(new Event('input', { bubbles: true })); ta2.focus(); ta2.setSelectionRange(ta2.value.length, ta2.value.length);
  } });
  Templates.init({ composer: $('#composer-text') });
  $('#st-localai').onclick = () => openLocal();
  Schedule.init({ agents: () => AGENTS, headers: () => Profile.headers(), cwd: () => cur()?.cwd || folder?.path || '', draft: () => $('#composer-text').value.trim() });
  Migrate.init({ headers: () => Profile.headers() });
  ChatExport.init({ current: () => (cur() && !cur().locked ? cur() : null), headers: () => Profile.headers() });
  const openAt = (id, i) => {
    if (!sessions.some((x) => x.id === id)) return Dialog.alert('이 대화는 목록에서 지워졌어요.');
    if (Settings.isOpen()) Settings.hide(); closeDrawer(); setMode('chat');
    if (id === current) { if (i != null) Transcript.reveal(i); return; }
    revealTo = i != null ? { id, i } : null; select(id);
  };
  Search.init({ headers: () => Profile.headers(), onPick: openAt });
  Transcript.useTail(({ low, fresh, gap }) => { const b = $('#jump'); b.hidden = low || (!fresh && gap < 160); b.classList.toggle('new', fresh > 0); b.textContent = fresh ? `새 답 ${fresh}개 ↓` : '맨 아래로 ↓'; }); $('#jump').onclick = () => { Transcript.toBottom(); ta.focus(); }; // 맨 아래로(10차)
  Trash.init({ headers: () => Profile.headers(), onBack: async (sid) => { sessions = await api('GET', '/api/sessions'); render(); if (sid) select(sid); } }); // 지운 대화 되돌리기(10차)
  Speak.init({ current: () => current }); // 답 읽어 주기(9차)
  Find.init({ current: () => current, can: () => !!current && mode === 'chat' && ![Dialog, Zoom, Gather, AnswerPic, Safe, Settings, Search, Keeps, Trash, Keys, Palette, Compare, Tutorial, FolderPicker].some((x) => x.isOpen()) }); // 대화 안에서 찾기(9차)
  Transcript.useOutline((el, it, b) => { if (it.err) return Watch.dress(el, it); Outline.dress(el, it, b); Safe.dress(el); }); Outline.init({ chat: $('#chat'), key: () => cur()?.sessionId || current }); // 긴 답의 목차와 접기(12차)
  Keys.init({ can: () => mode !== 'term' && !Dialog.isOpen() && !Tutorial.isOpen(), has: (k) => k === 'dash' ? dashEnabled : !!window.irisHost }); // 단축키 한눈에(12차)
  // 13차: 다음 질문 줄 세우기 · 이어 묻기 · 메모 · 나중에 다시 보기 · 어디서나 부르기 · 화면 찍기
  const byId = (id) => sessions.find((x) => x.id === id);
  Queue.init({ session: byId, current: () => current, subs: (id) => SubPanel.running(id), over: (s) => LocalUse.status(s.agent).over || Flow.full(s), gate: (s) => shareGate([s.agent], { move: s.agent }), focus: () => ta.focus(), change: () => { if (!renaming) render(); },
    send: async (id, text) => { const s0 = byId(id); await api('POST', `/api/sessions/${id}/send`, { text, ...(s0 ? Safe.extra(s0) : {}) }); if (s0) Safe.sent(s0); if (current === id) { Transcript.markNew(null); Transcript.pend(text); } setTimeout(() => LocalUse.refresh(true), 4000); } });
  Follow.init({ ready: () => ['idle', 'exited', 'dead'].includes(cur()?.status) && mode === 'chat' });
  // 15차: 안심하고 맡기기(app/safe.js)
  Safe.init({ current: () => cur() || null, agent: () => sel.agent, ready: () => ['idle', 'exited', 'dead'].includes(cur()?.status) && mode === 'chat', api, alert: (t) => Dialog.alert(t), confirm: (t, o) => Dialog.confirm(t, o), note: (t) => Notify.push({ title: t, sub: '', status: 'idle', force: true }), put: (t) => Ask.put(t), focus: () => ta.focus(),
    ring: (s, x) => { if (s.id === current && Unread.here()) return; const o = { id: s.id, title: '허락을 기다려요', sub: `${s.title || shortPath(s.cwd)} · ${x.title}`, status: 'attention' }; if (Settings.get().quietAsk) Notify.external({ ...o, force: true }); else Notify.external(o); },
    gone: (id) => { sessions = sessions.filter((x) => x.id !== id); goHome(); }, go: async (t) => { if (ta.value.trim() || attachments.length) { Ask.put(t); return false; } ta.value = t; autoGrow(); await submit(); return true; } });
  // 16차: 겹치면 알리기 · 사용량 · 건드리지 말 것(app/flow.js)
  Flow.init({ current: () => cur() || null, session: byId, api, cwd: () => cur()?.cwd || folder?.path || '', agent: (a) => AGENT_NAME[a] || a, alert: (t) => Dialog.alert(t), focus: () => ta.focus(), go: (id) => select(id), move: (a) => shareMove(a),
    note: (t) => Notify.push({ title: t, sub: '', status: 'idle', force: true }), warn: (o) => Notify.external({ ...o, status: 'attention', force: true }) });
  // 17차: 지켜보기(app/watch.js)
  Watch.init({ current: () => cur() || null, sessions: () => sessions.filter((x) => !x.locked), items: () => Transcript.all(), view: viewStatus, name: (s) => s.title || shortPath(s.cwd), agent: (a) => AGENT_NAME[a] || a, ready: () => ['idle', 'exited', 'dead'].includes(cur()?.status) && mode === 'chat', api, alert: (t) => Dialog.alert(t), confirm: (t, o) => Dialog.confirm(t, o), note: (t) => Notify.push({ title: t, sub: '', status: 'idle', force: true }), go: (id) => { setMode('chat'); select(id); }, hold: (id) => Queue.hold(id), key: (id, k) => send({ type: 'input', id, data: k }),
    send: async (id, text) => { const s0 = byId(id); await api('POST', `/api/sessions/${id}/send`, { text, ...(s0 ? Safe.extra(s0) : {}) }); if (s0) Safe.sent(s0); if (current === id) { Transcript.markNew(null); Transcript.pend(text); } },
    ring: (s, t) => { if (s.id === current && Unread.here()) return; Notify.external({ id: s.id, title: t, sub: s.title || shortPath(s.cwd), status: 'attention' }); } });
  Memo.init({ session: byId, current: () => current, go: (id) => select(id), post: postCard, focus: () => ta.focus() });
  Later.init({ session: byId, list: () => sessions, post: postCard, redraw: () => render(), fail: (t) => Dialog.alert(t), name: (s) => s.title || shortPath(s.cwd), looking: (id) => id === current && Unread.here(), ring: (o) => Notify.external({ ...o, force: true }) });
  $('#btn-memo').onclick = () => cur() && Memo.open(current);
  $('#btn-later').onclick = () => { const r = $('#btn-more').getBoundingClientRect(); if (cur()) RowMenu.open(current, r.right, r.bottom + 4, true); };
  Quick.init({ alert: (t) => Dialog.alert(t), note: (t) => Notify.push({ title: t, sub: '', status: 'idle', force: true }), attach: async (f) => { await uploadAll([f]); ta.focus(); },
    ask: async (text) => { // 작은 질문 칸에서 온 글 = 새 대화. 첫 화면에 쓰던 글이 있으면 그 아래에 붙이기만 한다
      if (Tutorial.isOpen() || Dialog.isOpen()) return void Notify.push({ title: '열려 있는 창을 먼저 닫아 주세요', sub: text, status: 'attention', force: true, sticky: true });
      if (Settings.isOpen()) Settings.hide(); closeDrawer(); setMode('chat'); goHome(); const had = !!ta.value.trim() || attachments.length > 0; Ask.put(text);
      if (!folder) { const s = sessions.filter((x) => x.cwd).sort((a, b) => new Date(b.lastAt || b.startedAt) - new Date(a.lastAt || a.startedAt))[0]; if (s) { folder = { path: s.cwd, rel: '', name: shortPath(s.cwd) }; render(); } }
      if (had) return void Notify.push({ title: '쓰던 글 아래에 붙였어요', sub: '확인하고 보내 주세요', status: 'idle', force: true }); await submit();
    } });
  // 14차: 보내기 취소 · 대화 두 개 나란히 · 링크와 그림 · 답을 그림으로
  SendUndo.init({ textarea: ta });
  Side.init({ list: () => sessions, current: () => (cur() ? current : null), session: byId, name: (s) => s.title || shortPath(s.cwd), headers: () => Profile.headers(), go: (id) => select(id), focus: () => ta.focus(), alert: (t) => Dialog.alert(t), read: (id, i) => { if (Unread.here() && i != null) { const had = Unread.has(id); Unread.read(id, i); if (had) render(); } } });
  Gather.init({ pieces: () => Transcript.pieces(), go: (i) => Transcript.reveal(i) });
  AnswerPic.init({ title: () => cur()?.title || 'IRIS 답' });
  $('#btn-side').onclick = () => Side.isOpen() ? Side.close() : Side.open(); $('#btn-gather').onclick = () => cur() && Gather.open();
  Mini.init({ ready: () => !!cur(), change: (on) => { if (on) { if (Settings.isOpen()) Settings.hide(); closeDrawer(); Ask.setBig(false); setMode('chat'); } } }); // 작은 창(12차)
  Transcript.useStar((it) => Speak.btn(it) + Keeps.star(it) + AnswerPic.btn()); // 모아 둔 답(P18 2026-12-16 7차)
  Keeps.init({ headers: () => Profile.headers(), current: () => (cur() && !cur().locked ? cur() : null), sessions: () => sessions, go: openAt });
  document.addEventListener('iris:dash', () => toggleDash(true));
  // 두 AI 견주기 · 빠른 찾기 · 새로운 점(P18 2026-11-25 4차)
  const effortFor = (agent, model) => { const a = AGENTS[agent]; if (!a) return ''; const list = a.models.find((m) => m.id === model)?.efforts || a.efforts || []; const want = sel.effort[agent]; return list.includes(want) ? want : list.includes(a.default?.effort) ? a.default.effort : list[0] || ''; };
  Compare.init({ agents: () => AGENTS, off: agentOff, folder: () => (cur() ? { path: cur().cwd, name: shortPath(cur().cwd) } : folder), session: (id) => sessions.find((x) => x.id === id), headers: () => Profile.headers(), api, effort: effortFor,
    pick: (id) => { if (sessions.some((x) => x.id === id)) select(id); },
    guard: async (text, agents) => { // 보내기 전 확인은 보통 보내기와 같게(몫 넘음 · 개인정보)
      if (!(await shareGate(agents, { both: true }))) return null;
      if (Settings.get().privacyCheck !== false && agents.some((a) => a !== 'local')) { const safe = await PrivacyCheck.checkAll(text, []); return safe == null ? null : safe.text; }
      return text;
    } });
  // 자동 백업(P18 2026-12-16 6차)
  Backup.init({ headers: () => Profile.headers() });
  $('#btn-compare').onclick = () => Compare.open(ta.value.trim());
  Palette.init({ can: () => !Dialog.isOpen() && !Tutorial.isOpen(), sessions: () => sessions.map((x) => ({ id: x.id, title: x.title, folder: shortPath(x.cwd), agent: AGENT_KO[x.agent] || x.agent })),
    pickSession: (id) => { if (Settings.isOpen()) Settings.hide(); closeDrawer(); setMode('chat'); if (id !== current) select(id); },
    pickFolder: (f) => { if (Settings.isOpen()) Settings.hide(); if (current) { Drafts.carry(null); current = null; setupMode = 'new'; Canvas.onSession(null); send({ type: 'detach' }); Transcript.clear(); SubPanel.onSession(null); } folder = { path: f.path, rel: f.rel, name: f.name }; render(); ta.focus(); },
    openPane: (p) => Settings.show(p), openTemplate: (i) => Templates.openAt(i),
    actions: () => [
      { name: '새 대화', key: 'Ctrl+N', words: '새 세션 요청', run: () => { goHome(); FolderPicker.show(); } },
      { name: '지난 대화 검색', key: 'Ctrl+Shift+F', words: '찾기 기록', run: () => Search.open() },
      { name: '대화 안에서 찾기', key: 'Ctrl+F', words: '이 대화 낱말 검색', when: () => !!cur(), run: () => { setMode('chat'); Find.open(); } },
      { name: '내 질문으로 가기', words: '보낸 요청 목록 점프', when: () => !!cur(), run: () => { setMode('chat'); Find.open(true); } },
      { name: Ask.isBig() ? '입력창 작게' : '입력창 크게', key: 'Ctrl+Shift+E', words: '긴 글 쓰기 펼치기', run: () => Ask.setBig(!Ask.isBig()) },
      { name: '대화 폭과 줄 사이', words: '읽기 편하게 간격 좁게 넓게', run: () => Settings.show('design') },
      { name: '방해 금지 시간', words: '알림 끄기 조용히 소리 밤', run: () => Settings.show('notify') },
      { name: '최근 지운 대화', words: '휴지통 되살리기 되돌리기 복구 삭제', run: () => Trash.open() },
      { name: '낮과 밤 테마', words: '밝은 어두운 자동 라이트 다크 모드', run: () => Settings.show('design') },
      { name: '모아 둔 답', words: '별 즐겨찾기 스크랩 보관 중요한', run: () => Keeps.open() },
      { name: '두 AI 견주기', words: '비교 나란히 클로드 코덱스', run: () => Compare.open(ta.value.trim()) },
      { name: '지금 백업하기', words: '자동 백업 USB 보관 되살리기 복원', run: () => Settings.show('move') },
      { name: '로컬 AI 추천과 설치', words: '올라마 Ollama sLLM 무료 모델 받기', run: () => openLocal() },
      { name: Canvas.isOpen() ? '캔버스 닫기' : '캔버스 열기', key: 'Ctrl+Shift+K', words: '미리보기 문서 파일', when: () => !!cur(), run: () => Canvas.show(!Canvas.isOpen(), { user: true }) },
      { name: '바꾼 파일 보기', words: '되돌리기 취소 원래대로 이전 복구 변경', when: () => !!cur(), run: () => { setMode('chat'); Safe.open(); } },
      { name: '모든 대화 한눈에', words: '상황판 진행 지금 일하는 중 여러 AI', run: () => Watch.open('board') },
      { name: 'AI가 켜 둔 프로그램', words: '끄기 종료 남은 서버 메모리', run: () => Watch.open('progs') },
      { name: '한 일 기록', words: '로그 명령 읽음 고침 실행 인터넷', when: () => !!cur(), run: () => Watch.open('log') },
      { name: '많이 쓴 부탁', words: '사용량 토큰 시간 비용', when: () => !!cur(), run: () => Watch.open('spend') },
      { name: '여러 부탁 되돌리기', words: '거슬러 한꺼번에 처음 모습 이전 시점 되감기', when: () => !!cur(), run: () => { setMode('chat'); Safe.open(true); } },
      { name: '건드리지 말 것', words: '잠금 잠그기 보호 파일 폴더 막기', run: () => { Settings.show('privacy'); setTimeout(() => document.querySelector('#st-lock-x')?.scrollIntoView({ block: 'center' }), 60); } },
      { name: Safe.plan(cur()) ? '계획 먼저 끄기' : '계획 먼저', words: '순서 설계 미리 허락', when: () => (cur()?.agent || sel.agent) !== 'local', run: () => Safe.setPlan(!Safe.plan(cur())) },
      { name: '연습 폴더', words: '복사 시험 안전 샌드박스', when: () => !cur() && sel.agent !== 'local', run: () => Safe.togglePractice() },
      { name: '대화 내보내기', words: '한글 워드 저장 파일', when: () => !!cur(), run: () => $('#btn-export').click() },
      { name: '자주 쓰는 요청', words: '서식함', run: () => Templates.open() },
      ...[['', '작업목록 한 줄로'], ['folder', '작업목록 폴더별로 묶기'], ['date', '작업목록 날짜별로 묶기']].map(([g, name]) => ({ name, words: '정렬 그룹 오늘 어제', when: () => grouped() !== g, run: () => { Settings.setRailGroup(g); render(); } })),
      { name: '단축키 보기', key: 'Ctrl+/', words: '키보드 도움말', run: () => Keys.open() },
      { name: Mini.isOn() ? '원래 크기로' : '작은 창으로 띄우기', words: '항상 위 미니 겹쳐', when: () => Mini.can() && !!cur(), run: () => Mini.set(!Mini.isOn()) },
      { name: Side.isOpen() ? '옆 대화 닫기' : '대화 두 개 나란히', words: '옆에 펴기 같이 보기 나눠', when: () => !!cur(), run: () => { setMode('chat'); $('#btn-side').click(); } },
      { name: '링크와 그림 모아 보기', words: '주소 사진 인터넷 URL', when: () => !!cur(), run: () => { setMode('chat'); Gather.open(); } },
      { name: '보내기 취소 켜고 끄기', words: '5초 되돌리기 실수 잘못', run: () => Settings.show('session') },
      { name: '메모 붙이기', words: '쪽지 노트 기록', when: () => !!cur(), run: () => { setMode('chat'); Memo.open(current); } },
      { name: '나중에 다시 보기', words: '알림 미루기 예약 리마인더', when: () => !!cur(), run: () => $('#btn-later').click() },
      { name: '화면 일부 찍어서 묻기', words: '캡처 스크린샷 그림', when: () => Quick.canShot(), run: () => Quick.shot() },
      { name: '어디서나 IRIS 부르기', key: 'Ctrl+Alt+Space', words: '작은 질문 칸 단축키', when: () => Quick.can(), run: () => Quick.open() },
      { name: '알림 소리', words: '벨 종 효과음', run: () => Settings.show('notify') },
      { name: '작업목록 접기/펴기', key: 'Ctrl+B', words: '사이드바', run: () => $('#btn-rail').click() },
      { name: '끝난 대화 지우기', words: '정리 청소', when: () => endedSessions().length > 0, run: cleanEnded },
      { name: '대시보드', key: 'Ctrl+D', words: '사용량 한도 계정', when: () => dashEnabled, run: () => toggleDash(true) },
      { name: 'IRIS 건강 점검', words: '진단 고장 안 됨 느림 로그인 인터넷', run: () => { Settings.show('about'); Settings.healthCheck(); } },
      { name: '새 판 확인', words: '업데이트 버전', run: () => { Settings.show('about'); Settings.checkUpdate(); } },
      { name: '새로운 점', words: '업데이트 바뀐 것', run: () => WhatsNew.show() },
      { name: '사용 설명서', words: '도움말 매뉴얼', run: () => document.dispatchEvent(new CustomEvent('iris:manual')) },
      { name: '튜토리얼 다시 보기', words: '처음 배우기', run: () => Tutorial.open({ replay: true }) },
      { name: '글자 크게', key: 'Ctrl++', words: '확대', run: () => Settings.fontStep(10) }, { name: '글자 작게', key: 'Ctrl+-', words: '축소', run: () => Settings.fontStep(-10) },
    ] });
  WhatsNew.init({ go: (g) => { if (g === 'palette') Palette.open(); else if (g === 'board' || g === 'progs') Watch.open(g); else if (g === 'keeps') Keeps.open(); else if (g === 'trash') Trash.open(); else if (g === 'keys') Keys.open(); else if (g === 'quick') { if (Quick.can()) Quick.open(); else Settings.show('session'); } else if (g === 'local') openLocal(); else if (g === 'compare') Compare.open(); else if (g === 'health') { Settings.show('about'); Settings.healthCheck(); } else Settings.show(g); } });
  Canvas.init({ composer: $('#composer-text') }); // 캔버스(P18) — AI 가 만드는 파일을 대화 옆에서 실시간으로
  // 개인 공간(P18): 잠긴 세션은 목록에서 빼고 개수만 칩에. 공간이 바뀌면 통로에 새 열쇠를 알리고, 지금 보던 세션이 남의 것이 되면 홈으로.
  function visibleOnly(list) { const all = Array.isArray(list) ? list : []; const vis = all.filter((s) => !s.locked); natural.clear(); vis.forEach((s, i) => natural.set(s.id, i)); try { Profile.setLockedCount(all.length - vis.length); } catch {} return vis; }
  Profile.init({ onChange: () => { send({ type: 'profile', token: Profile.token() }); if (current && current !== 'preview') goHome(); Speak.stop(); Side.close(); Gather.close(); AnswerPic.close(); Trash.close(); Keeps.reset(); render(); } });
  SubPanel.init({ send, current: () => current, onChange: (id) => { render(); if (id) Notify.onSubs(id, liveN(id), SubPanel.list(id).length, sessions.find(x => x.id === id)); } });

  // ---------- 각인(2026-09-10): 첫 실행 1회 `by SEJUN HAM` + 워드마크 두 번 클릭(Ctrl+Alt+I) = 별이 SEJUN HAM 으로 모임 ----------
  const SIG_NAME = 'SEJUN HAM';
  let sigTimer = 0;
  function sigShow({ name, motto, by, dur, delay, top }) {
    const el = $('#sig'); clearTimeout(sigTimer);
    el.classList.remove('run'); void el.offsetWidth; // 애니메이션 재시작
    $('#sig-name').textContent = name || ''; $('#sig-name').hidden = !name;
    $('#sig-motto').textContent = motto || '';
    el.classList.toggle('sig-by', !!by);
    el.classList.toggle('placed', top != null); el.style.top = top != null ? `${Math.round(top)}px` : ''; // placed = 별 글자 아래 정확한 자리(px), 아니면 세로 가운데
    el.style.setProperty('--sig-dur', dur + 'ms'); el.style.setProperty('--sig-delay', delay + 'ms');
    el.hidden = false; el.classList.add('run');
    sigTimer = setTimeout(() => { el.classList.remove('run'); el.hidden = true; }, dur + delay + 80);
  }
  function signature() {
    if (current) return; // 홈 화면(별이 보일 때)에서만
    const motto = Settings.health()?.about?.motto || '해결은 에이전트가, 정의는 우리가.';
    const r = IrisStars.signature(SIG_NAME);
    if (r) sigShow({ motto, dur: r.in + r.hold + r.out - 1400, delay: 1400, top: r.bottom + 44 }); // 별이 글자를 만들면 문장만 별 글자 아랫선에서 44px 아래, 가로 가운데(2026-09-11)
    else sigShow({ name: SIG_NAME, motto, dur: 4300, delay: 600 });                       // 끔·별자리·움직임 줄이기: 이름도 글자로
  }
  $('#wordmark').addEventListener('dblclick', (e) => { e.preventDefault(); signature(); });
  $('#iris').addEventListener('dblclick', (e) => { e.preventDefault(); signature(); }); // 중앙 애니메이션 두 번 클릭(v2.55, 2026-09-13 사용자 요청)
  document.addEventListener('keydown', (e) => { if (e.ctrlKey && e.altKey && e.key.toLowerCase() === 'i') { e.preventDefault(); signature(); } });
  // 시작 인트로(P18, 2026-11-10 사용자 결정 — v2.55 첫 실행 각인 `by SEJUN HAM` 을 대신함): 켤 때마다 별이 모여 IRIS →
  // 「First developed by HSJ」 · 「Edited by McKay」 → 문장. 누르거나 키를 누르면 건너뛴다. 설정 → 디자인 「시작 인트로」로 끈다.
  // 별로 글자를 못 만드는 무대(없음·별자리·반딧불·움직임 줄이기)는 IRIS 도 글자로(.text-only).
  // 손글씨체(3.2MB)는 미리 받고 다 받은 뒤 띄운다(최대 2.5초 더 기다림 — v2.97.1 대체 글자체 사건).
  const sigFont = Promise.all([document.fonts?.load?.('40px "Nanum Pen Script"'), document.fonts?.load?.('40px "Pinyon Script"'), document.fonts?.load?.('700 40px "Cinzel"')].filter(Boolean)).catch(() => {}); // 이름 필기체(P18 2026-11-19)도 함께
  function intro() {
    if (current || Settings.get().intro === false) return;
    const el = $('#intro');
    $('#intro-motto').textContent = Settings.health()?.about?.motto || '해결은 에이전트가, 정의는 우리가.';
    const r = IrisStars.signature('IRIS', { hold: 4000, crest: true }); // crest = 로마 대문자·금빛·홍채 고리·빛줄기(P18 2026-11-19). 별 글자가 문장까지 다 나온 뒤에 풀리게(기본 2.5초는 짧았음)
    el.classList.toggle('text-only', !r);
    el.classList.toggle('placed', !!r); el.style.top = r ? `${Math.round(r.bottom + 30)}px` : '';
    el.classList.remove('run', 'leave'); void el.offsetWidth; el.hidden = false; el.classList.add('run');
    let done = false;
    const end = () => {
      if (done) return; done = true; clearTimeout(tm);
      removeEventListener('pointerdown', skip, true); removeEventListener('keydown', skip, true);
      IrisStars.releaseSignature(); el.classList.add('leave');
      setTimeout(() => { el.hidden = true; el.classList.remove('run', 'leave'); }, 650);
    };
    const skip = (e) => { if (e.type === 'keydown' && ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return; end(); };
    const tm = setTimeout(end, r ? r.in + r.hold - 150 : 5600); // 별이 풀려나는 순간 글자도 함께 사라진다
    addEventListener('pointerdown', skip, true); addEventListener('keydown', skip, true);
  }
  setTimeout(() => { Promise.race([sigFont, new Promise((r) => setTimeout(r, 2500))]).then(intro); }, 400);
  window.irisHost?.onAbout?.(() => Settings.about()); // 트레이 메뉴 "IRIS-Face 정보…"

  // ---------- 검증용 미리보기 ?preview=<기록파일>&agent= ----------
  const qs = new URLSearchParams(location.search);
  if (qs.get('preview')) fetch(`/api/transcript-preview?path=${encodeURIComponent(qs.get('preview'))}&agent=${qs.get('agent') || 'claude'}`).then(r => r.json()).then((j) => { current = 'preview'; $('#view').hidden = false; IrisStars.setDim(true); $('#vh-title').textContent = '미리보기'; Transcript.render(j.items || [], j.meta); afterTranscript(j.meta); });

  fetch('/api/agents').then(r => r.json()).then((a) => { AGENTS = a; renderSetup(); flushLead(); });
  fetch('/api/agents/status').then(r => r.json()).then((j) => { ACCT = j || null; renderSetup(); }).catch(() => {});
  connect(); autoGrow();

  // ---------- 키 입력 자가 복구(2026-09-10) ----------
  // 사용자가 창 안을 눌렀는데도 문서에 초점이 없으면(네이티브 대화상자·다른 창 간섭 뒤 OS 초점이 창 밖에 남은 상태)
  // 메인 프로세스에 blur→focus 를 부탁해 키보드 입력을 되살린다. 브라우저 모드(irisHost 없음)에서는 조용히 넘어간다.
  let refocusAt = 0;
  document.addEventListener('pointerdown', () => {
    setTimeout(() => {
      if (document.hasFocus() || !window.irisHost?.refocus || Date.now() - refocusAt < 1500) return;
      refocusAt = Date.now(); window.irisHost.refocus().catch(() => {});
      setTimeout(() => { if (mode === 'term' && term) term.focus(); else ta.focus(); }, 120);
    }, 60);
  }, true);
})();
