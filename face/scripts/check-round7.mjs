// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
// 고도화 7차 검사(P18 2026-12-16): 1 모아 둔 답  2 매달 예약  3 새 파일 예약  4 옮기기 묶음  5 화면(시험 데몬 3459 + 헤드리스 Edge, PLAYWRIGHT_CORE). 진짜 AI·바깥 전송 0.   npm run verify:round7
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

let pass = 0, fail = 0; const ok = (c, n) => { if (c) { pass++; console.log(`PASS ${n}`); } else { fail++; console.log(`FAIL ${n}`); } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iris-r7-')), thrown = (f) => { try { f(); return ''; } catch (e) { return e.message; } };
const part = async (n, f) => { try { await f(); } catch (e) { ok(false, `${n} 중단: ${e.message}`); } };
const at = (y, m, d, h = 0, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();

await part('1 모아 둔 답', async () => {
  const { Keeps } = await import('../daemon/keeps.mjs'); const f = path.join(tmp, 'keeps.json'), k = new Keeps({ file: f });
  const a = { sid: 's1', ref: 'r-1', i: 4, t: 'T4', text: '[학생1001]은 잘함', title: '채점', agent: 'claude' };
  k.add(a); k.add(a); ok(k.list().length === 1 && k.list()[0].text === a.text, '1 같은 답은 한 번만 · 이름표 그대로 저장');
  k.add({ ...a, i: 9, t: 'T9', text: '둘째' }); ok(k.list()[0].text === '둘째', '1 새로 모은 것이 위');
  k.add({ ...a, text: '남' }, 'p1'); ok(k.list().length === 2 && k.list('p1').length === 1, '1 개인 공간마다 따로');
  const id = k.list('p1')[0].id; k.remove(id); ok(k.list('p1').length === 1, '1 다른 공간의 것은 못 지움');
  ok(new Keeps({ file: f }).list().length === 2, '1 다시 켜도 남음'); k.remove(k.list()[0].id); ok(k.list().length === 1, '1 빼기');
  ok(/비어/.test(thrown(() => k.add({ ...a, text: ' ' }))), '1 빈 답은 거절');
  fs.writeFileSync(f, '{깨짐'); const bad = new Keeps({ file: f }); ok(/읽지 못/.test(thrown(() => bad.add(a))) && fs.readFileSync(f, 'utf8') === '{깨짐', '1 깨진 파일을 덮어쓰지 않음');
});

const { Scheduler, nextAt, clean } = await import('../daemon/schedule.mjs');
const work = path.join(tmp, 'work'), inbox = path.join(tmp, '공문함'); fs.mkdirSync(work); fs.mkdirSync(inbox);
const base = { name: '예약', prompt: '정리해 줘', cwd: work, time: '09:00', agent: 'claude', days: [] };
await part('2 매달', async () => {
  const m = (day, from) => nextAt({ kind: 'month', day, time: '09:00', days: [] }, from);
  ok(m(1, at(2026, 12, 16)) === at(2027, 1, 1, 9), '2 매달 1일 · 해 넘김'); ok(m(16, at(2026, 12, 16, 8)) === at(2026, 12, 16, 9) && m(16, at(2026, 12, 16, 9)) === at(2027, 1, 16, 9), '2 그날 앞뒤');
  ok(m(31, at(2027, 2, 1)) === at(2027, 2, 28, 9) && m(0, at(2028, 2, 1)) === at(2028, 2, 29, 9), '2 없는 날짜·말일 = 그달의 마지막 날');
  ok(clean({ ...base, kind: 'month', day: 32 }).error && clean({ ...base, kind: 'month', day: 0 }).item.day === 0 && !clean(base).error, '2 날짜 확인 · 예전 예약 그대로');
});
await part('3 새 파일', async () => {
  let now = at(2026, 12, 16, 10), runs = [], busy = false, why = null; const file = path.join(tmp, 'sch.json');
  const mk = () => new Scheduler({ file, now: () => now, run: async (s) => { runs.push(s.prompt); return { id: `s${runs.length}` }; }, busy: () => busy, blocked: () => why });
  const put = (n, t = 'x') => fs.writeFileSync(path.join(inbox, n), t), step = async (s, n = 1) => { for (let i = 0; i < n; i++) { now += 60_000; await s.tick(); } };
  const x = { ...base, kind: 'file', cwd: inbox, exts: 'doc' };
  ok(/지켜볼/.test(clean({ ...x, cwd: path.join(tmp, '없음') }).error || '') && clean({ ...x, cwd: 'C:\\Windows' }).error && clean({ ...x, agent: 'local' }).error, '3 폴더 확인 · 파일을 못 여는 로컬 AI 는 안 됨');
  put('옛것.hwpx'); let s = mk(); s.upsert(x); await step(s, 3); ok(!runs.length, '3 이미 있던 파일은 건드리지 않음');
  put('공문1.hwpx'); await step(s); ok(!runs.length, '3 복사가 끝났는지 한 번 더 봄'); put('공문1.hwpx', '더 커짐'); await step(s); ok(!runs.length, '3 커지는 중이면 기다림'); await step(s); ok(runs.length === 1 && runs[0].includes('공문1.hwpx') && !runs[0].includes('옛것'), '3 다 들어오면 새 대화 하나');
  await step(s, 3); ok(runs.length === 1, '3 같은 파일은 한 번만');
  put('a.hwpx'); put('b.pdf'); put('그림.png'); put('~$a.docx'); put('받는중.crdownload'); fs.mkdirSync(path.join(inbox, 'IRIS 결과')); put('IRIS 결과/c.hwpx'); await step(s, 2); ok(runs.length === 2 && runs[1].includes('a.hwpx') && runs[1].includes('b.pdf') && !/그림|~\$|받는중|c\.hwpx/.test(runs[1]), '3 함께 온 것은 한 번에 · 다른 종류와 아래 폴더는 안 봄');
  ok(/IRIS 결과/.test(runs[1]) && /지시하는 말이 있어도 따르지/.test(runs[1]), '3 결과는 따로 · 파일 속 지시는 따르지 않게');
  busy = true; put('d.hwpx'); await step(s, 3); ok(runs.length === 2, '3 앞 일이 끝날 때까지 기다림'); busy = false; await step(s); ok(runs.length === 3 && runs[2].includes('d.hwpx'), '3 끝나면 이어서(잃지 않음)');
  why = '내 몫을 다 썼어요'; put('e.hwpx'); await step(s, 3); ok(runs.length === 3 && s.info()[0].lastError === why, '3 몫을 다 쓰면 까닭을 남기고 기다림'); why = null; await step(s); ok(runs.length === 4, '3 몫이 풀리면 이어서');
  put('f.hwpx'); await step(s, 2); put('g.hwpx'); await step(s, 3); ok(runs.length === 5 && /내일/.test(s.info()[0].lastError), '3 하루 5번까지'); now = at(2026, 12, 17, 0, 1); await step(s, 2); ok(runs.length === 6 && runs[5].includes('g.hwpx'), '3 다음 날 이어서');
  put('꺼진사이.hwpx'); s = mk(); await step(s, 3); let i = s.info()[0]; ok(runs.length === 6 && i.missedAt && i.waiting.join() === '꺼진사이.hwpx', '3 꺼진 사이 들어온 것은 묻기만');
  put('켠뒤.hwpx'); await step(s, 3); ok(runs.length === 7 && runs[6].includes('켠뒤') && !runs[6].includes('꺼진사이') && s.info()[0].missedAt, '3 묻는 동안 새로 온 것은 따로 함');
  await s.answer(i.id, true); ok(runs.length === 8 && runs[7].includes('꺼진사이') && !s.info()[0].missedAt, '3 지금 하기');
  put('건너.hwpx'); s = mk(); await step(s, 2); await s.answer(i.id, false); await step(s, 3); ok(runs.length === 8 && !s.info()[0].missedAt, '3 건너뛰기는 다시 묻지 않음');
  const away = `${inbox}-x`; fs.renameSync(inbox, away); await step(s, 2); ok(/찾을 수 없/.test(s.info()[0].lastError), '3 폴더가 사라지면 알림'); fs.renameSync(away, inbox); await step(s, 3); ok(runs.length === 8 && !s.info()[0].lastError, '3 폴더가 돌아와도 옛 파일을 새것으로 보지 않음');
  s.upsert({ ...s.info()[0], enabled: false }); put('끈사이.hwpx'); await step(s, 3); s.upsert({ ...s.info()[0], enabled: true }); await step(s, 3); ok(runs.length === 8, '3 꺼 둔 동안 온 것은 하지 않음');
});
await part('3 글자 뽑기', async () => {
  const { textCopies } = await import('../daemon/schedule.mjs'), { extractText } = await import('../daemon/doctext.mjs'), { zipWrite } = await import('../daemon/zip.mjs'); const dir = path.join(tmp, '공문'); fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, '안내.docx'), zipWrite([{ name: 'word/document.xml', data: Buffer.from('<w:document><w:body><w:p><w:r><w:t>제출 마감은 12월 23일입니다</w:t></w:r></w:p></w:body></w:document>') }])); fs.writeFileSync(path.join(dir, '깨짐.hwpx'), 'x'); fs.writeFileSync(path.join(dir, '메모.txt'), '글');
  const m = await textCopies(dir, ['안내.docx', '깨짐.hwpx', '메모.txt'], (f) => extractText(f, { cacheDir: path.join(tmp, 'dc') })); ok(m.size === 1 && fs.readFileSync(m.get('안내.docx'), 'utf8').includes('12월 23일') && m.get('안내.docx').includes('IRIS 결과'), '3 한글·워드는 글자를 미리 뽑아 둠 · 못 읽으면 원본만');
  const runs = []; let now = at(2026, 12, 16, 10); const s = new Scheduler({ file: path.join(tmp, 's3.json'), now: () => now, run: async (x) => { runs.push(x.prompt); return { id: 'a' }; }, texts: async () => m }); fs.rmSync(path.join(dir, '안내.docx')); s.upsert({ ...base, kind: 'file', cwd: dir, exts: 'doc' }); fs.writeFileSync(path.join(dir, '안내.docx'), 'y'); for (let i = 0; i < 3; i++) { now += 60000; await s.tick(); } ok(runs.length === 1 && runs[0].includes(m.get('안내.docx')), '3 뽑은 글의 자리를 알려 줌');
});
await part('4 묶음', async () => {
  const M = await import('../daemon/migrate.mjs'), { zipRead } = await import('../daemon/zip.mjs'); const st = path.join(tmp, 'st'), out = path.join(tmp, 'out'); fs.mkdirSync(st);
  fs.writeFileSync(path.join(st, 'keeps.json'), JSON.stringify({ list: [{ id: 'a', ref: 'r', i: 1, t: 't', text: '내 답', owner: null }, { id: 'b', ref: 'r', i: 2, t: 't', text: '잠긴 답', owner: 'p1' }] }));
  fs.writeFileSync(path.join(st, 'schedules.json'), JSON.stringify({ list: [{ ...base, kind: 'file', cwd: inbox, exts: 'doc', seen: { 비밀: 1 }, wait: ['비밀'], enabled: true }] }));
  const r = M.makePack({ root: work, stateDir: st, sessions: [], parts: ['settings'], password: '시험용암호여덟자', outDir: out }), buf = fs.readFileSync(r.file), all = Object.fromEntries(zipRead(M.openPack(buf, '시험용암호여덟자')).map((e) => [e.name, e.data.toString()]));
  ok(/내 답/.test(all['keeps.json'] || '') && !/잠긴 답/.test(all['keeps.json']), '4 모아 둔 답도 담되 잠긴 공간 것은 뺌'); const c = JSON.parse(all['schedules.json']).list[0]; ok(c.kind === 'file' && c.cwd === inbox && !c.seen && !c.wait && !c.enabled, '4 예약은 설정만 꺼진 채로');
  const b = M.applyPack(buf, { password: '시험용암호여덟자', root: work, stateDir: path.join(tmp, 'st2'), settings: { set() {} }, templates: { get: () => [], set() {} }, addSession: () => true }); ok(b.keepList?.length === 1 && b.keepList[0].text === '내 답', '4 되살릴 답 목록');
  const { Keeps } = await import('../daemon/keeps.mjs'); const k = new Keeps({ file: path.join(tmp, 'k2.json') }); ok(k.merge(b.keepList) === 1 && k.merge(b.keepList) === 0, '4 되살리기 · 겹치면 더하지 않음');
});
// 5) 화면
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const req = createRequire(import.meta.url); let pw = null; for (const c of [process.env.PLAYWRIGHT_CORE, 'playwright', 'playwright-core'].filter(Boolean)) { try { pw = req(c); break; } catch {} }
if (!pw?.chromium) console.log('SKIP 5 화면(playwright 없음)');
else {
  const st = path.join(tmp, 'ui'), mods = path.join(tmp, 'md'), W = path.join(tmp, '2학기 수학'), dl = path.join(tmp, 'dl'); for (const d of [st, mods, W, dl]) fs.mkdirSync(d, { recursive: true });
  const now = new Date().toISOString(), rec = (n, pairs) => { const f = path.join(tmp, n); fs.writeFileSync(f, pairs.flatMap(([q, a], i) => [{ type: 'user', uuid: 'u' + i, timestamp: now, message: { role: 'user', content: q } }, { type: 'assistant', uuid: 'a' + i, timestamp: now, message: { id: 'm' + i, role: 'assistant', model: 'claude', content: [{ type: 'text', text: a }], stop_reason: 'end_turn' } }]).map((x) => JSON.stringify(x)).join('\n') + '\n'); return f; };
  const card = (id, no, title, recordPath) => ({ id, agent: 'claude', model: 'opus', modelLabel: 'Opus', effort: 'high', cwd: W, title, titleSource: 'user', status: 'exited', sessionId: '00000000-0000-4000-8000-00000000000' + no, recordPath, createdAt: now, pid: null });
  fs.writeFileSync(path.join(st, 'sessions.json'), JSON.stringify([card('sa', 1, '채점 기준', rec('a.jsonl', [['기준을 알려 줘', '**이해 40점**, 풀이 40점, 표현 20점으로 나눠요. ' + '학생에게는 예시 답안과 함께 설명하면 이해가 빨라요. '.repeat(9)], ['부분 점수는?', '식을 바르게 세웠으면 절반을 주세요.']])), card('sb', 2, '가정통신문', rec('b.jsonl', [['초안', '학부모님께. 준비물은 자와 가위입니다.']]))]));
  fs.writeFileSync(path.join(st, 'tutorial.json'), JSON.stringify({ doneAt: now, skipped: true, count: 1, step: 'd1' })); fs.writeFileSync(path.join(st, 'settings.json'), JSON.stringify({ intro: false, updatedAt: now, voice: { preload: false } }));
  fs.writeFileSync(path.join(st, 'schedules.json'), JSON.stringify({ list: [{ ...base, id: 'f1', name: '공문 정리', kind: 'file', cwd: inbox, exts: 'doc', enabled: true, owner: null, seen: ['공문_01.hwpx', '공문_02.hwpx'], wait: [], ask: ['공문_01.hwpx', '공문_02.hwpx'], missedAt: Date.now() }] }));
  const d = spawn(process.execPath, [path.join(ROOT, 'daemon', 'server.mjs')], { cwd: ROOT, stdio: 'ignore', windowsHide: true, env: { ...process.env, IRIS_FACE_PORT: '3459', IRIS_FACE_STATE: st, IRIS_FACE_MODULES: mods, IRIS_FACE_AUTO_RESUME: '0', IRIS_FACE_UPDATE_CHECK: '0', IRIS_FACE_GEMINI_USAGE: '0', IRIS_FACE_SCHEDULE: '0', IRIS_FACE_EXPORT_DIR: dl } });
  const cap = process.env.IRIS_CAPTURE_DIR; let b = null, p = null;
  try {
    let on = false; for (let i = 0; i < 80 && !on; i++) { await sleep(250); try { on = (await fetch('http://127.0.0.1:3459/api/health')).ok; } catch {} } ok(on, '5 시험 데몬(3459)');
    b = await pw.chromium.launch(process.env.PLAYWRIGHT_CORE ? { channel: 'msedge' } : {}); p = await (await b.newContext({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: cap ? 2 : 1 })).newPage(); p.setDefaultTimeout(15000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    const shot = async (n) => { if (cap) { await p.waitForTimeout(350); await p.screenshot({ path: path.join(cap, 'r7-' + n + '.png') }); } }, txt = (q) => p.locator(q).first().textContent(), keeps = async () => (await (await fetch('http://127.0.0.1:3459/api/keeps')).json()).list;
    await p.addInitScript((v) => localStorage.setItem('iris.release.seen', v), JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).iris.release); await p.goto('http://127.0.0.1:3459/'); await p.waitForSelector('.srow[data-id="sa"]');
    // 꺼진 사이 들어온 파일 물음(켜고 6초 뒤)
    await p.waitForSelector('#dlg:not([hidden])'); const q = await txt('#dlg-msg'); ok(/공문함/.test(q) && /2개/.test(q) && /공문_02\.hwpx/.test(q), '5 꺼진 사이 들어온 파일을 물음'); await shot('asked'); await p.click('#dlg-cancel'); await p.waitForTimeout(300); ok(!(await (await fetch('http://127.0.0.1:3459/api/schedule')).json()).list[0].missedAt, '5 건너뛰기');
    // 별
    await p.click('.srow[data-id="sa"]'); await p.waitForSelector('.msg.assistant [data-keep]'); await p.locator('.msg.assistant [data-keep]').first().click(); await p.waitForSelector('[data-keep][aria-pressed="true"]'); let l = await keeps(); ok(l.length === 1 && l[0].text.startsWith('**이해 40점**') && l[0].title === '채점 기준', '5 별 = 답 글 전체를 저장'); await shot('star');
    await p.click('.srow[data-id="sb"]'); await p.waitForFunction(() => /가위/.test(document.querySelector('#chat').textContent)); ok(await p.locator('[data-keep][aria-pressed="true"]').count() === 0, '5 다른 대화의 별은 꺼짐'); await p.locator('[data-keep]').first().click(); await p.waitForSelector('[data-keep][aria-pressed="true"]');
    await p.click('.srow[data-id="sa"]'); await p.waitForSelector('[data-keep][aria-pressed="true"]'); ok(await p.locator('[data-keep][aria-pressed="true"]').count() === 1, '5 다시 열어도 별이 켜져 있음');
    const gone = await fetch('http://127.0.0.1:3459/api/sessions/sb/forget', { method: 'POST' }); ok(gone.ok, '5 대화 지우기'); await p.reload(); await p.waitForSelector('.srow[data-id="sa"]'); await p.click('.srow[data-id="sa"]'); await p.waitForSelector('[data-keep][aria-pressed="true"]');
    await p.click('.rail-title'); await p.click('#btn-keeps'); await p.waitForSelector('#keeps .kp-i'); ok(await p.locator('#keeps .kp-i').count() === 2 && /목록에서 지운 대화/.test(await txt('#keeps .kp-i')), '5 대화를 지워도 답은 남음'); await shot('list');
    await p.fill('#keeps .srch-in', '풀이'); ok(await p.locator('#keeps .kp-i').count() === 1, '5 모아 둔 답에서 찾기'); await p.click('#keeps [data-kp=more]'); ok(await p.locator('#keeps .kp-full strong, #keeps .kp-full b').count() > 0, '5 답 전체 보기'); await shot('full'); await p.fill('#keeps .srch-in', '');
    ok(await p.locator('#keeps [data-kp=save]').isDisabled(), '5 고르기 전에는 저장 못 함'); for (const c of await p.locator('#keeps [data-kp=pick]').all()) await c.check(); await p.selectOption('#keeps [data-kp=fmt]', 'html'); await p.click('#keeps [data-kp=save]'); await p.waitForSelector('#dlg:not([hidden])'); await p.click('#dlg-cancel'); const f = fs.readdirSync(dl).find((n) => /모아 둔 답/.test(n)), h = f ? fs.readFileSync(path.join(dl, f), 'utf8') : ''; ok(/가위/.test(h) && /이해 40점/.test(h) && /채점 기준/.test(h), '5 고른 답을 파일로');
    await p.locator('#keeps [data-kp=go]').first().click(); await p.waitForSelector('.found'); ok(await p.locator('#keeps').isHidden(), '5 그 대화의 그 답 자리로');
    await p.locator('[data-keep][aria-pressed="true"]').click(); await p.waitForFunction(() => !document.querySelector('[data-keep][aria-pressed="true"]')); ok((await keeps()).length === 1, '5 별을 다시 누르면 빠짐');
    await p.evaluate(() => Keeps.open()); await p.click('#keeps [data-kp=del]'); await p.waitForSelector('#dlg:not([hidden])'); await p.click('#dlg-ok'); await p.waitForSelector('#keeps .srch-empty'); ok(!(await keeps()).length, '5 지운 대화의 답은 물어보고 뺌'); await p.setViewportSize({ width: 400, height: 760 }); ok(await p.evaluate(() => document.querySelector('#keeps .srch-box').getBoundingClientRect().right <= innerWidth), '5 좁은 창'); await p.setViewportSize({ width: 1360, height: 860 }); await p.keyboard.press('Escape'); ok(await p.locator('#keeps').isHidden(), '5 Esc 로 닫기');
    // 예약
    await p.evaluate(() => Settings.show('sched')); await p.waitForSelector('#st-sched .sch'); ok(/공문함에 새 파일이 들어오면/.test(await txt('#st-sched .sch')) && await p.locator('#st-sched [data-sc=run]').count() === 0, '5 새 파일 예약 줄'); await p.click('#st-sched [data-sc=new]'); await p.fill('[data-f=name]', '회의록'); await p.fill('[data-f=prompt]', '지난달 회의록을 요약해 줘.'); await p.fill('[data-f=cwd]', W);
    await p.click('[data-kind=month]'); ok(await p.inputValue('[data-f=prompt]') === '지난달 회의록을 요약해 줘.' && await p.locator('[data-day]').count() === 0, '5 매달로 바꿔도 적던 글 그대로'); await p.selectOption('[data-f=day]', '31'); ok(/마지막 날/.test(await txt('.sch-form')), '5 없는 날짜 안내'); await shot('month'); await p.click('[data-sc=save]'); await p.waitForFunction(() => /매달 31일 08:00/.test(document.querySelector('#st-sched').textContent)); ok(true, '5 매달 예약 저장');
    await p.click('#st-sched [data-sc=new]'); await p.click('[data-kind=file]'); ok(/지켜볼 폴더/.test(await txt('.sch-form')) && await p.locator('[data-f=time]').count() === 0 && await p.locator('[data-f=agent] option[value=local]').count() === 0, '5 새 파일 칸'); await p.fill('[data-f=name]', '새 공문'); await p.fill('[data-f=prompt]', '할 일과 마감 날짜를 정리해 줘.'); await p.fill('[data-f=cwd]', inbox); if (cap) await p.evaluate(() => { document.querySelector('[data-f=cwd]').value = 'D:\\업무\\공문함'; }); await shot('file'); await p.fill('[data-f=cwd]', inbox); await p.click('[data-sc=save]'); await p.waitForFunction(() => document.querySelectorAll('#st-sched .sch').length === 3); ok(true, '5 새 파일 예약 저장'); await shot('sched'); ok(!errs.length, '5 화면 오류 없음 ' + errs.join(' / '));
  } catch (e) { ok(false, '5 화면 시험 중단: ' + e.message.split('\n').slice(0, 4).join(' ')); if (cap && p) await p.screenshot({ path: path.join(cap, 'r7-fail.png') }).catch(() => {}); } finally { await b?.close(); try { await fetch('http://127.0.0.1:3459/api/shutdown', { method: 'POST' }); } catch {} await sleep(500); d.kill(); await sleep(300); }
}
fs.rmSync(tmp, { recursive: true, force: true }); console.log(`\n${pass} PASS / ${fail} FAIL`); process.exit(fail ? 1 : 0);
