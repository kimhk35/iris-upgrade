// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 답을 그림으로(P18 2026-12-17 14차 5번): 답 하나를 밝은 종이 모양 PNG 로. 화면 안에서만 만들고 바깥으로 보내지 않는다(저장·복사는 사용자가 누를 때).
   답 원문을 Transcript.md 로 다시 그려 SVG(foreignObject) → canvas. 수식 글꼴은 동봉 KaTeX 것을 data 주소로 넣는다(SVG 그림은 바깥 파일을 못 읽음). */
window.AnswerPic = (() => {
  const $ = (s, r = document) => r.querySelector(s), esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const CSS = `.pk{box-sizing:border-box;padding:44px 48px 30px;background:#fffdf7;color:#22252e;font:17px/1.75 "Malgun Gothic","Segoe UI",sans-serif;border-left:10px solid #3c57c4;word-break:keep-all;overflow-wrap:anywhere}.pk *{box-sizing:border-box}.pk p{margin:0 0 14px}.pk h2,.pk h3,.pk h4,.pk h5,.pk h6,.pk h7{display:block;margin:22px 0 10px;font-size:20px;line-height:1.45;font-weight:700}.pk h2{font-size:25px}.pk h3{font-size:22px}.pk main>:first-child{margin-top:0}.pk ul,.pk ol{margin:0 0 14px;padding-left:26px}.pk li{margin:3px 0}.pk table{border-collapse:collapse;margin:0 0 16px;font-size:16px}.pk th,.pk td{border:1px solid #cdc7b8;padding:7px 12px;text-align:left;vertical-align:top}.pk th{background:#f1ecdf}.pk code{font-family:Consolas,"Malgun Gothic",monospace;font-size:.92em;background:#f1ecdf;border-radius:4px;padding:1px 5px}.pk pre{margin:0 0 16px;padding:14px 16px;background:#f1ecdf;border-radius:10px;white-space:pre-wrap;line-height:1.55}.pk pre code{background:none;padding:0}.pk a{color:#2f49b0}.pk hr{border:0;border-top:1px solid #d8d2c3;margin:18px 0}.pk footer{margin-top:22px;padding-top:12px;border-top:1px solid #e2dccd;color:#636875;font-size:14px}`;
  const LIMIT = 16000; let box = null, opts = {}, text = '', blob = null, url = '', seq = 0, prev = null, kx = null;
  const isOpen = () => !!box && !box.hidden;
  const btn = () => `<button type="button" class="copy-btn" data-ac title="답을 그림으로" aria-label="답을 그림으로">${Icons.svg('image', 14)}</button>`;
  async function katexCss() { // 동봉 파일만 읽는다
    if (kx) return kx; const base = '/app/vendor/katex/'; let css = await (await fetch(base + 'katex.min.css')).text();
    css = css.replace(/,\s*url\([^)]*\.(?:woff|ttf)\)\s*format\([^)]*\)/g, '');
    for (const f of new Set([...css.matchAll(/url\(([^)]+\.woff2)\)/g)].map((m) => m[1]))) {
      const b = await (await fetch(base + f.replace(/["']/g, ''))).blob(), d = await new Promise((r) => { const q = new FileReader(); q.onload = () => r(q.result); q.readAsDataURL(b); }); css = css.split(`url(${f})`).join(`url(${d})`);
    }
    return kx = css;
  }
  /** 답 원문 → PNG Blob */
  async function make(src, foot) {
    const main = document.createElement('main'); main.innerHTML = Transcript.md(src); const css = CSS + (main.querySelector('.katex') ? await katexCss() : '');
    const pk = document.createElement('div'); pk.className = 'pk'; pk.appendChild(main); if (foot) { const f = document.createElement('footer'); f.textContent = foot; pk.appendChild(f); }
    const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:-9999px;top:0;visibility:hidden'; const sh = host.attachShadow({ mode: 'open' }); sh.innerHTML = `<style>${css}</style>`; sh.appendChild(pk); document.body.appendChild(host);
    let W = 760, H; try { pk.style.width = W + 'px'; const over = Math.max(0, ...[...pk.querySelectorAll('table, .katex-display')].map((x) => x.scrollWidth - main.clientWidth)); if (over) { W = Math.min(1600, W + over + 4); pk.style.width = W + 'px'; } H = Math.ceil(pk.getBoundingClientRect().height); } finally { host.remove(); }
    if (H > LIMIT) throw new Error('답이 너무 길어 그림 한 장에 담을 수 없어요. ⋯의 「대화 내보내기」로 파일을 만들어 주세요.');
    const xml = new XMLSerializer().serializeToString(pk).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><style>${css.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</style><foreignObject width="${W}" height="${H}">${xml}</foreignObject></svg>`;
    const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await im.decode(); if (css !== CSS) await new Promise((r) => setTimeout(r, 120)); // 글꼴이 풀릴 틈
    const k = Math.min(2, LIMIT / H), c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const out = await new Promise((r) => c.toBlob(r, 'image/png')); if (!out) throw new Error('그림을 만들지 못했어요.'); return out;
  }
  async function draw() {
    const my = ++seq, st = $('.ac-st', box), im = $('img', box), bs = box.querySelectorAll('[data-ac-do]'); st.textContent = '그림을 만드는 중…'; bs.forEach((b) => { b.disabled = true; });
    try {
      const b = await make(text, $('[data-ac-name]', box).checked ? `${opts.title()} · IRIS` : ''); if (my !== seq || !isOpen()) return;
      blob = b; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(b); im.src = url; im.hidden = false; st.textContent = ''; bs.forEach((x) => { x.disabled = false; });
    } catch (e) { if (my === seq) { im.hidden = true; blob = null; st.textContent = /[가-힣]/.test(e.message) ? e.message : '그림을 만들지 못했어요. 「내용 복사」를 써 주세요.'; } }
  }
  function build() {
    box = document.createElement('div'); box.id = 'answer-pic'; box.className = 'srch'; box.hidden = true;
    box.innerHTML = '<div class="srch-box ac-box" role="dialog" aria-modal="true" aria-label="답을 그림으로"><div class="kp-h"><b>답을 그림으로</b><span class="srch-n"></span><button type="button" class="icon-btn" data-ac-x title="닫기 (Esc)" aria-label="닫기">✕</button></div><div class="ac-v" tabindex="0" aria-label="미리 보기"><img alt="만든 그림" hidden></div><p class="ac-st" role="status"></p><div class="kp-foot"><label><input type="checkbox" data-ac-name checked> 대화 이름 넣기</label><span class="cv-sp"></span><button type="button" class="text-btn outline" data-ac-do="copy">복사</button><button type="button" class="text-btn accent" data-ac-do="save">그림 저장</button></div></div>';
    document.body.appendChild(box); $('[data-ac-name]', box).addEventListener('change', draw); box.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    box.addEventListener('click', async (e) => {
      if (e.target === box || e.target.closest('[data-ac-x]')) return void close(); const k = e.target.closest('[data-ac-do]')?.dataset.acDo; if (!k || !blob) return; const st = $('.ac-st', box);
      if (k === 'save') { const a = document.createElement('a'); a.href = url; a.download = `${opts.title().replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').trim().slice(0, 60) || '답'}.png`; a.click(); return; }
      try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); st.textContent = '복사했어요. 메신저에서 Ctrl+V 를 누르세요.'; } catch { st.textContent = '복사하지 못했어요. 「그림 저장」을 써 주세요.'; }
    });
  }
  function open(t) { if (!box) build(); text = t; prev = document.activeElement; box.hidden = false; $('img', box).hidden = true; $('[data-ac-x]', box).focus(); draw(); }
  function close() { if (!isOpen()) return false; seq++; box.hidden = true; blob = null; $('img', box).removeAttribute('src'); if (url) URL.revokeObjectURL(url); url = ''; (prev?.isConnected && prev.offsetParent ? prev : $('#composer-text'))?.focus?.(); return true; }
  function init(o) { opts = o; document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-ac]'), t = b?.closest('.msg')?.querySelector('[data-copy]')?._copyText; if (t) open(t); }); }
  return { init, open, close, isOpen, btn, make };
})();
