// IRIS-Face · P18 16차 38번(2026-12-27)
// locks.mjs — 「건드리지 말 것」으로 잠근 파일·폴더를 AI 가 고치거나 지우려는 것인지 판단. 읽기는 막지 않는다.
//   명령은 글자를 보고 판단하므로 프로그램 안에서 바꾸는 것은 알 수 없다 → 답이 끝난 뒤 바뀐 파일에서 한 번 더 찾아 알린다(turns.mjs).
import path from 'node:path';
import { words, parts } from './guard.mjs';
const win = (w) => String(w).replace(/^\/([A-Za-z])(?=\/|$)/, '$1:'), low = (p) => path.resolve(p).toLowerCase();
const within = (dir, f) => f === dir || f.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep);
/** f 를 품은 잠근 것 */
export function lockOf(f, locks) { const x = low(f); return (locks || []).find((l) => within(low(l), x)) || null; }

const READ = /^(?:ls|dir|cat|type|head|tail|less|more|grep|egrep|rg|findstr|select-string|sls|wc|stat|file|diff|cmp|fc|echo|printf|write-output|write-host|test|\[|pwd|du|tree|md5sum|sha1sum|sha256sum|certutil|get-content|gc|get-childitem|gci|get-item|gi|get-filehash|test-path|resolve-path|measure-object|start|explorer|open|sort|uniq|cut|awk|jq|strings|xxd|od|base64|which|where)$/i;
const COPY = /^(?:cp|copy|copy-item|cpi|xcopy|robocopy|rsync|ln)$/i, WIDE = /^(?:rm|del|erase|rmdir|rd|remove-item|ri|mv|move|move-item|mi|ren|rename|rename-item|rni)$/i;
const GIT_READ = /^(?:status|log|diff|show|add|commit|blame|ls-files|branch|push|fetch|rev-parse|remote|config|tag)$/, GIT_ALL = /^(?:reset|clean|checkout|restore|switch|stash|pull|merge|rebase)$/;

/** 명령 하나가 건드리는 잠근 것(없으면 null) */
export function lockInCommand(cmd, cwd, locks) {
  if (!locks?.length) return null; let at = cwd;
  for (const p of parts(cmd)) {
    let ws = words(p); while (ws.length && (/^[A-Za-z_]\w*=/.test(ws[0]) || /^(?:sudo|env|command|time|nohup|\(|\{|then|do|else)$/i.test(ws[0]))) ws = ws.slice(1); if (!ws.length) continue;
    const c = path.win32.basename(win(ws[0])).replace(/\.(?:exe|cmd|bat|ps1)$/i, '').toLowerCase(), a = ws.slice(1), abs = (w) => path.resolve(at, win(w));
    if (/^(?:cd|chdir|set-location|sl|pushd)$/.test(c)) { const to = a.find((x) => !/^(?:-|\/d$)/i.test(x)); if (to) at = abs(to); continue; }
    if (/^(?:bash|sh|zsh|cmd|powershell|pwsh)$/.test(c)) { const i = a.findIndex((x) => /^(?:-l?c|\/c|\/k|-command)$/i.test(x)); if (i >= 0) { const r = lockInCommand(a.slice(i + 1).join(' '), at, locks); if (r) return r; continue; } }
    for (const m of p.replace(/\d?>&\d/g, '').matchAll(/>>?\s*("[^"]+"|'[^']+'|[^\s"'<>|&]+)/g)) { const h = lockOf(abs(m[1].replace(/^["']|["']$/g, '')), locks); if (h) return h; } // 덮어쓰거나 이어 쓰기
    if (READ.test(c) || (c === 'sed' && !a.some((x) => /^(?:-[a-z]*i|--in-place)/i.test(x))) || (c === 'find' && !/\s-delete\b|-exec/.test(p))) continue;
    if (c === 'git') { const s = a.find((x, i) => !x.startsWith('-') && !/^-C$/.test(a[i - 1] || '')) || ''; if (GIT_READ.test(s)) continue; if (GIT_ALL.test(s) && (s !== 'stash' || !/\b(?:list|show)\b/.test(p)) && (/--hard|\s\.(?:\s|$)|:\//.test(p) || /^(?:clean|stash)$/.test(s))) { const h = locks.find((l) => within(low(at), low(l))); if (h) return h; } }
    let t = a.filter((x) => !/^-/.test(x) && !/^\/[a-z]{1,2}$/i.test(x)); if (COPY.test(c)) { const i = a.findIndex((x) => /^-dest/i.test(x)); t = i >= 0 ? [a[i + 1] || ''] : t.slice(-1); }
    for (const w of t) {
      if (/[*?]/.test(w)) { const d = low(abs(w.replace(/[\\/]?[^\\/]*[*?].*$/, '') || '.')), re = new RegExp('^' + path.basename(w).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i'), h = locks.find((l) => within(low(l), d) || (path.dirname(low(l)) === d && re.test(path.basename(l)))); if (h) return h; continue; }
      const h = w && lockOf(abs(w), locks); if (h) return h;
      if (w && WIDE.test(c)) { const u = locks.find((l) => within(low(abs(w)), low(l))); if (u) return u; } // 잠근 것을 품은 폴더째
    }
    if (!COPY.test(c)) { const s = p.replace(/\\\\/g, '\\').replace(/\//g, '\\').toLowerCase(), h = locks.find((l) => s.includes(low(l))); if (h) return h; } // 프로그램 글 속의 주소
  }
  return null;
}
/** 도구 하나가 건드리는 잠근 것 */
export function lockHit(tool, input, cwd, locks) {
  if (!locks?.length) return null; const i = input || {};
  if (/^(?:Edit|Write|MultiEdit|NotebookEdit)$/.test(tool)) { const f = i.file_path || i.notebook_path; return f ? lockOf(path.resolve(cwd, win(f)), locks) : null; }
  return /^(?:Bash|PowerShell|Shell)$/.test(tool) ? lockInCommand(i.command || '', cwd, locks) : null;
}
