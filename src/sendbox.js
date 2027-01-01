// 내 진행을 파일로 보내기 전에, 무엇이 담기는지 그대로 보여 준다
import { h, put, btn, modal, toast, icon, dayInput } from './dom.js';
import { progress, tasksOf, shortDay } from './model.js';
import { toRunFile, NO_TIME } from './runfile.js';
import { rowOf, toIcs } from './table.js';
import { fileName, saveFile, saveError } from './share.js';
import { t } from './i18n.js';

// set(fn): 이름이나 시작일을 여기서 적으면 기록에도 남긴다
export function sendBox(doc, subs, run, set = null) {
  const ck = (id, on) => h('input', { type: 'checkbox', id, checked: on, onchange: () => draw() }), name = ck('send-name', !doc.structure && !!run.name), times = ck('send-times', false), answers = ck('send-answers', false), view = h('div.preview', { role: 'status' }), hasQuiz = !!doc.structure || doc.nodes.some((n) => n.blocks.some((b) => b.type === 'quiz'));
  const file = () => toRunFile(doc, subs, run, { name: name.checked, times: times.checked, answers: answers.checked });
  const who = h('input#send-who', { type: 'text', maxlength: 40, value: run.name, oninput: () => { const v = who.value; run.name = v; set?.((r) => { r.name = v; }); draw(); } }), day = dayInput({ id: 'send-day', value: run.start }, (v) => { run.start = v; set?.((r) => { r.start = v; }); draw(); }), warn = h('p.warn', { role: 'status' });
  // 하위 흐름까지 모아 이름으로 적는다
  const names = (r, get) => { const l = [[doc, r], ...Object.entries(r.subs || {}).map(([id, p]) => [subs?.get(id), p])].flatMap(([d, p]) => (d ? get(d, p) : [])); return l.length ? h('details', null, h('summary', null, t('send.n', { n: l.length })), h('ul', null, l.map((x) => h('li', null, x)))) : t('send.none'); };
  const draw = () => {
    warn.hidden = !!(run.name && name.checked && (run.start || !hasDue(doc, subs))); warn.textContent = t(!run.name || !name.checked ? 'send.noname' : 'send.nostart');
    const f = file(), r = f.run, p = progress(doc, r, undefined, subs), row = (a, b) => h('tr', null, h('th', null, a), h('td', null, b));
    put(view, h('table', null, h('tbody', null, row(t('send.flow'), doc.title), row(t('run.name'), r.name || t('send.none')), row(t('run.start'), r.start || t('send.none')), row(t('send.done'), [t('track.done', { a: p.done, b: p.total }), h('details', null, h('summary', null, t('send.list')), h('ul', null, p.list.map((x) => h('li', null, icon(x.done ? 'check' : 'minus', 14), ' ' + x.task.text + (x.done && x.done !== NO_TIME ? ' (' + shortDay(new Date(x.done)) + ')' : '')))))]), row(t('stuck.title'), p.stuck.length ? h('ul', null, p.stuck.map((x) => h('li', null, `${x.node.title}: ${x.why}`))) : t('send.none')),
      row(t('send.seen'), names(f.run, (d, p) => d.nodes.filter((n) => p.seen[n.id]).map((n) => n.title || t('node.untitled')))), row(t('send.picks'), names(f.run, (d, p) => d.edges.filter((e) => p.picks[e.from] === e.id).map((e) => `${d.nodes.find((n) => n.id === e.from).title}: ${e.label || d.nodes.find((n) => n.id === e.to).title}`))), row(t('send.id'), r.id),
      answers.checked && row(t('lab.tries'),h('pre', {style:{'white-space':'pre-wrap'}},JSON.stringify([r,...Object.values(r.subs||{})].map(p=>[p.attempts,p.routes,p.observations])))),
      hasQuiz && row(t('send.answers'), Object.keys(r.answers).length ? t('send.answers.n', { n: Object.keys(r.answers).length }) : t('send.none')))));
  };
  const save = async () => { try { const f = file(); if (await saveFile(fileName([f.run.name, doc.title].filter(Boolean).join(' '), '.hnrun'), JSON.stringify(f, null, 1), 'application/json')) { d.close(); toast(t('send.saved')); } } catch (e) { toast(saveError(e)); } };
  const d = modal(t('send.title'), [h('p', null, t('send.tip')), h('div.pair.big', null, h('div.f', null, h('label', { for: 'send-who' }, t('run.name')), who), h('div.f', null, h('label', { for: 'send-day' }, t('run.start')), day)), warn, h('div.cks', null, h('label.ck', null, name, h('span', null, t('send.name'))), h('label.ck', null, times, h('span', null, t('send.times'))), hasQuiz && h('label.ck', null, answers, h('span', null, t('send.quiz')))), h('h3', null, t('send.inside')), view], [btn(t('cancel'), { class: 'ghost', onclick: () => d.close() }), btn(t('send.save'), { class: 'main', onclick: save }, 'save')]); draw();
}
export const hasDue = (doc, subs) => [doc, ...(subs?.values() || [])].some((d) => d.nodes.some((n) => tasksOf(n).some((x) => x.due != null)));
export async function saveCalendar(rows, title, names = false) {
  const { text, count } = toIcs(rows, { title, names }); if (!count) return toast(t('ics.none'));
  try { if (await saveFile(fileName(title, '.ics'), text, 'text/calendar')) toast(t('ics.saved', { n: count })); } catch (e) { toast(saveError(e)); }
}
export const myCalendar = (doc, subs, run) => (run.start ? saveCalendar([rowOf(doc, run, subs)], doc.title) : toast(t('ics.start')));
