// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
// autobackup.mjs — 자동 백업(P18 2026-12-16 6차 2번). 매주 한 번 「옮기기 묶음」(migrate.mjs, 암호로 잠금)을 정해 둔 곳에.
//   · 담는 것 = 설정·서식·예약 / 대화 기록(개인 공간 것은 뺌) / 폴더 지도. 작업 파일·로그인·열쇠·학생 명단은 담지 않는다.
//   · IRIS 가 꺼져 있어 놓치면 다음에 켰을 때, 저장할 곳(USB)이 없으면 다시 보일 때 한다. USB 는 표식 파일로 알아봐 드라이브 글자가 바뀌어도 찾는다.
//   · 지우는 것은 이 기능이 그 자리에 만들어 이름을 적어 둔 묶음 가운데 오래된 것뿐. 암호는 윈도 DPAPI 로 잠가 이 PC 에만.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dpapi } from './mcpkeys.mjs';
import { badPassword } from './migrate.mjs';

const RUN = path.join(path.dirname(fileURLToPath(import.meta.url)), 'backuprun.mjs');
const FOLDER = 'IRIS 백업', MARK = '.iris-backup', NAME_RE = /^IRIS 자동 백업 \d{4}-\d{2}-\d{2} \d{6}\.irispack$/, DAY = 86400_000;
const p2 = (n) => String(n).padStart(2, '0');
export const packName = (d) => `IRIS 자동 백업 ${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}.irispack`;
/** 마지막 예정 시각(now 이전 또는 같음)과 다음 예정 시각 */
export function slots({ day, time }, now) {
  const [h, m] = time.split(':').map(Number), d = new Date(now); const at = (k) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + k, h, m).getTime();
  let last = null, next = null; for (let k = -7; k <= 7; k++) { if (new Date(d.getFullYear(), d.getMonth(), d.getDate() + k).getDay() !== day) continue; const t = at(k); if (t <= now) last = t; else if (next == null) next = t; }
  return { last, next };
}
function runChild(job) {
  return new Promise((resolve) => {
    const c = spawn(process.execPath, [RUN], { windowsHide: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: ['pipe', 'pipe', 'ignore'] }); const out = [];
    const t = setTimeout(() => { try { c.kill(); } catch {} }, 15 * 60_000); c.stdout.on('data', (d) => out.push(d)); c.on('error', () => { clearTimeout(t); resolve({ ok: false, error: '백업 프로그램을 시작하지 못했어요.' }); });
    c.on('close', () => { clearTimeout(t); try { resolve(JSON.parse(Buffer.concat(out).toString('utf8'))); } catch { resolve({ ok: false, error: '백업이 끝나기 전에 멈췄어요.' }); } });
    c.stdin.on('error', () => {}); c.stdin.end(JSON.stringify(job));
  });
}
/** 이 PC 의 저장할 만한 자리. 파워셸 없이 글자 A~Z 를 살피고, 시스템 드라이브는 「같은 컴퓨터」로 */
export function places({ env = process.env, home = os.homedir(), exists = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } } } = {}) {
  const sys = (env.SystemDrive || 'C:').toUpperCase(), out = [];
  for (let c = 68; c <= 90; c++) { const d = `${String.fromCharCode(c)}:`; if (d !== sys && exists(`${d}\\`)) out.push({ kind: 'drive', dir: path.join(`${d}\\`, FOLDER), label: `${d} 드라이브` }); }
  const one = env.OneDriveCommercial || env.OneDrive || env.OneDriveConsumer; if (one && exists(one)) out.push({ kind: 'cloud', dir: path.join(one, FOLDER), label: '원드라이브 폴더' });
  out.push({ kind: 'same', dir: path.join(home, 'Documents', FOLDER), label: '이 컴퓨터의 문서 폴더' }); return out;
}

export class AutoBackup {
  constructor({ file, job, crypt = dpapi, run = runChild, broadcast = () => {}, log = () => {}, now = () => Date.now(), listPlaces = places, letters = 'DEFGHIJKLMNOPQRSTUVWXYZ' }) {
    Object.assign(this, { file, job, crypt, run, broadcast, log, now, listPlaces, letters }); this.busy = false;
    try { this.c = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { this.c = null; }
    this.c ||= { on: false, day: 5, time: '16:00', dir: '', kind: '', mark: '', keep: 4, box: null, handled: 0, lastAt: 0, lastError: '', made: [] };
  }
  #save() { fs.mkdirSync(path.dirname(this.file), { recursive: true }); const t = `${this.file}.tmp`; fs.writeFileSync(t, JSON.stringify(this.c, null, 2), 'utf8'); fs.renameSync(t, this.file); }
  #changed(x = {}) { this.#save(); this.broadcast({ type: 'backup', ...x }); }
  #marked(dir) { try { return fs.readFileSync(path.join(dir, MARK), 'utf8').trim() === this.c.mark; } catch { return false; } }
  /** 지금 쓸 수 있는 저장 자리(드라이브 글자가 바뀌었으면 따라감) 또는 null */
  #where() {
    const { dir, kind } = this.c; if (!dir) return null; if (this.#marked(dir)) return dir;
    if (kind === 'drive') for (const l of this.letters) { const d = l + dir.slice(1); if (this.#marked(d)) { this.c.dir = d; return d; } }
    return null;
  }
  #list(dir) { try { return fs.readdirSync(dir).filter((n) => NAME_RE.test(n)).map((n) => { const s = fs.statSync(path.join(dir, n)); return { name: n, at: s.mtimeMs, size: s.size }; }).sort((a, b) => b.at - a.at || (a.name < b.name ? 1 : -1)); } catch { return []; } }
  info() {
    const c = this.c, dir = this.#where(), now = this.now(); const since = c.lastAt || c.since || now;
    return { on: c.on, day: c.day, time: c.time, dir: c.dir, keep: c.keep, hasPw: !!c.box, busy: this.busy, lastAt: c.lastAt || null, lastError: c.lastError, skipped: c.skipped || 0, missing: !!c.dir && !dir, old: !!c.on && now - since > 30 * DAY, next: c.on ? slots(c, now).next : null, list: dir ? this.#list(dir).slice(0, 30) : [], places: this.listPlaces() };
  }
  save(x) {
    const c = { ...this.c };
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(x.time))) throw new Error('시각을 정해 주세요.'); const day = Number(x.day); if (!Number.isInteger(day) || day < 0 || day > 6) throw new Error('요일을 골라 주세요.');
    if (x.password) { const bad = badPassword(x.password); if (bad) throw new Error(bad); }
    if (x.on && !c.box && !x.password) throw new Error('백업 암호를 정해 주세요.');
    if (x.dir && x.dir !== c.dir) { const pl = this.listPlaces().find((p) => p.dir === x.dir); if (!pl) throw new Error('저장할 곳을 찾을 수 없어요. USB가 꽂혀 있는지 확인해 주세요.'); this.#use(c, pl); }
    if (x.on && !c.dir) throw new Error('저장할 곳을 골라 주세요.');
    if (x.on && (!c.on || day !== c.day || x.time !== c.time)) c.handled = this.now(); // 켠 뒤의 첫 예정부터
    if (x.on && !c.on) c.since = this.now();
    if (x.password) c.box = this.crypt.lock(x.password);
    Object.assign(c, { on: !!x.on, day, time: x.time, keep: Number(x.keep) === 8 ? 8 : 4 }); this.c = c; this.#changed();
  }
  #use(c, pl) {
    try { fs.mkdirSync(pl.dir, { recursive: true }); const f = path.join(pl.dir, MARK); let m = ''; try { m = fs.readFileSync(f, 'utf8').trim(); } catch {} if (!/^[0-9a-f-]{36}$/.test(m)) { m = randomUUID(); fs.writeFileSync(f, m, 'utf8'); } Object.assign(c, { dir: pl.dir, kind: pl.kind, mark: m, lastError: '' }); }
    catch { throw new Error('그곳에 저장할 수 없어요. 읽기 전용이거나 가득 찼는지 확인해 주세요.'); }
  }
  /** 지금 한 번. 자동·직접 모두 이 길 */
  async go() {
    if (this.busy) throw new Error('이미 백업하는 중이에요.'); const c0 = this.c; if (!c0.box) throw new Error('먼저 저장할 곳과 백업 암호를 정하고 「저장」을 눌러 주세요.');
    const dir = this.#where(); if (!dir) { this.c.lastError = '백업할 곳이 보이지 않아요. USB를 꽂아 주세요.'; this.#changed(); throw new Error(this.c.lastError); }
    this.busy = true; this.broadcast({ type: 'backup' }); const at = new Date(this.now());
    try {
      let password; try { password = this.crypt.open(c0.box); } catch { throw new Error('백업 암호를 열지 못했어요. 암호를 다시 정해 주세요.'); }
      const r = await this.run({ ...this.job(), parts: ['settings', 'records', 'folders'], password, outDir: dir, fileName: packName(at) });
      if (!r.ok) throw new Error(r.code === 'ENOSPC' ? '저장할 곳이 가득 찼어요.' : ['ENOENT', 'EIO', 'EPERM', 'EACCES', 'ENODEV'].includes(r.code) ? '백업하는 중에 저장할 곳과 연결이 끊겼거나 쓸 수 없게 됐어요.' : r.error);
      const c = this.c; c.lastAt = this.now(); c.lastError = ''; c.skipped = r.count?.skipped || 0; c.made = [...(c.made || []), r.name];
      const mine = this.#list(dir).filter((x) => c.made.includes(x.name)); for (const x of mine.slice(c.keep)) { try { fs.rmSync(path.join(dir, x.name)); c.made = c.made.filter((n) => n !== x.name); } catch {} }
      c.made = c.made.slice(-60); this.log(`backup ok 대화 ${r.count?.sessions ?? 0}`); return { name: r.name, count: r.count };
    } catch (e) { this.c.lastError = e.message; this.log(`backup: ${e.message}`); throw e; } finally { this.busy = false; this.#changed(); }
  }
  async tick() {
    const c = this.c; if (!c.on || this.busy) return; const { last } = slots(c, this.now()); if (!last || last <= (c.handled || 0)) return;
    if (!this.#where()) { if (c.told !== last) { c.told = last; c.lastError = '백업할 곳이 보이지 않아요. USB를 꽂으면 이어서 해요.'; this.#changed({ note: 'missing' }); } return; } // 다시 보이면 그때
    if (c.tryAt && this.now() - c.tryAt < 30 * 60_000) return; c.tryAt = this.now(); // 실패하면 30분 뒤 다시
    try { await this.go(); this.c.handled = last; delete this.c.tryAt; this.#changed(); } catch { if (this.c.failTold !== last) { this.c.failTold = last; this.#changed({ note: 'failed' }); } }
  }
  /** 되살릴 묶음 읽기(이 자리의 자동 백업 이름만) */
  read(name) { const dir = this.#where(); if (!dir || !NAME_RE.test(String(name)) || !fs.existsSync(path.join(dir, name))) throw new Error('그 백업을 찾을 수 없어요.'); return fs.readFileSync(path.join(dir, name)); }
  start(ms = 60_000) { setInterval(() => this.tick().catch(() => {}), ms).unref?.(); setTimeout(() => this.tick().catch(() => {}), 40_000).unref?.(); }
}
