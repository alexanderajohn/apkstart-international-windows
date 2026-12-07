# Diagnostic only, after native Qt controls fail, on a disposable hosted runner.
# Exercise the packaged app's real handoff; external SetParent would invalidate
# its native-close watcher and could stop the APK mid-experiment.
function Invoke-OwnedNativeHostProbe([IntPtr]$Child,[string]$Label) {
    if ($env:GITHUB_ACTIONS -ne 'true' -or $env:ASI_RUNNER_KIND -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') {
        throw 'Embedded display experiment requires a disposable hosted Windows runner'
    }
    if (@(Get-NativeAppWindows $Label) -notcontains $Child) {
        throw 'Original native Qt surface is no longer owned'
    }
    function Get-ProbeAppWindows([string]$Caption) {
        [int[]]$owned=@(Get-Process -Name ([IO.Path]::GetFileNameWithoutExtension($exe)) -ErrorAction SilentlyContinue |
            Where-Object {$_.Path -eq $exe} | ForEach-Object {$_.Id})
        if($owned.Count){[ShellWindowState]::VisibleWindows($owned,$null,$Caption)}
    }
    function Get-ProbeSurface([IntPtr]$HostHandle) {
        $sdk=[IO.Path]::GetFullPath($env:ASI_DESKTOP_RUNTIME_DIR).TrimEnd('\')+'\'
        [int[]]$owned=@(Get-Process -ErrorAction SilentlyContinue | Where-Object {
            $_.Name -match '^(emulator|qemu-system-)' -and $_.Path -and $_.Path.StartsWith($sdk,[StringComparison]::OrdinalIgnoreCase)
        } | ForEach-Object {$_.Id})
        if($owned.Count){[ShellWindowState]::VisibleOwnedQtChildren($HostHandle,$owned)}
    }
    $null=Start-Process -FilePath $exe -PassThru
    $deadline=[datetime]::UtcNow.AddSeconds(40)
    do {
        Start-Sleep -Milliseconds 350
        $manager=@(Get-ProbeAppWindows 'ApkStart International')
    }until($manager.Count -eq 1 -or [datetime]::UtcNow -ge $deadline)
    if($manager.Count -ne 1){throw 'Cannot identify packaged management window'}
    $logBefore=@(Get-Content -LiteralPath $log -Encoding UTF8).Count
    Invoke-OwnedControl $manager[0] $Label ([System.Windows.Automation.ControlType]::Button) $true
    Invoke-OwnedControl $manager[0] 'Chuyển sang cửa sổ nhúng và mở' ([System.Windows.Automation.ControlType]::MenuItem)
    $deadline=[datetime]::UtcNow.AddMinutes(5)
    do {
        Start-Sleep -Milliseconds 500
        $newLog=@(Get-Content -LiteralPath $log -Encoding UTF8 | Select-Object -Skip $logBefore)
        $attached=$newLog | Select-String -SimpleMatch "launch ok $pkg embed=true" -Quiet
        $fallback=$newLog | Select-String -SimpleMatch "launch ok $pkg detached=true" -Quiet
        $failure=$newLog | Select-String -SimpleMatch "launch failed $pkg" | Select-Object -Last 1
        if($fallback -or $failure){throw "Application could not keep embedded display: $failure"}
        $hosts=@(Get-ProbeAppWindows $Label)
    }until(($attached -and $hosts.Count -eq 1) -or [datetime]::UtcNow -ge $deadline)
    if(!$attached -or $hosts.Count -ne 1){throw 'Packaged app did not complete its actual embedded-mode launch'}
    $hostHandle=$hosts[0]
    function Get-UniqueSurface {
        if(@(Get-ProbeAppWindows $Label) -notcontains $hostHandle){throw 'Packaged app host changed'}
        $matches=@(Get-ProbeSurface $hostHandle)
        if($matches.Count -ne 1){throw "Expected one owned Qt child, got $($matches.Count)"}
        return $matches[0]
    }
    function Send-HostControl([uint32]$Command) {
        if(@(Get-ProbeAppWindows $Label) -notcontains $hostHandle){throw 'Packaged app host changed'}
        if(![ShellWindowState]::NativeCommand($hostHandle,$Command)){throw "Host system command failed: $Command"}
    }
    $surface=Get-UniqueSurface
    $before=[ShellWindowState]::CaptureBounds($surface)
    Assert-RenderedCalculator $surface 'host-probe-initial' $hostHandle
    Send-HostControl 0xF030
    Assert-WindowState $hostHandle $false $true
    Start-Sleep -Seconds 2
    $surface=Get-UniqueSurface
    $after=[ShellWindowState]::CaptureBounds($surface)
    if(!$before -or !$after -or ($after[2]*$after[3]) -le ($before[2]*$before[3]*1.10)){throw 'Host maximize did not enlarge the actual Qt window'}
    Assert-RenderedCalculator $surface 'host-probe-maximized' $hostHandle
    Send-HostControl 0xF120
    Assert-WindowState $hostHandle $false $false
    Send-HostControl 0xF020
    Assert-WindowState $hostHandle $true $false
    # IsIconic was verified above; a minimized window need not have visible bounds.
    if(![ShellWindowState]::IsWindow($hostHandle)){throw 'Minimized app host was lost'}
    $null=[ShellWindowState]::ShowWindowAsync($hostHandle,9)
    Assert-WindowState $hostHandle $false $false
    $surface=Get-UniqueSurface
    Assert-RenderedCalculator $surface 'host-probe-restored' $hostHandle
    Send-HostControl 0xF060
    $deadline=[datetime]::UtcNow.AddSeconds(45)
    do {
        Start-Sleep -Milliseconds 300
        $closed=![ShellWindowState]::IsWindow($hostHandle)
    }until($closed -or [datetime]::UtcNow -ge $deadline)
    if(!$closed){throw 'App-owned window did not close normally'}
    node scripts/asi/owned-desktop-check.cjs present $adb $profileId $pkg $inputApk.hash
    if($LASTEXITCODE -ne 0){throw 'Closing app-owned window changed package or cached APK'}
    Write-Host 'PACKAGED_EMBEDDED_DISPLAY_CONTROLS_OK (diagnostic only, native release gate remains failed)'
}
