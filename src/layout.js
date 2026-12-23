// 칸을 왼쪽에서 오른쪽으로 저절로 늘어놓는다. 첫 번째 갈래는 곧게 이어지고 나머지 갈래는 아래로 내려간다.
import { outs, firstNode, GRID } from './model.js';
import { sizeOf } from './size.js';
const snap = (v) => Math.round(v / GRID) * GRID;
export function layout(doc, { fold = true } = {}) {
  const real = doc.nodes.filter((n) => n.kind !== 'note'); if (!real.length) return doc;
  const ids = new Set(real.map((n) => n.id)), size = new Map(real.map((n) => [n.id, sizeOf(n)])), next = new Map(real.map((n) => [n.id, outs(doc, n.id).map((e) => e.to).filter((t) => ids.has(t))]));
  // 되돌아가는 선을 찾아 층을 셀 때 뺀다
  const state = new Map(), fwd = new Map(real.map((n) => [n.id, []])), order = [];
  const dfs = (id) => { state.set(id, 1); for (const t of next.get(id)) { if (state.get(t) === 1) continue; fwd.get(id).push(t); if (!state.get(t)) dfs(t); } state.set(id, 2); order.unshift(id); };
  const first = firstNode(doc), indeg = new Set(doc.edges.map((e) => e.to)); for (const n of [first, ...real.filter((x) => !indeg.has(x.id)), ...real]) if (!state.get(n.id)) dfs(n.id);
  const col = new Map(real.map((n) => [n.id, 0])), prev = new Map(real.map((n) => [n.id, []]));
  for (const id of order) for (const t of fwd.get(id)) { col.set(t, Math.max(col.get(t), col.get(id) + 1)); prev.get(t).push(id); }
  const cols = []; for (const id of order) (cols[col.get(id)] ||= []).push(id);
  // 세로 자리: 앞 칸의 첫 번째 갈래면 같은 줄, 아니면 한 줄씩 아래
  const row = new Map(), taken = new Set();
  for (let c = 0; c < cols.length; c++) {
    const want = (cols[c] || []).map((id) => { const ps = prev.get(id).filter((p) => row.has(p)); if (!ps.length) return [id, 0]; const near = ps.map((p) => row.get(p) + (c - col.get(p) > 1 && fwd.get(p).length > 1 && fwd.get(p)[0] !== id ? 1 : Math.max(0, fwd.get(p).filter((t) => col.get(t) === c || t === id).indexOf(id)))); return [id, Math.min(...near)]; }).sort((a, b) => a[1] - b[1]);
    for (const [id, r0] of want) { let r = r0; while (taken.has(c + ',' + r)) r++; taken.add(c + ',' + r); row.set(id, r); }
  }
  const n = cols.length, gap = 84, wide = cols.map((c) => Math.max(...c.map((id) => size.get(id).w)));
  // 한 줄에 몇 칸씩 놓을지 바꿔 가며, 화면에 가장 크게 보이는 접기를 고른다
  const place = (per) => {
    // 끝 하나만 다음 줄로 떨어지면 앞줄에 붙인다
    const lone = n > per && (n - 1) % per === 0 && cols[n - 1].length === 1 && real.find((m) => m.id === cols[n - 1][0]).kind === 'end', bands = Math.ceil(n / per) - (lone ? 1 : 0), band = (c) => Math.min(Math.floor(c / per), bands - 1);
    const at = new Map(), X = []; for (let c = 0; c < n; c++) X[c] = (c - band(c) * per ? X[c - 1] + wide[c - 1] / 2 + gap : 0) + wide[c] / 2;
    let y = 0, w = 0;
    for (let b = 0; b < bands; b++) {
      const members = real.filter((m) => band(col.get(m.id)) === b), rs = members.map((m) => row.get(m.id)), Y = [];
      for (let r = Math.min(...rs); r <= Math.max(...rs); r++) { const hs = members.filter((m) => row.get(m.id) === r).map((m) => size.get(m.id).h); if (!hs.length) continue; Y[r] = y + Math.max(...hs) / 2; y += Math.max(...hs) + 56; }
      for (const m of members) { at.set(m.id, [X[col.get(m.id)], Y[row.get(m.id)]]); w = Math.max(w, X[col.get(m.id)] + size.get(m.id).w / 2); } y += 40;
    }
    const jumps = doc.edges.filter((e) => ids.has(e.from) && ids.has(e.to) && band(col.get(e.from)) !== band(col.get(e.to))).length;
    return { at, score: Math.min(960 / (w + 60), 700 / (y - 36), 1.15) * (1 - 0.07 * Math.max(0, jumps - bands + 1)) * (1 - 0.03 * (bands - 1)) };
  };
  let best = place(n); if (fold) for (let per = Math.min(3, n); per < n; per++) { const p = place(per); if (p.score > best.score) best = p; }
  for (const m of real) { const [x, y] = best.at.get(m.id); m.x = snap(x + 40); m.y = snap(y + 60); }
  return doc;
}
export function boundsOf(doc, sizes, routes) {
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity; const inc = (a, c, d, e) => { l = Math.min(l, a); t = Math.min(t, c); r = Math.max(r, d); b = Math.max(b, e); };
  for (const n of doc.nodes) { const s = sizes.get(n.id); inc(n.x - s.w / 2, n.y - s.h / 2, n.x + s.w / 2, n.y + s.h / 2); }
  for (const a of doc.areas) inc(a.x, a.y - 30, a.x + a.w, a.y + a.h);
  for (const p of routes ? [...routes.values()].flat() : []) inc(p[0], p[1], p[0], p[1]);
  return l === Infinity ? null : { l, t, r, b, w: r - l, h: b - t };
}
