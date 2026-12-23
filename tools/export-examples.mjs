// 예제를 받는 사람용 파일로 뽑는다. 결과: dist/examples/*.html (먼저 node build.mjs)
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { EXAMPLES } from '../src/examples/index.js';
import { toHtml, fileName } from '../src/share.js';
const dist = new URL('../dist/', import.meta.url), tpl = readFileSync(new URL('viewer-template.html', dist), 'utf8');
const fonts = /<style id="fonts">([\s\S]*?)<\/style>/.exec(readFileSync(new URL('guide.html', dist), 'utf8'))[1];
rmSync(new URL('examples/', dist), { recursive: true, force: true }); mkdirSync(new URL('examples/', dist), { recursive: true });
for (const d of EXAMPLES) { const n = fileName(d.title, '.html'); writeFileSync(new URL('examples/' + encodeURIComponent(n), dist), toHtml(tpl, fonts, d)); console.log(n); }
