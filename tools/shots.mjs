// README 의 그림을 다시 찍는다. (Playwright 필요, 먼저 node build.mjs)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1360, height: 820 }, deviceScaleFactor: 2, locale: 'ko-KR' }), out = (n) => p.screenshot({ path: new URL('../docs/images/' + n + '.jpg', import.meta.url).pathname, type: 'jpeg', quality: 82 });
await p.goto(new URL('../dist/guide.html', import.meta.url).href); await p.waitForSelector('.flow'); await p.waitForTimeout(400);
await p.click('[data-doc=ex-onboard] .face'); await p.waitForSelector('.nd'); await p.waitForTimeout(500);
await p.locator('.nd', { hasText: '보안 교육' }).click(); await p.waitForTimeout(700); await out('read');
await p.getByRole('button', { name: /가져와서 고치기/ }).click(); await p.waitForSelector('.editor .nd'); await p.waitForTimeout(500);
await p.locator('.nd', { hasText: '노트북 받기' }).click(); await p.waitForTimeout(500); await out('edit'); await b.close();
