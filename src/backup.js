// 백업: 흐름과 진행 기록을 통째로 묶고 푼다. 하루에 하나씩 저절로 만들고 이레 치를 남긴다.
// Windows 프로그램에서는 브라우저 저장소 밖의 폴더에도 하나 더 둔다. 저장소가 통째로 망가져도 되살릴 수 있다.
import { normalize, stamp } from './model.js';
import { fileIds, getFile, toBase64, fromBase64 } from './files.js';
import * as store from './store.js';
import { BRAND } from './brand.js';
import { t } from './i18n.js';

export const BACKUP = 'hacknyang-backup', KEEP = 7;
const MOST = 5000, ROOM = 20 << 20, SOON = 30 * 6e4;
// files: 붙은 파일도 담는다. 모두 합쳐 20MB 를 넘으면 넘는 것은 빼고 몇 개인지 적는다.
export async function makeBackup({ files = false } = {}) {
  const docs = [], used = new Set(); let bad = 0; for (const r of await store.rawDocs()) { const d = store.tryDoc(r); if (d) { docs.push(r.json); for (const id of fileIds(d)) used.add(id); } else bad++; }
  const runs = (await store.rawRuns()).filter((r) => r.runs?.length), box = {}; let sum = 0, left = 0;
  if (files) for (const id of used) { const b = await getFile(id); if (!b) continue; if (sum + b.size > ROOM) { left++; continue; } sum += b.size; box[id] = await toBase64(b); }
  const body = `"docs":[${docs.join(',')}],"runs":${JSON.stringify(runs)}`, made = new Date().toISOString();
  return { text: `{"format":"${BACKUP}","v":1,"app":${JSON.stringify(BRAND.version)},"made":"${made}",${body},"files":${JSON.stringify(box)},"left":${left}}`, sum: store.sumOf(body), made, docs: docs.length, runs: runs.reduce((n, r) => n + r.runs.length, 0), files: [...used], left, bad };
}
// 받은 백업도 남이 만든 파일로 여긴다. 흐름은 하나하나 normalize 를 거치고, 진행 기록은 넣을 때 흐름에 맞춰 다시 거른다.
export function readBackup(raw) {
  if (!raw || typeof raw !== 'object' || raw.format !== BACKUP || !Array.isArray(raw.docs)) throw new Error(t('bak.not')); if (!(raw.v <= 1)) throw new Error(t('bad.newer'));
  const docs = new Map(), runs = new Map(), now = new Date().toISOString(), made = typeof raw.made === 'string' && !Number.isNaN(Date.parse(raw.made)) ? raw.made : '', soon = made && new Date(made).toISOString() < now ? new Date(made).toISOString() : now; let bad = 0; for (const x of raw.docs.slice(0, MOST)) try { const d = stamp(normalize(x)); docs.set(d.id, d); } catch { bad++; }
  if (Array.isArray(raw.runs)) for (const r of raw.runs.slice(0, MOST)) if (r && typeof r.id === 'string' && Array.isArray(r.runs)) runs.set(r.id, r.runs.filter((x) => x && typeof x === 'object').slice(0, 500).map((x) => (typeof x.edited === 'string' && x.edited > soon ? { ...x, edited: soon } : x))); // 백업을 만든 때보다 뒤의 시각이 적혀 있으면 지금 기록보다 늘 새것이 된다
  return { made, docs, runs, bad, files: fromBase64(raw.files, [...docs.values()]), left: Number.isInteger(raw.left) && raw.left > 0 ? raw.left : 0 };
}
const squeeze = async (text) => (self.CompressionStream ? new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()) : text);
const loosen = async (v) => (typeof v === 'string' ? v : new Response(new Blob([v]).stream().pipeThrough(new DecompressionStream('gzip'))).text());

// 저절로 만드는 백업. 달라진 것이 없거나, 비어 있거나, 깨진 흐름이 있으면 만들지 않는다.
// 깨졌거나 비어 있을 때 만들면 멀쩡한 백업이 하루에 하나씩 밀려난다.
let doing = null, last = 0;
export const autoBackup = (force = false) => (doing ||= run(force).finally(() => { doing = null; }));
// 되살리기 바로 앞의 모습을 남긴다. 그날의 백업을 밀어내지 않는다
export const keepNow = () => (doing || Promise.resolve()).catch(() => {}).then(() => run(true, true));
async function run(force, both = false) {
  if (!store.lasting() || (!force && Date.now() - last < SOON)) return 'soon'; last = Date.now();
  const b = await makeBackup(); if (b.bad) return 'bad'; const now = (await store.listSafes()).sort((x, y) => x.at.localeCompare(y.at)).pop(), same = now?.sum === b.sum;
  if (!b.docs && (!b.runs || now?.docs)) return 'empty'; // 흐름이 모두 사라졌다. 저장소가 잘못된 것일 수 있어 지난 백업을 그대로 둔다
  if (!same) await store.addSafe({ at: b.made, docs: b.docs, runs: b.runs, sum: b.sum, files: b.files, gz: await squeeze(b.text), size: b.text.length }, KEEP, both || (now && b.docs < now.docs)); // 흐름이 줄었으면 지운 것이 든 오늘 백업을 밀어내지 않는다
  // 바깥 백업이 안쪽 것보다 옛것이면 지난번에 실패한 것이다. 달라진 것이 없어도 다시 한다
  if (self.hnBackup && (!same || force || (await outside()).every((o) => o.at < now.at))) { const why = await self.hnBackup((await makeBackup({ files: true })).text); if (why) throw Object.assign(new Error(why), { inner: same ? 'same' : 'made' }); } // inner: 프로그램 안에는 백업이 있다
  return same ? 'same' : 'made';
}
const outside = async () => { try { return (await self.hnBackups?.()) || []; } catch { return []; } };
// 고를 수 있는 백업 목록: 새것부터
export async function listBackups() {
  const inn = (await store.listSafes().catch(() => [])).map((s) => ({ at: s.at, docs: s.docs, runs: s.runs, size: s.size, read: async () => readBackup(JSON.parse(await loosen(s.gz))) }));
  const out = (await outside()).map((o) => ({ at: o.at, size: o.size, out: true, read: async () => { const l = []; for (let i = 0; ; i++) { const p = await self.hnBackupPart(o.name, i); if (!p) break; l.push(p); } return readBackup(JSON.parse(l.join(''))); } }));
  return [...inn, ...out].sort((a, b) => b.at.localeCompare(a.at));
}
