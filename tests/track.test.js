import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.js';
import { EXAMPLES } from '../src/examples/index.js';
import { toRunFile, readRunFile, NO_TIME, receiptOrder } from '../src/runfile.js';
import { cell, toCsv, peopleCsv, tasksCsv, toIcs, foldLine, rowOf } from '../src/table.js';

const doc = EXAMPLES[1], run = () => ({ ...M.blankRun('새내기'), id: 'r1', start: '2026-12-01', done: { 'pass-k0': '2026-12-01T01:00:00.000Z' }, seen: { pass: '2026-12-01T01:00:00.000Z' }, answers: { 'sec-q': 2 }, stuck: { account: { why: '=메일이, 안 와요\n; 급해요', at: '2026-12-02T01:00:00.000Z' } } });
test('막힘과 응답한 오답을 남은 일보다 먼저 표시하고 보내지 않은 답을 추측하지 않는다', () => {
  const r = run(), quiz = doc.nodes.find((n) => n.id === 'sec').blocks.find((b) => b.type === 'quiz');
  r.answers[quiz.id] = (quiz.answer + 1) % quiz.options.length;
  assert.equal(M.progress(doc, r).at.id, 'account');
  delete r.stuck;
  assert.equal(M.progress(doc, r).at.id, 'sec');
  const shared = readRunFile(toRunFile(doc, null, r)).run;
  assert.equal(M.progress(doc, M.normalizeRun(shared, doc)).retry.length, 0);
  r.answers[quiz.id] = quiz.answer;
  assert.equal(M.progress(doc, r).at.id, 'pass');
});
// 표를 다시 읽는다(시험용)
const parse = (s) => { const rows = [[]]; let cur = '', q = false; for (let i = 1; i < s.length; i++) { const c = s[i]; if (q) { if (c === '"' && s[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; } else if (c === '"') q = true; else if (c === ',') { rows.at(-1).push(cur); cur = ''; } else if (c === '\n') { rows.at(-1).push(cur); cur = ''; rows.push([]); } else if (c !== '\r') cur += c; } rows.pop(); return rows; };

test('진행 파일에는 고른 것만 들어가고, 흐름 내용은 들어가지 않는다', () => {
  const f = toRunFile(doc, null, run()), s = JSON.stringify(f); assert.equal(f.run.name, '새내기'); assert.deepEqual(Object.keys(f.run.done), ['pass-k0']); assert.equal(f.run.done['pass-k0'], NO_TIME); assert.deepEqual(f.run.answers, {}); assert.ok(!s.includes('2026-12-01T01')); assert.ok(!s.includes('신분증')); assert.ok(s.length < 2500);
  const g = toRunFile(doc, null, run(), { name: false, times: true, answers: true }); assert.equal(g.run.name, ''); assert.equal(g.run.done['pass-k0'], '2026-12-01T01:00:00.000Z'); assert.deepEqual(g.run.answers, { 'sec-q': 2 });
});
test('진행 파일을 다시 읽으면 같은 진행이 되고, 나쁜 파일은 거절한다', () => {
  const r = readRunFile(JSON.parse(JSON.stringify(toRunFile(doc, null, run())))), back = M.normalizeRun(r.run, doc); assert.equal(r.id, 'ex-onboard'); assert.equal(back.id, 'r1'); assert.equal(M.progress(doc, back, '2026-12-02').done, 1); assert.match(back.stuck.account.why, /안 와요/);
  for (const bad of [null, {}, { format: M.PROGRESS, v: 1 }, { format: M.PROGRESS, v: 1, doc: { id: '../x' }, run: {} }, { format: M.FORMAT, v: 2 }]) assert.throws(() => readRunFile(bad), /진행 파일이 아닙니다/); assert.throws(() => readRunFile({ format: M.PROGRESS, v: 2 }), /더 새로운/);
  assert.ok(readRunFile({ format: M.PROGRESS, v: 1, doc: { id: 'a' }, sent: '2999-01-01', run: {} }).sent < '2100', '앞날에서 온 파일이 늘 이기지 않게 한다');
});
test('앞선 시계로 보낸 같은 회신과 역순 제출을 구별하고 정상 시각의 새 제출도 받는다', () => {
  const t = m => '2026-12-01T' + m + ':00.000Z';
  const r = { ...run(), sent: t('10:00'), sourceSent: t('11:00') };
  const old = M.normalizeRun(r, doc);
  assert.equal(old.sourceSent, r.sourceSent);
  assert.equal(receiptOrder(old, { ...r, sent: t('10:03') }, t('10:03')), 'same');
  assert.equal(receiptOrder(old, { ...r, sourceSent: t('10:59') }, t('10:03')), 'older');
  assert.equal(receiptOrder(old, { ...r, sourceSent: t('11:01') }, t('10:03')), '');
  assert.equal(receiptOrder(old, { sent: t('11:00') }, t('11:05')), 'same');
  assert.equal(receiptOrder(old, { sent: t('10:59') }, t('11:05')), 'older');
  assert.equal(receiptOrder({ ...old, sourceSent: '2999-01-01T00:00:00.000Z' }, { sent: t('10:02') }, t('10:03')), '');
  const file = toRunFile(doc, null, old);
  assert.ok(!('sourceSent' in file.run));
  file.sent = '2999-01-01T00:00:00.000Z';
  const received = readRunFile(file);
  assert.equal(received.sourceSent, file.sent);
  assert.ok(received.sent < received.sourceSent);
});
test('CSV 의 어떤 칸도 엑셀에서 셈으로 실행되지 않는다', () => {
  for (const bad of ['=1+1', '+1', '-1', '@SUM(A1)', '\t=1', '\r=1', '\n=1', ' =1', '\u00a0=1', '＝1', '＋1', '－1', '＠1', "=cmd|' /C calc'!A0", '|x', '%x']) assert.match(cell(bad), /^"'/, JSON.stringify(bad)); assert.equal(cell('a"b'), '"a""b"'); assert.equal(cell(null), '""'); assert.equal(cell('D-3'), '"D-3"');
  const evil = run(); evil.name = '=HYPERLINK("http://a.kr")'; const rows = [rowOf(doc, evil, null, '2026-12-03')]; for (const s of [peopleCsv(rows), tasksCsv(rows, '2026-12-03')]) { assert.ok(s.startsWith('\ufeff"')); assert.ok(s.endsWith('\r\n')); for (const r of parse(s)) for (const c of r) assert.ok(!/^[=+\-@]/.test(c), c); }
  const p = parse(peopleCsv(rows)); assert.equal(p.length, 2); assert.equal(p[0].length, p[1].length); assert.match(p[1][7], /안 와요\n; 급해요/); const k = parse(tasksCsv(rows, '2026-12-03')); assert.equal(k.length, 1 + rows[0].p.total); assert.ok(k.every((r) => r.length === k[0].length)); assert.equal(k[1][6], '끝남'); assert.equal(k[2][6], '늦음'); assert.equal(toCsv([['a', 'b']]), '\ufeff"a","b"\r\n');
});
test('달력: 남은 할 일만 실제 날짜로 넣고, 줄은 75바이트를 넘지 않는다', () => {
  const { text, count } = toIcs([rowOf(doc, run(), null, '2026-12-02')], { title: '새내기, 할 일', now: new Date('2026-12-02T03:04:05Z') }); assert.equal(count, M.progress(doc, run()).list.filter((x) => !x.done && x.day).length); assert.ok(count > 5); const lines = text.split('\r\n'); assert.equal(lines.pop(), ''); assert.ok(!/[^\r]\n/.test(text)); for (const l of lines) assert.ok(Buffer.byteLength(l) <= 75, l);
  const flat = text.replace(/\r\n /g, ''); assert.equal(flat.match(/BEGIN:VEVENT/g).length, count); assert.match(flat, /DTSTART;VALUE=DATE:20261201\r\nDTEND;VALUE=DATE:20261202/); assert.match(flat, /DTSTAMP:20261202T030405Z/); assert.match(flat, /X-WR-CALNAME:새내기\\, 할 일/); assert.ok(!flat.includes('신분증'), '끝낸 할 일은 뺀다'); const uid = [...flat.matchAll(/UID:(.+)/g)].map((m) => m[1]); assert.equal(new Set(uid).size, count);
  assert.equal(toIcs([rowOf(doc, M.blankRun('a'), null)]).count, 0); assert.equal(foldLine('가'.repeat(60)).replace(/\r\n /g, ''), '가'.repeat(60));
  const bad = run(), d = structuredClone(doc); d.title = '줄\nBEGIN:VEVENT\r\nX;,\\'; const s = toIcs([rowOf(d, bad, null)], { names: true }).text.replace(/\r\n /g, ''); assert.equal(s.match(/^BEGIN:VEVENT/gm).length, count, '글이 새 일정을 끼워 넣지 못한다'); assert.match(s, /SUMMARY:새내기: /);
});
test('D-3, D+7 은 시작일에 따라 실제 날짜가 된다', () => {
  const d = M.normalize({ format: M.FORMAT, v: 2, nodes: [{ id: 'a', title: 'A', blocks: [{ type: 'tasks', tasks: [{ id: 't1', text: '전', due: -3 }, { id: 't2', text: '뒤', due: 7 }, { id: 't3', text: '없음' }] }] }] }), r = M.blankRun(); r.start = '2026-12-30'; const p = M.progress(d, r, '2027-01-06'); assert.deepEqual(p.list.map((x) => x.day), ['2026-12-27', '2027-01-06', '']); assert.deepEqual([p.late, p.today], [1, 1]);
});
