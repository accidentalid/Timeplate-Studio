#requires -Version 7.0
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$')][string]$Repository,
    [Parameter(Mandatory)][ValidatePattern('^v\d+\.\d+\.\d+(?:-[a-zA-Z0-9]+(?:[.-][a-zA-Z0-9]+)*)?$')][string]$PhoneTag,
    [Parameter(Mandatory)][ValidatePattern('^[a-fA-F0-9]{64}$')][string]$PhoneSha,
    [Parameter(Mandatory)][ValidatePattern('^[a-fA-F0-9]{64}$')][string]$PhoneInput,
    [string]$Destination=(Join-Path $PSScriptRoot 'dist')
)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$utf8=[Text.UTF8Encoding]::new($false)
$version=(Get-Content -LiteralPath "$PSScriptRoot/package.json" -Raw | ConvertFrom-Json).version
if($version -cnotmatch '^\d+\.\d+\.\d+(?:-[a-zA-Z0-9]+(?:[.-][a-zA-Z0-9]+)*)?$'){throw 'Invalid release version'}
$tag="v$version"
$apk='Timeplate-Android.apk'
$phoneUrl="https://github.com/$Repository/releases/download/$PhoneTag/$apk"
$PhoneSha=$PhoneSha.ToLowerInvariant()
$archive="Timeplate-Studio-$version-Windows-x64.zip"
$dest=[IO.Path]::GetFullPath($Destination)
if(Test-Path -LiteralPath $dest){throw 'Use a new output directory'}
$staging=Join-Path $PSScriptRoot ('out/stage-'+[guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($dest)
[void][IO.Directory]::CreateDirectory($staging)
$files=[Collections.Generic.List[string]]::new()
function Copy-TimeplateReleaseFile([string]$From,[string]$To){
    if($From -match '(^|/)\.|[:\\]' -or $To -match '(^|/)\.|[:\\]' -or [IO.Path]::IsPathRooted($From) -or [IO.Path]::IsPathRooted($To)){throw 'Invalid path'}
    $source=Join-Path $PSScriptRoot $From
    if(!(Test-Path -LiteralPath $source -PathType Leaf) -or ((Get-Item -LiteralPath $source).Attributes -band [IO.FileAttributes]::ReparsePoint)){throw "Missing file $From"}
    $target=Join-Path $staging $To
    [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target))
    [IO.File]::Copy($source,$target,$false)
    $files.Add($To)
}
foreach($n in 'TimeplateStudio.exe','TimeplateStudio.exe.config','Update-Timeplate.cmd'){Copy-TimeplateReleaseFile "windows/$n" $n}
foreach($n in 'LICENSE','NOTICE','docs/THIRD_PARTY.md'){Copy-TimeplateReleaseFile $n $n}
foreach($n in 'NOTICE-engine.txt','andagent-Apache-2.0.txt','blueimp-md5-MIT.txt'){Copy-TimeplateReleaseFile "web/licenses/$n" "licenses/$n"}
foreach($n in 'inter','roboto-condensed','source-serif-4','jetbrains-mono'){
    Copy-TimeplateReleaseFile "node_modules/@fontsource-variable/$n/LICENSE" "licenses/fonts/$n.txt"
}
foreach($n in 'LICENSE.txt','NOTICE.txt','Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll'){
    Copy-TimeplateReleaseFile "windows/sdk/webview2/$n" "sdk/webview2/$n"
}
foreach($n in (Get-Content -LiteralPath "$PSScriptRoot/ci/examples.json" -Raw | ConvertFrom-Json)){
    if($n -cnotmatch '^(samples|自由设计示例)/.+\.(png|html|bin|s2face)$'){throw "Invalid example $n"}
    Copy-TimeplateReleaseFile $n $n
}
$instructions=@"
时盘 Studio $version · 个人兴趣项目，限非商业使用
仅在一加 15 与 OPPO Watch S2 上实测过传输，不保证或适配其他设备。

1. 完整解压后双击 TimeplateStudio.exe。只编辑作品可跳过后续步骤。
2. 在手机上安装配套的 $apk
$phoneUrl
3. 电脑下载 Google 官方 Windows 版 SDK Platform-Tools，解压后把整个 platform-tools 文件夹放到 TimeplateStudio.exe 旁，重启时盘。
https://developer.android.com/tools/releases/platform-tools?hl=zh-cn
4. 在 OPPO 健康里连接手表。开启手机开发者选项里的 USB 调试，用数据线连接电脑，在手机上确认调试授权。
5. 在电脑点「传输与安装」→「传到手机」。保持手机预览打开，回电脑点「安装到手表」，核对覆盖风险，再点「确认安装」。
6. 看到「传输成功」后，在手表上长按当前表盘，找到新表盘并选用。传输结束后可关闭 USB 调试。

检查和发送时会临时调整配件认证设置，发送前会暂时停止 OPPO 健康。请勿中途拔线。若提示未还原，请保留本目录，连接原手机并重启时盘。
请仅使用有权使用的素材，分享前核实字体和图片的嵌入、分发权限。本软件不提供表盘市场或交易。

完整操作说明与免责声明
https://github.com/$Repository/blob/$tag/README.md
"@
[IO.File]::WriteAllText((Join-Path $staging '使用说明.txt'),$instructions,[Text.UTF8Encoding]::new($true))
[IO.File]::WriteAllText((Join-Path $staging 'app.sha256'),$PhoneSha,[Text.Encoding]::ASCII)
$files.Add('使用说明.txt')
$files.Add('app.sha256')
$zip=Join-Path $dest $archive
& "$PSScriptRoot/package-portable.ps1" -Application $staging -Archive $zip -ExpectedFiles $files.ToArray()
$zipSha=(Get-FileHash -LiteralPath $zip).Hash.ToLowerInvariant()
$manifest=[ordered]@{
    schema=1
    tag=$tag
    desktop=[ordered]@{asset=$archive;sha256=$zipSha}
    phone=[ordered]@{asset=$apk;tag=$PhoneTag;sha256=$PhoneSha;inputSha256=$PhoneInput.ToLowerInvariant()}
}
$meta=Join-Path $dest 'timeplate-release.json'
[IO.File]::WriteAllText($meta,($manifest | ConvertTo-Json -Depth 5)+"`n",$utf8)
$sums=@("$zipSha  $archive","$((Get-FileHash -LiteralPath $meta).Hash.ToLowerInvariant())  timeplate-release.json")
if($PhoneTag -ceq $tag){
    $sums+="$PhoneSha  $apk"
    $phoneLine='本次同步发布手机端。已安装相同构建号的用户可继续使用。'
}else{
    $phoneLine="本次只更新电脑端，手机端沿用 $PhoneTag，无需重复安装。"
}
[IO.File]::WriteAllText((Join-Path $dest 'SHA256SUMS.txt'),($sums -join "`n")+"`n",[Text.Encoding]::ASCII)
$changes=Join-Path $PSScriptRoot "docs/releases/$tag.md"
$intro=if(Test-Path -LiteralPath $changes){(Get-Content -LiteralPath $changes -Raw).Trim()}else{"时盘 Studio $version"}
$notes=@"
$intro

### 下载与使用

- **Windows 电脑**　下载下方的 **$archive**，完整解压后打开 **TimeplateStudio.exe**。
- **一加 15 手机**　[配套手机版 · $apk]($phoneUrl)　$phoneLine
- [第一次使用、USB 调试、发送步骤与免责声明](https://github.com/$Repository/blob/$tag/README.md)

电脑负责编辑和确认发送，手机负责预览和显示进度。检查与发送会临时调整手机配件认证设置，发送前会暂时停止 OPPO 健康。请先阅读使用说明，结果以手表列表为准。

仅在一加 15 搭配 OPPO Watch S2 上实测过传输，其他设备不保证可用，也没有适配计划。个人兴趣项目，限非商业使用，不提供表盘市场和交易。请自行确认字体、图片等素材的使用和分发授权。

[软件许可](https://github.com/$Repository/blob/$tag/LICENSE) · [第三方声明](https://github.com/$Repository/blob/$tag/docs/THIRD_PARTY.md)
"@
[IO.File]::WriteAllText((Join-Path $dest 'notes.md'),$notes,$utf8)
Write-Host "Prepared $archive, matching phone $PhoneTag"
