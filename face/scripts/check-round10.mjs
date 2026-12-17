// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
// 고도화 10차 검사(P18 2026-12-17): 1 최근 지운 대화 · 2 화면(맨 아래로 · 코드/표 복사 · 그림 크게 · 되돌리기 · 낮밤 테마, 시험 데몬 3459 + 헤드리스 Edge).   npm run verify:round10
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

let pass = 0, fail = 0; const ok = (c, n) => { if (c) { pass++; console.log(`PASS ${n}`); } else { fail++; console.log(`FAIL ${n}`); } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iris-r10-')), thrown = (f) => { try { f(); return ''; } catch (e) { return e.message; } };
const part = async (n, f) => { try { await f(); } catch (e) { ok(false, `${n} 중단: ${e.message}`); } };

await part('1 보관', async () => {
  const { Trash } = await import('../daemon/trash.mjs'); let now = 1e12; const f = path.join(tmp, 'trash.json'), t = new Trash({ file: f, now: () => now }), rp = path.join(tmp, 'x.jsonl'); fs.writeFileSync(rp, '');
  ok(t.add({ id: 's1', agent: 'claude', title: 'ㄱ' }) === null, '1 되살릴 대화가 없는 카드는 담지 않음');
  const a = t.add({ id: 's1', agent: 'claude', sessionId: 'A', title: '가', recordPath: rp, pid: 5, prompt: { q: 1 } }); t.add({ id: 's2', agent: 'claude', sessionId: 'B', title: '잠긴', owner: 'p1' });
  ok(t.list().length === 1 && t.list('p1').length === 1 && t.list()[0].left === 30, '1 개인 공간마다 따로 · 30일'); ok(!/"pid"|"prompt"/.test(fs.readFileSync(f, 'utf8')), '1 프로그램 번호·질문은 남기지 않음');
  let msg = ''; try { t.restore(a, 'p1', () => 's9'); } catch (e) { msg = e.message; } ok(/찾지 못/.test(msg), '1 다른 공간에서는 못 되살림');
  ok(t.restore(a, null, (c) => (c.title === '가' ? 's9' : '')) === 's9' && !t.list().length, '1 되살리면 목록에서 빠짐');
  const g = t.add({ agent: 'claude', sessionId: 'C', recordPath: path.join(tmp, '없음') }); msg = ''; try { t.restore(g, null, () => 's'); } catch (e) { msg = e.message; } ok(/기록 파일이 없어/.test(msg) && t.list().length === 1, '1 원래 기록이 없으면 알려 줌');
  now += 30 * 864e5; ok(!t.list().length && !new Trash({ file: f, now: () => now }).items.length, '1 30일이 지나면 빠짐'); fs.writeFileSync(f, '{깨짐'); ok(!new Trash({ file: f }).list().length, '1 파일이 깨져도 켜짐');
});
// 2) 화면
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const req = createRequire(import.meta.url); let pw = null; for (const c of [process.env.PLAYWRIGHT_CORE, 'playwright', 'playwright-core'].filter(Boolean)) { try { pw = req(c); break; } catch {} }
if (!pw?.chromium) console.log('SKIP 2 화면(playwright 없음)');
else {
  const st = path.join(tmp, 'ui'), mods = path.join(tmp, 'md'), W = path.join(tmp, '여행 계획'), dl = path.join(tmp, 'dl'); for (const d of [st, mods, W, dl]) fs.mkdirSync(d, { recursive: true });
  const now = new Date().toISOString(), rec = (n, pairs) => { const f = path.join(tmp, n); fs.writeFileSync(f, pairs.flatMap(([q, a], i) => [{ type: 'user', uuid: 'u' + i, timestamp: now, message: { role: 'user', content: q } }, { type: 'assistant', uuid: 'a' + i, timestamp: now, message: { id: 'm' + i, role: 'assistant', model: 'claude', content: [{ type: 'text', text: a }], stop_reason: 'end_turn' } }]).map((x) => JSON.stringify(x)).join('\n') + '\n'); return f; };
  const card = (id, no, title, recordPath) => ({ id, agent: 'claude', model: 'opus', modelLabel: 'Opus', effort: 'high', cwd: W, title, titleSource: 'user', status: 'exited', sessionId: '00000000-0000-4000-8000-00000000000' + no, recordPath, createdAt: now, pid: null });
  const PNG = path.join(tmp, '바다.webp'); fs.copyFileSync(path.join(ROOT, 'app', 'tutorial', 'newfeat.webp'), PNG);
  const pairs = [['주말 장보기 목록 만들어 줘', '표로 정리했어요.\n\n| 살 것 | 양 | 값 |\n|---|---|---|\n| 사과 | 5개 | 7,000원 |\n| **우유** | 2통 | 5,600원 |\n\n```\nprint("안녕")\n```\n\n사진: ' + PNG]]; for (let i = 1; i < 40; i++) pairs.push([`질문 ${i}`, `대답 ${i} 이에요.`]);
  fs.writeFileSync(path.join(st, 'sessions.json'), JSON.stringify([card('sa', 1, '주말 장보기', rec('a.jsonl', pairs)), card('sb', 2, '저녁 메뉴', rec('b.jsonl', [['뭐 먹지', '국수가 좋아요.']]))]));
  fs.writeFileSync(path.join(st, 'tutorial.json'), JSON.stringify({ doneAt: now, skipped: true, count: 1, step: 'd1' })); fs.writeFileSync(path.join(st, 'settings.json'), JSON.stringify({ intro: false, updatedAt: now, voice: { preload: false } }));
  const d = spawn(process.execPath, [path.join(ROOT, 'daemon', 'server.mjs')], { cwd: ROOT, stdio: 'ignore', windowsHide: true, env: { ...process.env, IRIS_FACE_PORT: '3459', IRIS_FACE_STATE: st, IRIS_FACE_MODULES: mods, IRIS_FACE_AUTO_RESUME: '0', IRIS_FACE_UPDATE_CHECK: '0', IRIS_FACE_GEMINI_USAGE: '0', IRIS_FACE_SCHEDULE: '0', IRIS_FACE_EXPORT_DIR: dl } });
  const cap = process.env.IRIS_CAPTURE_DIR; let b = null, p = null;
  try {
    let on = false; for (let i = 0; i < 80 && !on; i++) { await sleep(250); try { on = (await fetch('http://127.0.0.1:3459/api/health')).ok; } catch {} } ok(on, '2 시험 데몬(3459)');
    b = await pw.chromium.launch(process.env.PLAYWRIGHT_CORE ? { channel: 'msedge' } : {}); p = await (await b.newContext({ permissions: ['clipboard-read', 'clipboard-write'], viewport: { width: 1360, height: 860 }, deviceScaleFactor: cap ? 2 : 1 })).newPage(); p.setDefaultTimeout(15000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    const shot = async (n) => { if (cap) { await p.waitForTimeout(350); await p.screenshot({ path: path.join(cap, 'r10-' + n + '.png') }); } }, txt = (q) => p.locator(q).first().textContent();
    await p.addInitScript((v) => localStorage.setItem('iris.release.seen', v), JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).iris.release); await p.goto('http://127.0.0.1:3459/'); await p.waitForSelector('.srow[data-id="sa"]');
    const J = p.locator('#jump'), low = () => p.evaluate(() => { const c = document.querySelector('#chat'); return c.scrollHeight - c.scrollTop - c.clientHeight < 45; }), add = (i, t) => p.evaluate(([i, t]) => Transcript.append([{ i, kind: 'user', t: '', text: '물음' }, { i: i + 1, kind: 'assistant', t: '', text: t }], {}), [i, t]);
    await p.click('.srow[data-id="sa"]'); await p.waitForFunction(() => /대답 39/.test(document.querySelector('#chat').textContent)); await p.waitForTimeout(300); ok(await J.isHidden(), '2 맨 아래에서는 단추 없음'); await p.evaluate(() => { document.querySelector('#chat').scrollTop = 300; }); await p.waitForSelector('#jump:not([hidden])'); ok(/맨 아래로/.test(await J.textContent()), '2 위로 올리면 맨 아래로');
    const y0 = await p.evaluate(() => document.querySelector('#chat').scrollTop); await add(9000, '새로 온 답'); await add(9010, '또 온 답'); ok(/새 답 2개/.test(await J.textContent()) && await p.evaluate(() => document.querySelector('#chat').scrollTop) === y0, '2 새 답 수 · 읽던 자리는 그대로'); await shot('jump'); await J.click(); ok(await low() && await J.isHidden(), '2 누르면 새 답으로'); await add(9020, '아래에서 온 답'); ok(await low() && await J.isHidden(), '2 아래에 있으면 따라감');
    // 복사
    await p.evaluate(() => { document.querySelector('#chat').scrollTop = 0; }); const T = p.locator('.blk:has(> table) .blk-btn').first(); await T.hover(); await p.waitForTimeout(200); ok(Number(await T.evaluate((e) => getComputedStyle(e).opacity)) > 0.9, '2 표에 올리면 복사 단추'); await shot('copy'); await T.click(); await p.waitForSelector('.blk-btn.done');
    const cb = await p.evaluate(async () => { const c = (await navigator.clipboard.read())[0]; return { t: await (await c.getType('text/plain')).text(), h: await (await c.getType('text/html')).text() }; }); ok(cb.t.replace(/\r/g, '') === '살 것\t양\t값\n사과\t5개\t7,000원\n우유\t2통\t5,600원' && /<td>우유<\/td>/.test(cb.h), '2 표 = 칸이 나뉘는 글과 표 ' + JSON.stringify(cb.t));
    const C = p.locator('.blk:has(> pre) .blk-btn').first(); await C.hover(); await C.click(); await p.waitForTimeout(200); ok((await p.evaluate(() => navigator.clipboard.readText())).trim() === 'print("안녕")', '2 코드만 복사'); await p.waitForTimeout(1600); ok(await C.getAttribute('title') === '코드 복사', '2 단추 이름이 돌아옴');
    await p.locator('.msg.assistant .ts [data-copy]').first().click(); await p.waitForTimeout(200); ok(/^표로 정리했어요/.test(await p.evaluate(() => navigator.clipboard.readText())), '2 답 전체 복사는 그대로');
    // 그림
    const I = p.locator('.embed.pic img').first(); await I.scrollIntoViewIfNeeded(); await p.waitForFunction(() => document.querySelector('.embed.pic img').naturalWidth > 0); await I.click(); await p.waitForSelector('#zoom:not([hidden])'); await p.waitForTimeout(200); await shot('zoom'); await p.mouse.move(700, 400); await p.mouse.wheel(0, -300); ok(await p.locator('#zoom img').evaluate((e) => /scale\(1\.2\)/.test(e.style.transform)), '2 휠로 확대'); await p.mouse.down(); await p.mouse.move(760, 430); await p.mouse.up(); ok(await p.locator('#zoom').isVisible() && await p.locator('#zoom img').evaluate((e) => !/translate\(0px, 0px\)/.test(e.style.transform)), '2 끌어서 옮기기');
    await p.keyboard.press('Control+f'); ok(await p.locator('#find').count() === 0 || await p.locator('#find').isHidden(), '2 크게 보는 동안 다른 창이 안 열림'); await p.keyboard.press('Escape'); ok(await p.locator('#zoom').isHidden(), '2 Esc 로 닫기'); await I.click(); await p.mouse.click(8, 400); ok(await p.locator('#zoom').isHidden(), '2 바깥을 눌러 닫기');
    // 되돌리기
    const del = async (id) => { await p.locator('.srow[data-id="' + id + '"]').click(); await p.waitForTimeout(200); await p.locator('#btn-close').click(); }; await del('sa'); await p.waitForSelector('#toasts .toast.act'); ok(!(await p.locator('.srow').allTextContents()).some((t) => /주말 장보기/.test(t)) && /「주말 장보기」/.test(await txt('#toasts .toast.act')), '2 지우면 되돌리기 알림'); await shot('undo');
    await p.locator('#toasts .text-btn', { hasText: '되돌리기' }).click(); await p.waitForFunction(() => /장보기 목록/.test(document.querySelector('#chat').textContent)); ok((await p.locator('.srow').allTextContents()).filter((t) => /주말 장보기/.test(t)).length === 1, '2 되돌리면 대화 글까지 그대로');
    await del('sb'); await p.waitForTimeout(300); await p.click('.rail-title'); await p.click('#btn-trash'); await p.waitForSelector('#trash .kp-i'); ok(/저녁 메뉴/.test(await txt('#trash .kp-i')) && /30일 남음/.test(await txt('#trash .kp-i')), '2 최근 지운 대화 목록'); await shot('trash'); await p.click('#trash [data-tr=back]'); await p.waitForFunction(() => /국수/.test(document.querySelector('#chat').textContent)); ok(true, '2 목록에서 되살리기');
    await p.locator('#btn-clean').click(); await p.waitForSelector('#dlg:not([hidden])'); await p.click('#dlg-ok'); await p.waitForFunction(() => /2개를 지웠어요/.test(document.querySelector('#toasts').textContent)); await p.locator('#toasts .toast:not(.out) .text-btn', { hasText: '되돌리기' }).last().click(); await p.waitForFunction(() => document.querySelectorAll('.srow').length === 2); ok(true, '2 한꺼번에 지운 것도 한 번에 되돌림');
    await p.locator('#btn-clean').click(); await p.waitForSelector('#dlg:not([hidden])'); await p.click('#dlg-ok'); await p.waitForTimeout(500); await p.evaluate(() => Trash.open()); await p.waitForSelector('#trash .kp-i'); await p.click('#trash [data-tr=empty]'); await p.waitForSelector('#dlg:not([hidden])'); await p.click('#dlg-ok'); await p.waitForSelector('#trash .srch-empty'); ok(!(await (await fetch('http://127.0.0.1:3459/api/trash')).json()).list.length, '2 목록 비우기'); await p.waitForTimeout(700); await p.keyboard.press('Escape'); ok(await p.locator('#trash').isHidden(), '2 Esc 로 닫기');
    // 낮밤
    const theme = () => p.evaluate(() => document.documentElement.dataset.irisTheme); await p.evaluate(() => Settings.show('design')); ok(await theme() === 'indigo' && !(await p.locator('#st-daynight').isChecked()), '2 낮밤 테마는 처음에 꺼짐'); await p.locator('#st-daynight').click(); await p.fill('#st-day-from', '00:00'); await p.fill('#st-night-from', '23:59'); await p.locator('#st-night-from').blur(); ok(await theme() === 'paper', '2 낮이면 밝은 테마'); await p.evaluate(() => { document.querySelectorAll('#toasts .toast').forEach((t) => t.remove()); document.querySelector('#st-themes').scrollIntoView(); }); await shot('theme');
    await p.selectOption('#st-day-theme', 'mint'); ok(await theme() === 'mint', '2 낮 테마 바꾸기'); await p.click('#st-themes [data-theme="sky"]'); ok(await theme() === 'sky' && await p.locator('#st-day-theme').inputValue() === 'sky', '2 그림을 눌러 골라도 지금 시간의 테마가 바뀜'); await p.fill('#st-night-from', '00:01'); await p.locator('#st-night-from').blur(); ok(await theme() === 'indigo', '2 밤이면 어두운 테마'); await p.locator('#st-daynight').click(); ok(await theme() === 'indigo' && await p.evaluate(() => Settings.get().theme) === 'indigo', '2 끄면 원래 고른 테마');
    ok(!errs.length, '2 화면 오류 없음 ' + errs.join(' / '));
  } catch (e) { ok(false, '2 화면 시험 중단: ' + e.message.split('\n').slice(0, 4).join(' ')); if (cap && p) await p.screenshot({ path: path.join(cap, 'r10-fail.png') }).catch(() => {}); } finally { await b?.close(); try { await fetch('http://127.0.0.1:3459/api/shutdown', { method: 'POST' }); } catch {} await sleep(500); d.kill(); await sleep(300); }
}
fs.rmSync(tmp, { recursive: true, force: true }); console.log(`\n${pass} PASS / ${fail} FAIL`); process.exit(fail ? 1 : 0);
