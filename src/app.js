// 만드는 사람이 쓰는 화면
import './look.js';
import { publication } from './publication.js';
import { material } from './material.js';
import { studio } from './studio.js';
import { action, play } from './stage.js';
import { h, btn, iconBtn, icon, modal, toast, menuBtn, confirmBox } from './dom.js';
import { addWords, t } from './i18n.js';
import { WORDS_APP } from './words-app.js';
import { BRAND } from './brand.js';
import { Home } from './home.js';
import { Samples } from './samples.js';
import { Reader } from './reader.js';
import { Editor } from './editor.js';
import { Present } from './present.js';
import { Track, readResult } from './track.js';
import { readRunFile } from './runfile.js';
import { sendBox, myCalendar } from './sendbox.js';
import { findBox } from './find.js';
import { settingsBox } from './settings.js';
import { TEMPLATES, sample, isExample } from './examples/index.js';
import { blankDoc, normalize, uid, isId, review, mimeOf, extOf, flowsOf, usesNew, sameEdition, normalizeRun, PROGRESS, isUsed, blankRun } from './model.js';
import * as store from './store.js';
import { toHtml, toPlain, packFiles, readJson, unpack, fileName, saveFile, saveError, gatherSubs } from './share.js';
import { getFile, putFile, sweep, fileIds } from './files.js';
import { resolve } from './vars.js';
import { textToDoc } from './text.js';
import { mdToDoc, looksMd } from './md.js';
import { changesOf, diffDocs } from './diff.js';
import { History, Compare, whenText } from './history.js';
import { Guide } from './guide.js';
import { toPng } from './paint.js';
import { BACKUP, readBackup, autoBackup, listBackups, keepNow } from './backup.js';
import { backupBox, pickBox } from './backupbox.js';

addWords(WORDS_APP);
const root = document.getElementById('app'), OPEN = 60e6;
const mark = () => { const m = h('span.mark', { 'aria-hidden': 'true' }); m.append(h('i'), h('i'), h('i')); return m; };
const text = (v) => (typeof v === 'string' ? v.slice(0, 40) : '');
const plain = (d) => JSON.stringify({ ...toPlain(d), edited: '' });

// 백업이 하나도 없으면 처음 저장한 뒤에 바로 만든다. 다시 켤 때까지 기다리면 첫날 잃은 것을 되살릴 수 없다
let backed = false; const firstBackup = async () => { if (backed) return; backed = true; if (!(await store.listSafes()).length) await quietly(true); };
// 저절로 하는 백업이 실패하면 한 번은 알린다. 조용히 넘기면 백업이 있는 줄 안다
let told = false; const quietly = (force) => autoBackup(force).catch((e) => { if (!told) { told = true; toast(t('bak.did.' + (e.inner ? 'out' : 'fail'))); } });
// 고치는 흐름 하나를 차례대로 저장한다. 그 사이 다른 창이 고쳤으면 덮어쓰지 않고 알린다.
class Saver {
  constructor(doc, rev, say, onClash) { Object.assign(this, { doc, rev, say, onClash }); this.busy = null; this.again = this.failed = false; this.last = structuredClone(doc); this.keptAt = 0; this.key = doc.id + '.' + uid('h'); }
  // 고치기 시작할 때와 그 뒤로 10분마다, 고치기 전의 모습을 판으로 남긴다. 남기지 못해도 저장은 계속한다
  async keep() { if (Date.now() - this.keptAt < 6e5 || !this.last.nodes.length) return; this.keptAt = Date.now(); await store.addOld(this.last, 'auto').catch(() => {}); }
  save() { if (this.stop) return store.keepHot(this.doc, this.rev, { key: this.key, apart: true }); this.again = true; this.say('saving'); return (this.busy ||= this.loop().finally(() => { this.busy = null; })); }
  // 다 저장됐으면 true. 앞서 실패했으면 한 번 더 해 본다
  async settle() { if (this.failed && !this.busy) this.save(); await this.busy; return !this.failed && !this.stop; }
  async loop() {
    while (this.again && !this.stop) {
      this.again = false; const snap = structuredClone(this.doc); await this.keep();
      try { const r = await store.saveDoc(snap, this.rev); if (r.clash) { this.stop = true; this.failed = false; store.keepHot(this.doc, this.rev, { key: this.key, apart: true }); this.say('clash'); return this.onClash(r); } // 묻는 동안 창이 닫혀도 남게, 묻기 앞에 적어 둔다
        this.rev = r.rev; this.last = snap; this.failed = false; if (!this.again) { store.dropHot(this.key); this.say('saved'); firstBackup(); } } catch { this.failed = true; store.keepHot(snap, this.rev, { key: this.key }); this.say('failed'); return app.full(); }
    }
  }
}

const app = {
  view: null, turn: 0,
  show(make, bar) { this.view?.destroy(); this.view = null; this.saver = null; root.replaceChildren(bar); const host = h('main.host'); root.append(host); this.view = make(host); },
  sample,
  async get(id) { return this.sample(id) || (await store.loadDoc(id)).doc || null; },
  // 지난번에 저장하지 못한 것이 있으면 먼저 되살린다. 아직도 저장할 수 없으면 그 내용을 그대로 연다
  async fresh(id) { const r = await store.revive(id).catch(() => null), now = await store.loadDoc(id); return r?.late && now.doc && now.rev === r.rev ? { ...now, doc: r.late, late: r.key } : { ...now, saved: r?.saved }; },
  subsOf(doc) { return gatherSubs(doc, (id) => this.get(id)); },
  hash(v) { if (location.hash !== v) { this.skip = true; location.hash = v; } },
  logo() { return h('button.logo', { type: 'button', onclick: () => this.home(), 'aria-label': t('home.go') }, mark(), h('span', null, h('b', null, BRAND.product), h('small', null, `HackNyang ${BRAND.code}`))); },
  // 화면을 바꾸기 전에 읽어 올 것이 있다. 그 사이 다른 화면으로 갔으면 그만둔다
  async load(fn) { const turn = ++this.turn; this.view?.flush?.(); await this.saver?.settle(); const v = await fn(); return turn === this.turn ? v : null; },

  async home() { await this.load(async () => true); this.hash('#home'); document.title = `HackNyang ${BRAND.code} ${t('brand.label')}`; this.show((el) => new Home(el, this), h('header.bar', null, this.logo())); },
  async samples() { await this.load(async () => true); this.hash('#samples'); document.title = t('samples'); this.show((el) => new Samples(el, this, (this.pickAt ||= {})), h('header.bar', null, this.logo(), h('strong.dt', null, t('samples')))); },
  bar(doc, mode, at, extra = []) {
    const mine = !isExample(doc.id), seg = (k, name, ic, fn) => h('button', { type: 'button', 'aria-pressed': String(mode === k), onclick: fn }, icon(ic, 17), h('span', null, name));
    return h('header.bar', null, this.logo(), h('strong.dt', null, resolve(doc).title), extra[0], h('div.sp'), extra[1],
      mode==='edit' ? action('studio',()=>studio(this.view),{class:'wide-only'}) : doc.structure && action('play',()=>this.deck(doc),{class:'wide-only'}),
      mine ? h('div.seg', { role: 'group', 'aria-label': t('bar.view') }, seg('read', t('bar.read'), 'page', () => mode !== 'read' && this.read(doc.id, at())), seg('edit', t('bar.edit'), 'pen', () => mode !== 'edit' && this.edit(doc.id, at()))) : btn(t('take'), { onclick: () => this.copy(doc) }, 'pen'),
      h('button.btn.wide-only', { type: 'button', onclick: () => this.present(doc, at()) }, icon('show', 18), h('span', null, t('show.name'))),
      btn(t('out'), { class: 'main', onclick: () => { this.view.flush?.(); this.exportBox(doc); } }, 'out'),
      menuBtn(t('more'), () => this.tools(doc, mode, at)));
  },
  deck(doc) {
    const view=this.view;
    if(view instanceof Reader){view.stop();return play(view.doc,'',id=>view.go(id));}
    return play(doc);
  },
  tools(doc, mode, at) { return [mode==='edit'&&['image',t('lab.import'),()=>material(this.view)],mode==='edit'&&['flow',t('lab.studio'),()=>studio(this.view)], doc.structure&&['show',t('lab.play'),()=>this.deck(doc)], ['show', t('show.name'), () => this.present(doc, at())], ['book', t('guide'), () => this.guide(doc)], !isExample(doc.id) && ['history', t('past'), () => this.past(doc.id)], ['table', t('track.of'), () => this.track(doc.id)], ['find', t('find'), () => this.find(), 'Ctrl+K'], ['look', t('look.title'), () => this.settings()]]; },
  settings() { settingsBox({ onLang: () => this.route() }); },
  find() { if (document.querySelector('.find-box')) return; findBox(async () => [...(await store.loadAll()).map(resolve), ...TEMPLATES], (id, node) => this.read(id, node)); },
  async present(doc, at = null) {
    if (document.querySelector('.present')) return;
    if (this.view instanceof Reader) {
      const reader = this.view;
      reader.stop();
      return new Present(reader.doc, { subs: reader.subs, at: reader.cur,
        onClose: (id) => { if (id && this.view === reader) reader.go(id, { record: false }); } });
    }
    const subs = await this.subsOf(doc);
    new Present(resolve(doc), { subs: new Map([...subs].map(([k, d]) => [k, resolve(d)])), at });
  },
  async guide(doc, kind, run = null) { if (document.querySelector('.guide-box')) return; this.view?.flush?.(); const subs = await this.subsOf(doc); new Guide(resolve(doc), { kind, run, subs: new Map([...subs].map(([k, d]) => [k, resolve(d)])) }); },
  // ── 판 기록 ──
  async past(id) {
    const got = await this.load(() => store.loadDoc(id)); if (!got) return; if (!got.doc) return this.lost(got); const { doc } = got; this.hash('#past-' + id); document.title = resolve(doc).title;
    const swap = (o) => ({ ...structuredClone(o.doc), id, edited: new Date().toISOString() });
    this.show((el) => new History(el, { doc, load: () => store.listOlds(id), drop: (no) => store.dropOld(no).catch(() => this.full()), name: (n) => store.addOld(doc, 'named', n).catch(() => this.full()), apart: (o) => this.copy(o.doc), people: async () => (await store.loadRuns(doc)).filter(isUsed).length, restore: async (o) => { if (await this.replace(swap(o))) { await this.edit(id); toast(t('past.done')); } } }),
      h('header.bar', null, this.logo(), h('strong.dt', null, resolve(doc).title), h('div.sp'), btn(t('past.close'), { onclick: () => this.edit(id) }, 'pen')));
  },
  // 있던 것을 판으로 남긴 뒤에 새 내용으로 바꾼다. 판을 남기지 못하면 바꾸지 않는다
  async replace(doc) { try { const now = await store.loadDoc(doc.id); if (now.doc) await store.addOld(now.doc, 'back'); const r = await store.saveDoc(doc, now.rev || 0); if (!r.ok) toast(t('save.fail')); return !!r.ok; } catch { this.full(); return false; } },
  lost(r) { toast(t(r?.bad ? 'doc.damaged' : 'doc.lost')); return this.home(); },

  // ── 진행 관리 ──
  async track(flow = '') { await this.load(async () => true); this.hash('#track'); document.title = t('track'); this.show((el) => new Track(el, this, { load: () => this.trackData() }, { flow }), h('header.bar', null, this.logo(), h('strong.dt', null, t('track')))); },
  async trackData() {
    const runs = new Map((await store.rawRuns()).map((r) => [r.id, r.runs])), docs = [...await store.loadAll(), ...TEMPLATES.filter((d) => runs.get(d.id)?.length)], out = [];
    for (const d of docs) { const subs = await this.subsOf(d), look = resolve(d), kids = new Map([...subs].map(([k, x]) => [k, resolve(x)])); out.push({ doc: look, subs: kids, archived:(runs.get(d.id)||[]).filter(r=>!sameEdition(r,d,subs)).length, runs: (runs.get(d.id) || []).filter(r=>sameEdition(r,d,subs)).map((r) => normalizeRun(r, d, subs)) }); } return out;
  },
  changeRun(id, run, fn) { return store.changeRun(id, run, fn).catch(() => this.full()); },
  dropRun(id, run) { return store.dropRun(id, run).catch(() => this.full()); },
  chooseRuns() { const i = h('input', { type: 'file', accept: '.hnrun,.json', multiple: true, hidden: true, onchange: () => { this.takeRuns([...i.files]); i.remove(); } }); document.body.append(i); i.click(); },
  // 진행 파일을 여러 개 읽는다. 하나가 깨졌어도 나머지는 읽고, 파일마다 어떻게 됐는지 알려 준다
  async takeRuns(files) {
    const out = []; if (!files.length) return;
    for (const f of files.slice(0, 500)) { try { if (/^html?$/.test(extOf(f.name))) throw new Error(t('run.html')); if (f.size > 4e6) throw new Error(t('run.big')); out.push(await this.takeRun(readJson(await f.text(), f.name))); } catch (e) { out.push({ name: f.name, ok: false, msg: e.message }); } }
    if (this.view instanceof Track) await this.view.reload(); else await this.track(); readResult(out);
  },
  async takeRun(raw) {
    const got = readRunFile(raw); if (!isId(got.run.id)) throw Error(t('run.bad')); const doc = await this.get(got.id); if (!doc) return { name: text(raw.run.name), title: got.title, ok: false, msg: t('take.noflow') };
    if(!doc.structure&&raw.run.edition==='legacy') delete raw.run.edition;
    if ((doc.structure?.edition || raw.run.edition) && raw.run.edition !== doc.structure?.edition ||
        !doc.structure && raw.doc.edited && doc.edited && raw.doc.edited!==doc.edited && Object.keys(raw.run.answers||{}).length)
      return {name:'',title:got.title,ok:false,msg:t('lab.other')};
    const subs = await this.subsOf(doc);
    for(const [key,sub] of subs)if(raw.run.subs?.[key]&&raw.run.subs[key].edition!==sub.structure?.edition)return {name:'',title:got.title,ok:false,msg:t('lab.other')};
    const run = normalizeRun({ ...raw.run, sent: got.sent, sourceSent: got.sourceSent }, doc, subs); run.sent = got.sent; if (typeof raw.run.id !== 'string') run.id = uid('r');
    const twin = run.name && (await store.loadRuns(doc)).some((r) => r.name === run.name && r.id !== run.id), how = await store.putRun(doc.id, run); return { name: run.name || t('track.noname'), title: resolve(doc).title, ok: how === 'new' || how === 'newer', msg: [how==='otherEdition'?t('lab.other'):t('take.' + how), run.lost && t('take.lost', { n: run.lost }), how === 'new' && twin && t('take.twin')].filter(Boolean).join(' ') };
  },

  async read(id, at = null, runId = null, changes = null) {
    const got = await this.load(async () => { const r = this.sample(id) ? { doc: this.sample(id) } : await this.fresh(id); if (!r.doc) return r; const subs = await this.subsOf(r.doc); return { ...r, subs, runs: await store.loadRuns(r.doc, subs) }; }); if (!got) return; if (!got.doc) return this.lost(got);
    got.runs.sort((a, b) => (b.id === runId) - (a.id === runId) || !!a.sent - !!b.sent); if (!runId && got.runs[0]?.sent) got.runs.unshift(blankRun()); // 받은 사람의 기록에 내 표시가 남지 않게, 고르지 않았으면 내 기록을 연다
    const { doc, runs } = got, subs = new Map([...got.subs].map(([k, d]) => [k, resolve(d)])); this.hash('#read-' + id); document.title = resolve(doc).title; const fail = () => this.full();
    const keeper = { change: (run, fn) => store.changeRun(id, run, fn).catch(fail), drop: (run) => store.dropRun(id, run.id).catch(fail) };
    this.show((el) => new Reader(el, resolve(doc), { subs, runs, keeper, multi: true, at, changes, onShow: () => this.present(doc), onSend: async (run) => { await keeper.change(run, () => {}); sendBox(resolve(doc), subs, run, (fn) => this.view instanceof Reader && this.view.change(fn, { whole: true })); }, onCalendar: (run) => myCalendar(resolve(doc), subs, run) }), this.bar(doc, 'read', () => (this.view.path.length ? this.view.path[0].cur : this.view.cur)));
  },
  async edit(id, at = null) {
    const got = await this.load(() => this.fresh(id)); if (!got) return; if (!got.doc) return this.lost(got);
    const { doc, rev } = got; this.hash('#edit-' + id); document.title = doc.title;
    const state = h('span.saved', { role: 'status' }), un = iconBtn('undo', t('ed.undo.tip'), { onclick: () => this.view.back() }), re = iconBtn('redo', t('ed.redo.tip'), { onclick: () => this.view.forth() });
    const bar = this.bar(doc, 'edit', () => this.view.ids()[0] || null, [state, h('div.pairb', null, un, re)]), title = bar.querySelector('.dt'), saver = new Saver(doc, rev, (k) => { state.textContent = t('save.' + k); state.classList.toggle('bad', k === 'failed' || k === 'clash'); }, (r) => this.clash(doc, r, saver.key));
    const sync = () => { const v = this.view; title.textContent = document.title = doc.title; un.disabled = !v || !v.undo.length; re.disabled = !v || !v.redo.length; if (v?.dirty) state.textContent = t('save.saving'); };
    this.show((el) => new Editor(el, doc, { at, folders: store.folderNames(), flows: () => store.listHeads(), onState: sync, save: () => saver.save(), settle: () => saver.settle(), openFlow: (x) => this.edit(x), newFlow: async (name) => { const d = blankDoc(name); return (await this.store(d)) ? d.id : null; } }), bar); this.saver = saver; sync(); if (got.late) { saver.key = got.late; saver.failed = true; saver.say('failed'); } else if (got.saved) toast(t('hot.saved', { n: got.saved }));
  },
  // 두 창에서 함께 고쳤을 때: 어느 쪽도 조용히 잃지 않게 묻는다
  clash(doc, r, key) {
    let done = false; const mine = structuredClone(doc), end = async (fn) => { done = true; d.close(); await fn(); }, drop = () => store.dropHot(key); // 고른 대로 된 뒤에만 사본을 지운다. 저장하지 못하면 다음에 켤 때 되살린다
    const apart = async () => { const c = normalize({ ...mine, id: uid('d'), title: mine.title.slice(0, 66) + ' ' + t('clash.mine') }); if (await this.store(c)) { drop(); await this.edit(c.id); toast(t('clash.apart.done')); } };
    const d = modal(t('clash.title'), [h('p', null, t(r.gone ? 'clash.gone' : 'clash.text', { n: mine.title })), h('p.dim', null, t('clash.tip'))], [
      !r.gone && btn(t('clash.theirs'), { class: 'ghost', onclick: () => end(async () => { drop(); this.saver = null; await this.edit(doc.id); }) }),
      btn(t(r.gone ? 'clash.back' : 'clash.over'), { onclick: () => end(async () => { const s = await store.saveDoc(mine, 0, { force: true }).catch(() => null); if (!s) return this.full(); drop(); await this.edit(doc.id); }) }),
      btn(t('clash.apart'), { class: 'main', onclick: () => end(apart) })]); d.addEventListener('close', () => { if (!done) apart(); }); // 그냥 닫아도 잃지 않는다
  },
  full() { toast(t('save.full')); },
  // 저장소가 열리지 않을 때: 새로 만들고, 바깥 폴더의 백업에서 되살리게 한다
  async rebuild() { if (!(await confirmBox(t('home.rebuild'), t('home.rebuild.tip'), t('home.rebuild.ok'), true))) return; try { await store.startOver(); } catch { /* 아래에서 알린다 */ } await this.home(); if (store.lasting()) this.backup(); else toast(t('home.rebuild.no')); },
  async store(doc, rev = 0) { try { const r = await store.saveDoc(doc, rev); if (r.ok) firstBackup(); return !!r.ok; } catch { this.full(); return false; } },
  async create() { const d = blankDoc(); if (await this.store(d)) this.edit(d.id); },
  async adopt(doc) { if (await this.store(doc)) this.edit(doc.id); },
  async copy(doc, open = true) { const c = normalize({ ...structuredClone(doc), id: uid('d'), title: open ? doc.title : doc.title.slice(0, 74) + ' ' + t('copy.of'), edited: new Date().toISOString() }); if(await this.store(c))return open?this.edit(c.id):c.id; },

  chooseFile() { const i = h('input', { type: 'file', accept: '.html,.htm,.hnflow,.hnrun,.hnback,.json,.txt,.md,.markdown', hidden: true, onchange: () => { if (i.files[0]) this.openFile(i.files[0]); i.remove(); } }); document.body.append(i); i.click(); },
  async openFile(file) { try { if (file.size > OPEN) throw new Error(t('bad.big')); await this.openText(await file.text(), file.name); } catch (e) { this.badFile(e); } },
  badFile(e) { modal(t('bad.title'), h('p', null, e.message)); },
  async openText(text, name) {
    if (/\.(md|markdown|txt)$/i.test(name) && text.length > 3e6) throw new Error(t('bad.text.big'));
    if (/\.(md|markdown)$/i.test(name) || (/\.txt$/i.test(name) && looksMd(text))) return this.fromMd(text, name.replace(/\.\w+$/, ''));
    if (/\.txt$/i.test(name)) { const { doc } = textToDoc(text, name.replace(/\.txt$/i, '')); if (!doc.nodes.length) throw new Error(t('bad.text')); return this.adopt(doc); }
    const raw = readJson(text, name); if (raw?.format === PROGRESS) { const r = await this.takeRun(raw); await this.track(); return readResult([r]); }
    if (raw?.format === BACKUP) return pickBox(this, readBackup(raw));
    const { doc, subs, run, files } = unpack(raw), all = [doc, ...subs.values()];
    const had = new Map(); for (const d of all) { const o = await this.get(d.id); if (o) had.set(d.id, o); } const differ = new Set(all.filter((d) => had.has(d.id) && plain(had.get(d.id)) !== plain(d)).map((d) => d.id));
    const was = had.get(doc.id); let over = false; if (was && !isExample(doc.id) && differ.size) { const kids = [...subs.values()].filter((d) => differ.has(d.id) && !isExample(d.id)).map((d) => [had.get(d.id), d]), how = await this.ask(was, doc, kids); if (how === 'stop') return; over = how === 'over'; }
    await this.takeFiles(files, all);
    // 이미 있는 흐름을 덮어쓰지 않는다. 같은 내용이면 있던 것을 열고, 다르면 따로 하나 더 만든다.
    // 하위 흐름이 새 번호를 받으면 그것을 여는 흐름도 새로 두어야 새 하위 흐름으로 이어진다.
    const apart = (id) => had.has(id) && differ.has(id) && (!over || isExample(id)); for (let more = true; more;) { more = false; for (const d of all) if (had.has(d.id) && !differ.has(d.id) && flowsOf(d).some(apart)) { differ.add(d.id); more = true; } }
    const ids = new Map(all.filter((d) => apart(d.id)).map((d) => [d.id, uid('d')])), same = !!was && !differ.has(doc.id), fresh = [], swap = [], pairs = [];
    for (const d of all) { const old = had.get(d.id); if (old && !differ.has(d.id)) continue; if (ids.has(d.id)) { d.id = ids.get(d.id); if (d === doc) d.title = d.title.slice(0, 70) + ' ' + t('received'); } else if (old) { swap.push(d); continue; } fresh.push(d); }
    for (const d of [...fresh, ...swap]) for (const n of d.nodes) for (const b of n.blocks) if (b.type === 'flow' && ids.has(b.flow)) b.flow = ids.get(b.flow);
    for (const d of fresh.reverse()) if (!(await this.store(d))) return; for (const d of swap) { pairs.push([resolve(had.get(d.id)), resolve(d)]); if (!(await this.replace(d))) return; }
    if (run) { if (run.subs) for (const [a, b] of ids) if (run.subs[a]) { run.subs[b] = run.subs[a]; delete run.subs[a]; } const runs = same || over ? await store.loadRuns(doc) : []; if (!runs.some((r) => JSON.stringify(r.done) === JSON.stringify(run.done) && r.name === run.name)) { run.id = uid('r'); await store.changeRun(doc.id, run).catch(() => this.full()); } } // 늘 새 기록으로 넣는다. 파일에 적힌 번호를 믿으면 남의 기록을 덮어쓸 수 있다
    await this.read(doc.id, null, null, over ? changesOf(pairs, was.edited) : null); toast(same && !over ? t('open.same') : t(over ? 'open.over' : 'open.done', { n: doc.title }));
  },

  // 붙은 파일부터 넣는다. 같은 번호에 다른 파일이 이미 있으면 새 번호를 준다. mine 이면 내 백업이라, 파일이 빠져 있어도 이 컴퓨터에 있는 것을 그대로 쓴다
  async takeFiles(files, docs, mine = false) {
    const moved = new Map(); for (const [id, blob] of files) { try { moved.set(id, await putFile(blob, id)); } catch { throw new Error(t('bad.room')); } }
    for (const n of docs.flatMap((d) => d.nodes)) for (const b of n.blocks) if (b.type === 'file') b.file = moved.get(b.file) || (!mine && await getFile(b.file) ? uid('gone') : b.file);
  },
  // ── 백업과 되살리기 ──
  backup() { if (!document.querySelector('.bak-box')) return backupBox(this); },
  async state(doc) { const now = await store.loadDoc(doc.id); return now.bad ? 'broken' : !now.doc ? 'gone' : plain(now.doc) === plain(doc) ? 'same' : 'changed'; },
  // 지금 것과 다르면 지금 것을 판 기록에 남긴 뒤에 바꾼다. 하나가 안 돼도 나머지는 한다
  async restore(got, ids, withRuns) {
    let n = 0, fail = 0, runs = 0; if (withRuns && await this.runsLost(got) && !(await this.keepFirst('bak.do', 'bak.nokeep', 'bak.do'))) return; const docs = [...got.docs.values()].filter((d) => ids.has(d.id)); try { await this.takeFiles(got.files, docs, true); } catch (e) { return this.badFile(e); }
    for (const d of docs) { if (isExample(d.id)) d.id = uid('d'); const now = await store.loadDoc(d.id); try { const ok = now.bad ? (await store.saveDoc(d, 0, { force: true })).ok : await this.replace(d); if (ok) n++; else fail++; } catch { fail++; } }
    if (withRuns) for (const [id, l] of got.runs) { const doc = await this.get(id); if (!doc) continue; const subs = await this.subsOf(doc); const matching=l.filter(r=>sameEdition(r,doc,subs));
      fail+=l.length-matching.length;
      runs += await store.mergeRuns(id, matching.map((r) => normalizeRun(r, doc, subs))).catch(() => { fail++; return 0; }); }
    await this.home(); toast(t(fail ? 'bak.part' : 'bak.done', { n, r: runs, f: fail }));
  },
  // 되돌릴 수 없는 일을 하기 앞에 백업을 남긴다. 남기지 못했으면 그렇다고 말하고 다시 묻는다
  async keepFirst(title, text, yes, vals) { const r = await keepNow().catch((e) => e.inner || 'fail'); return r === 'made' || r === 'same' || confirmBox(t(title), t(text, vals), t(yes), true); },
  // 백업의 진행 기록이 지금 것을 바꾸는 수
  async runsLost(got) { let n = 0; for (const [id, l] of got.runs) n += await store.runsLost(id, l); return n; },
  async fromMd(text, name) {
    const r = mdToDoc(text, name.slice(0, 80)); if (!r.doc.nodes.length) throw new Error(t('bad.text')); await this.adopt(r.doc); const l = r.lost, say = [l.image && t('md.image', { n: l.image }), l.table && t('md.table', { n: l.table }), l.html && t('md.html', { n: l.html }), l.cut && t('md.cut', { n: l.cut }), l.extra && t('md.extra', { n: l.extra })].filter(Boolean);
    if (say.length) modal(t('md.title'), [h('p', null, t('md.text')), h('ul.dots', null, say.map((x) => h('li', null, x)))]); else toast(t('md.done', { n: r.doc.nodes.length }));
  },
  // 같은 흐름의 다른 판을 열었다: 바꿀지, 따로 둘지 묻는다
  ask(old, doc, kids = []) {
    return new Promise((ok) => {
      let done = 'stop', cmp = null; const d = modal(t('same.title', { n: resolve(old).title }), [h('p', null, t('same.text')), kids.length > 0 && h('div.warn', null, h('b', null, t('same.subs')), h('ul', null, kids.map(([a, b]) => h('li', null, resolve(a).title + ': ' + (diffDocs(resolve(a), resolve(b)).list.slice(0, 6).map((c) => `${c.title} (${c.what || t('diff.is.' + c.kind)})`).join(', ') || t('same.subs.look')))))), h('div.compare-host')], [btn(t('same.apart'), { onclick: () => { done = 'apart'; d.close(); } }), btn(t('same.over'), { class: 'main', onclick: () => { done = 'over'; d.close(); } })], { wide: true }); d.classList.add('same-box');
      cmp = new Compare(d.querySelector('.compare-host')); cmp.show(old, doc); d.addEventListener('close', () => { cmp.destroy(); ok(done); });
    });
  },

  async exportBox(doc) {
    const subs = await this.subsOf(doc), every = await store.loadRuns(doc, subs), runs = every.filter(isUsed).sort((a, b) => !!a.sent - !!b.sent), warns = review(doc, { has: (id) => subs.has(id) || !flowsOf(doc).includes(id) }), look = resolve(doc), all = [doc, ...subs.values()];
    // 지난번에 내보낸 판과 견준다. 하위 흐름도는 그때쯤의 판을 찾는다
    const sent = isExample(doc.id) ? [] : (await store.listOlds(doc.id)).filter((o) => o.why === 'sent' && o.doc && plain(o.doc) !== plain(doc)).slice(0, 20), kids = new Map(); for (const d of subs.values()) kids.set(d.id, (await store.listOlds(d.id)).filter((o) => o.why === 'sent' && o.doc));
    const since = (o) => o && changesOf([[resolve(o.doc), look], ...[...subs.values()].map((d) => { const p = kids.get(d.id).find((x) => Date.parse(x.at) <= Date.parse(o.at) + 6e4); return p && [resolve(p.doc), resolve(d)]; }).filter(Boolean)], o.at, true);
    const tell = h('input', { type: 'checkbox', id: 'with-since', checked: true, onchange: () => say() }), base = h('select', { 'aria-label': t('out.since.base'), onchange: () => say() }, sent.map((o) => h('option', { value: o.no }, whenText(o.at)))), said = h('small', { role: 'status' }), chosen = () => (sent.length && tell.checked ? since(sent.find((o) => String(o.no) === base.value)) : null), say = () => { const c = chosen(); base.hidden = !tell.checked || sent.length < 2; said.textContent = tell.checked ? (c ? t('out.since.n', { n: c.list.length }) : t('diff.nothing')) : ''; };
    const withRun = h('input', { type: 'checkbox', id: 'with-run', onchange: () => { pick.hidden = !withRun.checked; } }), pick = h('select', { id: 'which-run', hidden: true, 'aria-label': t('out.whose') }, runs.map((r, i) => h('option', { value: String(i) }, r.name || t('run.noname', { n: i + 1 }))));
    const out = async (kind) => {
      try {
        if(kind==='html'&&all.some(d=>d.structure))return student();
        const run = withRun.checked ? runs[+pick.value || 0] : null; let ok;
        if (kind === 'guide') { dlg.close(); return this.guide(doc, run ? 'list' : 'manual', run); }
        if (kind === 'png') ok = await saveFile(fileName(look.title, '.png'), await toPng(look));
        else { const files = await packFiles(all), html = kind === 'html', changes = chosen(), text = html ? toHtml(JSON.parse(document.getElementById('viewer-template').textContent), document.getElementById('fonts').textContent, doc, run, files, { subs, changes, title: look.title }) : JSON.stringify(toPlain(doc, run, files, { subs, changes }), null, 1); if (text.length > OPEN || new Blob([text]).size > OPEN) return toast(t('out.big')); ok = await saveFile(fileName(look.title, html ? '.html' : '.hnflow'), text, html ? 'text/html' : 'application/json'); if (ok) for (const d of all) if (!isExample(d.id)) await store.addOld(d, 'sent').catch(() => {}); }
        if (ok) { dlg.close(); toast(kind === 'png' ? t('out.done') : t(kind === 'html' ? 'out.sent' : 'out.saved', { n: fileName(look.title, kind === 'html' ? '.html' : '.hnflow') })); }
      } catch (e) { toast(saveError(e)); }
    };
    const way = (k, ic) => h('button', { type: 'button', 'data-out': k, onclick: () => out(k) }, icon(ic, 24), h('span', null, h('b', null, t('out.' + k)), h('small', null, t(`out.${k}.tip`))));
    const student=()=>publication(doc,async (kind,copy,files,images)=>{
      if(kind==='sheet'){dlg.close();new Guide(copy,{worksheet:true,images});return true;}
      const edit=kind==='studentEdit';
      if(edit)copy.id=uid('d');
      const data=edit?JSON.stringify(toPlain(copy,null,files)):toHtml(JSON.parse(document.getElementById('viewer-template').textContent),document.getElementById('fonts').textContent,copy,null,files);
      if(new Blob([data]).size>OPEN)throw Error(t('out.big'));
      const ok=await saveFile(fileName(copy.title+'-'+kind,edit?'.hnflow':'.html'),data,edit?'application/json':'text/html');
      if(ok){dlg.close();if(!isExample(doc.id))await store.addOld(doc,'sent').catch(()=>{});}
      return ok;
    });
    const dlg = modal(t('out'), [h('div.labrow',null,action('student',student,{class:'main'}),action('key',()=>{dlg.close();this.guide(doc,'manual');}),action('checklist',()=>{dlg.close();this.guide(doc,'list',withRun.checked?runs[+pick.value||0]:null);}),doc.structure&&action('poster',()=>{dlg.close();this.guide(doc,'poster');})),
      h('small.dim',null,t('lab.original')),doc.structure&&h('small.dim',null,t('lab.vfour')),warns.length > 0 && h('div.warn', null, h('b', null, t('out.warn')), h('ul', null, warns.slice(0, 4).map((w) => h('li', null, w.msg)))),
      h('div.outs', null, way('html', 'page'), way('file', 'pen'), way('png', 'image'), way('guide', 'print')),
      sent.length > 0 && h('div.since-pick', null, h('label.ck', null, tell, h('span', null, t('out.since'), h('small', null, t('out.since.tip')), said)), base),
      subs.size > 0 && h('p.dim', null, t('out.subs', { n: subs.size })), usesNew(doc) && h('p.dim', null, t('out.new')),
      runs.length > 0 && h('label.ck', null, withRun, h('span', null, t('out.run'), h('small', null, t('out.run.tip')))), pick]); say();
  },
  async route() { if (location.hash === '#track') return this.track(); if (location.hash === '#samples') return this.samples(); const m = /^#(read|edit|past)-([a-z0-9_-]{1,40})$/i.exec(location.hash); if (m && m[1] === 'past' && store.hasDoc(m[2])) return this.past(m[2]); if (m && (m[1] === 'read' || !store.hasDoc(m[2]))) return this.read(m[2]); if (m?.[1] === 'edit') return this.edit(m[2]); return this.home(); },
  // 어디서도 쓰지 않는 붙은 파일을 치운다. 하나라도 읽지 못하는 흐름이 있으면 하지 않는다
  async tidyFiles() { if (!(await store.allReadable())) return; const keep = new Set((await store.loadAll()).flatMap(fileIds)); for (const s of await store.listSafes()) for (const id of s.files || []) keep.add(id); for (const o of await store.allOlds()) try { for (const id of fileIds(JSON.parse(o.json))) keep.add(id); } catch { return; } await sweep(keep); },
};

addEventListener('hashchange', () => { if (app.skip) { app.skip = false; return; } app.route(); });
const flush = () => app.view?.flush?.();
// 창이 닫힐 때는 저장소에 다 적지 못할 수 있어, 바로 적히는 곳에 마지막 모습을 남긴다
const leave = () => { flush(); const s = app.saver; if (s && !s.stop && (s.busy || s.failed)) store.keepHot(s.doc, s.rev, { key: s.key }); };
addEventListener('pagehide', leave); document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });
// 창을 닫으러 갈 때도 방금 친 글자까지 저장되게 한다
addEventListener('blur', flush); document.documentElement.addEventListener('mouseleave', flush);
document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open],.present,.guide-box')) { e.preventDefault(); app.find(); } });
// 끌어다 놓은 파일: 고치는 중에 칸 위에 놓으면 붙이고, 흐름 파일이면 연다. 주소를 놓아도 창이 넘어가지 않게 막는다
addEventListener('dragover', (e) => { if (e.dataTransfer?.types.some((x) => x === 'Files' || x === 'text/uri-list')) e.preventDefault(); });
addEventListener('drop', (e) => {
  const files = [...(e.dataTransfer?.files || [])]; if (!files.length) { if (e.dataTransfer?.types.includes('text/uri-list')) e.preventDefault(); return; } e.preventDefault();
  const v = app.view, flow = /^(html?|hnflow|hnrun|json)$/.test(extOf(files[0].name)); if (v instanceof Editor) { for (const el of v.board.els.values()) el.classList.remove('aim'); const id = v.board.overNode(e.clientX, e.clientY) || (v.side.contains(e.target) && v.ids().length === 1 ? v.ids()[0] : null); if (!flow && id) return v.attach(files, id); if (!flow && mimeOf(files[0].name) && !['txt', 'md'].includes(extOf(files[0].name))) return toast(t('drop.node')); }
  if (files.length > 1 && files.every((f) => extOf(f.name) === 'hnrun')) return app.takeRuns(files);
  app.openFile(files[0]);
});
// Windows 프로그램에서는 흐름 안의 주소를 기본 브라우저로 넘긴다
for (const k of ['click', 'auxclick']) document.addEventListener(k, (e) => { const a = self.hnOpenLink && e.button < 2 && e.target.closest?.('a[href^="http"]'); if (a) { e.preventDefault(); Promise.resolve(self.hnOpenLink(a.href)).then((ok) => { if (ok === false) toast(t('link.no')); }); } }); // 가운데 단추로 눌러도 창 안에 바깥 페이지를 띄우지 않는다
store.onOtherWindow(async (what, id) => {
  const v = app.view; if (what === 'doc') { if (v instanceof Editor && v.doc.id === id && !v.dirty && !app.saver?.busy && !app.saver?.failed && !document.querySelector('dialog[open]') && store.hasDoc(id)) { const at = v.ids()[0] || null; await app.edit(id, at); toast(t('other.loaded')); } else if (v instanceof Home) v.reload(); }
  else if (what === 'runs' && v instanceof Reader && v.top.id === id) v.sync(await store.loadRuns(v.top, v.subs)); else if (v instanceof Track) v.reload();
});

// Windows 프로그램이 두 번 눌러 연 파일을 건네준다
const given = self.hnOpened || JSON.parse(document.getElementById('opened')?.textContent || 'null');
const whole = async (g) => { if (!(g.parts >= 0)) return g.text; const out = []; for (let i = 0; i < g.parts; i++) out.push(await self.hnPart(i)); return out.join(''); };
(async () => {
  const got = await store.openStore(); await app.route(); if (got.saved) toast(t('hot.saved', { n: got.saved }));
  if (given) await whole(given).then((x) => app.openText(x, given.name)).catch((e) => app.badFile(e));
  // 자료가 모두 사라졌는데 백업이 있으면 알려 준다
  if (!store.listHeads().length && app.view instanceof Home && (await listBackups()).length) app.view.hint();
  await quietly(); app.tidyFiles().catch(() => {}); setInterval(() => { if (!document.hidden && !app.saver?.busy) quietly(); }, 31 * 6e4);
})();
