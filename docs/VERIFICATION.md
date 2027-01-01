# 0.8 후보 검증

## 기존 견본의 근거

2027-01-02에 업무 견본 20개와 제품 안내 13개를 기존 시험에 포함하고, 13개 제품의 공개 최신 릴리스를 다시 대조했다. 아래 표의 설치·갱신 방식은 각 견본에서 확인할 항목이다. 다른 제품을 설치하거나 실행하지 않았다. 이전 조사 이후 버전이 바뀐 네 제품의 안내와 근거를 갱신했다. 나머지 아홉 편은 공개판이 같은 것을 확인했고 기존 문서 확인일을 유지했다. 스냅의 개발 중 형식을 이용한 반입 시험은 정식 SCC 릴리스 기능 확인과 구분한다.

| 제품 | 공식 공개판 | 설치·갱신 때 살필 일 | 대조 결과 |
|---|---|---|---|
| LAC | [v1.4.0](https://github.com/hacknyang-back/Linux-Administration-Center-LAC/releases/tag/v1.4.0) | 설치 폴더와 현재 판을 먼저 확인하고 버전별 갱신 경로를 구분 | 안내 갱신 |
| DAC | [v0.5.0](https://github.com/hacknyang-back/Docker-Administration-Center-DAC/releases/tag/v0.5.0) | 실습 VM에 소스 설치. 새 폴더로 옮길 때 데이터와 도우미 조건 확인 | 공개판 동일 |
| KAC | [v0.8.0](https://github.com/hacknyang-back/Kubernetes-Administration-Center-KAC/releases/tag/v0.8.0) | 소스와 화면을 빌드하고 샘플 모드에서 확인. 검증되지 않은 운영 연결은 제외 | 공개판 동일 |
| FAC | [v0.7.0](https://github.com/hacknyang-back/Firewall-Administration-Center-FAC/releases/tag/v0.7.0) | 시험 VM 설치와 진단. 갱신 전 스냅샷과 콘솔 확보 | 공개판 동일 |
| KSC | [v1.7.2](https://github.com/hacknyang-back/Kali-Security-Center-KSC/releases/tag/v1.7.2) | 실행 스크립트로 시작·중지. 갱신 태그와 권한 확인 | 공개판 동일 |
| SOC | [v1.5.0](https://github.com/hacknyang-back/Security-Operations-Center-SOC/releases/tag/v1.5.0) | Manager와 콘솔 설치를 구분. 갱신 묶음 경로와 DB 백업 확인 | 안내 갱신 |
| ITOC | [v1.3.0](https://github.com/hacknyang-back/IT-Operations-Center-ITOC/releases/tag/v1.3.0) | 서버 배포 묶음 설치. 대상 태그와 진단 결과 확인 | 공개판 동일 |
| DBOC | [v1.5.0-maestro](https://github.com/hacknyang-back/Database-Orchestration-Center-DBOC/releases/tag/v1.5.0-maestro) | 서비스 설치와 소스 실행을 구분. 갱신 전 비밀값이 든 백업 보호 | 공개판 동일 |
| SAC | [v0.7.2](https://github.com/hacknyang-back/Security-Assessment-Center-SAC/releases/tag/v0.7.2) | 릴리스 묶음과 소스 빌드를 구분. 갱신 후 회귀 근거 재확인 | 공개판 동일 |
| DFC | [v0.7.0](https://github.com/hacknyang-back/Data-Recovery-and-Digital-Forensics-Center-DFC/releases/tag/v0.7.0) | Ubuntu 판별 설치. 서버 정지와 데이터 백업 후 태그 확인 | 안내 갱신 |
| TAC | [v1.7.1](https://github.com/hacknyang-back/Terminal-Access-Center-TAC/releases/tag/v1.7.1) | 설치판과 단일 파일을 구분. 전송이 끝난 뒤 해당 방식으로 교체 | 안내 갱신 |
| SCC | [v0.2.0](https://github.com/hacknyang-back/SCC/releases/tag/v0.2.0) | ZIP을 별도 폴더에 푼 뒤 기존 트레이 앱 종료와 새 실행본 확인 | 공개판 동일 |
| MAO | [v0.5.0](https://github.com/hacknyang-back/Multi-Agent-Orchestrator-MAO/releases/tag/v0.5.0) | Ubuntu 22.04에서 모의 워커로 확인. 갱신 때 원장 형식과 사본 확인 | 공개판 동일 |

---

# 교육 개선 브랜치 검증

## 회귀 시험과 호환성

2026-12-31~2027-01-01 한국 시간에 Windows에서 Node 26.15.1과 Playwright 1.66.1로 확인했다. 기준은 GitHub 기본 브랜치의 `8068b89`다. 브라우저와 Windows 앱은 별도 시험 프로필에서 견본과 시험용 파일만 사용했다.

| 시험 | 작업 전 | 변경 후 |
|---|---|---|
| `npm test` | 81/81 | 82/82 |
| `npm run build` | 성공 | 성공. guide.html, page.html, viewer-template.html 생성 |
| `npm run e2e` (Chromium) | 41/41 | 44/44 |
| Firefox | — | 43/43. 시험 코드 조정 뒤 변경한 4개 장면도 4/4 |
| WebKit | — | 43/43. 세 장면씩 병렬 실행 |
| `node tests/windows/rehearse.mjs` | 드라이브 문자가 겹쳐 중단. 경로를 고치자 외부 백업 함수 누락 확인 | 시작, 큰 파일 저장, 새 프로필 복원 모두 통과 |
| `node tools/build-windows.mjs` | — | Go 시험과 vet 통과. 실행 파일과 설치 파일 생성 |

- 속도 측정 한 건은 Chromium에서만 실행한다. Firefox는 여러 창의 키 입력 간섭을 피하려고 한 장면씩 실행했다. WebKit에서 간헐적으로 실패하던 폴더 탭과 영어 화면은 저장 완료 및 화면 전환을 기다리고 실제 저장값도 확인한다. 관리판 시험은 자정을 넘어도 기준일을 고정한다.
- 저장 공간 부족, 백업 쓰기 실패 후 재시도, 복구용 기록, 두 창의 충돌, 진행 파일 중복과 역순 수신, 막힌 하위 단계와 오답 재진입, 발표와 학습 기록 분리, 인쇄 시 진행 정보 제외를 확인했다. 한국어와 영어 화면을 확인하고 360px 발표 화면에서 단추가 잘리던 문제를 고쳤다.
- 실제 0.2.0에서 저장한 v2 파일을 이 브랜치에서 읽고 다시 내보내 0.2.0에서 열었다. 이름, 체크 시각과 PNG 바이트가 유지됐다. 하위 흐름과 변수가 있는 파일은 v3로 확인했다. 저장 형식과 앱 버전은 그대로 뒀다.
- 리허설에서 첨부 두 개(각 9,961,472바이트)의 HTML 내보내기 결과를 원본과 바이트 단위로 대조했다. 실제 WebView2에서도 `--selftest`로 첫 화면의 견본 6개, 글꼴, 저장소와 외부 백업 복원 결과(문서 1개와 같은 크기의 첨부 2개)를 확인했다. 두 실행 모두 오류가 없었다.
- 실제 Windows 설치·제거·업데이트와 개인 다운로드 폴더에 쓰는 시험은 하지 않았다. 인쇄는 인쇄 직전 문서와 미리 보기까지 확인했다. 실물 프린터 출력, 화면 읽기 프로그램 청취, 장시간 사용 시험은 남아 있다.

## 제품 안내 대조

2026-12-31에 GitHub의 공개 최신 릴리스와 첨부 파일 목록을 확인하고, 같은 날 기본 브랜치의 문서와 대조했다. 문서 커밋은 릴리스 후 기록이 추가돼 태그와 다를 수 있다. 견본의 근거 파일과 날짜는 각 제품 소스 끝에 있다.

| 제품 | 공개 릴리스 | 문서 커밋 | 다시 확인한 내용 |
|---|---|---|---|
| LAC | [v1.3.1](https://github.com/hacknyang-back/Linux-Administration-Center-LAC/releases/tag/v1.3.1) | [2fea394145](https://github.com/hacknyang-back/Linux-Administration-Center-LAC/tree/2fea3941454dc90d654022511119abbcc6883e56e148bad4e81199602f411d0d) | 다운로드 경로와 구버전별 헬퍼 재설치 조건 |
| DAC | [v0.5.0](https://github.com/hacknyang-back/Docker-Administration-Center-DAC/releases/tag/v0.5.0) | [e348df1581](https://github.com/hacknyang-back/Docker-Administration-Center-DAC/tree/e348df1581b9d9d4678762d335eacd2d7a143c45) | 저장소 이름, 새 폴더, 도우미와 토큰 변경 조건 |
| KAC | [v0.8.0](https://github.com/hacknyang-back/Kubernetes-Administration-Center-KAC/releases/tag/v0.8.0) | [6cb8c175ed](https://github.com/hacknyang-back/Kubernetes-Administration-Center-KAC/tree/6cb8c175eddbce3bf2fbdc2ac0000035ecde9769) | 실행마다 달라지는 접속 주소와 화면 재빌드 |
| FAC | [v0.7.0](https://github.com/hacknyang-back/Firewall-Administration-Center-FAC/releases/tag/v0.7.0) | [342a5ca742](https://github.com/hacknyang-back/Firewall-Administration-Center-FAC/tree/342a5ca7429c5f5d896fbafcc9cd77478e69e67542ee3637ad58fd06534ddcda) | 정규 과정과 호스트·실습 랩 구분 |
| KSC | [v1.7.2](https://github.com/hacknyang-back/Kali-Security-Center-KSC/releases/tag/v1.7.2) | [bf6ce35aeb](https://github.com/hacknyang-back/Kali-Security-Center-KSC/tree/bf6ce35aeb434ed4abcb7a9939232cdcbaad7a5d) | 갱신할 태그와 재로그인, 데이터 폴더 소유자 |
| SOC | [v1.4.0](https://github.com/hacknyang-back/Security-Operations-Center-SOC/releases/tag/v1.4.0) | [8f5713fa88](https://github.com/hacknyang-back/Security-Operations-Center-SOC/tree/8f5713fa881af5721bf482b0f8599f898247a3a0) | 서명 키 등록 스크립트와 설치 확인 |
| ITOC | [v1.3.0](https://github.com/hacknyang-back/IT-Operations-Center-ITOC/releases/tag/v1.3.0) | [d13f5a6dc2](https://github.com/hacknyang-back/IT-Operations-Center-ITOC/tree/d13f5a6dc222b12ef6aac7122006838e5d6b2f3f) | 배포 묶음과 빈 설치 옵션, AI 보안 연락처 |
| DBOC | [v1.5.0-maestro](https://github.com/hacknyang-back/Database-Orchestration-Center-DBOC/releases/tag/v1.5.0-maestro) | [b7aac55d74](https://github.com/hacknyang-back/Database-Orchestration-Center-DBOC/tree/b7aac55d7443c96f14446d084b0f0ddb19aaf0b1) | 릴리스 고정과 DB 기초의 미리 저장된 SQL 결과 |
| SAC | [v0.7.2](https://github.com/hacknyang-back/Security-Assessment-Center-SAC/releases/tag/v0.7.2) | [129c93cbc3](https://github.com/hacknyang-back/Security-Assessment-Center-SAC/tree/129c93cbc3d609d72e52312fb569012ee90687e2) | 회귀 시험 근거 상태 변경 |
| DFC | [v0.6.0](https://github.com/hacknyang-back/Data-Recovery-and-Digital-Forensics-Center-DFC/releases/tag/v0.6.0) | [1a11e21440](https://github.com/hacknyang-back/Data-Recovery-and-Digital-Forensics-Center-DFC/tree/1a11e21440a9380abdd07c5707849a62d474be6b42b5ae47e4255134ac05778b) | Ubuntu 명령과 Windows ZIP의 지원 범위 |
| TAC | [v1.7.0](https://github.com/hacknyang-back/Terminal-Access-Center-TAC/releases/tag/v1.7.0) | [cc36446623](https://github.com/hacknyang-back/Terminal-Access-Center-TAC/tree/cc3644662321b31888db6a829c82a216bd7bb9aa) | 실제 설치 파일명과 작업 표시줄 고정 유지 |
| SCC | [v0.2.0](https://github.com/hacknyang-back/SCC/releases/tag/v0.2.0) | [c2a91b860b](https://github.com/hacknyang-back/SCC/tree/c2a91b860bc7480b216efed1abcce9210c260f0e) | 파일 이름, 강의 세션 기록, 학생용 내보내기 |
| MAO | [v0.5.0](https://github.com/hacknyang-back/Multi-Agent-Orchestrator-MAO/releases/tag/v0.5.0) | [2c4862e682](https://github.com/hacknyang-back/Multi-Agent-Orchestrator-MAO/tree/2c4862e682a8ddfa3af5266c4c690411032bb66d) | 원장 변경과 분할 계획 승인 |

`node tools/check-products.mjs <검증용 사본 폴더>`에서 13개 모두 커밋, 버전, 근거 파일, 코드 블록과 인라인 표기 553건이 일치했다. 문서에 명시된 설치 옵션은 명령 본문과 분리해 설명했다. TAC 설치 파일명은 README의 공백 대신 실제 첨부 파일명의 마침표를 따랐다. 다른 제품을 설치하거나 그 제품의 운영 명령을 실행하지 않았다.

---

# 확인한 것과 확인하지 않은 것 (0.7.2, 2026-12-26)

환경: 단위 시험은 Windows 11과 Node 24, 화면 시험은 GitHub의 러너와 Playwright 1.66.1에서 돌렸다. Chromium은 Ubuntu, Firefox와 WebKit(사파리와 같은 엔진)은 Windows에서, 모두 화면 없이 돌렸다. 진짜 Windows 창과 설치는 GitHub의 windows-latest에서 확인했다. 흐름은 견본과 지어낸 자료만 썼다.

0.7.2는 새 기능 없이 전체 보안 점검에서 찾은 것만 고쳤다. 옛 판과 주고받기, 빠르기 재기, 네 시간 켜 두기, 법 조문 읽기, 제품 안내 견주기는 다시 하지 않았고, 아래에 언제 한 것인지 적었다.

판정은 셋이다. **PASS**는 직접 돌려 통과한 것, **일부**는 적힌 만큼만 본 것, **NOT TESTED**는 보지 못한 것.

## 판정표

| 무엇 | 판정 | 근거 |
|---|---|---|
| 자료 검사, 선 긋기, 기한, 진행 모으기, 표와 달력, 쪽 나누기, 변수, 판 견주기, 견본, 문구 | PASS | `npm test` 81개 |
| 그리기부터 발표, 안내서, 관리판, 백업까지 화면에서 해 보기 | PASS | `npm run e2e` 41장면 (Chromium) |
| 같은 장면을 Firefox와 WebKit에서 | PASS | 40장면씩. 남은 하나는 속도를 재는 장면인데, 재는 도구가 Chromium에만 있다 |
| 0.2.0의 흐름, 붙은 파일, 진행 기록이 새 판으로 옮겨지는지 | PASS | 0.7.0에서. 진짜 0.2.0을 만들어 자료를 넣고 0.7.0으로 열었다 |
| 새 기능을 쓰지 않은 0.7.0의 파일이 0.2.0에서 열리는지 | PASS | 0.7.0에서. "지난번과 달라진 것"이 담긴 파일도 열린다 |
| 남이 만든 나쁜 파일의 태그와 스크립트가 실행되지 않음, 스스로 바깥에 접속하지 않음 | PASS | e2e. 모든 장면에서 바깥 요청 0건 |
| 일부러 멈추게 만든 파일이 제때 끝나는지 | PASS | `tests/limits.test.js`. 고치기 전 코드에서는 이 시험 묶음이 60초 안에 끝나지 않았다 |
| 이름과 체크 기록이 기본으로 빠짐(.html, .hnflow, 종이) | PASS | 단위 시험, e2e |
| 전체 보안 점검에서 찾은 것이 고쳐졌는지 | PASS | `tests/audit.test.js`, `windows/plain_test.go`, e2e 여덟 장면, `running.ps1`. 모두 고치기 전에는 실패하는 것을 먼저 봤다. 저장 창을 띄우지 못했을 때의 알림만은 자동으로 만들 수 없어 코드로만 봤다 |
| 선 긋기를 고친 뒤에도 보통 흐름의 선이 그대로인지 | PASS | 칸 300개부터 1,000개까지 놓는 모양과 잇는 모양을 바꿔 가며 0.7.1과 견줬다. 다른 선이 없다 |
| 저장하다 꺼짐, 가득 찬 저장소, 깨진 기록, 두 창에서 함께 고치기 | PASS | e2e. 가득 찬 저장소는 저장이 실패하게 만들어 흉내 냈다. 진짜 디스크를 채우지는 않았다 |
| 넓이 360부터 1920까지, 360에서 글자를 가장 크게 했을 때도 넘침 없음 | PASS | e2e "화면 크기마다", "받는 사람의 휴대폰 화면" |
| 진짜 Windows에서 설치, 창 띄우기(WebView2 158), 19MB 파일이 붙은 흐름 열기, .html과 그림 저장, 브라우저 저장소가 사라진 뒤 백업에서 되살리기, 지운 뒤 만든 흐름이 남는지 | PASS | `windows.yml`. main에 올릴 때마다 다시 돈다 |
| 문서 폴더와 프로그램 폴더에 둔 가짜 `WebView2Loader.dll`을 싣지 않는지 | PASS | `windows.yml`. 그 DLL이 실리면 흔적을 남긴다는 것도 먼저 확인한다 |
| Windows 프로그램이 화면의 말을 화면으로 되돌려 보내지 않는지 | PASS | `windows.yml`. 진짜 창에서 되돌아온 말을 센다(0개). 고치지 않은 부품으로 만들면 이 확인이 실패하는 것도 봤다 |
| 프로그램을 켜 둔 채 새 판을 설치하거나 지울 때 | PASS | `windows.yml`의 `tests/windows/running.ps1`. 조용한 지우기도 아무것도 지우지 않고 멈춘다. 조용한 설치는 아무것도 바꾸지 않고 멈추고, 보통 설치는 닫아 달라고 묻고, 닫은 뒤 다시 시도하면 이어진다 |
| 제품 안내의 명령이 제품 저장소의 글과 같은지 | 일부 | `tools/check-products.mjs`. 2026-12-25에 여섯 제품(LAC, DAC, SCC, MAO, SOC, KAC)은 같은 커밋이고, 일곱 제품은 새 버전이 나왔다. 틀린 명령은 고쳤고, 남은 차이는 버전 번호가 들어간 줄이다. 명령을 진짜 서버에서 실행해 보지는 않았다 |
| 견본의 법과 기한 | PASS | 0.7.0에서. 2026-12-24에 국가법령정보센터의 조문을 읽었다. 칸마다 링크가 있다 |
| 오래 켜 두기 | PASS | 0.7.1에서. 아무것도 누르지 않고 네 시간. 쓰면서 오래 켜 두는 것은 재지 않았다. 값은 아래 [켜 두기](#켜-두기)에 있다 |
| 독립 검토(기능, 보안, 처음 쓰는 사람의 눈높이) | 일부 | 한 번씩 했다. 사람이 아니라 AI가 했다. 찾은 것과 고친 것은 [HISTORY.md](HISTORY.md)에 있다 |
| 저장할 곳을 고르는 창을 진짜 Windows에서 사람이 누르기 | NOT TESTED | 자동 확인에서는 정해진 자리에 저장했다 |
| 진짜 엑셀, 아웃룩, 프린터 | NOT TESTED | 파일의 글자와 인쇄 화면만 확인했다 |
| 진짜 휴대폰과 맥 | NOT TESTED | 화면 크기와 엔진만 흉내 냈다 |
| 화면 읽기 프로그램 | NOT TESTED | 이름표와 상태 안내는 넣었지만 직접 들어 보지 않았다 |

## 속도와 메모리

0.7.0을 내며 잰 값이다. 같은 컴퓨터, 같은 자료, 같은 도구(`tests/e2e/measure.mjs`)로 0.2.0과 0.7.0을 쟀다. 한 번씩 잰 값이라 10%쯤의 차이는 뜻이 없다.

| 무엇 | 0.2.0 | 0.7.0 |
|---|---|---|
| 칸 200개: 파일 열기 | 248ms | 241ms |
| 칸 200개: 고치는 화면 열기 | 238ms | 239ms |
| 칸 200개: 끌기 한 번 | 33ms | 33ms |
| 칸 200개: 놓기 | 176ms | 79ms |
| 칸 200개: 글자 하나 치기 | 86ms | 25ms |
| 칸 200개: 확대 한 번 | 17ms | 17ms |
| 칸 200개: 메모리 | 3.2MB | 4MB |
| 칸 1,000개: 파일 열기 | 열지 못함(200개까지) | 859ms |
| 칸 1,000개: 고치는 화면 열기 | | 811ms |
| 칸 1,000개: 끌기 / 놓기 / 글자 하나 / 확대 | | 34 / 363 / 46 / 20ms |
| 칸 1,000개: 메모리 | | 7MB |
| 흐름 500개: 처음 켜기 | 2,444ms | 1,798ms |
| 흐름 500개: 다시 켜기 | 2,172ms | 140ms |
| 흐름 500개: 찾기에 글자 하나 | 655ms | 86ms |
| 흐름 500개: 메모리 | 9MB | 2.9MB |
| 열고 고치기를 300번 되풀이한 뒤 메모리 | 3.4MB | 4.2MB |

메모리는 화면의 코드가 쓰는 양(JS 힙)이고, 브라우저 자체가 쓰는 양은 들어 있지 않다. 칸 200개의 메모리는 0.2.0보다 조금 늘었다.

## 켜 두기

칸 60개짜리 흐름을 열어 둔 채 실제로 기다리며 10분마다 쟀다. 그동안 아무것도 누르지 않았다.

### 네 시간 (2026-12-25, GitHub의 Ubuntu 러너, Chromium)

| 켜 둔 시간 | 메모리 | 화면 요소 | 듣는 곳(이벤트) |
|---|---|---|---|
| 0분 | 3.3MB | 1,998 | 129 |
| 10분 | 3.3MB | 1,995 | 129 |
| 120분 | 3.3MB | 1,995 | 129 |
| 240분 | 3.3MB | 1,995 | 129 |

- **판정: PASS (네 시간)**. 10분째부터 240분째까지 24번 잰 값이 모두 같았다. 10분 동안 쓴 CPU 시간은 0.03초에서 0.08초 사이였다.
- 잰 것은 **0.7.0의 화면**이다. 0.7.1은 화면 코드가 같고 견본 글 두 개(KAC, SOC)만 다르지만, 0.7.1의 파일로 직접 잰 것은 아니다. Windows 프로그램의 창으로 잰 것도 아니다.
- 기록은 [GitHub 실행 51687734575](https://github.com/hacknyang-back/Workflow-Center/actions/runs/51687734575)의 `soak`에 있다. 이 실행은 전체로는 빨간불이다. 함께 돌린 화면 시험 세 개(`e2e`)가 실패했기 때문이다. 화면 시험을 GitHub에서 처음 돌린 때라 시험이 그 환경에 맞지 않았고, 시험을 고친 0.7.1부터는 같은 화면 코드로 모두 통과한다.

### 두 시간 (0.7.0을 낼 때, 개발하는 컴퓨터)

| 켜 둔 시간 | 메모리 | 화면 요소 | 듣는 곳(이벤트) |
|---|---|---|---|
| 0분 | 3MB | 1,998 | 129 |
| 30분 | 3MB | 1,995 | 129 |
| 40분 | 3.1MB | 1,995 | 129 |
| 60분 | 3.1MB | 1,995 | 129 |
| 120분 | 3.1MB | 1,995 | 129 |

- **판정: PASS (두 시간)**. 40분째에 0.1MB 오른 뒤 120분째까지 그대로였다. 10분 동안 쓴 CPU 시간은 0.03초에서 0.08초 사이였다.
- 처음 계획은 네 시간(반나절)이었다. 시간이 모자라 0.7.0을 낼 때는 두 시간까지만 쟀고, 네 시간은 나중에 위와 같이 쟀다.
- 마지막 수정이 들어가기 전의 빌드는 170분까지 쟀고, 3.3MB에서 늘지 않았다.
- 프로그램을 쓰면서 오래 켜 두는 것은 재지 않았다. 대신 열고 고치기를 300번 되풀이한 값이 위의 표에 있다.

## 알고 있는 것
- 견본의 내용은 한국어만 있다. 화면은 영어로 바꿀 수 있다.
- 서명하지 않은 exe라 Windows SmartScreen 경고가 뜰 수 있다.
- 컴퓨터에 WebView2가 없으면 기본 브라우저로 연다. 이때 만든 흐름은 그 브라우저에 저장된다.
- 새 기능(접어 둔 구역, 하위 흐름도, 변수, 칸 200개가 넘는 흐름)을 쓴 파일은 0.2.0에서 열리지 않는다.
- 여러 사람이 동시에 함께 고치는 기능은 없다. 두 창에서 고치면 덮어쓰지 않고 묻는다.
