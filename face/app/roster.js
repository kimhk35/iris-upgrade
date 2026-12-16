// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 학생 명단으로 이름 가리기(P18 2026-12-16 6차 1번). 규칙은 화면과 데몬(여러 파일 맡기기)이 함께 쓴다.
   · 명단 학생의 이름표 = [학생1001] 부터 무작위로 받은 고정 번호. 글마다 새로 매기는 [학생1]…(privacy.js)과 겹치지 않아 다른 학생 이름으로 되돌아가지 않는다.
   · 확실(sure) = 세 글자 이상 온전한 이름. 묻기 = 성 없이 적힌 이름 · 두 글자 이름 · 성과 이름을 띄어 쓴 것(「하늘」 같은 낱말일 수 있다). */
(() => {
  const TWO = /^(남궁|황보|제갈|선우|독고|사공)/;
  const TAIL = '(?=$|[^가-힣]|(?:학생|군|양|님|이가|이는|이의|이를|이에게|이한테|이랑|이와|이도|이|가|은|는|의|을|를|에게|한테|께서|와|과|랑|도|만|아|야)(?![가-힣]))';
  const GENERIC = '[학생]';
  const label = (no) => `[학생${no}]`;
  const batchim = (s) => { const c = s.charCodeAt(s.length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 > 0; };
  const PAIR = { 은: ['은', '는'], 는: ['은', '는'], 이: ['이', '가'], 가: ['이', '가'], 을: ['을', '를'], 를: ['을', '를'], 과: ['과', '와'], 와: ['과', '와'] };

  /** list = [{ n: 이름, no: 번호 }] */
  function rules(list = []) {
    const full = new Map(list.map((x) => [x.n, x.no])), byNo = new Map(list.map((x) => [x.no, x.n]));
    const maybe = new Map(); // 낱말 → 이름표(두 학생이 같은 이름이면 번호 없는 [학생])
    const addMaybe = (w, no) => maybe.set(w, maybe.has(w) && maybe.get(w) !== label(no) ? GENERIC : label(no));
    for (const { n, no } of list) { const k = TWO.test(n) && n.length > 3 ? 2 : 1, given = n.slice(k); if (n.length < 3) addMaybe(n, no); else if (given.length >= 2) { addMaybe(given, no); addMaybe(`${n.slice(0, k)} ${given}`, no); } }
    const long = [...full.keys()].filter((n) => n.length >= 3).sort((a, b) => b.length - a.length), may = [...maybe.keys()].sort((a, b) => b.length - a.length);
    const reSure = long.length ? new RegExp(long.join('|'), 'g') : null, reMay = may.length ? new RegExp(`(?<![가-힣])(?:${may.join('|')})${TAIL}`, 'g') : null;
    /** 글 속 이름 [{ at, end, value, to, sure }] — 겹치지 않게, 앞에서부터 */
    function find(text) {
      const s = String(text ?? ''), out = [];
      if (reSure) for (const m of s.matchAll(reSure)) out.push({ at: m.index, end: m.index + m[0].length, value: m[0], to: label(full.get(m[0])), sure: true });
      if (reMay) for (const m of s.matchAll(reMay)) { const end = m.index + m[0].length; if (!out.some((x) => m.index < x.end && end > x.at)) out.push({ at: m.index, end, value: m[0], to: maybe.get(m[0]), sure: false }); }
      return out.sort((a, b) => a.at - b.at);
    }
    /** 이름표 → 원래 이름. 명단에 없는 번호는 그대로. 바로 뒤 조사는 이름 받침에 맞춘다(굵은 글씨 **이름**는 도). */
    const show = (text) => (!byNo.size ? String(text ?? '') : String(text ?? '').replace(/(?:\[학생\s?(\d{4,6})\]|학생(\d{4,6})(?!\d))(?:(\*{0,3})(은|는|이|가|을|를|과|와)(?![가-힣]))?/g, (m, a, b, st, j) => { const n = byNo.get(Number(a || b)); return n ? n + (st || '') + (j ? PAIR[j][batchim(n) ? 0 : 1] : '') : m; }));
    return { find, show, labelOf: (n) => (full.has(n) ? label(full.get(n)) : null), size: list.length };
  }
  /** 붙여 넣은 글 → 이름들(차례대로, 겹침 없이). 번호·반 같은 다른 칸은 뺀다. */
  function parse(text) {
    const out = [];
    for (const cell of String(text ?? '').split(/[\n\t,;/]/)) {
      let c = cell.replace(/^[\s\d.)번-]+/, '').replace(/\([^)]*\)/g, '').trim(); if (/^[가-힣]\s[가-힣](\s[가-힣])?$/.test(c) || /^[가-힣]\s+[가-힣]{2}$/.test(c)) c = c.replace(/\s/g, '');
      if (/^[가-힣]{2,5}$/.test(c) && !out.includes(c)) out.push(c);
    }
    return out;
  }
  globalThis.RosterRules = { rules, parse, GENERIC };
  if (typeof window === 'undefined') return;

  const $ = (s) => document.querySelector(s); let list = [], R = rules([]), opts = {}, seq = 0;
  const H = () => ({ 'content-type': 'application/json', ...(opts.headers?.() || {}) });
  function use(next) { const before = JSON.stringify(list); list = next || []; R = rules(list); draw(); if (before !== JSON.stringify(list)) opts.onChange?.(); }
  async function load() { const my = ++seq; let next = []; try { const r = await fetch('/api/roster', { headers: opts.headers?.() || {} }); const j = await r.json(); if (!r.ok) throw new Error(j.error); next = j.list || []; } catch (e) { if (my === seq) { use([]); const el = $('#ro-state'); if (el) el.textContent = e.message; } return; } if (my === seq) use(next); }
  async function save(names) { const r = await fetch('/api/roster', { method: 'POST', headers: H(), body: JSON.stringify({ names }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error); seq++; use(j.list); }
  function draw() { const el = $('#ro-state'); if (!el) return; el.textContent = list.length ? `${list.length}명 저장됨` : '저장된 명단이 없어요'; $('#ro-clear').hidden = !list.length; }
  const fail = (f) => async (e) => { try { await f(e); } catch (x) { Dialog.alert(x.message); } };
  function init(o) {
    opts = o; if (!$('#ro-state')) return;
    const box = $('#ro-edit'), ta = $('#ro-names'); const shut = () => { box.hidden = true; ta.value = ''; };
    $('#ro-open').onclick = () => { if (!box.hidden) return shut(); ta.value = list.map((x) => x.n).join('\n'); box.hidden = false; ta.focus(); };
    $('#ro-cancel').onclick = shut;
    $('#ro-save').onclick = fail(async () => { const names = parse(ta.value), lines = ta.value.split('\n').filter((x) => x.trim()).length; if (lines && !names.length) throw new Error('이름을 찾지 못했어요. 한 줄에 한글 이름 하나씩 적어 주세요.'); await save(names); shut(); if (lines > names.length) Dialog.alert(`${names.length}명을 저장했어요.\n이름으로 보이지 않거나 겹치는 ${lines - names.length}줄은 뺐어요.`); });
    $('#ro-clear').onclick = fail(async () => { if (await Dialog.confirm('명단을 지울까요?\n지난 대화의 [학생1001] 같은 이름표를 원래 이름으로 볼 수 없게 돼요.', { okLabel: '지우기', danger: true })) { await save([]); shut(); } });
    $('#ro-file').onchange = fail(async (e) => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (f.size > 20e6) throw new Error('파일이 너무 커요(20MB까지).');
      const r = await fetch('/api/roster/text', { method: 'POST', headers: { ...(opts.headers?.() || {}), 'x-file-name': encodeURIComponent(f.name) }, body: f }); const j = await r.json(); if (!r.ok) throw new Error(j.error);
      const names = parse(j.text).filter((n) => window.PrivacyCheck.likelyName(n)); if (!names.length) throw new Error('이 파일에서 이름을 찾지 못했어요. 이름을 복사해 붙여 넣어 주세요.');
      ta.value = [...new Set([...parse(ta.value), ...list.map((x) => x.n), ...names])].join('\n'); box.hidden = false; ta.focus(); Dialog.alert(`이름 ${names.length}개를 가져왔어요. 이름이 아닌 줄이 있으면 지운 뒤 「저장」을 눌러 주세요.`);
    });
    draw(); load();
  }
  window.Roster = { init, load, find: (t) => R.find(t), labelOf: (n) => R.labelOf(n), real: (t) => R.show(t), show: (t) => (opts.visible?.() === false ? String(t ?? '') : R.show(t)), count: () => list.length, _use: use };
})();
