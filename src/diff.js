// 두 판을 견준다. 화면을 모르는 순수 함수만 둔다. 자리만 옮긴 것은 달라진 것으로 치지 않고 따로 센다.
import { activeNodes, blockName, kindName } from './model.js';
import { t } from './i18n.js';

const by = (l) => new Map(l.map((x) => [x.id, x]));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const noId = (b) => JSON.stringify(b, (k, v) => (k === 'id' ? undefined : v));
const wayKey = (doc, id) => doc.edges.filter((e) => e.from === id).map((e) => e.to + '\n' + e.label).sort().join('\t');
// 할 일은 몇 개가 늘고 줄고 바뀌었는지까지 적는다
function tasksDiff(a, b) {
  const A = by(a.flatMap((x) => x.tasks)), B = by(b.flatMap((x) => x.tasks)); let plus = 0, minus = 0, edit = 0;
  for (const [id, x] of B) if (!A.has(id)) plus++; else if (!same(A.get(id), x)) edit++; for (const id of A.keys()) if (!B.has(id)) minus++;
  return [plus && t('diff.task.new', { n: plus }), minus && t('diff.task.gone', { n: minus }), edit && t('diff.task.edit', { n: edit })].filter(Boolean);
}
function whatChanged(o, n, a, b, out0) {
  const out = []; if (o.kind !== n.kind) out.push(t('diff.kind', { a: kindName(o.kind), b: kindName(n.kind) })); if (o.title !== n.title) out.push(out0 ? t('diff.title.new') : t('diff.title', { a: o.title || t('node.untitled') })); if (o.sub !== n.sub) out.push(t('diff.sub'));
  for (const type of ['text', 'page', 'link', 'file', 'quiz', 'flow']) { const x = o.blocks.filter((k) => k.type === type).map(noId), y = n.blocks.filter((k) => k.type === type).map(noId); if (!same(x, y)) out.push(t(!x.length ? 'diff.add' : !y.length ? 'diff.drop' : 'diff.edit', { n: blockName(type) })); }
  out.push(...tasksDiff(o.blocks.filter((k) => k.type === 'tasks'), n.blocks.filter((k) => k.type === 'tasks'))); if (wayKey(a, o.id) !== wayKey(b, n.id)) out.push(t('diff.ways')); return out;
}
// 돌려주는 것: list(사람이 읽을 차례대로), nodes(칸 id 에서 종류), edges(선 id 에서 종류), moved(자리만 옮긴 칸 수), look(색과 그림만 바꾼 칸 수)
// sending: 남에게 보낼 것이면 고치기 전의 이름과 제목을 적지 않는다. 지우고 싶어서 고쳤을 수 있다
export function diffDocs(a, b, sending = false) {
  const A = by(a.nodes), B = by(b.nodes), nodes = new Map(), list = []; let moved = 0, look = 0; const put = (kind, n, what = '') => { nodes.set(n.id, kind); list.push({ kind, doc: b.id, node: n.id, title: n.title || kindName(n.kind), what }); };
  const top = [a.title !== b.title && (sending ? t('diff.name.new') : t('diff.name', { a: a.title })), a.summary !== b.summary && t('diff.summary')].filter(Boolean); if (top.length) list.push({ kind: 'changed', doc: b.id, node: '', title: b.title, what: top.join(', ') });
  const order = [...new Set([...activeNodes(b), ...b.nodes])];
  for (const n of order) { const o = A.get(n.id); if (!o) { put('new', n); continue; } const w = whatChanged(o, n, a, b, sending); if (w.length) put('changed', n, w.join(', ')); if (o.x !== n.x || o.y !== n.y) moved++; if (o.color !== n.color || o.icon !== n.icon) look++; }
  for (const o of a.nodes) if (!B.has(o.id)) put('gone', o);
  const names = (d) => d.areas.map((x) => x.title).sort(); if (!same(names(a), names(b))) list.push({ kind: 'changed', doc: b.id, node: '', title: t('diff.areas'), what: '' });
  const key = (e) => e.from + '>' + e.to, ka = new Map(a.edges.map((e) => [key(e), e])), kb = new Set(b.edges.map(key)), edges = new Map(); for (const e of b.edges) { const o = ka.get(key(e)); if (!o) edges.set(e.id, 'new'); else if (o.label !== e.label) edges.set(e.id, 'changed'); } const goneEdges = a.edges.filter((e) => !kb.has(key(e)));
  return { list, nodes, edges, goneEdges, moved, look, same: !list.length && !moved && !look && !edges.size && !goneEdges.length };
}
// 두 판을 한 그림에 겹친다: 새 판 위에 없어진 칸과 선을 되살려 놓는다
export function mergeDocs(a, b, d = diffDocs(a, b)) {
  const has = new Set(b.nodes.map((n) => n.id)), ids = new Set(b.edges.map((e) => e.id)), edges = new Map(d.edges), gone = d.goneEdges.map((e, i) => { const id = ids.has(e.id) ? 'gone-' + i : e.id; edges.set(id, 'gone'); return { ...e, id }; });
  return { doc: { ...b, nodes: [...b.nodes, ...a.nodes.filter((n) => !has.has(n.id))], edges: [...b.edges, ...gone] }, nodes: d.nodes, edges };
}
// 받는 사람에게 보여 줄 "지난번과 달라진 것". pairs: [[옛 문서, 새 문서], ...]
export const changesOf = (pairs, from, sending = false) => { const list = pairs.flatMap(([a, b]) => diffDocs(a, b, sending).list).slice(0, 500); return list.length ? { from, list } : null; };
