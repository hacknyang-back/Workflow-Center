// --selftest 일 때만 돈다. 사람 대신 화면을 눌러 보고 무엇이 되었는지 적는다.
(() => {
  const errors = [], wait = (ms) => new Promise((r) => setTimeout(r, ms)), $ = (q) => document.querySelector(q);
  const until = async (what, f, ms = 40000) => { const t = Date.now(); _hnLog('기다림: ' + what); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error('되지 않음: ' + what); await wait(100); } };
  addEventListener('error', (e) => errors.push(e.message)); addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));
  document.addEventListener('securitypolicyviolation', (e) => errors.push('CSP ' + e.violatedDirective + ' ' + e.blockedURI));
  let echoed = self.chrome?.webview ? 0 : null; self.chrome?.webview?.addEventListener('message', () => { echoed++; }); // 화면이 보낸 말(열쇠가 들어 있다)이 화면으로 되돌아오면 센다
  addEventListener('load', async () => {
    const r = { webview2: true, title: document.title, errors };
    try {
      if (self.hnOpened) {
        r.board = await until('연 파일이 화면에 뜨기', () => document.querySelectorAll('.nd').length);
        const all = (name, store) => new Promise((ok) => { const q = indexedDB.open(name); q.onsuccess = () => { const g = q.result.transaction(store).objectStore(store).getAll(); g.onsuccess = () => { q.result.close(); ok(g.result); }; }; });
        r.stored = (await all('hnflow-docs', 'docs')).length;
        r.blobs = (await all('hnflow', 'files')).map((b) => b.size);
        const play = $('.bar [data-lab=play]');
        if (play) {
          // Opening a lesson must not grade it. No replies or private material are exported.
          const progress = async () => JSON.stringify(await all('hnflow-docs', 'runs'));
          const before = await progress();
          play.click();
          const dialog = await until('구조 발표', () => $('.labdialog'));
          const map = dialog.querySelector('.architecture');
          r.parts = map.querySelectorAll('[data-ref]').length;
          r.timings = [];
          for (let i = 0; i < 30; i++) {
            const btn = dialog.querySelector(i % 2 ? '[data-lab=prev]' : '[data-lab=next]');
            const tick = performance.now();
            btn.click();
            // A hidden Windows test window can suspend requestAnimationFrame.
            dialog.querySelector('article').getBoundingClientRect();
            r.timings.push(Math.round(performance.now() - tick));
            await wait(20);
          }
          r.sameMap = dialog.querySelector('.architecture') === map;
          dialog.close();
          r.unchanged = before === await progress();
          if (!r.unchanged || !r.sameMap || !r.parts) throw Error('구조 발표 결과 확인 필요');
          r.echoed = echoed;
          _hnReport(JSON.stringify(r));
          return;
        }
        // 바깥 폴더에 백업이 생기고, 나누어 읽어도 그대로인지
        const press = async (what, q, name) => (await until(what, () => [...document.querySelectorAll(q)].find((b) => b.textContent.includes(name) && !b.disabled))).click();
        $('.logo').click(); await press('백업 창', '.home-tools button', '백업'); await press('지금 백업', 'dialog button', '지금 백업'); await until('백업 알림', () => $('.toast')); const baks = await until('바깥 백업', async () => { const l = await hnBackups(); return l.length && l; });
        r.backups = baks.map((b) => b.name); r.badName = await hnBackupPart('..\\log.txt', 0); r.noKey = [await _hnBackups('x'), await _hnBackupPart('', baks[0].name, 0)]; let text = ''; for (let i = 0; ; i++) { const p = await hnBackupPart(baks[0].name, i); if (!p) break; text += p; } const bak = JSON.parse(text); r.backup = [bak.format, bak.docs.length, Object.values(bak.files).map((x) => atob(x).length)];
        $('dialog[open]').close(); $('.flow .face').click(); await until('다시 읽기', () => document.querySelectorAll('.nd').length);
        const out = async (kind) => { [...document.querySelectorAll('.bar button')].find((b) => b.textContent.includes('내보내기')).click(); (await until('내보내기 창 ' + kind, () => $(`[data-out=${kind}]`))).click(); await until(kind + ' 내보내기', () => !$('dialog[open]')); r[kind] = true; };
        await out('html'); await out('png'); await wait(3000);
      } else if ((await hnBackups()).length) {
        // 브라우저 저장소가 통째로 사라진 뒤에 켰다. 바깥 백업에서 되살린다
        const press = async (what, q, name) => (await until(what, () => [...document.querySelectorAll(q)].find((b) => b.textContent.includes(name) && !b.disabled))).click();
        await press('백업이 있다는 알림', '.home .warn button', '백업'); await press('백업 열기', '.baks button', '열어'); await press('되살리기', 'dialog .btn.main', '되살리기'); await until('되살린 흐름', () => $('.acts.mine'));
        await wait(500); const all = (name, store) => new Promise((ok) => { const q = indexedDB.open(name); q.onsuccess = () => { const g = q.result.transaction(store).objectStore(store).getAll(); g.onsuccess = () => { q.result.close(); ok(g.result); }; }; }); r.stored = (await all('hnflow-docs', 'docs')).length; r.blobs = (await all('hnflow', 'files')).map((b) => b.size);
      } else {
        r.examples = await until('예제가 뜨기', () => document.querySelectorAll('.flow').length);
        await document.fonts.load('16px "HN Guide Text"', '가'); r.fonts = document.fonts.check('16px "HN Guide Text"', '가'); localStorage.setItem('selftest', '1'); r.store = localStorage.getItem('selftest') === '1'; localStorage.removeItem('selftest'); r.size = [innerWidth, innerHeight, devicePixelRatio];
      }
    } catch (e) { errors.push(e.message); }
    r.echoed = echoed; _hnReport(JSON.stringify(r));
  });
})();
