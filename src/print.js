// 종이로 뽑는 단계와 할 일
import { h } from './dom.js';
import { thumb } from './paint.js';
import { activeNodes, tasksOf, outs, dueLabel, dueDate, shortDay, blankRun } from './model.js';
import { t } from './i18n.js';

export function printRun(doc, run = blankRun()) {
  document.querySelector('.print')?.remove(); const by = new Map(doc.nodes.map((n) => [n.id, n])), list = activeNodes(doc, run.picks).filter((n) => n.kind === 'step' || n.kind === 'branch'), cv = h('canvas'); let k = 0;
  const el = h('div.print', null, h('h1', null, doc.title), doc.summary && h('p', null, doc.summary), (run.name || run.start) && h('p', null, [run.name && t('print.name', { n: run.name }), run.start && t('print.start', { d: run.start })].filter(Boolean).join(', ')), cv,
    h('table', null, h('thead', null, h('tr', null, t('print.cols').split('|').map((x) => h('th', null, x)))), list.map((n) => { const ts = tasksOf(n).filter((x) => x.text), rows = ts.length ? ts : [null], no = n.kind === 'step' ? ++k : '';
      return h('tbody', null, rows.map((x, j) => h('tr', null, j === 0 && h('td', { rowspan: rows.length }, no), j === 0 && h('td', { rowspan: rows.length }, h('b', null, n.title), n.sub && [h('br'), n.sub]), h('td', null, x ? x.text : n.kind === 'branch' ? outs(doc, n.id).map((e) => `${e.label}: ${by.get(e.to).title}`).join(' / ') : ''), h('td', null, x ? x.who : ''), h('td', null, x && x.due != null ? (dueDate(run.start, x.due) ? shortDay(dueDate(run.start, x.due)) : dueLabel(x.due)) : ''), h('td.c', null, x && (run.done[x.id] ? '✓' : '□'))))); })));
  document.body.append(el); thumb(cv, doc, 1000, 380, { light: true }); const off = () => { el.remove(); removeEventListener('afterprint', off); }; addEventListener('afterprint', off); print();
}
