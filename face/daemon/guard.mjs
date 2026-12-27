// IRIS-Face · P18 15차 4번·18번(2026-12-27)
// guard.mjs — 되돌리기 어려운 일 앞에서 한 번 묻기 · 비밀 파일 지키기.
//   Claude 가 도구를 쓰기 직전에 부르는 훅(PreToolUse, http)을 데몬이 받아, 물어야 할 일이면 사용자가 답할 때까지 붙잡는다.
//   실측(2026-12-27, claude 2.1.358): 「전부 허용」에서도 훅은 돌고, 답이 올 때까지 도구가 멈춰 있고, deny 면 실행되지 않는다.
//   글자를 보고 판단하므로 모든 위험을 막지는 못한다(감싼 스크립트 · 다른 이름의 명령). IRIS 가 꺼져 있으면 묻지 않는다.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { lockHit } from './locks.mjs';

/** 이름만으로 비밀 파일로 보는 것 */
const SECRET_NAME = /^(?:\.env(?:\..+)?|.*\.(?:pem|key|pfx|p12|kdbx|ppk)|id_(?:rsa|dsa|ecdsa|ed25519)|credentials(?:\.json)?|\.npmrc|\.netrc|.*(?:비밀번호|패스워드|password|passwd).*)$/i;
const SAMPLE = /\.(?:example|sample|template|dist)$/i;
const CODE = /\.(?:[cm]?[jt]sx?|py|css|html?|vue|java|cs|go|rs|php|rb)$/i; // password.js 같은 프로그램 글은 비밀이 아니다
export function isSecretFile(p, extra = []) {
  const s = String(p || '').replace(/["'`]/g, '').replace(/\\/g, '/').replace(/\/+$/, ''), n = s.split('/').pop(); if (!n || SAMPLE.test(n)) return false;
  if (extra.some((x) => x && s.toLowerCase().split('/').some((k) => k === x.toLowerCase() || k.startsWith(x.toLowerCase() + '.')))) return true;
  if (/(?:^|\/)secrets\//i.test(s + '/')) return true;
  return SECRET_NAME.test(n) && !(CODE.test(n) && !/^\.env/i.test(n));
}

/** 명령 글을 낱말로(따옴표 안의 빈칸은 붙여서) */
export function words(s) { const out = []; for (const m of String(s).matchAll(/"((?:[^"\\]|\\(?!")|\\")*)"|'([^']*)'|[^\s"']+/g)) out.push(m[1] ?? m[2] ?? m[0]); return out; }
/** 이어 쓴 명령(; && || | 줄바꿈)을 하나씩. 따옴표 안은 나누지 않는다. */
export function parts(s) {
  const out = []; let q = '', cur = '';
  for (const ch of String(s)) { if (q) { cur += ch; if (ch === q) q = ''; } else if (ch === '"' || ch === "'") { q = ch; cur += ch; } else if (/[;&|\n]/.test(ch)) { if (cur.trim()) out.push(cur.trim()); cur = ''; } else cur += ch; }
  if (cur.trim()) out.push(cur.trim()); return out;
}
const winPath = (w) => String(w).replace(/^\/([A-Za-z])(?=\/|$)/, '$1:');
/** 지워도 다시 만들어지는 것 — 묻지 않는다 */
const REMAKE = /(?:^|[\\/])(?:node_modules|dist|build|out|\.next|\.nuxt|\.cache|__pycache__|\.pytest_cache|coverage|\.turbo|te?mp|scratchpad)(?:[\\/]|$)/i;
const TEMP = /[\\/](?:Temp|tmp)[\\/]/i;
const DEL = /^(?:rm|del|erase|rmdir|rd|unlink|remove-item|ri)$/i;

function delTargets(ws) { return ws.slice(1).filter((w) => !/^-/.test(w) && !/^\/[a-z]$/i.test(w) && !/^(?:true|false|\$true|\$false|silentlycontinue|[12]?>.*|\/dev\/null|nul)$/i.test(w)); }

/** 명령 하나 → { kind, title, targets? } 또는 null */
function risky(cmd, { cwd }) {
  let ws = words(cmd); while (ws.length && (/^[A-Za-z_]\w*=/.test(ws[0]) || /^(?:sudo|env|command|time|nohup|npx|call|\(|\{|then|do|else)$/i.test(ws[0]))) ws = ws.slice(1);
  if (!ws.length) return null;
  const c = path.win32.basename(winPath(ws[0])).replace(/\.(?:exe|cmd|bat|ps1)$/i, '').toLowerCase(), a = ws.slice(1), al = a.map((x) => x.toLowerCase()), low = ws.join(' ').toLowerCase();
  // 껍데기 안의 명령
  if (/^(?:bash|sh|zsh|cmd|powershell|pwsh)$/.test(c)) { const i = al.findIndex((x) => /^(?:-l?c|\/c|\/k|-command)$/.test(x)); if (i >= 0) return firstRisk(a.slice(i + 1).join(' '), { cwd }); return null; }
  if (c === 'xargs') { const i = a.findIndex((x) => DEL.test(x)); if (i >= 0) return { kind: 'delete', title: '여러 파일을 한꺼번에 지우려고 해요' }; return null; }
  if (DEL.test(c)) {
    const t = delTargets(ws), rec = c === 'rmdir' || c === 'rd' ? al.some((x) => x === '/s') : al.some((x) => /^-[a-z]*r[a-z]*$/.test(x) || x === '--recursive' || x === '/s'), wild = t.some((x) => /[*?]/.test(x));
    const abs = t.map((x) => path.resolve(cwd || '.', winPath(x))), far = abs.some((x) => cwd && path.relative(path.resolve(cwd), x).startsWith('..') || path.parse(x).root !== path.parse(path.resolve(cwd || x)).root);
    if (!t.length || abs.every((x, i) => REMAKE.test(t[i]) || (cwd && REMAKE.test(path.relative(cwd, x))) || (TEMP.test(x) && !TEMP.test(path.resolve(cwd || '.') + path.sep)))) return null;
    if (rec || wild || far) return { kind: 'delete', title: far && !rec && !wild ? '작업 폴더 밖의 파일을 지우려고 해요' : '폴더나 여러 파일을 지우려고 해요', targets: abs };
    return null;
  }
  if (c === 'find' && /\s-delete\b|-exec\s+rm\b/.test(low)) return { kind: 'delete', title: '찾은 파일을 모두 지우려고 해요' };
  if (c === 'git') {
    const g = al.filter((x, i) => !x.startsWith('-') && !/^-c$/i.test(al[i - 1] || '')), s = g[0];
    if (s === 'push') return al.some((x) => /^(?:--force|--force-with-lease|-f|--mirror|--delete)/.test(x)) ? { kind: 'publish', title: '인터넷 저장소의 내용을 덮어쓰려고 해요' } : { kind: 'publish', title: '인터넷 저장소에 올리려고 해요' };
    if (s === 'reset' && al.includes('--hard')) return { kind: 'discard', title: '저장하지 않은 고친 내용을 모두 버리려고 해요' };
    if (s === 'clean' && al.some((x) => /^-[a-z]*f/.test(x) || x === '--force')) return { kind: 'discard', title: '등록하지 않은 파일을 모두 지우려고 해요' };
    if ((s === 'checkout' && al.includes('--') || s === 'restore' && !al.includes('--staged')) && al.some((x) => x === '.' || x === ':/' || x === '*')) return { kind: 'discard', title: '고친 내용을 모두 버리려고 해요' };
    return null;
  }
  const PUB = [[/^(?:npm|pnpm|yarn)$/, /^publish\b/], [/^gh$/, /^(?:release (?:create|upload|edit|delete)|repo (?:create|delete|edit)|pr (?:create|merge)|issue (?:create|comment))/], [/^netlify$/, /^deploy/], [/^firebase$/, /^deploy/], [/^(?:wrangler|surge|fly|flyctl|twine|docker)$/, /^(?:deploy|publish|upload|push|pages deploy)|^\S*$/]];
  if (c === 'vercel' && !/^(?:ls|list|inspect|logs|env (?:ls|pull)|whoami|link|pull|build|dev|login|help|project ls|domains ls|--version|-v)\b/.test(al.join(' '))) return { kind: 'publish', title: '인터넷에 올리려고 해요' };
  for (const [n, re] of PUB) if (n.test(c) && re.test(al.join(' ')) && !(c === 'docker' && !/^push/.test(al[0] || ''))) return { kind: 'publish', title: '인터넷에 올리려고 해요' };
  if (/^(?:scp|sftp|ftp)$/.test(c) || (c === 'rsync' && a.some((x) => /^[^/\\]{2,}:/.test(x)))) return { kind: 'publish', title: '다른 컴퓨터로 파일을 보내려고 해요' };
  if (/^(?:curl|wget)$/.test(c) && al.some((x, i) => /^(?:-t|--upload-file|--post-file)$/.test(x) || (/^(?:-f|--form|-d|--data|--data-binary)$/.test(x) && a[i] !== '-f' && /@/.test(a[i + 1] || ''))) && !a.some((x) => /^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])/i.test(x))) return { kind: 'publish', title: '파일을 인터넷으로 보내려고 해요' };
  if (/^(?:format|diskpart|bcdedit|shutdown|restart-computer|stop-computer|clear-disk|format-volume)$/.test(c)) return { kind: 'system', title: '컴퓨터 설정이나 디스크를 건드리려고 해요' };
  if (c === 'reg' && /^(?:delete|add|import)$/.test(al[0] || '')) return { kind: 'system', title: '윈도우 설정(레지스트리)을 바꾸려고 해요' };
  if ((c === 'taskkill' && al.some((x) => /^\/+im$/.test(x))) || (/^(?:stop-process|spps|kill)$/.test(c) && al.some((x) => /^-(?:name|processname)$/.test(x))) || /^(?:pkill|killall)$/.test(c)) return { kind: 'system', title: '켜져 있는 프로그램을 이름으로 모두 끄려고 해요' };
  if (/^(?:psql|mysql|sqlite3|supabase|sqlcmd)$/.test(c)) return sqlRisk(low);
  if (/^(?:python3?|py|node|deno|bun)$/.test(c) && /(?:rmtree|rmsync|removesync|rimraf|\.rm\()/.test(low) && !REMAKE.test(low)) return { kind: 'delete', title: '프로그램으로 폴더를 지우려고 해요' };
  return null;
}
const sqlRisk = (s) => (/\b(?:drop\s+(?:table|database|schema)|truncate)\b/i.test(s) || /\bdelete\s+from\s+[\w."]+\s*(?:;|$|["'])/i.test(s)) ? { kind: 'data', title: '저장된 자료를 통째로 지우려고 해요' } : null;
function firstRisk(cmd, o) { for (const p of parts(cmd)) { const r = risky(p, o); if (r) return { ...r, part: p }; } return null; }

const MCP = [[/(?:^|_)(?:send|reply|forward)(?:_|$)|send_message|send_mail/i, 'publish', '메일이나 메시지를 보내려고 해요'], [/(?:^|[_-])(?:delete|remove|trash|purge|reset|drop)(?:[_-]|$)/i, 'delete', '바깥 서비스의 자료를 지우려고 해요'], [/(?:^|[_-])(?:publish|deploy|promote|share)(?:[_-]|$)/i, 'publish', '인터넷에 올리거나 나누려고 해요'], [/(?:^|[_-])(?:buy|purchase|pay|checkout)(?:[_-]|$)/i, 'pay', '돈이 드는 일을 하려고 해요']];
const FILE_TOOLS = /^(?:Read|Edit|Write|MultiEdit|NotebookEdit|NotebookRead)$/, SHELL = /^(?:Bash|PowerShell|Shell)$/;
export const EDIT_TOOLS = /^(?:Edit|Write|MultiEdit|NotebookEdit)$/;

/** 도구 하나 → 물어야 할 일이면 { group:'danger'|'secret', kind, title, detail, targets } 아니면 null */
export function judge(tool, input, { cwd, danger = true, secret = true, extra = [] } = {}) {
  const i = input || {};
  if (secret) {
    const seen = FILE_TOOLS.test(tool) ? [i.file_path || i.notebook_path || i.path] : /^(?:Grep|Glob)$/.test(tool) ? [i.path, i.glob, i.pattern].filter((x) => /[\\/.]|비밀/.test(x || '')) : SHELL.test(tool) ? words(i.command).flatMap((w) => [w, ...w.split(/[\s=<>;|&()'",]+/)]).map((w) => w.replace(/^@/, '')).filter((w) => w.length < 260 && (/[\\/.]/.test(w) || /^id_/.test(w))) : [];
    const hit = seen.find((x) => x && !/^https?:/i.test(x) && isSecretFile(x, extra)); if (hit) return { group: 'secret', kind: 'secret', title: '비밀 파일을 쓰려고 해요', detail: String(hit).slice(0, 300) };
  }
  if (!danger) return null;
  if (SHELL.test(tool)) { const r = firstRisk(i.command || '', { cwd }); return r && { group: 'danger', kind: r.kind, title: r.title, detail: String(r.part || i.command).slice(0, 600), targets: r.targets || [] }; }
  if (/^mcp__/.test(tool)) {
    const n = tool.split('__').slice(2).join('__') || tool; if (/execute_sql|apply_migration|run_query/i.test(n)) { const s = sqlRisk(String(i.query || i.sql || '')); return s && { group: 'danger', ...s, detail: String(i.query || i.sql).slice(0, 600), targets: [] }; }
    for (const [re, kind, title] of MCP) if (re.test(n)) return { group: 'danger', kind, title, detail: `${n}\n${Object.entries(i).slice(0, 6).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`.slice(0, 160)).join('\n')}`, targets: [] };
  }
  return null;
}
/** 지우려는 것에 파일이 몇 개 들었나(5천 개까지만 셈) */
export function countFiles(targets) {
  let n = 0, more = false; const st = [];
  for (const t of targets || []) { if (/[*?]/.test(t)) { const d = path.dirname(t), re = new RegExp('^' + path.basename(t).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i'); try { for (const e of fs.readdirSync(d, { withFileTypes: true })) if (re.test(e.name)) e.isDirectory() ? st.push(path.join(d, e.name)) : n++; } catch {} } else { try { const s = fs.lstatSync(t); if (s.isDirectory()) st.push(t); else n++; } catch {} } }
  while (st.length) { if (n > 5000) { more = true; break; } try { for (const e of fs.readdirSync(st.pop(), { withFileTypes: true })) if (e.isDirectory()) st.push(path.join(e.parentPath || e.path, e.name)); else n++; } catch {} }
  return { n, more };
}

const deny = (r) => ({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: r } });
const NO = '사용자가 이 일을 하지 말라고 했습니다. 다른 방법으로 돌아서 하지 마세요. 이 일 없이 할 수 있는 것을 계속하고, 꼭 필요하면 까닭을 쉬운 말로 알려 주세요.';
export class Guard {
  /** session(hook) = 훅이 온 대화 카드 · cfg() = { guardOn, secretMode:'ask'|'block'|'off', secretExtra } · onChange(id) = 물음이 생기거나 없어짐 */
  constructor({ stateDir, port, session, cfg, onChange = () => {}, onEdit = async () => {}, locks = () => [], onLock = () => {}, log = () => {}, maxMs = 2 * 3600000 }) {
    Object.assign(this, { stateDir, port, session, cfg, onChange, onEdit, locks, onLock, log, maxMs }); this.asks = new Map(); this.free = new Map();
    const f = path.join(stateDir, 'guard-key'); try { this.key = fs.readFileSync(f, 'utf8').trim(); } catch {}
    if (!/^[0-9a-f]{48}$/.test(this.key || '')) { this.key = crypto.randomBytes(24).toString('hex'); fs.mkdirSync(stateDir, { recursive: true }); fs.writeFileSync(f, this.key, { mode: 0o600 }); }
  }
  /** Claude 에 --settings 로 넘기는 파일(빠른 모드와 한 파일로) */
  settingsFile(fast) {
    const f = path.join(this.stateDir, fast ? 'claude-session-fast.json' : 'claude-session.json');
    const want = JSON.stringify({ ...(fast ? { fastMode: true } : {}), hooks: { PreToolUse: [{ matcher: '*', hooks: [{ type: 'http', url: `http://127.0.0.1:${this.port}/api/guard/hook`, headers: { 'x-iris-guard': this.key }, timeout: 86400 }] }] } }, null, 2) + '\n';
    try { if (fs.readFileSync(f, 'utf8') === want) return f; } catch {} fs.writeFileSync(f, want, 'utf8'); return f;
  }
  keyOk(k) { const a = Buffer.from(String(k || '')), b = Buffer.from(this.key); return a.length === b.length && crypto.timingSafeEqual(a, b); }
  list(id) { return [...this.asks.values()].filter((x) => x.id === id).map(({ done, timer, ...x }) => x); }
  /** 훅 한 번 → 돌려줄 답. gone(fn) = 그쪽이 먼저 끊으면 부를 것 */
  async hook(h, gone = () => {}) {
    const rec = this.session(h); if (!rec) return {};
    const tool = String(h.tool_name || ''), input = h.tool_input || {}, c = this.cfg() || {}, cwd = h.cwd || rec.cwd;
    if (rec.plan && /^(?:ExitPlanMode|Edit|Write|MultiEdit|NotebookEdit)$/.test(tool)) return deny('지금은 계획만 세우는 때입니다. 파일을 만들거나 고치지 말고, 계획을 답변 글에 번호 목록으로 적고 마치세요.');
    if (rec.practice?.from) { // 연습 폴더: 진짜 폴더는 읽기만
      const from = path.resolve(rec.practice.from).toLowerCase(), hit = EDIT_TOOLS.test(tool) ? path.resolve(cwd, winPath(input.file_path || input.notebook_path || '')).toLowerCase() : '';
      if (hit === from || hit.startsWith(from + path.sep)) return deny('지금은 연습 폴더에서 일하는 중입니다. 원래 폴더의 파일은 고치지 말고, 지금 작업 폴더에 있는 같은 파일을 고치세요.');
    }
    const lk = lockHit(tool, input, cwd, this.locks(rec.id)); // 건드리지 말 것(16차): 묻지 않고 막은 뒤 화면에 알린다
    if (lk) { this.log(`guard ${rec.id} lock`); this.onLock(rec.id, lk); return deny(`사용자가 「${path.basename(lk)}」을(를) 고치거나 지우지 못하게 잠가 두었습니다. 읽는 것은 됩니다. 다른 방법으로 돌아서 바꾸지 마세요. 이것 없이 할 수 있는 일을 계속하고, 꼭 바꿔야 하면 사용자에게 잠금을 풀어 달라고 말하세요.`); }
    const secret = c.secretMode !== 'off', j = judge(tool, input, { cwd, danger: c.guardOn !== false, secret, extra: c.secretExtra || [] });
    if (j?.group === 'secret' && c.secretMode === 'block') { this.log(`guard ${rec.id} secret blocked`); return deny('사용자가 이 비밀 파일을 열지 못하게 해 두었습니다. 내용을 알아내려 하지 말고, 필요하면 사용자에게 말하세요.'); }
    if (j && !this.free.get(rec.id)?.has(j.kind)) {
      const n = j.kind === 'delete' && j.targets?.length ? countFiles(j.targets) : null;
      const yes = await this.#ask(rec, { ...j, tool, count: n?.n ?? null, countMore: !!n?.more }, gone);
      if (yes !== true) return deny(yes === 'late' ? '사용자가 오래 답하지 않아 이 일은 하지 않았습니다. 다른 방법으로 돌아서 하지 말고, 여기까지 한 것과 남은 일을 알려 주세요.' : NO);
    }
    if (EDIT_TOOLS.test(tool)) { try { await this.onEdit(rec.id, path.resolve(cwd, winPath(input.file_path || input.notebook_path || ''))); } catch {} }
    return {};
  }
  #ask(rec, q, gone) {
    return new Promise((res) => {
      const k = crypto.randomUUID(), done = (v) => { if (!this.asks.delete(k)) return; clearTimeout(x.timer); this.log(`guard ${rec.id} ${q.kind} → ${v === true ? 'yes' : v || 'no'}`); this.onChange(rec.id); res(v); };
      const x = { k, id: rec.id, group: q.group, kind: q.kind, title: q.title, detail: q.detail, targets: (q.targets || []).slice(0, 5), count: q.count, countMore: q.countMore, at: Date.now(), done, timer: setTimeout(() => done('late'), this.maxMs) }; x.timer.unref?.();
      this.asks.set(k, x); gone(() => done('gone')); this.log(`guard ${rec.id} ask ${q.kind}`); this.onChange(rec.id);
    });
  }
  /** how: once | always(이 대화에서 같은 종류는 계속) | no */
  answer(id, k, how) { const x = this.asks.get(k); if (!x || x.id !== id) return false; if (how === 'always') { (this.free.get(id) || this.free.set(id, new Set()).get(id)).add(x.kind); for (const y of [...this.asks.values()]) if (y.id === id && y.kind === x.kind) y.done(true); return true; } x.done(how === 'once'); return true; }
  drop(id) { for (const x of [...this.asks.values()]) if (x.id === id) x.done('gone'); }
  forget(id) { this.drop(id); this.free.delete(id); }
}
