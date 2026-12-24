// 내 진행을 파일로 보내기 전에, 무엇이 담기는지 그대로 보여 준다
import { h, put, btn, modal, toast, icon } from './dom.js';
import { progress, tasksOf, shortDay } from './model.js';
import { toRunFile, NO_TIME } from './runfile.js';
import { rowOf, toIcs } from './table.js';
import { fileName, saveFile, saveError } from './share.js';
import { t } from './i18n.js';

export function sendBox(doc, subs, run) {
  const ck = (id, on) => h('input', { type: 'checkbox', id, checked: on, onchange: () => draw() }), name = ck('send-name', !!run.name), times = ck('send-times', false), answers = ck('send-answers', false), view = h('div.preview', { role: 'status' }), hasQuiz = doc.nodes.some((n) => n.blocks.some((b) => b.type === 'quiz'));
  const file = () => toRunFile(doc, subs, run, { name: name.checked, times: times.checked, answers: answers.checked });
  const draw = () => {
    const f = file(), r = f.run, p = progress(doc, r, undefined, subs), row = (a, b) => h('tr', null, h('th', null, a), h('td', null, b));
    put(view, h('table', null, h('tbody', null, row(t('send.flow'), doc.title), row(t('run.name'), r.name || t('send.none')), row(t('run.start'), r.start || t('send.none')), row(t('send.done'), [t('track.done', { a: p.done, b: p.total }), h('details', null, h('summary', null, t('send.list')), h('ul', null, p.list.map((x) => h('li', null, icon(x.done ? 'check' : 'minus', 14), ' ' + x.task.text + (x.done && x.done !== NO_TIME ? ' (' + shortDay(new Date(x.done)) + ')' : '')))))]), row(t('stuck.title'), p.stuck.length ? h('ul', null, p.stuck.map((x) => h('li', null, `${x.node.title}: ${x.why}`))) : t('send.none')),
      hasQuiz && row(t('send.answers'), Object.keys(r.answers).length ? t('send.answers.n', { n: Object.keys(r.answers).length }) : t('send.none')))));
  };
  const save = async () => { try { const f = file(); if (await saveFile(fileName([f.run.name, doc.title].filter(Boolean).join(' '), '.hnrun'), JSON.stringify(f, null, 1), 'application/json')) { d.close(); toast(t('send.saved')); } } catch (e) { toast(saveError(e)); } };
  const d = modal(t('send.title'), [h('p', null, t('send.tip')), h('div.cks', null, h('label.ck', null, name, h('span', null, t('send.name'))), h('label.ck', null, times, h('span', null, t('send.times'))), hasQuiz && h('label.ck', null, answers, h('span', null, t('send.quiz')))), h('h3', null, t('send.inside')), view], [btn(t('cancel'), { class: 'ghost', onclick: () => d.close() }), btn(t('send.save'), { class: 'main', onclick: save }, 'save')]); draw();
}
export const hasDue = (doc, subs) => [doc, ...(subs?.values() || [])].some((d) => d.nodes.some((n) => tasksOf(n).some((x) => x.due != null)));
export async function saveCalendar(rows, title, names = false) {
  const { text, count } = toIcs(rows, { title, names }); if (!count) return toast(t('ics.none'));
  try { if (await saveFile(fileName(title, '.ics'), text, 'text/calendar')) toast(t('ics.saved', { n: count })); } catch (e) { toast(saveError(e)); }
}
export const myCalendar = (doc, subs, run) => (run.start ? saveCalendar([rowOf(doc, run, subs)], doc.title) : toast(t('ics.start')));
