// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 공유 계정 「내 몫」 판정(P18 2026-12-16 5차): 화면(main.js)과 데몬(예약 실행)이 같은 규칙을 쓴다 — 브라우저 script 로도, 데몬 import 로도 읽힌다.
   몫 = 1 ÷ 사람 수. 주간·5시간 가운데 하나라도 몫에 닿으면 over, 80% 부터 near. 초기화 시각이 지난 값은 0 으로 본다
   (대시보드가 꺼져 새 값을 못 받아도 멈춘 채로 남지 않게). */
globalThis.ShareJudge = (() => {
  const H5 = 5 * 3600_000, WEEK = 7 * 24 * 3600_000;
  /** 초기화 시각 → ms. ISO 글·초·밀리초 모두 받는다. 모르면 null */
  function ms(v) {
    if (v == null || v === '') return null;
    const n = typeof v === 'number' ? v : /^\d+(\.\d+)?$/.test(String(v)) ? Number(v) : Date.parse(v);
    return Number.isFinite(n) && n > 0 ? (n < 1e12 ? n * 1000 : n) : null;
  }
  /** s = ShareMeter.info() 의 공급자 하나 → { quota, week, h5, over, near, why:'week'|'h5'|null, until:ms|null } */
  function judge(s, people, now = Date.now()) {
    const n = Math.max(1, Math.round(Number(people) || 1)), quota = 1 / n;
    if (n < 2 || !s) return { quota, week: 0, h5: 0, over: false, near: false, why: null, until: null };
    const r7 = ms(s.reset), r5 = ms(s.reset5h), at = Number(s.at) || 0;
    const past = (r, span) => (r ? r <= now : !!at && now - at >= span); // 시각을 모르면 잰 지 그 기간이 지났을 때
    const week = past(r7, WEEK) ? 0 : s.mineWeek || 0, h5 = past(r5, H5) ? 0 : s.mine5h || 0;
    const hit = (v) => v >= quota - 1e-9, wk = hit(week), h = hit(h5);
    return { quota, week, h5, over: wk || h, near: !(wk || h) && Math.max(week, h5) >= quota * 0.8 - 1e-9, why: wk ? 'week' : h ? 'h5' : null, until: wk ? r7 : h ? r5 : null };
  }
  /** 「오늘 오후 3시 20분」 · 「내일 오전 9시」 · 「12월 21일(월) 오전 9시」 — 분은 올림(아직 안 풀렸는데 풀렸다고 하지 않게) */
  function when(t, now = Date.now()) {
    if (!t) return '';
    const d = new Date(Math.ceil(t / 60_000) * 60_000), day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const gap = Math.round((day(d) - day(new Date(now))) / 86_400_000), h = d.getHours(), m = d.getMinutes();
    const date = gap === 0 ? '오늘' : gap === 1 ? '내일' : `${d.getMonth() + 1}월 ${d.getDate()}일(${'일월화수목금토'[d.getDay()]})`;
    return `${date} ${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시${m ? ` ${m}분` : ''}`;
  }
  /** 다시 쓸 수 있는 때 한 줄. 시각을 모르면 시각 없이 */
  const again = (j, now) => (j.until ? `${when(j.until, now)}부터 다시 쓸 수 있어요.` : j.why === 'h5' ? '5시간 한도가 새로 시작되면 다시 쓸 수 있어요.' : '주간 한도가 새로 시작되면 다시 쓸 수 있어요.');
  const provider = (agent) => (agent === 'claude' ? 'anthropic' : agent === 'codex' ? 'codex' : null); // Gemini·로컬은 몫을 재지 않는다
  return { judge, when, again, provider, ms };
})();
