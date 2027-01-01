// Windows 프로그램과 화면 사이의 통로(windows/bridge.js): 우리 화면에만 열리는가
import test from 'node:test'; import assert from 'node:assert/strict'; import vm from 'node:vm'; import { readFileSync } from 'node:fs';
import { noEcho } from '../tools/no-echo.mjs';
const script = readFileSync(new URL('../windows/bridge.js', import.meta.url), 'utf8'), INDEX = 'file:///C:/Users/a%20b/AppData/Local/HackNyang/hnflow/guide.html', RAW = ['_hnSave', '_hnOpenLink', '_hnPart', '_hnBackup', '_hnBackups', '_hnBackupPart'];
function page(href, { framed = false, transfer={} } = {}) {
  const calls = [], w = { ...transfer, Blob, URL, Promise, Error, location: { href } }; for (const k of RAW) w[k] = (...a) => { calls.push([k, ...a]); return k; }; w.self = w; w.top = framed ? {} : w;
  vm.runInNewContext(`${script.trim()}("KEY",${JSON.stringify(INDEX)},{"name":"a.hnflow","parts":1});`, w); return { w, calls };
}
test('우리 화면에서는 열쇠를 붙여 부른다', async () => {
  for (const href of [INDEX, INDEX + '#read-abc']) {
    const { w, calls } = page(href); assert.equal(w.hnOpened.parts, 1); w.hnPart(3); w.hnOpenLink('https://example.com/'); w.hnBackup('x'); w.hnBackups(); w.hnBackupPart('b', 0); const p = w.hnSaveFile('a.html', 'x'), q = w.hnSaveFile('b.html', 'y');
    assert.deepEqual(calls, [['_hnPart', 'KEY', 3], ['_hnOpenLink', 'KEY', 'https://example.com/'], ['_hnBackup', 'KEY', 'x'], ['_hnBackups', 'KEY'], ['_hnBackupPart', 'KEY', 'b', 0], ['_hnSave', 'KEY', 1, 'a.html', 'x'], ['_hnSave', 'KEY', 2, 'b.html', 'y']]);
    w._hnDone(1, { path: 'C:/a.html' }); w._hnDone(2, { error: '가득 참' }); assert.equal(await p, 'C:/a.html'); await assert.rejects(q, /가득 참/);
  }
});
test('큰 파일은 한글·이모지 경계를 지켜 전송하고 누락한 조각은 저장하지 않는다',async()=>{
  const text='가'.repeat((1<<18)-1)+'🐾 자료',pieces=[];let denied=false;
  const {w}=page(INDEX,{transfer:{
    _hnPiece:(k,id,part,bytes,chunk)=>{
      assert.equal(k,'KEY');assert.equal(part,pieces.length);assert.equal(bytes,Buffer.byteLength(text));
      pieces.push(Buffer.from(chunk).toString());return !denied;
    },
    _hnFinish:(k,id,name,auto)=>{assert.equal(k,'KEY');assert.equal(pieces.join(''),text);if(!auto)w._hnDone(id,{path:name});return '';}
  }});
  assert.equal(await w.hnSaveFile('a.html',text),'a.html');pieces.length=0;
  assert.equal(await w.hnBackup(text),'');pieces.length=0;denied=true;
  await assert.rejects(w.hnSaveFile('b.html',text),/part/);assert.equal(pieces.length,1);
});
test('다른 페이지에는 아무것도 건네지 않는다', () => {
  for (const [href, o] of [['https://example.com/'], ['file:///C:/Users/a%20b/Downloads/guide.html'], [INDEX + '?x'], [INDEX.replace('guide', 'Guide')], ['about:blank'], [INDEX, { framed: true }]]) {
    const { w, calls } = page(href, o); for (const k of ['hnSaveFile', 'hnOpenLink', 'hnPart', 'hnBackup', 'hnBackups', 'hnBackupPart', 'hnOpened', '_hnDone']) assert.equal(w[k], undefined, href + ' ' + k); assert.deepEqual(calls, []);
  }
});
test('창을 띄우는 부품에서 말을 되돌려 보내는 곳만 빼고, 못 찾으면 멈춘다', () => {
  const head = 'func (e *Chromium) MessageReceived() uintptr {\n', echo = '\t_, _, _ = sender.vtbl.PostWebMessageAsString.Call(\n\t\tuintptr(unsafe.Pointer(sender)),\n\t\tuintptr(unsafe.Pointer(message)),\n\t)\n', tail = '\twindows.CoTaskMemFree(unsafe.Pointer(message))\n\treturn 0\n}\n';
  assert.equal(noEcho(head + echo + tail), head + tail); for (const bad of [head + tail, head + echo + echo + tail, head + echo + '\tsender.vtbl.PostWebMessageAsJSON.Call()\n' + tail]) assert.throws(() => noEcho(bad), /go-webview2 가 바뀌었습니다/);
});
