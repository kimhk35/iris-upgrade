// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
// schedruns.mjs — 예약이 한 일(P18 2026-12-17 8차 1번) + 새 파일 예약의 이름 가리기(2번).
//   · 예약이 돌 때마다 한 줄: 하는 중(run) · 허락을 기다림(ask) · 끝남(done) · 쉼(rest) · 못 함(fail). 공간마다 최근 100개.
//   · 끝난 것을 읽으면 그 대화는 작업목록에서 빼 둔다(putAway — 카드와 기록은 남아 「이어서 묻기」로 돌아온다). 고정했거나 이어서 묻는 대화는 빼지 않는다.
//   · 이름 가리기 = 따로 만든 폴더(work)에 가린 글만 두고 거기서 대화를 연다. AI 에게 원본 자리를 알려 주지 않고, 만든 파일만 지켜보는 폴더의 「IRIS 결과」로 옮긴다.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const MAX = 100, OUT = 'IRIS 결과', SRC = /^자료 \d+\.txt$/;
const OPEN = new Set(['run', 'ask']);
function free(f) { const e = path.extname(f), s = f.slice(0, f.length - e.length); let o = f; for (let n = 2; fs.existsSync(o); n++) o = `${s} (${n})${e}`; return o; }
/** 폴더 속 파일(깊이 3, 200개까지) → [{ rel, mtime }] */
function walk(dir, depth = 3) {
  const out = []; const go = (d, rel, k) => { let es; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; } for (const e of es) { if (out.length >= 200 || /^[.~]/.test(e.name)) continue; const r = rel ? path.join(rel, e.name) : e.name; if (e.isDirectory()) { if (k > 1 && e.name !== 'node_modules') go(path.join(d, e.name), r, k - 1); } else if (e.isFile()) { try { out.push({ rel: r, mtime: fs.statSync(path.join(d, e.name)).mtimeMs }); } catch {} } } };
  go(dir, '', depth); return out;
}
/** 파일들의 글자만 뽑아 이름·번호를 가린 「자료 N.txt」로 to 폴더에. 모두 가린 뒤에만 쓴다 — 명단을 못 열면 아무것도 남기지 않는다. → { cwd, items:[{file,label}], bad:[이름], n } */
export async function maskFiles({ dir, names, to, extract, hide, prompt = '', count = 1 }) {
  if (!count) throw new Error('학생 명단이 비어 있어요. 명단을 넣거나 「파일 속 학생 이름 가리기」를 꺼 주세요.');
  const items = [], bad = []; let n = 0;
  for (const name of names) {
    let t = null; try { t = await extract(path.join(dir, name)); } catch {} if (t?.kind !== 'text' || !t.text?.trim()) { bad.push(name); continue; }
    const body = hide(t.text), label = hide(name); n += body.n + label.n; items.push({ file: `자료 ${items.length + 1}.txt`, label: label.text, text: body.text });
  }
  if (items.length) { fs.mkdirSync(to, { recursive: true }); for (const x of items) fs.writeFileSync(path.join(to, x.file), `\ufeff${x.text}`, 'utf8'); }
  return { cwd: to, items: items.map(({ file, label }) => ({ file, label })), prompt: hide(prompt).text, bad, n };
}

export class Runs {
  /** session(id) · answer(id) → 마지막 답 · said(id) → 그 대화의 글 전체(만든 파일 이름 찾기) · putAway(id) = 작업목록에서 빼 두기 · drop(id) = 빼 둔 카드 정리 */
  constructor({ file, session, answer, said, putAway, drop, broadcast = () => {}, log = () => {}, now = () => Date.now() }) {
    Object.assign(this, { file, session, answer, said, putAway, drop, broadcast, log, now }); this.all = []; this.calm = new Map();
    if (fs.existsSync(file)) { try { const l = JSON.parse(fs.readFileSync(file, 'utf8')).list; if (!Array.isArray(l)) throw new Error('모양'); this.all = l; } catch { try { fs.renameSync(file, `${file}.bad-${this.now()}`); } catch {} } }
  }
  #changed() { fs.mkdirSync(path.dirname(this.file), { recursive: true }); const t = `${this.file}.tmp`; fs.writeFileSync(t, JSON.stringify({ list: this.all }), 'utf8'); fs.renameSync(t, this.file); this.broadcast({ type: 'schedule-runs' }); }
  #mine(owner) { return this.all.filter((r) => (r.owner || null) === (owner || null)); }
  list(owner = null) { return this.#mine(owner).map((r) => ({ id: r.id, sched: r.sched, kind: r.kind, name: r.name, at: r.at, st: r.st, text: r.text, files: r.files, read: r.read, hid: r.hid || 0, sid: r.sid && this.session(r.sid) ? r.sid : null })); } // 새것부터
  add({ owner = null, sched, kind, name, sid = null, cwd = null, work = null, hid = 0, st = 'run', text = '' }) {
    this.all.unshift({ id: randomUUID(), owner: owner || null, sched, kind, name, at: this.now(), sid, cwd, work, hid, st, text: String(text), files: [], moved: {}, read: false });
    for (const r of this.#mine(owner).slice(MAX)) { this.all = this.all.filter((x) => x !== r); if (r.sid && this.session(r.sid)?.away) { try { this.drop(r.sid); if (r.work) fs.rmSync(r.work, { recursive: true, force: true }); } catch (e) { this.log(`runs drop: ${e.message}`); } } } // 옮긴 결과 파일은 지우지 않는다
    this.#changed();
  }
  #find(id, owner) { return this.#mine(owner).find((r) => r.id === id); }
  read(id, owner = null) { const r = this.#find(id, owner); if (!r || OPEN.has(r.st) || r.read) return; r.read = true; const s = r.sid && this.session(r.sid); if (s && r.st === 'done' && !r.kept && !s.pinned && s.status !== 'busy' && s.status !== 'attention') { try { this.putAway(r.sid); } catch (e) { this.log(`runs away: ${e.message}`); } } this.#changed(); }
  /** 이어서 묻기로 다시 꺼낸 대화 — 다시 빼지 않는다 */
  keep(sid) { const r = this.all.find((x) => x.sid === sid); if (r && !r.kept) { r.kept = true; this.#changed(); } }
  #files(r) {
    if (r.work) {
      let more = false; for (const { rel, mtime } of walk(r.work)) { if (SRC.test(rel) || r.moved[rel] === mtime) continue; const to = path.join(r.cwd, OUT); fs.mkdirSync(to, { recursive: true }); const f = free(path.join(to, path.basename(rel))); fs.copyFileSync(path.join(r.work, rel), f, fs.constants.COPYFILE_EXCL); r.moved[rel] = mtime; r.files.push(f); more = true; } return more;
    }
    const said = this.said(r.sid), dir = r.kind === 'file' ? path.join(r.cwd, OUT) : r.cwd; // 그 사이 사용자가 만든 파일과 섞이지 않게 대화에 이름이 나온 것만
    r.files = walk(dir, r.kind === 'file' ? 1 : 3).filter((x) => x.mtime >= r.at - 2000 && said.includes(path.basename(x.rel))).slice(0, 20).map((x) => path.join(dir, x.rel)); return false;
  }
  #end(r, st, text) { r.st = st; r.text = String(text).slice(0, 50_000); r.read = false; this.calm.delete(r.id); if (st === 'done') { try { this.#files(r); } catch (e) { r.text += `\n\n(만든 파일을 「${OUT}」로 옮기지 못했어요. 폴더가 다시 보이면 옮길게요.)`; this.log(`runs files: ${e.message}`); } } this.#changed(); }
  busy() { return this.all.some((r) => OPEN.has(r.st)); }
  tick() {
    for (const r of [...this.all]) {
      const s = r.sid ? this.session(r.sid) : null;
      if (!OPEN.has(r.st)) { if (r.work && r.st === 'done' && s?.status !== 'busy') { try { if (this.#files(r)) this.#changed(); } catch {} } continue; }
      if (s && s.status === 'attention') { this.calm.delete(r.id); if (r.st !== 'ask') { r.st = 'ask'; this.#changed(); } continue; }
      if (s?.status === 'busy') { this.calm.delete(r.id); if (r.st !== 'run') { r.st = 'run'; this.#changed(); } continue; }
      const a = s ? this.answer(r.sid) : '', k = (this.calm.get(r.id) || 0) + 1; this.calm.set(r.id, k); if (k < 2) continue; // 잠깐 조용한 것일 수 있다
      if (a) this.#end(r, 'done', a); else if (!s) this.#end(r, 'fail', '대화가 목록에서 지워져 결과를 담지 못했어요.'); else if (['exited', 'dead'].includes(s.status)) this.#end(r, 'fail', 'AI가 답하기 전에 끝났어요.'); else if (this.now() - r.at > 10 * 60_000) this.#end(r, 'fail', '10분 동안 답이 없어요. 대화를 열어 확인해 주세요.');
    }
  }
  start(ms = 5000) { setInterval(() => { try { this.tick(); } catch (e) { this.log(`runs: ${e.message}`); } }, ms).unref?.(); }
}
