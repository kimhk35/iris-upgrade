// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 지운 대화 되돌리기(P18 2026-12-17 10차 4번): 지운 직후 알림의 「되돌리기」 + 작업목록 ▾ 「최근 지운 대화」(30일). 저장 = daemon/trash.mjs */
window.Trash = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const AG = { claude: 'Claude', codex: 'Codex', gemini: 'Gemini', local: '로컬' };
  const name = (x) => x.title || String(x.cwd || '').split(/[\\/]/).filter(Boolean).pop() || '이름 없는 대화';
  let opts = {}, box = null, list = [], prev = null;
  const isOpen = () => !!box && !box.hidden;
  async function call(op, body) { const r = await fetch(`/api/trash${op}`, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(opts.headers?.() || {}) }, body: body ? JSON.stringify(body) : undefined }); const j = await r.json(); if (!r.ok) throw new Error(j.error || '하지 못했어요.'); return j; }
  /** 방금 지운 것 되돌리기 알림. ids = 데몬이 준 보관 번호들(되살릴 수 없는 카드는 null) */
  function offer(ids, label) {
    const l = ids.filter(Boolean); if (!l.length) return;
    Notify.push({ title: label, sub: '30일 안에는 「최근 지운 대화」에서도 되살릴 수 있어요.', force: true, actions: [{ label: '되돌리기', main: true, run: () => back(l) }] });
  }
  async function back(ids) {
    let sid = null, err = ''; for (const id of ids) { try { sid = (await call('/restore', { id })).sid; } catch (e) { err = e.message; } }
    if (sid) await opts.onBack(ids.length === 1 ? sid : null); if (err) Dialog.alert(err);
  }
  function draw() {
    $('.srch-n', box).textContent = list.length ? `${list.length}개` : ''; $('[data-tr=empty]', box).hidden = !list.length;
    $('.srch-list', box).innerHTML = list.length ? list.map((x) => `<section class="kp-i"><div class="kp-b"><b>${esc(name(x))}</b><br><small>${AG[x.agent] || esc(x.agent)} · ${new Date(x.at).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })}에 지움 · ${x.left}일 남음</small></div><button type="button" class="text-btn outline" data-tr="back" data-id="${esc(x.id)}">되살리기</button></section>`).join('') : '<p class="srch-empty">최근에 지운 대화가 없어요.</p>';
  }
  async function load() { try { list = (await call('')).list; } catch { list = []; } if (isOpen()) draw(); }
  function build() {
    box = document.createElement('div'); box.id = 'trash'; box.className = 'srch'; box.hidden = true;
    box.innerHTML = '<div class="srch-box" role="dialog" aria-modal="true" aria-label="최근 지운 대화"><div class="kp-h"><b>최근 지운 대화</b><span class="srch-n"></span><button type="button" class="icon-btn" data-tr="close" title="닫기 (Esc)" aria-label="닫기">✕</button></div><div class="srch-list"></div><div class="kp-foot"><span>지운 지 30일이 지나면 이 목록에서 빠져요.</span><span class="cv-sp"></span><button type="button" class="text-btn" data-tr="empty">목록 비우기</button></div></div>';
    document.body.appendChild(box);
    box.addEventListener('click', async (e) => {
      if (e.target === box) return void close(); const b = e.target.closest('[data-tr]'); if (!b) return; const a = b.dataset.tr;
      if (a === 'close') return void close();
      if (a === 'back') { b.disabled = true; const id = b.dataset.id; close(); return void back([id]); }
      if (a === 'empty' && await Dialog.confirm(`지운 대화 ${list.length}개를 이 목록에서 비울까요?\nIRIS에서는 되살릴 수 없게 돼요. 각 AI 의 원래 기록 파일은 남아요.`, { okLabel: '비우기', danger: true })) { try { await call('/empty', {}); await load(); } catch (x) { Dialog.alert(x.message); } }
    });
    box.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
  }
  async function open() { if (!box) build(); prev = document.activeElement; list = []; box.hidden = false; draw(); $('[data-tr=close]', box).focus(); await load(); }
  function close() { if (!isOpen()) return false; box.hidden = true; (prev?.isConnected && prev.offsetParent ? prev : $('#composer-text'))?.focus?.(); return true; }
  function init(o) { opts = o; $('#btn-trash').onclick = open; }
  return { init, open, close, isOpen, offer };
})();
