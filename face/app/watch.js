// IRIS-Face · P18 17차(2026-12-27)
/* 지켜보기: 할 일 진행판(3) · 모든 대화 한눈에(9) · 멈춤과 헛돌기 알림(10) · 한 일 기록(11) · 켜 둔 프로그램(16) · 부탁마다 쓴 양(20) · 오류를 쉬운 말로(28).
   재는 일은 데몬(daemon/watch.mjs · programs.mjs)이, 말로 바꾸는 일은 app/plain.js 가 한다. AI 를 저절로 멈추거나 프로그램을 저절로 끄지 않는다. */
window.Watch = (() => {
  const $ = (s, r = document) => r.querySelector(s), esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), hm = (t) => new Date(t).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
  let opts = {}, chat = null, cost = null, dlg = null, prev = null, data = { id: null, todos: [], asks: [] }, no = 0, sig = '', rung = null, progs = [], hid = new Set(), mode = '', filter = '', timer = null, board = [], shut = localStorage.getItem('iris.todoShut') === '1';
  const btn = (k, t, cls = 'outline') => `<button type="button" class="text-btn ${cls}" data-wt="${k}">${esc(t)}</button>`;

  // ---------- 할 일 · 쓴 양 받아 오기 ----------
  async function load() { const s = opts.current(), my = ++no; if (!s || s.locked) { data = { id: null, todos: [], asks: [] }; return draw(); } try { const j = await opts.api('GET', `/api/sessions/${s.id}/watch`); if (my !== no) return; data = { id: s.id, ...j }; } catch { if (my !== no) return; data = { id: s.id, todos: [], asks: [] }; } draw(); if (mode === 'spend' && isOpen()) spend(); }
  function sync() { if (!chat) return; const s = opts.current(), k = s ? `${s.id}|${s.status}|${s.todoN || 0}` : ''; if (s?.id !== data.id) data = { id: s?.id || null, todos: [], asks: [] }; if (k !== sig) { sig = k; load(); } else draw(); strip(); }
  function draw() { todo(); costLine(); }

  // ---------- 3. 할 일 진행판 ----------
  function todo() {
    const l = opts.current() && Settings.get().todoShow !== false ? data.todos : [], side = $('#wt-side'), band = $('#wt-band'), wrap = $('#chat-wrap'), low = wrap.clientWidth < 980 || document.documentElement.classList.contains('mini') || /\b(cv-on|sd-on)\b/.test(wrap.className) || shut, el = low ? band : side, off = low ? side : band; off.hidden = true; wrap.classList.toggle('wt-on', !!l.length && !low); el.hidden = !l.length; if (!l.length) return;
    const n = l.filter((x) => x.s === 'done').length, now = l.find((x) => x.s === 'doing'), end = n === l.length, open = low ? band.dataset.open === '1' : true, head = `<div class="wt-h"><b>${end ? `할 일 ${l.length}개를 모두 끝냈어요` : `할 일 ${l.length}개 가운데 ${n}개 끝`}</b>${low && !open && now ? `<span>지금: ${esc(now.text)}</span>` : '<span></span>'}<button type="button" class="text-btn" data-wt="todo" aria-expanded="${open}">${low ? (open ? '접기' : '펴기') : '접기'}</button></div><div class="wt-bar" role="progressbar" aria-label="끝난 할 일" aria-valuemin="0" aria-valuemax="${l.length}" aria-valuenow="${n}"><i style="width:${Math.round(n / l.length * 100)}%"></i></div>`;
    const h = head + (open ? `<ol class="wt-l">${l.map((x) => `<li class="${x.s}"><i aria-hidden="true">${x.s === 'done' ? '✓' : x.s === 'doing' ? '▶' : '○'}</i><span>${esc(x.text)}${x.s === 'doing' ? '<small>하는 중</small>' : x.s === 'done' ? '<small class="sr">끝</small>' : ''}</span></li>`).join('')}</ol>` : ''); if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; el.querySelector('li.doing')?.scrollIntoView?.({ block: 'nearest' }); }
  }
  function toggleTodo() { const band = $('#wt-band'); if (band.hidden) { shut = true; band.dataset.open = '0'; } else if (band.dataset.open === '1') band.dataset.open = '0'; else if (shut && $('#chat-wrap').clientWidth >= 980) { shut = false; } else band.dataset.open = '1'; localStorage.setItem('iris.todoShut', shut ? '1' : '0'); todo(); }

  // ---------- 10. 멈춤과 헛돌기 · 16. 남은 프로그램 · 28. 다시 연결 ----------
  function strip() {
    const s = opts.current(), el = $('#watch-strip'), l = []; if (s?.retry) l.push(`<p><b>인터넷 연결이 잠깐 끊겼어요</b><span>하실 일은 없어요. AI가 다시 해 보고 있어요 (${esc(s.retry.replace('/', '번째 · 모두 '))}번).</span></p>`);
    const x = s?.stall; if (x) l.push(`<p class="bad"><b>${x.kind === 'loop' ? `같은 일이 ${x.n}번 연달아 안 됐어요` : `${Plain.dur(Date.now() - x.since)}째 새 소식이 없어요`}</b><span>${x.what ? `「${esc(x.what)}」에서 나아가지 못하고 있어요.` : 'AI가 오래 생각하고 있거나 멈췄을 수 있어요.'}${x.why ? ` ${esc(x.why)}` : ''}</span>${btn('other', '다른 방법으로 시키기', 'accent')}${btn('stop', '멈추기')}${btn('wait', '더 기다리기', '')}</p>`);
    const g = s && s.status !== 'busy' ? progs.filter((p) => p.sid === s.id && !hid.has(p.key)) : []; if (g.length) l.push(`<p><b>켜 둔 프로그램 ${g.length}개</b><span>일은 끝났는데 아직 켜져 있어요: ${esc(g.slice(0, 2).map((p) => p.name).join(', '))}${g.length > 2 ? ' 외' : ''}</span>${btn('progs', '보고 끄기')}${btn('keep', '그대로 두기', '')}</p>`);
    const h = l.join(''); el.hidden = !h; if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; }
  }
  function ring(list) { const now = new Map(list.filter((s) => s.stall).map((s) => [`${s.id}|${s.stall.kind}|${s.stall.at}`, s])); if (rung) for (const [k, s] of now) if (!rung.has(k)) opts.ring(s, s.stall.kind === 'loop' ? `같은 일이 ${s.stall.n}번 연달아 안 됐어요` : '한참 새 소식이 없어요'); rung = new Set(now.keys()); if (isOpen() && mode === 'board') loadBoard(); }
  async function act(k, b) { const s = opts.current(); if (!s) return; b.disabled = true; try { if (k !== 'wait') opts.hold(s.id); await opts.api('POST', `/api/sessions/${s.id}/watch`, { act: k }); if (k === 'other') opts.note('다른 방법으로 해 달라고 보냈어요'); } catch (e) { b.disabled = false; opts.alert(e.message); } }

  // ---------- 20. 답 아래 한 줄 ----------
  const pct = (a) => (a.pct ? `${a.win === 'week' ? '이번 주' : '5시간'} 몫의 약 ${a.pct < 1 ? '1% 아래' : `${Math.round(a.pct)}%`}` : '');
  function costLine() {
    const s = opts.current(), l = chat.querySelectorAll('.msg.user, .msg.assistant'), z = l[l.length - 1], at = opts.ready() && Settings.get().spendShow !== false && z?.classList.contains('assistant') ? z : null, a = data.id === s?.id ? data.asks.at(-1) : null; if (!at || !a || a.ms < 1000 || at.querySelector('.wt-err')) return cost.remove();
    const t = Safe.last(), n = t && Math.abs(t.at - a.at) < 60000 ? t.files.length + (t.more || 0) : 0, many = data.asks.filter((x) => x.tok).length > 1, w = [Plain.dur(a.ms), n ? `파일 ${n}개 바꿈` : '', pct(a) || (many && a.share ? `이 대화에서 쓴 양의 ${Math.max(1, Math.round(a.share * 100))}%` : '')].filter(Boolean).join(' · ');
    const h = `<span data-t="${esc(w)}"></span>${many ? '<button type="button" class="text-btn" data-wt="spend" data-t="많이 쓴 부탁 보기" aria-label="많이 쓴 부탁 보기"></button>' : ''}`; if (cost.dataset.h !== h) { cost.dataset.h = h; cost.innerHTML = h; } if (cost.parentElement === at) return; const low = chat.scrollTop + chat.clientHeight >= chat.scrollHeight - 40, f = at.querySelector(':scope > .follow'); if (f) f.before(cost); else at.append(cost); if (low) chat.scrollTop = chat.scrollHeight;
  }

  // ---------- 28. 오류를 쉬운 말로 ----------
  /** AI 회사가 돌려준 오류 답: 쉬운 말 + 원래 글 */
  function dress(el, it) { if (!it?.err) return; const b = $('.bubble', el), p = Plain.error(it.text) || { t: 'AI가 답을 만들지 못했어요.', s: '잠시 뒤에 다시 보내 보세요.' }; if (b) { b.classList.add('wt-err'); b.innerHTML = `<b>${esc(p.t)}</b>${p.s ? ` <span>${esc(p.s)}</span>` : ''}<details><summary>원래 글</summary><code>${esc(it.text)}</code></details>`; } }

  // ---------- 창 하나에 넷 ----------
  const isOpen = () => !!dlg && !dlg.hidden, TITLE = { board: '모든 대화 한눈에', log: '한 일 기록', progs: 'AI가 켜 둔 프로그램', spend: '많이 쓴 부탁' };
  function build() { dlg = document.createElement('div'); dlg.id = 'watch-dlg'; dlg.className = 'srch'; dlg.hidden = true; document.body.append(dlg); dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-x]')) return void close(); click(e); }); dlg.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); dlg.addEventListener('submit', (e) => { e.preventDefault(); const f = e.target.closest('[data-wt-say]'); if (f) say(f); }); }
  function open(m) { if (!dlg) build(); if (!isOpen()) prev = document.activeElement; mode = m; dlg.dataset.mode = m; dlg.hidden = false; dlg.innerHTML = `<div class="srch-box sf-box wt-box ${m}" role="dialog" aria-modal="true" aria-label="${TITLE[m]}"><div class="kp-h"><b>${TITLE[m]}</b><span class="srch-n"></span><button type="button" class="icon-btn" data-x title="닫기 (Esc)" aria-label="닫기">✕</button></div>${m === 'log' ? `<div class="srch-ag wt-f">${[['', '모두'], ['read', '읽음'], ['edit', '고침'], ['run', '실행'], ['web', '인터넷']].map(([k, t]) => `<button type="button" class="seg-btn" data-k="${k}">${t}</button>`).join('')}</div>` : ''}<div class="wt-body" tabindex="0"><p class="sf-empty">불러오고 있어요.</p></div></div>`; clearInterval(timer); $('[data-x]', dlg).focus(); if (m === 'board') { loadBoard(); timer = setInterval(loadBoard, 2000); } else if (m === 'log') log(true); else if (m === 'progs') loadProgs(true); else { spend(); load(); } }
  function close() { if (!isOpen()) return false; dlg.hidden = true; clearInterval(timer); (prev?.isConnected && prev.offsetParent ? prev : $('#composer-text'))?.focus?.(); return true; }
  const body = (h) => { const b = $('.wt-body', dlg); if (b && b.dataset.h !== h) { b.dataset.h = h; b.innerHTML = h; } }, count = (t) => { $('.srch-n', dlg).textContent = t; };

  // 9. 모든 대화 한눈에
  async function loadBoard() { try { board = (await opts.api('GET', '/api/board')).list; } catch { return; } if (isOpen() && mode === 'board') drawBoard(); }
  function drawBoard() {
    const f = dlg.querySelector('[data-wt-say] input:focus'), typing = f || [...dlg.querySelectorAll('[data-wt-say] input')].some((x) => x.value); if (typing) return; const by = new Map(board.map((x) => [x.id, x])), day = Date.now() - 86400000;
    const l = opts.sessions().filter((s) => by.has(s.id)).map((s) => { const c = by.get(s.id), v = opts.view(s), wait = v === 'attention', on = ['busy', 'delegated', 'waiting'].includes(v); return { s, c, wait, on, k: wait ? 0 : s.stall ? 1 : on ? 2 : c.ask ? 3 : 4 }; }).filter((x) => x.k < 4 || !['exited', 'dead'].includes(x.s.status) || new Date(x.s.lastAt || x.s.startedAt) > day).sort((a, b) => a.k - b.k);
    count(l.length ? `일하는 중 ${l.filter((x) => x.on).length} · 내 답을 기다림 ${l.filter((x) => x.k === 0 || x.k === 3).length}` : '');
    body(l.length ? `<div class="wt-cards">${l.map(card).join('')}</div>` : '<p class="sf-empty">지금 열린 대화가 없어요.</p>');
  }
  function card({ s, c, wait, on, k }) {
    const g = s.asks?.[0], p = wait && !g ? s.prompt : null, q = wait || k === 3, min = c.since && on ? Math.floor((Date.now() - c.since) / 60000) : 0, st = q ? '내 답을 기다려요' : s.stall ? '나아가지 못하고 있어요' : on ? `일하는 중${c.since ? ` · ${min ? `${min >= 60 ? `${Math.floor(min / 60)}시간 ` : ''}${min % 60}분째` : '방금 시작'}` : ''}` : '끝났어요';
    const easy = p && !p.multi && !p.tabs && p.kind !== 'raw' && p.options?.length && p.options.length <= 5, text = g ? g.title : p ? p.question || p.title : s.stall ? `「${s.stall.what || '생각'}」에서 멈춰 있어요` : k === 3 ? c.ask : c.now;
    const a = g ? `<div class="wt-a">${[['no', '하지 않기'], ['once', '이번만 허락']].map(([h, t]) => `<button type="button" class="text-btn outline" data-gd="${h}" data-gk="${esc(g.k)}">${t}</button>`).join('')}</div>` : easy ? `<div class="wt-a">${p.options.map((o, i) => `<button type="button" class="text-btn outline" data-op="${i}">${esc(Plain.cut(o.label, 60))}</button>`).join('')}</div>` : k === 3 ? '<form class="wt-a" data-wt-say><input type="text" class="pick" maxlength="2000" placeholder="여기서 바로 답하기" aria-label="답"><button type="submit" class="text-btn accent">보내기</button></form>' : '';
    return `<section class="wt-c${q ? ' q' : ''}${s.stall ? ' bad' : ''}" data-id="${esc(s.id)}"><button type="button" class="wt-o" data-go><b>${esc(opts.name(s))}</b><small>${esc(opts.agent(s.agent))}</small></button><span class="wt-s ${q ? 'q' : on ? 'on' : ''}">${st}</span><p>${g?.detail ? `${esc(text)}<code>${esc(Plain.cut(g.detail, 160))}</code>` : esc(Plain.cut(text, 160)) || '아직 한 일이 없어요'}</p>${c.all ? `<div class="wt-bar"><i style="width:${Math.round(c.done / c.all * 100)}%"></i></div><small>할 일 ${c.all}개 가운데 ${c.done}개 끝</small>` : ''}${a}</section>`;
  }
  async function say(f) { const id = f.closest('[data-id]').dataset.id, i = $('input', f), t = i.value.trim(); if (!t) return; $('button', f).disabled = true; try { await opts.send(id, t); i.value = ''; i.blur(); await loadBoard(); } catch (e) { $('button', f).disabled = false; opts.alert(e.message); } }

  // 11. 한 일 기록
  const undone = (t) => [['읽었어요', '읽지 못했어요'], ['고쳤어요', '고치지 못했어요'], ['썼어요', '쓰지 못했어요'], ['찾아봤어요', '찾지 못했어요']].reduce((s, [a, b]) => (s.endsWith(a) ? s.slice(0, -a.length) + b : s), t);
  const KIND = { read: '읽음', edit: '고침', run: '실행', web: '인터넷', etc: '그 밖' };
  function log(first) {
    const items = opts.items(), bad = new Set(), queue = []; for (const it of items) { if (it.kind === 'tool' && !it.tid) queue.push(it); else if (it.kind === 'tool_result') { const c = it.tid || queue.shift(); if (c && Plain.failed(it)) bad.add(c); } }
    const rows = []; for (const it of items) { if (it.kind === 'user') rows.push({ ask: Plain.cut(it.text, 90), t: it.t }); else if (it.kind === 'tool' || it.kind === 'subagent') { const x = Plain.step(it); if (!filter || x.kind === filter) rows.push({ ...x, t: it.t, bad: bad.has(it.tid || it) }); } }
    const l = rows.filter((r, i) => !r.ask || (rows[i + 1] && !rows[i + 1].ask)), n = l.filter((r) => !r.ask).length, cutAt = Math.max(0, l.length - 1000), b = $('.wt-body', dlg), low = first || b.scrollTop + b.clientHeight >= b.scrollHeight - 40; for (const x of dlg.querySelectorAll('.wt-f [data-k]')) { x.classList.toggle('active', x.dataset.k === filter); x.setAttribute('aria-pressed', String(x.dataset.k === filter)); }
    count(n ? `${n.toLocaleString()}가지` : ''); body(n ? `${cutAt ? '<p class="sf-empty">너무 많아 최근 것만 보여 드려요.</p>' : ''}<ol class="wt-log">${l.slice(cutAt).map((r) => (r.ask ? `<li class="ask"><b>${esc(r.ask)}</b></li>` : `<li class="${r.bad ? 'bad' : ''}"><time>${r.t ? hm(r.t) : ''}</time><span>${esc(r.bad ? undone(r.text) : r.text)}${r.bad ? '<em>안 됐어요</em>' : ''}<details><summary>원래 명령</summary><code>${esc(r.raw)}</code></details></span><small class="k-${r.kind}">${KIND[r.kind]}</small></li>`)).join('')}</ol>` : '<p class="sf-empty">아직 한 일이 없어요.</p>'); if (low) b.scrollTop = b.scrollHeight;
  }
  function onItems() { if (isOpen() && mode === 'log' && !dlg.querySelector('.wt-log details[open]')) log(false); }

  // 16. 켜 둔 프로그램
  async function loadProgs(scan) { try { progs = (await opts.api('GET', `/api/programs${scan ? '?scan=1' : ''}`)).list; } catch { return; } strip(); if (isOpen() && mode === 'progs') drawProgs(); }
  function drawProgs() { count(progs.length ? `모두 ${progs.reduce((n, p) => n + p.mb, 0).toLocaleString()}MB` : ''); body(progs.length ? `<ul class="wt-p">${progs.map((p) => `<li><span><b>${esc(p.name)}</b><small>${esc(p.title || '이름 없는 대화')}${p.gone ? '(닫힘)' : ''} · ${Plain.dur(Math.floor((Date.now() - p.start) / 60000) * 60000 || 1000)}째 · 메모리 ${p.mb.toLocaleString()}MB</small><details><summary>원래 명령</summary><code>${esc(p.cmd)}</code></details></span><button type="button" class="text-btn outline" data-off="${esc(p.key)}">끄기</button></li>`).join('')}</ul><p class="sf-empty">IRIS의 AI가 켠 것만 보여요. 직접 켜신 프로그램은 여기에 나오지 않아요.</p>` : '<p class="sf-empty">AI가 켜 두고 끄지 않은 프로그램이 없어요.</p>'); }
  async function off(b) { const p = progs.find((x) => x.key === b.dataset.off); if (!p) return; const why = p.win ? '창이 열려 있는 프로그램이에요. 저장하지 않은 내용은 사라져요.' : p.busy ? '이 대화의 AI가 아직 일하고 있어서, 쓰는 중일 수 있어요.' : ''; if (why && !(await opts.confirm(`「${p.name}」을(를) 끌까요?\n\n${why}`, { okLabel: '끄기', danger: true }))) return; b.disabled = true; b.textContent = '끄는 중'; try { const j = await opts.api('POST', '/api/programs', { key: p.key }); progs = j.list; if (!j.ok) opts.alert('이 프로그램을 끄지 못했어요. 컴퓨터를 다시 켜면 꺼져요.'); } catch (e) { opts.alert(e.message); } strip(); if (isOpen() && mode === 'progs') drawProgs(); }

  // 20. 많이 쓴 부탁
  function spend() { const l = data.asks.filter((a) => a.tok).sort((a, b) => b.tok - a.tok).slice(0, 30), top = l[0]?.tok || 1; count(l.length ? '많이 쓴 차례' : ''); body(l.length ? `<ol class="wt-sp">${l.map((a) => `<li><span>${esc(a.text)}</span><small>${hm(a.at)} · ${Plain.dur(a.ms)} · 이 대화에서 쓴 양의 ${a.share < 0.01 ? '1% 아래' : `${Math.round(a.share * 100)}%`}${a.pct ? ` · ${pct(a)}` : ''}</small><div class="wt-bar"><i style="width:${Math.max(1, Math.round(a.tok / top * 100))}%"></i></div></li>`).join('')}</ol><p class="sf-empty">기록으로 어림한 값이에요. 보조 AI가 쓴 양은 들어 있지 않아요.</p>` : '<p class="sf-empty">아직 잰 것이 없어요.</p>'); }

  function click(e) {
    const b = e.target.closest('button'); if (!b) return; const id = b.closest('[data-id]')?.dataset.id, s = id && opts.sessions().find((x) => x.id === id); if (b.dataset.k != null) { filter = b.dataset.k; $('.wt-body', dlg).dataset.h = ''; return void log(true); } if (b.dataset.off) return void off(b);
    if (b.dataset.go != null) { close(); return void opts.go(id); } if (b.dataset.op != null && s?.prompt) { const o = s.prompt.options[+b.dataset.op]; for (const x of b.parentElement.children) x.disabled = true; if (o) opts.key(id, o.key); return void setTimeout(loadBoard, 600); }
    if (b.dataset.gd) { for (const x of b.parentElement.children) x.disabled = true; opts.api('POST', `/api/sessions/${id}/guard`, { k: b.dataset.gk, how: b.dataset.gd }).then(loadBoard, (x) => opts.alert(x.message)); }
  }
  const onWt = (e) => { const b = e.target.closest('[data-wt]'); if (!b) return; e.stopPropagation(); const k = b.dataset.wt; if (k === 'todo') toggleTodo(); else if (k === 'spend' || k === 'progs') open(k); else if (k === 'keep') { for (const p of progs) if (p.sid === opts.current()?.id) hid.add(p.key); strip(); } else act(k, b); };
  function init(o) {
    opts = o; chat = $('#chat'); cost = document.createElement('div'); cost.className = 'wt-cost'; for (const el of [cost, $('#wt-side'), $('#wt-band'), $('#watch-strip')]) el.addEventListener('click', onWt); $('#btn-log').onclick = () => open('log'); $('#btn-spend').onclick = () => open('spend'); $('#btn-board').onclick = () => open('board'); $('#btn-progs').onclick = () => open('progs');
    new MutationObserver(() => costLine()).observe(chat, { childList: true }); new ResizeObserver(() => todo()).observe($('#chat-wrap')); new MutationObserver(() => todo()).observe($('#chat-wrap'), { attributes: true, attributeFilter: ['class'] }); // 캔버스 · 나란히 보기가 열리면 띠로 setInterval(() => { if (opts.current()?.stall?.kind === 'quiet') strip(); }, 20000); sync(); loadProgs(false);
  }
  return { init, sync, ring, dress, open, close, isOpen, onItems, onPrograms: () => loadProgs(false) };
})();
