// 묶은 파일을 진짜 브라우저로 눌러 본다. 장면마다 따로 열어 한꺼번에 돌린다.
// 쓰는 법: node tests/e2e/run.mjs [장면 이름...]  BROWSER=firefox 도 된다. 느린 컴퓨터에서는 AT_ONCE=4 처럼 한꺼번에 돌릴 수를 줄인다
import { AsyncLocalStorage } from 'node:async_hooks';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
const pw = createRequire(import.meta.url)('playwright');
const APP = 'file://' + new URL('../../dist/guide.html', import.meta.url).pathname, tmp = mkdtempSync(join(tmpdir(), 'wfc-')), shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const browser = await pw[process.env.BROWSER || 'chromium'].launch({ env: { ...process.env, LC_ALL: 'C.UTF-8' } }); // 글자 설정이 없으면 한글 파일 이름이 download 로 바뀐다

// Firefox 가 제 안에서 일의 차례를 바꿨다고 알리는 말이다. Firefox 163 에서 고쳤다(bugzilla.mozilla.org 2093538). 이 말 하나만 넘긴다
const theirs = (s) => process.env.BROWSER === 'firefox' && s.includes('The execution of microtasks on this page was reordered to avoid unsafe execution');
const sceneContexts = new AsyncLocalStorage();
async function open(url = APP, { w = 1440, h = 900, ctx, still = true } = {}) {
  const c = ctx || await browser.newContext({ viewport: { width: w, height: h }, acceptDownloads: true, reducedMotion: still ? 'reduce' : 'no-preference' }), p = await c.newPage();
  sceneContexts.getStore().add(c);
  p.setDefaultTimeout(6000); p.on('filechooser', () => {}); /* 듣는 곳이 하나도 없으면 도구가 파일 창 가로채기를 껐다 켠다. 켜지기 전에 누르면 창을 놓친다 */ p.errors = []; p.requests = [];
  p.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !theirs(m.text())) p.errors.push(m.text()); }); p.on('pageerror', (e) => p.errors.push(String(e.stack)));
  p.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) p.requests.push(r.url()); });
  await p.goto(url); await p.waitForSelector('#app > *'); return p;
}
const clean = (p) => { assert.deepEqual(p.errors, []); assert.deepEqual(p.requests, []); };
// WebKit 은 zoom 을 준 종이 안의 자리를 줄이기 전 크기로 알려 줘서 종이는 뺀다
const drawn = (p) => p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))); // 넓이를 바꾸면 화면은 다음에 그릴 때 맞춘다
const noOverflow = async (p, what) => { await drawn(p); const o = await p.evaluate((skip) => { const W = innerWidth, bad = []; if (document.documentElement.scrollWidth > W) bad.push('page ' + document.documentElement.scrollWidth); for (const b of document.querySelectorAll('button,h1,h2,label')) { const r = b.getBoundingClientRect(); if (r.width && !b.closest(skip) && (r.right > W + 1 || r.left < -1)) bad.push(b.className + ' ' + b.textContent.slice(0, 20)); if (r.width && b.scrollWidth > b.clientWidth + 2 && b.tagName === 'BUTTON' && getComputedStyle(b).overflow !== 'visible') bad.push('cut ' + b.textContent.slice(0, 20)); } return bad; }, process.env.BROWSER === 'webkit' ? '.world,.toc,.sheets' : '.world,.toc'); assert.deepEqual(o, [], what); };
const count = async (p, sel, n) => { for (let i = 0; i < 40 && await p.locator(sel).count() !== n; i++) await p.waitForTimeout(25); assert.equal(await p.locator(sel).count(), n, sel); };
const shot = (p, n) => shots && p.screenshot({ path: join(shots, n + '.png') });
async function download(p, click) { const [d] = await Promise.all([p.waitForEvent('download'), click()]); const f = join(tmp, Math.random().toString(36).slice(2) + '-' + d.suggestedFilename()); await d.saveAs(f); return { file: f, name: d.suggestedFilename(), text: readFileSync(f, 'utf8') }; }

// 보기 쉬운 이름들
const nd = (p, t) => p.locator('.nd', { hasText: t }).first(), node = (id) => `.nd[data-id="${id}"]`;
const mid = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const drag = async (p, a, b, up = true) => { await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 5 }); await p.mouse.move(...b, { steps: 5 }); if (up) await p.mouse.up(); };
// 저장소(IndexedDB)에 적힌 것을 곧바로 읽는다
const table = (p, name) => p.evaluate((n) => new Promise((ok, no) => { const r = indexedDB.open('hnflow-docs'); r.onerror = () => no(r.error); r.onsuccess = () => { const q = r.result.transaction(n).objectStore(n).getAll(); q.onsuccess = () => { r.result.close(); ok(q.result); }; }; }), name);
const saved = async (p, i = 0) => (await table(p, 'docs')).map((x) => JSON.parse(x.json)).sort((a, b) => b.edited.localeCompare(a.edited))[i];
const settle = (p) => p.waitForTimeout(650);
const copyOf = async (p, id) => { await p.click(`[data-doc=${id}] .acts .btn`); await p.waitForSelector('.editor'); };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

const flowOf = () => ({ format: 'hacknyang-flow', v: 2, id: 'd-en', title: 'New hire', summary: 'First week', edited: '2026-12-01T00:00:00.000Z', nodes: [{ id: 'a', kind: 'start', title: 'Start', x: 0, y: 0 }, { id: 'b', kind: 'step', title: 'Set up the laptop', sub: 'IT', x: 300, y: 0, blocks: [{ id: 'k', type: 'tasks', tasks: [{ id: 't', text: 'Sign in', who: 'IT', due: 0 }] }, { id: 'x', type: 'text', text: 'Follow the steps.' }] }, { id: 'c', kind: 'branch', title: 'Does it work?', x: 620, y: 0 }, { id: 'd', kind: 'end', title: 'Done', x: 900, y: 0 }], edges: [{ id: 'e', from: 'a', to: 'b' }, { id: 'f', from: 'b', to: 'c' }, { id: 'g', from: 'c', to: 'd', label: 'Yes' }] });
const openDoc = async (p, doc) => { const f = join(tmp, doc.id + '.hnflow'); writeFileSync(f, JSON.stringify(doc)); const [c] = await Promise.all([p.waitForEvent('filechooser'), p.locator('.news button').nth(2).click()]); await c.setFiles(f); await p.waitForSelector('.reader .nd'); };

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
    const p = await open(); await copyOf(p, 'ex-onboard'); const at = async () => { await settle(p); const d = await saved(p); return Object.fromEntries(d.nodes.map((n) => [n.id, [n.x, n.y]])); }; const a = nd(p, '출입증 받기'), m = await mid(a), was = await at();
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
    assert.equal(await p.textContent('.instruction-preview strong, .instruction-preview b'), '꼭');
    assert.equal(await p.textContent('.instruction-preview li'), '하나');
    await shot(p, 'live');
    const raw = await p.inputValue('textarea.auto');
    await p.fill('textarea.auto', '<img src=x onerror=alert(1)>');
    await count(p, '.instruction-preview img', 0);
    assert.match(await p.textContent('.instruction-preview'), /<img src=x/);
    await p.fill('textarea.auto', raw);
    await p.click('.adds button:has-text("유튜브")'); await p.keyboard.type('javascript:alert(1)'); assert.match(await p.textContent('.say.bad'), /주소만/); const u = p.locator('[aria-label="주소"]'); await u.fill('https://www.youtube.com/watch?v=Dlfjq4fXEl8'); assert.match(await p.textContent('.say'), /영상으로/); await p.fill('[aria-label="보여 줄 이름"]', '설치 영상');
    await p.click('.adds button:has-text("할 일")'); await p.keyboard.type('파일 받기'); await p.keyboard.press('Enter'); await p.keyboard.type('다시 켜기'); await count(p, '.task', 2); await p.locator('[aria-label="기한"]').first().fill('D+2'); await p.locator('[aria-label="담당"]').first().fill('본인'); await p.locator('[aria-label="기한"]').last().fill('내일'); await p.locator('[aria-label="기한"]').last().blur(); assert.match(await p.textContent('.task >> nth=1 >> .say.bad'), /D-3/); assert.equal(await p.locator('[aria-label="기한"]').last().inputValue(), '내일', '틀려도 적은 글을 지우지 않는다'); await p.locator('[aria-label="기한"]').last().fill('3일 뒤'); await p.locator('[aria-label="기한"]').last().blur(); assert.equal(await p.locator('[aria-label="기한"]').last().inputValue(), 'D+3'); assert.ok(!(await p.isVisible('.task >> nth=1 >> .say.bad'))); await p.locator('[aria-label="기한"]').last().fill(''); await p.locator('[aria-label="기한"]').last().blur();
    await p.click('.adds button:has-text("문서")'); await p.fill('[aria-label="문서 제목"]', '설치 안내문'); await p.click('text=문서 쓰기'); await p.keyboard.type('# 큰 제목\n<img src=x onerror=alert(1)>\n본문'); await p.waitForSelector('.write .paper h3'); await shot(p, 'write'); await p.click('text=다 썼습니다');
    await p.click('.adds button:has-text("확인 문제")'); await p.keyboard.type('먼저 할 일은?'); await p.fill('[aria-label="보기 1"]', '전원 연결'); await p.fill('[aria-label="보기 2"]', '바로 끄기'); await p.fill('[aria-label="풀이"]', '전원이 먼저입니다.');
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('.adds button:has-text("파일")')]); await fc.setFiles([{ name: '그림.png', mimeType: 'image/png', buffer: PNG }, { name: '나쁜것.html', mimeType: 'text/html', buffer: Buffer.from('<script>1</script>') }, { name: '설명서.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') }]); await count(p, '.block', 7); assert.match(await p.textContent('.toast'), /나쁜것\.html: 붙일 수 없는/);
    await p.click('.pick-icon'); await p.click('.icons button:has-text("내려받기")'); await p.click('.colors [aria-label="파랑"]'); await settle(p); await shot(p, 'blocks'); const d = await saved(p); assert.deepEqual(d.nodes[0].blocks.map((b) => b.type), ['text', 'link', 'tasks', 'page', 'quiz', 'file', 'file']); assert.equal(d.nodes[0].icon, 'down'); assert.equal(d.nodes[0].color, 'blue'); assert.equal(d.nodes[0].blocks[2].tasks[0].due, 2);
    // 보기로 바꿔 눌러 본다
    await p.click('.seg button:has-text("보기")'); await p.waitForSelector('.pane .rich b'); assert.equal(await p.textContent('.pane .rich b'), '꼭'); assert.equal(await p.getAttribute('a.vid', 'href'), 'https://www.youtube.com/watch?v=Dlfjq4fXEl8'); assert.equal(await p.getAttribute('a.vid', 'rel'), 'noopener noreferrer'); assert.equal(await p.getAttribute('a.vid', 'target'), '_blank');
    await p.waitForSelector('.shot img'); await p.click('.pane button:has-text("설치 안내문")'); assert.equal(await p.textContent('dialog h3'), '큰 제목'); assert.match(await p.textContent('dialog .paper'), /<img src=x/); await p.keyboard.press('Escape'); await p.click('.quiz button:has-text("바로 끄기")'); assert.match(await p.textContent('.why'), /다시 생각.*전원이 먼저.*다른 답/); await count(p, '.quiz .right', 0); await p.click('.quiz button:has-text("전원 연결")'); assert.match(await p.textContent('.why'), /전원이 먼저/); await shot(p, 'open-node');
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
  async '날짜를 키보드로 치기'() { // 치는 도중의 값(0002년)이 저장되거나, 화면이 다시 그려져 입력이 끊기지 않는가
    const p = await open(); await p.click('[data-doc=ex-onboard] .face'); await p.fill('#run-start', '2026-05-05'); await settle(p); const start = async () => (await table(p, 'runs')).find((r) => r.id === 'ex-onboard').runs[0].start; assert.equal(await start(), '2026-05-05');
    if (await p.evaluate(() => document.querySelector('#run-start').type) !== 'date') return clean(p); // 날짜 칸이 없는 시험용 브라우저
    const type = async (d) => { await p.locator('#run-start').click({ position: { x: 14, y: 18 } }); await p.keyboard.type(d, { delay: 20 }); }; // 칸의 차례(년월일, 월일년)는 컴퓨터의 지역 설정을 따른다
    const q = await open(); await q.click('[data-doc=ex-onboard] .face'); await q.locator('#run-start').click({ position: { x: 14, y: 18 } }); await q.keyboard.type('20271203', { delay: 20 }); const ymd = await q.inputValue('#run-start') === '2027-12-03';
    await type(ymd ? '20271203' : '12032027'); assert.equal(await p.evaluate(() => document.activeElement.id), 'run-start'); assert.equal(await start(), '2026-05-05'); await p.click('#toc-pass'); await settle(p); assert.ok(await p.locator('.tasks label').count(), '나가려고 누른 단추가 눌렸다'); assert.equal(await start(), '2027-12-03');
    await type(ymd ? '2028' : '06'); await p.keyboard.press('Enter'); await settle(p); assert.equal(await start(), ymd ? '2028-12-03' : '2027-06-03'); clean(p);
  },
  async '점이 선을 따라 움직이기'() {
    const p = await open(APP, { still: false }); await p.click('[data-doc=ex-rollout] .face'); await p.click('text=자동 넘김'); // 점이 사라지기 전에 두 번 재도록 화면 안에서 한 번에 잰다
    const gone = await p.evaluate(async () => { const at = () => { const e = document.querySelector('.dot'); if (e.hidden) return null; const r = e.getBoundingClientRect(); return [r.x, r.y]; }, frame = () => new Promise(requestAnimationFrame); let a, far = 0; for (let i = 0; i < 400 && far <= 4; i++) { await frame(); const b = at(); if (!b) { a = null; continue; } a ||= b; far = Math.hypot(a[0] - b[0], a[1] - b[1]); } return far; }); assert.ok(gone > 4); await shot(p, 'moving');
    await p.waitForSelector('.ways', { timeout: 9000 }); await p.waitForTimeout(200); assert.match(await p.textContent('.pane h2'), /회사 컴퓨터인가요/); await p.waitForTimeout(1800); assert.match(await p.textContent('.follow'), /자동 넘김/); await p.click('.ways button:has-text("개인")'); await p.waitForSelector('.pane h2:has-text("웹 버전")'); await count(p, '.inkrun', 0);
    // 움직이는 도중에 다른 칸을 눌러도 꼬이지 않는다
    await p.click('.follow .main'); await nd(p, '첫 업무').click(); await p.waitForTimeout(1300); assert.match(await p.textContent('.pane h2'), /첫 업무/); await count(p, '.nd.cur', 1); clean(p);
  },
  async '확대와 화면 옮기기'() {
    const p = await open(); await p.click('[data-doc=ex-breach] .face'); const z = async () => parseInt(await p.textContent('.pct'), 10), z0 = await z(), r = await p.locator('.board').boundingBox(), c = await mid(nd(p, '증거 남기기')); await p.mouse.move(...c); await p.mouse.wheel(0, -240); await p.waitForTimeout(80); assert.ok(await z() > z0); const d = await mid(nd(p, '증거 남기기')); assert.ok(Math.hypot(c[0] - d[0], c[1] - d[1]) < 3, '가리킨 곳이 제자리에 있다');
    await drag(p, [r.x + r.width - 30, r.y + 30], [r.x + r.width - 130, r.y + 90]); const e = await mid(nd(p, '증거 남기기')); assert.ok(Math.abs(e[0] - d[0] + 100) < 3 && Math.abs(e[1] - d[1] - 60) < 3); await p.click('[aria-label="한눈에 보기"]'); await p.waitForTimeout(80); assert.equal(await z(), z0);
    for (const el of await p.locator('.nd').all()) { const b = await el.boundingBox(); assert.ok(b.x >= r.x && b.x + b.width <= r.x + r.width && b.y >= r.y && b.y + b.height <= r.y + r.height); } for (let i = 0; i < 20; i++) await p.click('[aria-label="크게"]'); assert.equal(await z(), 250); clean(p);
  },
  async '목록에서 여러 개 다루기'() {
    const p = await open(); await count(p, '.none-yet', 1); await count(p, '.shelf >> nth=1 >> .flow', 6);
    for (const [id, folder] of [['ex-rollout', '배포'], ['ex-outage', '운영']]) {
      await copyOf(p, id);
      const field = p.locator('#d-folder');
      await field.click(); await field.fill(folder); await field.blur();
      assert.equal(await field.inputValue(), folder);
      await p.waitForSelector('.saved:has-text("저장됨")', { state: 'attached' });
      assert.ok((await table(p, 'heads')).some((d) => d.folder === folder), folder);
      await p.click('.logo'); await p.waitForSelector('.home');
    }
    await count(p, '.acts.mine', 2); await count(p, '.tabs button', 3); await p.click('.tabs >> text=운영'); await count(p, '.acts.mine', 1); await p.click('.tabs >> text=모두');
    await p.click('[aria-label="서비스 장애 대응 복사본 만들기"]'); await count(p, '.acts.mine', 3); await shot(p, 'home'); await p.click('[aria-label="서비스 장애 대응 복사본 지우기"]'); await p.click('dialog >> text=그만두기'); await count(p, '.acts.mine', 3); await p.click('[aria-label="서비스 장애 대응 복사본 지우기"]'); await p.click('dialog .danger'); await count(p, '.acts.mine', 2);
    // 글로 적어 만들기
    await p.click('text=글로 적어 만들기'); assert.match(await p.textContent('.look .say'), /갈림길 1곳/); await shot(p, 'typed'); await p.fill('.typed textarea', '제목: 휴가 신청\n신청하기\n? 승인됐나요\n예 = 끝\n아니요 = 신청하기'); await p.waitForTimeout(250); await p.click('text=이대로 만들기'); await count(p, '.nd', 3); await count(p, '.ln', 3); assert.equal(await p.textContent('.dt'), '휴가 신청'); await p.goBack(); await p.waitForSelector('.home'); await count(p, '.acts.mine', 3); clean(p);
  },
  async '내보내기와 기록 빼기'() {
    const p = await open(); await p.click('[data-doc=ex-onboard] .face'); await nd(p, '출입증').click(); await p.click('.tasks li:first-child label'); await p.fill('#run-name', '홍길동'); await p.waitForTimeout(400); await p.click('text=내보내기'); assert.equal(await p.isChecked('#with-run'), false); await shot(p, 'export'); const a = await download(p, () => p.click('[data-out=html]')); assert.equal(a.name, '신입사원 첫 주 할 일.html'); assert.ok(!a.text.includes('홍길동')); assert.ok(a.text.length < 9e5, '크기 ' + a.text.length);
    await p.click('text=내보내기'); await p.check('#with-run'); const b = await download(p, () => p.click('[data-out=html]')); assert.ok(b.text.includes('홍길동')); const v = await open('file://' + b.file); assert.equal(await v.inputValue('#run-name'), '홍길동'); assert.match(await v.textContent('.meter'), /1개 끝남/); await count(v, '.seg', 0); clean(v);
    const w = await open('file://' + a.file); assert.equal(await w.title(), '신입사원 첫 주 할 일'); assert.equal(await w.inputValue('#run-name'), ''); await w.click('text=처음부터 따라가기'); await w.click('.follow .main'); await w.click('.tasks li:first-child label'); await w.reload(); assert.match(await w.textContent('.meter'), /1개 끝남/); await shot(w, 'viewer'); clean(w);
    await p.click('text=내보내기'); const [g] = await Promise.all([p.waitForEvent('download'), p.click('[data-out=png]')]); const f = join(tmp, 'a.png'); await g.saveAs(f); const im = readFileSync(f); assert.equal(im.subarray(1, 4).toString(), 'PNG'); assert.ok(im.readUInt32BE(16) > 1200); if (shots) writeFileSync(join(shots, 'export-png.png'), im);
    await p.evaluate(() => { self.print = () => { self.printed = document.querySelector('.sheets').innerText; dispatchEvent(new Event('afterprint')); }; });
    for (const include of [false, true]) {
      await p.click('text=내보내기');
      await count(p, '[data-out=print]', 0);
      if (include) await p.check('#with-run');
      await p.click('[data-out=guide]');
      await p.waitForSelector('[data-guide=' + (include ? 'list' : 'manual') + '][aria-pressed=true]');
      await p.click('[data-guide=list]');
      await p.waitForSelector('.c-row');
      if (include) await shot(p, 'checklist');
      await p.click('.guide-bar .main');
      const paper = await p.evaluate(() => self.printed);
      assert.match(paper, /신분증 보여 주기/);
      assert.equal(paper.includes('홍길동'), include);
      assert.equal(paper.includes('✓'), include);
      await p.click('[data-guide=summary]');
      await p.waitForSelector('.s-cols');
      assert.doesNotMatch(await p.textContent('.sheets'), /홍길동/);
      await p.keyboard.press('Escape');
    }
    clean(p);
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
    // 가장 좁은 화면에서 글자를 가장 크게 해도 단추가 넘치거나 겹치지 않는다
    const x = await open(APP, { w: 360, h: 740 }); await x.click('text=보기 설정'); await x.locator('input[name=look-size]').last().check({ force: true }); await x.keyboard.press('Escape'); await noOverflow(x, '아주 크게 첫 화면'); await copyOf(x, 'ex-onboard'); await noOverflow(x, '아주 크게 고치기'); const box = await x.locator('.bar button:visible').evaluateAll((l) => l.map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; }).sort((a, b) => a[0] - b[0])); for (let i = 1; i < box.length; i++) assert.ok(box[i][0] >= box[i - 1][1] - 1, JSON.stringify(box)); await shot(x, 'edit-360-xl'); clean(x);
  },
  async '키보드로 쓰기'() {
    const p = await open(); for (let i = 0; i < (process.env.BROWSER === 'firefox' ? 3 : 2); i++) await p.keyboard.press('Tab'); assert.equal(await p.evaluate(() => document.activeElement.textContent), '새 흐름'); /* Firefox 는 굴러가는 자리에도 한 번 선다 */ await p.click('[data-doc=ex-checkup] .face'); await p.locator(node('backup')).focus(); await p.keyboard.press('Enter'); await p.waitForSelector('.pane h2:has-text("백업부터")'); assert.equal(await p.evaluate(() => document.activeElement.dataset.id), 'backup'); await p.keyboard.press('ArrowRight'); await p.waitForSelector('.pane h2:has-text("자원과")'); await p.keyboard.press('Escape'); await p.waitForSelector('.intro');
    const bad = await p.evaluate(() => [...document.querySelectorAll('button,input,select,textarea')].filter((e) => !(e.textContent.trim() || e.getAttribute('aria-label') || document.querySelector(`label[for="${e.id}"]`) || e.closest('label'))).length); assert.equal(bad, 0); clean(p);
  },
  async '밝기와 글자 크기, 말 바꾸기'() {
    const p = await open(APP, { w: 360, h: 740 }); await p.click('[data-doc=ex-onboard] .face'); await p.click('[aria-label="더 보기"]'); await p.click('.menu >> text=보기 설정'); await p.click('dialog >> text=어둡게'); assert.equal(await p.getAttribute('html', 'data-theme'), 'dark'); const size = () => p.evaluate(() => [parseFloat(getComputedStyle(document.querySelector('.toc-btn')).fontSize), parseFloat(getComputedStyle(document.querySelector('.nd b')).fontSize)]), [a, b] = await size(); await p.click('dialog >> text=아주 크게'); const [c, d] = await size(); assert.ok(c > a * 1.4 && d === b, '판 안의 글자는 배율로만 커진다'); await noOverflow(p, '아주 크게 360'); await p.keyboard.press('Escape'); await p.click('.follow .main'); await p.click('.follow .main'); await p.waitForSelector('.pane h2'); await noOverflow(p, '따라가기 아주 크게 360'); await shot(p, 'dark-360');
    await p.reload(); assert.equal(await p.getAttribute('html', 'data-theme'), 'dark'); await p.click('.logo'); await p.click('.home-tools >> text=보기 설정'); await p.click('dialog >> text=English'); await p.waitForSelector('h1:has-text("Workflows")'); assert.equal(await p.getAttribute('html', 'lang'), 'en'); await noOverflow(p, '영어 360'); clean(p);
  },
  async '막힘과 오답에서 이어서 하기'() {
    const p = await open(), d = flowOf();
    d.id = 'd-class';
    d.nodes[1].blocks.push({ type: 'quiz', id: 'q', q: 'Which account?', options: ['Shared', 'Mine'], answer: 1, why: 'Use your own account.' });
    await openDoc(p, d);
    await p.click('#toc-b');
    await p.click('.tasks label');
    await p.click('.quiz button:first-of-type');
    await p.click('.stuck button');
    await p.fill('.stuck textarea', 'Missing account');
    await p.click('text=적어 두기');
    await settle(p);
    await p.reload();
    await p.click('text=막힌 단계로 돌아가기');
    assert.equal(await p.inputValue('.stuck textarea'), 'Missing account');
    await p.click('text=풀렸어요');
    await settle(p);
    await p.reload();
    await p.click('text=오답 다시 풀기');
    assert.match(await p.textContent('.why'), /Use your own account/);
    await p.click('.quiz button:last-of-type');
    await count(p, '.quiz .right', 1);
    await count(p, '.quiz .wrong', 0);
    await settle(p);
    await p.reload();
    await p.waitForSelector('.intro');
    assert.doesNotMatch(await p.textContent('.intro'), /오답 다시 풀기|막힌 단계로/);
    clean(p);
  },
  async '발표 다시 시작과 진행 분리'() {
    const p = await open();
    await p.click('[data-doc=ex-onboard] .face');
    await p.click('header >> text=발표');
    await p.locator('.present [data-id=pass]').click();
    await p.locator('.present .tasks label').first().click();
    await p.setViewportSize({ width: 360, height: 740 });
    await noOverflow(p, '발표를 다시 시작');
    assert.ok(await p.locator('.show-r button').evaluateAll((buttons) => buttons.every((b) => b.scrollWidth <= b.clientWidth + 1)));
    await shot(p, 'present-phone');
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.click('.show-r >> text=처음부터');
    await p.locator('.present [data-id=pass]').click();
    await count(p, '.present .tasks input:checked', 0);
    await p.keyboard.press('Escape');
    await settle(p);
    assert.equal((await table(p, 'runs')).flatMap((r) => r.runs).length, 0);
    clean(p);
  },
  async '0.2 저장소 옮기기와 v2 재저장'() {
    const p = await open(), doc = flowOf();
    doc.id = 'd-old';
    await p.evaluate((d) => {
      localStorage.setItem('hnflow.doc.' + d.id, JSON.stringify(d));
      localStorage.setItem('hnflow.runs.' + d.id, JSON.stringify([{ id: 'r-old', name: 'Old', done: { t: d.edited }, seen: { b: d.edited } }]));
    }, doc);
    await p.reload();
    await p.click('[data-doc=d-old] .face');
    await p.click('#toc-b');
    assert.equal(await p.inputValue('#run-name'), 'Old');
    await count(p, '.tasks input:checked', 1);
    assert.equal(await p.evaluate(() => localStorage.getItem('hnflow.doc.d-old')), null);
    await p.click('text=내보내기');
    await p.check('#with-run');
    const out = JSON.parse((await download(p, () => p.click('[data-out=file]'))).text);
    assert.equal(out.v, 2);
    assert.equal(out.run.done.t, doc.edited);
    assert.equal(out.nodes[1].blocks[1].text, 'Follow the steps.');
    clean(p);
  },
  async '발표하기'() {
    const p = await open(); await p.click('[data-doc=ex-onboard] .face'); await p.click('header >> text=발표'); await p.waitForSelector('.present'); assert.equal(await p.textContent('.show-text h1'), '신입사원 첫 주 할 일'); await p.keyboard.press('ArrowRight'); await p.waitForSelector('.show-text h1:has-text("첫 출근")'); await p.keyboard.press('Space'); await p.waitForSelector('.show-text h1:has-text("출입증")'); assert.equal(await p.textContent('.show-at'), '2 / 11'); const [x, y] = await mid(p.locator('.present ' + node('pass'))), b = await p.locator('.present .board').boundingBox(); assert.ok(Math.abs(x - b.x - b.width / 2) < 3 && Math.abs(y - b.y - b.height / 2) < 3, '지금 칸이 가운데에 있다');
    for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowRight'); await p.waitForSelector('.show-text h1:has-text("어떤 일을")'); await p.keyboard.press('2'); await p.waitForSelector('.show-text h1:has-text("업무 시스템")'); await count(p, '.present ' + node('dev') + '.off', 1); await shot(p, 'present'); await p.keyboard.press('ArrowLeft'); await p.waitForSelector('.show-text h1:has-text("어떤 일을")'); await p.keyboard.press('Home'); await count(p, '.show-l [aria-pressed=true]', 1);
    await p.keyboard.press('Escape'); await count(p, '.present', 0); await p.waitForSelector('.pane h2:has-text("어떤 일을")'); assert.equal((await table(p, 'runs')).flatMap((r) => r.runs).filter((r) => Object.keys(r.seen).length > 0).length, 0, '발표는 진행을 남기지 않는다'); clean(p);
    // 움직임을 켜 두면 눈에 보이게 옮겨 간다
    const q = await open(APP + '#read-ex-onboard', { still: false }); await q.click('header >> text=발표'); await q.keyboard.press('ArrowRight'); await q.waitForTimeout(1300); await q.keyboard.press('ArrowRight'); const pos = () => q.evaluate(() => document.querySelector('.present .world').style.transform), m = new Set(); for (let i = 0; i < 8; i++) { m.add(await pos()); await q.waitForTimeout(40); } assert.ok(m.size > 3, '부드럽게 옮긴다 ' + m.size); await q.keyboard.press('Escape'); clean(q);
  },
  async '접기, 하위 흐름도, 찾기'() {
    const T = (id, text) => ({ type: 'tasks', id: 'k' + id, tasks: [{ id, text }] }), doc = { format: 'hacknyang-flow', v: 3, id: 'big1', title: '큰 준비', nodes: [{ id: 'a', kind: 'start', title: '시작', x: 0, y: 0 }, ...Array.from({ length: 14 }, (_, i) => ({ id: 'n' + i, title: '단계 ' + i, x: 300 + i * 320, y: 0, blocks: i === 12 ? [T('t1', '윗일'), { type: 'flow', flow: 'kid1' }] : [{ type: 'text', text: '설명 ' + i }] }))], edges: [{ from: 'a', to: 'n0' }, ...Array.from({ length: 13 }, (_, i) => ({ from: 'n' + i, to: 'n' + (i + 1) }))], areas: [{ id: 'z', title: '서류 묶음', x: 160, y: -120, w: 1560, h: 260, folded: true }], subs: { kid1: { format: 'hacknyang-flow', v: 2, id: 'kid1', title: '계정 받기', nodes: [{ id: 'k1', title: '신청하기', blocks: [T('t2', '아랫일'), { type: 'text', text: '코끼리 창구로 갑니다' }] }, { id: 'k2', title: '확인하기' }], edges: [{ from: 'k1', to: 'k2' }] } } }, f = join(tmp, 'fold.hnflow'); writeFileSync(f, JSON.stringify(doc));
    const p = await open(), [c] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=파일 열기')]); await c.setFiles(f); await p.waitForSelector('.reader'); await count(p, '.k-fold.nd', 1); await count(p, '.nd', 11); assert.match(await p.textContent('.k-fold'), /칸 5개/); await shot(p, 'fold');
    // 접힌 칸으로 가면 저절로 펼쳐지고, 단추로 다시 접는다
    await p.click('text=처음부터 따라가기'); await p.click('.follow .main'); await p.waitForSelector('.pane h2:has-text("단계 0")'); await count(p, '.nd', 15); await p.waitForSelector('.mini:not([hidden])'); await shot(p, 'mini'); const cam = () => p.evaluate(() => document.querySelector('.world').style.transform), was = await cam(); const m = await p.locator('.mini').boundingBox(); await p.mouse.click(m.x + m.width - 14, m.y + m.height / 2); assert.notEqual(await cam(), was); await p.click('[aria-label="한눈에 보기"]'); await p.click('[aria-label="서류 묶음 접기"]'); await count(p, '.k-fold.nd', 1); await p.locator('.k-fold.nd').focus(); await p.keyboard.press('Enter'); await count(p, '.k-fold.nd', 0);
    // 하위 흐름도로 들어가 체크하고 돌아온다
    await p.click('#toc-n12'); await p.click('[data-flow=kid1]'); await p.waitForSelector('.intro h1:has-text("계정 받기")'); assert.match(await p.textContent('.crumbs'), /큰 준비.*계정 받기/); await p.click('#toc-k1'); await p.click('.tasks label'); assert.match(await p.textContent('.meter'), /할 일 2개 가운데 1개 끝남/); await p.click('.crumbs button'); await p.waitForSelector('.pane h2:has-text("단계 12")'); assert.match(await p.textContent('.subflow small'), /1개 가운데 1개/); await p.reload(); await p.waitForSelector('.reader'); assert.match(await p.textContent('.meter'), /2개 가운데 1개 끝남/);
    await p.click('#toc-n12'); await p.click('[data-flow=kid1]'); await p.click('#toc-k1');
    await p.click('.stuck button'); await p.fill('.stuck textarea', '신청서 누락'); await p.click('text=적어 두기');
    await settle(p); await p.reload(); await p.click('text=막힌 단계로 돌아가기');
    assert.match(await p.textContent('.crumbs'), /큰 준비.*계정 받기/);
    assert.equal(await p.inputValue('.stuck textarea'), '신청서 누락');
    await p.click('text=풀렸어요'); await p.click('.crumbs button');
    // 어느 화면에서든 찾는다. 찾은 칸이 열린다
    await p.keyboard.press('Control+k'); await p.keyboard.type('코끼리'); await count(p, '.found button', 1); assert.equal(await p.textContent('.found mark'), '코끼리'); await p.keyboard.press('Enter'); await p.waitForSelector('.pane h2:has-text("신청하기")');
    // 하위 흐름도까지 한 파일로 나간다
    await p.goBack(); await p.waitForSelector('.dt:has-text("큰 준비")'); await p.click('text=내보내기'); assert.match(await p.textContent('dialog'), /하위 흐름도 1개가 함께/); const o = await download(p, () => p.click('[data-out=html]')), v = await open('file://' + o.file); await v.click('#toc-n12'); await v.click('[data-flow=kid1]'); await v.click('#toc-k1'); await v.click('.tasks label'); await v.reload(); assert.match(await v.textContent('.meter'), /2개 가운데 1개 끝남/); clean(v);
    // 고치는 화면에서 새 하위 흐름도를 만들어 잇는다
    await p.click('.seg button:has-text("고치기")'); await p.waitForSelector('.editor'); await p.locator(node('n1')).click(); await p.click('.adds button:has-text("하위 흐름도")'); await p.click('text=새 하위 흐름도 만들기'); await p.waitForSelector('.side .fname:has-text("단계 1")'); await settle(p); const d = await saved(p); assert.equal(d.v, 3); assert.equal(d.nodes.find((n) => n.id === 'n1').blocks[1].type, 'flow'); clean(p);
  },
  async '진행 관리판'() {
    // 받는 사람 둘이 자기 진행을 파일로 보낸다
    // 관리판은 정오, 수신자 시계는 한 시간 빠르다. 재반입과 역순 반입은 시각 보정 뒤에도 구별한다.
    const p = await open(), today = new Date();
    today.setHours(12, 0, 0, 0);
    await p.clock.install({ time: today });
    const day = (n) => { const d = new Date(today); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }; await p.click('[data-doc=ex-onboard] .face'); await p.click('text=내보내기'); const html = await download(p, () => p.click('[data-out=html]'));
    const send = async (name, start, tasks, why) => { const v = await open('file://' + html.file); await v.clock.install({ time: new Date(today.getTime() + 3600000) }); await v.fill('#run-name', name); await v.fill('#run-start', start); await v.waitForTimeout(350); await v.click('#toc-pass'); for (let i = 0; i < tasks; i++) await v.locator('.tasks label').nth(i).click(); if (why) { await v.click('text=여기서 막혔어요'); await v.fill('.stuck textarea', why); await v.click('text=적어 두기'); await count(v, '.nd.is-stuck', 1); } await v.click('.toc-acts >> text=진행 보내기'); assert.equal(await v.isChecked('#send-times'), false); const pre = await v.textContent('.preview'); assert.ok(pre.includes(name) && (!why || pre.includes(why))); if (why) await shot(v, 'send'); const f = await download(v, () => v.click('dialog >> text=파일로 저장')); assert.equal(f.name, `${name} 신입사원 첫 주 할 일.hnrun`); assert.ok(!f.text.includes('신분증')); return { v, f }; };
    const a = await send('가온', day(-3), 1, '=출입증 사진을, 다시 찍어야 해요'), b = await send('나래', day(0), 2); await b.v.click('.toc-acts >> text=달력에 넣기'); clean(b.v);
    const ics = await download(b.v, () => b.v.click('.toc-acts >> text=달력에 넣기')); assert.equal(ics.name, '신입사원 첫 주 할 일.ics'); assert.ok(ics.text.includes('DTSTART;VALUE=DATE:' + day(0).replaceAll('-', '')));
    // 관리하는 사람이 한꺼번에 읽는다. 깨진 파일이 섞여도 나머지는 들어간다
    await p.click('.logo'); await p.click('.home-tools >> text=진행 관리'); await count(p, '.none-yet', 1); const broken = join(tmp, '깨진.hnrun'); writeFileSync(broken, '{"format":'); const stranger = join(tmp, '모름.hnrun'); writeFileSync(stranger, JSON.stringify({ format: 'hacknyang-progress', v: 1, doc: { id: 'zzz', title: '없는 흐름' }, run: { id: 'q', name: '모르는 이' } }));
    const read = async (files) => { const [c] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=진행 파일 읽기')]); await c.setFiles(files); await p.waitForSelector('dialog .people'); const s = await p.textContent('dialog .people'); await p.keyboard.press('Escape'); await count(p, 'dialog', 0); return s; }; let s = await read([a.f.file, broken, b.f.file, stranger]); assert.equal(s.match(/새로 넣었습니다/g).length, 2); assert.match(s, /읽을 수 없습니다/); assert.match(s, /이 흐름이 이 컴퓨터에 없습니다/);
    await count(p, '.track tbody tr', 2); const row = (n) => p.locator('.track tbody tr', { hasText: n }); assert.match(await row('가온').textContent(), /1개.*늦음.*다시 찍어야/); assert.match(await row('나래').textContent(), /2개.*오늘 \d+개/); assert.equal(await p.locator('.track tbody tr').first().locator('th .link').textContent(), '가온', '급한 사람이 위에 온다'); await shot(p, 'track');
    await p.fill('.track input.search', '다시 찍어야');
    await count(p, '.track tbody tr', 1);
    await p.click('.why-list .link');
    await p.waitForSelector('.pane h2:has-text("출입증")');
    assert.match(await p.inputValue('.stuck textarea'), /다시 찍어야/);
    await p.goBack(); await p.waitForSelector('.track tbody tr');
    // 다시 읽으면 겹치지 않고, 새 진행으로 바뀐다
    assert.match(await read([a.f.file]), /이미 읽은 파일/); await a.v.locator('.tasks label').nth(1).click(); await a.v.click('text=풀렸어요'); await a.v.click('.toc-acts >> text=진행 보내기'); const a2 = await download(a.v, () => a.v.click('dialog >> text=파일로 저장')); clean(a.v); assert.match(await read([a2.file]), /새 내용으로/); assert.match(await read([a.f.file]), /더 새로운 기록/); await count(p, '.track tbody tr', 2); assert.ok(!/다시 찍어야/.test(await row('가온').textContent()));
    await p.click('.tabs >> text=늦음'); await count(p, '.track tbody tr', 1); await p.click('.tabs >> text=모두'); await row('나래').locator('input[type=date]').fill(day(-10)); await p.waitForFunction(() => [...document.querySelectorAll('.track tbody tr')].every((r) => /늦음/.test(r.textContent)));
    await p.click('text=표로 내보내기'); const csv = await download(p, () => p.click('[data-out=csv-tasks]')); assert.ok(csv.text.startsWith('\ufeff"이름"')); assert.ok(csv.text.split('\r\n').length > 30); await p.click('text=사람 추가'); await p.fill('#add-name', '다온'); await p.selectOption('#add-flow', 'ex-onboard'); await p.keyboard.press('Tab'); await p.click('dialog .main'); await count(p, '.track tbody tr', 3);
    await row('다온').locator('.link').click(); await p.waitForSelector('.reader'); assert.equal(await p.inputValue('#run-name'), '다온'); await p.goBack(); await p.waitForSelector('.track'); await p.click('[aria-label="다온 줄 지우기"]'); await p.click('dialog .danger'); await count(p, '.track tbody tr', 2); await p.setViewportSize({ width: 360, height: 740 }); await noOverflow(p, '진행 관리 360'); await shot(p, 'track-360'); clean(p);
  },
  async '안내서 만들기'() {
    const p = await open(); await p.click('[data-doc=ex-onboard] .face'); await p.click('[aria-label="더 보기"]'); await p.click('.menu >> text=안내서 만들기'); await p.waitForSelector('.sheets>.sheet'); await p.waitForFunction(() => /쪽$/.test(document.querySelector('.guide-bar [role=status]').textContent)); await shot(p, 'guide');
    const look = () => p.evaluate(() => [...document.querySelectorAll('.sheets>.sheet')].map((s) => { const inn = s.querySelector('.sheet-in'), z = parseFloat(getComputedStyle(s).zoom) || 1, box = inn.getBoundingClientRect(), last = Math.max(0, ...[...inn.children].map((c) => c.getBoundingClientRect().bottom)); return { over: Math.round((last - box.bottom) / z), wide: inn.scrollWidth - inn.clientWidth, no: s.querySelector('.sheet-foot span:last-child').textContent }; }));
    let l = await look(); assert.ok(l.length >= 4); l.forEach((x, i) => { assert.ok(x.over <= 1, `${i + 1}쪽이 ${x.over} 넘친다`); assert.ok(x.wide <= 1); assert.equal(x.no, `${i + 1} / ${l.length}`); });
    // 차례와 갈림길에 적힌 쪽 번호가 진짜 그 쪽이다
    const refs = await p.evaluate(() => { const sheets = [...document.querySelectorAll('.sheets>.sheet')]; return [...document.querySelectorAll('.pg')].map((a) => [a.textContent, a.dataset.to, 1 + sheets.findIndex((s) => s.querySelector('[id="' + a.dataset.to + '"]'))]); }); assert.ok(refs.length > 10); for (const [text, id, at] of refs) assert.equal(parseInt(text, 10), at, id); assert.ok(refs.some((r) => /쪽으로$/.test(r[0])));
    if (!process.env.BROWSER) { const pdf = await p.pdf({ preferCSSPageSize: true }); assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length, l.length, 'PDF 의 쪽 수가 같다'); if (shots) writeFileSync(join(shots, 'guide.pdf'), pdf); }
    await p.locator('.sheets>.sheet').nth(1).scrollIntoViewIfNeeded(); await shot(p, 'guide-toc'); await p.locator('.sheets>.sheet').nth(3).scrollIntoViewIfNeeded(); await shot(p, 'guide-body'); await p.click('[data-guide=summary]'); await count(p, '.sheets>.sheet', 1); await p.waitForTimeout(100); l = await look(); assert.ok(l[0].over <= 1); await shot(p, 'guide-summary'); await p.click('[data-guide=list]'); await p.fill('.guide-bar input[type=date]', '2027-01-04'); await p.waitForFunction(() => document.querySelector('.c-who') && /1월 4일/.test(document.querySelector('.sheets').textContent)); (await look()).forEach((x) => assert.ok(x.over <= 1)); await shot(p, 'guide-list');
    await p.setViewportSize({ width: 360, height: 740 }); await noOverflow(p, '안내서 360'); await shot(p, 'guide-360'); await p.keyboard.press('Escape'); await count(p, '.guide-box', 0); await p.click('.logo'); await p.waitForSelector('.home'); clean(p);
  },
  async '판 기록과 달라진 것'() {
    const p = await open(); await copyOf(p, 'ex-onboard'); const id = (await saved(p)).id; await nd(p, '출입증 받기').click(); await p.fill('#n-title', '출입증 만들기'); await settle(p);
    // 처음 모습이 저절로 남고, 내보낸 판도 남는다
    await p.click('text=내보내기'); await count(p, '.since-pick', 0); const first = await download(p, () => p.click('[data-out=file]')); await p.waitForSelector('dialog', { state: 'detached' }); await nd(p, '노트북 받기').click(); await p.keyboard.press('Delete'); await p.click('.tool[data-kind=step]'); await p.keyboard.type('주차 등록'); await settle(p);
    await p.click('text=내보내기'); await p.waitForSelector('.since-pick'); assert.match(await p.textContent('.since-pick'), /달라진 곳 \d+개/); const html = await download(p, () => p.click('[data-out=html]')); await p.waitForSelector('dialog', { state: 'detached' });
    const v = await open('file://' + html.file); assert.match(await v.textContent('.since'), /노트북 받기/); assert.match(await v.textContent('.since'), /주차 등록/); await count(v, '.nd.is-new', 1); await shot(v, 'since'); await v.click('.since >> text=주차 등록'); await v.waitForSelector('.changed-note'); clean(v);
    await p.click('[aria-label="더 보기"]'); await p.click('.menu >> text=판 기록'); await p.waitForSelector('.past'); await count(p, '.olds li', 3); await p.locator('.olds li button').last().click(); await count(p, '.nd.is-gone', 1); await count(p, '.nd.is-new', 1); assert.ok(await p.locator('.nd.is-changed').count() >= 1); assert.match(await p.textContent('.diff-list'), /전에는 "출입증 받기"/); await shot(p, 'past');
    await p.click('text=지금 판에 이름 붙여 남기기'); await p.fill('#past-name', '새 입사자용'); await p.keyboard.press('Enter'); await count(p, '.olds li', 4); await p.locator('.olds li button').last().click(); await p.click('.past-acts >> text=이 판으로 되돌리기'); await p.click('dialog .main'); await p.waitForSelector('.editor'); assert.equal(await nd(p, '출입증 받기').count(), 1); assert.equal(await nd(p, '노트북 받기').count(), 1); const kept = JSON.parse((await table(p, 'olds')).filter((o) => o.doc === id).at(-1).json); assert.ok(kept.nodes.some((n) => n.title === '주차 등록'), '되돌리기 바로 앞의 모습이 남아 있다');
    // 같은 흐름의 다른 판을 열면 묻는다. 그만두면 아무것도 바뀌지 않는다
    const give = async () => { await p.click('.logo'); await p.waitForSelector('.home'); const [c] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=파일 열기')]); await c.setFiles(first.file); await p.waitForSelector('.same-box .nd'); }; await give(); await shot(p, 'same'); await p.keyboard.press('Escape'); await count(p, 'dialog', 0); assert.equal((await table(p, 'docs')).length, 1); await give(); await p.click('text=새 판으로 바꾸기'); await p.waitForSelector('.reader'); assert.equal((await table(p, 'docs')).length, 1); assert.equal(await nd(p, '출입증 만들기').count(), 1); assert.match(await p.textContent('.since'), /출입증 만들기/); assert.equal((await table(p, 'olds')).filter((o) => o.why === 'back').length, 1); clean(p);
  },
  async '마크다운과 변수'() {
    const p = await open(), f = join(tmp, '설치.md'); writeFileSync(f, '# {{제품}} 설치\n\n설치하는 법입니다.\n\n## 준비\n\n{{제품}} {{버전}}을 받습니다.\n\n- [ ] 자리 정하기 D-1\n\n![그림](a.png)\n\n## 잘 켜졌나요?\n\n- 예: 마무리\n- 아니요: 준비\n\n## 마무리\n\n끝입니다.\n'); const [c] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=파일 열기')]); await c.setFiles(f); await p.waitForSelector('dialog >> text=그림 1개'); await p.keyboard.press('Escape'); await count(p, '.editor .nd', 3); await count(p, '.ln', 3);
    await p.click('.vars >> text=제품 값 넣기'); await p.keyboard.type('가나 서버'); await p.click('.vars >> text=버전 값 넣기'); await p.keyboard.type('2.0'); await p.fill('#vn-0', '제품 이름'); await p.keyboard.press('Tab'); await settle(p); const d = await saved(p); assert.equal(d.title, '{{제품 이름}} 설치'); assert.equal(d.v, 3); await shot(p, 'vars');
    await nd(p, '준비').click();
    assert.match(await p.textContent('.instruction-preview'), /가나 서버 2\.0을 받습니다/);
    assert.match(await p.inputValue('textarea.auto'), /{{제품 이름}}/);
    await p.click('.seg >> text=보기');
    await p.waitForSelector('.reader');
    await p.keyboard.press('Escape'); assert.equal(await p.textContent('.intro h1'), '가나 서버 설치'); await nd(p, '준비').click(); assert.match(await p.textContent('.pane'), /가나 서버 2\.0을 받습니다/); clean(p);
  },
  async '견본 고르기'() {
    const p = await open(); await p.click('text=견본 33개 모두 보기'); await count(p, '[data-sample]', 33); assert.equal(await p.textContent('.smp-look h2'), '신입사원 첫 주 할 일'); await noOverflow(p, '견본'); await shot(p, 'samples');
    await p.click('.smp-tools >> text=계정과 보안'); await count(p, '[data-sample]', 6); await p.fill('.smp-tools input', '72시간'); await p.waitForTimeout(80); const n = await p.locator('[data-sample]').count(); assert.ok(n >= 2 && n < 6, String(n)); await p.click('[data-sample=wk-lost]'); assert.match(await p.textContent('.smp-look'), /확인한 날짜2026-12-24/); assert.match(await p.textContent('.smp-look .dots'), /혼자 찾는다/); await p.fill('.smp-tools input', '없는낱말'); await count(p, '[data-sample]', 0); assert.match(await p.textContent('.smp .say'), /맞는 견본이 없습니다/);
    await p.fill('.smp-tools input', ''); await p.click('.smp-tools >> text=제품 안내'); await count(p, '[data-sample]', 13); await p.click('[data-sample=hn-tac]'); assert.match(await p.textContent('.smp-facts'), /1\.7\.1.*Terminal-Access-Center-TAC/); await shot(p, 'samples-product');
    await p.click('text=열어서 읽기'); await p.waitForSelector('.reader'); await p.goBack(); await p.waitForSelector('.smp'); assert.equal(await p.textContent('.smp-look h2'), 'TAC 설치부터 지우기까지'); await p.click('text=가져와서 고치기'); await p.waitForSelector('.editor'); assert.equal((await saved(p)).title, 'TAC 설치부터 지우기까지'); clean(p);
    const q = await open(APP, { w: 360, h: 740 }); await q.click('text=견본 33개 모두 보기'); await noOverflow(q, '견본 360'); await q.click('[data-sample=wk-patch]'); await q.waitForSelector('.smp.open'); assert.ok(!(await q.isVisible('.smp-left'))); await noOverflow(q, '미리 보기 360'); await shot(q, 'samples-360'); await q.click('text=견본 목록으로'); assert.ok(await q.isVisible('.smp-left')); clean(q);
  },
  async '백업과 되살리기'() {
    const p = await open(); await copyOf(p, 'ex-onboard'); const id = (await saved(p)).id; await p.click('.seg >> text=보기'); await p.waitForSelector('.reader'); await nd(p, '출입증 받기').click(); await p.locator('.pane input[type=checkbox]').first().check(); await p.click('.logo'); await copyOf(p, 'ex-outage'); await settle(p); const other = (await saved(p)).id; await p.click('.logo');
    await p.click('.home-tools >> text=백업과 되살리기'); await p.click('dialog >> text=지금 백업'); await p.waitForSelector('.baks >> text=/흐름 2개, 진행 기록 1개/'); await count(p, '.baks li button', 1); await shot(p, 'backup'); assert.equal((await table(p, 'safes')).length, 1);
    const file = await download(p, () => p.click('text=백업 파일 만들기')), raw = JSON.parse(file.text); assert.match(file.name, /\.hnback$/); assert.equal(raw.docs.length, 2); await p.keyboard.press('Escape');
    // 하나를 고치고 하나를 지운 뒤에 되살린다
    await p.click(`[data-doc=${id}] .acts .btn`); await p.waitForSelector('.editor'); await p.fill('#d-title', '고친 이름').catch(async () => { await nd(p, '출입증 받기').click(); await p.fill('#n-title', '고친 칸'); }); await settle(p); await p.click('.logo'); await p.click(`[data-doc=${other}] [aria-label$="지우기"]`); await p.click('dialog .danger'); await count(p, '.acts.mine', 1);
    await p.click('.home-tools >> text=백업과 되살리기'); await count(p, '.baks li button', 2); /* 지우기 바로 앞에 하나 더 생겼고, 손으로 만든 것은 밀려나지 않았다 */ await p.click('.baks li:last-child button'); await p.waitForSelector('.pickable'); assert.match(await p.textContent('.pickable li:nth-child(1)'), /장애.*지금은 없음/); assert.match(await p.textContent('.pickable li:nth-child(2)'), /지금 것과 다름/); assert.ok(await p.isChecked('.pickable li:nth-child(1) input') && !(await p.isChecked('.pickable li:nth-child(2) input'))); await shot(p, 'restore'); await p.check('.pickable li:nth-child(2) input'); await p.click('dialog .btn.main'); await count(p, '.acts.mine', 2);
    assert.equal(JSON.stringify((await table(p, 'docs')).map((x) => JSON.parse(x.json)).find((d) => d.id === id).nodes), JSON.stringify(raw.docs.find((d) => d.id === id).nodes)); assert.ok((await table(p, 'olds')).some((o) => o.doc === id && o.why === 'back'), '바꾸기 전의 것이 판 기록에 있다'); assert.equal((await table(p, 'runs')).find((r) => r.id === id).runs.length, 1); clean(p);
    // 다른 컴퓨터에서 백업 파일을 연다. 나쁜 것이 섞여 있어도 걸러진다
    raw.docs.push({ ...raw.docs[0], id: 'ex-breach', title: '<img src=x onerror=alert(1)>' }, 5, null, { format: 'x' }, { ...raw.docs[0], id: '__proto__' }); raw.runs.push(7, { id: 'constructor', runs: [{}] }, { id, runs: [{ id: '../x', name: '<b>', done: { __proto__: 1 } }] }); const evil = join(tmp, '섞인.hnback'); writeFileSync(evil, JSON.stringify(raw));
    const q = await open(), [c] = await Promise.all([q.waitForEvent('filechooser'), q.click('text=파일 열기')]); await c.setFiles(evil); await q.waitForSelector('.pickable'); assert.match(await q.textContent('dialog'), /읽지 못하는 흐름 \d개/); await q.click('dialog .btn.main'); await q.waitForSelector('.acts.mine'); await settle(q); const ids = (await table(q, 'docs')).map((d) => d.id); assert.ok(ids.includes(id) && ids.includes(other) && !ids.includes('ex-breach') && !ids.includes('__proto__'), ids.join()); assert.equal(await q.locator('.shelf >> nth=1 >> .flow').count(), 6); clean(q);
    // 만든 것이 모두 사라졌는데 백업은 남았으면 알려 준다
    const kept = (await table(p, 'safes')).length; await p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('hnflow-docs'); r.onsuccess = () => { const t = r.result.transaction(['docs', 'heads'], 'readwrite'); t.objectStore('docs').clear(); t.objectStore('heads').clear(); t.oncomplete = () => { r.result.close(); ok(); }; }; })); await p.goto(APP + '#home'); await p.reload(); await p.waitForSelector('.home .warn >> text=백업은 남아 있습니다'); await p.click('.home .warn button'); await p.click('.baks button'); await p.waitForSelector('.pickable'); await p.click('dialog .btn.main'); await count(p, '.acts.mine', 2); assert.equal((await table(p, 'safes')).length, kept, '비어 있을 때 멀쩡한 백업을 밀어내지 않는다'); clean(p);
  },
  async '깨진 기록과 가득 찬 저장소'() {
    const p = await open(); await copyOf(p, 'ex-onboard'); const id = (await saved(p)).id; await p.click('.logo'); await copyOf(p, 'ex-breach'); await settle(p); await p.click('.logo'); await p.click('.home-tools >> text=백업과 되살리기'); await p.click('dialog >> text=지금 백업'); await count(p, '.baks li button', 1); await p.keyboard.press('Escape');
    // 저장된 글의 한 글자가 바뀌었다
    await p.evaluate((id) => new Promise((ok) => { const r = indexedDB.open('hnflow-docs'); r.onsuccess = () => { const t = r.result.transaction(['docs', 'heads'], 'readwrite'), s = t.objectStore('docs'), g = s.get(id); g.onsuccess = () => s.put({ ...g.result, json: g.result.json.replace('출입증', '출입중') }); t.objectStore('heads').delete(id); t.oncomplete = () => { r.result.close(); ok(); }; }; }), id); await p.goto(APP + '#home'); await p.reload();
    await count(p, '.broken-card', 1); await count(p, '.acts.mine', 2); await p.click('.home-tools >> text=백업과 되살리기'); await p.click('dialog >> text=지금 백업'); await p.waitForSelector('.toast >> text=깨진 흐름이 있어'); assert.equal((await table(p, 'safes')).length, 1, '멀쩡한 백업을 밀어내지 않는다'); await p.click('.baks button'); await p.waitForSelector('.pickable'); assert.match(await p.textContent('.pickable li:nth-child(1)'), /깨져 있음/); await p.click('dialog .btn.main'); await count(p, '.broken-card', 0); await count(p, '.acts.mine', 2); clean(p);
    // 저장 공간이 없다: 알리고, 고친 것은 다음에 켤 때 되살린다
    await p.click(`[data-doc=${id}] .acts .btn`); await p.waitForSelector('.editor'); await p.evaluate(() => { const put = IDBObjectStore.prototype.put; self.full = true; IDBObjectStore.prototype.put = function (...a) { if (self.full && ['docs', 'olds'].includes(this.name)) throw new DOMException('full', 'QuotaExceededError'); return put.apply(this, a); }; }); await nd(p, '출입증 받기').click(); await p.fill('#n-title', '공간이 없을 때 고침'); await p.waitForSelector('.saved.bad'); assert.match(await p.textContent('.toast'), /저장 공간이 가득/); await shot(p, 'full'); assert.ok(!JSON.stringify(await table(p, 'docs')).includes('공간이 없을 때')); clean(p);
    await p.goto(APP + '#home'); await p.reload(); await p.waitForSelector('.toast >> text=되살렸습니다'); assert.ok((await table(p, 'docs')).some((d) => d.id === id && d.json.includes('공간이 없을 때 고침'))); await count(p, '.acts.mine', 2); clean(p);
    // 자리가 모자라면 오래된 자동 판부터 비우고 저장한다
    await p.click(`[data-doc=${id}] .acts .btn`); await p.waitForSelector('.editor'); await nd(p, '보안 교육').click(); await p.fill('#n-title', '보안 교육 듣고 확인'); await settle(p); const autos = async () => (await table(p, 'olds')).filter((o) => o.why === 'auto').length, had = await autos(); assert.ok(had >= 1); await p.evaluate(() => { const put = IDBObjectStore.prototype.put, del = IDBObjectStore.prototype.delete; let room = false; IDBObjectStore.prototype.delete = function (...a) { if (this.name === 'olds') room = true; return del.apply(this, a); }; IDBObjectStore.prototype.put = function (...a) { if (!room && this.name === 'docs') throw new DOMException('full', 'QuotaExceededError'); return put.apply(this, a); }; }); await nd(p, '노트북 받기').click(); await p.fill('#n-title', '비우고 저장함'); await p.waitForFunction(() => document.querySelector('.saved').textContent === '저장됨'); assert.ok(JSON.stringify(await table(p, 'docs')).includes('비우고 저장함')); clean(p);
  },
  async '두 창에서 함께 고치기'() {
    const p = await open(); await copyOf(p, 'ex-onboard'); await settle(p); const id = (await saved(p)).id, url = APP + '#edit-' + id, q = await open(url, { ctx: p.context() }); await q.waitForSelector('.editor');
    // 한쪽만 고치면 다른 창이 저절로 따라온다
    await nd(p, '출입증 받기').click(); await p.fill('#n-title', '첫 창에서 고침'); await settle(p); await q.waitForFunction(() => document.querySelector('.world').textContent.includes('첫 창에서 고침')); 
    // 둘이 한꺼번에 고치면 나중 것이 멈추고 묻는다
    const both = async (a, b) => { await nd(p, '노트북 받기').or(nd(p, '노트북')).first().click(); await nd(q, '보안 교육').click(); await Promise.all([p.fill('#n-title', a), q.fill('#n-title', b)]); };
    await both('노트북 가', '보안 교육 나'); const [w, l] = await Promise.race([p.waitForSelector('dialog >> text=다른 창에서도 고쳤습니다').then(() => [q, p]), q.waitForSelector('dialog >> text=다른 창에서도 고쳤습니다').then(() => [p, q])]); await shot(l, 'clash'); await l.keyboard.press('Escape'); await l.waitForSelector('.toast >> text=새 흐름으로 저장'); await settle(w); const all = (await table(w, 'docs')).map((d) => d.json); assert.equal(all.length, 2, '어느 쪽도 사라지지 않았다'); assert.ok(all.some((j) => j.includes('노트북 가')) && all.some((j) => j.includes('보안 교육 나'))); clean(p); clean(q);
    // 다른 창에서 지운 흐름을 고치고 있었다
    const r = await open(APP + '#home', { ctx: p.context() }); await w.bringToFront(); await r.click(`[data-doc=${id}] [aria-label$="지우기"]`); await r.click('dialog .danger'); await w.locator('.nd').first().click(); await w.fill('#n-title', '지워진 뒤에 고침'); await w.waitForSelector('dialog >> text=다른 창에서 지웠습니다'); await w.click('dialog >> text=다시 저장하기'); await settle(w); assert.ok((await table(w, 'docs')).some((d) => d.id === id && d.json.includes('지워진 뒤에 고침'))); clean(w); clean(r);
  },
  async '저장하다 꺼지기'() {
    if ((process.env.BROWSER || 'chromium') !== 'chromium') return; // 브라우저를 직접 띄워 강제로 끈다
    const shell = pw.chromium.executablePath().replace(/chromium-(\d+)/, 'chromium_headless_shell-$1').replace(/chrome-(win|linux|mac[^\\/]*?)(-?\w*)[\\/]chrome(\.exe)?$/, 'chrome-headless-shell-$1$2/chrome-headless-shell$3'); assert.ok(existsSync(shell), shell); // 창이 없는 브라우저만 쓴다
    const dir = join(tmp, 'crash'); let id = null, kept = '', n = 0;
    for (let round = 0; round < 6; round++) {
      const kid = spawn(shell, ['--remote-debugging-port=0', '--no-first-run', '--user-data-dir=' + dir, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] }), ws = await new Promise((ok, no) => { let s = ''; kid.stderr.on('data', (d) => { s += d; const m = /ws:\/\/\S+/.exec(s); if (m) ok(m[0]); }); kid.on('exit', () => no(new Error('브라우저가 뜨지 않았다'))); }), b = await pw.chromium.connectOverCDP(ws), p = await open(APP + '#home', { ctx: b.contexts()[0] });
      if (!id) { await copyOf(p, 'ex-onboard'); await settle(p); id = (await saved(p)).id; } else {
        const d = (await table(p, 'docs')).find((x) => x.id === id), title = JSON.parse(d.json).nodes.find((x) => x.id === 'pass').title; assert.equal(await p.locator('.broken-card').count(), 0); assert.ok((+title.split(' ')[1] || 0) >= +kept.split(' ')[1], `저장됨이라고 한 것이 남았다: ${title} / ${kept}`); await p.click(`[data-doc=${id}] .acts .btn`); await p.waitForSelector('.editor');
      }
      await p.click(node('pass')); const until = Date.now() + 1500 + round * 137; while (Date.now() < until) { n++; await p.fill('#n-title', '고침 ' + n); await p.waitForTimeout(n % 4 ? 5 : 700); if (await p.textContent('.saved') === '저장됨') kept = '고침 ' + n; } await p.fill('#n-title', '고침 ' + ++n); if (!kept) kept = '고침 0'; await p.waitForTimeout(round * 60);
      const gone = new Promise((ok) => kid.on('exit', ok)); kid.kill('SIGKILL'); await gone; await b.close().catch(() => {});
    } assert.ok(+kept.split(' ')[1] > 4, kept);
  },
  async '덮인 화면에 글쇠가 새지 않기'() {
    const p = await open(); await copyOf(p, 'ex-onboard'); await settle(p); await nd(p, '노트북 받기').click(); const was = JSON.stringify((await saved(p)).nodes), id = (await saved(p)).id, same = async (w) => { await settle(p); assert.equal(JSON.stringify((await saved(p)).nodes), was, w); };
    await p.click('.bar >> text=발표'); await p.waitForSelector('.present'); for (const k of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'Delete', 'Backspace']) await p.keyboard.press(k); await p.keyboard.press('Escape'); await count(p, '.present', 0); await same('발표');
    await p.click('[aria-label="더 보기"]'); await p.click('.menu >> text=안내서 만들기'); await p.waitForSelector('.sheet'); for (const k of ['ArrowDown', 'Delete', 'Backspace', 'PageDown', 'Control+k']) await p.keyboard.press(k); await count(p, '.find-box', 0); await p.keyboard.press('Escape'); await count(p, '.guide-box', 0); await same('안내서');
    await p.click('.seg >> text=보기'); await p.waitForSelector('.reader'); await settle(p); const seen = async () => JSON.stringify((await table(p, 'runs')).find((r) => r.id === id)?.runs.map((x) => x.seen)), before = await seen(); await p.click('[aria-label="더 보기"]'); await p.click('.menu >> text=안내서 만들기'); await p.waitForSelector('.sheet'); await p.keyboard.press('PageDown'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Escape'); await settle(p); assert.equal(await seen(), before, '안내서를 넘겨도 본 것이 되지 않는다'); clean(p);
  },
  async '되돌린 뒤에 친 글'() {
    const p = await open(); await copyOf(p, 'ex-onboard'); await nd(p, '노트북 받기').click(); await p.fill('#n-title', '바꾼 제목'); await p.keyboard.press('Escape'); await p.keyboard.press('Control+z'); assert.equal(await p.inputValue('#n-title'), '노트북 받기'); await p.fill('#n-sub', '되돌린 뒤에 적음'); await settle(p); const d = await saved(p); assert.equal(d.nodes.find((n) => n.title === '노트북 받기').sub, '되돌린 뒤에 적음'); await count(p, '.nd >> text=되돌린 뒤에 적음', 1);
    // 내용을 지우고 되돌리면 오른쪽에도 돌아온다
    const n = await p.locator('.block').count(); await p.locator('.block [aria-label$="지우기"]').first().click(); await count(p, '.block', n - 1); await p.click('.toast button'); await count(p, '.block', n);
    // 지운 뒤에 다른 것을 고치면, 엉뚱한 것을 되돌릴 단추는 사라진다
    await p.keyboard.press('Escape'); await nd(p, '보안 교육').click(); await p.keyboard.press('Delete'); await p.waitForSelector('.toast button'); await nd(p, '노트북 받기').click(); await p.fill('#n-sub', '다른 것'); await count(p, '.toast', 0); clean(p);
  },
  async '진행 파일이 새 기록을 덮지 않기'() {
    const p = await open(), task = (id) => ({ id, text: id, who: '', due: 0 }), flow = { ...flowOf(), id: 'd-run', title: '보내기 시험', nodes: [{ id: 'a', kind: 'step', title: '첫 칸', x: 0, y: 0, blocks: [{ id: 'k', type: 'tasks', tasks: [task('t1'), task('t2')] }] }, { id: 'e', kind: 'end', title: '끝', x: 300, y: 0 }], edges: [{ id: 'l', from: 'a', to: 'e' }] };
    await openDoc(p, flow); await nd(p, '첫 칸').click(); const tick = (q, i) => q.locator('.pane .tasks input').nth(i).check(); await tick(p, 0); await p.fill('#run-name', '김하나'); await settle(p); await p.click('text=진행 보내기'); const f = await download(p, () => p.click('dialog .btn.main')); await tick(p, 1); await settle(p);
    const give = async (file) => { const [c] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=진행 파일 읽기')]); await c.setFiles(file); await p.waitForSelector('dialog .people'); const x = await p.textContent('dialog'); await p.keyboard.press('Escape'); return x; };
    await p.goto(APP + '#track'); await p.waitForSelector('.track .people'); assert.match(await give(f.file), /더 새로운 기록이 있어/); const mine = (await table(p, 'runs')).find((r) => r.id === 'd-run').runs; assert.equal(mine.length, 1); assert.deepEqual(Object.keys(mine[0].done).sort(), ['t1', 't2']);
    // 이름만 넣어 둔 사람에게 진행 파일이 오면 그 줄에 들어간다. 다시 보내도 한 줄이다
    await p.click('text=사람 추가'); await p.fill('#add-name', '이두리'); await p.click('dialog .btn.main'); await count(p, 'tr[data-run]', 2); await p.click('.logo'); await p.click('[data-doc=d-run] .face'); await p.click('text=내보내기'); assert.equal(await p.isChecked('#with-run'), false); const g = await download(p, () => p.click('[data-out=html]')), v = await open('file://' + g.file);
    await v.fill('#me-name', '이두리'); await v.click('.intro-acts .main'); await tick(v, 0); const send = async () => { await v.click('.toc >> text=진행 보내기'); const x = await download(v, () => v.click('dialog .btn.main')); return x.file; }, one = await send(); await v.reload(); await v.waitForSelector('text=이어서 하기: 첫 칸'); await v.click('text=이어서 하기'); await tick(v, 1); await v.click('.follow .main'); await v.waitForSelector('.send-card'); const two = await send(); clean(v);
    await p.goto(APP + '#track'); await p.waitForSelector('.track .people'); await give(one); await give(two); await count(p, 'tr[data-run]', 2); const all = (await table(p, 'runs')).find((r) => r.id === 'd-run').runs; assert.equal(all.length, 2); assert.equal(Object.keys(all.find((r) => r.name === '이두리').done).length, 2);
    assert.match(await give(g.file), /\.hnrun 파일을 달라고/);
    // 보기를 열면 받은 사람의 것이 아니라 내 기록이 열린다
    await p.click('.logo'); await p.click('[data-doc=d-run] .face'); assert.equal(await p.inputValue('#run-name'), '김하나'); clean(p);
  },
  async '하위 흐름만 바뀐 파일'() {
    const sub = (text) => ({ ...flowOf(), id: 'd-sub', title: '작은 흐름', nodes: [{ id: 's1', kind: 'step', title: text, x: 0, y: 0 }], edges: [] }), top = (text) => ({ ...flowOf(), v: 3, id: 'd-top', title: '큰 흐름', nodes: [{ id: 'a', kind: 'step', title: '들어가기', x: 0, y: 0, blocks: [{ id: 'b', type: 'flow', title: '', flow: 'd-sub' }] }], edges: [], subs: { 'd-sub': sub(text) } });
    const feed = async (p, d) => { await p.goto(APP + '#home'); await p.waitForSelector('.home .news'); const f = join(tmp, Math.random().toString(36).slice(2) + '.hnflow'); writeFileSync(f, JSON.stringify(d)); const [c] = await Promise.all([p.waitForEvent('filechooser'), p.locator('.news button').nth(2).click()]); await c.setFiles(f); }, inside = async (p) => { await p.waitForSelector('.reader .nd'); await nd(p, '들어가기').click(); await p.click('.subflow'); await p.waitForSelector('.crumbs:not([hidden])'); return p.textContent('.board'); };
    for (const how of ['over', 'apart']) {
      const p = await open(); await feed(p, top('옛 내용')); await p.waitForSelector('.reader .nd'); await feed(p, top('새 내용')); await p.waitForSelector('.same-box'); assert.match(await p.textContent('.same-box .warn'), /작은 흐름/); await p.click(how === 'over' ? '.same-box .btn.main' : '.same-box >> text=따로 하나 더 두기'); await count(p, '.same-box', 0); assert.match(await inside(p), /새 내용/); const l = await table(p, 'docs'); assert.equal(l.length, how === 'over' ? 2 : 4); assert.equal(l.some((d) => d.json.includes('옛 내용')), how === 'apart'); clean(p);
    }
  },
  async '받는 사람의 휴대폰 화면'() {
    const p = await open(); await p.click('[data-doc=ex-onboard] .face'); await p.click('text=내보내기'); const f = await download(p, () => p.click('[data-out=html]')), v = await open('file://' + f.file, { w: 360, h: 740 }); assert.ok(await v.isVisible('#me-name')); await noOverflow(v, '받는 사람 360'); await shot(v, 'recv-360'); await v.fill('#me-name', '박세나'); await nd(v, '출입증 받기').click(); await v.waitForSelector('.reading .tasks');
    // 차례를 닫으려고 바깥을 누르면 닫히기만 한다
    await v.click('.toc-btn'); await v.waitForSelector('.toc-on'); await shot(v, 'recv-toc-360'); const b = await v.locator('.pane .tasks label').first().boundingBox(); await v.mouse.click(350, b.y + b.height / 2); await count(v, '.toc-on', 0); assert.equal(await v.locator('.pane .tasks input:checked').count(), 0); await v.click('.toc-btn'); await v.click('.toc-shut button'); await count(v, '.toc-on', 0); await v.click('.toc-btn'); await v.keyboard.press('Escape'); await count(v, '.toc-on', 0);
    await v.locator('.pane .tasks input').first().check(); await v.click('.stuck button'); await v.fill('.stuck textarea', '안내 데스크에 아무도 없음'); await v.click('.stuck .btn'); await v.waitForSelector('text=아직 담당자에게 가지 않았습니다'); await noOverflow(v, '막힘 360'); await shot(v, 'recv-stuck-360'); clean(v);
    // 같은 브라우저에서 프로그램을 켜도 받은 파일의 진행은 그대로다
    const q = await open(APP, { ctx: v.context() }); await q.waitForSelector('.home'); await q.reload(); await q.waitForSelector('.home'); await v.reload(); assert.equal(await v.inputValue('#me-name'), '박세나'); await v.click('text=막힌 단계로 돌아가기');
    assert.equal(await v.inputValue('.stuck textarea'), '안내 데스크에 아무도 없음');
    await count(v, '.pane .tasks input:checked', 1); clean(v);
  },
  async '지우고 되돌리기'() {
    const p = await open(); await copyOf(p, 'ex-onboard'); await settle(p); await p.click('.seg >> text=보기'); await p.waitForSelector('.reader .nd'); await nd(p, '출입증 받기').click(); await p.locator('.pane input[type=checkbox]').first().check(); await p.click('.logo'); await settle(p); const runs = JSON.stringify(await table(p, 'runs')); assert.equal((await table(p, 'safes')).length, 1, '첫 저장 뒤에 백업이 있다');
    await p.click('.acts.mine [aria-label$="지우기"]'); await p.click('dialog .danger'); await count(p, '.acts.mine', 0); assert.equal((await table(p, 'docs')).length, 0); await p.click('.toast button'); await count(p, '.acts.mine', 1); assert.equal(JSON.stringify(await table(p, 'runs')), runs); await p.reload(); await count(p, '.acts.mine', 1);
    // 되돌리기를 놓쳐도 백업에서 되살린다
    await p.click('.acts.mine [aria-label$="지우기"]'); await p.click('dialog .danger'); await count(p, '.acts.mine', 0); await p.click('.home-tools >> text=백업과 되살리기'); await p.click('.baks button'); await p.click('dialog .btn.main'); await count(p, '.acts.mine', 1); assert.equal((await table(p, 'runs'))[0].runs.length, 1); clean(p);
  },
  async '영어 화면'() { // 우리 문구에 한국어가 남거나 화면 밖으로 넘치지 않는가. 흐름의 내용은 만든 사람의 말이라 보지 않는다
    for (const [w, h] of [[1440, 900], [360, 740]]) {
      const c = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce', acceptDownloads: true }); await c.addInitScript(() => { try { localStorage.setItem('hnflow.look', JSON.stringify({ theme: 'light', size: 's', lang: 'en' })); } catch { /* 빈 화면 */ } });
      const p = await open(APP, { ctx: c }), look = async (name) => { await p.waitForTimeout(120); const left = await p.evaluate(() => { const own = '.nd,.tag,.area,.toc,.flow,.smp,.smps,[data-doc],canvas,.fonts,[lang=ko]', out = new Set(), ko = /[가-힣]/; for (const e of document.querySelectorAll('body *')) { if (e.closest(own) || !e.checkVisibility() || /SCRIPT|STYLE/.test(e.tagName)) continue; for (const k of ['title', 'aria-label', 'placeholder']) { const v = e.getAttribute(k); if (v && ko.test(v)) out.add(k + '=' + v); } for (const t of e.childNodes) if (t.nodeType === 3 && ko.test(t.data)) out.add(e.className + ': ' + t.data.slice(0, 60)); } return [...out]; }); await noOverflow(p, `영어 ${name} ${w}`); await shot(p, `en-${w}-${name}`); seen.push(...left.map((x) => `${name}: ${x}`)); }, seen = [];
      const doc = flowOf(); await look('home'); await openDoc(p, doc); await look('read'); await p.click('.seg button >> nth=1'); await p.waitForSelector('.editor'); await look('edit'); await p.evaluate(() => document.querySelector('.nd').focus()); await p.keyboard.press('Enter'); await p.waitForSelector('#n-title'); await look('node');
      await p.click('.adds button:has-text("Instructions")');
      await p.fill('textarea.auto', '**Start here**');
      await look('preview');
      await p.click('.bar [aria-label="Export"], .bar button.main');
      await p.click('[data-out=guide]');
      await p.click('[data-guide=list]');
      await p.waitForSelector('.c-row'); await look('list');
      await p.keyboard.press('Escape');
      for (const [route, selector] of [['track', '.track'], ['samples', '.smp'], ['', '.home']]) {
        await p.goto(APP + '#' + route); await p.waitForSelector(selector);
        await p.reload(); await p.waitForSelector(selector);
        if (route) await look(route);
      }
      for (const [i, n] of ['', 'find', 'backup', 'look'].entries()) if (n) { await p.locator('.home-tools button').nth(i).click(); await p.waitForSelector('dialog[open]'); await look(n); await p.keyboard.press('Escape'); await count(p, 'dialog[open]', 0); }
      assert.deepEqual(seen, []); clean(p); await c.close();
    }
  },
  // 아래 다섯은 2026-12-26 전체 보안 점검에서 찾은 것이다. 고치기 전에는 모두 실패했다
  async '저장하지 못했다고 바르게 말하기'() {
    const p = await open(), block = (q) => q.evaluate(() => { const put = IDBObjectStore.prototype.put; self.full = true; IDBObjectStore.prototype.put = function (...a) { if (self.full && ['docs', 'olds'].includes(this.name)) throw new DOMException('full', 'QuotaExceededError'); return put.apply(this, a); }; }), docs = async (q) => JSON.stringify(await table(q, 'docs'));
    await copyOf(p, 'ex-onboard'); await settle(p); const id = (await saved(p)).id; await block(p); await nd(p, '출입증 받기').click(); await p.fill('#n-title', '못 적은 것'); await p.waitForSelector('.saved.bad'); await p.waitForTimeout(200); await p.keyboard.press('Control+s'); await p.waitForTimeout(400); assert.doesNotMatch(await p.locator('.toast').textContent().catch(() => ''), /저장했습니다/, '저장하지 못했으면 저장했다고 하지 않는다'); assert.match(await p.textContent('.saved'), /저장 못 함/);
    // 자리를 비우러 나갔다 와도 고친 것이 그대로 있고, 자리가 나면 저장된다
    await p.click('.logo'); await p.waitForSelector('.home'); await p.click(`[data-doc=${id}] .acts .btn`); await p.waitForSelector('.editor'); await count(p, '.nd >> text=못 적은 것', 1); assert.match(await p.textContent('.saved'), /저장 못 함/); assert.ok(!(await docs(p)).includes('못 적은 것')); await p.evaluate(() => { self.full = false; }); await p.keyboard.press('Control+s'); await p.waitForSelector('.toast >> text=저장했습니다'); assert.ok((await docs(p)).includes('못 적은 것'));
    await p.evaluate(() => { self.full = true; }); await nd(p, '보안 교육').click(); await p.fill('#n-title', '두 번째로 못 적은 것'); await p.waitForSelector('.saved.bad'); await p.click('.logo'); await p.waitForSelector('.home'); await p.evaluate(() => { self.full = false; }); await p.click(`[data-doc=${id}] .face`); await p.waitForSelector('.reader'); await count(p, '.nd >> text=두 번째로 못 적은 것', 1); assert.ok((await docs(p)).includes('두 번째로 못 적은 것')); clean(p);
    // 다른 창과 겹쳐 묻는 동안 창을 닫아도, 고친 것은 따로 남는다
    await p.click('.seg >> text=고치기'); await p.waitForSelector('.editor'); const q = await open(APP + '#edit-' + id, { ctx: p.context() }); await q.waitForSelector('.editor'); await nd(p, '노트북').click(); await nd(q, '노트북').click(); await Promise.all([p.fill('#n-title', '첫 창의 노트북'), q.fill('#n-title', '둘째 창의 노트북')]); const ask = 'dialog >> text=다른 창에서도 고쳤습니다', lose = await Promise.race([p.waitForSelector(ask).then(() => p), q.waitForSelector(ask).then(() => q)]); await lose.goto('about:blank'); const r = await open(APP + '#home', { ctx: p.context() }); await count(r, '.acts.mine', 2); const all = await docs(r); assert.ok(all.includes('첫 창의 노트북') && all.includes('둘째 창의 노트북')); clean(r);
  },
  async '겹친 채 닫은 창의 내용'() {
    // 저장하지 못한 내용은, 다른 창이 그 뒤에 계속 고쳐 저장해도 남는다. 고치는 화면을 떠난 뒤에 닫아도 남는다
    for (const away of [false, true]) {
      const p = await open(); await copyOf(p, 'ex-onboard'); await settle(p); const id = (await saved(p)).id, q = await open(APP + '#edit-' + id, { ctx: p.context() }); await q.waitForSelector('.editor'); await nd(q, '노트북').click(); await q.fill('#n-title', '둘째 창의 노트북'); await count(p, '.nd >> text=둘째 창의 노트북', 1);
      // 다른 창이 저장했다는 소식을 아직 받지 못한 때를 흉내 낸다. 저장된 번호만 앞서 있다
      await p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('hnflow-docs'); r.onsuccess = () => { const t = r.result.transaction('docs', 'readwrite'), s = t.objectStore('docs'), g = s.getAll(); g.onsuccess = () => { for (const d of g.result) s.put({ ...d, rev: d.rev + 5 }); }; t.oncomplete = () => { r.result.close(); ok(); }; }; }));
      await nd(p, '노트북').click(); await p.fill('#n-title', '첫 창의 노트북'); if (away) await p.click('.logo'); await p.waitForSelector('dialog >> text=다른 창에서도 고쳤습니다'); if (away) await p.waitForSelector('.home'); await p.goto('about:blank');
      await q.reload(); await nd(q, '보안 교육').click(); await q.fill('#n-title', '이어서 고친 것'); await settle(q); assert.ok(JSON.stringify(await table(q, 'docs')).includes('이어서 고친 것'));
      const r = await open(APP + '#home', { ctx: p.context() }); await count(r, '.acts.mine', 2); const all = JSON.stringify(await table(r, 'docs')); assert.ok(all.includes('첫 창의 노트북') && all.includes('둘째 창의 노트북')); assert.deepEqual(await r.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('.hot.'))), [], '저장한 뒤에는 사본을 치운다'); clean(r); await q.close();
    }
  },
  async '저장소를 새로 만들어도 못 적은 것은 남기'() {
    const p = await open(); await copyOf(p, 'ex-onboard'); await settle(p); const d = await saved(p); await p.goto('about:blank'); const c = p.context(), bad = await c.newPage(); await bad.addInitScript(() => { const o = indexedDB.open.bind(indexedDB); let n = 0; IDBFactory.prototype.open = function (...a) { if (!n++) throw new DOMException('broken', 'UnknownError'); return o(...a); }; });
    const seed = await open(APP + '#home', { ctx: c }); await seed.evaluate((d) => localStorage.setItem('hnflow.hot.' + d.id, JSON.stringify({ rev: 1, doc: { ...d, title: '못 적은 흐름', edited: '2030-01-01T00:00:00.000Z' } })), d); await seed.goto('about:blank');
    await bad.goto(APP + '#home'); await bad.click('.home .warn button'); await bad.click('dialog .danger'); await bad.waitForFunction(() => /못 적은 흐름/.test(document.querySelector('.home')?.textContent || '')); await bad.close();
  },
  async '백업을 남기지 못했으면 다시 묻기'() {
    const p = await open(); await copyOf(p, 'ex-onboard'); const id = (await saved(p)).id; await p.click('.seg >> text=보기'); await p.fill('#run-name', '홍길동'); await p.waitForTimeout(400); await p.click('.logo'); await copyOf(p, 'ex-outage'); await settle(p); const other = (await saved(p)).id; await p.click('.logo'); await p.click('.home-tools >> text=백업과 되살리기'); const file = await download(p, () => p.click('text=백업 파일 만들기')); await p.keyboard.press('Escape');
    await p.evaluate((id) => new Promise((ok) => { const r = indexedDB.open('hnflow-docs'); r.onsuccess = () => { const t = r.result.transaction(['docs', 'heads'], 'readwrite'), s = t.objectStore('docs'), g = s.get(id); g.onsuccess = () => s.put({ ...g.result, json: g.result.json.replace('장애', '장해') }); t.objectStore('heads').delete(id); t.oncomplete = () => { r.result.close(); ok(); }; }; }), other); await p.goto(APP + '#home'); await p.reload(); await count(p, '.broken-card', 1);
    const del = async () => { await p.click(`[data-doc=${id}] [aria-label$="지우기"]`); await p.click('dialog .danger'); await p.waitForSelector('dialog >> text=백업을 남기지 못했습니다'); }; await del(); await p.keyboard.press('Escape'); await count(p, 'dialog', 0); assert.ok((await table(p, 'docs')).some((d) => d.id === id), '그만두면 지우지 않는다');
    // 이 컴퓨터의 진행 기록이 바뀌는데 지금 모습을 남기지 못한다
    const raw = JSON.parse(file.text), mine = raw.runs.find((r) => r.id === id).runs[0]; mine.name = ''; mine.edited = raw.made = new Date().toISOString(); const f = join(tmp, '다른 기록.hnback'); writeFileSync(f, JSON.stringify(raw)); const back = async () => { const [c] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=파일 열기')]); await c.setFiles(f); await p.waitForSelector('.pickable'); assert.match(await p.textContent('dialog'), /지금 기록 1개가 백업의 것으로 바뀝니다/); await p.click('dialog .btn.main'); await p.waitForSelector('dialog >> text=지금 모습을 백업으로 남기지 못했습니다'); }, name = async () => (await table(p, 'runs')).find((r) => r.id === id).runs[0].name;
    await back(); await p.keyboard.press('Escape'); await count(p, 'dialog', 0); await p.waitForTimeout(200); assert.equal(await name(), '홍길동', '그만두면 바꾸지 않는다'); await count(p, '.broken-card', 1); await back(); await p.click('dialog .danger'); await count(p, '.broken-card', 0); assert.equal(await name(), ''); clean(p);
  },
  async '보내는 파일에 담긴 것을 모두 보여 주기'() {
    const p = await open(); await p.click('[data-doc=ex-outage] .face'); await p.waitForSelector('.k-branch.nd'); const way = await p.evaluate(() => document.querySelector('.k-branch.nd').dataset.id); await p.click(node(way)); await p.locator('.ways button').first().click(); await p.fill('#run-name', '홍길동'); await p.waitForTimeout(400); await p.click('text=진행 보내기'); await p.waitForSelector('.preview table'); await p.uncheck('#send-name'); const told = await p.locator('.preview').evaluate((e) => e.textContent); await shot(p, 'send'); const run = JSON.parse((await download(p, () => p.click('text=파일로 저장'))).text).run; assert.ok(Object.keys(run.seen).length && Object.keys(run.picks).length); assert.match(told, new RegExp(`열어 본 칸.*${Object.keys(run.seen).length}개 보기`)); assert.match(told, new RegExp(`고른 갈래.*${Object.keys(run.picks).length}개 보기`)); assert.ok(told.includes(run.id), '번호도 담긴다고 말한다'); assert.ok(!JSON.stringify(run).includes('홍길동'));
    // 기록을 넣어 내보낼 때는 하나뿐이어도 누구의 것인지 보인다
    await p.click('.bar >> text=내보내기'); await p.check('#with-run'); assert.equal(await p.locator('#which-run').isVisible(), true); assert.match(await p.textContent('#which-run'), /홍길동/); assert.match(await p.textContent('dialog'), /막힌 까닭/); clean(p);
  },
  async '받은 파일을 두 탭에서 열기'() {
    const p = await open(); await p.click('[data-doc=ex-onboard] .face'); await p.click('text=내보내기'); const f = await download(p, () => p.click('[data-out=html]')), a = await open('file://' + f.file), b = await open('file://' + f.file, { ctx: a.context() }), ck = async (q, id, i) => { await q.click(node(id)); await q.locator('.pane .tasks input').nth(i).check(); };
    await ck(a, 'pass', 0); await b.waitForFunction(() => /1개 끝남/.test(document.querySelector('.meter')?.textContent || '')).catch(() => {}); await ck(b, 'pass', 1); await b.waitForTimeout(200); const c = await open('file://' + f.file, { ctx: a.context() }); assert.match(await c.textContent('.meter'), /2개 끝남/, '두 탭에서 한 일이 모두 남는다'); clean(a); clean(b); clean(c);
    // 기록을 넣어 보낸 파일도, 아직 아무것도 하지 않은 탭은 다른 탭의 기록을 함께 쓴다. 처음부터 다시 하면 남는 기록이 없다
    await p.fill('#run-name', '홍길동'); await p.waitForTimeout(400); await p.click('text=내보내기'); await p.check('#with-run'); const g = await download(p, () => p.click('[data-out=html]')), x = await open('file://' + g.file), y = await open('file://' + g.file, { ctx: x.context() }), stored = (q) => q.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('hnflow.runs.')).flatMap((k) => JSON.parse(localStorage.getItem(k)))); assert.equal(await x.inputValue('#run-name'), '홍길동');
    await ck(x, 'pass', 0); await y.waitForFunction(() => /1개 끝남/.test(document.querySelector('.meter')?.textContent || '')); await ck(y, 'pass', 1); await y.waitForTimeout(200); assert.equal((await stored(y)).length, 1); await y.evaluate(() => { const k = Object.keys(localStorage).find((n) => n.startsWith('hnflow.runs.')), l = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify([...l, { ...l[0], id: 'r-other' }])); }); const z = await open('file://' + g.file, { ctx: x.context() }); await z.click('text=처음부터 다시'); await z.click('dialog .danger'); await count(z, 'dialog', 0); assert.equal(await z.inputValue('#run-name'), '', '지웠다고 했으면 지워져 있다'); assert.ok((await stored(z)).every((r) => !r.name && !Object.keys(r.done).length), '빈 기록만 남는다'); clean(z);
    await c.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; }); await c.click(node('pass')); await c.locator('.pane .tasks input').first().uncheck(); await c.waitForSelector('.toast >> text=이 브라우저에 저장할 수 없습니다'); clean(c);
  },
  async 'Windows 통로가 안 된다고 할 때'() {
    // Windows 프로그램이 주는 기능을 흉내 낸다. 처음 켰을 때는 바깥 백업이 실패하고, 다시 켜면 된다
    const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, reducedMotion: 'reduce' }); await c.addInitScript(() => { const get = (k) => JSON.parse(localStorage.getItem('test.' + k) || 'null'), set = (k, v) => localStorage.setItem('test.' + k, JSON.stringify(v)); self.hnBackup = async (text) => { set('calls', (get('calls') || 0) + 1); if (get('fail')) return '자리가 없음'; set('text', text.length); set('out', new Date().toISOString()); return ''; }; self.hnBackups = async () => (get('out') ? [{ name: 'backup-20261226.hnback', at: get('out'), size: 1 }] : []); self.hnBackupPart = async () => ''; self.hnOpenLink = async () => false; });
    const p = await open(APP, { ctx: c }), calls = () => p.evaluate(() => +localStorage.getItem('test.calls')), again = async () => { await p.goto(APP + '#home'); await p.reload(); await p.waitForSelector('.home'); await p.waitForTimeout(500); }; await copyOf(p, 'ex-onboard'); await settle(p); await again(); await again(); const was = await calls(); assert.ok(was >= 1); await again(); assert.equal(await calls(), was, '달라진 것이 없으면 다시 하지 않는다');
    await p.evaluate(() => localStorage.setItem('test.fail', 'true')); await p.locator('.acts.mine .btn').first().click(); await nd(p, '출입증 받기').click(); await p.fill('#n-title', '바뀐 것'); await settle(p); await p.goto(APP + '#home'); await p.reload(); await p.waitForSelector('.toast >> text=바깥 폴더에는 백업하지 못했습니다'); const id = (await saved(p)).id; await p.click(`[data-doc=${id}] [aria-label$="지우기"]`); await p.click('dialog .danger'); await count(p, '.acts.mine', 0); await count(p, 'dialog', 0); /* 안쪽에는 백업했으니, 못 남겼다고 묻지 않는다 */ await p.click('.toast >> text=되돌리기'); await count(p, '.acts.mine', 1); await p.evaluate(() => localStorage.removeItem('test.fail')); const bad = await calls(); await again(); assert.equal(await calls(), bad + 1, '지난번에 실패한 바깥 백업을 다시 한다'); await again(); assert.equal(await calls(), bad + 1);
    // 열 수 없는 주소, 다시 열 수 없을 만큼 큰 백업 파일
    await p.click('[data-doc=ex-breach] .face'); await p.waitForSelector('.reader .pane'); await p.evaluate(() => { const a = document.createElement('a'); a.href = 'https://a.example/100%'; a.textContent = '주소'; a.id = 'odd'; document.querySelector('.pane').append(a); }); await p.click('#odd'); await p.waitForSelector('.toast >> text=이 주소는 열 수 없습니다'); await p.click('.logo'); await p.click('.home-tools >> text=백업과 되살리기'); await p.evaluate(() => { const B = Blob; self.Blob = class extends B { get size() { return 7e7; } }; }); await p.click('text=백업 파일 만들기'); await p.waitForSelector('.toast >> text=60MB를 넘어서'); clean(p);
  },
  async '선이 가득 찬 흐름에 붙여 넣기'() {
    const p = await open(), k = 64, nodes = Array.from({ length: k }, (_, i) => ({ id: 'n' + i, title: '칸' + i, x: (i % 8) * 320, y: Math.floor(i / 8) * 200 })), edges = []; for (let i = 0; i < k && edges.length < 2000; i++) for (let j = 0; j < k && edges.length < 2000; j++) if (i !== j) edges.push({ id: `e${i}_${j}`, from: 'n' + i, to: 'n' + j }); p.setDefaultTimeout(20000);
    await openDoc(p, { format: 'hacknyang-flow', v: 3, id: 'd-full', title: '가득', nodes, edges }); await p.click('.seg >> text=고치기'); await p.waitForSelector('.editor'); await p.click(node('n0')); await p.keyboard.press('Control+a'); await p.keyboard.press('Control+c'); await p.keyboard.press('Control+v'); await p.waitForSelector('.toast >> text=선이 너무 많아'); await count(p, '.nd', k); clean(p);
  },
  async '가벼움'() {
    const p = await open(APP, { still: false }), cdp = await p.context().newCDPSession(p); await cdp.send('Performance.enable'); const m = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value])), use = async (ms, go) => { const a = await m(), t = Date.now(); await go?.(); await p.waitForTimeout(ms); const b = await m(); return Math.round(((b.TaskDuration - a.TaskDuration) * 1e5) / (Date.now() - t)); };
    await p.click('[data-doc=ex-breach] .face'); await p.waitForTimeout(600); const idle = await use(2000), play = await use(4000, () => p.click('text=자동 넘김')); await p.goto(APP); await p.reload();
    // 200칸짜리 흐름에서 칸 하나를 끌 때
    const big = { format: 'hacknyang-flow', v: 2, title: '큰 흐름', nodes: Array.from({ length: 200 }, (_, i) => ({ id: 'n' + i, title: '단계 ' + i, x: 200 + (i % 20) * 320, y: 100 + Math.floor(i / 20) * 180, blocks: [{ type: 'text', text: '설명' }] })), edges: Array.from({ length: 199 }, (_, i) => ({ from: 'n' + i, to: 'n' + (i + 1) })) }, f = join(tmp, 'big.hnflow'); writeFileSync(f, JSON.stringify(big)); const [c] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=파일 열기')]); await c.setFiles(f); await p.waitForSelector('.reader'); await p.click('.seg button:has-text("고치기")'); await p.waitForSelector('.editor'); const s = await mid(p.locator(node('n105'))); await p.mouse.move(...s); await p.mouse.down(); const t = Date.now(); for (let i = 1; i <= 40; i++) await p.mouse.move(s[0] + i * 3, s[1] + i * 2); const each = (Date.now() - t) / 40; await p.mouse.up(); await p.locator('#n-title').click(); const t2 = Date.now(); await p.keyboard.type('글자를 친다 열두자'); const typing = (Date.now() - t2) / 10, mem = (await m()).JSHeapUsedSize / 1048576;
    console.log(`   쉬는 동안 ${idle}%, 쭉 보는 동안 ${play}% (코어 하나 기준), 200칸: 끌기 한 번 ${each.toFixed(0)}ms, 글자 하나 ${typing.toFixed(0)}ms, 메모리 ${mem.toFixed(1)}MB`); assert.ok(idle <= 6, '쉬는 동안 ' + idle); assert.ok(play < 45, '자동 넘김 ' + play); assert.ok(each < 40 && typing < 120, `${each} ${typing}`); clean(p);
  },
};

const only = (process.env.BROWSER || 'chromium') !== 'chromium' ? '가벼움' : ''; if (only) console.log(`건너뜀: ${only} (재는 도구가 Chromium 에만 있다)`);
const want = process.argv.slice(2), run = Object.entries(scenes).filter(([n]) => n !== only && (!want.length || want.some((x) => n.includes(x))));
// 병렬 장면끼리 창을 공유하지 않는다. 장면이 끝나면 그 장면의 프로필부터 닫는다.
const one = ([n, f]) => sceneContexts.run(new Set(), async () => {
  try {
    await f();
    return [n];
  } catch (e) {
    return [n, e];
  } finally {
    await Promise.all([...sceneContexts.getStore()].map((c) => c.close()));
  }
});
const warm = await browser.newPage(); await warm.goto(APP, { timeout: 60000 }); await warm.close(); // 브라우저가 처음 켜질 때의 느림을 첫 장면이 떠안지 않게 한다
const t0 = Date.now(), todo = run.filter(([n]) => n !== '가벼움'), res = Array(todo.length); let next = 0;
await Promise.all(Array.from({ length: +process.env.AT_ONCE || (process.env.BROWSER === 'firefox' ? 1 : 4) }, async () => { for (let i; (i = next++) < todo.length;) res[i] = await one(todo[i]); })); for (const r of run.filter(([n]) => n === '가벼움')) res.push(await one(r)); // 재는 장면은 혼자 돌린다
await browser.close(); let bad = 0;
for (const [n, e] of res) { if (e) bad++; console.log((e ? 'FAIL ' : 'ok   ') + n + (e ? '\n     ' + String(e.stack || e).split('\n').slice(0, 9).join('\n     ') : '')); }
console.log(`${res.length - bad} / ${res.length} 통과, ${((Date.now() - t0) / 1000).toFixed(1)}초`); process.exit(bad ? 1 : 0);
