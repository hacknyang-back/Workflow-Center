import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { toHtml, toPlain, readFile, fileName, safeJson } from '../src/share.js';
import { fromBase64, toBase64 } from '../src/files.js';
import { EXAMPLES } from '../src/examples/index.js';
import { normalize, FORMAT, blankRun } from '../src/model.js';

const tpl = '<html><title>__TITLE__</title><style>/*__FONTS__*/</style><script type="application/json" id="flow-data">__DATA__</script></html>';
const nasty = normalize({ format: FORMAT, v: 2, title: '</title><script>alert(1)</script>$& $1', summary: '</script><img src=x onerror=alert(1)><!--', nodes: [{ id: 's', title: "'\"><svg onload=alert(1)>", blocks: [{ type: 'text', text: '\u2028 & </script>' }, { type: 'file', name: 'a.pdf', file: 'f1', size: 3 }] }] });

test('내보낸 파일 속 글은 태그를 닫지 못하고, 다시 읽으면 그대로다', () => {
  const html = toHtml(tpl, 'F$&F', nasty); assert.equal(html.match(/<script/g).length, 1); assert.equal(html.match(/<\/script>/g).length, 1); assert.ok(!/<img|<svg|<!--/.test(html)); assert.ok(html.includes('F$&F')); assert.deepEqual(readFile(html).doc, nasty); assert.ok(!/[<>&\u2028]/.test(safeJson(nasty)));
});
test('제목에 자리 표시 글자가 있어도 섞이지 않는다', () => { const d = normalize({ ...nasty, title: '__DATA__ /*__FONTS__*/ __TITLE__' }), t = toHtml(tpl, 'FF', d); assert.ok(t.includes('<title>__DATA__ /*__FONTS__*/ __TITLE__</title>')); assert.deepEqual(readFile(t).doc, d); });
test('이름과 체크 기록은 고를 때만 들어간다', () => {
  const run = { ...blankRun('홍길동'), done: { 'pass-k0': '2026-12-23T01:00:00.000Z' }, seen: { pass: '2026-12-23T01:00:00.000Z' } }, ex = EXAMPLES[1]; for (const t of [toHtml(tpl, '', ex), JSON.stringify(toPlain(ex))]) { assert.ok(!t.includes('홍길동')); assert.ok(!t.includes('"run"')); assert.ok(!t.includes('2026-12-23T01')); }
  const on = readFile(toHtml(tpl, '', ex, run)); assert.equal(on.run.name, '홍길동'); assert.deepEqual(on.run.done, run.done);
});
test('붙은 파일은 함께 가고, 종류는 이름으로만 정한다', async () => {
  const b64 = await toBase64(new Blob([new Uint8Array(60000).map((_, i) => i % 251)])), r = readFile(toHtml(tpl, '', nasty, null, { f1: b64, f2: 'AAAA' })); assert.deepEqual([...r.files.keys()], ['f1']); const b = r.files.get('f1'); assert.equal(b.type, 'application/pdf'); assert.equal(b.size, 60000); assert.equal(new Uint8Array(await b.arrayBuffer())[59999], 59999 % 251); assert.equal(r.doc.nodes[0].blocks[1].size, 60000);
  assert.equal(fromBase64({ f1: '***' }, structuredClone(nasty)).size, 0); assert.equal(fromBase64(null, nasty).size, 0); assert.equal(fromBase64({ f1: 'A'.repeat(15e6) }, structuredClone(nasty)).size, 0);
});
test('깨진 파일은 까닭을 말하고 멈춘다', () => { assert.throws(() => readFile('<html></html>'), /업무 흐름이 들어 있지 않습니다/); assert.throws(() => readFile('{"format":', 'a.hnflow'), /a\.hnflow의 내용을 읽을 수 없습니다/); assert.throws(() => readFile('{"format":"x"}'), /업무 흐름 파일이 아닙니다/); });
test('파일 이름에 쓸 수 없는 글자를 뺀다', () => { assert.equal(fileName('a/b:c*?"<>|. ', '.html'), 'a b c.html'); assert.equal(fileName('...', '.html'), '업무 흐름.html'); assert.equal(fileName('신입 입사', '.hnflow'), '신입 입사.hnflow'); });
test('소스에 글을 HTML로 넣거나 밖으로 접속하는 코드가 없다', () => {
  const files = ['../src/', '../src/examples/', '../src/examples/work/', '../src/examples/products/'].flatMap((d) => readdirSync(new URL(d, import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => d + f)); assert.ok(files.length > 20);
  for (const f of files) { const s = readFileSync(new URL(f, import.meta.url), 'utf8'); assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon/.test(s), f); }
});
