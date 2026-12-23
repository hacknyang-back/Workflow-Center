// 내보낸 파일이 열리는 화면. 고치는 기능은 들어 있지 않다.
import { Reader } from './reader.js';
import { normalize, normalizeRun } from './model.js';
import { fromBase64, useFiles } from './files.js';
import { loadRuns, saveRuns } from './store.js';
import { h } from './dom.js';

const root = document.getElementById('app');
try {
  const raw = JSON.parse(document.getElementById('flow-data').textContent), doc = normalize(raw); useFiles(fromBase64(raw.files, doc)); document.title = doc.title;
  let runs = loadRuns(doc); if (!runs.length && raw.run) runs = [normalizeRun(raw.run, doc)];
  const host = h('main.host'); root.replaceChildren(h('header.bar', null, h('strong.dt', null, doc.title)), host);
  new Reader(host, doc, { runs, saveRuns: (r) => { try { saveRuns(doc, r); } catch { /* 저장할 수 없는 곳에서도 보기는 된다 */ } } });
} catch (e) { root.replaceChildren(h('p.broken', null, `이 파일을 열 수 없습니다. ${e.message} 보낸 사람에게 다시 받아 주세요.`)); }
