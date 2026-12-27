// IRIS-Face · P18 15차(2026-12-27)
/* 안심하고 맡기기: 바꾼 파일 보고 되돌리기 · 계획 먼저 · 위험한 일 앞에서 묻기 · 연습 폴더 · 한 일 확인표.
   판단과 파일 일은 모두 데몬(daemon/safety.mjs)이 하고 여기는 보여 주고 묻기만 한다. 답 속에 넣는 단추 글자는 data-t + CSS(찾기·복사에 안 섞이게). */
window.Safe = (() => {
  const $ = (s, r = document) => r.querySelector(s), esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const KIND = { edit: '고침', new: '새로', gone: '지움' }, NONE = { big: '이 폴더는 파일이 많거나 커서', slow: '폴더를 살피는 데 오래 걸려서', grew: '일하는 동안 폴더가 너무 커져서', error: '폴더를 읽지 못해서' };
  const btn = (k, t, more = '') => `<button type="button" class="text-btn outline" data-sf="${k}" data-t="${esc(t)}" aria-label="${esc(t)}"${more}></button>`;
  let opts = {}, chat = null, card = null, planCard = null, dlg = null, turns = [], of = null, pick = null, prev = null, no = 0, seen = new Set();
  const planSet = new Map(); let practice = false; // 대화 → 켬/끔(안 정했으면 계획 중인 대화는 켬)

  // ---------- 켜고 끄기 ----------
  const agent = () => opts.current()?.agent || opts.agent();
  const plan = (s) => (s?.agent || (s ? '' : opts.agent())) !== 'local' && (planSet.get(s?.id || '') ?? !!s?.plan);
  function setPlan(on, id = opts.current()?.id || '') { planSet.set(id, on); sync(); }
  /** 보낼 때 함께 싣는 것 */
  const extra = (s) => ({ ...(plan(s) ? { plan: true } : {}), ...(!s && practice && opts.agent() !== 'local' ? { practice: true } : {}) });
  function sent(s) { planSet.delete(s?.id || ''); if (!s) practice = false; sync(); }
  function strip() {
    const s = opts.current(), local = agent() === 'local', p = plan(s), pr = !s && practice && !local, el = $('#safe-strip'), b = $('#btn-plan'), q = $('#btn-practice');
    b.hidden = local; b.setAttribute('aria-pressed', String(p)); b.classList.toggle('active', p); q.hidden = !!s || local; q.setAttribute('aria-pressed', String(pr)); q.classList.toggle('on', pr);
    const l = []; if (p) l.push(`<p><b>계획 먼저</b><span>${s?.plan ? '파일은 그대로 두고 계획만 고쳐요. 끄고 보내면 바로 일을 시작해요.' : '이번에는 파일을 건드리지 않고 할 일의 순서만 받아 봐요.'}</span><button type="button" class="text-btn" data-off="plan">끄기</button></p>`);
    if (pr) l.push('<p><b>연습 폴더</b><span>폴더를 복사해 그 안에서만 일해요. 마음에 들면 진짜 폴더에 넣을 수 있어요.</span><button type="button" class="text-btn" data-off="practice">끄기</button></p>');
    const h = l.join(''); if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; } el.hidden = !l.length;
  }

  // ---------- 위험한 일 앞에서 묻기 ----------
  function guard() {
    const s = opts.current(), x = s?.asks?.[0], el = $('#guard'), key = x ? x.k : ''; if (el.dataset.k === key) return; el.dataset.k = key; el.hidden = !x; if (!x) { el.innerHTML = ''; return; }
    const secret = x.group === 'secret', more = s.asks.length - 1;
    const n = x.kind === 'delete' && x.count != null ? (x.count || x.countMore ? `파일 ${x.countMore ? '5,000개 넘게' : `${x.count.toLocaleString()}개`}가 지워져요.` : '지울 파일은 찾지 못했어요.') : '';
    const why = { delete: '지운 파일은 휴지통에 남지 않아요.', publish: '한번 나가면 되돌리기 어려워요.', discard: '저장하지 않은 내용은 다시 찾을 수 없어요.', system: '다른 프로그램에도 영향을 줄 수 있어요.', data: '저장된 자료가 사라져요.', pay: '실제로 돈이 나갈 수 있어요.', secret: '비밀번호나 열쇠가 들어 있을 수 있어요. 허락하면 내용이 AI 회사 서버로 갈 수 있어요.' }[x.kind] || '';
    el.innerHTML = `<div class="ap-head"><span class="ap-badge">!</span><span class="ap-title">${esc(x.title)}</span>${more ? `<span class="ap-hint">기다리는 것 ${more}개 더</span>` : ''}</div>
      <p class="sf-why">${n ? `<b>${n}</b> ` : ''}${why}</p><pre class="ap-body cmd">${esc(x.detail)}</pre>
      <div class="ap-actions"><button type="button" class="ap-act" data-how="no">하지 않기</button><button type="button" class="ap-act" data-how="once">이번만 허락</button><button type="button" class="ap-act" data-how="always">${secret ? '이 대화에서는 계속 허락' : '이런 일은 이 대화에서 계속 허락'}</button></div>`;
    el.querySelectorAll('[data-how]').forEach((b) => { b.onclick = async () => { el.querySelectorAll('button').forEach((y) => { y.disabled = true; }); try { await opts.api('POST', `/api/sessions/${s.id}/guard`, { k: x.k, how: b.dataset.how }); } catch (e) { el.dataset.k = ''; guard(); opts.alert(e.message); } }; });
  }
  function ring(list) { const now = new Set(); for (const s of list) for (const x of s.asks || []) { now.add(x.k); if (!seen.has(x.k)) opts.ring(s, x); } seen = now; }

  // ---------- 연습 폴더 띠 ----------
  function band() {
    const s = opts.current(), p = s?.practice, el = $('#pr-band'); el.hidden = !p; if (!p || el.dataset.id === s.id) return; el.dataset.id = s.id;
    el.innerHTML = `<span><b>연습 폴더에서 일하는 중</b> 진짜 폴더 「${esc(p.from.split(/[\\/]/).filter(Boolean).pop())}」는 그대로예요.${p.left ? ` 비밀 파일 ${p.left}개는 복사하지 않았어요.` : ''}</span><button type="button" class="text-btn accent" data-pr="see">진짜 폴더에 넣기</button><button type="button" class="text-btn" data-pr="drop">버리기</button>`;
  }
  async function drop() {
    const s = opts.current(); if (!s?.practice || !(await opts.confirm('연습한 것을 모두 버릴까요?\n\n연습 폴더와 이 대화가 함께 없어져요. 진짜 폴더는 그대로예요.', { okLabel: '버리기', danger: true }))) return;
    try { await opts.api('DELETE', `/api/sessions/${s.id}?drop=1`); opts.gone(s.id); } catch (e) { opts.alert(e.message); }
  }

  // ---------- 바꾼 파일 카드 · 계획 카드(마지막 답 아래) ----------
  async function load() { const s = opts.current(), my = ++no; if (!s || s.locked) { turns = []; of = null; return draw(); } try { const j = await opts.api('GET', `/api/sessions/${s.id}/turns`); if (my !== no) return; turns = j.list; of = s.id; } catch { if (my !== no) return; turns = []; } draw(); if (isOpen() && dlg.dataset.mode !== 'practice') show(); }
  function lastAnswer() { const l = chat.querySelectorAll('.msg.user, .msg.assistant'), a = l[l.length - 1]; return opts.ready() && a?.classList.contains('assistant') ? a : null; }
  function put(el, at) { if (!at) return el.remove(); if (el.parentElement === at) return; const low = chat.scrollTop + chat.clientHeight >= chat.scrollHeight - 40, f = at.querySelector(':scope > .follow'); if (f) f.before(el); else at.append(el); if (low) chat.scrollTop = chat.scrollHeight; }
  function draw() {
    const s = opts.current(), at = s ? lastAnswer() : null, t = of === s?.id ? turns.at(-1) : null, show = at && t && (t.files.length || t.none);
    if (show) {
      const n = t.files.length + (t.more || 0), un = t.files.filter((f) => f.undone).length, names = t.files.slice(0, 3).map((f) => f.name.split('/').pop()).join(', ');
      const lk = t.files.filter((f) => f.lock && !f.undone), h = t.files.length ? `${lk.length ? `<span class="sf-t bad" data-t="${esc(`잠근 파일 ${lk.length}개가 바뀌었어요`)}"></span>${lk.some((f) => f.can) ? btn('unlock', '잠근 것만 되돌리기') : ''}` : ''}<span class="sf-t" data-t="${esc(`${t.applied ? '진짜 폴더에 넣은' : '이번에 바꾼'} 파일 ${n}개${un ? ` · ${un}개 되돌림` : ''}`)}"></span><span class="sf-n" data-t="${esc(names + (n > 3 ? ' 외' : ''))}"></span>${btn('see', '바뀐 곳 보기')}${un < t.files.length ? btn('undo', '모두 되돌리기') : btn('redo', '다시 적용')}` : `<span class="sf-n" data-t="${esc(`${NONE[t.none] || ''} 이번에 바꾼 것은 되돌릴 수 없어요.`)}"></span>`;
      if (card.dataset.h !== h) { card.dataset.h = h; card.innerHTML = h; }
    }
    put(card, show ? at : null); plans(s, at);
  }
  function plans(s, at) {
    if (!at || !s.plan || !plan(s)) return put(planCard, null); if (planCard.parentElement === at) return;
    const l = [...at.querySelectorAll('.bubble ol > li')].filter((x) => !x.parentElement.closest('li')).map((x) => x.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 40);
    planCard.innerHTML = `<span class="sf-t" data-t="${l.length ? '할 일을 고르고 시작하세요' : '이 계획대로 시작할까요?'}"></span>${l.length ? `<span class="sf-steps">${l.map((x, i) => `<label data-t="${esc(`${i + 1}. ${x.slice(0, 120)}`)}"><input type="checkbox" checked aria-label="${esc(x.slice(0, 120))}"></label>`).join('')}</span>` : ''}<span class="sf-row">${btn('go', '이대로 시작')}${btn('fix', '계획 고치기')}${btn('quit', '그만두기')}</span>`;
    planCard.querySelector('[data-sf="go"]').className = 'text-btn accent'; planCard._l = l; put(planCard, at);
  }
  async function start() {
    const c = [...planCard.querySelectorAll('input')], no = c.map((x, i) => (x.checked ? 0 : i + 1)).filter(Boolean); if (c.length && no.length === c.length) return opts.alert('할 일을 하나 이상 골라 주세요.');
    const t = `세운 계획대로 시작해 주세요.${no.length ? `\n다음 단계는 하지 마세요:\n${no.map((i) => `${i}. ${planCard._l[i - 1]}`).join('\n')}` : ''}`; setPlan(false); if (!(await opts.go(t))) opts.note('입력창에 넣었어요. 확인하고 보내 주세요');
  }

  // ---------- 바뀐 곳 보기 창 ----------
  const isOpen = () => !!dlg && !dlg.hidden;
  function build() {
    dlg = document.createElement('div'); dlg.id = 'safe-dlg'; dlg.className = 'srch'; dlg.hidden = true; document.body.append(dlg);
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg || e.target.closest('[data-x]')) return void close(); const f = e.target.closest('[data-f]'); if (e.target.closest('input')) return;
      const m = e.target.closest('[data-mv]'); if (m) return void move(m.dataset.mv === 'back', m.dataset.n ? [m.dataset.n] : null); const w = e.target.closest('[data-rw]'); if (w) return void rewind(w.dataset.rw, w.dataset.dir !== 'redo'); const v = e.target.closest('[data-view]'); if (v) { dlg.dataset.mode = v.dataset.view; return void show(); } const k = e.target.closest('[data-lock]'); if (k) return void lockFile(k.dataset.lock); if (e.target.closest('[data-apply]')) return void apply(); if (f) { pick.name = f.dataset.f; diff(); }
    });
    dlg.addEventListener('change', (e) => { if (e.target.matches('.sf-turn')) { pick = { turn: e.target.value, name: null }; show(); } }); dlg.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
  }
  const shell = (title, side, foot) => { dlg.innerHTML = `<div class="srch-box sf-box" role="dialog" aria-modal="true" aria-label="${title}"><div class="kp-h"><b>${title}</b>${side}<button type="button" class="icon-btn" data-x title="닫기 (Esc)" aria-label="닫기">✕</button></div><div class="sf-main"><div class="sf-list"></div><div class="sf-diff" tabindex="0"></div></div><div class="kp-foot">${foot}</div></div>`; };
  const when = (t) => new Date(t).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
  function open(many = false) { if (!dlg) build(); prev = document.activeElement; dlg.dataset.mode = many ? 'rewind' : 'turns'; const t = turns.filter((x) => x.files.length).at(-1); pick = { turn: t?.id, name: null }; dlg.hidden = false; show(); $('[data-x]', dlg)?.focus(); }
  function close() { if (!isOpen()) return false; dlg.hidden = true; (prev?.isConnected && prev.offsetParent ? prev : $('#composer-text'))?.focus?.(); return true; }
  /** 여러 부탁을 거슬러 되돌리기(16차 32번): 새것이 위. 어느 부탁 뒤의 모습으로 갈지 고른다 */
  function showMany(msg) {
    const l = turns.filter((x) => x.files.length || x.none), live = (t) => t.files.some((f) => f.can && !f.undone), first = l.findIndex((t) => t.files.some((f) => f.undone)), gaps = l.filter((t) => t.none || t.loose).length;
    shell('여러 부탁 되돌리기', '<span class="srch-n"></span>', `<span class="sf-msg" role="status">${esc(msg || (gaps ? '폴더가 커서 일부만 보관한 부탁이 있어요. 그 부탁이 바꾼 것은 남을 수 있어요.' : '되돌린 뒤에도 「다시 적용」으로 돌아올 수 있어요.'))}</span>${first >= 0 ? `<button type="button" class="text-btn outline" data-rw="${l[first].id}" data-dir="redo">다시 적용</button>` : ''}<button type="button" class="text-btn" data-view="turns">파일마다 보기</button>`); $('.sf-box', dlg).classList.add('one');
    const after = (i) => l.slice(i + 1).some(live), row = (t, i) => { const n = t.files.length + (t.more || 0), un = n > 0 && t.files.every((f) => f.undone || !f.can) && t.files.some((f) => f.undone); return `<li class="${un ? 'un' : ''}"><time>${when(t.at)}</time><span>${esc(t.text.replace(/\s+/g, ' ').slice(0, 80) || '부탁')}<small>${un ? '되돌림' : n ? `파일 ${n}개` : '되돌릴 수 없음'}</small></span>${after(i) ? `<button type="button" class="text-btn outline" data-rw="${l[i + 1].id}">이때 모습으로</button>` : i === l.length - 1 && !un ? '<small>지금 모습</small>' : ''}</li>`; };
    $('.sf-list', dlg).innerHTML = l.length ? `<ol class="sf-many">${l.map(row).reverse().join('')}<li><time></time><span>부탁하기 전 처음 모습${turns.length >= 30 ? '<small>보관한 30번 앞</small>' : ''}</span>${l.some(live) ? `<button type="button" class="text-btn outline" data-rw="${l[0].id}">처음 모습으로</button>` : ''}</li></ol>` : '<p class="sf-empty">이 대화에서 바꾼 파일이 아직 없어요.</p>';
  }
  async function rewind(from, back) {
    if (move.on) return; move.on = true; for (const b of dlg.querySelectorAll('[data-rw]')) b.disabled = true;
    try { const id = of, r = await opts.api('POST', `/api/sessions/${id}/turns`, { from, back }), msg = kept(r, back ? '되돌렸어요' : '다시 적용했어요'); if (opts.current()?.id !== id) return; turns = (await opts.api('GET', `/api/sessions/${id}/turns`)).list; draw(); if (isOpen()) show(msg); }
    catch (e) { opts.alert(e.message); if (isOpen()) show(); } finally { move.on = false; }
  }
  async function lockFile(name) { const f = turns.find((x) => x.id === pick.turn)?.files.find((x) => x.name === name); if (!f) return; const off = Flow.locked(f.path); if (off) return void opts.note('설정의 「건드리지 말 것」에서 풀 수 있어요'); try { await Flow.lock(f.path); show(`「${name}」을 잠갔어요. 이제 AI가 고치지 못해요.`); } catch (e) { opts.alert(e.message); } }
  function show(msg = '') {
    if (dlg.dataset.mode === 'rewind') return showMany(msg);
    const l = turns.filter((x) => x.files.length), t = l.find((x) => x.id === pick.turn) || l.at(-1); if (!t) { shell('바꾼 파일', '<span class="srch-n"></span>', ''); $('.sf-list', dlg).innerHTML = '<p class="sf-empty">이 대화에서 바꾼 파일이 아직 없어요.</p>'; return; }
    pick.turn = t.id; const un = t.files.filter((f) => f.undone).length;
    const notes = [t.shared ? '같은 폴더에서 다른 대화도 함께 일해서, 그 대화가 바꾼 파일이 섞였을 수 있어요.' : '', t.loose ? '폴더가 커서 AI가 직접 고친 파일만 모았어요. 명령으로 바꾼 파일은 빠져 있을 수 있어요.' : '', t.more ? `파일이 많아 ${t.more}개는 싣지 못했어요.` : ''].filter(Boolean).join(' ');
    shell('바꾼 파일', `<select class="pick sf-turn" aria-label="부탁 고르기">${l.slice().reverse().map((x) => `<option value="${x.id}"${x.id === t.id ? ' selected' : ''}>${when(x.at)} ${esc(x.text.replace(/\s+/g, ' ').slice(0, 40) || '부탁')} (${x.files.length})</option>`).join('')}</select><span class="srch-n"></span>`,
      `<span class="sf-msg" role="status">${esc(msg || notes)}</span>${un ? '<button type="button" class="text-btn outline" data-mv="redo">모두 다시 적용</button>' : ''}${un < t.files.length ? '<button type="button" class="text-btn accent" data-mv="back">모두 되돌리기</button>' : ''}${l.length > 1 ? '<button type="button" class="text-btn" data-view="rewind">여러 부탁 되돌리기</button>' : ''}`);
    $('.sf-list', dlg).innerHTML = t.files.map((f) => `<div class="sf-f${f.undone ? ' un' : ''}" data-f="${esc(f.name)}"><button type="button" class="sf-o"><em class="k-${f.kind}">${f.undone ? '되돌림' : KIND[f.kind]}</em><span title="${esc(f.path)}">${esc(f.name)}</span></button>${f.kind !== 'gone' && !f.undone ? `<button type="button" class="text-btn sf-lk" data-lock="${esc(f.name)}" title="AI가 더는 고치지 못하게 해요">${Flow.locked(f.path) ? '잠김' : '잠그기'}</button>` : ''}${f.can ? `<button type="button" class="text-btn" data-mv="${f.undone ? 'redo' : 'back'}" data-n="${esc(f.name)}">${f.undone ? '다시 적용' : '되돌리기'}</button>` : `<small>${f.why === 'secret' ? '비밀 파일' : '큰 파일'}</small>`}</div>`).join('');
    if (!t.files.some((f) => f.name === pick.name)) pick.name = (t.files.find((f) => f.kind === 'edit') || t.files[0]).name; diff();
  }
  async function diff() {
    const v = $('.sf-diff', dlg), name = pick.name, id = pick.turn; for (const x of dlg.querySelectorAll('[data-f]')) x.classList.toggle('on', x.dataset.f === name); v.textContent = '';
    if (dlg.dataset.mode !== 'turns') return;
    let j; try { j = await opts.api('GET', `/api/sessions/${of}/turns?turn=${encodeURIComponent(id)}&name=${encodeURIComponent(name)}`); } catch (e) { v.innerHTML = `<p class="sf-empty">${esc(e.message)}</p>`; return; } if (pick.name !== name || pick.turn !== id) return;
    if (j.a == null || j.b == null) { v.innerHTML = '<p class="sf-empty">글이 아닌 파일(그림·문서 등)이거나 보관하지 않은 파일이라 바뀐 곳을 글로 보여 줄 수 없어요.</p>'; return; }
    const d = lines(j.b, j.a); v.innerHTML = d.length ? d.map(([k, t]) => (k === '…' ? '<p class="sf-gap">같은 줄 줄임</p>' : `<div class="${k === '+' ? 'add' : k === '-' ? 'del' : ''}"><i>${k === ' ' ? '' : k}</i><span>${esc(t) || ' '}</span></div>`)).join('') : '<p class="sf-empty">글자는 같고 줄바꿈이나 저장 방식만 달라졌어요.</p>';
  }
  /** 줄마다 견주기 → [[' '|'+'|'-'|'…', 글]] */
  function lines(b, a, around = 2, max = 1500) {
    const B = b === '' ? [] : b.replace(/\r\n/g, '\n').split('\n'), A = a === '' ? [] : a.replace(/\r\n/g, '\n').split('\n'); let s = 0, e = 0; while (s < B.length && s < A.length && B[s] === A[s]) s++; while (e < B.length - s && e < A.length - s && B[B.length - 1 - e] === A[A.length - 1 - e]) e++;
    const x = B.slice(s, B.length - e), y = A.slice(s, A.length - e), mid = [];
    if (x.length * y.length <= 4e6) {
      const w = y.length + 1, m = new Uint16Array((x.length + 1) * w); for (let i = x.length - 1; i >= 0; i--) for (let k = y.length - 1; k >= 0; k--) m[i * w + k] = x[i] === y[k] ? m[(i + 1) * w + k + 1] + 1 : Math.max(m[(i + 1) * w + k], m[i * w + k + 1]);
      let i = 0, k = 0; while (i < x.length || k < y.length) { if (i < x.length && k < y.length && x[i] === y[k]) { mid.push([' ', x[i]]); i++; k++; } else if (k >= y.length || (i < x.length && m[(i + 1) * w + k] >= m[i * w + k + 1])) mid.push(['-', x[i++]]); else mid.push(['+', y[k++]]); }
    } else mid.push(...x.map((t) => ['-', t]), ...y.map((t) => ['+', t]));
    if (!mid.length) return []; const all = [...B.slice(Math.max(0, s - around), s).map((t) => [' ', t]), ...mid, ...(e ? B.slice(B.length - e, B.length - e + around) : []).map((t) => [' ', t])], out = [], near = all.map(() => false);
    all.forEach(([k], i) => { if (k !== ' ') for (let q = Math.max(0, i - around); q <= Math.min(all.length - 1, i + around); q++) near[q] = true; });
    let gap = s > around; for (let i = 0; i < all.length && out.length < max; i++) { if (!near[i]) { gap = true; continue; } if (gap) { out.push(['…', '']); gap = false; } out.push(all[i]); } return out;
  }
  const kept = (r, did) => `${r.done.length ? `${r.done.length}개를 ${did}` : `${did === '되돌렸어요' ? '되돌린' : '바꾼'} 파일이 없어요`}.${r.kept.length ? ` ${r.kept.length}개는 그대로예요: ${r.kept.slice(0, 3).map((k) => `${k.name}(${k.why})`).join(', ')}${r.kept.length > 3 ? ' 외' : ''}` : ''}`;
  async function move(back, names, turn = pick?.turn) {
    if (move.on) return; move.on = true;
    try { const id = of, r = await opts.api('POST', `/api/sessions/${id}/turns`, { turn, names, back }), msg = kept(r, back ? '되돌렸어요' : '다시 적용했어요'); if (opts.current()?.id !== id) return; turns = (await opts.api('GET', `/api/sessions/${id}/turns`)).list; draw(); if (isOpen()) { show(msg); } else opts.note(msg); }
    catch (e) { opts.alert(e.message); } finally { move.on = false; }
  }
  // 연습한 것 고르기
  async function review() {
    const s = opts.current(); if (!s?.practice) return; let j; try { j = await opts.api('GET', `/api/sessions/${s.id}/practice`); } catch (e) { return opts.alert(e.message); }
    if (!j.list.length) return opts.note('연습 폴더에서 바뀐 파일이 아직 없어요'); if (!dlg) build(); prev = document.activeElement; dlg.dataset.mode = 'practice'; dlg.dataset.sid = s.id; pick = { name: null };
    shell('진짜 폴더에 넣기', '<span class="srch-n"></span>', '<span class="sf-msg" role="status">넣은 뒤에도 「바꾼 파일」에서 되돌릴 수 있어요.</span><button type="button" class="text-btn accent" data-apply>고른 파일 넣기</button>'); $('.sf-box', dlg).classList.add('one');
    $('.sf-list', dlg).innerHTML = j.list.map((f) => `<label class="sf-f"><input type="checkbox" value="${esc(f.name)}"${f.can ? ' checked' : ' disabled'}><em class="k-${f.kind}">${KIND[f.kind]}</em><span>${esc(f.name)}</span>${f.can ? '' : '<small>큰 파일</small>'}</label>`).join(''); dlg.hidden = false; $('[data-x]', dlg).focus();
  }
  async function apply() {
    const names = [...dlg.querySelectorAll('.sf-list input:checked')].map((x) => x.value); if (!names.length) return opts.alert('넣을 파일을 골라 주세요.'); const b = $('[data-apply]', dlg); b.disabled = true;
    try { const r = await opts.api('POST', `/api/sessions/${dlg.dataset.sid}/practice`, { act: 'apply', names }); close(); await load(); const m = kept(r, '진짜 폴더에 넣었어요'); if (r.kept.length) opts.alert(m); else opts.note(m); } catch (e) { b.disabled = false; opts.alert(e.message); }
  }

  // ---------- 한 일 확인표 ----------
  const MARK = /^\s*\[(됨|안 ?됨|모름)\]\s*/, KEY = { 됨: 'y', 안됨: 'n', 모름: 'q' };
  function dress(el) {
    for (const ul of el.querySelectorAll('.bubble ul')) {
      const li = [...ul.children]; if (!li.length || !li.every((x) => MARK.test(x.textContent))) continue; const bad = []; ul.classList.add('sf-check');
      for (const x of li) { const w = document.createTreeWalker(x, NodeFilter.SHOW_TEXT); let n = w.nextNode(); while (n && !n.data.trim()) n = w.nextNode(); const m = n && MARK.exec(n.data); if (!m) continue; const k = m[1].replace(' ', ''), b = document.createElement('b'); n.data = n.data.slice(m[0].length); if (k !== '됨') bad.push(x.textContent.replace(/\s+/g, ' ').trim()); b.className = KEY[k]; b.textContent = k === '안됨' ? '안 됨' : k; x.prepend(b, ' '); }
      if (!bad.length) continue; const d = document.createElement('div'); d.className = 'sf-again'; d.innerHTML = btn('again', '안 된 것만 다시 시키기'); d.firstChild.onclick = (e) => { e.stopPropagation(); opts.put(`확인표에서 안 됐거나 모르는 것만 다시 해 줘. 끝나면 정말 됐는지 확인해 줘.\n${bad.map((t) => `- ${t}`).join('\n')}`); }; ul.after(d);
    }
  }

  function sync() { if (!chat) return; strip(); guard(); band(); const s = opts.current(); if ((s?.id || null) !== of && !sync.on) { sync.on = true; of = s?.id || null; turns = []; load().finally(() => { sync.on = false; if ((opts.current()?.id || null) !== of) sync(); }); } draw(); }
  function init(o) {
    opts = o; chat = $('#chat'); card = document.createElement('div'); card.className = 'sf-card'; planCard = document.createElement('div'); planCard.className = 'sf-card plan'; for (const c of [card, planCard]) c.addEventListener('click', (e) => {
      const k = e.target.closest('[data-sf]')?.dataset.sf; if (!k) return; e.stopPropagation(); const t = turns.at(-1);
      if (k === 'see') open(); else if (k === 'unlock') move(true, t.files.filter((f) => f.lock).map((f) => f.name), t.id); else if (k === 'undo' || k === 'redo') move(k === 'undo', null, t.id); else if (k === 'go') start(); else if (k === 'fix') { setPlan(true); opts.put('계획을 이렇게 바꿔 주세요: '); } else if (k === 'quit') { setPlan(false); opts.note('계획을 접었어요. 다음 부탁부터는 평소처럼 일해요'); }
    });
    $('#btn-plan').onclick = () => { setPlan(!plan(opts.current())); opts.focus(); }; $('#btn-practice').onclick = () => { practice = !practice; sync(); opts.focus(); };
    $('#safe-strip').addEventListener('click', (e) => { const k = e.target.closest('[data-off]')?.dataset.off; if (k === 'plan') setPlan(false); else if (k === 'practice') { practice = false; sync(); } });
    $('#pr-band').addEventListener('click', (e) => { const k = e.target.closest('[data-pr]')?.dataset.pr; if (k === 'see') review(); else if (k === 'drop') drop(); });
    new MutationObserver(() => draw()).observe(chat, { childList: true }); document.addEventListener('iris:agent', () => strip()); sync();
  }
  return { init, sync, last: () => (of === opts.current()?.id ? turns.at(-1) : null), plan, setPlan, extra, sent, ring, dress, open, close, isOpen, lines, onTurns: (id) => { if (id === opts.current()?.id) load(); }, setPractice: (on) => { practice = on; sync(); }, togglePractice: () => $('#btn-practice').click(), waiting: (s) => (s?.asks || []).length > 0 };
})();
