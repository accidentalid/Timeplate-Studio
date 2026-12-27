#requires -Version 5.1
[CmdletBinding()]
param([switch]$TestWindow)
$ErrorActionPreference='Stop'
$compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$sdk=Join-Path $PSScriptRoot 'sdk\webview2'
$page=Join-Path $PSScriptRoot '..\web\index.html'
$out=$PSScriptRoot
$defines='DESKTOP_APP'
$sources=@('TimeplateStudio.cs','Phone.cs','DesktopApp.cs','StudioLibrary.cs')
if($TestWindow){
    $out=Join-Path $PSScriptRoot 'tests\runtime\desktop'
    [void][IO.Directory]::CreateDirectory((Join-Path $out 'sdk'))
    Copy-Item -LiteralPath $sdk -Destination (Join-Path $out 'sdk') -Recurse -Force
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'TimeplateStudio.exe.config') -Destination $out -Force
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'tests\runtime\mock-adb.exe') -Destination $out -Force
    foreach($pair in @{ 'mode.txt'='ok'; 'result.txt'='WAIT'; 'mock.log'='' }.GetEnumerator()){
        [IO.File]::WriteAllText((Join-Path $out $pair.Key),$pair.Value)
    }
    $defines+=';MOCK_BRIDGE'
    $sources+='tests\DesktopChecks.cs'
}
$exe=Join-Path $out 'TimeplateStudio.exe'
$files=$sources | ForEach-Object {Join-Path $PSScriptRoot $_}
$version=(Get-Content -LiteralPath (Join-Path $PSScriptRoot '..\package.json') -Raw | ConvertFrom-Json).version
if($version -cnotmatch '^(\d+\.\d+\.\d+)(?:-[0-9a-zA-Z.-]+)?$'){throw 'Invalid desktop version'}
$assemblyVersion=$Matches[1]+'.0'
$metadata=Join-Path $PSScriptRoot '..\out\desktop'
[void][IO.Directory]::CreateDirectory($metadata)
$manifest=Join-Path $metadata 'TimeplateStudio.manifest'
$info=Join-Path $metadata 'Version.cs'
$source=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'TimeplateStudio.manifest') -Raw
[IO.File]::WriteAllText($manifest,$source.Replace('__ASSEMBLY_VERSION__',$assemblyVersion))
[IO.File]::WriteAllText($info,@"
using System.Reflection;
[assembly: AssemblyVersion("$assemblyVersion")]
[assembly: AssemblyFileVersion("$assemblyVersion")]
[assembly: AssemblyInformationalVersion("$version")]
"@)
$options=@('/nologo','/target:winexe','/platform:x64','/optimize+','/codepage:65001',"/define:$defines",
    '/r:System.Web.Extensions.dll','/r:System.Drawing.dll','/r:System.Windows.Forms.dll',
    "/r:$sdk\Microsoft.Web.WebView2.Core.dll","/r:$sdk\Microsoft.Web.WebView2.WinForms.dll",
    "/win32icon:$PSScriptRoot\Timeplate.ico","/win32manifest:$manifest",
    "/resource:$page,Timeplate.index.html","/out:$exe")
& $compiler @options $files $info
if($LASTEXITCODE -ne 0){throw 'Launcher build failed'}
Get-FileHash -LiteralPath $exe -Algorithm SHA256
