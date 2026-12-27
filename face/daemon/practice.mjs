// IRIS-Face · P18 15차 12번(2026-12-27)
// practice.mjs — 연습 폴더: 폴더를 복사해 AI 는 복사본에서만 일하고, 마음에 들 때만 진짜 폴더에 넣는다.
//   복사본 = state\practice\<번호>\<폴더 이름>. 다시 받을 수 있는 것(node_modules·.git 등)과 비밀 파일은 복사하지 않는다.
//   넣기 = 복사한 뒤 바뀐 파일만. 그사이 진짜 폴더의 같은 파일이 바뀌었으면 건드리지 않고 알린다. 넣은 것은 turns 로 남아 되돌릴 수 있다.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { TooBig } from './turns.mjs';

export class Practice {
  constructor({ dir, turns, log = () => {} }) { Object.assign(this, { dir, turns, log }); }
  #home(key) { if (!/^[0-9a-f]{12}$/.test(String(key))) throw new Error('연습 폴더를 찾지 못했어요.'); return path.join(this.dir, key); }
  #base(key) { return JSON.parse(fs.readFileSync(path.join(this.#home(key), 'base.json'), 'utf8')); }
  #saveBase(key, b) { const f = path.join(this.#home(key), 'base.json'); fs.writeFileSync(f + '.tmp', JSON.stringify(b)); fs.renameSync(f + '.tmp', f); }
  async make(from) {
    from = path.resolve(from); if (from === path.parse(from).root) throw new Error('드라이브 전체는 연습 폴더로 만들 수 없어요. 폴더를 골라 주세요.');
    let snap; try { snap = await this.turns.take(from); } catch (e) { throw e instanceof TooBig ? new Error('이 폴더는 너무 커서 복사하지 않았어요(파일 8,000개 또는 300MB까지). 더 작은 폴더를 골라 주세요.') : e; }
    const key = crypto.randomBytes(6).toString('hex'), home = this.#home(key), to = path.join(home, path.basename(from)), left = [];
    try {
      await fsp.mkdir(to, { recursive: true }); for (const d of snap.dirs) await fsp.mkdir(path.join(to, d), { recursive: true });
      const l = Object.entries(snap.files), files = {}; let i = 0;
      const work = async () => { while (i < l.length) { const [rel, x] = l[i++]; if (x.sec) { left.push(rel); continue; } await fsp.copyFile(path.join(from, rel), path.join(to, rel)); files[rel] = x.h || null; } };
      await Promise.all(Array.from({ length: 8 }, work)); this.#saveBase(key, { from, to, files, sec: left });
      const g = guides(from); if (g) await fsp.writeFile(path.join(home, 'CLAUDE.md'), g);
    } catch (e) { await fsp.rm(home, { recursive: true, force: true }).catch(() => {}); throw e; }
    this.log(`practice make ${key} ${Object.keys(snap.files).length} files`); const g = path.join(home, 'CLAUDE.md'); return { key, from, path: to, left: left.length, guide: fs.existsSync(g) ? g : '' };
  }
  /** 연습에서 바뀐 것 → [{name, kind, b, a, can}] */
  async changes(key) {
    const b = this.#base(key), now = await this.turns.take(b.to), out = [];
    for (const rel of new Set([...Object.keys(b.files), ...Object.keys(now.files)])) {
      const was = b.files[rel], n = now.files[rel]; if (n?.sec) continue; if (n && rel in b.files && n.h === was && n.h) continue; if (n?.big && rel in b.files && was === null) continue; // 큰 파일은 바뀌었는지 알 수 없어 넣지 않는다
      out.push({ name: rel, kind: !(rel in b.files) ? 'new' : !n ? 'gone' : 'edit', b: was || null, a: n?.h || null, can: !n?.big && !(rel in b.files && was === null) });
    }
    return out.sort((x, y) => x.name.localeCompare(y.name, 'ko'));
  }
  /** 고른 것(없으면 모두)을 진짜 폴더에 넣는다 → { done, kept, turn } */
  async apply(key, sid, names) {
    const b = this.#base(key), pick = names?.length ? new Set(names) : null, rows = [], kept = [];
    for (const c of await this.changes(key)) {
      if (pick && !pick.has(c.name)) continue; const real = path.join(b.from, c.name);
      if (!c.can) { kept.push({ name: c.name, why: '파일이 커서 넣지 못했어요' }); continue; }
      if ((b.sec || []).includes(c.name)) { kept.push({ name: c.name, why: '진짜 폴더의 비밀 파일이라 그대로 두었어요' }); continue; }
      let cur = null; try { cur = crypto.createHash('sha1').update(await fsp.readFile(real)).digest('hex'); } catch (e) { if (e.code !== 'ENOENT') { kept.push({ name: c.name, why: '읽지 못했어요' }); continue; } }
      if (cur === c.a) { b.files[c.name] = c.a; if (!c.a) delete b.files[c.name]; continue; }
      if (cur !== c.b) { kept.push({ name: c.name, why: '그사이 진짜 폴더의 파일도 바뀌어서 그대로 두었어요' }); continue; }
      const t = `${real}.iris-${process.pid}.tmp`;
      try {
        if (c.a) { await fsp.mkdir(path.dirname(real), { recursive: true }); await fsp.copyFile(path.join(b.to, c.name), t); await fsp.rename(t, real); b.files[c.name] = c.a; } else { await fsp.rm(real, { force: true }); delete b.files[c.name]; }
        rows.push({ path: real, name: c.name, b: c.b, a: c.a });
      } catch (e) { await fsp.rm(t, { force: true }).catch(() => {}); kept.push({ name: c.name, why: /EBUSY|EPERM|EACCES/.test(e.code || '') ? '다른 프로그램이 쓰는 중이에요' : '넣지 못했어요' }); }
    }
    this.#saveBase(key, b); const turn = rows.length ? this.turns.record(sid, b.from, '연습한 것을 진짜 폴더에 넣음', rows) : null;
    this.log(`practice apply ${key}: ${rows.length} done, ${kept.length} kept`); return { done: rows.map((x) => x.name), kept, turn: turn?.id || null };
  }
  async drop(key) { await fsp.rm(this.#home(key), { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); this.log(`practice drop ${key}`); }
}
/** 위쪽 폴더의 지침(CLAUDE.md·AGENTS.md)을 한 글로 모은다 — 복사본은 원래 자리 밖이라 저절로 읽지 못하고, 원래 자리를 읽으라고 하면 AI 가 허락을 기다리며 멈춘다(2026-12-27 실측) */
export function guides(from) {
  const read = (f) => { try { return fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''); } catch { return null; } }, out = [];
  for (let d = path.dirname(path.resolve(from)); ; d = path.dirname(d)) {
    for (const n of ['CLAUDE.md', 'AGENTS.md']) { const t = read(path.join(d, n)); if (t === null) continue; out.unshift(t.replace(/^@(\S+\.md)[ \t]*$/gm, (all, p) => (path.isAbsolute(p) || p.startsWith('~') ? null : read(path.join(d, p))) ?? '')); break; }
    if (d === path.dirname(d)) break;
  }
  return out.map((t) => t.trim()).filter(Boolean).join('\n\n');
}
/** 첫 요청 앞에 붙이는 안내. Claude 는 바로 위 폴더의 CLAUDE.md 를 스스로 읽고, 다른 AI 에게는 자리를 알려 준다 */
export function practiceNote(from, guide = '') {
  return `[IRIS 연습 폴더] 지금 작업 폴더는 「${path.basename(from)}」 폴더의 복사본이고, 필요한 파일은 여기에 모두 있다. 원래 폴더는 찾거나 열어 보지 않는다. 이 폴더 안에서만 만들고 고치고 지우며, 인터넷에 올리지 않는다.${guide ? ` 먼저 이 지침 파일을 읽고 따른다: ${guide}` : ''} [연습 폴더 안내 끝]`;
}
