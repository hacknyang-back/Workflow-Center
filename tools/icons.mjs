// assets/icon.svg 로 windows/icon/*.png 와 app.ico 를 만든다. 그림을 바꿨을 때만 돌린다. (Playwright 필요)
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright'), dir = new URL('../windows/icon/', import.meta.url), svg = readFileSync(new URL('../assets/icon.svg', import.meta.url), 'utf8');
mkdirSync(dir, { recursive: true }); const b = await chromium.launch(), sizes = [16, 32, 48, 64, 256], pngs = [];
for (const s of sizes) { const p = await b.newPage({ viewport: { width: s, height: s } }); await p.setContent(`<style>body{margin:0}svg{display:block;width:${s}px;height:${s}px}</style>${svg}`); const buf = await p.screenshot({ omitBackground: true }); writeFileSync(new URL(s + '.png', dir), buf); pngs.push(buf); }
await b.close();
const head = Buffer.alloc(6 + 16 * sizes.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4); let at = head.length;
sizes.forEach((s, i) => { const o = 6 + 16 * i; head[o] = head[o + 1] = s % 256; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(pngs[i].length, o + 8); head.writeUInt32LE(at, o + 12); at += pngs[i].length; });
writeFileSync(new URL('app.ico', dir), Buffer.concat([head, ...pngs]));
