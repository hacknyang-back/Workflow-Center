// 프로그램이 스스로 적은 보고서를 본다: node tests/windows/check.mjs 폴더 내려받기폴더
import assert from 'node:assert/strict'; import { readFileSync, readdirSync, statSync } from 'node:fs'; import { join } from 'node:path';
import { readFile,readJson } from '../../src/share.js';
const [dir, downloads, original = join(process.argv[2], 'big.hnflow')] = process.argv.slice(2), json = (n) => JSON.parse(readFileSync(join(dir, n), 'utf8')), big = 9.5 * 1048576;
const home = json('home.json'), file = json('file.json'); console.log(home, file);
assert.ok(home.webview2, 'WebView2 창으로 떴다'); assert.equal(home.examples, 6); assert.ok(home.store && home.fonts); assert.deepEqual(home.errors, []);
assert.ok(file.board >= 10, '두 번 눌러 연 파일이 떴다'); assert.equal(file.stored, 1); assert.deepEqual(file.blobs, [big, big]); assert.deepEqual(file.errors, []); assert.ok(file.html && file.png);
const saved = readFile(readFileSync(join(dir, 'file-saved.html'), 'utf8')); assert.equal(saved.doc.title, '큰 파일이 붙은 흐름'); assert.deepEqual([...saved.files.values()].map((b) => b.size), [big, big], '붙은 파일이 그대로 저장됐다');
const input=JSON.parse(readFileSync(original,'utf8')),output=readJson(readFileSync(join(dir,'file-saved.html'),'utf8'));
for(const n of input.nodes)for(const block of n.blocks||[])if(block.type==='file'){
 const b=output.nodes.find(x=>x.id===n.id)?.blocks.find(x=>x.id===block.id);
 assert.ok(b&&input.files[block.file]&&input.files[block.file]===output.files[b.file],'attachment mismatch');
}
assert.equal(file.backups.length, 1); assert.match(file.backups[0], /^backup-\d{8}\.hnback$/); assert.equal(file.badName, '', '다른 파일은 읽지 못한다'); assert.deepEqual(file.noKey, [null, ''], '열쇠 없이 부르면 아무것도 주지 않는다'); assert.deepEqual(file.backup, ['hacknyang-backup', 1, [big, big]], '바깥 백업에 붙은 파일까지 있다');
const back = json('back.json'); console.log(back); assert.deepEqual(back.errors, []); assert.equal(back.stored, 1, '저장소가 사라져도 되살렸다'); assert.deepEqual(back.blobs, [big, big]);
for (const [n, r] of Object.entries({ home, file, back })) assert.equal(r.echoed, 0, n + ': 화면이 보낸 말이 화면으로 되돌아오지 않는다');
const png = readdirSync(downloads).filter((n) => n.endsWith('.png')); assert.equal(png.length, 1, '그림이 내려받기 폴더에 있다'); assert.ok(statSync(join(downloads, png[0])).size > 20000);
console.log('Windows 확인 통과');
