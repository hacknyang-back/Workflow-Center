// 파일로 내보내고 읽어 들이기
import { normalize, normalizeRun } from './model.js';
import { fromBase64, fileIds, getFile, toBase64 } from './files.js';

// <script type="application/json"> 안에 넣어도 태그가 닫히지 않게 < 를 바꿔 적는다
export const safeJson = (v) => JSON.stringify(v).replace(/[<>&\u2028\u2029]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const escText = (t) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// 진행 기록은 run 을 넘겼을 때만 들어간다
export function toPlain(doc, run = null, files = null) {
  const out = normalize(structuredClone(doc));
  if (run) { const { id, ...r } = normalizeRun(run, out); out.run = r; }
  if (files && Object.keys(files).length) out.files = files;
  return out;
}
export async function packFiles(doc) { const out = {}; for (const id of new Set(fileIds(doc))) { const b = await getFile(id); if (b) out[id] = await toBase64(b); } return out; }
export function toHtml(template, fontCss, doc, run = null, files = null) {
  const data = toPlain(doc, run, files);
  // 한 번에 바꿔야 제목에 __DATA__ 같은 글자가 있어도 엉뚱한 곳에 들어가지 않는다
  const parts = { __TITLE__: escText(data.title), '/*__FONTS__*/': fontCss, __DATA__: safeJson(data) };
  return template.replace(/__TITLE__|\/\*__FONTS__\*\/|__DATA__/g, (k) => parts[k]);
}
export function readFile(text, name = '') {
  let raw;
  if (/^\s*</.test(text)) {
    const at = text.search(/<script\b[^>]*\bid="flow-data"/i), from = at < 0 ? -1 : text.indexOf('>', at) + 1, to = text.indexOf('</script>', from);
    if (at < 0 || to < 0) throw new Error('이 웹페이지에는 업무 흐름이 들어 있지 않습니다.');
    raw = text.slice(from, to);
  } else raw = text;
  let data; try { data = JSON.parse(raw); } catch { throw new Error(`${name || '이 파일'}의 내용을 읽을 수 없습니다. 파일이 깨졌거나 업무 흐름 파일이 아닙니다.`); }
  const doc = normalize(data);
  return { doc, run: data.run && typeof data.run === 'object' ? normalizeRun(data.run, doc) : null, files: fromBase64(data.files, doc) };
}
export const fileName = (title, ext) => (title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 60) || '업무 흐름') + ext;

export async function saveFile(name, data, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  if (self.hnSaveFile && typeof data === 'string') { const r = await self.hnSaveFile(name, data); return r !== ''; } // Windows 프로그램
  if (self.claude?.use) { // 웹 미리 보기: 정해진 확장자만 저장할 수 있다
    const d = await self.claude.use('downloads'); if (!d) throw Object.assign(new Error('저장할 수 없는 미리 보기'), { code: 'preview' });
    await d.save({ filename: name.replace(/\.hnflow$/, '.hnflow.json'), data: blob }); return true;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000); return true;
}
export const saveError = (e) => (e && e.code === 'declined' ? '저장하지 않았습니다.' : e && e.code === 'preview' ? '이 미리 보기에서는 파일로 저장할 수 없습니다.' : e && e.code === 'rejected_extension' ? '이 미리 보기에서는 이 종류의 파일을 저장할 수 없습니다.' : '파일을 저장하지 못했습니다. 다시 눌러 주세요.');
