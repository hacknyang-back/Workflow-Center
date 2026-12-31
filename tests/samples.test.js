// 견본: 갈림길과 흔한 실수가 있는지, 제품 안내가 근거와 날짜를 밝히는지, 법 이야기에 원문 링크가 있는지
import test from 'node:test';
import assert from 'node:assert/strict';
import { SHELF, TEMPLATES, EXAMPLES, about, mistakes, checkedOn, isExample, sample } from '../src/examples/index.js';
import * as M from '../src/model.js';
import { routeAll } from '../src/lines.js';
import { sizeOf } from '../src/size.js';
const work = SHELF.filter(([k]) => k !== 'products').flatMap(([, l]) => l), products = SHELF.find(([k]) => k === 'products')[1], kinds = (d, k) => d.nodes.filter((n) => n.kind === k).length, words = (d) => d.nodes.flatMap((n) => n.blocks.map((b) => b.text || '')).join('\n');
test('업무 견본 스무 개, 제품 안내 열세 개가 있고 id 가 겹치지 않는다', () => {
  assert.equal(work.length, 20); assert.equal(products.length, 13); assert.equal(new Set(TEMPLATES.map((d) => d.id)).size, 33); for (const d of EXAMPLES) assert.ok(TEMPLATES.includes(d)); assert.ok(isExample('hn-lac') && !isExample('d1')); assert.equal(sample('wk-buy'), work.find((d) => d.id === 'wk-buy'));
});
test('견본마다 갈림길과 흔한 실수가 있고, 담당과 기한이 읽힌다', () => {
  for (const d of work) { assert.ok(d.nodes.some((n) => n.blocks.some((b) => b.text?.includes('**통과 기준**') && b.text.includes('**막히면**'))), d.title); assert.ok(kinds(d, 'branch') >= 1, d.title + ' 갈림길'); assert.ok(mistakes(d).length >= 2, d.title + ' 흔한 실수'); const tasks = d.nodes.flatMap(M.tasksOf); assert.ok(tasks.length >= 8, d.title); for (const k of tasks) assert.ok(k.who && k.text && !k.text.includes('|'), d.title + ': ' + k.text); }
  for (const d of products) { assert.ok(mistakes(d).length, d.title); assert.ok(kinds(d, 'branch') >= 2, d.title); assert.ok(d.nodes.some((n) => n.title.includes('막히는 곳')), d.title); }
});
test('모든 견본은 빠진 곳이 없고, 시작에서 모든 칸에 닿고, 칸이 겹치지 않는다', () => {
  for (const d of TEMPLATES) {
    assert.deepEqual(M.normalize(structuredClone(d)), d, d.title); assert.deepEqual(M.review(d).filter((x) => !(d.id === 'ex-rollout' && /링크에 주소|비워 둔 곳/.test(x.msg))), [], d.title);
    const seen = new Set([M.firstNode(d).id || M.firstNode(d)]); for (let more = true; more;) { more = false; for (const e of d.edges) if (seen.has(e.from) && !seen.has(e.to)) { seen.add(e.to); more = true; } } assert.equal(seen.size, d.nodes.length, d.title);
    const box = d.nodes.map((n) => { const { w, h } = sizeOf(n); return [n.x - w / 2, n.y - h / 2, n.x + w / 2, n.y + h / 2]; }); for (let i = 0; i < box.length; i++) for (let j = 0; j < i; j++) assert.ok(box[i][0] >= box[j][2] || box[j][0] >= box[i][2] || box[i][1] >= box[j][3] || box[j][1] >= box[i][3], `${d.title}: ${d.nodes[i].title} / ${d.nodes[j].title}`);
    assert.equal(routeAll(d, new Map(d.nodes.map((n) => [n.id, sizeOf(n)]))).size, d.edges.length, d.title);
  }
});
test('제품 안내는 저장소, 커밋, 버전, 확인한 날짜, 근거 문서를 밝힌다', () => {
  for (const d of products) { const a = about(d.id); assert.match(a.commit, /^([0-9a-f]{40}|[0-9a-f]{64})$/, d.title); assert.match(a.checked, /^\d{4}-\d\d-\d\d$/); assert.ok(a.files.includes('README.md')); const w = words(d); assert.ok(w.includes(`확인한 날짜 ${a.checked}, 버전 ${a.version} 문서 기준`), d.title); assert.ok(d.nodes.some((n) => n.blocks.some((b) => b.type === 'link' && b.url.startsWith('https://github.com/hacknyang-back/' + a.repo))), d.title); assert.equal(checkedOn(d), a.checked); assert.ok(d.nodes.some((n) => /업데이트/.test(n.title)), d.title); }
});
test('법과 기한을 말하는 칸에는 확인한 날짜와 원문 링크가 있다', () => {
  let n = 0; for (const d of work) for (const x of d.nodes) { const w = x.blocks.map((b) => b.text || '').join('\n'); if (!/제\d+조|\d+(시간|일) 이내|최소 \d년/.test(w)) continue; n++; assert.match(w, /확인한 날짜 \d{4}-\d\d-\d\d/, `${d.title}: ${x.title}`); assert.ok(x.blocks.some((b) => b.type === 'link' && /^https:\/\/(www\.law\.go\.kr|www\.boho\.or\.kr|pipc\.go\.kr)\//.test(b.url)), `${d.title}: ${x.title}`); }
  assert.ok(n >= 10, String(n));
});
