// 내보낸 파일에서 진행 기록을 두는 곳. 받은 컴퓨터의 브라우저에만 남는다. (0.2.0 과 같은 자리)
import { normalizeRun } from './model.js';
const KEY = 'hnflow.runs.';
export function loadRuns(doc, subs) { try { const r = JSON.parse(localStorage.getItem(KEY + doc.id)); return Array.isArray(r) ? r.slice(0, 50).map((x) => normalizeRun(x, doc, subs)) : []; } catch { return []; } }
export function saveRuns(doc, runs) { try { localStorage.setItem(KEY + doc.id, JSON.stringify(runs)); } catch { /* 저장할 수 없는 곳에서도 보기는 된다 */ } }
