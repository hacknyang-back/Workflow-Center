// 화면과 프로그램 사이의 통로. 이 글은 창에 뜨는 모든 페이지에서 먼저 돌기 때문에, 우리 화면이 아니면 아무것도 건네지 않는다.
// 열쇠(KEY)는 켤 때마다 새로 만들고, 프로그램은 열쇠가 맞는 부름만 듣는다. 프로그램은 열쇠를 화면으로 되돌려 보내지 않는다(tools/no-echo.mjs).
((KEY, INDEX, OPENED) => {
  if (self !== top || location.href.split('#')[0] !== new URL(INDEX).href) return;
  const raw = { save: _hnSave, link: _hnOpenLink, part: _hnPart, backup: _hnBackup, backups: _hnBackups, backupPart: _hnBackupPart }, wait = {}; let n = 0;
  self._hnDone = (id, r) => { const p = wait[id]; delete wait[id]; if (p) r.error ? p[1](new Error(r.error)) : p[0](r.path || ''); };
  self.hnSaveFile = (name, text) => new Promise((ok, no) => { wait[++n] = [ok, no]; raw.save(KEY, n, name, text); });
  self.hnOpenLink = (url) => raw.link(KEY, url);
  self.hnPart = (i) => raw.part(KEY, i);
  self.hnBackup = (text) => raw.backup(KEY, text);
  self.hnBackups = () => raw.backups(KEY);
  self.hnBackupPart = (name, i) => raw.backupPart(KEY, name, i);
  self.hnOpened = OPENED;
})
