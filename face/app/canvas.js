// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 캔버스(P18 고도화, 2026-11-12 사용자 결정 = 시안 B「오른쪽 나란히」): AI 가 지금 만들거나 고치는 파일을 대화 옆에서 계속 보여 준다.
   ① 저절로 열림 — 세션 기록의 도구 항목(it.files: 데몬 transcript.mjs writtenFiles)과 대화 글 속 절대 경로에서 미리볼 수 있는 파일을 모아 탭으로.
      세션에서 처음 파일이 생기면 한 번 저절로 열린다(사용자가 닫았으면 다시 열지 않고 머리줄 단추에 숫자만).
      문서(PPT·워드·한/글·엑셀·PDF)는 파이썬 명령·문서 도구로 만들어지므로(P18 2026-11-24 신고) 도구 글에 나온 이름(it.docs)을
      데몬(/api/canvas/find)에 물어 **그 뒤에 실제로 만들어지거나 바뀐 파일만** 올린다 — 읽기만 한 옛 파일은 올리지 않는다.
   ② 실시간 새로고침 — 열려 있고 창이 보일 때만 지금 탭의 바뀜 시각(/api/file/stat)을 1.5초마다 보고, 바뀌면 다시 그린다(「방금 바뀜」).
      「따라가기」가 켜져 있으면 가장 최근에 쓴 파일로 자동 이동.
   ③ 눌러서 고치기 — HTML 은 「고르기」를 켜면 데몬이 격리된 미리보기에 작은 스크립트를 붙여(/api/fs/…?pick=1) 누른 곳의 글자를 postMessage 로 알린다.
      「이 부분 고쳐 줘」는 입력창에 요청 머리말을 넣기만 한다(보내기는 사용자).
   ④ 세션마다 따로 — 탭·지금 탭·열림 여부를 세션별로 localStorage 에 기억.
   ⑤ 안전 — 미리보기는 데몬이 격리(CSP sandbox, IRIS 와 다른 출처)해 내준다. iframe 에도 allow-same-origin 을 주지 않는다.
   ⑥ Ctrl+Shift+K 열기·닫기(Ctrl+Shift+V 는 「서식 없이 붙여넣기」와 겹쳐 쓰지 않음). 좁은 창(대화 칸 900px 미만)은 떠 있는 창. */
window.Canvas = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const KEY = 'iris.canvas';
  const POLL_MS = 1500;
  const KIND = (p) => {
    const e = (String(p).match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
    if (e === 'html' || e === 'htm') return 'html';
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp'].includes(e)) return 'img';
    if (e === 'pdf') return 'pdf';
    if (['mp4', 'webm'].includes(e)) return 'video';
    if (['mp3', 'wav'].includes(e)) return 'audio';
    if (['hwp', 'hwpx', 'doc', 'docx', 'rtf', 'odt', 'xls', 'xlsx', 'xlsm', 'ods', 'ppt', 'pptx', 'odp'].includes(e)) return 'doc';
    if (['js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'css', 'scss', 'json', 'md', 'txt', 'csv', 'tsv', 'xml', 'yml', 'yaml', 'toml', 'ini', 'ps1', 'cmd', 'bat', 'sh', 'sql', 'java', 'c', 'h', 'cpp', 'cs', 'go', 'rs', 'rb', 'php', 'kt', 'swift', 'vue', 'svelte', 'tex', 'r', 'lua'].includes(e)) return 'text';
    return null;
  };
  // 대화 글 속 절대 경로(미리볼 수 있는 것만) — app/transcript.js 의 삽입 규칙과 같은 모양
  const PATH_RE = /(?:\/|file:\/\/\/)?[A-Za-z]:[\\/](?:[^\\/:*?"<>|\r\n`]+[\\/])*[^\\/:*?"<>|\r\n`]*?\.(?:html?|png|jpe?g|gif|webp|svg|bmp|pdf|csv|mp4|webm|mp3|wav|hwpx?|docx?|xlsx?|pptx?)(?!\w)/gi;
  const norm = (p) => String(p).replace(/^file:\/\/\//i, '').replace(/^\/([A-Za-z]:)/, '$1').replace(/\//g, '\\');
  const isAbs = (p) => /^[A-Za-z]:[\\/]/.test(p);
  const join = (dir, rel) => { const parts = []; for (const s of `${dir}\\${rel}`.split(/[\\/]+/)) { if (s === '..') parts.pop(); else if (s && s !== '.') parts.push(s); } return parts.join('\\'); };
  const fsUrl = (p, q = '') => `/api/fs/${norm(p).split('\\').map(encodeURIComponent).join('/')}${q}`;
  const base = (p) => norm(p).split('\\').pop();

  let composer = null, host = null, wrap = null, toggleBtn = null;
  let sid = null, cwd = '', open = false, pick = false, timer = 0, lastMtime = null;
  const store = (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } })();
  // 지운 대화의 기억이 끝없이 쌓이지 않게 최근 300개만
  { const ks = Object.keys(store.sessions || {}); for (const k of ks.slice(0, Math.max(0, ks.length - 300))) delete store.sessions[k]; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch {} };
  const S = () => {
    if (!sid) return null;
    const s = store.sessions ||= {};
    return s[sid] ||= { files: [], cur: null, follow: true, autoOpened: false, closedByUser: false, open: false };
  };

  // ── 파일 모으기 ──
  function add(path, { written, at }) {
    const st = S(); if (!st) return false;
    const p = norm(isAbs(path) ? path : (cwd ? join(cwd, path) : path));
    if (!isAbs(p) || !KIND(p)) return false;
    let f = st.files.find((x) => x.path.toLowerCase() === p.toLowerCase());
    if (!f) { f = { path: p, kind: KIND(p), changed: 0 }; st.files.unshift(f); while (st.files.length > 30) { const k = st.files.findLastIndex((x) => x.path !== st.cur && x !== f); st.files.splice(k, 1); } } // 보고 있는 탭은 밀어내지 않는다
    if (written) {
      f.changed = Date.now(); f.at = at || f.at;
      if (st.follow || !st.cur) st.cur = f.path;
      if (st.cur !== f.path) f.unseen = true;
    } else if (!st.cur) st.cur = f.path;
    return written;
  }
  /** 세션 기록 항목이 들어올 때(main.js: 처음 읽기·실시간 추가). reset 이면 그 세션 목록을 기록 기준으로 다시 모은다(기억한 지금 탭은 유지). */
  function onItems(id, items, reset, dir) {
    noteDocs(id, items, reset, dir);
    if (!id || id === 'preview' || id !== sid) return;
    if (dir) cwd = dir;
    const st = S(); if (!st) return;
    let wrote = false; const fresh = reset && !st.cur; // 처음 여는 대화는 가장 나중 파일부터
    for (const it of items || []) {
      if (it.kind === 'tool' && Array.isArray(it.files)) for (const f of it.files) wrote = add(f, { written: !reset, at: it.t }) || wrote;
      if (it.kind === 'assistant' && it.text) for (const m of String(it.text).matchAll(PATH_RE)) add(m[0], { written: false });
    }
    if (fresh && st.files.length) st.cur = st.files[0].path;
    // 처음 파일이 생긴 세션은 한 번 저절로 연다(사용자가 닫았으면 존중)
    if (st.files.length && !st.autoOpened && !st.closedByUser && !open) { st.autoOpened = true; save(); show(true); return; }
    save(); render(wrote);
  }
  // ── 문서 이름 → 실제 파일 ── 세션마다 { 이름: 처음 나온 시각 }. 명령 글(만들기 전)과 결과 글(만든 뒤) 어느 쪽에 나와도 되게 새 항목이 올 때마다 다시 묻는다.
  const mentions = {}; let mTimer = 0;
  function noteDocs(id, items, reset, dir) {
    if (!id || id === 'preview' || id !== sid) return;
    if (dir) cwd = dir;
    if (reset) mentions[id] = {};
    const m = mentions[id] ||= {};
    for (const it of items || []) for (const d of it.docs || []) { const t = Date.parse(it.t || '') || Date.now(); if (!(m[d] <= t)) m[d] = t; }
    const keys = Object.keys(m); for (const k of keys.slice(0, Math.max(0, keys.length - 80))) delete m[k];
    if (!Object.keys(m).length) return;
    clearTimeout(mTimer); mTimer = setTimeout(() => findDocs(id, !!reset), reset ? 50 : 700);
  }
  async function findDocs(id, quiet) {
    const m = mentions[id]; if (!m || id !== sid || !cwd) return;
    let found = [];
    const names = Object.keys(m).slice(-40);
    try { found = (await (await fetch(`/api/canvas/find?cwd=${encodeURIComponent(cwd)}${names.map((n) => `&name=${encodeURIComponent(n)}`).join('')}`)).json()).files || []; } catch { return; }
    if (id !== sid) return;
    const st = S(); st.docs ||= {}; let wrote = false;
    for (const f of found.sort((a, b) => a.mtime - b.mtime)) { // 가장 최근 것이 마지막에 = 지금 탭
      const first = m[f.name], key = f.path.toLowerCase(), before = st.docs[key];
      if (f.mtime < first - 3000 || before === f.mtime) continue; // 그 전부터 있던 파일 · 이미 아는 판
      st.docs[key] = f.mtime;
      const had = st.files.find((x) => x.path.toLowerCase() === key); if (had?.changed && f.mtime <= had.changed + 1500) continue; // 쓰기 도구로 이미 올린 파일 — 뒤에 쓴 파일에서 되돌아가지 않게
      if (quiet) add(f.path, { written: false }); else { add(f.path, { written: true }); wrote = true; }
    }
    if (st.files.length && !st.autoOpened && !st.closedByUser && !open) { st.autoOpened = true; save(); show(true); return; }
    save(); render(wrote);
  }
  function onSession(id, dir) {
    sid = id && id !== 'preview' ? id : null; cwd = dir || '';
    const st = S();
    if (!sid) { setOpen(false, { quiet: true }); return renderToggle(); }
    setOpen(!!st.open, { quiet: true }); render(true);
  }

  // ── 그리기 ──
  function ensure() {
    if (host) return;
    wrap = $('#chat-wrap');
    host = document.createElement('aside'); host.id = 'canvas'; host.className = 'canvas'; host.hidden = true;
    host.innerHTML = `<div class="cv-resize" title="끌어서 너비 조절 · 두 번 클릭 = 기본 너비"></div>
      <div class="cv-head"><span class="cv-t">캔버스</span><span class="cv-live" title="파일이 바뀌면 저절로 다시 그립니다">실시간</span><span class="cv-sp"></span>
        <button type="button" class="cv-chip" data-cv="follow" title="가장 최근에 쓴 파일로 자동 이동">따라가기</button>
        <button type="button" class="cv-chip" data-cv="pick" title="미리보기에서 고칠 곳을 눌러 고릅니다(HTML)">고르기</button>
        <button type="button" class="cv-chip" data-cv="cmp" title="AI가 고치기 전 판과 견주고 되돌립니다" hidden>앞 판</button>
        <button type="button" class="cv-chip" data-cv="names" title="[학생1001] 같은 이름표를 원래 이름으로 되돌린 사본을 같은 폴더에 만듭니다. 원본은 그대로예요" hidden>이름 되돌린 사본</button>
        <span class="mnu"><button type="button" class="icon-btn" data-mnu aria-haspopup="menu" aria-expanded="false" title="더 보기" aria-label="더 보기">⋯</button><div class="mnu-pop" role="menu" hidden><button type="button" class="mnu-i" role="menuitem" data-cv="app" title="이 PC의 프로그램(파워포인트·워드·한/글 등)으로 원본 열기" hidden>원본 열기</button><button type="button" class="mnu-i" role="menuitem" data-cv="pdf" title="글자를 긁어 복사하거나 인쇄할 때" hidden>PDF로 보기</button><button type="button" class="mnu-i" role="menuitem" data-cv="plain" hidden>원래 글자로 보기</button><button type="button" class="mnu-i" role="menuitem" data-cv="ext">새 창에서 열기</button></div></span>
        <button type="button" class="icon-btn" data-cv="close" title="닫기 (Ctrl+Shift+K)">✕</button></div>
      <div class="cv-tabs" role="tablist"></div>
      <div class="cv-view"></div>
      <div class="cv-foot"><span class="cv-fl">고칠 곳</span><input type="text" class="cv-pickin" placeholder="HTML 은 「고르기」를 켜고 미리보기를 누르세요 · 직접 적어도 됩니다" spellcheck="false"><button type="button" class="cv-go" data-cv="ask">이 부분 고쳐 줘</button></div>`;
    wrap.appendChild(host);
    host.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-cvfile]'); if (tab) { const st = S(); st.cur = tab.dataset.cvfile; const f = st.files.find((x) => x.path === st.cur); if (f) f.unseen = false; save(); return render(true); }
      const b = e.target.closest('[data-cv]'); if (!b) return;
      if (b.dataset.cv === 'retry') { tries = 0; return void draw(); }
      const a = b.dataset.cv, st = S();
      if (a === 'close') return show(false, { user: true });
      if (a === 'follow') { st.follow = !st.follow; save(); return render(false); }
      if (a === 'pick') { pick = !pick; return render(true); }
      if (a === 'ext' && st?.cur) return window.open(curKind() === 'doc' ? `/api/doc?path=${encodeURIComponent(st.cur)}` : fsUrl(st.cur), '_blank');
      if (a === 'drop' && st?.cur) { st.files = st.files.filter((x) => x.path !== st.cur); st.cur = st.files[0]?.path || null; save(); return render(true); }
      if (a === 'plain' && st?.cur) { plain.has(st.cur) ? plain.delete(st.cur) : plain.add(st.cur); return render(true); }
      if (a === 'cmp' && st?.cur) return compare();
      if (a === 'names' && st?.cur) return void nameCopy(st.cur);
      if (a === 'pdf' && st?.cur) { asPdf.has(st.cur) ? asPdf.delete(st.cur) : asPdf.add(st.cur); shown = null; return render(true); }
      if (a === 'app' && st?.cur) return void fetch('/api/open', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: st.cur }) });
      if (a === 'ask') return ask();
    });
    host.querySelector('.cv-pickin').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); ask(); } });
    // 너비 끌기(대화 칸 비율로 기억)
    const rz = host.querySelector('.cv-resize');
    rz.addEventListener('dblclick', () => { store.w = null; save(); applyWidth(); });
    rz.addEventListener('pointerdown', (e) => {
      e.preventDefault(); rz.setPointerCapture(e.pointerId); const box = wrap.getBoundingClientRect(); host.classList.add('cv-dragging');
      const mv = (ev) => { store.w = Math.max(0.25, Math.min(0.75, (box.right - ev.clientX) / box.width)); applyWidth(); };
      const up = () => { rz.removeEventListener('pointermove', mv); host.classList.remove('cv-dragging'); save(); };
      rz.addEventListener('pointermove', mv); rz.addEventListener('pointerup', up, { once: true });
    });
    new ResizeObserver(() => layout()).observe(wrap);
    // 「고르기」 결과: 지금 보이는 미리보기에서 온 말만 받는다(격리된 다른 출처라 출처 대신 보낸 창으로 확인)
    window.addEventListener('message', (e) => {
      const fr = host.querySelector('.cv-view iframe');
      if (!fr || e.source !== fr.contentWindow) return;
      if (e.data?.type === 'iris-scroll' && Number.isFinite(e.data.y)) { keepY.set(fr.dataset.cvp, e.data.y); return; }
      if (e.data?.type !== 'iris-pick') return;
      const inp = host.querySelector('.cv-pickin'); inp.value = String(e.data.text || e.data.selector || '').slice(0, 200); inp.dataset.sel = String(e.data.selector || '').slice(0, 200); inp.focus();
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && open) check(); });
  }
  function applyWidth() { if (wrap) wrap.style.setProperty('--cv-w', `${Math.round((store.w || 0.46) * 100)}%`); }
  function layout() { if (!wrap || !host) return; wrap.classList.toggle('cv-float', wrap.clientWidth < 900); }
  const curKind = () => KIND(S()?.cur || '');

  function renderToggle() {
    if (!toggleBtn) return;
    const st = S(), n = st?.files.length || 0, unseen = st?.files.filter((f) => f.unseen).length || 0;
    toggleBtn.hidden = !sid;
    toggleBtn.classList.toggle('on', open);
    toggleBtn.querySelector('b').textContent = n ? String(n) : '';
    toggleBtn.classList.toggle('fresh', !open && unseen > 0);
    toggleBtn.title = `캔버스 ${open ? '닫기' : '열기'} (Ctrl+Shift+K)${n ? ` · 파일 ${n}개` : ''}`;
  }
  function render(reload) {
    renderToggle();
    if (!host || !open) return;
    const st = S(); if (!st) return;
    host.querySelector('[data-cv="follow"]').classList.toggle('on', !!st.follow);
    const kind = curKind();
    const pb = host.querySelector('[data-cv="pick"]'); pb.hidden = kind !== 'html'; pb.classList.toggle('on', pick && kind === 'html');
    host.querySelector('[data-cv="app"]').hidden = kind !== 'doc' && !/\.(?:csv|tsv)$/i.test(st.cur || '');
    const pl = host.querySelector('[data-cv="plain"]'); pl.hidden = !/\.(?:csv|tsv|md)$/i.test(st.cur || ''); pl.textContent = plain.has(st.cur) ? '보기 좋게 보기' : '원래 글자로 보기';
    if (kind !== 'doc') host.querySelector('[data-cv="cmp"]').hidden = true;
    const pd = host.querySelector('[data-cv="pdf"]'); pd.hidden = kind !== 'doc'; pd.classList.toggle('on', asPdf.has(st.cur)); pd.textContent = asPdf.has(st.cur) ? '원래 보기로' : 'PDF로 보기';
    host.querySelector('.cv-tabs').innerHTML = st.files.length
      ? st.files.map((f) => `<button type="button" role="tab" class="cv-tab${f.path === st.cur ? ' cur' : ''}${f.unseen ? ' new' : ''}" data-cvfile="${esc(f.path)}" title="${esc(f.path)}">${esc(base(f.path))}</button>`).join('')
      : '';
    const inp = host.querySelector('.cv-pickin');
    if (inp.dataset.for && inp.dataset.for !== st.cur) { if (inp.dataset.auto && inp.value.startsWith(inp.dataset.auto)) inp.value = ''; delete inp.dataset.auto; delete inp.dataset.for; delete inp.dataset.unit; }
    inp.placeholder = kind === 'doc' ? (DocView.isSlides(st.cur) ? '슬라이드를 누르면 고칠 곳이 적혀요 · 직접 적어도 됩니다' : '고칠 곳을 누르면 몇 쪽인지 적혀요 · 직접 적어도 됩니다') : 'HTML 은 「고르기」를 켜고 미리보기를 누르세요 · 직접 적어도 됩니다';
    goLabel();
    if (reload) { lastMtime = null; tries = 0; draw(); checkNames(st.cur); }
  }
  /** AI 가 만든 파일에 명단 학생의 이름표가 있으면 「이름 되돌린 사본」 단추(P18 2026-12-16) */
  async function checkNames(p) {
    const b = host.querySelector('[data-cv="names"]'); b.hidden = true; if (!p || !window.Roster?.count()) return;
    try { const j = await (await fetch(`/api/roster/file?path=${encodeURIComponent(p)}`, { headers: Profile.headers() })).json(); if (p === S()?.cur && j.n) { b.hidden = false; b.textContent = `이름 되돌린 사본 ${j.n}`; } } catch {}
  }
  async function nameCopy(p) {
    try {
      const r = await fetch('/api/roster/file', { method: 'POST', headers: { 'content-type': 'application/json', ...Profile.headers() }, body: JSON.stringify({ path: p }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error);
      const yes = await Dialog.confirm(`이름 ${j.n}곳을 되돌린 사본을 같은 폴더에 만들었어요.\n${j.name}${j.left ? `\n\n${j.left}곳은 글자가 나뉘어 있어 바꾸지 못했어요. 파일에서 「학생」을 찾아 직접 고쳐 주세요.` : ''}\n\n이 사본에는 학생 이름이 들어 있어요.`, { okLabel: '열기', cancelLabel: '닫기' });
      if (yes) await fetch('/api/open', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: j.path }) });
    } catch (e) { Dialog.alert(e.message); }
  }
  const asPdf = new Set(); // 「PDF로 보기」를 켠 문서
  const keepY = new Map(); // HTML 경로 → 보던 자리(다시 그려도 그 자리)
  const plain = new Set(); // 표·글 모양 대신 원래 글자로 보는 파일(csv·md)
  let gone = false; // 지금 탭의 파일이 사라져 안내를 보이는 중
  let drawNo = 0, tries = 0, shown = null; // drawNo = 마지막 그리기 번호(늦게 끝난 앞 그리기를 버린다), shown = 지금 화면에 있는 문서
  function goLabel() { const inp = host.querySelector('.cv-pickin'); host.querySelector('.cv-go').textContent = curKind() === 'html' ? '이 부분 고쳐 줘' : inp.dataset.auto ? (inp.dataset.unit === '쪽' ? '이 쪽 고쳐 줘' : '이 슬라이드 고쳐 줘') : '이 파일 고쳐 줘'; }
  /** 문서에서 누른 곳 → 「고칠 곳」. 사용자가 뒤에 적은 말은 그대로 두고 앞의 자리만 바꾼다. 직접 적은 글(자리가 없는 글)은 지우지 않는다. */
  function picked(p, k) {
    if (p !== S()?.cur) return;
    const inp = host.querySelector('.cv-pickin'), auto = inp.dataset.auto || '', v = inp.value;
    const rest = auto && v.startsWith(auto) ? v.slice(auto.length) : v.trim() ? ` — ${v.trim()}` : '';
    inp.value = k.label + rest; inp.dataset.auto = k.label; inp.dataset.for = p; inp.dataset.unit = k.unit === '쪽' ? '쪽' : '슬라이드'; goLabel();
  }
  async function draw(mtime) {
    const no = ++drawNo; DocCompare.stop(); host.querySelector('[data-cv="cmp"]').classList.remove('on'); const view = host.querySelector('.cv-view'), st = S(), p = st?.cur, kind = curKind();
    if (kind !== 'doc') shown = null;
    if (!p) { view.innerHTML = `<div class="cv-empty">AI 가 HTML·그림·PDF·한글·워드·코드 파일을 만들거나 고치면 여기에 바로 보입니다.</div>`; return; }
    // 그리기 전에 그 파일의 바뀜 시각을 재어 기준으로 삼는다 — 그린 뒤 첫 확인까지의 틈에 바뀐 것을 놓치지 않게(P18 검사에서 발견)
    if (mtime == null) { try { const j = await (await fetch(`/api/file/stat?path=${encodeURIComponent(p)}`)).json(); if (j.exists) mtime = j.mtime; gone = !j.exists; } catch {} if (p !== S()?.cur || no !== drawNo) return; } else gone = false;
    lastMtime = mtime ?? null;
    if (gone) { shown = null; view.innerHTML = `<div class="cv-empty cv-err"><b>${esc(base(p))}</b><span>이 자리에 파일이 없어요. 지웠거나 옮겼을 수 있어요. 다시 생기면 저절로 보여 드려요.</span><span class="cv-errbtns"><button type="button" class="cv-chip" data-cv="drop">목록에서 빼기</button></span></div>`; return; }
    const v = `?v=${Math.round(mtime || Date.now())}`;
    if (kind === 'html') view.innerHTML = `<iframe class="cv-frame" sandbox="allow-scripts allow-popups allow-forms allow-modals" data-cvp="${esc(p)}" src="${fsUrl(p, v + (pick ? '&pick=1' : '') + (keepY.get(p) ? `&y=${keepY.get(p)}` : ''))}" title="${esc(base(p))}"></iframe>`;
    else if (kind === 'img') view.innerHTML = `<div class="cv-img"><img src="${fsUrl(p, v)}" alt="${esc(base(p))}"></div>`;
    else if (kind === 'pdf') view.innerHTML = `<iframe class="cv-frame" data-born="${Date.now()}" src="${fsUrl(p, v)}#navpanes=0&view=FitH" title="${esc(base(p))}"></iframe>`;
    else if (kind === 'video') view.innerHTML = `<div class="cv-img"><video controls src="${fsUrl(p, v)}"></video></div>`;
    else if (kind === 'audio') view.innerHTML = `<div class="cv-img"><audio controls src="${fsUrl(p, v)}"></audio></div>`;
    else if (kind === 'doc') return drawDoc(view, p, mtime, no);
    else {
      try {
        const r = await fetch(`/api/file/text?path=${encodeURIComponent(p)}`); const j = await r.json();
        if (!r.ok) throw new Error(j.error || r.status);
        if (p !== S()?.cur || no !== drawNo) return;
        const old = view.querySelector('.cv-text'), top = old?.dataset.cvp === p ? old.scrollTop : 0; // 같은 파일이면 보던 자리
        const nice = /\.(?:csv|tsv|md)$/i.test(p) && !plain.has(p) ? (/\.md$/i.test(p) ? mdView(j.text) : tableView(j.text, /\.tsv$/i.test(p))) : '';
        const lines = String(j.text).split(/\r?\n/);
        view.innerHTML = `${nice ? `<div class="cv-text cv-nice" data-cvp="${esc(p)}">${nice}</div>` : `<pre class="cv-code cv-text" data-cvp="${esc(p)}">${lines.map((l, i) => `<span class="ln">${i + 1}</span>${esc(l)}`).join('\n')}</pre>`}${j.truncated ? '<div class="cv-note">파일이 커서 앞부분만 보입니다</div>' : ''}`;
        view.querySelector('.cv-text').scrollTop = top;
      } catch (e) { view.innerHTML = `<div class="cv-empty">이 파일을 열지 못했습니다(${esc(e.message)})</div>`; }
    }
  }
  /** 쉼표 표(csv) → 표. 따옴표 속 쉼표·줄바꿈까지. 너무 길면 앞 2000줄. */
  function tableView(text, tab) {
    const sep = tab ? '\t' : (text.split('\n', 1)[0].match(/;/g) || []).length > (text.split('\n', 1)[0].match(/,/g) || []).length ? ';' : ',';
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length && rows.length < 2001; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"' && !cell) q = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    const more = rows.length > 2000; if (more) rows.length = 2000;
    const w = Math.min(100, Math.max(0, ...rows.map((r) => r.length)));
    return rows.length ? `<table class="cv-table">${rows.map((r, i) => `<tr><th>${i + 1}</th>${Array.from({ length: w }, (_, k) => `<td>${esc(r[k] ?? '')}</td>`).join('')}</tr>`).join('')}</table>${more ? '<p class="cv-more">앞 2000줄만 보입니다</p>' : ''}` : '';
  }
  const mdView = (text) => (text.trim() ? `<div class="cv-md">${Transcript.md(text)}</div>` : '');
  /** 문서: 먼저 PDF 로 바꾸고 쪽 그림을 준비해(pages) 다 되면 갈아 끼운다 — 바꾸는 동안 같은 문서의 앞 화면은 그대로 둔다. */
  async function drawDoc(view, p, mtime, no) {
    const live = () => no === drawNo && p === S()?.cur && open;
    if (shown !== p) view.innerHTML = '<div class="cv-wait">미리보기를 만드는 중… (처음에는 10초쯤 걸려요)</div>';
    else if (!view.querySelector('.cv-flash')) view.insertAdjacentHTML('beforeend', '<span class="cv-flash cv-work">새로 만드는 중…</span>');
    const q = `/api/doc?path=${encodeURIComponent(p)}&v=${Math.round(mtime || Date.now())}`;
    let err = '', info = null;
    try { const r = await fetch(`${q}&pages=1&keep=1`); const j = await r.json().catch(() => ({})); if (r.ok) info = j; else err = j.error || `오류 ${r.status}`; } catch { err = 'IRIS 와 연결이 끊겼어요. 잠시 뒤 다시 시도해 주세요.'; }
    if (!live()) return;
    if (!err) DocCompare.versions(p).then((l) => { if (p === S()?.cur) { const n = l.filter((x) => !x.cur).length, b = host.querySelector('[data-cv="cmp"]'); b.hidden = !n; b.textContent = `앞 판 ${n}`; } });
    if (!err && info.n && !asPdf.has(p)) { shown = p; tries = 0; return DocView.mount(view, p, info, { onPick: (k) => picked(p, k), onCompare: () => compare() }); }
    if (!err) { shown = p; tries = 0; view.innerHTML = `<iframe class="cv-frame" data-born="${Date.now()}" src="${q}#navpanes=0&view=FitH" title="${esc(base(p))}"></iframe>`; return; }
    shown = null;
    view.innerHTML = `<div class="cv-empty cv-err"><b>${esc(base(p))}</b><span>${esc(err)}</span><span class="cv-errbtns"><button type="button" class="cv-chip" data-cv="retry">다시 시도</button><button type="button" class="cv-chip" data-cv="app">원본 열기</button></span></div>`;
    // 막 저장되는 중이던 파일은 저절로 다시(최대 5번)
    if (mtime && Date.now() - mtime < 60_000 && tries++ < 5) setTimeout(() => { if (live()) draw(); }, 4000);
  }
  /** 앞 판과 비교 — 닫거나 되돌리거나 파일이 또 바뀌면 원래 보기로. */
  function compare() {
    const st = S(), p = st?.cur; if (!p || curKind() !== 'doc') return;
    const btn = host.querySelector('[data-cv="cmp"]'); if (btn.classList.contains('on')) { shown = null; return void draw(); }
    ++drawNo; shown = null; btn.classList.add('on');
    DocCompare.open(host.querySelector('.cv-view'), p, { page: DocView._state(p).page, onClose: () => { shown = null; draw(); }, onRestored: () => { shown = null; lastMtime = null; draw(); } });
  }
  // ── 실시간: 지금 탭의 바뀜 시각 ──
  async function check() {
    const p = S()?.cur; if (!open || !p || document.hidden) return;
    let j; try { j = await (await fetch(`/api/file/stat?path=${encodeURIComponent(p)}`)).json(); } catch { return; }
    if (p !== S()?.cur) return;
    if (!j.exists) { host.querySelector('.cv-live').classList.add('off'); return; }
    host.querySelector('.cv-live').classList.remove('off');
    if (gone) { tries = 0; return void draw(j.mtime); }
    if (lastMtime === null) { lastMtime = j.mtime; return; }
    if (j.mtime !== lastMtime) {
      tries = 0; await draw(j.mtime);
      if (p !== S()?.cur) return;
      host.querySelector('.cv-work')?.remove();
      const fl = document.createElement('span'); fl.className = 'cv-flash'; fl.textContent = '방금 바뀜'; host.querySelector('.cv-view').appendChild(fl); setTimeout(() => fl.remove(), 1800);
    }
  }
  function setOpen(v, { quiet } = {}) {
    ensure(); open = !!v && !!sid;
    host.hidden = !open; wrap.classList.toggle('cv-on', open);
    clearInterval(timer); timer = open ? setInterval(check, POLL_MS) : 0;
    applyWidth(); layout();
    if (!quiet) { const st = S(); if (st) { st.open = open; save(); } }
  }
  function show(v, { user } = {}) {
    if (!sid) return;
    const st = S(); if (user && !v) st.closedByUser = true; if (v) st.closedByUser = false;
    setOpen(v); render(true);
  }
  function ask() {
    const st = S(); if (!st?.cur || !composer) return;
    const inp = host.querySelector('.cv-pickin'), what = inp.value.trim();
    const auto = inp.dataset.for === st.cur && inp.dataset.auto && inp.value.startsWith(inp.dataset.auto) ? inp.dataset.auto : '';
    const head = auto ? `[캔버스] ${st.cur} 의 ${auto} 부분을 이렇게 고쳐 줘: ${inp.value.slice(auto.length).replace(/^[\s—·:-]+/, '').trim()}`
      : curKind() === 'html' && what
      ? `[캔버스] ${st.cur} 에서 「${what}」${inp.dataset.sel ? ` (위치: ${inp.dataset.sel})` : ''} 부분을 이렇게 고쳐 줘: `
      : `[캔버스] ${st.cur} 파일을 이렇게 고쳐 줘: ${what ? what + ' — ' : ''}`;
    composer.value = (composer.value.trim() ? composer.value.trimEnd() + '\n' : '') + head;
    composer.dispatchEvent(new Event('input', { bubbles: true }));
    composer.focus(); composer.setSelectionRange(composer.value.length, composer.value.length);
    inp.value = ''; delete inp.dataset.sel; delete inp.dataset.auto; delete inp.dataset.for; delete inp.dataset.unit; goLabel();
  }

  function init(o = {}) {
    composer = o.composer || null;
    ensure();
    // 대화 화면 머리줄 단추(모드 단추 앞)
    const head = $('#view-head'), anchor = head?.querySelector('.seg');
    if (head) {
      toggleBtn = document.createElement('button'); toggleBtn.type = 'button'; toggleBtn.className = 'icon-btn cv-toggle'; toggleBtn.hidden = true;
      toggleBtn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M13 4v16"/></svg><b></b>';
      toggleBtn.addEventListener('click', () => show(!open, { user: true }));
      head.insertBefore(toggleBtn, anchor || null);
    }
    document.addEventListener('keydown', (e) => { if (e.ctrlKey && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); if (sid) show(!open, { user: true }); } });
  }
  return { init, onItems, onSession, show, isOpen: () => open, _state: () => ({ sid, cwd, open, pick, st: S() }) };
})();
