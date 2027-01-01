# 플로우 0.8.0 설치와 첫 수업

[정식 배포 파일과 공개판 확인 결과](https://github.com/hacknyang-back/Workflow-Center/releases/tag/v0.8.0) · [파일별 SHA-256](https://github.com/hacknyang-back/Workflow-Center/releases/download/v0.8.0/SHA256SUMS)

교육 개선 여덟 커밋과 추가 개발 열한 커밋을 포함합니다. 편집과 발표에 쓸 파일 하나를 먼저 고르세요.

| 사용 환경 | 받을 파일 | 시작 방법 |
|---|---|---|
| 설치 없이 브라우저에서 편집 | [HackNyang-WFC.html](https://github.com/hacknyang-back/Workflow-Center/releases/download/v0.8.0/HackNyang-WFC.html) | 내려받은 파일을 최신 브라우저로 엽니다. |
| Windows 10·11 x64에서 바로 실행 | [HackNyang-WFC.exe](https://github.com/hacknyang-back/Workflow-Center/releases/download/v0.8.0/HackNyang-WFC.exe) | 검증합 확인 후 실행합니다. |
| Windows 현재 사용자에게 설치 | [HackNyang-WFC-Setup.exe](https://github.com/hacknyang-back/Workflow-Center/releases/download/v0.8.0/HackNyang-WFC-Setup.exe) | 기존 자료를 백업하고 플로우를 종료한 뒤 설치합니다. |
| 실습만 하는 학생 | 강사가 만든 학생 HTML | 수업에서 받은 파일을 엽니다. 공개 편집 프로그램은 필요하지 않습니다. |

## 첫 수업

같은 그림에서 정상과 장애를 설명하고, 학생이 판단한 근거를 회신받고, 인수자가 확인할 한 가지를 남길 수 있습니다. 기존 흐름은 그대로 열어 쓰고 필요한 문서에만 구조와 장면을 추가합니다. **견본 고치기 → 주문 조회가 왜 실패했나 → 구조 설명하기 → 구조 발표**로 시작하세요.

학생 HTML은 별도 설치 없이 열립니다. 학생용 회신 채점과 답을 담은 자율 연습을 구별하세요. 실습 결과는 학습자가 기록한 내용입니다. 서버나 Docker의 실제 상태를 점검하거나 설정을 바꾸지 않습니다. 스냅이 없어도 강의 자료를 만들 수 있습니다.

- [수업 3편과 지도안](CLASSROOM.md)
- [바뀐 내용](../CHANGELOG.md)
- [검증 범위와 측정값](VERIFICATION.md)

## 설치와 복원

1. Windows 10·11 x64에서 Microsoft Edge WebView2 Runtime을 확인합니다. 실행 파일과 설치 파일 모두 **서명하지 않았습니다**. 사용하는 조직의 설치 정책을 따르세요. 서명 경고를 무시하도록 안내하지 않습니다.
2. 쓰던 환경에서는 먼저 **백업과 되살리기 → 백업 파일 만들기**로 외부 사본을 보관합니다. 수업마다 실제로 나눠 준 HTML과 강사용 원본도 별도 폴더에 보관합니다. 자동 백업에는 크기 한도 때문에 첨부가 빠질 수 있어 누락 수를 확인합니다.
3. 설치판은 사용자가 플로우를 종료한 뒤 설치 파일을 실행합니다. 설치 없이 쓰려면 단일 실행 파일을 사용합니다. 두 실행 방식은 같은 사용자 저장 위치를 씁니다. 실험용으로 별도 폴더에 복사하는 것만으로 사용자 기록이 분리되지는 않습니다.
4. Windows 문서와 백업은 사용자별 `%LocalAppData%\HackNyang\hnflow` 아래 있습니다. 제거해도 이 자료는 남습니다. 새 환경에서 **백업과 되살리기**로 들어가 백업 또는 **파일 열기**로 `.hnback`을 골라 문서·진행·첨부를 확인한 뒤 필요한 항목을 복원합니다. 복원할 문서의 판과 회신 판을 함께 맞춥니다.
5. 웹판은 HTML을 직접 열어 씁니다. 브라우저·프로필·파일 위치에 따라 저장 영역이 달라집니다. 비공개 창, 사이트 데이터 삭제와 저장 공간 부족에 대비해 파일로 따로 보관합니다. 출처를 모르는 HTML을 열지 마세요.
6. 이전 버전으로 돌아갈 때는 이전 판에서 저장한 원본과 백업을 사용합니다. v4 파일의 버전 숫자를 바꾸면 내용을 잃을 수 있습니다. 0.8의 편집 기능이 없는 환경에는 학생 HTML이나 검토한 PDF를 전달합니다.

## 배포 파일 확인

| 배포 파일 | 용도 |
|---|---|
| HackNyang-WFC-Setup.exe | 현재 사용자용 설치 파일 |
| HackNyang-WFC.exe | 설치 없는 Windows 실행 파일 |
| HackNyang-WFC.html | 편집 가능한 브라우저판 |
| HackNyang-WFC-LICENSE.txt | Apache License 2.0 |
| HackNyang-WFC-NOTICE.txt | 저작권 고지 |
| HackNyang-WFC-THIRD-PARTY.txt | 함께 제공하는 구성 요소의 고지 |
| SHA256SUMS | 위 여섯 파일의 SHA-256 |

설치 경로에서도 `LICENSE`, `NOTICE`, `THIRD-PARTY.txt`를 확인합니다. 내려받은 파일은 PowerShell의 `Get-FileHash`로 해당 묶음의 SHA256SUMS와 대조합니다. 빌드 환경과 시각에 따라 설치 파일의 해시가 달라질 수 있습니다. 다른 빌드의 검증합을 재사용하지 않습니다.

예를 들어 실행판을 받은 폴더에서 다음 명령을 실행해 표시되는 두 값을 대조합니다. 대소문자는 구분하지 않습니다. 값이 다르면 실행하지 말고 같은 릴리스에서 다시 받으세요.

```powershell
Get-FileHash -LiteralPath .\HackNyang-WFC.exe -Algorithm SHA256
Select-String -LiteralPath .\SHA256SUMS -Pattern '  HackNyang-WFC\.exe$'
```

정식 배포에는 실제 강사 원본과 수강생의 진행 파일이 없습니다. 수업에 사용할 자료는 프로그램에서 직접 만들고, 공유 전에 화면에 보이는 글과 그림을 확인하세요. [검증 기록](VERIFICATION.md)에서 대형 구조도 전환 지연과 실물 장비 시험 범위를 확인할 수 있습니다.
