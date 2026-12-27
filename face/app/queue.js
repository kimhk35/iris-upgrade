// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 다음 질문 줄 세우기(P18 2026-12-17 13차 1번): 답하는 동안 보낸 질문을 대화마다 세워 두었다가, 답이 끝나면(대기 상태 · 도는 보조 작업 없음) 하나씩 보낸다.
   보내는 길은 main.js 가 준 send(= /api/sessions/:id/send) 하나. 개인정보 확인은 줄에 세울 때 끝나 있다.
   멈추는 때(why): stop = 사용자가 작업을 멈춤 · share = 내 몫을 다 씀(몫이 돌아오면 저절로 이어감) · again = IRIS 를 다시 켬(저절로 보내지 않는다) · err = 보내기 실패.
   개인 공간 대화의 줄은 디스크에 남기지 않는다. */
window.Queue = (() => {
  const KEY = 'iris.queue', MAX = 20, esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const all = new Map(); let opts = {}, box = null, seq = 0;
  try { for (const [id, l] of Object.entries(JSON.parse(localStorage.getItem(KEY) || '{}') || {})) if (Array.isArray(l) && l.length) all.set(id, { list: l.slice(0, MAX).map((t) => ({ k: ++seq, t: String(t) })), why: 'again', flight: 0 }); } catch {}
  const of = (id) => all.get(id), size = (id) => of(id)?.list.length || 0;
  const running = (id) => { const q = of(id); return !!q && ((q.list.length > 0 && !q.why) || !!q.flight); };
  function save() { const o = {}; for (const [id, q] of all) if (q.list.length && !q.priv) o[id] = q.list.map((x) => x.t); try { localStorage.setItem(KEY, JSON.stringify(o)); } catch {} }
  function done(id) { const q = of(id); if (q && !q.list.length && !q.flight) all.delete(id); save(); draw(); opts.change?.(); }
  /** 줄 끝에 세우기. 꽉 찼으면 false */
  function add(id, text) {
    let q = of(id); if (!q) all.set(id, q = { list: [], why: '', flight: 0 }); if (q.list.length >= MAX) return false;
    if (!q.list.length) q.why = ''; q.priv = !!opts.session(id)?.owner; q.list.push({ k: ++seq, t: text }); done(id); tick(id); return true;
  }
  function tick(id) {
    const q = of(id), free = () => { const s = opts.session(id); return s && of(id) === q && q.list.length && !q.flight && s.status === 'idle' && !opts.subs(id) ? s : null; };
    if (!q || q.soon || !free()) return;
    if (q.why === 'share' && !opts.over(free())) q.why = ''; if (q.why) return;
    q.soon = setTimeout(() => { q.soon = 0; const s = free(); if (!s || q.why) return; if (opts.over(s)) { q.why = 'share'; return done(id); } go(id, q.list[0]); }, 900); // 끝난 듯 보였다 이어 가는 깜빡임을 거른다
  }
  async function go(id, x) {
    const q = of(id); if (!q || !x || x.sending) return; x.sending = true; q.flight = Date.now(); draw();
    try { await opts.send(id, x.t); q.list = q.list.filter((y) => y !== x); q.flight = Date.now(); } catch (e) { x.sending = false; q.flight = 0; q.why = 'err'; q.err = e.message; }
    done(id);
  }
  function onStatus(m) {
    const q = of(m.id); if (!q) return;
    if (m.done || ['exited', 'dead', 'orphan'].includes(m.status)) { if (!q.list.some((x) => x.sending)) q.flight = 0; done(m.id); }
    tick(m.id); draw();
  }
  /** 사용자가 작업을 멈추면 줄도 멈춘다 */
  function hold(id) { const q = of(id); if (!q?.list.length) return; q.why = 'stop'; draw(); opts.change?.(); }
  function forget(id) { if (!all.has(id)) return; clearTimeout(of(id).soon); all.delete(id); save(); draw(); }
  function draw() {
    if (!box) return; const id = opts.current(), q = of(id), s = opts.session(id); box.hidden = !q?.list.length; if (box.hidden) { box._h = box.innerHTML = ''; return; }
    const dead = ['exited', 'dead', 'orphan'].includes(s?.status);
    const say = { stop: '작업을 멈춰서 기다리고 있어요', share: s?.limit ? '사용량이 다시 차면 보내요' : '내 몫을 다 써서 기다리고 있어요', again: 'IRIS를 다시 켜서 기다리고 있어요', err: `보내지 못했어요. ${q.err || ''}` }[q.why] || (dead ? '끝난 대화라 기다리고 있어요' : s?.status === 'attention' ? 'AI가 허락을 기다리는 중이라 보내지 않고 있어요' : '답이 끝나면 차례로 보내요');
    const h = `<div class="q-h"><b>다음 질문 ${q.list.length}개</b><span>${esc(say)}</span>${q.why || dead ? '<button type="button" class="text-btn accent" data-q="go">이어서 보내기</button>' : ''}</div><ol>${q.list.map((x) => { const [t, f] = x.t.split('\n\n[첨부 파일]\n'); return `<li><span title="${esc(t)}">${esc(t.replace(/\s+/g, ' ').slice(0, 200))}${f ? `<small>첨부 ${f.split('\n').filter(Boolean).length}개</small>` : ''}</span>${x.sending ? '<small>보내는 중</small>' : `<button type="button" class="text-btn" data-q="now" data-k="${x.k}" title="답하는 중이어도 바로 보내요">지금 보내기</button><button type="button" class="text-btn" data-q="del" data-k="${x.k}">빼기</button>`}</li>`; }).join('')}</ol>`;
    if (box._h !== h) box._h = box.innerHTML = h;
  }
  async function click(e) {
    const b = e.target.closest('[data-q]'), id = opts.current(), q = of(id); if (!b || !q) return; const x = q.list.find((y) => y.k === Number(b.dataset.k));
    if (b.dataset.q === 'del') { if (x && !x.sending) { q.list = q.list.filter((y) => y !== x); done(id); } opts.focus(); return; }
    if (!(await opts.gate(opts.session(id)))) return;
    if (b.dataset.q === 'now') { if (x) await go(id, x); } else { q.why = ''; if (opts.session(id)?.status === 'idle' || opts.session(id)?.status === 'busy' || opts.session(id)?.status === 'attention') { done(id); tick(id); } else await go(id, q.list[0]); }
    opts.focus();
  }
  function init(o) {
    opts = o; box = document.querySelector('#queue'); box.addEventListener('click', click);
    setInterval(() => { for (const [id, q] of all) { if (q.flight && Date.now() - q.flight > 20000 && opts.session(id)?.status === 'idle' && !q.list.some((x) => x.sending)) { q.flight = 0; done(id); } tick(id); } }, 5000); // 「끝남」 소식 없이 끝난 요청(명령 등)에서 줄이 막히지 않게
  }
  return { init, add, tick, onStatus, hold, forget, draw, size, running };
})();
