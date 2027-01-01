// 진행 관리판: 사람마다 한 줄. 어디까지 했는지, 늦은 일, 오늘 할 일, 막힌 까닭을 한 표로 본다.
import { results } from './exercise.js';
import { action } from './stage.js';
import { h, put, btn, iconBtn, icon, modal, toast, confirmBox, dayInput } from './dom.js';
import { rowOf, peopleCsv, tasksCsv } from './table.js';
import { saveCalendar } from './sendbox.js';
import { fileName, saveFile, saveError } from './share.js';
import { blankRun, dayKey, parseDay, shortDay, isUsed } from './model.js';
import { NO_TIME } from './runfile.js';
import { compare, t } from './i18n.js';

const got = (run) => run.sent > '1971'; // 손으로 넣은 사람은 아직 받은 것이 없다
export class Track {
  // data.load() 는 [{ doc, subs, runs }] 를 준다
  constructor(root, app, data, { flow = '' } = {}) {
    this.app = app; this.data = data; this.flow = flow; this.state = ''; this.q = ''; this.sets = [];
    this.pickFlow = h('select', { 'aria-label': t('track.flow'), onchange: (e) => { this.flow = e.target.value; this.draw(); } }); this.tabs = h('div.tabs', { role: 'group', 'aria-label': t('track.state') }); this.body = h('div.track-body'); this.sum = h('p.dim', { role: 'status' });
    this.el = h('div.home.track', null, h('div.home-top', null, h('div', null, h('h1', null, t('track')), h('p', null, t('track.lead'))), h('div.news', null, btn(t('track.read'), { class: 'main big', onclick: () => app.chooseRuns() }, 'open'), btn(t('track.add'), { onclick: () => this.addBox() }, 'plus'))),
      h('div.sec', null, this.pickFlow, this.tabs, h('input.search', { type: 'search', placeholder: t('track.search'), 'aria-label': t('track.search'), oninput: (e) => { this.q = e.target.value.trim().toLowerCase(); this.draw(); } })), this.sum, this.body,
      h('div.home-tools', null, btn(t('track.csv'), { onclick: () => this.csvBox() }, 'sheet'), btn(t('track.ics'), { onclick: () => { const l = this.list(); saveCalendar(l, t('track.ics.title'), true); } }, 'cal')), h('p.dim', null, t('track.note')));
    root.append(this.el); this.reload();
  }
  destroy() { this.gone = true; this.el.remove(); }
  async reload() { const sets = await this.data.load(); if (this.gone) return; this.sets = sets; this.draw(); }
  rows() { const today = dayKey(new Date()); return this.sets.flatMap(({ doc, subs, runs }) => runs.filter(isUsed).map((run) => rowOf(doc, run, subs, today))); }
  static is = { late: (r) => r.p.late > 0, today: (r) => r.p.today > 0, stuck: (r) => r.p.stuck.length > 0, done: (r) => !r.p.stuck.length && !r.p.retry.length && r.p.total > 0 && r.p.done === r.p.total };
  list(rows = this.rows()) {
    const f = Track.is[this.state], urgent = (r) => (r.p.stuck.length ? 4 : 0) + (r.p.late ? 2 : 0) + (r.p.today ? 1 : 0);
    return rows.filter((r) => (!this.flow || r.doc.id === this.flow) && (!f || f(r)) && (!this.q || [r.run.name, r.doc.title, r.p.at?.title, ...r.p.stuck.flatMap((s) => [s.doc.title, s.node.title, s.why]), ...r.p.retry.map((s) => s.node.title)].join('\n').toLowerCase().includes(this.q))).sort((a, b) => urgent(b) - urgent(a) || b.p.late - a.p.late || compare(a.run.name, b.run.name));
  }
  draw() {
    const all = this.rows(), used = this.sets.filter((s) => s.runs.some(isUsed)), scope = all.filter((r) => !this.flow || r.doc.id === this.flow), l = this.list(all), active = document.activeElement?.dataset?.k;
    if (this.flow && !used.some((s) => s.doc.id === this.flow)) used.push(...this.sets.filter((s) => s.doc.id === this.flow));
    put(this.pickFlow, h('option', { value: '' }, t('track.allflows')), used.map((s) => h('option', { value: s.doc.id, selected: s.doc.id === this.flow }, s.doc.title)));
    put(this.tabs, ['', 'late', 'today', 'stuck', 'done'].map((k) => h('button', { type: 'button', 'data-k': 'tab-' + k, 'aria-pressed': String(this.state === k), onclick: () => { this.state = k; this.draw(); } }, t(k ? 'state.' + k : 'all') + ' ' + (k ? scope.filter(Track.is[k]).length : scope.length))));
    this.sum.textContent = all.length ? t('track.sum', { n: l.length, late: l.reduce((a, r) => a + r.p.late, 0), today: l.reduce((a, r) => a + r.p.today, 0), stuck: l.filter((r) => r.p.stuck.length).length }) : '';
    put(this.body, this.sets.filter(x=>x.doc.structure&&(!this.flow||x.doc.id===this.flow)&&(x.runs.length||x.archived||this.flow)).map(x=>h('div.labrow',null,x.doc.title,action('analysis',()=>results(x,this.app)))),!all.length ? h('div.none-yet', null, h('b', null, t('track.none')), h('p', null, t('track.none.tip'))) : !l.length ? h('div.none-yet', null, t('track.nohit')) : this.table(l));
    if (active) this.el.querySelector(`[data-k="${active}"]`)?.focus();
  }
  table(l) {
    const cols = t('track.cols').split('|'), td = (i, cls, ...k) => h('td', { class: cls, 'data-c': cols[i] }, k), items = (list, cls, say) => (list.length ? h('details', null, h('summary', { class: cls }, say(list.length)), h('ul', null, list.slice(0, 40).map((x) => h('li', null, x.task.text, h('small', null, ' ' + [x.day && shortDay(parseDay(x.day)), x.task.who].filter(Boolean).join(', ')))))) : h('span.dim', null, t('track.zero')));
    return h('table.people', null, h('thead', null, h('tr', null, cols.map((c) => h('th', { scope: 'col' }, c)))), h('tbody', null, l.map((r) => {
      const { doc, run, p } = r, name = run.name || t('track.noname'), openStep = (s) => this.app.read(doc.id, s && { doc: s.doc.id, node: s.node.id }, run.id),
        open = () => openStep(p.current), all = Track.is.done(r);
      return h('tr', { 'data-run': run.id }, h('th', { scope: 'row', 'data-c': cols[0] }, h('button.link', { type: 'button', onclick: open }, name), h('small', null, doc.title)),
        td(1, '', dayInput({ value: run.start, 'aria-label': t('track.startof', { n: name }) }, (v) => { this.app.changeRun(doc.id, run, (x) => { x.start = v; }).then(() => this.reload()); })),
        td(2, 'nums', h('div.meter', null, h('span', null, all && icon('check', 15), t('track.done', { a: p.done, b: p.total })), h('i', { style: { '--p': p.pct + '%' } }))),
        td(3, '', all ? h('b.good', null, t('state.done')) : p.retry.length && !p.stuck.length ? btn(t('quiz.review'), { class: 'small', onclick: open }) : p.at ? p.at.title || t('node.untitled') : h('span.dim', null, t('track.zero'))),
        td(4, '', !run.start && p.dated ? h('span.dim', null, t('track.nostart')) : items(p.lateList, 'late', (n) => t('meter.late', { n })), p.unsure > 0 && h('small.dim', null, t('track.unsure'))), td(5, '', items(p.todayList, 'now', (n) => t('meter.today', { n }))),
        td(6, '', p.stuck.length ? h('ul.why-list', null, p.stuck.map((x) => h('li', null, icon('stuck', 15), h('span', null, h('button.link', { type: 'button', onclick: () => openStep(x) }, (x.path.length ? x.doc.title + ' / ' : '') + (x.node.title || t('node.untitled'))), ' ' + x.why)))) : h('span.dim', null, t('track.zero'))),
        td(7, 'last', h('small', null, got(run) ? t('track.sent', { d: shortDay(new Date(run.sent)) }) : t('track.local')), iconBtn('trash', t('track.del', { n: name }), { onclick: async () => { if (await confirmBox(t('track.del.title'), t('track.del.text', { n: name, d: doc.title }), t('ed.keep.del'), true)) { await this.app.dropRun(doc.id, run.id); this.reload(); } } })));
    })));
  }
  addBox() {
    const flows = this.sets.map((s) => s.doc).sort((a, b) => compare(a.title, b.title)), name = h('input#add-name', { type: 'text', maxlength: 40 }), start = h('input#add-start', { type: 'date', value: dayKey(new Date()) }), flow = h('select#add-flow', null, flows.map((d) => h('option', { value: d.id, selected: d.id === this.flow }, d.title)));
    const add = async () => { if (!name.value.trim()) return name.focus(); const r = blankRun(name.value.trim()); if (/^20/.test(start.value) && parseDay(start.value)) r.start = start.value; r.sent = NO_TIME; const chosen=flows.find(x=>x.id===flow.value);if(chosen?.structure)r.edition=chosen.structure.edition;await this.app.changeRun(flow.value, r); d.close(); this.reload(); };
    const f = (el, label) => h('div.f', null, h('label', { for: el.id }, label), el), d = modal(t('track.add'), [f(name, t('run.name')), f(flow, t('track.which')), f(start, t('run.start')), h('p.dim', null, t('track.add.tip'))], [btn(t('cancel'), { class: 'ghost', onclick: () => d.close() }), btn(t('track.add.ok'), { class: 'main', onclick: add })]); name.focus();
  }
  csvBox() {
    const l = this.list(); if (!l.length) return toast(t('track.nohit')); const out = async (kind) => { try { if (await saveFile(fileName([t('track'), t('csv.' + kind + '.name'), dayKey(new Date())].join(' '), '.csv'), kind === 'people' ? peopleCsv(l) : tasksCsv(l, dayKey(new Date())), 'text/csv')) { d.close(); toast(t('out.done')); } } catch (e) { toast(saveError(e)); } };
    const way = (k, ic) => h('button', { type: 'button', 'data-out': 'csv-' + k, onclick: () => out(k) }, icon(ic, 24), h('span', null, h('b', null, t('csv.' + k + '.name')), h('small', null, t('csv.' + k + '.tip')))), d = modal(t('track.csv'), [h('p', null, t('csv.warn', { n: l.length })), h('div.outs', null, way('people', 'table'), way('tasks', 'tasks'))]);
  }
}
// 진행 파일 여러 개를 읽은 결과를 한눈에
export const readResult = (list) => modal(t('take.title'), h('table.people.small', null, h('thead', null, h('tr', null, t('take.cols').split('|').map((c) => h('th', null, c)))), h('tbody', null, list.map((x) => h('tr', null, h('td', null, x.name), h('td', null, x.title || ''), h('td', { class: x.ok ? '' : 'late' }, icon(x.ok ? 'check' : 'x', 15), ' ' + x.msg))))), null, { wide: true });
