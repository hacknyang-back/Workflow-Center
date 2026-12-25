// Windows 프로그램을 만든다. 리눅스에서도 된다. 먼저 node build.mjs
// 결과: dist/<이름>.exe, makensis 가 있으면 dist/<이름>-Setup.exe
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { noEcho } from './no-echo.mjs';
const root = fileURLToPath(new URL('../', import.meta.url)), win = root + 'windows/', gen = win + 'gen/', brand = JSON.parse(readFileSync(root + 'brand.json', 'utf8'));
const name = `HackNyang-${brand.code}`, title = `HackNyang ${brand.product}`, ver = brand.version + '.0';
const run = (cmd, args, env = {}) => execFileSync(cmd, args, { cwd: win, stdio: 'inherit', env: { ...process.env, ...env } });
mkdirSync(gen, { recursive: true });
copyFileSync(root + 'dist/guide.html', gen + 'guide.html'); writeFileSync(gen + 'title.txt', title);
const png = [256, 64, 48, 32, 16].map((s) => `../icon/${s}.png`);
writeFileSync(gen + 'winres.json', JSON.stringify({
  RT_GROUP_ICON: { '#1': { '0000': png } },
  RT_MANIFEST: { '#1': { '0409': { identity: { name: name, version: ver }, description: title, 'minimum-os': 'win10', 'execution-level': 'as invoker', 'dpi-awareness': 'per monitor v2', 'use-common-controls-v6': true, 'long-path-aware': true } } },
  RT_VERSION: { '#1': { '0000': { fixed: { file_version: ver, product_version: ver }, info: { '0412': { CompanyName: 'HackNyang', FileDescription: title, FileVersion: brand.version, ProductName: title, ProductVersion: brand.version, OriginalFilename: name + '.exe' } } } } },
}, null, 1));
// 창을 띄우는 부품(go-webview2)을 gen 에 옮겨 한 곳만 고치고, 고친 것으로 만든다. 받은 것이 맞는지는 go 가 go.sum 으로 확인한다
const part = 'github.com/jchv/go-webview2', from = JSON.parse(execFileSync('go', ['mod', 'download', '-json', part], { cwd: win, encoding: 'utf8' })).Dir, to = gen + 'webview2';
rmSync(to, { recursive: true, force: true });
for (const f of readdirSync(from, { recursive: true, withFileTypes: true })) if (f.isFile()) { const p = join(f.parentPath, f.name), q = to + p.slice(from.length); mkdirSync(dirname(q), { recursive: true }); writeFileSync(q, readFileSync(p)); }
writeFileSync(to + '/pkg/edge/chromium.go', noEcho(readFileSync(to + '/pkg/edge/chromium.go', 'utf8')));
// 이름이 go.mod 이면 안 된다. go 는 go.mod 가 있는 폴더를 남의 것으로 보고 gen/guide.html 을 묶지 않는다
writeFileSync(gen + 'wfc.mod', readFileSync(win + 'go.mod', 'utf8') + `\nreplace ${part} => ./gen/webview2\n`); copyFileSync(win + 'go.sum', gen + 'wfc.sum');
const fixed = '-modfile=gen/wfc.mod';
run('go', ['test', fixed, './...']);
run('go', ['run', 'github.com/tc-hib/go-winres@v0.3.3', 'make', '--in', 'gen/winres.json', '--arch', 'amd64', '--out', 'rsrc']);
run('go', ['vet', fixed, '-unsafeptr=false', '.'], { GOOS: 'windows', GOARCH: 'amd64' });
run('go', ['build', fixed, '-trimpath', '-buildvcs=false', '-ldflags', '-s -w -H windowsgui', '-o', `../dist/${name}.exe`, '.'], { GOOS: 'windows', GOARCH: 'amd64', CGO_ENABLED: '0' });
console.log(`${name}.exe`, (statSync(root + `dist/${name}.exe`).size / 1048576).toFixed(1) + ' MB');
let nsis = process.env.MAKENSIS || 'makensis';
if (process.platform === 'win32' && !process.env.MAKENSIS && existsSync('C:/Program Files (x86)/NSIS/makensis.exe')) nsis = 'C:/Program Files (x86)/NSIS/makensis.exe';
let has = true; try { execFileSync(nsis, ['-VERSION'], { stdio: 'ignore' }); } catch { has = false; }
if (has) { writeFileSync(gen + 'brand.nsh', `!define NAME "${name}"\n!define TITLE "${title}"\n!define VERSION "${brand.version}"\n`); run(nsis, ['-V2', '-INPUTCHARSET', 'UTF8', 'installer.nsi'], process.platform === 'win32' ? {} : { LC_ALL: 'C.UTF-8' }); console.log(`${name}-Setup.exe`, (statSync(root + `dist/${name}-Setup.exe`).size / 1048576).toFixed(1) + ' MB'); }
else console.log('makensis 가 없어 설치 파일은 만들지 않았습니다.');
