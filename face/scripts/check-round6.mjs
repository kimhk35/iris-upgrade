// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
// 고도화 6차 검사(P18 2026-12-16): 2 자동 백업  4 화면(시험 데몬 3459 + 헤드리스 Edge). 학생 명단·여러 파일 맡기기는 2026-12-17 뺐다(사용자: 업무 기능은 넣지 않는다).
// 이름은 모두 지어낸 것. 진짜 AI·바깥 전송 0.   npm run verify:round6
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { AutoBackup, slots, packName } from '../daemon/autobackup.mjs';
import { zipRead, zipWrite } from '../daemon/zip.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0; const ok = (c, n) => { if (c) { pass++; console.log(`PASS ${n}`); } else { fail++; console.log(`FAIL ${n}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iris-r6-')), rm = (d) => { try { fs.rmSync(d, { recursive: true, force: true }); } catch {} };
const plain = { lock: (s) => Buffer.from(s).toString('base64'), open: (s) => Buffer.from(s, 'base64').toString() }, thrown = (f) => { try { f(); return ''; } catch (e) { return e.message; } };

// 2) 자동 백업
{
  const root = path.join(tmp, 'root'), state = path.join(tmp, 'state'), usb = path.join(tmp, 'usb'); for (const d of [path.join(root, 'R01-교사(T)'), state, usb]) fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(state, 'settings.json'), '{"theme":"indigo"}'); fs.writeFileSync(path.join(state, 'roster.json'), 'SECRET'); fs.writeFileSync(path.join(root, 'R01-교사(T)', '작업.hwpx'), 'WORK');
  let now = new Date(2026, 11, 16, 14, 0).getTime(); const s = slots({ day: 5, time: '16:00' }, now); ok(new Date(s.last).getDate() === 11 && new Date(s.next).getDate() === 18, '2 지난·다음 예정');
  const sent = [], dir = path.join(usb, 'IRIS 백업'), mk = (o = {}) => new AutoBackup({ file: path.join(state, 'backup.json'), crypt: plain, now: () => now, letters: '', broadcast: (x) => sent.push(x), listPlaces: () => [{ kind: 'drive', dir, label: 'U' }], job: () => ({ root, stateDir: state, sessions: [] }), ...o }); let b = mk(); const cfg = { on: true, day: 5, time: '16:00', dir, keep: 4, password: '열두글자쯤되는암호' };
  ok(/암호/.test(thrown(() => b.save({ ...cfg, password: '' }))) && /8글자/.test(thrown(() => b.save({ ...cfg, password: '짧음' }))) && /저장할 곳/.test(thrown(() => b.save({ ...cfg, dir: 'C:\\Windows' }))), '2 암호·자리 확인'); b.save(cfg);
  ok(!/열두글자/.test(fs.readFileSync(path.join(state, 'backup.json'), 'utf8')), '2 설정 파일에 암호가 그대로 없음'); await b.tick(); ok(!b.info().list.length, '2 켠 직후 지난 예정을 하지 않음');
  now = new Date(2026, 11, 18, 16, 1).getTime(); await b.tick(); ok(b.info().list.length === 1 && b.info().lastAt === now && !fs.readdirSync(dir).some((n) => n.endsWith('.part')), '2 예정이 되면 백업(진짜 자식 프로세스)'); await b.tick(); ok(b.info().list.length === 1, '2 한 번만');
  const { openPack } = await import('../daemon/migrate.mjs'); const zip = openPack(b.read(b.info().list[0].name), cfg.password), names = zipRead(zip).map((e) => e.name).join(); ok(/settings\.json/.test(names) && !/roster|작업/.test(names) && /암호가 다르거나/.test(thrown(() => openPack(b.read(b.info().list[0].name), '틀린암호입니다'))), '2 암호로 열리고 명단·작업 파일은 없음');
  fs.renameSync(dir, `${dir}-x`); now += 7 * 86400_000; b = mk(); await b.tick(); await b.tick(); ok(b.info().missing && sent.filter((x) => x.note === 'missing').length === 1, '2 USB 가 없으면 한 번만 알리고 기다림'); fs.renameSync(`${dir}-x`, dir); await b.tick(); ok(b.info().list.length === 2 && !b.info().lastError, '2 다시 꽂으면 이어서(껐다 켠 뒤에도)');
  fs.writeFileSync(path.join(dir, 'IRIS 자동 백업 2020-01-01 000000.irispack'), '남의 것'); fs.writeFileSync(path.join(dir, '내 사진.jpg'), 'x'); for (let i = 0; i < 4; i++) { now += 1000; await b.go(); } const left = fs.readdirSync(dir); ok(left.includes('내 사진.jpg') && left.includes('IRIS 자동 백업 2020-01-01 000000.irispack') && left.filter((n) => n.endsWith('.irispack')).length === 5, '2 내가 만든 것만 4개 남기고 지움');
  ok(/찾을 수 없어요/.test(thrown(() => b.read('..\\..\\settings.json'))), '2 다른 파일은 읽지 않음'); fs.writeFileSync(path.join(dir, '.iris-backup'), 'other'); ok(b.info().missing, '2 다른 USB 는 알아봄'); fs.rmSync(path.join(dir, '.iris-backup')); now += 40 * 86400_000; ok(b.info().old, '2 한 달 넘게 못 하면 알림');
  const bad = mk({ run: async () => ({ ok: false, code: 'ENOSPC', error: 'x' }) }); bad.c.mark = 'm'; fs.writeFileSync(path.join(dir, '.iris-backup'), 'm'); ok(/가득/.test(await bad.go().catch((e) => e.message)) && /가득/.test(bad.info().lastError), '2 가득 차면 까닭'); ok(packName(new Date(2026, 0, 2, 3, 4, 5)) === 'IRIS 자동 백업 2026-01-02 030405.irispack', '2 묶음 이름');
}

// 4) 화면
const req = createRequire(import.meta.url); let pw = null; for (const c of [process.env.PLAYWRIGHT_CORE, 'playwright', 'playwright-core'].filter(Boolean)) { try { pw = req(c); break; } catch {} }
if (!pw?.chromium) console.log('SKIP 4 화면(playwright 없음)');
else {
  const st = path.join(tmp, 'st'), mods = path.join(tmp, 'md'), W = path.join(tmp, '2학기 독서'), dl = path.join(tmp, 'dl4'), usb = path.join(tmp, 'usb4', 'IRIS 백업'), rec = path.join(tmp, 'rec.jsonl'); for (const d of [st, mods, W, path.dirname(usb)]) fs.mkdirSync(d, { recursive: true });
  const now = new Date().toISOString(); fs.writeFileSync(rec, [{ type: 'user', uuid: 'u', timestamp: now, message: { role: 'user', content: '여행 글을 다듬어 줘' } }, { type: 'assistant', uuid: 'a', timestamp: now, message: { id: 'm', role: 'assistant', model: 'claude', content: [{ type: 'text', text: '**바다**가 보이는 길로 다듬었어요.' }], stop_reason: 'end_turn' } }].map((x) => JSON.stringify(x)).join('\n') + '\n');
  fs.writeFileSync(path.join(st, 'sessions.json'), JSON.stringify([{ id: 'sa', agent: 'claude', model: 'opus', modelLabel: 'Opus', effort: 'high', cwd: W, title: '바다 여행 계획', titleSource: 'user', status: 'exited', sessionId: '00000000-0000-4000-8000-000000000001', recordPath: rec, createdAt: now, pid: 0 }])); fs.writeFileSync(path.join(st, 'tutorial.json'), JSON.stringify({ doneAt: now, skipped: true, count: 1, step: 'd1' })); fs.writeFileSync(path.join(st, 'settings.json'), JSON.stringify({ intro: false, updatedAt: now, voice: { preload: false } }));
  const d = spawn(process.execPath, [path.join(ROOT, 'daemon', 'server.mjs')], { cwd: ROOT, stdio: 'ignore', windowsHide: true, env: { ...process.env, IRIS_FACE_PORT: '3459', IRIS_FACE_STATE: st, IRIS_FACE_MODULES: mods, IRIS_FACE_AUTO_RESUME: '0', IRIS_FACE_UPDATE_CHECK: '0', IRIS_FACE_GEMINI_USAGE: '0', IRIS_FACE_SCHEDULE: '0', IRIS_FACE_EXPORT_DIR: dl, IRIS_FACE_BACKUP_PLACE: usb } });
  const cap = process.env.IRIS_CAPTURE_DIR; let b = null, p = null;
  try {
    let on = false; for (let i = 0; i < 80 && !on; i++) { await sleep(250); try { on = (await fetch('http://127.0.0.1:3459/api/health')).ok; } catch {} } ok(on, '4 시험 데몬(3459)');
    b = await pw.chromium.launch(process.env.PLAYWRIGHT_CORE ? { channel: 'msedge' } : {}); p = await (await b.newContext({ viewport: { width: 1360, height: 860 } })).newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    const shot = async (n) => { if (cap) { await p.waitForTimeout(350); await p.screenshot({ path: path.join(cap, `r6-${n}.png`) }); } }, txt = (s) => p.locator(s).textContent(), T = '#composer-text'; let sent = []; await p.route('**/api/sessions/sa/send', (r) => { sent.push(JSON.parse(r.request().postData()).text); return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); });
    await p.addInitScript((v) => localStorage.setItem('iris.release.seen', v), JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).iris.release); await p.goto('http://127.0.0.1:3459/'); await p.waitForSelector('#session-list .srow'); await p.waitForTimeout(1500);
    // 백업
    await p.evaluate(() => Settings.show('move')); await p.waitForSelector('#bk-dir option', { state: 'attached' }); await p.check('#bk-on'); await p.fill('#bk-pw1', '시험용암호여덟자'); await p.fill('#bk-pw2', '시험용암호여덟자'); await p.click('#bk-save'); await p.waitForSelector('#dlg:not([hidden])'); ok(/종이에 적어/.test(await txt('#dlg-msg')), '4 백업 저장'); await p.click('#dlg-ok'); await p.waitForTimeout(300); await p.click('#bk-now'); await p.waitForSelector('#dlg:not([hidden])', { timeout: 30000 }); ok(/백업했어요[\s\S]*대화 1개/.test(await txt('#dlg-msg')), '4 지금 백업하기'); await p.click('#dlg-ok'); await p.waitForSelector('[data-bk]'); await shot('backup');
    await p.click('[data-bk]'); await p.fill('#bk-open-pw', '시험용암호여덟자'); await p.click('#dlg-ok'); await p.waitForFunction(() => /되살렸어요/.test(document.querySelector('#dlg-msg').textContent), null, { timeout: 20000 }); ok(/이미 있던 것 1개/.test(await txt('#dlg-msg')), '4 되살리기 · 있던 대화는 그대로'); await p.click('#dlg-ok');
    fs.renameSync(usb, `${usb}-x`); await p.evaluate(() => Settings.show('move')); await p.waitForFunction(() => /보이지 않아요/.test(document.querySelector('#bk-state').textContent)); ok(true, '4 USB 가 빠지면 안내'); await shot('backup-gone'); ok(!errs.length, `4 화면 오류 없음 ${errs.join(' / ')}`);
  } catch (e) { ok(false, `4 화면 시험 중단: ${e.message.split('\n').slice(0, 4).join(' ')}`); if (cap && p) await p.screenshot({ path: path.join(cap, 'r6-fail.png') }).catch(() => {}); } finally { await b?.close(); try { await fetch('http://127.0.0.1:3459/api/shutdown', { method: 'POST' }); } catch {} await sleep(500); d.kill(); await sleep(300); }
}
rm(tmp); console.log(`\n${pass} PASS / ${fail} FAIL`); process.exit(fail ? 1 : 0);
