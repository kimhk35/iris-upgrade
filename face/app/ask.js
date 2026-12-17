// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 고른 글로 묻기 · 질문 고쳐 다시 묻기 · 입력창 크게(P18 2026-12-17 11차 1·2·4번).
   셋 다 입력창에 글을 넣거나 크기만 바꾼다 — 보내기는 언제나 사용자가 누른다. 쓰던 글은 지우지 않고 그 아래에 붙인다. */
window.Ask = (() => {
  const $ = (s) => document.querySelector(s);
  let ta = null, opts = {}, pop = null, picked = '', down = false, big = false;

  /** 입력창 끝에 붙이기(input 사건 = 쓰던 글 보관 · 높이 맞춤) */
  function put(text) {
    ta.value = (ta.value.trim() ? ta.value.trimEnd() + '\n\n' : '') + text;
    ta.dispatchEvent(new Event('input', { bubbles: true })); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); ta.scrollTop = ta.scrollHeight;
  }
  // ---- 1 고른 글로 묻기: 메인 대화의 답(말풍선 · 과정 속 중간 답)에서 고른 글만 ----
  const answerOf = (n) => { const e = n?.nodeType === 1 ? n : n?.parentElement; const b = e?.closest('.msg.assistant .bubble, .step-text'); return b?.closest('#chat') ? b : null; };
  function close() { if (!pop || pop.hidden) return false; pop.hidden = true; return true; }
  function look() {
    const s = getSelection(), t = s.rangeCount ? String(s).replace(/\r/g, '').trim() : '';
    if (down || !t || !answerOf(s.anchorNode) || !answerOf(s.focusNode) || !opts.can()) return void close();
    picked = t; const r = s.getRangeAt(0).getBoundingClientRect(), c = $('#chat').getBoundingClientRect();
    if (r.bottom < c.top || r.top > c.bottom) return void close();
    pop.hidden = false; const w = pop.offsetWidth, h = pop.offsetHeight;
    pop.style.left = Math.max(c.left + 8, Math.min(r.left + r.width / 2 - w / 2, c.right - w - 8)) + 'px';
    pop.style.top = (r.top - h - 8 > c.top ? r.top - h - 8 : Math.min(r.bottom + 8, c.bottom - h - 8)) + 'px';
  }
  function quote() { const t = picked; getSelection().removeAllRanges(); close(); put('> ' + t.replace(/\n/g, '\n> ') + '\n\n'); }

  // ---- 2 질문 고쳐 다시 묻기: 첨부도 아직 있으면 함께 ----
  async function again(text, files) {
    const key = opts.key(), here = [];
    for (const f of files) { try { if ((await (await fetch('/api/file/stat?path=' + encodeURIComponent(f))).json()).exists) here.push(f); } catch {} }
    if (opts.key() !== key) return; // 확인하는 사이 다른 대화로 옮겼으면 넣지 않는다
    if (text) put(text); else ta.focus();
    if (here.length) opts.attach(here);
    if (here.length < files.length) opts.note(`첨부 파일 ${files.length - here.length}개는 이제 없어서 뺐어요`);
  }

  // ---- 4 입력창 크게 ----
  const height = () => Math.max(190, Math.round(innerHeight * 0.55));
  function setBig(on) {
    if (big === on) return false; big = on; const b = $('#btn-big'), t = on ? '입력창 작게 (Ctrl+Shift+E)' : '입력창 크게 (Ctrl+Shift+E)';
    $('#composer').classList.toggle('big', on); b.setAttribute('aria-expanded', String(on)); b.title = t; b.setAttribute('aria-label', t); opts.grow(); ta.focus(); return true;
  }

  function init(o) {
    opts = o; ta = o.textarea; pop = document.createElement('button'); pop.type = 'button'; pop.id = 'ask-pop'; pop.hidden = true; pop.textContent = '이 부분 묻기'; document.body.appendChild(pop);
    pop.addEventListener('pointerdown', (e) => e.preventDefault()); pop.addEventListener('mousedown', (e) => e.preventDefault()); pop.onclick = quote; // 누르는 동안 고른 글이 풀리지 않게
    document.addEventListener('selectionchange', look); document.addEventListener('pointerdown', (e) => { if (!pop.contains(e.target)) { down = true; close(); } }, true);
    for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, () => { if (down) { down = false; setTimeout(look); } }, true); // 끌어 고르는 동안에는 띄우지 않는다
    $('#chat').addEventListener('scroll', look); addEventListener('resize', () => { look(); if (big) opts.grow(); });
    $('#btn-big').onclick = () => setBig(!big);
    document.addEventListener('keydown', (e) => { if (e.ctrlKey && e.shiftKey && !e.altKey && e.code === 'KeyE' && opts.can()) { e.preventDefault(); setBig(!big); } });
  }
  return { init, close, again, put, setBig, isBig: () => big, height };
})();
