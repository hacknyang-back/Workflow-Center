# Run in PowerShell from the checkout after the Windows build.
param([string]$Baseline,[string]$Education,[int]$Count=0,[string]$Large,[string[]]$Lessons)
$ErrorActionPreference='Stop'
$roots=@{candidate='dist'}
if($Baseline -and $Education){$roots.base=$Baseline;$roots.edu=$Education}
$store=Join-Path (Resolve-Path dist).Path ('profiles-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $store|Out-Null
$store
function Invoke-Profile([string]$v,[string]$code,[string]$inputFile='',[string]$prior='') {
 $test=Join-Path $store "$v-$code"
 New-Item -ItemType Directory $test|Out-Null
 $exe=(Resolve-Path ($roots[$v]+'/HackNyang-WFC.exe')).Path
 $env:LOCALAPPDATA=$test
 $env:USERPROFILE=$test
 $env:WEBVIEW2_USER_DATA_FOLDER=Join-Path $test 'WV'
 $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--disable-background-networking --no-first-run'
 if($inputFile){
   $prefs=New-Item -ItemType Directory -Force "$test\WV\EBWebView\Default"
   $down=New-Item -ItemType Directory -Force "$test\Downloads"
   $cfg=@{download=@{default_directory=$down.FullName;prompt_for_download=$false}}|ConvertTo-Json -Compress
   [IO.File]::WriteAllText("$prefs\Preferences",$cfg,[Text.UTF8Encoding]::new($false))
 }
 if($prior){
   $dir=New-Item -ItemType Directory -Force "$test\HackNyang\hnflow\backup"
   Get-ChildItem "$prior\HackNyang\hnflow\backup" -Filter '*.hnback' |Copy-Item -Destination $dir
 }
 $argsList=@('--selftest',('"'+$test+'\'+$code+'.json"'))
 if($inputFile){$argsList+=('"'+$inputFile+'"')}
 $timer=[Diagnostics.Stopwatch]::StartNew()
 $proc=Start-Process -FilePath $exe -ArgumentList $argsList -WindowStyle Hidden -PassThru
 $peak=0;$handles=0;$threads=0;$cpu=0
 while(!$proc.HasExited -and $timer.Elapsed.TotalSeconds -lt 135) {
   $proc.Refresh()
   $peak=[math]::Max([long]$peak,[long]$proc.WorkingSet64)
   $handles=[math]::Max([int]$handles,[int]$proc.HandleCount)
   $threads=[math]::Max([int]$threads,[int]$proc.Threads.Count)
   $cpu=[math]::Max([double]$cpu,[double]$proc.CPU)
   Start-Sleep -Milliseconds 40
 }
 $time=$timer.ElapsedMilliseconds
 if(!$proc.HasExited){$proc.Kill();throw 'test process timeout'}
 if(!(Test-Path "$test\$code.json")){ Get-Content "$test\HackNyang\hnflow\log.txt" -Tail 5;throw "exit $($proc.ExitCode)"}
 $r=Get-Content -Raw "$test\$code.json" -Encoding UTF8|ConvertFrom-Json
 $row=[ordered]@{build=$v;test=$code;ms=$time;MB=[math]::Round($peak/1MB,2);threads=$threads;handles=$handles;cpu=$cpu;report=$r}
 $line=$row | ConvertTo-Json -Compress -Depth 6
 if($code -like 'lesson*' -and (!$r.unchanged -or !$r.sameMap -or !$r.parts)){throw 'no presentation'}
 $line | Add-Content -Encoding UTF8 "$store\results.jsonl"; $line
 if(!$r.webview2 -or $r.errors.Count -gt 0 -or $r.echoed -ne 0){throw 'WebView test failed'}
}
$old=@{}
foreach($k in 'LOCALAPPDATA','USERPROFILE','WEBVIEW2_USER_DATA_FOLDER','WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS'){
 $old[$k]=[Environment]::GetEnvironmentVariable($k,'Process')
}
try{
 $order=if($roots.Count -gt 1){@('base','edu','candidate')}else{, @('candidate')}
 for($i=0;$i -lt $Count;$i++){
   for($j=0;$j -lt $order.Count;$j++){Invoke-Profile $order[(($i+$j)%$order.Count)] "home$i"}
 }
 if($Large){
   Invoke-Profile 'candidate' 'home'
   Invoke-Profile 'candidate' 'file' (Resolve-Path -LiteralPath $Large).Path
   Invoke-Profile 'candidate' 'back' '' "$store\candidate-file"
   $reports=New-Item -ItemType Directory "$store\reports"
   foreach($key in 'home','file','back'){
     Copy-Item -LiteralPath "$store\candidate-$key\$key.json" -Destination $reports.FullName
   }
   Copy-Item -LiteralPath "$store\candidate-file\file-saved.html" -Destination $reports.FullName
   node tests/windows/check.mjs $reports.FullName "$store\candidate-file\Downloads" (Resolve-Path -LiteralPath $Large).Path
   if($LASTEXITCODE){throw 'Windows check failed'}
 }
 $index=0
 foreach($path in $Lessons){
   Invoke-Profile 'candidate' "lesson$index" (Resolve-Path -LiteralPath $path).Path
   $index++
 }
}finally{
 foreach($k in $old.Keys){[Environment]::SetEnvironmentVariable($k,$old[$k],'Process')}
}
