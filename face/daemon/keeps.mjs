// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
// keeps.mjs — 모아 둔 답(P18 2026-12-16 7차 1번, 사용자 승인 = 글 전체를 따로 저장). 대화를 지워도 남고, 개인 공간마다 따로 본다.
//   글은 AI 가 쓴 그대로(학생 이름표 [학생1001] 도 그대로) 두고, 원래 이름은 화면에서만 되돌린다.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const MAX = 1000;
const str = (v, n) => String(v ?? '').slice(0, n);
const same = (a, b) => a.ref === b.ref && a.i === b.i && a.text === b.text;
export class Keeps {
  constructor({ file, now = () => Date.now() }) { this.file = file; this.now = now; }
  #read() {
    if (!fs.existsSync(this.file)) return [];
    try { const l = JSON.parse(fs.readFileSync(this.file, 'utf8')).list; if (Array.isArray(l)) return l; } catch {}
    throw new Error('모아 둔 답을 읽지 못했어요.'); // 깨진 파일을 빈 목록으로 덮어쓰지 않는다
  }
  #write(list) { fs.mkdirSync(path.dirname(this.file), { recursive: true }); const t = `${this.file}.tmp`; fs.writeFileSync(t, JSON.stringify({ list }), 'utf8'); fs.renameSync(t, this.file); }
  /** 그 공간의 것만, 새로 모은 것부터 */
  list(owner = null) { return this.#read().filter((x) => (x.owner || null) === (owner || null)).map(({ owner: _, ...x }) => x); }
  /** ref = CLI 세션 번호(새 PC 로 옮겨도 같은 대화를 찾는 열쇠), i = 기록 속 자리 */
  add(x, owner = null) {
    const item = this.#item(x, owner); if (!item.text.trim()) throw new Error('비어 있는 답은 모을 수 없어요.');
    const all = this.#read(), mine = all.filter((k) => (k.owner || null) === item.owner); const had = mine.find((k) => same(k, item)); if (had) return had.id;
    if (mine.length >= MAX) throw new Error(`모아 둔 답은 ${MAX}개까지예요. 필요 없는 답을 빼 주세요.`);
    this.#write([item, ...all]); return item.id;
  }
  #item(x, owner) { return { id: randomUUID(), ref: str(x.ref, 80), i: Number(x.i) || 0, t: str(x.t, 40), text: str(x.text, 400_000), title: str(x.title, 80), agent: str(x.agent, 12), at: Number(x.at) || this.now(), owner: owner || null }; }
  remove(id, owner = null) { const all = this.#read(), next = all.filter((x) => !(x.id === id && (x.owner || null) === (owner || null))); if (next.length !== all.length) this.#write(next); }
  /** 옮기기·되살리기: 없는 것만 더한다 → 더한 수 */
  merge(list, owner = null) {
    const all = this.#read(), mine = all.filter((x) => (x.owner || null) === (owner || null)), add = [];
    for (const x of list) { const item = this.#item(x, owner); if (item.text.trim() && mine.length + add.length < MAX && ![...mine, ...add].some((k) => same(k, item))) add.push(item); }
    if (add.length) this.#write([...all, ...add].sort((a, b) => b.at - a.at)); return add.length;
  }
}
