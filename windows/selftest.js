// --selftest 일 때만 돈다. 사람 대신 화면을 눌러 보고 무엇이 되었는지 적는다.
(() => {
  const errors = [], wait = (ms) => new Promise((r) => setTimeout(r, ms)), $ = (q) => document.querySelector(q);
  const until = async (what, f, ms = 40000) => { const t = Date.now(); _hnLog('기다림: ' + what); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error('되지 않음: ' + what); await wait(100); } };
  addEventListener('error', (e) => errors.push(e.message)); addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));
  document.addEventListener('securitypolicyviolation', (e) => errors.push('CSP ' + e.violatedDirective + ' ' + e.blockedURI));
  addEventListener('load', async () => {
    const r = { webview2: true, title: document.title, errors };
    try {
      if (self.hnOpened) {
        r.board = await until('연 파일이 화면에 뜨기', () => document.querySelectorAll('.nd').length);
        const all = (name, store) => new Promise((ok) => { const q = indexedDB.open(name); q.onsuccess = () => { const g = q.result.transaction(store).objectStore(store).getAll(); g.onsuccess = () => { q.result.close(); ok(g.result); }; }; });
        r.stored = (await all('hnflow-docs', 'docs')).length;
        r.blobs = (await all('hnflow', 'files')).map((b) => b.size);
        const out = async (kind) => { [...document.querySelectorAll('.bar button')].find((b) => b.textContent.includes('내보내기')).click(); (await until('내보내기 창 ' + kind, () => $(`[data-out=${kind}]`))).click(); await until(kind + ' 내보내기', () => !$('dialog[open]')); r[kind] = true; };
        await out('html'); await out('png'); await wait(3000);
      } else {
        r.examples = await until('예제가 뜨기', () => document.querySelectorAll('.flow').length);
        await document.fonts.load('16px "HN Guide Text"', '가'); r.fonts = document.fonts.check('16px "HN Guide Text"', '가'); localStorage.setItem('selftest', '1'); r.store = localStorage.getItem('selftest') === '1'; localStorage.removeItem('selftest'); r.size = [innerWidth, innerHeight, devicePixelRatio];
      }
    } catch (e) { errors.push(e.message); }
    _hnReport(JSON.stringify(r));
  });
})();
