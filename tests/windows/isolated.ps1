# Only use an isolated target. No registry, file associations or existing profiles.
$ErrorActionPreference='Stop'
$here=(Resolve-Path "$PSScriptRoot\..\..").Path
$dist=Join-Path $here dist
$lab=Join-Path $dist ('standalone-'+[guid]::NewGuid().ToString('N'))
$setup=Join-Path $dist 'HackNyang-WFC-Setup.exe'
$exe=Join-Path $lab 'HackNyang-WFC.exe'
if((Test-Path -LiteralPath $lab) -or !$lab.StartsWith("$dist\standalone-")) {throw 'unsafe target'}
function Invoke-TestSetup {
  $result=Start-Process -FilePath $setup -ArgumentList "/S /D=$lab" -WindowStyle Hidden -Wait -PassThru
  if($result.ExitCode -ne 0){throw 'setup'}
  foreach($name in 'LICENSE','NOTICE','THIRD-PARTY.txt'){
    if((Get-FileHash -LiteralPath "$lab\$name").Hash -ne (Get-FileHash -LiteralPath "$here\$name").Hash){throw $name}
  }
  if((Get-FileHash $exe).Hash -ne (Get-FileHash "$dist\HackNyang-WFC.exe").Hash){throw 'wrong binary'}
  (Get-Item $exe).VersionInfo.FileVersion
}
# Seed an earlier app only when the caller supplied a dedicated reference binary.
if ($env:WFC_REFERENCE) {
  New-Item -ItemType Directory -Path $lab | Out-Null
  Copy-Item -LiteralPath $env:WFC_REFERENCE -Destination $exe
  (Get-Item $exe).VersionInfo.FileVersion
}
Invoke-TestSetup
Invoke-TestSetup
$removed=Start-Process -FilePath "$lab\uninstall.exe" -ArgumentList "/S _?=$lab" -WindowStyle Hidden -Wait -PassThru
if($removed.ExitCode -ne 0 -or (Test-Path -LiteralPath $exe)){throw 'uninstall'}
'uninstall ok'
Invoke-TestSetup
"reinstall ok $lab"
