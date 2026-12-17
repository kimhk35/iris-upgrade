// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
// 고도화 9차 검사(P18 2026-12-17): 1 방해 금지 시각 · 2 읽을 글 다듬기 · 3 화면(찾기 · 내 질문 · 읽어 주기 · 방해 금지, 시험 데몬 3459 + 헤드리스 Edge). 소리·시계는 가짜.   npm run verify:round9
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

let pass = 0, fail = 0; const ok = (c, n) => { if (c) { pass++; console.log(`PASS ${n}`); } else { fail++; console.log(`FAIL ${n}`); } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iris-r9-')), thrown = (f) => { try { f(); return ''; } catch (e) { return e.message; } };
const part = async (n, f) => { try { await f(); } catch (e) { ok(false, `${n} 중단: ${e.message}`); } };

const win = {}; const load = (f, extra = {}) => { const g = { window: win, document: { querySelector: () => null, querySelectorAll: () => [] }, localStorage: { getItem: () => null }, ...extra }; new Function(...Object.keys(g), fs.readFileSync(new URL('../app/' + f, import.meta.url), 'utf8'))(...Object.values(g)); };
await part('1 시각', async () => {
  load('notify.js'); const N = win.Notify, D = (h, m) => new Date(2026, 0, 1, h, m), c = { quietOn: true, quietFrom: '22:00', quietTo: '07:00' };
  ok(N.isQuiet(c, D(22, 0)) && N.isQuiet(c, D(3, 0)) && N.isQuiet(c, D(6, 59)) && !N.isQuiet(c, D(7, 0)) && !N.isQuiet(c, D(21, 59)), '1 밤을 넘기는 시간');
  const d = { quietOn: true, quietFrom: '12:00', quietTo: '13:00' }; ok(N.isQuiet(d, D(12, 30)) && !N.isQuiet(d, D(13, 0)), '1 낮 시간');
  ok(!N.isQuiet({ ...c, quietOn: false }, D(23, 0)) && !N.isQuiet({ ...c, quietTo: '22:00' }, D(23, 0)) && !N.isQuiet({ quietOn: true }, D(23, 0)), '1 꺼짐 · 시작=끝 · 값 없음은 조용하지 않음');
});
await part('2 읽을 글', async () => {
  load('speak.js'); const S = win.Speak, p = S.plain('## 제목 😀\n- **굵게** [링크](https://a.b/c) https://x.y\n\n| 가 | 나 |\n|---|---|\n```js\ncode()\n```\n값은 $x^2$ 이고 $5 예요');
  ok(p === '제목\n굵게 링크\n값은 수식 이고 $5 예요', '2 표시·표·코드·주소는 읽지 않음 ' + JSON.stringify(p));
  ok(JSON.stringify(S.split('안녕하세요. 반가워요!\n1. 사과\n3.5배예요.')) === JSON.stringify(['안녕하세요.', '반가워요!', '1. 사과', '3.5배예요.']), '2 문장으로 나눔 ' + JSON.stringify(S.split('안녕하세요. 반가워요!\n1. 사과\n3.5배예요.')));
  const long = '가나다라 '.repeat(200), l = S.split(long); ok(l.every((x) => x.length <= 180) && l.join('').replace(/\s/g, '') === long.replace(/\s/g, ''), '2 긴 글도 빠짐없이');
});
// 3) 화면
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const req = createRequire(import.meta.url); let pw = null; for (const c of [process.env.PLAYWRIGHT_CORE, 'playwright', 'playwright-core'].filter(Boolean)) { try { pw = req(c); break; } catch {} }
if (!pw?.chromium) console.log('SKIP 3 화면(playwright 없음)');
else {
  const st = path.join(tmp, 'ui'), mods = path.join(tmp, 'md'), W = path.join(tmp, '여행 계획'), dl = path.join(tmp, 'dl'); for (const d of [st, mods, W, dl]) fs.mkdirSync(d, { recursive: true });
  const now = new Date().toISOString(), rec = (n, pairs) => { const f = path.join(tmp, n); fs.writeFileSync(f, pairs.flatMap(([q, a], i) => [{ type: 'user', uuid: 'u' + i, timestamp: now, message: { role: 'user', content: q } }, { type: 'assistant', uuid: 'a' + i, timestamp: now, message: { id: 'm' + i, role: 'assistant', model: 'claude', content: [{ type: 'text', text: a }], stop_reason: 'end_turn' } }]).map((x) => JSON.stringify(x)).join('\n') + '\n'); return f; };
  const card = (id, no, title, recordPath) => ({ id, agent: 'claude', model: 'opus', modelLabel: 'Opus', effort: 'high', cwd: W, title, titleSource: 'user', status: 'exited', sessionId: '00000000-0000-4000-8000-00000000000' + no, recordPath, createdAt: now, pid: null });
  const pairs = [['주말에 갈 만한 바다 추천해 줘', '동해 쪽 **작은 바**다가 좋아요. 물은 $18$도쯤이에요.\n\n| 바다 | 가는 시간 |\n|---|---|\n| 속초 | 2시간 30분 |\n\n아침에 가면 조용해요.\n\n```\n바다코드\n```']]; for (let i = 1; i < 400; i++) pairs.push([`질문 ${i}`, `대답 ${i} 이에요. Sea ${i % 50 ? '' : 'SEA'}`]);
  fs.writeFileSync(path.join(st, 'sessions.json'), JSON.stringify([card('sa', 1, '바다 여행', rec('a.jsonl', pairs)), card('sb', 2, '저녁 메뉴', rec('b.jsonl', [['뭐 먹지', '국수가 좋아요.']]))]));
  fs.writeFileSync(path.join(st, 'tutorial.json'), JSON.stringify({ doneAt: now, skipped: true, count: 1, step: 'd1' })); fs.writeFileSync(path.join(st, 'settings.json'), JSON.stringify({ intro: false, updatedAt: now, voice: { preload: false } }));
  const d = spawn(process.execPath, [path.join(ROOT, 'daemon', 'server.mjs')], { cwd: ROOT, stdio: 'ignore', windowsHide: true, env: { ...process.env, IRIS_FACE_PORT: '3459', IRIS_FACE_STATE: st, IRIS_FACE_MODULES: mods, IRIS_FACE_AUTO_RESUME: '0', IRIS_FACE_UPDATE_CHECK: '0', IRIS_FACE_GEMINI_USAGE: '0', IRIS_FACE_SCHEDULE: '0', IRIS_FACE_EXPORT_DIR: dl } });
  const cap = process.env.IRIS_CAPTURE_DIR; let b = null, p = null;
  try {
    let on = false; for (let i = 0; i < 80 && !on; i++) { await sleep(250); try { on = (await fetch('http://127.0.0.1:3459/api/health')).ok; } catch {} } ok(on, '3 시험 데몬(3459)');
    b = await pw.chromium.launch(process.env.PLAYWRIGHT_CORE ? { channel: 'msedge' } : {}); p = await (await b.newContext({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: cap ? 2 : 1 })).newPage(); p.setDefaultTimeout(15000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    const shot = async (n) => { if (cap) { await p.waitForTimeout(350); await p.screenshot({ path: path.join(cap, 'r9-' + n + '.png') }); } }, txt = (q) => p.locator(q).first().textContent();
    await p.addInitScript(() => { window.__said = []; window.__voices = [{ name: '온라인', lang: 'ko-KR', localService: false }, { name: '내 PC', lang: 'ko-KR', localService: true }]; Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => __voices, speak: (u) => __said.push(u), cancel: () => {} } }); window.SpeechSynthesisUtterance = function (t) { this.text = t; }; });
    await p.addInitScript((v) => localStorage.setItem('iris.release.seen', v), JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).iris.release); await p.goto('http://127.0.0.1:3459/'); await p.waitForSelector('.srow[data-id="sa"]');
    const q = p.locator('#fd-q'), n = () => p.locator('#fd-n').textContent(), until = (t) => p.waitForFunction((x) => document.querySelector('#fd-n').textContent === x, t), top = () => p.evaluate(() => document.querySelector('#chat').scrollTop);
    const onText = () => p.evaluate(() => { const r = [...CSS.highlights.get('iris-find-on')][0]; if (!r) return null; const a = r.getBoundingClientRect(), b = document.querySelector('#chat').getBoundingClientRect(); return { t: r.toString(), vis: a.top >= b.top && a.bottom <= b.bottom }; });
    await p.keyboard.press('Control+f'); ok(await p.locator('#find').count() === 0, '3 대화를 열지 않았을 때는 Ctrl+F 가 아무 일도 안 함');
    await p.click('.srow[data-id="sa"]'); await p.waitForFunction(() => /대답 399/.test(document.querySelector('#chat').textContent)); await p.keyboard.press('Control+f'); ok(await q.evaluate((e) => e === document.activeElement), '3 Ctrl+F 로 열고 바로 적기');
    await q.fill('바다'); await until('1 / 4'); let h = await onText(); ok(h.t === '바다' && h.vis, '3 아직 안 그린 앞쪽까지 찾고, 첫 자리를 보여 줌'); if (cap) { await p.setViewportSize({ width: 900, height: 860 }); await shot('find'); await p.setViewportSize({ width: 1360, height: 860 }); }
    await q.press('Enter'); await until('2 / 4'); h = await onText(); ok(h.t === '바다' && h.vis, '3 굵은 글씨로 갈라진 낱말도 찾음'); await q.press('Shift+Enter'); await q.press('Shift+Enter'); await until('4 / 4'); ok(true, '3 이전으로 돌면 마지막');
    await q.fill('18도'); await until('없어요'); ok(await p.locator('#fd-dn').isDisabled(), '3 수식 속은 찾지 않음 · 없으면 단추 꺼짐'); await q.fill('sea 5'); await p.waitForTimeout(300); await q.fill('(['); await until('없어요'); ok(true, '3 특수 글자도 오류 없이'); await q.fill('SEA'); await until('1 / 406'); ok(true, '3 대문자·소문자 구분 없이');
    const btxt = await p.locator('.msg.assistant .bubble').first().innerHTML(); ok(!/<mark/.test(btxt), '3 찾아도 글은 바뀌지 않음');
    await p.click('#fd-ask'); ok(await p.locator('#fd-list button').count() === 400, '3 내 질문 400개'); await shot('ask'); await p.locator('#fd-list button').nth(1).click(); await p.waitForSelector('.msg.user.found'); ok(/질문 1$/.test((await txt('.msg.user.found .bubble')).trim()) && await p.locator('#fd-list').isHidden(), '3 고른 질문 자리로');
    await p.click('#fd-ask'); await p.keyboard.press('Escape'); ok(await p.locator('#fd-list').isHidden() && await p.locator('#find').isVisible(), '3 Esc 한 번 = 목록만'); await p.waitForTimeout(350); await p.keyboard.press('Escape'); ok(await p.locator('#find').isHidden() && await p.evaluate(() => !CSS.highlights.has('iris-find')), '3 Esc 또 한 번 = 찾기 닫기');
    await p.keyboard.press('Control+f'); await q.fill('바다'); await until('1 / 4'); await p.click('.srow[data-id="sb"]'); await p.waitForFunction(() => document.querySelector('#find').hidden); ok(true, '3 다른 대화로 가면 닫힘');
    await p.keyboard.press('Control+k'); await p.keyboard.type('내 질문으로'); await p.keyboard.press('Enter'); await p.waitForSelector('#fd-list button'); ok(await p.locator('#fd-list button').count() === 1, '3 빠른 찾기에서도 열림'); await p.waitForTimeout(350); await p.keyboard.press('Escape'); await p.waitForTimeout(350); await p.keyboard.press('Escape');
    // 읽어 주기
    await p.click('.srow[data-id="sa"]'); await p.waitForFunction(() => /대답 399/.test(document.querySelector('#chat').textContent)); await p.evaluate(() => Transcript.showAll()); const say = p.locator('[data-say]'), said = () => p.evaluate(() => __said.map((u) => u.text));
    await say.first().click(); await p.waitForFunction(() => __said.length === 1); ok((await said())[0] === '동해 쪽 작은 바다가 좋아요.' && await say.first().getAttribute('aria-pressed') === 'true' && await p.locator('#speak').isVisible(), '3 누르면 첫 문장부터 읽음'); await p.evaluate(() => document.querySelector('#chat').scrollTop = 0); await shot('speak');
    ok(await p.evaluate(() => __said[0].voice.name) === '내 PC', '3 온라인 목소리는 쓰지 않음'); await p.evaluate(() => __said[0].onend()); await p.evaluate(() => __said[1].onend()); ok((await said()).slice(0, 3).join('|') === '동해 쪽 작은 바다가 좋아요.|물은 18도쯤이에요.|아침에 가면 조용해요.', '3 표·코드는 건너뛰고 차례로 ' + (await said()).join('|'));
    await p.selectOption('#speak select', '1.3'); ok(await p.evaluate(() => __said.at(-1).rate === 1.3 && __said.at(-1).text === '아침에 가면 조용해요.'), '3 빠르기를 바꾸면 읽던 문장부터'); await p.evaluate(() => __said.at(-1).onend()); ok(await p.locator('#speak').isHidden(), '3 다 읽으면 막대가 사라짐');
    await say.nth(1).click(); await p.waitForSelector('#speak:not([hidden])'); await p.click('#speak button'); ok(await say.nth(1).getAttribute('aria-pressed') === 'false', '3 멈추기'); await p.evaluate(() => { __voices.pop(); }); await say.nth(1).click(); await p.waitForSelector('#dlg:not([hidden])'); ok(/음성 추가/.test(await txt('#dlg')), '3 목소리가 없으면 넣는 방법'); await p.click('#dlg-ok'); await p.waitForTimeout(650);
    // 방해 금지
    await p.evaluate(() => Settings.show('notify')); ok(!(await p.locator('#st-quiet').isChecked()) && await p.locator('#st-quiet-from').isDisabled(), '3 방해 금지는 처음에 꺼짐'); await p.locator('#st-quiet').click(); await p.fill('#st-quiet-from', '22:00'); await p.fill('#st-quiet-to', '07:00'); await p.locator('#st-quiet-to').blur(); await shot('quiet'); await p.fill('#st-quiet-from', '00:00'); await p.fill('#st-quiet-to', '23:59'); await p.locator('#st-quiet-to').blur(); ok(/지금은 방해 금지/.test(await txt('#st-quiet-now')), '3 켜고 시간을 정함');
    await p.waitForTimeout(500); const saved = await (await fetch('http://127.0.0.1:3459/api/settings')).json(); ok(saved.quietOn === true && saved.quietTo === '23:59', '3 저장됨'); await p.evaluate(() => Settings.hide());
    const fire = (id, title, status = 'idle') => p.evaluate(([id, title, status]) => Notify.onStatus({ id, status, done: true }, { id, title, agent: 'claude' }), [id, title, status]), toasts = () => p.locator('#toasts .toast:not(.out)').count();
    await p.evaluate(() => document.querySelectorAll('#toasts .toast').forEach((t) => t.remove())); await fire('sb', '저녁 메뉴'); await fire('zz', '안 보이는 것', 'attention'); await p.evaluate(() => Notify.external({ title: '자동 백업을 하지 못했어요', sub: '확인', force: true })); ok(await toasts() === 0 && await p.evaluate(() => Notify.held()) === 3, '3 그동안은 뜨지 않고 모임');
    await p.evaluate(() => Settings.show('notify')); await p.locator('#st-quiet-ask').click(); await p.evaluate(() => Settings.hide()); await fire('yy', '허락', 'attention'); ok(await toasts() === 1, '3 허락 기다림은 바로(골랐을 때)'); await p.evaluate(() => document.querySelectorAll('#toasts .toast').forEach((t) => t.remove()));
    await p.evaluate(() => Settings.show('notify')); await p.locator('#st-quiet').click(); await p.evaluate(() => Settings.hide()); await p.waitForSelector('#toasts .toast.act'); const tt = await txt('#toasts .toast.act'); ok(await toasts() === 1 && /알림 3개/.test(tt) && /저녁 메뉴/.test(tt) && /잠긴 대화/.test(tt) && !/안 보이는 것/.test(tt) && /백업/.test(tt), '3 끝나면 한 번에 · 잠긴 대화 이름은 숨김 ' + tt); await p.waitForTimeout(300); await shot('quiet-done');
    await p.locator('#toasts .text-btn', { hasText: '저녁 메뉴' }).click(); ok(await p.evaluate(() => document.querySelector('.srow.active, .srow.on, .srow[aria-current]')?.dataset.id ?? 'sb') === 'sb' && /국수/.test(await p.locator('#chat').textContent().then(async (t) => /국수/.test(t) ? t : (await p.waitForTimeout(600), p.locator('#chat').textContent()))), '3 알림에서 그 대화로');
    ok(await p.evaluate(() => { const c = Settings.get(); c.quietOn = true; c.quietFrom = '00:00'; c.quietTo = '23:59'; Notify.onStatus({ id: 'sa', status: 'idle', done: true }, { id: 'sa', title: 'ㄱ' }); const a = Notify.held(); Notify.onStatus({ id: 'sa', status: 'busy' }); const b = Notify.held(); c.quietOn = false; return a === 1 && b === 0; }), '3 다시 일을 시작하면 낡은 알림은 버림');
    ok(!errs.length, '3 화면 오류 없음 ' + errs.join(' / '));
  } catch (e) { ok(false, '3 화면 시험 중단: ' + e.message.split('\n').slice(0, 4).join(' ')); if (cap && p) await p.screenshot({ path: path.join(cap, 'r9-fail.png') }).catch(() => {}); } finally { await b?.close(); try { await fetch('http://127.0.0.1:3459/api/shutdown', { method: 'POST' }); } catch {} await sleep(500); d.kill(); await sleep(300); }
}
fs.rmSync(tmp, { recursive: true, force: true }); console.log(`\n${pass} PASS / ${fail} FAIL`); process.exit(fail ? 1 : 0);
