// 내보낸 파일이 열리는 화면. 고치는 기능은 들어 있지 않다.
import './look.js';
import { Reader } from './reader.js';
import { Present } from './present.js';
import { findBox } from './find.js';
import { settingsBox } from './settings.js';
import { unpack } from './share.js';
import { useFiles } from './files.js';
import { resolve } from './vars.js';
import { loadRuns, saveRuns } from './viewer-store.js';
import { h, menuBtn, btn } from './dom.js';
import { t } from './i18n.js';
import { sendBox, myCalendar } from './sendbox.js';

const root = document.getElementById('app'); let view = null;
try {
  const got = unpack(JSON.parse(document.getElementById('flow-data').textContent)), doc = resolve(got.doc), subs = new Map([...got.subs].map(([k, d]) => [k, resolve(d)])); useFiles(got.files);
  const present = (at) => { if (!document.querySelector('.present')) new Present(doc, { subs, at, onClose: (id) => id && view.go(id) }); };
  const find = () => { if (!document.querySelector('.find-box')) findBox(async () => [doc, ...subs.values()], (id, node) => { if (view.path.length) view.exit(0); if (id !== doc.id) view.enter(id); if (node) view.go(node); }); };
  const start = () => {
    view?.destroy(); document.title = doc.title; let runs = loadRuns(doc, subs); if (!runs.length && got.run) runs = [got.run]; const host = h('main.host');
    root.replaceChildren(h('header.bar', null, h('strong.dt', null, doc.title), h('div.sp'), btn(t('show.name'), { class: 'wide-only', onclick: () => present(view.path.length ? null : view.cur) }, 'show'), menuBtn(t('more'), () => [['show', t('show.name'), () => present(view.path.length ? null : view.cur)], ['find', t('find'), find, 'Ctrl+K'], ['look', t('look.title'), () => settingsBox({ onLang: start })]])), host);
    const keep = (_, rest) => saveRuns(doc, rest);
    view = new Reader(host, doc, { subs, runs, keeper: { change: (run, fn, all) => saveRuns(doc, all), drop: keep }, changes: got.changes, onShow: () => present(null), onSend: (run) => sendBox(doc, subs, run), onCalendar: (run) => myCalendar(doc, subs, run) });
  };
  start(); addEventListener('storage', (e) => { if (e.key === 'hnflow.runs.' + doc.id) view.sync(loadRuns(doc, subs)); });
  document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open],.present')) { e.preventDefault(); find(); } });
} catch (e) { root.replaceChildren(h('p.broken', null, t('viewer.bad', { e: e.message }))); }
