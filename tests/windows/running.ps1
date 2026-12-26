# 프로그램을 켜 둔 채 새 판을 설치하면 무엇이 나오는지 본다. 먼저 한 번 설치해 두어야 한다: pwsh tests/windows/running.ps1 dist/HackNyang-WFC-Setup.exe
# 조용한 설치와 지우기는 아무것도 바꾸지 않고 멈추고, 보통 설치는 닫아 달라고 묻고, 창을 닫고 "다시 시도"를 누르면 이어진다.
param([string]$Setup)
$ErrorActionPreference = 'Stop'; $Setup = (Resolve-Path $Setup).Path; $home_ = "$env:LOCALAPPDATA/Programs/HackNyang/hnflow"; $exe = "$home_/HackNyang-WFC.exe"
function Check($ok, $what) { if (-not $ok) { throw "되지 않음: $what" }; Write-Host "  맞다: $what" }
function Until($what, $f) { foreach ($i in 1..100) { $v = & $f; if ($v) { return $v }; Start-Sleep -Milliseconds 200 }; throw "기다려도 되지 않음: $what" }
Add-Type -Namespace Hn -Name Win -MemberDefinition @'
[DllImport("user32", CharSet = CharSet.Unicode)] public static extern System.IntPtr FindWindowExW(System.IntPtr parent, System.IntPtr after, string cls, string title);
[DllImport("user32", CharSet = CharSet.Unicode)] public static extern int GetWindowTextW(System.IntPtr h, System.Text.StringBuilder text, int max);
[DllImport("user32")] public static extern uint GetWindowThreadProcessId(System.IntPtr h, out uint id);
[DllImport("user32")] public static extern System.IntPtr GetDlgItem(System.IntPtr h, int id);
[DllImport("user32")] public static extern bool PostMessageW(System.IntPtr h, uint msg, System.IntPtr w, System.IntPtr l);
'@
# 설치 프로그램이 띄운 물음 창을 찾는다. 글은 65535 번 자리에 있다
function Ask($id) { $h = [IntPtr]::Zero; while (($h = [Hn.Win]::FindWindowExW([IntPtr]::Zero, $h, '#32770', [NullString]::Value)) -ne [IntPtr]::Zero) { $who = [uint32]0; [void][Hn.Win]::GetWindowThreadProcessId($h, [ref]$who); if ($who -ne $id) { continue }; $s = [Text.StringBuilder]::new(500); [void][Hn.Win]::GetWindowTextW([Hn.Win]::GetDlgItem($h, 65535), $s, 500); if ($s.Length) { return @{ h = $h; text = $s.ToString() } } } }

$was = (Get-FileHash $exe).Hash; $uninst = "$home_/uninstall.exe"; $app = Start-Process $exe -PassThru; Start-Sleep 8; Check (-not $app.HasExited) '프로그램이 켜져 있다'
$quiet = Start-Process $Setup '/S' -PassThru; [void]$quiet.Handle; Check ($quiet.WaitForExit(60000)) '조용한 설치가 스스로 끝난다'; Check ($quiet.ExitCode -eq 2) "조용한 설치는 실패했다고 알린다 ($($quiet.ExitCode))"
Check ((Get-FileHash $exe).Hash -eq $was) '쓰던 프로그램이 그대로 있다'; Check (-not $app.HasExited) '켜 둔 프로그램이 꺼지지 않았다'
# 켜 둔 채 지우기: 하나라도 못 지울 것 같으면 아무것도 지우지 않는다. _? 를 주면 지우는 프로그램이 자리를 옮기지 않아 끝난 값을 볼 수 있다
$key = 'HKCU:/Software/Microsoft/Windows/CurrentVersion/Uninstall/HackNyang.hnflow'; $del = Start-Process $uninst "/S _?=$($home_ -replace '/', '\')" -PassThru; [void]$del.Handle; Check ($del.WaitForExit(60000)) '조용한 지우기가 스스로 끝난다'; Check ($del.ExitCode -eq 2) "조용한 지우기는 실패했다고 알린다 ($($del.ExitCode))"
Check ((Test-Path $exe) -and (Test-Path $uninst) -and (Test-Path $key)) '지우지 못했으면 다시 지울 길이 남는다'; Check (-not $app.HasExited) '켜 둔 프로그램이 꺼지지 않았다'
$at = Get-Date; $setupRun = Start-Process $Setup -PassThru; $ask = Until '물음 창' { Ask $setupRun.Id }; Write-Host "  물음: $($ask.text)"; Check ($ask.text -match '켜져 있습니다. 창을 닫고 다시 시도해 주세요') '닫아 달라고 묻는다'
[void]$app.CloseMainWindow(); Check ($app.WaitForExit(20000)) '창을 닫으면 프로그램이 끝난다'
# 다시 시도(4)를 누른다. 파일이 아직 잡혀 있으면 한 번 더 물을 수 있어, 물음이 있을 때마다 누른다
[void](Until '설치가 이어지기' { $a = Ask $setupRun.Id; if ($a) { [void][Hn.Win]::PostMessageW($a.h, 0x111, [IntPtr]4, [IntPtr]::Zero) }; (Test-Path $exe) -and (Get-Item $uninst).LastWriteTime -gt $at }); Start-Sleep 2; Check ((Get-FileHash $exe).Hash -eq $was) '새 프로그램이 들어갔다'
Stop-Process $setupRun -ErrorAction SilentlyContinue; Write-Host '켜 둔 채 설치하고 지우기 확인 통과'
