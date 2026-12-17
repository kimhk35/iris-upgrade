// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 표 정렬과 찾기(P18 2026-12-17 14차 6번): 답 속 표의 제목 칸을 누르면 작은 것부터 → 큰 것부터 → 원래대로. 5줄부터 찾기 칸. 보이는 모습만 바꾸고 기록은 그대로.
   단추에 글자를 더하지 않는다(대화 안 찾기·복사에 섞임) — 화살표는 CSS. 표 복사는 지금 보이는 차례와 줄만(transcript.js copyBlock). */
window.Tables = (() => {
  const COL = new Intl.Collator('ko', { numeric: true }), NUM = /^([^\d\-−.]{0,4})([-−]?\d[\d,]*(?:\.\d+)?)(\D{0,8})$/, none = (t) => !t || /^[-–—]$/.test(t);
  /** 칸 글들의 차례(번호 배열). 앞뒤 글자(원·%·개)가 모두 같을 때만 수로 견준다 — 3억과 5천만을 잘못 세우지 않게. 빈칸은 늘 끝 */
  function order(texts, down) {
    const m = texts.map((t) => none(t) ? null : NUM.exec(t)), has = texts.map((t, i) => [t, i]).filter(([t]) => !none(t)), unit = new Set(has.map(([, i]) => m[i] ? `${m[i][1].trim()}|${m[i][3].trim()}` : null)), num = unit.size === 1 && !unit.has(null);
    const v = (i) => Number(m[i][2].replace(/,/g, '').replace('−', '-')), cmp = (a, b) => (num ? v(a) - v(b) : COL.compare(texts[a], texts[b])) * (down ? -1 : 1) || a - b;
    return [...has.map(([, i]) => i).sort(cmp), ...texts.map((t, i) => i).filter((i) => none(texts[i]))];
  }
  function dress(w, table) {
    const body = table.tBodies[0], heads = [...(table.tHead?.rows[0]?.cells || [])], rows = [...(body?.rows || [])]; if (rows.length < 2 || !heads.length) return;
    let col = -1, down = false;
    const sort = (c) => {
      if (col !== c) { col = c; down = false; } else if (!down) down = true; else col = -1;
      const at = col < 0 ? rows.map((_, i) => i) : order(rows.map((r) => (r.cells[c]?.textContent || '').trim()), down); body.append(...at.map((i) => rows[i]));
      heads.forEach((h, i) => { if (i === col) h.setAttribute('aria-sort', down ? 'descending' : 'ascending'); else h.removeAttribute('aria-sort'); });
    };
    heads.forEach((h, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'tb-s'; b.title = '눌러서 차례대로'; b.append(...h.childNodes); h.append(b); b.addEventListener('click', () => sort(i)); });
    if (rows.length < 5) return;
    const f = document.createElement('input'); f.type = 'search'; f.className = 'tb-f'; f.placeholder = '표에서 찾기'; f.setAttribute('aria-label', '표에서 찾기'); f.spellcheck = false; w.classList.add('tb-on'); w.prepend(f);
    f.addEventListener('input', () => { const ws = f.value.trim().toLowerCase().split(/\s+/).filter(Boolean); for (const r of rows) { const t = [...r.cells].map((c) => c.textContent).join(' ').toLowerCase(); r.hidden = !ws.every((x) => t.includes(x)); } });
    f.addEventListener('keydown', (e) => { if (e.key === 'Escape' && f.value) { e.preventDefault(); e.stopPropagation(); f.value = ''; f.dispatchEvent(new Event('input')); } });
  }
  return { dress, order };
})();
