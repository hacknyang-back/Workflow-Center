import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.js';
import { EXAMPLES } from '../src/examples/index.js';
import { textToDoc } from '../src/text.js';
import { layout } from '../src/layout.js';
import { sizeOf } from '../src/size.js';
import { routeAll, pathOf, lengthOf, along, labelSpots } from '../src/lines.js';

const raw = (o = {}) => ({ format: M.FORMAT, v: 2, title: 'T', nodes: [{ id: 'a', kind: 'start', title: '시작' }, { id: 'b', kind: 'step', title: 'B' }, { id: 'c', kind: 'branch', title: 'C' }, { id: 'd', kind: 'step', title: 'D' }, { id: 'e', kind: 'end', title: '끝' }], edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { id: 'yes', from: 'c', to: 'd', label: '예' }, { id: 'no', from: 'c', to: 'e', label: '아니요' }, { from: 'd', to: 'e' }], ...o });

test('다른 형식과 버전은 까닭을 말하고 거절한다', () => {
  assert.throws(() => M.normalize({}), /업무 흐름 파일이 아닙니다/); assert.throws(() => M.normalize(null), /업무 흐름/); assert.throws(() => M.normalize(raw({ v: 4 })), /더 새로운 버전/); assert.throws(() => M.normalize(raw({ v: 1 })), /첫 시험판/);
});
test('정리한 문서는 다시 정리해도 같다', () => { for (const d of [M.normalize(raw()), ...EXAMPLES]) assert.deepEqual(M.normalize(structuredClone(d)), d); });
test('모르는 칸, 이상한 값, 넘치는 양은 버린다', () => {
  const d = M.normalize(raw({ evil: 1, nodes: [{ id: '__proto__', kind: 'constructor', title: 7, icon: 'toString', color: 'valueOf', x: 1e99, y: NaN, blocks: [{ type: 'script' }, null, { type: 'text', text: 'ok\u202e\u0000', onclick: 'x' }] }, { id: 'n', kind: 'note', title: '가\n나', blocks: [{ type: 'text', text: 'x' }] }, ...Array.from({ length: 1500 }, () => ({}))], edges: [{ from: 'zz', to: 'n' }, 5], areas: [{ w: -5, h: 1e9 }] }));
  assert.equal(d.evil, undefined); assert.equal(d.nodes.length, M.MAX.nodes); const [a, n] = d.nodes; assert.notEqual(a.id, '__proto__'); assert.equal(a.kind, 'step'); assert.equal(a.title, ''); assert.equal(a.icon, 'doc'); assert.equal(a.color, 'teal'); assert.ok(Number.isFinite(a.x) && Math.abs(a.x) <= 20000 && Number.isFinite(a.y)); assert.equal(a.blocks.length, 1); assert.deepEqual(Object.keys(a.blocks[0]), ['id', 'type', 'text']); assert.equal(a.blocks[0].text, 'ok'); assert.equal(n.title, '가\n나'); assert.deepEqual(n.blocks, []); assert.deepEqual(d.edges, []); assert.ok(d.areas[0].w >= 120 && d.areas[0].h <= 20000);
  assert.equal({}.kind, undefined);
});
test('같은 id 는 새로 매기고, 자기에게 가는 선과 겹친 선, 메모에 붙은 선은 버린다', () => {
  const d = M.normalize(raw({ nodes: [{ id: 'a' }, { id: 'a' }, { id: 'm', kind: 'note' }, { id: 'b' }], edges: [{ from: 'a', to: 'a' }, { from: 'a', to: 'b' }, { from: 'a', to: 'b' }, { from: 'a', to: 'm' }] })); assert.equal(new Set(d.nodes.map((n) => n.id)).size, 4); assert.equal(d.edges.length, 1);
});
test('웹 주소만 받는다', () => {
  for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' data:text/html,x', 'file:///c:/x', 'vbscript:x', '//evil.com', 'https://a@evil.com/', 'http://u:p@h/', 'https://', 'ms-word:ofe|u|x', '\\\\server\\x', 5, null, 'https://a.b/' + 'x'.repeat(3000)]) assert.equal(M.webUrl(bad), '', String(bad).slice(0, 40));
  assert.equal(M.webUrl('youtu.be/abc'), 'https://youtu.be/abc'); assert.equal(M.webUrl(' https://www.youtube.com/watch?v=1 '), 'https://www.youtube.com/watch?v=1'); assert.equal(M.webUrl('http://intra/wiki'), 'http://intra/wiki');
  assert.ok(M.isVideo('https://www.youtube.com/watch?v=1') && M.isVideo('https://youtu.be/1')); assert.ok(!M.isVideo('https://youtube.com.evil.kr/') && !M.isVideo('https://notyoutube.com/'));
});
test('실행되는 종류의 파일은 붙지 않는다', () => {
  for (const n of ['a.html', 'a.svg', 'a.exe', 'a.js', 'a.docm', 'a.lnk', 'a.pdf.exe', 'a', 'a.constructor', '.pdf ']) assert.equal(M.mimeOf(n), '', n); for (const n of ['a.pdf', 'A.PNG', '보고서.hwp', 'b.xlsx']) assert.ok(M.mimeOf(n), n);
  const d = M.normalize(raw({ nodes: [{ blocks: [{ type: 'file', name: 'x.html', file: 'f1' }, { type: 'file', name: '../../a.pdf', file: 'f2' }, { type: 'file', name: 'a.pdf', file: '../x' }] }] })); assert.deepEqual(d.nodes[0].blocks.map((b) => b.name), ['.. .. a.pdf']);
});
test('선을 이으면 갈림길에는 이름이 붙고, 같은 선은 두 번 생기지 않는다', () => {
  const d = M.normalize(raw()); d.edges = []; assert.equal(M.link(d, 'c', 'd').label, '예'); assert.equal(M.link(d, 'c', 'e').label, '아니요'); assert.equal(M.link(d, 'c', 'd'), null); assert.equal(M.link(d, 'c', 'c'), null); assert.equal(M.link(d, 'b', 'c').label, ''); M.removeNodes(d, ['c']); assert.equal(d.edges.length, 0); assert.equal(d.nodes.length, 4);
});
test('복사한 칸은 id 가 모두 새것이고 사이의 선도 따라온다', () => { const s = EXAMPLES[1], c = M.cloneNodes(s.nodes, s.edges, 40, 40), ids = (l) => l.flatMap((n) => [n.id, ...n.blocks.flatMap((b) => [b.id, ...(b.tasks || []).map((t) => t.id)])]), old = new Set(ids(s.nodes)); assert.equal(c.edges.length, s.edges.length); assert.ok(ids(c.nodes).every((i) => !old.has(i))); assert.equal(c.nodes[0].x, s.nodes[0].x + 40); });
test('고른 갈래만 따라가고, 되돌아가는 길에서도 멈춘다', () => {
  const d = M.normalize(raw({ edges: [...raw().edges, { from: 'd', to: 'b' }] })), names = (p) => M.activeNodes(d, p).map((n) => n.id).join(''); assert.equal(M.firstNode(d).id, 'a'); assert.equal(names({ c: 'yes' }), 'abcde'); assert.equal(names({ c: 'no' }), 'abce'); assert.equal(names({ c: 'gone' }).length, 5);
});
test('차례는 읽는 순서로 나온다', () => { const o = M.activeNodes(EXAMPLES.find((d) => d.id === 'ex-onboard')).map((n) => n.id); assert.deepEqual(o, ['s', 'pass', 'paper', 'laptop', 'account', 'sec', 'role', 'dev', 'biz', 'week', 'e']); const r = M.activeNodes(EXAMPLES[0]).map((n) => n.id); assert.ok(r.indexOf('center') < r.indexOf('login') && r.indexOf('web') < r.indexOf('login')); });
test('진행 기록: 모르는 할 일은 빼고, 늦은 일을 센다', () => {
  const d = EXAMPLES[1], run = M.normalizeRun({ name: '가', start: '2026-12-01', done: { 'pass-k0': '2026-12-01T01:00:00Z', zz: '2026-12-01T01:00:00Z', 'pass-k1': 'x' }, picks: { role: 'e-role-biz', pass: 'nope' }, answers: { 'sec-q': 2, zz: 1 } }, d); assert.deepEqual(Object.keys(run.done), ['pass-k0']); assert.deepEqual(run.picks, { role: 'e-role-biz' }); assert.deepEqual(run.answers, { 'sec-q': 2 });
  const p = M.progress(d, run, '2026-12-02'); assert.equal(p.done, 1); assert.equal(p.late, 10); assert.ok(p.total < d.nodes.flatMap(M.tasksOf).length);
});
test('기한 읽기와 쓰기', () => { for (const [t, n] of [['D-day', 0], ['d+3', 3], ['D - 7', -7], ['D+0', 0]]) assert.equal(M.parseDue(t), n); for (const t of ['내일', '', 'D+999', 'D3']) assert.equal(M.parseDue(t), null); assert.equal(M.dueLabel(-3), 'D-3'); assert.equal(M.dayKey(M.dueDate('2026-12-30', 3)), '2027-01-02'); assert.equal(M.parseDay('2026-02-30'), null); });
test('살펴보기가 빠진 곳을 찾는다', () => { const d = M.normalize(raw({ nodes: [...raw().nodes, { id: 'x', title: '외톨이' }, { id: 'y', title: '', blocks: [{ type: 'link', url: 'javascript:1' }] }], edges: raw().edges.filter((e) => e.id !== 'no') })), m = M.review(d).map((x) => x.msg).join('\n'); for (const w of [/외톨이.*이어진 선이 없습니다/, /제목이 없는 칸/, /갈래가 두 개 이상/, /주소가 없습니다/]) assert.match(m, w); });
test('예제는 빠진 곳이 없다(배포 예제에서 우리 회사 것으로 채워 넣을 자리 네 곳만 빼고)', () => { for (const d of EXAMPLES) assert.deepEqual(M.review(d).filter((x) => !(d.id === 'ex-rollout' && /링크에 주소|비워 둔 곳/.test(x.msg))), [], d.title); assert.equal(EXAMPLES.flatMap(M.review).length, 4); assert.equal(new Set(EXAMPLES.map((d) => d.id)).size, 6); });

test('글로 적어 흐름 만들기', () => {
  const { doc, skipped } = textToDoc('제목: 서버 신청\n- 버려지는 줄\n1. 신청서 쓰기 (신청자)\n- 용도 적기 @신청자 D+1\n- [ ] 기간 적기\n> **짧게** 적습니다\nhttps://youtu.be/abc\n? 승인됐나요\n예 = 서버 만들기\n아니요 = 신청서 쓰기\n서버 만들기 (IT팀)\n마무리'); assert.equal(doc.title, '서버 신청'); assert.equal(skipped, 1);
  const by = (t) => doc.nodes.find((n) => n.title === t), a = by('신청서 쓰기'), q = by('승인됐나요?'); assert.equal(a.sub, '신청자'); assert.deepEqual(a.blocks.map((b) => b.type), ['tasks', 'text', 'link']); assert.deepEqual(a.blocks[0].tasks.map((t) => [t.text, t.who, t.due]), [['용도 적기', '신청자', 1], ['기간 적기', '', null]]); assert.equal(q.kind, 'branch');
  assert.deepEqual(M.outs(doc, q.id).map((e) => [e.label, doc.nodes.find((n) => n.id === e.to).title]), [['예', '서버 만들기'], ['아니요', '신청서 쓰기']]); assert.equal(M.outs(doc, by('서버 만들기').id).length, 1); assert.equal(textToDoc('').doc.nodes.length, 0); assert.equal(textToDoc('가\n'.repeat(900)).doc.nodes.length <= M.MAX.nodes, true);
});
test('저절로 늘어놓으면 칸이 겹치지 않고, 선이 다른 칸을 지나지 않는다', () => {
  for (const d of EXAMPLES) {
    const s = new Map(d.nodes.map((n) => [n.id, sizeOf(n)])), r = routeAll(d, s), box = d.nodes.map((n) => { const z = s.get(n.id); return [n.id, n.x - z.w / 2, n.y - z.h / 2, n.x + z.w / 2, n.y + z.h / 2]; });
    for (const a of box) for (const b of box) if (a[0] < b[0]) assert.ok(a[3] <= b[1] || b[3] <= a[1] || a[4] <= b[2] || b[4] <= a[2], `${d.title}: ${a[0]} ${b[0]}`);
    for (const e of d.edges) { const p = r.get(e.id); for (let i = 1; i < p.length; i++) { const [q, t] = [p[i - 1], p[i]]; assert.ok(q[0] === t[0] || q[1] === t[1]); for (const [id, l, u, x, y] of box) if (id !== e.from && id !== e.to) assert.ok(!(Math.max(q[0], t[0]) > l && Math.min(q[0], t[0]) < x && Math.max(q[1], t[1]) > u && Math.min(q[1], t[1]) < y), `${d.title}: ${e.id} 가 ${id} 를 지난다`); } }
  }
});
test('200칸짜리 흐름도 금방 늘어놓고 잇는다', () => {
  const d = M.normalize({ format: M.FORMAT, v: 2, nodes: Array.from({ length: 200 }, (_, i) => ({ id: 'n' + i, title: '칸 ' + i, kind: i % 7 === 3 ? 'branch' : 'step' })), edges: Array.from({ length: 199 }, (_, i) => ({ from: 'n' + i, to: 'n' + (i + 1) })).concat(Array.from({ length: 28 }, (_, i) => ({ from: 'n' + (i * 7 + 3), to: 'n' + Math.min(199, i * 7 + 6) }))) }); const t = performance.now(); layout(d); const s = new Map(d.nodes.map((n) => [n.id, sizeOf(n)])), all = routeAll(d, s), ms = performance.now() - t; assert.equal(all.size, d.edges.length); assert.ok(ms < 1500, ms + 'ms');
  const only = new Set(['x']); assert.equal(routeAll(d, s, { only, prev: all }).size, all.size);
});
test('선 위의 자리 셈', () => { const p = [[0, 0], [100, 0], [100, 50]]; assert.equal(lengthOf(p), 150); assert.deepEqual(along(p, 125), [100, 25]); assert.deepEqual(along(p, 999), [100, 50]); assert.match(pathOf(p), /^M0 0L86 0Q100 0 100 14L100 50$/); });
test('갈래 이름표는 서로 겹치지 않고 칸을 가리지 않는다', () => {
  for (const d of EXAMPLES) { const s = new Map(d.nodes.map((n) => [n.id, sizeOf(n)])), r = routeAll(d, s), w = new Map(d.edges.filter((e) => e.label).map((e) => [e.id, 60])), at = [...labelSpots(d, s, r, w)]; assert.equal(at.length, w.size); for (const [i, a] of at) { for (const [j, b] of at) if (i < j) assert.ok(Math.abs(a[0] - b[0]) >= 60 || Math.abs(a[1] - b[1]) >= 24, `${d.title}: ${i} ${j}`); for (const n of d.nodes) { const z = s.get(n.id); assert.ok(Math.abs(a[0] - n.x) >= z.w / 2 || Math.abs(a[1] - n.y) >= z.h / 2, `${d.title}: ${i} ${n.id}`); } } }
});
