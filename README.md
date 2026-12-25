# HackNyang Workflow Center (WFC)

일이 어떻게 흘러가는지 칸과 선으로 그리고, 칸을 누르면 지시사항, 문서, 유튜브가 열리는 업무 흐름도 프로그램입니다.
신입사원 할 일, 사내 제품 배포 안내, 장애 대응처럼 **순서와 갈림길이 있는 일**에 씁니다.

![보기 화면. 왼쪽은 차례, 가운데는 흐름도, 오른쪽은 누른 칸의 내용](docs/images/read.jpg)

## 할 수 있는 일

| | |
|---|---|
| **그리기** | 칸을 끌어 놓고 선으로 잇습니다. 갈림길마다 "예", "아니요" 같은 이름을 붙이고, 구역으로 묶고, 메모를 붙입니다. 글이나 마크다운 문서로 초안을 만들 수도 있습니다 |
| **칸에 넣기** | 지시사항, 할 일(담당과 기한 D-3, D-day, D+7), 문서, 링크와 유튜브, 파일(하나에 10MB, 모두 20MB까지), 확인 문제, 하위 흐름도 |
| **따라가기** | 갈림길에서 고른 쪽으로 이어지고, 지나온 길이 색으로 남습니다. 막히면 까닭을 적어 둡니다 |
| **진행 관리** | 여러 사람의 진행을 한 표로 봅니다. 늦은 일, 오늘 할 일, 막힌 까닭이 보이고, 달력(.ics)과 표(.csv)로 내보냅니다 |
| **안내서 만들기** | 흐름 하나로 설치 안내서, 한 장 요약, 점검표를 만들어 종이나 PDF로 뽑습니다 |
| **발표** | 큰 글씨로 한 칸씩 넘기며 수업과 회의에서 보여 줍니다 |
| **나눠 주기** | 받는 사람용 파일(.html)은 설치 없이 두 번 눌러 엽니다. 고칠 수 있는 파일(.hnflow), 그림(PNG)도 됩니다 |
| **지키기** | 판 기록을 보고 되돌립니다. 하루에 한 번, 그리고 흐름을 지우기 바로 앞에 저절로 백업합니다 |

어두운 화면, 글자 크기 조절, 영어 화면이 있습니다.

### 진행 관리판
받는 사람이 보낸 진행 파일을 모아 읽습니다. 서버가 없고, 파일을 주고받는 일은 사람이 합니다.

![진행 관리판. 사람마다 진행, 늦은 일, 오늘 할 일, 막힌 까닭이 한 줄에 보인다](docs/images/track.jpg)

### 안내서
차례와 쪽 번호가 붙고, 갈림길에는 몇 쪽으로 갈지 적힙니다.

![안내서 만들기. 갈림길마다 갈 쪽이 적혀 있다](docs/images/guide.jpg)

### 발표 모드
왼쪽 그림에서 지금 자리가 보이고, 오른쪽에 큰 글씨로 내용이 나옵니다. 화살표 키로 넘깁니다.

![발표 모드. 왼쪽은 흐름도의 지금 칸, 오른쪽은 큰 글씨의 내용](docs/images/present.jpg)

### 견본 33개
업무 견본 20개(입사, 계정 발급, 백업 복구, 피싱 신고 등)와 HackNyang 제품 안내 13개가 들어 있습니다. 견본마다 갈림길과 흔한 실수가 적혀 있습니다. 법과 기한이 나오는 칸에는 확인한 날짜와 원문 링크가 있습니다.

![견본 고르기. 왼쪽에서 고르면 오른쪽에 미리 보인다](docs/images/samples.jpg)

<details><summary>고치는 화면과 어두운 화면</summary>

![고치기 화면. 왼쪽은 놓을 것, 가운데는 판, 오른쪽은 고른 칸의 내용](docs/images/edit.jpg)

![어두운 화면으로 본 서비스 장애 대응](docs/images/dark.jpg)
</details>

## 처음 쓰는 순서
1. 첫 화면에서 견본을 하나 골라 `가져와서 고치기`를 누릅니다.
2. 칸을 눌러 우리 회사에 맞게 고칩니다. 저절로 저장됩니다.
3. `내보내기`에서 받는 사람용 파일(.html)을 만들어 보냅니다.
4. 받은 사람은 이름과 시작일을 적고 따라가며 할 일을 체크합니다. `진행 보내기`로 진행 파일을 만들어 돌려보냅니다.
5. 첫 화면의 `진행 관리`에서 돌아온 파일을 읽습니다.

## 켜기
- **Windows 10, 11**: `HackNyang-WFC-Setup.exe`로 설치하거나 `HackNyang-WFC.exe`를 바로 실행합니다. 관리자 권한이 필요 없습니다. 서명하지 않은 파일이라 처음에 Windows가 경고를 띄울 수 있습니다.
- **어디서나**: `HackNyang-WFC.html`(만들면 `dist/guide.html`)을 브라우저로 엽니다. 기능은 같습니다.
- **받은 파일이 맞는지 보기**: 릴리스의 `SHA256SUMS`에 파일마다 고유한 값이 적혀 있습니다. PowerShell에서 `Get-FileHash 파일이름`을 치고 값이 같은지 봅니다.

만든 흐름은 그 컴퓨터에만 저장됩니다. Windows 프로그램은 `%LocalAppData%\HackNyang\hnflow`에 두고, 프로그램을 지워도 남겨 둡니다. 그 안의 `backup` 폴더에 이레 치 백업이 있습니다. 브라우저로 쓸 때는 백업이 그 브라우저 안에만 있으니, 중요한 흐름은 `백업과 되살리기 → 백업 파일 만들기`로 따로 두세요.

## 소스에서 만들기
```bash
npm ci
npm run build                    # dist/guide.html(프로그램 화면), dist/page.html(웹 미리 보기)
npm test                         # 단위 시험
npm run e2e                      # 진짜 브라우저 시험(Playwright 필요). 일부만: node tests/e2e/run.mjs 되돌리기
node tools/export-examples.mjs   # 예제 여섯 개를 받는 사람용 파일로
node tools/check-products.mjs 폴더  # 제품 안내의 명령을 제품 저장소의 글과 견준다
node tools/readme-shots.mjs      # 이 글의 화면 그림을 다시 찍는다(Playwright 필요)
node tools/build-windows.mjs     # Windows exe 와 설치 파일 (Go, makensis 필요. 리눅스에서도 된다)
```
`main`에 올리면 GitHub의 Windows에서 설치, 창 띄우기, 19MB 파일이 붙은 흐름 열고 저장하기, 켜 둔 채 새 판 설치하기, 제거까지 자동으로 확인합니다(`.github/workflows/windows.yml`). 화면 시험은 Chromium, Firefox, WebKit에서 따로 돕니다(`.github/workflows/screens.yml`).

## 바꾸기
- **이름, 색, 버전**: `brand.json` 한 곳. 저장 위치(`hnflow`)는 이름과 따로라 이름을 바꿔도 만든 흐름이 남습니다.
- **예제와 견본**: `src/examples/`
- **화면의 문구**: `src/words.js`, `src/words-app.js`에 한국어와 영어를 함께 적습니다.
- **칸 그림**: `src/icons.js`
- **아이콘**: `assets/icon.svg`를 바꾸고 `node tools/icons.mjs`

| 파일 | 하는 일 |
|---|---|
| `src/model.js` | 흐름의 모양과 검사. 바깥에서 온 자료는 모두 `normalize()`를 거친다 |
| `src/board.js`, `lines.js`, `layout.js` | 판, 선이 칸을 피해 가는 길, 자동 정리 |
| `src/editor.js`, `reader.js`, `home.js` | 고치기, 보기, 목록 |
| `src/track.js`, `guide.js`, `present.js`, `samples.js` | 진행 관리판, 안내서, 발표, 견본 고르기 |
| `src/share.js`, `files.js`, `store.js`, `backup.js` | 내보내기와 열기, 붙은 파일, 저장, 백업 |
| `windows/` | WebView2 창 하나를 띄우는 Go 프로그램과 설치 파일 |

## 지키는 것
- 받은 파일은 정해진 칸만 읽고, 글은 글자로만 넣습니다. 주소는 http와 https만 받습니다. 붙일 수 있는 파일은 문서, 그림, 소리, 영상, 압축 파일뿐이고 실행 파일과 웹페이지는 받지 않습니다.
- 화면마다 CSP가 있어 우리 스크립트만 돌고 스스로 바깥에 접속하지 않습니다. 유튜브와 링크는 사람이 눌렀을 때 브라우저에서 열립니다.
- 이름과 체크 기록은 내보낼 때 기본으로 빠집니다. 진행 파일을 만들 때는 무엇이 담기는지 먼저 보여 줍니다.
- 표(.csv)의 칸은 엑셀에서 계산식으로 실행되지 않게 막습니다.
- 두 창에서 같은 흐름을 고치면 조용히 덮어쓰지 않고 묻습니다.
- 모르는 사람이 보낸 .html은 열지 마세요. .html 안에는 코드가 들어갈 수 있고, 누군가 우리 파일처럼 꾸민 것까지 이 프로그램이 막을 수는 없습니다. 브라우저에 따라서는 내 컴퓨터에서 연 .html끼리 저장한 것을 함께 볼 수 있습니다. 그래서 **중요한 흐름은 Windows 프로그램으로 다루기를 권합니다.** 저장하는 곳이 브라우저와 따로입니다.

무엇이 바뀌었는지는 [CHANGELOG.md](CHANGELOG.md)에, 왜 그렇게 만들었고 무엇이 잘못됐었는지는 [docs/HISTORY.md](docs/HISTORY.md)에, 끝난 것과 다음 할 것은 [docs/ROADMAP.md](docs/ROADMAP.md)에 있습니다. 확인한 것과 아직 확인하지 않은 것은 [docs/VERIFICATION.md](docs/VERIFICATION.md)에, 들어 있는 다른 사람의 것은 [THIRD-PARTY.txt](THIRD-PARTY.txt)에 있습니다.

## 라이선스
[Apache License 2.0](LICENSE)입니다. 누구나 무료로 쓰고, 고치고, 나눠 줄 수 있습니다. 나눠 줄 때는 `LICENSE`와 [NOTICE](NOTICE)를 함께 넣고, 고친 파일에는 고쳤다고 적어 주세요. 들어 있는 글꼴과 부품은 자기 라이선스를 그대로 따르며, 그 글은 [THIRD-PARTY.txt](THIRD-PARTY.txt)에 있습니다.

Copyright 2026 HackNyang
