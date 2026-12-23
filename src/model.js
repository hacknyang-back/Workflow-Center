// 흐름 문서의 모양과 규칙. 화면을 모르는 순수 함수만 둔다.
import { ICONS } from './icons.js';

export const FORMAT = 'hacknyang-flow';
export const MAX = { nodes: 200, edges: 400, areas: 30, blocks: 20, tasks: 40, options: 6, runs: 200, file: 10 << 20, files: 20 << 20 };
const LEN = { title: 80, summary: 600, folder: 24, name: 60, sub: 40, note: 400, label: 30, text: 6000, page: 60000, task: 200, who: 30, url: 2000, q: 300, opt: 160, why: 600, file: 120 };
export const KINDS = { step: '단계', branch: '갈림길', start: '시작', end: '끝', note: '메모' };
export const COLORS = { teal: ['청록', '#0b7f72'], blue: ['파랑', '#2b62c4'], violet: ['보라', '#7449bd'], orange: ['주황', '#c25a0c'], red: ['빨강', '#c3323f'], gray: ['회색', '#5a6a65'] };
export const BLOCKS = { text: '지시사항', tasks: '할 일', link: '링크·유튜브', page: '문서', file: '파일', quiz: '확인 문제' };
export const GRID = 20;

let seq = 0;
export const uid = (p = 'x') => p + Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 6);

// 제어 문자와 글 방향을 뒤집는 문자는 남이 만든 파일로 화면을 속일 수 있어 뺀다.
const BAD = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
const str = (v, max, multi = false) => {
  if (typeof v !== 'string') return '';
  let s = v.replace(/\r\n?/g, '\n').replace(BAD, '');
  if (!multi) s = s.replace(/\s*\n\s*/g, ' ');
  return s.slice(0, max);
};
const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const int = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-20000, Math.min(20000, Math.round(v))) : d);
const own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const ID = /^[a-z0-9_-]{1,40}$/i;

// http 와 https 주소만 받는다. javascript:, file:, 아이디가 들어간 주소는 버린다.
export function webUrl(v) {
  if (typeof v !== 'string' || v.length > LEN.url) return '';
  let t = v.trim(); if (!t) return '';
  if (/^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(t)) t = 'https://' + t; // 앞을 빼고 적은 주소
  try { const u = new URL(t); return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname && !u.username && !u.password ? u.href : ''; } catch { return ''; }
}
export const isVideo = (url) => { try { return /^(?:(?:www|m)\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com|vimeo\.com)$/.test(new URL(url).hostname); } catch { return false; } };

// 붙일 수 있는 파일. 여는 순간 실행되는 종류(html, svg, exe, 스크립트, 매크로 문서)는 받지 않는다.
export const FILE_TYPES = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', mp4: 'video/mp4', webm: 'video/webm', txt: 'text/plain', md: 'text/plain', csv: 'text/csv', log: 'text/plain', docx: 'application/octet-stream', xlsx: 'application/octet-stream', pptx: 'application/octet-stream', hwp: 'application/octet-stream', hwpx: 'application/octet-stream', zip: 'application/zip' };
export const extOf = (name) => (/\.([a-z0-9]{1,5})$/i.exec(name) || ['', ''])[1].toLowerCase();
export const mimeOf = (name) => (own(FILE_TYPES, extOf(name)) ? FILE_TYPES[extOf(name)] : '');

function block(raw, idOf) {
  const b = obj(raw), type = own(BLOCKS, b.type) ? b.type : null;
  if (type === 'text') return { id: idOf(b.id, 'b'), type, text: str(b.text, LEN.text, true) };
  if (type === 'page') return { id: idOf(b.id, 'b'), type, title: str(b.title, LEN.title), text: str(b.text, LEN.page, true) };
  if (type === 'link') return { id: idOf(b.id, 'b'), type, title: str(b.title, LEN.title), url: webUrl(b.url) };
  if (type === 'tasks') return { id: idOf(b.id, 'b'), type, tasks: arr(b.tasks, MAX.tasks).map(obj).map((t) => ({ id: idOf(t.id, 't'), text: str(t.text, LEN.task), who: str(t.who, LEN.who), due: int(t.due, -365, 365, null) })) };
  if (type === 'file') { const name = str(b.name, LEN.file).replace(/[\\/:*?"<>|]/g, ' ').trim(); return mimeOf(name) && typeof b.file === 'string' && ID.test(b.file) ? { id: idOf(b.id, 'b'), type, name, size: int(b.size, 0, MAX.file, 0), file: b.file } : null; }
  if (type === 'quiz') { const options = arr(b.options, MAX.options).map((o) => str(o, LEN.opt)); return options.length < 2 ? null : { id: idOf(b.id, 'b'), type, q: str(b.q, LEN.q), options, answer: int(b.answer, 0, options.length - 1, 0), why: str(b.why, LEN.why, true) }; }
  return null;
}

// 바깥에서 온 값은 모두 여기를 거친다. 아는 칸만 새 객체로 옮겨 담고 나머지는 버린다.
export function normalize(raw) {
  const r = obj(raw);
  if (r.format !== FORMAT) throw new Error('업무 흐름 파일이 아닙니다.');
  if (r.v !== 2) throw new Error(Number.isInteger(r.v) && r.v > 2 ? '더 새로운 버전에서 만든 파일입니다. 프로그램을 새 버전으로 바꾼 뒤 열어 주세요.' : '첫 시험판에서 만든 파일이라 열 수 없습니다.');
  const used = new Set();
  const idOf = (v, p) => { let id = typeof v === 'string' && ID.test(v) && !own(Object.prototype, v) && v !== '__proto__' ? v : uid(p); if (used.has(id)) id = uid(p); used.add(id); return id; };
  const doc = { format: FORMAT, v: 2, id: idOf(r.id, 'd'), title: str(r.title, LEN.title).trim() || '이름 없는 흐름', summary: str(r.summary, LEN.summary, true), folder: str(r.folder, LEN.folder).trim(), edited: typeof r.edited === 'string' && !Number.isNaN(Date.parse(r.edited)) ? new Date(r.edited).toISOString() : '', nodes: [], edges: [], areas: [] };
  arr(r.nodes, MAX.nodes).map(obj).forEach((n, i) => {
    const kind = own(KINDS, n.kind) ? n.kind : 'step';
    doc.nodes.push({ id: idOf(n.id, 'n'), kind, title: str(n.title, kind === 'note' ? LEN.note : LEN.name, kind === 'note'), sub: kind === 'step' ? str(n.sub, LEN.sub) : '', icon: own(ICONS, n.icon) ? n.icon : 'doc', color: own(COLORS, n.color) ? n.color : 'teal', x: num(n.x, 160 + (i % 5) * 320), y: num(n.y, 100 + Math.floor(i / 5) * 160), blocks: kind === 'note' ? [] : arr(n.blocks, MAX.blocks).map((b) => block(b, idOf)).filter(Boolean) });
  });
  const kindOf = new Map(doc.nodes.map((n) => [n.id, n.kind])), pair = new Set();
  for (const e of arr(r.edges, MAX.edges).map(obj)) {
    if (!kindOf.has(e.from) || !kindOf.has(e.to) || e.from === e.to || kindOf.get(e.from) === 'note' || kindOf.get(e.to) === 'note' || pair.has(e.from + '>' + e.to)) continue;
    pair.add(e.from + '>' + e.to); doc.edges.push({ id: idOf(e.id, 'e'), from: e.from, to: e.to, label: str(e.label, LEN.label) });
  }
  for (const a of arr(r.areas, MAX.areas).map(obj)) doc.areas.push({ id: idOf(a.id, 'a'), title: str(a.title, LEN.name), color: own(COLORS, a.color) ? a.color : 'gray', x: num(a.x, 0), y: num(a.y, 0), w: Math.max(120, num(a.w, 400)), h: Math.max(80, num(a.h, 240)) });
  return doc;
}

export const blankDoc = (title = '새 흐름') => ({ format: FORMAT, v: 2, id: uid('d'), title, summary: '', folder: '', edited: new Date().toISOString(), nodes: [], edges: [], areas: [] });
export const blankNode = (kind = 'step', x = 0, y = 0, title = '') => ({ id: uid('n'), kind, title: title || (kind === 'start' ? '시작' : kind === 'end' ? '끝' : ''), sub: '', icon: 'doc', color: kind === 'branch' ? 'orange' : 'teal', x, y, blocks: [] });
export const blankBlock = (type) => ({ id: uid('b'), type, ...{ text: { text: '' }, tasks: { tasks: [{ id: uid('t'), text: '', who: '', due: null }] }, link: { title: '', url: '' }, page: { title: '', text: '' }, quiz: { q: '', options: ['', ''], answer: 0, why: '' } }[type] });
export function link(doc, from, to, label = '') {
  const a = doc.nodes.find((n) => n.id === from), b = doc.nodes.find((n) => n.id === to);
  if (!a || !b || a === b || a.kind === 'note' || b.kind === 'note' || doc.edges.length >= MAX.edges || doc.edges.some((e) => e.from === from && e.to === to)) return null;
  if (!label && a.kind === 'branch') { const has = new Set(outs(doc, from).map((e) => e.label)); label = ['예', '아니요'].find((x) => !has.has(x)) || ''; }
  const e = { id: uid('e'), from, to, label }; doc.edges.push(e); return e;
}
export function removeNodes(doc, ids) { const s = new Set(ids); doc.nodes = doc.nodes.filter((n) => !s.has(n.id)); doc.edges = doc.edges.filter((e) => !s.has(e.from) && !s.has(e.to)); }
// 골라 둔 칸들을 새 id 로 베낀다. 칸 사이의 선도 함께 간다.
export function cloneNodes(nodes, edges, dx, dy) {
  const map = new Map(), copy = (n) => { const c = structuredClone(n); c.id = uid('n'); map.set(n.id, c.id); c.x += dx; c.y += dy; for (const b of c.blocks) { b.id = uid('b'); (b.tasks || []).forEach((t) => { t.id = uid('t'); }); } return c; };
  const out = nodes.map(copy); return { nodes: out, edges: edges.filter((e) => map.has(e.from) && map.has(e.to)).map((e) => ({ ...e, id: uid('e'), from: map.get(e.from), to: map.get(e.to) })) };
}

// ── 흐름 ──
export const outs = (doc, id) => doc.edges.filter((e) => e.from === id);
export const ins = (doc, id) => doc.edges.filter((e) => e.to === id);
export const tasksOf = (n) => n.blocks.flatMap((b) => (b.type === 'tasks' ? b.tasks : []));
export function firstNode(doc) {
  const real = doc.nodes.filter((n) => n.kind !== 'note'), near = (l) => [...l].sort((a, b) => a.x + a.y * 2 - b.x - b.y * 2)[0];
  return near(real.filter((n) => n.kind === 'start')) || near(real.filter((n) => !ins(doc, n.id).length && outs(doc, n.id).length)) || near(real.filter((n) => !ins(doc, n.id).length)) || real[0] || null;
}
// 고른 갈래만 따라갔을 때 만나는 칸들. 아직 고르지 않은 갈림길은 모든 갈래를 넣는다.
// 차례는 읽는 순서: 갈래는 적힌 순서대로, 곧 끝나거나 되돌아가는 짧은 곁길은 먼저, 다시 만나는 곳은 갈래를 다 적은 뒤에.
export function activeNodes(doc, picks = {}) {
  const by = new Map(doc.nodes.map((n) => [n.id, n])), seen = new Set(), up = new Set(), all = [];
  const nexts = (n) => { let es = outs(doc, n.id); if (n.kind === 'branch' && es.some((e) => e.id === picks[n.id])) es = es.filter((e) => e.id === picks[n.id]); return es.map((e) => by.get(e.to)); };
  const small = (n) => { const got = new Set([n]), st = [n]; while (st.length) for (const t of nexts(st.pop())) if (!up.has(t.id) && !got.has(t)) { got.add(t); st.push(t); if (got.size > 2) return false; } return true; };
  const dfs = (n, out) => { seen.add(n.id); up.add(n.id); let ch = nexts(n); if (ch.length > 1) { const s = ch.filter(small); if (s.length < ch.length) ch = [...s, ...ch.filter((c) => !s.includes(c))]; } for (const c of ch.reverse()) if (!seen.has(c.id)) dfs(c, out); up.delete(n.id); out.unshift(n); };
  const visit = (n) => { if (!n || seen.has(n.id)) return; const out = []; dfs(n, out); all.push(...out); };
  visit(firstNode(doc)); for (const n of doc.nodes) if (n.kind !== 'note' && !ins(doc, n.id).length) visit(n);
  return all;
}
export function review(doc) {
  const out = [], real = doc.nodes.filter((n) => n.kind !== 'note'), nm = (n) => `"${n.title || '제목 없음'}"`;
  if (!real.length) return [{ msg: '아직 칸이 없습니다. 왼쪽에서 단계를 눌러 놓아 주세요.' }];
  const reach = new Set(activeNodes(doc).map((n) => n.id)), first = firstNode(doc);
  for (const n of real) {
    const o = outs(doc, n.id);
    if (!n.title.trim()) out.push({ node: n.id, msg: '제목이 없는 칸이 있습니다.' });
    if (real.length > 1 && !o.length && !ins(doc, n.id).length) out.push({ node: n.id, msg: `${nm(n)}: 이어진 선이 없습니다.` }); else if (!reach.has(n.id)) out.push({ node: n.id, msg: `${nm(n)}: 처음에서 갈 수 있는 길이 없습니다.` }); else if (n.kind === 'start' && n !== first) out.push({ node: n.id, msg: '시작이 두 곳 이상입니다.' });
    if (n.kind === 'branch' && o.length < 2) out.push({ node: n.id, msg: `${nm(n)}: 갈래가 두 개 이상이어야 합니다.` });
    if (n.kind === 'branch' && o.length > 1 && o.some((e) => !e.label.trim())) out.push({ node: n.id, msg: `${nm(n)}: 이름 없는 갈래가 있습니다.` });
    for (const b of n.blocks) { if (b.type === 'link' && !b.url) out.push({ node: n.id, msg: `${nm(n)}: 링크에 주소가 없습니다.` }); if (b.type === 'quiz' && (!b.q || b.options.some((x) => !x))) out.push({ node: n.id, msg: `${nm(n)}: 확인 문제에 빈칸이 있습니다.` }); }
  }
  return out;
}

// ── 진행 기록 ──
export const blankRun = (name = '') => ({ id: uid('r'), name, start: '', done: {}, seen: {}, picks: {}, answers: {} });
export function normalizeRun(raw, doc) {
  const r = obj(raw), run = blankRun(str(r.name, 40));
  if (typeof r.id === 'string' && ID.test(r.id)) run.id = r.id;
  if (typeof r.start === 'string' && parseDay(r.start)) run.start = r.start;
  const time = (v) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null), done = obj(r.done), seen = obj(r.seen), picks = obj(r.picks), answers = obj(r.answers);
  for (const n of doc.nodes) {
    if (own(seen, n.id) && time(seen[n.id])) run.seen[n.id] = time(seen[n.id]);
    if (own(picks, n.id) && outs(doc, n.id).some((e) => e.id === picks[n.id])) run.picks[n.id] = picks[n.id];
    for (const t of tasksOf(n)) if (own(done, t.id) && time(done[t.id])) run.done[t.id] = time(done[t.id]);
    for (const b of n.blocks) if (b.type === 'quiz' && own(answers, b.id) && Number.isInteger(answers[b.id]) && b.options[answers[b.id]] !== undefined) run.answers[b.id] = answers[b.id];
  }
  return run;
}
export function progress(doc, run, today = dayKey(new Date())) {
  const list = activeNodes(doc, run.picks).flatMap(tasksOf), done = list.filter((t) => run.done[t.id]).length;
  const late = list.filter((t) => { const d = dueDate(run.start, t.due); return d && !run.done[t.id] && dayKey(d) < today; }).length;
  return { total: list.length, done, late, pct: list.length ? Math.round((done / list.length) * 100) : 0 };
}

// ── 날짜 ──
export function parseDay(s) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m) return null; const d = new Date(+m[1], +m[2] - 1, +m[3]); return d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? d : null; }
export const dueLabel = (n) => (n == null ? '' : n === 0 ? 'D-day' : n < 0 ? 'D' + n : 'D+' + n);
export function parseDue(s) { const t = String(s || '').trim().replace(/\s/g, ''); if (/^d-?day$/i.test(t) || /^d[+-]?0$/i.test(t)) return 0; const m = /^d([+-]\d{1,3})$/i.exec(t), n = m ? parseInt(m[1], 10) : null; return n != null && Math.abs(n) <= 365 ? n : null; }
export function dueDate(start, n) { const d = parseDay(start); if (!d || n == null) return null; d.setDate(d.getDate() + n); return d; }
const two = (n) => String(n).padStart(2, '0');
export const dayKey = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const shortDay = (d) => `${d.getMonth() + 1}월 ${d.getDate()}일(${'일월화수목금토'[d.getDay()]})`;
