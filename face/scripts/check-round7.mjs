// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
// 고도화 7차 검사(P18 2026-12-16): 1 모아 둔 답  4 옮기기 묶음  5 화면(시험 데몬 3459 + 헤드리스 Edge, PLAYWRIGHT_CORE). 진짜 AI·바깥 전송 0.   npm run verify:round7
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

let pass = 0, fail = 0; const ok = (c, n) => { if (c) { pass++; console.log(`PASS ${n}`); } else { fail++; console.log(`FAIL ${n}`); } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iris-r7-')), thrown = (f) => { try { f(); return ''; } catch (e) { return e.message; } };
const part = async (n, f) => { try { await f(); } catch (e) { ok(false, `${n} 중단: ${e.message}`); } };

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

const work = path.join(tmp, 'work'); fs.mkdirSync(work);
await part('4 묶음', async () => {
  const M = await import('../daemon/migrate.mjs'), { zipRead } = await import('../daemon/zip.mjs'); const st = path.join(tmp, 'st'), out = path.join(tmp, 'out'); fs.mkdirSync(st);
  fs.writeFileSync(path.join(st, 'keeps.json'), JSON.stringify({ list: [{ id: 'a', ref: 'r', i: 1, t: 't', text: '내 답', owner: null }, { id: 'b', ref: 'r', i: 2, t: 't', text: '잠긴 답', owner: 'p1' }] }));
  const r = M.makePack({ root: work, stateDir: st, sessions: [], parts: ['settings'], password: '시험용암호여덟자', outDir: out }), buf = fs.readFileSync(r.file), all = Object.fromEntries(zipRead(M.openPack(buf, '시험용암호여덟자')).map((e) => [e.name, e.data.toString()]));
  ok(/내 답/.test(all['keeps.json'] || '') && !/잠긴 답/.test(all['keeps.json']), '4 모아 둔 답도 담되 잠긴 공간 것은 뺌');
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
  const d = spawn(process.execPath, [path.join(ROOT, 'daemon', 'server.mjs')], { cwd: ROOT, stdio: 'ignore', windowsHide: true, env: { ...process.env, IRIS_FACE_PORT: '3459', IRIS_FACE_STATE: st, IRIS_FACE_MODULES: mods, IRIS_FACE_AUTO_RESUME: '0', IRIS_FACE_UPDATE_CHECK: '0', IRIS_FACE_GEMINI_USAGE: '0', IRIS_FACE_SCHEDULE: '0', IRIS_FACE_EXPORT_DIR: dl } });
  const cap = process.env.IRIS_CAPTURE_DIR; let b = null, p = null;
  try {
    let on = false; for (let i = 0; i < 80 && !on; i++) { await sleep(250); try { on = (await fetch('http://127.0.0.1:3459/api/health')).ok; } catch {} } ok(on, '5 시험 데몬(3459)');
    b = await pw.chromium.launch(process.env.PLAYWRIGHT_CORE ? { channel: 'msedge' } : {}); p = await (await b.newContext({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: cap ? 2 : 1 })).newPage(); p.setDefaultTimeout(15000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    const shot = async (n) => { if (cap) { await p.waitForTimeout(350); await p.screenshot({ path: path.join(cap, 'r7-' + n + '.png') }); } }, txt = (q) => p.locator(q).first().textContent(), keeps = async () => (await (await fetch('http://127.0.0.1:3459/api/keeps')).json()).list;
    await p.addInitScript((v) => localStorage.setItem('iris.release.seen', v), JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).iris.release); await p.goto('http://127.0.0.1:3459/'); await p.waitForSelector('.srow[data-id="sa"]');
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
    ok(!errs.length, '5 화면 오류 없음 ' + errs.join(' / '));
  } catch (e) { ok(false, '5 화면 시험 중단: ' + e.message.split('\n').slice(0, 4).join(' ')); if (cap && p) await p.screenshot({ path: path.join(cap, 'r7-fail.png') }).catch(() => {}); } finally { await b?.close(); try { await fetch('http://127.0.0.1:3459/api/shutdown', { method: 'POST' }); } catch {} await sleep(500); d.kill(); await sleep(300); }
}
fs.rmSync(tmp, { recursive: true, force: true }); console.log(`\n${pass} PASS / ${fail} FAIL`); process.exit(fail ? 1 : 0);
