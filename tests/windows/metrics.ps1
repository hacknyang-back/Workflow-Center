# Sample only the processes launched for this offline test.
param([Parameter(Mandatory)][string]$Binary,[int]$Seconds=20,[string]$Document='')
$ErrorActionPreference='Stop'
$dest=Join-Path (Resolve-Path "$PSScriptRoot\..\..\dist").Path ('metrics-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $dest|Out-Null
# CloseMainWindow ignores hidden top-level windows. Address this test PID only.
if (-not ('WfcTestWindow' -as [type])) {
 Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class WfcTestWindow {
 delegate bool Visitor(IntPtr hwnd, IntPtr arg);
 [DllImport("user32.dll")] static extern bool EnumWindows(Visitor fn, IntPtr arg);
 [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd,out uint pid);
 [DllImport("user32.dll")] static extern bool PostMessage(IntPtr hwnd,uint msg,IntPtr a,IntPtr b);
 public static void Close(uint id) {
   EnumWindows((hwnd,arg) => {
     uint pid;
     GetWindowThreadProcessId(hwnd,out pid);
     if (pid==id) PostMessage(hwnd,0x10,IntPtr.Zero,IntPtr.Zero);
     return true;
   },IntPtr.Zero);
 }
}
'@
}
$old=@{}
foreach($k in 'LOCALAPPDATA','WEBVIEW2_USER_DATA_FOLDER','WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS'){
 $old[$k]=[Environment]::GetEnvironmentVariable($k,'Process')
}
function Read-WebviewSample($root) {
 $ids=@([int]$root.Id)
 $queue=@($ids)
 for($depth=0;$depth -lt 4 -and $queue.Count -gt 0;$depth++){
   $filter=($queue|ForEach-Object {"ParentProcessId=$_"}) -join ' OR '
   $queue=@(Get-CimInstance -ClassName Win32_Process -Filter "Name='msedgewebview2.exe' AND ($filter)" -Property ProcessId|ForEach-Object {[int]$_.ProcessId})
   $ids+=$queue
 }
 $samples=@(Get-Process -Id $ids -ErrorAction SilentlyContinue|Where-Object {$_.StartTime -ge $root.StartTime})
 $cpu=0;$ram=0;$privateBytes=0;$handles=0;$threads=0
 foreach($proc in $samples){
   $cpu+=$proc.CPU;$ram+=$proc.WorkingSet64;$privateBytes+=$proc.PrivateMemorySize64
   $handles+=$proc.HandleCount;$threads+=$proc.Threads.Count
 }
 [ordered]@{ms=$clock.ElapsedMilliseconds;processes=$samples.Count;workingMiB=[math]::Round($ram/1MB,2);privateMiB=[math]::Round($privateBytes/1MB,2);cpuSeconds=$cpu;handles=$handles;threads=$threads;goWorkingMiB=[math]::Round($root.WorkingSet64/1MB,2);goHandles=$root.HandleCount;goThreads=$root.Threads.Count;goCpu=$root.CPU;ids=$ids}
}
try{
 $env:LOCALAPPDATA=$dest
 $env:WEBVIEW2_USER_DATA_FOLDER=Join-Path $dest 'webview'
 $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--disable-background-networking --no-first-run'
 $path=(Resolve-Path -LiteralPath $Binary).Path
 $settings=@{FilePath=$path;WorkingDirectory=$dest;WindowStyle='Hidden';PassThru=$true}
 if($Document){$settings.ArgumentList='"'+(Resolve-Path -LiteralPath $Document).Path+'"'}
 $clock=[Diagnostics.Stopwatch]::StartNew()
 $root=Start-Process @settings
 $out=Join-Path $dest 'samples.jsonl'
 $out
 try{
   do{
     Start-Sleep -Milliseconds 2500
     if($root.HasExited){throw 'early exit'}
     $root.Refresh()
     $row=Read-WebviewSample $root
     $row|ConvertTo-Json -Compress|Add-Content -Encoding UTF8 -LiteralPath $out
   }while($clock.Elapsed.TotalSeconds -lt $Seconds)
 }finally{
   if(!$root.HasExited){
     $root.Refresh()
     if(!$root.CloseMainWindow() -and !$root.HasExited){[WfcTestWindow]::Close($root.Id)}
     if(!$root.WaitForExit(5000)){$root.Kill();$root.WaitForExit();'test process forced exit'}
   }
 }
 Start-Sleep -Seconds 3
 $live=@(Get-Process -Id $row.ids -ErrorAction SilentlyContinue).Count
 "remaining $live"
}finally{
 foreach($k in $old.Keys){[Environment]::SetEnvironmentVariable($k,$old[$k],'Process')}
}
