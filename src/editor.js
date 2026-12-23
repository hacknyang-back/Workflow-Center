// 흐름을 그리고 고치는 화면
import { h, put, btn, iconBtn, icon, pathIcon, rich, modal, toast } from './dom.js';
import { Board, zoomBar } from './board.js';
import { openPage, sizeText } from './blocks.js';
import { ICONS } from './icons.js';
import { layout } from './layout.js';
import { sizeOf } from './size.js';
import { putFile, getFile, fileIds } from './files.js';
import { KINDS, COLORS, BLOCKS, MAX, FILE_TYPES, GRID, blankNode, blankBlock, link, removeNodes, cloneNodes, outs, review, uid, webUrl, isVideo, mimeOf, parseDue, dueLabel } from './model.js';

const TOOLS = [['step', '단계', '할 일이나 안내 한 칸'], ['branch', '갈림길', '조건에 따라 길이 나뉘는 곳'], ['start', '시작', '흐름이 시작되는 곳'], ['end', '끝', '흐름이 끝나는 곳'], ['note', '메모', '흐름과 이어지지 않는 쪽지'], ['area', '구역', '여러 칸을 묶는 테두리']];
const ADDS = [['text', 'text', '지시사항'], ['tasks', 'tasks', '할 일'], ['link', 'video', '유튜브·링크'], ['page', 'page', '문서'], ['file', 'file', '파일'], ['quiz', 'quiz', '확인 문제']];
const snap = (v) => Math.round(v / GRID) * GRID;
let clip = null; // 다른 흐름으로도 붙여 넣을 수 있다

export class Editor {
  constructor(root, doc, { save, onState = () => {}, folders = [], at = null }) {
    this.doc = doc; this.save = save; this.onState = onState; this.folders = folders; this.undo = []; this.redo = []; this.dirty = false; this.sel = { type: null }; this.open = new Set();
    this.rail = h('div.rail', { role: 'toolbar', 'aria-label': '넣기', 'aria-orientation': 'vertical' }, TOOLS.map(([k, name, tip]) => this.tool(k, name, tip)), h('span.gap'), h('button.tool', { type: 'button', title: '칸을 보기 좋게 다시 늘어놓기', onclick: () => this.tidy() }, icon('tidy', 22), h('span', null, '정리')));
    this.stage = h('div.stage'); this.side = h('section.side', { 'aria-label': '고치기' }); this.el = h('div.editor', null, this.rail, h('div.mid', null, this.stage), this.side); root.append(this.el);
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
  change(fn, { key = '', typing = false } = {}) {
    const now = Date.now(), before = JSON.stringify(this.doc); if (fn() === false) return false;
    if (!key || key !== this.lastKey || now - this.lastAt > 1500) { this.undo.push(before); if (this.undo.length > 100) this.undo.shift(); }
    this.redo = []; this.lastKey = key; this.lastAt = now; this.touched(); this.board.setDoc(this.doc); if (!typing) this.drawSide(); this.empty(); this.onState(); return true;
  }
  assign(d) { for (const k of Object.keys(this.doc)) delete this.doc[k]; Object.assign(this.doc, d); }
  touched() { this.doc.edited = new Date().toISOString(); this.dirty = true; clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 500); }
  flush() { clearTimeout(this.timer); if (!this.dirty) return; this.dirty = false; this.save(this.doc); this.onState(); }
  travel(from, to) { if (!from.length) return; to.push(JSON.stringify(this.doc)); this.assign(JSON.parse(from.pop())); this.lastKey = ''; this.touched(); this.board.setDoc(this.doc); const s = this.sel; if (s.type === 'nodes') this.pick(s.ids.filter((i) => this.node(i))); else if (s.type === 'edge' && !this.doc.edges.some((e) => e.id === s.id)) this.pick([]); else if (s.type === 'area' && !this.area(s.id)) this.pick([]); else this.drawSide(); this.empty(); this.onState(); }
  back() { this.travel(this.undo, this.redo); }
  forth() { this.travel(this.redo, this.undo); }

  // ── 고르기 ──
  pick(ids) { this.select(ids.length ? { type: 'nodes', ids } : { type: null }); }
  select(sel) { const same = JSON.stringify(sel) === JSON.stringify(this.sel); this.sel = sel; this.board.setSel(sel.type === 'nodes' ? { nodes: sel.ids } : sel.type === 'edge' ? { edge: sel.id } : sel.type === 'area' ? { area: sel.id } : {}); this.el.classList.toggle('picked', !!sel.type); if (!same || !this.side.firstChild) this.drawSide(); this.board.keepId = sel.type === 'nodes' && sel.ids.length === 1 ? sel.ids[0] : null; }
  focusTitle() { const i = this.side.querySelector('#n-title'); i?.focus(); i?.select?.(); }
  empty() { const on = !this.doc.nodes.length; if (on && !this.hint) this.stage.append((this.hint = h('div.hint', null, h('b', null, '첫 칸을 놓아 보세요'), h('p', null, '빈 곳을 두 번 누르거나 왼쪽의 단계를 누르세요. 칸 오른쪽의 + 를 누르면 다음 칸이 이어집니다.'), btn('첫 단계 놓기', { class: 'main', onclick: () => this.add('step', [0, 0]) }, 'plus')))); if (!on && this.hint) { this.hint.remove(); this.hint = null; } }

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
    if (this.doc.nodes.length >= MAX.nodes) return toast(`칸은 ${MAX.nodes}개까지 놓을 수 있습니다. 흐름을 나누어 보세요.`);
    const src = from ? this.node(from) : !pt && kind !== 'note' && kind !== 'start' && this.ids().length === 1 && !['note', 'end'].includes(this.node(this.ids()[0]).kind) ? this.node(this.ids()[0]) : null;
    if (!pt) { if (src) return this.addNext(src.id, kind); const c = this.board.center(); pt = this.doc.nodes.length ? this.free(c[0], c[1]) : [snap(c[0]), snap(c[1])]; } else if (!from) pt = pt.map(snap); else pt = [snap(pt[0] + 100), snap(pt[1])];
    const n = blankNode(kind, pt[0], pt[1]); this.change(() => { this.doc.nodes.push(n); if (src) link(this.doc, src.id, n.id); }); this.pick([n.id]); this.board.reveal(n.id); this.focusTitle();
  }
  addNext(id, kind = 'step') {
    if (this.doc.nodes.length >= MAX.nodes) return toast(`칸은 ${MAX.nodes}개까지 놓을 수 있습니다.`);
    const a = this.node(id), s = sizeOf(a), n = blankNode(kind), w = sizeOf(n).w, k = outs(this.doc, id).length; [n.x, n.y] = this.free(a.x + s.w / 2 + 84 + w / 2, a.y + (k ? 100 : 0), w, sizeOf(n).h);
    this.change(() => { this.doc.nodes.push(n); link(this.doc, id, n.id); }); this.pick([n.id]); this.board.reveal(n.id); this.focusTitle();
  }
  addArea(pt) {
    if (this.doc.areas.length >= MAX.areas) return toast('구역은 30개까지 만들 수 있습니다.'); const ns = this.doc.nodes.filter((n) => this.ids().includes(n.id)), a = { id: uid('a'), title: '구역', color: ['blue', 'violet', 'orange', 'teal', 'gray'][this.doc.areas.length % 5], x: 0, y: 0, w: 400, h: 240 };
    if (ns.length && !pt) { const b = ns.map((n) => [n, sizeOf(n)]), l = Math.min(...b.map(([n, s]) => n.x - s.w / 2)), t = Math.min(...b.map(([n, s]) => n.y - s.h / 2)); a.x = snap(l - 30); a.y = snap(t - 56); a.w = snap(Math.max(...b.map(([n, s]) => n.x + s.w / 2)) - l + 60); a.h = snap(Math.max(...b.map(([n, s]) => n.y + s.h / 2)) - t + 90); } else { const c = pt || this.board.center(); a.x = snap(c[0] - 200); a.y = snap(c[1] - 120); }
    this.change(() => { this.doc.areas.push(a); }); this.select({ type: 'area', id: a.id }); const i = this.side.querySelector('#a-title'); i?.focus(); i?.select();
  }
  wire(a, b) { const old = this.doc.edges.find((e) => e.from === a && e.to === b); if (old) return this.select({ type: 'edge', id: old.id }); let e; this.change(() => { e = link(this.doc, a, b); return e ? undefined : false; }); if (e) { this.select({ type: 'edge', id: e.id }); if (e.label) { const i = this.side.querySelector('#e-label'); i?.focus(); i?.select(); } } }
  nudge(ids, dx, dy, area) { this.change(() => { for (const n of this.doc.nodes) if (ids.includes(n.id)) { n.x += dx; n.y += dy; } const a = area && this.area(area); if (a) { a.x += dx; a.y += dy; } }); }
  tidy() { if (this.doc.nodes.length < 2) return; this.change(() => { layout(this.doc); }); this.board.fit(true); toast(this.doc.areas.length ? '칸을 다시 늘어놓았습니다. 구역은 옮기지 않았습니다.' : '칸을 다시 늘어놓았습니다.', { label: '되돌리기', run: () => { this.back(); this.board.fit(true); } }); }
  remove() {
    const s = this.sel; if (!s.type) return; const n = s.type === 'nodes' ? s.ids.length : 1;
    this.change(() => { if (s.type === 'nodes') { // 가운데 칸 하나를 지우면 앞뒤를 이어 준다
      if (s.ids.length === 1) { const i = this.doc.edges.filter((e) => e.to === s.ids[0]), o = outs(this.doc, s.ids[0]); if (i.length === 1 && o.length === 1 && i[0].from !== o[0].to) { const l = i[0].label; removeNodes(this.doc, s.ids); const e = link(this.doc, i[0].from, o[0].to); if (e) e.label = l; return; } } removeNodes(this.doc, s.ids); } else if (s.type === 'edge') this.doc.edges = this.doc.edges.filter((e) => e.id !== s.id); else this.doc.areas = this.doc.areas.filter((a) => a.id !== s.id); });
    this.pick([]); toast(s.type === 'nodes' ? (n > 1 ? `칸 ${n}개를 지웠습니다.` : '칸을 지웠습니다.') : s.type === 'edge' ? '선을 지웠습니다.' : '구역을 지웠습니다. 안의 칸은 남아 있습니다.', { label: '되돌리기', run: () => this.back() });
  }
  copy() { const s = new Set(this.ids()); if (s.size) { clip = structuredClone({ nodes: this.doc.nodes.filter((n) => s.has(n.id)), edges: this.doc.edges.filter((e) => s.has(e.from) && s.has(e.to)) }); this.pasted = 0; } return s.size; }
  paste() { if (!clip) return; if (this.doc.nodes.length + clip.nodes.length > MAX.nodes) return toast('칸이 너무 많아 붙여 넣을 수 없습니다.'); const d = 40 * (this.pasted = (this.pasted || 0) + 1), c = cloneNodes(clip.nodes, clip.edges, d, d); this.change(() => { this.doc.nodes.push(...c.nodes); this.doc.edges.push(...c.edges); }); this.pick(c.nodes.map((n) => n.id)); this.board.reveal(c.nodes[0].id); }
  duplicate() { const keep = clip; if (this.copy()) this.paste(); clip = keep; }
  key(e) {
    if (document.querySelector('dialog[open]')) return; const typing = e.target.closest?.('input:not([type=checkbox]):not([type=radio]),textarea,select'), mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), stop = () => e.preventDefault();
    if (mod && k === 's') { stop(); this.flush(); return toast('저장했습니다. 고칠 때마다 저절로 저장됩니다.'); }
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
      if (!mimeOf(name)) { toast(`${f.name}: 붙일 수 없는 종류입니다. 문서, 그림, 영상, 압축 파일을 붙일 수 있습니다.`); continue; }
      if (f.size > MAX.file) { toast(`${f.name}: 한 파일은 10MB까지 붙일 수 있습니다. 큰 파일은 사내 공유 폴더 주소를 링크로 넣어 주세요.`); continue; }
      if (total + f.size > MAX.files) { toast('흐름 하나에 붙인 파일은 모두 합쳐 20MB까지입니다.'); break; } if (n.blocks.length >= MAX.blocks) { toast('한 칸에는 20개까지 넣을 수 있습니다.'); break; }
      let fid; try { fid = await putFile(new Blob([await f.arrayBuffer()], { type: mimeOf(name) })); } catch { toast('파일을 저장할 공간이 모자랍니다.'); break; }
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
  colors(cur, set) { return h('div.colors', { role: 'radiogroup', 'aria-label': '색' }, Object.entries(COLORS).map(([k, [name, c]]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(k === cur), 'aria-label': name, title: name, style: { '--c': c }, onclick: () => this.change(() => set(k)) }))); }
  docSide() {
    const w = review(this.doc);
    return [h('h2', null, '이 흐름'), this.text('d-title', '이름', this.doc.title, (v) => { this.doc.title = v || '이름 없는 흐름'; }, { max: 80 }), this.text('d-summary', '설명', this.doc.summary, (v) => { this.doc.summary = v; }, { max: 600, area: true, ph: '누가 언제 보는 흐름인가요?' }), this.text('d-folder', '묶음', this.doc.folder, (v) => { this.doc.folder = v.trim(); }, { max: 24, ph: '예: 인사, 배포 안내', list: 'folders' }), h('datalist#folders', null, this.folders.map((f) => h('option', { value: f }))),
      this.doc.nodes.length > 0 && h('div.f', null, h('h3', null, '살펴보기'), w.length ? h('ul.review', null, w.slice(0, 12).map((x) => h('li', null, x.node ? h('button', { type: 'button', onclick: () => { this.pick([x.node]); this.board.reveal(x.node, { centre: true }); } }, x.msg) : x.msg))) : h('p.good', null, icon('check', 18), '빠진 곳이 없습니다.')),
      h('details.keys', null, h('summary', null, '손쉬운 방법'), h('dl', null, [['빈 곳 두 번 누르기', '새 단계'], ['칸의 + 누르기', '다음 칸 잇기'], ['칸의 + 끌기', '다른 칸과 잇기'], ['Shift 누르고 끌기', '여러 칸 고르기'], ['마우스 바퀴', '크게, 작게'], ['Ctrl+Z, Ctrl+Y', '되돌리기, 다시 하기'], ['Ctrl+C, Ctrl+V, Ctrl+D', '복사, 붙이기, 하나 더'], ['Delete', '지우기']].map(([a, b]) => [h('dt', null, a), h('dd', null, b)])))];
  }
  nodeSide(n) {
    const note = n.kind === 'note', o = outs(this.doc, n.id), set = (f, k) => this.change(() => { f(n); }, k);
    return [h('div.side-head', null, h('select', { 'aria-label': '칸 종류', onchange: (e) => this.setKind(n, e.target.value) }, Object.entries(KINDS).map(([k, v]) => h('option', { value: k, selected: k === n.kind }, v))), h('span.sp'), iconBtn('copy', '하나 더 만들기 (Ctrl+D)', { onclick: () => this.duplicate() }), iconBtn('trash', '지우기 (Delete)', { onclick: () => this.remove() }), iconBtn('x', '닫기', { onclick: () => this.pick([]) })),
      note ? this.text('n-title', '메모', n.title, (v) => { n.title = v; }, { max: 400, area: true, key: 'ti' + n.id }) : this.text('n-title', n.kind === 'branch' ? '무엇을 따지나요?' : '제목', n.title, (v) => { n.title = v; }, { max: 60, key: 'ti' + n.id, ph: n.kind === 'branch' ? '예: 승인됐나요?' : '예: 계정 만들기' }),
      n.kind === 'step' && h('div.row2', null, this.text('n-sub', '담당이나 장소', n.sub, (v) => { n.sub = v; }, { max: 40, key: 'su' + n.id, ph: '예: IT팀' }), h('div.f', null, h('span.lb', null, '그림'), h('button.pick-icon', { type: 'button', 'aria-label': '그림 바꾸기: ' + ICONS[n.icon][0], style: { '--c': COLORS[n.color][1] }, onclick: () => this.iconBox(n) }, pathIcon(ICONS[n.icon][1], 22)))),
      (n.kind === 'step' || n.kind === 'branch') && this.colors(n.color, (c) => { n.color = c; }),
      n.kind === 'branch' && h('div.f', null, h('h3', null, '갈래'), h('div.ways-edit', null, o.map((e, i) => h('div', null, this.text('w-' + e.id, `갈래 ${i + 1} 이름`, e.label, (v) => { e.label = v; }, { max: 30, key: 'la' + e.id, hide: true, ph: '갈래 이름' }), this.toPick(e), iconBtn('x', '갈래 지우기', { onclick: () => this.change(() => { this.doc.edges = this.doc.edges.filter((x) => x !== e); }) })))), btn('갈래 더하기', { class: 'small', onclick: () => this.addNext(n.id) }, 'plus')),
      !note && h('div.f', null, h('h3', null, '눌렀을 때 열리는 내용'), n.blocks.map((b, i) => this.blockBox(n, b, i)), h('div.adds', null, ADDS.map(([t, ic, name]) => h('button', { type: 'button', disabled: n.blocks.length >= MAX.blocks, onclick: () => { if (t === 'file') return this.chooseFile(n.id); const b = blankBlock(t); set(() => { n.blocks.push(b); }); this.side.querySelector(`[data-block="${b.id}"]`)?.querySelector('textarea,input')?.focus(); this.side.querySelector(`[data-block="${b.id}"]`)?.scrollIntoView({ block: 'nearest' }); } }, icon(ic, 20), h('span', null, name)))))];
  }
  setKind(n, k) { this.change(() => { if (k === 'branch' && n.color === 'teal') n.color = 'orange'; n.kind = k; if (k === 'note') { this.doc.edges = this.doc.edges.filter((e) => e.from !== n.id && e.to !== n.id); n.blocks = []; } if (k !== 'step') n.sub = ''; if (k === 'branch') outs(this.doc, n.id).forEach((e, i) => { e.label ||= ['예', '아니요'][i] || ''; }); if (!n.title && (k === 'start' || k === 'end')) n.title = KINDS[k]; }); }
  toPick(e) { const opts = this.doc.nodes.filter((x) => x.kind !== 'note' && x.id !== e.from && (x.id === e.to || !this.doc.edges.some((y) => y.from === e.from && y.to === x.id))); return h('select', { 'aria-label': '갈 곳', onchange: (ev) => this.change(() => { e.to = ev.target.value; }) }, opts.map((x) => h('option', { value: x.id, selected: x.id === e.to }, x.title || '제목 없음'))); }
  iconBox(n) { const d = modal('그림 고르기', h('div.icons', null, Object.entries(ICONS).map(([k, [name, p]]) => h('button', { type: 'button', 'aria-pressed': String(k === n.icon), onclick: () => { this.change(() => { n.icon = k; }); d.close(); } }, pathIcon(p, 26), h('span', null, name))))); }
  manySide() {
    const ns = this.doc.nodes.filter((n) => this.ids().includes(n.id)), line = (k) => this.change(() => { const v = snap(ns.reduce((a, n) => a + n[k], 0) / ns.length); for (const n of ns) n[k] = v; });
    return [h('div.side-head', null, h('h2', null, `칸 ${ns.length}개`), h('span.sp'), iconBtn('copy', '하나 더 만들기 (Ctrl+D)', { onclick: () => this.duplicate() }), iconBtn('trash', '지우기 (Delete)', { onclick: () => this.remove() }), iconBtn('x', '닫기', { onclick: () => this.pick([]) })), h('div.f', null, h('span.lb', null, '색 한꺼번에 바꾸기'), this.colors(ns.every((n) => n.color === ns[0].color) ? ns[0].color : '', (c) => { for (const n of ns) n.color = c; })), h('div.stack', null, btn('가로로 나란히', { onclick: () => line('y') }), btn('세로로 나란히', { onclick: () => line('x') }), btn('구역으로 묶기', { onclick: () => this.addArea() }, 'area'))];
  }
  edgeSide(e) {
    const a = this.node(e.from), b = this.node(e.to), nm = (n) => n.title || '제목 없음';
    return [h('div.side-head', null, h('h2', null, '선'), h('span.sp'), iconBtn('trash', '지우기 (Delete)', { onclick: () => this.remove() }), iconBtn('x', '닫기', { onclick: () => this.pick([]) })), h('p.fromto', null, h('b', null, nm(a)), '에서 ', h('b', null, nm(b)), '(으)로 갑니다.'), this.text('e-label', '선 위의 글', e.label, (v) => { e.label = v; }, { max: 30, key: 'la' + e.id, ph: '예: 승인되면' }), h('div.f', null, h('span.lb', null, '갈 곳'), this.toPick(e)),
      h('div.stack', null, btn('사이에 단계 넣기', { onclick: () => { const n = blankNode('step', snap((a.x + b.x) / 2), snap((a.y + b.y) / 2)); [n.x, n.y] = this.free(n.x, n.y); this.change(() => { this.doc.nodes.push(n); const to = e.to; e.to = n.id; link(this.doc, n.id, to); }); this.pick([n.id]); this.focusTitle(); } }, 'plus'), btn('방향 바꾸기', { disabled: this.doc.edges.some((x) => x.from === e.to && x.to === e.from), onclick: () => this.change(() => { [e.from, e.to] = [e.to, e.from]; }) }))];
  }
  areaSide(a) { return [h('div.side-head', null, h('h2', null, '구역'), h('span.sp'), iconBtn('trash', '지우기 (Delete)', { onclick: () => this.remove() }), iconBtn('x', '닫기', { onclick: () => this.pick([]) })), this.text('a-title', '이름', a.title, (v) => { a.title = v; }, { max: 60, key: 'ar' + a.id }), this.colors(a.color, (c) => { a.color = c; }), h('p.dim', null, '이름표를 끌면 안의 칸도 함께 움직입니다. 오른쪽 아래 모서리를 끌면 크기가 바뀝니다.')]; }

  blockBox(n, b, i) {
    const mv = (d) => this.change(() => { n.blocks.splice(i, 1); n.blocks.splice(i + d, 0, b); }), k = 'bk' + b.id;
    let body;
    if (b.type === 'text') { const t = this.text('t-' + b.id, '지시사항', b.text, (v) => { b.text = v; }, { max: 6000, area: true, key: k, hide: true, ph: '무엇을 어떻게 하면 되는지 적습니다.' }); body = [t, marks(t)]; }
    else if (b.type === 'link') {
      const say = h('p.say'), tell = (raw) => { const v = isVideo(b.url); say.className = 'say' + (raw && !b.url ? ' bad' : ''); say.textContent = !raw ? '' : !b.url ? 'http:// 나 https:// 로 시작하는 주소만 넣을 수 있습니다.' : v ? '영상으로 보여 줍니다. 받은 사람에게 인터넷이 있어야 열립니다.' : '누르면 브라우저에서 열립니다.'; };
      const url = h('input', { id: 'u-' + b.id, type: 'text', inputmode: 'url', maxlength: 2000, placeholder: '유튜브나 웹 주소 붙여 넣기', 'aria-label': '주소', oninput: (e) => { this.change(() => { b.url = webUrl(e.target.value); }, { key: k + 'u', typing: true }); tell(e.target.value.trim()); } }); url.value = b.url; tell(b.url); body = [url, say, this.text('lt-' + b.id, '보여 줄 이름', b.title, (v) => { b.title = v; }, { max: 80, key: k, hide: true, ph: '보여 줄 이름 (비워도 됩니다)' })];
    } else if (b.type === 'page') body = [this.text('pt-' + b.id, '문서 제목', b.title, (v) => { b.title = v; }, { max: 80, key: k, hide: true, ph: '문서 제목' }), h('div.inline', null, btn(b.text ? '문서 고치기' : '문서 쓰기', { class: 'small', onclick: () => this.pageBox(b) }, 'pen'), b.text && h('span.dim', null, `${b.text.length.toLocaleString('ko')}자`))];
    else if (b.type === 'file') body = [h('p.fname', null, b.name, h('small', null, sizeText(b.size)))];
    else if (b.type === 'tasks') body = this.taskRows(n, b);
    else if (b.type === 'quiz') body = [this.text('q-' + b.id, '문제', b.q, (v) => { b.q = v; }, { max: 300, area: true, key: k, hide: true, ph: '예: 비밀번호를 받으면 가장 먼저 할 일은?' }), h('div.opts', { role: 'radiogroup', 'aria-label': '정답 고르기' }, b.options.map((o, j) => h('div', null, h('input', { type: 'radio', name: 'ans-' + b.id, checked: b.answer === j, 'aria-label': `${j + 1}번이 정답`, title: '정답', onchange: () => this.change(() => { b.answer = j; }, { typing: true }) }), this.text(`o-${b.id}-${j}`, `보기 ${j + 1}`, o, (v) => { b.options[j] = v; }, { max: 160, key: k + j, hide: true, ph: `보기 ${j + 1}` }), b.options.length > 2 && iconBtn('x', '보기 지우기', { onclick: () => this.change(() => { b.options.splice(j, 1); if (b.answer === j) b.answer = 0; else if (b.answer > j) b.answer--; }) })))), b.options.length < MAX.options && btn('보기 더하기', { class: 'small', onclick: () => this.change(() => { b.options.push(''); }) }, 'plus'), this.text('y-' + b.id, '풀이', b.why, (v) => { b.why = v; }, { max: 600, area: true, key: k + 'y', hide: true, ph: '맞혔을 때 보여 줄 풀이' })];
    return h('div.block', { 'data-block': b.id }, h('div.bh', null, icon(b.type === 'link' ? (isVideo(b.url) ? 'video' : 'link') : b.type, 18), h('b', null, BLOCKS[b.type]), h('span.sp'), i > 0 && iconBtn('up', '위로', { onclick: () => mv(-1) }), i < n.blocks.length - 1 && iconBtn('down', '아래로', { onclick: () => mv(1) }), iconBtn('trash', `${BLOCKS[b.type]} 지우기`, { onclick: () => { this.change(() => { n.blocks.splice(i, 1); }); toast(`${BLOCKS[b.type]}을(를) 지웠습니다.`, { label: '되돌리기', run: () => this.back() }); } })), h('div.bb', null, body));
  }
  taskRows(n, b) {
    const add = (at) => { if (b.tasks.length >= MAX.tasks) return toast('할 일은 한 묶음에 40개까지입니다.'); const t = { id: uid('t'), text: '', who: '', due: null }; this.change(() => { b.tasks.splice(at, 0, t); }); this.side.querySelector('#k-' + t.id)?.focus(); };
    return [b.tasks.map((t, i) => { const txt = this.text('k-' + t.id, '할 일', t.text, (v) => { t.text = v; }, { max: 200, key: 'k' + t.id, hide: true, ph: '할 일' }), due = h('input', { type: 'text', 'aria-label': '기한', maxlength: 6, placeholder: 'D+3', title: '시작일이 D-day. 사흘 뒤는 D+3', onchange: (e) => { const v = e.target.value.trim(), d = parseDue(v); if (v && d == null) toast('기한은 D-3, D-day, D+7 처럼 적습니다.'); this.change(() => { t.due = v ? d : null; }, { typing: true }); e.target.value = dueLabel(t.due); } }); due.value = dueLabel(t.due);
      txt.addEventListener('keydown', (e) => { if (e.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); add(i + 1); } else if (e.key === 'Backspace' && !txt.value && b.tasks.length > 1) { e.preventDefault(); this.change(() => { b.tasks.splice(i, 1); }); this.side.querySelector('#k-' + b.tasks[Math.max(0, i - 1)].id)?.focus(); } });
      return h('div.task', null, txt, h('div', null, this.text('kw-' + t.id, '담당', t.who, (v) => { t.who = v; }, { max: 30, key: 'w' + t.id, hide: true, ph: '담당' }), due, iconBtn('x', '할 일 지우기', { onclick: () => this.change(() => { b.tasks.splice(i, 1); }) }))); }), btn('할 일 더하기', { class: 'small', onclick: () => add(b.tasks.length) }, 'plus')];
  }
  pageBox(b) {
    const view = h('div.rich.paper'), ta = h('textarea', { maxlength: 60000, 'aria-label': '문서 내용', placeholder: '# 큰 제목\n본문을 적습니다. **굵게** 쓸 수 있습니다.\n\n- 목록\n1. 차례' }), draw = () => put(view, ta.value.trim() ? rich(ta.value) : h('p.dim', null, '쓴 내용이 여기에 보입니다.')); ta.value = b.text; draw();
    ta.addEventListener('input', () => { this.change(() => { b.text = ta.value; }, { key: 'pg' + b.id, typing: true }); clearTimeout(this.pv); this.pv = setTimeout(draw, 120); });
    const d = modal(b.title || '문서', h('div.write', null, h('div', null, marks(ta), ta), view), [btn('읽는 모습 보기', { class: 'ghost', onclick: () => openPage(b) }), btn('다 썼습니다', { class: 'main', onclick: () => d.close() })], { wide: true }); d.classList.add('writing'); d.addEventListener('close', () => this.drawSide()); ta.focus();
  }
}
function grow(t) { t.style.setProperty('height', 'auto'); t.style.setProperty('height', Math.min(420, t.scrollHeight + 4) + 'px'); }
// 글 꾸미기 단추: 고른 줄 앞에 기호를 붙이거나 고른 글을 감싼다
function marks(ta) {
  const lines = (f) => () => { const a = ta.value.lastIndexOf('\n', ta.selectionStart - 1) + 1, z = ta.selectionEnd, e = ta.value.indexOf('\n', z) < 0 ? ta.value.length : ta.value.indexOf('\n', z); put2(a, e, ta.value.slice(a, e).split('\n').map((l, i) => f(l.replace(/^(#{1,3}|[-*•]|\d+[.)])\s+/, ''), i)).join('\n')); };
  const put2 = (a, e, t) => { ta.setRangeText(t, a, e, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true })); ta.focus(); };
  const m = (name, tip, fn) => h('button', { type: 'button', title: tip, onmousedown: (e) => e.preventDefault(), onclick: fn }, name);
  return h('div.marks', null, m('제목', '제목으로', lines((l) => '# ' + l)), m('굵게', '고른 글 굵게', () => { const [a, e] = [ta.selectionStart, ta.selectionEnd]; put2(a, e, `**${ta.value.slice(a, e) || '굵은 글'}**`); }), m('목록', '점 목록', lines((l) => '- ' + l)), m('번호', '번호 목록', lines((l, i) => `${i + 1}. ${l}`)));
}
