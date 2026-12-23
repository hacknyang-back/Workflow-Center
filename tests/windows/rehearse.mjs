// Windows 가 없는 곳에서 selftest.js 를 미리 돌려 본다: node tests/windows/rehearse.mjs 폴더
import { createRequire } from 'node:module'; import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { join } from 'node:path'; import { execFileSync } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright'), dir = process.argv[2], here = (p) => new URL(p, import.meta.url), page = here('../../dist/guide.html').href;
mkdirSync(join(dir, 'down'), { recursive: true }); execFileSync('node', [here('./make-big.mjs').pathname, join(dir, 'big.hnflow')]);
const b = await chromium.launch(), text = readFileSync(join(dir, 'big.hnflow'), 'utf8'), size = 1 << 19;
for (const [name, given] of [['home', null], ['file', { name: 'big.hnflow', parts: Math.ceil(text.length / size) }]]) {
  const c = await b.newContext(), p = await c.newPage(); let done; const end = new Promise((r) => { done = r; });
  await p.exposeFunction('_hnLog', (s) => console.log(s)); await p.exposeFunction('_hnReport', (s) => { writeFileSync(join(dir, name + '.json'), s); done(); });
  await p.exposeFunction('hnPart', (i) => text.slice(i * size, (i + 1) * size)); await p.exposeFunction('hnSaveFile', (n, t) => { writeFileSync(join(dir, name + '-saved' + n.slice(n.lastIndexOf('.'))), t); return n; });
  p.on('download', (d) => d.saveAs(join(dir, 'down', d.suggestedFilename()))); await p.addInitScript('self.hnOpened=' + JSON.stringify(given) + ';' + readFileSync(here('../../windows/selftest.js'), 'utf8'));
  await p.goto(page); await end; await c.close();
}
await b.close();
