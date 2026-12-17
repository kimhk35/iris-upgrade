// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
/* 최근 지운 대화(P18 2026-12-17 10차 4번): 목록에서 지운 카드만 30일 보관한다(state\trash.json). 대화 글은 담지 않는다 — 글은 각 AI 의 원래 기록에 있고 IRIS 는 그것을 지우지 않는다.
   되살릴 대화가 없는 카드(첫 메시지 전 = sessionId 없음)는 담지 않는다. 개인 공간마다 따로 보인다. */
import fs from 'node:fs';
import crypto from 'node:crypto';

export const KEEP_DAYS = 30; const DAY = 86400000, MAX = 300;
export class Trash {
  constructor({ file, now = Date.now, log = () => {} }) { Object.assign(this, { file, now, log }); this.items = []; this.load(); }
  load() { try { const j = JSON.parse(fs.readFileSync(this.file, 'utf8')); this.items = (Array.isArray(j?.items) ? j.items : []).filter((x) => x?.id && x.rec?.sessionId); } catch { this.items = []; } } // 카드뿐이라 깨졌으면 비운 채 시작해도 잃는 글은 없다
  save() { const t = this.file + '.tmp'; fs.writeFileSync(t, JSON.stringify({ items: this.items }, null, 1), 'utf8'); fs.renameSync(t, this.file); }
  prune() { const n = this.items.length; this.items = this.items.filter((x) => this.now() - x.at < KEEP_DAYS * DAY).slice(0, MAX); return n !== this.items.length; }
  /** 지운 카드 담기 → 되돌릴 때 쓸 id(담지 않았으면 null). 실패해도 지우기는 막지 않는다. */
  add(rec) {
    if (!rec?.sessionId) return null;
    try { const { prompt, pid, ...card } = rec; const x = { id: crypto.randomUUID(), at: this.now(), rec: card }; this.items = [x, ...this.items.filter((y) => !(y.rec.agent === rec.agent && y.rec.sessionId === rec.sessionId))]; this.prune(); this.save(); return x.id; }
    catch (e) { this.log(`trash add failed: ${e.message}`); return null; }
  }
  mine(owner) { return this.items.filter((x) => (x.rec.owner || null) === (owner || null)); }
  list(owner) { if (this.prune()) this.save(); return this.mine(owner).map((x) => ({ id: x.id, title: x.rec.title || '', agent: x.rec.agent, cwd: x.rec.cwd, at: x.at, left: Math.max(1, Math.ceil((x.at + KEEP_DAYS * DAY - this.now()) / DAY)) })); }
  /** adopt(card) = 목록에 넣고 새 id(이미 있으면 그 id) */
  restore(id, owner, adopt) {
    const x = this.mine(owner).find((y) => y.id === id); if (!x) throw new Error('되살릴 대화를 찾지 못했어요. 30일이 지났을 수 있어요.');
    if (x.rec.recordPath && !fs.existsSync(x.rec.recordPath)) throw new Error('이 대화의 원래 기록 파일이 없어 되살릴 수 없어요.');
    const sid = adopt(x.rec); this.items = this.items.filter((y) => y !== x); this.save(); return sid;
  }
  empty(owner) { const m = new Set(this.mine(owner)); this.items = this.items.filter((x) => !m.has(x)); this.save(); }
}
