// 종이로 뽑는 단계와 할 일
import { h } from './dom.js';
import { thumb } from './paint.js';
import { activeNodes, tasksOf, outs, dueLabel, dueDate, shortDay, blankRun } from './model.js';

export function printRun(doc, run = blankRun()) {
  document.querySelector('.print')?.remove(); const by = new Map(doc.nodes.map((n) => [n.id, n])), list = activeNodes(doc, run.picks).filter((n) => n.kind === 'step' || n.kind === 'branch'), cv = h('canvas'); let k = 0;
  const el = h('div.print', null, h('h1', null, doc.title), doc.summary && h('p', null, doc.summary), (run.name || run.start) && h('p', null, [run.name && `이름: ${run.name}`, run.start && `시작일: ${run.start}`].filter(Boolean).join(', ')), cv,
    h('table', null, h('thead', null, h('tr', null, ['차례', '단계', '할 일', '담당', '기한', '확인'].map((t) => h('th', null, t)))), list.map((n) => { const ts = tasksOf(n).filter((t) => t.text), rows = ts.length ? ts : [null], no = n.kind === 'step' ? ++k : '';
      return h('tbody', null, rows.map((t, j) => h('tr', null, j === 0 && h('td', { rowspan: rows.length }, no), j === 0 && h('td', { rowspan: rows.length }, h('b', null, n.title), n.sub && [h('br'), n.sub]), h('td', null, t ? t.text : n.kind === 'branch' ? outs(doc, n.id).map((e) => `${e.label}: ${by.get(e.to).title}`).join(' / ') : ''), h('td', null, t ? t.who : ''), h('td', null, t && t.due != null ? (dueDate(run.start, t.due) ? shortDay(dueDate(run.start, t.due)) : dueLabel(t.due)) : ''), h('td.c', null, t && (run.done[t.id] ? '✓' : '□'))))); })));
  document.body.append(el); thumb(cv, doc, 1000, 380); const off = () => { el.remove(); removeEventListener('afterprint', off); }; addEventListener('afterprint', off); print();
}
