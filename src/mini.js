// 큰 흐름에서 지금 어디를 보고 있는지 알려 주는 작은 지도. 누르거나 끌면 그 자리로 간다.
import { h } from './dom.js';
import { COLORS } from './model.js';
import { t } from './i18n.js';
const W = 184, H = 124, PAD = 8;
export class Mini {
  constructor(board) {
    this.b = board; this.cv = h('canvas', { width: W * 2, height: H * 2 }); this.win = h('i'); this.el = h('div.mini', { hidden: true, 'aria-hidden': 'true', title: t('mini.tip') }, this.cv, this.win); board.host.append(this.el);
    const go = (e) => { if (!this.k) return; const r = this.cv.getBoundingClientRect(), v = board.rect(), x = (e.clientX - r.left - this.ox) / this.k, y = (e.clientY - r.top - this.oy) / this.k; board.stopGlide(); board.cam = { ...board.cam, x: v.width / 2 - x * board.cam.z, y: v.height / 2 - y * board.cam.z }; board.touched = true; board.apply(); };
    this.el.addEventListener('pointerdown', (e) => { this.on = true; try { this.el.setPointerCapture(e.pointerId); } catch { /* 흉내 낸 손짓 */ } go(e); }); this.el.addEventListener('pointermove', (e) => { if (this.on) go(e); }); for (const k of ['pointerup', 'pointercancel']) this.el.addEventListener(k, () => { this.on = false; });
  }
  destroy() { cancelAnimationFrame(this.raf); this.el.remove(); }
  redraw() { this.stale = true; this.frame(); }
  // 한 번 그릴 때마다가 아니라 화면이 바뀔 때 한 번만 그린다
  frame() { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.draw(); }); }
  draw() {
    const b = this.b; if (!b.doc || !b.routes) return; if (this.stale) { this.box = b.bounds(); }
    const box = this.box, v = b.rect(), z = b.cam.z; if (!box || !v.width) { this.el.hidden = true; return; }
    // 작은 흐름이거나, 다 보이거나, 화면이 좁으면 숨긴다. 끄는 동안에는 그대로 둔다
    const need = b.doc.nodes.length >= 12 && v.width >= 620 && v.height >= 380 && (box.w * z > v.width + 8 || box.h * z > v.height + 8); if (!need && !this.on) { this.el.hidden = true; return; } this.el.hidden = false;
    if (this.stale) {
      this.stale = false; const k = this.k = Math.min((W - PAD * 2) / box.w, (H - PAD * 2) / box.h); this.ox = (W - box.w * k) / 2 - box.l * k; this.oy = (H - box.h * k) / 2 - box.t * k;
      const c = this.cv.getContext('2d'), css = getComputedStyle(b.el), m = b.marks; c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, W, H); c.strokeStyle = css.getPropertyValue('--line'); c.globalAlpha = 0.55; c.lineWidth = 1; c.beginPath();
      for (const pts of b.routes.values()) pts.forEach(([x, y], i) => (i ? c.lineTo(x * k + this.ox, y * k + this.oy) : c.moveTo(x * k + this.ox, y * k + this.oy))); c.stroke();
      for (const n of b.doc.nodes) { const s = b.sizes.get(n.id), w = Math.max(2.5, s.w * k), hh = Math.max(2, s.h * k); c.globalAlpha = m?.off.has(n.id) ? 0.25 : 1; c.fillStyle = n.kind === 'note' ? css.getPropertyValue('--note') : n.kind === 'start' || n.kind === 'end' ? css.getPropertyValue('--ink') : COLORS[n.color]; c.fillRect(n.x * k + this.ox - w / 2, n.y * k + this.oy - hh / 2, w, hh); if (m && n.id === m.cur) { c.strokeStyle = css.getPropertyValue('--ink'); c.lineWidth = 1.5; c.strokeRect(n.x * k + this.ox - w / 2 - 2, n.y * k + this.oy - hh / 2 - 2, w + 4, hh + 4); } }
      c.globalAlpha = 1;
    }
    const k = this.k, l = Math.max(0, (-b.cam.x / z) * k + this.ox), tp = Math.max(0, (-b.cam.y / z) * k + this.oy), r = Math.min(W, ((v.width - b.cam.x) / z) * k + this.ox), bt = Math.min(H, ((v.height - b.cam.y) / z) * k + this.oy);
    for (const [p, q] of [['left', l], ['top', tp], ['width', Math.max(4, r - l)], ['height', Math.max(4, bt - tp)]]) this.win.style.setProperty(p, q + 'px');
  }
}
