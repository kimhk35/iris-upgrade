// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 알림 소리(P18 2026-12-17 12차 5번): 소리 파일 없이 그 자리에서 만든다. 처음에는 없음. 언제 울릴지는 notify.js 가 정한다(방해 금지 포함). */
window.Chime = (() => {
  const LIST = { drop: ['물방울', [[880, 0, .12], [1320, .09, .16]]], bell: ['종', [[1047, 0, .7]]], xylo: ['실로폰', [[784, 0, .18], [988, .13, .18], [1175, .26, .3]]] };
  let ac = null, last = 0;
  /** vol 0~100. 여러 대화가 한꺼번에 끝나도 한 번만(1.5초) — 들어 보기는 force. 돌려주는 값 = 고른 소리가 있나(있으면 윈도 알림은 소리 없이) */
  function play(name, vol = 50, force = false) {
    const s = LIST[name], now = Date.now(); if (!s || !(vol > 0)) return false;
    if (!force && now - last < 1500) return true; last = now;
    try {
      ac ??= new AudioContext(); ac.resume();
      for (const [f, at, len] of s[1]) { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at + .03; o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(Math.min(100, vol) / 250, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len + .05); }
      return true;
    } catch { return false; }
  }
  return { LIST, play };
})();
