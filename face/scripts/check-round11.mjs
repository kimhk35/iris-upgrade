// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
// 고도화 11차 검사(P18 2026-12-17): 1 대화 색 저장·옮기기 · 2 화면(고른 글로 묻기 · 다시 묻기 · 색 · 입력창 크게 · 폭과 줄 사이, 시험 데몬 3459 + 헤드리스 Edge).   npm run verify:round11
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

let pass = 0, fail = 0; const ok = (c, n) => { if (c) { pass++; console.log(`PASS ${n}`); } else { fail++; console.log(`FAIL ${n}`); } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iris-r11-')), thrown = (f) => { try { f(); return ''; } catch (e) { return e.message; } };
const part = async (n, f) => { try { await f(); } catch (e) { ok(false, `${n} 중단: ${e.message}`); } };

await part('1 색', async () => {
  const { COLORS } = await import('../daemon/agents.mjs'), { SessionManager } = await import('../daemon/sessions.mjs');
  const ui = [...fs.readFileSync(new URL('../app/tint.js', import.meta.url), 'utf8').matchAll(/\['([a-z]+)', '[가-힣]+', '#/g)].map((m) => m[1]);
  ok(ui.join() === COLORS.join() && ui.length === 6, '1 화면과 데몬의 색 이름이 같음 · 여섯 가지');
  const rec = { id: 's1' }, fake = { sessions: new Map([['s1', rec]]), save() {}, hooks: {} }, set = (c) => SessionManager.prototype.setColor.call(fake, 's1', c);
  ok(set('blue').color === 'blue' && !('color' in set('')) && !('color' in (set('red'), set('"><b>'))) && SessionManager.prototype.setColor.call(fake, 'zz', 'red') === null, '1 정한 색만 받고 나머지는 색 없음');
});

// 2) 화면
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const req = createRequire(import.meta.url); let pw = null; for (const c of [process.env.PLAYWRIGHT_CORE, 'playwright', 'playwright-core'].filter(Boolean)) { try { pw = req(c); break; } catch {} }
if (!pw?.chromium) console.log('SKIP 2 화면(playwright 없음)');
else {
  const st = path.join(tmp, 'ui'), mods = path.join(tmp, 'md'), W = path.join(tmp, '여행 계획'); for (const d of [st, mods, W]) fs.mkdirSync(d, { recursive: true });
  const now = new Date().toISOString(), here = path.join(tmp, '화분 사진.webp'), gone = path.join(tmp, '없는 사진.webp'); fs.copyFileSync(path.join(ROOT, 'app', 'tutorial', 'newfeat.webp'), here);
  const rec = (n, pairs) => { const f = path.join(tmp, n); fs.writeFileSync(f, pairs.flatMap(([q, a], i) => [{ type: 'user', uuid: 'u' + i, timestamp: now, message: { role: 'user', content: q } }, { type: 'assistant', uuid: 'a' + i, timestamp: now, message: { id: 'm' + i, role: 'assistant', model: 'claude', content: [{ type: 'text', text: a }], stop_reason: 'end_turn' } }]).map((x) => JSON.stringify(x)).join('\n') + '\n'); return f; };
  const card = (id, no, title, recordPath) => ({ id, agent: 'claude', model: 'opus', modelLabel: 'Opus', effort: 'high', cwd: W, title, titleSource: 'user', status: 'exited', sessionId: '00000000-0000-4000-8000-00000000000' + no, recordPath, createdAt: now, pid: null });
  const A = [['화분에 물은 언제 줘?\n다육이야', '화분 흙이 마르면 물을 듬뿍 주세요.\n\n분갈이는 **봄에** 하는 것이 좋고, 뿌리가 화분 바닥으로 나오면 더 큰 화분으로 옮길 때예요.'], [`이 사진 봐 줘\n\n[첨부 파일]\n${here}\n${gone}`, '잎이 통통해서 건강해 보여요.']];
  fs.writeFileSync(path.join(st, 'sessions.json'), JSON.stringify([card('sa', 1, '화분 키우기', rec('a.jsonl', A)), card('sb', 2, '제주도 여행', rec('b.jsonl', [['어디 갈까', '오름이 좋아요.']])), { ...card('sc', 3, '할머니 생신 편지', rec('c.jsonl', [['편지 써 줘', '사랑하는 할머니께.']])), pinned: true }, card('sd', 4, '저녁 메뉴', rec('d.jsonl', [['뭐 먹지', '국수가 좋아요.']]))]));
  fs.writeFileSync(path.join(st, 'tutorial.json'), JSON.stringify({ doneAt: now, skipped: true, count: 1, step: 'd1' })); fs.writeFileSync(path.join(st, 'settings.json'), JSON.stringify({ intro: false, updatedAt: now, voice: { preload: false } }));
  const d = spawn(process.execPath, [path.join(ROOT, 'daemon', 'server.mjs')], { cwd: ROOT, stdio: 'ignore', windowsHide: true, env: { ...process.env, IRIS_FACE_PORT: '3459', IRIS_FACE_STATE: st, IRIS_FACE_MODULES: mods, IRIS_FACE_AUTO_RESUME: '0', IRIS_FACE_UPDATE_CHECK: '0', IRIS_FACE_GEMINI_USAGE: '0', IRIS_FACE_SCHEDULE: '0' } });
  const cap = process.env.IRIS_CAPTURE_DIR; let b = null, p = null;
  try {
    let on = false; for (let i = 0; i < 80 && !on; i++) { await sleep(250); try { on = (await fetch('http://127.0.0.1:3459/api/health')).ok; } catch {} } ok(on, '2 시험 데몬(3459)');
    b = await pw.chromium.launch(process.env.PLAYWRIGHT_CORE ? { channel: 'msedge' } : {}); p = await (await b.newContext({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: cap ? 2 : 1 })).newPage(); p.setDefaultTimeout(15000); const errs = [], sent = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('request', (r) => { if (/\/send$/.test(r.url())) sent.push(r.url()); });
    const shot = async (n) => { if (cap) { await p.waitForTimeout(350); await p.screenshot({ path: path.join(cap, 'r11-' + n + '.png') }); } }, T = p.locator('#composer-text'), val = () => T.inputValue(), rows = () => p.locator('.srow .stitle').allTextContents();
    await p.addInitScript((v) => localStorage.setItem('iris.release.seen', v), JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).iris.release); await p.goto('http://127.0.0.1:3459/'); await p.waitForSelector('.srow[data-id="sa"]');
    await p.click('.srow[data-id="sa"]'); await p.waitForFunction(() => /통통해서/.test(document.querySelector('#chat').textContent));
    // 1 고른 글로 묻기 — 진짜 마우스로 끈다
    const P = p.locator('#ask-pop'), drag = async (sel, up = true) => { const r = await p.locator(sel).first().boundingBox(); await p.mouse.move(r.x + 3, r.y + r.height / 2); await p.mouse.down(); await p.mouse.move(r.x + Math.min(160, r.width - 4), r.y + r.height / 2, { steps: 6 }); if (up) await p.mouse.up(); await p.waitForTimeout(80); };
    const first = '.msg.assistant .bubble p'; await drag(first, false); ok(await P.isHidden(), '2 끄는 동안에는 단추가 안 뜸'); await p.mouse.up(); await p.waitForTimeout(80); ok(await P.isVisible(), '2 답을 골라 놓으면 「이 부분 묻기」'); await shot('ask');
    const sel = await p.evaluate(() => String(getSelection()).trim()); await P.click(); ok(sel.length > 3 && await val() === '> ' + sel + '\n\n' && await P.isHidden() && await p.evaluate(() => document.activeElement.id) === 'composer-text', '2 누르면 인용되고 입력창으로');
    await p.keyboard.type('왜 그래?'); const kept = await val(); await p.evaluate(() => { const q = document.querySelectorAll('.msg.assistant .bubble p'), r = document.createRange(); r.setStart(q[0].firstChild, 0); r.setEnd(q[1].lastChild, 5); getSelection().removeAllRanges(); getSelection().addRange(r); }); await P.waitFor(); await P.click(); ok((await val()).startsWith(kept + '\n\n> 화분 흙이') && (await val()).split('\n').filter((l) => l.startsWith('>')).length >= 3, '2 쓰던 글은 그대로 · 여러 줄은 줄마다 인용');
    await drag('.msg.user .bubble p'); ok(await P.isHidden(), '2 내 질문을 고르면 안 뜸'); await drag(first); await p.waitForTimeout(350); await p.keyboard.press('Escape'); ok(await P.isHidden(), '2 Esc 로 감추기'); await drag(first); await p.evaluate(() => Settings.show('design')); await p.waitForTimeout(100); await p.evaluate(() => Settings.hide()); await p.click('.srow[data-id="sb"]'); await p.waitForFunction(() => /오름이/.test(document.querySelector('#chat').textContent)); ok(await P.isHidden() && await val() === '', '2 대화를 옮기면 단추도 인용도 따라오지 않음');
    await p.click('.srow[data-id="sa"]'); await p.waitForFunction(() => /통통해서/.test(document.querySelector('#chat').textContent)); ok(/왜 그래\?/.test(await val()), '2 돌아오면 쓰던 글이 있음'); await T.fill('');
    // 2 다시 묻기
    const R = p.locator('[data-again]'); ok(await R.count() === 2 && await p.locator('.msg.assistant [data-again]').count() === 0, '2 연필은 내 질문에만'); await R.first().click(); await p.waitForFunction(() => document.querySelector('#composer-text').value); ok(await val() === '화분에 물은 언제 줘?\n다육이야', '2 연필을 누르면 그 글이 그대로'); await shot('again');
    await T.fill('먼저 쓴 글'); await R.nth(1).click(); await p.waitForSelector('#attach-list .attach'); ok(await val() === '먼저 쓴 글\n\n이 사진 봐 줘' && /화분 사진/.test(await p.locator('#attach-list').textContent()) && await p.locator('#attach-list .attach').count() === 1, '2 쓰던 글 아래에 · 남아 있는 첨부만 함께'); ok(/첨부 파일 1개는 이제 없어서/.test(await p.locator('#toasts').textContent()), '2 없어진 첨부는 알려 줌');
    await R.nth(1).click(); await p.waitForTimeout(300); ok(await p.locator('#attach-list .attach').count() === 1, '2 같은 첨부는 두 번 안 붙음'); await p.locator('#attach-list button[data-i]').click(); await T.fill(''); ok(!sent.length && await p.locator('.msg.user').count() === 2, '2 저절로 보내지 않음 · 앞 대화 그대로');
    // 3 색
    const bar = p.locator('#tint-bar'), paint = async (id, name) => { await p.locator(`.srow[data-id="${id}"]`).click({ button: 'right' }); await p.locator('.row-menu .tint-pick button', { hasText: name }).click(); await p.waitForFunction(([id, n]) => (document.querySelector(`.srow[data-id="${id}"] .stint`)?.textContent || '없음') === n, [id, name]); };
    ok(await bar.isHidden(), '2 색이 없으면 색 단추 줄도 없음'); await p.locator('.srow[data-id="sa"]').click({ button: 'right' }); ok(await p.locator('.row-menu .tint-pick button').count() === 7, '2 메뉴에 여섯 색과 없음'); await shot('tint-menu'); await p.keyboard.press('Escape');
    await paint('sa', '초록'); await paint('sb', '파랑'); await paint('sc', '초록'); await shot('tint'); ok((await bar.locator('button').allTextContents()).join() === '모두,초록,파랑', '2 쓴 색만 이름과 함께'); await bar.locator('button', { hasText: '초록' }).click(); ok((await rows()).join() === '할머니 생신 편지,화분 키우기' && !(await p.locator('.sgroup').count()), '2 같은 색만 모아 보기'); await shot('tint-only');
    await p.locator('#btn-clean').click(); await p.waitForSelector('#dlg:not([hidden])'); ok(/「초록」 색을 붙인 끝난 대화 1개/.test(await p.locator('#dlg').textContent()), '2 모아 보는 동안 지우기는 보이는 것만'); await p.click('#dlg-cancel');
    await p.evaluate(() => Palette.open()); await p.locator('#palette input, .srch-in').first().fill('저녁'); await p.keyboard.press('Enter'); await p.waitForFunction(() => /국수가/.test(document.querySelector('#chat').textContent)); ok((await rows()).length === 4, '2 다른 대화를 찾아가면 모두 보기로');
    await bar.locator('button', { hasText: '파랑' }).click(); await paint('sb', '빨강').catch(() => {}); await p.waitForTimeout(200); ok((await rows()).length === 4 && !/파랑/.test(await bar.textContent()), '2 모아 보던 색이 없어지면 모두 보기로'); await paint('sb', '없음');
    const saved = JSON.parse(fs.readFileSync(path.join(st, 'sessions.json'), 'utf8')); const all = Array.isArray(saved) ? saved : saved.sessions; ok(all.find((x) => x.id === 'sa').color === 'green' && !('color' in all.find((x) => x.id === 'sb')), '2 색이 저장됨 · 없음은 지워짐'); await p.reload(); await p.waitForSelector('.srow[data-id="sa"] .stint'); ok((await rows()).length === 4, '2 다시 켜도 색은 그대로, 목록은 모두 보임');
    // 4 입력창 크게
    await p.click('.srow[data-id="sa"]'); await T.fill('할머니 생신에 드릴 편지를 쓰고 싶어요.'); const h = () => T.evaluate((e) => e.offsetHeight), h0 = await h(); await p.click('#btn-big'); ok(await h() > 400 && await val() === '할머니 생신에 드릴 편지를 쓰고 싶어요.' && await p.locator('#btn-big').getAttribute('aria-expanded') === 'true', '2 크게 · 글은 그대로'); await shot('big');
    ok(await p.evaluate(() => { const r = document.querySelector('#composer').getBoundingClientRect(), v = document.querySelector('#view-head').getBoundingClientRect(); return r.bottom <= innerHeight && r.top > v.bottom; }), '2 커져도 화면 안'); await T.press('End'); await p.keyboard.type(' 고마워요'); ok(await h() > 400, '2 쓰는 동안 크기 그대로'); await p.waitForTimeout(350); await p.keyboard.press('Escape'); ok(await h() === h0, '2 Esc 로 작게'); await p.keyboard.press('Control+Shift+E'); ok(await h() > 400, '2 Ctrl+Shift+E 로 크게');
    await p.setViewportSize({ width: 1000, height: 560 }); await p.waitForTimeout(150); ok(await p.evaluate(() => { const r = document.querySelector('#composer').getBoundingClientRect(); return r.bottom <= innerHeight && r.top > document.querySelector('#view-head').getBoundingClientRect().bottom && r.height < innerHeight * .75; }), '2 낮은 창에서도 화면 안'); await p.setViewportSize({ width: 1360, height: 860 }); await p.click('#btn-big'); ok(await h() === h0, '2 다시 누르면 작게');
    await p.route('**/api/sessions/*/send', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' })); await p.click('#btn-big'); await p.click('#btn-send'); await p.waitForFunction(() => document.querySelector('#composer-text').value === ''); ok(await p.locator('#btn-big').getAttribute('aria-expanded') === 'false', '2 보내면 작게 돌아옴'); await p.unroute('**/api/sessions/*/send');
    // 5 폭과 줄 사이
    await p.setViewportSize({ width: 1900, height: 900 }); const g = () => p.evaluate(() => { const m = document.querySelector('#chat .msg'), q = document.querySelector('#chat .bubble'); return { w: m.offsetWidth, l: parseFloat(getComputedStyle(q).lineHeight) / parseFloat(getComputedStyle(q).fontSize) }; }), n0 = await g(); ok(n0.w === 1180 && Math.abs(n0.l - 1.62) < .01, '2 보통은 예전 모양 그대로 ' + JSON.stringify(n0));
    await p.evaluate(() => Settings.show('design')); await p.selectOption('#st-read-w', 'narrow'); await p.selectOption('#st-read-l', 'wide'); const n1 = await g(); ok(n1.w === 760 && Math.abs(n1.l - 2) < .01, '2 좁게 · 줄 사이 넓게'); await p.evaluate(() => document.querySelector('#st-read').scrollIntoView({ block: 'center' })); await shot('read'); await p.selectOption('#st-read-w', 'wide'); await p.selectOption('#st-read-l', 'narrow'); const n2 = await g(); ok(n2.w > 1300 && Math.abs(n2.l - 1.4) < .01, '2 넓게 · 줄 사이 좁게'); await p.waitForTimeout(300); await p.reload(); await p.waitForSelector('.srow'); ok(await p.evaluate(() => document.documentElement.dataset.readWidth) === 'wide', '2 다시 켜도 그대로');
    await p.evaluate(() => Settings.show('design')); await p.selectOption('#st-read-w', ''); await p.selectOption('#st-read-l', ''); await p.evaluate(() => Settings.hide()); await p.click('.srow[data-id="sa"]'); await p.waitForSelector('#chat .bubble'); ok(JSON.stringify(await g()) === JSON.stringify(n0), '2 보통으로 되돌리기');
    ok(!errs.length, '2 화면 오류 없음 ' + errs.join(' / '));
  } catch (e) { ok(false, '2 화면 시험 중단: ' + e.message.split('\n').slice(0, 4).join(' ')); if (cap && p) await p.screenshot({ path: path.join(cap, 'r11-fail.png') }).catch(() => {}); } finally { await b?.close(); try { await fetch('http://127.0.0.1:3459/api/shutdown', { method: 'POST' }); } catch {} await sleep(500); d.kill(); await sleep(300); }
}
fs.rmSync(tmp, { recursive: true, force: true }); console.log(`\n${pass} PASS / ${fail} FAIL`); process.exit(fail ? 1 : 0);
