// 보기 설정 창: 밝기, 글자 크기, 말
import { h, modal } from './dom.js';
import { look, setLook, THEMES, SIZES } from './look.js';
import { LANGS, lang, t } from './i18n.js';
export function settingsBox({ onLang }) {
  const set = (name, title, list, cur, pick) => h('fieldset.choice', null, h('legend', null, title), h('div', null, list.map(([k, label, style]) => h('label', { lang: name === 'look-lang' ? k : null }, h('input', { type: 'radio', name, value: k, checked: k === cur, onchange: () => pick(k) }), h('span', { style }, label)))));
  const d = modal(t('look.title'), [set('look-theme', t('look.theme'), THEMES.map((k) => [k, t('look.' + k)]), look.theme, (k) => setLook({ theme: k })),
    set('look-size', t('look.size'), Object.keys(SIZES).map((k) => [k, t('look.size.' + k), { 'font-size': 15 * SIZES[k] + 'px' }]), look.size, (k) => setLook({ size: k })),
    set('look-lang', [t('look.lang'), h('span', { lang: 'ko' }, lang() === 'en' ? ' (말)' : ' (Language)')], Object.entries(LANGS), look.lang, (k) => { setLook({ lang: k }); d.close(); onLang?.(); }), h('p.dim', null, t('look.note'))]);
  return d;
}
