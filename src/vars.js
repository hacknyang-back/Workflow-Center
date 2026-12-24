// 내용 속 변수. {{제품 이름}} 이라고 적어 두면 값 하나를 바꿔 모든 곳을 함께 바꾼다.
const SLOT = /\{\{\s*([^{}\n]{1,30}?)\s*\}\}/g;
export const varKey = (s) => s.replace(/\s+/g, ' ').trim();
const mapOf = (doc) => new Map((doc.vars || []).map((v) => [varKey(v.name), v.value]));
// 값이 비었거나 모르는 이름이면 적은 그대로 남겨 눈에 띄게 한다
const fill = (text, map) => (text.includes('{{') ? text.replace(SLOT, (all, name) => map.get(varKey(name)) || all) : text);

function eachText(doc, fn) {
  doc.title = fn(doc.title); doc.summary = fn(doc.summary);
  for (const a of doc.areas) a.title = fn(a.title);
  for (const e of doc.edges) e.label = fn(e.label);
  for (const n of doc.nodes) {
    n.title = fn(n.title); n.sub = fn(n.sub);
    for (const b of n.blocks) {
      for (const k of ['title', 'text', 'q', 'why']) if (typeof b[k] === 'string') b[k] = fn(b[k]);
      if (b.options) b.options = b.options.map(fn);
      if (b.tasks) for (const x of b.tasks) { x.text = fn(x.text); x.who = fn(x.who); }
    }
  }
}
// 값을 채운 새 문서. 채울 것이 없으면 받은 것을 그대로 돌려준다.
export function resolve(doc) {
  if (!doc.vars?.length || !JSON.stringify(doc.nodes).includes('{{') && ![doc.title, doc.summary, ...doc.areas.map((a) => a.title), ...doc.edges.map((e) => e.label)].some((s) => s.includes('{{'))) return doc;
  const out = structuredClone(doc), map = mapOf(doc); eachText(out, (s) => fill(s, map)); return out;
}
// 글에서 쓰인 변수 이름과 횟수
export function usedVars(doc) {
  const got = new Map(); eachText(structuredClone(doc), (s) => { for (const m of s.matchAll(SLOT)) { const k = varKey(m[1]); got.set(k, (got.get(k) || 0) + 1); } return s; }); return got;
}
export function emptyVars(doc) { const map = mapOf(doc); return [...usedVars(doc).keys()].filter((k) => !map.get(k)); }
// 변수 이름을 바꾸면 내용 속의 자리도 함께 바꾼다
export function renameVar(doc, from, to) { const a = varKey(from), v = doc.vars?.find((x) => varKey(x.name) === a); if (v) v.name = to; eachText(doc, (s) => (s.includes('{{') ? s.replace(SLOT, (all, name) => (varKey(name) === a ? `{{${to}}}` : all)) : s)); }
