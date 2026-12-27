// IRIS-Face · P18 17차(2026-12-27)
// watch.mjs — 「지켜보기」: 할 일 목록(3) · 지금 하는 일(9) · 멈춤과 헛돌기(10) · 부탁마다 쓴 양(20).
//   재료는 모두 대화 기록(transcript.mjs)이다. AI 를 끄거나 멈추는 일은 여기서 저절로 하지 않는다 — 알리기만 하고 사용자가 고른다.
import fs from 'node:fs';
import path from 'node:path';
import '../app/plain.js';
const { step, doing, failed, error, cut } = globalThis.Plain;

// ---------- 3. 할 일 목록 ----------
const ST = (s) => (/^(completed|done)$/i.test(s) ? 'done' : /^(in_progress|doing|active)$/i.test(s) ? 'doing' : 'todo');
const row = (id, text, s) => ({ id: String(id), text: cut(text, 160), s: ST(s) });
/** 할 일을 적는 도구 하나를 목록에 반영 → 바뀐 목록 또는 null(할 일 도구가 아님) */
export class Todos {
  constructor() { this.list = []; this.wait = new Map(); this.n = 0; }
  call(name, input, id) {
    if (name === 'TodoWrite' && Array.isArray(input?.todos)) return this.#all(input.todos.map((x, i) => row(i + 1, x.content, x.status)));
    if (name === 'TaskCreate' && input?.subject) { this.wait.set(id, input.subject); return null; }
    if (name === 'TaskUpdate' && input?.taskId != null) { const k = String(input.taskId), x = this.list.find((y) => y.id === k); if (!x) return null; if (input.status === 'deleted') return this.#all(this.list.filter((y) => y !== x)); return this.#all(this.list.map((y) => (y === x ? row(k, input.subject || y.text, input.status || y.s) : y))); }
    if (name === 'update_plan' && Array.isArray(input?.plan)) return this.#all(input.plan.map((x, i) => row(i + 1, x.step, x.status)));
    if (name === 'exec') { // Codex 는 코드 속에서 update_plan 을 부른다 — 글로만 읽는다(실행하지 않음)
      const s = typeof input === 'string' ? input : String(input?.raw || input?.code || input?.input || ''); if (!/update_plan\s*\(/.test(s)) return null; const Q = '("(?:[^"\\\\]|\\\\.)*"|\'(?:[^\'\\\\]|\\\\.)*\'|`(?:[^`\\\\]|\\\\.)*`)', K = (k) => `["']?${k}["']?\\s*:\\s*`, un = (q) => q.slice(1, -1).replace(/\\(.)/g, '$1'), out = [];
      for (const m of s.slice(s.search(/update_plan\s*\(/)).matchAll(new RegExp(`${K('step')}${Q}\\s*,\\s*${K('status')}${Q}|${K('status')}${Q}\\s*,\\s*${K('step')}${Q}`, 'g'))) out.push(row(out.length + 1, un(m[1] || m[4]), un(m[2] || m[3]))); return out.length ? this.#all(out) : null;
    }
    return null;
  }
  /** TaskCreate 의 번호는 결과 글에서 온다 */
  result(id, text) { const subject = this.wait.get(id); if (subject == null) return null; this.wait.delete(id); const m = /Task #(\S+?) created/.exec(text); return m ? this.#all([...this.list.filter((x) => x.id !== m[1]), row(m[1], subject, 'pending')]) : null; }
  /** 새 부탁: 다 끝난 목록은 치운다 */
  ask() { if (this.list.length && this.list.every((x) => x.s === 'done')) this.#all([]); }
  #all(l) { this.list = l.slice(0, 100); this.n++; return this.list; }
}

// ---------- 20. 부탁마다 쓴 양 ----------
/** 부탁(사용자 글)마다 걸린 시간·쓴 토큰(다시 읽은 것은 뺌, usage.mjs 와 같은 셈)·Codex 는 한도 %까지 */
export class Asks {
  constructor() { this.list = []; this.seen = new Map(); this.last = 0; this.quota = null; }
  add(t, text) { const at = Date.parse(t || '') || Date.now(); this.list.push({ at, text: cut(text, 90), ms: 0, tok: 0, tools: 0 }); if (this.list.length > 400) this.list.shift(); this.seen.clear(); this.last = at; }
  /** gap = 이 앞은 쉬던 시간(저절로 다시 연 차례) */
  touch(t, gap = false) { const x = this.list.at(-1), at = Date.parse(t || ''); if (!x || !at) return; if (!gap && at > this.last) x.ms += at - this.last; if (at > this.last) this.last = at; }
  tool() { const x = this.list.at(-1); if (x) x.tools++; }
  /** 같은 답이 여러 줄로 적히므로 번호마다 마지막 값만 */
  use(id, n) { const x = this.list.at(-1); if (!x || !(n > 0)) return; const old = this.seen.get(id) || 0; if (n > old) { x.tok += n - old; this.seen.set(id, n); } }
  codex(r) { const p = r?.primary; if (typeof p?.used_percent !== 'number') return; const q = { used: p.used_percent, reset: p.resets_at, min: p.window_minutes }, o = this.quota, x = this.list.at(-1); if (x && o && o.reset === q.reset && q.used > o.used) { x.pct = (x.pct || 0) + (q.used - o.used); x.win = q.min <= 360 ? 'h5' : 'week'; } this.quota = q; }
}

// ---------- 10. 멈춤과 헛돌기 ----------
const SAME = 4, QUIET = 10 * 60000;
const sig = (it) => `${it.name}|${String(it.detail || '').replace(/\s+/g, ' ').trim().slice(0, 200)}`, same = (t) => String(t || '').replace(/\d+/g, '#').replace(/\s+/g, ' ').trim().slice(0, 160);
/** 이번 부탁 안에서 같은 명령이나 같은 오류가 연달아 실패했나 → { n, what } | null. 하나라도 되면 처음부터 다시 센다 */
export function looping(items) {
  let last = items.length - 1; while (last >= 0 && !['user', 'interrupt', 'notice'].includes(items[last].kind)) last--; const by = new Map(), queue = []; let run = [];
  for (const it of items.slice(last + 1)) {
    if (it.kind === 'tool') { if (it.tid) by.set(it.tid, it); else queue.push(it); continue; } if (it.kind !== 'tool_result') continue;
    const c = it.tid ? by.get(it.tid) : queue.shift(); if (!c) continue; if (!failed(it)) { if (!run.length || step(c).kind !== 'read') run = []; continue; } // 사이에 읽어 보는 것은 나아간 것이 아니다
    run.push({ c, s: sig(c), e: same(it.text) });
  }
  const z = run.at(-1); if (!z) return null; const n = run.filter((x) => x.s === z.s).length, m = run.filter((x) => x.e === z.e && z.e).length, k = Math.max(n, m); return k >= SAME ? { n: k, cmd: n >= m, what: what(z.c), why: error(z.e)?.t || '' } : null;
}
const what = (it) => (it.desc ? cut(it.desc, 60) : step(it).text.replace(/(?:을|를)? ?[가-힣]*(?:었|았|했|렸|쳤|썼|췄|겼|왔|봤|폈|졌)어요$/, '').trim() || it.name);
/** 화면(터미널) 끝에 「다시 해 보는 중」이 있나 */
export const RETRY_RE = /(?:Retrying in|Reconnecting|attempt) ?[^\n]{0,60}?(\d+)\s*\/\s*(\d+)/i;

export class Watch {
  /** tail(id) = 기록 · news(id) = 보조·배경 일이 움직인 흔적 글 · screen(id) = 터미널 끝 줄 · limits() = Claude 계정 사용률(대시보드 있는 PC 만) */
  constructor({ file, sm, tail, news = () => '', screen = () => '', limits = async () => null, changed = () => {}, cfg = () => ({}), log = () => {}, now = () => Date.now() }) { Object.assign(this, { file, sm, tail, news, screen, limits, changed, cfg, log, now }); this.st = new Map(); this.pct = {}; try { this.pct = JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch {} }
  start() { this.timer = setInterval(() => { try { this.tick(); } catch (e) { this.log(`watch: ${e.message}`); } }, 2000); this.timer.unref?.(); }
  tick() {
    const now = this.now(); let ch = false; for (const id of [...this.st.keys()]) if (!this.sm.get(id)) this.st.delete(id);
    for (const r of this.sm.list()) {
      const x = this.st.get(r.id) || {}, tl = this.tail(r.id), busy = r.status === 'busy' && this.sm.live.has(r.id); if (!busy) { if (x.busy) { this.#spend(r, x, true); ch ||= !!(x.stall || x.retry); this.st.set(r.id, { off: x.off }); } continue; }
      if (!x.busy) { x.busy = now; x.news = now; x.off = 0; this.st.set(r.id, x); this.#spend(r, x, false); }
      const mark = `${tl?.seq || 0}|${this.news(r.id)}`; if (mark !== x.mark) { x.mark = mark; x.news = now; x.wait = 0; if (x.stall?.kind === 'quiet') { x.stall = null; ch = true; } }
      const m = r.agent === 'local' ? null : RETRY_RE.exec(this.screen(r.id)), re = m ? `${m[1]}/${m[2]}` : null; if ((x.retry || null) !== re) { x.retry = re; ch = true; }
      if (this.cfg().stallTell === false || r.agent === 'local') { if (x.stall) { x.stall = null; ch = true; } continue; }
      const seq = tl?.seq || 0; if (seq !== x.seq) { x.seq = seq; const l = tl ? looping(tl.items) : null, k = l ? `${l.what}|${l.n}` : ''; if (l && l.n >= (x.next || SAME)) { if (x.stall?.k !== k) { x.stall = { kind: 'loop', k, ...l, at: x.stall?.at || now }; ch = true; } } else if (!l && (x.stall?.kind === 'loop' || x.next)) { ch ||= !!x.stall; x.stall = null; x.next = 0; } }
      if (!x.stall && now - x.news >= QUIET * (1 + (x.wait || 0))) { const c = tl ? [...tl.items].reverse().find((i) => i.kind !== 'tool_result' && i.kind !== 'thinking') : null; x.stall = { kind: 'quiet', k: `q${x.wait || 0}|${x.news}`, since: x.news, at: now, what: c?.kind === 'tool' ? what(c) : '' }; ch = true; }
    }
    if (ch) this.changed();
  }
  /** 「더 기다리기」: 헛돌기는 네 번 더, 조용함은 10분 더 */
  wait(id) { const x = this.st.get(id); if (!x?.stall) return false; if (x.stall.kind === 'loop') x.next = x.stall.n + SAME; else x.wait = Math.floor((this.now() - x.news) / QUIET); x.stall = null; this.changed(); return true; }
  info(id) { const x = this.st.get(id), n = this.tail(id)?.todos?.n; return { ...(x?.stall ? { stall: x.stall } : {}), ...(x?.retry ? { retry: x.retry } : {}), ...(x?.busy ? { busyAt: x.busy } : {}), ...(n ? { todoN: n } : {}) }; }
  /** Claude 는 기록에 %가 없다 → 부탁 앞뒤의 계정 사용률 차이. 함께 쓴 대화가 있으면 토큰 비율로 나눈다(어림값) */
  #spend(r, x, end) {
    if (r.agent !== 'claude') return; const a = this.tail(r.id)?.asks?.list.at(-1), all = () => this.sm.list().filter((y) => y.agent === 'claude').reduce((s, y) => s + (this.tail(y.id)?.asks?.list || []).reduce((q, z) => q + z.tok, 0), 0);
    if (!end) { x.t0 = all(); x.q0 = this.limits().then((q) => q?.anthropic?.h5 ?? null, () => null); return; }
    if (!a || !x.q0) return; const tok = a.tok, t0 = x.t0; setTimeout(async () => { try { const p = await x.q0, q = (await this.limits())?.anthropic?.h5, d = all() - t0; if (p == null || q == null || !(q > p) || !(tok > 0)) return; const v = (q - p) * 100 * Math.min(1, d > 0 ? tok / d : 1); const s = (this.pct[r.sessionId || r.id] ||= {}); s[a.at] = Math.round(((s[a.at] || 0) + v) * 10) / 10; const keys = Object.keys(this.pct); while (keys.length > 200) delete this.pct[keys.shift()]; fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(this.file, JSON.stringify(this.pct)); this.changed(); } catch (e) { this.log(`watch spend: ${e.message}`); } }, 35000).unref?.();
  }
  /** 화면에 주는 것: 할 일 · 부탁마다 쓴 양 */
  detail(id) {
    const tl = this.tail(id), r = this.sm.get(id); if (!tl) return { todos: [], asks: [] }; const p = this.pct[r?.sessionId || id] || {}, sum = tl.asks.list.reduce((s, a) => s + a.tok, 0);
    return { todos: tl.todos.list, asks: tl.asks.list.map((a) => ({ at: a.at, text: a.text, ms: a.ms, tok: a.tok, tools: a.tools, share: sum ? a.tok / sum : 0, ...(a.pct ? { pct: a.pct, win: a.win } : p[a.at] ? { pct: p[a.at], win: 'h5' } : {}) })) };
  }
  /** 상황판 한 칸: 지금 하는 일 또는 마지막 답 한 줄 */
  card(r) {
    const tl = this.tail(r.id), l = tl?.items || [], x = this.st.get(r.id), busy = r.status === 'busy' || r.status === 'attention', t = tl?.todos.list || []; let now = '', ask = '';
    for (let i = l.length - 1, n = 0; i >= 0 && n < 60; i--, n++) { const it = l[i]; if (it.kind === 'tool' || it.kind === 'subagent') { if (busy) { now = doing(step(it).text); break; } } else if (it.kind === 'assistant') { const s = String(it.text).replace(/```[\s\S]*?```/g, ' ').replace(/[#*`>|]/g, '').trim(), ls = s.split('\n').map((y) => y.trim()).filter(Boolean); if (it.err) now = error(s)?.t || '오류가 났어요.'; else { now = cut(busy ? ls.at(-1) : ls[0], 90); if (!busy && /[?？]$/.test(ls.at(-1) || '')) ask = cut(ls.at(-1), 140); } break; } else if (it.kind === 'user') { now = busy ? '부탁을 읽고 있어요' : cut(it.text, 90); break; } }
    return { id: r.id, since: x?.busy || null, now, ask, ...(t.length ? { done: t.filter((y) => y.s === 'done').length, all: t.length } : {}) };
  }
}
