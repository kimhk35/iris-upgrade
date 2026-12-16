// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
// localsetup.mjs — 이 컴퓨터에 맞는 로컬 AI 추천 · 설치(P18 2026-12-16 사용자 요청 「이용 가능한 로컬 AI 목록을 추천해 주고 없으면 설치도」).
//   · 바깥 연결은 사용자가 「설치」를 누른 그때만: ① Ollama 설치 파일(ollama.com → GitHub 릴리스, https·정해진 호스트만)
//     ② 모델은 이 PC 의 Ollama(127.0.0.1)에게 부탁해 Ollama 가 받는다. 추천을 보는 것만으로는 밖에 나가지 않는다.
//   · 설치 파일은 윈도 서명이 「Ollama Inc.」 이고 유효할 때만 실행한다. 관리자 권한은 쓰지 않는다(사용자 폴더에 설치).
//   · 받을 수 있는 모델은 아래 목록뿐(화면이 준 이름을 그대로 넘기지 않음). 크기 = 2026-12-16 Ollama 등록소 실측, 모두 Apache 2.0.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { OLLAMA, listModels } from './localai.mjs';

export const CATALOG = [
  { id: 'qwen3.5:2b', name: 'Qwen 3.5 · 2B', gb: 2.7, note: '작고 가벼워요. 짧은 글 다듬기에.' },
  { id: 'qwen3.5:4b', name: 'Qwen 3.5 · 4B', gb: 3.3, note: '크기와 답이 고른 편이에요. 글쓰기·요약에.' },
  { id: 'gemma4:e2b', name: 'Gemma 4 · E2B', gb: 4.6, note: '구글이 공개한 작은 모델이에요.' },
  { id: 'qwen3.5:9b', name: 'Qwen 3.5 · 9B', gb: 6.6, note: '4B보다 크고 느린 대신 긴 글에 나아요.' },
  { id: 'gpt-oss:20b', name: 'GPT-OSS · 20B', gb: 13.8, note: 'OpenAI가 공개한 큰 모델이에요.' },
];
export const APP_GB = 2.1; // Ollama 설치 파일(2026-12-16 실측 2.04GB)
const SETUP_URL = 'https://ollama.com/download/OllamaSetup.exe', SETUP_MAX = 4e9;
const HOST_OK = (h) => h === 'ollama.com' || h === 'github.com' || h.endsWith('.githubusercontent.com');

/** 이 크기의 모델이 이 컴퓨터에서: 'fast'(그래픽카드에 다 들어감) · 'slow'(메모리로 돌아 느림) · 'no'(무리) */
export function fit(gb, { vramGB = 0, ramGB = 0 } = {}) {
  const need = gb * 1.2 + 1; // 모델 + 대화 자리
  return need <= vramGB ? 'fast' : need <= ramGB * 0.6 ? 'slow' : 'no';
}
/** 추천 하나: 그래픽카드에 다 들어가는 Qwen 가운데 가장 큰 것 → 없으면 메모리로도 견딜 만한 작은 것(3.5GB 이하) → 없으면 null */
export function recommend(pc, list = CATALOG) {
  const q = list.filter((m) => /^qwen/.test(m.id)), best = (a) => a.sort((x, y) => y.gb - x.gb)[0]?.id || null;
  return best(q.filter((m) => fit(m.gb, pc) === 'fast')) || best(q.filter((m) => m.gb <= 3.5 && fit(m.gb, pc) === 'slow'));
}

const exeOf = (dir) => path.join(dir, 'ollama.exe');
function findOllama(env = process.env) {
  const dirs = [env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs', 'Ollama'), ...String(env.PATH || env.Path || '').split(path.delimiter)].filter(Boolean);
  return dirs.find((d) => { try { return fs.statSync(exeOf(d)).isFile(); } catch { return false; } }) || null;
}
const vram = () => new Promise((res) => execFile('nvidia-smi', ['--query-gpu=memory.total', '--format=csv,noheader,nounits'], { windowsHide: true, timeout: 5000 }, (e, out) => res(e ? 0 : Math.max(0, ...String(out).split('\n').map(Number).filter(Number.isFinite)) / 1024)));
const freeGB = async (dir) => { for (let d = dir; ; d = path.dirname(d)) { try { const s = await fs.promises.statfs(d); return s.bavail * s.bsize / 1e9; } catch { if (d === path.dirname(d)) return null; } } };
const modelDir = (env = process.env) => env.OLLAMA_MODELS || path.join(os.homedir(), '.ollama', 'models');
const alive = async (url) => { try { return (await fetch(`${url}/api/version`, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** https · 정해진 호스트만 따라가며 파일로 받는다 */
export async function download(url, file, { signal, onProgress = () => {}, fetchImpl = fetch, max = SETUP_MAX } = {}) {
  let r; for (let i = 0; ; i++) {
    const u = new URL(url); if (u.protocol !== 'https:' || !HOST_OK(u.hostname)) throw new Error('내려받는 주소가 달라져 멈췄어요.');
    r = await fetchImpl(url, { redirect: 'manual', signal }); if (r.status < 300 || r.status >= 400) break;
    if (i >= 5) throw new Error('내려받는 주소를 찾지 못했어요.'); url = new URL(r.headers.get('location'), url).href;
  }
  if (!r.ok || !r.body) throw new Error(`설치 파일을 받지 못했어요(${r.status}).`);
  const total = Number(r.headers.get('content-length')) || 0; if (total > max) throw new Error('설치 파일이 너무 커서 멈췄어요.');
  const out = fs.createWriteStream(file); let n = 0; const failed = new Promise((_, no) => out.once('error', no)); failed.catch(() => {});
  try {
    for await (const c of r.body) { n += c.length; if (n > max) throw new Error('설치 파일이 너무 커서 멈췄어요.'); if (!out.write(c)) await Promise.race([new Promise((ok) => out.once('drain', ok)), failed]); onProgress(n, total); }
    await Promise.race([new Promise((ok) => out.end(ok)), failed]);
  } catch (e) { out.destroy(); throw e; }
  if (total && n !== total) throw new Error('설치 파일을 끝까지 받지 못했어요.');
}
/** 윈도 서명: 유효 + 만든 곳이 Ollama Inc. */
export function signedByOllama(file) {
  const env = { ...process.env, IRIS_SIG_FILE: file }; for (const k of Object.keys(env)) if (/^psmodulepath$/i.test(k)) delete env[k]; // PowerShell 7 에서 물려받은 길이면 서명 명령을 못 찾는다
  return new Promise((res) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '$s = Get-AuthenticodeSignature -LiteralPath $env:IRIS_SIG_FILE; "$($s.Status)|$($s.SignerCertificate.Subject)"'], { windowsHide: true, timeout: 180_000, env }, (e, out) => res(!e && /^Valid\|/.test(String(out).trim()) && /(^|[|,]\s*)O="?Ollama Inc\.?"?(,|$)/.test(String(out).trim()))));
}
const runSetup = (file) => new Promise((ok, no) => { const c = spawn(file, ['/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART'], { windowsHide: true, stdio: 'ignore' }); c.on('error', no); c.on('exit', (code) => (code === 0 ? ok() : no(new Error(`Ollama 설치가 끝나지 않았어요(${code}).`)))); });
function startApp(dir) { const app = path.join(dir, 'ollama app.exe'), gui = fs.existsSync(app); const c = spawn(gui ? app : exeOf(dir), gui ? ['hidden'] : ['serve'], { detached: true, stdio: 'ignore', windowsHide: true }); c.on('error', () => {}); c.unref(); }

export class LocalSetup {
  constructor({ url = OLLAMA, broadcast = () => {}, refresh = async () => {}, log = () => {}, deps = {} } = {}) {
    Object.assign(this, { url, broadcast, refresh, log }); this.job = null; this.ctl = null; this.sent = 0;
    this.d = { find: findOllama, vram, ramGB: () => os.totalmem() / 2 ** 30, free: () => freeGB(modelDir()), alive: () => alive(url), download, signed: signedByOllama, runSetup, startApp, waitMs: 1000, ...deps };
  }
  async info() {
    const dir = this.d.find(), [vramGB, free, running, have] = await Promise.all([this.d.vram(), this.d.free(), this.d.alive(), listModels({ url: this.url })]);
    const pc = { vramGB, ramGB: this.d.ramGB() }, rec = recommend(pc);
    const owned = have.map((m) => ({ id: m.id, gb: m.size / 1e9, fit: fit(m.size / 1e9, pc), name: CATALOG.find((c) => c.id === m.id)?.name || m.id.replace(/:latest$/, '') }));
    const ownedRec = owned.some((m) => m.id === rec) ? rec : recommend(pc, owned) || owned.find((m) => m.fit === 'fast')?.id || null; // 이미 받은 것 중 추천
    return { installed: !!dir || running, running, pc: { ...pc, freeGB: free }, appGB: APP_GB, owned, ownedRec, rec,
      more: CATALOG.filter((c) => !owned.some((m) => m.id === c.id)).map((c) => ({ ...c, fit: fit(c.gb, pc) })), job: this.job };
  }
  #set(patch, now = true) { this.job = { ...this.job, ...patch }; if (!now && Date.now() - this.sent < 400) return; this.sent = Date.now(); this.broadcast({ type: 'localai', job: this.job }); }
  /** 꺼져 있으면 켜고 받을 준비가 될 때까지 기다린다 */
  async #up(signal) {
    if (await this.d.alive()) return;
    const dir = this.d.find(); if (!dir) throw new Error('Ollama 프로그램을 찾지 못했어요.');
    this.d.startApp(dir);
    for (let i = 0; i < 60; i++) { signal?.throwIfAborted(); await wait(this.d.waitMs); if (await this.d.alive()) return; }
    throw new Error('Ollama를 켜지 못했어요. 시작 메뉴에서 Ollama를 한 번 열고 다시 눌러 주세요.');
  }
  /** model = 목록의 이름, 또는 null(이미 있는 Ollama 켜기만). 바로 돌아오고 진행은 방송으로. */
  async start(model) {
    if (this.job?.state === 'run') throw new Error('이미 설치하는 중이에요.');
    const item = model == null ? null : CATALOG.find((c) => c.id === model); if (model != null && !item) throw new Error('목록에 없는 모델이에요.');
    this.ctl = new AbortController(); this.job = null; this.#set({ state: 'run', model: item?.id || null, step: 'check', pct: 0, error: null });
    this.done = this.#go(item, this.ctl.signal).then(() => this.#set({ state: 'done', step: null, pct: 100 }),
      (e) => { const stop = this.ctl.signal.aborted; this.log(`localsetup: ${stop ? '그만둠' : e.message}`); this.#set({ state: stop ? 'stopped' : 'error', error: stop ? null : e.message }); });
  }
  async #go(item, signal) {
    const has = this.d.find() || await this.d.alive(); if (!has && !item) throw new Error('Ollama 프로그램이 없어요.');
    const free = await this.d.free(), need = (item?.gb || 0) + (has ? 0 : APP_GB * 2.5) + 1; // 설치 파일 + 풀린 프로그램 + 여유
    if (item && free != null && free < need) throw new Error(`저장 공간이 모자라요. ${Math.ceil(need)}GB가 필요한데 ${Math.floor(free)}GB 남았어요.`);
    if (!has) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iris-ollama-')), file = path.join(dir, 'OllamaSetup.exe');
      try {
        this.#set({ step: 'app', pct: 0 });
        await this.d.download(SETUP_URL, file, { signal, onProgress: (n, t) => this.#set({ pct: t ? Math.floor(n / t * 100) : 0 }, false) });
        this.#set({ step: 'install', pct: 100 }); signal.throwIfAborted();
        if (!(await this.d.signed(file))) throw new Error('설치 파일의 서명을 확인하지 못해 실행하지 않았어요.');
        signal.throwIfAborted(); await this.d.runSetup(file); this.log('localsetup: Ollama 설치함');
      } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }
    }
    this.#set({ step: 'start' }); await this.#up(signal);
    if (item) { this.#set({ step: 'model', pct: 0 }); await this.#pull(item.id, signal); this.log(`localsetup: ${item.id} 받음`); }
    await this.refresh();
  }
  async #pull(model, signal) {
    const r = await fetch(`${this.url}/api/pull`, { method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model, stream: true }) });
    if (!r.ok) throw new Error('모델을 받지 못했어요. 인터넷 연결을 확인해 주세요.');
    const parts = new Map(); let buf = '', ok = false; const dec = new TextDecoder();
    const line = (l) => {
      let j; try { j = JSON.parse(l); } catch { return; }
      if (j.error) throw new Error(/newer version|requires/i.test(j.error) ? 'Ollama가 오래된 판이라 이 모델을 못 받아요. Ollama를 새 판으로 바꿔 주세요.' : /space/i.test(j.error) ? '저장 공간이 모자라요.' : '모델을 받다가 끊겼어요. 다시 누르면 이어서 받아요.');
      if (j.status === 'success') ok = true;
      if (j.digest && j.total) { parts.set(j.digest, [j.completed || 0, j.total]); let a = 0, b = 0; for (const [x, y] of parts.values()) { a += x; b += y; } this.#set({ pct: Math.min(99, Math.floor(a / b * 100)) }, false); }
    };
    for await (const c of r.body) { buf += dec.decode(c, { stream: true }); const ls = buf.split('\n'); buf = ls.pop(); ls.forEach(line); }
    if (buf.trim()) line(buf); if (!ok) throw new Error('모델을 받다가 끊겼어요. 다시 누르면 이어서 받아요.');
  }
  /** 받는 중일 때만 그만둘 수 있다(프로그램을 까는 동안은 끝까지). 받다 만 모델은 다음에 이어 받는다 */
  cancel() { if (this.job?.state !== 'run' || this.job.step === 'install') return false; this.ctl.abort(); return true; }
}
