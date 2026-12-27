#requires -Version 7.0
[CmdletBinding()]
param([switch]$DesktopOnly,[switch]$Offline)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$root=Split-Path -Parent $PSScriptRoot
$lock=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'dependencies.json') -Raw | ConvertFrom-Json -AsHashtable
$cache=Join-Path $root '.deps'
$lib=Join-Path $cache 'java'
$sdk=Join-Path $root 'windows\sdk\webview2'
foreach($folder in @($cache,$sdk,$lib)){[void][IO.Directory]::CreateDirectory($folder)}

function Save-TimeplateDependency([string]$Uri,[string]$Dest,[string]$Expected) {
    if(Test-Path -LiteralPath $Dest -PathType Leaf){
        if((Get-FileHash -LiteralPath $Dest -Algorithm SHA256).Hash -eq $Expected){return}
        throw "Unexpected digest in $Dest. Inspect the existing dependency before replacing it."
    }
    if($Offline){throw "Missing offline dependency $Dest"}
    $tmp=$Dest+'.'+[guid]::NewGuid().ToString('N')+'.part'
    try{
        Write-Host "Fetching $([IO.Path]::GetFileName($Dest))"
        Invoke-WebRequest -Uri $Uri -OutFile $tmp -TimeoutSec 180 -MaximumRetryCount 3 -RetryIntervalSec 3
        if((Get-FileHash -LiteralPath $tmp -Algorithm SHA256).Hash -ne $Expected){throw "Checksum mismatch for $Uri"}
        [IO.File]::Move($tmp,$Dest)
    }finally{if([IO.File]::Exists($tmp)){[IO.File]::Delete($tmp)}}
}

$v=$lock.webview2.version
$pkg="microsoft.web.webview2.$v.nupkg"
$archive=Join-Path $cache $pkg
Save-TimeplateDependency "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$v/$pkg" $archive $lock.webview2.sha256
$zip=[IO.Compression.ZipFile]::OpenRead($archive)
try{
    foreach($name in @('lib/net462/Microsoft.Web.WebView2.Core.dll','lib/net462/Microsoft.Web.WebView2.WinForms.dll',
                        'runtimes/win-x64/native/WebView2Loader.dll','LICENSE.txt','NOTICE.txt')){
        $entry=$zip.GetEntry($name)
        if(!$entry){throw "Missing WebView2 entry $name"}
        $dest=Join-Path $sdk $entry.Name
        $source=$entry.Open()
        try{$hash=(Get-FileHash -InputStream $source).Hash}finally{$source.Dispose()}
        if(!(Test-Path -LiteralPath $dest) -or (Get-FileHash -LiteralPath $dest).Hash -ne $hash){
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$dest,$true)
        }
    }
}finally{$zip.Dispose()}
Write-Host "Verified WebView2 SDK $v"
if($DesktopOnly){return}
foreach($key in $lock.maven.Keys){
    $group,$artifact,$version=$key.Split(':')
    $name="$artifact-$version.jar"
    # Use Google's published Maven Central mirror on shared CI runners.
    # Only the seven artifacts with pinned digests in dependencies.json are used.
    $url="https://maven-central.storage-download.googleapis.com/maven2/$($group.Replace('.','/'))/$artifact/$version/$name"
    Save-TimeplateDependency $url (Join-Path $lib $name) $lock.maven[$key]
}
Write-Host "Verified $($lock.maven.Count) Java dependencies"
