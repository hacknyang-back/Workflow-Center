# HackNyang Workflow Center (WFC)

일이 어떻게 흘러가는지 칸과 선으로 그리고, 칸을 누르면 지시사항, 문서, 유튜브가 열리는 업무 흐름도 프로그램입니다.
신입사원 할 일, 사내 제품 배포 안내, 장애 대응처럼 **순서와 갈림길이 있는 일**에 씁니다.

![보기 화면. 왼쪽은 차례, 가운데는 흐름도, 오른쪽은 누른 칸의 내용](docs/images/read.jpg)

## 할 수 있는 일

| | |
|---|---|
| **그리기** | 칸을 끌어 놓고 선으로 잇습니다. 갈림길마다 "예", "아니요" 같은 이름을 붙이고, 구역으로 묶고, 메모를 붙입니다. 되돌리기, 여러 칸 함께 옮기기, 자동 정리가 있습니다 |
| **글로 만들기** | 한 줄에 한 단계씩 적으면 흐름도가 됩니다 |
| **칸에 넣기** | 지시사항, 할 일(담당과 기한 D-3, D-day, D+7), 문서, 링크와 유튜브, 파일(하나에 10MB, 모두 20MB까지), 확인 문제 |
| **여러 개 만들기** | 흐름마다 그림이 있는 목록에 모이고, 묶음으로 나눠 봅니다 |
| **따라가기** | 갈림길에서 고른 쪽으로 이어지고, 지나온 길이 색으로 남습니다. 사람마다 진행을 따로 적습니다 |
| **나눠 주기** | 받는 사람용 파일(.html)은 설치 없이 두 번 눌러 엽니다. 고칠 수 있는 파일(.hnflow), 그림(PNG), 인쇄도 됩니다 |

예제 여섯 개가 들어 있습니다. 새 프로그램 배포와 사용 안내, 신입사원 첫 주 할 일, 서비스 장애 대응, 퇴사자 계정 회수, 침해 사고 대응, 월간 서버 점검.

![고치기 화면. 왼쪽은 놓을 것, 가운데는 판, 오른쪽은 고른 칸의 내용](docs/images/edit.jpg)

## 켜기
- **Windows 10, 11**: `HackNyang-WFC-Setup.exe`로 설치하거나 `HackNyang-WFC.exe`를 바로 실행합니다. 관리자 권한이 필요 없습니다. 서명하지 않은 파일이라 처음에 Windows가 경고를 띄울 수 있습니다.
- **어디서나**: `HackNyang-WFC.html`(만들면 `dist/guide.html`)을 브라우저로 엽니다. 기능은 같습니다.

만든 흐름은 그 컴퓨터에만 저장됩니다. Windows 프로그램은 `%LocalAppData%\HackNyang\hnflow`에 두고, 프로그램을 지워도 남겨 둡니다.

## 소스에서 만들기
```bash
npm ci
npm run build                    # dist/guide.html(프로그램 화면), dist/page.html(웹 미리 보기)
npm test                         # 단위 시험
npm run e2e                      # 진짜 브라우저 시험(Playwright 필요). 일부만: node tests/e2e/run.mjs 되돌리기
node tools/export-examples.mjs   # 예제 여섯 개를 받는 사람용 파일로
node tools/build-windows.mjs     # Windows exe 와 설치 파일 (Go, makensis 필요. 리눅스에서도 된다)
```
`main`에 올리면 GitHub의 Windows에서 설치, 창 띄우기, 19MB 파일이 붙은 흐름 열고 저장하기, 제거까지 자동으로 확인합니다(`.github/workflows/windows.yml`).

## 바꾸기
- **이름, 색, 버전**: `brand.json` 한 곳. 저장 위치(`hnflow`)는 이름과 따로라 이름을 바꿔도 만든 흐름이 남습니다.
- **예제**: `src/examples/`
- **칸 그림**: `src/icons.js`
- **아이콘**: `assets/icon.svg`를 바꾸고 `node tools/icons.mjs`

| 파일 | 하는 일 |
|---|---|
| `src/model.js` | 흐름의 모양과 검사. 바깥에서 온 자료는 모두 `normalize()`를 거친다 |
| `src/board.js`, `lines.js`, `layout.js` | 판, 선이 칸을 피해 가는 길, 자동 정리 |
| `src/editor.js`, `reader.js`, `home.js` | 고치기, 보기, 목록 |
| `src/share.js`, `files.js`, `store.js` | 내보내기와 열기, 붙은 파일, 저장 |
| `windows/` | WebView2 창 하나를 띄우는 Go 프로그램과 설치 파일 |

## 지키는 것
- 받은 파일은 정해진 칸만 읽고, 글은 글자로만 넣습니다. 주소는 http와 https만 받습니다. 붙일 수 있는 파일은 문서, 그림, 소리, 영상, 압축 파일뿐이고 실행 파일과 웹페이지는 받지 않습니다.
- 화면마다 CSP가 있어 우리 스크립트만 돌고 스스로 바깥에 접속하지 않습니다. 유튜브와 링크는 사람이 눌렀을 때 브라우저에서 열립니다.
- 이름과 체크 기록은 내보낼 때 기본으로 빠집니다.
- 받은 .html 파일은 다른 웹페이지와 같습니다. 파일을 통째로 바꿔치기한 것까지 막을 수는 없으니, 모르는 사람이 보낸 .html은 열지 마세요.

확인한 것과 아직 확인하지 않은 것은 [docs/VERIFICATION.md](docs/VERIFICATION.md)에, 들어 있는 다른 사람의 것은 [THIRD-PARTY.txt](THIRD-PARTY.txt)에 있습니다.
