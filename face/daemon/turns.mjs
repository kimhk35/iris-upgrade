// IRIS-Face · P18 15차 1번(2026-12-27)
// turns.mjs — 부탁 하나마다 「바뀐 파일」을 모아 보고 되돌린다.
//   begin(보내기 직전) = 폴더를 훑어 내용을 보관 · end(답이 끝남) = 다시 훑어 견줌 · undo/redo = 파일마다 앞뒤 내용으로.
//   내용은 해시 이름으로 한 번만 보관(blobs). 폴더마다 지난번 훑은 표(index)를 두어 바뀐 파일만 다시 읽는다.
//   되돌리기는 지금 내용이 「AI 가 끝냈을 때」와 같을 때만 한다 — 그 뒤 사람이 고친 파일은 건드리지 않고 알린다.
//   비밀 파일(열쇠·비밀번호)은 보관하지 않는다.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { isSecretFile } from './guard.mjs';

export const SKIP_DIRS = new Set(['node_modules', '.git', '.svn', '.hg', '__pycache__', '.venv', 'venv', '.next', '.nuxt', '.cache', '.gradle', '.pytest_cache', '.mypy_cache', '.vercel', '.turbo', '$recycle.bin', 'system volume information']);
const LIM = { files: 8000, file: 20 * 1024 * 1024, total: 300 * 1024 * 1024 };
const DAY = 86400000, KEEP_DAYS = 14, KEEP_TURNS = 30, STORE_MAX = 1024 * 1024 * 1024;
const sha = (b) => crypto.createHash('sha1').update(b).digest('hex');
const inside = (root, f) => { const r = path.relative(root, f); return r !== '' && !r.startsWith('..') && !path.isAbsolute(r); };
export class TooBig extends Error {}

/** 폴더 훑기 → { files: Map(상대경로 → {s,m}), dirs: Set }. 바로가기·연결 폴더는 따라가지 않는다. */
export async function scan(root, { limit = LIM, skip = [], cancelled = () => false } = {}) {
  const files = new Map(), dirs = new Set(), no = skip.map((x) => path.resolve(x).toLowerCase()); let total = 0; const stack = [''];
  while (stack.length) {
    if (cancelled()) throw new Error('cancelled');
    const d = stack.pop(); let ents; try { ents = await fsp.readdir(path.join(root, d), { withFileTypes: true }); } catch (e) { if (!d) throw e; continue; }
    const jobs = [];
    for (const e of ents) {
      const rel = d ? `${d}/${e.name}` : e.name;
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) { if (SKIP_DIRS.has(e.name.toLowerCase()) || no.includes(path.join(root, rel).toLowerCase())) continue; dirs.add(rel); stack.push(rel); if (dirs.size > limit.files) throw new TooBig('폴더가 너무 많아요'); }
      else if (e.isFile()) jobs.push(fsp.stat(path.join(root, rel)).then((st) => { files.set(rel, { s: st.size, m: st.mtimeMs }); if (st.size <= limit.file) total += st.size; }, () => {}));
    }
    await Promise.all(jobs);
    if (files.size > limit.files) throw new TooBig('파일이 너무 많아요'); if (total > limit.total) throw new TooBig('파일이 너무 커요');
  }
  return { files, dirs };
}

export class Turns {
  constructor({ dir, log = () => {}, enabled = () => true, skip = [], limit = LIM, now = () => Date.now(), waitMs = 4000, locked = () => false }) {
    Object.assign(this, { dir, log, enabled, skip, limit, now, waitMs, locked }); this.open = new Map(); this.big = new Map(); this.warming = new Set(); this.ending = new Map();
    this.blobs = path.join(dir, 'blobs'); this.lists = path.join(dir, 'turns'); this.index = path.join(dir, 'index');
  }
  #blob(h) { return path.join(this.blobs, h.slice(0, 2), h); }
  #file(sid) { return path.join(this.lists, `${String(sid).replace(/[^a-z0-9_-]/gi, '')}.json`); }
  #read(sid) { try { const l = JSON.parse(fs.readFileSync(this.#file(sid), 'utf8')); return Array.isArray(l) ? l : []; } catch { return []; } }
  #write(f, o) { fs.mkdirSync(path.dirname(f), { recursive: true }); const t = `${f}.${process.pid}.tmp`; fs.writeFileSync(t, JSON.stringify(o)); fs.renameSync(t, f); }
  #saveTurn(t) { const l = this.#read(t.sid).filter((x) => x.id !== t.id); l.push(t); this.#write(this.#file(t.sid), l.slice(-KEEP_TURNS)); }
  async #put(file, info) {
    const buf = await fsp.readFile(file), h = sha(buf), b = this.#blob(h);
    if (!fs.existsSync(b)) { await fsp.mkdir(path.dirname(b), { recursive: true }); const t = `${b}.${crypto.randomUUID()}.tmp`; await fsp.writeFile(t, buf); try { await fsp.rename(t, b); } catch (e) { await fsp.rm(t, { force: true }); if (!fs.existsSync(b)) throw e; } }
    info.s = buf.length; return h;
  }
  /** 지금 폴더 상태(내용까지). big = 너무 커서 내용은 못 담은 파일, sec = 비밀 파일 */
  async take(root, { cancelled } = {}) {
    const idxFile = path.join(this.index, `${sha(path.resolve(root).toLowerCase()).slice(0, 20)}.json`);
    let old = {}; try { old = JSON.parse(fs.readFileSync(idxFile, 'utf8')).files || {}; } catch {}
    const at = this.now(), { files, dirs } = await scan(root, { limit: this.limit, skip: this.skip, cancelled }), out = {}, todo = [];
    for (const [rel, x] of files) {
      const o = old[rel];
      if (isSecretFile(rel)) out[rel] = { ...x, sec: 1 };
      else if (x.s > this.limit.file) out[rel] = { ...x, big: 1 };
      else if (o?.h && o.s === x.s && o.m === x.m && !o.young && fs.existsSync(this.#blob(o.h))) out[rel] = { ...x, h: o.h };
      else todo.push([rel, x]);
    }
    let i = 0; const work = async () => { while (i < todo.length) { if (cancelled?.()) throw new Error('cancelled'); const [rel, x] = todo[i++]; try { const h = await this.#put(path.join(root, rel), x); out[rel] = { ...x, h, ...(at - x.m < 2000 ? { young: 1 } : {}) }; } catch (e) { if (e.code !== 'ENOENT') out[rel] = { ...x, big: 1 }; } } };
    await Promise.all(Array.from({ length: 12 }, work));
    this.#write(idxFile, { root: path.resolve(root), at: this.now(), files: out });
    return { files: out, dirs: [...dirs] };
  }
  /** 보내기 직전. 오래 걸리면 이번은 준비하지 않고(뒤에서 마저 훑어 다음엔 빠르게) 보낸다. → 'ok' | 까닭 */
  async begin(sid, cwd, text = '') {
    if (!this.enabled() || !cwd) return 'off';
    await this.ending.get(sid)?.catch(() => {});
    this.open.delete(sid);
    // 폴더 전체를 훑지 못하면 AI 가 도구로 직접 고친 파일(훅이 알려 준 것)만이라도 담는다
    const none = (why) => { this.open.set(sid, { id: `t${this.now()}`, sid, cwd, at: this.now(), text: String(text).slice(0, 120), before: null, loose: why }); return why; }; const drop = (why) => { this.#saveTurn({ id: `t${this.now()}`, sid, cwd, at: this.now(), text: String(text).slice(0, 120), none: why, files: [] }); return why; };
    const b = this.big.get(cwd); if (b && this.now() - b < 10 * 60000) return none('big');
    if (this.warming.has(cwd)) return none('slow');
    this.warming.add(cwd);
    const job = this.take(cwd).finally(() => this.warming.delete(cwd)); job.catch(() => {});
    let timer; const late = new Promise((r) => { timer = setTimeout(() => r('slow'), this.waitMs); });
    try { const r = await Promise.race([job, late]); if (r === 'slow') return none('slow'); this.open.set(sid, { id: `t${this.now()}`, sid, cwd, at: this.now(), text: String(text).slice(0, 120), before: r }); return 'ok'; }
    catch (e) { if (e instanceof TooBig) { this.big.set(cwd, this.now()); return none('big'); } this.log(`turns begin ${sid}: ${e.message}`); return drop('error'); }
    finally { clearTimeout(timer); }
  }
  /** 폴더 밖 파일을 고치기 직전(훅) — 그 파일만 따로 담는다 */
  async touch(sid, file) {
    const t = this.open.get(sid); if (!t || !file) return; const f = path.resolve(t.cwd, file); if (t.before && inside(t.cwd, f) && !this.#skipped(t.cwd, f)) return;
    t.out ||= {}; const k = f.toLowerCase(); if (t.out[k] || Object.keys(t.out).length > 200 || isSecretFile(f)) return;
    try { const st = await fsp.stat(f); if (!st.isFile()) return; const x = { s: st.size, m: st.mtimeMs }; t.out[k] = { path: f, b: st.size > this.limit.file ? { ...x, big: 1 } : { ...x, h: await this.#put(f, x) } }; }
    catch (e) { if (e.code === 'ENOENT') t.out[k] = { path: f, b: null }; }
  }
  #skipped(root, f) { return path.relative(root, f).split(path.sep).slice(0, -1).some((x) => SKIP_DIRS.has(x.toLowerCase())); }
  /** 답이 끝났을 때 → 바뀐 것이 담긴 차례 또는 null. 뒤이어 더 일하면 다시 불러도 된다. */
  end(sid, { shared = false } = {}) {
    const prev = this.ending.get(sid) || Promise.resolve();
    const job = prev.catch(() => {}).then(() => this.#end(sid, shared)); this.ending.set(sid, job);
    job.catch(() => {}).finally(() => { if (this.ending.get(sid) === job) this.ending.delete(sid); }); return job;
  }
  async #end(sid, shared) {
    const t = this.open.get(sid); if (!t) return null;
    let a = null; if (t.before) try { a = await this.take(t.cwd); } catch (e) { this.log(`turns end ${sid}: ${e.message}`); if (e instanceof TooBig) { const r = { id: t.id, sid: t.sid, cwd: t.cwd, at: t.at, text: t.text, none: 'grew', files: [] }; this.#saveTurn(r); return r; } return null; }
    const B = t.before?.files || {}, A = a?.files || {}, files = [];
    for (const rel of new Set([...Object.keys(B), ...Object.keys(A)])) {
      const b = B[rel] || null, n = A[rel] || null; if (b && n && (b.h && n.h ? b.h === n.h : b.s === n.s && b.m === n.m)) continue;
      files.push(this.#row(path.join(t.cwd, rel), rel, b, n));
    }
    for (const o of Object.values(t.out || {})) { let n = null; try { const st = await fsp.stat(o.path), x = { s: st.size, m: st.mtimeMs }; n = st.size > this.limit.file ? { ...x, big: 1 } : { ...x, h: await this.#put(o.path, x) }; } catch {} if (o.b?.h !== n?.h || !!o.b !== !!n) files.push(this.#row(o.path, inside(t.cwd, o.path) ? path.relative(t.cwd, o.path).split(path.sep).join('/') : o.path, o.b, n)); }
    for (const f of files) if (this.locked(sid, f.path)) f.lock = true; // 잠근 것이 바뀜(16차)
    files.sort((x, y) => (y.lock ? 1 : 0) - (x.lock ? 1 : 0) || x.name.localeCompare(y.name, 'ko'));
    const was = this.#read(sid).find((x) => x.id === t.id);
    if (was?.files.some((f) => f.undone)) return was; // 이미 되돌리기를 쓴 차례는 다시 견주지 않는다
    const r = { id: t.id, sid, cwd: t.cwd, at: t.at, endAt: this.now(), text: t.text, shared: shared || !!was?.shared, dirs: t.before && t.before.dirs.length < 4000 ? t.before.dirs : null, ...(t.loose ? (files.length ? { loose: t.loose } : { none: t.loose }) : {}), files: files.slice(0, 2000), more: Math.max(0, files.length - 2000) };
    this.#saveTurn(r); this.sweep(); return r;
  }
  #row(p, name, b, n) { return { path: p, name, kind: !b ? 'new' : !n ? 'gone' : 'edit', b: b?.h || null, a: n?.h || null, can: !!((!b || b.h) && (!n || n.h)), why: b?.sec || n?.sec ? 'secret' : b?.big || n?.big ? 'big' : '' }; }
  /** 연습 폴더 넣기처럼 IRIS 가 직접 바꾼 묶음도 같은 차례로 남긴다. rows = [{path,name,b,a}] */
  record(sid, cwd, text, rows) { const r = { id: `t${this.now()}p`, sid, cwd, at: this.now(), endAt: this.now(), text, applied: true, dirs: null, files: rows.map((x) => ({ ...x, kind: !x.b ? 'new' : !x.a ? 'gone' : 'edit', can: true, why: '' })) }; this.#saveTurn(r); return r; }
  list(sid) { return this.#read(sid).map(({ dirs, ...t }) => t); }
  get(sid, id) { return this.#read(sid).find((t) => t.id === id) || null; }
  last(sid) { return this.list(sid).at(-1) || null; }
  async #now(f) { try { return sha(await fsp.readFile(f)); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } }
  async #set(file, h) {
    if (!h) { await fsp.rm(file, { force: true }); return; }
    const src = this.#blob(h); if (!fs.existsSync(src)) throw new Error('보관한 지 오래되어 앞 내용이 남아 있지 않아요');
    await fsp.mkdir(path.dirname(file), { recursive: true }); const t = `${file}.iris-${process.pid}.tmp`;
    try { await fsp.copyFile(src, t); const d = new Date(this.now()); await fsp.utimes(t, d, d); await fsp.rename(t, file); } catch (e) { await fsp.rm(t, { force: true }).catch(() => {}); throw e; }
  }
  /** 되돌리기(back) · 다시 적용(!back). names 없으면 모두 → { done:[], kept:[{name,why}] } */
  async move(sid, id, names, back) {
    const t = this.get(sid, id); if (!t) throw new Error('이 기록은 더 이상 남아 있지 않아요.');
    const pick = names?.length ? new Set(names) : null, done = [], kept = [];
    for (const f of t.files) {
      if ((pick && !pick.has(f.name)) || !!f.undone === back) continue;
      if (!f.can) { kept.push({ name: f.name, why: f.why === 'secret' ? '비밀 파일이라 앞 내용을 보관하지 않았어요' : '파일이 커서 앞 내용을 보관하지 못했어요' }); continue; }
      const from = back ? f.a : f.b, to = back ? f.b : f.a;
      try {
        if (await this.#now(f.path) !== from) { kept.push({ name: f.name, why: '그 뒤에 또 바뀌어서 그대로 두었어요' }); continue; }
        await this.#set(f.path, to); f.undone = back; done.push(f.name);
        if (!to && t.dirs) await this.#tidy(t, path.dirname(f.path));
      } catch (e) { kept.push({ name: f.name, why: /EBUSY|EPERM|EACCES/.test(e.code || '') ? '다른 프로그램이 쓰는 중이에요. 그 창을 닫고 다시 해 주세요' : e.message }); }
    }
    this.#saveTurn2(t); this.log(`turns ${back ? 'undo' : 'redo'} ${sid} ${id}: ${done.length} done, ${kept.length} kept`); return { done, kept };
  }
  /** 여러 부탁을 거슬러(16차 32번): from 부탁부터 마지막까지. back = 새것부터 되돌리기, 아니면 옛것부터 다시 적용.
   *  한 파일이 어느 부탁에서 막히면(그 뒤에 사람이 고침 등) 그보다 앞의 부탁에서도 그 파일은 건드리지 않는다. → { done, kept, gaps } */
  async rewind(sid, from, back) {
    const all = this.#read(sid), i = all.findIndex((t) => t.id === from); if (i < 0) throw new Error('이 기록은 더 이상 남아 있지 않아요.');
    const part = all.slice(i), done = new Set(), kept = new Map(), stuck = new Set(); if (back) part.reverse();
    for (const t of part) {
      const names = t.files.filter((f) => !!f.undone !== back && (back || !f.lock) && !stuck.has(f.path.toLowerCase())).map((f) => f.name); if (!names.length) continue; const r = await this.move(sid, t.id, names, back);
      for (const n of r.done) done.add(n); for (const k of r.kept) { kept.set(k.name, k); stuck.add(t.files.find((f) => f.name === k.name).path.toLowerCase()); }
    }
    for (const n of kept.keys()) done.delete(n); return { done: [...done], kept: [...kept.values()], gaps: part.filter((t) => t.none || t.loose).length };
  }
  #saveTurn2(t) { const l = this.#read(t.sid), i = l.findIndex((x) => x.id === t.id); if (i >= 0) { l[i] = t; this.#write(this.#file(t.sid), l); } }
  async #tidy(t, d) { const had = new Set(t.dirs); while (inside(t.cwd, d) && !had.has(path.relative(t.cwd, d).split(path.sep).join('/'))) { try { await fsp.rmdir(d); } catch { return; } d = path.dirname(d); } } // AI 가 만든 빈 폴더만
  /** 바뀐 곳 보기 → { b, a } 글자(글자 파일이 아니면 null) */
  async texts(sid, id, name) {
    const f = this.get(sid, id)?.files.find((x) => x.name === name); if (!f) throw new Error('이 기록은 더 이상 남아 있지 않아요.');
    const rd = async (h) => { if (!h) return ''; const buf = await fsp.readFile(this.#blob(h)); if (buf.length > 400000 || buf.includes(0)) return null; try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { try { return new TextDecoder('euc-kr', { fatal: true }).decode(buf); } catch { return null; } } };
    if (!f.can) return { b: null, a: null }; try { return { b: await rd(f.b), a: await rd(f.a) }; } catch { return { b: null, a: null }; }
  }
  rename(a, b) { const t = this.open.get(a); if (t) { this.open.delete(a); t.sid = b; this.open.set(b, t); } try { const l = this.#read(a); if (l.length) this.#write(this.#file(b), l.map((x) => ({ ...x, sid: b }))); fs.rmSync(this.#file(a), { force: true }); } catch {} }
  forget(sid) { this.open.delete(sid); try { fs.rmSync(this.#file(sid), { force: true }); } catch {} }
  /** 오래된 차례 · 쓰이지 않는 내용 지우기(한 시간에 한 번) */
  sweep(force = false) {
    if (!force && this.now() - (this.swept || 0) < 3600000) return 0; this.swept = this.now(); if (this.warming.size) { this.swept = 0; return 0; }
    const used = new Set(), idx = []; let n = 0; for (const t of this.open.values()) { for (const x of Object.values(t.before?.files || {})) if (x.h) used.add(x.h); for (const o of Object.values(t.out || {})) if (o.b?.h) used.add(o.b.h); }
    const names = (d) => { try { return fs.readdirSync(d).filter((x) => x.endsWith('.json')).map((x) => path.join(d, x)); } catch { return []; } };
    for (const f of names(this.lists)) { try { const l = JSON.parse(fs.readFileSync(f, 'utf8')), keep = l.filter((t) => this.now() - t.at < KEEP_DAYS * DAY); if (!keep.length) { fs.rmSync(f, { force: true }); continue; } if (keep.length !== l.length) this.#write(f, keep); for (const t of keep) for (const x of t.files) { if (x.b) used.add(x.b); if (x.a) used.add(x.a); } } catch {} }
    for (const f of names(this.index)) { try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); idx.push({ f, at: j.at, hs: Object.values(j.files).map((x) => [x.h, x.s]).filter((x) => x[0]) }); } catch { fs.rmSync(f, { force: true }); } }
    idx.sort((a, b) => b.at - a.at); let sum = 0; // 폴더 표는 요즘 쓴 것부터 한도까지만
    for (const x of idx) { sum += x.hs.reduce((k, h) => k + h[1], 0); if (this.now() - x.at > KEEP_DAYS * DAY || sum > STORE_MAX) fs.rmSync(x.f, { force: true }); else for (const h of x.hs) used.add(h[0]); }
    let ds = []; try { ds = fs.readdirSync(this.blobs); } catch {}
    for (const d of ds) for (const h of fs.readdirSync(path.join(this.blobs, d))) { const f = path.join(this.blobs, d, h); if (used.has(h)) continue; try { if (this.now() - fs.statSync(f).ctimeMs > 600000 || force) { fs.rmSync(f, { force: true }); n++; } } catch {} }
    return n;
  }
  size() { let n = 0; try { for (const d of fs.readdirSync(this.blobs)) for (const h of fs.readdirSync(path.join(this.blobs, d))) n += fs.statSync(path.join(this.blobs, d, h)).size; } catch {} return n; }
  clear() { this.open.clear(); for (const d of [this.blobs, this.lists, this.index]) fs.rmSync(d, { recursive: true, force: true }); }
}
