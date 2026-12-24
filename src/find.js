// 모든 흐름에서 찾기. 흐름 이름, 칸 제목, 지시사항, 할 일, 문서까지 본다.
import { h, put, modal, icon } from './dom.js';
import { t } from './i18n.js';
const flat = (s) => s.toLowerCase();
const bare = (s) => s.replace(/\*\*|`|^#{1,3} /gm, ''); // 꾸밈 기호는 빼고 보여 준다
// 문서들에서 찾을 거리를 뽑는다: { doc, title, node, name, parts: [글...] }
export function indexOf(docs) {
  return docs.flatMap((d) => [{ doc: d.id, title: d.title, node: null, name: d.title, parts: [d.title, d.summary, d.folder] }, ...d.nodes.map((n) => ({ doc: d.id, title: d.title, node: n.kind === 'note' ? null : n.id, name: n.title, parts: [n.title, n.sub, ...n.blocks.flatMap((b) => [b.title, b.text, b.q, b.why, b.name, b.url, ...(b.options || []), ...(b.tasks || []).flatMap((x) => [x.text, x.who])])].filter(Boolean).map(bare) }))]);
}
export function search(index, query, max = 60) {
  const words = flat(query).split(/\s+/).filter(Boolean); if (!words.length) return [];
  const out = [];
  for (const it of index) {
    const all = (it.all ||= flat(it.parts.join('\n'))); if (!words.every((w) => all.includes(w))) continue;
    const name = flat(it.name), inName = words.every((w) => name.includes(w)), part = inName ? '' : it.parts.find((p) => flat(p).includes(words.find((w) => !name.includes(w)) || words[0])) || '', at = part ? flat(part).indexOf(words.find((w) => flat(part).includes(w))) : 0;
    out.push({ ...it, rank: (inName ? 0 : 2) + (it.node ? 1 : 0), bit: part ? (at > 24 ? '…' : '') + part.slice(Math.max(0, at - 24), at + 70).replace(/\s+/g, ' ') + (part.length > at + 70 ? '…' : '') : '' });
  }
  return out.sort((a, b) => a.rank - b.rank).slice(0, max);
}
// 찾은 낱말에 표시를 한다. 글자로만 넣는다.
function lit(text, words) { const out = []; let i = 0; const low = flat(text); while (i < text.length) { let at = -1, len = 0; for (const w of words) { const p = low.indexOf(w, i); if (p >= 0 && (at < 0 || p < at)) { at = p; len = w.length; } } if (at < 0) { out.push(text.slice(i)); break; } if (at > i) out.push(text.slice(i, at)); out.push(h('mark', null, text.slice(at, at + len))); i = at + len; } return out; }
export function findBox(load, open) {
  let index = null; const list = h('ul.found', { role: 'listbox', 'aria-label': t('find.results') }), say = h('p.say', { role: 'status' }), box = h('input', { type: 'text', role: 'searchbox', placeholder: t('find.ph'), 'aria-label': t('find'), autocomplete: 'off' });
  const draw = () => {
    const words = flat(box.value).split(/\s+/).filter(Boolean), hits = index ? search(index, box.value) : []; say.textContent = !index ? t('find.loading') : !words.length ? t('find.tip') : hits.length ? t('find.count', { n: hits.length }) : t('find.none');
    put(list, hits.map((x) => h('li', null, h('button', { type: 'button', role: 'option', onclick: () => { d.close(); open(x.doc, x.node); } }, icon(x.node ? 'step' : 'flow', 18), h('span', null, h('b', null, lit(x.name || t('node.untitled'), words)), h('small', null, x.node && h('span', null, x.title), x.bit && h('span', null, lit(x.bit, words)))))))); list.scrollTop = 0;
  };
  const d = modal(t('find'), [box, say, list]); d.classList.add('find-box'); box.addEventListener('input', draw); draw(); box.focus(); load().then((docs) => { index = indexOf(docs); draw(); });
  d.addEventListener('keydown', (e) => { if (e.isComposing) return; const all = [...list.querySelectorAll('button')], i = all.indexOf(document.activeElement); if (e.key === 'ArrowDown') { e.preventDefault(); all[Math.min(all.length - 1, i + 1)]?.focus(); } else if (e.key === 'ArrowUp') { e.preventDefault(); if (i <= 0) box.focus(); else all[i - 1].focus(); } else if (e.key === 'Enter' && document.activeElement === box) { e.preventDefault(); all[0]?.click(); } });
  return d;
}
