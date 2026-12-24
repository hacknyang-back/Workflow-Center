// 견본 고르는 화면: 왼쪽에서 고르고, 오른쪽에서 그림과 하는 일을 미리 본 다음 가져간다.
import { h, put, btn, icon } from './dom.js';
import { thumb } from './paint.js';
import { SHELF, about, mistakes, checkedOn } from './examples/index.js';
import { activeNodes, tasksOf, dayKey } from './model.js';
import { t } from './i18n.js';
import { onLook } from './look.js';
import { indexOf, search } from './find.js';

const REPO = 'https://github.com/hacknyang-back/', OLD = 180;
const count = (d, k) => d.nodes.filter((n) => n.kind === k).length;
export const facts = (d) => [t('count.steps', { n: count(d, 'step') }), t('count.ways', { n: count(d, 'branch') })].join(', ');
export class Samples {
  constructor(root, app, at = {}) {
    this.app = app; this.at = at; this.kind = at.kind || null; this.q = ''; this.all = SHELF.flatMap(([k, l]) => l.map((d) => ({ d, k })));
    this.say = h('p.say', { role: 'status' }); this.list = h('div.smp-list', { role: 'group', 'aria-label': t('samples') }); this.tabs = h('div.tabs', { role: 'group', 'aria-label': t('samples.kind') }); this.side = h('section.smp-look', { 'aria-label': t('samples.look'), tabindex: '-1' });
    this.box = h('input.search', { type: 'search', placeholder: t('samples.search'), 'aria-label': t('samples.search'), oninput: () => { this.q = this.box.value.trim(); this.draw(); } });
    this.el = h('div.smp', null, h('div.smp-left', null, h('h1', null, t('samples')), h('p.dim', null, t('samples.tip')), h('div.smp-tools', null, this.tabs, this.box), this.say, this.list), this.side);
    root.append(this.el); this.draw(); this.show(this.all.find((x) => x.d.id === at.id) || this.hits[0], false); this.off = onLook(() => this.paint()); document.fonts?.ready.then(() => this.paint());
    this.size = new ResizeObserver(() => this.paint()); this.size.observe(this.side);
  }
  destroy() { this.off(); this.size.disconnect(); this.el.remove(); }
  draw() {
    put(this.tabs, [null, ...SHELF.map(([k]) => k)].map((k) => h('button', { type: 'button', 'aria-pressed': String(this.kind === k), onclick: () => { this.kind = this.at.kind = k; this.draw(); } }, k ? t('shelf.' + k) : t('all'))));
    const found = this.q ? new Set(search((this.index ||= indexOf(this.all.map((x) => x.d))), this.q, 5000).map((x) => x.doc)) : null; this.hits = this.all.filter((x) => (!this.kind || x.k === this.kind) && (!found || found.has(x.d.id)));
    this.say.textContent = this.hits.length ? t('samples.count', { n: this.hits.length }) : t('samples.none');
    put(this.list, SHELF.map(([k]) => { const l = this.hits.filter((x) => x.k === k); return l.length > 0 && [h('h2', null, t('shelf.' + k)), h('ul', null, l.map((x) => h('li', null, h('button', { type: 'button', 'data-sample': x.d.id, 'aria-pressed': String(this.now === x), onclick: () => this.show(x) }, h('b', null, x.d.title), h('small', null, about(x.d.id) ? x.d.summary.split(/(?<=\.)\s/)[0] : facts(x.d))))))]; }));
  }
  show(x, move = true) {
    if (!x) return; this.now = x; this.at.id = x.d.id; const { d } = x, a = about(d.id), miss = mistakes(d), day = checkedOn(d), age = day ? Math.floor((Date.parse(dayKey(new Date())) - Date.parse(day)) / 864e5) : 0, who = [...new Set(d.nodes.flatMap((n) => tasksOf(n).map((k) => k.who)).filter(Boolean))], n = d.nodes.flatMap(tasksOf).length;
    for (const b of this.list.querySelectorAll('[data-sample]')) b.setAttribute('aria-pressed', String(b.dataset.sample === d.id));
    this.cv = h('canvas', { role: 'img', 'aria-label': t('samples.map', { n: d.title }) });
    put(this.side, btn(t('samples.back'), { class: 'ghost only-narrow', onclick: () => { this.el.classList.remove('open'); this.list.querySelector('[aria-pressed=true]')?.focus(); } }, 'back'), h('h2', null, d.title), h('p', null, d.summary), this.cv,
      h('div.smp-go', null, btn(t('samples.take'), { class: 'main', onclick: () => this.app.copy(d) }, 'pen'), btn(t('samples.read'), { onclick: () => this.app.read(d.id) }, 'page')),
      h('dl.smp-facts', null, h('dt', null, t('samples.size')), h('dd', null, [facts(d), n && t('samples.tasks', { n })].filter(Boolean).join(', ')), who.length > 0 && [h('dt', null, t('samples.who')), h('dd', null, who.join(', '))],
        a && [h('dt', null, t('samples.ver')), h('dd', null, a.version), h('dt', null, t('samples.from')), h('dd', null, h('a', { href: REPO + a.repo, target: '_blank', rel: 'noopener noreferrer' }, a.repo), t('samples.docs', { n: a.files.length, c: a.commit.slice(0, 7) }))], day && [h('dt', null, t('samples.day')), h('dd', null, day)]),
      day && h('p.smp-note' + (age > OLD ? '.warn' : ''), null, t(a ? 'samples.note.product' : 'samples.note.law'), age > OLD && ' ' + t('samples.old', { n: age })),
      miss.length > 0 && [h('h3', null, t('samples.miss')), h('ul.dots', null, miss.map((m) => h('li', null, m)))],
      h('h3', null, t('samples.order')), h('ol.smp-steps', null, activeNodes(d).filter((x) => x.kind === 'step' || x.kind === 'branch').map((x) => h('li', null, icon(x.kind === 'branch' ? 'branch' : 'step', 18), h('span', null, x.title, x.sub && h('small', null, x.sub))))));
    this.side.scrollTop = 0; if (move) { this.el.classList.add('open'); this.el.scrollTop = 0; if (matchMedia('(max-width:900px)').matches) this.side.focus(); } this.paint();
  }
  paint() { const w = Math.round(this.cv?.clientWidth || 0); if (w > 40 && this.cv.isConnected) thumb(this.cv, this.now.d, w, Math.round(w * 0.56), { max: 1 }); }
}
