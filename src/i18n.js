// 화면의 말. 문구는 words.js(함께 쓰는 것)와 words-app.js(만드는 화면)에만 적고, 여기서는 고르고 채우기만 한다.
import { WORDS } from './words.js';

const all = { ...WORDS };
let at = 0; // 0 한국어, 1 영어
export const LANGS = { ko: '한국어', en: 'English' };
export const lang = () => (at ? 'en' : 'ko');
export function setLang(code) { at = code === 'en' ? 1 : 0; }
export function addWords(more) { Object.assign(all, more); }
// 영어의 '{n} step[s]' 는 하나일 때 step 이 된다.
// t('home.steps', { n: 3 }): {n} 자리에 값을 넣는다. 없는 열쇠는 그대로 보여 시험에서 드러나게 한다.
export function t(key, vals) {
  const w = all[key]; if (!w) return `[${key}]`;
  const s = w[at] ?? w[0];
  return vals ? s.replace(/\{(\w+)\}([^{[]*)\[(e?s)\]/g, (m, k, mid, end) => `{${k}}${mid}${Number(vals[k]) === 1 ? '' : end}`).replace(/\{(\w+)\}/g, (m, k) => (k in vals ? String(vals[k]) : m)) : s;
}
export const num = (n) => n.toLocaleString(at ? 'en' : 'ko');
export const compare = (a, b) => a.localeCompare(b, lang());
