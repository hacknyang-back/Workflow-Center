// 내보낸 파일에서 진행 기록을 두는 곳. 받은 컴퓨터의 브라우저에만 남는다. (0.2.0 과 같은 자리)
import { normalizeRun } from './model.js';
const KEY = 'hnflow.runs.';
export function loadRuns(doc, subs) { try { const r = JSON.parse(localStorage.getItem(KEY + (doc.structure ? doc.id+'.'+doc.structure.edition : doc.id))); return Array.isArray(r) ? r.slice(0, 50).map((x) => normalizeRun(x, doc, subs)) : []; } catch { return []; } }
// 다른 탭에서 적은 기록을 지우지 않게, 내가 모르는 기록은 남겨 둔다. gone: 내가 지운 기록의 번호. 저장하지 못했으면 false (그래도 보기는 된다)
export function saveRuns(doc, runs, gone = []) {
  try { let had = []; try { had = JSON.parse(localStorage.getItem(KEY + (doc.structure ? doc.id+'.'+doc.structure.edition : doc.id))); } catch { /* 읽을 수 없는 것은 새로 적는다 */ } const mine = new Set([...runs.map((r) => r.id), ...gone]), rest = (Array.isArray(had) ? had : []).filter((r) => r && typeof r === 'object' && !mine.has(r.id)); localStorage.setItem(KEY + (doc.structure ? doc.id+'.'+doc.structure.edition : doc.id), JSON.stringify([...runs, ...rest].slice(0, 50))); return true; } catch { return false; }
}
