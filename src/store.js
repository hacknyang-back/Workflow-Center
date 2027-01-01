// 이 컴퓨터에 저장하기. 흐름, 진행 기록, 판 기록, 자동 백업을 IndexedDB 에 둔다.
// 이름이 바뀌어도 자료를 잃지 않게 저장소 이름에는 제품 이름을 넣지 않는다.
// 0.2.0 은 흐름을 localStorage 에 두었다. 켤 때 한 번 옮기고, 제대로 옮겨졌는지 읽어 본 뒤에만 옛것을 지운다.
import { normalize, normalizeRun, sameEdition, flowsOf, stamp, uid } from './model.js';
import { resolve } from './vars.js';
import { receiptOrder } from './runfile.js';

const P = 'hnflow.', DB = 'hnflow-docs', STORES = ['docs', 'heads', 'runs', 'olds', 'safes'];
let ls = null; try { const k = P + 'probe'; localStorage.setItem(k, '1'); localStorage.removeItem(k); ls = localStorage; } catch { /* 저장할 수 없는 곳 */ }
let db = null, kind = 'memory', broken = false;
const mem = Object.fromEntries(STORES.map((s) => [s, new Map()])); let memNo = 0;
export const lasting = () => kind === 'disk';
export const isBroken = () => broken;

// ── 저장소 여닫기 ──
const wrap = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
function openDb() {
  return new Promise((ok, no) => {
    let r; try { r = indexedDB.open(DB, 1); } catch (e) { return no(e); }
    r.onupgradeneeded = () => { const d = r.result; for (const s of ['docs', 'heads', 'runs']) d.createObjectStore(s, { keyPath: 'id' }); d.createObjectStore('olds', { keyPath: 'no', autoIncrement: true }).createIndex('doc', 'doc'); d.createObjectStore('safes', { keyPath: 'no', autoIncrement: true }); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked'));
  });
}
// 여러 칸을 한 번에 적는다. 도중에 꺼지면 하나도 적히지 않는다.
function tx(stores, mode, fn) {
  if (!db) return Promise.resolve(fn(memTx));
  return new Promise((ok, no) => {
    let out, t; try { t = db.transaction(stores, mode, mode === 'readwrite' ? { durability: 'strict' } : undefined); } catch (e) { return no(e); }
    t.oncomplete = () => ok(out); t.onabort = () => no(t.error || new Error('aborted')); t.onerror = () => {};
    const get = (s) => { const o = t.objectStore(s); return { get: (k) => wrap(o.get(k)), all: () => wrap(o.getAll()), keys: () => wrap(o.getAllKeys()), put: (v) => wrap(o.put(v)), del: (k) => wrap(o.delete(k)), of: (id) => wrap(o.index('doc').getAll(id)), clear: () => wrap(o.clear()) }; };
    Promise.resolve(fn(get)).then((v) => { out = v; }, (e) => { try { t.abort(); } catch { /* 이미 끝남 */ } no(e); });
  });
}
const memTx = (s) => { const m = mem[s], key = s === 'olds' || s === 'safes' ? 'no' : 'id'; return { get: async (k) => structuredClone(m.get(k)), all: async () => [...m.values()].map((v) => structuredClone(v)), keys: async () => [...m.keys()], put: async (v) => { if (v[key] === undefined) v[key] = ++memNo; m.set(v[key], structuredClone(v)); return v[key]; }, del: async (k) => { m.delete(k); }, of: async (id) => [...m.values()].filter((v) => v.doc === id).map((v) => structuredClone(v)), clear: async () => m.clear() }; };

// 글이 조금이라도 바뀌면 달라지는 짧은 값. 깨진 기록을 알아보는 데만 쓴다.
export function sumOf(s) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); }
const headOf = (doc, rev) => { const d = resolve(doc); return { id: doc.id, title: d.title, summary: d.summary, folder: doc.folder, edited: doc.edited, steps: d.nodes.filter((n) => n.kind === 'step').length, ways: d.nodes.filter((n) => n.kind === 'branch').length, words: d.nodes.map((n) => n.title).join('\n').slice(0, 20000), flows: flowsOf(doc), rev }; };
const recOf = (doc, rev) => { stamp(doc); const json = JSON.stringify(doc); return { id: doc.id, rev, json, sum: sumOf(json), edited: doc.edited }; };
function docOf(rec) { if (typeof rec.json !== 'string' || sumOf(rec.json) !== rec.sum) throw new Error('damaged'); return normalize(JSON.parse(rec.json)); }

// ── 켤 때 ──
let heads = new Map();
const readLs = (k) => { try { return JSON.parse(ls.getItem(P + k)); } catch { return null; } };
const lsKeys = (start) => { const out = []; if (ls) for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k?.startsWith(P + start)) out.push(k.slice(P.length)); } return out; };
export async function openStore() {
  try { db = await openDb(); kind = 'disk'; db.onversionchange = () => db.close(); } catch { db = null; kind = 'memory'; broken = !!self.indexedDB && !!ls; }
  const got = { moved: 0, kept: [] };
  if (ls) { try { await fromOld(got); } catch { got.kept.push('?'); } await replay(got); }
  heads = new Map((await tx(['heads'], 'readonly', (s) => s('heads').all())).map((h) => [h.id, h]));
  // 흐름은 있는데 목록에서 빠진 것이 있으면 다시 넣는다
  const ids = await tx(['docs'], 'readonly', (s) => s('docs').keys());
  for (const id of ids) if (!heads.has(id)) { const r = await loadDoc(id); const h = r.doc ? headOf(r.doc, r.rev) : { id, title: '', summary: '', folder: '', edited: '', steps: 0, ways: 0, words: '', flows: [], rev: r.rev, bad: true }; heads.set(id, h); await tx(['heads'], 'readwrite', (s) => s('heads').put(h)).catch(() => {}); }
  for (const id of [...heads.keys()]) if (!ids.includes(id)) heads.delete(id);
  if (kind === 'disk') try { if (self.hnSaveFile || self.chrome) await navigator.storage?.persist?.(); } catch { /* 부탁일 뿐이다 */ }
  return got;
}
// 0.2.0 의 자료 옮기기
async function fromOld(got) {
  for (const key of lsKeys('doc.')) {
    const id = key.slice(4), text = ls.getItem(P + key); let doc; try { doc = normalize(JSON.parse(text)); } catch { got.kept.push(id); continue; } // 읽지 못하는 것은 건드리지 않는다
    if (kind !== 'disk') { mem.docs.set(id, recOf(doc, 1)); mem.heads.set(id, headOf(doc, 1)); const r = readLs('runs.' + id); if (Array.isArray(r)) mem.runs.set(id, { id, runs: r }); continue; }
    const runs = readLs('runs.' + id);
    await tx(['docs', 'heads', 'runs'], 'readwrite', async (s) => {
      const old = await s('docs').get(id); if (!old || (old.edited || '') < doc.edited) { const rev = (old?.rev || 0) + 1; await s('docs').put(recOf(doc, rev)); await s('heads').put(headOf(doc, rev)); }
      if (Array.isArray(runs)) { const have = (await s('runs').get(id))?.runs || []; await s('runs').put({ id, runs: [...have, ...runs.filter((r) => !have.some((h) => h.id === r.id))] }); }
    });
    const back = await loadDoc(id); if (!back.doc) throw new Error('move'); ls.removeItem(P + key); got.moved++; // 진행 기록은 옮긴 뒤에도 남겨 둔다. 내보낸 .html 이 같은 자리를 쓴다
  }
  // 예제에 남긴 진행 기록
  if (kind === 'disk' && !ls.getItem(P + 'moved')) { for (const key of lsKeys('runs.ex-')) { const id = key.slice(5), runs = readLs(key); await tx(['runs'], 'readwrite', async (s) => { const have = (await s('runs').get(id))?.runs || []; if (Array.isArray(runs)) await s('runs').put({ id, runs: [...have, ...runs.filter((r) => !have.some((h) => h.id === r.id))] }); }); } try { ls.setItem(P + 'moved', '1'); } catch { /* 다음에 다시 옮긴다. 같은 기록은 두 번 들어가지 않는다 */ } }
}
// ── 저장하지 못한 사본(hot) ──
// 저장소에 적지 못한 마지막 모습이다. 고치는 화면마다 자리(key)가 따로 있어, 다른 창이 저장해도 지워지지 않는다.
// apart: 다른 창과 겹쳐 사람에게 묻고 있는 것. 켤 때만 되살린다
export function keepHot(doc, rev, { key = doc.id, apart = false } = {}) { try { ls?.setItem(P + 'hot.' + key, JSON.stringify({ rev, doc, apart })); } catch { /* 자리가 없으면 그만둔다 */ } }
export function dropHot(key) { try { ls?.removeItem(P + 'hot.' + key); } catch { /* 없음 */ } }
const hots = (id) => lsKeys('hot.').map((k) => [k.slice(4), readLs(k)]).filter(([, h]) => !id || h?.doc?.id === id);
async function replay(got) { for (const [key, h] of hots()) { const r = await rescue(key, h).catch(() => null); if (r?.saved) got.saved = r.saved; } }
// 되살려 저장했으면 { saved: 이름 }, 아직 저장하지 못했으면 { late: 문서, rev, key }
export async function revive(id) { let out = null; for (const [key, h] of hots(id)) if (!h.apart) { const r = await rescue(key, h); if (r && !out?.late) out = r; } return out; }
const same = (a, b) => JSON.stringify({ ...a, edited: '' }) === JSON.stringify({ ...b, edited: '' });
// 하나뿐인 사본이라, 저장소에 적힌 것을 본 뒤에만 지운다
async function rescue(key, h) {
  if (kind !== 'disk') return null; let doc; try { doc = normalize(h.doc); } catch { dropHot(key); return null; }
  const now = await loadDoc(doc.id), late = { late: structuredClone(doc), rev: h.rev, key }; if ((now.doc && same(now.doc, doc)) || (now.missing && h.rev && !h.apart)) { dropHot(key); return null; } // 이미 적혔거나, 다른 창에서 지운 흐름
  const mine = now.doc && now.rev === h.rev && !h.apart; if (now.bad || (now.doc && !mine)) { doc.id = uid('d'); doc.title = (doc.title.slice(0, 66) + ' (' + new Date(doc.edited).toLocaleTimeString() + ')'); }
  const r = await saveDoc(doc, mine ? now.rev : 0).catch(() => null); if (!r?.ok) return late; dropHot(key); return { saved: doc.title };
}

// ── 흐름 ──
export const listHeads = () => [...heads.values()].sort((a, b) => (b.edited || '').localeCompare(a.edited || ''));
export const hasDoc = (id) => heads.has(id);
export const folderNames = () => [...new Set([...heads.values()].map((h) => h.folder).filter(Boolean))];
// 돌려주는 것: { doc, rev } 또는 { missing } 또는 { bad, rev, json }
export async function loadDoc(id) {
  const rec = await tx(['docs'], 'readonly', (s) => s('docs').get(id)); if (!rec) return { missing: true };
  try { return { doc: docOf(rec), rev: rec.rev }; } catch { return { bad: true, rev: rec.rev, json: rec.json }; }
}
export const rawDocs = () => tx(['docs'], 'readonly', (s) => s('docs').all());
export const tryDoc = (rec) => { try { return docOf(rec); } catch { return null; } };
export async function loadAll() { const out = []; for (const rec of await tx(['docs'], 'readonly', (s) => s('docs').all())) try { out.push(docOf(rec)); } catch { /* 깨진 것은 뺀다 */ } return out; }
export async function allReadable() { if (kind !== 'disk' || lsKeys('doc.').length) return false; for (const rec of await tx(['docs'], 'readonly', (s) => s('docs').all())) try { docOf(rec); } catch { return false; } return true; }
// rev 는 내가 읽었을 때의 번호. 그 사이 다른 창이 적었으면 덮어쓰지 않고 { clash } 를 돌려준다. force 면 덮어쓴다.
export async function saveDoc(doc, rev = 0, { force = false } = {}) {
  const run = () => tx(['docs', 'heads'], 'readwrite', async (s) => {
    const now = await s('docs').get(doc.id); if (!force && (now?.rev || 0) !== rev) return { clash: true, rev: now?.rev || 0, gone: !now };
    const next = (now?.rev || 0) + 1, head = headOf(doc, next); await s('docs').put(recOf(doc, next)); await s('heads').put(head); return { ok: true, rev: next, head };
  });
  let r; try { r = await run(); } catch (e) { if (e?.name !== 'QuotaExceededError' || !(await makeRoom())) throw e; r = await run(); } // 자리가 없으면 오래된 자동 기록부터 비우고 한 번 더
  if (r.ok) { heads.set(doc.id, r.head); tell('doc', doc.id); } return r;
}
// 지운 것을 돌려준다. 그대로 putBack 에 넘기면 진행 기록과 판까지 되살아난다
export async function deleteDoc(id) { const box = await tx(['docs', 'heads', 'runs', 'olds'], 'readwrite', async (s) => { const box = { id, doc: await s('docs').get(id), head: await s('heads').get(id), runs: await s('runs').get(id), olds: await s('olds').of(id) }; await s('docs').del(id); await s('heads').del(id); await s('runs').del(id); for (const o of await s('olds').of(id)) await s('olds').del(o.no); return box; }); heads.delete(id); for (const [key, h] of hots(id)) if (!h.apart) dropHot(key); tell('doc', id); return box; }
export async function putBack(b) { await tx(['docs', 'heads', 'runs', 'olds'], 'readwrite', async (s) => { if (b.doc) await s('docs').put(b.doc); if (b.head) await s('heads').put(b.head); if (b.runs) await s('runs').put(b.runs); for (const o of b.olds) await s('olds').put(o); }); if (b.head) heads.set(b.id, b.head); tell('doc', b.id); }
async function makeRoom() {
  const list = (await tx(['olds'], 'readonly', (s) => s('olds').all())).filter((o) => o.why === 'auto').sort((a, b) => a.at.localeCompare(b.at)), safes = await tx(['safes'], 'readonly', (s) => s('safes').keys());
  const olds = list.slice(0, Math.ceil(list.length / 2)), spare = safes.slice(0, Math.max(0, safes.length - 1)); if (!olds.length && !spare.length) return false;
  await tx(['olds', 'safes'], 'readwrite', async (s) => { for (const o of olds) await s('olds').del(o.no); for (const k of spare) await s('safes').del(k); }); return true;
}

// ── 진행 기록 ──
export async function loadRuns(doc, subs = null) { const r = await tx(['runs'], 'readonly', (s) => s('runs').get(doc.id)); return Array.isArray(r?.runs) ? r.runs.filter(x=>sameEdition(x,doc,subs)).map((x) => normalizeRun(x, doc, subs)).sort((a, b) => (b.edited || '').localeCompare(a.edited || '')) : []; }
export const rawRuns = () => tx(['runs'], 'readonly', (s) => s('runs').all());
// 저장된 기록을 꺼내 그 자리에서 고친다. 두 창에서 서로 다른 할 일을 체크해도 둘 다 남는다.
export async function changeRun(docId, run, fn = null) {
  await tx(['runs'], 'readwrite', async (s) => {
    const rec = (await s('runs').get(docId)) || { id: docId, runs: [] }, at = rec.runs.findIndex((r) => r.id === run.id); let r = at < 0 ? structuredClone(run) : rec.runs[at];
    if (at >= 0) { for (const k of ['done', 'seen', 'picks', 'answers']) r[k] ||= {}; if (fn) fn(r); else r = structuredClone(run); } r.edited = new Date().toISOString(); if (at < 0) rec.runs.push(r); else rec.runs[at] = r; await s('runs').put(rec);
  }); tell('runs', docId);
}
const HAND = '1971'; // 손으로 넣은 사람의 sent 는 1970 년이다(runfile.js 의 NO_TIME)
const lacks = (old, run) => Object.keys(old.done || {}).some((k) => !run.done?.[k]) || Object.entries(old.subs || {}).some(([id, p]) => Object.keys(p.done || {}).some((k) => !run.subs?.[id]?.done?.[k]));
// 받은 파일에는 끝낸 때와 답이 빠져 있을 수 있다. 이미 아는 것은 지우지 않고 잇는다
function fillIn(next, old) { for (const [p, o] of [[next, old], ...Object.entries(next.subs || {}).map(([id, p]) => [p, old.subs?.[id]])]) { if (!o) continue; for (const k of Object.keys(p.done || {})) if (p.done[k] < HAND && o.done?.[k]) p.done[k] = o.done[k]; if (!old.sent) p.answers = { ...o.answers, ...p.answers }; } }
// 받은 진행을 넣는다. 같은 사람의 기록(run.id)이 있으면 더 새것만 받아들인다.
export async function putRun(docId, run, max = 500) {
  const out = await tx(['runs'], 'readwrite', async (s) => {
    const rec = (await s('runs').get(docId)) || { id: docId, runs: [] }, same = rec.runs.findIndex((r) => r.id === run.id), at = same >= 0 ? same : rec.runs.findIndex((r) => run.name && r.edition===run.edition && r.name === run.name && r.sent && r.sent < HAND && !lacks(r, run)), old = rec.runs[at]; // 관리하는 사람이 이름만 넣어 둔 줄이 있으면 거기에 넣는다
    if(old && old.edition!==run.edition)return 'otherEdition';
    const order = receiptOrder(old, run);
    if (order) return order;
    if (old && !old.sent && (old.edited || '') > run.sent && lacks(old, run)) return 'older';
    if (!old && rec.runs.length >= max) return 'full';
    const next = { ...structuredClone(run), edited: new Date().toISOString() }; if (old) { fillIn(next, old); if (!next.name) next.name = old.name || ''; if (!next.start) next.start = old.start || ''; rec.runs[at] = next; } else rec.runs.push(next); await s('runs').put(rec); return old ? 'newer' : 'new';
  }); tell('runs', docId); return out;
}
// 백업에서 되살린 진행 기록을 넣는다. 지금 있는 기록이 더 새것이면 그대로 둔다.
export async function mergeRuns(docId, runs) {
  let n = 0; await tx(['runs'], 'readwrite', async (s) => { const rec = (await s('runs').get(docId)) || { id: docId, runs: [] }; n = 0; for (const r of runs) { const at = rec.runs.findIndex((x) => x.id === r.id); if (at < 0) { if (rec.runs.length >= 500) break; rec.runs.push(r); n++; } else if ((rec.runs[at].edited || '') < (r.edited || '')) { rec.runs[at] = r; n++; } } if (n) await s('runs').put(rec); }); if (n) tell('runs', docId); return n;
}
// 백업에서 되살리면 지금 있는 기록 가운데 몇 개가 바뀌는가
// 고친 때와 빈 칸은 빼고, 적힌 것을 모두 견준다. 하위 흐름, 막힌 까닭, 이름, 시작일도 잃으면 안 되는 기록이다
const bare = (v, top = false) => { if (!v || typeof v !== 'object' || Array.isArray(v)) return v; const out = {}; for (const k of Object.keys(v).sort()) { const x = top && k === 'edited' ? '' : bare(v[k]); if (x !== '' && x != null && !(typeof x === 'object' && !Object.keys(x).length)) out[k] = x; } return out; };
const bareOf = (r) => JSON.stringify(bare(r, true));
export async function runsLost(docId, runs) { const have = (await tx(['runs'], 'readonly', (s) => s('runs').get(docId)))?.runs || []; return runs.filter((r) => have.some((x) => x.id === r.id && (x.edited || '') < (r.edited || '') && bareOf(x) !== bareOf(r))).length; }
export async function dropRun(docId, runId) { await tx(['runs'], 'readwrite', async (s) => { const rec = await s('runs').get(docId); if (rec) { rec.runs = rec.runs.filter((r) => r.id !== runId); await s('runs').put(rec); } }); tell('runs', docId); }

// ── 판 기록 ── why: auto 저절로, named 이름 붙임, sent 내보냄, back 되돌리기 직전, clash 다른 창과 겹침
const KEEP = { auto: 30, named: 100, sent: 50, back: 20, clash: 20 };
export async function addOld(doc, why, name = '') {
  const json = JSON.stringify(doc), sum = sumOf(json);
  return tx(['olds'], 'readwrite', async (s) => {
    const mine = (await s('olds').of(doc.id)).sort((a, b) => b.no - a.no); if ((why === 'auto' || why === 'back' || why === 'clash') && mine[0]?.sum === sum) return null;
    const twin = why === 'sent' && mine.find((o) => o.why === 'sent'); if (twin && twin.sum === sum) return twin.no; // 같은 것을 또 내보냈다
    const no = await s('olds').put({ doc: doc.id, at: new Date().toISOString(), why, name, json, sum }); for (const o of mine.filter((o) => o.why === why).slice(KEEP[why] - 1)) await s('olds').del(o.no); return no;
  });
}
export async function listOlds(id) { return (await tx(['olds'], 'readonly', (s) => s('olds').of(id))).sort((a, b) => b.no - a.no).map(({ json, sum, ...o }) => { let doc = null; try { if (sumOf(json) === sum) doc = normalize(JSON.parse(json)); } catch { /* 깨진 판 */ } return { ...o, doc }; }); }
export const dropOld = (no) => tx(['olds'], 'readwrite', (s) => s('olds').del(no));
export const allOlds = () => tx(['olds'], 'readonly', (s) => s('olds').all());

// ── 자동 백업 ──
export const listSafes = () => tx(['safes'], 'readonly', (s) => s('safes').all());
// 하루에 하나만 남긴다. 같은 날 여러 번 만들어도 지난 날의 백업이 밀려나지 않는다.
// 날마다 하나씩 keep 일 치. both 면 그날 것을 밀어내지 않고 함께 두되, 하루에 여섯 개까지만 둔다(그날의 첫 것은 늘 남긴다)
export async function addSafe(rec, keep = 7, both = false) {
  const day = (x) => new Date(x.at).toDateString(); await tx(['safes'], 'readwrite', async (s) => {
    const no = await s('safes').put(rec), all = (await s('safes').all()).filter((x) => x.no !== no).sort((a, b) => a.at.localeCompare(b.at)), mine = all.filter((x) => day(x) === day(rec)), rest = all.filter((x) => day(x) !== day(rec)), days = [...new Set(rest.map(day))], old = new Set(days.slice(0, Math.max(0, days.length - keep + 1)));
    for (const x of both ? mine.slice(1, Math.max(1, mine.length - 4)) : mine) await s('safes').del(x.no); for (const x of rest) if (old.has(day(x))) await s('safes').del(x.no);
  });
}
export async function startOver() { try { db?.close(); } catch { /* 닫혀 있음 */ } await wrap(indexedDB.deleteDatabase(DB)); for (const [key, h] of hots()) if (h?.doc) keepHot(h.doc, 0, { key, apart: h.apart }); /* 저장소가 비었으니, 다른 창에서 지운 것으로 여기지 않게 한다 */ broken = false; return openStore(); }

// ── 다른 창에 알리기 ──
const me = uid('w');
function tell(what, id) { try { ls?.setItem(P + 'ping', JSON.stringify([me, what, id, Date.now(), Math.random()])); } catch { /* 자리가 없음 */ } }
export function onOtherWindow(fn) { addEventListener('storage', async (e) => { if (e.key !== P + 'ping' || !e.newValue) return; let m; try { m = JSON.parse(e.newValue); } catch { return; } if (!Array.isArray(m) || m[0] === me) return; if (m[1] === 'doc') { const h = await tx(['heads'], 'readonly', (s) => s('heads').get(m[2])).catch(() => null); if (h) heads.set(h.id, h); else heads.delete(m[2]); } fn(m[1], m[2]); }); }
