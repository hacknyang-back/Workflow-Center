// 예제를 짧게 적기 위한 도우미. 자리는 저절로 정한다.
//   노드: [id, 종류, 제목, { sub, icon, color, text, tasks: ['할 일|담당|기한'], link: [이름, 주소], page: [제목, 글], quiz: [문제, 보기들, 정답, 풀이] }]
//   miss: ['흔한 실수', ...] 는 지시사항 끝에 붙는다.
//   선:   'a > b > c' 또는 'a > b : 갈래 이름'
import { normalize, parseDue, FORMAT } from '../model.js';
import { layout } from '../layout.js';
// about: 제품 안내의 근거 { repo, commit, version, checked, files }. 문서에는 넣지 않고 따로 기억해 견본 고르는 화면에 보여 준다.
export const ABOUT = new Map();
export function flow(id, title, summary, nodes, lines, about = null) {
  if (about) ABOUT.set(id, about);
  const doc = { format: FORMAT, v: 2, id, title, summary, nodes: nodes.map(([nid, kind, t, o = {}]) => ({ id: nid, kind, title: t, sub: o.sub, icon: o.icon, color: o.color || (kind === 'branch' ? 'orange' : 'teal'), blocks: Object.entries(withMiss(o)).flatMap(([k, v]) => (k === 'text' ? { id: `${nid}-t`, type: 'text', text: v } : k === 'tasks' ? { id: `${nid}-k`, type: 'tasks', tasks: v.map((x, i) => { const [text, who = '', due = ''] = x.split('|'); return { id: `${nid}-k${i}`, text, who, due: parseDue(due) }; }) } : /^link/.test(k) ? { id: `${nid}-${k}`, type: 'link', title: v[0], url: v[1] } : /^page/.test(k) ? { id: `${nid}-${k}`, type: 'page', title: v[0], text: v[1] } : k === 'quiz' ? { id: `${nid}-q`, type: 'quiz', q: v[0], options: v[1], answer: v[2], why: v[3] } : [])) })),
    edges: lines.flatMap((l) => { const [path, label = ''] = l.split(' : '), p = path.split(' > '); return p.slice(1).map((to, i) => ({ id: `e-${p[i]}-${to}`, from: p[i], to, label })); }) };
  return layout(normalize(doc));
}
const withMiss = ({ miss, ...o }) => (miss ? { ...(o.text ? {} : { text: '' }), ...o, text: `${o.text ? o.text + '\n\n' : ''}**흔한 실수**\n${miss.map((x) => '- ' + x).join('\n')}` } : o);
