// 칸 사이의 선을 노선도처럼 가로와 세로로만 잇는다. 여러 길을 만들어 보고 칸을 가장 덜 지나는 짧은 길을 고른다.
const PAD = 26, NEAR = 9, ten = (v) => Math.round(v / 10) * 10;
export const rectOf = (n, s) => ({ l: n.x - s.w / 2, r: n.x + s.w / 2, t: n.y - s.h / 2, b: n.y + s.h / 2, x: n.x, y: n.y });
const crosses = (p, q, r, g) => Math.max(p[0], q[0]) > r.l - g && Math.min(p[0], q[0]) < r.r + g && Math.max(p[1], q[1]) > r.t - g && Math.min(p[1], q[1]) < r.b + g;
function clean(pts) {
  const o = [];
  for (const p of pts) { const a = o[o.length - 1], b = o[o.length - 2]; if (a && a[0] === p[0] && a[1] === p[1]) continue; if (a && b && ((a[0] === b[0] && p[0] === a[0]) || (a[1] === b[1] && p[1] === a[1]))) o[o.length - 1] = p; else o.push(p); }
  return o;
}
function candidates(a, b, box, many, into) {
  const out = [], add = (cost, ...pts) => out.push([cost, clean(pts)]), xs = many ? [a.r + PAD, b.l - PAD, (a.r + b.l) / 2] : into ? [b.l - PAD, (a.r + b.l) / 2, a.r + PAD] : [(a.r + b.l) / 2, a.r + PAD, b.l - PAD];
  if (b.l - a.r >= 24) { if (Math.abs(a.y - b.y) < 1) add(0, [a.r, a.y], [b.l, b.y]); else xs.forEach((x, i) => { x = Math.round(x); add(i * 3, [a.r, a.y], [x, a.y], [x, b.y], [b.l, b.y]); }); }
  const lanes = new Set(); for (const r of box) for (const k of [0, 16, 32]) { lanes.add(Math.round(r.b + PAD + k)); lanes.add(Math.round(r.t - PAD - k)); }
  for (const y of lanes) {
    add(4, [a.r, a.y], [a.r + PAD, a.y], [a.r + PAD, y], [b.l - PAD, y], [b.l - PAD, b.y], [b.l, b.y]);
    if (y > a.b + 10 && y > b.b + 10) add(130, [a.x, a.b], [a.x, y], [b.x, y], [b.x, b.b]);
    if (y < a.t - 10 && y < b.t - 10) add(150, [a.x, a.t], [a.x, y], [b.x, y], [b.x, b.t]);
  }
  const side = many ? 0 : 60; // 갈림길이 아닌 칸은 되도록 오른쪽으로 나간다
  if (b.t - a.b >= 24) for (const y of [ten((a.b + b.t) / 2), b.t - PAD, a.b + PAD]) if (y > a.b && y < b.t) add(side, [a.x, a.b], [a.x, y], [b.x, y], [b.x, b.t]);
  if (a.t - b.b >= 24) for (const y of [ten((b.b + a.t) / 2), a.t - PAD, b.b + PAD]) if (y > b.b && y < a.t) add(side + 10, [a.x, a.t], [a.x, y], [b.x, y], [b.x, b.b]);
  if (b.y > a.b + 16 && b.l > a.x + 16) add(side, [a.x, a.b], [a.x, b.y], [b.l, b.y]);
  if (b.y < a.t - 16 && b.l > a.x + 16) add(side + 4, [a.x, a.t], [a.x, b.y], [b.l, b.y]);
  if (b.x > a.r + 16 && b.t > a.y + 16) add(40, [a.r, a.y], [b.x, a.y], [b.x, b.t]);
  if (b.x > a.r + 16 && b.b < a.y - 16) add(44, [a.r, a.y], [b.x, a.y], [b.x, b.b]);
  return out;
}
const segs = (pts) => pts.slice(1).map((q, i) => [pts[i], q]);
function overlap([p, q], [s, t]) {
  const v = p[0] === q[0]; if (v !== (s[0] === t[0])) return 0; const k = v ? 1 : 0; if (Math.abs(p[1 - k] - s[1 - k]) > 10) return 0;
  return Math.max(0, Math.min(Math.max(p[k], q[k]), Math.max(s[k], t[k])) - Math.max(Math.min(p[k], q[k]), Math.min(s[k], t[k])));
}
// 칸을 바둑판에 나누어 담아 두고, 가까이 있는 것만 꺼낸다. 칸이 1,000개여도 선마다 모두 훑지 않는다.
const CELL = 240;
class Near {
  constructor(items) { this.map = new Map(); this.turn = 0; for (const [id, r] of items) { const o = { id, r, seen: 0 }; for (let x = Math.floor((r.l - 40) / CELL); x <= (r.r + 40) / CELL; x++) for (let y = Math.floor((r.t - 40) / CELL); y <= (r.b + 40) / CELL; y++) { const k = x * 1e5 + y, l = this.map.get(k); if (l) l.push(o); else this.map.set(k, [o]); } } }
  each(x0, y0, x1, y1, fn) { const turn = ++this.turn; for (let x = Math.floor(x0 / CELL); x <= x1 / CELL; x++) for (let y = Math.floor(y0 / CELL); y <= y1 / CELL; y++) for (const o of this.map.get(x * 1e5 + y) || []) if (o.seen !== turn) { o.seen = turn; if (fn(o.id, o.r) === false) return; } }
}
// 이미 그은 선을 가로와 세로로 나누고 10 칸 간격으로 담는다. 겹쳐 보일 만큼 가까운 것만 견준다.
class Drawn {
  constructor() { this.map = new Map(); }
  key([p, q]) { const v = p[0] === q[0]; return [v ? 1 : 0, Math.floor((v ? p[0] : p[1]) / 10)]; }
  add(e, list) { for (const sg of list) { const [v, k] = this.key(sg), at = k * 2 + v, l = this.map.get(at); if (l) l.push([e, sg]); else this.map.set(at, [[e, sg]]); } }
  each(sg, fn) { const [v, k] = this.key(sg); for (let i = k - 1; i <= k + 1; i++) for (const [e, x] of this.map.get(i * 2 + v) || []) fn(e, x); }
}
// 칸을 아무리 겹쳐 놓은 파일이라도 견주는 일이 이만큼을 넘으면 남은 선은 곧게 긋는다.
// 칸 1,000개를 한 줄이나 두 줄로 놓은 흐름이 2,000만에서 6,400만쯤이고, 일부러 겹친 것은 3억이 넘는다
const WORK = 8e7;
// only 를 주면 그 선만 다시 긋고 나머지는 prev 를 그대로 쓴다(끌고 있을 때)
export function routeAll(doc, sizes, { only = null, prev = null } = {}) {
  const rects = new Map(doc.nodes.map((n) => [n.id, rectOf(n, sizes.get(n.id))])), all = [...rects], out = new Map(), nOut = {}, nIn = {}, kind = new Map(doc.nodes.map((n) => [n.id, n.kind]));
  for (const e of doc.edges) { nOut[e.from] = (nOut[e.from] || 0) + 1; nIn[e.to] = (nIn[e.to] || 0) + 1; }
  const used = new Drawn(), near = new Near(all), dist = (e) => Math.abs(rects.get(e.from).x - rects.get(e.to).x) + Math.abs(rects.get(e.from).y - rects.get(e.to).y);
  let work = 0; if (only) for (const e of doc.edges) if (!only.has(e.id) && prev.has(e.id)) { out.set(e.id, prev.get(e.id)); used.add(e, segs(prev.get(e.id))); }
  for (const e of doc.edges.filter((x) => !out.has(x.id)).sort((x, y) => dist(x) - dist(y))) {
    const a = rects.get(e.from), b = rects.get(e.to); if (work > WORK) { out.set(e.id, [[a.r, a.y], [b.l, b.y]]); continue; } const x0 = Math.min(a.l, b.l) - 60, x1 = Math.max(a.r, b.r) + 60, y0 = Math.min(a.t, b.t) - 60, y1 = Math.max(a.b, b.b) + 60;
    let box = all.map(([, r]) => r).filter((r) => r.r > x0 && r.l < x1 && r.b > y0 && r.t < y1);
    if (box.length > 14) { const edge = [a, b, [...box].sort((p, q) => q.b - p.b)[0], [...box].sort((p, q) => p.t - q.t)[0]]; box = [...new Set([...edge, ...box.sort((p, q) => Math.abs(p.y - a.y) - Math.abs(q.y - a.y)).slice(0, 10)])]; }
    let best = null, low = Infinity;
    for (const [cost, pts] of candidates(a, b, box, nOut[e.from] > 1 || kind.get(e.from) === 'branch', nIn[e.to] > 1)) {
      const ss = segs(pts); let c = cost + (pts.length - 2) * 34; for (const [p, q] of ss) c += Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]);
      if (c >= low) continue;
      for (const [p, q] of ss) { near.each(Math.min(p[0], q[0]) - NEAR, Math.min(p[1], q[1]) - NEAR, Math.max(p[0], q[0]) + NEAR, Math.max(p[1], q[1]) + NEAR, (id, r) => { work++; if (crosses(p, q, r, id === e.from || id === e.to ? -3 : NEAR)) c += 1500; return c < low; }); if (c >= low) break; }
      if (c >= low) continue;
      for (const sg of ss) used.each(sg, (u, x) => { work++; if (u.from !== e.from && u.to !== e.to) { const o = overlap(sg, x); if (o > 6) c += 60 + o * 3; } });
      if (c < low) { low = c; best = pts; }
    }
    best = best || [[a.r, a.y], [b.l, b.y]]; out.set(e.id, best); used.add(e, segs(best));
  }
  return out;
}
export function pathOf(line, R = 14) {
  const pts = clean(line); if (pts.length < 2) return `M${line[0][0]} ${line[0][1]}`;
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) { const [p, q, r] = [pts[i - 1], pts[i], pts[i + 1]], u = Math.hypot(q[0] - p[0], q[1] - p[1]), v = Math.hypot(r[0] - q[0], r[1] - q[1]), k = Math.min(R, u / 2, v / 2); d += `L${q[0] - ((q[0] - p[0]) / u) * k} ${q[1] - ((q[1] - p[1]) / u) * k}Q${q[0]} ${q[1]} ${q[0] + ((r[0] - q[0]) / v) * k} ${q[1] + ((r[1] - q[1]) / v) * k}`; }
  const z = pts[pts.length - 1]; return d + `L${z[0]} ${z[1]}`;
}
export const lengthOf = (pts) => segs(pts).reduce((n, [p, q]) => n + Math.hypot(q[0] - p[0], q[1] - p[1]), 0);
export function along(pts, d) { for (const [p, q] of segs(pts)) { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d <= l) return [p[0] + ((q[0] - p[0]) * d) / (l || 1), p[1] + ((q[1] - p[1]) * d) / (l || 1)]; d -= l; } return pts[pts.length - 1]; }
// 이름표 자리: 다른 갈래와 함께 쓰는 줄기, 다른 이름표, 칸을 피해 갈라진 곳 가까이에 둔다. widths: 선 id 에서 이름표 너비로
export function labelSpots(doc, sizes, routes, widths) {
  const out = new Map(), put = [], near = new Near(doc.nodes.map((n) => [n.id, rectOf(n, sizes.get(n.id))])), from = new Map(), into = new Map(); for (const e of doc.edges) for (const [m, k] of [[from, e.from], [into, e.to]]) if (m.has(k)) m.get(k).push(e); else m.set(k, [e]);
  for (const e of doc.edges) {
    const w = widths.get(e.id); if (!w) continue; const pts = routes.get(e.id), kin = [...new Set([...from.get(e.from), ...into.get(e.to)])].filter((x) => x !== e).flatMap((x) => segs(routes.get(x.id))), total = lengthOf(pts); let best = null, low = Infinity, at = 0;
    for (const [p, q] of segs(pts)) {
      const l = Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]), flat = p[1] === q[1], half = flat ? w / 2 : 13, k = l ? [(q[0] - p[0]) / l, (q[1] - p[1]) / l] : [0, 0];
      for (const d of [half + 14, half + 30, l / 2, l - half - 30, l - half - 16]) {
        if (d < 0 || d > l) continue; const x = p[0] + k[0] * d, y = p[1] + k[1] * d; let c = (at + d) * 0.03 + (flat ? 0 : 6) + (l < half * 2 + 8 ? 12 : 0) + (Math.abs(d - l / 2) < 1 ? 0 : 1);
        for (const [s, t] of kin) if (Math.min(s[0], t[0]) - w / 2 < x && Math.max(s[0], t[0]) + w / 2 > x && Math.min(s[1], t[1]) - 13 < y && Math.max(s[1], t[1]) + 13 > y) { c += 30; break; }
        for (const [a, b, v] of put) if (Math.abs(a - x) < (v + w) / 2 + 4 && Math.abs(b - y) < 28) c += 200; near.each(x - w / 2, y - 12, x + w / 2, y + 12, (_, r) => { if (x + w / 2 > r.l && x - w / 2 < r.r && y + 12 > r.t && y - 12 < r.b) c += 80; });
        if (c < low) { low = c; best = [x, y]; }
      } at += l;
    }
    best = best || along(pts, total / 2); out.set(e.id, best); put.push([...best, w]);
  }
  return out;
}
export const arrowAt = (pts) => { const q = pts[pts.length - 1], p = pts[pts.length - 2], a = Math.atan2(q[1] - p[1], q[0] - p[0]); return { x: q[0], y: q[1], a }; };
