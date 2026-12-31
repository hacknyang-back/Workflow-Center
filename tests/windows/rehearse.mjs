// WebView2 없이 실제 selftest.js를 돌린다. node tests/windows/rehearse.mjs [결과 폴더]
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { readFile } from '../../src/share.js';

const dir = process.argv[2] || 'dist/rehearse', here = (p) => new URL(p, import.meta.url);
mkdirSync(join(dir, 'down'), { recursive: true });
const big = join(dir, 'big.hnflow');
execFileSync(process.execPath, [fileURLToPath(here('./make-big.mjs')), big]);
const text = readFileSync(big, 'utf8'), size = 1 << 19, blobs = [9961472, 9961472];
const browser = await chromium.launch();
const backupName = 'backup-' + new Date().toISOString().slice(0, 10).replaceAll('-', '') + '.hnback';
let backup;
try {
  for (const name of ['home', 'file', 'restore']) {
    // 새 프로필에는 IndexedDB가 없다. 모의 외부 저장소만 창 사이에 남긴다.
    const c = await browser.newContext(), p = await c.newPage(), downloads = [];
    const given = name === 'file' ? { name: 'big.hnflow', parts: Math.ceil(text.length / size) } : null;
    const end = Promise.withResolvers();
    await p.exposeFunction('_hnLog', (s) => console.log(name, s));
    await p.exposeFunction('_hnReport', (s) => { writeFileSync(join(dir, name + '.json'), s); end.resolve(JSON.parse(s)); });
    await p.exposeFunction('hnPart', (i) => text.slice(i * size, (i + 1) * size));
    await p.exposeFunction('hnSaveFile', (n, t) => { writeFileSync(join(dir, name + '-saved.html'), t); return n; });
    await p.exposeFunction('hnBackup', (s) => {
      writeFileSync(join(dir, backupName), s);
      backup = { text: s, info: { name: backupName, size: Buffer.byteLength(s), at: JSON.parse(s).made } };
      return '';
    });
    await p.exposeFunction('hnBackups', () => backup ? [backup.info] : []);
    await p.exposeFunction('hnBackupPart', (n, i) => n === backup?.info.name && i >= 0 ? backup.text.slice(i * size, (i + 1) * size) : '');
    // 실제 키 검사는 Windows에서 한다. 여기서는 거절 응답만 흉내 낸다.
    await p.exposeFunction('_hnBackups', () => null);
    await p.exposeFunction('_hnBackupPart', () => '');
    p.on('download', (d) => downloads.push(d.saveAs(join(dir, 'down', d.suggestedFilename()))));
    await p.addInitScript('self.hnOpened=' + JSON.stringify(given) + ';' + readFileSync(here('../../windows/selftest.js'), 'utf8'));
    await p.goto(here('../../dist/guide.html').href);
    const timer = setTimeout(() => end.reject(new Error(name + ' 시간 초과')), 120000);
    const result = await end.promise.finally(() => clearTimeout(timer));
    await Promise.all(downloads);
    assert.deepEqual(result.errors, []);
    if (name === 'home') assert.ok(result.examples === 6 && result.fonts && result.store);
    else {
      assert.equal(result.stored, 1);
      assert.deepEqual(result.blobs, blobs);
      if (given) {
        assert.deepEqual(result.backup, ['hacknyang-backup', 1, blobs]);
        assert.equal(result.badName, '');
        assert.ok(result.html && result.png && downloads.length);
        const saved = readFile(readFileSync(join(dir, 'file-saved.html'), 'utf8'));
        assert.equal(saved.doc.title, '큰 파일이 붙은 흐름');
        const original = Object.values(JSON.parse(text).files);
        for (const [i, blob] of [...saved.files.values()].entries()) {
          assert.ok(Buffer.from(await blob.arrayBuffer()).equals(Buffer.from(original[i], 'base64')));
        }
        assert.equal(saved.files.size, original.length);
      }
    }
    await c.close();
    console.log(name, 'OK');
  }
} finally { await browser.close(); }
