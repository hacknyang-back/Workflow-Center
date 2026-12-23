// Windows 프로그램을 만든다. 리눅스에서도 된다. 먼저 node build.mjs
// 결과: dist/<이름>.exe, makensis 가 있으면 dist/<이름>-Setup.exe
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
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
run('go', ['test', './...']);
run('go', ['run', 'github.com/tc-hib/go-winres@v0.3.3', 'make', '--in', 'gen/winres.json', '--arch', 'amd64', '--out', 'rsrc']);
run('go', ['vet', '-unsafeptr=false', '.'], { GOOS: 'windows', GOARCH: 'amd64' });
run('go', ['build', '-trimpath', '-buildvcs=false', '-ldflags', '-s -w -H windowsgui', '-o', `../dist/${name}.exe`, '.'], { GOOS: 'windows', GOARCH: 'amd64', CGO_ENABLED: '0' });
console.log(`${name}.exe`, (statSync(root + `dist/${name}.exe`).size / 1048576).toFixed(1) + ' MB');
let nsis = process.env.MAKENSIS || 'makensis';
if (process.platform === 'win32' && !process.env.MAKENSIS && existsSync('C:/Program Files (x86)/NSIS/makensis.exe')) nsis = 'C:/Program Files (x86)/NSIS/makensis.exe';
let has = true; try { execFileSync(nsis, ['-VERSION'], { stdio: 'ignore' }); } catch { has = false; }
if (has) { writeFileSync(gen + 'brand.nsh', `!define NAME "${name}"\n!define TITLE "${title}"\n!define VERSION "${brand.version}"\n`); run(nsis, ['-V2', '-INPUTCHARSET', 'UTF8', 'installer.nsi'], process.platform === 'win32' ? {} : { LC_ALL: 'C.UTF-8' }); console.log(`${name}-Setup.exe`, (statSync(root + `dist/${name}-Setup.exe`).size / 1048576).toFixed(1) + ' MB'); }
else console.log('makensis 가 없어 설치 파일은 만들지 않았습니다.');
