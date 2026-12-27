// IRIS-Face · P18 17차 16번(2026-12-27)
// programs.mjs — AI 가 켜 놓고 끄지 않은 프로그램. **IRIS 가 연 대화에서 나온 것만** 본다. 이름으로 찾지 않는다.
//   윈도는 부모가 먼저 끝난 프로그램의 핏줄을 잃는다(npm run dev & 처럼 껍데기가 바로 끝나는 것). 그래서 대화를 열 때
//   그 프로그램을 윈도의 「작업 묶음(Job)」에 넣어 두고, 손자까지 그 묶음의 식구로 가려낸다. 묶음에는 아무 제한도 걸지 않는다.
//   남은 것 = 명령 도구가 도는 사이에 태어났고 그 도구가 끝난 뒤에도 살아 있는 것. (MCP 처럼 CLI 가 스스로 켠 것은 뺀다)
//   끄기 직전에 번호와 시작 시각을 다시 견준다 — 번호는 윈도가 다른 프로그램에 다시 쓴다.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { taskkillTree, waitGone } from './proctree.mjs';
import '../app/plain.js';

const PS = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'programs.ps1');
const SHELL = /^(Bash|PowerShell|shell|shell_command|exec|exec_command|local_shell|run_command|run_shell_command)$/i, EDGE = 1500, HIDE = /^(conhost|OpenConsole|WerFault)$/i, WRAP = /^(bash|sh|cmd|powershell|pwsh|sleep|timeout|env)$/i;
const run = (args, timeoutMs = 15000) => new Promise((resolve) => { let out = '', c; const end = (v) => { clearTimeout(t); resolve(v); }; try { c = spawn(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, ...args.map(String)], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return resolve(null); } const t = setTimeout(() => { try { c.kill(); } catch {} end(null); }, timeoutMs); c.stdout.on('data', (d) => { out += d.toString('utf8'); }); c.on('error', () => end(null)); c.on('close', (code) => end(code === 0 ? out : null)); });

/** 명령 도구가 돌던 때 [{ a, b(끝, 없으면 null), it }] */
export function shellRuns(items) {
  const open = new Map(), wait = [], out = []; for (const it of items) { if (it.kind === 'tool' && SHELL.test(it.name)) { const x = { a: Date.parse(it.t) || 0, b: null, it }; out.push(x); if (it.tid) open.set(it.tid, x); else wait.push(x); } else if (it.kind === 'tool_result') { const x = it.tid ? open.get(it.tid) : wait.shift(); if (x) x.b = Date.parse(it.t) || 0; } else if (it.kind === 'interrupt' || it.kind === 'user') for (const x of out) x.b ??= Date.parse(it.t) || 0; } return out;
}
const label = (it, names) => { const c = globalThis.Plain.command(it); if (it.desc && /[가-힣]/.test(it.desc)) return globalThis.Plain.cut(it.desc, 60); if (names.some((n) => /^(chrome|msedge|firefox|chrome-headless-shell|chromium)$/i.test(n))) return '시험용 브라우저'; if (/http\.server|\b(?:vite|serve|http-server|live-server|next\s+dev|webpack)\b|run\s+(?:dev|start|serve)|server\.\w+/i.test(c)) return '미리 보기 서버'; const w = names.find((n) => !WRAP.test(n)) || names[0]; return `${w} 프로그램`; };
/** 묶음의 식구 → 남은 것들. known = 데몬이 다시 켜져 기록과 이어지지 않는 것까지 */
export function leftovers(rows, runs, { root }) {
  const by = new Map(); for (const p of rows) { if (p.pid === root || HIDE.test(p.name)) continue; const x = runs.filter((r) => r.b != null && p.start >= r.a - 300 && p.start <= r.b + EDGE).at(-1); if (!x || runs.some((r) => r.b == null && p.start >= r.a - 300)) continue; if (!by.has(x)) by.set(x, []); by.get(x).push(p); }
  // 조금 뒤에 태어난 자식(미리 보기 서버가 켜는 일꾼)도 부모를 따라 같은 묶음으로
  const at = new Map(); for (const [x, l] of by) for (const p of l) at.set(p.pid, { x, start: p.start }); for (const p of [...rows].sort((a, b) => a.start - b.start)) { const u = at.get(p.ppid); if (u && !at.has(p.pid) && p.pid !== root && !HIDE.test(p.name) && p.start >= u.start) { by.get(u.x).push(p); at.set(p.pid, { x: u.x, start: p.start }); } }
  return [...by].map(([x, l]) => ({ key: `${Math.min(...l.map((p) => p.pid))}-${Math.min(...l.map((p) => p.start))}`, name: label(x.it, l.map((p) => p.name)), cmd: String(x.it.detail || '').slice(0, 300), start: Math.min(...l.map((p) => p.start)), mb: Math.round(l.reduce((s, p) => s + p.mb, 0)), win: l.some((p) => p.win), procs: l.map(({ pid, start, name }) => ({ pid, start, name })) }));
}
/** 줄마다 pid|부모|시작(FileTime)|MB|창(0/1)|이름 */
export const parse = (out) => String(out || '').split(/\r?\n/).map((l) => /^(\d+)\|(\d+)\|(\d+)\|([\d.]+)\|([01])\|(.*)$/.exec(l)).filter(Boolean).map((m) => ({ pid: +m[1], ppid: +m[2], start: Math.round(+m[3] / 10000 - 11644473600000), mb: +m[4], win: m[5] === '1', name: m[6].trim() }));

export class Programs {
  constructor({ file, sm, tail, log = () => {}, changed = () => {}, exec = run }) { Object.assign(this, { file, sm, tail, log, changed, exec }); this.jobs = new Map(); this.list = new Map(); this.busy = null; try { for (const g of JSON.parse(fs.readFileSync(file, 'utf8'))) this.list.set(g.key, g); } catch {} }
  start() { if (process.platform !== 'win32') return; this.timer = setInterval(() => this.#tick(), 5000); this.timer.unref?.(); this.next = this.list.size ? Date.now() + 8000 : 0; }
  /** 대화가 새로 열리면 5초를 기다리지 않고 바로 넣는다(늦으면 첫 명령이 켠 것을 놓친다) */
  touch() { if (this.timer) this.#tick(); }
  #tick() {
    for (const r of this.sm.list()) { const st = this.sm.live.get(r.id); if (!st || !r.pid || r.agent === 'local') continue; const j = this.jobs.get(r.pid); if (!j || j.sid !== r.id || j.at !== (st.procAt || j.at)) { const n = `iris-${process.pid}-${r.id}-${r.pid}-${Date.now().toString(36)}`; this.jobs.set(r.pid, { sid: r.id, job: n, at: st.procAt || Date.now(), ok: false, seen: 0 }); this.exec(['add', n, r.pid, process.pid]).then((o) => { const ok = /^ok/m.test(o || ''); const x = this.jobs.get(r.pid); if (x) x.ok = ok; if (!ok) this.log(`programs: ${r.id} 묶음을 만들지 못함`); }); continue; } const n = this.#runs(j).filter((x) => x.b != null).length; if (r.status !== 'busy' && n !== j.seen) { j.seen = n; this.next = Math.min(this.next || Infinity, Date.now() + 3000); } }
    if (this.next && Date.now() >= this.next) this.scan().catch((e) => this.log(`programs: ${e.message}`));
  }
  #runs(j) { return shellRuns((this.tail(j.sid)?.items || []).filter((i) => !i.t || Date.parse(i.t) >= j.at - 5000)); }
  scan() { return (this.busy ||= this.#scan().finally(() => { this.busy = null; })); }
  async #scan() {
    this.next = 0; const js = [...this.jobs].filter(([, j]) => j.ok), old = [...this.list.values()]; if (!js.length && !old.length) return; const out = await this.exec(['list', js.map(([, j]) => j.job).join(',') || '0', [...new Set(old.flatMap((g) => g.procs.map((p) => p.pid)))].join(',') || '0']); /* 「-」 는 파워셸이 옵션으로 읽는다 */ if (out == null) { this.next = Date.now() + 60000; return; }
    const part = new Map(); let k = ''; for (const l of out.split(/\r?\n/)) { const m = /^#(\S+)$/.exec(l); if (m) { k = m[1]; part.set(k, ''); } else if (k) part.set(k, part.get(k) + l + '\n'); }
    const next = new Map(), taken = new Set(); for (const [pid, j] of js) { const rows = parse(part.get(j.job)); if (!rows.length) { this.jobs.delete(pid); continue; } const r = this.sm.get(j.sid); for (const g of leftovers(rows, this.#runs(j), { root: pid })) { const was = old.find((o) => o.procs.some((p) => g.procs.some((q) => q.pid === p.pid && q.start === p.start))); next.set(g.key, { ...g, sid: j.sid, title: r?.title || was?.title || '', owner: r?.owner || was?.owner || null }); for (const p of g.procs) taken.add(p.pid); } }
    const alive = new Map(parse(part.get('pids')).map((p) => [p.pid, p])); for (const g of old) { const l = g.procs.filter((p) => { const a = alive.get(p.pid); return a && a.start === p.start && !taken.has(p.pid); }); if (l.length) next.set(g.key, { ...g, procs: l, mb: Math.round(l.reduce((s, p) => s + alive.get(p.pid).mb, 0)), win: l.some((p) => alive.get(p.pid).win), title: this.sm.get(g.sid)?.title || g.title }); }
    const sum = (m) => [...m.keys()].sort().join(); const diff = sum(next) !== sum(this.list); this.list = next; if (next.size) this.next = Date.now() + 60000; if (diff) { try { fs.writeFileSync(this.file, JSON.stringify([...next.values()])); } catch {} this.changed(); }
  }
  /** 화면에 주는 것(남의 개인 공간 것은 빼고) */
  info(owner = null) { return [...this.list.values()].filter((g) => !g.owner || g.owner === owner).sort((a, b) => a.start - b.start).map(({ procs, owner: _, ...g }) => ({ ...g, n: procs.length, gone: !this.sm.get(g.sid), busy: this.sm.get(g.sid)?.status === 'busy' })); }
  async stop(key, owner = null) {
    await this.scan(); const g = this.list.get(key); if (!g || (g.owner && g.owner !== owner)) return { ok: true, gone: true }; // 방금 다시 견줬으므로 여기 있는 번호는 그 프로그램이 맞다
    const mine = new Set([process.pid, ...this.sm.list().map((r) => r.pid)]); for (const p of g.procs) if (!mine.has(p.pid)) taskkillTree(p.pid); const left = await waitGone(g.procs, 3000); this.log(`programs stop ${g.procs.map((p) => p.pid)} left=${left.length}`); await this.scan(); return { ok: !left.length };
  }
}
