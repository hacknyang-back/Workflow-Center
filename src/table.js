// 마감 달력(.ics)과 표(.csv)를 글로 만든다. 화면을 모르는 순수 함수만 둔다.
import { progress, dueDate, dueLabel, dayKey } from './model.js';
import { t } from './i18n.js';

// ── 표 ── 엑셀은 = + - @ 로 시작하는 칸을 셈으로 실행한다. 앞에 ' 를 붙여 글로만 읽게 한다.
export const cell = (v) => { let s = String(v ?? ''); if (/^[\s\u00a0\u200b\ufeff]*[=+\-@\t\r\n|%\uff1d\uff0b\uff0d\uff20]/.test(s)) s = "'" + s; s = s.replace(/[;\t\r\n][\s;"\u00a0\u200b-\u200d\u2060\ufeff]*(?=[=+\-@\uff1d\uff0b\uff0d\uff20])/g, "$&'"); /* 칸을 ; 로 나누는 나라의 엑셀은 칸 가운데서도 새 칸을 시작한다. 사이에 따옴표나 보이지 않는 글자를 끼워도 마찬가지다 */ return '"' + s.replace(/"/g, '""') + '"'; };
// 앞의 \ufeff 는 엑셀이 한글을 바르게 읽게 하는 표시다
export const toCsv = (rows) => '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
export function peopleCsv(rows) {
  return toCsv([t('csv.people').split('|'), ...rows.map(({ doc, run, p }) => [run.name, doc.title, run.start, t('track.done', { a: p.done, b: p.total }), p.at?.title || '', p.lateList.map((x) => x.task.text).join(' / '), p.todayList.map((x) => x.task.text).join(' / '), p.stuck.map((x) => `${x.node.title}: ${x.why}`).join(' / '), run.sent > '1971' ? dayKey(new Date(run.sent)) : ''])]);
}
export function tasksCsv(rows, today) {
  return toCsv([t('csv.tasks').split('|'), ...rows.flatMap(({ doc, run, p }) => p.list.map((x) => [run.name, doc.title, [...x.path.map((n) => n.title), x.node.title].join(' > '), x.task.text, x.task.who, x.day || dueLabel(x.task.due), t(x.done ? 'state.done' : x.day && x.day < today ? 'state.late' : 'state.open'), x.done && x.done > '1971' ? dayKey(new Date(x.done)) : '']))]);
}

// ── 달력 ── RFC 5545. 하루 종일 일정으로 넣어 시간대가 달라도 날짜가 밀리지 않게 한다.
const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n?|\n/g, '\\n').replace(/[\u0000-\u001f\u007f]/g, '');
const enc = new TextEncoder();
// 한 줄은 75바이트까지다. 글자 가운데를 자르지 않는다.
export function foldLine(line) { const out = []; let cur = '', size = 0; for (const c of line) { const n = enc.encode(c).length; if (size + n > (out.length ? 74 : 75)) { out.push(cur); cur = ''; size = 0; } cur += c; size += n; } out.push(cur); return out.join('\r\n '); }
const day8 = (d) => dayKey(d).replace(/-/g, '');
// rows: [{ doc, run, p }]. 여러 사람을 한 달력에 넣을 때는 제목 앞에 이름을 붙인다.
export function toIcs(rows, { title = '', names = false, now = new Date() } = {}) {
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, ''), lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//HackNyang//Workflow Center//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...(title ? ['X-WR-CALNAME:' + esc(title)] : [])]; let count = 0;
  for (const { doc, run, p } of rows) for (const x of p.list) {
    const d = !x.done && dueDate(run.start, x.task.due); if (!d) continue; const next = new Date(d); next.setDate(next.getDate() + 1); count++;
    lines.push('BEGIN:VEVENT', `UID:${run.id}-${x.doc.id}-${x.task.id}@workflow-center`, 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + day8(d), 'DTEND;VALUE=DATE:' + day8(next), 'SUMMARY:' + esc((names && run.name ? run.name + ': ' : '') + x.task.text), 'DESCRIPTION:' + esc([doc.title, [...x.path.map((n) => n.title), x.node.title].join(' > '), x.task.who && t('ics.who', { n: x.task.who })].filter(Boolean).join('\n')), 'TRANSP:TRANSPARENT', 'END:VEVENT');
  }
  return { text: [...lines, 'END:VCALENDAR'].map(foldLine).join('\r\n') + '\r\n', count };
}
export const rowOf = (doc, run, subs, today = dayKey(new Date())) => ({ doc, run, subs, p: progress(doc, run, today, subs) });
