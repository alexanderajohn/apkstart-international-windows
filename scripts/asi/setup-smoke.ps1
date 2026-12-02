# Exercise the built installer only inside a fresh hosted Windows CI machine.
[CmdletBinding()]
param([Parameter(Mandatory)][string]$Setup, [string]$PreviousSetup)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') {
    throw 'This installer exercise requires a disposable GitHub-hosted Windows runner.'
}
$root = Join-Path $env:RUNNER_TEMP ("asi-setup-" + [guid]::NewGuid().ToString('N'))
$target = Join-Path $root 'program'
$appdata = [Environment]::GetFolderPath('ApplicationData')
$profile = Join-Path $appdata ('apkstart-international/profiles/p_' + [guid]::NewGuid().ToString('N').Substring(0,16))
if (Test-Path -LiteralPath $profile) {throw 'Disposable Profile path already exists'}
$avd = Join-Path $profile 'avd/qa.avd'
New-Item -ItemType Directory -Path $avd | Out-Null
$sentinel = Join-Path $profile 'apps.json'
$userdata = Join-Path $avd 'userdata-qemu.img'
$expected = '{"apps":[{"package":"org.example.canary"}]}'
[IO.File]::WriteAllText($sentinel,$expected)
[IO.File]::WriteAllBytes($userdata,[guid]::NewGuid().ToByteArray())
$digest = (Get-FileHash $userdata -Algorithm SHA256).Hash
function Test-Data {
    if ([IO.File]::ReadAllText($sentinel) -cne $expected -or (Get-FileHash $userdata -Algorithm SHA256).Hash -ne $digest) {throw 'Profile data changed'}
}
function Install-Candidate([string]$File) {
    $path = (Resolve-Path $File).Path
    $process = Start-Process -FilePath $path -ArgumentList @('/S',"/D=$target") -Wait -PassThru
    if ($process.ExitCode -ne 0) {throw "Setup exited with $($process.ExitCode)"}
    $main = Join-Path $target 'resources/app/src/main.js'
    $exe = Join-Path $target 'ApkStart International.exe'
    if (!(Test-Path $main -PathType Leaf) -or !(Test-Path $exe -PathType Leaf)) {throw 'Installed files are incomplete'}
    Test-Data
    return (Get-FileHash $main -Algorithm SHA256).Hash
}
if ($PreviousSetup) {
    $before = Install-Candidate $PreviousSetup
}
& (Join-Path $PSScriptRoot 'check-windows-icon.ps1') -Executable $Setup
$current = Install-Candidate $Setup
if ($current -ne (Get-FileHash 'src/main.js' -Algorithm SHA256).Hash) {throw 'Installed source differs from this checkout'}
if ($PreviousSetup) {
    if ($before -eq $current) {throw 'Upgrade inputs contain identical application code'}
    if ((Install-Candidate $PreviousSetup) -ne $before) {throw 'Rollback did not restore the previous program'}
    if ((Install-Candidate $Setup) -ne $current) {throw 'Re-upgrade changed the program'}
} elseif ((Install-Candidate $Setup) -ne $current) {throw 'Reinstallation changed the program'}
foreach ($file in @('LICENSE', 'CREDITS.md', 'engine/README.md', 'src/ui/assets/appicon.ico')) {
    $installed = Join-Path $target "resources/app/$file"
    if ((Get-FileHash -LiteralPath $installed).Hash -ne (Get-FileHash -LiteralPath $file).Hash) {
        throw "Installed package file differs from the checkout: $file"
    }
}
node scripts/asi/test-packaged-xz.cjs (Join-Path $target 'resources/app')
if ($LASTEXITCODE -ne 0) { throw 'Installed decoder or bundled notices failed verification' }
# Test the handler installed by Setup, not a separately injected handler.
$env:ASI_RUNNER_KIND=$env:RUNNER_ENVIRONMENT
& powershell.exe -NoProfile -NonInteractive -File (Join-Path $PSScriptRoot 'windows-shell-smoke.ps1') -Executable (Join-Path $target 'ApkStart International.exe') -UseInstalledRegistration
if ($LASTEXITCODE -ne 0) {throw 'Setup Explorer approval smoke failed'}
$uninstaller = @(Get-ChildItem -LiteralPath $target -Filter 'Uninstall*.exe')
if ($uninstaller.Count -ne 1) {throw 'Expected one uninstaller'}
& (Join-Path $PSScriptRoot 'check-windows-icon.ps1') -Executable $uninstaller[0].FullName
$exit = Start-Process -FilePath $uninstaller[0].FullName -ArgumentList @('/S',"_?=$target") -Wait -PassThru
if ($exit.ExitCode -ne 0 -or (Test-Path (Join-Path $target 'resources/app/src/main.js'))) {throw 'Uninstall failed'}
if (Test-Path -LiteralPath 'HKCU:\Software\Classes\ApkStartInternational.apk') {throw 'Setup APK registration remained after uninstall'}
if (Get-ItemProperty -LiteralPath 'HKCU:\Software\RegisteredApplications' -Name 'ApkStart International' -ErrorAction SilentlyContinue) {throw 'Setup Default Apps registration remained after uninstall'}
Test-Data
Write-Output 'SETUP_PROFILE_PRESERVATION_OK'
