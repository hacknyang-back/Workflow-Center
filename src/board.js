// 흐름을 그리는 판. 칸과 선을 놓고, 끌고, 확대하고, 점이 선을 따라 움직이게 한다. 문서를 직접 고치지 않고 무엇을 했는지 알려 주기만 한다.
import { h, s, put, icon, pathIcon } from './dom.js';
import { blockName, kindName, GRID, isVideo } from './model.js';
import { ICONS } from './icons.js';
import { sizeOf, textWidth } from './size.js';
import { routeAll, pathOf, labelSpots, arrowAt, lengthOf, along } from './lines.js';
import { boundsOf } from './layout.js';
import { hexPath } from './paint.js';
import { Mini } from './mini.js';
import { FOLD, inside } from './fold.js';
import { t } from './i18n.js';

const snap = (v) => Math.round(v / GRID) * GRID;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const MANY = 300; // 칸이 이보다 많으면 화면 밖의 칸은 속을 그리지 않는다
const TINY = 0.2; // 그때 이보다 작게 보면 글자를 읽을 수 없어 색만 칠한다

export class Board {
  // on: tap(id, event), open(id), blank(), pickEdge(id), pickArea(id), fold(areaId), move(ids, dx, dy, areaId), connect(from, to, point), next(from), create(point), resize(areaId, w, h), marquee(ids)
  constructor(host, { edit = false, on = {}, badge = null, map = true } = {}) {
    this.host = host; this.edit = edit; this.on = on; this.badge = badge; this.cam = { x: 0, y: 0, z: 1 }; this.sel = { nodes: new Set(), edge: null, area: null }; this.marks = null; this.notes = new Map(); this.ptrs = new Map(); this.act = null; this.els = new Map(); this.eels = new Map();
    this.areas = h('div.areas'); this.svg = s('svg', { class: 'lines', width: 1, height: 1, 'aria-hidden': 'true' }); this.labels = h('div.labels'); this.nodes = h('div.nodes');
    this.dot = h('div.dot', { hidden: true }); this.world = h('div.world', null, this.areas, this.svg, this.nodes, this.labels, this.dot); this.box = h('div.marquee', { hidden: true });
    this.el = h('div.board', { class: edit ? 'editing' : '', role: 'group', 'aria-label': t('board.name') }, this.world, this.box); host.append(this.el);
    const L = (k, f, o) => this.el.addEventListener(k, f.bind(this), o);
    L('pointerdown', this.down); L('pointermove', this.move); L('pointerup', this.up); L('pointercancel', this.cancel); L('wheel', this.wheel, { passive: false }); L('click', this.click); L('keydown', this.key); L('focusin', this.focused);
    L('contextmenu', (e) => { if (e.pointerType !== 'mouse') e.preventDefault(); });
    if (map) this.mini = new Mini(this);
    this.ro = new ResizeObserver(() => this.resized()); this.ro.observe(this.el);
  }
  destroy() { this.ro.disconnect(); cancelAnimationFrame(this.raf); cancelAnimationFrame(this.trip); this.mini?.destroy(); this.el.remove(); }

  // ── 그리기 ──
  setDoc(doc) {
    this.doc = doc; this.byId = new Map(doc.nodes.map((n) => [n.id, n]));
    const old = this.kept || new Map(), keys = new Map(doc.nodes.map((n) => [n.id, JSON.stringify(n)]));
    this.sizes = new Map(doc.nodes.map((n) => { const was = old.get(n.id); return [n.id, was && was[0] === keys.get(n.id) ? was[2] : sizeOf(n)]; }));
    // 자리와 크기가 그대로면 선을 다시 긋지 않고, 내용이 그대로인 칸은 다시 그리지 않는다(글자를 치는 동안 가볍게)
    const shape = doc.nodes.map((n) => { const z = this.sizes.get(n.id); return [n.id, n.kind, n.x, n.y, z.w, z.h].join(); }).join(';') + '|' + doc.edges.map((e) => [e.id, e.from, e.to].join()).join(';'), fresh = shape !== this.shape;
    if (fresh) { this.routes = routeAll(doc, this.sizes); this.shape = shape; }
    const f = document.activeElement, keep = f && this.nodes.contains(f) ? f.closest('.nd')?.dataset.id : null; this.kept = new Map(); this.els.clear();
    const els = doc.nodes.map((n) => { const key = keys.get(n.id), was = old.get(n.id), el = !this.badge && was && was[0] === key ? was[1] : this.drawNode(n); this.kept.set(n.id, [key, el, this.sizes.get(n.id)]); this.els.set(n.id, el); return el; }), now = this.nodes.children;
    for (const n of doc.nodes) { const was = old.get(n.id)?.[1], el = this.els.get(n.id); if (was && was !== el && was.parentNode === this.nodes) was.replaceWith(el); } // 바뀐 칸만 그 자리에서 갈아 끼운다
    if (now.length !== els.length || els.some((el, i) => now[i] !== el)) { els.forEach((el, i) => { if (now[i] !== el) this.nodes.insertBefore(el, now[i] || null); }); while (now.length > els.length) this.nodes.lastChild.remove(); }
    const areas = JSON.stringify(doc.areas); if (areas !== this.areaKey) { this.areaKey = areas; this.drawAreas(); }
    const tags = doc.edges.map((e) => e.label).join('\n'); if (fresh || tags !== this.tagKey) { this.tagKey = tags; this.drawLines(); }
    this.paintSel(); this.paintMarks(); this.paintNotes(); this.cull(true); this.mini?.redraw();
    if (keep && this.els.has(keep)) this.els.get(keep).focus({ preventScroll: true });
  }
  drawNode(n) {
    const z = this.sizes.get(n.id), foot = n.blocks.length > 0 && this.foot(n), kids = [], fold = n.kind === 'fold', label = fold ? t('fold.label', { n: n.title || kindName('area'), c: n.count }) : `${kindName(n.kind)}: ${n.title || t('node.untitled')}${n.sub ? ', ' + n.sub : ''}`;
    if (n.kind === 'step') kids.push(h('div.top', null, h('span.tile', null, pathIcon(ICONS[n.icon][1], 22)), h('span.tx', null, z.lines.map((l) => h('b', { class: n.title ? '' : 'ph' }, l)), n.sub && h('small', null, n.sub))), foot);
    else if (fold) kids.push(h('div.top', null, h('span.tile', null, icon('unfold', 22)), h('span.tx', null, z.lines.map((l) => h('b', null, l)), h('small', null, t('fold.count', { n: n.count })))));
    else if (n.kind === 'branch') kids.push(s('svg', { class: 'hex', width: z.w, height: z.h, 'aria-hidden': 'true' }, s('path', { d: hexPath(z.w, z.h) })), h('span.tx', null, z.lines.map((l) => h('b', { class: n.title ? '' : 'ph' }, l))), foot);
    else kids.push(h('span.tx', null, z.lines.map((l) => (n.kind === 'note' ? h('span', null, l || '\u00a0') : h('b', null, l)))), foot && h('span.has', { title: t('board.has') }));
    const el = h('div.nd', { class: `k-${n.kind} c-${n.color}`, 'data-id': n.id, tabindex: '0', role: 'button', 'aria-label': label, 'aria-expanded': fold ? 'false' : null, style: { width: z.w + 'px', height: z.h + 'px' } }, kids, h('span.state', { hidden: true }));
    if (this.edit && n.kind !== 'note' && !fold) el.append(h('span.port', { title: t('board.port') }, icon('plus', 14)));
    this.place(el, n); return el;
  }
  foot(n) {
    const m = new Map(); for (const b of n.blocks) { const k = b.type === 'link' && isVideo(b.url) ? 'video' : b.type === 'file' && /\.(png|jpe?g|gif|webp)$/i.test(b.name) ? 'image' : b.type; m.set(k, (m.get(k) || 0) + (b.type === 'tasks' ? b.tasks.length : 1)); }
    const name = (k) => (k === 'video' || k === 'image' || k === 'link' ? t('foot.' + k) : blockName(k)), badge = this.badge?.(n);
    return h('span.ft', null, [...m].slice(0, 5).map(([k, c]) => h('span', { title: name(k), class: k === 'tasks' && badge?.done ? 'ok' : '' }, icon(k, 16), k === 'tasks' ? (badge ? `${badge.n}/${badge.of}` : c) : c > 1 ? c : m.size < 3 ? name(k) : null)));
  }
  place(el, n) { const z = this.sizes.get(n.id); el.style.setProperty('left', n.x - z.w / 2 + 'px'); el.style.setProperty('top', n.y - z.h / 2 + 'px'); }
  drawAreas() {
    this.aels = new Map(); put(this.areas, this.doc.areas.map((a) => {
      const name = a.title || kindName('area'), el = h('div.area', { class: 'c-' + a.color, 'data-area': a.id }, h('span.area-bar', null, h('span.area-name', { tabindex: this.edit ? '0' : null, role: this.edit ? 'button' : null }, name), this.on.fold && h('button.area-fold', { type: 'button', 'aria-expanded': 'true', 'aria-label': t('fold.close', { n: name }), title: t('fold.close', { n: name }) }, icon('fold', 16))), this.edit && h('span.grip', { title: t('board.grip') }));
      this.aels.set(a.id, el); this.placeArea(el, a); return el;
    }));
  }
  placeArea(el, a) { for (const [k, v] of [['left', a.x], ['top', a.y], ['width', a.w], ['height', a.h]]) el.style.setProperty(k, v + 'px'); }
  drawLines() {
    this.eels.clear(); const tags = [];
    put(this.svg, this.doc.edges.map((e) => {
      const g = s('g', { class: 'ln', 'data-edge': e.id }), o = { g, hit: this.edit ? s('path', { class: 'hit' }) : null, line: s('path', { class: 'line' }), tip: s('path', { class: 'tip', d: 'M1 0L-11 -6.5L-11 6.5Z' }) };
      g.append(...[o.hit, o.line, o.tip].filter(Boolean)); if (e.label) { o.tag = h('span.tag', { 'data-edge': e.id }, e.label); tags.push(o.tag); } this.eels.set(e.id, o); this.placeLine(e); return g;
    }));
    put(this.labels, tags); this.placeTags();
  }
  placeLine(e) {
    const o = this.eels.get(e.id), pts = this.routes.get(e.id), d = pathOf(pts), a = arrowAt(pts); o.hit?.setAttribute('d', d); o.line.setAttribute('d', d); o.tip.setAttribute('transform', `translate(${a.x} ${a.y}) rotate(${(a.a * 180) / Math.PI})`);
  }
  placeTags(only = null) {
    const named = this.doc.edges.filter((e) => e.label && (!only || only.has(e.id))); if (!named.length) return;
    const at = labelSpots(this.doc, this.sizes, this.routes, new Map(named.map((e) => [e.id, textWidth(e.label, 13) + 22]))); for (const [id, [x, y]] of at) { const el = this.eels.get(id).tag; el.style.setProperty('left', x + 'px'); el.style.setProperty('top', y + 'px'); }
  }
  setSel({ nodes = [], edge = null, area = null } = {}) { this.sel = { nodes: new Set(nodes), edge, area }; this.paintSel(); }
  paintSel() {
    for (const [id, el] of this.els) { const on = this.sel.nodes.has(id); el.classList.toggle('sel', on); el.classList.toggle('one', on && this.sel.nodes.size === 1); }
    for (const [id, o] of this.eels) { o.g.classList.toggle('sel', id === this.sel.edge); o.tag?.classList.toggle('sel', id === this.sel.edge); } for (const [id, el] of this.aels || []) el.classList.toggle('sel', id === this.sel.area);
  }
  // marks: { cur, done:Set, off:Set, ink:Set(선), offEdges:Set(선) }
  setMarks(m) { this.marks = m; this.paintMarks(); this.mini?.redraw(); }
  paintMarks() {
    const m = this.marks; if (!m) return;
    for (const [id, el] of this.els) { el.classList.toggle('cur', id === m.cur); if (id === m.cur) el.setAttribute('aria-current', 'step'); else el.removeAttribute('aria-current'); el.classList.toggle('done', m.done.has(id)); el.classList.toggle('off', m.off.has(id)); const st = el.querySelector('.state'); st.hidden = !m.done.has(id); if (!st.hidden && !st.firstChild) st.append(icon('check', 13)); }
    for (const e of this.doc.edges) { const o = this.eels.get(e.id), ink = m.ink.has(e.id), off = m.off.has(e.from) || m.off.has(e.to) || m.offEdges?.has(e.id); o.g.classList.toggle('ink', ink); o.g.classList.toggle('off', off); o.tag?.classList.toggle('ink', ink); o.tag?.classList.toggle('off', off); if (ink) this.svg.append(o.g); }
  }
  // 칸 위에 붙이는 짧은 글: Map(칸 id 에서 { cls, text })
  setNotes(m) { this.notes = m; this.paintNotes(); }
  setEdgeNotes(m) { for (const [id, o] of this.eels) for (const el of [o.g, o.tag]) if (el) for (const k of ['new', 'changed', 'gone']) el.classList.toggle('is-' + k, m.get(id) === k); }
  paintNotes() { for (const [id, el] of this.els) { const n = this.notes.get(id), old = el.querySelector('.say-tag'); el.classList.remove('is-new', 'is-gone', 'is-changed', 'is-stuck'); if (n) { el.classList.add(n.cls); if (old) old.textContent = n.text; else el.append(h('span.say-tag', null, n.text)); } else old?.remove(); } }

  // ── 보는 자리 ──
  apply() {
    const { x, y, z } = this.cam; this.world.style.setProperty('transform', `translate(${x}px,${y}px) scale(${z})`); const g = GRID * (z < 0.55 ? 2 : 1) * z * (z < 0.25 ? 2 : 1);
    this.el.style.setProperty('background-size', `${g}px ${g}px`); this.el.style.setProperty('background-position', `${x - g / 2}px ${y - g / 2}px`); this.el.classList.toggle('far', z < 0.5); this.el.classList.toggle('tiny', z < TINY && this.els.size >= MANY); this.cull(); this.mini?.frame(); this.on.zoom?.(z);
  }
  // 칸이 아주 많을 때 화면 밖의 칸은 속을 그리지 않는다. 칸 자체는 남아 있어 키보드로 갈 수 있다.
  cull(all = false) {
    if (this.els.size < MANY) { if (this.away) { for (const el of this.els.values()) el.classList.remove('away'); this.away = null; } return; }
    const r = this.size || [this.el.clientWidth, this.el.clientHeight], { x, y, z } = this.cam, m = 200, l = (-x - m) / z, tp = (-y - m) / z, rt = (r[0] - x + m) / z, b = (r[1] - y + m) / z, was = this.away || new Set(), now = new Set();
    for (const n of this.doc.nodes) { const out = n.x + 130 < l || n.x - 130 > rt || n.y + 90 < tp || n.y - 90 > b; if (out) now.add(n.id); if (all || out !== was.has(n.id)) this.els.get(n.id).classList.toggle('away', out); } this.away = now;
  }
  rect() { return this.el.getBoundingClientRect(); }
  toWorld(cx, cy) { const r = this.rect(); return [(cx - r.left - this.cam.x) / this.cam.z, (cy - r.top - this.cam.y) / this.cam.z]; }
  center() { const r = this.rect(); return this.toWorld(r.left + r.width / 2, r.top + r.height / 2); }
  zoomAt(k, cx, cy) { const r = this.rect(), px = (cx ?? r.left + r.width / 2) - r.left, py = (cy ?? r.top + r.height / 2) - r.top, z = clamp(this.cam.z * k, 0.04, 2.5), f = z / this.cam.z; this.stopGlide(); this.cam = { x: px - (px - this.cam.x) * f, y: py - (py - this.cam.y) * f, z }; this.touched = true; this.apply(); }
  bounds() { return boundsOf(this.doc, this.sizes, this.routes); }
  fitCam(max = 1.05) { const b = this.bounds(), r = this.rect(); if (!b || !r.width) return { x: r.width / 2, y: r.height / 2, z: 1 }; const pad = r.width < 700 ? 22 : 54, top = this.topGap?.() || 0, H = r.height - top, z = clamp(Math.min((r.width - pad * 2) / b.w, (H - pad * 2 - 20) / b.h), 0.04, max); return { z, x: r.width / 2 - (b.l + b.w / 2) * z, y: top + H / 2 - (b.t + b.h / 2) * z }; }
  fit(smooth = false) { this.touched = false; const c = this.fitCam(); if (smooth) return this.glide(c); this.stopGlide(); this.cam = c; this.apply(); return Promise.resolve(); }
  resized() { const r = this.rect(); if (!r.width || !this.doc) return; if (!this.size) { this.size = [r.width, r.height]; if (!this.touched) this.fit(); return; } if (this.size[0] === r.width && this.size[1] === r.height) return; const dx = (r.width - this.size[0]) / 2, dy = (r.height - this.size[1]) / 2; this.size = [r.width, r.height]; if (!this.touched) this.fit(); else { this.stopGlide(); this.cam = { ...this.cam, x: this.cam.x + dx, y: this.cam.y + dy }; this.apply(); if (this.keepId) this.reveal(this.keepId); } }
  // 가운데와 배율을 함께 옮긴다. 배율은 곱으로 바뀌어야 눈에 고르게 보인다.
  glide(to, ms = 380) {
    this.stopGlide(); const from = this.cam, t0 = performance.now(), r = this.rect(), W = r.width / 2, H = r.height / 2; if (calm() || !ms || document.hidden) { this.cam = to; this.apply(); return Promise.resolve(); }
    const mid = (c) => [(W - c.x) / c.z, (H - c.y) / c.z], [ax, ay] = mid(from), [bx, by] = mid(to), zoom = Math.abs(Math.log(to.z / from.z)) > 0.02;
    return new Promise((res) => {
      this.glided = res; const step = (now) => { const k = Math.min(1, (now - t0) / ms), e = k < 0.5 && ms > 500 ? 4 * k ** 3 : 1 - (ms > 500 ? (2 - 2 * k) ** 3 / 2 : (1 - k) ** 3), z = from.z * (to.z / from.z) ** e, q = zoom ? (1 / z - 1 / from.z) / (1 / to.z - 1 / from.z) : e; if (k < 1) this.cam = { z, x: W - (ax + (bx - ax) * q) * z, y: H - (ay + (by - ay) * q) * z }; else this.cam = to; this.apply(); if (k < 1) this.raf = requestAnimationFrame(step); else { this.raf = 0; this.glided = null; res(); } };
      this.raf = requestAnimationFrame(step);
    });
  }
  stopGlide() { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; const done = this.glided; this.glided = null; done?.(); }
  camAt(id, z) { const n = this.byId.get(id), r = this.rect(); return { z, x: r.width / 2 - n.x * z, y: r.height / 2 - n.y * z }; }
  // 칸이 화면 밖이거나 가장자리에 걸치면 안으로 들인다. centre 면 가운데로, 글자가 안 보일 만큼 작으면 키운다.
  reveal(id, { centre = false, min = 0 } = {}) {
    const n = this.byId.get(id); if (!n) return; this.keepId = id; const r = this.rect(), s0 = this.sizes.get(id), z = Math.max(this.cam.z, min), m = 40;
    let x = this.cam.x, y = this.cam.y; if (z !== this.cam.z || centre) ({ x, y } = this.camAt(id, z)); else { const l = (n.x - s0.w / 2) * z + x, tp = (n.y - s0.h / 2) * z + y, w = s0.w * z, hh = s0.h * z; if (l < m) x += m - l; else if (l + w > r.width - m) x -= l + w - r.width + m; if (tp < m) y += m - tp; else if (tp + hh > r.height - m) y -= tp + hh - r.height + m; }
    if (Math.abs(x - this.cam.x) + Math.abs(y - this.cam.y) > 1 || z !== this.cam.z) { this.touched = true; this.glide({ x, y, z }); }
  }
  // 점이 선을 따라 간다. 지나간 만큼 선이 칠해진다.
  travel(edgeId, ms = 620) {
    this.endTrip?.(); const pts = this.routes.get(edgeId), o = this.eels.get(edgeId); if (!pts || !o || calm() || document.hidden) return Promise.resolve();
    const L = lengthOf(pts), T = clamp(L * 1.5, 320, 1100) * (ms / 620), ink = s('path', { class: 'inkrun', d: pathOf(pts), pathLength: 1, 'stroke-dasharray': '1 1', 'stroke-dashoffset': 1 }), t0 = performance.now(); this.svg.append(ink); this.dot.hidden = false;
    return new Promise((res) => {
      const done = this.endTrip = () => { cancelAnimationFrame(this.trip); ink.remove(); this.dot.hidden = true; this.endTrip = null; res(); };
      const step = (now) => { const k = clamp((now - t0) / T, 0, 1), e = k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2, [x, y] = along(pts, L * e); this.dot.style.setProperty('transform', `translate(${x}px,${y}px)`); ink.setAttribute('stroke-dashoffset', 1 - e); if (k < 1) this.trip = requestAnimationFrame(step); else done(); }; step(t0);
    });
  }

  // ── 손으로 다루기 ──
  target(e) { const x = e.target.closest ? e.target : null; if (!x) return {}; return { port: x.closest('.port'), fold: x.closest('.area-fold') && x.closest('.area').dataset.area, node: x.closest('.nd')?.dataset.id, grip: x.closest('.grip') && x.closest('.area').dataset.area, area: x.closest('.area-name') && x.closest('.area').dataset.area, edge: x.closest('[data-edge]')?.dataset.edge }; }
  down(e) {
    if (e.button > 1) return; this.ptrs.set(e.pointerId, [e.clientX, e.clientY]); this.stopGlide(); try { this.el.setPointerCapture(e.pointerId); } catch { /* 흉내 낸 손짓 */ }
    if (this.ptrs.size === 2) { this.cancelAct(); const [a, b] = [...this.ptrs.values()]; this.act = { type: 'pinch', d: Math.hypot(a[0] - b[0], a[1] - b[1]), c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; return; }
    if (this.ptrs.size > 2) return;
    const x = this.target(e), at = [e.clientX, e.clientY], w = this.toWorld(...at), a = (this.act = { type: 'pan', at, last: at, t: x, moved: false, shift: e.shiftKey || e.ctrlKey || e.metaKey });
    if (e.button === 1) { e.preventDefault(); return; }
    if (!this.edit || x.fold) return;
    if (x.port) { a.type = 'wire'; a.from = x.node; }
    else if (x.node) { a.type = 'drag'; a.ids = this.sel.nodes.has(x.node) ? [...this.sel.nodes] : [x.node]; }
    else if (x.grip) { a.type = 'size'; const r = this.doc.areas.find((q) => q.id === x.grip); a.area = r; a.o = [r.w, r.h]; }
    else if (x.area) { a.type = 'drag'; a.areaId = x.area; const r = this.doc.areas.find((q) => q.id === x.area); a.ids = this.doc.nodes.filter((n) => inside(r, n)).map((n) => n.id); }
    else if (e.shiftKey && !x.edge) { a.type = 'marquee'; a.w = w; }
  }
  move(e) {
    if (!this.ptrs.has(e.pointerId)) return; this.ptrs.set(e.pointerId, [e.clientX, e.clientY]); const a = this.act; if (!a) return;
    if (a.type === 'pinch') { const [p, q] = [...this.ptrs.values()]; if (!q) return; const d = Math.hypot(p[0] - q[0], p[1] - q[1]), c = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; this.cam.x += c[0] - a.c[0]; this.cam.y += c[1] - a.c[1]; this.zoomAt(d / (a.d || 1), c[0], c[1]); a.d = d; a.c = c; return; }
    const dx = e.clientX - a.at[0], dy = e.clientY - a.at[1]; if (!a.moved) { if (Math.hypot(dx, dy) < (e.pointerType === 'touch' ? 9 : 4)) return; a.moved = true; this.startAct(a); }
    if (a.type === 'pan') { this.cam = { ...this.cam, x: this.cam.x + e.clientX - a.last[0], y: this.cam.y + e.clientY - a.last[1] }; this.touched = true; this.apply(); }
    else if (a.type === 'drag') this.shift(a, snap(a.first.x + dx / this.cam.z) - snap(a.first.x), snap(a.first.y + dy / this.cam.z) - snap(a.first.y));
    else if (a.type === 'wire') this.pullWire(a, e);
    else if (a.type === 'size') { a.area.w = Math.max(120, snap(a.o[0] + dx / this.cam.z)); a.area.h = Math.max(80, snap(a.o[1] + dy / this.cam.z)); this.placeArea(this.aels.get(a.area.id), a.area); }
    else if (a.type === 'marquee') { const r = this.rect(), x = Math.min(a.at[0], e.clientX), y = Math.min(a.at[1], e.clientY); for (const [k, v] of [['left', x - r.left], ['top', y - r.top], ['width', Math.abs(dx)], ['height', Math.abs(dy)]]) this.box.style.setProperty(k, v + 'px'); a.to = this.toWorld(e.clientX, e.clientY); }
    a.last = [e.clientX, e.clientY];
  }
  pullWire(a, e) {
    const [x, y] = this.toWorld(e.clientX, e.clientY), over = document.elementsFromPoint(e.clientX, e.clientY).map((q) => q.closest?.('.nd')).find((q) => q && this.nodes.contains(q)), id = over?.dataset.id, ok = id && id !== a.from && !over.matches('.k-note,.k-fold');
    if (a.over !== over) { a.over?.classList.remove('aim'); a.over = over; } if (ok) over.classList.add('aim'); a.to = ok ? id : null; a.pt = [x, y];
    const f = this.byId.get(a.from), fw = this.sizes.get(a.from).w / 2, m = (f.x + fw + x) / 2; a.wire.setAttribute('d', pathOf([[f.x + fw, f.y], [m, f.y], [m, y], [x, y]]));
  }
  startAct(a) {
    if (a.type === 'pan') this.el.classList.add('panning');
    if (a.type === 'drag') { const own = new Set(a.ids); a.nodes = this.doc.nodes.filter((n) => own.has(n.id)); a.from = a.nodes.map((n) => [n.x, n.y]); a.area = this.doc.areas.find((x) => x.id === a.areaId); a.ao = a.area && [a.area.x, a.area.y]; a.first = a.area ? { x: a.ao[0], y: a.ao[1] } : { ...this.byId.get(a.t.node) }; a.edges = new Set(this.doc.edges.filter((e) => own.has(e.from) || own.has(e.to)).map((e) => e.id)); a.dx = a.dy = 0; for (const n of a.nodes) this.els.get(n.id).classList.add('lift'); this.el.classList.add('dragging'); }
    if (a.type === 'wire') { a.wire = s('path', { class: 'wire' }); this.svg.append(a.wire); this.el.classList.add('wiring'); }
    if (a.type === 'marquee') this.box.hidden = false;
  }
  shift(a, dx, dy) {
    if (dx === a.dx && dy === a.dy) return; a.dx = dx; a.dy = dy; a.nodes.forEach((n, i) => { n.x = a.from[i][0] + dx; n.y = a.from[i][1] + dy; this.place(this.els.get(n.id), n); });
    if (a.area) { a.area.x = a.ao[0] + dx; a.area.y = a.ao[1] + dy; this.placeArea(this.aels.get(a.area.id), a.area); }
    this.shape = ''; this.routes = routeAll(this.doc, this.sizes, { only: a.edges, prev: this.routes }); for (const e of this.doc.edges) if (a.edges.has(e.id)) this.placeLine(e); this.placeTags(this.doc.nodes.length > MANY ? a.edges : null);
  }
  // 끌던 것을 원래대로 돌린다. 실제로 옮기는 일은 알림을 받은 쪽이 한다(되돌리기에 담기 위해).
  restore(a) { if (a.type === 'drag' && a.nodes) { a.nodes.forEach((n, i) => { [n.x, n.y] = a.from[i]; }); if (a.area) [a.area.x, a.area.y] = a.ao; } if (a.type === 'size') { [a.area.w, a.area.h] = a.o; } this.areaKey = ''; a.wire?.remove(); a.over?.classList.remove('aim'); this.box.hidden = true; this.box.style.setProperty('width', 0); this.el.classList.remove('panning', 'dragging', 'wiring'); for (const n of a.nodes || []) { this.els.get(n.id)?.classList.remove('lift'); if (this.els.has(n.id)) this.place(this.els.get(n.id), n); } }
  cancelAct() { const a = this.act; this.act = null; if (a && a.moved) { this.restore(a); if (a.type === 'drag' || a.type === 'size') this.setDoc(this.doc); } }
  cancel(e) { this.ptrs.delete(e.pointerId); this.cancelAct(); }
  up(e) {
    if (!this.ptrs.delete(e.pointerId)) return; const a = this.act; if (!a) return; if (a.type === 'pinch') { if (!this.ptrs.size) this.act = null; return; } this.act = null;
    if (!a.moved) return e.button === 0 && this.tap(a, e);
    if (a.type === 'drag') { const { dx, dy } = a; this.restore(a); if (dx || dy) this.on.move?.(a.ids, dx, dy, a.areaId); else this.setDoc(this.doc); }
    else if (a.type === 'size') { const { w, h: hh } = a.area; this.restore(a); this.on.resize?.(a.area.id, w, hh); }
    else if (a.type === 'wire') { this.restore(a); if (a.to) this.on.connect?.(a.from, a.to); else if (a.pt && !a.over) this.on.connect?.(a.from, null, a.pt.map(snap)); }
    else if (a.type === 'marquee') { this.restore(a); if (a.to) { const [l, r] = [a.w[0], a.to[0]].sort((x, y) => x - y), [tp, b] = [a.w[1], a.to[1]].sort((x, y) => x - y); this.on.marquee?.(this.doc.nodes.filter((n) => { const z = this.sizes.get(n.id); return n.x + z.w / 2 > l && n.x - z.w / 2 < r && n.y + z.h / 2 > tp && n.y - z.h / 2 < b; }).map((n) => n.id)); } }
    else this.restore(a);
  }
  tap(a, e) {
    const now = performance.now(), x = a.t, k = x.fold || x.node || x.edge || x.area || x.grip || '', twice = this.last && this.last.k === k && now - this.last.t < 380 && Math.hypot(e.clientX - this.last.x, e.clientY - this.last.y) < 12; this.last = twice ? null : { k, t: now, x: e.clientX, y: e.clientY };
    if (x.fold) return this.on.fold?.(x.fold);
    if (x.port && this.edit) return this.on.next?.(x.node);
    if (x.node) return this.press(x.node, twice, a.shift);
    if (x.area || x.grip) return this.on.pickArea?.(x.area || x.grip);
    if (x.edge) return this.on.pickEdge?.(x.edge);
    if (twice) return this.on.create?.(this.toWorld(e.clientX, e.clientY).map(snap)); this.on.blank?.();
  }
  press(id, open, add) { if (id.startsWith(FOLD) && (!this.edit || open)) return this.on.fold?.(id.slice(FOLD.length)); return open ? this.on.open?.(id) : this.on.tap?.(id, add); }
  // 화면 읽기 프로그램과 키보드는 누름만 보낸다
  click(e) { if (e.detail !== 0) return; const x = this.target(e); if (x.fold) this.on.fold?.(x.fold); else if (x.port) this.on.next?.(x.node); else if (x.node) this.press(x.node, false, false); }
  key(e) { const n = e.target.closest?.('.nd'), ar = e.target.closest?.('.area-name'); if ((n || ar) && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (ar) this.on.pickArea?.(ar.closest('.area').dataset.area); else this.press(n.dataset.id, true, false); } }
  focused(e) { const n = e.target.closest?.('.nd'); if (n && !this.ptrs.size && n.matches(':focus-visible')) this.reveal(n.dataset.id); }
  wheel(e) {
    e.preventDefault(); const u = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1, dx = e.deltaX * u, dy = e.deltaY * u;
    // 손가락으로 미는 판은 잘게 나뉜 값이 오고, 마우스 바퀴는 한 번에 크게 온다
    if (!e.ctrlKey && !e.metaKey && (e.shiftKey || dx !== 0 || (Math.abs(dy) < 40 && e.deltaMode === 0))) { this.stopGlide(); this.cam = { ...this.cam, x: this.cam.x - (e.shiftKey && !dx ? dy : dx), y: this.cam.y - (e.shiftKey && !dx ? 0 : dy) }; this.touched = true; return this.apply(); }
    this.zoomAt(Math.exp(-clamp(dy, -120, 120) * (e.ctrlKey && Math.abs(dy) < 40 ? 0.01 : 0.0018)), e.clientX, e.clientY);
  }
  overNode(cx, cy) { const el = document.elementsFromPoint(cx, cy).map((x) => x.closest?.('.nd')).find((x) => x && this.nodes.contains(x)); return el && !el.matches('.k-note,.k-fold') ? el.dataset.id : null; }
}
// 확대, 축소, 한눈에 보기 단추
export function zoomBar(board, extra = []) {
  const pct = h('span.pct', { 'aria-live': 'off' }, '100%'); board.on.zoom = (z) => { pct.textContent = Math.round(z * 100) + '%'; };
  const b = (ic, label, fn) => h('button.ibtn', { type: 'button', 'aria-label': label, title: label, onclick: fn }, icon(ic, 18));
  return h('div.zooms', null, extra, b('minus', t('zoom.out'), () => board.zoomAt(1 / 1.25)), pct, b('plus', t('zoom.in'), () => board.zoomAt(1.25)), b('fit', t('zoom.fit'), () => board.fit(true)));
}
