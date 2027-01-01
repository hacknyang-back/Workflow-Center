// 화면을 파일 하나로 묶는다. 결과: dist/guide.html(만들기), dist/page.html(미리 보기용)
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const b64 = (p) => readFileSync(new URL(p, import.meta.url)).toString('base64');
const brand = JSON.parse(read('./brand.json'));
const title = `HackNyang ${brand.code} ${brand.label}`;
const shell = read('./src/shell.html');
const fonts = `@font-face{font-family:"HN Guide Text";src:url(data:font/woff2;base64,${b64('./assets/fonts/hn-guide-text.woff2')}) format("woff2");font-weight:400 700;font-display:swap}`;
const icon = 'data:image/svg+xml,' + encodeURIComponent(read('./assets/icon.svg').replace(/\n\s*/g, ''));
const notice = `<!-- 글꼴: Pretendard(Copyright 2021 Kil Hyung-jin)에서 필요한 글자만 뽑아 이름을 바꾼 것. SIL Open Font License 1.1, https://scripts.sil.org/OFL -->`;

async function js(entry) {
  const r = await build({ entryPoints: [fileURLToPath(new URL(entry, import.meta.url))], bundle: true, minify: true, format: 'iife', target: ['chrome109', 'firefox115', 'safari16'], charset: 'utf8', write: false, legalComments: 'none', define: { __BRAND__: JSON.stringify(brand) } });
  // 스크립트 안의 글자가 태그를 닫지 못하게 한다
  return r.outputFiles[0].text.trim().replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
}
const css = async (...files) => (await build({ stdin: { contents: files.map((f) => read(f)).join('\n').replaceAll('#0b7f72', brand.color), loader: 'css' }, minify: true, write: false, target: ['chrome109', 'firefox115', 'safari16'] })).outputFiles[0].text.trim();
const sha = (t) => `'sha256-${createHash('sha256').update(t, 'utf8').digest('base64')}'`;
// 우리 스크립트와 우리 모양만 허락한다. 절차 파일에 무엇이 들어 있어도 실행되지 않고, 밖으로 나가는 접속도 없다.
const csp = (script, styles) => `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${sha(script)}; style-src ${styles.map(sha).join(' ')}; font-src data:; img-src data: blob:; media-src blob:; connect-src 'none'; form-action 'none'; base-uri 'none'">\n`;
const fill = (t, map) => t.replace(/__(CSP|META|ICON|CSS|DATA_TAG|NOTICE|JS)__/g, (_, k) => map[k]);

const viewerJs = await js('./src/viewer.js'), viewerCss = await css('./src/base.css','./src/classroom.css');
const template = fill(shell, { CSP: csp(viewerJs, [fonts, viewerCss]), META: '', ICON: icon, CSS: viewerCss, DATA_TAG: '<script type="application/json" id="flow-data">__DATA__</script>\n', NOTICE: notice, JS: viewerJs });
const tplTag = `<script type="application/json" id="viewer-template">${JSON.stringify(template).replace(/</g, '\\u003c')}</script>\n`;

const appJs = await js('./src/app.js'), appCss = await css('./src/base.css', './src/app.css','./src/classroom.css');
const app = (cspTag, meta) => fill(shell.replaceAll('__TITLE__', title).replace('/*__FONTS__*/', () => fonts), { CSP: cspTag, META: meta, ICON: icon, CSS: appCss, DATA_TAG: tplTag, NOTICE: notice, JS: appJs });
mkdirSync(new URL('./dist/', import.meta.url), { recursive: true });
const out = (n, t) => { writeFileSync(new URL('./dist/' + n, import.meta.url), t); console.log(n, (Buffer.byteLength(t) / 1024).toFixed(0) + ' KB'); };
out('guide.html', app(csp(appJs, [fonts, appCss]), ''));
out('page.html', app('', `<meta name="claude:search" content="업무 흐름도를 그리는 도구입니다. 칸과 선으로 일이 흘러가는 길과 갈림길을 그리고, 칸마다 지시사항, 할 일, 문서, 유튜브 주소, 파일을 넣습니다. 신입사원 할 일, 제품 사용 안내, 장애 대응 같은 업무 흐름을 여러 개 만들고 파일 하나로 내보냅니다. 워크플로, 순서도, 온보딩 체크리스트 도구입니다.">\n`));
out('viewer-template.html', template);
