// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
// 고도화 5차 검사(P18 2026-12-16): 1 내 몫 판정·예약 쉬기  2 로컬 AI 추천·설치(가짜 Ollama·가짜 설치)  3 화면(시험 데몬 3459 + 헤드리스 Edge, PLAYWRIGHT_CORE).
// 진짜 AI·바깥 전송·내려받기 0.   npm run verify:round5
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { ShareMeter } from '../daemon/share.mjs';
import { Scheduler } from '../daemon/schedule.mjs';
import { LocalSetup, recommend, fit, download, CATALOG } from '../daemon/localsetup.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), J = globalThis.ShareJudge;
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log(`PASS ${n}`); } else { fail++; console.log(`FAIL ${n}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iris-r5-')), rm = (d) => { try { fs.rmSync(d, { recursive: true, force: true }); } catch {} };

// 1) 판정
{
  const now = new Date(2026, 11, 16, 14, 0).getTime(), later = new Date(2026, 11, 21, 9, 0), iso = (ms) => new Date(ms).toISOString();
  const s = (w, h, o = {}) => ({ mineWeek: w, mine5h: h, reset: later.toISOString(), reset5h: iso(now + 80 * 60_000), at: now, ...o });
  ok(!J.judge(s(1, 1), 1, now).over, '1 혼자 쓰면 세지 않음');
  ok(!J.judge(undefined, 4, now).over, '1 잰 값이 없으면 멈추지 않음');
  let j = J.judge(s(0.25, 0), 4, now); ok(j.over && j.why === 'week' && j.until === later.getTime(), '1 4명 · 25% = 다 씀(주간)');
  j = J.judge(s(0.05, 0.3), 4, now); ok(j.over && j.why === 'h5', '1 5시간 몫만 다 써도 멈춤'); ok(J.again(j, now) === '오늘 오후 3시 20분부터 다시 쓸 수 있어요.', '1 5시간 한도가 풀리는 때');
  ok(J.when(later.getTime(), now) === '12월 21일(월) 오전 9시', '1 주간 한도가 풀리는 때');
  ok(J.judge(s(0.2, 0), 4, now).near && J.judge(s(0, 0.2), 4, now).near && !J.judge(s(0.19, 0.19), 4, now).near, '1 80% 부터 미리 알림(주간·5시간)');
  ok(!J.judge(s(0.3, 0, { reset: iso(now - 1000) }), 4, now).over && !J.judge(s(0, 0.3, { reset5h: iso(now - 1000) }), 4, now).over, '1 초기화 시각이 지나면 새 값을 못 받아도 풀림');
  ok(!J.judge(s(0, 0.3, { reset5h: null, at: now - 5 * 3600_000 }), 4, now).over && J.again(J.judge(s(0, 0.3, { reset5h: null }), 4, now), now) === '5시간 한도가 새로 시작되면 다시 쓸 수 있어요.', '1 시각을 모를 때');
  ok(J.ms(Math.floor(now / 1000)) === Math.floor(now / 1000) * 1000 && J.ms(String(now)) === now && J.ms('엉뚱') === null, '1 시각 글·초·밀리초');

  let t = now, st = null; const f = path.join(tmp, 'share.json'); const m = new ShareMeter({ file: f, now: () => t, fetchStatus: async () => st });
  const step = async (w, h, r5) => { t += 60_000; st = { currentAccounts: { anthropic: 'a' }, accounts: [{ name: 'a', quota: { unified7d: w, unified5h: h, unified7dReset: later.toISOString(), unified5hReset: iso(r5) } }], activity: { active: [{ provider: 'anthropic' }] } }; return (await m.sample()).anthropic; };
  const r5 = now + 3600_000; await step(0.1, 0.1, r5); let a = await step(0.38, 0.4, r5); ok(Math.abs(a.mine5h - 0.3) < 1e-9 && a.reset5h === iso(r5), '1 측정기가 5시간 초기화 시각을 받음');
  ok(m.blocked('claude', { sharePeople: 4 })?.why === 'week' && m.blocked('claude', { sharePeople: 4, shareStop: false }) === null && m.blocked('codex', { sharePeople: 4 }) === null && m.blocked('claude', {}) === null && m.blocked('local', { sharePeople: 4 }) === null, '1 예약 쉬기는 멈추기를 켠 그 계정만');
  t = r5; a = await step(0.38, 0.5, r5 + 5 * 3600_000); ok(a.mine5h < 0.11, '1 새 5시간이 시작되면 5시간 몫 0 부터');

  const ran = [], sent = []; let why = '내 몫을 다 써서 이번 예약은 쉬었어요.';
  const sch = new Scheduler({ file: path.join(tmp, 'sch.json'), run: async (x) => { ran.push(x.name); return { id: 's' }; }, blocked: () => why, broadcast: (o) => sent.push(o) });
  sch.upsert({ name: '아침', prompt: '요약', cwd: tmp, time: '08:00', agent: 'claude' }); const id = sch.info()[0].id;
  await sch.answer(id, true); ok(!ran.length && sch.info()[0].lastError === why && sent.some((x) => x.rested), '1 몫을 다 쓰면 예약을 쉬고 까닭을 남김');
  why = null; await sch.answer(id, true); ok(ran.length === 1 && !sch.info()[0].lastError, '1 풀리면 예약이 다시 돎');
}

// 2) 로컬 AI 추천·설치
let have = [], pulls = [], pullMode = 'ok', up = true;
const fake = http.createServer((q, r) => { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', async () => {
  if (!up) return q.socket.destroy();
  if (q.url === '/api/version') return r.end('{"version":"0"}'); if (q.url === '/api/tags') return r.end(JSON.stringify({ models: have }));
  if (q.url === '/api/pull') { const { model } = JSON.parse(b); pulls.push(model); const w = (o) => r.write(`${JSON.stringify(o)}\n`); w({ status: 'pulling manifest' });
    for (let i = 1; i <= 4; i++) { w({ status: 'x', digest: 'd', total: 100, completed: i * 25 }); await sleep(pullMode === 'slow' ? 600 : 5); if (r.destroyed) return; }
    if (pullMode === 'cut') return r.end(`${JSON.stringify({ error: 'connection reset' })}\n`); have.push({ name: model, size: 3.3e9 }); w({ status: 'success' }); return r.end(); }
  r.statusCode = 404; r.end('{}'); }); });
await new Promise((r) => fake.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${fake.address().port}`;
{
  ok(recommend({ vramGB: 8, ramGB: 32 }) === 'qwen3.5:4b' && recommend({ vramGB: 12, ramGB: 32 }) === 'qwen3.5:9b' && recommend({ vramGB: 0, ramGB: 16 }) === 'qwen3.5:4b' && recommend({ vramGB: 0, ramGB: 8 }) === 'qwen3.5:2b' && recommend({ vramGB: 0, ramGB: 4 }) === null, '2 컴퓨터 사양에 맞는 추천');
  ok(fit(13.8, { vramGB: 8, ramGB: 16 }) === 'no' && fit(6.6, { vramGB: 8, ramGB: 32 }) === 'slow', '2 빠름·느림·무리');
  const log = [], msgs = []; let installed = false, signed = true, free = 100, file = null; up = false;
  const mk = () => new LocalSetup({ url, broadcast: (o) => msgs.push(o.job), refresh: async () => log.push('refresh'), deps: { find: () => (installed ? 'C:\\x' : null), vram: async () => 8, ramGB: () => 32, free: async () => free, waitMs: 5,
    download: async (u, f, o) => { file = f; log.push('download'); fs.writeFileSync(f, 'x'); o.onProgress(50, 100); }, signed: async () => signed, runSetup: async () => { log.push('setup'); installed = true; }, startApp: () => { log.push('start'); up = true; } } });
  let l = mk(), i = await l.info(); ok(!i.installed && !i.running && !i.owned.length && i.rec === 'qwen3.5:4b' && i.more.length === CATALOG.length && !log.length, '2 추천을 보기만 하면 아무것도 받지 않음');
  signed = false; await l.start('qwen3.5:4b'); await l.done; ok(l.job.state === 'error' && /서명/.test(l.job.error) && !log.includes('setup') && !fs.existsSync(file), '2 서명이 다르면 실행하지 않고 파일을 지움');
  signed = true; log.length = 0; await l.start('qwen3.5:4b'); await l.done; ok(l.job.state === 'done' && log.join() === 'download,setup,start,refresh' && pulls.at(-1) === 'qwen3.5:4b' && !fs.existsSync(file), '2 프로그램 설치 → 켜기 → 모델 받기 → 목록 새로');
  ok(['app', 'install', 'start', 'model'].every((s) => msgs.some((m) => m.step === s)), '2 진행 단계를 알림');
  i = await l.info(); ok(i.owned[0].id === 'qwen3.5:4b' && i.ownedRec === 'qwen3.5:4b' && !i.more.some((m) => m.id === 'qwen3.5:4b'), '2 받은 모델은 바로 쓰는 쪽으로');
  let e = null; try { await l.start('evil/model'); } catch (x) { e = x; } ok(/목록에 없는/.test(e?.message), '2 목록 밖 이름은 거절');
  free = 3; await l.start('qwen3.5:9b'); await l.done; ok(/저장 공간/.test(l.job.error), '2 저장 공간이 모자라면 받기 전에 알림'); free = 100;
  pullMode = 'cut'; await l.start('gemma4:e2b'); await l.done; ok(l.job.state === 'error' && /이어서/.test(l.job.error), '2 받다가 끊기면 쉬운 말로');
  pullMode = 'slow'; await l.start('gemma4:e2b'); await sleep(300); let dup = null; try { await l.start('qwen3.5:2b'); } catch (x) { dup = x; } ok(!!dup, '2 한 번에 하나만'); l.cancel(); await l.done; ok(l.job.state === 'stopped' && !l.job.error, '2 그만두기'); pullMode = 'ok';
  const hop = (locs) => { let k = 0; return async () => (k < locs.length ? new Response(null, { status: 302, headers: { location: locs[k++] } }) : new Response('abc', { headers: { 'content-length': '3' } })); };
  const out = path.join(tmp, 'd.exe'); await download('https://ollama.com/a', out, { fetchImpl: hop(['https://github.com/b', 'https://release-assets.githubusercontent.com/c']) }); ok(fs.readFileSync(out, 'utf8') === 'abc', '2 정해진 곳으로만 따라가 받음');
  for (const bad of ['https://evil.com/x', 'http://github.com/x', 'https://githubusercontent.com.evil.com/x']) { let x = null; try { await download('https://ollama.com/a', out, { fetchImpl: hop([bad]) }); } catch (y) { x = y; } ok(/주소/.test(x?.message), `2 다른 주소는 거절(${new URL(bad).hostname})`); }
}

// 3) 화면
const req = createRequire(import.meta.url); let pw = null;
for (const c of [process.env.PLAYWRIGHT_CORE, 'playwright', 'playwright-core'].filter(Boolean)) { try { pw = req(c); break; } catch {} }
if (!pw?.chromium) console.log('SKIP 3 화면(playwright 없음)');
else {
  have = [{ name: 'qwen3.5:4b', size: 3.3e9 }, { name: 'granite4:3b', size: 2.1e9 }]; up = true;
  const st = fs.mkdtempSync(path.join(os.tmpdir(), 'iris-r5-st-')), mods = fs.mkdtempSync(path.join(os.tmpdir(), 'iris-r5-md-')), WT = fs.mkdtempSync(path.join(os.tmpdir(), 'iris-r5-가-')), W = path.join(WT, '수행평가'); fs.mkdirSync(W);
  fs.writeFileSync(path.join(st, 'sessions.json'), JSON.stringify([{ id: 'sa', agent: 'claude', model: 'opus', modelLabel: 'Opus', effort: 'high', cwd: W, title: '수행평가 채점 기준', titleSource: 'user', status: 'exited', sessionId: '00000000-0000-4000-8000-000000000001', createdAt: new Date().toISOString(), pid: 0 }]));
  fs.writeFileSync(path.join(st, 'tutorial.json'), JSON.stringify({ doneAt: new Date().toISOString(), skipped: true, count: 1, step: 'd1' }));
  fs.writeFileSync(path.join(st, 'settings.json'), JSON.stringify({ intro: false, privacyCheck: false, sharePeople: 4, updatedAt: new Date().toISOString(), voice: { preload: false } }));
  const d = spawn(process.execPath, [path.join(ROOT, 'daemon', 'server.mjs')], { cwd: ROOT, stdio: 'ignore', windowsHide: true, env: { ...process.env, IRIS_FACE_PORT: '3459', IRIS_FACE_STATE: st, IRIS_FACE_MODULES: mods, IRIS_FACE_AUTO_RESUME: '0', IRIS_FACE_UPDATE_CHECK: '0', IRIS_FACE_GEMINI_USAGE: '0', IRIS_FACE_SCHEDULE: '0', IRIS_OLLAMA_URL: url } });
  const cap = process.env.IRIS_CAPTURE_DIR; let b = null;
  try {
    let on = false; for (let i = 0; i < 80 && !on; i++) { await sleep(250); try { on = (await fetch('http://127.0.0.1:3459/api/health')).ok; } catch {} } ok(on, '3 시험 데몬(3459)');
    b = await pw.chromium.launch(process.env.PLAYWRIGHT_CORE ? { channel: 'msedge' } : {}); const ctx = await b.newContext({ viewport: { width: 1360, height: 820 } }), p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
    const shot = async (n) => { if (cap) { await p.waitForTimeout(350); await p.screenshot({ path: path.join(cap, `r5-${n}.png`) }); } };
    await p.addInitScript((v) => localStorage.setItem('iris.release.seen', v), JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).iris.release);
    let use = { mineWeek: 0.1, mine5h: 0.02 }; const week = Date.now() + 3 * 86_400_000, h5 = Date.now() + 2 * 3600_000; let sends = 0, switched = null;
    await p.route('**/api/usage/share', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ enabled: true, anthropic: { account: 'a', accountWeek: 0.6, account5h: 0.5, reset: new Date(week).toISOString(), reset5h: new Date(h5).toISOString(), at: Date.now(), ...use } }) }));
    await p.route('**/api/sessions/sa/send', (r) => { sends++; return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); });
    await p.route('**/api/sessions/sa/switch', (r) => { switched = JSON.parse(r.request().postData()); return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); });
    await p.goto('http://127.0.0.1:3459/'); await p.waitForSelector('#session-list .srow'); await p.waitForTimeout(2000); await p.click('.srow[data-id="sa"]');
    const setUse = async (u) => { use = u; await p.evaluate(() => document.dispatchEvent(new CustomEvent("iris:share-refresh"))); await p.waitForTimeout(300); }, T = '#composer-text', title = () => p.locator('#dlg-title').textContent(), dlg = () => p.locator('#dlg:not([hidden])').count();
    ok(await p.locator('#share-band').isHidden(), '3 몫이 넉넉하면 띠 없음');
    await setUse({ mineWeek: 0.21, mine5h: 0.02 }); ok(/얼마 안 남았어요/.test(await p.locator('#share-band').textContent()) && await p.locator('.toast', { hasText: '얼마 안 남았어요' }).count() === 1, '3 80% 에 미리 알림');
    await setUse({ mineWeek: 0.27, mine5h: 0.02 }); ok(/이번 주 내 몫을 다 썼어요/.test(await p.locator('#share-band').textContent()) && /부터 다시 쓸 수 있어요/.test(await p.locator('#share-band').textContent()), '3 다 쓰면 띠에 메시지와 때');
    ok(await p.locator('.toast', { hasText: '이번 주 내 몫을 다 썼어요' }).count() === 1 && /다 썼어요/.test(await p.locator('#local-usage').textContent()) && /다 썼어요/.test(await p.locator('#dock-usage').textContent()), '3 알림·머리줄·배지에도'); ok(await p.evaluate(() => { const a = document.querySelector('#share-band').getBoundingClientRect(), c = document.querySelector('#composer').getBoundingClientRect(); return Math.abs(a.width - c.width) < 2 && [...document.querySelectorAll('.toast')].every((t) => t.getBoundingClientRect().bottom <= a.top); }), '3 띠는 입력창 폭 · 알림이 가리지 않음'); await shot('over');
    await setUse({ mineWeek: 0.28, mine5h: 0.02 }); ok(await p.locator('.toast:not(.out)', { hasText: '이번 주 내 몫을 다 썼어요' }).count() === 1, '3 같은 알림은 한 번만');
    await p.fill(T, '예시를 더 넣어 줘'); await p.click('#btn-send'); ok(await dlg() === 1 && await title() === '내 몫을 다 썼어요', '3 보내면 멈춤 창'); await shot('stop');
    await p.keyboard.press('Escape'); await p.waitForTimeout(200); ok(sends === 0 && await p.inputValue(T) === '예시를 더 넣어 줘', '3 닫으면 안 보내고 글은 그대로');
    await p.click('#btn-send'); await p.click('#dlg-extra'); await p.waitForTimeout(400); ok(sends === 1 && await p.inputValue(T) === '', '3 이번만 더 쓰기 = 그 요청만');
    await p.fill(T, '한 번 더'); await p.click('#btn-send'); await p.waitForTimeout(200); ok(sends === 1 && await dlg() === 1, '3 다음 요청은 다시 멈춤');
    // 다른 AI 로 이어 하기
    await p.click('#dlg-ok'); await p.waitForTimeout(200); ok(await title() === '어떤 AI로 이어 할까요?' && await p.locator('.share-pick input[value=local]').count() === 1 && await p.locator('.share-pick input[value=claude]').count() === 0, '3 다 쓴 AI 는 빼고 고르기'); await shot('pick');
    await p.click('#dlg-extra'); await p.waitForSelector('.ls-row'); ok(await p.locator('#local-setup .ls-row.rec [data-ls=use]').getAttribute('data-id') === 'qwen3.5:4b', '3 로컬 AI 추천'); await shot('local');
    await p.keyboard.press('Escape'); await p.waitForTimeout(100); ok(await p.locator('#local-setup').isHidden(), '3 Esc 로 닫기');
    await p.click('[data-share=move]'); await p.click('#dlg-extra'); await p.waitForSelector('.ls-row'); await p.click('[data-ls=use][data-id="qwen3.5:4b"]'); await p.waitForTimeout(200); ok(/로컬 AI/.test(await p.locator('#dlg-msg').textContent()), '3 넘기기 전에 확인');
    await p.click('#dlg-cancel'); await p.waitForTimeout(200); ok(!switched && await p.locator('#setup').isHidden(), '3 그만두면 원래 대화 그대로');
    await p.click('[data-share=move]'); await p.click('#dlg-extra'); await p.waitForSelector('.ls-row'); await p.click('[data-ls=use][data-id="qwen3.5:4b"]'); await p.waitForTimeout(200); await p.click('#dlg-ok'); await p.waitForTimeout(400); ok(switched?.agent === 'local' && switched.model === 'qwen3.5:4b' && await p.inputValue(T) === '한 번 더', '3 고른 로컬 AI 로 넘어가고 쓰던 글은 남음');
    // 5시간 · 풀림 · 묻기만
    await setUse({ mineWeek: 0.1, mine5h: 0.3 }); ok(/5시간 내 몫을 다 썼어요/.test(await p.locator('#share-band').textContent()), '3 5시간 몫 메시지');
    await setUse({ mineWeek: 0.1, mine5h: 0.01 }); ok(await p.locator('#share-band').isHidden(), '3 풀리면 띠가 사라짐');
    await p.evaluate(() => Settings.show('account')); await p.waitForTimeout(300); ok(await p.locator('#st-sharestop').isChecked(), '3 멈추기가 기본'); await p.locator('.st-team').scrollIntoViewIfNeeded(); await shot('setting'); await p.click('#st-sharestop'); await p.evaluate(() => Settings.hide());
    await setUse({ mineWeek: 0.3, mine5h: 0.01 }); await p.click('#btn-send'); await p.waitForTimeout(200); ok(await p.locator('#dlg-ok').textContent() === '그래도 보내기', '3 끄면 묻기만'); await p.click('#dlg-ok'); await p.waitForTimeout(400); ok(sends === 2, '3 묻기에서 보내기');
    ok((await (await fetch('http://127.0.0.1:3459/api/settings')).json()).shareStop === false, '3 예약도 같은 설정을 봄(데몬 저장)');
    // 모델 받기(가짜) · 휴대폰 폭
    pullMode = 'slow'; await p.evaluate(() => { Settings.show('session'); document.querySelector('#st-localai').click(); }); await p.waitForSelector('.ls-row'); await p.click('[data-ls=get][data-id="qwen3.5:2b"]'); await p.waitForTimeout(1300); ok(/모델을 받는 중 · \d+%/.test(await p.locator('.ls-job').textContent()), '3 받는 동안 진행률'); await shot('pull');
    await p.waitForFunction(() => document.querySelector('[data-ls=use][data-id="qwen3.5:2b"]'), null, { timeout: 8000 }); ok(true, '3 다 받으면 바로 쓸 수 있는 목록으로');
    await p.setViewportSize({ width: 400, height: 760 }); ok(await p.evaluate(() => { const r = document.querySelector('.ls-box').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }), '3 좁은 창에서도 안 잘림'); await shot('narrow');
    ok(!errs.length, `3 화면 오류 없음 ${errs.join(' / ')}`);
  } catch (e) { ok(false, `3 화면 시험 중단: ${e.message.split('\n').slice(0, 3).join(' ')}`); } finally { await b?.close(); try { await fetch('http://127.0.0.1:3459/api/shutdown', { method: 'POST' }); } catch {} await sleep(500); d.kill(); await sleep(300); [st, mods, WT].forEach(rm); }
}
fake.close(); rm(tmp); console.log(`\n${pass} PASS / ${fail} FAIL`); process.exit(fail ? 1 : 0);
