// 진행 파일(.hnrun). 받는 사람이 자기 진행만 담아 보내고, 관리하는 사람이 모아서 읽는다. 흐름의 내용은 담지 않는다.
import { PROGRESS, normalizeRun, isId } from './model.js';
import { t } from './i18n.js';
export const NO_TIME = '1970-01-01T00:00:00.000Z'; // "언제 했는지는 뺐다"는 표시
const each = (o, f) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, f(v)]));

export function toRunFile(doc, subs, run, { name = true, times = false, answers = false, now = new Date() } = {}) {
  const r = normalizeRun(run, doc, subs), slim = (p) => ({ done: times ? p.done : each(p.done, () => NO_TIME), seen: each(p.seen, () => NO_TIME), picks: p.picks, answers: answers ? p.answers : {}, ...(answers&&p.choices?{choices:p.choices}:{}), ...(p.edition?{edition:p.edition}:{}), ...(answers && p.attemptKeys ? {attemptKeys:p.attemptKeys}:{}), ...(answers && p.attempts ? {attempts:p.attempts}:{}), ...(answers && p.observations ? {observations:p.observations}:{}), ...(answers && p.routes ? {routes:p.routes}:{}), ...(p.stuck ? { stuck: times ? p.stuck : each(p.stuck, (s) => ({ why: s.why, at: NO_TIME })) } : {}) });
  return { format: PROGRESS, v: 1, doc: { id: doc.id, title: doc.title, edited:doc.edited }, sent: now.toISOString(), run: { id: r.id, name: name ? r.name : '', start: r.start, ...slim(r), ...(r.subs ? { subs: each(r.subs, slim) } : {}) } };
}
// 믿지 못할 파일이다. 어느 흐름의 것인지만 읽고, 기록은 그 흐름을 찾은 뒤 normalizeRun 으로 거른다.
export function readRunFile(raw) {
  if (!raw || typeof raw !== 'object' || raw.format !== PROGRESS) throw new Error(t('run.bad'));
  if (raw.v !== 1) throw new Error(t('bad.newer'));
  const d = raw.doc && typeof raw.doc === 'object' ? raw.doc : {}; if (!isId(d.id) || !raw.run || typeof raw.run !== 'object') throw new Error(t('run.bad'));
  const sent = typeof raw.sent === 'string' && raw.sent.length < 40 && !Number.isNaN(Date.parse(raw.sent)) ? new Date(raw.sent).toISOString() : NO_TIME;
  // 앞날의 시각이 적혀 있으면 그 뒤에 온 진짜 새 파일을 옛것으로 여기게 된다. 지금 시각으로 당긴다.
  const now = new Date().toISOString(); return { id: d.id, title: typeof d.title === 'string' ? d.title.replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').slice(0, 80) : '', sent: sent > now ? now : sent, ...(sent > now ? { sourceSent: sent } : {}), run: raw.run };
}

// 두 파일이 모두 수신 시계보다 앞서면 보낸 쪽의 순서를 비교한다.
// 일단 시계가 맞아지면 과도하게 먼 미래 시각이 정상 제출을 가로막지 않도록 한다.
export function receiptOrder(old, next, now = new Date().toISOString()) {
  if (!old?.sent) return '';
  const before = old.sourceSent && (next.sourceSent || old.sourceSent <= now) ? old.sourceSent : old.sent;
  const after = next.sourceSent || next.sent;
  if (before === after) return 'same';
  return before > after ? 'older' : '';
}
