// 흐름 문서의 모양과 규칙. 화면을 모르는 순수 함수만 둔다.
import { readStructure } from './structure.js';
import { ICONS } from './icons.js';
import { t } from './i18n.js';
import { usedVars, emptyVars } from './vars.js';

export const FORMAT = 'hacknyang-flow';
export const PROGRESS = 'hacknyang-progress';
export const MAX = { nodes: 1000, edges: 2000, areas: 60, blocks: 20, tasks: 40, options: 6, runs: 500, vars: 30, subs: 60, file: 10 << 20, files: 20 << 20 };
// 0.2.0 이 다룰 수 있는 크기. 이 안이고 새 기능을 쓰지 않으면 0.2.0 에서도 열리는 형식(v2)으로 적는다.
const OLD = { nodes: 200, edges: 400, areas: 30 };
const LEN = { title: 80, summary: 600, folder: 24, name: 60, sub: 40, note: 400, label: 30, text: 6000, page: 60000, task: 200, who: 30, url: 2000, q: 300, opt: 160, why: 600, file: 120, varName: 30, varValue: 200, stuck: 300 };
export const KINDS = { step: 1, branch: 1, start: 1, end: 1, note: 1 };
export const kindName = (k) => t('kind.' + k);
export const COLORS = { teal: '#0b7f72', blue: '#2b62c4', violet: '#7449bd', orange: '#b85509', red: '#c3323f', gray: '#5a6a65' };
export const colorName = (k) => t('color.' + k);
export const BLOCKS = { text: 1, tasks: 1, link: 1, page: 1, file: 1, quiz: 1, flow: 1 };
export const blockName = (k) => t('block.' + k);
export const GRID = 20;

let seq = 0;
export const uid = (p = 'x') => p + Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 6);

// 제어 문자와 글 방향을 뒤집는 문자는 남이 만든 파일로 화면을 속일 수 있어 뺀다.
const BAD = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
const str = (v, max, multi = false) => {
  if (typeof v !== 'string') return '';
  let s = v.slice(0, max * 4 + 100).replace(/\r\n?/g, '\n').replace(BAD, ''); // 먼저 자른다. 끝없이 긴 글로 화면을 멈추게 할 수 없다
  if (!multi) s = s.replace(/\s*\n\s*/g, ' ');
  return s.slice(0, max);
};
const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const int = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-20000, Math.min(20000, Math.round(v))) : d);
const own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const ID = /^[a-z0-9_-]{1,40}$/i;
export const isId = (v) => typeof v === 'string' && ID.test(v) && v !== '__proto__' && !own(Object.prototype, v);
const isoTime = (v) => (typeof v === 'string' && v.length < 40 && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : '');

// http 와 https 주소만 받는다. javascript:, file:, 아이디가 들어간 주소는 버린다.
export function webUrl(v) {
  if (typeof v !== 'string' || v.length > LEN.url) return '';
  let s = v.trim(); if (!s) return '';
  if (/^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(s)) s = 'https://' + s; // 앞을 빼고 적은 주소
  try { const u = new URL(s); return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname && !u.username && !u.password && u.href.length <= LEN.url ? u.href : ''; } catch { return ''; }
}
export const isVideo = (url) => { try { return /^(?:(?:www|m)\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com|vimeo\.com)$/.test(new URL(url).hostname); } catch { return false; } };

// 붙일 수 있는 파일. 여는 순간 실행되는 종류(html, svg, exe, 스크립트, 매크로 문서)는 받지 않는다.
export const FILE_TYPES = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', mp4: 'video/mp4', webm: 'video/webm', txt: 'text/plain', md: 'text/plain', csv: 'text/csv', log: 'text/plain', docx: 'application/octet-stream', xlsx: 'application/octet-stream', pptx: 'application/octet-stream', hwp: 'application/octet-stream', hwpx: 'application/octet-stream', zip: 'application/zip' };
export const extOf = (name) => (/\.([a-z0-9]{1,6})$/i.exec(name) || ['', ''])[1].toLowerCase();
export const mimeOf = (name) => (own(FILE_TYPES, extOf(name)) ? FILE_TYPES[extOf(name)] : '');

function block(raw, idOf) {
  const b = obj(raw), type = own(BLOCKS, b.type) ? b.type : null, id = () => idOf(b.id, 'b');
  switch (type) {
    case 'text': return { id: id(), type, ...(['command','description'].includes(b.literal)?{literal:b.literal}:{}), text: str(b.text, LEN.text, true) };
    case 'page': return { id: id(), type, title: str(b.title, LEN.title), text: str(b.text, LEN.page, true) };
    case 'link': return { id: id(), type, title: str(b.title, LEN.title), url: webUrl(b.url) };
    case 'flow': return isId(b.flow) ? { id: id(), type, title: str(b.title, LEN.title), flow: b.flow } : null;
    case 'tasks': return { id: id(), type, tasks: arr(b.tasks, MAX.tasks).map(obj).map((x) => ({ id: idOf(x.id, 't'), text: str(x.text, LEN.task), who: str(x.who, LEN.who), due: int(x.due, -365, 365, null) })) };
    case 'file': { const name = str(b.name, LEN.file).replace(/[\\/:*?"<>|]/g, ' ').trim(); return mimeOf(name) && typeof b.file === 'string' && ID.test(b.file) ? { id: id(), type, name, size: int(b.size, 0, MAX.file, 0), file: b.file } : null; }
    case 'quiz': { const options = arr(b.options, MAX.options).map((o) => str(o, LEN.opt)); const keys=arr(b.keys,MAX.options);
      if (b.keys && (keys.length!==options.length || !keys.every(isId) || new Set(keys).size!==keys.length))throw Error(t('bad.format'));
      return options.length < 2 ? null : { id: id(), type, ...(keys.length?{keys}:{}), q: str(b.q, LEN.q), options, ...(b.deferred === true ? { deferred: true } : { answer: int(b.answer, 0, options.length - 1, 0), why: str(b.why, LEN.why, true) }) }; }
    default: return null;
  }
}

// 바깥에서 온 값은 모두 여기를 거친다. 아는 칸만 새 객체로 옮겨 담고 나머지는 버린다.
export function normalize(raw) {
  const r = obj(raw);
  if (r.format !== FORMAT) throw new Error(t('bad.format'));
  if (r.v !== 2 && r.v !== 3 && !(r.v === 4 && r.structure)) throw new Error(t(Number.isInteger(r.v) && r.v > 3 ? 'bad.newer' : 'bad.older'));
  const used = new Set();
  const idOf = (v, p) => { if (r.v === 4 && (!isId(v) || used.has(v))) throw Error(t('bad.format')); let id = isId(v) ? v : uid(p); if (used.has(id)) id = uid(p); used.add(id); return id; };
  const doc = { format: FORMAT, v: 2, id: idOf(r.id, 'd'), title: str(r.title, LEN.title).trim() || t('doc.untitled'), summary: str(r.summary, LEN.summary, true), folder: str(r.folder, LEN.folder).trim(), edited: isoTime(r.edited), nodes: [], edges: [], areas: [] };
  const list = arr(r.nodes, MAX.nodes).map(obj), wide = list.length > OLD.nodes ? 25 : 5;
  list.forEach((n, i) => {
    const kind = own(KINDS, n.kind) ? n.kind : 'step';
    doc.nodes.push({ ...(n.private === true ? {private:true} : {}), ...(n.handoff && typeof n.handoff==='object' ? {handoff:Object.fromEntries(['owner','before','expected','rollback','nextCheck'].map(k=>[k,str(n.handoff[k],400,true)]))} : {}), id: idOf(n.id, 'n'), kind, title: str(n.title, kind === 'note' ? LEN.note : LEN.name, kind === 'note'), sub: kind === 'step' ? str(n.sub, LEN.sub) : '', icon: own(ICONS, n.icon) ? n.icon : 'doc', color: own(COLORS, n.color) ? n.color : 'teal', x: num(n.x, 160 + (i % wide) * 320), y: num(n.y, 100 + Math.floor(i / wide) * 160), blocks: kind === 'note' ? [] : arr(n.blocks, MAX.blocks).map((b) => block(b, idOf)).filter(Boolean) });
  });
  const kindOf = new Map(doc.nodes.map((n) => [n.id, n.kind])), pair = new Set();
  for (const e of arr(r.edges, MAX.edges).map(obj)) {
    if (!kindOf.has(e.from) || !kindOf.has(e.to) || e.from === e.to || kindOf.get(e.from) === 'note' || kindOf.get(e.to) === 'note' || pair.has(e.from + '>' + e.to)) continue;
    pair.add(e.from + '>' + e.to); doc.edges.push({ id: idOf(e.id, 'e'), from: e.from, to: e.to, label: str(e.label, LEN.label) });
  }
  for (const a of arr(r.areas, MAX.areas).map(obj)) doc.areas.push({ id: idOf(a.id, 'a'), title: str(a.title, LEN.name), color: own(COLORS, a.color) ? a.color : 'gray', x: num(a.x, 0), y: num(a.y, 0), w: Math.max(120, num(a.w, 400)), h: Math.max(80, num(a.h, 240)), ...(a.folded === true ? { folded: true } : {}) });
  const names = new Set(), vars = arr(r.vars, MAX.vars).map(obj).map((v) => ({ name: str(v.name, LEN.varName).replace(/[{}]/g, '').replace(/\s+/g, ' ').trim(), value: str(v.value, LEN.varValue) })).filter((v) => v.name && !names.has(v.name) && names.add(v.name));
  if (vars.length) doc.vars = vars;
  if (r.structure) doc.structure = readStructure(r.structure,doc,{str,num});
  if (!doc.structure && doc.nodes.some(n=>n.handoff||n.private||n.blocks.some(b=>b.deferred||b.literal))) throw Error(t('bad.format'));
  return stamp(doc);
}
export const usesNew = (doc) => !!doc.vars?.length || doc.nodes.length > OLD.nodes || doc.edges.length > OLD.edges || doc.areas.length > OLD.areas || doc.areas.some((a) => a.folded) || doc.nodes.some((n) => n.blocks.some((b) => b.type === 'flow'));
export function identifyChoices(b) { b.keys ||= b.options.map((_,i)=>'c'+i); return b.keys; }
export function moveChoice(b,i,j) {
  if(!b.options[i]||j<0||j>=b.options.length)return;
  const keys=identifyChoices(b),answer=keys[b.answer];
  keys.splice(j,0,keys.splice(i,1)[0]);b.options.splice(j,0,b.options.splice(i,1)[0]);
  if(!b.deferred)b.answer=keys.indexOf(answer);
}
export function stamp(doc) {
  if(doc.structure)for(const n of doc.nodes)for(const b of n.blocks)if(b.type==='quiz')identifyChoices(b);
  doc.v = doc.structure ? 4 : usesNew(doc) ? 3 : 2; return doc; }

export const blankDoc = (title = t('doc.new')) => ({ format: FORMAT, v: 2, id: uid('d'), title, summary: '', folder: '', edited: new Date().toISOString(), nodes: [], edges: [], areas: [] });
export const blankNode = (kind = 'step', x = 0, y = 0, title = '') => ({ id: uid('n'), kind, title: title || (kind === 'start' || kind === 'end' ? kindName(kind) : ''), sub: '', icon: 'doc', color: kind === 'branch' ? 'orange' : 'teal', x, y, blocks: [] });
export const blankBlock = (type) => ({ id: uid('b'), type, ...{ text: { text: '' }, tasks: { tasks: [{ id: uid('t'), text: '', who: '', due: null }] }, link: { title: '', url: '' }, page: { title: '', text: '' }, quiz: { q: '', options: ['', ''], answer: 0, why: '' } }[type] });
export function link(doc, from, to, label = '') {
  const a = doc.nodes.find((n) => n.id === from), b = doc.nodes.find((n) => n.id === to);
  if (!a || !b || a === b || a.kind === 'note' || b.kind === 'note' || doc.edges.length >= MAX.edges || doc.edges.some((e) => e.from === from && e.to === to)) return null;
  if (!label && a.kind === 'branch') { const has = new Set(outs(doc, from).map((e) => e.label)); label = [t('way.yes'), t('way.no')].find((x) => !has.has(x)) || ''; }
  const e = { id: uid('e'), from, to, label }; doc.edges.push(e); return e;
}
export function removeNodes(doc, ids) { const s = new Set(ids); doc.nodes = doc.nodes.filter((n) => !s.has(n.id)); doc.edges = doc.edges.filter((e) => !s.has(e.from) && !s.has(e.to)); }
// 골라 둔 칸들을 새 id 로 베낀다. 칸 사이의 선도 함께 간다.
export function cloneNodes(nodes, edges, dx, dy) {
  const map = new Map(), copy = (n) => { const c = structuredClone(n); c.id = uid('n'); map.set(n.id, c.id); c.x += dx; c.y += dy; for (const b of c.blocks) { b.id = uid('b'); (b.tasks || []).forEach((x) => { x.id = uid('t'); }); } return c; };
  const out = nodes.map(copy); return { nodes: out, edges: edges.filter((e) => map.has(e.from) && map.has(e.to)).map((e) => ({ ...e, id: uid('e'), from: map.get(e.from), to: map.get(e.to) })) };
}

// ── 흐름 ──
export const outs = (doc, id) => doc.edges.filter((e) => e.from === id);
export const ins = (doc, id) => doc.edges.filter((e) => e.to === id);
export const tasksOf = (n) => n.blocks.flatMap((b) => (b.type === 'tasks' ? b.tasks : []));
export const flowsOf = (doc) => [...new Set(doc.nodes.flatMap((n) => n.blocks.filter((b) => b.type === 'flow').map((b) => b.flow)))];
// 칸이 많아도 빠르게 앞뒤를 찾도록 미리 모아 둔다
function links(doc) {
  const out = new Map(doc.nodes.map((n) => [n.id, []])), into = new Map(doc.nodes.map((n) => [n.id, 0]));
  for (const e of doc.edges) { out.get(e.from)?.push(e); into.set(e.to, (into.get(e.to) || 0) + 1); }
  return { out, into };
}
export function firstNode(doc, { out, into } = links(doc)) {
  const real = doc.nodes.filter((n) => n.kind !== 'note'), near = (l) => l.reduce((a, b) => (!a || b.x + b.y * 2 < a.x + a.y * 2 ? b : a), null);
  return near(real.filter((n) => n.kind === 'start')) || near(real.filter((n) => !into.get(n.id) && out.get(n.id).length)) || near(real.filter((n) => !into.get(n.id))) || real[0] || null;
}
// 고른 갈래만 따라갔을 때 만나는 칸들. 아직 고르지 않은 갈림길은 모든 갈래를 넣는다.
// 차례는 읽는 순서: 갈래는 적힌 순서대로, 곧 끝나거나 되돌아가는 짧은 곁길은 먼저, 다시 만나는 곳은 갈래를 다 적은 뒤에.
export function activeNodes(doc, picks = {}) {
  const net = links(doc), by = new Map(doc.nodes.map((n) => [n.id, n])), seen = new Set(), up = new Set(), all = [];
  const nexts = (n) => { let es = net.out.get(n.id); if (n.kind === 'branch' && es.some((e) => e.id === picks[n.id])) es = es.filter((e) => e.id === picks[n.id]); return es.map((e) => by.get(e.to)); };
  const small = (n) => { const got = new Set([n]), st = [n]; while (st.length) for (const x of nexts(st.pop())) if (!up.has(x.id) && !got.has(x)) { got.add(x); st.push(x); if (got.size > 2) return false; } return true; };
  const kids = (n) => { let ch = nexts(n); if (ch.length > 1) { const s = ch.filter(small); if (s.length < ch.length) ch = [...s, ...ch.filter((c) => !s.includes(c))]; } return ch.reverse(); };
  // 칸이 1,000개 이어져도 넘치지 않게 되부름 대신 쌓아 두고 돈다
  const visit = (top) => {
    if (!top || seen.has(top.id)) return; const out = [], stack = [];
    const enter = (n) => { seen.add(n.id); up.add(n.id); stack.push({ n, ch: kids(n), i: 0 }); };
    enter(top); while (stack.length) { const f = stack[stack.length - 1], c = f.ch[f.i++]; if (c) { if (!seen.has(c.id)) enter(c); } else { stack.pop(); up.delete(f.n.id); out.push(f.n); } }
    all.push(...out.reverse());
  };
  visit(firstNode(doc, net)); for (const n of doc.nodes) if (n.kind !== 'note' && !net.into.get(n.id)) visit(n);
  return all;
}
// 빠진 곳 찾기. has(id) 를 주면 이어 둔 하위 흐름이 아직 있는지도 본다.
export function review(doc, { has = null } = {}) {
  const out = [], real = doc.nodes.filter((n) => n.kind !== 'note'), nm = (n) => `"${n.title || t('node.untitled')}"`, add = (n, key, vals) => out.push({ node: n.id, msg: t(key, { n: nm(n), ...vals }) });
  if (!real.length) return [{ msg: t('rev.empty') }];
  const net = links(doc), reach = new Set(activeNodes(doc).map((n) => n.id)), first = firstNode(doc, net);
  for (const n of real) {
    const o = net.out.get(n.id);
    if (!n.title.trim()) add(n, 'rev.notitle');
    if (real.length > 1 && !o.length && !net.into.get(n.id)) add(n, 'rev.alone'); else if (!reach.has(n.id)) add(n, 'rev.unreached'); else if (n.kind === 'start' && n !== first) add(n, 'rev.starts'); else if (n !== first && !net.into.get(n.id)) add(n, 'rev.noway');
    if ([n.title, n.sub, ...n.blocks.flatMap((b) => [b.type === 'text' && b.text, b.title, ...(b.tasks || []).map((x) => x.text)])].some((s) => s && /[○◯]{2,}|○월/.test(s)) || n.blocks.some((b) => /본보기입니다/.test(b.text || ''))) add(n, 'rev.blank');
    if (n.kind === 'branch' && o.length < 2) add(n, 'rev.ways');
    if (n.kind === 'branch' && o.length > 1 && o.some((e) => !e.label.trim())) add(n, 'rev.wayname');
    for (const b of n.blocks) {
      if (b.type === 'link' && !b.url) add(n, 'rev.link');
      if (b.type === 'quiz' && (!b.q || b.options.some((x) => !x))) add(n, 'rev.quiz');
      if (b.type === 'flow' && has && !has(b.flow)) add(n, 'rev.flow');
    }
  }
  for (const v of emptyVars(doc)) out.push({ msg: t('rev.var', { v }), var: v });
  return out;
}
export { usedVars };

// ── 진행 기록 ──
// 하위 흐름의 기록은 subs 에 흐름 id 별로 따로 둔다.
const blankPart = () => ({ done: {}, seen: {}, picks: {}, answers: {} });
export const blankRun = (name = '') => ({ id: uid('r'), name, start: '', ...blankPart() });
const worked = (p) => ['done', 'answers', 'stuck', 'observations', 'picks'].some((k) => p[k] && Object.keys(p[k]).length > 0);
// 적힌 것이 있는 기록인가. 하위 흐름에서만 한 일도 친다
export const isUsed = (r) => !!(r.name || r.start || r.sent) || worked(r) || Object.values(r.subs || {}).some(worked);
export const partOf = (run, id, rootId) => (id === rootId ? run : ((run.subs ||= {})[id] ||= blankPart()));
function normalizePart(raw, doc, run) {
  const r = obj(raw), done = obj(r.done), seen = obj(r.seen), picks = obj(r.picks), answers = obj(r.answers), stuck = obj(r.stuck), net = links(doc); let lost = 0;
  const known = new Set();
  if (doc.structure) run.edition = isId(r.edition) ? r.edition : doc.structure.edition;
  let budget=1000;
  for (const n of doc.nodes) {
    if (own(seen, n.id) && isoTime(seen[n.id])) run.seen[n.id] = isoTime(seen[n.id]);
    if (own(picks, n.id) && net.out.get(n.id).some((e) => e.id === picks[n.id])) run.picks[n.id] = picks[n.id];
    if (own(stuck, n.id) && n.kind !== 'note') { const s = obj(stuck[n.id]), why = str(s.why, LEN.stuck, true).trim(); if (why) (run.stuck ||= {})[n.id] = { why, at: isoTime(s.at) || new Date(0).toISOString() }; }
    if (budget && own(obj(r.observations),n.id)) {
      const o=obj(r.observations[n.id]);
      (run.observations ||= {})[n.id]={prediction:str(o.prediction,300,true),reason:str(o.reason,400,true),stop:str(o.stop,300,true),next:str(o.next,300,true),status:['unknown','help','observed'].includes(o.status)?o.status:''};
      budget--;
    }
    if (budget && n.kind==='branch' && Array.isArray(r.routes?.[n.id])) {
      const ids=new Set(net.out.get(n.id).map(e=>e.id));
      (run.routes ||= {})[n.id]=r.routes[n.id].slice(-20).filter(k=>ids.has(k)); budget--;
    }
    for (const x of tasksOf(n)) { known.add(x.id); if (own(done, x.id) && isoTime(done[x.id])) run.done[x.id] = isoTime(done[x.id]); }
    for (const b of n.blocks) if (b.type === 'quiz' && own(answers, b.id) && Number.isInteger(answers[b.id]) && b.options[answers[b.id]] !== undefined) {
      const savedKey=obj(r.choices)[b.id];
      const choice=b.keys&&savedKey!==undefined?b.keys.indexOf(savedKey):answers[b.id];
      if(choice<0){lost++;continue;}
      run.answers[b.id] = choice;
      if(b.keys)(run.choices ||= {})[b.id]=b.keys[choice];
      if (budget && Array.isArray(r.attempts?.[b.id])) {
        const order=r.attemptKeys?.[b.id];
        const indexes=b.keys&&Array.isArray(order)?order.slice(-20).map(id=>b.keys.indexOf(id)):r.attempts[b.id].slice(-20);
        const valid=indexes.filter(k=>Number.isInteger(k)&&k>=0&&k<b.options.length);
        (run.attempts ||= {})[b.id]=valid;
        if(b.keys)(run.attemptKeys ||= {})[b.id]=valid.map(i=>b.keys[i]);
        budget--;
      }
    }
  }
  for (const k of Object.keys(done).slice(0, 5000)) if (!known.has(k)) lost++;
  return lost;
}
// subs: 이 흐름에서 갈 수 있는 하위 흐름들(id 에서 문서로)
// No edition on a pre-classroom record means it belongs to the original procedure.
export function sameEdition(r,doc,subs=null){
  if(r.edition!==doc.structure?.edition)return false;
  for(const [id,d] of subs||[])if(r.subs?.[id]&&r.subs[id].edition!==d.structure?.edition)return false;
  return true;
}
export function normalizeRun(raw, doc, subs = null) {
  const r = obj(raw), run = blankRun(str(r.name, 40)); let lost;
  if (isId(r.id)) run.id = r.id;
  if (typeof r.start === 'string' && parseDay(r.start)) run.start = r.start;
  if (isoTime(r.edited)) run.edited = isoTime(r.edited);
  if (isoTime(r.sent)) run.sent = isoTime(r.sent); // 진행 파일로 받은 기록이면 보낸 때
  const sourceSent = isoTime(r.sourceSent);
  if (run.sent && sourceSent > run.sent) run.sourceSent = sourceSent;
  lost = normalizePart(r, doc, run);
  for (const [id, d] of subs || []) if (own(obj(r.subs), id)) { const p = blankPart(); lost += normalizePart(r.subs[id], d, p); (run.subs ||= {})[id] = p; }
  if (lost) Object.defineProperty(run, 'lost', { value: lost, enumerable: false, configurable: true });
  return run;
}
// 지금 고른 길에서 만나는 칸을 하위 흐름까지 차례로 모은다
export function walk(doc, run, subs = null) {
  const out = [], seen = new Set([doc.id]);
  const go = (d, part, path) => { for (const n of activeNodes(d, part.picks)) { out.push({ doc: d, node: n, part, path }); for (const b of n.blocks) { const s = b.type === 'flow' && subs?.get(b.flow); if (s && !seen.has(s.id)) { seen.add(s.id); go(s, run.subs?.[s.id] || blankPart(), [...path, n]); } } } };
  go(doc, run, []); return out;
}
// 고르지 않은 갈림길 가운데 한쪽 길에만 있는 칸들. 그 길로 갈지 아직 모르므로 늦었다고 하지 않는다.
const unsureOf = new WeakMap();
export function unsure(doc, picks = {}) {
  const key = JSON.stringify(picks); let m = unsureOf.get(doc); if (!m) unsureOf.set(doc, (m = new Map())); if (m.has(key)) return m.get(key); if (m.size > 200) m.clear();
  // 갈래마다 닿는 칸만 번호로 센다. 차례까지 만들면 갈림길이 많은 파일에서 화면이 몇 분씩 멈춘다
  const act = activeNodes(doc, picks), out = new Set(), net = links(doc), no = new Map(doc.nodes.map((n, i) => [n.id, i])), into = (l) => l.map((e) => no.get(e.to));
  const next = doc.nodes.map((n) => { const es = net.out.get(n.id), one = n.kind === 'branch' && es.find((e) => e.id === picks[n.id]); return into(one ? [one] : es); });
  const tops = [...new Set([firstNode(doc, net), ...doc.nodes.filter((n) => n.kind !== 'note' && !net.into.get(n.id))])].filter(Boolean).map((n) => no.get(n.id)), mark = new Uint32Array(doc.nodes.length); let turn = 0;
  for (const b of act) {
    const ways = b.kind === 'branch' ? net.out.get(b.id) : []; if (ways.length < 2 || ways.some((e) => e.id === picks[b.id])) continue; const at = no.get(b.id), all = next[at];
    for (const w of into(ways.slice(0, 12))) { next[at] = [w]; turn++; const st = tops.filter((i) => mark[i] !== turn && (mark[i] = turn)); while (st.length) for (const j of next[st.pop()]) if (mark[j] !== turn) { mark[j] = turn; st.push(j); } for (const n of act) if (mark[no.get(n.id)] !== turn) out.add(n.id); } next[at] = all;
  }
  m.set(key, out); return out;
}
// 답을 보내지 않은 기록은 오답으로 세지 않는다.
export const needsRetry = (node, part) => node.blocks.some((b) =>
  b.type === 'quiz' && !b.deferred && Number.isInteger(part.answers?.[b.id]) && part.answers[b.id] !== b.answer);

export function progress(doc, run, today = dayKey(new Date()), subs = null) {
  const steps = walk(doc, run, subs), list = [], stuck = [];
  for (const s of steps) { for (const x of tasksOf(s.node)) if (x.text.trim()) { const d = dueDate(run.start, x.due); list.push({ ...s, task: x, done: s.part.done[x.id] || '', day: d ? dayKey(d) : '' }); } if (s.part.stuck?.[s.node.id]) stuck.push({ ...s, ...s.part.stuck[s.node.id] });
    else {
      const o=s.part.observations?.[s.node.id];
      if(['help','unknown'].includes(o?.status))stuck.push({...s,why:t('lab.' + o.status)+(o.reason?' · '+o.reason:''),at:s.part.seen[s.node.id]||''});
    } }
  const done = list.filter((x) => x.done), open = list.filter((x) => !x.done), due = open.filter((x) => x.day && x.day <= today), sure = due.filter((x) => !unsure(x.doc, x.part.picks).has(x.node.id)), late = sure.filter((x) => x.day < today), now = sure.filter((x) => x.day === today);
  // 체크 수와 별도로, 도움이 필요한 칸을 먼저 연다. 갈래를 바꾸면 이전 경로는 제외된다.
  const retry = steps.filter(({ node, part }) => needsRetry(node, part));
  const help = stuck[0] || retry[0];
  const current = help || open[0] || (!list.length && steps.find(({ node, part }) => node.kind === 'step' && !part.seen[node.id]));
  const at = current?.node || null;
  return { retry, current: current || null, total: list.length, done: done.length, late: late.length, today: now.length, pct: list.length ? Math.round((done.length / list.length) * 100) : 0, lateList: late, todayList: now, unsure: due.length - sure.length, dated: open.some((x) => x.task.due != null), list, stuck, at };
}

// ── 날짜 ──
export function parseDay(s) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m) return null; const d = new Date(+m[1], +m[2] - 1, +m[3]); return d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? d : null; }
export const dueLabel = (n) => (n == null ? '' : n === 0 ? 'D-day' : n < 0 ? 'D' + n : 'D+' + n);
export function parseDue(s) { const x = String(s || '').trim().replace(/\s/g, ''); if (/^d-?day$/i.test(x) || /^d[+-]?0$/i.test(x)) return 0; if (/^(당일|시작일|첫날)$/.test(x)) return 0; const m = /^(?:d)?([+-]\d{1,3})$/i.exec(x), w = /^(\d{1,3})일?(뒤|후|이내|전)$/.exec(x), n = m ? parseInt(m[1], 10) : w ? (w[2] === '전' ? -w[1] : +w[1]) : null; return n != null && Math.abs(n) <= 365 ? n : null; }
export function dueDate(start, n) { const d = parseDay(start); if (!d || n == null) return null; d.setDate(d.getDate() + n); return d; }
const two = (n) => String(n).padStart(2, '0');
export const dayKey = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const shortDay = (d) => t('date.short', { m: d.getMonth() + 1, d: d.getDate(), w: t('date.week').split(' ')[d.getDay()], mon: t('date.mon').split(' ')[d.getMonth()] });
