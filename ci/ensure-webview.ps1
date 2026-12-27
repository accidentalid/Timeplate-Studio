#requires -Version 7.0
# Only provision a missing runtime on a disposable GitHub-hosted test VM.
$ErrorActionPreference='Stop'
if($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted'){
    throw 'This helper is for GitHub-hosted Windows runners only.'
}
function Find-TimeplateWebView {
    foreach($base in @([Environment]::GetFolderPath('ProgramFilesX86'),$env:ProgramFiles,$env:LOCALAPPDATA)){
        $apps=Join-Path $base 'Microsoft\EdgeWebView\Application'
        if(!(Test-Path -LiteralPath $apps)){continue}
        foreach($dir in Get-ChildItem -LiteralPath $apps -Directory){
            if(Test-Path -LiteralPath (Join-Path $dir.FullName 'msedgewebview2.exe')){return $dir.Name}
        }
    }
    return $null
}
$present=Find-TimeplateWebView
if($present){Write-Host "WebView2 runtime $present";return}
$installer=Join-Path $env:RUNNER_TEMP 'MicrosoftEdgeWebview2Setup.exe'
Invoke-WebRequest 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile $installer -TimeoutSec 100 -MaximumRetryCount 2
$signature=Get-AuthenticodeSignature -LiteralPath $installer
if($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch '(?:^|, )O=Microsoft Corporation(?:,|$)'){
    throw 'Invalid Microsoft signature on WebView2 installer'
}
$process=Start-Process -FilePath $installer -ArgumentList '/silent','/install' -Wait -PassThru -WindowStyle Hidden
if(!(Find-TimeplateWebView)){throw "WebView2 runtime was not installed. Exit code $($process.ExitCode)"}
