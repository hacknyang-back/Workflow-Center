// 묶은 파일을 진짜 브라우저로 눌러 본다. 장면마다 따로 열어 한꺼번에 돌린다.
// 쓰는 법: node tests/e2e/run.mjs [장면 이름...]   BROWSER=firefox 도 된다
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const pw = createRequire(import.meta.url)('playwright');
const APP = 'file://' + new URL('../../dist/guide.html', import.meta.url).pathname, tmp = mkdtempSync(join(tmpdir(), 'wfc-')), shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const browser = await pw[process.env.BROWSER || 'chromium'].launch({ env: { ...process.env, LC_ALL: 'C.UTF-8' } }); // 글자 설정이 없으면 한글 파일 이름이 download 로 바뀐다

async function open(url = APP, { w = 1440, h = 900, ctx, still = true } = {}) {
  const c = ctx || await browser.newContext({ viewport: { width: w, height: h }, acceptDownloads: true, reducedMotion: still ? 'reduce' : 'no-preference' }), p = await c.newPage();
  p.setDefaultTimeout(6000); p.errors = []; p.requests = [];
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') p.errors.push(m.text()); }); p.on('pageerror', (e) => p.errors.push(String(e.stack)));
  p.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) p.requests.push(r.url()); });
  await p.goto(url); await p.waitForSelector('#app > *'); return p;
}
const clean = (p) => { assert.deepEqual(p.errors, []); assert.deepEqual(p.requests, []); };
const noOverflow = async (p, what) => { const o = await p.evaluate(() => { const W = innerWidth, bad = []; if (document.documentElement.scrollWidth > W) bad.push('page ' + document.documentElement.scrollWidth); for (const b of document.querySelectorAll('button,h1,h2,label')) { const r = b.getBoundingClientRect(); if (r.width && !b.closest('.world,.toc') && (r.right > W + 1 || r.left < -1)) bad.push(b.className + ' ' + b.textContent.slice(0, 20)); if (r.width && b.scrollWidth > b.clientWidth + 2 && b.tagName === 'BUTTON' && getComputedStyle(b).overflow !== 'visible') bad.push('cut ' + b.textContent.slice(0, 20)); } return bad; }); assert.deepEqual(o, [], what); };
const count = async (p, sel, n) => { for (let i = 0; i < 40 && await p.locator(sel).count() !== n; i++) await p.waitForTimeout(25); assert.equal(await p.locator(sel).count(), n, sel); };
const shot = (p, n) => shots && p.screenshot({ path: join(shots, n + '.png') });
async function download(p, click) { const [d] = await Promise.all([p.waitForEvent('download'), click()]); const f = join(tmp, Math.random().toString(36).slice(2) + '-' + d.suggestedFilename()); await d.saveAs(f); return { file: f, name: d.suggestedFilename(), text: readFileSync(f, 'utf8') }; }

// 보기 쉬운 이름들
const nd = (p, t) => p.locator('.nd', { hasText: t }).first(), node = (id) => `.nd[data-id="${id}"]`;
const mid = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const drag = async (p, a, b, up = true) => { await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 5 }); await p.mouse.move(...b, { steps: 5 }); if (up) await p.mouse.up(); };
const saved = (p, i = 0) => p.evaluate((n) => Object.keys(localStorage).filter((k) => k.startsWith('hnflow.doc.')).map((k) => JSON.parse(localStorage.getItem(k))).sort((a, b) => b.edited.localeCompare(a.edited))[n], i);
const settle = (p) => p.waitForTimeout(650);
const copyOf = async (p, id) => { await p.click(`[data-doc=${id}] .acts .btn`); await p.waitForSelector('.editor'); };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

const scenes = {
  async '빈 판에서 그리기'() {
    const p = await open(); assert.match(await p.title(), /^HackNyang /); await p.click('text=새 흐름'); await p.waitForSelector('.hint'); await shot(p, 'empty'); await p.click('text=첫 단계 놓기'); await p.keyboard.type('신청서 쓰기'); await count(p, '.nd', 1); await count(p, '.hint', 0);
    // + 를 누르면 다음 칸이 이어지고, 종류를 갈림길로 바꾼다
    await p.click('.nd.one .port'); await p.keyboard.type('승인됐나요?'); await p.selectOption('.side-head select', 'branch'); await count(p, '.k-branch.nd', 1); await count(p, '.ln', 1);
    await p.click('text=갈래 더하기'); await p.keyboard.type('서버 만들기'); await count(p, '.ln', 2); await count(p, '.tag', 1); assert.equal(await p.textContent('.tag'), '예');
    // 갈림길의 + 를 끌어 첫 칸에 잇는다
    await drag(p, await mid(nd(p, '승인됐나요?')), await mid(nd(p, '승인됐나요?')), true); await p.hover('.k-branch.nd'); await drag(p, await mid(p.locator('.k-branch .port')), await mid(nd(p, '신청서 쓰기'))); await count(p, '.ln', 3); await count(p, '.tag', 2); await p.keyboard.type('반려'); await settle(p);
    let d = await saved(p); const id = (t) => d.nodes.find((n) => n.title === t).id; assert.deepEqual(d.edges.map((e) => [e.from, e.to, e.label]).sort(), [[id('신청서 쓰기'), id('승인됐나요?'), ''], [id('승인됐나요?'), id('서버 만들기'), '예'], [id('승인됐나요?'), id('신청서 쓰기'), '반려']].sort());
    // 빈 곳으로 끌면 새 칸이 생기고, 빈 곳을 두 번 눌러도 생긴다
    await p.click('.nd >> text=서버 만들기'); const s = await mid(p.locator('.nd.one .port')); await drag(p, s, [s[0] + 40, s[1] + 190]); await p.keyboard.type('접속 주소 보내기'); await count(p, '.nd', 4); await count(p, '.ln', 4);
    const r = await p.locator('.board').boundingBox(); await p.mouse.dblclick(r.x + 60, r.y + r.height - 60); await p.keyboard.type('따로 놓은 칸'); await count(p, '.nd', 5); await shot(p, 'draw');
    // 왼쪽 단추를 끌어다 놓는다
    await drag(p, await mid(p.locator('.tool[data-kind=note]')), [r.x + r.width - 160, r.y + 70]); await count(p, '.k-note.nd', 1); await p.keyboard.type('여기는 메모'); await settle(p); d = await saved(p); assert.equal(d.nodes.find((n) => n.kind === 'note').title, '여기는 메모');
    // 새로 열어도 그대로 있다
    await p.reload(); await count(p, '.nd', 6); await count(p, '.ln', 4); clean(p);
  },
  async '옮기고 되돌리기'() {
    const p = await open(); await copyOf(p, 'ex-onboard'); const at = async () => { await settle(p); const d = await saved(p); return Object.fromEntries(d.nodes.map((n) => [n.id, [n.x, n.y]])); }; const a = nd(p, '출입증 받기'), m = await mid(a), was = JSON.parse(await p.evaluate(() => JSON.stringify(Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith('hnflow.doc.')).flatMap((k) => JSON.parse(localStorage.getItem(k)).nodes.map((n) => [n.id, [n.x, n.y]]))))));
    await drag(p, m, [m[0] + 60, m[1] + 90]); let now = await at(); assert.ok(now.pass[1] > was.pass[1] + 60); assert.equal(now.pass[0] % 20, 0); assert.deepEqual(now.paper, was.paper);
    await p.keyboard.press('Control+z'); assert.deepEqual(await at(), was); await p.keyboard.press('Control+y'); assert.deepEqual(await at(), now); await p.keyboard.press('Control+z');
    // 여러 칸을 골라 함께 옮긴다
    await p.keyboard.press('Control+a'); assert.match(await p.textContent('.side h2'), /칸 11개/); await p.keyboard.press('ArrowRight'); now = await at(); for (const k in was) assert.equal(now[k][0], was[k][0] + 20); await p.keyboard.press('Control+z');
    const r = await p.locator('.board').boundingBox(); await p.keyboard.press('Escape'); await p.keyboard.down('Shift'); const e = await mid(nd(p, '근로계약서')); await drag(p, [r.x + 15, r.y + 15], [e[0], e[1] + 5]); await p.keyboard.up('Shift'); assert.match(await p.textContent('.side h2'), /칸 3개/);
    // 복사, 붙이기, 하나 더, 지우기
    await p.keyboard.press('Control+c'); await p.keyboard.press('Control+v'); await count(p, '.nd', 14); await count(p, '.ln', 13); await p.keyboard.press('Delete'); await count(p, '.nd', 11); await p.click('.toast button'); await count(p, '.nd', 14); await p.keyboard.press('Control+z'); await count(p, '.nd', 11);
    // 가운데 칸을 지우면 앞뒤가 이어진다
    await nd(p, '근로계약서').click(); await p.keyboard.press('Delete'); await settle(p); const d = await saved(p); assert.ok(d.edges.some((x) => x.from === 'pass' && x.to === 'laptop')); await p.click('text=정리'); await count(p, '.nd', 10); clean(p);
  },
  async '선과 구역 고치기'() {
    const p = await open(); await copyOf(p, 'ex-checkup'); const [x, y] = await mid(p.locator('.tag >> text=있음')); await p.mouse.click(x, y); await p.fill('#e-label', '문제 있음'); assert.equal(await p.locator('.tag.sel').textContent(), '문제 있음');
    await p.click('text=사이에 단계 넣기'); await p.keyboard.type('팀장에게 알리기'); await settle(p); let d = await saved(p); const n = d.nodes.find((k) => k.title === '팀장에게 알리기'); assert.ok(d.edges.some((e) => e.from === 'odd' && e.to === n.id && e.label === '문제 있음') && d.edges.some((e) => e.from === n.id && e.to === 'fix'));
    // 갈래가 가는 곳을 목록에서 바꾸고, 지운다
    await nd(p, '이상한 점이').click(); await count(p, '.ways-edit > div', 2); await p.locator('.ways-edit select').first().selectOption('report'); await p.locator('.ways-edit [aria-label="갈래 지우기"]').last().click(); await count(p, '.ways-edit > div', 1); await settle(p); d = await saved(p); assert.deepEqual(d.edges.filter((e) => e.from === 'odd').map((e) => e.to), ['report']);
    // 고른 칸을 구역으로 묶고, 이름표를 끌면 안의 칸도 움직인다
    await nd(p, '백업부터').click(); await nd(p, '자원과').click({ modifiers: ['Shift'] }); await p.click('text=구역으로 묶기'); await p.keyboard.type('서버실에서'); await count(p, '.area', 1); await settle(p); d = await saved(p); const b0 = d.nodes.find((k) => k.id === 'backup').y, a0 = d.areas[0]; const m = await mid(p.locator('.area-name')); await drag(p, m, [m[0], m[1] + 80]); await settle(p); d = await saved(p); assert.ok(d.nodes.find((k) => k.id === 'backup').y > b0 + 40); assert.equal(d.nodes.find((k) => k.id === 'backup').y - b0, d.areas[0].y - a0.y);
    const g = await mid(p.locator('.grip')); await drag(p, g, [g[0] + 60, g[1] + 40]); await settle(p); d = await saved(p); assert.ok(d.areas[0].w > a0.w && d.areas[0].h > a0.h); await shot(p, 'area'); await p.keyboard.press('Delete'); await count(p, '.area', 0); await p.keyboard.press('Control+z'); await count(p, '.area', 1); clean(p);
  },
  async '칸에 내용 넣기'() {
    const p = await open(); await p.click('text=새 흐름'); await p.click('text=첫 단계 놓기'); await p.keyboard.type('설치하기'); await p.fill('#n-sub', 'IT팀');
    await p.click('.adds button:has-text("지시사항")'); await p.keyboard.type('**꼭** 전원을 연결하세요'); await p.keyboard.press('Enter'); await p.keyboard.type('- 하나');
    await p.click('.adds button:has-text("유튜브")'); await p.keyboard.type('javascript:alert(1)'); assert.match(await p.textContent('.say.bad'), /주소만/); const u = p.locator('[aria-label="주소"]'); await u.fill('https://www.youtube.com/watch?v=Dlfjq4fXEl8'); assert.match(await p.textContent('.say'), /영상으로/); await p.fill('[aria-label="보여 줄 이름"]', '설치 영상');
    await p.click('.adds button:has-text("할 일")'); await p.keyboard.type('파일 받기'); await p.keyboard.press('Enter'); await p.keyboard.type('다시 켜기'); await count(p, '.task', 2); await p.locator('[aria-label="기한"]').first().fill('D+2'); await p.locator('[aria-label="담당"]').first().fill('본인'); await p.locator('[aria-label="기한"]').last().fill('내일'); await p.locator('[aria-label="기한"]').last().blur(); assert.match(await p.textContent('.toast'), /D-3/);
    await p.click('.adds button:has-text("문서")'); await p.fill('[aria-label="문서 제목"]', '설치 안내문'); await p.click('text=문서 쓰기'); await p.keyboard.type('# 큰 제목\n<img src=x onerror=alert(1)>\n본문'); await p.waitForSelector('.write .paper h3'); await shot(p, 'write'); await p.click('text=다 썼습니다');
    await p.click('.adds button:has-text("확인 문제")'); await p.keyboard.type('먼저 할 일은?'); await p.fill('[aria-label="보기 1"]', '전원 연결'); await p.fill('[aria-label="보기 2"]', '바로 끄기'); await p.fill('[aria-label="풀이"]', '전원이 먼저입니다.');
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('.adds button:has-text("파일")')]); await fc.setFiles([{ name: '그림.png', mimeType: 'image/png', buffer: PNG }, { name: '나쁜것.html', mimeType: 'text/html', buffer: Buffer.from('<script>1</script>') }, { name: '설명서.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') }]); await count(p, '.block', 7); assert.match(await p.textContent('.toast'), /나쁜것\.html: 붙일 수 없는/);
    await p.click('.pick-icon'); await p.click('.icons button:has-text("내려받기")'); await p.click('.colors [aria-label="파랑"]'); await settle(p); await shot(p, 'blocks'); const d = await saved(p); assert.deepEqual(d.nodes[0].blocks.map((b) => b.type), ['text', 'link', 'tasks', 'page', 'quiz', 'file', 'file']); assert.equal(d.nodes[0].icon, 'down'); assert.equal(d.nodes[0].color, 'blue'); assert.equal(d.nodes[0].blocks[2].tasks[0].due, 2);
    // 보기로 바꿔 눌러 본다
    await p.click('.seg button:has-text("보기")'); await p.waitForSelector('.pane .rich b'); assert.equal(await p.textContent('.pane .rich b'), '꼭'); assert.equal(await p.getAttribute('a.vid', 'href'), 'https://www.youtube.com/watch?v=Dlfjq4fXEl8'); assert.equal(await p.getAttribute('a.vid', 'rel'), 'noopener noreferrer'); assert.equal(await p.getAttribute('a.vid', 'target'), '_blank');
    await p.waitForSelector('.shot img'); await p.click('.pane button:has-text("설치 안내문")'); assert.equal(await p.textContent('dialog h3'), '큰 제목'); assert.match(await p.textContent('dialog .paper'), /<img src=x/); await p.keyboard.press('Escape'); await p.click('.quiz button:has-text("바로 끄기")'); assert.match(await p.textContent('.why'), /다시 생각/); await p.click('.quiz button:has-text("전원 연결")'); assert.match(await p.textContent('.why'), /전원이 먼저/); await shot(p, 'open-node');
    const pdf = await download(p, () => p.click('.pane button:has-text("설명서.pdf")')); assert.equal(pdf.name, '설명서.pdf'); assert.equal(pdf.text, '%PDF-1.4 test');
    // 내보낸 파일에도 그림과 문서가 들어 있고, 받은 컴퓨터에서 열린다
    await p.click('text=내보내기'); const o = await download(p, () => p.click('[data-out=html]')); const v = await open('file://' + o.file); await v.click('text=처음부터 따라가기'); await v.waitForSelector('.shot img'); assert.equal(await v.evaluate(async () => { const i = document.querySelector('.shot img'); await i.decode(); return i.naturalWidth; }), 1); assert.equal((await download(v, () => v.click('.pane button:has-text("설명서.pdf")'))).text, '%PDF-1.4 test'); clean(v);
    // 고칠 수 있는 파일을 다른 컴퓨터에서 연다
    await p.click('text=내보내기'); const f = await download(p, () => p.click('[data-out=file]')); assert.match(f.name, /\.hnflow$/); const q = await open(); const [c2] = await Promise.all([q.waitForEvent('filechooser'), q.click('text=파일 열기')]); await c2.setFiles(f.file); await q.waitForSelector('.reader'); await q.click('text=처음부터 따라가기'); await q.waitForSelector('.shot img'); await q.reload(); await q.click('text=처음부터 따라가기'); await q.waitForSelector('.shot img'); clean(q); clean(p);
  },
  async '따라가고 기록하기'() {
    const p = await open(); await p.click('[data-doc=ex-onboard] .face'); await p.click('text=처음부터 따라가기'); await p.waitForSelector('.cur'); assert.equal(await p.textContent('.pane h2'), '첫 출근'); await p.keyboard.press('ArrowRight'); await p.waitForSelector('h2:has-text("출입증 받기")');
    await p.fill('#run-name', '새내기'); await p.fill('#run-start', '2026-12-01'); await p.waitForSelector('.late'); assert.match(await p.textContent('.tasks'), /12월 1일\(화\) 지남/); await p.click('.tasks li:first-child label'); assert.match(await p.textContent('.meter'), /가운데 1개 끝남/); assert.match(await p.textContent(node('pass') + ' .ft'), /1\/2/); await p.click('.tasks li:last-child label'); await count(p, node('pass') + '.done', 1);
    for (const t of ['근로계약서', '노트북', '계정', '보안 교육', '어떤 일을']) { await p.click('.follow .main'); await p.waitForSelector(`.pane h2:has-text("${t}")`); } await count(p, '.ln.ink', 6); await p.keyboard.press('ArrowRight'); assert.match(await p.textContent('.pane h2'), /어떤 일을/); // 고르기 전에는 넘어가지 않는다
    await p.click('.ways button:has-text("사무")'); await p.waitForSelector('.pane h2:has-text("업무 시스템")'); await count(p, node('dev') + '.off', 1); await count(p, '#toc-dev', 0); await shot(p, 'follow'); await p.click('.follow >> text=이전'); await p.waitForSelector('.pane h2:has-text("어떤 일을")'); await count(p, '.ways .main', 1);
    // 새로 열어도 남고, 고치기와 보기를 오가도 남는다
    await p.reload(); await p.waitForSelector('.reader'); assert.equal(await p.inputValue('#run-name'), '새내기'); assert.match(await p.textContent('.meter'), /가운데 2개 끝남/);
    await p.click('text=다른 사람 진행 추가'); await p.keyboard.type('둘째'); await p.waitForTimeout(400); assert.match(await p.textContent('.meter'), /가운데 0개 끝남/); await p.selectOption('.who select', { label: '새내기' }); assert.match(await p.textContent('.meter'), /가운데 2개 끝남/); await p.click('text=이 진행 지우기'); await p.click('dialog .danger'); assert.equal(await p.inputValue('#run-name'), '둘째'); clean(p);
  },
  async '점이 선을 따라 움직이기'() {
    const p = await open(APP, { still: false }); await p.click('[data-doc=ex-rollout] .face'); await p.click('text=쭉 보기'); await p.waitForSelector('.dot:not([hidden])'); const a = await mid(p.locator('.dot')); await p.waitForTimeout(180); const b = await p.locator('.dot').isVisible() ? await mid(p.locator('.dot')) : [0, 0]; assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 4); await shot(p, 'moving');
    await p.waitForSelector('.ways', { timeout: 9000 }); await p.waitForTimeout(200); assert.match(await p.textContent('.pane h2'), /회사 컴퓨터인가요/); await p.waitForTimeout(1800); assert.match(await p.textContent('.follow'), /쭉 보기/); await p.click('.ways button:has-text("개인")'); await p.waitForSelector('.pane h2:has-text("웹 버전")'); await count(p, '.inkrun', 0);
    // 움직이는 도중에 다른 칸을 눌러도 꼬이지 않는다
    await p.click('.follow .main'); await nd(p, '첫 업무').click(); await p.waitForTimeout(1300); assert.match(await p.textContent('.pane h2'), /첫 업무/); await count(p, '.nd.cur', 1); clean(p);
  },
  async '확대와 화면 옮기기'() {
    const p = await open(); await p.click('[data-doc=ex-breach] .face'); const z = async () => parseInt(await p.textContent('.pct'), 10), z0 = await z(), r = await p.locator('.board').boundingBox(), c = await mid(nd(p, '증거 남기기')); await p.mouse.move(...c); await p.mouse.wheel(0, -240); await p.waitForTimeout(80); assert.ok(await z() > z0); const d = await mid(nd(p, '증거 남기기')); assert.ok(Math.hypot(c[0] - d[0], c[1] - d[1]) < 3, '가리킨 곳이 제자리에 있다');
    await drag(p, [r.x + r.width - 30, r.y + 30], [r.x + r.width - 130, r.y + 90]); const e = await mid(nd(p, '증거 남기기')); assert.ok(Math.abs(e[0] - d[0] + 100) < 3 && Math.abs(e[1] - d[1] - 60) < 3); await p.click('[aria-label="한눈에 보기"]'); await p.waitForTimeout(80); assert.equal(await z(), z0);
    for (const el of await p.locator('.nd').all()) { const b = await el.boundingBox(); assert.ok(b.x >= r.x && b.x + b.width <= r.x + r.width && b.y >= r.y && b.y + b.height <= r.y + r.height); } for (let i = 0; i < 20; i++) await p.click('[aria-label="크게"]'); assert.equal(await z(), 250); clean(p);
  },
  async '목록에서 여러 개 다루기'() {
    const p = await open(); await count(p, '.none-yet', 1); await count(p, '.shelf >> nth=1 >> .flow', 6); for (const id of ['ex-rollout', 'ex-outage']) { await copyOf(p, id); await p.fill('#d-folder', id === 'ex-outage' ? '운영' : '배포'); await settle(p); await p.click('.logo'); } await count(p, '.acts.mine', 2); await count(p, '.tabs button', 3); await p.click('.tabs >> text=운영'); await count(p, '.acts.mine', 1); await p.click('.tabs >> text=모두');
    await p.click('[aria-label="서비스 장애 대응 복사본 만들기"]'); await count(p, '.acts.mine', 3); await shot(p, 'home'); await p.click('[aria-label="서비스 장애 대응 복사본 지우기"]'); await p.click('dialog >> text=그만두기'); await count(p, '.acts.mine', 3); await p.click('[aria-label="서비스 장애 대응 복사본 지우기"]'); await p.click('dialog .danger'); await count(p, '.acts.mine', 2);
    // 글로 적어 만들기
    await p.click('text=글로 적어 만들기'); assert.match(await p.textContent('.look .say'), /갈림길 1곳/); await shot(p, 'typed'); await p.fill('.typed textarea', '제목: 휴가 신청\n신청하기\n? 승인됐나요\n예 = 끝\n아니요 = 신청하기'); await p.waitForTimeout(250); await p.click('text=이대로 만들기'); await count(p, '.nd', 3); await count(p, '.ln', 3); assert.equal(await p.textContent('.dt'), '휴가 신청'); await p.goBack(); await p.waitForSelector('.home'); await count(p, '.acts.mine', 3); clean(p);
  },
  async '내보내기와 기록 빼기'() {
    const p = await open(); await p.click('[data-doc=ex-onboard] .face'); await nd(p, '출입증').click(); await p.click('.tasks li:first-child label'); await p.fill('#run-name', '홍길동'); await p.waitForTimeout(400); await p.click('text=내보내기'); assert.equal(await p.isChecked('#with-run'), false); await shot(p, 'export'); const a = await download(p, () => p.click('[data-out=html]')); assert.equal(a.name, '신입사원 첫 주 할 일.html'); assert.ok(!a.text.includes('홍길동')); assert.ok(a.text.length < 9e5, '크기 ' + a.text.length);
    await p.click('text=내보내기'); await p.check('#with-run'); const b = await download(p, () => p.click('[data-out=html]')); assert.ok(b.text.includes('홍길동')); const v = await open('file://' + b.file); assert.equal(await v.inputValue('#run-name'), '홍길동'); assert.match(await v.textContent('.meter'), /1개 끝남/); await count(v, '.seg', 0); clean(v);
    const w = await open('file://' + a.file); assert.equal(await w.title(), '신입사원 첫 주 할 일'); assert.equal(await w.inputValue('#run-name'), ''); await w.click('text=처음부터 따라가기'); await w.click('.follow .main'); await w.click('.tasks li:first-child label'); await w.reload(); assert.match(await w.textContent('.meter'), /1개 끝남/); await shot(w, 'viewer'); clean(w);
    await p.click('text=내보내기'); const [g] = await Promise.all([p.waitForEvent('download'), p.click('[data-out=png]')]); const f = join(tmp, 'a.png'); await g.saveAs(f); const im = readFileSync(f); assert.equal(im.subarray(1, 4).toString(), 'PNG'); assert.ok(im.readUInt32BE(16) > 1200); if (shots) writeFileSync(join(shots, 'export-png.png'), im);
    await p.evaluate(() => { self.print = () => { self.printed = document.querySelector('.print').innerText; dispatchEvent(new Event('afterprint')); }; }); await p.click('text=내보내기'); await p.click('[data-out=print]'); assert.match(await p.evaluate(() => self.printed), /홍길동[\s\S]*신분증 보여 주기/); await count(p, '.print', 0); clean(p);
  },
  async '남이 만든 나쁜 파일'() {
    const X = '<img src=x onerror="self.HACK=1"><script>self.HACK=1</script>', bad = { format: 'hacknyang-flow', v: 2, title: '</title>' + X, summary: X, folder: X, nodes: [{ id: 'a', title: X, sub: X, icon: '"><script>', color: 'red;}', blocks: [{ type: 'text', text: X + '\n# ' + X + '\n**' + X + '** `' + X + '` javascript:alert(1) https://good.kr/"onmouseover="self.HACK=1' }, { type: 'link', title: X, url: 'javascript:self.HACK=1' }, { type: 'link', title: 'data', url: 'data:text/html,' + X }, { type: 'page', title: X, text: X }, { type: 'tasks', tasks: [{ text: X, who: X }] }, { type: 'quiz', q: X, options: [X, X], answer: 9 }, { type: 'file', name: 'x.svg', file: 'f' }, { type: 'file', name: X + '.png', file: 'f' }] }, { id: 'b', kind: 'branch', title: X }, { id: 'n', kind: 'note', title: X }], edges: [{ from: 'a', to: 'b', label: X }], areas: [{ title: X, w: 300, h: 200 }], files: { f: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="self.HACK=1"/>').toString('base64') } };
    const file = join(tmp, 'bad.hnflow'); writeFileSync(file, JSON.stringify(bad)); const p = await open(), [c] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=파일 열기')]); await c.setFiles(file); await p.waitForSelector('.reader'); await p.locator('.nd').first().click(); await p.waitForSelector('.blocks'); await p.waitForTimeout(200);
    const look = (q) => q.evaluate(() => ({ hack: self.HACK, imgs: document.querySelectorAll('img[onerror],script[src],#app script,iframe,object,embed').length, links: [...document.querySelectorAll('a')].map((a) => a.protocol), on: [...document.querySelectorAll('#app *')].filter((e) => [...e.attributes].some((a) => /^on/.test(a.name))).length })); const ok = (r) => { assert.equal(r.hack, undefined); assert.equal(r.imgs, 0); assert.equal(r.on, 0); assert.ok(r.links.every((l) => /^https?:$/.test(l)), String(r.links)); }; ok(await look(p)); await p.click('.pane .card.go'); ok(await look(p)); await p.keyboard.press('Escape');
    await p.click('.seg button:has-text("고치기")'); await p.waitForSelector('.block'); ok(await look(p)); await p.click('text=내보내기'); const d = await download(p, () => p.click('[data-out=html]')), v = await open('file://' + d.file); await v.locator('.nd').first().click(); await v.waitForSelector('.blocks'); ok(await look(v)); await p.click('.logo'); ok(await look(p));
    // 읽지 못하는 파일은 까닭을 말한다
    for (const [t, re] of [['{"a":1}', /업무 흐름 파일이 아닙니다/], ['엉망', /읽을 수 없습니다/], ['{"format":"hacknyang-flow","v":9}', /더 새로운 버전/]]) { writeFileSync(file, t); const [c2] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=파일 열기')]); await c2.setFiles(file); await p.waitForSelector('dialog'); assert.match(await p.textContent('dialog'), re); await p.keyboard.press('Escape'); await count(p, 'dialog', 0); } assert.deepEqual(p.requests, []);
  },
  async '화면 크기마다'() {
    for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 768], [390, 844]]) { const p = await open(APP, { w, h }); await noOverflow(p, `목록 ${w}`); await p.click('[data-doc=ex-outage] .face'); await p.waitForSelector('.reader'); await noOverflow(p, `보기 ${w}`); if (w < 1120) { await p.waitForTimeout(300); assert.equal(await p.evaluate(() => { const t = document.querySelector('.toc-btn').getBoundingClientRect(); return [...document.querySelectorAll('.nd')].filter((n) => { const r = n.getBoundingClientRect(); return r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top; }).length; }), 0, `차례 단추가 칸을 가린다 ${w}`); await p.click('.toc-btn'); await p.waitForTimeout(260); await shot(p, `toc-${w}`); await p.click('#toc-cause'); } else await p.click('#toc-cause'); await p.waitForSelector('.ways'); await noOverflow(p, `갈림길 ${w}`); await shot(p, `read-${w}`); await p.click('header >> text=가져와서 고치기', { force: true }).catch(() => p.click('header .btn:not(.main)')); await p.waitForSelector('.editor'); await noOverflow(p, `고치기 ${w}`); await p.locator('.nd').nth(1).click(); await p.waitForSelector('#n-title'); await noOverflow(p, `칸 고치기 ${w}`); await shot(p, `edit-${w}`); await p.click('header .main'); await noOverflow(p, `내보내기 ${w}`); clean(p); await p.context().close(); }
  },
  async '키보드로 쓰기'() {
    const p = await open(); await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); assert.equal(await p.evaluate(() => document.activeElement.textContent), '새 흐름'); await p.click('[data-doc=ex-checkup] .face'); await p.locator(node('backup')).focus(); await p.keyboard.press('Enter'); await p.waitForSelector('.pane h2:has-text("백업부터")'); assert.equal(await p.evaluate(() => document.activeElement.dataset.id), 'backup'); await p.keyboard.press('ArrowRight'); await p.waitForSelector('.pane h2:has-text("자원과")'); await p.keyboard.press('Escape'); await p.waitForSelector('.intro');
    const bad = await p.evaluate(() => [...document.querySelectorAll('button,input,select,textarea')].filter((e) => !(e.textContent.trim() || e.getAttribute('aria-label') || document.querySelector(`label[for="${e.id}"]`) || e.closest('label'))).length); assert.equal(bad, 0); clean(p);
  },
  async '가벼움'() {
    const p = await open(APP, { still: false }), cdp = await p.context().newCDPSession(p); await cdp.send('Performance.enable'); const m = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value])), use = async (ms, go) => { const a = await m(), t = Date.now(); await go?.(); await p.waitForTimeout(ms); const b = await m(); return Math.round(((b.TaskDuration - a.TaskDuration) * 1e5) / (Date.now() - t)); };
    await p.click('[data-doc=ex-breach] .face'); await p.waitForTimeout(600); const idle = await use(2000), play = await use(4000, () => p.click('text=쭉 보기')); await p.goto(APP); await p.reload();
    // 200칸짜리 흐름에서 칸 하나를 끌 때
    const big = { format: 'hacknyang-flow', v: 2, title: '큰 흐름', nodes: Array.from({ length: 200 }, (_, i) => ({ id: 'n' + i, title: '단계 ' + i, x: 200 + (i % 20) * 320, y: 100 + Math.floor(i / 20) * 180, blocks: [{ type: 'text', text: '설명' }] })), edges: Array.from({ length: 199 }, (_, i) => ({ from: 'n' + i, to: 'n' + (i + 1) })) }, f = join(tmp, 'big.hnflow'); writeFileSync(f, JSON.stringify(big)); const [c] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=파일 열기')]); await c.setFiles(f); await p.waitForSelector('.reader'); await p.click('.seg button:has-text("고치기")'); await p.waitForSelector('.editor'); const s = await mid(p.locator(node('n105'))); await p.mouse.move(...s); await p.mouse.down(); const t = Date.now(); for (let i = 1; i <= 40; i++) await p.mouse.move(s[0] + i * 3, s[1] + i * 2); const each = (Date.now() - t) / 40; await p.mouse.up(); await p.locator('#n-title').click(); const t2 = Date.now(); await p.keyboard.type('글자를 친다 열두자'); const typing = (Date.now() - t2) / 10, mem = (await m()).JSHeapUsedSize / 1048576;
    console.log(`   쉬는 동안 ${idle}%, 쭉 보는 동안 ${play}% (코어 하나 기준), 200칸: 끌기 한 번 ${each.toFixed(0)}ms, 글자 하나 ${typing.toFixed(0)}ms, 메모리 ${mem.toFixed(1)}MB`); assert.ok(idle <= 6, '쉬는 동안 ' + idle); assert.ok(play < 45, '쭉 보기 ' + play); assert.ok(each < 40 && typing < 120, `${each} ${typing}`); clean(p);
  },
};

const want = process.argv.slice(2), run = Object.entries(scenes).filter(([n]) => !want.length || want.some((x) => n.includes(x)));
const one = async ([n, f]) => { try { await f(); return [n]; } catch (e) { return [n, e]; } };
const t0 = Date.now(), res = await Promise.all(run.filter(([n]) => n !== '가벼움').map(one)); for (const r of run.filter(([n]) => n === '가벼움')) res.push(await one(r)); // 재는 장면은 혼자 돌린다
await browser.close(); let bad = 0;
for (const [n, e] of res) { if (e) bad++; console.log((e ? 'FAIL ' : 'ok   ') + n + (e ? '\n     ' + String(e.stack || e).split('\n').slice(0, 9).join('\n     ') : '')); }
console.log(`${res.length - bad} / ${res.length} 통과, ${((Date.now() - t0) / 1000).toFixed(1)}초`); process.exit(bad ? 1 : 0);
