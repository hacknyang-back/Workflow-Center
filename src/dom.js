// 화면 요소 만들기. 글은 언제나 글로만 넣는다(HTML로 해석하지 않는다).
const SVG = 'http://www.w3.org/2000/svg';
export function h(tag, props, ...kids) {
  const [head, ...cls] = tag.split('.'), [name, id] = head.split('#'), el = document.createElement(name || 'div');
  if (id) el.id = id; if (cls.length) el.className = cls.join(' ');
  setProps(el, props); add(el, kids); return el;
}
export function s(tag, props, ...kids) { const el = document.createElementNS(SVG, tag); for (const k in props) if (props[k] != null) el.setAttribute(k, props[k]); add(el, kids); return el; }
function setProps(el, props) {
  for (const k in props || {}) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className += (el.className ? ' ' : '') + v;
    else if (k === 'style') for (const p in v) el.style.setProperty(p, v[p]);
    else if (k === 'value' || k === 'checked' || k === 'selected' || k === 'disabled' || k === 'draggable') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
}
function add(el, kids) { for (const k of kids.flat(Infinity)) if (k != null && k !== false && k !== '') el.append(k.nodeType ? k : document.createTextNode(String(k))); }
export const put = (el, ...kids) => { el.replaceChildren(); add(el, kids); return el; };

const ICON = {
  play: 'M7 4.5v15l12-7.5z', pause: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z', next: 'M9 5l7 7-7 7', prev: 'M15 5l-7 7 7 7', first: 'M17 5l-7 7 7 7M6 5v14', minus: 'M5 12h14', back: 'M20 12H5M11 5l-7 7 7 7',
  fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', plus: 'M12 5v14M5 12h14', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', up: 'M6 14l6-6 6 6', down: 'M6 10l6 6 6-6',
  undo: 'M9 6L4 11l5 5M4 11h10a5 5 0 015 5v2', redo: 'M15 6l5 5-5 5M20 11H10a5 5 0 00-5 5v2', out: 'M12 15V4M7 9l5-5 5 5M5 14v6h14v-6', open: 'M3 7h6l2 2h10v10H3z', pen: 'M4 20l1-4L16 5l3 3L8 19z', x: 'M6 6l12 12M18 6L6 18', copy: 'M8 8h11v12H8zM5 16V4h11', check: 'M5 12l5 5 9-10',
  text: 'M5 6h14M5 12h14M5 18h9', tasks: 'M4 6l1.5 1.5L8 5M4 13l1.5 1.5L8 12M12 6.5h8M12 13.5h8M4 20h.01M12 20h8', link: 'M10 14a4 4 0 006 .4l3-3a4 4 0 00-5.700-5.700L12 7M14 10a4 4 0 00-6-.4l-3 3a4 4 0 005.700 5.700L12 17', video: 'M3 5.500h18v13H3zM10 9v6l5-3z', page: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6', file: 'M20 11l-8 8a5 5 0 01-7-7l8.500-8.500a3.300 3.300 0 014.700 4.700L9.700 16.700a1.700 1.700 0 01-2.400-2.400L15 6.500', quiz: 'M9 9a3 3 0 116 .3c0 2-3 2.200-3 4.700M12 18v.01',
  step: 'M3 7h18v10H3zM7 12h.01M11 12h6', branch: 'M7 6h10l4 6-4 6H7l-4-6z', start: 'M8 7h8a5 5 0 010 10H8A5 5 0 018 7zM11 10v4l3-2z', end: 'M8 7h8a5 5 0 010 10H8A5 5 0 018 7zM10.500 10.500h3v3h-3z', note: 'M4 4h16v11l-5 5H4zM20 15h-5v5', area: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M10 4h4M10 20h4M4 10v4M20 10v4', tidy: 'M4 5h6v5H4zM14 5h6v5h-6zM14 14h6v5h-6zM10 7.500h4M12 7.500v9h2', image: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 4M15.500 9.500v.01',
};
export const pathIcon = (d, size = 20, width = 2) => s('svg', { viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true', class: 'ic' }, s('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
export function icon(name, size = 20) {
  if (name !== 'play' && name !== 'pause') return pathIcon(ICON[name], size);
  return s('svg', { viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true', class: 'ic' }, s('path', { d: ICON[name], fill: 'currentColor' }));
}
// 글 속의 https 주소만 눌러 볼 수 있게 한다. 눈에 보이는 주소와 실제 주소가 늘 같다.
export function richText(text) {
  const out = [];
  String(text).split(/(https?:\/\/[^\s<>"'`]+)/g).forEach((part, i) => {
    if (i % 2) { let u = null; try { u = new URL(part.replace(/[.,)\]]+$/, '')); } catch { /* 주소가 아님 */ } if (u && (u.protocol === 'https:' || u.protocol === 'http:') && !u.username) { out.push(h('a', { href: u.href, target: '_blank', rel: 'noopener noreferrer' }, u.href)); const rest = part.slice(part.replace(/[.,)\]]+$/, '').length); if (rest) out.push(rest); return; } }
    if (part) out.push(part);
  });
  return out;
}
// 지시사항과 문서에 쓰는 간단한 꾸밈: # 제목, - 목록, 1. 차례, **굵게**, `코드`. 모두 글자로만 넣는다.
function inline(t) {
  return String(t).split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g).map((p) => (/^\*\*.+\*\*$/.test(p) ? h('b', null, richText(p.slice(2, -2))) : /^`.+`$/.test(p) ? h('code', null, p.slice(1, -1)) : richText(p)));
}
export function rich(text) {
  const out = []; let list = null, para = null;
  const flush = () => { list = null; para = null; };
  for (const line of String(text).split('\n')) {
    let m;
    if (!line.trim()) { flush(); continue; }
    if ((m = /^(#{1,3})\s+(.+)$/.exec(line))) { flush(); out.push(h(m[1].length === 1 ? 'h3' : 'h4', null, inline(m[2]))); continue; }
    if ((m = /^\s*(?:([-*•])|(\d{1,3})[.)])\s+(.+)$/.exec(line))) { const tag = m[1] ? 'ul' : 'ol'; if (!list || list.localName !== tag) { list = h(tag, tag === 'ol' && +m[2] > 1 ? { start: m[2] } : null); out.push(list); } para = null; list.append(h('li', null, inline(m[3]))); continue; }
    list = null; if (para) para.append(h('br'), ...inline(line).flat().map((x) => (x.nodeType ? x : document.createTextNode(x)))); else { para = h('p', null, inline(line)); out.push(para); }
  }
  return out;
}
export const btn = (label, props = {}, ic) => { const { class: cls = '', ...rest } = props; return h('button.btn', { type: 'button', class: cls, ...rest }, ic && icon(ic, 18), label && h('span', null, label)); };
export const iconBtn = (ic, label, props = {}) => h('button.ibtn', { type: 'button', 'aria-label': label, title: label, ...props }, icon(ic));

export function toast(msg, action) {
  document.querySelector('.toast')?.remove();
  const el = h('div.toast', { role: 'status' }, msg, action && h('button', { type: 'button', onclick: () => { action.run(); el.remove(); } }, action.label));
  document.body.append(el); setTimeout(() => el.remove(), action ? 9000 : 4200);
}
export function modal(title, body, buttons, { wide = false } = {}) {
  const dlg = h('dialog.modal', { class: wide ? 'wide' : '', 'aria-label': title }, h('div.modal-head', null, h('h2', null, title), iconBtn('x', '닫기', { onclick: () => dlg.close() })), h('div.modal-body', null, body), buttons && h('div.modal-foot', null, buttons));
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  document.body.append(dlg); dlg.showModal(); return dlg;
}
export function confirmBox(title, text, yes, danger = false) {
  return new Promise((res) => { let ok = false; const d = modal(title, h('p', null, text), [btn('그만두기', { class: 'ghost', onclick: () => d.close() }), btn(yes, { class: danger ? 'danger' : 'main', onclick: () => { ok = true; d.close(); } })]); d.addEventListener('close', () => res(ok)); });
}
