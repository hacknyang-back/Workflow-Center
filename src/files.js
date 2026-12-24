// 칸에 붙인 파일. 이 컴퓨터의 브라우저 저장소(IndexedDB)에 두고, 쓸 수 없는 곳에서는 창을 닫을 때까지만 기억한다.
import { uid, MAX, mimeOf } from './model.js';
const mem = new Map(); let opening = null;
function db() {
  return (opening ||= new Promise((res) => {
    try { const r = indexedDB.open('hnflow', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null); } catch { res(null); }
  }));
}
const wrap = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
// 요청이 되었어도 자리가 모자라면 끝에서 무를 수 있다. 다 적힌 것을 보고 끝낸다
const write = (d, v, id) => new Promise((ok, no) => { const x = d.transaction('files', 'readwrite'); x.oncomplete = () => ok(); x.onabort = x.onerror = () => no(x.error); try { x.objectStore('files').put(v, id); } catch (e) { no(e); } });
export const useFiles = (map) => { for (const [k, v] of map) mem.set(k, v); }; // 내보낸 파일 안에 든 것
export async function getFile(id) {
  if (mem.has(id)) return mem.get(id);
  const d = await db(); if (!d) return null; const v = await wrap(d.transaction('files').objectStore('files').get(id)).catch(() => null); return v instanceof Blob ? v : v?.data instanceof ArrayBuffer ? new Blob([v.data], { type: String(v.type) }) : null;
}
// want: 받은 파일이 쓰던 번호. 비어 있거나 같은 내용이면 그대로 쓰고, 다른 파일이 있으면 새 번호를 준다.
export async function putFile(blob, want = null) {
  let id = want || uid('f'); if (want) { const old = await getFile(want); if (old) { if (await sameBlob(old, blob)) return want; id = uid('f'); } }
  const d = await db(); if (!d) { mem.set(id, blob); return id; }
  try { await write(d, blob, id); } catch (e) { if (e?.name === 'QuotaExceededError') throw e; await write(d, { type: blob.type, data: await blob.arrayBuffer() }, id); } return id; // 사파리의 비공개 창처럼 파일을 그대로 담지 못하는 곳에서는 바이트로 담는다
}
async function sameBlob(a, b) { if (a.size !== b.size) return false; const [x, y] = (await Promise.all([a.arrayBuffer(), b.arrayBuffer()])).map((v) => new Uint8Array(v)); return x.every((v, i) => v === y[i]); }
// 어느 흐름에서도 쓰지 않는 파일을 치운다. 지운 것을 되돌릴 수 있도록 프로그램을 켤 때만 한다.
// 번호에는 넣은 때가 들어 있다. 갓 넣은 것은 다른 창이 되돌리기에 쥐고 있을 수 있어 사흘은 둔다
const fresh = (id) => { const at = /^f[0-9a-z]{8}/.test(id) ? parseInt(id.slice(1, 9), 36) : 0, age = Date.now() - at; return age > -864e5 && age < 3 * 864e5; };
export async function sweep(keep) { const d = await db(); if (!d) return; const st = d.transaction('files', 'readwrite').objectStore('files'); for (const k of await wrap(st.getAllKeys())) if (!keep.has(k) && !fresh(k)) st.delete(k); }
export const fileIds = (doc) => doc.nodes.flatMap((n) => n.blocks.filter((b) => b.type === 'file').map((b) => b.file));

export async function toBase64(blob) { const a = new Uint8Array(await blob.arrayBuffer()), out = []; for (let i = 0; i < a.length; i += 24573) out.push(btoa(String.fromCharCode(...a.subarray(i, i + 24573)))); return out.join(''); }
// 받은 파일 안의 첨부를 푼다. 종류는 파일이 주장하는 것이 아니라 이름의 확장자로 정한다.
export function fromBase64(raw, docs) {
  const out = new Map();
  for (const d of [docs].flat()) { let total = 0; for (const n of d.nodes) for (const b of n.blocks) { // 한도는 고칠 때와 같이 흐름마다 센다. 파일 전체는 여는 쪽에서 60MB 로 막는다
    if (b.type !== 'file' || out.has(b.file) || !raw || !Object.hasOwn(raw, b.file) || typeof raw[b.file] !== 'string' || raw[b.file].length > MAX.file * 1.4) continue;
    try { const t = atob(raw[b.file]), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); total += a.length; if (total > MAX.files) continue; b.size = a.length; out.set(b.file, new Blob([a], { type: mimeOf(b.name) })); } catch { /* 깨진 첨부는 뺀다 */ }
  } }
  return out;
}
