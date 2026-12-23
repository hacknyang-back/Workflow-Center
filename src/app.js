// 만드는 사람이 쓰는 화면
import { h, btn, iconBtn, icon, modal, toast } from './dom.js';
import { BRAND } from './brand.js';
import { Home } from './home.js';
import { Reader } from './reader.js';
import { Editor } from './editor.js';
import { EXAMPLES, isExample } from './examples/index.js';
import { blankDoc, normalize, uid, review, mimeOf, extOf } from './model.js';
import { listDocs, allReadable, loadDoc, saveDoc, deleteDoc, loadRuns, saveRuns, onOtherWindow } from './store.js';
import { toHtml, toPlain, packFiles, readFile, fileName, saveFile, saveError } from './share.js';
import { getFile, putFile, sweep, fileIds } from './files.js';
import { textToDoc } from './text.js';
import { toPng } from './paint.js';
import { printRun } from './print.js';

const root = document.getElementById('app'), OPEN = 34e6;
const mark = () => { const m = h('span.mark', { 'aria-hidden': 'true' }); m.append(h('i'), h('i'), h('i')); return m; };

const app = {
  view: null,
  show(make, bar) { this.view?.destroy(); this.view = null; root.replaceChildren(bar); const host = h('main.host'); root.append(host); this.view = make(host); },
  find(id) { return EXAMPLES.find((d) => d.id === id) || loadDoc(id); },
  hash(v) { if (location.hash !== v) { this.skip = true; location.hash = v; } },
  logo() { return h('button.logo', { type: 'button', onclick: () => this.home(), 'aria-label': '처음 화면' }, mark(), h('span', null, h('b', null, BRAND.product), h('small', null, `HackNyang ${BRAND.code}`))); },

  home() { this.hash('#home'); document.title = `HackNyang ${BRAND.code} ${BRAND.label}`; this.show((el) => new Home(el, this), h('header.bar', null, this.logo())); },
  bar(doc, mode, at, extra = []) {
    const mine = !isExample(doc.id), seg = (k, name, ic, fn) => h('button', { type: 'button', 'aria-pressed': String(mode === k), onclick: fn }, icon(ic, 17), h('span', null, name));
    return h('header.bar', null, this.logo(), h('strong.dt', null, doc.title), extra[0], h('div.sp'), extra[1],
      mine ? h('div.seg', { role: 'group', 'aria-label': '화면' }, seg('read', '보기', 'page', () => mode !== 'read' && (this.view.flush?.(), this.read(doc.id, at()))), seg('edit', '고치기', 'pen', () => mode !== 'edit' && this.edit(doc.id, at()))) : btn('가져와서 고치기', { onclick: () => this.copy(doc) }, 'pen'),
      btn('내보내기', { class: 'main', onclick: () => { this.view.flush?.(); this.exportBox(doc); } }, 'out'));
  },
  read(id, at = null) {
    const doc = this.find(id); if (!doc) { toast('흐름을 찾을 수 없습니다.'); return this.home(); } this.hash('#read-' + id); document.title = doc.title;
    const keep = (r) => { try { saveRuns(doc, r); } catch { this.full(); } };
    this.show((el) => new Reader(el, doc, { runs: loadRuns(doc), saveRuns: keep, multi: true, at }), this.bar(doc, 'read', () => this.view.cur));
  },
  edit(id, at = null) {
    const doc = loadDoc(id); if (!doc) { toast('흐름을 찾을 수 없습니다.'); return this.home(); } this.hash('#edit-' + id); document.title = doc.title;
    const state = h('span.saved', { role: 'status' }), un = iconBtn('undo', '되돌리기 (Ctrl+Z)', { onclick: () => this.view.back() }), re = iconBtn('redo', '다시 하기 (Ctrl+Y)', { onclick: () => this.view.forth() });
    const bar = this.bar(doc, 'edit', () => this.view.ids()[0] || null, [state, h('div.pairb', null, un, re)]), title = bar.querySelector('.dt');
    const sync = () => { const v = this.view; title.textContent = document.title = doc.title; un.disabled = !v || !v.undo.length; re.disabled = !v || !v.redo.length; if (v?.dirty) state.textContent = '저장하는 중'; };
    this.show((el) => new Editor(el, doc, { at, folders: [...new Set(listDocs().map((d) => d.folder).filter(Boolean))], onState: sync, save: (d) => { try { saveDoc(d); state.textContent = '저장됨'; } catch { state.textContent = '저장 못 함'; this.full(); } } }), bar); sync();
  },
  full() { toast('저장 공간이 가득 찼습니다. 안 쓰는 흐름을 지우거나 파일로 내보내 주세요.'); },
  store(doc) { try { saveDoc(doc); return true; } catch { this.full(); return false; } },
  create() { const d = blankDoc(); if (this.store(d)) this.edit(d.id); },
  adopt(doc) { if (this.store(doc)) this.edit(doc.id); },
  remove(id) { deleteDoc(id); },
  copy(doc, open = true) { const c = normalize({ ...structuredClone(doc), id: uid('d'), title: open ? doc.title : doc.title.slice(0, 74) + ' 복사본', edited: new Date().toISOString() }); if (this.store(c) && open) this.edit(c.id); },

  chooseFile() { const i = h('input', { type: 'file', accept: '.html,.htm,.hnflow,.json,.txt', hidden: true, onchange: () => { if (i.files[0]) this.openFile(i.files[0]); i.remove(); } }); document.body.append(i); i.click(); },
  async openFile(file) { try { if (file.size > OPEN) throw new Error('파일이 너무 큽니다. 34MB까지 열 수 있습니다.'); await this.openText(await file.text(), file.name); } catch (e) { modal('파일을 열 수 없습니다', h('p', null, e.message)); } },
  async openText(text, name) {
    if (/\.txt$/i.test(name)) { const { doc } = textToDoc(text, name.replace(/\.txt$/i, '')); if (!doc.nodes.length) throw new Error('글에서 단계를 찾지 못했습니다. 한 줄에 한 단계씩 적어 주세요.'); return this.adopt(doc); }
    const { doc, run, files } = readFile(text, name), old = this.find(doc.id), plain = (d) => JSON.stringify({ ...toPlain(d), edited: '' });
    // 이미 있는 흐름을 덮어쓰지 않는다. 같은 내용이면 있던 것을 열고, 다르면 따로 하나 더 만든다.
    let same = false; if (old && plain(old) === plain(doc)) { same = true; for (const id of files.keys()) if (!(await getFile(id))) same = false; }
    if (!same) {
      const moved = new Map(); for (const [id, blob] of files) { try { moved.set(id, await putFile(blob)); } catch { throw new Error('붙은 파일을 저장할 공간이 모자랍니다.'); } }
      for (const n of doc.nodes) for (const b of n.blocks) if (b.type === 'file') b.file = moved.get(b.file) || uid('gone');
      if (old) { doc.id = uid('d'); doc.title = doc.title.slice(0, 70) + ' (받은 것)'; } if (!this.store(doc)) return;
    }
    if (run) { const runs = same ? loadRuns(doc) : []; if (!runs.some((r) => JSON.stringify(r.done) === JSON.stringify(run.done) && r.name === run.name)) { try { saveRuns(doc, [run, ...runs]); } catch { this.full(); } } }
    this.read(doc.id); toast(same ? '이미 갖고 있는 흐름입니다.' : `"${doc.title}"을(를) 내 흐름에 넣었습니다.`);
  },

  exportBox(doc) {
    const runs = loadRuns(doc).filter((r) => Object.keys(r.done).length || r.name || Object.keys(r.answers).length), warns = review(doc);
    const withRun = h('input', { type: 'checkbox', id: 'with-run', onchange: () => { pick.hidden = !withRun.checked || runs.length < 2; } }), pick = h('select', { id: 'which-run', hidden: true, 'aria-label': '누구의 기록' }, runs.map((r, i) => h('option', { value: String(i) }, r.name || `기록 ${i + 1}`)));
    const out = async (kind) => {
      try {
        const run = withRun.checked ? runs[+pick.value || 0] : null; let ok;
        if (kind === 'print') { dlg.close(); return printRun(doc, loadRuns(doc)[0]); }
        if (kind === 'png') ok = await saveFile(fileName(doc.title, '.png'), await toPng(doc));
        else { const files = await packFiles(doc), html = kind === 'html', text = html ? toHtml(JSON.parse(document.getElementById('viewer-template').textContent), document.getElementById('fonts').textContent, doc, run, files) : JSON.stringify(toPlain(doc, run, files), null, 1); ok = await saveFile(fileName(doc.title, html ? '.html' : '.hnflow'), text, html ? 'text/html' : 'application/json'); }
        if (ok) { dlg.close(); toast('내보냈습니다.'); }
      } catch (e) { toast(saveError(e)); }
    };
    const way = (k, ic, t, d) => h('button', { type: 'button', 'data-out': k, onclick: () => out(k) }, icon(ic, 24), h('span', null, h('b', null, t), h('small', null, d)));
    const dlg = modal('내보내기', [warns.length > 0 && h('div.warn', null, h('b', null, '이대로 보내도 열리지만, 먼저 볼 것이 있습니다'), h('ul', null, warns.slice(0, 4).map((w) => h('li', null, w.msg)))),
      h('div.outs', null, way('html', 'page', '받는 사람용 파일', '두 번 누르면 바로 열립니다. 칸을 눌러 보고 체크할 수 있고, 고칠 수는 없습니다.'), way('file', 'pen', '고칠 수 있는 파일', '다른 컴퓨터의 이 프로그램에서 열어 이어서 고칩니다. 백업으로도 씁니다.'), way('png', 'image', '그림 한 장', '발표 자료나 문서에 붙일 흐름도 그림입니다.'), way('print', 'tasks', '종이로 뽑기', '단계와 할 일을 표로 뽑습니다.')),
      runs.length > 0 && h('label.ck', null, withRun, h('span', null, '이름과 체크 기록도 넣기', h('small', null, '끄면 할 일만 들어가고, 누가 언제 끝냈는지는 빠집니다.'))), pick]);
  },
  route() { const m = /^#(read|edit)-([a-z0-9_-]{1,40})$/i.exec(location.hash); if (m && m[1] === 'read') this.read(m[2]); else if (m && loadDoc(m[2])) this.edit(m[2]); else this.home(); },
};

addEventListener('hashchange', () => { if (app.skip) { app.skip = false; return; } app.route(); });
const flush = () => app.view?.flush?.();
addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
// 창을 닫으러 갈 때도 방금 친 글자까지 저장되게 한다
addEventListener('blur', flush); document.documentElement.addEventListener('mouseleave', flush);
// 끌어다 놓은 파일: 고치는 중에 칸 위에 놓으면 붙이고, 흐름 파일이면 연다. 주소를 놓아도 창이 넘어가지 않게 막는다
addEventListener('dragover', (e) => { if (e.dataTransfer?.types.some((t) => t === 'Files' || t === 'text/uri-list')) e.preventDefault(); });
addEventListener('drop', (e) => {
  const files = [...(e.dataTransfer?.files || [])]; if (!files.length) { if (e.dataTransfer?.types.includes('text/uri-list')) e.preventDefault(); return; } e.preventDefault();
  const v = app.view, flow = /^(html?|hnflow|json)$/.test(extOf(files[0].name)); if (v instanceof Editor) { for (const el of v.board.els.values()) el.classList.remove('aim'); const id = v.board.overNode(e.clientX, e.clientY) || (v.side.contains(e.target) && v.ids().length === 1 ? v.ids()[0] : null); if (!flow && id) return v.attach(files, id); if (!flow && mimeOf(files[0].name) && extOf(files[0].name) !== 'txt') return toast('파일은 칸 위에 놓아 주세요. 그 칸에 붙습니다.'); }
  app.openFile(files[0]);
});
// Windows 프로그램에서는 흐름 안의 주소를 기본 브라우저로 넘긴다
document.addEventListener('click', (e) => { const a = self.hnOpenLink && e.target.closest?.('a[href^="http"]'); if (a) { e.preventDefault(); self.hnOpenLink(a.href); } });
onOtherWindow((id) => { const v = app.view; if (v instanceof Editor && v.doc.id === id && !v.dirty) { app.edit(id); toast('다른 창에서 고친 내용을 불러왔습니다.'); } });
app.route(); if (allReadable()) sweep(new Set(listDocs().flatMap(fileIds))).catch(() => {});
// Windows 프로그램이 두 번 눌러 연 파일을 건네준다
const given = self.hnOpened || JSON.parse(document.getElementById('opened')?.textContent || 'null');
const whole = async (g) => { if (!(g.parts >= 0)) return g.text; const out = []; for (let i = 0; i < g.parts; i++) out.push(await self.hnPart(i)); return out.join(''); };
if (given) whole(given).then((t) => app.openText(t, given.name)).catch((e) => modal('파일을 열 수 없습니다', h('p', null, e.message)));
