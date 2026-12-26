// 마크다운 문서를 흐름의 초안으로 바꾼다. 제목이 칸이 되고, 물음표로 끝나는 제목은 갈림길이 된다.
// 옮기지 못한 것(그림, 표의 모양, HTML)은 세어서 알려 준다. 조용히 버리지 않는다.
import { blankDoc, blankNode, link, normalize, uid, webUrl, MAX } from './model.js';
import { layout } from './layout.js';
import { parseTask } from './text.js';

// 정규식마다 여는 글자를 다시 품지 않거나 길이에 끝이 있다. 그래야 같은 글자만 가득한 문서에서도 멈추지 않는다.
const HEAD = /^(#{1,6})\s+(\S.*)$/, FENCE = /^\s*(```+|~~~+)/;
export const looksMd = (s) => /^#{1,6}[ \t]+\S/m.test(s);
// 제목 끝에 붙인 # 을 뗀다. 'C#' 처럼 붙어 있는 것은 제목의 일부다
const headText = (s) => { let e = s.trimEnd().length, k = e; while (k && s[k - 1] === '#') k--; return k < e && (!k || /\s/.test(s[k - 1])) ? s.slice(0, k).trimEnd() : s.slice(0, e); };
// [글](주소) 와 ![글](주소) 를 찾아 바꾼다. 닫는 괄호의 자리를 기억해 두고 쓴다. 정규식은 여는 괄호마다 다시 찾아서, [a]( 만 가득한 문서에서 몇십 초가 걸렸다
function swap(s, fn, max = 2000) {
  let out = '', at = 0, open = -1, end = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '[') { open = i; continue; } if (s[i] !== ']') continue; const from = open; open = -1; if (from < 0 || s[i + 1] !== '(') continue;
    if (end >= 0 && end < i + 2) end = s.indexOf(')', i + 2); if (end < 0) break; if (end - i - 2 > max) continue;
    const img = s[from - 1] === '!' && from > at, r = fn(s.slice(from + 1, i), s.slice(i + 2, end), img); if (r == null) continue; out += s.slice(at, img && fn.img ? from - 1 : from) + r; at = i = end + 1; i--;
  } return at ? out + s.slice(at) : s;
}
const images = (s, fn) => swap(s, Object.assign((a, _, img) => (img ? fn(a) : null), { img: true })), links = (s, fn) => swap(s, (a, u) => (a ? fn(a, u) : null), 2501);
const plain = (s) => links(images(s, (a) => a), (a, u) => (u.length > 2000 ? null : a)).replace(/(\*\*|__|`)/g, '').replace(/<[^<>]+>/g, '').replace(/\\([\\`*_{}[\]()#+\-.!])/g, '$1').replace(/\s+/g, ' ').trim();
const key = (s) => plain(s).replace(/^\d+(\.\d+)*[.)]?\s*/, '').replace(/[\s?？.!:]/g, '').toLowerCase();

export function mdToDoc(source, fallback = undefined) {
  const lost = { image: 0, html: 0, table: 0, cut: 0, extra: 0 }, lines = String(source).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').split('\n'); if (lines[0]?.trim() === '---') { const e = lines.findIndex((l, i) => i > 0 && /^(---|\.\.\.)\s*$/.test(l)); if (e > 0) lines.splice(0, e + 1); }
  // 1) 제목으로 나눈다. 코드 속의 # 은 제목이 아니다
  const parts = [{ level: 0, title: '', body: [] }]; let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], f = FENCE.exec(l); if (f) { if (!fence) fence = f[1]; else if (f[1][0] === fence[0] && f[1].length >= fence.length && !l.trim().slice(f[1].length).trim()) fence = null; parts[parts.length - 1].body.push(l); continue; }
    const m = !fence && HEAD.exec(l); if (m) { parts.push({ level: m[1].length, title: plain(headText(m[2])), body: [] }); continue; }
    if (!fence && /^(=+|-+)\s*$/.test(l) && l.trim().length > 2 && lines[i - 1]?.trim() && !/^[\s>*|#-]/.test(lines[i - 1])) { const b = parts[parts.length - 1].body; b.pop(); parts.push({ level: l[0] === '=' ? 1 : 2, title: plain(lines[i - 1]), body: [] }); continue; } // 밑줄로 적은 제목
    parts[parts.length - 1].body.push(l);
  }
  // 2) 맨 앞에 하나뿐인 가장 큰 제목은 문서 이름이다. 그다음으로 큰 제목이 칸이 된다
  const doc = blankDoc(fallback), heads = parts.slice(1), least = (l) => l.reduce((a, p) => Math.min(a, p.level), Infinity), min = least(heads), tops = heads.filter((p) => p.level === min); let intro = parts[0].body, rest = heads;
  if (tops.length === 1 && heads[0] === tops[0] && heads.length > 1) { doc.title = tops[0].title || doc.title; intro = [...intro, ...tops[0].body]; rest = heads.slice(1); }
  const level = least(rest), steps = []; for (const p of rest) { if (p.level === level) steps.push({ title: p.title, body: [...p.body] }); else { const b = steps[steps.length - 1].body; b.push('', '#'.repeat(Math.min(3, p.level - level + 1)) + ' ' + p.title); for (const l of p.body) b.push(l); } }
  const lead = intro.join('\n').trim(), first = plain(lead.split(/\n\s*\n/)[0] || ''); if (first && !/^([-*|>]|```)/.test(lead)) doc.summary = first.slice(0, 600);
  if (lead && plain(lead) !== doc.summary) steps.unshift({ title: '', intro: true, body: intro });
  // 3) 칸마다 내용을 나눠 담는다
  const jumps = []; let prev = null;
  for (const st of steps) {
    if (doc.nodes.length >= MAX.nodes) { lost.extra++; continue; } const ask = /[?？]$/.test(st.title), full = st.title.replace(/^\d+(\.\d+)*[.)]\s+/, ''), n = blankNode(/^(시작|start)$/i.test(full) ? 'start' : /^(끝|end)$/i.test(full) ? 'end' : ask ? 'branch' : 'step', 0, 0, (st.intro ? doc.title : full).slice(0, 60));
    n.key = key(full); doc.nodes.push(n); let body = st.body; if (ask) { const kept = []; for (const l of body) { const m = /^[-*+] \*{0,3}(.{1,30}?)\*{0,3} ?(?:=|:|：|→|->|=>) ?(.+)$/.exec(l.replace(/\s+/g, ' ').trim()); if (m) jumps.push({ from: n, label: plain(m[1]), to: plain(m[2]) }); else kept.push(l); } body = kept; }
    n.blocks = blocksOf(body, lost); if (full.length > 60) { const b = n.blocks[0]?.type === 'text' ? n.blocks[0] : (n.blocks.unshift({ id: uid('b'), type: 'text', text: '' }), n.blocks[0]); b.text = `**${full}**\n\n${b.text}`.slice(0, 6000); }
    if (prev && !(prev.kind === 'branch' && jumps.some((j) => j.from === prev)) && prev.kind !== 'end') link(doc, prev.id, n.id); prev = n;
  }
  if (jumps.length > MAX.edges) lost.extra += jumps.splice(MAX.edges).length; const named = new Map(); for (const n of doc.nodes) if (named.has(n.key)) named.get(n.key).push(n); else named.set(n.key, [n]);
  for (const j of jumps) { const k = key(j.to); let to = named.get(k)?.find((n) => n !== j.from); if (!to && doc.nodes.length < MAX.nodes) { to = blankNode(/^(끝|end)$/i.test(j.to) ? 'end' : 'step', 0, 0, j.to.slice(0, 60)); doc.nodes.push(to); if (named.has(k)) named.get(k).push(to); else named.set(k, [to]); } if (to && !link(doc, j.from.id, to.id, j.label)) lost.extra++; }
  for (const n of doc.nodes) delete n.key; if (!doc.nodes.length && lead) doc.nodes.push({ ...blankNode('step', 0, 0, doc.title.slice(0, 60)), blocks: blocksOf(intro, lost) });
  return { doc: layout(normalize(doc)), lost, count: Object.values(lost).reduce((a, b) => a + b, 0) };
}
// <!-- 메모 --> 를 뺀다
function dropNotes(s) { let out = '', at = 0; for (;;) { const a = s.indexOf('<!--', at), b = a < 0 ? -1 : s.indexOf('-->', a + 4); if (b < 0) return out + s.slice(at); out += s.slice(at, a); at = b + 3; } }
function blocksOf(lines, lost) {
  const out = []; let text = [], tasks = [], fence = null;
  const flushText = () => { const s = text.join('\n').replace(/\n{3,}/g, '\n\n').trim(); text = []; if (!s) return; if (s.length <= 6000) out.push({ id: uid('b'), type: 'text', text: s }); else { if (s.length > 60000) lost.cut++; out.push({ id: uid('b'), type: 'page', title: '', text: s.slice(0, 60000) }); } };
  const flushTasks = () => { while (tasks.length) out.push({ id: uid('b'), type: 'tasks', tasks: tasks.splice(0, MAX.tasks) }); };
  for (const raw of lines) {
    const f = FENCE.exec(raw); if (f) { flushTasks(); if (!fence) { fence = f[1]; text.push('```'); } else if (f[1][0] === fence[0]) { fence = null; text.push('```'); } else text.push(raw); continue; } if (fence) { text.push(raw); continue; }
    let l = dropNotes(raw), m;
    if ((m = /^\s*[-*+]\s+\[[ xX]\]\s+(.+)$/.exec(l))) { flushText(); tasks.push(parseTask(plain(m[1]).slice(0, 240))); continue; } if (l.trim()) flushTasks();
    l = images(l, (a) => { lost.image++; return a ? `(${a})` : ''; });
    if ((m = /^\s*(?:[-*+]\s+)?\[([^[\]]+)\]\((https?:[^)\s]+)(?:\s[^)]*)?\)\s*$/.exec(l)) || (m = /^\s*<?()(https?:\/\/[^\s>]+)>?\s*$/.exec(l))) { const url = webUrl(m[2]); if (url) { flushText(); out.push({ id: uid('b'), type: 'link', title: plain(m[1]).slice(0, 80), url }); continue; } }
    l = links(l, (a, all) => { const u = /^\S{1,2000}/.exec(all)?.[0]; return !u || (all.length > u.length && (!/\s/.test(all[u.length]) || all.length - u.length > 501)) ? null : /^https?:/.test(u) && u !== a ? `${a} ( ${u} )` : a; });
    if (/^[\s:|-]+$/.test(l) && l.includes('|') && l.includes('-')) { lost.table++; continue; } if (/^\s*\|.*\|\s*$/.test(l)) l = '- ' + l.trim().slice(1, -1).split('|').map((x) => x.trim()).filter(Boolean).join(' / ');
    if (/<\/?[a-z][^<>]*>/i.test(l.replace(/`[^`]*`/g, ''))) { lost.html++; l = l.split(/(`[^`]*`)/).map((x, i) => (i % 2 ? x : x.replace(/<\/?[a-z][^<>]*>/gi, ''))).join(''); }
    text.push(l.replace(/^(\s*)\+\s/, '$1- ').replace(/^\s*>\s?/, '').replace(/__([^_\n]+)__/g, '**$1**').replace(/^\s*(?:[-*_]\s*){3,}$/, ''));
  }
  flushText(); flushTasks(); while (out.length > MAX.blocks) { out.pop(); lost.cut++; } return out;
}
