// 흐름을 그림 한 장으로 그린다. 목록의 작은 그림과 PNG 저장에 쓴다.
import { COLORS } from './model.js';
import { ICONS } from './icons.js';
import { sizeOf, textWidth, TILE } from './size.js';
import { routeAll, pathOf, labelSpots, arrowAt } from './lines.js';
import { boundsOf } from './layout.js';
import { t } from './i18n.js';

const LIGHT = { bg: '#f1f4f2', ink: '#17231f', soft: '#5d6c66', line: '#8b9b95', card: '#ffffff', edge: '#cbd5d0', note: '#fff3c4', onInk: '#fff' };
const DARK = { bg: '#111715', ink: '#e7eeeb', soft: '#a5b3ad', line: '#73857e', card: '#1a2320', edge: '#42514b', note: '#473f1f', onInk: '#14201c' };
let LOOK = LIGHT; // 그림으로 저장하고 종이로 뽑을 때는 늘 밝게 그린다
const FONT = '"HN Guide Text","Malgun Gothic",sans-serif';
const box = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
export const hexPath = (w, h) => `M18 1H${w - 18}L${w - 1} ${h / 2}L${w - 18} ${h - 1}H18L1 ${h / 2}Z`;
export function paintFlow(c, doc, { small = false } = {}) {
  const sizes = new Map(doc.nodes.map((n) => [n.id, sizeOf(n)])), routes = routeAll(doc, sizes);
  c.textBaseline = 'middle'; c.lineJoin = c.lineCap = 'round';
  for (const a of doc.areas) { const col = COLORS[a.color]; c.globalAlpha = 0.09; c.fillStyle = col; box(c, a.x, a.y, a.w, a.h, 10); c.fill(); c.globalAlpha = 0.5; c.strokeStyle = col; c.lineWidth = small ? 3 : 1.5; c.stroke(); c.globalAlpha = 1; c.fillStyle = col; c.font = `700 14px ${FONT}`; c.textAlign = 'left'; if (!small) c.fillText(a.title, a.x + 14, a.y + 19); }
  for (const pts of routes.values()) { c.strokeStyle = LOOK.line; c.lineWidth = small ? 6 : 3; c.stroke(new Path2D(pathOf(pts))); const q = arrowAt(pts); c.save(); c.translate(q.x, q.y); c.rotate(q.a); c.fillStyle = LOOK.line; c.beginPath(); c.moveTo(0, 0); const k = small ? 17 : 11; c.lineTo(-k, -k * 0.55); c.lineTo(-k, k * 0.55); c.fill(); c.restore(); }
  for (const n of doc.nodes) {
    const s = sizes.get(n.id), col = COLORS[n.color], x = n.x - s.w / 2, y = n.y - s.h / 2; c.save(); c.translate(x, y); c.textAlign = 'center';
    if (n.kind === 'note') { c.fillStyle = LOOK.note; box(c, 0, 0, s.w, s.h, 3); c.fill(); c.fillStyle = LOOK.ink; c.textAlign = 'left'; c.font = `400 14px ${FONT}`; if (small) bars(c, s, 12, LOOK.soft); else s.lines.forEach((x, i) => c.fillText(x, 12, 23 + i * 21)); }
    else if (n.kind === 'start' || n.kind === 'end') { c.fillStyle = n.kind === 'start' ? LOOK.ink : LOOK.card; box(c, 1, 1, s.w - 2, s.h - 2, s.h / 2); c.fill(); c.strokeStyle = LOOK.ink; c.lineWidth = n.kind === 'end' ? 3.5 : 1.5; c.stroke(); c.fillStyle = n.kind === 'start' ? LOOK.onInk : LOOK.ink; c.font = `700 15px ${FONT}`; if (!small) c.fillText(s.lines[0], s.w / 2, s.h / 2 + 1); }
    else if (n.kind === 'branch') { const p = new Path2D(hexPath(s.w, s.h)); c.fillStyle = LOOK.card; c.fill(p); c.globalAlpha = 0.12; c.fillStyle = col; c.fill(p); c.globalAlpha = 1; c.strokeStyle = col; c.lineWidth = small ? 5 : 2; c.stroke(p); c.fillStyle = LOOK.ink; c.font = `700 15.5px ${FONT}`; if (small) { c.globalAlpha = 0.6; c.fillRect(s.w / 2 - 50, s.h / 2 - 5, 100, 11); } else s.lines.forEach((x, i) => c.fillText(x, s.w / 2, (n.blocks.length ? s.h - 22 : s.h) / 2 + (i - (s.lines.length - 1) / 2) * 21 + 1)); if (!small && n.blocks.length) { c.fillStyle = LOOK.soft; c.font = `400 12.5px ${FONT}`; c.fillText(cut(c, summary(n), s.w - 60), s.w / 2, s.h - 17); } }
    else {
      c.fillStyle = LOOK.card; box(c, 0.75, 0.75, s.w - 1.5, s.h - 1.5, 7); c.fill(); c.strokeStyle = LOOK.edge; c.lineWidth = small ? 3 : 1.5; c.stroke();
      c.fillStyle = col; box(c, 12, 12, TILE, TILE, 6); c.fill(); if (!small) { c.save(); c.translate(19, 19); c.scale(22 / 24, 22 / 24); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(new Path2D(ICONS[n.icon][1])); c.restore(); }
      c.textAlign = 'left'; if (small) { c.fillStyle = LOOK.ink; c.globalAlpha = 0.62; c.fillRect(62, 17, Math.min(150, textWidth(n.title, 11) + 16), 12); c.globalAlpha = 0.28; c.fillRect(62, 37, 70, 9); if (n.blocks.length) c.fillRect(14, s.h - 24, 110, 9); c.restore(); continue; } const th = s.lines.length * 20 + (n.sub ? 18 : 0), y0 = 12 + Math.max(TILE, th) / 2 - th / 2; c.fillStyle = LOOK.ink; c.font = `700 15.5px ${FONT}`; s.lines.forEach((x, i) => c.fillText(x, 60, y0 + 10 + i * 20)); if (n.sub) { c.fillStyle = LOOK.soft; c.font = `400 13px ${FONT}`; c.fillText(n.sub, 60, y0 + s.lines.length * 20 + 9); }
      if (n.blocks.length && !small) { c.fillStyle = LOOK.soft; c.font = `400 12.5px ${FONT}`; c.fillText(cut(c, summary(n), s.w - 26), 13, s.h - 18); }
    }
    c.restore();
  }
  const wide = new Map(doc.edges.filter((e) => e.label && !small).map((e) => [e.id, textWidth(e.label, 13) + 22])), spots = labelSpots(doc, sizes, routes, wide);
  for (const e of doc.edges) if (spots.has(e.id)) { c.font = `600 13px ${FONT}`; const w = wide.get(e.id), [x, y] = spots.get(e.id); c.fillStyle = LOOK.card; box(c, x - w / 2, y - 12, w, 24, 12); c.fill(); c.strokeStyle = LOOK.line; c.lineWidth = 1.5; c.stroke(); c.fillStyle = LOOK.ink; c.textAlign = 'center'; c.fillText(e.label, x, y + 1); }
  return boundsOf(doc, sizes, routes);
}
const bars = (c, s, p, col) => { c.globalAlpha = 0.35; c.fillStyle = col; for (let y = 16; y < s.h - 14; y += 21) c.fillRect(p, y, s.w - p * 2, 7); c.globalAlpha = 1; };
// 칸보다 길면 끝을 줄인다
const cut = (c, text, w) => { if (c.measureText(text).width <= w) return text; let s = text; while (s && c.measureText(s + '…').width > w) s = s.slice(0, -1); return s.trimEnd() + '…'; };
export function summary(n) { const m = new Map(); for (const b of n.blocks) m.set(b.type, (m.get(b.type) || 0) + (b.type === 'tasks' ? b.tasks.length : 1)); return [...m].map(([k, c]) => (k === 'text' ? t('block.text') : `${t(k === 'link' ? 'foot.link' : 'block.' + k)} ${c}`)).join(', '); }
export function thumb(cv, doc, W, H, { light = false, max = 0.8 } = {}) {
  LOOK = !light && document.documentElement.dataset.theme === 'dark' ? DARK : LIGHT;
  const dpr = Math.min(2, self.devicePixelRatio || 1), c = cv.getContext('2d'); cv.width = W * dpr; cv.height = H * dpr;
  const sizes = new Map(doc.nodes.map((n) => [n.id, sizeOf(n)])), b = boundsOf(doc, sizes); if (!b) return;
  const z = Math.min((W - 28) / (b.w + 60), (H - 28) / (b.h + 60), max); c.setTransform(dpr * z, 0, 0, dpr * z, dpr * (W / 2 - (b.l + b.w / 2) * z), dpr * (H / 2 - (b.t + b.h / 2) * z)); paintFlow(c, doc, { small: z < 0.42 }); LOOK = LIGHT;
}
export async function toPng(doc) {
  await document.fonts.load('700 15px "HN Guide Text"', '가').catch(() => {}); const sizes = new Map(doc.nodes.map((n) => [n.id, sizeOf(n)])), b = boundsOf(doc, sizes, routeAll(doc, sizes)); if (!b) return null;
  const pad = 40, head = 64, w = b.w + pad * 2, H = b.h + pad * 2 + head, z = Math.min(2, 8000 / w, 8000 / H), cv = document.createElement('canvas'), c = cv.getContext('2d'); cv.width = Math.ceil(w * z); cv.height = Math.ceil(H * z);
  c.scale(z, z); c.fillStyle = LOOK.bg; c.fillRect(0, 0, w, H); c.fillStyle = LOOK.ink; c.font = `700 24px ${FONT}`; c.textBaseline = 'middle'; c.fillText(doc.title, pad, pad + 14); c.translate(pad - b.l, pad + head - b.t); paintFlow(c, doc); return new Promise((r) => cv.toBlob(r, 'image/png'));
}
