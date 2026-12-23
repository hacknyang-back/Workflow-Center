// 칸 안에 든 것을 보여 준다: 지시사항, 할 일, 링크와 유튜브, 문서, 파일, 확인 문제
import { h, icon, btn, iconBtn, rich, modal, toast, put } from './dom.js';
import { isVideo, dueDate, dueLabel, shortDay, dayKey, extOf, mimeOf } from './model.js';
import { getFile } from './files.js';
import { saveFile, saveError } from './share.js';

const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
export const sizeText = (n) => (n < 1024 ? n + 'B' : n < 1048576 ? Math.round(n / 1024) + 'KB' : (n / 1048576).toFixed(1) + 'MB');
export const copyText = async (t) => { try { await navigator.clipboard.writeText(t); toast('주소를 복사했습니다.'); } catch { const a = h('textarea', { style: { position: 'fixed', opacity: 0 } }); a.value = t; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); toast(ok ? '주소를 복사했습니다.' : '복사하지 못했습니다. 주소를 직접 골라 복사해 주세요.'); } };

export function openPage(b) { const d = modal(b.title || '문서', h('div.rich.paper', null, b.text.trim() ? rich(b.text) : h('p.dim', null, '아직 쓴 내용이 없습니다.')), null, { wide: true }); d.classList.add('paper-box'); }

// run 이 있으면 체크하고 답할 수 있다. change(fn) 은 기록을 바꾸고 저장한다.
export function showBlock(b, { run, change }) {
  if (b.type === 'text') return b.text.trim() ? h('div.rich', null, rich(b.text)) : null;
  if (b.type === 'page') return h('button.card.go', { type: 'button', onclick: () => openPage(b) }, h('span.ci', null, icon('page', 22)), h('span.ct', null, h('b', null, b.title || '문서'), h('small', null, `눌러서 읽기, ${b.text.length.toLocaleString('ko')}자`)));
  if (b.type === 'link') {
    if (!b.url) return h('div.card.none', null, h('span.ci', null, icon('link', 22)), h('span.ct', null, h('b', null, b.title || '링크'), h('small', null, '아직 주소를 넣지 않았습니다.')));
    const v = isVideo(b.url), a = h('a.card', { class: v ? 'vid' : '', href: b.url, target: '_blank', rel: 'noopener noreferrer' }, v ? h('span.screen', null, icon('play', 34)) : h('span.ci', null, icon('link', 22)), h('span.ct', null, h('b', null, b.title || (v ? '영상 보기' : host(b.url))), h('small', null, v ? `${/youtu/.test(b.url) ? '유튜브' : host(b.url)}에서 열립니다. 인터넷이 필요합니다.` : host(b.url) + ' 열기')));
    return h('div.linkbox', null, a, h('div.addr', null, h('span', null, b.url), iconBtn('copy', '주소 복사', { onclick: () => copyText(b.url) })));
  }
  if (b.type === 'tasks') {
    const today = dayKey(new Date()), list = b.tasks.filter((t) => t.text.trim());
    return list.length ? h('ul.tasks', null, list.map((t) => { const d = run && dueDate(run.start, t.due), done = run && !!run.done[t.id], late = d && !done && dayKey(d) < today;
      return h('li', { class: done ? 'done' : '' }, h('label', null, h('input', { type: 'checkbox', checked: done, disabled: !run, onchange: (e) => change((r) => { if (e.target.checked) r.done[t.id] = new Date().toISOString(); else delete r.done[t.id]; }) }), h('span', null, h('span.tt', null, t.text), (t.who || t.due != null) && h('small', null, t.who && h('span', null, t.who), t.due != null && h('span', { class: late ? 'late' : '' }, d ? shortDay(d) + (late ? ' 지남' : '') : dueLabel(t.due))))))
      ; })) : null;
  }
  if (b.type === 'file') return showFile(b);
  if (b.type === 'quiz') {
    const box = h('fieldset.quiz'), draw = () => { const a = run?.answers[b.id], ok = a === b.answer; put(box, h('legend', null, b.q || '문제'), b.options.map((o, i) => h('button', { type: 'button', 'aria-pressed': String(a === i), class: a == null ? '' : i === b.answer ? 'right' : a === i ? 'wrong' : '', disabled: !run, onclick: () => { change((r) => { r.answers[b.id] = i; }); draw(); } }, h('span', null, o), a != null && i === b.answer && icon('check', 18), a === i && !ok && icon('x', 18))), a != null && h('p.why', { role: 'status' }, h('b', null, ok ? '맞았습니다. ' : '다시 생각해 보세요. '), ok ? b.why : '')); }; draw(); return box;
  }
  return null;
}
function showFile(b) {
  const mime = mimeOf(b.name), img = mime.startsWith('image/'), vid = mime.startsWith('video/'), box = h('div.filebox', null, h('div.card.none', null, h('span.ci', null, icon(img ? 'image' : 'file', 22)), h('span.ct', null, h('b', null, b.name), h('small', null, '여는 중입니다.'))));
  getFile(b.file).then((blob) => {
    if (!blob) return put(box, h('div.card.none', null, h('span.ci', null, icon('file', 22)), h('span.ct', null, h('b', null, b.name), h('small', null, '이 컴퓨터에 파일이 없습니다. 보낸 사람에게 다시 받아 주세요.'))));
    const url = URL.createObjectURL(new Blob([blob], { type: mime })), save = async () => { try { await saveFile(b.name, new Blob([blob], { type: mime })); } catch (e) { toast(saveError(e)); } };
    const row = h('button.card.go', { type: 'button', onclick: save }, h('span.ci', null, icon(img ? 'image' : 'file', 22)), h('span.ct', null, h('b', null, b.name), h('small', null, `${extOf(b.name).toUpperCase()} 파일, ${sizeText(blob.size)}. 눌러서 내려받기`)));
    if (img) { const im = h('img', { src: url, alt: b.name }), zoom = h('button.shot', { type: 'button', 'aria-label': `${b.name} 크게 보기`, onclick: () => modal(b.name, h('img.full', { src: url, alt: b.name }), [btn('내려받기', { onclick: save })], { wide: true }) }, im); im.addEventListener('error', () => zoom.replaceWith(row)); put(box, zoom, h('small.cap', null, b.name)); }
    else if (vid) put(box, h('video', { src: url, controls: true, preload: 'metadata' }), row); else put(box, row);
    const gone = new MutationObserver(() => { if (!box.isConnected && !document.querySelector('img.full')) { gone.disconnect(); URL.revokeObjectURL(url); } }); gone.observe(document.body, { childList: true, subtree: true });
  });
  return box;
}
