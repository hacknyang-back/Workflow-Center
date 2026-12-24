import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.js';
import { diffDocs, mergeDocs, changesOf } from '../src/diff.js';
import { mdToDoc, looksMd } from '../src/md.js';
import { paginate, chop } from '../src/pages.js';
import { renameVar, resolve, usedVars } from '../src/vars.js';
import { toPlain, unpack } from '../src/share.js';
import { EXAMPLES } from '../src/examples/index.js';

const doc = EXAMPLES[1], copy = () => structuredClone(doc);
test('같은 판은 달라진 것이 없고, 자리와 색만 바꾼 것은 따로 센다', () => {
  assert.equal(diffDocs(doc, copy()).same, true); const b = copy(); b.nodes[1].x += 40; b.nodes[2].color = 'red'; const d = diffDocs(doc, b); assert.deepEqual([d.list, d.moved, d.look, d.same], [[], 1, 1, false]); assert.equal(changesOf([[doc, b]], ''), null);
});
test('새로 생긴 칸, 바뀐 칸, 없어진 칸과 선을 찾는다', () => {
  const b = copy(), pass = b.nodes.find((n) => n.id === 'pass'), tasks = pass.blocks.find((x) => x.type === 'tasks').tasks; pass.title = '출입증 만들기'; tasks.pop(); tasks.push({ id: 'zz', text: '새 할 일', who: '', due: null }); tasks[0].text += '!'; M.removeNodes(b, ['laptop']); const n = M.blankNode('step', 0, 0, '주차 등록'); b.nodes.push(n); M.link(b, 'paper', n.id);
  const d = diffDocs(doc, b), of = (k) => d.list.filter((c) => c.kind === k); assert.deepEqual(of('new').map((c) => c.title), ['주차 등록']); assert.equal(of('gone')[0].node, 'laptop'); const w = d.list.find((c) => c.node === 'pass').what; assert.match(w, /출입증 받기/); assert.match(w, /1개 추가/); assert.match(w, /1개 빠짐/); assert.match(w, /1개 고침/); assert.match(d.list.find((c) => c.node === 'paper').what, /이어지는 곳/);
  const m = mergeDocs(doc, b, d); assert.equal(m.doc.nodes.length, doc.nodes.length + 1); assert.equal(new Set(m.doc.edges.map((e) => e.id)).size, m.doc.edges.length); assert.ok([...m.edges.values()].includes('gone')); for (const e of m.doc.edges) assert.ok(m.doc.nodes.some((x) => x.id === e.from) && m.doc.nodes.some((x) => x.id === e.to));
  // 달라진 것은 파일에 담겼다가 그대로 나온다. 나쁜 값은 걸러진다
  const c = changesOf([[doc, b]], '2026-12-01T00:00:00.000Z'), back = unpack(JSON.parse(JSON.stringify(toPlain(b, null, null, { changes: c })))); assert.deepEqual(back.changes, c); assert.equal(unpack({ ...toPlain(b), changes: { list: [{ kind: 'x' }, null, { kind: 'new', node: '../a', title: 5 }] } }).changes.list[0].node, '');
});
test('같은 선을 지웠다 다시 이으면 달라진 것으로 치지 않는다', () => { const b = copy(), e = b.edges[0]; b.edges = b.edges.slice(1); M.link(b, e.from, e.to, e.label); assert.deepEqual(diffDocs(doc, b).list, []); });

const MD = `---\ntitle: x\n---\n# 서버 설치\n\n서버를 새로 놓을 때 봅니다.\n\n## 1. 준비\n\n먼저 [문서](https://a.example/doc)를 읽습니다.\n\n- [ ] 자리 정하기 @담당자 D-3\n- [x] 전원 확인\n\n\`\`\`bash\n# 제목이 아니다\nsudo apt install x\n\`\`\`\n\n### 자세히\n\n| 이름 | 값 |\n|---|---|\n| 메모리 | 8GB |\n\n![그림](a.png)\n\n## 설치됐나요?\n\n- 예: 마무리\n- 아니요 → 준비\n\n## 마무리\n\n<b>끝</b>입니다.\n\nhttps://b.example/end\n`;
test('마크다운이 흐름의 초안이 된다', () => {
  const { doc: d, lost } = mdToDoc(MD, 'readme'); assert.equal(d.title, '서버 설치'); assert.equal(d.summary, '서버를 새로 놓을 때 봅니다.'); assert.deepEqual(d.nodes.map((n) => [n.kind, n.title]), [['step', '준비'], ['branch', '설치됐나요?'], ['step', '마무리']]);
  const [a, q, z] = d.nodes, ways = M.outs(d, q.id); assert.deepEqual(ways.map((e) => [e.label, e.to]), [['예', z.id], ['아니요', a.id]]); assert.equal(M.outs(d, a.id)[0].to, q.id); assert.deepEqual(M.tasksOf(a).map((x) => [x.text, x.who, x.due]), [['자리 정하기', '담당자', -3], ['전원 확인', '', null]]);
  const text = a.blocks.filter((b) => b.type === 'text').map((b) => b.text).join('\n'); assert.match(text, /```\n# 제목이 아니다\nsudo apt install x\n```/); assert.match(text, /## 자세히/); assert.match(text, /- 메모리 \/ 8GB/); assert.deepEqual([lost.image, lost.table, lost.html, lost.cut], [1, 1, 1, 0]); assert.equal(z.blocks.find((b) => b.type === 'link').url, 'https://b.example/end'); assert.deepEqual(M.review(d), []);
});
test('마크다운: 제목이 없거나 아주 길거나 이상해도 견딘다', () => {
  assert.ok(looksMd('a\n## b')); assert.ok(!looksMd('신청서 쓰기\n- 용도 적기')); assert.equal(mdToDoc('').doc.nodes.length, 0); assert.equal(mdToDoc('글만 있다\n\n둘째 문단').doc.nodes.length, 1); const big = mdToDoc(Array.from({ length: 1200 }, (_, i) => `## 칸 ${i}\n글`).join('\n')); assert.equal(big.doc.nodes.length, 1000); assert.equal(big.lost.extra, 200);
  const long = mdToDoc('## ' + '긴'.repeat(90) + '\n' + 'ㄱ'.repeat(70000)); assert.equal(long.doc.nodes[0].blocks.find((b) => b.type === 'page').text.length, 60000); assert.equal(long.lost.cut, 1); const under = mdToDoc('이름\n====\n\n하나\n---\n글\n\n둘\n---\n글'); assert.equal(under.doc.title, '이름'); assert.deepEqual(under.doc.nodes.map((n) => n.title), ['하나', '둘']); assert.ok(!JSON.stringify(mdToDoc('## a\n[x](javascript:alert(1))\n').doc).includes('javascript'));
});
test('쪽 나누기: 넘치지 않고, 제목은 다음 내용과 함께 가고, 하나도 빠지지 않는다', () => {
  const u = (h, o = {}) => ({ h, ...o }); assert.deepEqual(paginate([u(60), u(30, { keep: true }), u(20)], 100), [[0], [1, 2]]); assert.deepEqual(paginate([u(10), u(10, { fresh: true }), u(10)], 100), [[0], [1, 2]]); assert.deepEqual(paginate([u(500), u(10)], 100), [[0], [1]]); assert.deepEqual(paginate([], 100), []);
  const many = Array.from({ length: 5000 }, (_, i) => u((i * 37) % 90 + 5, { keep: i % 5 === 0 })), p = paginate(many, 400); assert.deepEqual(p.flat(), many.map((_, i) => i)); for (const x of p) assert.ok(x.reduce((a, i) => a + many[i].h, 0) <= 400.5);
  const long = '가'.repeat(5000) + '\n```\n' + 'x\n'.repeat(50) + '```\n' + '줄\n'.repeat(60), c = chop(long); assert.equal(c.replace(/\s/g, ''), long.replace(/\s/g, '')); assert.ok(c.split('\n').every((l) => l.length <= 700)); assert.ok(c.includes('```\n' + 'x\n'.repeat(50) + '```'));
});
test('변수 이름을 바꾸면 내용 속의 자리도 바뀐다', () => { const d = copy(); d.vars = [{ name: '제품', value: '가나' }]; d.title = '{{제품}} 설치'; d.nodes[1].blocks.push({ id: 'q1', type: 'text', text: '{{ 제품 }}을 켭니다. {{다른}}' }); renameVar(d, '제품', '제품 이름'); assert.equal(d.title, '{{제품 이름}} 설치'); assert.equal(resolve(d).title, '가나 설치'); assert.deepEqual([...usedVars(d)], [['제품 이름', 2], ['다른', 1]]); });
