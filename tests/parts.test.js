import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.js';
import { resolve, usedVars, emptyVars } from '../src/vars.js';
import { foldView, foldMap } from '../src/fold.js';
import { indexOf, search } from '../src/find.js';
import { sizeOf } from '../src/size.js';
import { toPlain, unpack, gatherSubs } from '../src/share.js';
import { EXAMPLES } from '../src/examples/index.js';

const N = (id, x, y, o = {}) => ({ id, title: id.toUpperCase(), x, y, ...o });
const doc = (o = {}) => M.normalize({ format: M.FORMAT, v: 3, id: 'd1', title: 'T', nodes: [N('a', 0, 0, { kind: 'start' }), N('b', 400, 0), N('c', 800, 0), N('d', 2000, 0), N('n', 420, 200, { kind: 'note' })], edges: [{ id: 'e1', from: 'a', to: 'b' }, { id: 'e2', from: 'b', to: 'c' }, { id: 'e3', from: 'c', to: 'd' }], areas: [{ id: 'z', title: '묶음', x: 240, y: -120, w: 800, h: 400, folded: true }], ...o });

test('새 기능을 쓰지 않은 흐름은 0.2.0 도 여는 형식으로 적는다', () => {
  for (const d of EXAMPLES) assert.equal(toPlain(d).v, 2); const d = doc(); assert.equal(d.v, 3); d.areas[0].folded = false; assert.equal(M.normalize(d).v, 2); assert.equal('folded' in M.normalize(d).areas[0], false);
  assert.equal(doc({ areas: [], vars: [{ name: '제품', value: 'X' }] }).v, 3); assert.equal(doc({ areas: [], nodes: [N('a', 0, 0, { blocks: [{ type: 'flow', flow: 'd2' }] })] }).v, 3);
});
test('구역을 접으면 칸 하나가 되고, 밖으로 난 선은 남고, 원래 흐름은 그대로다', () => {
  const d = doc(), before = JSON.stringify(d), v = foldView(d, new Set(['z']), { squeeze: true }); assert.equal(JSON.stringify(d), before); assert.deepEqual(v.nodes.map((n) => n.id), ['a', 'd', 'fold-z']); assert.equal(v.nodes[2].count, 3); assert.deepEqual(v.edges.map((e) => [e.from, e.to]), [['a', 'fold-z'], ['fold-z', 'd']]); assert.equal(v.areas.length, 0);
  assert.ok(v.nodes[1].x < 2000, '빈 띠가 줄어든다'); const box = v.nodes.map((n) => [n, sizeOf(n)]); for (const [a, s] of box) for (const [b, q] of box) if (a !== b) assert.ok(Math.abs(a.x - b.x) >= (s.w + q.w) / 2 || Math.abs(a.y - b.y) >= (s.h + q.h) / 2, a.id + b.id);
  assert.equal(foldMap(d, new Set(['z'])).get('b'), 'z'); assert.equal(foldView(d, new Set()), d);
});
test('변수는 보여 줄 때만 채우고, 값이 없으면 적은 그대로 둔다', () => {
  const d = doc({ title: '{{ 제품 }} 설치', vars: [{ name: '제품', value: '가나다 {{버전}}' }, { name: '버전', value: '' }, { name: '제품', value: '겹침' }], nodes: [N('a', 0, 0, { title: '{{제품}} 켜기', blocks: [{ type: 'text', text: '{{버전}} {{모름}} {{제품}}' }, { type: 'link', url: 'https://a.kr/{{제품}}' }] })] });
  assert.equal(d.vars.length, 2); const r = resolve(d); assert.equal(r.title, '가나다 {{버전}} 설치'); assert.equal(r.nodes[0].blocks[0].text, '{{버전}} {{모름}} 가나다 {{버전}}'); assert.equal(d.title, '{{ 제품 }} 설치'); assert.ok(!r.nodes[0].blocks[1].url.includes('가나다')); assert.equal(usedVars(d).get('제품'), 3); assert.deepEqual(emptyVars(d), ['버전', '모름']); assert.match(M.review(d).map((x) => x.msg).join(), /"모름"의 값이 비어/);
});
test('하위 흐름이 함께 가고, 서로 맞물려도 멈추며, 진행을 모아 센다', async () => {
  const T = (id) => ({ type: 'tasks', id: 'k' + id, tasks: [{ id: 't' + id, text: '일 ' + id, due: 1 }] }), kid = M.normalize({ format: M.FORMAT, v: 3, id: 'd2', title: '하위', nodes: [N('k', 0, 0, { blocks: [T(2), { type: 'flow', flow: 'd1' }] })] }), top = doc({ nodes: [N('a', 0, 0, { blocks: [T(1), { type: 'flow', flow: 'd2' }, { type: 'flow', flow: 'none' }, { type: 'flow', flow: '__proto__' }] })], areas: [] });
  const subs = await gatherSubs(top, async (id) => ({ d1: top, d2: kid })[id] || null); assert.deepEqual([...subs.keys()], ['d2']); const run = M.blankRun('가'); run.start = '2026-12-01'; M.partOf(run, 'd2', 'd1').done.t2 = '2026-12-02T00:00:00.000Z';
  const back = unpack(JSON.parse(JSON.stringify(toPlain(top, run, null, { subs })))); assert.deepEqual(back.subs.get('d2'), kid); assert.equal(back.run.subs.d2.done.t2, run.subs.d2.done.t2); const p = M.progress(back.doc, back.run, '2026-12-05', back.subs); assert.deepEqual([p.total, p.done, p.late], [2, 1, 1]); assert.equal(p.at.id, 'a');
  assert.equal(M.progress(top, run).total, 1, '하위 흐름을 주지 않으면 위의 것만');
});
test('받은 하위 흐름과 진행 기록도 모두 걸러 낸다', () => {
  const r = unpack({ ...toPlain(doc()), subs: { d2: { format: M.FORMAT, v: 2, id: 'evil', title: 'S\u202e', nodes: [{ id: 'x', kind: 'constructor', blocks: [{ type: 'link', url: 'javascript:1' }] }] }, 'a b': {}, constructor: { format: M.FORMAT, v: 2 }, d3: { format: 'x' } }, run: { name: 'n'.repeat(99), stuck: { b: { why: ' 막힘\u0000 ', at: 'x' }, zz: { why: 'x' }, c: 'no' }, subs: { d2: { done: { q: 1 } }, d9: {} } }, changes: { from: 'x', list: [{ kind: 'new', node: 'b', doc: 'd1', title: 'B', what: 5 }, { kind: 'zz' }, null] } });
  assert.deepEqual([...r.subs.keys()], ['d2']); assert.equal(r.subs.get('d2').id, 'd2'); assert.equal(r.subs.get('d2').title, 'S'); assert.equal(r.subs.get('d2').nodes[0].blocks[0].url, ''); assert.equal(r.run.name.length, 40); assert.deepEqual(r.run.stuck, { b: { why: '막힘', at: '1970-01-01T00:00:00.000Z' } }); assert.deepEqual(Object.keys(r.run.subs), ['d2']); assert.deepEqual(r.changes, { from: '', list: [{ kind: 'new', doc: 'd1', node: 'b', title: 'B', what: '' }] });
});
test('찾기: 낱말이 모두 든 칸을 제목이 맞는 것부터 준다', () => {
  const ix = indexOf(EXAMPLES), r = search(ix, '신고'); assert.ok(r.length >= 3); assert.match(r[0].name, /신고/); assert.ok(r.every((x) => /신고/.test(x.name + x.bit))); assert.equal(search(ix, '  ').length, 0); assert.equal(search(ix, '없는낱말이다').length, 0); assert.ok(search(ix, 'KISA 신고').length >= 1);
});
test('칸 1,000개가 한 줄로 이어져도 차례와 살펴보기가 넘치지 않는다', () => {
  const d = M.normalize({ format: M.FORMAT, v: 3, nodes: Array.from({ length: 1000 }, (_, i) => ({ id: 'n' + i, title: '칸 ' + i })), edges: Array.from({ length: 999 }, (_, i) => ({ from: 'n' + i, to: 'n' + (i + 1) })) }), t0 = performance.now(); assert.equal(M.activeNodes(d).length, 1000); assert.deepEqual(M.review(d), []); assert.ok(performance.now() - t0 < 400);
});
