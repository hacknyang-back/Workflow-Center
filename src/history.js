// 판 기록: 예전 판을 보고, 두 판의 차이를 그림으로 견주고, 되돌린다
import { h, put, btn, iconBtn, confirmBox, modal, toast } from './dom.js';
import { Board, zoomBar } from './board.js';
import { structureDiff } from './structure.js';
import { diffDocs, mergeDocs } from './diff.js';
import { resolve } from './vars.js';
import { shortDay } from './model.js';
import { t } from './i18n.js';

export const whenText = (iso) => { const d = new Date(iso); return `${shortDay(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
// 두 판을 한 그림에 겹쳐 보여 준다. 색뿐 아니라 "새로 생김, 바뀜, 없어짐" 글과 선의 모양으로도 구분한다.
export class Compare {
  constructor(root) {
    this.stage = h('div.stage'); this.list = h('div.diff-list'); this.el = h('div.compare', null, h('div.mid', null, h('p.legend', null, ['new', 'changed', 'gone'].map((k) => h('span', { class: 'is-' + k }, h('span.chip', null, t('diff.' + k))))), this.stage), this.list); root.append(this.el);
    this.board = new Board(this.stage, { on: { tap: (id) => this.at(id) } }); this.stage.append(zoomBar(this.board));
  }
  destroy() { this.board.destroy(); this.el.remove(); }
  at(id) { this.board.setSel({ nodes: [id] }); this.board.reveal(id, { min: 0.6 }); for (const b of this.list.querySelectorAll('[data-node]')) { const on = b.dataset.node === id; b.classList.toggle('on', on); if (on) b.scrollIntoView({ block: 'nearest' }); } }
  show(a, b) {
    a = resolve(a); b = resolve(b); const d = diffDocs(a, b), m = mergeDocs(a, b, d), first = !this.shown; this.shown = true; this.board.setDoc(m.doc); this.board.setNotes(new Map([...m.nodes].map(([id, k]) => [id, { cls: 'is-' + k, text: t('diff.' + k) }]))); this.board.setEdgeNotes(m.edges); this.board.setSel({}); if (first) this.board.fit();
    const parts=structureDiff(a.structure,b.structure);
    put(this.list, h('h2', null, t('diff.list')), parts.map(([k,name])=>h('p',null,t('diff.'+k)+' · '+name)), d.same && !parts.length ? h('p.dim', null, t('diff.none')) : [d.list.length ? h('ul', null, d.list.map((c) => h('li', { class: 'is-' + c.kind }, h('span.chip', null, t('diff.' + c.kind)), h('span', null, c.node ? h('button.link', { type: 'button', 'data-node': c.node, onclick: () => this.at(c.node) }, c.title) : h('b', null, c.title), c.what && h('small', null, c.what))))) : h('p.dim', null, t('diff.nothing')), (d.moved > 0 || d.look > 0) && h('p.dim', null, [d.moved && t('diff.moved', { n: d.moved }), d.look && t('diff.look', { n: d.look })].filter(Boolean).join(' '))]);
  }
}
export class History {
  // data: { doc, load(), restore(old), apart(old), name(name), drop(no) }
  constructor(root, data) {
    this.data = data; this.side = h('nav.olds', { 'aria-label': t('past') }); this.host = h('div.past-main'); this.acts = h('div.past-acts'); this.el = h('div.past', null, this.side, h('div.past-body', null, this.acts, this.host)); root.append(this.el); this.reload();
  }
  destroy() { this.gone = true; this.cmp?.destroy(); this.el.remove(); }
  async reload(keep = null) { const l = await this.data.load(); if (this.gone) return; this.olds = l; this.a = l.find((o) => o.no === keep) || l.find((o) => o.doc) || null; this.b = null; this.draw(); }
  draw() {
    const row = (o) => h('li', null, h('button', { type: 'button', 'data-old': o.no, 'aria-pressed': String(o === this.a), disabled: !o.doc, onclick: () => { this.a = o; if (this.b === o) this.b = null; this.draw(); } }, h('b', null, o.name || t('past.' + o.why)), h('small', null, whenText(o.at) + (o.name ? ', ' + t('past.' + o.why) : '')), !o.doc && h('small.late', null, t('past.bad'))));
    put(this.side, btn(t('past.keep'), { onclick: () => this.nameBox() }, 'save'), this.olds.length ? h('ul', null, this.olds.map(row)) : h('p.dim', null, t('past.none')));
    if (!this.a) { this.cmp?.destroy(); this.cmp = null; put(this.acts); put(this.host, h('div.none-yet', null, h('b', null, t('past.none')), h('p', null, t('past.none.tip')))); return; }
    const others = this.olds.filter((o) => o.doc && o !== this.a), pick = h('select', { 'aria-label': t('past.with'), onchange: (e) => { this.b = others.find((o) => String(o.no) === e.target.value) || null; this.compare(); } }, h('option', { value: '' }, t('past.now')), others.map((o) => h('option', { value: o.no, selected: o === this.b }, `${o.name || t('past.' + o.why)}, ${whenText(o.at)}`)));
    put(this.acts, h('span.past-line', null, h('b', null, this.a.name || t('past.' + this.a.why)), ' ', h('span.dim', null, whenText(this.a.at)), ' → ', pick), h('div.sp'), btn(t('past.apart'), { onclick: () => this.data.apart(this.a) }, 'copy'), btn(t('past.back'), { class: 'main', onclick: async () => { const n = await this.data.people(); if (await confirmBox(t('past.back.title'), t('past.back.text') + (n ? ' ' + t('past.back.people', { n }) : ''), t('past.back'))) await this.data.restore(this.a); } }, 'history'), iconBtn('trash', t('past.drop'), { onclick: async () => { if (await confirmBox(t('past.drop.title'), t('past.drop.text'), t('ed.keep.del'), true)) { await this.data.drop(this.a.no); this.reload(); } } })); this.compare();
  }
  compare() { if (!this.cmp) { put(this.host); this.cmp = new Compare(this.host); } const [x, y] = this.b && this.b.no < this.a.no ? [this.b, this.a] : [this.a, this.b]; this.cmp.show(x.doc, y?.doc || this.data.doc); }
  nameBox() { const name = h('input#past-name', { type: 'text', maxlength: 40, placeholder: t('past.name.ph') }), save = async () => { const v = name.value.trim(); if (!v) return name.focus(); d.close(); await this.data.name(v); toast(t('past.kept')); this.reload(); }, d = modal(t('past.keep'), h('div.f', null, h('label', { for: 'past-name' }, t('past.name')), name), [btn(t('cancel'), { class: 'ghost', onclick: () => d.close() }), btn(t('past.keep.ok'), { class: 'main', onclick: save })]); name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } }); name.focus(); }
}
