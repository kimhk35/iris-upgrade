// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 대화에 메모 붙이기 · 나중에 다시 보기(P18 2026-12-17 13차 5·6번): 둘 다 데몬의 대화 카드(sessions.json note · later)에만 남고 AI 에게 가는 글에는 들어가지 않는다.
   개인 공간 대화는 그 공간 화면에만 온다(데몬 listFor). 알림을 띄웠는지는 localStorage iris.later 에 번호와 시각만. */
window.Memo = (() => {
  const $ = (s) => document.querySelector(s); let opts = {}, box = null, ta = null, id = null, timer = 0, asked = null, shut = new Set();
  const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(132, ta.scrollHeight + 2) + 'px'; };
  async function flush() { if (!timer) return; clearTimeout(timer); timer = 0; const sid = id, t = ta.value; const s = opts.session(sid); if (s) s.note = t.trim() ? t : ''; try { await opts.post(sid, 'note', { text: t }); $('#memo-s').textContent = 'AI에게 보내지 않아요'; } catch (e) { $('#memo-s').textContent = `저장하지 못했어요. ${e.message}`; } }
  /** 보는 대화가 바뀌거나 목록이 새로 왔을 때. 쓰는 중이면 건드리지 않는다. */
  function sync(now) {
    if (now !== id) { flush(); id = now; asked = asked === now ? now : null; ta.value = ''; ta._of = null; }
    const s = opts.session(id), note = s?.note || ''; const show = !!s && (asked === id || (note && !shut.has(id)) || document.activeElement === ta);
    box.hidden = !show; if (show && !timer && (document.activeElement !== ta || ta._of !== id) && (ta.value !== note || ta._of !== id)) { ta.value = note; ta._of = id; } if (show) grow();
  }
  function open(sid) { asked = sid; shut.delete(sid); if (sid !== opts.current()) opts.go(sid); sync(sid); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
  function close() { flush(); shut.add(id); asked = null; ta.blur(); box.hidden = true; opts.focus(); }
  const escape = () => { if (document.activeElement !== ta) return false; flush(); if (!ta.value.trim()) asked = null; opts.focus(); sync(id); return true; };
  function init(o) {
    opts = o; box = $('#memo'); ta = $('#memo-t'); $('#memo-x').onclick = close;
    ta.addEventListener('input', () => { grow(); $('#memo-s').textContent = '저장하는 중'; clearTimeout(timer); timer = setTimeout(flush, 500); }); ta.addEventListener('blur', flush); addEventListener('pagehide', flush);
    ta.addEventListener('keydown', (e) => { if (e.key !== 'Escape' && !e.ctrlKey && !e.altKey) e.stopPropagation(); }); // 확인 카드의 1~9 같은 키가 뒤에서 눌리지 않게
  }
  return { init, sync, open, escape, flush };
})();

window.Later = (() => {
  const KEY = 'iris.later'; let opts = {}, told = {}; try { told = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {}
  const due = (s) => !!s?.later && s.later <= Date.now();
  /** 고를 수 있는 때 [글, 시각]. 저녁 7시가 지났으면 내일 저녁, 새벽이면 오늘 아침. */
  function choices(now = new Date()) {
    const at = (d, h) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, h).getTime(), eve = now.getHours() < 19 ? 0 : 1, am = now.getHours() < 5 ? 0 : 1, D = ['오늘', '내일'];
    return [['1시간 뒤', now.getTime() + 36e5], [`${D[eve]} 저녁 7시`, at(eve, 19)], [`${D[am]} 아침 9시`, at(am, 9)]];
  }
  const label = (t, now) => ShareJudge.when(t, now); // 「내일 오전 9시」 — 글 모양은 sharejudge.js 한 곳
  async function set(id, at) { const s = opts.session(id); if (!s) return; const had = s.later; if (at) s.later = at; else delete s.later; opts.redraw(); try { await opts.post(id, 'later', { at }); } catch (e) { if (had) s.later = had; else delete s.later; opts.redraw(); opts.fail(e.message); } }
  /** 때가 된 대화를 열어 보면 끝 */
  const seen = (id) => { if (due(opts.session(id))) set(id, 0); };
  function tick() {
    let n = 0; for (const s of opts.list()) {
      if (!due(s) || told[s.id] === s.later) continue; told[s.id] = s.later; n++;
      opts.ring({ id: s.id, title: '다시 볼 때예요', sub: opts.name(s) }); if (opts.looking(s.id)) seen(s.id);
    }
    if (!n) return; const ids = new Set(opts.list().map((s) => s.id)), keep = Object.entries(told).filter(([id], i, a) => ids.has(id) || i >= a.length - 50); told = Object.fromEntries(keep); try { localStorage.setItem(KEY, JSON.stringify(told)); } catch {} opts.redraw();
  }
  function init(o) { opts = o; setInterval(tick, 10000); }
  return { init, due, choices, label, set, seen, tick };
})();
