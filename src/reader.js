// 흐름을 보고 따라가는 화면. 만드는 사람의 "보기"와 내보낸 파일이 함께 쓴다.
import { h, put, btn, iconBtn, icon, rich, confirmBox } from './dom.js';
import { Board, zoomBar, calm } from './board.js';
import { showBlock } from './blocks.js';
import { outs, ins, firstNode, activeNodes, tasksOf, blankRun, progress, KINDS, isVideo, dayKey, parseDay } from './model.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export class Reader {
  constructor(root, doc, { runs = [], saveRuns = () => {}, multi = false, at = null, onAt = null } = {}) {
    this.doc = doc; this.runs = runs.length ? runs : [blankRun()]; this.run = this.runs[0]; this.save = saveRuns; this.multi = multi; this.by = new Map(doc.nodes.map((n) => [n.id, n])); this.cur = null; this.trail = []; this.onAt = onAt;
    this.toc = h('nav.toc', { 'aria-label': '차례' }); this.stage = h('div.stage'); this.pane = h('section.pane', { 'aria-label': '내용', tabindex: '-1' }); this.bar = h('div.follow');
    this.tocBtn = btn('차례', { class: 'toc-btn', 'aria-expanded': 'false', onclick: () => this.openToc(!this.el.classList.contains('toc-on')) }, 'tasks');
    this.el = h('div.reader', null, this.toc, h('div.mid', null, this.stage, this.bar), this.pane); root.append(this.el);
    this.board = new Board(this.stage, { badge: (n) => this.badge(n), on: { tap: (id) => this.go(id), open: (id) => this.go(id), blank: () => this.openToc(false) } });
    this.stage.append(this.tocBtn, zoomBar(this.board)); this.board.topGap = () => (this.tocBtn.offsetHeight ? this.tocBtn.offsetHeight + 4 : 0); // 좁은 화면에서 차례 단추가 첫 칸을 가리지 않게
    this.board.setDoc(doc); this.board.fit(); this.render();
    this.onKey = (e) => { if (e.target.closest?.('input,textarea,select,dialog') || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); this.next(); } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); this.back(); } else if (e.key === 'Escape') { this.stop(); this.leave(); } };
    document.addEventListener('keydown', this.onKey); if (at && this.by.has(at)) this.go(at);
  }
  destroy() { this.stop(); this.gone = true; document.removeEventListener('keydown', this.onKey); this.board.destroy(); this.el.remove(); }
  openToc(v) { this.el.classList.toggle('toc-on', v); this.tocBtn.setAttribute('aria-expanded', String(v)); }

  // ── 기록 ──
  change(fn, { quiet = false } = {}) { fn(this.run); if (!this.runs.includes(this.run)) this.runs.unshift(this.run); this.save(this.runs); if (!quiet) this.refresh(); }
  badge(n) { const t = tasksOf(n).filter((x) => x.text.trim()), k = t.filter((x) => this.run.done[x.id]).length; return { n: k, of: t.length, done: t.length > 0 && k === t.length }; }
  isDone(n) { const b = this.badge(n); return b.of ? b.done : !!this.run.seen[n.id]; }
  refresh() { // 체크할 때: 읽던 자리를 잃지 않게 오른쪽은 다시 그리지 않는다
    for (const el of this.pane.querySelectorAll('.tasks li')) el.classList.toggle('done', el.querySelector('input').checked);
    for (const n of this.doc.nodes) { const old = this.board.els.get(n.id)?.querySelector('.ft'), f = n.blocks.length && this.board.foot(n); if (old && f) old.replaceWith(f); }
    this.marks(); this.drawToc(); this.drawBar();
  }
  marks() {
    const act = new Set(activeNodes(this.doc, this.run.picks).map((n) => n.id)), seen = this.run.seen, ink = new Set(), offEdges = new Set();
    for (const e of this.doc.edges) { const p = this.run.picks[e.from]; if (seen[e.from] && seen[e.to] && (!p || p === e.id) && (p || this.by.get(e.from).kind !== 'branch')) ink.add(e.id); if (p && p !== e.id && outs(this.doc, e.from).some((x) => x.id === p)) offEdges.add(e.id); }
    this.board.setMarks({ cur: this.cur, seen: new Set(Object.keys(seen)), done: new Set(this.doc.nodes.filter((n) => (n.kind === 'step' || n.kind === 'end') && act.has(n.id) && this.isDone(n)).map((n) => n.id)), off: new Set(this.doc.nodes.filter((n) => n.kind !== 'note' && !act.has(n.id)).map((n) => n.id)), ink, offEdges });
  }

  // ── 옮겨 가기 ──
  // edge 를 주면 점이 그 선을 따라 간 다음에 연다
  async go(id, { edge = null, back = false, auto = false } = {}) {
    if (!auto) this.stop(); const n = this.by.get(id); if (!n || n.kind === 'note') return; const turn = (this.turn = (this.turn || 0) + 1);
    if (!edge && this.cur && !back) { const e = outs(this.doc, this.cur).find((x) => x.to === id && this.by.get(this.cur).kind !== 'branch'); if (e) edge = e.id; }
    if (edge) { this.board.reveal(id); await this.board.travel(edge); if (turn !== this.turn || this.gone) return; }
    if (!back && this.cur && this.cur !== id) this.trail.push(this.cur);
    this.cur = id; this.onAt?.(id); if (!this.run.seen[id]) this.change((r) => { r.seen[id] = new Date().toISOString(); }, { quiet: true });
    this.render(); this.el.classList.add('reading'); this.openToc(false); requestAnimationFrame(() => { if (!this.gone && this.cur === id) this.board.reveal(id, { min: this.board.rect().width < 700 ? 0.62 : 0 }); });
  }
  leave() { this.cur = null; this.trail = []; this.onAt?.(null); this.el.classList.remove('reading'); this.board.keepId = null; this.render(); }
  ways() { if (!this.cur) { const f = firstNode(this.doc); return f ? [{ to: f.id }] : []; } return outs(this.doc, this.cur); }
  take(e) { if (e.id && this.by.get(this.cur)?.kind === 'branch') this.change((r) => { r.picks[this.cur] = e.id; }, { quiet: true }); return this.go(e.to, { edge: e.id, auto: this.playing }); }
  next() { const w = this.ways(); if (w.length === 1) this.take(w[0]); else if (w.length > 1) { const p = w.find((e) => e.id === this.run.picks[this.cur]); if (p) this.take(p); else this.bar.querySelector('.ways button')?.focus(); } }
  back() { const id = this.trail.pop() || (this.cur && ins(this.doc, this.cur)[0]?.from); if (id) this.go(id, { back: true }); else this.leave(); }
  async play() {
    if (this.playing) return this.stop(); if (this.cur && !this.ways().length) this.leave(); const me = (this.playing = {}); this.drawBar();
    while (this.playing === me) {
      const w = this.ways(); if (!w.length) break; const n = this.by.get(this.cur), pick = w.length === 1 ? w[0] : w.find((e) => e.id === this.run.picks[this.cur]); if (!pick) break;
      await this.take(pick); if (this.playing !== me) return; await wait(calm() ? 2600 : n?.kind === 'start' ? 500 : 1700);
    }
    if (this.playing === me) { this.playing = null; this.drawBar(); }
  }
  stop() { if (!this.playing) return; this.playing = null; this.drawBar(); }

  // ── 그리기 ──
  render() { this.marks(); this.drawToc(); this.drawPane(); this.drawBar(); }
  drawToc() {
    const p = progress(this.doc, this.run), list = activeNodes(this.doc, this.run.picks).filter((n) => n.kind === 'step' || n.kind === 'branch'), top = this.toc.querySelector('ol')?.scrollTop || 0, focus = this.toc.contains(document.activeElement) ? document.activeElement.id : '';
    const steps = list.filter((n) => n.kind === 'step'), seen = steps.filter((n) => this.isDone(n)).length;
    const name = h('input#run-name', { type: 'text', value: this.run.name, maxlength: 40, placeholder: '이름', 'aria-label': '이름', oninput: (e) => { this.run.name = e.target.value; clearTimeout(this.later); this.later = setTimeout(() => this.change(() => {}, { quiet: true }), 300); } });
    const start = h('input#run-start', { type: 'date', value: this.run.start, 'aria-label': '시작일', onchange: (e) => { if (e.target.value && !parseDay(e.target.value)) return; this.change((r) => { r.start = e.target.value; }); this.drawPane(); } });
    let k = 0;
    put(this.toc, h('div.toc-head', null, h('div.who', null, this.multi && this.runs.length > 1 && h('select', { 'aria-label': '누구의 진행', onchange: (e) => this.pickRun(this.runs[+e.target.value]) }, this.runs.map((r, i) => h('option', { value: String(i), selected: r === this.run }, r.name || (r.start ? r.start + ' 시작' : `이름 없는 진행 ${i + 1}`)))), h('div.pair', null, name, start)),
      h('div.meter', null, h('span', null, p.total ? `할 일 ${p.total}개 가운데 ${p.done}개 끝남` : `${steps.length}단계 가운데 ${seen}단계 봄`, p.late > 0 && h('b.late', null, ` ${p.late}개 늦음`)), h('i', { style: { '--p': (p.total ? p.pct : steps.length ? Math.round((seen / steps.length) * 100) : 0) + '%' } })),
      h('div.toc-acts', null, this.multi && h('button.link', { type: 'button', onclick: () => this.addRun() }, '다른 사람 진행 추가'), h('button.link', { type: 'button', onclick: () => this.reset() }, this.multi && this.runs.length > 1 ? '이 진행 지우기' : '처음부터 다시'))),
    h('ol', null, list.map((n) => { const b = this.badge(n), num = n.kind === 'step' ? ++k : null; return h('li', null, h('button', { type: 'button', id: 'toc-' + n.id, class: `${n.id === this.cur ? 'cur' : ''} ${this.isDone(n) ? 'done' : ''} k-${n.kind}`, 'aria-current': n.id === this.cur ? 'step' : null, onclick: () => this.go(n.id) }, h('span.no', null, this.isDone(n) && n.kind === 'step' ? icon('check', 14) : num || icon('branch', 15)), h('span', null, n.title || '제목 없음'), b.of > 0 && h('small', null, `${b.n}/${b.of}`))); })));
    const ol = this.toc.querySelector('ol'); ol.scrollTop = top; if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
    if (this.cur !== this.tocAt) { this.tocAt = this.cur; const c = ol.querySelector('.cur'); if (c && (c.offsetTop < ol.scrollTop || c.offsetTop + 44 > ol.scrollTop + ol.clientHeight)) ol.scrollTop = c.offsetTop - 60; }
  }
  drawPane() {
    const n = this.by.get(this.cur), ctx = { run: this.run, change: (f) => this.change(f) }; this.pane.scrollTop = 0; this.pane.style.setProperty('--c', 'var(--teal)');
    if (!n) { const steps = this.doc.nodes.filter((x) => x.kind === 'step').length, br = this.doc.nodes.filter((x) => x.kind === 'branch').length, all = this.doc.nodes.flatMap((x) => x.blocks), vids = all.filter((b) => b.type === 'link' && isVideo(b.url)).length, docs = all.filter((b) => b.type === 'page' || b.type === 'file').length;
      return put(this.pane, h('div.intro', null, h('h1', null, this.doc.title), this.doc.summary && h('p.sum', null, this.doc.summary), h('p.dim', null, [`${steps}단계`, br && `갈림길 ${br}곳`, docs && `문서와 파일 ${docs}개`, vids && `영상 ${vids}개`].filter(Boolean).join(', ')), steps + br > 0 && btn('처음부터 따라가기', { class: 'main big', onclick: () => this.next() }, 'next'), h('p.dim', null, '흐름도의 칸을 누르면 그 단계의 지시사항과 자료가 여기에 열립니다.'))); }
    const blocks = n.blocks.map((b) => showBlock(b, ctx)).filter(Boolean); this.pane.style.setProperty('--c', `var(--${n.color})`);
    put(this.pane, h('div.pane-head', null, h('div', null, (n.kind !== 'step' || n.sub) && h('span.kind', null, n.kind === 'step' ? n.sub : KINDS[n.kind]), h('h2', null, n.title || '제목 없음')), iconBtn('x', '닫기', { onclick: () => { this.stop(); this.leave(); } })),
      h('div.blocks', null, blocks.length ? blocks : h('p.dim', null, n.kind === 'branch' ? '아래에서 해당하는 쪽을 고르면 그 길로 이어집니다.' : n.kind === 'start' ? '여기서 시작합니다.' : n.kind === 'end' ? '여기까지입니다.' : '이 칸에는 따로 넣은 내용이 없습니다.')));
  }
  drawBar() {
    const w = this.ways(), n = this.by.get(this.cur), many = w.length > 1, had = this.bar.contains(document.activeElement) ? document.activeElement.dataset.k : '', p = progress(this.doc, this.run);
    const play = btn(this.playing ? '멈추기' : '쭉 보기', { 'data-k': 'play', class: 'ghost', onclick: () => this.play() }, this.playing ? 'pause' : 'play');
    put(this.bar, btn('이전', { 'data-k': 'back', disabled: !this.cur, onclick: () => { this.stop(); this.back(); } }, 'prev'),
      many ? h('div.ways', { role: 'group', 'aria-label': n.kind === 'branch' ? n.title : '갈 곳 고르기' }, h('span.ask', null, n.kind === 'branch' ? '어느 쪽인가요?' : '이어서 할 곳'), w.map((e, i) => btn(e.label || this.by.get(e.to).title || `길 ${i + 1}`, { 'data-k': 'w' + i, class: this.run.picks[this.cur] === e.id ? 'main' : 'pick', onclick: () => { this.stop(); this.take(e); } })))
        : w.length ? btn(this.cur ? '다음' : '따라가기', { 'data-k': 'next', class: 'main', onclick: () => { this.stop(); this.next(); } }, 'next') : h('span.fin', null, p.total && p.done < p.total ? `끝까지 봤습니다. 할 일 ${p.total - p.done}개가 남았습니다.` : '끝까지 봤습니다.'),
      this.doc.nodes.length > 1 && play);
    if (had) (this.bar.querySelector(`[data-k="${had}"]:not(:disabled)`) || this.bar.querySelector('.ways button, .main'))?.focus({ preventScroll: true });
  }
  pickRun(r) { this.run = r; this.runs = [r, ...this.runs.filter((x) => x !== r)]; this.save(this.runs); this.leave(); this.board.setDoc(this.doc); this.marks(); }
  addRun() { const r = blankRun(); r.start = dayKey(new Date()); this.pickRun(r); this.toc.querySelector('#run-name').focus(); }
  async reset() { if (!(await confirmBox('기록을 지울까요?', '체크한 할 일과 고른 갈래, 이름과 시작일이 지워집니다. 흐름은 그대로 남습니다.', '지우기', true))) return; const rest = this.runs.filter((x) => x !== this.run); this.runs = rest; this.pickRun(rest[0] || blankRun()); }
}
