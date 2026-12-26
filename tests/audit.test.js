// 2026-12-26 전체 보안 점검에서 찾은 것. 고치기 전에는 아래가 모두 실패했다. 무엇이 문제였는지는 docs/HISTORY.md 에 있다.
import test from 'node:test';
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const box = (over = {}) => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; }, ...over }; };
globalThis.self ??= globalThis; globalThis.__BRAND__ = { version: '0' }; globalThis.localStorage = box(); // 저장소 코드는 켜질 때 이것을 찾는다. IndexedDB 는 일부러 주지 않는다
const M = await import('../src/model.js'), store = await import('../src/store.js'), { loadRuns, saveRuns } = await import('../src/viewer-store.js');
const { toRunFile, NO_TIME } = await import('../src/runfile.js'), { cell } = await import('../src/table.js'), { mdToDoc } = await import('../src/md.js'), { routeAll } = await import('../src/lines.js'), { sizeOf } = await import('../src/size.js'), { readBackup } = await import('../src/backup.js');
const doc = (o) => M.normalize({ format: M.FORMAT, v: 3, id: 'd-1', title: '가', nodes: [{ id: 'a', title: '칸' }], edges: [], ...o }), task = (id) => ({ type: 'tasks', id: 'k' + id, tasks: [{ id, text: id, due: 0 }] });
const quick = (name, most, fn) => { const t = performance.now(), r = fn(), ms = performance.now() - t; assert.ok(ms < most, `${name}: ${Math.round(ms)}ms`); return r; };

test('갑자기 꺼졌을 때 남긴 사본은 저장소가 열리지 않아도 지우지 않는다', async () => {
  localStorage.setItem('hnflow.hot.d-1', JSON.stringify({ rev: 3, doc: doc({ title: '아직 저장 못 함', edited: '2026-12-20T00:00:00.000Z' }) }));
  await store.openStore(); assert.equal(store.lasting(), false); assert.match(localStorage.getItem('hnflow.hot.d-1') || '', /아직 저장 못 함/);
});
test('되살리기 앞에서 바뀔 기록을 빠짐없이 센다', async () => {
  const at = (n) => `2026-12-0${n}T00:00:00.000Z`, base = { ...M.blankRun(), done: { t1: at(1) }, edited: at(1) }, put = async (id, r) => { await store.mergeRuns('d-' + id, [{ ...base, ...r, id }]); return store.runsLost('d-' + id, [{ ...base, id, edited: at(5) }]); };
  assert.equal(await put('same', {}), 0); assert.equal(await put('empty', { subs: {}, stuck: {} }), 0, '빈 칸이 더 있는 것은 같은 기록이다');
  for (const [id, r] of Object.entries({ done: { done: {} }, subs: { subs: { d2: { done: { x: at(1) } } } }, stuck: { stuck: { a: { why: '막힘', at: at(1) } } }, name: { name: '홍' }, start: { start: '2026-12-01' }, picks: { picks: { a: 'e' } }, answers: { answers: { q: 1 } } })) assert.equal(await put(id, r), 1, id);
});
test('백업에 적힌 앞날의 시각은 백업을 만든 때로 당긴다', () => {
  const r = (made) => readBackup({ format: 'hacknyang-backup', v: 1, made, docs: [], runs: [{ id: 'd-1', runs: [{ id: 'r1', edited: '2999-01-01T00:00:00.000Z' }] }] }).runs.get('d-1')[0].edited;
  assert.equal(r('2026-12-01T00:00:00.000Z'), '2026-12-01T00:00:00.000Z'); assert.ok(r('2999-01-01T00:00:00.000Z') <= new Date().toISOString());
});
test('진행 파일: 끝낸 때를 빼면 막힌 때도 빠진다', () => {
  const run = { ...M.blankRun('홍'), stuck: { a: { why: '막힘', at: '2026-12-20T03:04:05.000Z' } } }, f = (o) => toRunFile(doc(), null, run, o).run.stuck.a;
  assert.deepEqual(f({}), { why: '막힘', at: NO_TIME }); assert.equal(f({ times: true }).at, '2026-12-20T03:04:05.000Z');
});
test('갈림길이 1,000개여도 진행을 곧바로 센다', () => {
  const n = 1000, d = doc({ nodes: Array.from({ length: n }, (_, i) => ({ id: 'n' + i, kind: 'branch', title: 'q' + i, blocks: [task('t' + i)] })), edges: Array.from({ length: n - 2 }, (_, i) => [{ id: 'x' + i, from: 'n' + i, to: 'n' + (i + 1) }, { id: 'y' + i, from: 'n' + i, to: 'n' + (i + 2) }]).flat() });
  const p = quick('늦은 일 세기', 700, () => M.progress(d, { ...M.blankRun(), start: '2026-12-01' }, '2026-12-05')); assert.equal(p.total, n); assert.deepEqual([p.late, p.unsure], [n - 2, 2], '빨라져도 세는 값은 고치기 전과 같다');
});
test('겹쳐 놓은 칸이 많아도 선을 곧바로 긋고, 큰 흐름의 선은 그대로다', () => {
  const at = (x, y) => Array.from({ length: 1000 }, (_, i) => ({ id: 'n' + i, title: 'q' + i, x: x(i), y: y(i) })), edges = Array.from({ length: 2000 }, (_, i) => ({ id: 'e' + i, from: 'n' + (i % 1000), to: 'n' + ((i * 7 + 1 + Math.floor(i / 1000)) % 1000) }));
  const go = (nodes) => { const d = doc({ nodes, edges }); return [d, routeAll(d, new Map(d.nodes.map((n) => [n.id, sizeOf(n)])))]; };
  const [d, r] = quick('겹친 칸', 9000, () => go(at((i) => i % 40, (i) => i % 30))); assert.equal(r.size, d.edges.length); assert.ok([...r.values()].every((p) => p.length >= 2));
  // 사람이 그린 큰 흐름은 한도에 닿지 않는다. 닿으면 남은 선이 칸을 가로질러 곧게 그어진다
  for (const [x, y] of [[() => 0, (i) => i * 160], [(i) => (i % 2) * 320, (i) => (i >> 1) * 160]]) { const big = doc({ nodes: at(x, y), edges: Array.from({ length: 1165 }, (_, i) => (i < 999 ? { id: 'e' + i, from: 'n' + i, to: 'n' + (i + 1) } : { id: 'e' + i, from: 'n' + ((i - 999) * 6 + 3), to: 'n' + ((i - 999) * 6 + 6) })) }), l = [...routeAll(big, new Map(big.nodes.map((n) => [n.id, sizeOf(n)]))).values()]; assert.equal(l.filter((p) => p.length === 2 && p[0][0] !== p[1][0] && p[0][1] !== p[1][1]).length, 0); }
});
test('3MB 까지 받는 마크다운: 같은 글자만 가득해도 멈추지 않고, 제목이 아주 많아도 넘치지 않는다', () => {
  for (const c of ['[a](', '![a](', '[', '](']) for (const head of ['# 제목\n', '# ']) quick('md ' + JSON.stringify(head + c), 4000, () => mdToDoc(head + c.repeat(3e6 / c.length)));
  assert.equal(mdToDoc('# 가\n'.repeat(3e6 / 4)).doc.nodes.length, M.MAX.nodes);
});
test('CSV: ; 뒤에 따옴표나 보이지 않는 글자로 숨긴 셈도 막는다', () => {
  for (const s of ['가;"=1+1;x', '가;\u200b=1+1', '가;' + ' '.repeat(30) + '=1+1', '가;""+1', '가;\ufeff@SUM(1)', '가\n"-1']) assert.ok(!/[;\t\r\n][\s"\u200b\ufeff]*[=+\-@]/.test(cell(s)), JSON.stringify(cell(s)));
  assert.equal(cell('가; "나"-다'), '"가; ""나""-다"'); quick('긴 빈칸', 1000, () => cell('가;' + ' '.repeat(2e4) + 'x'));
});
test('저장하고 다시 읽으면 사라질 긴 주소는 처음부터 받지 않는다', () => {
  for (const n of [100, 230, 1900]) { const u = M.webUrl('https://a.example/' + '가'.repeat(n)); assert.equal(M.webUrl(u), u, n + '자'); }
});
test('CI: 돌기 시작한 바로 그 커밋을 받는다', () => {
  // 가지나 태그 이름으로 받으면, 기다리는 사이에 옮겨진 다른 소스로 만들 수 있다
  for (const f of ['windows', 'screens']) { const y = readFileSync(new URL(`../.github/workflows/${f}.yml`, import.meta.url), 'utf8'); assert.match(y, /fetch [^\n]*"\$GITHUB_SHA"/); assert.doesNotMatch(y, /fetch [^\n]*GITHUB_REF/); }
});
test('내보낸 파일: 저장하지 못하면 알 수 있고, 두 탭에서 열어도 서로 지우지 않는다', () => {
  const d = doc({ nodes: [{ id: 'a', title: '칸', blocks: [task('t1')] }] }), run = (id, name) => ({ ...M.blankRun(name), id, done: { t1: '2026-12-01T00:00:00.000Z' } }), a = run('ra', '가'), b = run('rb', '나');
  assert.equal(saveRuns(d, [a]), true); assert.equal(saveRuns(d, [b]), true); assert.deepEqual(loadRuns(d).map((r) => r.id).sort(), ['ra', 'rb']);
  a.name = '가나'; saveRuns(d, [a, b]); assert.equal(loadRuns(d).find((r) => r.id === 'ra').name, '가나'); saveRuns(d, [b], ['ra']); assert.deepEqual(loadRuns(d).map((r) => r.id), ['rb'], '지운 기록은 돌아오지 않는다');
  const was = globalThis.localStorage; globalThis.localStorage = box({ setItem: () => { throw new Error('full'); } }); try { assert.equal(saveRuns(d, [a]), false); } finally { globalThis.localStorage = was; }
});
