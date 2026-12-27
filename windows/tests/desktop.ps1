#requires -Version 7.0
# Run after check.ps1 creates the mock device. The test window is hidden.
$ErrorActionPreference='Stop'
& (Join-Path $PSScriptRoot '..\build.ps1') -TestWindow
$root=(Resolve-Path (Join-Path $PSScriptRoot 'runtime\desktop')).Path
$exe=Join-Path $root 'TimeplateStudio.exe'
$bytes=[IO.File]::ReadAllBytes($exe)
$code=[Text.Encoding]::Unicode.GetString($bytes)+[Text.Encoding]::Unicode.GetString($bytes,1,$bytes.Length-1)
if(!$code.Contains("mock-adb.exe") -or $code.Contains('platform-tools\adb.exe')){throw "Expected a mock-only window"}
$p=Start-Process -FilePath $exe -WorkingDirectory $root -PassThru -WindowStyle Hidden
if(!$p.WaitForExit(100000)){throw "Test window timeout, pid $($p.Id)"}
$report=Get-Content -LiteralPath (Join-Path $root 'result.txt') -Raw
"Test result $report"
if($p.ExitCode -ne 0 -or $report -ne 'PASS'){throw "WebView2 test failed with exit code $($p.ExitCode)"}
