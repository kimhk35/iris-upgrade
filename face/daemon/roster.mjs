// IRIS-Face · © 2026 Sejun Ham (함세준) · MIT · https://feynman520.github.io/card/#home
// roster.mjs — 학생 명단 보관(P18 2026-12-16 6차 1번). 윈도 DPAPI 로 잠가 이 윈도 계정에서만 풀린다. 개인 공간마다 따로.
//   · 번호(1001~)는 무작위 차례로 주고 한 번 쓴 번호는 다시 쓰지 않는다(명렬 번호를 짐작하지 못하게 · 지난 대화의 이름표가 다른 학생이 되지 않게).
//   · 이름은 로그·방송·옮기기 묶음·백업에 싣지 않는다.
import fs from 'node:fs';
import path from 'node:path';
import { randomInt } from 'node:crypto';
import { dpapi } from './mcpkeys.mjs';
import { zipRead, zipWrite } from './zip.mjs';
import { textFromZip } from './doctext.mjs';
import '../app/roster.js';

const MAX = 2000;
export class RosterStore {
  constructor({ file, crypt = dpapi }) { this.file = file; this.crypt = crypt; this.cache = new Map(); }
  #read() {
    if (!fs.existsSync(this.file)) return { schema: 1, owners: {} };
    let j; try { j = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { throw new Error('명단 파일을 읽지 못했어요.'); } return j?.owners ? j : { schema: 1, owners: {} };
  }
  list(owner = null) {
    const k = owner || '~'; if (this.cache.has(k)) return this.cache.get(k);
    const x = this.#read().owners[k]; let l = [];
    if (x?.box) { try { l = JSON.parse(this.crypt.open(x.box)); } catch { throw new Error('명단을 열지 못했어요. 명단을 저장한 윈도 계정으로 로그인했는지 확인해 주세요.'); } }
    this.cache.set(k, l); return l;
  }
  /** 이름 목록으로 바꾼다. 이미 있던 이름은 번호를 그대로 쓴다. */
  set(names, owner = null) {
    const ns = [...new Set((Array.isArray(names) ? names : []).map((n) => String(n).normalize('NFC').trim()))].filter((n) => /^[가-힣]{2,5}$/.test(n)); if (ns.length > MAX) throw new Error(`명단은 ${MAX}명까지 저장할 수 있어요.`);
    const j = this.#read(), k = owner || '~', old = new Map(this.list(owner).map((x) => [x.n, x.no])); let next = j.owners[k]?.next || 1001;
    const fresh = ns.filter((n) => !old.has(n)); for (let i = fresh.length - 1; i > 0; i--) { const r = randomInt(i + 1); [fresh[i], fresh[r]] = [fresh[r], fresh[i]]; }
    for (const n of fresh) old.set(n, next++);
    const list = ns.map((n) => ({ n, no: old.get(n) })); j.owners[k] = { next, box: list.length ? this.crypt.lock(JSON.stringify(list)) : null };
    fs.mkdirSync(path.dirname(this.file), { recursive: true }); const t = `${this.file}.tmp`; fs.writeFileSync(t, JSON.stringify(j), 'utf8'); fs.renameSync(t, this.file); this.cache.set(k, list); return list;
  }
  rules(owner = null) { return globalThis.RosterRules.rules(this.list(owner)); }
}

const ZIPS = { '.hwpx': /^(Contents\/.*\.xml|Preview\/PrvText\.txt)$/i, '.docx': /^word\/.*\.xml$/i, '.pptx': /^ppt\/.*\.xml$/i, '.xlsx': /^xl\/.*\.xml$/i };
const TEXTS = new Set(['.txt', '.md', '.csv', '.tsv', '.html', '.htm']);
export const canRestore = (f) => !!ZIPS[path.extname(f).toLowerCase()] || TEXTS.has(path.extname(f).toLowerCase());
const LABEL = /\[?학생\s?\d{4,6}\]?/g;
/** 파일 속 이름표 수(명단에 있는 번호만). 못 여는 파일은 0 */
export function countLabels(file, rules) { try { return convert(file, rules).n; } catch { return 0; } }
function convert(file, rules) {
  const ext = path.extname(file).toLowerCase(); if (fs.statSync(file).size > 50e6) throw new Error('파일이 너무 커요(50MB까지).'); const buf = fs.readFileSync(file); let n = 0;
  const swap = (s) => { const out = rules.show(s); if (out !== s) n += (s.match(LABEL) || []).filter((x) => rules.show(x) !== x).length; return out; };
  if (TEXTS.has(ext)) { const u16 = buf[0] === 0xff && buf[1] === 0xfe; let s; try { s = new TextDecoder(u16 ? 'utf-16le' : 'utf-8', { fatal: true, ignoreBOM: true }).decode(buf); } catch { s = `﻿${new TextDecoder('euc-kr').decode(buf)}`; } return { data: Buffer.from(swap(s), u16 ? 'utf16le' : 'utf8'), n }; }
  const re = ZIPS[ext]; if (!re) throw new Error('이 형식은 사본을 만들 수 없어요.');
  const es = zipRead(buf, { maxEntryBytes: 200e6, maxTotalBytes: 500e6, maxEntries: 20000 }).map((e) => { const edit = re.test(e.name), s = edit ? e.data.toString('utf8') : null, t = edit ? swap(s) : null; return { name: e.name, data: edit && t !== s ? Buffer.from(t, 'utf8') : e.data, deflate: e.name !== 'mimetype' }; });
  const data = zipWrite(es); let left = 0; try { left = (textFromZip(data, ext).match(LABEL) || []).filter((x) => rules.show(x) !== x).length; } catch {} // 글자 조각이 나뉘어 못 바꾼 곳
  return { data, n, left };
}
/** 이름을 되돌린 사본(원본은 그대로) → { path, name, n } */
export function restoreCopy(file, rules) {
  const { data, n, left = 0 } = convert(file, rules); if (!n) throw new Error('이 파일에는 되돌릴 이름표가 없어요.');
  const ext = path.extname(file), stem = path.join(path.dirname(file), `${path.basename(file, ext)} (이름 되돌림)`); let out = `${stem}${ext}`; for (let i = 2; fs.existsSync(out); i++) out = `${stem} ${i}${ext}`;
  fs.writeFileSync(out, data, { flag: 'wx' }); return { path: out, name: path.basename(out), n, left };
}
