// 칸 안에 든 것을 보여 준다: 지시사항, 할 일, 링크와 유튜브, 문서, 파일, 확인 문제, 하위 흐름도
import { h, icon, btn, iconBtn, rich, modal, toast, put } from './dom.js';
import { isVideo, dueDate, dueLabel, shortDay, dayKey, extOf, mimeOf } from './model.js';
import { getFile } from './files.js';
import { saveFile, saveError } from './share.js';
import { thumb } from './paint.js';
import { t, num } from './i18n.js';

const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
export const sizeText = (n) => (n < 1024 ? n + 'B' : n < 1048576 ? Math.round(n / 1024) + 'KB' : (n / 1048576).toFixed(1) + 'MB');
export const copyText = async (text, done = t('copy.done')) => { try { await navigator.clipboard.writeText(text); toast(done); } catch { const a = h('textarea', { style: { position: 'fixed', opacity: 0 } }); a.value = text; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); toast(ok ? done : t('copy.fail')); } };

// 여러 줄 명령에는 복사 단추를 붙인다. 손으로 긁으면 줄이 빠지기 쉽다
const withCopy = (els) => els.map((el) => (el.localName === 'pre' ? h('div.codebox', null, el, iconBtn('copy', t('copy.code'), { onclick: () => copyText(el.textContent) })) : el));
export function openPage(b) { const d = modal(b.title || t('block.page'), h('div.rich.paper', null, b.text.trim() ? withCopy(rich(b.text)) : h('p.dim', null, t('page.empty'))), null, { wide: true }); d.classList.add('paper-box'); }
const card = (ic, title, small, props = {}, tag = 'button.card.go') => h(tag, tag.startsWith('button') ? { type: 'button', ...props } : props, h('span.ci', null, icon(ic, 22)), h('span.ct', null, h('b', null, title), h('small', null, small)));

// ctx.run 이 있으면 체크하고 답할 수 있다. ctx.change(fn) 은 기록을 바꾸고 저장한다. ctx.enter(id) 는 하위 흐름도로 들어간다.
export function showBlock(b, ctx) {
  const { run, change } = ctx;
  if (b.type==='text'&&b.literal)return h('div.rich',null,b.literal==='command'?withCopy([h('pre',{tabindex:'0'},h('code',null,b.text))]):h('p',{style:{'white-space':'pre-wrap'}},b.text));
  if (b.type === 'text') return b.text.trim() ? h('div.rich', null, withCopy(rich(b.text))) : null;
  if (b.type === 'page') return card('page', b.title || t('block.page'), t('page.open', { n: num(b.text.length) }), { onclick: () => openPage(b) });
  if (b.type === 'flow') return showFlow(b, ctx);
  if (b.type === 'link') {
    if (!b.url) return card('link', b.title || t('foot.link'), t('link.none'), {}, 'div.card.none');
    const v = isVideo(b.url), a = h('a.card', { class: v ? 'vid' : '', href: b.url, target: '_blank', rel: 'noopener noreferrer' }, v ? h('span.screen', null, icon('play', 34)) : h('span.ci', null, icon('link', 22)), h('span.ct', null, h('b', null, b.title || (v ? t('video.see') : host(b.url))), h('small', null, v ? t('video.where', { h: /youtu/.test(host(b.url)) ? t('video.youtube') : host(b.url) }) : t('link.open', { h: host(b.url) }))));
    return h('div.linkbox', null, a, h('div.addr', null, h('span', null, b.url), iconBtn('copy', t('copy.address'), { onclick: () => copyText(b.url) })));
  }
  if (b.type === 'tasks') return showTasks(b, ctx);
  if (b.type === 'file') return showFile(b);
  if (b.type === 'quiz') {
    const box = h('fieldset.quiz');
    const draw = () => {
      const a = run?.answers[b.id], ok = a === b.answer;
      put(box, h('legend', null, b.q || t('quiz.q')), b.options.map((o, i) =>
        h('button', { type: 'button', 'aria-pressed': String(a === i),
          class: a !== i || b.deferred ? '' : ok ? 'right' : 'wrong', disabled: !run,
          onclick: () => {
            change((r) => { r.answers[b.id] = i; if(b.keys)(r.choices ||= {})[b.id]=b.keys[i]; const history = (r.attempts ||= {})[b.id] ||= []; history.push(i); if(history.length>20) history.shift(); if(b.keys)(r.attemptKeys ||= {})[b.id]=history.map(j=>b.keys[j]); });
            draw();
            box.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
          } }, h('span', null, o), a === i && !b.deferred && icon(ok ? 'check' : 'x', 18))),
        a != null && b.deferred && h('p.why', {role:'status'},t('lab.deferred')),
        run?.attempts?.[b.id]?.length>1 && h('small.dim',null,t('lab.tries')+' '+run.attempts[b.id].map(i=>i+1).join(' → ')),
        a != null && !b.deferred && h('p.why', { role: 'status' }, h('b', null, t(ok ? 'quiz.right' : 'quiz.wrong') + ' '),
          b.why, !ok && [' ', t('quiz.retry')]));
    };
    draw();
    return box;
  }
  return null;
}
function showTasks(b, { run, start, change }) {
  const today = dayKey(new Date()), list = b.tasks.filter((x) => x.text.trim()); if (!list.length) return null;
  return h('ul.tasks', null, list.map((x) => {
    const d = run && dueDate(start, x.due), done = run && !!run.done[x.id], late = d && !done && dayKey(d) < today, now = d && !done && dayKey(d) === today;
    return h('li', { class: done ? 'done' : '' }, h('label', null, h('input', { type: 'checkbox', checked: done, disabled: !run, onchange: (e) => change((r) => { if (e.target.checked) r.done[x.id] = new Date().toISOString(); else delete r.done[x.id]; }) }), h('span', null, h('span.tt', null, x.text), (x.who || x.due != null) && h('small', null, x.who && h('span', null, x.who), x.due != null && h('span', { class: late ? 'late' : now ? 'now' : '' }, d ? shortDay(d) + (late ? ' ' + t('due.late') : now ? ' ' + t('due.today') : '') : dueLabel(x.due))))));
  }));
}
function showFlow(b, { subs, enter, subProgress }) {
  const d = subs?.get(b.flow); if (!d) return card('flow', b.title || t('block.flow'), t('flow.missing'), {}, 'div.card.none');
  const cv = h('canvas', { 'aria-hidden': 'true' }), p = subProgress?.(d); queueMicrotask(() => thumb(cv, d, 360, 150));
  return h('button.card.subflow', { type: 'button', 'data-flow': d.id, onclick: () => enter?.(d.id) }, cv, h('span.ct', null, h('b', null, icon('flow', 18), b.title || d.title), h('small', null, p?.total ? t('flow.open.progress', { a: p.done, b: p.total }) : t('flow.open'))));
}
function showFile(b) {
  const mime = mimeOf(b.name), img = mime.startsWith('image/'), vid = mime.startsWith('video/'), ic = img ? 'image' : 'file', box = h('div.filebox', null, card(ic, b.name, t('file.opening'), {}, 'div.card.none'));
  getFile(b.file).then((blob) => {
    if (!blob) return put(box, card('file', b.name, t('file.missing'), {}, 'div.card.none'));
    const url = URL.createObjectURL(new Blob([blob], { type: mime })), save = async () => { try { await saveFile(b.name, new Blob([blob], { type: mime })); } catch (e) { toast(saveError(e)); } };
    const row = card(ic, b.name, t('file.get', { k: extOf(b.name).toUpperCase(), s: sizeText(blob.size) }), { onclick: save });
    if (img) { const im = h('img', { src: url, alt: b.name }), zoom = h('button.shot', { type: 'button', 'aria-label': t('file.zoom', { n: b.name }), onclick: () => modal(b.name, h('img.full', { src: url, alt: b.name }), [btn(t('file.down'), { onclick: save })], { wide: true }) }, im); im.addEventListener('error', () => zoom.replaceWith(row)); put(box, zoom, h('small.cap', null, b.name)); }
    else if (vid) put(box, h('video', { src: url, controls: true, preload: 'metadata' }), row); else put(box, row);
    const gone = new MutationObserver(() => { if (!box.isConnected && !document.querySelector('img.full')) { gone.disconnect(); URL.revokeObjectURL(url); } }); gone.observe(document.body, { childList: true, subtree: true });
  });
  return box;
}
