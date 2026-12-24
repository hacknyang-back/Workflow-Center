import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { WORDS } from '../src/words.js';
import { WORDS_APP } from '../src/words-app.js';
import { addWords, setLang, t } from '../src/i18n.js';
import { ICONS } from '../src/icons.js';

const src = new URL('../src/', import.meta.url), files = readdirSync(src).filter((f) => f.endsWith('.js')), read = (f) => readFileSync(new URL(f, src), 'utf8');
const ALL = { ...WORDS, ...WORDS_APP };

test('문구마다 한국어와 영어가 있고, 채울 자리가 같다', () => {
  for (const k of Object.keys(WORDS)) assert.ok(!(k in WORDS_APP), '두 곳에 있다: ' + k);
  for (const [k, w] of Object.entries(ALL)) { assert.equal(w.length, 2, k); assert.ok(w.every((x) => typeof x === 'string' && x.trim()), k); const slots = (x) => [...new Set([...x.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort(); if (k !== 'date.short') assert.deepEqual(slots(w[0]), slots(w[1]), k); assert.ok(!/[가-힣]/.test(w[1]), '영어에 한글이 있다: ' + k); if (/^(ed\.keylist|typed\.rules|print\.cols)$/.test(k)) assert.equal(w[0].split('|').length, w[1].split('|').length, k); }
  for (const [k, v] of Object.entries(ICONS)) assert.ok(v[0] && v[1] && /^[A-Z]/.test(v[2]), k);
});
test('코드가 부르는 문구가 모두 있고, 쓰지 않는 문구가 없다', () => {
  const code = files.filter((f) => !/^words/.test(f)).map((f) => read(f).replace(/^\s*\/\/.*$/gm, '')).join('\n'), used = new Set([...code.matchAll(/'([a-z]+(?:\.[a-z0-9]+)*)'/gi)].map((m) => m[1])), made = [...code.matchAll(/(?:t\(|\? |: )(?:'|`)([a-z]+\.(?:[a-z]+\.)*)(?:' \+|\$\{)/g)].map((m) => m[1]);
  for (const [, k] of code.matchAll(/\bt\('([^']+)'[,)]/g)) assert.ok(k in ALL, '없는 문구: ' + k);
  for (const k of Object.keys(ALL)) assert.ok(used.has(k) || made.some((p) => k.startsWith(p)), '쓰지 않는 문구: ' + k);
});
test('화면 코드에 한국어 문구를 바로 적지 않는다', () => {
  for (const f of files.filter((x) => !/^(words|words-app|i18n|icons|text|md)\.js$/.test(x))) for (const [i, line] of read(f).split('\n').entries()) { const l = line.replace(/\/\*.*?\*\//g, '').replace(/(^|[\s;{}])\/\/ .*$/, ''); for (const [s] of l.matchAll(/'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`/g)) if (/[가-힣]{2,}/.test(s)) assert.match(f + s, /settings\.js'Language, 말'/, `${f}:${i + 1} ${s}`); }
});
test('말을 바꾸면 문구가 바뀌고, 모르는 말이면 한국어다', () => { addWords(WORDS_APP); assert.equal(t('count.steps', { n: 3 }), '3단계'); setLang('en'); assert.equal(t('count.steps', { n: 3 }), '3 steps'); setLang('fr'); assert.equal(t('close'), '닫기'); assert.equal(t('없는.열쇠'), '[없는.열쇠]'); });

// ── 명암비 ── WCAG 2.2: 글자 4.5, 테두리와 그림 3
const css = read('base.css');
const vars = (s) => Object.fromEntries([...s.matchAll(/--([\w-]+):(#[0-9a-f]{3,6})/gi)].map((m) => [m[1], m[2]])), light = vars(/^:root\{([^}]*)\}/m.exec(css)[1]), dark = { ...light, ...vars(/:root\[data-theme=dark\]\{([^}]*)\}/.exec(css)[1]) };
const rgb = (h) => (h.length === 4 ? [...h.slice(1)].map((c) => parseInt(c + c, 16)) : [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))), lum = (c) => { const [r, g, b] = c.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }, mix = (a, b, k) => a.map((v, i) => v * k + b[i] * (1 - k));
test('밝은 화면과 어두운 화면 모두 글자가 잘 보인다', () => {
  const white = [255, 255, 255], low = [];
  for (const [name, v] of [['밝게', light], ['어둡게', dark]]) {
    const c = (k) => rgb(v[k]), need = (what, a, b, min) => { const r = ratio(a, b); if (r < min) low.push(`${name} ${what} ${r.toFixed(2)} < ${min}`); };
    for (const bg of ['card', 'bg', 'wash', 'faint']) { need(`ink/${bg}`, c('ink'), c(bg), 7); need(`soft/${bg}`, c('soft'), c(bg), 4.5); need(`link/${bg}`, c('link'), c(bg), 4.5); for (const k of ['teal-t', 'orange-t', 'red-t']) need(`${k}/${bg}`, c(k), c(bg), 4.5); }
    for (const k of ['teal', 'blue', 'violet', 'orange', 'red', 'gray']) { need(`흰 글자/${k}`, white, c(k), 4.5); need(`${k}-t/card`, c(k + '-t'), c('card'), 4.5); need(`갈림길 글자/${k}`, c('ink'), mix(c(k), c('card'), 0.1), 7); need(`갈림길 테두리/${k}`, c(k), c('bg'), 3); }
    need('경고', c('warn-ink'), c('warn-bg'), 4.5); need('알림 단추', c('on-ink-link'), c('ink'), 4.5); need('검은 칸', c('on-ink'), c('ink'), 7); need('메모', c('ink'), c('note'), 7); need('고른 차례', c('ink'), c('teal-l'), 7); need('흐린 글/고른 차례', c('soft'), c('teal-l'), 4.5); need('선', c('line'), c('bg'), 2.5); need('초점', c('teal-t'), c('bg'), 3); need('나쁨', c('ink'), c('bad-bg'), 7);
  }
  assert.deepEqual(low, []);
});

test('영어는 하나와 여럿을 가려 쓴다', async () => {
  const { t, setLang, addWords } = await import('../src/i18n.js'); addWords({ 'x.one': ['{a}단계 가운데 {b}', '{b} of {a} step[s]'], 'x.box': ['칸 {n}개', '{n} box[es] left'] }); setLang('en');
  assert.equal(t('x.one', { a: 1, b: 0 }), '0 of 1 step'); assert.equal(t('x.one', { a: 2, b: 1 }), '1 of 2 steps'); assert.equal(t('x.box', { n: 1 }), '1 box left'); assert.equal(t('x.box', { n: 0 }), '0 boxes left'); assert.equal(t('count.steps', { n: '1' }), '1 step');
  setLang('ko'); assert.equal(t('x.box', { n: 1 }), '칸 1개');
});
