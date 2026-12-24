// 작은 파일 하나로 화면을 멈추게 하는 글. 빈칸이나 같은 글자만 길게 이어 붙이면 정규식이 길이의 제곱만큼 걸릴 수 있다.
// 고치기 전에는 아래 가운데 여러 개가 몇십 초에서 몇 시간이 걸렸다.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.js';
import { resolve, usedVars } from '../src/vars.js';
import { readFile, readJson, toHtml } from '../src/share.js';
import { mdToDoc, looksMd } from '../src/md.js';
import { textToDoc, parseTask } from '../src/text.js';
import { cell, rowOf, peopleCsv, tasksCsv } from '../src/table.js';
import { diffDocs, changesOf } from '../src/diff.js';

const doc = (o) => ({ format: M.FORMAT, v: 2, id: 'd-1', title: '가', nodes: [{ id: 'a', title: '칸' }], edges: [], ...o }), N = 3e5;
const quick = (name, fn, most = 1500) => { const t = performance.now(); let r; try { r = fn(); } catch (e) { r = e; } const ms = performance.now() - t; assert.ok(ms < most, `${name}: ${Math.round(ms)}ms`); return r; };

test('받은 흐름: 끝없이 긴 글이 있어도 곧바로 읽는다', () => {
  quick('제목의 빈칸', () => M.normalize(doc({ title: ' '.repeat(N) + 'x' }))); quick('줄바꿈', () => M.normalize(doc({ title: '\n \t'.repeat(N) + 'x' })));
  quick('할 일마다', () => M.normalize(doc({ nodes: Array.from({ length: 40 }, (_, i) => ({ id: 'n' + i, title: ' '.repeat(N / 10), blocks: [{ type: 'tasks', tasks: [{ text: ' '.repeat(N / 10) }] }] })) })));
  assert.equal(M.normalize(doc({ title: ' \n 가\r\n 나 ' })).title, '가 나');
});
test('변수: 빈칸만 긴 자리에서 멈추지 않고, 값으로 글을 끝없이 불리지 못한다', () => {
  const slow = (t) => M.normalize(doc({ v: 3, vars: [{ name: 'a', value: 'b' }], nodes: [{ id: 'a', blocks: [{ type: 'page', text: t }] }] }));
  for (const t of ['{{' + ' '.repeat(59000), '{{ '.repeat(19000), '{{' + ' a'.repeat(29000)]) quick('자리 ' + t.slice(0, 5), () => { const d = slow(t); resolve(d); usedVars(d); });
  const big = M.normalize(doc({ v: 3, vars: [{ name: 'a', value: 'b'.repeat(200) }], nodes: Array.from({ length: 200 }, (_, i) => ({ id: 'n' + i, blocks: [{ type: 'page', text: '{{a}}'.repeat(12000) }] })) }));
  const out = quick('불리기', () => resolve(big), 6000), size = out.nodes.reduce((n, x) => n + x.blocks[0].text.length, 0); assert.ok(size < 200 * 60000 + 6e6, '글자 ' + size);
  const ok = resolve(slow('{{ a }} 와 {{a}}, {{ 없음 }}')); assert.equal(ok.nodes[0].blocks[0].text, 'b 와 b, {{ 없음 }}');
});
test('받은 .html: 태그만 가득해도 곧바로 거절하고, 진짜는 그대로 읽는다', () => {
  for (const t of ['<script '.repeat(N / 4), '<script>'.repeat(N / 4), '<' + ' id="flow-data"'.repeat(N / 10), '<script id="flow-data"'.repeat(N / 20)]) assert.ok(quick(t.slice(0, 12), () => readJson(t)) instanceof Error);
  const tpl = '<html><script>var a = \'id="flow-data"\';</script><script type="application/json" id="flow-data">__DATA__</script></html>', d = M.normalize(doc()); assert.deepEqual(readFile(toHtml(tpl, '', d)).doc, d);
});
test('마크다운과 글: 같은 글자만 가득해도 멈추지 않는다', () => {
  for (const c of ['[', '![', '](', '<', '<a', '<!--', '#', '# ', ' ', '*', '**', '`', '_', '\\', '| ', '|-', '- ', '- *', '[a](', '![a](', '[a](http://', '\n#', '\n- [ ] ']) { const t = '# 제목\n' + c.repeat(N / 3 / c.length); quick('md ' + JSON.stringify(c), () => { looksMd(t); mdToDoc(t); }, 4000); quick('md 제목 ' + JSON.stringify(c), () => mdToDoc('# ' + c.repeat(N / 3 / c.length) + 'x'), 4000); quick('md 물음 ' + JSON.stringify(c), () => mdToDoc('# 가?\n- ' + c.repeat(N / 3 / c.length) + 'x\n# 나'), 4000); }
  for (const c of [' ', '(', ')', '가 (', ' @', '= ', '- ', 'D+']) { quick('글 ' + JSON.stringify(c), () => textToDoc('가' + c.repeat(N / 3 / c.length) + 'x'), 4000); quick('글 갈래 ' + JSON.stringify(c), () => textToDoc('? 가\n나' + c.repeat(N / 3 / c.length) + '= 다'), 4000); quick('할 일 ' + JSON.stringify(c), () => parseTask(('가' + c.repeat(100)).slice(0, 240))); }
  quick('갈래가 아주 많음', () => textToDoc('? 가\n' + Array.from({ length: 40000 }, (_, i) => `나${i} = 다${i}`).join('\n')), 5000);
  quick('md 갈래가 아주 많음', () => mdToDoc('# 가?\n' + Array.from({ length: 40000 }, (_, i) => `- 나${i}: 다${i}`).join('\n') + '\n# 끝'), 5000);
});
test('마크다운을 읽는 결과는 그대로다', () => {
  const { doc: d } = mdToDoc('# 문서\n소개 [링크](https://a.example/b "제목") 와 ![그림](x.png)\n\n## C# 익히기 ##\n- [ ] 설치하기\n<!-- 메모 -->본문 <b>굵게</b>\n\n## 됐나요?\n- **예**: 끝\n- 아니요 -> C# 익히기\n\n## 끝\n');
  assert.equal(d.title, '문서'); assert.deepEqual(d.nodes.map((n) => n.title).slice(-3), ['C# 익히기', '됐나요?', '끝']); assert.match(JSON.stringify(d), /본문 굵게/); assert.ok(!/메모|<b>/.test(JSON.stringify(d)));
  const q = d.nodes.find((n) => n.kind === 'branch'); assert.deepEqual(M.outs(d, q.id).map((e) => [e.label, d.nodes.find((n) => n.id === e.to).title]), [['예', '끝'], ['아니요', 'C# 익히기']]);
});
test('CSV: 칸을 ; 로 나누는 엑셀에서도 셈이 되지 않는다', () => { for (const s of ['가;=1+1', '가; =cmd|x', '가\t+1', '가\n@SUM(1)', ';-1']) assert.ok(!/[;\t\n][ ]*[=+\-@]/.test(cell(s)), cell(s)); assert.equal(cell('가; 나-다'), '"가; 나-다"'); });
test('남에게 보내는 "달라진 것"에는 고치기 전의 이름이 없다', () => {
  const a = M.normalize(doc({ title: '홍길동 퇴사 처리', nodes: [{ id: 'a', title: '홍길동 면담' }] })), b = M.normalize(doc({ title: '퇴사 처리', nodes: [{ id: 'a', title: '면담' }] }));
  assert.ok(!JSON.stringify(changesOf([[a, b]], '', true)).includes('홍길동')); assert.equal(changesOf([[a, b]], '', true).list.length, 2); assert.match(JSON.stringify(diffDocs(a, b).list), /홍길동/);
});
test('고르지 않은 갈래의 일은 늦었다고 하지 않는다', () => {
  const task = (id) => [{ type: 'tasks', tasks: [{ id, text: id, due: 0 }] }], d = M.normalize(doc({ nodes: [{ id: 'q', kind: 'branch', title: '?' }, { id: 'l', title: '왼쪽', blocks: task('tl') }, { id: 'r', title: '오른쪽', blocks: task('tr') }, { id: 'z', title: '함께', blocks: task('tz') }], edges: [{ id: 'e1', from: 'q', to: 'l' }, { id: 'e2', from: 'q', to: 'r' }, { from: 'l', to: 'z' }, { from: 'r', to: 'z' }] })), run = { ...M.blankRun(), start: '2026-12-01' };
  let p = M.progress(d, run, '2026-12-05'); assert.deepEqual(p.lateList.map((x) => x.task.id), ['tz']); assert.equal(p.unsure, 2); assert.equal(p.total, 3);
  p = M.progress(d, { ...run, picks: { q: 'e1' } }, '2026-12-05'); assert.deepEqual(p.lateList.map((x) => x.task.id).sort(), ['tl', 'tz']); assert.equal(p.unsure, 0);
});
test('기한은 말로 적어도 읽는다', () => { for (const [s, n] of [['3일 뒤', 3], ['3일전', -3], ['당일', 0], ['+7', 7], ['-2', -2]]) assert.equal(M.parseDue(s), n, s); for (const s of ['1/5', '2027-01-05', '3']) assert.equal(M.parseDue(s), null, s); });
test('살펴보기: 오는 선이 없는 칸과 비워 둔 자리를 알려 준다', () => { const m = M.review(M.normalize(doc({ nodes: [{ id: 's', kind: 'start', title: '시작' }, { id: 'a', title: '가' }, { id: 'b', title: '따로', sub: '내선 ○○○○' }, { id: 'e', kind: 'end', title: '끝' }], edges: [{ from: 's', to: 'a' }, { from: 'a', to: 'e' }, { from: 'b', to: 'e' }] }))).map((x) => x.msg).join('\n'); assert.match(m, /"따로": 이 칸으로 오는 선이 없습니다/); assert.match(m, /"따로": ○○/); });
test('표의 날짜는 이 컴퓨터의 날짜다', () => {
  const tz = process.env.TZ; process.env.TZ = 'Asia/Seoul'; try {
    const d = M.normalize(doc({ nodes: [{ id: 'a', title: '칸', blocks: [{ type: 'tasks', tasks: [{ id: 't', text: '일', due: 0 }] }] }] })), run = { ...M.blankRun('가'), start: '2027-01-01', sent: '2027-01-04T23:10:00.000Z', done: { t: '2027-01-04T23:00:00.000Z' } }, rows = [rowOf(d, run, null, '2027-01-06')]; // 한국은 1월 5일 아침 8시
    assert.match(tasksCsv(rows, '2027-01-06'), /"2027-01-05"/); assert.match(peopleCsv(rows), /"2027-01-05"/); assert.ok(!/2027-01-04/.test(tasksCsv(rows, '2027-01-06') + peopleCsv(rows)));
  } finally { if (tz == null) delete process.env.TZ; else process.env.TZ = tz; }
});
