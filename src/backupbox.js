// 백업과 되살리기 창
import { h, put, btn, modal, toast, icon } from './dom.js';
import { t } from './i18n.js';
import { listBackups, makeBackup, autoBackup } from './backup.js';
import { whenText } from './history.js';
import { saveFile, saveError } from './share.js';
import { dayKey } from './model.js';

const OPEN = 60e6; // 이보다 큰 파일은 다시 열 수 없다(app.js 의 OPEN)

const size = (n) => (n < 1e6 ? t('bak.kb', { n: Math.max(1, Math.round(n / 1024)) }) : t('bak.mb', { n: (n / 1048576).toFixed(1) }));
// app: { state(doc) → same|changed|gone|broken, restore(backup, ids) }
export async function backupBox(app) {
  const list = h('ul.baks'), draw = async () => { const l = await listBackups(); put(list, l.length ? l.map((b) => h('li', null, icon(b.out ? 'save' : 'history', 20), h('span', null, h('b', null, whenText(b.at)), h('small', null, [b.docs != null && t('bak.docs', { n: b.docs }), b.runs > 0 && t('bak.runs', { n: b.runs }), size(b.size), b.out && t('bak.out')].filter(Boolean).join(', '))), btn(t('bak.look'), { class: 'small', onclick: () => open(b) }))) : h('li.none', null, t('bak.none'))); };
  const open = async (b) => { let got; try { got = await b.read(); } catch { return toast(t('bak.cannot')); } d.close(); pickBox(app, got); };
  const now = btn(t('bak.now'), { onclick: async () => { now.disabled = true; const r = await autoBackup(true).catch((e) => (e.inner ? 'out' : 'fail')); now.disabled = false; toast(t('bak.did.' + r)); await draw(); } }, 'history');
  const file = btn(t('bak.file'), { class: 'main', onclick: async () => { try { const b = await makeBackup({ files: true }); if (new Blob([b.text]).size > OPEN) return toast(t('bak.big')); if (await saveFile(t('bak.name', { d: dayKey(new Date()) }) + '.hnback', b.text, 'application/json')) toast(b.left ? t('bak.left', { n: b.left }) : b.bad ? t('bak.badn', { n: b.bad }) : t('out.done')); } catch (e) { toast(saveError(e)); } } }, 'save');
  const d = modal(t('bak'), [h('p', null, t('bak.text')), list, h('h3', null, t('bak.keep')), h('p.dim', null, t('bak.keep.tip'))], [now, btn(t('bak.read'), { onclick: () => { d.close(); app.chooseFile(); } }, 'open'), file]); d.classList.add('bak-box'); await draw(); return d;
}
// 무엇을 되살릴지 고른다. 지금 없는 것과 깨진 것만 미리 골라 둔다.
export async function pickBox(app, got) {
  const rows = []; for (const doc of got.docs.values()) rows.push({ doc, state: await app.state(doc) }); const order = { broken: 0, gone: 1, changed: 2, same: 3 }; rows.sort((a, b) => order[a.state] - order[b.state] || a.doc.title.localeCompare(b.doc.title));
  const boxes = rows.map((r) => h('input', { type: 'checkbox', checked: r.state === 'gone' || r.state === 'broken', disabled: r.state === 'same', onchange: () => say() })), chosen = () => rows.filter((_, i) => boxes[i].checked), told = h('p.say', { role: 'status' }), withRuns = h('input', { type: 'checkbox', checked: true, onchange: () => say() }), nRuns = [...got.runs.values()].reduce((n, l) => n + l.length, 0), nLost = nRuns ? await app.runsLost(got) : 0;
  const say = () => { const n = chosen().length; told.textContent = t('bak.chosen', { n }); ok.disabled = !n && !(nRuns && withRuns.checked); };
  const ok = btn(t('bak.do'), { class: 'main', onclick: async () => { ok.disabled = true; d.close(); await app.restore(got, new Set(chosen().map((r) => r.doc.id)), withRuns.checked); } });
  const d = modal(t('bak.pick'), [h('p', null, got.made ? t('bak.made', { d: whenText(got.made) }) : t('bak.nodate')), got.bad > 0 && h('p.warn', null, t('bak.badn', { n: got.bad })), got.left > 0 && h('p.warn', null, t('bak.left', { n: got.left })),
    h('ul.baks.pickable', null, rows.length ? rows.map((r, i) => h('li', null, h('label.ck', null, boxes[i], h('span', null, r.doc.title || t('doc.untitled'), h('small', null, t('bak.is.' + r.state)))))) : h('li.none', null, t('bak.nodocs'))),
    nRuns > 0 && h('label.ck', null, withRuns, h('span', null, t('bak.withruns', { n: nRuns }), h('small', null, t('bak.withruns.tip')), nLost > 0 && h('small', null, h('b', null, t('bak.runslost', { n: nLost }))))), h('p.dim', null, t('bak.safe')), told], [btn(t('cancel'), { class: 'ghost', onclick: () => d.close() }), ok]); d.classList.add('bak-box'); say(); return d;
}
