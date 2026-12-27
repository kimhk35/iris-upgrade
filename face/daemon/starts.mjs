// IRIS-Face · P18 16차 31번(2026-12-27)
// starts.mjs — 같은 폴더의 다른 AI 가 끝나면 시작할 부탁. 새 대화(new)와 있는 대화에 보내기(send) 둘 다.
//   IRIS 를 껐다 켜면 저절로 시작하지 않고 묻는다(그사이 사정이 달라졌을 수 있다).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const MAX = 20;
export class Starts {
  /** free(item) = 이제 시작해도 되나 · run(item) → 대화 번호 */
  constructor({ file, free, run, changed = () => {}, log = () => {} }) {
    Object.assign(this, { file, free, run, changed, log }); this.list = []; this.on = false;
    try { this.list = (JSON.parse(fs.readFileSync(file, 'utf8')).list || []).map((x) => ({ ...x, hold: 'again' })); } catch {}
  }
  start(ms = 1000) { this.timer = setInterval(() => this.tick(), ms); this.timer.unref?.(); }
  #save() { fs.mkdirSync(path.dirname(this.file), { recursive: true }); const t = `${this.file}.tmp`; fs.writeFileSync(t, JSON.stringify({ list: this.list }, null, 2)); fs.renameSync(t, this.file); this.changed(); }
  #mine(owner) { return this.list.filter((x) => (x.owner || null) === (owner || null)); }
  info(owner = null) { return this.#mine(owner).map((x) => ({ k: x.k, kind: x.kind, id: x.id || null, cwd: x.cwd, agent: x.agent, text: String(x.body.prompt || x.body.text || '').slice(0, 200), hold: x.hold || null, err: x.err || null })); }
  add({ kind, id = null, cwd, agent, body }, owner = null) {
    if (this.list.length >= MAX) throw new Error(`기다리는 부탁은 ${MAX}개까지예요.`); const x = { k: crypto.randomUUID(), kind, id, cwd, agent, body, owner, at: Date.now() }; this.list.push(x); this.#save(); return x.k;
  }
  async #go(x) { this.list = this.list.filter((y) => y !== x); this.#save(); try { const id = await this.run(x); this.log(`start ${x.kind} → ${id}`); return id; } catch (e) { x.hold = 'err'; x.err = e.message; this.list.push(x); this.#save(); this.log(`start failed: ${e.message}`); return null; } }
  /** 한 번에 하나씩 — 시작한 것이 폴더를 쓰는 중으로 잡힌 뒤에 다음 것을 본다 */
  async tick() { if (this.on) return; this.on = true; try { const x = this.list.find((y) => !y.hold && this.free(y)); if (x) await this.#go(x); } finally { this.on = false; } }
  /** act: now | drop */
  async act(k, act, owner = null) { const x = this.#mine(owner).find((y) => y.k === k); if (!x) return null; if (act === 'drop') { this.list = this.list.filter((y) => y !== x); this.#save(); return { ok: true }; } const id = await this.#go(x); if (!id) throw new Error(x.err || '시작하지 못했어요.'); return { ok: true, id }; }
  forget(id) { const n = this.list.length; this.list = this.list.filter((x) => x.id !== id); if (this.list.length !== n) this.#save(); }
}
