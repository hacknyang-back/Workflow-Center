// 종이 쪽 나누기. 높이만 보고 정하는 순수 함수라 화면 없이도 시험할 수 있다.
// units: [{ h, keep, fresh }]. keep: 다음 것과 떨어지지 않게, fresh: 새 쪽에서 시작
export function paginate(units, H) {
  const pages = []; let cur = null, y = 0; const open = () => { cur = []; pages.push(cur); y = 0; };
  for (let i = 0; i < units.length; i++) {
    let need = units[i].h; for (let j = i; units[j].keep && j + 1 < units.length; j++) need += units[j + 1].h; if (need > H) need = units[i].h; // 묶음이 한 쪽보다 길면 묶지 않는다
    if (!cur || (cur.length && (units[i].fresh || y + need > H + 0.5))) open();
    cur.push(i); y += units[i].h;
  }
  return pages;
}
// 아주 긴 글을 쪽 사이에서 나눌 수 있게 미리 토막 낸다. 코드 속의 줄은 그대로 둔다.
export function chop(text, wide = 700, tall = 14) {
  const out = []; let run = 0, code = false;
  for (const line of String(text).split('\n')) {
    if (/^\s*```/.test(line)) { code = !code; run = 0; out.push(line); continue; } if (code) { out.push(line); continue; } if (!line.trim()) { run = 0; out.push(line); continue; }
    let s = line; while (s.length > wide) { let at = s.lastIndexOf(' ', wide); if (at < wide / 2) at = wide; out.push(s.slice(0, at), ''); s = s.slice(at).trimStart(); run = 0; }
    if (++run > tall && !/^\s*([-*•]|\d{1,3}[.)])\s/.test(s)) { out.push(''); run = 1; } out.push(s);
  }
  return out.join('\n');
}
