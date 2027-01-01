// 흐름을 보고 따라가는 화면. 만드는 사람의 "보기"와 내보낸 파일이 함께 쓴다.
import { exercise } from './exercise.js';
import { action,play } from './stage.js';
import { h, put, btn, iconBtn, icon, confirmBox, dayInput } from './dom.js';
import { Board, zoomBar, calm } from './board.js';
import { showBlock } from './blocks.js';
import { foldView, foldMap } from './fold.js';
import { walk, needsRetry, outs, ins, firstNode, activeNodes, tasksOf, blankRun, partOf, progress, kindName, isVideo, dayKey, shortDay } from './model.js';
import { t } from './i18n.js';
import { hasDue } from './sendbox.js';
import { look, SIZES } from './look.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const isStep = (n) => n.kind === 'step' || n.kind === 'branch';
export class Reader {
  // keeper: { change(run, fn), drop(run) }. subs: 하위 흐름(id 에서 문서로). changes: 지난번과 달라진 것. onSend, onShow: 진행 보내기, 발표
  constructor(root, doc, { subs = new Map(), runs = [], keeper = null, multi = false, at = null, onAt = null, changes = null, onSend = null, onShow = null, onCalendar = null } = {}) {
    Object.assign(this, { top: doc, doc, subs: new Map([...subs, [doc.id, doc]]), kids: subs, keeper, multi, onAt, changes, onSend, onShow, onCalendar }); this.runs = runs.length ? runs : [blankRun()]; this.run = this.runs[0]; this.cur = null; this.trail = []; this.path = []; this.shut = new Map();
    this.toc = h('nav.toc', { 'aria-label': t('toc') }); this.stage = h('div.stage'); this.pane = h('section.pane', { 'aria-label': t('pane'), tabindex: '-1' }); this.bar = h('div.follow'); this.crumbs = h('nav.crumbs', { 'aria-label': t('crumbs'), hidden: true });
    this.tocBtn = btn(t('toc'), { class: 'toc-btn', 'aria-expanded': 'false', onclick: () => this.openToc(!this.el.classList.contains('toc-on')) }, 'tasks');
    this.el = h('div.reader', null, this.toc, h('div.toc-veil', { onclick: () => this.openToc(false) }), h('div.mid', null, this.crumbs, this.stage, this.bar), this.pane); root.append(this.el);
    this.board = new Board(this.stage, { badge: (n) => this.badge(n), on: { tap: (id) => this.go(id), open: (id) => this.openNode(id), blank: () => this.openToc(false), fold: (id) => this.toggleFold(id) } });
    this.foldAll = h('button.ibtn', { type: 'button', onclick: () => this.setFolds(!this.folded.size) }); this.stage.append(this.tocBtn, zoomBar(this.board, this.foldAll)); this.board.topGap = () => (this.tocBtn.offsetHeight ? this.tocBtn.offsetHeight + 4 : 0); // 좁은 화면에서 차례 단추가 첫 칸을 가리지 않게
    this.use(doc); this.board.fit(); this.render();
    this.onKey = (e) => { if (e.target.closest?.('input,textarea,select,dialog') || document.querySelector('dialog[open],.present,.guide-box') || e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); this.next(); } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); this.back(); } else if (e.key === 'Escape') { if (this.el.classList.contains('toc-on') && this.tocBtn.offsetHeight) return this.openToc(false); this.stop(); if (this.cur) this.leave(); else if (this.path.length) this.exit(); } };
    document.addEventListener('keydown', this.onKey);
    if (at && typeof at === 'object') {
      const dest = walk(doc, this.run, subs).find((s) => s.doc.id === at.doc && s.node.id === at.node);
      if (dest) this.jump(dest, false);
    } else if (at && this.by.has(at)) this.go(at);
  }
  // 이름을 치고 바로 창을 닫아도 남게 한다
  flush() { clearTimeout(this.later); if (this.typed == null) return; const v = this.typed; this.typed = null; this.change((r) => { r.name = v; }, { quiet: true, whole: true }); }
  destroy() { this.flush(); this.stop(); this.gone = true; document.removeEventListener('keydown', this.onKey); this.board.destroy(); this.el.remove(); }
  openToc(v) { this.el.classList.toggle('toc-on', v); this.tocBtn.setAttribute('aria-expanded', String(v)); }

  // ── 하위 흐름도와 접기 ──
  get part() { return partOf(this.run, this.doc.id, this.top.id); }
  use(doc) { this.doc = doc; this.by = new Map(doc.nodes.map((n) => [n.id, n])); this.folded = this.shut.get(doc.id) || new Set(doc.areas.filter((a) => a.folded).map((a) => a.id)); this.shut.set(doc.id, this.folded); this.drawBoard(); this.drawCrumbs(); }
  drawBoard() { this.home = foldMap(this.doc, this.folded); this.view = foldView(this.doc, this.folded, { squeeze: true }); this.board.setDoc(this.view); this.foldAll.hidden = !this.doc.areas.length; const shut = this.folded.size > 0, label = t(shut ? 'fold.openall' : 'fold.closeall'); this.foldAll.setAttribute('aria-label', label); this.foldAll.title = label; put(this.foldAll, icon(shut ? 'unfold' : 'fold', 18)); this.board.setNotes(this.notes()); }
  toggleFold(id) { if (!this.folded.delete(id)) this.folded.add(id); this.drawBoard(); this.marks(); this.board.fit(true); }
  setFolds(on) { this.folded = new Set(on ? this.doc.areas.map((a) => a.id) : []); this.shut.set(this.doc.id, this.folded); this.drawBoard(); this.marks(); this.board.fit(true); }
  shown(id) { return this.home.has(id) ? 'fold-' + this.home.get(id) : id; }
  enter(id) { const d = this.subs.get(id); if (!d || this.path.length >= 8) return; this.stop(); this.path.push({ doc: this.doc, cur: this.cur, trail: this.trail }); this.cur = null; this.trail = []; this.use(d); this.el.classList.remove('reading'); this.board.fit(); this.render(); this.pane.focus({ preventScroll: true }); }
  exit(to = this.path.length - 1) { const p = this.path[to]; if (!p) return; this.stop(); this.path.length = to; this.cur = null; this.trail = []; this.use(p.doc); this.board.fit(); if (p.cur) { this.go(p.cur, { back: true }); this.trail = p.trail; } else this.render(); }
  drawCrumbs() { this.crumbs.hidden = !this.path.length; put(this.crumbs, this.path.map((p, i) => [h('button.link', { type: 'button', onclick: () => this.exit(i) }, i ? p.doc.title : this.top.title), h('span', { 'aria-hidden': 'true' }, '/')]), h('b', { 'aria-current': 'page' }, this.doc.title)); }
  openNode(id) { const b = this.by.get(id)?.blocks.find((x) => x.type === 'flow' && this.subs.has(x.flow)); this.go(id); if (b) this.enter(b.flow); }

  // ── 기록 ──
  // fn 은 지금 보는 흐름의 기록(하위 흐름이면 그 흐름의 것)을 고친다. 저장할 때 저장된 기록에도 똑같이 한 번 더 한다.
  change(fn, { quiet = false, whole = false } = {}) { this.touched = true; if(this.top.structure)this.run.edition=this.top.structure.edition; const id = this.doc.id, top = this.top.id, edition=this.doc.structure?.edition;
    const all = whole ? fn : (r) => {const p=partOf(r,id,top);if(edition)p.edition=edition;fn(p);}; all(this.run); if (!this.runs.includes(this.run)) this.runs.unshift(this.run); this.keeper?.change(this.run, all, this.runs); if (!quiet) this.refresh(); }
  badge(n) { const l = tasksOf(n).filter((x) => x.text.trim()), k = l.filter((x) => this.part.done[x.id]).length; return { n: k, of: l.length, done: l.length > 0 && k === l.length }; }
  isDone(n) { if (this.part.stuck?.[n.id] || needsRetry(n, this.part)) return false; const b = this.badge(n); return b.of ? b.done : !!this.part.seen[n.id]; }
  refresh() { // 체크할 때: 읽던 자리를 잃지 않게 오른쪽은 다시 그리지 않는다
    for (const el of this.pane.querySelectorAll('.tasks li')) el.classList.toggle('done', el.querySelector('input').checked);
    const n = this.by.get(this.cur), old = n && this.board.els.get(n.id)?.querySelector('.ft'), f = n?.blocks.length && this.board.foot(n); if (old && f) old.replaceWith(f);
    this.marks(); this.drawToc(); this.drawBar(); this.board.setNotes(this.notes());
  }
  // 다른 창에서 바뀐 기록을 받아들인다
  sync(runs) { const mine = runs.find((r) => r.id === this.run.id) || (!this.multi && !this.touched && runs[0]); /* 받은 파일을 두 탭에서 열었고 여기서는 아직 한 일이 없으면, 다른 탭의 기록을 함께 쓴다 */ if (!mine) return; this.runs = runs; this.run = mine; this.board.kept = null; this.drawBoard(); if (this.pane.contains(document.activeElement) && document.activeElement.matches('textarea')) { this.marks(); this.drawToc(); } else this.render(); }
  marks() {
    const act = new Set(activeNodes(this.doc, this.part.picks).map((n) => n.id)), { seen, picks } = this.part, ink = new Set(), offEdges = new Set();
    for (const e of this.doc.edges) { const p = picks[e.from]; if (seen[e.from] && seen[e.to] && (!p || p === e.id) && (p || this.by.get(e.from).kind !== 'branch')) ink.add(e.id); if (p && p !== e.id && outs(this.doc, e.from).some((x) => x.id === p)) offEdges.add(e.id); }
    const done = new Set(this.doc.nodes.filter((n) => (n.kind === 'step' || n.kind === 'end') && act.has(n.id) && this.isDone(n)).map((n) => n.id)), off = new Set(this.doc.nodes.filter((n) => n.kind !== 'note' && !act.has(n.id)).map((n) => n.id));
    for (const a of new Set(this.home.values())) { const l = [...this.home].filter(([, x]) => x === a).map(([id]) => this.by.get(id)).filter((n) => n.kind === 'step' && act.has(n.id)); if (l.length && l.every((n) => done.has(n.id))) done.add('fold-' + a); }
    this.board.setMarks({ cur: this.cur && this.shown(this.cur), done, off, ink, offEdges });
  }
  notes() {
    const m = new Map(), put1 = (id, cls, text) => { const k = this.shown(id); if (!m.has(k)) m.set(k, { cls, text }); };
    for (const id of Object.keys(this.part.stuck || {})) put1(id, 'is-stuck', t('stuck.tag'));
    for(const [id,o] of Object.entries(this.part.observations||{}))if(['unknown','help'].includes(o.status))put1(id,'is-stuck',t('lab.' + o.status));
    for (const n of this.doc.nodes) if (needsRetry(n, this.part)) put1(n.id, 'is-stuck', t('quiz.review'));
    if (this.changes) for (const c of this.changes.list) if (c.doc === this.doc.id && c.node && this.by.has(c.node)) put1(c.node, c.kind === 'new' ? 'is-new' : 'is-changed', t(c.kind === 'new' ? 'diff.new' : 'diff.changed'));
    return m;
  }

  // ── 옮겨 가기 ──
  // 관리판이나 이어서 열 때 같은 번호의 칸이 다른 흐름에도 있을 수 있다.
  jump({ doc, node, path }, record = true) {
    this.path = path.map((n) => ({ doc: [...this.subs.values()].find((d) => d.nodes.includes(n)), cur: n.id, trail: [] }));
    this.trail = [];
    this.cur = null;
    if (this.doc !== doc) { this.use(doc); this.board.fit(); }
    this.go(node.id, { record });
    this.pane.focus({ preventScroll: true });
  }
  // edge 를 주면 점이 그 선을 따라 간 다음에 연다
  async go(id, { edge = null, back = false, auto = false, record = true } = {}) {
    if (!auto) this.stop(); const n = this.by.get(id); if (!n || n.kind === 'note') return; const turn = (this.turn = (this.turn || 0) + 1);
    if (this.home.has(id)) { this.folded.delete(this.home.get(id)); this.drawBoard(); this.marks(); }
    if (!edge && this.cur && !back) { const e = outs(this.doc, this.cur).find((x) => x.to === id && this.by.get(this.cur).kind !== 'branch'); if (e) edge = e.id; }
    if (edge) { this.board.reveal(id); await this.board.travel(edge); if (turn !== this.turn || this.gone) return; }
    if (!back && this.cur && this.cur !== id) this.trail.push(this.cur);
    this.cur = id; if (!this.path.length) this.onAt?.(id); if (record && !this.part.seen[id]) this.change((r) => { r.seen[id] = new Date().toISOString(); }, { quiet: true });
    this.render(); this.el.classList.add('reading'); this.openToc(false); requestAnimationFrame(() => { if (!this.gone && this.cur === id) this.board.reveal(this.shown(id), { min: (this.board.rect().width < 700 ? 0.62 : 0.6) * SIZES[look.size] }); });
  }
  leave() { this.cur = null; this.trail = []; this.onAt?.(null); this.el.classList.remove('reading'); this.board.keepId = null; this.render(); }
  ways() { if (!this.cur) { const f = firstNode(this.doc); return f ? [{ to: f.id }] : []; } return outs(this.doc, this.cur); }
  take(e) { if (e.id && this.by.get(this.cur)?.kind === 'branch') this.change((r) => { r.picks[e.from] = e.id; const history = (r.routes ||= {})[e.from] ||= []; history.push(e.id); if(history.length>20) history.shift(); }, { quiet: true }); return this.go(e.to, { edge: e.id, auto: this.playing }); }
  next() { const w = this.ways(); if (w.length === 1) this.take(w[0]); else if (w.length > 1) { const p = w.find((e) => e.id === this.part.picks[this.cur]); if (p) this.take(p); else this.bar.querySelector('.ways button')?.focus(); } }
  back() { const id = this.trail.pop() || (this.cur && ins(this.doc, this.cur)[0]?.from); if (id) this.go(id, { back: true }); else this.leave(); }
  async play() {
    if (this.playing) return this.stop(); if (this.cur && !this.ways().length) this.leave(); const me = (this.playing = {}); this.drawBar();
    while (this.playing === me) {
      const w = this.ways(); if (!w.length) break; const n = this.by.get(this.cur), pick = w.length === 1 ? w[0] : w.find((e) => e.id === this.part.picks[this.cur]); if (!pick) break;
      await this.take(pick); if (this.playing !== me) return; await wait(calm() ? 2600 : n?.kind === 'start' ? 500 : 1700);
    }
    if (this.playing === me) { this.playing = null; this.drawBar(); }
  }
  // 끝 칸이 아닌데 이어지는 길이 없으면(함께 하는 일 같은 곁가지) 다 끝난 것처럼 말하지 않는다
  sayEnd(n) { const end = this.by.get(this.cur)?.kind === 'end'; return n > 0 ? t(end ? 'fin.left' : 'fin.side.left', { n }) : t(end ? 'fin' : 'fin.side'); }
  stop() { if (!this.playing) return; this.playing = null; this.drawBar(); }

  // ── 그리기 ──
  render() { this.marks(); this.drawToc(); this.drawPane(); this.drawBar(); }
  drawToc() {
    const p = progress(this.top, this.run, dayKey(new Date()), this.subs), list = activeNodes(this.doc, this.part.picks).filter(isStep), top = this.toc.querySelector('ol')?.scrollTop || 0, focus = this.toc.contains(document.activeElement) ? document.activeElement.id : '';
    const steps = list.filter((n) => n.kind === 'step'), seen = steps.filter((n) => this.isDone(n)).length;
    const name = h('input#run-name', { type: 'text', value: this.run.name, maxlength: 40, placeholder: t('run.name'), 'aria-label': t('run.name'), oninput: (e) => { this.typed = e.target.value; this.run.name = this.typed; clearTimeout(this.later); this.later = setTimeout(() => this.flush(), 300); } });
    const start = dayInput({ id: 'run-start', value: this.run.start, 'aria-label': t('run.start'), title: t('run.start') }, (v) => { this.change((r) => { r.start = v; }, { whole: true }); this.drawPane(); });
    let k = 0; const mine = this.runs.find((r) => !r.sent && !r.name); const pct = p.total ? p.pct : steps.length ? Math.round((seen / steps.length) * 100) : 0;
    put(this.toc, h('div.toc-head', null, h('div.toc-shut', null, h('b', null, t('toc')), iconBtn('x', t('close'), { onclick: () => { this.openToc(false); this.tocBtn.focus(); } })), h('div.who', null, this.multi && this.runs.length > 1 && h('select', { 'aria-label': t('run.whose'), onchange: (e) => this.pickRun(this.runs[+e.target.value]) }, this.runs.map((r, i) => h('option', { value: String(i), selected: r === this.run }, r.name || (r.start ? t('run.since', { d: r.start }) : r === mine ? t('run.mine') : t('run.noname', { n: i + 1 }))))), h('div.pair', null, name, start)),
      h('div.meter', null, h('span', null, p.total ? t('meter.tasks', { a: p.total, b: p.done }) : t('meter.steps', { a: steps.length, b: seen }), p.late > 0 && h('b.late', null, ' ' + t('meter.late', { n: p.late })), p.today > 0 && h('b.now', null, ' ' + t('meter.today', { n: p.today }))), h('i', { style: { '--p': pct + '%' } })),
      h('div.toc-acts', null, this.multi && h('button.link', { type: 'button', onclick: () => this.addRun() }, t('run.add')), this.onSend && h('button.link', { type: 'button', onclick: () => this.onSend(this.run) }, t('run.send')), this.onCalendar && hasDue(this.top, this.subs) && h('button.link', { type: 'button', onclick: () => this.onCalendar(this.run) }, t('run.calendar')), h('button.link', { type: 'button', onclick: () => this.reset() }, t(this.multi && this.runs.length > 1 ? 'run.drop' : 'run.reset')))),
    h('ol', null, list.map((n) => { const b = this.badge(n), no = n.kind === 'step' ? ++k : null, done = this.isDone(n); return h('li', null, h('button', { type: 'button', id: 'toc-' + n.id, class: `${n.id === this.cur ? 'cur' : ''} ${done ? 'done' : ''} k-${n.kind}`, 'aria-current': n.id === this.cur ? 'step' : null, onclick: () => this.go(n.id) }, h('span.no', null, done && n.kind === 'step' ? icon('check', 14) : no || icon('branch', 15)), h('span', null, n.title || t('node.untitled'), this.part.stuck?.[n.id] && h('em', null, t('stuck.tag'))), b.of > 0 && h('small', null, `${b.n}/${b.of}`))); })));
    const ol = this.toc.querySelector('ol'); ol.scrollTop = top; if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
    if (this.cur !== this.tocAt) { this.tocAt = this.cur; const c = ol.querySelector('.cur'); if (c && (c.offsetTop < ol.scrollTop || c.offsetTop + 44 > ol.scrollTop + ol.clientHeight)) ol.scrollTop = c.offsetTop - 60; }
  }
  drawPane() {
    const n = this.by.get(this.cur); this.pane.scrollTop = 0; this.pane.className = 'pane c-' + (n?.color || 'teal'); if (!n) return this.drawIntro();
    const ctx = { run: this.part, start: this.run.start, change: (f) => this.change(f), subs: this.subs, enter: (id) => this.enter(id), subProgress: (d) => progress(d, { ...(this.run.subs?.[d.id]||blankRun()), start: this.run.start, subs: this.run.subs }, undefined, this.subs) };
    const blocks = n.blocks.map((b) => showBlock(b, ctx)).filter(Boolean), diff = this.changes?.list.filter((c) => c.doc === this.doc.id && c.node === n.id);
    put(this.pane, h('div.pane-head', null, h('div', null, (n.kind !== 'step' || n.sub) && h('span.kind', null, n.kind === 'step' ? n.sub : kindName(n.kind)), h('h2', null, n.title || t('node.untitled'))), iconBtn('x', t('close'), { onclick: () => { this.stop(); this.leave(); } })),
      diff?.length > 0 && h('p.changed-note', null, h('b', null, t(diff[0].kind === 'new' ? 'since.new' : 'since.changed')), ' ', diff.map((c) => c.what).filter(Boolean).join(', ')),
      exercise(this,n),h('div.blocks', null, blocks.length ? blocks : h('p.dim', null, t({ branch: 'pane.branch', start: 'pane.start', end: 'pane.end' }[n.kind] || 'pane.none'))), isStep(n) && this.stuckBox(n), !this.multi && this.onSend && !this.path.length && (n.kind === 'end' || !this.ways().length) && this.sendCard());
  }
  // 받은 사람에게: 진행은 저절로 가지 않는다. 보내는 곳을 눈에 띄게 둔다
  sendCard() { return h('div.send-card', null, h('b', null, t('send.card')), h('p', null, t('send.card.tip')), btn(t('run.send'), { class: 'main', onclick: () => this.onSend(this.run) }, 'out')); }
  meCard() {
    const name = h('input#me-name', { type: 'text', value: this.run.name, maxlength: 40, oninput: () => { const i = document.getElementById('run-name'); if (i) { i.value = name.value; i.dispatchEvent(new Event('input')); } } }), day = hasDue(this.top, this.subs) && dayInput({ id: 'me-start', value: this.run.start }, (v) => { this.change((r) => { r.start = v; }, { whole: true }); });
    return h('section.me-card', null, h('div.pair.big', null, h('div.f', null, h('label', { for: 'me-name' }, t('run.name')), name), day && h('div.f', null, h('label', { for: 'me-start' }, t('run.start')), day)), h('p.dim', null, t(day ? 'me.tip.day' : 'me.tip')));
  }
  resume() {
    if (this.path.length) return null;
    const steps = walk(this.top, this.run, this.kids);
    const blocked = steps.find(({ node, part }) => part.stuck?.[node.id]||['unknown','help'].includes(part.observations?.[node.id]?.status));
    if (blocked) return { ...blocked, label: 'read.blocked' };
    const retry = steps.find(({ node, part }) => needsRetry(node, part));
    if (retry) return { ...retry, label: 'read.retry' };
    if (!steps.some(({ node, part }) => part.seen[node.id])) return null;
    const next = steps.find(({ doc, node, part }) => {
      if (node.kind === 'branch') return !part.picks[node.id] && outs(doc, node.id).length > 1;
      if (node.kind !== 'step') return false;
      const tasks = tasksOf(node).filter((x) => x.text.trim());
      return tasks.length ? tasks.some((x) => !part.done[x.id]) : !part.seen[node.id];
    });
    return next && { ...next, label: 'read.resume' };
  }
  drawIntro() {
    const more = this.resume();
    const steps = this.doc.nodes.filter((x) => x.kind === 'step').length, br = this.doc.nodes.filter((x) => x.kind === 'branch').length, all = this.doc.nodes.flatMap((x) => x.blocks), vids = all.filter((b) => b.type === 'link' && isVideo(b.url)).length, docs = all.filter((b) => b.type === 'page' || b.type === 'file').length, ch = this.changes && !this.path.length ? this.changes : null;
    put(this.pane, h('div.intro', null, h('h1', null, this.doc.title), this.doc.summary && h('p.sum', null, this.doc.summary), h('p.dim', null, [t('count.steps', { n: steps }), br && t('count.ways', { n: br }), docs && t('count.docs', { n: docs }), vids && t('count.videos', { n: vids })].filter(Boolean).join(', ')),
      h('div.intro-acts', null, this.doc.structure && action('play',()=>{this.stop();play(this.doc,'',id=>this.go(id));}), more && btn(t(more.label, { n: more.node.title || t('node.untitled') }), { class: 'main big', onclick: () => this.jump(more) }, 'next'), steps + br > 0 && btn(t('read.begin'), { class: more ? '' : 'main big', onclick: () => this.next() }, more ? null : 'next'), steps + br > 0 && this.onShow && btn(t('show.start'), { class: 'big', onclick: () => this.onShow(this.doc) }, 'show')),
      !this.multi && this.onSend && !this.path.length && this.meCard(),
      ch?.list.length > 0 && h('section.since', null, h('h2', null, t('since.title')), ch.from && h('p.dim', null, t('since.from', { d: shortDay(new Date(ch.from)) })), h('ul', null, ch.list.slice(0, 60).map((c) => h('li', { class: 'is-' + c.kind }, h('span.chip', null, t('diff.' + c.kind)), h('span', null, c.node && c.doc === this.doc.id && this.by.has(c.node) ? h('button.link', { type: 'button', onclick: () => this.go(c.node) }, c.title) : h('b', null, c.title), c.what && h('small', null, c.what)))))),
      h('p.dim', null, t('read.tip'))));
  }
  // 막힌 까닭 적기
  stuckBox(n) {
    const box = h('div.stuck'), draw = (open = false) => {
      const s = this.part.stuck?.[n.id]; box.classList.toggle('on', !!s || open);
      if (!s && !open) return put(box, h('button.link', { type: 'button', onclick: () => { draw(true); box.querySelector('textarea').focus(); } }, icon('stuck', 16), t('stuck.ask')));
      const ta = h('textarea', { rows: 2, maxlength: 300, 'aria-label': t('stuck.why'), placeholder: t('stuck.ph') }); ta.value = s?.why || '';
      const keep = () => { const why = ta.value.trim(); if (!why) return ta.focus(); const at = new Date().toISOString(); this.change((r) => { (r.stuck ||= {})[n.id] = { why, at }; }); draw(); };
      put(box, h('b', null, icon('stuck', 17), t('stuck.title')), ta, h('div.inline', null, btn(t(s ? 'stuck.save' : 'stuck.put'), { class: 'small', onclick: keep }), btn(t(s ? 'stuck.clear' : 'cancel'), { class: 'small ghost', onclick: () => { if (s) this.change((r) => { if (r.stuck) { delete r.stuck[n.id]; if (!Object.keys(r.stuck).length) delete r.stuck; } }); draw(); } }), s?.at > '1971' && h('small.dim', null, t('stuck.at', { d: shortDay(new Date(s.at)) }))), s && !this.multi && this.onSend && h('p.stuck-go', null, t('stuck.unsent'), ' ', h('button.link', { type: 'button', onclick: () => this.onSend(this.run) }, t('run.send'))));
    }; draw(); return box;
  }
  drawBar() {
    const w = this.ways(), n = this.by.get(this.cur), many = w.length > 1, had = this.bar.contains(document.activeElement) ? document.activeElement.dataset.k : '', p = progress(this.doc, { ...this.part, start: this.run.start, subs: this.run.subs }, undefined, this.kids), up = this.path[this.path.length - 1];
    const play = btn(t(this.playing ? 'play.stop' : 'play.go'), { 'data-k': 'play', class: 'ghost', onclick: () => this.play() }, this.playing ? 'pause' : 'play');
    put(this.bar, btn(t('prev'), { 'data-k': 'back', disabled: !this.cur, onclick: () => { this.stop(); this.back(); } }, 'prev'),
      many ? h('div.ways', { role: 'group', 'aria-label': n.kind === 'branch' ? n.title : t('ways.pick') }, h('span.ask', null, t(n.kind === 'branch' ? 'ways.which' : 'ways.more')), w.map((e, i) => btn(e.label || this.by.get(e.to).title || t('ways.n', { n: i + 1 }), { 'data-k': 'w' + i, class: this.part.picks[this.cur] === e.id ? 'main' : 'pick', 'aria-pressed': String(this.part.picks[this.cur] === e.id), onclick: () => { this.stop(); this.take(e); } })))
        : w.length ? btn(t(this.cur ? 'next' : 'follow'), { 'data-k': 'next', class: 'main', onclick: () => { this.stop(); this.next(); } }, 'next')
          : up ? btn(t('flow.back', { n: up.doc.title }), { 'data-k': 'next', class: 'main', onclick: () => this.exit() }, 'back') : p.stuck.length || p.retry.length ? btn(t(p.stuck.length ? 'stuck.tag' : 'quiz.review'), { class: 'pick', onclick: () => this.jump(p.current) }) : h('span.fin', null, this.sayEnd(p.total - p.done)),
      this.doc.nodes.length > 1 && play);
    if (had) (this.bar.querySelector(`[data-k="${had}"]:not(:disabled)`) || this.bar.querySelector('.ways button, .main'))?.focus({ preventScroll: true });
  }
  pickRun(r) { if(this.top.structure)r.edition=this.top.structure.edition;this.run = r; this.runs = [r, ...this.runs.filter((x) => x !== r)]; if (this.path.length) { this.path = []; this.use(this.top); } this.keeper?.change(r, () => {}, this.runs); this.leave(); this.board.kept = null; this.drawBoard(); this.marks(); }
  addRun() { const r = blankRun(); r.start = dayKey(new Date()); this.pickRun(r); this.toc.querySelector('#run-name').focus(); }
  async reset() { if (!(await confirmBox(t('reset.title'), t('reset.text'), t('reset.yes'), true))) return; const gone = this.run, rest = this.multi ? this.runs.filter((x) => x !== gone) : []; /* 받은 파일에는 기록을 고르는 곳이 없다. 남은 것이 있으면 지운 줄 모르게 다시 나온다 */ this.runs = rest; this.keeper?.drop(gone, rest); this.pickRun(rest[0] || blankRun()); }
}
