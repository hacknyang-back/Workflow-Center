// 발표 모드: 큰 글씨로 한 칸씩. 전체 그림에서 지금 자리로 부드럽게 옮겨 간다. 진행 기록은 건드리지 않는다.
import { h, put, btn, iconBtn, icon } from './dom.js';
import { Board } from './board.js';
import { showBlock } from './blocks.js';
import { outs, ins, firstNode, activeNodes, blankRun, partOf, kindName } from './model.js';
import { t } from './i18n.js';

const ZOOMS = [1.3, 1.6, 1.9, 2.3];
let scale = 1; // 발표를 다시 열어도 글자 크기를 기억한다
export class Present {
  constructor(doc, { subs = new Map(), at = null, onClose = () => {} } = {}) {
    Object.assign(this, { top: doc, doc, subs: new Map([...subs, [doc.id, doc]]), onClose }); this.run = blankRun(); this.trail = []; this.path = []; this.cur = null; this.back0 = document.activeElement; this.k0 = document.documentElement.style.getPropertyValue('--k');
    this.stage = h('div.stage'); this.text = h('section.show-text', { 'aria-live': 'polite', tabindex: '-1' }); this.foot = h('div.show-bar');
    this.el = h('div.present', { role: 'dialog', 'aria-modal': 'true', 'aria-label': t('show.name') }, this.stage, this.text, this.foot); document.body.append(this.el); document.getElementById('app').inert = true;
    this.board = new Board(this.stage, { map: false, on: { tap: (id) => this.go(id), open: (id) => this.go(id) } });
    this.onKey = (e) => this.key(e); document.addEventListener('keydown', this.onKey); this.size(0); this.use(doc);
    if (at && this.by.has(at)) { this.go(at); } else this.draw(); this.text.focus({ preventScroll: true });
  }
  use(doc) { this.turn = (this.turn || 0) + 1; this.wide = false; this.doc = doc; this.by = new Map(doc.nodes.map((n) => [n.id, n])); this.board.setDoc(doc); this.board.fit(); }
  get part() { return partOf(this.run, this.doc.id, this.top.id); }
  close() { if (this.gone) return; this.gone = true; document.removeEventListener('keydown', this.onKey); this.board.destroy(); this.el.remove(); document.getElementById('app').inert = false; document.documentElement.style.setProperty('--k', this.k0); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); this.back0?.focus?.(); this.onClose(this.path.length ? null : this.cur); }
  size(d) { scale = Math.max(0, Math.min(ZOOMS.length - 1, scale + d)); document.documentElement.style.setProperty('--k', ZOOMS[scale]); }
  full() { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else document.documentElement.requestFullscreen?.().catch(() => {}); }
  key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return; const k = e.key, on = e.target.closest?.('button,a,input,video'), run = { ArrowRight: () => this.next(), PageDown: () => this.next(), ArrowLeft: () => this.back(), PageUp: () => this.back(), Backspace: () => this.back(), Home: () => this.whole(), Escape: () => (this.path.length ? this.exit() : this.close()), '+': () => this.size(1), '=': () => this.size(1), '-': () => this.size(-1), f: () => this.full(), F: () => this.full() }[k] || (k === ' ' && !on ? () => this.next() : null) || (/^[1-9]$/.test(k) && this.ways().length > 1 ? () => { const w = this.ways()[k - 1]; if (w) this.take(w); } : null);
    if (run) { e.preventDefault(); run(); }
  }
  ways() { if (!this.cur) { const f = firstNode(this.doc); return f ? [{ to: f.id }] : []; } return outs(this.doc, this.cur); }
  take(e) { if (this.by.get(this.cur)?.kind === 'branch') this.part.picks[this.cur] = e.id; return this.go(e.to, e.id); }
  next() { const w = this.ways(); if (w.length === 1) this.take(w[0]); else if (w.length > 1) { const p = w.find((e) => e.id === this.part.picks[this.cur]); if (p) this.take(p); else this.text.querySelector('.show-ways button')?.focus(); } else if (this.path.length) this.exit(); }
  back() { const id = this.trail.pop() || (this.cur && ins(this.doc, this.cur)[0]?.from); if (id) this.go(id, null, true); else if (this.cur) { this.turn++; this.cur = null; this.draw(); this.board.fit(true); } else if (this.path.length) this.exit(); }
  enter(id) { const d = this.subs.get(id); if (!d || this.path.length >= 8) return; this.path.push({ doc: this.doc, cur: this.cur, trail: this.trail }); this.cur = null; this.trail = []; this.use(d); this.draw(); }
  exit() { const p = this.path.pop(); if (!p) return; this.cur = null; this.trail = []; this.use(p.doc); this.go(p.cur, null, true); this.trail = p.trail; }
  // 전체 그림과 지금 자리를 오간다
  whole() { this.turn = (this.turn || 0) + 1; this.wide = !this.wide; if (this.wide || !this.cur) this.board.fit(true); else this.zoomTo(this.cur, 700); this.marks(); this.drawBar(); }
  first() { this.path = []; this.trail = []; this.cur = null; this.run = blankRun(); this.use(this.top); this.draw(); this.board.fit(true); }
  zoomTo(id, ms) { const r = this.board.rect(), z = Math.max(0.5, Math.min(1.5, r.width / 620)); this.board.touched = true; return this.board.glide(this.board.camAt(id, z), ms); }
  async go(id, edge = null, back = false) {
    const n = this.by.get(id); if (!n || n.kind === 'note') return; const first = !this.cur, from = this.cur, turn = (this.turn = (this.turn || 0) + 1); if (!back && from && from !== id) this.trail.push(from);
    this.cur = id; this.wide = false; this.part.seen[id] = new Date().toISOString(); this.draw();
    if (!first && from !== id) { // 두 칸이 함께 보이게 물러났다가 다가간다
      const a = this.by.get(from), r = this.board.rect(), z = Math.min(this.board.cam.z, r.width / (Math.abs(a.x - n.x) + 420), r.height / (Math.abs(a.y - n.y) + 260)); this.board.touched = true;
      await this.board.glide({ z, x: r.width / 2 - ((a.x + n.x) / 2) * z, y: r.height / 2 - ((a.y + n.y) / 2) * z }, 420); if (turn !== this.turn || this.gone) return; if (edge) { await this.board.travel(edge); if (turn !== this.turn || this.gone) return; }
    }
    await this.zoomTo(id, first ? 1100 : 560);
  }
  marks() {
    const act = activeNodes(this.doc, this.part.picks), on = new Set(act.map((n) => n.id)), seen = this.part.seen;
    this.board.setMarks({ cur: this.cur, done: new Set(), off: this.wide ? new Set() : new Set(this.doc.nodes.filter((x) => x.kind !== 'note' && !on.has(x.id)).map((x) => x.id)), ink: new Set(this.doc.edges.filter((e) => seen[e.from] && seen[e.to] && (this.by.get(e.from).kind !== 'branch' || this.part.picks[e.from] === e.id)).map((e) => e.id)) });
  }
  draw() {
    this.marks(); const n = this.by.get(this.cur), w = this.ways();
    this.text.className = 'show-text c-' + (n?.color || 'teal'); this.text.scrollTop = 0;
    if (!n) put(this.text, h('h1', null, this.doc.title), this.doc.summary && h('p.sum', null, this.doc.summary), h('p.dim', null, t('show.tip')));
    else { const ctx = { run: this.part, start: '', change: (f) => f(this.part), subs: this.subs, enter: (id) => this.enter(id) }, blocks = n.blocks.map((b) => showBlock(b, ctx)).filter(Boolean); put(this.text, (n.kind !== 'step' || n.sub) && h('span.kind', null, n.kind === 'step' ? n.sub : kindName(n.kind)), h('h1', null, n.title || t('node.untitled')), h('div.blocks', null, blocks), w.length > 1 && h('ol.show-ways', null, w.map((e, i) => h('li', null, h('button', { type: 'button', onclick: () => this.take(e) }, h('b', null, i + 1), h('span', null, e.label || this.by.get(e.to).title || t('ways.n', { n: i + 1 }), e.label && h('small', null, this.by.get(e.to).title))))))); }
    this.drawBar();
  }
  drawBar() {
    const w = this.ways(), many = w.length > 1, list = activeNodes(this.doc, this.part.picks), i = list.findIndex((n) => n.id === this.cur), had = this.foot.contains(document.activeElement) ? document.activeElement.dataset.k : '';
    put(this.foot, h('div.show-l', null, h('span.show-at', null, this.cur && i >= 0 ? `${i + 1} / ${list.length}` : t('show.all')), iconBtn('fit', t(this.wide ? 'show.here' : 'show.whole'), { onclick: () => this.whole(), 'aria-pressed': String(!!this.wide) }), iconBtn('type', t('show.big'), { onclick: () => { if (scale === ZOOMS.length - 1) scale = -1; this.size(1); } }), document.documentElement.requestFullscreen && iconBtn('full', t('show.full'), { onclick: () => this.full() })),
      h('div.show-m', null, btn(t('prev'), { 'data-k': 'b', disabled: !this.cur && !this.path.length, onclick: () => this.back() }, 'prev'), many ? h('div.ways', { role: 'group', 'aria-label': this.by.get(this.cur).title }, w.map((e, j) => btn(e.label || this.by.get(e.to).title || t('ways.n', { n: j + 1 }), { 'data-k': 'w' + j, class: this.part.picks[this.cur] === e.id ? 'main' : 'pick', onclick: () => this.take(e) }))) : w.length ? btn(t(this.cur ? 'next' : 'show.begin'), { 'data-k': 'n', class: 'main', onclick: () => this.next() }, 'next') : this.path.length ? btn(t('flow.back', { n: this.path[this.path.length - 1].doc.title }), { 'data-k': 'n', class: 'main', onclick: () => this.exit() }, 'back') : h('span.fin', null, t('show.end'))),
      h('div.show-r', null, this.cur && btn(t('show.first'), { class: 'ghost', 'aria-label': t('show.first'), title: t('show.first'), onclick: () => this.first() }, 'undo'), btn(t('show.close'), { 'aria-label': t('show.close'), title: t('show.close'), onclick: () => this.close() }, 'x')));
    if (had) (this.foot.querySelector(`[data-k="${had}"]:not(:disabled)`) || this.foot.querySelector('.ways button,.main'))?.focus({ preventScroll: true });
  }
}
