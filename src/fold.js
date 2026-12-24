// 구역을 접어 칸 하나로 보여 준다. 문서는 그대로 두고 보여 줄 모양만 새로 만든다.
import { sizeOf } from './size.js';
export const FOLD = 'fold-';
export const inside = (a, n) => n.x > a.x && n.x < a.x + a.w && n.y > a.y && n.y < a.y + a.h;
export const membersOf = (doc, a) => doc.nodes.filter((n) => inside(a, n));

// 접힌 구역마다 안의 칸을 { 칸 id: 구역 id } 로. 접힌 구역이 겹치면 더 큰 쪽에 넣는다.
export function foldMap(doc, folded) {
  const home = new Map();
  for (const a of doc.areas.filter((x) => folded.has(x.id)).sort((p, q) => q.w * q.h - p.w * p.h)) for (const n of membersOf(doc, a)) if (!home.has(n.id)) home.set(n.id, a.id);
  return home;
}
export function foldView(doc, folded, { squeeze = false } = {}) {
  if (!folded.size) return doc;
  const home = foldMap(doc, folded), shut = new Set(home.values());
  const nodes = doc.nodes.filter((n) => !home.has(n.id)).map((n) => ({ ...n }));
  // 접은 칸은 구역에 처음 들어가는 칸의 높이에 놓아 선이 곧게 이어지게 한다
  const row = (a) => { const into = doc.edges.find((e) => home.get(e.to) === a.id && home.get(e.from) !== a.id), n = into && doc.nodes.find((x) => x.id === into.to); return n ? n.y : a.y + Math.min(a.h / 2, 60); };
  for (const a of doc.areas) if (shut.has(a.id)) nodes.push({ id: FOLD + a.id, kind: 'fold', title: a.title, sub: '', icon: 'box', color: a.color, blocks: [], count: [...home.values()].filter((x) => x === a.id).length, x: Math.round(a.x + Math.min(a.w / 2, 140)), y: Math.round(row(a)) });
  const at = (id) => (home.has(id) ? FOLD + home.get(id) : id), pair = new Set(), edges = [];
  for (const e of doc.edges) { const from = at(e.from), to = at(e.to), k = from + '>' + to; if (from === to || pair.has(k)) continue; pair.add(k); edges.push({ ...e, from, to }); }
  const areas = doc.areas.filter((a) => !shut.has(a.id) && !(folded.has(a.id)) && ![...shut].some((id) => { const o = doc.areas.find((x) => x.id === id); return o !== a && inside(o, { x: a.x + a.w / 2, y: a.y + a.h / 2 }); })).map((a) => ({ ...a }));
  const out = { ...doc, nodes, edges, areas }; return squeeze ? tighten(out) : out;
}
// 접어서 생긴 빈 띠를 줄인다. 칸의 앞뒤와 위아래 순서는 그대로다.
export function tighten(doc, gapX = 84, gapY = 72) {
  const size = new Map(doc.nodes.map((n) => [n.id, sizeOf(n)]));
  const cut = (spans, gap) => { const s = spans.sort((a, b) => a[0] - b[0]), cuts = []; let end = -Infinity; for (const [l, r] of s) { if (end > -Infinity && l - end > gap) cuts.push([end, l - end - gap]); end = Math.max(end, r); } return (v) => cuts.reduce((m, [p, d]) => (v > p ? m - d : m), v); };
  const spanX = [...doc.nodes.map((n) => [n.x - size.get(n.id).w / 2, n.x + size.get(n.id).w / 2]), ...doc.areas.map((a) => [a.x, a.x + a.w])];
  const spanY = [...doc.nodes.map((n) => [n.y - size.get(n.id).h / 2, n.y + size.get(n.id).h / 2]), ...doc.areas.map((a) => [a.y - 30, a.y + a.h])];
  const fx = cut(spanX, gapX), fy = cut(spanY, gapY);
  for (const n of doc.nodes) { const s = size.get(n.id); n.x = Math.round(fx(n.x - s.w / 2) + s.w / 2); n.y = Math.round(fy(n.y - s.h / 2) + s.h / 2); }
  for (const a of doc.areas) { a.x = fx(a.x); a.y = fy(a.y - 30) + 30; }
  return doc;
}
