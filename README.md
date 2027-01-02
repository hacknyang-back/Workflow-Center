# HackNyang WFC · Flow · 플로우

**한 흐름도에서 구조 발표와 학생 실습, 회신 채점을 준비합니다.**

[다운로드 v0.8.0](https://github.com/hacknyang-back/Workflow-Center/releases/tag/v0.8.0)　·　Windows · Web　·　[English](README.en.md)

**빠른 시작**　Windows 설치판 또는 단일 실행 파일을 선택하거나 독립 HTML을 내려받아 브라우저로 엽니다.

주문 조회 견본에서 502 응답을 따라가세요. 학생용 파일에 정답과 강사 메모가 없는지 확인한 뒤 배포합니다.

<p align="center"><img src="docs/images/structure-08.png" width="620" alt="HackNyang WFC · Flow · 플로우 — 한 흐름도에서 구조 발표와 학생 실습, 회신 채점을 준비합니다."></p>

<details>
<summary><strong>설치 파일과 SHA-256</strong></summary>

#### [v0.8.0](https://github.com/hacknyang-back/Workflow-Center/releases/tag/v0.8.0) · 2027-01-01 UTC

- [HackNyang-WFC-Setup.exe](https://github.com/hacknyang-back/Workflow-Center/releases/download/v0.8.0/HackNyang-WFC-Setup.exe)  
  SHA-256 `ab60b6ef9c517d244dcb646c837c832dbe2a7c0c9d0dceafc26e2bcd6c3dc4a3`
- [HackNyang-WFC.exe](https://github.com/hacknyang-back/Workflow-Center/releases/download/v0.8.0/HackNyang-WFC.exe)  
  SHA-256 `d874c495a41bcccdb56aa8eed8ef78c8dfc17e49a2cf139f78cf6835b6ae7ef2`
- [HackNyang-WFC.html](https://github.com/hacknyang-back/Workflow-Center/releases/download/v0.8.0/HackNyang-WFC.html)  
  SHA-256 `14676c6770f5bf099bcbc3988b014b2ad523a5c67e6d8be9197743165f7a384c`

[SHA256SUMS](https://github.com/hacknyang-back/Workflow-Center/releases/download/v0.8.0/SHA256SUMS)

실행 전 받은 파일의 SHA-256을 위 값과 대조하세요.

</details>

<details>
<summary><strong>검증 결과와 한계 · 개발 기록</strong></summary>

세 브라우저에서 회신 9조합을 확인했습니다. 구조 요소 200개의 전체 보기와 첫 강조는 107.5ms로 100ms 목표를 넘었습니다.

[설치·사용](https://github.com/hacknyang-back/Workflow-Center/blob/611f765a02d255df2aaecf212f21d0d375cc4041/README.md) · [검증](https://github.com/hacknyang-back/Workflow-Center/blob/611f765a02d255df2aaecf212f21d0d375cc4041/docs/VERIFICATION.md) · [개발 기록](https://github.com/hacknyang-back/Workflow-Center/blob/611f765a02d255df2aaecf212f21d0d375cc4041/CHANGELOG.md) · [계획·남은 검증](https://github.com/hacknyang-back/Workflow-Center/blob/611f765a02d255df2aaecf212f21d0d375cc4041/docs/ROADMAP.md)

</details>

---

> **상세 사용법과 개발 기록**

# HackNyang Workflow Center (WFC)

플로우는 한 원본에서 **구조를 설명하고, 직접 실습하고, 다음 사람에게 일을 넘기는** 오프라인 도구입니다. 짧은 업무는 글로 순서를 적는 것만으로 시작할 수 있습니다.

**[플로우 v0.8.0 다운로드](https://github.com/hacknyang-back/Workflow-Center/releases/tag/v0.8.0)** · [처음 설치와 복원](docs/RELEASE-0.8.md) · [5분 시연과 50분 수업안](docs/CLASSROOM.md) · [검증 결과와 한계](docs/VERIFICATION.md)

바로 시작하려면 [오프라인 HTML](https://github.com/hacknyang-back/Workflow-Center/releases/download/v0.8.0/HackNyang-WFC.html)을 내려받아 브라우저에서 여세요. Windows x64에서는 [실행판](https://github.com/hacknyang-back/Workflow-Center/releases/download/v0.8.0/HackNyang-WFC.exe) 또는 [설치판](https://github.com/hacknyang-back/Workflow-Center/releases/download/v0.8.0/HackNyang-WFC-Setup.exe)을 사용할 수 있습니다. Windows 파일은 서명되지 않았습니다. 기존 자료는 업데이트 전에 외부 백업으로 보관하세요.

## 5분 안에 첫 수업 열기

1. **견본 고치기 → 주문 조회가 왜 실패했나**를 누릅니다. **구조 설명하기 → 구조 발표**를 엽니다.
2. 방향키로 정상 요청과 응답을 따라갑니다. **502 응답**에서 멈추고 학생에게 먼저 확인할 구간을 묻습니다. **프록시 기록 → 수신 포트 확인 → 복구 확인**에서 가상의 증거를 하나씩 공개합니다.
3. **내보내기 → 학생용 배포와 실습지**에서 전달할 내용을 확인합니다. **학생 HTML · 회신 채점**에는 정답과 강사 메모가 없습니다. **연습 HTML · 답 포함**은 곧바로 해설을 보여 줍니다. 일반 편집 원본과 강사용 해설은 따로 보관하세요.

**Docker 수업을 다음 기수로 넘기기**는 같은 서비스로 들어가는 두 길과 세 사람의 회신을 다룹니다. **강의실 준비와 인수인계**는 교재가 부족할 때 대안과 다음 담당자가 확인할 시점을 남깁니다. 세 수업은 기존 견본 목록과 별도로 제공합니다.

![프록시가 연결을 시도한 포트와 정상 조회의 최초 차이를 비교하는 구조 발표](docs/images/structure-08.png)

![보기 화면. 왼쪽은 차례, 가운데는 흐름도, 오른쪽은 누른 칸의 내용](docs/images/read.jpg)

## 할 수 있는 일

| | |
|---|---|
| **구조와 장면** | 같은 그림에서 요청과 응답, 동시 작업, 정상과 장애를 설명합니다. 그림의 선은 진행률에 들어가지 않습니다 |
| **실습과 인계** | 예측·관측·도움 요청과 시도 순서를 남깁니다. 담당·선행 조건·기대값·대안·다음 확인을 인쇄합니다 |
| **다음 기수** | 동의받은 회신에서 막힘과 재도전 해결을 구분하고, 장면으로 돌아가거나 진도 없는 사본을 만듭니다 |
| **수업 자료 반입** | 직접 고른 학생용 README와 그림 또는 일반 글과 그림을 확인한 뒤 단계에 넣습니다 |
| **지시사항 미리 보기** | 글을 쓰는 동안 입력란 아래에서 제목, 목록, 강조, 명령과 변수 값을 바로 확인합니다. 미리 보기를 접을 수도 있습니다 |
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
3. 일반 업무 자료는 `내보내기`에서 HTML을 만듭니다. 답과 비공개 내용을 빼려면 **학생용 배포와 실습지**를 선택합니다.
4. 받은 사람은 이름과 시작일을 적고 따라가며 할 일을 체크합니다. `진행 보내기`로 진행 파일을 만들어 돌려보냅니다.
5. 첫 화면의 `진행 관리`에서 돌아온 파일을 읽습니다.

### 수업에서 사용하기
- **시연** 중에는 체크와 답이 학습 기록에 남지 않습니다. 발표 화면의 ‘처음부터’를 누르면 시연 중의 체크, 답과 갈림길 선택도 초기화됩니다.
- **다시 열기**에서 선택한 경로에 막힘이 있으면 그 단계가 먼저 나옵니다. 막힘이 없으면 틀린 문제를 다시 풀거나 남은 단계를 이어 갑니다. 하위 흐름으로도 돌아갑니다.
- **진행 관리**에서 이름, 현재 단계, 막힌 까닭으로 찾습니다. 막힌 단계 제목을 누르면 해당 기록의 그 칸이 열립니다. 답을 보내기로 선택한 경우에만 강사가 오답을 확인할 수 있습니다.
- **내보내기 → 안내서 만들기 · 인쇄**에서 안내서, 한 장 요약, 점검표를 미리 보고 인쇄합니다. 이름과 체크 기록을 선택하면 점검표에 해당 사람의 이름, 시작일, 고른 갈래와 체크가 표시됩니다. 일반 안내서와 요약에는 학습 기록이 들어가지 않습니다.

### 파일을 옮기거나 전에 쓰던 버전으로 열 때

- 기존 v2·v3 절차는 새 기능을 쓰기 전까지 해당 형식으로 유지합니다. 구조·인계·강사 전용·자료 반입·선택지 재정렬을 적용하면 v4가 될 수 있습니다. **v4 원본은 0.8 이상에서** 여세요. 구버전 사용자는 학생 HTML로 설치 없이 읽고 회신할 수 있습니다.
- 실습 중에는 강사 원본의 판을 유지하세요. 장면과 문제를 고치기 전에 원본과 백업을 따로 보관하고 다음 기수용 사본에서 수정하세요.
- 같은 HTML을 이동하거나 브라우저 데이터를 지우면 진행을 못 찾을 수 있습니다. 직접 저장한 진행 파일은 같은 판의 HTML에서 **더 보기 → 내 회신으로 이어서 하기**로 불러옵니다.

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
npm install --no-save --package-lock=false playwright@1.66.1
npx playwright install chromium --only-shell
npm run e2e                      # 진짜 브라우저 시험(Playwright 필요). 일부만: node tests/e2e/run.mjs 되돌리기
node tests/windows/rehearse.mjs  # 빌드 뒤 19MiB 첨부와 외부 백업 복원 확인 (dist/rehearse)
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
| `src/structure.js`, `studio.js`, `stage.js` | 구조 참조, 장면 편집과 발표 |
| `src/exercise.js`, `material.js`, `publication.js` | 관측과 집계, 선택 자료 반입, 학생 공개 범위 |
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
