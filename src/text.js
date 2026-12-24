// 글로 적은 목록을 흐름으로 바꾼다.
//   제목: 서버 신청
//   신청서 쓰기 (신청자)
//   - 용도 적기 @신청자 D-day
//   > 어디에 쓸 서버인지 한 줄로 적습니다.
//   https://example.com/form
//   ? 승인됐나요
//   예 = 서버 만들기
//   아니요 = 신청서 쓰기
import { blankDoc, blankNode, link, normalize, parseDue, uid, webUrl, MAX } from './model.js';
import { layout } from './layout.js';

export function textToDoc(text, fallbackTitle = undefined) {
  const doc = blankDoc(fallbackTitle), jumps = []; let node = null, prev = null, skipped = 0;
  const key = (s) => s.slice(0, 400).replace(/\s{20,}/g, ' ').replace(/\s*[(（][^()（）]*[)）]\s*$/, '').replace(/\s+/g, '').replace(/[?？]$/, '').toLowerCase();
  const add = (kind, title) => {
    if (doc.nodes.length >= MAX.nodes - 2) { skipped++; return null; }
    const n = blankNode(kind, 0, 0, title); doc.nodes.push(n); if (prev && prev.kind !== 'branch') link(doc, prev.id, n.id); else if (prev && jumps[jumps.length - 1]?.from !== prev) link(doc, prev.id, n.id);
    prev = node = n; return n;
  };
  const block = (type) => { let b = node.blocks[node.blocks.length - 1]; if (!b || b.type !== type) { b = type === 'tasks' ? { id: uid('b'), type, tasks: [] } : { id: uid('b'), type, text: '' }; node.blocks.push(b); } return b; };
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim().replace(/\s{20,}/g, ' '); if (!line) continue; let m; // 빈칸만 긴 줄에서 느려지지 않게 한다
    if ((m = /^(?:제목|title)\s*[:：]\s*(.+)$/i.exec(line))) { doc.title = m[1]; continue; }
    if ((m = /^(?:설명|description)\s*[:：]\s*(.+)$/i.exec(line))) { doc.summary = m[1]; continue; }
    if ((m = /^[-*•]\s*(?:\[[ xX]?\]\s*)?(.+)$/.exec(line))) { if (node) block('tasks').tasks.push(parseTask(m[1])); else skipped++; continue; }
    if ((m = /^>\s*(.+)$/.exec(line))) { if (node) { const b = block('text'); b.text += (b.text ? '\n' : '') + m[1]; } else skipped++; continue; }
    if (/^https?:\/\/\S+$/.test(line)) { if (node && webUrl(line)) node.blocks.push({ id: uid('b'), type: 'link', title: '', url: webUrl(line) }); else skipped++; continue; }
    if ((m = /^[?？]\s*(.+)$/.exec(line))) { add('branch', /[?？]$/.test(m[1]) ? m[1] : m[1] + '?'); continue; }
    if (prev && prev.kind === 'branch' && (m = /^(.{1,30}?)\s*=\s*(.+)$/.exec(line))) { jumps.push({ from: prev, label: m[1].trim(), to: m[2].trim() }); continue; }
    const s = line.replace(/^\d+[.)]\s*/, ''), who = /^(.+?)\s*[(（]([^()（）]{1,40})[)）]$/.exec(s), n = add(/^(시작|start)$/i.test(s) ? 'start' : /^(끝|end)$/i.test(s) ? 'end' : 'step', who ? who[1] : s); if (n && who) n.sub = who[2];
  }
  if (jumps.length > MAX.edges) skipped += jumps.splice(MAX.edges).length; const named = new Map(), name = (n) => { const k = key(n.title); if (named.has(k)) named.get(k).push(n); else named.set(k, [n]); }; doc.nodes.forEach(name);
  for (const j of jumps) {
    let to = named.get(key(j.to))?.find((n) => n !== j.from);
    if (!to && doc.nodes.length < MAX.nodes) { to = blankNode(/^(끝|end)$/i.test(j.to) ? 'end' : 'step', 0, 0, j.to); doc.nodes.push(to); name(to); }
    if (to) { const old = doc.edges.find((e) => e.from === j.from.id && e.to === to.id); if (old) old.label = j.label; else link(doc, j.from.id, to.id, j.label); }
  }
  return { doc: layout(normalize(doc)), skipped };
}
export function parseTask(s) {
  let due = null, who = '';
  s = s.replace(/(?:^|\s)(D-?day|D[+-]\d{1,3})\s*$/i, (_, d) => { due = parseDue(d); return ''; });
  s = s.replace(/\s@([^@]{1,30})$/, (_, w) => { who = w.trim(); return ''; });
  return { id: uid('t'), text: s.trim(), who, due };
}
