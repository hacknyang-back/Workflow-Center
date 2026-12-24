// 칸의 크기. 화면, 선 그리기, 그림으로 저장하기가 모두 같은 값을 쓴다. 글자 폭은 글꼴을 재지 않고 어림해 어디서나 같은 결과가 나온다.
import { t } from './i18n.js';
export const textWidth = (s, px) => { let w = 0; for (const c of s) w += /[\u1100-\uffdc]/.test(c) ? 0.88 : c === ' ' ? 0.24 : /[A-Z@%&MW]/.test(c) ? 0.68 : /[il.,:;'|!]/.test(c) ? 0.28 : 0.56; return w * px; };
// 낱말 단위로 줄을 나눈다. 한 낱말이 너무 길면 글자에서 자른다.
export function wrap(text, px, width, max) {
  const out = []; let cut = false;
  for (const para of String(text).split('\n')) {
    let line = '';
    for (let word of para.split(/(?<=\s)/)) {
      if (line && textWidth((line + word).trimEnd(), px) > width) { out.push(line.trimEnd()); line = ''; }
      while (textWidth(word.trimEnd(), px) > width) { let n = 1; while (n < word.length && textWidth(word.slice(0, n + 1), px) <= width) n++; out.push(word.slice(0, n)); word = word.slice(n); }
      line += word;
    }
    out.push(line.trimEnd());
  }
  if (out.length > max) { out.length = max; cut = true; }
  if (cut) { let l = out[max - 1]; while (l && textWidth(l + '…', px) > width) l = l.slice(0, -1); out[max - 1] = l + '…'; }
  return out;
}
export const STEP_W = 236, TITLE = 15.5, TILE = 36;
export function sizeOf(n) {
  if (n.kind === 'note') { const lines = wrap(n.title || t('kind.note'), 14, 196, 14); return { w: 220, h: 24 + lines.length * 21, lines }; }
  if (n.kind === 'start' || n.kind === 'end') { const lines = wrap(n.title || t('kind.' + n.kind), 15, 210, 1); return { w: Math.round(Math.max(92, Math.min(240, textWidth(lines[0], 15) + 48)) / 4) * 4, h: 44, lines }; }
  if (n.kind === 'branch') { const lines = wrap(n.title || t('node.ask'), TITLE, 158, 3); return { w: 224, h: (lines.length === 1 ? 64 : 34 + lines.length * 21) + (n.blocks.length ? 22 : 0), lines }; }
  if (n.kind === 'fold') { const lines = wrap(n.title || t('kind.area'), TITLE, STEP_W - TILE - 38, 2); return { w: STEP_W, h: 24 + Math.max(TILE, lines.length * 20 + 18), lines }; }
  const lines = wrap(n.title || t('node.untitled'), TITLE, STEP_W - TILE - 38, 2);
  return { w: STEP_W, h: 24 + Math.max(TILE, lines.length * 20 + (n.sub ? 18 : 0)) + (n.blocks.length ? 32 : 0), lines };
}
