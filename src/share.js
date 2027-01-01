// 파일로 내보내고 읽어 들이기
import { normalize, normalizeRun, flowsOf, isId, MAX } from './model.js';
import { fromBase64, fileIds, getFile, toBase64 } from './files.js';
import { t } from './i18n.js';

// <script type="application/json"> 안에 넣어도 태그가 닫히지 않게 < 를 바꿔 적는다
export const safeJson = (v) => JSON.stringify(v).replace(/[<>&\u2028\u2029]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const escText = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const some = (o) => o && Object.keys(o).length > 0;

// 이 흐름에서 갈 수 있는 하위 흐름을 모두 모은다. get(id) 는 문서나 null 을 준다.
export async function gatherSubs(doc, get) {
  const out = new Map(), queue = [...flowsOf(doc)]; while (queue.length && out.size < MAX.subs) { const id = queue.shift(); if (id === doc.id || out.has(id)) continue; const d = await get(id); if (d) { out.set(id, d); queue.push(...flowsOf(d)); } } return out;
}
// 진행 기록은 run 을 넘겼을 때만 들어간다. more: { subs: Map, changes }
export function toPlain(doc, run = null, files = null, { subs = null, changes = null } = {}) {
  const out = normalize(doc), kids = new Map([...(subs || [])].map(([id, d]) => [id, normalize(d)]));
  if (run) { const { id, edited, ...r } = normalizeRun(run, out, kids); out.run = r; }
  if (some(files)) out.files = files;
  if (kids.size) {
    out.subs=Object.fromEntries(kids);
    if(!out.structure&&[...kids.values()].some(d=>d.structure)){out.v=4;out.structure={edition:'legacy',items:[],wires:[],scenes:[]};}
  }
  if (changes?.list.length) out.changes = changes; // 0.2.0 은 모르는 칸을 버리므로 v 를 올리지 않아도 된다
  return out;
}
export async function packFiles(docs) { const out = {}; for (const id of new Set([docs].flat().flatMap(fileIds))) { const b = await getFile(id); if (b) out[id] = await toBase64(b); } return out; }
export function toHtml(template, fontCss, doc, run = null, files = null, more = {}) {
  const data = toPlain(doc, run, files, more);
  // 한 번에 바꿔야 제목에 __DATA__ 같은 글자가 있어도 엉뚱한 곳에 들어가지 않는다
  const parts = { __TITLE__: escText(more.title || data.title), '/*__FONTS__*/': fontCss, __DATA__: safeJson(data) };
  return template.replace(/__TITLE__|\/\*__FONTS__\*\/|__DATA__/g, (k) => parts[k]);
}
const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').slice(0, max) : '');
export function readChanges(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.list)) return null; const day = (v) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : '');
  const list = raw.list.slice(0, 500).filter((c) => c && typeof c === 'object' && ['new', 'gone', 'changed'].includes(c.kind)).map((c) => ({ kind: c.kind, doc: isId(c.doc) ? c.doc : '', node: isId(c.node) ? c.node : '', title: text(c.title, 80), what: text(c.what, 200) }));
  return list.length ? { from: day(raw.from), list } : null;
}
// 받은 것을 푼다. 하위 흐름도 하나하나 normalize 를 거친다.
export function unpack(data) {
  const doc = normalize(data), subs = new Map(); if (data.subs && typeof data.subs === 'object') for (const id of Object.keys(data.subs).slice(0, MAX.subs)) { if (!isId(id) || id === doc.id) continue; try { const d = normalize(data.subs[id]); d.id = id; subs.set(id, d); } catch(e) { if(data.v===4)throw e; /* 읽지 못하는 하위 흐름은 뺀다 */ } }
  return { doc, subs, run: data.run && typeof data.run === 'object' ? normalizeRun(data.run, doc, subs) : null, files: fromBase64(data.files, [doc, ...subs.values()]), changes: readChanges(data.changes) };
}
export function readJson(source, name = '') {
  let raw = source;
  if (/^\s*</.test(source)) {
    // 우리가 만든 파일에는 이 표시가 하나뿐이다. 태그 전체를 정규식으로 찾으면 태그만 가득한 글에서 몹시 느려진다
    let at = -1; for (let i = source.indexOf('id="flow-data"'), n = 0; i >= 0 && n < 100; i = source.indexOf('id="flow-data"', i + 1), n++) { const open = source.lastIndexOf('<', i); if (i - open < 300 && /^<script\s[^>]*$/i.test(source.slice(open, i))) { at = i; break; } }
    const from = at < 0 ? -1 : source.indexOf('>', at) + 1, to = at < 0 ? -1 : source.indexOf('</script>', from);
    if (at < 0 || !from || to < 0) throw new Error(t('bad.page')); raw = source.slice(from, to);
  }
  try { return JSON.parse(raw); } catch { throw new Error(t('bad.broken', { n: name || t('bad.this') })); }
}
export const readFile = (source, name = '') => unpack(readJson(source, name));
export const fileName = (title, ext) => (title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 60) || t('file.noname')) + ext;

export async function saveFile(name, data, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  if (self.hnSaveFile && typeof data === 'string') { const r = await self.hnSaveFile(name, data); return r !== ''; } // Windows 프로그램
  if (self.claude?.use) { // 웹 미리 보기: 정해진 확장자만 저장할 수 있다
    const d = await self.claude.use('downloads'); if (!d) throw Object.assign(new Error('preview'), { code: 'preview' });
    await d.save({ filename: name.replace(/\.(hnflow|hnrun|hnback)$/, '.$1.json'), data: blob }); return true;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000); return true;
}
export const saveError = (e) => t(e?.code === 'declined' ? 'save.declined' : e?.code === 'preview' ? 'save.preview' : e?.code === 'rejected_extension' ? 'save.ext' : 'save.fail');
