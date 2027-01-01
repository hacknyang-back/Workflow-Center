; 관리자 권한 없이 쓰는 사람 자리에만 설치한다
Unicode true
!include "MUI2.nsh"
!include "gen\brand.nsh"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\HackNyang.hnflow"
Name "${TITLE}"
OutFile "..\dist\${NAME}-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\HackNyang\hnflow"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ManifestDPIAware true
!define MUI_ICON "icon\app.ico"
!define MUI_UNICON "icon\app.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\${NAME}.exe"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Korean"
!insertmacro MUI_LANGUAGE "English"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${TITLE}"
VIAddVersionKey "CompanyName" "HackNyang"
VIAddVersionKey "FileDescription" "${TITLE} 설치"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "HackNyang"

Section
  SetOutPath "$INSTDIR"
  ; 시험판 0.1.0 의 자취를 치운다
  Delete "$INSTDIR\HackNyang-WFC-Guide.exe"
  StrCmp "$INSTDIR" "$LOCALAPPDATA\Programs\HackNyang\hnflow" 0 skipOldLinks
  Delete "$SMPROGRAMS\HackNyang WFC 가이드.lnk"
  Delete "$DESKTOP\HackNyang WFC 가이드.lnk"
  skipOldLinks:
  ; 켜져 있으면 바꿀 수 없다. 옛 프로그램이 남은 채 새 판으로 적히지 않게 멈춘다
  again:
  ClearErrors
  Delete "$INSTDIR\${NAME}.exe"
  IfErrors 0 ready
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "${TITLE}가 켜져 있습니다. 창을 닫고 다시 시도해 주세요." /SD IDCANCEL IDRETRY again
  SetErrorLevel 2
  Abort
  ready:
  File "..\dist\${NAME}.exe"
  File /oname=THIRD-PARTY.txt "..\THIRD-PARTY.txt"
  File "..\LICENSE"
  File "..\NOTICE"
  WriteUninstaller "$INSTDIR\uninstall.exe"
  ; 별도 경로에 풀면 기존 프로그램의 연결과 바로 가기를 바꾸지 않는다.
  StrCmp "$INSTDIR" "$LOCALAPPDATA\Programs\HackNyang\hnflow" 0 standalone
  CreateShortcut "$SMPROGRAMS\${TITLE}.lnk" "$INSTDIR\${NAME}.exe"
  CreateShortcut "$DESKTOP\${TITLE}.lnk" "$INSTDIR\${NAME}.exe"
  ; .hnflow 를 두 번 누르면 열린다
  WriteRegStr HKCU "Software\Classes\.hnflow" "" "HackNyang.hnflow"
  WriteRegStr HKCU "Software\Classes\HackNyang.hnflow" "" "업무 흐름도"
  WriteRegStr HKCU "Software\Classes\HackNyang.hnflow\DefaultIcon" "" "$INSTDIR\${NAME}.exe,0"
  WriteRegStr HKCU "Software\Classes\HackNyang.hnflow\shell\open\command" "" '"$INSTDIR\${NAME}.exe" "%1"'
  ; 받은 진행 파일(.hnrun)도 두 번 누르면 진행 관리에 들어간다
  WriteRegStr HKCU "Software\Classes\.hnrun" "" "HackNyang.hnrun"
  WriteRegStr HKCU "Software\Classes\HackNyang.hnrun" "" "업무 흐름 진행"
  WriteRegStr HKCU "Software\Classes\HackNyang.hnrun\DefaultIcon" "" "$INSTDIR\${NAME}.exe,0"
  WriteRegStr HKCU "Software\Classes\HackNyang.hnrun\shell\open\command" "" '"$INSTDIR\${NAME}.exe" "%1"'
  WriteRegStr HKCU "${KEY}" "DisplayName" "${TITLE}"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${KEY}" "Publisher" "HackNyang"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\${NAME}.exe"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  standalone:
SectionEnd

; 만든 흐름(%LocalAppData%\HackNyang\hnflow)는 지우지 않는다. 다시 설치하면 그대로 나온다.
Section "Uninstall"
  ; 켜져 있으면 지울 수 없다. 프로그램만 남고 지우는 길이 사라지지 않게, 다른 것을 지우기 앞에 멈춘다
  again:
  ClearErrors
  Delete "$INSTDIR\${NAME}.exe"
  IfErrors 0 ready
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "${TITLE}가 켜져 있습니다. 창을 닫고 다시 시도해 주세요." /SD IDCANCEL IDRETRY again
  SetErrorLevel 2
  Abort
  ready:
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\NOTICE"
  Delete "$INSTDIR\THIRD-PARTY.txt"
  Delete "$INSTDIR\uninstall.exe"
  RMDir "$INSTDIR"
  StrCmp "$INSTDIR" "$LOCALAPPDATA\Programs\HackNyang\hnflow" 0 noShell
  Delete "$SMPROGRAMS\${TITLE}.lnk"
  Delete "$DESKTOP\${TITLE}.lnk"
  DeleteRegKey HKCU "Software\Classes\HackNyang.hnflow"
  ReadRegStr $0 HKCU "Software\Classes\.hnflow" ""
  StrCmp $0 "HackNyang.hnflow" 0 +2
  DeleteRegKey HKCU "Software\Classes\.hnflow"
  DeleteRegKey HKCU "Software\Classes\HackNyang.hnrun"
  ReadRegStr $0 HKCU "Software\Classes\.hnrun" ""
  StrCmp $0 "HackNyang.hnrun" 0 +2
  DeleteRegKey HKCU "Software\Classes\.hnrun"
  DeleteRegKey HKCU "${KEY}"
  noShell:
SectionEnd
