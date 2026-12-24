import rollout from './rollout.js';
import onboard from './onboard.js';
import offboard from './offboard.js';
import outage from './outage.js';
import breach from './breach.js';
import checkup from './checkup.js';
import { hire, laptop, handover, lesson, buy } from './work/people.js';
import { account, phish, access, erase, lost } from './work/secure.js';
import { restore, patch, cert, change } from './work/servers.js';
import lac from './products/lac.js';
import dac from './products/dac.js';
import kac from './products/kac.js';
import fac from './products/fac.js';
import ksc from './products/ksc.js';
import soc from './products/soc.js';
import itoc from './products/itoc.js';
import dboc from './products/dboc.js';
import sac from './products/sac.js';
import dfc from './products/dfc.js';
import tac from './products/tac.js';
import scc from './products/scc.js';
import mao from './products/mao.js';
import { ABOUT } from './build.js';
// 첫 화면에 보이는 여섯 개
export const EXAMPLES = [rollout, onboard, outage, offboard, breach, checkup];
// 견본 고르는 화면의 묶음. 이름은 words-app.js 의 shelf.* 에 있다
export const SHELF = [
  ['people', [onboard, hire, offboard, laptop, handover, lesson, buy]],
  ['secure', [account, access, phish, breach, lost, erase]],
  ['servers', [rollout, change, patch, restore, cert, outage, checkup]],
  ['products', [lac, dac, kac, fac, ksc, soc, itoc, dboc, sac, dfc, tac, scc, mao]],
];
export const TEMPLATES = SHELF.flatMap(([, l]) => l);
const byId = new Map(TEMPLATES.map((d) => [d.id, d]));
export const sample = (id) => byId.get(id) || null;
export const isExample = (id) => byId.has(id);
export const about = (id) => ABOUT.get(id) || null;
// 글 속 "흔한 실수" 목록과 "확인한 날짜"를 뽑는다. 미리 보기와 시험이 함께 쓴다
export const mistakes = (d) => d.nodes.flatMap((n) => n.blocks.flatMap((b) => (b.type === 'text' && b.text.includes('**흔한 실수**') ? b.text.split('**흔한 실수**')[1].split('\n').filter((x) => x.startsWith('- ')).map((x) => x.slice(2)) : [])));
export const checkedOn = (d) => about(d.id)?.checked || (/확인한 날짜 (\d{4}-\d\d-\d\d)/.exec(d.nodes.flatMap((n) => n.blocks.map((b) => b.text || '')).join('\n')) || [])[1] || '';
