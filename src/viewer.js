// 내보낸 파일이 열리는 화면. 고치는 기능은 들어 있지 않다.
import './look.js';
import { action, play } from './stage.js';
import { Reader } from './reader.js';
import { Present } from './present.js';
import { findBox } from './find.js';
import { settingsBox } from './settings.js';
import { readRunFile } from './runfile.js';
import { normalizeRun, uid } from './model.js';
import { modal } from './dom.js';
import { unpack } from './share.js';
import { useFiles } from './files.js';
import { resolve } from './vars.js';
import { loadRuns, saveRuns } from './viewer-store.js';
import { h, menuBtn, btn, toast } from './dom.js';
import { t } from './i18n.js';
import { sendBox, myCalendar } from './sendbox.js';

const root = document.getElementById('app'); let view = null;
try {
  const got = unpack(JSON.parse(document.getElementById('flow-data').textContent)), doc = resolve(got.doc), subs = new Map([...got.subs].map(([k, d]) => [k, resolve(d)])); useFiles(got.files);
  const present = (at) => { view.stop(); if (!document.querySelector('.present')) new Present(view.doc, { subs: view.subs, at, onClose: (id) => id && view.go(id, { record: false }) }); };
  const find = () => { if (!document.querySelector('.find-box')) findBox(async () => [doc, ...subs.values()], (id, node) => { if (view.path.length) view.exit(0); if (id !== doc.id) view.enter(id); if (node) view.go(node); }); };
  const restore=()=>{
    const picker=h('input',{type:'file',accept:'.hnrun,.json'});
    const dlg=modal(t('lab.restoreRun'),[h('p',null,t('lab.restoreInfo')),picker]);
    picker.onchange=async()=>{
      try{
        const f=picker.files[0];if(!f||f.size>4e6)throw Error(t('run.big'));
        const got=readRunFile(JSON.parse(await f.text()));
        if(!dlg.open)return;
        if(got.id!==doc.id||got.run.edition!==doc.structure?.edition)throw Error(t('lab.other'));
        const r=normalizeRun({...got.run,id:uid('r'),sent:''},doc,subs);
        view.flush();view.pickRun(r);dlg.close();toast(t('lab.ready'));
      }catch(e){toast(e instanceof SyntaxError?t('run.bad'):e.message);}
    };
  };
  const start = () => {
    view?.destroy(); document.title = doc.title; let runs = loadRuns(doc, subs); if (!runs.length && got.run) runs = [got.run]; const host = h('main.host');
    root.replaceChildren(h('header.bar', null, h('strong.dt', null, doc.title), h('div.sp'), doc.structure && action('play',()=>{view.stop();play(doc,'',id=>view.go(id));}), menuBtn(t('more'), () => [doc.structure&&['open',t('lab.restoreRun'),restore],['show', t('show.name'), () => present(view.cur)], ['find', t('find'), find, 'Ctrl+K'], ['look', t('look.title'), () => settingsBox({ onLang: start })]])), host);
    let told = false; const save = (all, gone) => { if (!saveRuns(doc, all, gone) && !told) { told = true; toast(t('viewer.nosave')); } };
    view = new Reader(host, doc, { subs, runs, keeper: { change: (run, fn, all) => save(all), drop: () => save([], loadRuns(doc, subs).map((r) => r.id)) }, changes: got.changes, onSend: (run) => { save(view.runs.includes(run) ? view.runs : [run, ...view.runs]); sendBox(doc, subs, run, (fn) => view.change(fn, { whole: true })); }, /* 번호를 남겨, 다시 보내도 같은 사람의 기록이 되게 한다 */ onCalendar: (run) => myCalendar(doc, subs, run) });
  };
  start(); addEventListener('pagehide', () => view.flush()); addEventListener('storage', (e) => { if (e.key === 'hnflow.runs.' + doc.id + (doc.structure ? '.'+doc.structure.edition : '')) view.sync(loadRuns(doc, subs)); });
  document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open],.present,.guide-box')) { e.preventDefault(); find(); } });
} catch (e) { root.replaceChildren(h('p.broken', null, t('viewer.bad', { e: e.message }))); }
