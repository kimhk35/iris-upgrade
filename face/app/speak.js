// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 답 읽어 주기(P18 2026-12-17 9차 2번): 답 아래 스피커 → 윈도에 들어 있는 한국어 목소리로 읽는다.
   이 PC 안의 목소리(localService)만 쓴다 — 온라인 목소리는 글이 밖으로 나가므로 고르지 않는다. 코드·표·수식·주소는 건너뛴다.
   Esc 는 쓰지 않는다: AI 를 멈추려는 Esc 가 소리만 끄고 끝나면 안 된다. 멈추기 = 같은 단추 또는 아래 작은 막대. */
window.Speak = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const KEY = 'iris.speak.rate', RATES = [['0.8', '천천히'], ['1', '보통'], ['1.3', '빠르게']];
  const ICON = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6.2v3.6h2.3L8 12.6V3.4L4.8 6.2z"/><path d="M10.4 6a2.8 2.8 0 0 1 0 4M12.2 4.2a5.4 5.4 0 0 1 0 7.6"/></svg>';
  const HOW = '이 컴퓨터에서 한국어 목소리를 찾지 못했어요.\n\n윈도 설정 → 시간 및 언어 → 음성 → 음성 추가에서 「한국어」를 넣은 뒤 IRIS를 껐다 켜 주세요.';
  let now = null, bar = null, seq = 0; // now = { key, parts, k, voice, u }
  const synth = () => window.speechSynthesis;
  const rate = () => { try { const v = localStorage.getItem(KEY); return RATES.some(([r]) => r === v) ? v : '1'; } catch { return '1'; } };

  const sum = (t) => /^[\w\s.,%=+가-힣]+$/.test(t) && !/_/.test(t) ? t.trim() : '수식'; // 「$18$」처럼 읽을 수 있는 것은 그대로
  /** 마크다운 → 소리로 읽을 글 */
  function plain(md) {
    return String(md ?? '').replace(/\r/g, '')
      .replace(/```[\s\S]*?(```|$)/g, '\n').replace(/\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]/g, '\n')
      .replace(/^\s*\|.*\|\s*$/gm, '').replace(/^\s*([-*_])\1{2,}\s*$/gm, '')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\((?:<[^>]*>|[^)]*)\)/g, '$1')
      .replace(/\\\((.+?)\\\)/g, (_, t) => sum(t)).replace(/(^|[^\\$\w])\$(?!\s)([^$\n]+?)(?<!\s)\$(?![\w$])/g, (_, a, t) => a + sum(t))
      .replace(/https?:\/\/[^\s)>\]]+/g, '').replace(/^\s{0,3}(#{1,6}|>)\s+/gm, '').replace(/^\s*[-*+]\s+(\[[ xX]\]\s+)?/gm, '')
      .replace(/[`*]|~~|__/g, '').replace(/[\p{Extended_Pictographic}\uFE0F\u200D█░▓▒]/gu, '')
      .split('\n').map((l) => l.trim()).filter((l) => /[\p{L}\p{N}]/u.test(l)).join('\n');
  }
  /** 문장마다 나눈다(긴 글을 통째로 넘기면 중간에 끊기는 목소리가 있다) */
  function split(text, max = 180) {
    const out = [];
    for (const line of text.split('\n')) for (let s of line.split(/(?<=[.!?。])\s+/)) {
      while (s.length > max) { const c = s.lastIndexOf(' ', max); const p = c > 40 ? c : max; out.push(s.slice(0, p)); s = s.slice(p); }
      const last = out.length - 1; if (/^\d+\.$/.test(out[last] || '')) out[last] += ' ' + s.trim(); else if (s.trim()) out.push(s.trim()); // 「1.」 만 따로 읽지 않게
    }
    return out;
  }
  const korean = () => synth().getVoices().find((v) => /^ko/i.test(v.lang) && v.localService);
  async function voice() { for (let i = 0; i < 15; i++) { const v = korean(); if (v) return v; if (i > 4 && synth().getVoices().length) return null; await new Promise((r) => setTimeout(r, 100)); } return null; } // 목록은 조금 늦게 온다

  const look = (on) => on ? '읽기 멈추기' : '소리로 읽어 주기';
  const keyOf = (b) => `${b.dataset.sid}|${b.dataset.say}`;
  let cur = () => null;
  const btn = (it) => { if (it.i == null || !synth()) return ''; const sid = cur() || '', on = now?.key === `${sid}|${it.i}`; return `<button type="button" class="copy-btn say-btn" data-say="${Number(it.i)}" data-sid="${String(sid).replace(/[^\w-]/g, '')}" aria-pressed="${on}" aria-label="${look(on)}" title="${look(on)}">${ICON}</button>`; };
  function paint() {
    for (const b of document.querySelectorAll('[data-say]')) { const on = !!now && keyOf(b) === now.key; b.setAttribute('aria-pressed', String(on)); b.title = look(on); b.setAttribute('aria-label', look(on)); }
    if (!bar && now) build(); if (bar) bar.hidden = !now;
  }
  function build() {
    bar = document.createElement('div'); bar.id = 'speak'; bar.setAttribute('role', 'status');
    bar.innerHTML = `${ICON}<span>읽는 중</span><select class="pick" aria-label="읽는 빠르기">${RATES.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select><button type="button" class="text-btn outline">멈추기</button>`;
    document.body.appendChild(bar);
    const s = $('select', bar); s.value = rate(); s.onchange = () => { try { localStorage.setItem(KEY, s.value); } catch {} if (now) say(); }; // 읽던 문장부터 새 빠르기로
    $('button', bar).onclick = stop;
  }
  function say() {
    const me = ++seq; synth().cancel(); if (!now) return;
    if (now.k >= now.parts.length) return void stop();
    const u = new SpeechSynthesisUtterance(now.parts[now.k]); u.voice = now.voice; u.lang = now.voice.lang; u.rate = Number(rate()); now.u = u; // u 를 쥐고 있어야 끝남 신호가 온다
    u.onend = () => { if (me === seq && now) { now.k++; say(); } };
    u.onerror = () => { if (me === seq) { stop(); Notify.push({ title: '소리로 읽지 못했어요', sub: '컴퓨터의 소리 장치를 확인해 주세요.', status: 'attention', force: true }); } };
    synth().speak(u);
  }
  function stop() { seq++; now = null; try { synth()?.cancel(); } catch {} paint(); }
  async function toggle(b) {
    const key = keyOf(b); if (now?.key === key) return stop();
    stop(); const me = seq, parts = split(plain($('[data-copy]', b.closest('.ts'))?._copyText));
    if (!parts.length) return void Notify.push({ title: '소리로 읽을 글이 없어요', sub: '코드와 표는 읽지 않아요.', status: 'idle', force: true });
    const v = await voice(); if (me !== seq) return; if (!v) return void Dialog.alert(HOW);
    now = { key, parts, k: 0, voice: v }; paint(); say();
  }
  function init(o) { cur = o.current; document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-say]'); if (b) toggle(b); }); addEventListener('pagehide', stop); if (synth()) { synth().cancel(); synth().getVoices(); } }
  return { init, btn, stop, plain, split, on: () => !!now };
})();
