// IRIS-Face · P18 15차(2026-12-27)
// safety.mjs — 「안심하고 맡기기」를 데몬에 잇는 곳: 되돌리기(turns) · 묻기(guard) · 연습 폴더(practice) · 계획 먼저.
//   차례의 시작 = 글을 보내기 직전(sent) 또는 저절로 일을 시작한 때(busy). 끝 = 쉬는 중이고 보조·배경 작업도 없는 채 조용할 때.
import fs from 'node:fs';
import path from 'node:path';
import { setClaudeSettings } from './agents.mjs';
import { Turns } from './turns.mjs';
import { Guard } from './guard.mjs';
import { Practice, practiceNote } from './practice.mjs';
import { lockOf } from './locks.mjs';

/** 계획만 세우는 동안의 권한(두 AI 견주기와 같은 값) */
const PLAN = { permission: 'plan', approval: 'never', sandbox: 'read-only', mode: 'plan' };
export const PLAN_NOTE = '[계획 먼저] 지금은 계획만 세워 주세요. 파일을 만들거나 고치지 말고, 프로그램을 실행하지 마세요. 필요한 파일은 읽어도 돼요. ExitPlanMode 도구와 계획 파일은 쓰지 말고, 답변 글에 바로 적어 주세요. 할 일을 순서대로 "1. ", "2. " 번호 목록으로 적되, 한 단계는 한 줄로 쉽게 쓰고 하위 목록은 넣지 마세요. [계획 안내 끝]';
const QUIET_MS = 2000;
const low = (p) => path.resolve(p).toLowerCase(), near = (a, b) => { const x = low(a) + path.sep, y = low(b) + path.sep; return x.startsWith(y) || y.startsWith(x); };

export class Safety {
  /** alive(id) = 보조·배경 작업이 남았나 · changed(id) = 차례가 생기거나 바뀜 · list() = 목록 다시 보내기 · trashIds() = 지운 대화의 연습 번호 */
  constructor({ stateDir, port, sm, settings, alive = () => false, changed = () => {}, list = () => {}, log = () => {}, trashed = () => [], clash = () => {} }) {
    this.cfg = () => settings.get() || {}; this.lockSaid = new Map(); this.lockFree = new Map(); Object.assign(this, { sm, alive, changed, list, clash, log, trashed, dir: path.join(stateDir, 'practice') }); const cfg = () => settings.get() || {};
    this.turns = new Turns({ dir: path.join(stateDir, 'turns'), log, enabled: () => cfg().turnsOn !== false, skip: [stateDir], locked: (id, f) => !!lockOf(f, this.locks(id)) });
    this.practice = new Practice({ dir: this.dir, turns: this.turns, log });
    this.guard = new Guard({ stateDir, port, log, cfg, onChange: list, onEdit: (id, f) => { this.#both(id, f); return this.turns.touch(id, f); }, locks: (id) => this.locks(id), onLock: (id, p) => { this.lockSaid.set(id, p); list(); }, session: (h) => this.#who(h) });
    setClaudeSettings((fast) => this.guard.settingsFile(fast));
    this.now = new Map(); // 대화 → { cwd, shared, quietAt }
    this.timer = setInterval(() => this.#tick(), 700); this.timer.unref?.();
  }
  #who(h) {
    const l = this.sm.list().filter((r) => r.agent === 'claude' && this.sm.live.has(r.id)), a = l.find((r) => r.sessionId && r.sessionId === h.session_id); if (a) return a;
    const c = l.filter((r) => h.cwd && low(r.cwd) === low(h.cwd) && r.status === 'busy'); return c.length === 1 ? c[0] : null; // 시작 직후 번호가 바뀐 대화
  }
  async #open(id, cwd, text) {
    const x = { cwd, shared: false, quietAt: 0, at: Date.now() }; for (const [k, y] of this.now) if (k !== id && near(y.cwd, cwd)) x.shared = y.shared = true; // 같은 폴더에서 둘이 일하면 누가 바꿨는지 가를 수 없다
    this.lockSaid.delete(id); const f = this.lockFree.get(id); if (f) f.used = true;
    this.now.set(id, x); return this.turns.begin(id, cwd, text);
  }
  /** 두 AI 가 같은 파일을 고침(16차 31번) — 도구로 고친 것만 안다(Claude) */
  #both(id, f) { const x = this.now.get(id); if (!x) return; const k = low(f); (x.edits ||= new Set()).add(k); for (const [o, y] of this.now) if (o !== id && y.edits?.has(k) && !(x.said ||= new Set()).has(k)) { x.said.add(k); (y.said ||= new Set()).add(k); this.clash({ id, other: o, file: path.basename(f) }); } }
  /** 그 폴더에서 지금 일하는 다른 대화. 계획만 세우는 대화는 파일을 고치지 않으므로 뺀다 */
  overlap(cwd, id = null) { const l = []; if (cwd) for (const [k, x] of this.now) { const r = this.sm.get(k); if (k === id || !r || r.plan || r.agent === 'local' || !near(x.cwd, cwd)) continue; l.push({ id: k, at: x.at, agent: r.agent, title: r.title || '', cwd: x.cwd, owner: r.owner || null }); } return l; }
  /** 잠근 것(이번만 푼 것은 빼고) */
  locks(id) { const l = Array.isArray(this.cfg().locks) ? this.cfg().locks : [], f = this.lockFree.get(id)?.paths; return f ? l.filter((x) => !f.has(x)) : l; }
  freeLock(id) { const p = this.lockSaid.get(id); if (!p) return false; const f = this.lockFree.get(id) || { paths: new Set() }; f.paths.add(p); f.used = this.now.has(id); this.lockFree.set(id, f); this.lockSaid.delete(id); this.list(); return true; }
  /** 훅이 없는 AI(Codex·Gemini)에게는 잠근 것을 글로 알린다 — 목록이 바뀌었을 때만 */
  lockNote(agent, cwd, told) { const l = this.locks().filter((x) => near(x, cwd)), key = l.join('|'); return agent === 'claude' || agent === 'local' || key === (told || '') ? { key: told || '', note: '' } : { key, note: l.length ? `[잠근 파일] 사용자가 고치거나 지우지 못하게 잠가 둔 것: ${l.join(', ')}. 읽는 것은 된다. 꼭 바꿔야 하면 하지 말고 사용자에게 먼저 말한다. [잠근 파일 끝]\n\n` : '[잠근 파일] 전에 알린 잠금은 모두 풀렸다. [잠근 파일 끝]\n\n' }; }
  withLocks(id, text) { const r = this.sm.get(id); if (!r) return text; const n = this.lockNote(r.agent, r.cwd, r.lockTold); if (n.note) { r.lockTold = n.key; this.sm.save(); } return n.note + text; }
  async #close(id) { const x = this.now.get(id); if (!x) return; this.now.delete(id); try { const t = await this.turns.end(id, { shared: x.shared }); if (t) this.changed(id); } catch (e) { this.log(`safety end ${id}: ${e.message}`); } finally { if (this.lockFree.get(id)?.used && !this.now.has(id)) this.lockFree.delete(id); } }
  /** 보내기 직전(기다린다 — 길어도 4초) */
  async sent(id, text) { const r = this.sm.get(id); if (!r || r.agent === 'local') return; if (this.now.has(id)) { if (r.status === 'busy' || r.status === 'attention') return; await this.#close(id); } await this.#open(id, r.cwd, text); }
  /** 새 대화: 번호가 아직 없어 임시 이름으로 찍고 옮긴다 */
  async fresh(cwd, text, make) {
    const k = `new${Date.now()}${Math.random().toString(36).slice(2, 6)}`; if (fs.existsSync(cwd)) await this.#open(k, cwd, text);
    try { const rec = make(); const x = this.now.get(k); this.now.delete(k); if (rec.agent === 'local' || !x) this.turns.forget(k); else { this.turns.rename(k, rec.id); this.now.set(rec.id, x); } return rec; }
    catch (e) { this.now.delete(k); this.turns.forget(k); throw e; }
  }
  /** 알림·터미널 입력으로 저절로 다시 일하기 시작 */
  status(id, st) { const r = this.sm.get(id); if (st === 'busy' && r && r.agent !== 'local' && !this.now.has(id) && this.sm.live.get(id)?.worked) this.#open(id, r.cwd, '이어서 한 일').catch(() => {}); if (['exited', 'dead'].includes(st)) this.guard.drop(id); }
  #tick() {
    const t = Date.now(); for (const [id, x] of this.now) {
      const r = this.sm.get(id); if (!r) { if (!id.startsWith('new')) this.now.delete(id); continue; }
      const st = this.sm.live.get(id), off = !st, rest = off || (r.status === 'idle' && (st.worked || !st.pendingPrompt) && !this.alive(id)); if (!rest) { x.quietAt = 0; continue; }
      x.quietAt ||= t; if (t - x.quietAt >= QUIET_MS) this.#close(id);
    }
  }
  /** 화면 목록에 싣는 것 */
  info(id) { const l = this.lockSaid.get(id); return { asks: this.guard.list(id), ...(l ? { lock: path.basename(l) } : {}) }; }

  /** 새 대화의 권한·폴더·첫 글을 고친다 → { body, plan, practice } */
  async prepare(b) {
    const x = { ...b }; let plan = null, practice = null; delete x.plan; delete x.practice;
    if (b.agent === 'local') return { body: x, plan, practice };
    let text = String(b.prompt || '');
    if (b.practice) { const m = await this.practice.make(b.cwd); practice = { key: m.key, from: m.from, left: m.left }; x.cwd = m.path; text = `${practiceNote(m.from, b.agent === 'claude' ? '' : m.guide)}\n\n${text}`; }
    if (b.plan) { plan = { restore: this.#perm(b) }; Object.assign(x, PLAN); text = `${PLAN_NOTE}\n\n${text}`; }
    const n = this.lockNote(b.agent, x.cwd, ''); x.prompt = n.note + text; return { body: x, plan, practice, lockTold: n.key };
  }
  #perm(r) { return { permission: r.permission || '', approval: r.approval || '', sandbox: r.sandbox || '', mode: r.mode || '' }; }
  /** 있는 대화에 보내기: 계획을 시작·끝내느라 권한이 바뀌면 다시 열며 보낸다 → true = 여기서 보냄 */
  sendPlan(id, text, plan) {
    const r = this.sm.get(id); if (r.agent === 'local') return false; const open = this.sm.live.has(id);
    if (plan && r.plan && open) { this.sm.send(id, `${PLAN_NOTE}\n\n${text}`); return true; }
    if (!plan && !r.plan) return false;
    if (r.status === 'busy' && open) throw new Error('지금 답하는 중이에요. 끝난 뒤에 다시 보내 주세요.');
    const was = r.plan; if (plan) { const restore = was?.restore || this.#perm(r); this.sm.switchTo(id, { ...PLAN, prompt: `${PLAN_NOTE}\n\n${text}` }); r.plan = { restore }; }
    else { this.sm.switchTo(id, { ...was.restore, prompt: text }); r.plan = null; }
    this.sm.save(); return true;
  }
  /** 사용자가 되돌린 것을 다음 글과 함께 AI 에게 알린다 — 모르면 고친 것이 그대로 있다고 여기고 이어서 일한다. 되돌렸다 다시 적용하면 알릴 것이 없다 */
  #told(id, names, back) { const r = this.sm.get(id); if (!r || r.agent === 'local' || !names.length) return; const u = { ...(r.undone || {}) }; for (const n of names) { if (n in u && u[n] !== back) delete u[n]; else u[n] = back; } r.undone = Object.keys(u).length ? u : null; this.sm.save(); }
  withUndone(id, text) {
    const u = Object.entries(this.sm.get(id)?.undone || {}), say = (b) => { const l = u.filter((x) => x[1] === b).map((x) => x[0]); return l.length ? `${l.slice(0, 20).join(', ')}${l.length > 20 ? ` 밖에 ${l.length - 20}개` : ''}` : ''; }, a = say(true), c = say(false);
    return u.length ? `[되돌림 알림]${a ? ` 사용자가 이 파일들을 네가 고치기 전으로 되돌렸다: ${a}.` : ''}${c ? ` 사용자가 되돌렸던 이 파일들을 다시 네가 고친 모습으로 놓았다: ${c}.` : ''} 시키지 않으면 다시 고치지 말고, 이 파일을 다룰 때는 지금 내용을 새로 읽는다. [되돌림 알림 끝]\n\n${text}` : text;
  }
  told(id) { const r = this.sm.get(id); if (r?.undone) { r.undone = null; this.sm.save(); } }
  forget(id) { this.now.delete(id); this.lockSaid.delete(id); this.lockFree.delete(id); this.guard.forget(id); this.turns.forget(id); }
  /** 목록에도 휴지통에도 없는 대화의 연습 폴더 치우기(하루 한 번) */
  sweep() {
    this.turns.sweep(); const keep = new Set([...this.sm.list(), ...this.trashed()].map((r) => r?.practice?.key).filter(Boolean)); let l = []; try { l = fs.readdirSync(this.dir); } catch {}
    for (const k of l) { if (keep.has(k)) continue; try { if (Date.now() - fs.statSync(path.join(this.dir, k)).mtimeMs > 86400000) this.practice.drop(k).catch(() => {}); } catch {} }
  }

  /** 대화마다의 길: /api/sessions/:id/(turns|guard|practice) → 답할 것 또는 null */
  async route(id, what, method, b, q) {
    if (what === 'guard' && method === 'POST') return { ok: this.guard.answer(id, String(b.k), String(b.how)) };
    if (what === 'lock' && method === 'POST') { if (b.act === 'free') return { ok: this.freeLock(id) }; this.lockSaid.delete(id); this.list(); return { ok: true }; }
    if (what === 'turns') {
      if (method === 'GET') return q.get('turn') ? this.turns.texts(id, q.get('turn'), q.get('name')) : { list: this.turns.list(id), working: this.now.has(id) };
      if (this.now.has(id)) throw new Error('AI가 아직 일하는 중이에요. 끝난 뒤에 해 주세요.');
      if (b.from) { const r = await this.turns.rewind(id, String(b.from), b.back !== false); this.#told(id, r.done, b.back !== false); this.changed(id); return r; }
      const r = await this.turns.move(id, String(b.turn), Array.isArray(b.names) ? b.names.map(String) : null, b.back !== false); this.#told(id, r.done, b.back !== false); this.changed(id); return r;
    }
    if (what === 'practice') {
      const p = this.sm.get(id)?.practice; if (!p) throw new Error('연습 폴더 대화가 아니에요.'); if (method === 'GET') return { list: (await this.practice.changes(p.key)).map(({ a, b: _, ...x }) => x), from: p.from };
      if (this.now.has(id)) throw new Error('AI가 아직 일하는 중이에요. 끝난 뒤에 해 주세요.');
      if (b.act === 'apply') { const r = await this.practice.apply(p.key, id, Array.isArray(b.names) ? b.names.map(String) : null); this.changed(id); return r; }
    }
    return null;
  }
}
