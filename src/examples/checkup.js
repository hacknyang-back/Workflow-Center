import { flow } from './build.js';
export default flow('ex-checkup', '월간 서버 점검', '한 달에 한 번 리눅스 서버를 돌아보는 순서입니다. 명령은 Ubuntu 기준입니다.', [
  ['s', 'start', '점검일'],
  ['plan', 'step', '알리고 되돌릴 방법 정하기', { sub: 'IT팀', icon: 'cal', color: 'violet', text: '문제가 생기면 **몇 시에 멈추고 되돌릴지** 미리 정합니다. 그 시각이 되면 거의 다 됐더라도 되돌립니다.', tasks: ['점검할 서버 목록 만들기|서버 담당|D-3', '점검 시간 알리기|IT팀|D-3', '되돌리는 방법과 멈출 시각 정하기|서버 담당|D-1'] }],
  ['backup', 'step', '백업부터 확인', { sub: '서버 담당', icon: 'db', color: 'blue', text: '성공 메시지만 믿지 말고 파일 하나를 다른 곳에 직접 되살려 봅니다. 되살려 보지 않은 백업은 있는지 없는지 모르는 백업입니다.', tasks: ['가장 최근 백업의 날짜와 크기 확인|서버 담당|D-day', '파일 하나를 다른 폴더에 되살려 보기|서버 담당|D-day'] }],
  ['res', 'step', '자원과 멈춘 서비스 보기', { sub: '서버 담당', icon: 'server', color: 'blue', text: '- `df -h` 디스크 사용량\n- `df -i` 파일 개수 한도. 용량이 남아도 이것이 차면 저장이 안 됩니다\n- `free -h` 메모리\n- `uptime` 부하와 켜져 있던 시간\n- `systemctl --failed` 멈춘 서비스', tasks: ['디스크 80% 넘는 곳 적기|서버 담당|D-day', '메모리와 부하 확인|서버 담당|D-day', '멈춘 서비스가 없는지 확인|서버 담당|D-day'], quiz: ['디스크 용량이 남았는데 파일이 저장되지 않습니다. 무엇을 볼까요?', ['df -i', 'uptime', 'last'], 0, 'df -i 는 만들 수 있는 파일 개수(inode)를 보여 줍니다. 작은 파일이 너무 많으면 이것이 먼저 찹니다.'] }],
  ['sec', 'step', '업데이트, 계정, 포트 보기', { sub: '보안팀', icon: 'shield', color: 'red', text: '- `apt list --upgradable` 밀린 업데이트\n- `ss -tulpn` 열린 포트와 프로그램\n- `last -n 20` 최근 로그인', tasks: ['밀린 보안 업데이트 확인|보안팀|D-day', '열린 포트마다 쓰는 까닭 확인|보안팀|D-day', '안 쓰는 계정과 관리자 권한 확인|보안팀|D-day', '인증서 만료일이 30일 안인지 확인|보안팀|D-day'] }],
  ['odd', 'branch', '이상한 점이 있었나요?', { color: 'orange' }],
  ['fix', 'step', '고칠 일 나누기', { sub: 'IT팀', icon: 'tool', color: 'orange', text: '오늘 꼭 고칠 것과 미뤄도 되는 것을 나눕니다. 미루는 것에는 담당과 날짜를 붙입니다.', tasks: ['급한 것과 미룰 것 나누기|IT팀|D-day', '바꾸기 전에 스냅샷 만들기|서버 담당|D-day', '고친 뒤 같은 명령으로 다시 확인|서버 담당|D-day'] }],
  ['update', 'step', '업데이트하고 다시 켜 보기', { sub: '서버 담당', icon: 'loop', text: '커널이 바뀌었으면 다시 켜야 적용됩니다. 켠 뒤에는 서비스가 저절로 올라왔는지 보고 오류를 확인합니다.\n`journalctl -p err -b`', tasks: ['보안 업데이트 적용|서버 담당|D-day', '필요하면 다시 켜기|서버 담당|D-day', '서비스에 직접 접속해 보기|서버 담당|D-day', '이번 부팅의 오류 로그 확인|서버 담당|D-day'] }],
  ['report', 'step', '결과 보고', { sub: '팀장', icon: 'chart', color: 'gray', text: '이상 없음도 기록입니다. 지난달과 견주어 달라진 숫자를 적으면 고장을 미리 알 수 있습니다.', tasks: ['점검 결과표 쓰기|서버 담당|D+1', '미룬 일의 담당과 날짜 확인|팀장|D+1', '다음 점검일 정하기|팀장|D+1'] }],
  ['e', 'end', '끝'],
], ['s > plan > backup > res > sec > odd', 'odd > update : 없음', 'odd > fix : 있음', 'fix > update > report > e']);
