// 첫 화면: 내 흐름 목록과 예제
import { h, put, btn, iconBtn, icon, modal, confirmBox } from './dom.js';
import { thumb } from './paint.js';
import { listDocs, lasting } from './store.js';
import { EXAMPLES } from './examples/index.js';
import { BRAND } from './brand.js';
import { textToDoc } from './text.js';
import { shortDay } from './model.js';

const facts = (d) => { const s = d.nodes.filter((n) => n.kind === 'step').length, b = d.nodes.filter((n) => n.kind === 'branch').length; return [`${s}단계`, b && `갈림길 ${b}곳`].filter(Boolean).join(', '); };
const when = (iso) => { const d = new Date(iso), days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 864e5); return Number.isNaN(+d) ? '' : days <= 0 ? '오늘 고침' : days === 1 ? '어제 고침' : shortDay(d) + ' 고침'; };
const SAMPLE = '제목: 서버 신청\n신청서 쓰기 (신청자)\n- 쓰임새와 기간 적기 @신청자\n? 팀장이 승인했나요\n예 = 서버 만들기\n아니요 = 신청서 쓰기\n서버 만들기 (IT팀)\n- 계정과 접속 주소 보내기 @IT팀 D+1\n끝';

export class Home {
  constructor(root, app) {
    this.app = app; this.q = ''; this.folder = null; this.docs = listDocs();
    this.list = h('div.shelf'); this.tabs = h('div.tabs', { role: 'group', 'aria-label': '묶음' });
    this.el = h('div.home', null,
      h('div.home-top', null, h('div', null, h('h1', null, '업무 흐름도'), h('p', null, '일이 어떻게 흘러가는지 칸과 선으로 그리고, 칸마다 지시사항, 문서, 영상을 넣어 둡니다.')), h('div.news', null, btn('새 흐름', { class: 'main big', onclick: () => app.create() }, 'plus'), btn('글로 적어 만들기', { onclick: () => this.typed() }, 'text'), btn('파일 열기', { onclick: () => app.chooseFile() }, 'open'))),
      !lasting() && h('p.warn', null, '이 미리 보기에서는 창을 닫으면 만든 흐름이 사라집니다. 남겨 두려면 내보내기로 파일을 저장해 주세요.'),
      h('section', null, h('div.sec', null, h('h2', null, '내 흐름'), this.tabs, this.docs.length > 5 && h('input.search', { type: 'search', placeholder: '이름이나 칸 제목으로 찾기', 'aria-label': '찾기', oninput: (e) => { this.q = e.target.value.trim().toLowerCase(); this.draw(); } })), this.list),
      h('section', null, h('div.sec', null, h('h2', null, '예제'), h('p.dim', null, '열어 보고, 마음에 들면 가져와서 우리 회사에 맞게 고치세요.')), h('div.shelf', null, EXAMPLES.map((d) => this.card(d, true)))),
      h('footer', null, `HackNyang ${BRAND.code} ${BRAND.version}. 만든 흐름은 이 컴퓨터에만 저장되고 밖으로 보내지 않습니다.`));
    root.append(this.el); this.draw(); this.paintAll(); document.fonts?.ready.then(() => this.el.isConnected && this.paintAll());
  }
  destroy() { this.el.remove(); }
  paintAll() { for (const c of this.el.querySelectorAll('canvas')) if (c.flow) thumb(c, c.flow, 320, 132); }
  draw() {
    const folders = [...new Set(this.docs.map((d) => d.folder).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko')); if (this.folder && !folders.includes(this.folder)) this.folder = null;
    put(this.tabs, folders.length > 0 && [null, ...folders].map((f) => h('button', { type: 'button', 'aria-pressed': String(this.folder === f), onclick: () => { this.folder = f; this.draw(); } }, f || '모두')));
    const hit = (d) => (!this.folder || d.folder === this.folder) && (!this.q || [d.title, d.summary, d.folder, ...d.nodes.map((n) => n.title)].join('\n').toLowerCase().includes(this.q)), l = this.docs.filter(hit);
    put(this.list, l.length ? l.map((d) => this.card(d, false)) : h('div.none-yet', null, this.docs.length ? h('p', null, '찾는 흐름이 없습니다. 다른 낱말로 찾아 보세요.') : [h('b', null, '아직 만든 흐름이 없습니다'), h('p', null, '새 흐름을 눌러 빈 판에서 그리거나, 아래 예제를 가져와 고치면 빠릅니다.')]));
    this.paintAll();
  }
  card(d, sample) {
    const cv = h('canvas', { 'aria-hidden': 'true' }); cv.flow = d;
    return h('article.flow', { 'data-doc': d.id }, h('button.face', { type: 'button', onclick: () => this.app.read(d.id) }, cv, h('span.ft-t', null, h('b', null, d.title), h('small', null, [facts(d), !sample && when(d.edited), !sample && !this.folder && d.folder].filter(Boolean).join(', ')))),
      sample ? h('div.acts', null, h('p', null, d.summary), btn('가져와서 고치기', { class: 'small', onclick: () => this.app.copy(d) }, 'pen')) : h('div.acts.mine', null, btn('고치기', { class: 'small', onclick: () => this.app.edit(d.id) }, 'pen'), iconBtn('copy', `${d.title} 복사본 만들기`, { onclick: () => { this.app.copy(d, false); this.reload(); } }), iconBtn('out', `${d.title} 내보내기`, { onclick: () => this.app.exportBox(d) }), iconBtn('trash', `${d.title} 지우기`, { onclick: async () => { if (await confirmBox('흐름을 지울까요?', `"${d.title}"과 진행 기록이 이 컴퓨터에서 지워집니다. 되돌릴 수 없습니다.`, '지우기', true)) { this.app.remove(d.id); this.reload(); } } })));
  }
  reload() { this.docs = listDocs(); this.draw(); }
  typed() {
    const ta = h('textarea', { rows: 12, 'aria-label': '흐름을 적은 글', spellcheck: 'false' }), cv = h('canvas'), say = h('p.say', { role: 'status' }); ta.value = SAMPLE; let doc;
    const draw = () => { const r = textToDoc(ta.value); doc = r.doc; const has = doc.nodes.length > 0; cv.hidden = !has; if (has) thumb(cv, doc, 420, 250); say.textContent = has ? facts(doc) + (r.skipped ? `. 읽지 못한 줄 ${r.skipped}개` : '') : '한 줄에 한 단계씩 적어 주세요.'; ok.disabled = !has; };
    const ok = btn('이대로 만들기', { class: 'main', onclick: () => { d.close(); this.app.adopt(doc); } });
    ta.addEventListener('input', () => { clearTimeout(this.t); this.t = setTimeout(draw, 150); });
    const d = modal('글로 적어 만들기', h('div.typed', null, h('div', null, ta, h('dl.rules', null, [['한 줄', '단계 하나. 괄호 안은 담당이나 장소'], ['- 할 일', '바로 위 단계의 할 일. 뒤에 @담당 D+3'], ['> 글', '바로 위 단계의 지시사항'], ['https://', '바로 위 단계의 링크나 유튜브'], ['? 질문', '갈림길. 다음 줄부터 "예 = 단계 이름"']].map(([a, b]) => [h('dt', null, a), h('dd', null, b)]))), h('div.look', null, cv, say)), [btn('그만두기', { class: 'ghost', onclick: () => d.close() }), ok], { wide: true }); draw(); ta.focus();
  }
}
