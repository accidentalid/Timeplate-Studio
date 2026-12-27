#requires -Version 5.1
[CmdletBinding()]
param([switch]$BuildOnly)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
$build=Join-Path $PSScriptRoot 'runtime'
[void][IO.Directory]::CreateDirectory($build)
$compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $compiler /nologo /target:exe /platform:anycpu /optimize+ /codepage:65001 /define:MOCK_BRIDGE /r:System.Web.Extensions.dll "/out:$build\test-only.exe" (Join-Path $root 'TimeplateStudio.cs') (Join-Path $root 'Phone.cs')
if($LASTEXITCODE -ne 0){throw 'Test launcher build failed'}
& $compiler /nologo /target:exe /optimize+ /codepage:65001 "/out:$build\mock-adb.exe" (Join-Path $PSScriptRoot 'MockAdb.cs')
if($LASTEXITCODE -ne 0){throw 'Test double build failed'}
Copy-Item -LiteralPath (Join-Path $root '..\web\index.html') -Destination (Join-Path $build 'index.html') -Force
if($BuildOnly){return}
& node (Join-Path $PSScriptRoot 'verify.cjs')
if($LASTEXITCODE -ne 0){throw 'Test assertions failed'}
