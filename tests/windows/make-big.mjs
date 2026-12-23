// 붙은 파일이 큰 흐름을 만든다: node tests/windows/make-big.mjs 저장할곳.hnflow
import { writeFileSync } from 'node:fs'; import { randomBytes } from 'node:crypto';
import { EXAMPLES } from '../../src/examples/index.js'; import { toPlain } from '../../src/share.js';
const d = structuredClone(EXAMPLES[1]), files = {}; d.id = 'd-big'; d.title = '큰 파일이 붙은 흐름';
[['a', '안내서.pdf'], ['b', '화면 녹화.mp4']].forEach(([k, name], i) => { const id = 'f-big' + k, b = randomBytes(9.5 * 1048576); files[id] = b.toString('base64'); d.nodes[i + 1].blocks.push({ id: 'b-big' + k, type: 'file', name, size: b.length, file: id }); });
writeFileSync(process.argv[2], JSON.stringify(toPlain(d, null, files)));
