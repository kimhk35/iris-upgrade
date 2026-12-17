// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
// 고도화 14차 검사(P18 2026-12-17): 1 표 차례 · 링크 찾기 · 2 화면(붙인 그림 · 보내기 취소 · 나란히 · 링크와 그림 · 답을 그림으로 · 표 · 캔버스 · 켜면 저절로 설치, 시험 데몬 3459 + 헤드리스 Edge).   npm run verify:round14
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

let pass = 0, fail = 0; const ok = (c, n) => { if (c) { pass++; console.log(`PASS ${n}`); } else { fail++; console.log(`FAIL ${n}`); } };
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iris-r14-')), cap = process.env.IRIS_CAPTURE_DIR;
{
  const w = {}, box = { window: w, document: {}, Intl, URL }; vm.createContext(box); for (const f of ['tables', 'gather']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', f + '.js'), 'utf8'), box);
  const o = (l, d) => w.Tables.order(l, d).map((i) => l[i]).join('|');
  ok(o(['9,000원', '18,000원', '-', '3,000원']) === '3,000원|9,000원|18,000원|-' && o(['9,000원', '18,000원', '-', '3,000원'], true) === '18,000원|9,000원|3,000원|-', '1 수는 크기대로, 빈칸은 늘 끝');
  ok(o(['10%', '9.5%', '-2%']) === '-2%|9.5%|10%' && o(['10월 2일', '3월 11일', '3월 2일']) === '3월 2일|3월 11일|10월 2일' && o(['나', '가', '다'], true) === '다|나|가', '1 비율 · 날짜 · 글자');
  ok(w.Tables.order(['같음', '같음', '가']).join() === '2,0,1', '1 같은 값은 처음 차례대로');
  const u = (s) => w.Gather.links(s).map((x) => `${x.t}<${x.u}>`).join();
  ok(u('https://a.com에서 보고, (https://b.com/x) https://ko.wikipedia.org/wiki/제주도.') === '<https://a.com>,<https://b.com/x>,<https://ko.wikipedia.org/wiki/제주도>', '1 주소 뒤 조사·괄호·마침표');
  ok(u('[버스 **시간표**](https://c.com/a_(b)) 또 https://c.com/a_(b)') === '버스 시간표<https://c.com/a_(b)>', '1 이름 붙은 주소 · 겹치면 하나');
  ok(u('http://127.0.0.1:3458/ http://localhost:3000 javascript:alert(1) ```\nhttps://code.com\n```') === '', '1 이 컴퓨터 주소·코드 속 주소는 뺌');
}
const req = createRequire(import.meta.url); let pw = null; for (const c of [process.env.PLAYWRIGHT_CORE, 'playwright', 'playwright-core'].filter(Boolean)) { try { pw = req(c); break; } catch {} }
if (!pw?.chromium) console.log('SKIP 2 화면(playwright 없음)');
else {
  const st = path.join(tmp, 'ui'), mods = path.join(tmp, 'md'), W = path.join(tmp, '여행 계획'); for (const d of [st, mods, W]) fs.mkdirSync(d, { recursive: true });
  const now = () => new Date().toISOString(); let seq = 0;
  const line = (role, text) => JSON.stringify(role === 'user' ? { type: 'user', uuid: 'u' + ++seq, timestamp: now(), message: { role, content: text } } : { type: 'assistant', uuid: 'a' + ++seq, timestamp: now(), message: { id: 'm' + seq, role, model: 'claude', content: [{ type: 'text', text }], stop_reason: 'end_turn' } }) + '\n';
  const file = (n) => path.join(tmp, n + '.jsonl'), add = (n, l) => fs.appendFileSync(file(n), l.map(([r, t]) => line(r, t)).join(''));
  const png = path.join(W, '바다.png'); fs.copyFileSync(path.join(ROOT, 'scripts', 'fixtures', 'pic.png'), png);
  const TABLE = '제철 과일 값이에요. 자세한 것은 [과일 달력](https://fruit.example.com/month) 을 보세요.\n\n| 과일 | 값 | 제철 |\n|---|---|---|\n| 사과 | 3,000원 | 가을 |\n| 딸기 | 9,000원 | 봄 |\n| 수박 | 18,000원 | 여름 |\n| 귤 | 5,000원 | 겨울 |\n| 복숭아 | 12,000원 | 여름 |\n\n둥근 접시의 넓이는 $\\pi r^2$ 이에요. 5개 < 10개 & 배송비는 따로예요.';
  add('a', [['user', `이 바다는 어디야? https://jeju.example.com/sea 에서 봤어\n\n[첨부 파일]\n${png}`], ['assistant', '동쪽 바다예요.'], ['user', '과일 값도 알려 줘'], ['assistant', TABLE]]); add('b', [['user', '여행 가방 목록'], ['assistant', '얇은 겉옷과 편한 운동화를 챙겨요.']]); add('c', [['user', '화분 물 주기'], ['assistant', '흙이 마르면 주세요.']]);
  const card = (id, no, title) => ({ id: 's' + id, agent: 'claude', model: 'opus', modelLabel: 'Opus', effort: 'high', cwd: W, title, titleSource: 'user', status: 'exited', sessionId: '00000000-0000-4000-8000-00000000000' + no, recordPath: file(id), startedAt: now(), pid: null });
  fs.writeFileSync(path.join(st, 'sessions.json'), JSON.stringify([card('a', 1, '제주도 여행 계획'), card('b', 2, '여행 가방 목록'), card('c', 3, '화분 키우기')]));
  fs.writeFileSync(path.join(st, 'tutorial.json'), JSON.stringify({ doneAt: now(), skipped: true, count: 1, step: 'd1' })); fs.writeFileSync(path.join(st, 'settings.json'), JSON.stringify({ intro: false, theme: process.env.IRIS_R13_THEME || undefined, updatedAt: now(), voice: { preload: false } }));
  const env = { ...process.env, IRIS_FACE_PORT: '3459', IRIS_FACE_STATE: st, IRIS_FACE_MODULES: mods, IRIS_FACE_AUTO_RESUME: '0', IRIS_FACE_UPDATE_CHECK: '0', IRIS_FACE_GEMINI_USAGE: '0', IRIS_FACE_SCHEDULE: '0' }; delete env.ELECTRON_RUN_AS_NODE;
  const alive = async () => { try { return (await fetch('http://127.0.0.1:3459/api/health')).ok; } catch { return false; } };
  if (await alive()) { console.log('FAIL 포트 3459 가 이미 쓰이는 중 — 시험 중단'); process.exit(1); }
  const d = spawn(process.execPath, [path.join(ROOT, 'daemon', 'server.mjs')], { cwd: ROOT, stdio: 'ignore', windowsHide: true, env }); let b = null;
  const rel = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).iris.release;
  try {
    let on = false; for (let i = 0; i < 80 && !on; i++) { await sleep(250); on = await alive(); } ok(on, '2 시험 데몬(3459)');
    b = await pw.chromium.launch({ ...(process.env.PLAYWRIGHT_CORE ? { channel: 'msedge' } : {}) });
    const p = await (await b.newContext({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: cap ? 2 : 1, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] })).newPage(); p.setDefaultTimeout(12000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    const shoot = async (n) => { if (cap) { await p.waitForTimeout(350); await p.screenshot({ path: path.join(cap, 'r14-' + n + '.png') }); } };
    await p.addInitScript((v) => { if (window !== top) return; localStorage.setItem('iris.release.seen', v); localStorage.setItem('iris.update.noticed', '1'); document.hasFocus = () => true; }, rel);
    const sent = []; await p.route('**/api/sessions/*/send', (r) => { sent.push([r.request().url().split('/').at(-2), r.request().postDataJSON().text]); r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
    const open = (id, re) => p.click(`.srow[data-id="${id}"]`).then(() => p.waitForFunction((r) => document.querySelector('#chat').textContent.includes(r), re)), val = () => p.inputValue('#composer-text');
    await p.goto('http://127.0.0.1:3459/'); await p.waitForSelector('.srow[data-id="sa"]'); await open('sa', '동쪽 바다'); await p.evaluate(() => { Settings.get().privacyCheck = false; });

    // 1 붙인 그림
    await p.setInputFiles('#file-in', png); const A = p.locator('#attach-list .attach'); await p.waitForFunction(() => document.querySelector('.attach-see img')?.naturalWidth > 0);
    ok(await p.locator('.attach.pic').count() === 1 && await A.locator('code').isHidden(), '2 붙인 그림은 작은 그림으로'); await shoot('attach');
    await p.click('.attach-see'); ok(await p.evaluate(() => Zoom.isOpen()), '2 누르면 크게'); await p.keyboard.press('Escape'); ok(await A.count() === 1 && !(await p.evaluate(() => Zoom.isOpen())), '2 Esc 는 크게 본 것만 닫음');
    fs.writeFileSync(path.join(W, '메모.txt'), '글'); fs.writeFileSync(path.join(W, '깨진.png'), '그림 아님'); await p.setInputFiles('#file-any', [path.join(W, '메모.txt'), path.join(W, '깨진.png')]); await p.waitForFunction(() => document.querySelectorAll('#attach-list .attach').length === 3); await p.waitForTimeout(400);
    ok(await p.locator('.attach.pic').count() === 1 && await A.nth(1).locator('code').isVisible() && await A.nth(2).locator('code').isVisible(), '2 다른 파일과 못 여는 그림은 이름으로'); for (let i = 0; i < 3; i++) await A.first().locator('button[data-i]').click(); ok(await A.count() === 0, '2 하나씩 빼기');

    // 2 보내기 취소
    await p.fill('#composer-text', '바로'); await p.keyboard.press('Enter'); await p.waitForTimeout(300); ok(sent.length === 1, '2 꺼져 있으면 전처럼 바로'); const U = p.locator('#send-undo'); await p.evaluate(() => { Settings.get().sendUndo = true; });
    await p.fill('#composer-text', '잘못 쓴 글'); await p.keyboard.press('Enter'); await U.waitFor(); await shoot('undo'); await p.keyboard.press('Enter'); await p.waitForTimeout(300); ok(sent.length === 1 && await val() === '잘못 쓴 글', '2 기다리는 동안 가지 않고 글도 남음');
    await p.click('[data-ud="no"]'); await p.waitForTimeout(5600); ok(sent.length === 1 && await val() === '잘못 쓴 글' && await U.isHidden(), '2 취소하면 끝까지 가지 않음');
    await p.keyboard.press('Enter'); await U.waitFor(); await p.keyboard.press('Escape'); await p.waitForTimeout(200); ok(await U.isHidden() && await p.evaluate(() => !document.querySelector('#composer-text').readOnly), '2 Esc 로도 취소');
    await p.keyboard.press('Enter'); await U.waitFor(); await open('sb', '얇은 겉옷'); await p.waitForTimeout(5600); ok(sent.length === 1 && await U.isHidden(), '2 다른 대화로 옮기면 보내지 않음'); await open('sa', '동쪽 바다'); ok(await val() === '잘못 쓴 글', '2 돌아오면 글이 그대로');
    await p.locator('#composer-text').focus(); await p.keyboard.press('Enter'); await U.waitFor(); await p.click('[data-ud="now"]'); await p.waitForTimeout(300); ok(sent.length === 2 && sent[1].join() === 'sa,잘못 쓴 글' && await val() === '', '2 지금 보내기');
    await p.fill('#composer-text', '5초 뒤'); await p.keyboard.press('Enter'); await p.waitForTimeout(5900); ok(sent.length === 3, '2 그냥 두면 5초 뒤에 감'); await p.evaluate(() => { Settings.get().sendUndo = false; });

    // 6 표
    await open('sb', '얇은 겉옷'); await open('sa', '동쪽 바다'); const R = () => p.locator('#chat .bubble tbody tr:not([hidden]) td:first-child').allTextContents().then((l) => l.join()), th = p.locator('#chat .bubble th button');
    ok(await R() === '사과,딸기,수박,귤,복숭아', '2 표는 처음에 원래 차례'); await th.nth(1).click(); ok(await R() === '사과,귤,딸기,복숭아,수박', '2 제목을 누르면 작은 것부터'); await th.nth(1).click(); ok(await R() === '수박,복숭아,딸기,귤,사과', '2 한 번 더 = 큰 것부터');
    await p.fill('#chat .tb-f', '여름'); ok(await R() === '수박,복숭아', '2 표에서 찾기'); await shoot('table'); await p.click('#chat [data-blk]'); await p.waitForTimeout(200);
    ok((await p.evaluate(() => navigator.clipboard.readText())).replace(/\r/g, '') === '과일\t값\t제철\n수박\t18,000원\t여름\n복숭아\t12,000원\t여름', '2 복사는 보이는 대로'); await p.focus('#chat .tb-f'); await p.keyboard.press('Escape'); ok((await R()).split(',').length === 5, '2 Esc = 찾기만 비움'); await th.nth(1).click(); ok(await R() === '사과,딸기,수박,귤,복숭아', '2 세 번째 = 원래대로');

    // 5 답을 그림으로
    const P = p.locator('#answer-pic'); await p.locator('#chat .msg.assistant [data-ac]').last().click(); await p.waitForFunction(() => { const i = document.querySelector('#answer-pic img'); return i && !i.hidden && i.naturalWidth > 0; });
    const size = await p.evaluate(async () => { const i = document.querySelector('#answer-pic img'), c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let ink = 0; for (let k = 0; k < d.length; k += 4) if (d[k] < 90 && d[k + 1] < 90 && d[k + 2] < 90) ink++; return [c.width, c.height, ink]; });
    ok(size[0] === 1520 && size[1] > 600 && size[2] > 4000, `2 글이 든 그림(${size})`); await shoot('pic');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-ac-do="save"]')]); ok(dl.suggestedFilename() === '제주도 여행 계획.png', '2 저장 이름 = 대화 이름'); if (cap) await dl.saveAs(path.join(cap, 'r14-answer.png'));
    await p.click('[data-ac-do="copy"]'); await p.waitForTimeout(400); ok(/복사했어요/.test(await P.textContent()) && await p.evaluate(async () => (await navigator.clipboard.read())[0].types.includes('image/png')), '2 복사');
    await p.uncheck('[data-ac-name]'); await p.waitForTimeout(900); ok(await p.evaluate(() => document.querySelector('#answer-pic img').naturalHeight) < size[1], '2 대화 이름 빼기'); await p.keyboard.press('Escape'); ok(await P.isHidden(), '2 Esc 로 닫기');
    ok(/내보내기/.test(await p.evaluate(() => AnswerPic.make('긴 글\n\n'.repeat(900), '').then(() => '', (e) => e.message))), '2 너무 길면 다른 길을 알려 줌');

    // 4 링크와 그림
    await p.waitForTimeout(350); await p.click('#btn-more'); await p.click('#btn-gather'); const G = p.locator('#gather'), gi = G.locator('.gt-i'); ok(await gi.count() === 3 && /과일 달력/.test(await G.textContent()) && /바다\.png/.test(await G.textContent()), '2 링크 둘과 그림 하나'); await p.waitForFunction(() => document.querySelector('.gt-pic img').naturalWidth > 0); await shoot('gather');
    await p.click('[data-gt-k="pic"]'); ok(await gi.count() === 1, '2 그림만'); await p.click('.gt-pic'); ok(await p.evaluate(() => Zoom.isOpen()), '2 그림 크게'); await p.keyboard.press('Escape'); await p.waitForTimeout(350); ok(await G.isVisible(), '2 Esc 한 번 = 그림만 닫음');
    await p.click('[data-gt-k=""]'); await p.fill('#gather .srch-in', '과일'); ok(await gi.count() === 1 && await G.locator('a').getAttribute('href') === 'https://fruit.example.com/month', '2 찾기'); await p.click('[data-gt-i]'); await p.waitForTimeout(150); ok(await G.isHidden() && await p.locator('#chat .msg.assistant.found').count() === 1, '2 나온 자리로');

    // 3 나란히
    const D = p.locator('#side'), box = (s) => p.locator(s).boundingBox(); await p.click('.srow[data-id="sb"]', { button: 'right' }); await p.click('[data-act="side"]'); await p.waitForFunction(() => /얇은 겉옷/.test(document.querySelector('.sd-chat').textContent));
    await p.waitForTimeout(400); const c1 = await box('#chat'), s1 = await box('#side'); ok(c1.x + c1.width <= s1.x + 1 && s1.width > 300, '2 두 대화가 겹치지 않음'); ok(/동쪽 바다/.test(await p.textContent('#chat')), '2 왼쪽 대화는 그대로'); await shoot('side');
    add('b', [['user', '더 챙길 것은?'], ['assistant', '작은 우산도 좋아요.']]); await p.waitForFunction(() => /작은 우산/.test(document.querySelector('.sd-chat').textContent)); ok(true, '2 옆 대화에 새 답이 오면 바로');
    await p.fill('#composer-text', '왼쪽으로만'); await p.keyboard.press('Enter'); await p.waitForTimeout(300); ok(sent.at(-1).join() === 'sa,왼쪽으로만', '2 보내기는 왼쪽 대화에만');
    await p.click('[data-sd="swap"]'); await p.waitForFunction(() => /동쪽 바다/.test(document.querySelector('.sd-chat').textContent) && /얇은 겉옷/.test(document.querySelector('#chat').textContent)); ok(await p.evaluate(() => Side.id()) === 'sa', '2 자리 바꾸기');
    await p.selectOption('#side select', 'sc'); await p.waitForFunction(() => /흙이 마르면/.test(document.querySelector('.sd-chat').textContent)); ok(true, '2 옆 대화 고르기');
    await p.setViewportSize({ width: 900, height: 860 }); await p.waitForTimeout(400); const c2 = await box('#chat'), s2 = await box('#side'); ok(c2.y + c2.height <= s2.y + 1 && s2.height > 150, '2 좁으면 위아래로'); await shoot('side-low'); await p.setViewportSize({ width: 1360, height: 860 }); await p.waitForTimeout(300);
    fs.writeFileSync(path.join(W, 'a.html'), '<p id="n">하나</p>'); fs.writeFileSync(path.join(W, 'b.html'), '<p>둘</p>');
    const wr = (...f) => p.evaluate((l) => Canvas.onItems('sb', l.map((x) => ({ t: new Date().toISOString(), kind: 'tool', name: 'Write', files: [x] })), false), f);
    await wr('a.html'); await p.waitForTimeout(400); ok(await p.locator('#canvas').isHidden() && await D.isVisible(), '2 옆 대화를 보는 중에는 캔버스가 저절로 열리지 않음'); await p.click('.cv-toggle'); ok(await p.locator('#canvas').isVisible() && await D.isHidden(), '2 캔버스를 열면 옆 대화는 닫힘');

    // 캔버스 다시 보기
    const fr = p.frameLocator('.cv-view iframe'); await fr.locator('#n').waitFor(); await p.click('[data-cv="follow"]'); await p.evaluate(() => { document.querySelector('.cv-view iframe').dataset.same = '1'; }); await wr('b.html'); await p.waitForTimeout(2200);
    ok(await p.locator('.cv-view iframe[data-same]').count() === 1 && await p.locator('.cv-tab.new').count() === 1, '2 다른 파일을 써도 보던 미리보기는 다시 그리지 않음'); fs.writeFileSync(path.join(W, 'a.html'), '<p id="n">셋</p>'); await p.waitForFunction(() => !document.querySelector('.cv-view iframe[data-same]')); ok(await fr.locator('#n').textContent() === '셋', '2 보던 파일이 바뀌면 다시 그림');
    const tabs = () => p.locator('.cv-tab').allTextContents().then((l) => l.sort().join()); await p.click('#canvas [data-mnu]'); await p.click('.mnu-pop [data-cv="drop"]'); ok(await tabs() === 'b.html' && fs.existsSync(path.join(W, 'a.html')), '2 목록에서 빼기(파일은 그대로)');
    await p.evaluate(() => Canvas.onItems('sb', [{ t: 1, kind: 'tool', files: ['a.html', 'b.html'] }], true)); ok(await tabs() === 'b.html', '2 뺀 파일은 다시 열어도 안 나옴'); await wr('a.html'); ok(await tabs() === 'a.html,b.html', '2 다시 쓰면 돌아옴');
    await wr(...Array.from({ length: 14 }, (_, i) => `긴 이름의 여행 일정 ${i}.html`)); await p.evaluate(() => { document.querySelector('.cv-tabs').scrollLeft = 9999; }); await p.click('[data-cv="follow"]'); await wr('마지막.html');
    ok(await p.evaluate(() => { const t = document.querySelector('.cv-tab.cur').getBoundingClientRect(), b = document.querySelector('.cv-tabs').getBoundingClientRect(); return t.left >= b.left - 1 && t.right <= b.right + 1; }), '2 지금 탭이 늘 보임'); await p.click('[data-cv="close"]');
    await p.evaluate(() => Side.open('sa')); await p.evaluate(() => document.documentElement.classList.add('mini')); ok(await D.isHidden(), '2 작은 창에는 한 대화만'); await p.evaluate(() => document.documentElement.classList.remove('mini')); await p.click('[data-sd="x"]'); await p.waitForTimeout(400); ok(await D.isHidden() && await p.evaluate(() => getComputedStyle(document.querySelector('#chat')).marginRight) === '0px', '2 닫으면 원래대로');

    // 켜면 저절로 설치
    let applied = 0; await p.route('**/api/update/apply-now', (r) => { applied++; r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
    const ready = (v, at) => p.evaluate(([v, at]) => Settings.onUpdate({ phase: 'ready', auto: true, info: { mode: 'package', enabled: true, autoDownload: true, installed: {}, latest: {}, available: ['face'], headline: { part: 'face', version: v }, plan: { createdAt: at, items: [{ kind: 'face', version: v }] } } }), [v, at]), T = (t) => p.getByText(t).count();
    await p.fill('#composer-text', '쓰는 중'); await ready('9.0.1', 'a'); await p.waitForTimeout(400); ok(await T('9.0.1 판을 받아 두었어요') === 1, '2 쓰던 글이 있으면 묻기만'); await p.fill('#composer-text', '');
    await ready('9.0.2', 'b'); await p.waitForTimeout(400); ok(await T('새 판 9.0.2 설치') === 1 && applied === 0, '2 먼저 알림'); await shoot('update'); await p.evaluate(() => { const b = [...document.querySelectorAll('button')].filter((x) => x.textContent === '나중에'); b.forEach((x) => x.click()); }); await p.waitForTimeout(10500); ok(applied === 0, '2 나중에 = 설치 안 함');
    await ready('9.0.3', 'c'); await p.waitForTimeout(10800); ok(applied === 1, '2 그냥 두면 10초 뒤 설치'); await ready('9.0.3', 'd'); await p.waitForTimeout(500); ok(await T('9.0.3 판을 받아 두었어요') === 1 && applied === 1, '2 한 번 해 본 판은 되풀이하지 않고 묻기');
    ok(!errs.length, `2 페이지 오류 0건 ${errs.join(' | ')}`);
  } catch (e) { fail++; console.log('FAIL 멈춤:', e.stack.split('\n').slice(0, 6).join(' ')); }
  finally { try { await b?.close(); } catch {} try { d.kill(); } catch {} await sleep(400); }
}
try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }); } catch {}
console.log(`\n${pass} PASS / ${fail} FAIL`); process.exit(fail ? 1 : 0);
