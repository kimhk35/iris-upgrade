// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
// backuprun.mjs — 자동 백업 묶음 하나 만들기(자식 프로세스). 기록이 크면 압축·잠금에 몇십 초 걸려 데몬이 멈추지 않게 따로 돈다.
// 일감(암호 포함)은 표준 입력으로만 받는다 — 명령줄·파일·로그에 남기지 않는다.
import { makePack } from './migrate.mjs';
const chunks = []; for await (const c of process.stdin) chunks.push(c);
try { const r = makePack(JSON.parse(Buffer.concat(chunks).toString('utf8'))); process.stdout.write(JSON.stringify({ ok: true, name: r.name, count: r.count })); }
catch (e) { process.stdout.write(JSON.stringify({ ok: false, code: e.code || '', error: e.message })); }
