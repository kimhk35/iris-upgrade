// IRIS-Face · P18 16차 37번(2026-12-27)
// limitwait.mjs — 구독 사용량을 다 써서 멈춘 대화: 언제 다시 차는지 보여 주고, 차면 멈춘 곳부터 이어 하게 한다.
//   실측(2026-12-27, claude 2.1.358, 가짜 서버): Claude 는 창이 열려 있으면 스스로 기다렸다 이어 한다(기록에 "set to continue automatically").
//   다시 찬 뒤에도 「Continuing shortly」로 몇 분을 더 기다린다. 그 줄이 떠 있는 동안 IRIS 는 끼어들지 않는다(두 번 시키지 않게, 길어도 GRACE 까지). 창이 닫혔거나 다시 열렸거나 Codex 면 IRIS 가 보낸다.
//   저절로 보내는 것은 사용자가 「차면 이어 하기」를 눌렀거나 설정을 켰을 때만. 한 번 멈춘 데 한 번만 보낸다.
export const LIMIT_TEXT = '사용량이 다시 찼어요. 멈춘 곳부터 이어서 해 주세요. 이미 끝낸 일은 다시 하지 마세요.';
const GRACE = 30 * 60000, SLACK = 60000, STALE = 12 * 3600000, SHOW = 24 * 3600000;

/** Codex 글에서 다시 차는 때(ms) 읽기. 모르면 null */
export function codexReset(msg, at) {
  const s = String(msg || ''), d = new Date(at); let m = /try again at (?:([A-Z][a-z]{2})[a-z]* (\d{1,2})(?:st|nd|rd|th)?,? (?:(\d{4}),? )?(?:at )?)?(\d{1,2}):(\d{2})\s*([AP]M)?/i.exec(s);
  if (m) {
    let h = Number(m[4]); if (m[6]) h = (h % 12) + (/p/i.test(m[6]) ? 12 : 0); const mon = m[1] ? ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m[1].toLowerCase()) : d.getMonth(); if (mon < 0 || h > 23) return null;
    const t = new Date(m[3] ? Number(m[3]) : d.getFullYear(), mon, m[1] ? Number(m[2]) : d.getDate(), h, Number(m[5])); if (t.getTime() < at - 60000) { if (!m[1]) t.setDate(t.getDate() + 1); else if (!m[3]) t.setFullYear(t.getFullYear() + 1); } return t.getTime();
  }
  m = /try again in ((?:\d+\s*(?:days?|hours?|minutes?|seconds?|[dhms])[\s,]*(?:and\s*)?)+)/i.exec(s); if (!m) return null;
  let n = 0; for (const x of m[1].matchAll(/(\d+)\s*([dhms])/gi)) n += Number(x[1]) * { d: 86400000, h: 3600000, m: 60000, s: 1000 }[x[2].toLowerCase()]; return n ? at + n : null;
}

export class LimitWait {
  /** limitOf(id) → { at, resetAt, kind, native } | null · send(id, text) · blocked(agent) = 공유 계정 내 몫을 다 씀 */
  constructor({ sm, limitOf, send, cfg = () => ({}), blocked = () => null, changed = () => {}, log = () => {}, now = () => Date.now(), grace = GRACE, slack = SLACK, waiting = () => null }) { Object.assign(this, { sm, limitOf, send, cfg, blocked, changed, log, now, grace, slack, waiting }); this.seen = new Map(); this.sending = new Set(); this.shown = '[]'; }
  start(ms = 4000) { this.timer = setInterval(() => this.tick(), ms); this.timer.unref?.(); }
  /** Claude 가 지금 창에서 스스로 이을 것인가 — 멈춘 뒤에 창을 새로 열었으면 아니다 */
  #native(r, l) {
    if (!l.native || !this.sm.live.has(r.id) || Math.max(Date.parse(r.startedAt) || 0, Date.parse(r.resumedAt) || 0) > l.at) return false;
    const w = this.waiting(r.id); if (w === null) return true; if (w) { this.seen.set(r.id, this.now()); return true; }
    return this.now() - Math.max(this.seen.get(r.id) || 0, l.at) < 60000; // 줄이 사라진 지 1분이 넘도록 쉬고 있으면 스스로 잇지 않는 것(터미널에서 Esc 등)
  }
  #state(r) { const l = this.limitOf(r.id); if (!l) return null; const w = r.limitWait?.at === l.at ? r.limitWait : null; return { l, w, native: this.#native(r, l), on: w?.how === 'stop' ? false : this.#native(r, l) || w?.how === 'wait' || this.cfg().limitAuto === true }; }
  /** 화면에 보일 것 */
  info(id) { const r = this.sm.get(id), x = r && this.#state(r); if (!x || x.w?.how === 'stop' || x.w?.sent || this.now() - (x.l.resetAt || x.l.at) > SHOW) return null; return { at: x.l.at, resetAt: x.l.resetAt, kind: x.l.kind, on: x.on && !!x.l.resetAt, ...(x.w?.rest ? { rest: x.w.rest } : {}) }; }
  /** how: wait(차면 이어 하기) | stop(이어 하지 않기) | now(지금 이어 하기) */
  async answer(id, how) {
    const r = this.sm.get(id), x = r && this.#state(r); if (!x) return false;
    if (how === 'now') { r.limitWait = { at: x.l.at, how: 'wait' }; await this.#go(r, x); return true; }
    if (how !== 'wait' && how !== 'stop') return false;
    if (how === 'stop' && x.native && r.status !== 'busy') this.sm.write(id, '\x1b'); // Claude 가 스스로 잇지 않게
    r.limitWait = { at: x.l.at, how }; this.sm.save(); this.changed(); return true;
  }
  async #go(r, x) {
    if (this.sending.has(r.id)) return; this.sending.add(r.id);
    try { r.limitWait = { at: x.l.at, how: 'wait', sent: this.now() }; this.sm.save(); await this.send(r.id, LIMIT_TEXT); this.log(`limit ${r.id} continued`); }
    catch (e) { r.limitWait = { at: x.l.at, how: 'wait', sent: this.now(), err: e.message }; this.sm.save(); this.log(`limit ${r.id}: ${e.message}`); throw e; }
    finally { this.sending.delete(r.id); this.changed(); }
  }
  tick() {
    const t = this.now(), all = [];
    for (const r of this.sm.list()) {
      const x = this.#state(r); if (!x) { if (r.limitWait) { r.limitWait = null; this.sm.save(); } continue; }
      if (x.on && x.l.resetAt && !x.w?.sent && t >= x.l.resetAt + (x.native ? this.grace : this.slack) && t - x.l.resetAt < STALE && ['idle', 'exited', 'dead'].includes(r.status)) {
        const why = this.blocked(r.agent); if (why) { if (!x.w?.rest) { r.limitWait = { at: x.l.at, how: 'wait', rest: true }; this.sm.save(); } } else this.#go(r, x).catch(() => {});
      }
      const v = this.info(r.id); if (v) all.push([r.id, v]); // 보일 것이 있을 때만 알린다(없으면 목록을 괜히 다시 보내지 않음)
    }
    const s = JSON.stringify(all); if (s !== this.shown) { this.shown = s; this.changed(); }
  }
}
