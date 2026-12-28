#requires -Version 7.0
[CmdletBinding()]
param(
    [ValidateSet('all','desktop','editor','transfer','visual')][string]$Suite='all',
    [switch]$Prepared,
    [switch]$Offline
)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
function Invoke-TimeplateNode([string]$File,[string[]]$Options=@()){
    Write-Host "Checking $File $Options"
    & node $File @Options
    if($LASTEXITCODE -ne 0){throw "$File $Options failed"}
}
Push-Location (Split-Path -Parent $PSScriptRoot)
try{
    if(!$Prepared){
        Invoke-TimeplateNode 'web/build.cjs'
        Invoke-TimeplateNode 'ci/samples.cjs'
        Invoke-TimeplateNode 'web/tests/studio-samples.cjs' @('--write')
    }
    if($Suite -in 'all','desktop'){
        & ./ci/restore.ps1 -DesktopOnly -Offline:$Offline
        & ./windows/build.ps1
        & ./windows/tests/check.ps1
        Invoke-TimeplateNode 'windows/tests/setup.cjs'
        & ./windows/tests/desktop.ps1
    }
    if($Suite -in 'all','transfer'){
        if($Suite -ne 'all'){& ./windows/tests/check.ps1 -BuildOnly}
        foreach($test in 'check','phone','usb','usb-bridge'){Invoke-TimeplateNode "web/tests/$test.cjs"}
        Invoke-TimeplateNode 'web/tests/usb-bridge.cjs' @('--studio')
        Invoke-TimeplateNode 'web/tests/usb-bridge.cjs' @('--orbit')
    }
    if($Suite -in 'all','editor'){
        Invoke-TimeplateNode 'ci/plan.test.cjs'
        foreach($test in 'studio','studio-authoring','studio-library','studio-samples','studio-cycle-runtime','studio-cycles','studio-handcraft'){
            Invoke-TimeplateNode "web/tests/$test.cjs"
        }
    }
    if($Suite -in 'all','visual'){
        foreach($test in 'studio-roundtrip','studio-looks'){Invoke-TimeplateNode "web/tests/$test.cjs"}
    }
}finally{Pop-Location}
