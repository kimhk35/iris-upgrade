// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 그림 크게 보기(P18 2026-12-17 10차 3번): 대화 속 그림·첨부 그림을 누르면 화면 가득. 휠 = 커서 자리로 확대, 끌기 = 옮기기, 두 번 누르기 = 처음 크기, Esc·바깥 = 닫기 */
window.Zoom = (() => {
  let box = null, img = null, z = 1, x = 0, y = 0, drag = null, moved = false, prev = null;
  const isOpen = () => !!box && !box.hidden;
  const put = () => { img.style.transform = `translate(${x}px, ${y}px) scale(${z})`; img.style.cursor = z > 1 ? 'grab' : 'default'; };
  const reset = () => { z = 1; x = y = 0; put(); };
  function build() {
    box = document.createElement('div'); box.id = 'zoom'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', '크게 본 그림');
    box.innerHTML = '<img alt="크게 본 그림" draggable="false"><button type="button" class="icon-btn" title="닫기 (Esc)" aria-label="닫기">✕</button>'; document.body.appendChild(box); img = box.querySelector('img');
    box.addEventListener('wheel', (e) => { e.preventDefault(); const n = Math.max(1, Math.min(8, z * (e.deltaY < 0 ? 1.2 : 1 / 1.2))), k = n / z, cx = e.clientX - innerWidth / 2, cy = e.clientY - innerHeight / 2; x = cx - (cx - x) * k; y = cy - (cy - y) * k; z = n; if (z === 1) x = y = 0; put(); }, { passive: false });
    img.addEventListener('pointerdown', (e) => { moved = false; if (z <= 1) return; drag = { px: e.clientX - x, py: e.clientY - y }; img.setPointerCapture(e.pointerId); });
    img.addEventListener('pointermove', (e) => { if (!drag) return; moved = true; x = e.clientX - drag.px; y = e.clientY - drag.py; put(); });
    for (const t of ['pointerup', 'pointercancel']) img.addEventListener(t, () => { drag = null; });
    img.addEventListener('dblclick', reset);
    box.addEventListener('click', (e) => { if (e.target !== img) { if (!moved) close(); moved = false; } });
    box.addEventListener('keydown', (e) => { if (e.key === 'Tab') e.preventDefault(); if (e.key !== 'Escape') e.stopPropagation(); });
  }
  function open(src) { if (!box) build(); prev = document.activeElement; img.src = src; reset(); moved = false; box.hidden = false; box.querySelector('button').focus(); }
  function close() { if (!isOpen()) return false; box.hidden = true; img.removeAttribute('src'); prev?.focus?.(); return true; }
  document.addEventListener('click', (e) => { const i = e.target.closest?.('.embed.pic img, img.attach-thumb'); if (i && i.naturalWidth) open(i.currentSrc || i.src); });
  return { open, close, isOpen };
})();
