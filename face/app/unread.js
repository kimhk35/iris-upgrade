// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 새 답 표시(P18 2026-12-17 12차 3번): 어디까지 읽었는지(기록 번호 i)와 안 읽음(u)만 localStorage iris.read 에 적는다. 글은 적지 않는다.
   「읽음」 = 그 대화를 열어 두고 창이 앞에 있음. 안 읽음은 작업이 끝난 소식(status done)에만 — 허락을 기다리는 것(attention)은 노란불이 이미 말해 준다. */
window.Unread = (() => {
  const KEY = 'iris.read'; let m = {};
  try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); if (o && typeof o === 'object') m = o; } catch {}
  const save = () => { const k = Object.keys(m); for (const x of k.slice(0, Math.max(0, k.length - 300))) delete m[x]; try { localStorage.setItem(KEY, JSON.stringify(m)); } catch {} };
  const put = (id, v) => { const o = { ...m[id], ...v }; delete m[id]; m[id] = o; save(); };
  const here = () => document.hasFocus() && !document.hidden;
  const has = (id) => !!m[id]?.u;
  /** 여기까지 읽음. i 가 없으면(아직 안 그려짐) 안 읽음 표시만 지운다 */
  function read(id, i) { if (!id || (!m[id]?.u && (i == null || m[id]?.i === i))) return; put(id, i == null ? { u: 0 } : { i, u: 0 }); }
  function done(msg, current) { if (msg.done && msg.status !== 'attention' && !(msg.id === current && here())) put(msg.id, { u: 1 }); }
  return { here, has, read, done, at: (id) => m[id]?.i ?? null };
})();

/* 작업목록 날짜별로(12차 4번): 마지막으로 주고받은 때 기준 오늘 0 · 어제 1 · 지난 7일 2 · 그 전 3 */
window.DayGroup = (() => {
  const NAMES = ['오늘', '어제', '지난 7일', '그 전'];
  function of(when, now = new Date()) {
    const t = new Date(when || 0).getTime() || 0, day = (n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n).getTime();
    return t >= day(0) ? 0 : t >= day(1) ? 1 : t >= day(7) ? 2 : 3;
  }
  return { NAMES, of };
})();
