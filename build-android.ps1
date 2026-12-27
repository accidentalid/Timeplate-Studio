#requires -Version 7.0
[CmdletBinding()]
param(
    [string]$AndroidSdk=$env:ANDROID_HOME,
    [string]$JavaHome=$env:JAVA_HOME,
    [string]$UnsignedOutput,
    [string[]]$ExtraSamples=@()
)

# Produce unsigned bytes only. No access to a signing identity or device.
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
if(!$AndroidSdk){$AndroidSdk=$env:ANDROID_SDK_ROOT}
if(!$AndroidSdk -or !$JavaHome){throw 'Set ANDROID_HOME and JAVA_HOME (JDK 17) first.'}
$java=Join-Path $JavaHome 'bin\java.exe'
$tools=Join-Path $AndroidSdk 'build-tools\36.0.0'
$platform=Join-Path $AndroidSdk 'platforms\android-36\android.jar'
$source=Join-Path $PSScriptRoot 'android'
$html=Join-Path $PSScriptRoot 'web\mobile.html'
$lib=Join-Path $PSScriptRoot '.deps\java'
$inputFiles=@($java,$html,$platform,"$tools\aapt2.exe","$tools\zipalign.exe","$tools\lib\d8.jar")
foreach($file in $inputFiles){if(!(Test-Path -LiteralPath $file -PathType Leaf)){throw "Missing $file"}}
$lock=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'ci\dependencies.json') -Raw | ConvertFrom-Json -AsHashtable
$jars=@{}
foreach($coordinate in $lock.maven.Keys){
    $group,$artifact,$version=$coordinate.Split(':')
    $path=Join-Path $lib "$artifact-$version.jar"
    if((Get-FileHash -LiteralPath $path).Hash -ne $lock.maven[$coordinate]){throw "Verify $coordinate with ci/restore.ps1"}
    $jars[$artifact]=$path
}
$compiler=$jars.Values -join ';'
$stdlib=$jars['kotlin-stdlib']
$annotations=$jars['annotations']
$workParent=[IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$leaf='Timeplate-Android-'+[guid]::NewGuid().ToString('N')
$work=Join-Path $workParent $leaf
if($UnsignedOutput){
    $UnsignedOutput=[IO.Path]::GetFullPath($UnsignedOutput)
    if([IO.Path]::GetExtension($UnsignedOutput) -ne '.apk' -or (Test-Path -LiteralPath $UnsignedOutput)){throw 'Use a new path for the unsigned APK.'}
}
function Invoke-TimeplateCompiler {
    param([string]$Program,[string[]]$Arguments)
    & $Program @Arguments
    if($LASTEXITCODE -ne 0){throw "$Program failed with exit code $LASTEXITCODE"}
}
[void](New-Item -Path $work -ItemType Directory)
try{
    foreach($name in @('assets','dex','tmp','home')){[void][IO.Directory]::CreateDirectory((Join-Path $work $name))}
    Copy-Item -LiteralPath $html -Destination "$work\assets\index.html"
    foreach($name in 'LICENSE','NOTICE'){
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination "$work\assets\$name.txt"
    }
    Copy-Item -LiteralPath "$PSScriptRoot\android\THIRD_PARTY.txt" -Destination "$work\assets\THIRD_PARTY.txt"
    # aapt2 on Windows can leave backslashes in nested asset paths.
    foreach($license in 'andagent-Apache-2.0.txt','blueimp-md5-MIT.txt','NOTICE-engine.txt'){
        Copy-Item -LiteralPath "$PSScriptRoot\web\licenses\$license" -Destination "$work\assets\$license"
    }
    $jvm=@("-Duser.home=$work\home","-Djava.io.tmpdir=$work\tmp","-Dkotlin.home=$work\home",
      '-Dfile.encoding=UTF-8','-XX:-UsePerfData','-Djava.awt.headless=true','-Xmx1536m')
    $main=Join-Path $source 'src\cn\local\timeplate'
    $core=@("$main\FaceInbox.kt","$main\SessionProgress.kt","$main\DesktopJobs.kt")
    $kotlin=$jvm+@('-cp',$compiler,'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler','-no-stdlib','-no-reflect','-jvm-target','1.8')
    # JDK 17 on an English Windows host can lose non-ASCII characters in
    # argv before -Dfile.encoding takes effect. Keep all original titles in
    # the BINs, and pass numbered copies to the JVM only for this test run.
    $fixtures=@()
    foreach($sample in (@((Join-Path $source 'samples\lake.bin'))+$ExtraSamples)){
        $copy=Join-Path $work ("sample-{0}.bin" -f $fixtures.Count)
        Copy-Item -LiteralPath $sample -Destination $copy
        if((Get-FileHash -LiteralPath $sample).Hash -ne (Get-FileHash -LiteralPath $copy).Hash){throw 'Fixture copy mismatch'}
        $fixtures+=$copy
    }
    $suite=Join-Path $PSScriptRoot 'tests\InboxChecks.kt'
    Invoke-TimeplateCompiler $java ($kotlin+@('-classpath',"$stdlib;$annotations",'-d',"$work\checks.jar",$suite)+$core)
    Invoke-TimeplateCompiler $java ($jvm+@('-cp',"$work\checks.jar;$stdlib",'cn.local.timeplate.InboxChecksKt')+$fixtures)
    Invoke-TimeplateCompiler "$tools\aapt2.exe" @('compile','--dir',"$source\res",'-o',"$work\resources.zip")
    Invoke-TimeplateCompiler "$tools\aapt2.exe" @('link','-I',$platform,'--manifest',"$source\AndroidManifest.xml",
      '-A',"$work\assets",'-o',"$work\base.apk","$work\resources.zip")
    $kt=@(Get-ChildItem -LiteralPath $main -Filter '*.kt' -File | Sort-Object Name | ForEach-Object {$_.FullName})
    Invoke-TimeplateCompiler $java ($kotlin+@('-classpath',"$platform;$stdlib;$annotations",'-d',"$work\app.jar")+$kt)
    Invoke-TimeplateCompiler $java ($jvm+@('-cp',"$tools\lib\d8.jar",'com.android.tools.r8.D8','--release',
      '--min-api','28','--lib',$platform,'--output',"$work\dex","$work\app.jar",$stdlib,$annotations))
    $zip=[IO.Compression.ZipFile]::Open("$work\base.apk",[IO.Compression.ZipArchiveMode]::Update)
    try{
        foreach($dex in Get-ChildItem -LiteralPath "$work\dex" -Filter 'classes*.dex' -File){
            [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$dex.FullName,$dex.Name)
        }
    }finally{$zip.Dispose()}
    $aligned="$work\aligned.apk"
    Invoke-TimeplateCompiler "$tools\zipalign.exe" @('-P','16','4',"$work\base.apk",$aligned)
    Invoke-TimeplateCompiler "$tools\zipalign.exe" @('-c','-P','16','4',$aligned)
    $permissions=@(Invoke-TimeplateCompiler "$tools\aapt2.exe" @('dump','permissions',$aligned) | Where-Object {$_ -match 'uses-permission'})
    if($permissions.Count -ne 1 -or $permissions[0] -notmatch "^uses-permission: name='com\.heytap\.accessory\.permission\.ACCESSORY_FRAMEWORK'\s*$"){
        throw 'Unexpected Android permission'
    }
    $zip=[IO.Compression.ZipFile]::OpenRead($aligned)
    try{
        foreach($entry in 'classes.dex','AndroidManifest.xml','assets/LICENSE.txt','assets/NOTICE.txt','assets/THIRD_PARTY.txt',
            'assets/andagent-Apache-2.0.txt','assets/blueimp-md5-MIT.txt','assets/NOTICE-engine.txt'){
            if(!$zip.GetEntry($entry)){throw "Missing APK entry $entry"}
        }
        $stream=$zip.GetEntry('assets/index.html').Open()
        try{if((Get-FileHash -InputStream $stream).Hash -ne (Get-FileHash -LiteralPath $html).Hash){throw 'Mobile page mismatch'}}
        finally{$stream.Dispose()}
    }finally{$zip.Dispose()}
    if($UnsignedOutput){
        [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($UnsignedOutput))
        [IO.File]::Copy($aligned,$UnsignedOutput,$false)
    }
    Write-Host "PASS unsigned Android build, bytecode, ZIP alignment, permissions and mobile page"
}finally{
    # This one-use work directory is the only cleanup target.
    $resolved=(Resolve-Path -LiteralPath $work).Path
    if($resolved -ne [IO.Path]::GetFullPath((Join-Path $workParent $leaf)) -or
        $leaf -notmatch '^Timeplate-Android-[0-9a-f]{32}$' -or
        ((Get-Item -LiteralPath $resolved).Attributes -band [IO.FileAttributes]::ReparsePoint)){
        throw 'Unexpected Android temporary path'
    }
    Remove-Item -LiteralPath $resolved -Force -Recurse
}
