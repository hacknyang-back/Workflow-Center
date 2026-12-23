// 이 컴퓨터에 저장하기. 이름이 바뀌어도 자료를 잃지 않게 열쇠 이름에는 제품 이름을 넣지 않는다.
import { normalize, normalizeRun } from './model.js';
const P = 'hnflow.';
let ls = null; const mem = new Map();
try { const k = P + 'probe'; localStorage.setItem(k, '1'); localStorage.removeItem(k); ls = localStorage; } catch { /* 저장할 수 없는 곳: 창을 닫을 때까지만 기억한다 */ }
export const lasting = () => !!ls;
const get = (k) => (ls ? ls.getItem(P + k) : mem.get(k) ?? null);
const del = (k) => (ls ? ls.removeItem(P + k) : mem.delete(k));
function set(k, v) { const s = JSON.stringify(v); if (ls) ls.setItem(P + k, s); else mem.set(k, s); }
const read = (k) => { try { return JSON.parse(get(k)); } catch { return null; } };

// 읽지 못하는 문서(더 새 버전 등)가 하나라도 있으면 붙은 파일을 치우지 않는다
export function allReadable() { if (!ls) return false; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.startsWith(P + 'doc.') && !loadDoc(k.slice(P.length + 4))) return false; } return true; }
export function listDocs() {
  const ids = new Set(Array.isArray(read('order')) ? read('order') : []);
  if (ls) for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.startsWith(P + 'doc.')) ids.add(k.slice(P.length + 4)); }
  return [...ids].map(loadDoc).filter(Boolean).sort((a, b) => (b.edited || '').localeCompare(a.edited || ''));
}
export function loadDoc(id) { const raw = read('doc.' + id); if (!raw) return null; try { return normalize(raw); } catch { return null; } }
export function saveDoc(doc) { set('doc.' + doc.id, doc); const o = read('order'); const order = Array.isArray(o) ? o : []; if (!order.includes(doc.id)) set('order', [...order, doc.id]); }
export function deleteDoc(id) { del('doc.' + id); del('runs.' + id); set('order', (read('order') || []).filter((x) => x !== id)); }
export function loadRuns(doc) { const r = read('runs.' + doc.id); return Array.isArray(r) ? r.map((x) => normalizeRun(x, doc)) : []; }
export function saveRuns(doc, runs) { set('runs.' + doc.id, runs); }
export function onOtherWindow(fn) { addEventListener('storage', (e) => { if (e.key && e.key.startsWith(P + 'doc.')) fn(e.key.slice(P.length + 4)); }); }
