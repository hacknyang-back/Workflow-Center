// 흐름을 그리고 고치는 화면
import { moveChoice } from './model.js';
import { structure } from './structure.js';
import { duties } from './exercise.js';
import { h, put, btn, iconBtn, icon, pathIcon, rich, modal, toast, dropUndo } from './dom.js';
import { Board, zoomBar } from './board.js';
import { openPage, sizeText } from './blocks.js';
import { t, num } from './i18n.js';
import { ICONS, iconName } from './icons.js';
import { layout } from './layout.js';
import { sizeOf } from './size.js';
import { putFile, getFile, fileIds } from './files.js';
import { previewText, usedVars, renameVar, varKey } from './vars.js';
import { copyText } from './blocks.js';
import { KINDS, COLORS, MAX, kindName, colorName, blockName, FILE_TYPES, GRID, blankNode, blankBlock, link, removeNodes, cloneNodes, outs, review, uid, webUrl, isVideo, mimeOf, parseDue, dueLabel } from './model.js';

const tools = () => ['step', 'branch', 'start', 'end', 'note', 'area'].map((k) => [k, kindName(k), t('tool.' + k)]);
const adds = () => [['text', 'text'], ['tasks', 'tasks'], ['link', 'video', t('add.link')], ['page', 'page'], ['file', 'file'], ['quiz', 'quiz'], ['flow', 'flow']].map(([type, ic, name]) => [type, ic, name || blockName(type)]);
const snap = (v) => Math.round(v / GRID) * GRID;
let clip = null; // 다른 흐름으로도 붙여 넣을 수 있다

export class Editor {
  constructor(root, doc, { save, settle = async () => true, onState = () => {}, folders = [], flows = () => [], newFlow = null, openFlow = null, at = null }) {
    this.doc = doc; this.save = save; this.onState = onState; Object.assign(this, { settle, folders, flows, newFlow, openFlow }); this.undo = []; this.redo = []; this.dirty = false; this.sel = { type: null }; this.open = new Set();
    this.rail = h('div.rail', { role: 'toolbar', 'aria-label': t('ed.rail'), 'aria-orientation': 'vertical' }, tools().map(([k, name, tip]) => this.tool(k, name, tip)), h('span.gap'), h('button.tool', { type: 'button', title: t('ed.tidy.tip'), onclick: () => this.tidy() }, icon('tidy', 22), h('span', null, t('ed.tidy'))));
    this.stage = h('div.stage'); this.side = h('section.side', { 'aria-label': t('ed.side') }); this.el = h('div.editor', null, this.rail, h('div.mid', null, this.stage), this.side); root.append(this.el);
    this.board = new Board(this.stage, { edit: true, on: {
      tap: (id, add) => { if (add) { const s = new Set(this.ids()); if (!s.delete(id)) s.add(id); this.pick([...s]); } else this.pick([id]); }, open: (id) => { this.pick([id]); this.focusTitle(); }, blank: () => this.pick([]), marquee: (ids) => this.pick(ids),
      pickEdge: (id) => this.select({ type: 'edge', id }), pickArea: (id) => this.select({ type: 'area', id }), move: (ids, dx, dy, area) => { this.nudge(ids, dx, dy, area); if (area) this.select({ type: 'area', id: area }); else if (!ids.every((i) => this.ids().includes(i))) this.pick(ids); },
      connect: (a, b, pt) => (b ? this.wire(a, b) : this.add('step', pt, a)), next: (id) => this.addNext(id), create: (pt) => this.add('step', pt), resize: (id, w, hh) => this.change(() => { const a = this.area(id); a.w = w; a.h = hh; }) } });
    this.stage.append(zoomBar(this.board)); this.board.setDoc(doc); this.board.fit();
    this.onKey = (e) => this.key(e); document.addEventListener('keydown', this.onKey);
    this.el.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); const id = this.board.overNode(e.clientX, e.clientY); for (const [k, el] of this.board.els) el.classList.toggle('aim', k === id); } });
    if (at && this.node(at)) this.pick([at]); else this.pick([]); this.empty();
  }
  destroy() { this.flush(); document.removeEventListener('keydown', this.onKey); this.board.destroy(); this.el.remove(); }
  node(id) { return this.doc.nodes.find((n) => n.id === id); }
  area(id) { return this.doc.areas.find((a) => a.id === id); }
  ids() { return this.sel.type === 'nodes' ? this.sel.ids : []; }

  // ── 고치고 저장하기 ──
  // key 가 같고 잇달아 고치면(글자를 치는 동안) 한 번의 되돌리기로 묶는다. typing 이면 오른쪽 칸을 다시 그리지 않는다.
  change(fn, { key = '', typing = false, structureOnly=false } = {}) {
    const now = Date.now(), before = JSON.stringify(this.doc); if (fn() === false) return false;
    if (!key || key !== this.lastKey || now - this.lastAt > 1500) { this.undo.push(before); this.trim(); }
    if(!this.doc.structure&&this.doc.nodes.some(n=>n.handoff||n.private||n.blocks.some(b=>b.literal||b.deferred||b.keys)))this.doc.structure=structure();
    if (this.doc.structure) {
      this.doc.structure.edition=uid('v');
      for(const s of this.doc.structure.scenes)if(s.step&&!this.node(s.step))s.review=true;
    }
    this.redo = []; dropUndo(); this.lastKey = key; this.lastAt = now; this.touched(); if(!structureOnly){this.board.setDoc(this.doc); if (!typing) this.drawSide(); this.empty();} this.onState(); return true;
  }
  // 큰 흐름에서 되돌리기가 메모리를 다 쓰지 않게 글자 수로도 막는다
  trim() { let sum = 0, i = this.undo.length; while (i > 0 && this.undo.length - i < 100 && (sum += this.undo[i - 1].length) < 24e6) i--; if (i > 0) this.undo.splice(0, Math.min(i, this.undo.length - 1)); }
  assign(d) { for (const k of Object.keys(this.doc)) delete this.doc[k]; Object.assign(this.doc, d); }
  touched() { this.doc.edited = new Date().toISOString(); this.dirty = true; clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 500); }
  flush() { clearTimeout(this.timer); if (!this.dirty) return; this.dirty = false; this.save(this.doc); this.onState(); }
  travel(from, to) { if (!from.length) return; to.push(JSON.stringify(this.doc)); this.assign(JSON.parse(from.pop())); this.lastKey = ''; this.touched(); this.board.setDoc(this.doc); dropUndo(); this.side.replaceChildren(); const s = this.sel; /* 문서가 새것으로 바뀌었으니 오른쪽 칸도 꼭 다시 그린다 */ if (s.type === 'nodes') this.pick(s.ids.filter((i) => this.node(i))); else if (s.type === 'edge' && !this.doc.edges.some((e) => e.id === s.id)) this.pick([]); else if (s.type === 'area' && !this.area(s.id)) this.pick([]); else this.drawSide(); this.empty(); this.onState(); }
  back() { this.travel(this.undo, this.redo); }
  forth() { this.travel(this.redo, this.undo); }

  // ── 고르기 ──
  pick(ids) { this.select(ids.length ? { type: 'nodes', ids } : { type: null }); }
  select(sel) { const same = JSON.stringify(sel) === JSON.stringify(this.sel); this.sel = sel; this.board.setSel(sel.type === 'nodes' ? { nodes: sel.ids } : sel.type === 'edge' ? { edge: sel.id } : sel.type === 'area' ? { area: sel.id } : {}); this.el.classList.toggle('picked', !!sel.type); if (!same || !this.side.firstChild) this.drawSide(); this.board.keepId = sel.type === 'nodes' && sel.ids.length === 1 ? sel.ids[0] : null; }
  focusTitle() { const i = this.side.querySelector('#n-title'); i?.focus(); i?.select?.(); }
  empty() { const on = !this.doc.nodes.length; if (on && !this.hint) this.stage.append((this.hint = h('div.hint', null, h('b', null, t('ed.first')), h('p', null, t('ed.first.tip')), btn(t('ed.first.go'), { class: 'main', onclick: () => this.add('step', [0, 0]) }, 'plus')))); if (!on && this.hint) { this.hint.remove(); this.hint = null; } }

  // ── 넣기 ──
  tool(kind, name, tip) {
    const el = h('button.tool', { type: 'button', title: tip, 'data-kind': kind }, icon(kind, 22), h('span', null, name)); let g = null, from = null;
    el.addEventListener('pointerdown', (e) => { if (e.button) return; from = [e.clientX, e.clientY]; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', (e) => { if (!from) return; if (!g && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 8) { g = h('div.ghost', null, icon(kind, 22), name); document.body.append(g); } g?.style.setProperty('transform', `translate(${e.clientX + 8}px,${e.clientY + 8}px)`); });
    const end = (e, drop) => { if (!from) return; from = null; if (g) { g.remove(); g = null; el.dataset.dragged = '1'; setTimeout(() => delete el.dataset.dragged, 60); const r = this.board.rect(); if (drop && e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom) this.add(kind, this.board.toWorld(e.clientX, e.clientY)); } };
    el.addEventListener('pointerup', (e) => end(e, true)); el.addEventListener('pointercancel', (e) => end(e, false)); el.addEventListener('click', () => { if (!el.dataset.dragged) this.add(kind); }); return el;
  }
  // 다른 칸과 겹치지 않는 자리를 찾는다
  free(x, y, w = 236, hh = 80, dir = 'down') { const hit = () => this.doc.nodes.some((n) => { const s = sizeOf(n); return Math.abs(n.x - x) < (s.w + w) / 2 + 24 && Math.abs(n.y - y) < (s.h + hh) / 2 + 28; }); for (let i = 0; i < 60 && hit(); i++) { if (dir === 'down') y += 40; else x += 40; } return [snap(x), snap(y)]; }
  add(kind, pt = null, from = null) {
    if (kind === 'area') return this.addArea(pt);
    if (this.doc.nodes.length >= MAX.nodes) return toast(t('ed.full', { n: MAX.nodes }));
    const src = from ? this.node(from) : !pt && kind !== 'note' && kind !== 'start' && this.ids().length === 1 && !['note', 'end'].includes(this.node(this.ids()[0]).kind) ? this.node(this.ids()[0]) : null;
    if (!pt) { if (src) return this.addNext(src.id, kind); const c = this.board.center(); pt = this.doc.nodes.length ? this.free(c[0], c[1]) : [snap(c[0]), snap(c[1])]; } else if (!from) pt = pt.map(snap); else pt = [snap(pt[0] + 100), snap(pt[1])];
    const n = blankNode(kind, pt[0], pt[1]); this.change(() => { this.doc.nodes.push(n); if (src) link(this.doc, src.id, n.id); }); this.pick([n.id]); this.board.reveal(n.id); this.focusTitle();
  }
  addNext(id, kind = 'step') {
    if (this.doc.nodes.length >= MAX.nodes) return toast(t('ed.full', { n: MAX.nodes }));
    const a = this.node(id), s = sizeOf(a), n = blankNode(kind), w = sizeOf(n).w, k = outs(this.doc, id).length; [n.x, n.y] = this.free(a.x + s.w / 2 + 84 + w / 2, a.y + (k ? 100 : 0), w, sizeOf(n).h);
    this.change(() => { this.doc.nodes.push(n); link(this.doc, id, n.id); }); this.pick([n.id]); this.board.reveal(n.id); this.focusTitle();
  }
  addArea(pt) {
    if (this.doc.areas.length >= MAX.areas) return toast(t('ed.area.full')); const ns = this.doc.nodes.filter((n) => this.ids().includes(n.id)), a = { id: uid('a'), title: t('kind.area'), color: ['blue', 'violet', 'orange', 'teal', 'gray'][this.doc.areas.length % 5], x: 0, y: 0, w: 400, h: 240 };
    if (ns.length && !pt) { const b = ns.map((n) => [n, sizeOf(n)]), l = Math.min(...b.map(([n, s]) => n.x - s.w / 2)), u = Math.min(...b.map(([n, s]) => n.y - s.h / 2)); a.x = snap(l - 30); a.y = snap(u - 56); a.w = snap(Math.max(...b.map(([n, s]) => n.x + s.w / 2)) - l + 60); a.h = snap(Math.max(...b.map(([n, s]) => n.y + s.h / 2)) - u + 90); } else { const c = pt || this.board.center(); a.x = snap(c[0] - 200); a.y = snap(c[1] - 120); }
    this.change(() => { this.doc.areas.push(a); }); this.select({ type: 'area', id: a.id }); const i = this.side.querySelector('#a-title'); i?.focus(); i?.select();
  }
  wire(a, b) { const old = this.doc.edges.find((e) => e.from === a && e.to === b); if (old) return this.select({ type: 'edge', id: old.id }); let e; this.change(() => { e = link(this.doc, a, b); return e ? undefined : false; }); if (e) { this.select({ type: 'edge', id: e.id }); if (e.label) { const i = this.side.querySelector('#e-label'); i?.focus(); i?.select(); } } }
  nudge(ids, dx, dy, area) { this.change(() => { for (const n of this.doc.nodes) if (ids.includes(n.id)) { n.x += dx; n.y += dy; } const a = area && this.area(area); if (a) { a.x += dx; a.y += dy; } }); }
  tidy() { if (this.doc.nodes.length < 2) return; this.change(() => { layout(this.doc); }); this.board.fit(true); toast(this.doc.areas.length ? t('ed.tidied.area') : t('ed.tidied'), { label: t('undo'), run: () => { this.back(); this.board.fit(true); } }); }
  remove() {
    const s = this.sel; if (!s.type) return; const n = s.type === 'nodes' ? s.ids.length : 1;
    this.change(() => { if (s.type === 'nodes') { // 가운데 칸 하나를 지우면 앞뒤를 이어 준다
      if (s.ids.length === 1) { const i = this.doc.edges.filter((e) => e.to === s.ids[0]), o = outs(this.doc, s.ids[0]); if (i.length === 1 && o.length === 1 && i[0].from !== o[0].to) { const l = i[0].label; removeNodes(this.doc, s.ids); const e = link(this.doc, i[0].from, o[0].to); if (e) e.label = l; return; } } removeNodes(this.doc, s.ids); } else if (s.type === 'edge') this.doc.edges = this.doc.edges.filter((e) => e.id !== s.id); else this.doc.areas = this.doc.areas.filter((a) => a.id !== s.id); });
    this.pick([]); toast(s.type === 'nodes' ? (n > 1 ? t('ed.nodes.gone', { n }) : t('ed.node.gone')) : s.type === 'edge' ? t('ed.edge.gone') : t('ed.area.gone'), { label: t('undo'), run: () => this.back() });
  }
  copy() { const s = new Set(this.ids()); if (s.size) { clip = structuredClone({ nodes: this.doc.nodes.filter((n) => s.has(n.id)), edges: this.doc.edges.filter((e) => s.has(e.from) && s.has(e.to)) }); this.pasted = 0; } return s.size; }
  paste() { if (!clip) return; if (this.doc.nodes.length + clip.nodes.length > MAX.nodes || this.doc.edges.length + clip.edges.length > MAX.edges) return toast(t('ed.paste.full')); const d = 40 * (this.pasted = (this.pasted || 0) + 1), c = cloneNodes(clip.nodes, clip.edges, d, d); this.change(() => { this.doc.nodes.push(...c.nodes); this.doc.edges.push(...c.edges); }); this.pick(c.nodes.map((n) => n.id)); this.board.reveal(c.nodes[0].id); }
  duplicate() { const keep = clip; if (this.copy()) this.paste(); clip = keep; }
  key(e) {
    if (document.querySelector('dialog[open],.present,.guide-box')) return; const typing = e.target.closest?.('input:not([type=checkbox]):not([type=radio]),textarea,select'), mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), stop = () => e.preventDefault();
    if (mod && k === 's') { stop(); this.flush(); return this.settle().then((ok) => { if (ok) toast(t('ed.saved')); }); } // 정말 저장된 뒤에만 저장했다고 한다
    if (typing) { if (e.key === 'Escape') e.target.blur(); return; }
    if (mod && k === 'z') { stop(); return e.shiftKey ? this.forth() : this.back(); } if (mod && k === 'y') { stop(); return this.forth(); }
    if (mod && k === 'a') { stop(); return this.pick(this.doc.nodes.map((n) => n.id)); } if (mod && k === 'c') { if (!String(getSelection())) this.copy(); return; } if (mod && k === 'x') { if (this.copy()) this.remove(); return; } if (mod && k === 'v') { stop(); return this.paste(); } if (mod && k === 'd') { stop(); return this.duplicate(); }
    if (mod || e.altKey) return; if (e.key === 'Delete' || e.key === 'Backspace') { stop(); return this.remove(); } if (e.key === 'Escape') return this.pick([]);
    const d = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k]; if (d && this.ids().length && !e.target.closest?.('.side,.rail,header')) { stop(); const g = GRID * (e.shiftKey ? 5 : 1); this.change(() => { for (const n of this.doc.nodes) if (this.ids().includes(n.id)) { n.x += d[0] * g; n.y += d[1] * g; } }, { key: 'arrow' }); this.board.reveal(this.ids()[0]); }
  }

  // ── 붙인 파일 ──
  async attach(files, id) {
    const n = this.node(id); if (!n) return; const now = await Promise.all([...new Set(fileIds(this.doc))].map(getFile)); let total = now.reduce((a, b) => a + (b?.size || 0), 0);
    for (const f of files) {
      const name = f.name.replace(/[\\/:*?"<>|]/g, ' ').slice(-120);
      if (!mimeOf(name)) { toast(t('ed.file.kind', { n: f.name })); continue; }
      if (f.size > MAX.file) { toast(t('ed.file.big', { n: f.name })); continue; }
      if (total + f.size > MAX.files) { toast(t('ed.file.total')); break; } if (n.blocks.length >= MAX.blocks) { toast(t('ed.block.full')); break; }
      let fid; try { fid = await putFile(new Blob([await f.arrayBuffer()], { type: mimeOf(name) })); } catch { toast(t('ed.file.room')); break; }
      total += f.size; this.change(() => { n.blocks.push({ id: uid('b'), type: 'file', name, size: f.size, file: fid }); });
    }
    this.pick([id]);
  }
  chooseFile(id) { const i = h('input', { type: 'file', multiple: true, accept: Object.keys(FILE_TYPES).map((x) => '.' + x).join(','), hidden: true, onchange: () => { this.attach([...i.files], id); i.remove(); } }); document.body.append(i); i.click(); }

  // ── 오른쪽 칸 ──
  drawSide() {
    const g = this.sel; if ((g.type === 'nodes' && !g.ids.every((i) => this.node(i))) || (g.type === 'edge' && !this.doc.edges.some((e) => e.id === g.id)) || (g.type === 'area' && !this.area(g.id))) return this.pick(g.type === 'nodes' ? g.ids.filter((i) => this.node(i)) : []); // 고른 것이 사라졌다
    const s = this.sel, top = this.side.scrollTop, same = this.sideFor === JSON.stringify(s); this.sideFor = JSON.stringify(s);
    put(this.side, s.type === 'nodes' ? (s.ids.length === 1 ? this.nodeSide(this.node(s.ids[0])) : this.manySide()) : s.type === 'edge' ? this.edgeSide(this.doc.edges.find((e) => e.id === s.id)) : s.type === 'area' ? this.areaSide(this.area(s.id)) : this.docSide());
    this.side.querySelectorAll('textarea.auto').forEach(grow); this.side.scrollTop = same ? top : 0;
  }
  text(id, label, value, set, { max = 200, ph = '', area = false, key = id, list = null, hide = false } = {}) {
    const el = h(area ? 'textarea.auto' : 'input', { id, type: area ? null : 'text', rows: area ? 2 : null, maxlength: max, placeholder: ph, list, 'aria-label': hide ? label : null, oninput: (e) => { if (area) grow(el); this.change(() => { set(e.target.value); }, { key, typing: true }); } }); el.value = value;
    return hide ? el : h('div.f', null, h('label', { for: id }, label), el);
  }
  colors(cur, set) { return h('div.colors', { role: 'radiogroup', 'aria-label': t('ed.colors') }, Object.keys(COLORS).map((k) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(k === cur), 'aria-label': colorName(k), title: colorName(k), style: { '--c': COLORS[k] }, onclick: () => this.change(() => set(k)) }, k === cur && icon('check', 15)))); }
  docSide() {
    const w = review(this.doc, { has: (id) => this.flows().some((f) => f.id === id) });
    return [h('h2', null, t('ed.this')), this.text('d-title', t('ed.name'), this.doc.title, (v) => { this.doc.title = v || t('doc.untitled'); }, { max: 80 }), this.text('d-summary', t('ed.summary'), this.doc.summary, (v) => { this.doc.summary = v; }, { max: 600, area: true, ph: t('ed.summary.ph') }), this.text('d-folder', t('ed.folder'), this.doc.folder, (v) => { this.doc.folder = v.trim(); }, { max: 24, ph: t('ed.folder.ph'), list: 'folders' }), h('datalist#folders', null, this.folders.map((f) => h('option', { value: f }))),
      this.varBox(),
      this.doc.nodes.length > 0 && h('div.f', null, h('h3', null, t('ed.review')), w.length ? h('ul.review', null, w.slice(0, 12).map((x) => h('li', null, x.node ? h('button', { type: 'button', onclick: () => { this.pick([x.node]); this.board.reveal(x.node, { centre: true }); } }, x.msg) : x.msg))) : h('p.good', null, icon('check', 18), t('ed.review.good'))),
      h('details.keys', null, h('summary', null, t('ed.keys')), h('dl', null, t('ed.keylist').split('|').map((x) => x.split('=')).map(([a, b]) => [h('dt', null, a), h('dd', null, b)])))];
  }
  // 변수: 제품 이름이나 버전처럼 여러 곳에 쓰는 말을 한 번에 바꾼다
  varBox() {
    const vars = this.doc.vars || [], used = usedVars(this.doc), loose = [...used.keys()].filter((k) => !vars.some((v) => varKey(v.name) === k)), full = vars.length >= MAX.vars, clean = (s) => varKey(s.replace(/[{}]/g, '')).slice(0, 30);
    const plus = (name) => { this.change(() => { (this.doc.vars ||= []).push({ name, value: '' }); }); this.side.querySelector(`#vv-${this.doc.vars.length - 1}`)?.focus(); }, fresh = () => { let i = 1, n; do n = t('ed.var.new') + (i > 1 ? ' ' + i : ''); while (vars.some((v) => v.name === n) && i++); return n; }, more = () => { plus(fresh()); const i = this.side.querySelector(`#vn-${this.doc.vars.length - 1}`); i?.focus(); i?.select(); };
    return h('details.f.vars', { open: this.varsOpen ?? (vars.length > 0 || loose.length > 0), ontoggle: (e) => { this.varsOpen = e.target.open; } }, h('summary', null, h('h3', null, t('ed.vars'))), h('p.dim', null, t('ed.vars.tip')),
      vars.map((v, i) => h('div.var', null, h('input', { id: 'vn-' + i, type: 'text', maxlength: 30, value: v.name, 'aria-label': t('ed.var.name', { n: i + 1 }), onchange: (e) => { const to = clean(e.target.value); if (!to || to === v.name || vars.some((x) => x !== v && varKey(x.name) === to)) { e.target.value = v.name; return; } this.change(() => renameVar(this.doc, v.name, to)); } }), this.text('vv-' + i, t('ed.var.value', { n: v.name }), v.value, (x) => { v.value = x; }, { max: 200, key: 'va' + i, hide: true, ph: t('ed.var.ph') }), iconBtn('copy', t('ed.var.copy', { n: v.name }), { onclick: () => copyText(`{{${v.name}}}`, t('ed.var.copied', { n: v.name })) }), iconBtn('x', t('ed.var.del', { n: v.name }), { onclick: () => this.change(() => { this.doc.vars.splice(i, 1); if (!this.doc.vars.length) delete this.doc.vars; }) }), h('small.dim', null, t('ed.var.used', { n: used.get(varKey(v.name)) || 0 })))),
      loose.length > 0 && h('div.inline', null, loose.slice(0, 6).map((k) => btn(t('ed.var.add', { n: k }), { class: 'small', disabled: full, onclick: () => plus(k) }, 'plus'))), btn(t('ed.var.more'), { class: 'small', disabled: full, onclick: more }, 'plus'));
  }
  nodeSide(n) {
    const note = n.kind === 'note', o = outs(this.doc, n.id), set = (f, k) => this.change(() => { f(n); }, k);
    return [h('div.side-head', null, h('select', { 'aria-label': t('ed.kind'), onchange: (e) => this.setKind(n, e.target.value) }, Object.keys(KINDS).map((k) => h('option', { value: k, selected: k === n.kind }, kindName(k)))), h('span.sp'), iconBtn('copy', t('ed.copy1'), { onclick: () => this.duplicate() }), iconBtn('trash', t('ed.del'), { onclick: () => this.remove() }), iconBtn('x', t('close'), { onclick: () => this.pick([]) })),
      note ? this.text('n-title', t('kind.note'), n.title, (v) => { n.title = v; }, { max: 400, area: true, key: 'ti' + n.id }) : this.text('n-title', n.kind === 'branch' ? t('ed.ask') : t('ed.title'), n.title, (v) => { n.title = v; }, { max: 60, key: 'ti' + n.id, ph: n.kind === 'branch' ? t('ed.ask.ph') : t('ed.title.ph') }),
      n.kind === 'step' && h('div.row2', null, this.text('n-sub', t('ed.sub'), n.sub, (v) => { n.sub = v; }, { max: 40, key: 'su' + n.id, ph: t('ed.sub.ph') }), h('div.f', null, h('span.lb', null, t('ed.icon')), h('button.pick-icon', { type: 'button', 'aria-label': t('ed.icon.change', { n: iconName(n.icon) }), style: { '--c': COLORS[n.color] }, onclick: () => this.iconBox(n) }, pathIcon(ICONS[n.icon][1], 22)))),
      (n.kind === 'step' || n.kind === 'branch') && this.colors(n.color, (c) => { n.color = c; }),
      n.kind === 'branch' && h('div.f', null, h('h3', null, t('ed.ways')), h('div.ways-edit', null, o.map((e, i) => h('div', null, this.text('w-' + e.id, t('ed.way.n', { n: i + 1 }), e.label, (v) => { e.label = v; }, { max: 30, key: 'la' + e.id, hide: true, ph: t('ed.way.ph') }), this.toPick(e), iconBtn('x', t('ed.way.del'), { onclick: () => this.change(() => { this.doc.edges = this.doc.edges.filter((x) => x !== e); }) })))), h('div.inline', null, btn(t('ed.way.add'), { class: 'small', onclick: () => this.addNext(n.id) }, 'plus'), this.wayPick(n))),
      !note && h('details',null,h('summary',null,t('lab.handoff')+' · '+t('lab.teacher')),
        h('label.ck',null,h('input',{type:'checkbox',checked:n.private,onchange:e=>set(()=>{this.doc.structure ||= structure();n.private=e.target.checked;})}),t('lab.private')),
        duties.map(k=>this.text('work-'+k,t('lab.'+k),n.handoff?.[k]||'',v=>{this.doc.structure ||= structure();(n.handoff ||= {})[k]=v;},{max:400,key:n.id+k}))),
      !note && h('div.f', null, h('h3', null, t('ed.content')), n.blocks.map((b, i) => this.blockBox(n, b, i)), h('div.adds', null, adds().map(([type, ic, name]) => h('button', { type: 'button', disabled: n.blocks.length >= MAX.blocks, onclick: () => { if (type === 'file') return this.chooseFile(n.id); if (type === 'flow') return this.flowBox(n); const b = blankBlock(type); set(() => { n.blocks.push(b); }); this.side.querySelector(`[data-block="${b.id}"]`)?.querySelector('textarea,input')?.focus(); this.side.querySelector(`[data-block="${b.id}"]`)?.scrollIntoView({ block: 'nearest' }); } }, icon(ic, 20), h('span', null, name)))))];
  }
  // 하위 흐름 고르기: 내 흐름 가운데 고르거나 새로 만든다
  flowBox(n, b = null) {
    const list = h('ul.pick-list'), box = h('input', { type: 'search', placeholder: t('ed.flow.find'), 'aria-label': t('ed.flow.find'), oninput: () => draw() }), take = (id) => { d.close(); this.change(() => { if (b) b.flow = id; else n.blocks.push({ id: uid('b'), type: 'flow', title: '', flow: id }); }); };
    const all = this.flows().filter((f) => f.id !== this.doc.id && !f.bad), draw = () => { const q = box.value.trim().toLowerCase(), l = all.filter((f) => f.title.toLowerCase().includes(q)); put(list, l.length ? l.slice(0, 80).map((f) => h('li', null, h('button', { type: 'button', onclick: () => take(f.id) }, icon('flow', 18), h('span', null, h('b', null, f.title), h('small', null, t('count.steps', { n: f.steps })))))) : h('li.dim', null, t(all.length ? 'home.nohit' : 'ed.flow.none'))); };
    const d = modal(t('ed.flow.pick'), [h('p.dim', null, t('ed.flow.tip')), all.length > 6 && box, list], [this.newFlow && btn(t('ed.flow.new'), { class: 'main', onclick: async () => { const id = await this.newFlow(n.title || t('doc.new')); if (id) take(id); } }, 'plus')]); draw();
  }
  setKind(n, k) { this.change(() => { if (k === 'branch' && n.color === 'teal') n.color = 'orange'; n.kind = k; if (k === 'note') { this.doc.edges = this.doc.edges.filter((e) => e.from !== n.id && e.to !== n.id); n.blocks = []; } if (k !== 'step') n.sub = ''; if (k === 'branch') outs(this.doc, n.id).forEach((e, i) => { e.label ||= [t('way.yes'), t('way.no')][i] || ''; }); if (!n.title && (k === 'start' || k === 'end')) n.title = kindName(k); }); }
  // 있는 칸으로 갈래를 잇는다. 빈 칸을 만들었다가 지우지 않아도 된다
  wayPick(n) { const l = this.doc.nodes.filter((x) => x.kind !== 'note' && x !== n && !this.doc.edges.some((e) => e.from === n.id && e.to === x.id)); return l.length > 0 && h('select.way-pick', { 'aria-label': t('ed.way.old'), onchange: (ev) => { const to = ev.target.value; if (to) this.change(() => (link(this.doc, n.id, to) ? undefined : false)); } }, h('option', { value: '' }, t('ed.way.old')), l.map((x) => h('option', { value: x.id }, x.title || t('node.untitled')))); }
  toPick(e) { const opts = this.doc.nodes.filter((x) => x.kind !== 'note' && x.id !== e.from && (x.id === e.to || !this.doc.edges.some((y) => y.from === e.from && y.to === x.id))); return h('select', { 'aria-label': t('ed.goto'), onchange: (ev) => this.change(() => { e.to = ev.target.value; }) }, opts.map((x) => h('option', { value: x.id, selected: x.id === e.to }, x.title || t('node.untitled')))); }
  iconBox(n) { const d = modal(t('ed.icons'), h('div.icons', null, Object.entries(ICONS).map(([k, [, p]]) => h('button', { type: 'button', 'aria-pressed': String(k === n.icon), onclick: () => { this.change(() => { n.icon = k; }); d.close(); } }, pathIcon(p, 26), h('span', null, iconName(k)))))); }
  manySide() {
    const ns = this.doc.nodes.filter((n) => this.ids().includes(n.id)), line = (k) => this.change(() => { const v = snap(ns.reduce((a, n) => a + n[k], 0) / ns.length); for (const n of ns) n[k] = v; });
    return [h('div.side-head', null, h('h2', null, t('ed.many', { n: ns.length })), h('span.sp'), iconBtn('copy', t('ed.copy1'), { onclick: () => this.duplicate() }), iconBtn('trash', t('ed.del'), { onclick: () => this.remove() }), iconBtn('x', t('close'), { onclick: () => this.pick([]) })), h('div.f', null, h('span.lb', null, t('ed.recolor')), this.colors(ns.every((n) => n.color === ns[0].color) ? ns[0].color : '', (c) => { for (const n of ns) n.color = c; })), h('div.stack', null, btn(t('ed.row'), { onclick: () => line('y') }), btn(t('ed.col'), { onclick: () => line('x') }), btn(t('ed.group'), { onclick: () => this.addArea() }, 'area'))];
  }
  edgeSide(e) {
    const a = this.node(e.from), b = this.node(e.to), nm = (n) => n.title || t('node.untitled');
    return [h('div.side-head', null, h('h2', null, t('ed.line')), h('span.sp'), iconBtn('trash', t('ed.del'), { onclick: () => this.remove() }), iconBtn('x', t('close'), { onclick: () => this.pick([]) })), h('p.fromto', null, t('ed.fromto').split(/\{(\w)\}/).map((x, i) => (i % 2 ? h('b', null, nm(x === 'a' ? a : b)) : x))), this.text('e-label', t('ed.line.text'), e.label, (v) => { e.label = v; }, { max: 30, key: 'la' + e.id, ph: t('ed.line.ph') }), h('div.f', null, h('span.lb', null, t('ed.goto')), this.toPick(e)),
      h('div.stack', null, btn(t('ed.insert'), { onclick: () => { const n = blankNode('step', snap((a.x + b.x) / 2), snap((a.y + b.y) / 2)); [n.x, n.y] = this.free(n.x, n.y); this.change(() => { this.doc.nodes.push(n); const to = e.to; e.to = n.id; link(this.doc, n.id, to); }); this.pick([n.id]); this.focusTitle(); } }, 'plus'), btn(t('ed.flip'), { disabled: this.doc.edges.some((x) => x.from === e.to && x.to === e.from), onclick: () => this.change(() => { [e.from, e.to] = [e.to, e.from]; }) }))];
  }
  areaSide(a) { return [h('div.side-head', null, h('h2', null, t('kind.area')), h('span.sp'), iconBtn('trash', t('ed.del'), { onclick: () => this.remove() }), iconBtn('x', t('close'), { onclick: () => this.pick([]) })), this.text('a-title', t('ed.name'), a.title, (v) => { a.title = v; }, { max: 60, key: 'ar' + a.id }), this.colors(a.color, (c) => { a.color = c; }), h('label.ck', null, h('input', { type: 'checkbox', checked: !!a.folded, onchange: (e) => this.change(() => { if (e.target.checked) a.folded = true; else delete a.folded; }, { typing: true }) }), h('span', null, t('ed.area.fold'), h('small', null, t('ed.area.fold.tip')))), h('p.dim', null, t('ed.area.tip'))]; }

  blockBox(n, b, i) {
    const mv = (d) => this.change(() => { n.blocks.splice(i, 1); n.blocks.splice(i + d, 0, b); }), k = 'bk' + b.id;
    let body;
    if (b.type === 'text') {
      const ta = this.text('t-' + b.id, t('block.text'), b.text, (v) => { b.text = v; }, { max: 6000, area: true, key: k, hide: true, ph: t('ed.text.ph') });
      const view = h('div.rich.instruction-preview', { tabindex: '0', role: 'region', 'aria-label': t('guide.preview') });
      const draw = () => put(view, ta.value.trim() ? rich(previewText(this.doc, ta.value)) : h('p.dim', null, t('ed.text.ph')));
      ta.addEventListener('input', draw);
      draw();
      body = [ta, marks(ta), h('details.live-preview', { open: true }, h('summary', null, t('guide.preview')), view)];
    }
    else if (b.type === 'link') {
      const say = h('p.say'), tell = (raw) => { const v = isVideo(b.url); say.className = 'say' + (raw && !b.url ? ' bad' : ''); say.textContent = !raw ? '' : !b.url ? t('ed.link.bad') : v ? t('ed.link.video') : t('ed.link.web'); };
      const url = h('input', { id: 'u-' + b.id, type: 'text', inputmode: 'url', maxlength: 2000, placeholder: t('ed.link.ph'), 'aria-label': t('ed.link.url'), oninput: (e) => { this.change(() => { b.url = webUrl(e.target.value); }, { key: k + 'u', typing: true }); tell(e.target.value.trim()); } }); url.value = b.url; tell(b.url); body = [url, say, this.text('lt-' + b.id, t('ed.link.name'), b.title, (v) => { b.title = v; }, { max: 80, key: k, hide: true, ph: t('ed.link.name.ph') })];
    } else if (b.type === 'page') body = [this.text('pt-' + b.id, t('ed.page.title'), b.title, (v) => { b.title = v; }, { max: 80, key: k, hide: true, ph: t('ed.page.title') }), h('div.inline', null, btn(b.text ? t('ed.page.edit') : t('ed.page.write'), { class: 'small', onclick: () => this.pageBox(b) }, 'pen'), b.text && h('span.dim', null, t('ed.chars', { n: num(b.text.length) })))];
    else if (b.type === 'file') body = [h('p.fname', null, b.name, h('small', null, sizeText(b.size)))];
    else if (b.type === 'tasks') body = this.taskRows(n, b);
    else if (b.type === 'flow') { const f = this.flows().find((x) => x.id === b.flow); body = [f ? h('p.fname', null, f.title || t('doc.untitled'), h('small', null, t('count.steps', { n: f.steps }))) : h('p.say.bad', null, t('ed.flow.gone')), this.text('ft-' + b.id, t('ed.link.name'), b.title, (v) => { b.title = v; }, { max: 80, key: k, hide: true, ph: t('ed.link.name.ph') }), h('div.inline', null, f && this.openFlow && btn(t('ed.flow.edit'), { class: 'small', onclick: () => this.openFlow(b.flow) }, 'pen'), btn(t('ed.flow.other'), { class: 'small', onclick: () => this.flowBox(n, b) }, 'flow'))]; }
    else if (b.type === 'quiz') body = [this.text('q-' + b.id, t('ed.quiz.q'), b.q, (v) => { b.q = v; }, { max: 300, area: true, key: k, hide: true, ph: t('ed.quiz.ph') }), h('div.opts', { role: 'radiogroup', 'aria-label': t('ed.quiz.pick') }, b.options.map((o, j) => h('div', null, h('input', { type: 'radio', name: 'ans-' + b.id, checked: b.answer === j, 'aria-label': t('ed.quiz.is', { n: j + 1 }), title: t('ed.quiz.answer'), onchange: () => this.change(() => { delete b.deferred; b.answer = j; }, { typing: true }) }), this.text(`o-${b.id}-${j}`, t('ed.quiz.n', { n: j + 1 }), o, (v) => { b.options[j] = v; }, { max: 160, key: k + j, hide: true, ph: t('ed.quiz.n', { n: j + 1 }) }), j>0 && iconBtn('up',t('ed.up'),{onclick:()=>this.change(()=>{this.doc.structure ||= structure();moveChoice(b,j,j-1);})}), b.options.length > 2 && iconBtn('x', t('ed.quiz.del'), { onclick: () => this.change(() => { b.options.splice(j, 1); b.keys?.splice(j,1); if (b.answer === j) b.answer = 0; else if (b.answer > j) b.answer--; }) })))), b.options.length < MAX.options && btn(t('ed.quiz.add'), { class: 'small', onclick: () => this.change(() => { b.options.push(''); b.keys?.push(uid('c')); }) }, 'plus'), this.text('y-' + b.id, t('ed.quiz.why'), b.why||'', (v) => { b.why = v; }, { max: 600, area: true, key: k + 'y', hide: true, ph: t('ed.quiz.why.ph') })];
    return h('div.block', { 'data-block': b.id }, h('div.bh', null, icon(b.type === 'link' ? (isVideo(b.url) ? 'video' : 'link') : b.type, 18), h('b', null, blockName(b.type)), h('span.sp'), i > 0 && iconBtn('up', t('ed.up'), { onclick: () => mv(-1) }), i < n.blocks.length - 1 && iconBtn('down', t('ed.down'), { onclick: () => mv(1) }), iconBtn('trash', t('ed.block.del', { n: blockName(b.type) }), { onclick: () => { this.change(() => { n.blocks.splice(i, 1); }); toast(t('ed.block.gone', { n: blockName(b.type) }), { label: t('undo'), run: () => this.back() }); } })), h('div.bb', null, body));
  }
  taskRows(n, b) {
    const add = (at) => { if (b.tasks.length >= MAX.tasks) return toast(t('ed.tasks.full')); const x = { id: uid('t'), text: '', who: '', due: null }; this.change(() => { b.tasks.splice(at, 0, x); }); this.side.querySelector('#k-' + x.id)?.focus(); };
    return [b.tasks.map((x, i) => { const txt = this.text('k-' + x.id, t('block.tasks'), x.text, (v) => { x.text = v; }, { max: 200, key: 'k' + x.id, hide: true, ph: t('block.tasks') }), bad = h('small.say.bad', { role: 'status', hidden: true }, t('ed.due.bad')), due = h('input', { type: 'text', 'aria-label': t('ed.due'), maxlength: 12, placeholder: 'D+3', title: t('ed.due.tip'), onchange: (e) => { const v = e.target.value.trim(), d = parseDue(v); bad.hidden = !v || d != null; if (v && d == null) return; /* 적은 글은 지우지 않는다. 고칠 때까지 옛 기한을 그대로 둔다 */ this.change(() => { x.due = v ? d : null; }, { typing: true }); e.target.value = dueLabel(x.due); } }); due.value = dueLabel(x.due);
      txt.addEventListener('keydown', (e) => { if (e.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); add(i + 1); } else if (e.key === 'Backspace' && !txt.value && b.tasks.length > 1) { e.preventDefault(); this.change(() => { b.tasks.splice(i, 1); }); this.side.querySelector('#k-' + b.tasks[Math.max(0, i - 1)].id)?.focus(); } });
      return h('div.task', null, txt, h('div', null, this.text('kw-' + x.id, t('ed.who'), x.who, (v) => { x.who = v; }, { max: 30, key: 'w' + x.id, hide: true, ph: t('ed.who') }), due, iconBtn('x', t('ed.task.del'), { onclick: () => this.change(() => { b.tasks.splice(i, 1); }) })), bad); }), btn(t('ed.task.add'), { class: 'small', onclick: () => add(b.tasks.length) }, 'plus')];
  }
  pageBox(b) {
    const view = h('div.rich.paper'), ta = h('textarea', { maxlength: 60000, 'aria-label': t('ed.page.text'), placeholder: t('ed.page.ph') }), draw = () => put(view, ta.value.trim() ? rich(ta.value) : h('p.dim', null, t('ed.page.empty'))); ta.value = b.text; draw();
    ta.addEventListener('input', () => { this.change(() => { b.text = ta.value; }, { key: 'pg' + b.id, typing: true }); clearTimeout(this.pv); this.pv = setTimeout(draw, 120); });
    const d = modal(b.title || t('block.page'), h('div.write', null, h('div', null, marks(ta), ta), view), [btn(t('ed.page.read'), { class: 'ghost', onclick: () => openPage(b) }), btn(t('ed.page.done'), { class: 'main', onclick: () => d.close() })], { wide: true }); d.classList.add('writing'); d.addEventListener('close', () => this.drawSide()); ta.focus();
  }
}
function grow(el) { el.style.setProperty('height', 'auto'); el.style.setProperty('height', Math.min(420, el.scrollHeight + 4) + 'px'); }
// 글 꾸미기 단추: 고른 줄 앞에 기호를 붙이거나 고른 글을 감싼다
function marks(ta) {
  const lines = (f) => () => { const a = ta.value.lastIndexOf('\n', ta.selectionStart - 1) + 1, z = ta.selectionEnd, e = ta.value.indexOf('\n', z) < 0 ? ta.value.length : ta.value.indexOf('\n', z); put2(a, e, ta.value.slice(a, e).split('\n').map((l, i) => f(l.replace(/^(#{1,3}|[-*•]|\d+[.)])\s+/, ''), i)).join('\n')); };
  const put2 = (a, e, text) => { ta.setRangeText(text, a, e, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true })); ta.focus(); };
  const m = (name, tip, fn) => h('button', { type: 'button', title: tip, onmousedown: (e) => e.preventDefault(), onclick: fn }, name);
  return h('div.marks', null, m(t('ed.title'), t('ed.m.head.tip'), lines((l) => '# ' + l)), m(t('ed.m.bold'), t('ed.m.bold.tip'), () => { const [a, e] = [ta.selectionStart, ta.selectionEnd]; put2(a, e, `**${ta.value.slice(a, e) || t('ed.m.bold.ph')}**`); }), m(t('ed.m.list'), t('ed.m.list.tip'), lines((l) => '- ' + l)), m(t('ed.m.num'), t('ed.m.num.tip'), lines((l, i) => `${i + 1}. ${l}`)));
}
