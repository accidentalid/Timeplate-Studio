#requires -Version 7.0
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Application,
    [Parameter(Mandatory)][string]$Archive,
    [Parameter(Mandatory)][string[]]$ExpectedFiles
)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$root=(Resolve-Path -LiteralPath $Application).Path
$zipPath=[IO.Path]::GetFullPath($Archive)
$version=(Get-Content -LiteralPath "$PSScriptRoot/package.json" -Raw | ConvertFrom-Json).version
$prefix="Timeplate-Studio-$version/"
if([IO.Path]::GetExtension($zipPath) -ne '.zip' -or (Test-Path -LiteralPath $zipPath)){throw 'Use a new .zip file'}
if($zipPath.StartsWith(($root+'\'),[StringComparison]::OrdinalIgnoreCase)){throw 'Store the ZIP outside the application'}
$expected=@{}
$items=@(Get-ChildItem -LiteralPath $root -File -Recurse -Force | Sort-Object FullName)
foreach($file in $items){
    $key=[IO.Path]::GetRelativePath($root,$file.FullName).Replace('\','/')
    if($key -cnotin $ExpectedFiles -or $key -match '(^|/)\.|mock-|test-only|\.apk$|\.p12$|\.pass$|\.key$|\.log$|\.studio$' -or
        ($file.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw "Unexpected entry $key"}
    $expected[$prefix+$key]=(Get-FileHash -LiteralPath $file.FullName).Hash
}
if($expected.Count -ne $ExpectedFiles.Count){throw 'File list differs from the release allowlist'}
if(@($items | Where-Object Extension -eq '.bin').Count -ne 13 -or
   @($items | Where-Object Extension -eq '.s2face').Count -ne 13){throw 'Missing example projects or BINs'}
$exe=Join-Path $root 'TimeplateStudio.exe'
if((Get-Item -LiteralPath $exe).VersionInfo.ProductVersion -cne $version){throw 'Unexpected launcher version'}
$bytes=[IO.File]::ReadAllBytes($exe)
$code=[Text.Encoding]::Unicode.GetString($bytes)+[Text.Encoding]::Unicode.GetString($bytes,1,$bytes.Length-1)
if($code.Contains('mock-adb.exe') -or !$code.Contains('platform-tools\adb.exe')){throw 'Expected a production launcher'}
$asm=[Reflection.Assembly]::Load($bytes)
$stream=$asm.GetManifestResourceStream('Timeplate.index.html')
if(!$stream){throw 'No embedded editor'}
try{
    if((Get-FileHash -InputStream $stream).Hash -ne (Get-FileHash -LiteralPath "$PSScriptRoot/web/index.html").Hash){
        throw 'Stale desktop resource'
    }
}finally{$stream.Dispose()}
$writer=[IO.Compression.ZipFile]::Open($zipPath,[IO.Compression.ZipArchiveMode]::Create,[Text.Encoding]::UTF8)
try{
    foreach($file in $items){
        $key=[IO.Path]::GetRelativePath($root,$file.FullName).Replace('\','/')
        [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($writer,$file.FullName,$prefix+$key,[IO.Compression.CompressionLevel]::Optimal)
    }
}finally{$writer.Dispose()}
$reader=[IO.Compression.ZipFile]::OpenRead($zipPath)
try{
    if($reader.Entries.Count -ne $expected.Count){throw 'Archive is incomplete'}
    foreach($entry in $reader.Entries){
        $stream=$entry.Open()
        try{$hash=(Get-FileHash -InputStream $stream).Hash}finally{$stream.Dispose()}
        if($hash -ne $expected[$entry.FullName]){throw ('Bad archive entry '+$entry.FullName)}
        $expected.Remove($entry.FullName)
    }
    if($expected.Count){throw 'Incomplete files'}
}finally{$reader.Dispose()}
Write-Host "PASS launcher $version, embedded desktop, $($items.Count) files, 13 watch packages and 13 editable projects"
