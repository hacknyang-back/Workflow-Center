// 보기 설정: 밝기, 글자 크기, 말. 이 컴퓨터에만 남는다.
import { setLang, lang } from './i18n.js';
const KEY = 'hnflow.look', dark = matchMedia('(prefers-color-scheme: dark)');
export const THEMES = ['auto', 'light', 'dark'], SIZES = { s: 1, m: 1.15, l: 1.3, x: 1.5 };
export const look = { theme: 'auto', size: 's', lang: 'ko' };
const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)) || {}; if (THEMES.includes(v.theme)) look.theme = v.theme; if (Object.hasOwn(SIZES, v.size)) look.size = v.size; if (v.lang === 'en' || v.lang === 'ko') look.lang = v.lang; } catch { /* 처음 값 그대로 */ } };
export const isDark = () => look.theme === 'dark' || (look.theme === 'auto' && dark.matches);
export function applyLook() {
  const root = document.documentElement; root.dataset.theme = isDark() ? 'dark' : 'light'; root.style.setProperty('--k', SIZES[look.size]); setLang(look.lang); root.lang = lang();
}
const heard = new Set();
export function setLook(change) { Object.assign(look, change); try { localStorage.setItem(KEY, JSON.stringify(look)); } catch { /* 이번에만 */ } applyLook(); for (const f of heard) f(change); }
export const onLook = (f) => { heard.add(f); return () => heard.delete(f); };
dark.addEventListener('change', () => { if (look.theme === 'auto') { applyLook(); for (const f of heard) f({ theme: 'auto' }); } });
read(); applyLook();
