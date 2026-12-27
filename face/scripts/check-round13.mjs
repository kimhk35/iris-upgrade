// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
// 고도화 13차 검사(P18 2026-12-17): 1 다시 볼 때 계산 · 2 화면(줄 세우기 · 이어 묻기 · 메모 · 다시 보기, 시험 데몬 3459 + 헤드리스 Edge) · 3 작은 질문 칸 · 화면 찍기(진짜 시험 Electron 창, 화면 그림은 가짜).   npm run verify:round13
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

let pass = 0, fail = 0; const ok = (c, n) => { if (c) { pass++; console.log(`PASS ${n}`); } else { fail++; console.log(`FAIL ${n}`); } };
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iris-r13-')), cap = process.env.IRIS_CAPTURE_DIR;

{ // 1 때
  const w = {}, box = { window: w, localStorage: { getItem: () => null, setItem() {} }, document: {}, Date, setInterval() {} }; vm.createContext(box); vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'sharejudge.js'), 'utf8'), box); vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'memo.js'), 'utf8'), box);
  const c = (...a) => w.Later.choices(new Date(...a)).map((x) => x[0]).join(), v = (i, ...a) => w.Later.choices(new Date(...a))[i][1];
  ok(c(2026, 1, 28, 14) === '1시간 뒤,오늘 저녁 7시,내일 아침 9시' && c(2026, 1, 28, 20) === '1시간 뒤,내일 저녁 7시,내일 아침 9시' && c(2026, 1, 28, 1) === '1시간 뒤,오늘 저녁 7시,오늘 아침 9시', '1 지난 때는 고를 수 없음');
  ok(v(2, 2026, 1, 28, 14) === new Date(2026, 2, 1, 9).getTime() && v(1, 2026, 11, 31, 22) === new Date(2027, 0, 1, 19).getTime(), '1 달과 해가 바뀌어도');
  ok(w.Later.label(new Date(2026, 2, 1, 9), new Date(2026, 1, 28, 23).getTime()) === '내일 오전 9시' && w.Later.label(new Date(2026, 1, 28, 12, 5), new Date(2026, 1, 28, 9).getTime()) === '오늘 오후 12시 5분', '1 때를 읽기 쉽게');
}

const req = createRequire(import.meta.url); let pw = null; for (const c of [process.env.PLAYWRIGHT_CORE, 'playwright', 'playwright-core'].filter(Boolean)) { try { pw = req(c); break; } catch {} }
if (!pw?.chromium) console.log('SKIP 2·3 화면(playwright 없음)');
else {
  const st = path.join(tmp, 'ui'), mods = path.join(tmp, 'md'), W = path.join(tmp, '여행 계획'); for (const d of [st, mods, W]) fs.mkdirSync(d, { recursive: true });
  const ago = (n) => new Date(Date.now() - n * 864e5).toISOString(); let seq = 0;
  const line = (role, text, at) => JSON.stringify(role === 'user' ? { type: 'user', uuid: 'u' + ++seq, timestamp: at, message: { role, content: text } } : { type: 'assistant', uuid: 'a' + ++seq, timestamp: at, message: { id: 'm' + seq, role, model: 'claude', content: [{ type: 'text', text }], stop_reason: 'end_turn' } }) + '\n';
  const file = (n) => path.join(tmp, n + '.jsonl'), add = (n, l, at = new Date().toISOString()) => fs.appendFileSync(file(n), l.map(([r, t]) => line(r, t, at)).join(''));
  add('a', [['user', '김치볶음밥 만드는 법 알려 줘'], ['assistant', '잘 익은 김치를 먼저 볶고, 밥을 넣어 센 불에 볶아요. 마지막에 참기름을 조금 둘러요.']], ago(0)); add('b', [['user', '화분에 물은 언제 줘?'], ['assistant', '흙이 마르면 물을 주세요.']], ago(1)); add('c', [['user', '자전거 골라 줘'], ['assistant', '가벼운 것이 좋아요.']], ago(2));
  const card = (id, no, title, more) => ({ id: 's' + id, agent: 'claude', model: 'opus', modelLabel: 'Opus', effort: 'high', cwd: W, title, titleSource: 'user', status: 'exited', sessionId: '00000000-0000-4000-8000-00000000000' + no, recordPath: file(id), startedAt: ago(60), pid: null, ...more });
  fs.writeFileSync(path.join(st, 'sessions.json'), JSON.stringify([card('a', 1, '김치볶음밥'), card('b', 2, '화분 키우기', { pinned: true }), card('c', 3, '자전거 고르기')]));
  fs.writeFileSync(path.join(st, 'tutorial.json'), JSON.stringify({ doneAt: ago(0), skipped: true, count: 1, step: 'd1' })); fs.writeFileSync(path.join(st, 'settings.json'), JSON.stringify({ intro: false, theme: process.env.IRIS_R13_THEME || undefined, updatedAt: ago(0), voice: { preload: false } }));
  const env = { ...process.env, IRIS_FACE_PORT: '3459', IRIS_FACE_STATE: st, IRIS_FACE_MODULES: mods, IRIS_FACE_AUTO_RESUME: '0', IRIS_FACE_UPDATE_CHECK: '0', IRIS_FACE_GEMINI_USAGE: '0', IRIS_FACE_SCHEDULE: '0' }; delete env.ELECTRON_RUN_AS_NODE;
  const alive = async () => { try { return (await fetch('http://127.0.0.1:3459/api/health')).ok; } catch { return false; } };
  if (await alive()) { console.log('FAIL 포트 3459 가 이미 쓰이는 중 — 시험 중단'); process.exit(1); }
  const d = spawn(process.execPath, [path.join(ROOT, 'daemon', 'server.mjs')], { cwd: ROOT, stdio: 'ignore', windowsHide: true, env });
  const rel = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).iris.release; let b = null, p = null, el = null, elPid = 0;
  const shoot = async (page, n) => { if (cap) { await page.waitForTimeout(350); await page.screenshot({ path: path.join(cap, 'r13-' + n + '.png') }); } };
  const open = (page, id, re) => page.click(`.srow[data-id="${id}"]`).then(() => page.waitForFunction((r) => new RegExp(r).test(document.querySelector('#chat').textContent), re));
  const cards = () => JSON.parse(fs.readFileSync(path.join(st, 'sessions.json'), 'utf8')), cardOf = (id) => { const j = cards(); return (Array.isArray(j) ? j : j.sessions).find((x) => x.id === id); };
  try {
    let on = false; for (let i = 0; i < 80 && !on; i++) { await sleep(250); on = await alive(); } ok(on, '2 시험 데몬(3459)');
    b = await pw.chromium.launch({ ...(process.env.PLAYWRIGHT_CORE ? { channel: 'msedge' } : {}) }); p = await (await b.newContext({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: cap ? 2 : 1 })).newPage(); p.setDefaultTimeout(15000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript((v) => { localStorage.setItem('iris.release.seen', v); const R = window.WebSocket; window.WebSocket = class extends R { constructor(...a) { super(...a); window.__ws = this; } }; document.hasFocus = () => true; window.__os = []; window.Notification = class { static permission = 'granted'; constructor(t, o) { window.__os.push({ t, ...o }); } close() {} }; }, rel);
    const say = (o) => p.evaluate((x) => window.__ws.onmessage({ data: JSON.stringify(x) }), o), busy = (id) => say({ type: 'status', id, status: 'busy' }), idle = (id, done = true) => say({ type: 'status', id, status: 'idle', done });
    const sent = []; let broken = false; await p.route('**/api/sessions/*/send', (r) => { if (broken) return r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"시험 실패"}' }); sent.push([r.request().url().split('/').at(-2), r.request().postDataJSON().text]); r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
    const ask = async (t) => { await p.fill('#composer-text', t); await p.keyboard.press('Enter'); await p.waitForTimeout(150); }, Q = p.locator('#queue'), items = () => p.locator('#queue li > span').allTextContents(), WAIT = 1300;
    await p.goto('http://127.0.0.1:3459/'); await p.waitForSelector('.srow[data-id="sa"]'); ok(await p.locator('#btn-shot').isHidden(), '2 브라우저로 열면 화면 찍기 단추 없음');

    // 1 줄 세우기
    await open(p, 'sa', '참기름'); await idle('sa'); await ask('바로 가는 질문'); ok(sent.length === 1 && await Q.isHidden(), '2 쉬는 중이면 전처럼 바로 보냄');
    await busy('sa'); await ask('남은 재료로 만들 수 있는 국은?'); await ask('덜 맵게 하려면?'); await ask('도시락에 넣어도 돼?'); ok(sent.length === 1 && (await items()).join('|') === '남은 재료로 만들 수 있는 국은?|덜 맵게 하려면?|도시락에 넣어도 돼?' && await p.inputValue('#composer-text') === '', '2 답하는 동안에는 줄에'); ok(/줄 세운 질문 3/.test(await p.locator('.srow[data-id="sa"]').textContent()), '2 작업목록에도 몇 개인지'); await shoot(p, 'queue');
    await p.locator('#queue [data-q="del"]').nth(1).click(); ok((await items()).length === 2, '2 하나씩 빼기');
    await say({ type: 'status', id: 'sa', status: 'attention', done: true }); await p.waitForTimeout(WAIT); ok(sent.length === 1 && /허락을 기다리는/.test(await Q.textContent()), '2 허락을 기다리면 보내지 않음');
    await busy('sa'); await idle('sa'); await p.waitForTimeout(WAIT); ok(sent.length === 2 && sent[1].join() === 'sa,남은 재료로 만들 수 있는 국은?' && (await items()).length === 1, '2 답이 끝나면 하나만 보냄');
    await busy('sa'); await p.waitForTimeout(WAIT); ok(sent.length === 2, '2 다음 답이 끝날 때까지 기다림'); await open(p, 'sc', '가벼운'); ok(await Q.isHidden(), '2 다른 대화에는 그 대화의 줄만'); await idle('sa'); await p.waitForTimeout(WAIT); ok(sent.length === 3 && sent[2].join() === 'sa,도시락에 넣어도 돼?', '2 다른 대화를 보고 있어도 제 대화로'); await busy('sa'); await idle('sa');
    await open(p, 'sa', '참기름'); await busy('sa'); await ask('멈추면 기다릴 질문'); await p.evaluate(() => document.querySelector('#composer-text').focus()); await p.keyboard.press('Escape'); await idle('sa'); await p.waitForTimeout(WAIT); ok(sent.length === 3 && /작업을 멈춰서/.test(await Q.textContent()), '2 Esc 로 멈추면 줄도 멈춤'); await shoot(p, 'queue-hold');
    await p.click('[data-q="go"]'); await p.waitForTimeout(WAIT); ok(sent.length === 4 && await Q.isHidden(), '2 이어서 보내기'); await busy('sa'); await ask('지금 바로'); await p.click('[data-q="now"]'); await p.waitForTimeout(200); ok(sent.length === 5 && sent[4][1] === '지금 바로', '2 지금 보내기'); await idle('sa');
    await busy('sa'); await ask('실패할 질문'); broken = true; await idle('sa'); await p.waitForTimeout(WAIT); ok(/보내지 못했어요. 시험 실패/.test(await Q.textContent()) && (await items()).length === 1, '2 보내기에 실패해도 글이 남음'); broken = false;
    await p.reload(); await p.waitForSelector('.srow[data-id="sa"]'); await open(p, 'sa', '참기름'); await idle('sa'); await p.waitForTimeout(WAIT); ok(sent.length === 5 && /다시 켜서/.test(await Q.textContent()), '2 껐다 켜면 남아 있되 저절로 보내지 않음'); await p.click('[data-q="del"]');

    let use = { mineWeek: 0.3, mine5h: 0 }; await p.route('**/api/usage/share', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ enabled: true, anthropic: { account: 'a', accountWeek: 0.6, account5h: 0.5, reset: new Date(Date.now() + 864e5).toISOString(), reset5h: new Date(Date.now() + 36e5).toISOString(), at: Date.now(), ...use } }) }));
    const quota = async () => { await p.evaluate(() => { Settings.get().sharePeople = 4; document.dispatchEvent(new CustomEvent('iris:share-refresh')); }); await p.waitForTimeout(700); }; await busy('sa'); await ask('몫이 남으면 보낼 질문'); await quota(); await idle('sa'); await p.waitForTimeout(WAIT); ok(sent.length === 5 && /내 몫을 다 써서/.test(await Q.textContent()) && await p.locator('#dlg').isHidden(), '2 내 몫을 다 쓰면 묻지 않고 기다림');
    use = { mineWeek: 0.05, mine5h: 0 }; await quota(); await p.waitForTimeout(6500); ok(sent.length === 6 && await Q.isHidden(), '2 몫이 돌아오면 이어서 보냄'); await p.evaluate(() => { Settings.get().sharePeople = 1; }); await busy('sa'); await idle('sa'); await open(p, 'sc', '가벼운'); await open(p, 'sa', '참기름');

    // 2 이어 묻기
    await idle('sa'); const F = p.locator('#chat .follow button'); ok(await F.count() === 5 && await p.locator('#chat .msg.assistant').last().locator('.follow').count() === 1, '2 마지막 답 아래 단추 다섯(15차에 「한 일 확인」)'); ok(!/더 짧게/.test(await p.locator('#chat').textContent()), '2 단추 글자는 대화 글에 섞이지 않음'); await shoot(p, 'follow');
    const n = sent.length; await p.fill('#composer-text', '쓰던 글'); await F.nth(0).click(); ok(await p.inputValue('#composer-text') === '쓰던 글\n\n방금 답을 세 문장으로 줄여 줘.' && sent.length === n, '2 넣기만 하고 보내지 않음, 쓰던 글은 그대로'); await p.fill('#composer-text', ''); await busy('sa'); ok(await F.count() === 0, '2 답하는 동안에는 숨김'); await idle('sa');

    // 5 메모
    const M = p.locator('#memo'), T = p.locator('#memo-t'); ok(await M.isHidden(), '2 메모가 없으면 자리 없음'); await p.click('#btn-more'); await p.click('#btn-memo'); ok(await p.evaluate(() => document.activeElement.id) === 'memo-t', '2 ⋯ 에서 메모 열기'); await p.keyboard.type('동생이 매운 것을 못 먹음 1'); await p.waitForTimeout(900);
    ok(cardOf('sa').note === '동생이 매운 것을 못 먹음 1', '2 이 컴퓨터에 저장'); await shoot(p, 'memo'); await idle('sa'); await p.keyboard.type('2'); ok(await T.inputValue() === '동생이 매운 것을 못 먹음 12', '2 목록이 새로 와도 쓰던 메모 그대로'); await p.keyboard.press('Escape'); ok(await M.isVisible() && await p.evaluate(() => document.activeElement.id) === 'composer-text', '2 Esc 는 메모에서 나오기만');
    await p.waitForTimeout(300); ok(/메모/.test(await p.locator('.srow[data-id="sa"] .smeta').textContent()), '2 목록에 메모 표시'); await open(p, 'sc', '가벼운'); ok(await M.isHidden(), '2 다른 대화에는 안 보임'); await open(p, 'sa', '참기름'); ok(await T.inputValue() === '동생이 매운 것을 못 먹음 12', '2 다시 열면 보임');
    await p.click('#memo-x'); ok(await M.isHidden(), '2 접기'); await p.locator('.srow[data-id="sa"]').click({ button: 'right' }); await p.click('[data-act="memo"]'); ok(await M.isVisible(), '2 줄 메뉴에서 열기'); await T.fill(''); await p.waitForTimeout(900); ok(!('note' in cardOf('sa')), '2 비우면 지워짐'); ok(!sent.some((x) => /못 먹음/.test(x[1])), '2 메모는 AI에게 가지 않음');

    // 6 나중에 다시 보기
    const rows = () => p.locator('.srow .stitle').allTextContents(), heads = () => p.locator('.sgroup').allTextContents(); await p.locator('.srow[data-id="sc"]').click({ button: 'right' }); await p.click('[data-act="later"]'); ok(await p.locator('[data-later]').count() === 3, '2 고를 때 셋'); await shoot(p, 'later'); await p.locator('[data-later]').first().click(); await p.waitForTimeout(500);
    ok(Math.abs(cardOf('sc').later - Date.now() - 36e5) < 9000 && /다시 보기/.test(await p.locator('.srow[data-id="sc"] .smeta').textContent()) && (await rows())[0] === '화분 키우기', '2 정하면 목록에 때가 보이고 자리는 그대로');
    await p.evaluate(() => fetch('/api/sessions/sc/later', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ at: Date.now() - 1000 }) })); await p.waitForFunction(() => /다시 볼 때예요/.test(document.querySelector('#toasts')?.textContent || '')); ok((await rows()).join() === '자전거 고르기,화분 키우기,김치볶음밥' && (await heads()).join() === '다시 볼 대화,고정됨,대화', '2 때가 되면 알리고 맨 위로'); await shoot(p, 'due');
    const toasts = () => p.locator('.toast', { hasText: '다시 볼 때예요' }).count(); await p.reload(); await p.waitForSelector('.srow'); await p.waitForTimeout(11000); ok(await toasts() === 0 && (await rows())[0] === '자전거 고르기', '2 한 번만 알리고, 열어 볼 때까지 맨 위에'); await open(p, 'sc', '가벼운'); await p.waitForTimeout(400); ok((await rows())[0] === '화분 키우기' && !('later' in cardOf('sc')), '2 열어 보면 제자리로');
    await p.keyboard.press('Control+1'); await p.waitForFunction(() => /참기름/.test(document.querySelector('#chat').textContent)); ok(true, '2 Ctrl+1 은 화면에 보이는 1번 대화');
    const bad = await p.evaluate(async () => (await Promise.all([fetch('/api/sessions/zz/note', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }), fetch('/api/sessions/sa/later', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"at":"이상한 값"}' })])).map((r) => r.status)); ok(bad.join() === '404,200' && !('later' in cardOf('sa')), '2 이상한 값은 남기지 않음');
    ok(!errs.length, '2 화면 오류 없음 ' + errs.join(' / ')); await b.close(); b = null;

    // 3 작은 질문 칸 · 화면 찍기
    const exe = process.env.IRIS_ELECTRON || path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
    if (!pw._electron || !fs.existsSync(exe)) console.log('SKIP 3 작은 질문 칸 · 화면 찍기(electron 없음)');
    else {
      el = await pw._electron.launch({ executablePath: exe, args: [path.join(ROOT, 'app', 'electron', 'main.cjs'), '--port=3459'], cwd: ROOT, env }); elPid = await el.evaluate(() => process.pid); p = await el.firstWindow(); p.setDefaultTimeout(15000); await p.waitForSelector('.srow[data-id="sa"]'); await p.evaluate((v) => localStorage.setItem('iris.release.seen', v), rel); await p.reload(); await p.waitForSelector('.srow[data-id="sa"]'); const er = []; p.on('pageerror', (e) => er.push(e.message));
      const made = []; await p.route('**/api/sessions', (r) => { if (r.request().method() !== 'POST') return r.continue(); made.push(r.request().postDataJSON()); r.fulfill({ status: 200, contentType: 'application/json', body: '{"id":"sc"}' }); });
      const reg = () => el.evaluate(({ globalShortcut }) => globalShortcut.isRegistered('Control+Alt+Space')); await p.waitForTimeout(500); const got = await p.evaluate(() => Quick.state()); ok(got.on && got.ok === await reg(), `3 단축키 ${got.ok ? '등록' : '다른 프로그램이 쓰는 중'}`);
      await p.evaluate(() => Settings.show('session')); ok(await p.locator('#st-quick-sec').isVisible(), '3 설정에 보임'); await shoot(p, 'set'); await p.click('#st-quick'); await p.waitForTimeout(300); ok(!(await reg()), '3 끄면 단축키도 풀림'); await p.click('#st-quick'); await p.waitForTimeout(300);
      const pop = async (re, go) => { const w = el.waitForEvent('window', { timeout: 15000 }); await go(); const x = await w; await x.waitForLoadState(); ok(re.test(x.url()), '3 창 열림 ' + x.url().split('/').pop()); return x; };
      const q = await pop(/quick\.html/, () => p.click('#st-quick-try')); await q.waitForTimeout(500); const vis = () => el.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.isVisible()).map((w) => w.getTitle())); ok((await vis()).includes('IRIS에게 묻기'), '3 작은 질문 칸이 보임'); await q.fill('#q', '내일 비 와?'); await shoot(q, 'quick');
      await q.keyboard.press('Enter'); await p.waitForFunction(() => Settings.isOpen() === false); for (let i = 0; i < 40 && !made.length; i++) await sleep(150); ok(made[0]?.prompt === '내일 비 와?' && made[0]?.cwd === W && !(await vis()).includes('IRIS에게 묻기'), '3 Enter 면 새 대화로 보내고 칸은 닫힘');
      await p.evaluate(() => document.querySelector('#composer-text').value); await p.keyboard.press('Control+n'); await p.keyboard.press('Escape'); await p.fill('#composer-text', '쓰던 글'); await p.evaluate(() => Quick.open()); await q.waitForTimeout(500); await q.fill('#q', '둘째 질문'); await q.keyboard.press('Enter'); await p.waitForFunction(() => /둘째 질문/.test(document.querySelector('#composer-text').value)); ok(await p.inputValue('#composer-text') === '쓰던 글\n\n둘째 질문' && made.length === 1, '3 쓰던 글이 있으면 붙이기만'); await p.fill('#composer-text', '');
      await p.evaluate(() => Quick.open()); await q.waitForTimeout(400); await q.keyboard.press('Escape'); await q.waitForTimeout(200); ok(!(await vis()).includes('IRIS에게 묻기'), '3 Esc 로 닫힘');
      await el.evaluate(({ desktopCapturer, nativeImage, screen }) => { const d = screen.getPrimaryDisplay(), w = Math.round(d.size.width * d.scaleFactor), h = Math.round(d.size.height * d.scaleFactor), b = Buffer.alloc(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; b[o] = x < w / 2 ? 40 : 230; b[o + 1] = y < h / 2 ? 60 : 200; b[o + 2] = 120; b[o + 3] = 255; } const img = nativeImage.createFromBitmap(b, { width: w, height: h }); desktopCapturer.getSources = async () => [{ display_id: String(d.id), thumbnail: img }]; });
      await open(p, 'sa', '참기름'); await p.click('#btn-attach'); const s1 = await pop(/shot\.html/, () => p.click('#btn-shot')); await s1.waitForFunction(() => document.querySelector('img').naturalWidth > 0); await s1.waitForTimeout(300); const vw = await s1.evaluate(() => [innerWidth, innerHeight]); await s1.mouse.move(vw[0] / 2 - 100, 100); await s1.mouse.down(); await s1.mouse.move(vw[0] / 2 + 100, 220, { steps: 4 }); await shoot(s1, 'shot'); await s1.mouse.up().catch(() => {});
      await p.waitForSelector('#attach-list .attach'); const png = await p.locator('#attach-list code').first().getAttribute('title'), size = await el.evaluate(({ nativeImage, screen }, f) => { const i = nativeImage.createFromPath(f), z = i.getSize(), m = i.toBitmap(); return { ...z, k: screen.getPrimaryDisplay().scaleFactor, l: m[0], r: m[(z.width - 1) * 4] }; }, png); ok(Math.abs(size.width - 200 * size.k) <= 2 && Math.abs(size.height - 120 * size.k) <= 2 && size.l < 80 && size.r > 190, '3 고른 곳만 그림으로 붙음 ' + JSON.stringify(size)); await shoot(p, 'shot-attached');
      const back = () => el.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => /127\.0\.0\.1/.test(w.webContents.getURL())).getOpacity()); ok(await back() === 1 && (await vis()).every((x) => !/찍기/.test(x)), '3 덮개가 사라지고 IRIS가 돌아옴');
      await p.click('#btn-attach'); const s2 = await pop(/shot\.html/, () => p.click('#btn-shot')); await s2.waitForTimeout(600); await s2.keyboard.press('Escape').catch(() => {}); await p.waitForTimeout(600); ok(await p.locator('#attach-list .attach').count() === 1 && await back() === 1, '3 Esc 면 그만둠');
      ok(!er.length, '3 화면 오류 없음 ' + er.join(' / '));
    }
  } catch (e) { ok(false, '시험 중단: ' + e.message.split('\n').slice(0, 14).join(' ') + ' @' + (e.stack.match(/check-round13\.mjs:\d+:\d+/) || '')); if (cap && p) await p.screenshot({ path: path.join(cap, 'r13-fail.png') }).catch(() => {}); } finally {
    await b?.close().catch(() => {}); try { await fetch('http://127.0.0.1:3459/api/shutdown', { method: 'POST' }); } catch {} await sleep(500); if (elPid) { spawnSync('taskkill', ['/PID', String(elPid), '/T', '/F'], { windowsHide: true }); await sleep(300); } d.kill(); await sleep(400); // 우리가 띄운 것만
  }
}
try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} console.log(`\n${pass} PASS / ${fail} FAIL`); process.exit(fail ? 1 : 0);
