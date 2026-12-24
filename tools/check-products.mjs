// 제품 안내의 명령을 그 제품 저장소와 글자 그대로 맞춰 본다. 저장소는 읽기만 한다.
//   node tools/check-products.mjs <저장소들을 clone 해 둔 폴더>   (폴더 이름은 LAC, DAC 처럼 짧은 이름)
// 보는 것: `글` 과 ``` 묶음의 모든 줄이 그 저장소의 파일에 있는지, 근거로 적은 파일과 버전이 있는지, 커밋이 적은 것과 같은지
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { TEMPLATES, about } from '../src/examples/index.js';
const root = process.argv[2]; if (!root) { console.error('저장소 폴더를 적어 주세요: node tools/check-products.mjs <폴더>'); process.exit(2); }
const read = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((f) => { const p = join(dir, f.name); if (f.isSymbolicLink() || /^(\.git|node_modules)$/.test(f.name)) return []; if (f.isDirectory()) return read(p); const b = readFileSync(p); return b.length > 3e6 || b.includes(0) ? [] : [b.toString('utf8').replace(/\r/g, '')]; });
let bad = 0; const say = (m) => { bad++; console.log('  ✗ ' + m); };
for (const d of TEMPLATES) {
  const a = about(d.id); if (!a) continue;
  const dir = join(root, d.id.replace('hn-', '').toUpperCase()); console.log(`${d.title} (${a.version})`);
  if (!existsSync(dir)) { say(`저장소가 없습니다: ${dir}`); continue; }
  const head = execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); if (head !== a.commit) say(`커밋이 다릅니다: 저장소 ${head.slice(0, 12)}, 안내 ${a.commit.slice(0, 12)}`);
  for (const f of a.files) if (!existsSync(join(dir, f))) say(`근거 파일이 없습니다: ${f}`);
  const all = read(dir).join('\n'), flat = all.replace(/\s+/g, ' '); if (!all.includes(a.version)) say(`버전이 저장소에 없습니다: ${a.version}`);
  const text = d.nodes.flatMap((n) => n.blocks.flatMap((b) => [b.text, b.q, b.why, ...(b.tasks || []).map((t) => t.text), ...(b.options || [])].filter(Boolean).map((t) => [n.title, t]))); let n = 0;
  for (const [where, t] of text) { const lines = []; const rest = t.replace(/```[^\n]*\n([\s\S]*?)```/g, (_, c) => { lines.push(...c.split('\n').map((x) => x.trim()).filter(Boolean)); return ''; }); for (const m of rest.matchAll(/`([^`\n]+)`/g)) lines.push(m[1].trim()); for (const l of lines) { n++; if (!all.includes(l) && !flat.includes(l.replace(/\s+/g, ' '))) say(`"${where}": 저장소에 없는 글 → ${l}`); } }
  console.log(`  맞춰 본 줄 ${n}`);
}
console.log(bad ? `다른 곳 ${bad}` : '모두 맞습니다'); process.exit(bad ? 1 : 0);
