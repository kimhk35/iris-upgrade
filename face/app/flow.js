// IRIS-Face · P18 16차(2026-12-27)
/* 같은 폴더에서 겹치면 알리기(31) · 사용량이 다시 차면 이어 하기(37) · 건드리지 말 것(38).
   판단은 데몬(safety · starts · limitwait · locks.mjs)이 하고 여기는 보여 주고 묻기만 한다. 여러 부탁 되돌리기(32)는 safe.js 의 「바꾼 파일」 창. */
window.Flow = (() => {
  const $ = (s, r = document) => r.querySelector(s), esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const base = (p) => String(p || '').split(/[\\/]/).filter(Boolean).pop() || p, one = (t, n) => { const s = String(t || '').split('\n\n[첨부 파일]')[0].replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };
  let opts = {}, box = null, starts = [], locks = [], no = 0; const fine = new Set(); // fine = 「그냥 하기」로 정한 상대의 이번 일

  // ---------- 31 같은 폴더에서 겹치면 ----------
  /** 보내기 직전 → 'go' | 'wait' | 'practice' | null(그만두기) */
  async function gate(s, cwd, { plan = false, practice = false, agent = '' } = {}) {
    if (plan || practice || agent === 'local' || Settings.get().overlapAsk === false) return 'go'; let l = []; try { l = (await opts.api('GET', `/api/overlap?cwd=${encodeURIComponent(cwd || '')}${s ? `&id=${s.id}` : ''}`)).list; } catch { return 'go'; }
    l = l.filter((x) => !fine.has(`${x.id}:${x.at}`)); if (!l.length) return 'go';
    const same = l.some((x) => x.cwd.toLowerCase() === String(cwd).toLowerCase()), who = l.slice(0, 3).map((x) => `<li><b>${esc(opts.agent(x.agent))}</b> ${esc(one(x.title, 40) || '이름 없는 대화')}${x.cwd.toLowerCase() === String(cwd).toLowerCase() ? '' : ` <small>「${esc(base(x.cwd))}」 폴더</small>`}</li>`).join('');
    const pick = [['wait', '끝나면 시작', '먼저 하던 일이 끝나면 저절로 시작해요.'], ...(s ? [] : [['practice', '연습 폴더에서 하기', '폴더를 복사해 그 안에서 지금 시작해요. 끝나면 골라서 넣어요.']]), ['go', '그냥 하기', '함께 일해요. 같은 파일을 고치면 서로의 일을 덮어쓸 수 있어요.']];
    let how = 'wait'; const on = (e) => { if (e.target.name === 'flow-how') how = e.target.value; }; document.addEventListener('change', on);
    const r = await Dialog.choose({ title: same ? '이 폴더에서 다른 AI가 일하고 있어요' : '겹치는 폴더에서 다른 AI가 일하고 있어요', html: `<ul class="fl-who">${who}</ul><div class="share-pick" role="radiogroup" aria-label="어떻게 할까요">${pick.map(([k, t, d], i) => `<label><input type="radio" name="flow-how" value="${k}"${i ? '' : ' checked'}><span><b>${t}</b><small>${d}</small></span></label>`).join('')}</div>`, okLabel: '이렇게 하기' });
    document.removeEventListener('change', on); if (r !== 'ok') return null; if (how === 'go') for (const x of l) fine.add(`${x.id}:${x.at}`); return how;
  }
  async function wait(s, body) { await opts.api('POST', '/api/starts', s ? { id: s.id, body } : { body }); await loadStarts(); opts.note('먼저 하던 일이 끝나면 시작할게요'); }
  async function loadStarts() { const my = ++no; try { const l = (await opts.api('GET', '/api/starts')).list; if (my === no) { starts = l; draw(); } } catch {} }
  function clash(m) { const o = opts.session(m.other), a = opts.session(m.id); if (!o || !a) return; opts.warn({ id: m.id, title: `두 AI가 「${m.file}」을 함께 고쳤어요`, sub: `${one(a.title, 24) || '대화'} · ${one(o.title, 24) || '대화'}. 한쪽 내용이 사라졌을 수 있으니 확인해 주세요.` }); }

  // ---------- 37 사용량 ----------
  const KIND = { h5: '5시간 사용량', week: '이번 주 사용량', other: '사용량' };
  function clock(t) { const d = new Date(t), n = new Date(), hm = d.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' }); if (d.toDateString() === n.toDateString()) return `오늘 ${hm}`; n.setDate(n.getDate() + 1); return d.toDateString() === n.toDateString() ? `내일 ${hm}` : `${d.getMonth() + 1}월 ${d.getDate()}일 ${hm}`; }
  const full = (s) => !!s?.limit && (!s.limit.resetAt || s.limit.resetAt > Date.now());
  function limitRow(s) {
    const l = s?.limit; if (!l || s.status === 'busy') return ''; const past = l.resetAt && l.resetAt <= Date.now(), b = (k, t, c = '') => `<button type="button" class="text-btn${c}" data-fl="${k}">${t}</button>`, move = b('move', '다른 AI로');
    if (l.rest) return `<p class="warn"><b>내 몫을 다 써서 쉬고 있어요</b><span>${KIND[l.kind]}은 다시 찼지만, 나눠 쓰는 계정의 내 몫이 돌아오면 이어 해요.</span>${b('now', '지금 이어 하기')}${b('stop', '이어 하지 않기')}</p>`;
    if (l.on) return `<p class="warn"><b>${KIND[l.kind]}을 다 썼어요</b><span>${past ? '다시 찼어요. 몇 분 안에 멈춘 곳부터 이어 해요.' : `${esc(clock(l.resetAt))}에 다시 차요. 그때 멈춘 곳부터 이어 할게요. 컴퓨터와 IRIS를 켜 두세요.`}</span>${past ? b('now', '지금 이어 하기') : move}${b('stop', '이어 하지 않기')}</p>`;
    if (past) return `<p class="warn"><b>사용량이 다시 찼어요</b><span>멈춘 곳부터 이어 할 수 있어요.</span>${b('now', '이어 하기', ' accent')}</p>`;
    return `<p class="warn"><b>${KIND[l.kind]}을 다 썼어요</b><span>${l.resetAt ? `${esc(clock(l.resetAt))}에 다시 차요.` : '언제 다시 차는지는 알 수 없어요.'}</span>${l.resetAt ? b('wait', '차면 이어 하기', ' accent') : b('now', '지금 해 보기')}${move}</p>`;
  }

  // ---------- 입력창 위 줄 ----------
  function draw() {
    if (!box) return; const s = opts.current(), h = `${limitRow(s)}${s?.lock ? `<p class="warn"><b>잠근 것을 지켰어요</b><span>「${esc(s.lock)}」을 고치려 해서 막았어요.</span><button type="button" class="text-btn" data-fl="free">이번만 풀기</button><button type="button" class="text-btn" data-fl="ok">닫기</button></p>` : ''}${starts.map((x) => `<p><b>${x.hold ? '멈춰 둔 부탁' : '기다리는 부탁'}</b><span title="${esc(x.text)}">${esc(one(x.text, 60))}<small>${esc(x.err ? `시작하지 못했어요: ${x.err}` : x.hold ? 'IRIS를 다시 켜서 기다리고 있어요' : `「${base(x.cwd)}」 폴더가 비면 ${opts.agent(x.agent)}가 시작해요`)}</small></span><button type="button" class="text-btn" data-st="now" data-k="${x.k}">지금 시작</button><button type="button" class="text-btn" data-st="drop" data-k="${x.k}">지우기</button></p>`).join('')}`;
    if (box._h !== h) { box._h = h; box.innerHTML = h; } box.hidden = !h;
  }
  async function click(e) {
    const b = e.target.closest('button'), s = opts.current(); if (!b) return; b.disabled = true;
    try {
      if (b.dataset.st) { const r = await opts.api('POST', '/api/starts', { k: b.dataset.k, act: b.dataset.st }); await loadStarts(); if (r.id) opts.go(r.id); }
      else if (b.dataset.fl === 'move') await opts.move(s.agent);
      else if (b.dataset.fl === 'free' || b.dataset.fl === 'ok') { await opts.api('POST', `/api/sessions/${s.id}/lock`, { act: b.dataset.fl }); if (b.dataset.fl === 'free') opts.note(s.status === 'busy' ? '이번 부탁 동안 풀었어요' : '다음 부탁 한 번 동안 풀었어요. 다시 부탁해 주세요'); }
      else await opts.api('POST', `/api/sessions/${s.id}/limit`, { how: b.dataset.fl });
    } catch (x) { opts.alert(x.message); loadStarts(); } finally { b.disabled = false; opts.focus(); }
  }

  // ---------- 38 잠근 것(설정) ----------
  const locked = (p) => { const x = String(p).toLowerCase(); return locks.some((l) => { const k = l.path.toLowerCase(); return x === k || x.startsWith(k + '\\'); }); };
  function drawLocks() { const el = $('#st-locks'); if (el) el.innerHTML = locks.length ? locks.map((l) => `<li><span title="${esc(l.path)}"><b>${esc(base(l.path))}</b><small>${l.dir == null ? '지금은 없어요 · ' : l.dir ? '폴더 · ' : ''}${esc(l.path)}</small></span><button type="button" class="text-btn" data-un="${esc(l.path)}">풀기</button></li>`).join('') : '<li class="none">잠근 것이 아직 없어요.</li>'; }
  async function loadLocks() { try { locks = (await opts.api('GET', '/api/locks')).list; drawLocks(); } catch {} }
  async function lock(path, off = false) { locks = (await opts.api('POST', '/api/locks', { path, ...(off ? { off: true } : { cwd: opts.cwd() }) })).list; drawLocks(); }
  function settings() {
    const inp = $('#st-lock-x'), add = async (l) => { try { for (const p of l) await lock(p); inp.value = ''; } catch (e) { opts.alert(e.message); } };
    $('#st-lock-add').onclick = () => { if (inp.value.trim()) add([inp.value.trim()]); else inp.focus(); }; inp.addEventListener('keydown', (e) => { if (e.key === 'Escape') return; e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) $('#st-lock-add').click(); });
    for (const [id, dir] of [['#st-lock-file', false], ['#st-lock-dir', true]]) { const b = $(id); b.hidden = !window.irisHost?.pick; b.onclick = async () => add(await window.irisHost.pick(dir)); }
    $('#st-locks').addEventListener('click', async (e) => { const p = e.target.closest('[data-un]')?.dataset.un; if (p) try { await lock(p, true); } catch (x) { opts.alert(x.message); } });
  }

  function init(o) { opts = o; box = $('#flow-strip'); box.addEventListener('click', click); settings(); loadStarts(); loadLocks(); setInterval(draw, 15000); draw(); }
  return { init, sync: draw, gate, wait, onStarts: loadStarts, clash, full, locked, lock, loadLocks, limitRow };
})();
