// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 자동 백업 화면(설정 → 백업·옮기기, P18 2026-12-16 6차 2번). 규칙은 데몬 autobackup.mjs. */
window.Backup = (() => {
  const $ = (s) => document.querySelector(s); const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let opts = {}, info = null, seq = 0, dirty = false; const DAYS = '일월화수목금토';
  const when = (t) => new Date(t).toLocaleString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit' });
  async function call(path, body) { const r = await fetch(`/api/backup${path}`, body ? { method: 'POST', headers: { 'content-type': 'application/json', ...(opts.headers?.() || {}) }, body: JSON.stringify(body) } : { headers: opts.headers?.() || {} }); const j = await r.json(); if (!r.ok) throw new Error(j.error || '하지 못했어요.'); return j; }
  async function load() { const my = ++seq; try { const j = await call(''); if (my === seq) { info = j; draw(); } } catch {} }
  function kindNote() { const p = info?.places.find((x) => x.dir === $('#bk-dir').value), k = p?.kind; $('#bk-kind').textContent = k === 'same' ? '컴퓨터가 고장 나면 백업도 함께 잃을 수 있어요. USB나 다른 드라이브를 추천해요.' : k === 'cloud' ? '잠근 묶음이 원드라이브 서버에도 올라가요. 학교에서 허용하는지 먼저 확인해 주세요.' : k === 'drive' ? 'USB라면 백업할 때 꽂혀 있어야 해요. 빠져 있으면 알려 드리고, 다시 꽂으면 이어서 해요.' : ''; }
  function draw() {
    if (!info || !$('#bk-on')) return;
    if (!dirty) {
      $('#bk-on').checked = info.on; $('#bk-day').innerHTML = [1, 2, 3, 4, 5, 6, 0].map((d) => `<option value="${d}">${DAYS[d]}요일</option>`).join(''); $('#bk-day').value = String(info.day); $('#bk-time').value = info.time; $('#bk-keep').value = String(info.keep);
      const ps = info.places.slice(); if (info.dir && !ps.some((p) => p.dir === info.dir)) ps.unshift({ dir: info.dir, label: `${info.dir.slice(0, 2)} 드라이브 (지금 보이지 않음)` });
      $('#bk-dir').innerHTML = ps.map((p) => `<option value="${esc(p.dir)}">${esc(p.label)}</option>`).join(''); if (info.dir) $('#bk-dir').value = info.dir;
      $('#bk-pw1').placeholder = info.hasPw ? '저장됨 — 바꿀 때만' : '암호(8글자 이상)'; kindNote();
    }
    const st = $('#bk-state'), bad = info.old || info.missing || !!info.lastError; let t;
    if (info.busy) t = '백업하는 중이에요…'; else if (info.old) t = `한 달 넘게 백업하지 못했어요. ${info.missing ? '저장할 곳이 보이지 않아요.' : info.lastError}`; else if (info.missing) t = '백업할 곳이 보이지 않아요. USB를 꽂으면 이어서 해요. 지난 백업은 그대로 있어요.'; else if (info.lastError) t = `지난 백업을 하지 못했어요. ${info.lastError}`; else if (info.on) t = `잘 켜져 있어요. 다음 백업은 ${when(info.next)}예요.`; else t = info.lastAt ? '자동 백업이 꺼져 있어요.' : '아직 백업하지 않았어요.';
    if (info.lastAt) t += ` 마지막 백업: ${when(info.lastAt)}.`; if (info.skipped) t += ` 대화 ${info.skipped}개는 너무 커서 담지 못했어요.`;
    st.textContent = t; st.classList.toggle('warn', bad && !info.busy); $('#bk-now').disabled = info.busy || !info.hasPw; $('#bk-now').textContent = info.busy ? '백업하는 중…' : '지금 백업하기';
    $('#bk-list').innerHTML = info.list.map((x) => `<div class="st-opt"><span class="st-opt-text">${esc(when(x.at))}<small>${Math.max(0.1, x.size / 1048576).toFixed(1)}MB · 암호로 잠김</small></span><button type="button" class="text-btn outline" data-bk="${esc(x.name)}">되살리기</button></div>`).join('');
    const s = $('#st-sum-move'); if (s) s.textContent = info.on ? (bad ? '백업 확인 필요' : '자동 백업 켜짐') : '자동 백업 꺼짐';
  }
  async function save() {
    const a = $('#bk-pw1').value, b = $('#bk-pw2').value; if ((a || b) && a !== b) throw new Error('두 번 적은 암호가 달라요.');
    await call('/save', { on: $('#bk-on').checked, day: Number($('#bk-day').value), time: $('#bk-time').value, dir: $('#bk-dir').value, keep: Number($('#bk-keep').value), password: a });
    dirty = false; $('#bk-pw1').value = $('#bk-pw2').value = ''; await load(); Dialog.alert(a ? '저장했어요.\n\n암호를 잊으면 백업을 열 수 없어요. 종이에 적어 따로 보관해 주세요.' : '저장했어요.');
  }
  async function restore(name) {
    let pw = ''; const on = (e) => { if (e.target.id === 'bk-open-pw') pw = e.target.value; }; document.addEventListener('input', on);
    const go = Dialog.choose({ title: '이 백업을 되살릴까요?', okLabel: '되살리기', html: '<p>지금 있는 대화와 폴더는 덮어쓰지 않고, 없는 것만 다시 넣어요. 화면 설정은 백업 때의 것으로 바뀌어요.</p><p><input type="password" id="bk-open-pw" class="tl-in" autocomplete="off" placeholder="백업 암호" aria-label="백업 암호"></p>' }); setTimeout(() => $('#bk-open-pw')?.focus(), 0);
    const r = await go; document.removeEventListener('input', on); const f = $('#bk-open-pw'); if (f) f.value = ''; if (r !== 'ok') return; if (!pw) throw new Error('백업 암호를 적어 주세요.');
    const j = await call('/open', { name, password: pw }); await Dialog.alert(`되살렸어요.\n\n대화 ${j.sessions}개${j.sessionsHad ? `(이미 있던 것 ${j.sessionsHad}개)` : ''}\n폴더 ${j.folders}개 · 서식 ${j.templates}개 · 예약 ${j.schedules}개(꺼진 채로) · 모아 둔 답 ${j.keeps}개\n\n화면 설정은 IRIS를 새로 고치면 보여요.`);
  }
  const safe = (f) => (...a) => Promise.resolve().then(() => f(...a)).catch((e) => Dialog.alert(e.message)).finally(load);
  function onChange(m) { load(); if (m?.note) Notify.external({ title: m.note === 'missing' ? '백업할 곳이 보이지 않아요' : '자동 백업을 하지 못했어요', sub: m.note === 'missing' ? 'USB를 꽂으면 이어서 백업해요.' : '설정의 「백업·옮기기」에서 까닭을 볼 수 있어요.', status: 'attention', force: true }); }
  function init(o) {
    opts = o; if (!$('#bk-on')) return;
    for (const id of ['on', 'day', 'time', 'dir', 'keep', 'pw1']) $(`#bk-${id}`).addEventListener('input', () => { dirty = true; kindNote(); });
    $('#bk-save').onclick = safe(save); $('#bk-now').onclick = safe(async () => { if (dirty) throw new Error('바꾼 것을 먼저 「저장」해 주세요.'); const r = await call('/now', {}); await Dialog.alert(`백업했어요.\n${r.name}\n\n대화 ${r.count.sessions}개 · 폴더 ${r.count.folders}개`); });
    $('#bk-list').addEventListener('click', (e) => { const b = e.target.closest('[data-bk]'); if (b) safe(restore)(b.dataset.bk); });
    document.addEventListener('iris:pane', (e) => { if (e.detail === 'move') { dirty = false; load(); } });
    load().then(() => { if (info?.old) Notify.push({ title: '한 달 넘게 백업하지 못했어요', sub: '설정의 「백업·옮기기」에서 저장할 곳을 확인해 주세요.', status: 'attention', force: true, auto: true }); });
  }
  return { init, load, onChange };
})();
