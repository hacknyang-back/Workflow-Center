// 안내서: 흐름 하나를 종이에 맞춰 나눈다. 설치 안내서(차례와 쪽 번호), 한 장 요약, 점검표.
import { diagram } from './stage.js';
import { indexOfStructure } from './structure.js';
import { h, put, btn, iconBtn, icon, rich, dayInput } from './dom.js';
import { walk, activeNodes, outs, tasksOf, flowsOf, isVideo, mimeOf, dueLabel, dueDate, shortDay, dayKey, kindName } from './model.js';
import { getFile } from './files.js';
import { sizeText } from './blocks.js';
import { thumb } from './paint.js';
import { boundsOf } from './layout.js';
import { sizeOf } from './size.js';
import { paginate, chop } from './pages.js';
import { t } from './i18n.js';

const W = 794, H = 1123, SIDE = 62, TOP = 58, BODY = H - TOP - 66, INNER = W - SIDE * 2; // A4, 96dpi
const KINDS = ['manual', 'summary', 'list'];
const unit = (el, o = {}) => ({ el: h('div.u', { class: o.cls || '' }, el), ...o });
const idOf = (doc, n) => `g-${doc.id}-${n.id}`;

export class Guide {
  constructor(doc, { subs = new Map(), kind = 'manual', worksheet = false, images = null, run = null, onClose = () => {} } = {}) {
    Object.assign(this, { doc, subs, kind, run, worksheet, images, onClose, start: '', label: t(worksheet?'lab.paper':'guide.label') }); this.urls = []; this.back0 = document.activeElement; this.title0 = document.title;
    this.tabs = h('div.tabs', { role: 'group', 'aria-label': t('guide.kinds') }); this.sheets = h('div.sheets', { tabindex: '0', 'aria-label': t('guide.preview') }); this.say = h('span.dim', { role: 'status' });
    this.name = h('input', { type: 'text', maxlength: 30, value: this.label, 'aria-label': t('guide.name'), title: t('guide.name'), onchange: () => { this.label = this.name.value.trim(); this.make(); } });
    this.day = dayInput({ 'aria-label': t('guide.start'), title: t('guide.start') }, (v) => { this.start = v; this.make(); });
    this.el = h('div.guide-box', { role: 'dialog', 'aria-modal': 'true', 'aria-label': t('guide') }, h('header.bar.guide-bar', null, h('strong.dt', null, t('guide')), this.tabs, h('label.gf', null, h('span', null, t('guide.name')), this.name), h('label.gf', null, h('span', null, t('guide.start')), this.day), h('div.sp'), this.say, btn(t('guide.print'), { class: 'main', onclick: () => this.print() }, 'print'), iconBtn('x', t('close'), { onclick: () => this.close() })), this.sheets);
    document.body.append(this.el); document.getElementById('app').inert = true; document.body.classList.add('guiding');
    this.onKey = (e) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) { e.preventDefault(); this.close(); } else if (e.key === 'Backspace' && !e.target.closest?.('input,select')) e.preventDefault(); /* 지우기 글쇠로 앞 화면으로 돌아가는 브라우저가 있다 */ }; document.addEventListener('keydown', this.onKey);
    this.fit = () => this.sheets.style.setProperty('--z', Math.min(1, (this.sheets.clientWidth - 24) / W).toFixed(3)); this.ro = new ResizeObserver(this.fit); this.ro.observe(this.sheets); this.ready = this.load(); this.tabs.append(...(doc.structure?[...KINDS,'poster']:KINDS).map((k) => h('button', { type: 'button', 'data-guide': k, onclick: () => { this.kind = k; this.make(); } }, t('guide.' + k)))); this.make(); this.tabs.querySelector('[aria-pressed=true]').focus();
  }
  close() { if (this.gone) return; this.gone = true; this.ro.disconnect(); document.removeEventListener('keydown', this.onKey); this.el.remove(); document.getElementById('app').inert = false; document.body.classList.remove('guiding'); this.urls.forEach((u) => URL.revokeObjectURL(u)); this.back0?.focus?.(); this.onClose(); }
  // 글꼴과 그림을 먼저 읽어야 높이를 바르게 잴 수 있다
  async load() {
    this.pics = new Map(); const docs = this.docs(); await Promise.all(['400', '700'].map((w) => document.fonts.load(w + ' 15px "HN Guide Text"', '가A').catch(() => {})));
    for (const b of docs.flatMap((d) => d.nodes).flatMap((n) => n.blocks)) if (b.type === 'file' && mimeOf(b.name).startsWith('image/') && !this.pics.has(b.file)) { if(this.gone)return; const blob = this.images ? this.images.get(b.file) : await getFile(b.file); if(this.gone)return; if (!blob) continue; const url = URL.createObjectURL(new Blob([blob], { type: mimeOf(b.name) })), im = new Image(); this.urls.push(url); im.src = url; try { await im.decode(); this.pics.set(b.file, { url, w: im.naturalWidth, h: im.naturalHeight }); } catch { /* 깨진 그림 */ } }
  }
  docs() { const out = [this.doc], seen = new Set([this.doc.id]); for (let i = 0; i < out.length; i++) for (const id of flowsOf(out[i])) if (this.subs.has(id) && !seen.has(id)) { seen.add(id); out.push(this.subs.get(id)); } return out; }
  async make() {
    const turn = (this.turn = (this.turn || 0) + 1); for (const b of this.tabs.children) b.setAttribute('aria-pressed', String(b.dataset.guide === this.kind)); this.name.parentNode.hidden = this.kind !== 'manual'; this.day.parentNode.hidden = this.kind === 'summary' || (this.kind === 'list' && !!this.run?.start); this.say.textContent = t('guide.making'); await this.ready; if (turn !== this.turn || this.gone) return;
    const pages = this[this.kind](); put(this.sheets, pages); this.fit(); this.sheets.scrollTop = 0; this.say.textContent = t('guide.pages', { n: pages.length });
  }
  async print() { await this.ready; const name = document.title; document.title = `${this.doc.title} ${this.kind === 'manual' ? this.label : t('guide.' + this.kind)}`; const off = () => { document.title = name; removeEventListener('afterprint', off); }; addEventListener('afterprint', off); print(); }

  // ── 쪽 만들기 ──
  sheet(kids, no = 0, of = 0) { return h('section.sheet', { 'aria-label': no ? t('guide.page', { n: no }) : null }, h('div.sheet-in', null, kids), h('div.sheet-foot', null, h('span', null, this.doc.title), no > 0 && h('span', null, `${no} / ${of}`))); }
  measure(units) { const box = h('div.sheet.measure', { 'aria-hidden': 'true' }, h('div.sheet-in', null, units.map((u) => u.el))); this.el.append(box); for (const u of units) u.h = u.el.getBoundingClientRect().height; box.remove(); return units; }
  picture(doc, max) { const b = boundsOf(doc, new Map(doc.nodes.map((n) => [n.id, sizeOf(n)]))); if (!b) return null; const hh = Math.round(Math.max(90, Math.min(max, (INNER * (b.h + 60)) / (b.w + 60), (b.h + 60) * 0.9))), cv = h('canvas.g-pic', { role: 'img', 'aria-label': t('guide.whole') }); thumb(cv, doc, INNER * 2.2, hh * 2.2, { light: true, max: 2 }); cv.style.setProperty('height', hh + 'px'); return cv; }
  factRows() { return [...(this.doc.vars || []).filter((v) => v.value).map((v) => [v.name, v.value]), [t('guide.made'), dayKey(new Date())]]; }
  facts(rows = this.factRows()) { return h('dl.g-facts', null, rows.map(([a, b]) => [h('dt', null, a), h('dd', null, b)])); }
  due(x, start = this.start) { if (x.due == null) return ''; const d = dueDate(start, x.due); return d ? shortDay(d) : dueLabel(x.due); }
  // 읽는 차례대로 번호를 매긴다. 내용이 없는 시작과 끝은 쪽을 차지하지 않는다
  chapters() {
    const at = new Map(), all = []; let k = 0; this.docs().forEach((doc, di) => { const list = []; for (const n of activeNodes(doc)) { const real = n.kind === 'step' || n.kind === 'branch' || n.blocks.length || outs(doc, n.id).length > 1; if (!real) continue; const c = { doc, n, no: n.kind === 'step' ? String(++k) : '' }; at.set(idOf(doc, n), c); list.push(c); } all.push({ doc, list, sub: di > 0 }); }); return { all, at };
  }
  // 쪽 번호는 나눈 뒤에 채운다. 자리를 미리 넉넉히 잡아 두어 채운 뒤에 줄이 늘지 않는다
  ref(id, key = 'guide.goto') { return h('a.pg', { href: '#' + id, 'data-to': id, 'data-key': key, onclick: (e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ block: 'start' }); } }, t(key, { n: '000' })); }
  target(at, doc, id) { const n = doc.nodes.find((x) => x.id === id), c = at.get(idOf(doc, n)); return c ? [h('b', null, (c.no ? c.no + '. ' : '') + (n.title || kindName(n.kind))), ' ', this.ref(idOf(doc, n))] : h('b', null, n.title || kindName(n.kind)); }

  poster() {
    const a=this.doc.structure, {title}=indexOfStructure(a), pic=diagram(a,()=>{}).svg;
    pic.style.height='440px';pic.style.background='white';
    const sheet=this.sheet([h('h1',null,this.doc.title),pic,h('ol',null,a.wires.slice(0,12).map(w=>h('li.g-wire',null,title(w.id)))),a.wires.length>12&&t('guide.more',{n:a.wires.length-12})],1,1);
    return [sheet];
  }
  manual() {
    const { all, at } = this.chapters(), units = [], answers = [];
    for (const { doc, list, sub } of all) {
      if (sub) units.push(unit(h('div.g-part', { id: 'g-' + doc.id }, h('small', null, t('block.flow')), h('h2', null, doc.title), doc.summary && h('p', null, doc.summary), this.picture(doc, 300)), { fresh: true, keep: true }));
      list.forEach((c, i) => {
        const { n } = c, o = outs(doc, n.id), after = list[i + 1]?.n; units.push(unit(h('div.g-h', { id: idOf(doc, n), class: 'c-' + n.color }, h('span.g-no', null, c.no || icon(n.kind === 'branch' ? 'branch' : n.kind, 18)), h('h3', null, n.kind === 'branch' && h('small', null, t('kind.branch') + ' '), n.title || t('node.untitled')), n.sub && h('span.g-sub', null, n.sub)), { keep: true, fresh: i === 0 && !sub }));
        if(n.handoff)for(const [k,v] of Object.entries(n.handoff))if(v)units.push(unit(h('p',null,h('b',null,t('lab.'+k)),' · '+v)));
        if(this.worksheet){
          const question=doc.structure?.scenes.find(s=>s.step===n.id)?.question;
          if(question)units.push(unit(h('p',null,h('b',null,question)),{keep:true}));
          units.push(unit(h('div.g-write',null,t('lab.prediction')),{keep:true}));
        }
        for (const b of n.blocks) this.blockUnits(b, units, answers, doc, n, c);
        if(this.worksheet){
          // Keep the line for observations with the evidence it refers to.
          units.at(-1).keep=true;
          units.push(unit(h('div.g-write',null,t('lab.reason'))));
        }
        if (n.kind === 'branch' || o.length > 1) units.push(unit(h('ul.g-ways', null, o.map((e) => h('li', null, h('span.g-way', null, e.label || t('guide.next')), h('span', null, this.target(at, doc, e.to)))))));
        else if (o.length === 1 && o[0].to !== after?.id) units.push(unit(h('p.g-next', null, t('guide.next') + ': ', this.target(at, doc, o[0].to)))); else if (!o.length && !n.blocks.length && n.kind === 'step') units.push(unit(h('p.dim', null, t('pane.end')))); units.push(unit(null, { cls: 'gap' }));
      });
    }
    for(const s of this.doc.structure?.scenes||[])if(!this.worksheet&&(s.notes||s.time||s.evidence||s.conclusion)){
      units.push(unit(h('h3',null,t('lab.teacher')+' · '+s.time+' · '+s.name),{keep:true}));
      this.richUnits([s.notes,s.evidence,s.conclusion].filter(Boolean).join('\n'),units);
    }
    if (answers.length) { units.push(unit(h('div.g-part', { id: 'g-answers' }, h('h2', null, t('guide.answers'))), { keep: true, fresh: true })); for (const a of answers) units.push(unit(h('p.g-ans', null, h('b', null, a.q), ' ', a.a, a.why && h('span.dim', null, ' ' + a.why)))); }
    // 차례는 줄마다 높이가 같아 몇 쪽인지 먼저 셀 수 있다
    const toc = []; for (const { doc, list, sub } of all) { if (sub) toc.push(h('div.g-toc.part', null, h('span', null, t('block.flow') + ': ' + doc.title), h('i'), this.ref('g-' + doc.id, 'guide.n'))); for (const c of list) toc.push(h('div.g-toc', { class: 'k-' + c.n.kind }, h('span', null, (c.no ? c.no + '. ' : t('kind.' + c.n.kind) + ': ') + (c.n.title || t('node.untitled'))), h('i'), this.ref(idOf(c.doc, c.n), 'guide.n'))); } if (answers.length) toc.push(h('div.g-toc.part', null, h('span', null, t('guide.answers')), h('i'), this.ref('g-answers', 'guide.n')));
    const LINE = 27, per = Math.floor((BODY - 60) / LINE), tocs = []; for (let i = 0; i < toc.length; i += per) tocs.push([h('h2.g-toc-h', null, t('toc')), ...toc.slice(i, i + per)]);
    // 표지. 변수와 설명이 길면 전체 그림을, 그래도 넘치면 변수도 다음 쪽으로 넘긴다
    const high = (kids) => this.measure([unit(h('div', null, kids))])[0].h, cover = [h('p.g-label', null, this.label), h('h1.g-title', null, this.doc.title), this.doc.summary && h('p.g-lead', null, this.doc.summary)], fronts = [cover], bare = high(cover), facts = this.factRows(); let used = bare + high([this.facts(facts)]) + 36;
    if (used <= BODY) cover.push(this.facts(facts)); else { used = BODY; const rows = this.measure(facts.map((r) => unit(this.facts([r])))); for (const p of paginate(rows, BODY)) fronts.push(p.map((i) => rows[i].el)); }
    const room = BODY - used - 60, whole = (max) => [h('h2.g-whole', null, t('guide.whole')), this.picture(this.doc, max)]; if (room >= 200) cover.push(...whole(Math.min(470, room))); else fronts.push(whole(700));
    this.measure(units); const body = paginate(units, BODY), lead = fronts.length + tocs.length, total = lead + body.length, where = new Map(); body.forEach((p, i) => { for (const u of p) { const id = units[u].el.firstElementChild?.id; if (id) where.set(id, 1 + lead + i); } });
    const out = [...fronts, ...tocs, ...body.map((p) => p.map((u) => units[u].el))].map((x, i) => this.sheet(x, 1 + i, total));
    for (const s of out) for (const a of s.querySelectorAll('.pg')) a.textContent = where.has(a.dataset.to) ? t(a.dataset.key, { n: where.get(a.dataset.to) }) : ''; return out;
  }
  blockUnits(b, units, answers, doc, n, c) {
    if(b.type==='text'&&b.literal){for(let i=0;i<b.text.length;i+=400)units.push(unit(h('p',{style:{'white-space':'pre-wrap','overflow-wrap':'anywhere'}},b.text.slice(i,i+400))));return;}
    if (b.type === 'text') return this.richUnits(b.text, units);
    if (b.type === 'page') { const head = b.title || t('block.page'); if (!b.text.trimStart().replace(/^#+\s*/, '').startsWith(head)) units.push(unit(h('h4.g-page', null, head), { keep: true })); return this.richUnits(b.text, units, 'inpage'); }
    if (b.type === 'tasks') { for (const x of b.tasks) if (x.text.trim()) units.push(unit(h('div.g-task', null, h('span.box'), h('span', null, x.text), h('small', null, [x.who, this.due(x)].filter(Boolean).join(', '))))); return; }
    if (b.type === 'link') { if (b.url) units.push(unit(h('p.g-link', null, h('b', null, b.title || t(isVideo(b.url) ? 'video.see' : 'foot.link')), h('br'), h('a', { href: b.url, target: '_blank', rel: 'noopener noreferrer' }, b.url)))); return; }
    if (b.type === 'file') { const p = this.pics.get(b.file); units.push(unit(p ? h('figure.g-fig', null, h('img', { src: p.url, alt: b.name, width: Math.max(1, Math.round(Math.min(INNER, p.w, (420 * p.w) / p.h))), height: Math.max(1,Math.round(Math.min(420, p.h, (INNER*p.h)/p.w))) }), h('figcaption', null, b.name)) : h('p.g-link', null, t('guide.file', { n: b.name, s: sizeText(b.size) })))); return; }
    if (b.type === 'quiz') { units.push(unit(h('div.g-quiz', null, h('b', null, t('quiz.q') + '. ' + b.q), h('ol', null, b.options.map((o) => h('li', null, o))), h('small', null, t(b.deferred?'lab.deferred':'guide.answers.at'))))); if(!b.deferred) answers.push({ q: `${c.no ? c.no + '. ' : ''}${b.q}`, a: `${b.answer + 1}. ${b.options[b.answer]}`, why: b.why }); return; }
    if (b.type === 'flow') { const d = this.subs.get(b.flow); units.push(unit(h('p.g-next', null, t('block.flow') + ': ', h('b', null, b.title || d?.title || t('flow.missing')), ' ', d && this.ref('g-' + d.id)))); }
  }
  // 글은 문단, 목록의 한 줄, 코드 토막마다 따로 나눠 쪽 사이에서 잘리지 않게 한다
  richUnits(text, units, cls = '') {
    for (const el of rich(chop(text))) {
      const put1 = (x, o = {}) => units.push(unit(h('div.rich', null, x), { cls, ...o })), tag = el.localName;
      if (tag === 'ul' || tag === 'ol') { let no = +(el.getAttribute('start') || 1); for (const li of [...el.children]) put1(h(tag, tag === 'ol' ? { start: no++ } : null, li), { cls: cls + ' li' }); }
      else if (tag === 'pre') { let cur = [], tall = 0; const flush = () => { if (cur.length) put1(h('pre', null, h('code', null, cur.join('\n')))); cur = []; tall = 0; }; for (let l of el.textContent.split('\n')) { do { const s = l.slice(0, 1600); l = l.slice(1600); const n = Math.ceil((s.length || 1) / 60); if (tall + n > 36) flush(); cur.push(s); tall += n; } while (l); } flush(); }
      else put1(el, { keep: tag === 'h3' || tag === 'h4' });
    }
  }

  // ── 한 장 요약 ── 어떤 흐름이든 한 쪽에 맞춘다. 넘치면 먼저 작게, 다음에 덜 자세히, 끝으로 뒤쪽을 줄이고 줄였다고 적는다.
  summary() {
    const { all, at } = this.chapters(), list = all[0].list, line = (c, deep) => { const { n, doc } = c, ts = tasksOf(n).filter((x) => x.text), first = n.blocks.find((b) => b.type === 'text')?.text.replace(/```[^]*?```/g, '').replace(/[#*`]/g, '').trim().split('\n').map((x) => x.replace(/^\s*(?:[-*•]|\d{1,3}[.)])\s+/, '').trim()).filter(Boolean) || [], say = (l) => { const one = l[0] || ''; return l.length > 1 ? one.replace(/[.:。]?$/, (m) => (m === ':' ? ':' : m)) + ' ' + l.slice(1).join(' / ') : one; }, brief = say(first); return h('div.s-step', { class: 'c-' + n.color }, h('span.g-no', null, c.no || icon('branch', 13)), h('div', null, h('b', null, n.title || t('node.untitled')), n.sub && h('small', null, ' ' + n.sub), n.kind === 'branch' ? outs(doc, n.id).map((e) => { const to = at.get(idOf(doc, { id: e.to })), x = doc.nodes.find((y) => y.id === e.to); return h('p', null, h('b', null, e.label || t('guide.next')), ' → ' + (to?.no ? to.no + '. ' : '') + (x.title || kindName(x.kind))); }) : deep && [brief && h('p', null, brief.length > 120 ? brief.slice(0, 110) + '… ' + t('guide.seemore') : brief), ts.length > 0 && h('p', null, ts.slice(0, 4).map((x) => [h('span.s-task', null, '□\u00a0' + x.text), ' ']), ts.length > 4 && t('guide.more', { n: ts.length - 4 }))])); };
    const pic = this.picture(this.doc, 300), page = (n, deep, k) => this.sheet([h('h1.s-title', null, this.doc.title), this.doc.summary && h('p.s-lead', null, this.doc.summary), pic, h('div.s-cols', { style: { '--s': k } }, list.slice(0, n).map((c) => line(c, deep)), n < list.length && h('p.dim', null, t('guide.rest', { n: list.length - n }))), this.facts()]);
    const fits = (s) => { const box = h('div.measure', { 'aria-hidden': 'true' }, s); this.el.append(box); const inn = s.firstElementChild, ok = inn.lastElementChild.getBoundingClientRect().bottom <= inn.getBoundingClientRect().top + BODY + 1 && s.querySelector('.s-cols').scrollWidth <= INNER + 2; box.remove(); return ok; };
    for (const deep of [true, false]) for (const k of deep ? [1, 0.92, 0.84, 0.76] : [0.92, 0.8, 0.7]) { const s = page(list.length, deep, k); if (fits(s)) return [s]; }
    let lo = 1, hi = list.length; while (lo < hi) { const m = Math.ceil((lo + hi) / 2); if (fits(page(m, false, 0.7))) lo = m; else hi = m - 1; } return [page(lo, false, 0.7)];
  }

  // ── 점검표 ──
  list() {
    const { run } = this;
    // 진행을 선택했을 때만 선택한 경로와 하위 흐름의 체크를 가져온다.
    const parts = run && new Map(walk(this.doc, run, this.subs).map(({ node, part }) => [node, part]));
    const { all } = this.chapters();
    const start = run?.start || this.start;
    const who = run?.name ? h('p', null, t('print.name', { n: run.name })) :
      h('div.c-who', null, ['guide.who', 'guide.date', 'guide.sign'].map((k) => h('span', null, t(k), h('i'))));
    const units = [unit(h('div.c-top', null, h('h1.s-title', null, this.doc.title), who,
      start && h('p.dim', null, t('print.start', { d: start })), this.picture(this.doc, 190)), { keep: true })];
    const box = (checked) => h('span.box', null, checked && '✓');
    for (const { doc, list, sub } of all) {
      if (parts && !list.some(({ n }) => parts.has(n))) continue;
      if (sub) units.push(unit(h('h2.c-part', null, doc.title), { keep: true }));
      for (const { n, no } of list) {
        const part = parts?.get(n);
        if (parts && !part) continue;
        const ts = tasksOf(n).filter((x) => x.text.trim());
        const entries=Object.entries(n.handoff||{}).filter(([,v])=>v);
        const note=part?.observations?.[n.id];
        if(note)for(const k of ['stop','next'])if(note[k])entries.push([k==='next'?'followup':'stop',note[k]]);
        const label = h('b', null, (no ? no + '. ' : '') + (n.title || t('node.untitled')));
        if (!ts.length && !entries.length && n.kind !== 'branch') {
          if (n.kind === 'step') units.push(unit(h('div.c-row.one', null, box(), label, h('span', null, n.sub), h('span'))));
          continue;
        }
        units.push(unit(h('div.c-step', { class: 'c-' + n.color }, label, n.sub && h('small', null, ' ' + n.sub)), { keep: true }));
        let line=[],len=0;
        const flush=()=>{if(line.length)units.push(unit(h('div.g-duty',null,line),{keep:ts.length>0}));line=[];len=0;};
        for(const [k,v] of entries){
          if(len+v.length>80)flush();
          line.push(h('span',null,h('b',null,t('lab.'+k)),' · '+v));len+=v.length;
        }
        flush();
        if (n.kind === 'branch') units.push(unit(h('div.c-row.ways', null, outs(doc, n.id).map((e) =>
          h('span', null, box(part?.picks[n.id] === e.id), ' ' + (e.label || doc.nodes.find((x) => x.id === e.to).title))))));
        for (const x of ts) units.push(unit(h('div.c-row', null, box(part?.done[x.id]), h('span', null, x.text),
          h('span', null, x.who), h('span', null, this.due(x, start)))));
      }
    }
    this.measure(units); const pages = paginate(units, BODY); return pages.map((p, i) => this.sheet(p.map((u) => units[u].el), i + 1, pages.length));
  }
}
