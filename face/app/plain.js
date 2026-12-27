// IRIS-Face · P18 17차(2026-12-27)
/* 쉬운 말: AI 가 한 일 한 줄(11번) · 오류 풀이(28번) · 실패 알아보기(10번). 화면과 데몬(daemon/watch.mjs)이 함께 쓴다 — DOM 을 만지지 않는다.
   모르는 오류를 아는 척하지 않는다: error() 는 아는 모양일 때만 값을 주고, 원래 글은 늘 함께 볼 수 있게 화면이 붙인다. */
globalThis.Plain = (() => {
  const KO = /[가-힣]/, base = (p) => String(p || '').replace(/["'\s]+$/, '').split(/[\\/]/).filter(Boolean).pop() || '', cut = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
  /** 받침에 따라 을/를·이/가. 한글이 아니면 '을(를)' 대신 읽기 무난한 쪽 */
  const has = (w) => { const c = String(w).replace(/[^0-9A-Za-z가-힣]+$/, '').slice(-1); if (/[가-힣]/.test(c)) return (c.charCodeAt(0) - 0xac00) % 28 > 0; if (/\d/.test(c)) return /[013678]/.test(c); return /[lmnrLMNR]/.test(c); };
  const obj = (w) => `${w}${has(w) ? '을' : '를'}`;

  // ---------- 오류 ----------
  // [모양, 무슨 일, 할 일]
  const ERR = [
    [/output blocked by content filtering/i, 'AI 회사의 안전 규칙에 걸려 답이 막혔어요.', '다른 말로 바꿔 부탁해 보세요.'],
    [/hit your weekly limit|weekly limit reached/i, '이번 주에 쓸 수 있는 양을 다 썼어요.', '다시 차면 이어 할 수 있어요.'],
    [/hit your (?:5-hour|session|usage) limit|usage limit (?:reached|exceeded)|usage_limit/i, '지금 쓸 수 있는 양을 다 썼어요.', '다시 차면 이어 할 수 있어요.'],
    [/overloaded|\b529\b|at capacity/i, 'AI 회사 서버가 붐벼요.', '잠시 뒤에 다시 보내면 돼요.'],
    [/rate.?limit|too many requests|\b429\b/i, '짧은 시간에 너무 많이 물어봤어요.', '잠시 쉬었다가 다시 하면 돼요.'],
    [/prompt is too long|context (?:length|window)|maximum context/i, '대화가 너무 길어서 AI가 다 읽지 못해요.', '새 대화를 열어 이어 가 보세요.'],
    [/oauth token|please run \/login|invalid (?:api key|authentication)|authentication_error|not logged in|login expired|\b401\b/i, 'AI 계정 로그인이 풀렸어요.', '설정의 「인증」에서 다시 로그인해 주세요.'],
    [/credit balance|insufficient_quota|billing/i, 'AI 계정에 남은 금액이 없어요.', '계정의 결제 상태를 확인해 주세요.'],
    [/internal server error|api error:? 5\d\d|\b50[0234]\b.*(?:api|server|gateway)|api_error/i, 'AI 회사 서버에 잠깐 문제가 생겼어요.', '잠시 뒤에 다시 보내면 돼요.'],
    [/unable to connect to api|connection error|fetch failed|socket hang up|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|network (?:error|is unreachable)|could not resolve host/i, '인터넷 연결이 잠깐 끊겼어요.', ''],
    [/this call has not run, because a message/i, '새 부탁이 먼저 와서 이 일은 건너뛰었어요.', ''],
    [/tool call skipped|your task was stopped/i, '멈춰서 이 일은 하지 않았어요.', ''],
    [/user doesn't want to proceed|tool use was rejected|rejected by user/i, '허락하지 않아서 하지 않았어요.', ''],
    [/permission for this (?:command|action) was denied|denied by the claude code|blocked by .*hook|PreToolUse:.*hook/i, '안전장치가 막아서 하지 않았어요.', ''],
    [/file has not been read yet/i, '고치기 전에 파일을 먼저 읽어야 했어요.', ''],
    [/modified since (?:read|it was)/i, '그사이 파일이 바뀌어서 다시 읽어야 해요.', ''],
    [/string to replace not found|string not found in file|failed to find (?:expected|context)/i, '고칠 자리를 찾지 못했어요.', ''],
    [/old_string and new_string are exactly the same|no changes to make/i, '바꿀 것이 없었어요.', ''],
    [/too long to hand to the shell/i, '명령이 너무 길어서 나눠 해야 해요.', ''],
    [/EADDRINUSE|address already in use/i, '쓰려는 자리(포트)를 다른 프로그램이 쓰고 있어요.', ''],
    [/ECONNREFUSED|connection refused|cannot connect to/i, '연결할 프로그램이 켜져 있지 않아요.', ''],
    [/ENOSPC|no space left|not enough space|디스크 공간/i, '디스크에 빈자리가 없어요.', '쓰지 않는 파일을 지워 자리를 만들어 주세요.'],
    [/EBUSY|being used by another process|다른 프로세스가 (?:파일을 )?사용/i, '다른 프로그램이 그 파일을 열어 두고 있어요.', '열려 있는 문서가 있으면 닫아 주세요.'],
    [/EACCES|EPERM|permission denied|access (?:is )?denied|액세스가 거부/i, '이 파일이나 폴더를 바꿀 권한이 없어요.', ''],
    [/command not found|is not recognized|CommandNotFoundException|is not installed|not found in PATH/i, '필요한 프로그램이 이 컴퓨터에 없어요.', ''],
    [/cannot find module|ModuleNotFoundError|no module named|ERR_MODULE_NOT_FOUND/i, '필요한 부품이 아직 없어요.', ''],
    [/ENOENT|no such file|does not exist|cannot access|cannot find (?:path|the (?:path|file))|경로를 찾을 수 없/i, '파일이나 폴더를 찾지 못했어요.', ''],
    [/out of memory|heap limit|ENOMEM/i, '메모리가 모자라요.', '다른 프로그램을 몇 개 닫아 주세요.'],
    [/timed? ?out|TimeoutError|did not complete within/i, '시간이 너무 오래 걸려서 그만뒀어요.', ''],
    [/SyntaxError|unexpected (?:token|EOF|end of)|parse ?error/i, '명령이나 코드에 틀린 글자가 있었어요.', ''],
    [/certificate|CERT_|SSL/i, '안전한 연결을 확인하지 못했어요.', '컴퓨터 날짜와 시간이 맞는지 봐 주세요.'],
  ];
  /** 오류 글 → { t, s } 또는 null(모르는 모양). 긴 글은 앞과 끝만 본다 */
  function error(text) { const s = String(text || ''), v = s.length > 4000 ? s.slice(0, 2000) + '\n' + s.slice(-2000) : s; for (const [re, t, h] of ERR) if (re.test(v)) return { t, s: h }; return null; }
  /** 도구 결과가 실패인가 — Claude 는 표시가 있고, Codex 는 끝난 번호로 안다. 모르면 false */
  const failed = (it) => it.error === true || /^(?:Exit code:? |Process exited with code )[1-9-]/m.test(String(it.text || '').slice(0, 400)) || /^\s*\{?"?exit_code"?\s*[:=]\s*[1-9]/m.test(String(it.text || '').slice(0, 200));

  // ---------- 한 일 ----------
  /** 감싼 명령 벗기기: Codex exec 의 tools.exec_command({cmd:"…"}), bash -lc "…", cd … && */
  function command(it) {
    let s = String(it.detail || ''); const m = /(?:cmd|command)["']?\s*:\s*(?:\[[^\]]*?,\s*)?(["'`])((?:\\.|(?!\1)[\s\S])*)/.exec(s); if (m && /^(exec|js)$/i.test(it.name || '')) s = m[2].replace(/\\n/g, '\n').replace(/\\(["'`\\])/g, '$1');
    s = s.replace(/^\s*(?:"?[^\s"]*(?:bash|sh|pwsh|powershell)(?:\.exe)?"?)\s+-(?:lc|c|Command|NoProfile -Command)\s+/i, '').replace(/^(["'])([\s\S]*)\1$/, '$2');
    for (let i = 0; i < 6; i++) { const n = s.replace(/^\s*(?:cd\s+(?:"[^"]*"|'[^']*'|[^\s;&]+)\s*(?:&&|;|\n)|[A-Za-z_]\w*=(?:"[^"]*"|'[^']*'|[^\s;]*)\s*(?:;|\s)|set\s+-\w+\s*(?:;|\n)|#[^\n]*\n)\s*/, ''); if (n === s) break; s = n; } return s.trim();
  }
  const RUN = [
    [/^(?:cat|head|tail|less|type|Get-Content|sed\s+-n)\b/i, 'read', '파일 내용을 읽었어요'], [/^(?:ls|dir|tree|Get-ChildItem|pwd|stat|wc|du)\b/i, 'read', '폴더 안을 살폈어요'], [/^(?:grep|rg|find|findstr|Select-String|git\s+grep)\b/i, 'read', '파일에서 찾아봤어요'],
    [/^git\s+(?:status|diff|log|show|branch|blame)\b/i, 'read', '바뀐 기록을 살폈어요'], [/^git\s+commit\b/i, 'run', '바뀐 것을 기록으로 남겼어요'], [/^git\s+push\b/i, 'web', '바뀐 것을 인터넷 저장소에 올렸어요'], [/^git\s+(?:clone|pull|fetch)\b/i, 'web', '인터넷 저장소에서 받아 왔어요'],
    [/^(?:npm|pnpm|yarn|bun)\s+(?:i|ci|install|add)\b|^(?:pip3?|uv|python3?\s+-m\s+pip)\s+(?:pip\s+)?install\b|^(?:winget|choco|brew)\s+install\b/i, 'web', '필요한 부품을 받았어요'], [/^(?:curl|wget|Invoke-WebRequest|iwr|Invoke-RestMethod)\b/i, 'web', '인터넷에서 가져왔어요'],
    [/^(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?(?:test|verify)|^(?:pytest|jest|vitest|node\s+--test|cargo\s+test|go\s+test)\b/i, 'run', '시험을 돌렸어요'], [/^(?:npm|pnpm|yarn|bun)\s+run\s+build|^(?:tsc|vite\s+build|make|cargo\s+build)\b/i, 'run', '완성본을 만들었어요'],
    [/^(?:rm|del|Remove-Item|rmdir)\b/i, 'edit', '파일을 지웠어요'], [/^(?:mv|move|Move-Item|ren|Rename-Item)\b/i, 'edit', '파일을 옮겼어요'], [/^(?:cp|copy|Copy-Item|xcopy|robocopy)\b/i, 'edit', '파일을 복사했어요'], [/^(?:mkdir|md|New-Item)\b/i, 'edit', '새 폴더나 파일을 만들었어요'], [/^(?:sed\s+-i|tee)\b/i, 'edit', '파일을 고쳤어요'],
    [/^(?:sleep|Start-Sleep|timeout)\b/i, 'run', '잠깐 기다렸어요'], [/^(?:taskkill|kill|pkill|Stop-Process)\b/i, 'run', '켜 둔 프로그램을 껐어요'],
  ];
  /** 도구 하나 → { kind: read|edit|run|web|etc, text, raw } */
  function step(it) {
    const n = String(it.name || ''), d = String(it.detail || ''), f = base(it.files?.[0] || d), raw = `${n}${d ? ' ' + d : ''}`, r = (kind, text) => ({ kind, text, raw });
    if (it.kind === 'subagent') return r('etc', it.detail ? `보조 AI에게 맡겼어요: ${cut(it.detail, 60)}` : '보조 AI에게 일을 맡겼어요');
    if (/^(Bash|PowerShell|shell|shell_command|exec|exec_command|local_shell|run_command|run_shell_command)$/i.test(n)) {
      if (/apply_patch/.test(d) || it.files?.length) return r('edit', it.files?.length ? `${cut(f, 50)}${it.files.length > 1 ? ` 외 ${it.files.length - 1}개를` : has(f) ? '을' : '를'} 고쳤어요` : '파일을 고쳤어요');
      const c = command(it), k = RUN.find(([re]) => re.test(c)), kind = k ? k[1] : 'run'; if (it.desc && KO.test(it.desc)) return r(kind, cut(it.desc, 90)); if (k) return r(kind, k[2]);
      const w = /^(?:&\s*)?"?([^\s"|;&<>()]+)"?(?:\s+("[^"]+"|[^\s|;&<>]+))?/.exec(c), p = w ? base(w[1]).replace(/\.(exe|cmd|bat|ps1)$/i, '') : ''; const s = w?.[2] && /\.(m?js|cjs|ts|py|ps1|sh|bat|cmd)"?$/i.test(w[2]) ? base(w[2].replace(/"/g, '')) : '';
      return r('run', s ? `${obj(cut(s, 50))} 실행했어요` : p && /^[\w.-]{2,30}$/.test(p) ? `${p} 명령을 실행했어요` : '명령을 실행했어요');
    }
    if (/^(Read|read_file|view_file|view_file_outline|view|NotebookRead)$/i.test(n)) return r('read', f ? `${obj(cut(f, 60))} 읽었어요` : '파일을 읽었어요');
    if (/^(Glob|LS|list_dir|list_directory|find_by_name)$/i.test(n)) return r('read', '파일 이름을 찾아봤어요'); if (/^(Grep|grep_search|codebase_search|search_file_content)$/i.test(n)) return r('read', '파일 안의 글을 찾아봤어요');
    if (/^(Write|write_to_file|write_file|create_file|Create)$/i.test(n)) return r('edit', f ? `${obj(cut(f, 60))} 썼어요` : '파일을 썼어요');
    if (it.files?.length || /^(Edit|MultiEdit|NotebookEdit|Update|apply_patch|edit_file|replace_file_content|multi_replace_file_content)$/i.test(n)) return r('edit', f ? `${cut(f, 60)}${it.files?.length > 1 ? ` 외 ${it.files.length - 1}개를` : has(f) ? '을' : '를'} 고쳤어요` : '파일을 고쳤어요');
    if (/^(WebSearch|web_search|search_web|google_web_search)$/i.test(n)) return r('web', d ? `인터넷에서 「${cut(d, 50)}」 찾아봤어요` : '인터넷에서 찾아봤어요');
    if (/^(WebFetch|read_url_content|web_fetch|open_page)$/i.test(n)) { const h = /https?:\/\/([^/\s]+)/.exec(d); return r('web', h ? `${h[1]} 페이지를 읽었어요` : '인터넷 페이지를 읽었어요'); }
    if (/chrome|browser|playwright/i.test(n)) return r('web', '인터넷 창을 살펴봤어요');
    if (/^(TodoWrite|TaskCreate|TaskUpdate|TaskList|TaskGet|update_plan)$/i.test(n)) return r('etc', '할 일 목록을 정리했어요'); if (/^(Skill|ToolSearch)$/i.test(n)) return r('etc', '필요한 도구를 꺼냈어요'); if (/^(TaskStop|KillShell)$/i.test(n)) return r('run', '돌던 일을 멈췄어요'); if (/^(Monitor|TaskOutput|BashOutput)$/i.test(n)) return r('run', '돌고 있는 일을 지켜봤어요');
    const m = /^mcp__(.+?)__(.+)$/.exec(n); return r('etc', m ? `${cut(m[1].replace(/^plugin_|^claude_ai_/, '').replace(/[_-]+/g, ' '), 30)} 도구를 썼어요` : n ? `${cut(n, 30)} 도구를 썼어요` : '도구를 썼어요');
  }
  /** 지금 하는 중인 말로: 읽었어요 → 읽고 있어요 */
  const NOW = [['읽었어요', '읽고 있어요'], ['고쳤어요', '고치고 있어요'], ['썼어요', '쓰고 있어요'], ['찾아봤어요', '찾고 있어요'], ['살폈어요', '살피고 있어요'], ['살펴봤어요', '살펴보고 있어요'], ['실행했어요', '실행하고 있어요'], ['돌렸어요', '돌리고 있어요'], ['받았어요', '받고 있어요'], ['만들었어요', '만들고 있어요'], ['가져왔어요', '가져오고 있어요'], ['받아 왔어요', '받아 오고 있어요'], ['올렸어요', '올리고 있어요'], ['남겼어요', '남기고 있어요'], ['지웠어요', '지우고 있어요'], ['옮겼어요', '옮기고 있어요'], ['복사했어요', '복사하고 있어요'], ['기다렸어요', '기다리고 있어요'], ['껐어요', '끄고 있어요'], ['멈췄어요', '멈추고 있어요'], ['지켜봤어요', '지켜보고 있어요'], ['정리했어요', '정리하고 있어요'], ['꺼냈어요', '꺼내고 있어요'], ['맡겼어요', '맡겨 두고 있어요']];
  const doing = (t) => { for (const [a, b] of NOW) if (t.endsWith(a)) return t.slice(0, -a.length) + b; return t; };
  const dur = (ms) => { const s = Math.max(0, Math.round(ms / 1000)), m = Math.floor(s / 60), h = Math.floor(m / 60); return s < 60 ? `${s}초` : h ? `${h}시간${m % 60 ? ` ${m % 60}분` : ''}` : `${m}분${m < 10 && s % 60 ? ` ${s % 60}초` : ''}`; };
  return { error, failed, step, doing, command, dur, cut };
})();
