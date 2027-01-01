// 첫 화면: 내 흐름 목록과 예제
import { addCards } from './examples/cards.js';
import { lessonNames,lesson } from './examples/lessons.js';
import { newMap } from './studio.js';
import { h, put, btn, iconBtn, modal, confirmBox, toast } from './dom.js';
import { thumb } from './paint.js';
import { listHeads, lasting, isBroken, deleteDoc, putBack, loadDoc } from './store.js';
import { EXAMPLES, TEMPLATES } from './examples/index.js';
import { BRAND } from './brand.js';
import { textToDoc } from './text.js';
import { mdToDoc, looksMd } from './md.js';
import { shortDay } from './model.js';
import { t, compare } from './i18n.js';
import { onLook } from './look.js';

const PAGE = 60; // 흐름이 많아도 한 번에 이만큼만 그린다
const facts = (d) => { const s = d.steps ?? d.nodes.filter((n) => n.kind === 'step').length, b = d.ways ?? d.nodes.filter((n) => n.kind === 'branch').length; return [t('count.steps', { n: s }), b && t('count.ways', { n: b })].filter(Boolean).join(', '); };
const when = (iso) => { const d = new Date(iso), days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 864e5); return !iso || Number.isNaN(+d) ? '' : days <= 0 ? t('when.today') : days === 1 ? t('when.yesterday') : t('when.day', { d: shortDay(d) }); };

export class Home {
  constructor(root, app) {
    this.app = app; this.q = ''; this.folder = null; this.docs = listHeads(); this.max = PAGE; this.seen = new WeakSet();
    // 화면에 보일 때만 작은 그림을 그린다
    this.io = new IntersectionObserver((l) => { for (const e of l) if (e.isIntersecting && !this.seen.has(e.target)) { this.seen.add(e.target); this.paint(e.target); } }, { rootMargin: '240px' });
    this.list = h('div.shelf'); this.tabs = h('div.tabs', { role: 'group', 'aria-label': t('ed.folder') });
    this.el = h('div.home', null,
      h('div.home-top', null, h('div', null, h('h1', null, t('brand.label')), h('p', null, t('home.lead'))), h('div.news', null, btn(t('doc.new'), { class: 'main big', onclick: () => app.create() }, 'plus'), btn(t('home.typed'), { onclick: () => this.typed() }, 'text'), btn(t('home.open'), { onclick: () => app.chooseFile() }, 'open'), btn(t('lab.studio'),{onclick:()=>newMap(app)},'flow'))),
      h('div.labstart',null,h('b',null,t('lab.lessons')),lessonNames.map((_,i)=>btn(t('lab.lesson'+i),{class:'small','data-lesson':i,onclick:async e=>{const b=e.currentTarget;b.disabled=true;try{const d=lesson(i);await app.adopt(i===1?await addCards(d):d);}catch{app.full();}finally{b.disabled=false;}}},'book'))),
      h('div.home-tools', null, btn(t('track'), { onclick: () => app.track() }, 'table'), btn(t('find'), { onclick: () => app.find() }, 'find'), btn(t('bak'), { onclick: () => app.backup() }, 'history'), btn(t('look.title'), { onclick: () => app.settings() }, 'look')),
      !lasting() && h('div.warn', null, t(isBroken() ? 'home.broken' : 'home.fleeting'), isBroken() && h('p', null, btn(t('home.rebuild'), { class: 'small', onclick: () => app.rebuild() }))), this.tip = h('div'),
      h('section', null, h('div.sec', null, h('h2', null, t('home.mine')), this.tabs, this.docs.length > 5 && h('input.search', { type: 'search', placeholder: t('home.search'), 'aria-label': t('home.search'), oninput: (e) => { this.q = e.target.value.trim().toLowerCase(); this.max = PAGE; this.draw(); } })), this.list),
      h('section', null, h('div.sec', null, h('h2', null, t('home.samples')), h('p.dim', null, t('home.samples.tip')), btn(t('home.samples.all', { n: TEMPLATES.length }), { class: 'small push', onclick: () => app.samples() }, 'shelf')), h('div.shelf', null, EXAMPLES.map((d) => this.card(d, true)))),
      h('footer', null, t('home.foot', { v: `HackNyang ${BRAND.code} ${BRAND.version}` })));
    root.append(this.el); this.draw(); this.watch(this.el); this.off = onLook(() => this.repaint()); document.fonts?.ready.then(() => this.el.isConnected && this.repaint());
  }
  destroy() { this.off(); this.io.disconnect(); this.el.remove(); }
  watch(el) { for (const c of el.querySelectorAll('canvas')) this.io.observe(c); }
  async paint(cv) { cv.flow ||= (await loadDoc(cv.dataset.of).catch(() => ({}))).doc; if (cv.flow && cv.isConnected) thumb(cv, cv.flow, 320, 132); }
  repaint() { for (const c of this.el.querySelectorAll('canvas')) if (this.seen.has(c)) this.paint(c); }
  draw() {
    const folders = [...new Set(this.docs.map((d) => d.folder).filter(Boolean))].sort(compare); if (this.folder && !folders.includes(this.folder)) this.folder = null;
    put(this.tabs, folders.length > 0 && [null, ...folders].map((f) => h('button', { type: 'button', 'aria-pressed': String(this.folder === f), onclick: () => { this.folder = f; this.max = PAGE; this.draw(); } }, f || t('all'))));
    const hit = (d) => (!this.folder || d.folder === this.folder) && (!this.q || [d.title, d.summary, d.folder, d.words].join('\n').toLowerCase().includes(this.q)), l = this.docs.filter(hit);
    put(this.list, l.length ? l.slice(0, this.max).map((d) => (d.bad ? this.badCard(d) : this.card(d, false))) : h('div.none-yet', null, this.docs.length ? h('p', null, t('home.nohit')) : [h('b', null, t('home.none')), h('p', null, t('home.none.tip'))]),
      l.length > this.max && h('div.more-row', null, btn(t('home.more', { n: l.length - this.max }), { onclick: () => { this.max += PAGE; this.draw(); } })));
    this.watch(this.list);
  }
  card(d, sample) {
    const cv = h('canvas', { 'aria-hidden': 'true', 'data-of': d.id }); if (sample) cv.flow = d; const act = async (fn) => { const { doc } = await loadDoc(d.id); if (doc) await fn(doc); };
    return h('article.flow', { 'data-doc': d.id }, h('button.face', { type: 'button', onclick: () => this.app.read(d.id) }, cv, h('span.ft-t', null, h('b', null, d.title), h('small', null, [facts(d), !sample && when(d.edited), !sample && !this.folder && d.folder].filter(Boolean).join(', ')))),
      sample ? h('div.acts', null, h('p', null, d.summary), btn(t('take'), { class: 'small', onclick: () => this.app.copy(d) }, 'pen')) : h('div.acts.mine', null, btn(t('bar.edit'), { class: 'small', onclick: () => this.app.edit(d.id) }, 'pen'), iconBtn('copy', t('home.copy', { n: d.title }), { onclick: () => act(async (doc) => { await this.app.copy(doc, false); this.reload(); }) }), iconBtn('out', t('home.out', { n: d.title }), { onclick: () => act((doc) => this.app.exportBox(doc)) }), iconBtn('trash', t('home.del', { n: d.title }), { onclick: () => this.remove(d) })));
  }
  async remove(d) {
    const used = this.docs.filter((x) => x.id !== d.id && x.flows?.includes(d.id)); if (!(await confirmBox(t('del.title'), t('del.text', { n: d.title }) + (used.length ? ' ' + t('del.used', { n: used.map((x) => x.title).slice(0, 3).join(', ') }) : ''), t('ed.keep.del'), true))) return;
    if (!(await this.app.keepFirst('del.title', 'del.nokeep', 'ed.keep.del', { n: d.title }))) return; const box = await deleteDoc(d.id).catch(() => this.app.full()); this.reload(); if (box) toast(t('del.done', { n: d.title }), { label: t('undo'), run: async () => { await putBack(box).catch(() => this.app.full()); if (this.el.isConnected) this.reload(); } });
  }
  // 읽지 못하는 흐름도 조용히 숨기지 않는다
  badCard(d) { return h('article.flow.broken-card', { 'data-doc': d.id }, h('div.ft-t', null, h('b', null, d.title || t('doc.untitled')), h('small', null, t('bad.card'))), h('div.acts.mine', null, btn(t('bak'), { class: 'small', onclick: () => this.app.backup() }, 'history'), iconBtn('trash', t('home.del', { n: d.title }), { onclick: () => this.remove(d) }))); }
  hint() { put(this.tip, h('div.warn', { role: 'status' }, t('bak.hint'), h('p', null, btn(t('bak'), { class: 'small', onclick: () => this.app.backup() }, 'history')))); }
  reload() { this.docs = listHeads(); this.draw(); }
  typed() {
    const ta = h('textarea', { rows: 12, 'aria-label': t('typed.text'), spellcheck: 'false' }), cv = h('canvas'), say = h('p.say', { role: 'status' }); ta.value = t('typed.sample'); let doc;
    const draw = () => { const md = looksMd(ta.value), r = md ? mdToDoc(ta.value) : textToDoc(ta.value); doc = r.doc; if (md) r.skipped = r.count; const has = doc.nodes.length > 0; cv.hidden = !has; if (has) thumb(cv, doc, 420, 250); say.textContent = has ? facts(doc) + (r.skipped ? '. ' + t('typed.skipped', { n: r.skipped }) : '') : t('typed.none'); ok.disabled = !has; };
    const ok = btn(t('typed.ok'), { class: 'main', onclick: () => { d.close(); this.app.adopt(doc); } });
    ta.addEventListener('input', () => { clearTimeout(this.t); this.t = setTimeout(draw, 150); });
    const d = modal(t('home.typed'), h('div.typed', null, h('div', null, ta, h('dl.rules', null, t('typed.rules').split('|').map((x) => x.split('::')).map(([a, b]) => [h('dt', null, a), h('dd', null, b)]))), h('div.look', null, cv, say)), [btn(t('cancel'), { class: 'ghost', onclick: () => d.close() }), ok], { wide: true }); draw(); ta.focus();
  }
}
