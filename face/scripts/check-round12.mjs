// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
// 고도화 12차 검사(P18 2026-12-17): 1 날짜 묶음 계산 · 2 화면(목차와 접기 · 새 답 · 날짜별 · 소리 · 단축키, 시험 데몬 3459 + 헤드리스 Edge) · 3 작은 창(진짜 시험 Electron 창).   npm run verify:round12
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

let pass = 0, fail = 0; const ok = (c, n) => { if (c) { pass++; console.log(`PASS ${n}`); } else { fail++; console.log(`FAIL ${n}`); } };
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iris-r12-')), cap = process.env.IRIS_CAPTURE_DIR;

{ // 1 날짜
  const w = {}; vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'app', 'unread.js'), 'utf8'), { window: w, localStorage: { getItem: () => null, setItem() {} }, document: {}, Date });
  const now = new Date(2026, 2, 1, 0, 30), d = (...a) => w.DayGroup.of(new Date(...a), now);
  ok([d(2026, 2, 1, 0, 1), d(2026, 1, 28, 23, 59), d(2026, 1, 28, 0, 0), d(2026, 1, 27, 23, 59), d(2026, 1, 22, 0, 0), d(2026, 1, 21, 23, 59)].join() === '0,1,1,2,2,3', '1 자정과 달이 바뀌어도 오늘·어제·지난 7일');
  ok(w.DayGroup.of(undefined, now) === 3 && w.DayGroup.of('이상한 값', now) === 3, '1 때를 모르면 그 전');
}

const req = createRequire(import.meta.url); let pw = null; for (const c of [process.env.PLAYWRIGHT_CORE, 'playwright', 'playwright-core'].filter(Boolean)) { try { pw = req(c); break; } catch {} }
if (!pw?.chromium) console.log('SKIP 2·3 화면(playwright 없음)');
else {
  const st = path.join(tmp, 'ui'), mods = path.join(tmp, 'md'), W = path.join(tmp, '여행 계획'); for (const d of [st, mods, W]) fs.mkdirSync(d, { recursive: true });
  const ago = (n) => new Date(Date.now() - n * 864e5).toISOString(); let seq = 0;
  const line = (role, text, at) => JSON.stringify(role === 'user' ? { type: 'user', uuid: 'u' + ++seq, timestamp: at, message: { role, content: text } } : { type: 'assistant', uuid: 'a' + ++seq, timestamp: at, message: { id: 'm' + seq, role, model: 'claude', content: [{ type: 'text', text }], stop_reason: 'end_turn' } }) + '\n';
  const file = (n) => path.join(tmp, n + '.jsonl'), add = (n, l, at = new Date().toISOString()) => fs.appendFileSync(file(n), l.map(([r, t]) => line(r, t, at)).join(''));
  const day = (t, b) => `## ${t}\n\n${b}\n\n`, body = '아침에 도착해 바다부터 들러요. 물빛이 맑아 걷기만 해도 좋아요. 점심은 근처에서 고기국수를 먹고, 오후에는 숲길을 천천히 걸어요. '.repeat(8);
  const LONG = '제주도 3일 여행 계획이에요.\n\n' + day('첫째 날 · 동쪽 바다', body) + day('둘째 날 · 오름', body + '\n\n### 아침\n\n다랑쉬오름에 올라요.\n\n### 오후\n\n작은 책방을 둘러봐요.') + day('셋째 날 · 시장', body) + day('챙길 것', '얇은 겉옷과 편한 운동화를 챙겨요.');
  add('a', [['user', '제주도 3일 계획 짜 줘'], ['assistant', LONG]], ago(0)); add('b', [['user', '화분에 물은 언제 줘?'], ['assistant', '흙이 마르면 물을 주세요.']], ago(1)); add('c', [['user', '편지 써 줘'], ['assistant', '사랑하는 할머니께.']], ago(4)); add('d', [['user', '자전거 골라 줘'], ['assistant', '가벼운 것이 좋아요.']], ago(40));
  const card = (id, no, title) => ({ id: 's' + id, agent: 'claude', model: 'opus', modelLabel: 'Opus', effort: 'high', cwd: W, title, titleSource: 'user', status: 'exited', sessionId: '00000000-0000-4000-8000-00000000000' + no, recordPath: file(id), startedAt: ago(60), pid: null });
  fs.writeFileSync(path.join(st, 'sessions.json'), JSON.stringify([card('d', 4, '자전거 고르기'), card('a', 1, '제주도 여행 계획'), card('c', 3, '할머니 생신 편지'), card('b', 2, '화분 키우기')]));
  fs.writeFileSync(path.join(st, 'tutorial.json'), JSON.stringify({ doneAt: ago(0), skipped: true, count: 1, step: 'd1' })); fs.writeFileSync(path.join(st, 'settings.json'), JSON.stringify({ intro: false, theme: process.env.IRIS_R12_THEME || undefined, updatedAt: ago(0), voice: { preload: false } }));
  const env = { ...process.env, IRIS_FACE_PORT: '3459', IRIS_FACE_STATE: st, IRIS_FACE_MODULES: mods, IRIS_FACE_AUTO_RESUME: '0', IRIS_FACE_UPDATE_CHECK: '0', IRIS_FACE_GEMINI_USAGE: '0', IRIS_FACE_SCHEDULE: '0' }; delete env.ELECTRON_RUN_AS_NODE;
  const alive = async () => { try { return (await fetch('http://127.0.0.1:3459/api/health')).ok; } catch { return false; } };
  if (await alive()) { console.log('FAIL 포트 3459 가 이미 쓰이는 중 — 시험 중단'); process.exit(1); }
  const d = spawn(process.execPath, [path.join(ROOT, 'daemon', 'server.mjs')], { cwd: ROOT, stdio: 'ignore', windowsHide: true, env });
  const rel = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).iris.release; let b = null, p = null, el = null, elPid = 0;
  const shoot = async (page, n) => { if (cap) { await page.waitForTimeout(350); await page.screenshot({ path: path.join(cap, 'r12-' + n + '.png') }); } };
  const open = (page, id, re) => page.click(`.srow[data-id="${id}"]`).then(() => page.waitForFunction((r) => new RegExp(r).test(document.querySelector('#chat').textContent), re));
  try {
    let on = false; for (let i = 0; i < 80 && !on; i++) { await sleep(250); on = await alive(); } ok(on, '2 시험 데몬(3459)');
    b = await pw.chromium.launch({ ...(process.env.PLAYWRIGHT_CORE ? { channel: 'msedge' } : {}), args: ['--autoplay-policy=no-user-gesture-required'] }); p = await (await b.newContext({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: cap ? 2 : 1 })).newPage(); p.setDefaultTimeout(15000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript((v) => {
      localStorage.setItem('iris.release.seen', v); const R = window.WebSocket; window.WebSocket = class extends R { constructor(...a) { super(...a); window.__ws = this; } };
      window.__away = false; document.hasFocus = () => !window.__away; window.__tones = 0; const s = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (...a) { window.__tones++; return s.apply(this, a); };
      window.__os = []; window.Notification = class { static permission = 'granted'; constructor(t, o) { window.__os.push({ t, ...o }); } close() {} };
    }, rel);
    const say = (o) => p.evaluate((x) => window.__ws.onmessage({ data: JSON.stringify(x) }), o), away = (v) => p.evaluate((x) => { window.__away = x; window.dispatchEvent(new Event(x ? 'blur' : 'focus')); }, v);
    const finish = async (id) => { await say({ type: 'status', id, status: 'busy' }); await say({ type: 'status', id, status: 'idle', done: true }); };
    await p.goto('http://127.0.0.1:3459/'); await p.waitForSelector('.srow[data-id="sa"]'); ok(await p.locator('.snew').count() === 0, '2 처음에는 새 답 표시 없음'); ok(await p.locator('#btn-mini').isHidden(), '2 브라우저로 열면 작은 창 단추 없음');

    // 1 목차와 접기
    await open(p, 'sa', '챙겨요'); const nav = p.locator('#chat .toc button'), chat = (f) => p.evaluate(f);
    ok((await nav.evaluateAll((l) => l.map((x) => x.dataset.t))).join('|') === '첫째 날 · 동쪽 바다|둘째 날 · 오름|아침|오후|셋째 날 · 시장|챙길 것' && await p.locator('#chat .toc .toc-2').count() === 2, '2 제목이 목차로 · 작은 제목은 들여서');
    ok(!/첫째 날[\s\S]*첫째 날/.test(await p.locator('#chat').textContent()), '2 목차 글자는 대화 글에 섞이지 않음');
    await nav.nth(1).click(); await p.waitForTimeout(150); const at = await chat(() => document.querySelectorAll('.toc-b > h3')[1].getBoundingClientRect().top - document.querySelector('#chat').getBoundingClientRect().top); ok(at > 0 && at < 40, '2 목차를 누르면 그 자리로 ' + Math.round(at));
    ok(await nav.nth(1).getAttribute('aria-current') === 'true' && await p.locator('.toc [aria-current]').count() === 1, '2 읽는 곳 표시'); ok(await nav.first().isVisible() && await chat(() => document.querySelector('.toc').getBoundingClientRect().top >= document.querySelector('#chat').getBoundingClientRect().top - 1), '2 내려도 목차가 따라옴'); await shoot(p, 'toc');
    await nav.last().click(); await p.waitForTimeout(150); ok(await nav.last().getAttribute('aria-current') === 'true', '2 맨 끝 제목도 누른 것으로 표시');
    const F = p.locator('[data-fold]'), h = () => p.locator('#chat .msg.assistant .bubble').first().evaluate((e) => e.offsetHeight); const full = await h(); await F.click(); ok(await h() < 130 && full > 700 && await F.getAttribute('aria-expanded') === 'false' && await F.getAttribute('aria-label') === '답 펼치기' && await nav.first().isHidden(), `2 답 접기 ${full} → ${await h()}`); ok(await p.locator('#chat .msg.assistant').first().evaluate((e) => { const r = e.getBoundingClientRect(), c = document.querySelector('#chat').getBoundingClientRect(); return r.top >= c.top - 1 && r.top < c.bottom; }), '2 접은 답이 화면에 남음'); await shoot(p, 'fold');
    await open(p, 'sb', '마르면'); ok(await F.count() === 0 && await p.locator('.toc').count() === 0, '2 짧은 답에는 없음'); await open(p, 'sa', '챙겨요'); ok(await p.locator('.msg.folded').count() === 1, '2 다른 대화에 다녀와도 접힌 채');
    await p.keyboard.press('Control+f'); await p.fill('#fd-q', '다랑쉬오름'); await p.waitForTimeout(350); ok(await p.locator('.msg.folded').count() === 0 && await p.locator('#fd-n').textContent() === '1 / 1', '2 찾은 낱말이 접힌 답 속이면 펼침'); await p.keyboard.press('Escape');
    await F.click(); await p.locator('.msg.folded .bubble').click(); ok(await h() === full, '2 접힌 답을 눌러도 펼쳐짐');
    await p.locator('#chat [data-copy]').last().evaluate((x) => { window.__copy = x._copyText; }); ok(await chat(() => window.__copy) === LONG, '2 복사는 원래 글 그대로');
    await p.setViewportSize({ width: 900, height: 700 }); await p.waitForTimeout(200); ok(await chat(() => { const n = document.querySelector('.toc').getBoundingClientRect(), t = document.querySelector('.toc-b').getBoundingClientRect(), c = document.querySelector('#chat'); return n.bottom <= t.top + 5 && c.scrollWidth <= c.clientWidth; }), '2 좁은 창에서는 목차가 위로'); await p.setViewportSize({ width: 1360, height: 860 });

    // 3 새 답
    const row = (id) => p.locator(`.srow[data-id="${id}"]`), dot = (id) => row(id).locator('.snew').count(); await open(p, 'sb', '마르면'); await open(p, 'sa', '챙겨요');
    add('b', [['user', '분갈이는?'], ['assistant', '봄에 하는 것이 좋아요.'], ['user', '화분은?'], ['assistant', '한 치수 큰 것이 좋아요.']]); await finish('sb'); ok(await dot('sb') === 1 && await dot('sa') === 0, '2 안 보던 대화에 새 답 점');
    await say({ type: 'status', id: 'sc', status: 'busy' }); await say({ type: 'status', id: 'sc', status: 'attention', done: true }); ok(await dot('sc') === 0, '2 허락을 기다리는 것은 새 답이 아님'); await finish('sa'); ok(await dot('sa') === 0, '2 보고 있는 대화에는 안 붙음'); await shoot(p, 'unread');
    await p.reload(); await p.waitForSelector('.srow[data-id="sb"] .snew'); ok(true, '2 껐다 켜도 남음'); await open(p, 'sb', '마르면'); ok(await dot('sb') === 0, '2 열면 점이 사라짐'); await p.waitForFunction(() => /한 치수/.test(document.querySelector('#chat').textContent));
    const L = p.locator('.new-line'), next = () => L.evaluate((e) => e.nextElementSibling?.textContent || ''); ok(await L.count() === 1 && /봄에/.test(await next()), '2 「여기부터 새 답」이 처음 안 읽은 답 앞에'); await shoot(p, 'newline'); await open(p, 'sa', '챙겨요'); await open(p, 'sb', '한 치수'); ok(await L.count() === 0, '2 다시 열면 줄 없음');
    await away(true); add('b', [['assistant', '물빠짐 구멍도 보세요.']]); await p.waitForSelector('.new-line'); await finish('sb'); ok(/물빠짐/.test(await next()) && await dot('sb') === 1, '2 창이 뒤에 있는 동안 온 답 앞에도'); await away(false); ok(await dot('sb') === 0 && await L.count() === 1, '2 돌아오면 점만 사라지고 줄은 남음');
    await p.route('**/api/sessions/*/send', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' })); await p.fill('#composer-text', '고마워'); await p.click('#btn-send'); await p.waitForFunction(() => !document.querySelector('.new-line')); ok(true, '2 새로 물으면 줄이 사라짐'); await p.unroute('**/api/sessions/*/send');
    add('a', [['user', '숙소는?'], ['assistant', LONG], ['user', '버스는?'], ['assistant', LONG]]); await finish('sa'); await open(p, 'sa', '버스는'); await p.waitForTimeout(150); ok(await chat(() => { const n = document.querySelector('.new-line').getBoundingClientRect(), c = document.querySelector('#chat').getBoundingClientRect(); return n.top >= c.top && n.top < c.top + 60; }), '2 새 답이 길면 새 답이 시작하는 곳부터 보임');

    // 4 날짜별
    const heads = () => p.locator('.sfold-h button span:not(.dot)').allTextContents(), names = () => p.locator('.srow .stitle').allTextContents(); await p.reload(); await p.waitForSelector('.srow'); await p.waitForTimeout(700); const flat = await names();
    await p.click('.rail-title'); await p.click('[data-group="date"]'); await p.waitForTimeout(100); ok((await heads()).join() === '오늘,지난 7일,그 전' && (await names()).join() === '제주도 여행 계획,화분 키우기,할머니 생신 편지,자전거 고르기', '2 날짜별로 묶기 ' + (await heads()).join()); await shoot(p, 'date');
    await p.locator('.sfold-h button', { hasText: '그 전' }).click(); ok((await names()).length === 3, '2 묶음 접기'); await finish('sd'); ok((await heads()).join() === '오늘,지난 7일' && (await names()).length === 4, '2 다시 주고받으면 오늘로 올라옴');
    await p.reload(); await p.waitForSelector('.sfold-h'); await p.click('.rail-title'); ok(await p.locator('[data-group="date"]').getAttribute('aria-checked') === 'true', '2 고른 모양을 기억'); await p.click('[data-group=""]'); await p.waitForTimeout(100); ok(!(await heads()).length && (await names()).join() === flat.join(), '2 한 줄로 되돌리면 원래 순서');
    await p.click('.rail-title'); await p.click('[data-group="folder"]'); await p.waitForTimeout(100); ok((await heads()).join() === '여행 계획', '2 폴더별로도 그대로'); await p.click('.rail-title'); await p.click('[data-group=""]');

    // 5 소리
    const tones = () => p.evaluate(() => window.__tones), away2 = async (id) => { await away(true); const n = await tones(); await finish(id); const k = await tones() - n; await away(false); return k; }; await open(p, 'sa', '챙겨요');
    ok(await away2('sc') === 0 && await p.evaluate(() => window.__os.at(-1).silent) === false, '2 처음에는 소리 없음(윈도 알림은 전처럼)'); await p.evaluate(() => Settings.show('notify')); ok(await p.locator('#st-sound-play').isDisabled(), '2 고르기 전에는 들어 보기 잠김');
    let n0 = await tones(); await p.selectOption('#st-sound', 'xylo'); ok(await tones() - n0 === 3, '2 고르면 들려줌'); n0 = await tones(); await p.click('#st-sound-play'); ok(await tones() - n0 === 3, '2 들어 보기'); await p.locator('#st-sound').scrollIntoViewIfNeeded(); await shoot(p, 'sound');
    await p.waitForTimeout(1600); ok(await away2('sc') === 3 && await p.evaluate(() => window.__os.at(-1).silent) === true, '2 답이 끝나면 한 번 · 윈도 소리와 겹치지 않음'); ok(await away2('sd') === 0, '2 한꺼번에 끝나도 한 번만');
    await p.waitForTimeout(1600); await p.evaluate(() => { const c = Settings.get(); c.quietOn = true; c.quietFrom = '00:00'; c.quietTo = '23:59'; }); const quiet = await p.evaluate(() => Notify.isQuiet()); ok(quiet ? await away2('sc') === 0 : true, '2 방해 금지 시간에는 안 울림'); await p.evaluate(() => { Settings.get().quietOn = false; Settings.hide(); });
    await p.waitForTimeout(1600); n0 = await tones(); await finish('sa'); ok(await tones() === n0, '2 보고 있는 대화는 안 울림');

    // 6 단축키
    await p.focus('#composer-text'); await p.keyboard.press('Control+/'); const K = p.locator('#keys'); ok(await K.isVisible() && /입력창 크게/.test(await K.textContent()) && !/창 내려놓기/.test(await K.textContent()), '2 Ctrl+/ 로 열림 · 브라우저에 없는 단축키는 뺌'); await shoot(p, 'keys');
    await p.keyboard.press('Control+b'); await p.keyboard.press('Delete'); ok(!(await p.evaluate(() => document.querySelector('#app').classList.contains('rail-hidden'))) && await p.locator('#dlg').isHidden(), '2 표를 보는 동안 다른 단축키는 쉼'); await p.keyboard.press('Escape'); ok(await K.isHidden() && await p.evaluate(() => document.activeElement.id) === 'composer-text', '2 Esc 로 닫고 쓰던 곳으로'); await p.waitForTimeout(350);
    await p.keyboard.press('Control+/'); await p.keyboard.press('Control+/'); ok(await K.isHidden(), '2 다시 누르면 닫힘'); await p.evaluate(() => Settings.show('about')); await p.click('#st-keys'); ok(await K.isVisible() && await p.evaluate(() => { const r = document.querySelector('#keys .srch-box').getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + 80)?.closest('#keys') != null; }), '2 설정에서도 열림(설정 위에)'); await p.keyboard.press('Escape'); await p.evaluate(() => Settings.hide());
    ok(!errs.length, '2 화면 오류 없음 ' + errs.join(' / ')); await b.close(); b = null;

    // 3 작은 창 — 진짜 Electron(시험 포트라 사용자 데이터·단일 실행 잠금이 따로, 실제 IRIS 무접촉)
    const exe = process.env.IRIS_ELECTRON || path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
    if (!pw._electron || !fs.existsSync(exe)) console.log('SKIP 3 작은 창(electron 없음)');
    else {
      el = await pw._electron.launch({ executablePath: exe, args: [path.join(ROOT, 'app', 'electron', 'main.cjs'), '--port=3459'], cwd: ROOT, env }); elPid = await el.evaluate(() => process.pid); p = await el.firstWindow(); p.setDefaultTimeout(15000); await p.waitForSelector('.srow[data-id="sa"]'); await p.evaluate((v) => localStorage.setItem('iris.release.seen', v), rel); await p.reload(); await p.waitForSelector('.srow[data-id="sa"]');
      const win = () => el.evaluate(({ BrowserWindow, screen }) => { const w = BrowserWindow.getAllWindows()[0]; return { ...w.getBounds(), top: w.isAlwaysOnTop(), max: w.isMaximized(), can: w.isMaximizable(), min: w.getMinimumSize(), wa: screen.getDisplayMatching(w.getBounds()).workArea }; });
      const B = p.locator('#btn-mini'), inside = () => p.evaluate(() => ['#composer', '#view-head', '#btn-mini', '#btn-send'].every((s) => { const r = document.querySelector(s).getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1; }) && document.documentElement.scrollWidth <= innerWidth);
      await p.click('.srow[data-id="sa"]'); await p.waitForSelector('.toc'); const w0 = await win(); await B.click(); await p.waitForTimeout(1400); const w1 = await win();
      ok(w1.width === 400 && w1.top && !w1.can && w1.x + w1.width <= w1.wa.x + w1.wa.width && w1.y + w1.height <= w1.wa.y + w1.wa.height, '3 작게 · 다른 창 위에 · 화면 안 ' + JSON.stringify(w1)); ok(await p.locator('#rail').isHidden() && await p.locator('#top').isHidden() && await inside(), '3 보던 대화와 입력창만, 넘침 없음'); await shoot(p, 'mini');
      await el.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setAlwaysOnTop(false)); await p.waitForTimeout(1500); ok((await win()).top, '3 윈도가 고정을 풀어도 다시 맨 위로');
      await p.fill('#composer-text', '숙소도 알려 줘'); ok(await p.inputValue('#composer-text') === '숙소도 알려 줘', '3 작은 창에서 쓰기'); await p.fill('#composer-text', '');
      await el.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close()); await p.waitForTimeout(800); const w2 = await win(); ok(['x', 'y', 'width', 'height'].every((k) => Math.abs(w2[k] - w0[k]) <= 2) && !w2.top && w2.can && w2.min.join() === w0.min.join() && await p.locator('#rail').isVisible() && await alive(), '3 작은 창의 × 는 꺼지지 않고 원래 크기로');
      await el.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].maximize()); await p.waitForTimeout(500); await B.click(); await p.waitForTimeout(600); ok((await win()).width < 500, '3 최대화에서도 작게'); await B.click(); await p.waitForTimeout(700); ok((await win()).max, '3 최대화로 되돌아옴'); await el.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].unmaximize()); await p.waitForTimeout(400);
      await B.click(); await p.waitForTimeout(400); await p.keyboard.press('Control+,'); await p.waitForTimeout(600); ok(!(await win()).top && await p.locator('#rail').isVisible(), '3 설정을 열면 원래 크기로'); await p.evaluate(() => Settings.hide());
      await B.click(); await p.waitForTimeout(400); await p.reload(); await p.waitForSelector('.srow[data-id="sa"]'); await p.waitForTimeout(600); ok(!(await win()).top && (await win()).width > 800, '3 작은 채로 새로 읽어도 원래 크기로');
      await p.keyboard.press('Control+/'); ok(/창 내려놓기/.test(await p.locator('#keys').textContent()), '3 IRIS 창에서는 창 단축키도 보임');
    }
  } catch (e) { ok(false, '시험 중단: ' + e.message.split('\n').slice(0, 14).join(' ') + ' @' + (e.stack.match(/check-round12\.mjs:\d+:\d+/) || '')); if (cap && p) await p.screenshot({ path: path.join(cap, 'r12-fail.png') }).catch(() => {}); } finally {
    await b?.close().catch(() => {}); try { await fetch('http://127.0.0.1:3459/api/shutdown', { method: 'POST' }); } catch {} await sleep(500); if (elPid) { spawnSync('taskkill', ['/PID', String(elPid), '/T', '/F'], { windowsHide: true }); await sleep(300); } // 우리가 띄운 시험 창 번호만 d.kill(); await sleep(400);
  }
}
try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} console.log(`\n${pass} PASS / ${fail} FAIL`); process.exit(fail ? 1 : 0);
