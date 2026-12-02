# Only run on a fresh disposable GitHub-hosted Windows runner.
[CmdletBinding()]
param([Parameter(Mandatory)][string]$Package)
$ErrorActionPreference='Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:ASI_RUNNER_KIND -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') { throw 'Disposable hosted Windows runner required' }
$identity=Get-Content -Raw build/store-identity.json | ConvertFrom-Json
$pfn='ApkStartInternational.ApkStartInternational_d8dbpa8ww8fg2'
$original=(Resolve-Path -LiteralPath $Package).Path
$originalHash=(Get-FileHash -LiteralPath $original -Algorithm SHA256).Hash
$root=Join-Path $env:RUNNER_TEMP ('asi-store-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $root | Out-Null
$reportDir=Join-Path $env:RUNNER_TEMP 'store-guest-evidence'
New-Item -ItemType Directory -Path $reportDir -Force | Out-Null
$dpiEvidence=Join-Path (Split-Path -Parent $original) 'dpi-evidence'
if (!(Test-Path -LiteralPath (Join-Path $dpiEvidence 'dpi-build.json'))) {throw 'Verified Store DPI build evidence missing'}
Copy-Item -LiteralPath $dpiEvidence -Destination (Join-Path $reportDir 'dpi-build') -Recurse
$dpiBuild=Get-Content -Raw -LiteralPath (Join-Path $dpiEvidence 'dpi-build.json') | ConvertFrom-Json
if (!$dpiBuild.verified) {throw 'Store DPI build was not verified'}
$report=[ordered]@{commit=$env:GITHUB_SHA;host=(Get-CimInstance Win32_OperatingSystem).Caption;unsignedHash=$originalHash;installed=$false;activated=$false;policyVerified=$false;uninstalled=$false;success=$false}
function Save-Report { $report | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $reportDir 'install-evidence.json') -Encoding UTF8 }
$localState=Join-Path $env:LOCALAPPDATA "Packages\$pfn\LocalState"
$standalone=Join-Path $env:APPDATA 'apkstart-international'
$standaloneWasPresent=Test-Path -LiteralPath $standalone
if (Get-AppxPackage -Name $identity.name) { throw 'Package already installed; refusing to overwrite' }
if (Test-Path -LiteralPath (Join-Path $localState 'data')) { throw 'Existing Store data; refusing to touch it' }
$signed=Join-Path $root 'test-only.msix'
Copy-Item -LiteralPath $original -Destination $signed
$cert=$null
$installed=$null
$exe=$null
try {
    $sdkRoot=Join-Path ([Environment]::GetEnvironmentVariable('ProgramFiles(x86)')) 'Windows Kits\10\bin'
    $sdk=Get-ChildItem -LiteralPath $sdkRoot -Directory | Where-Object {$_.Name -match '^\d+\.\d+\.\d+\.\d+$'} | Sort-Object {[version]$_.Name} -Descending | ForEach-Object { Join-Path $_.FullName 'x64\signtool.exe' } | Where-Object {Test-Path -LiteralPath $_} | Select-Object -First 1
    if (!$sdk) { throw 'Windows SDK SignTool missing' }
    $cert=New-SelfSignedCertificate -Type CodeSigningCert -Subject $identity.publisher -KeyAlgorithm RSA -KeyLength 2048 -HashAlgorithm SHA256 -CertStoreLocation 'Cert:\CurrentUser\My' -NotAfter (Get-Date).AddDays(1)
    $cer=Join-Path $root 'public-test.cer'
    Export-Certificate -Cert $cert -FilePath $cer | Out-Null
    Import-Certificate -FilePath $cer -CertStoreLocation 'Cert:\LocalMachine\TrustedPeople' | Out-Null
    & $sdk sign /fd SHA256 /sha1 $cert.Thumbprint /s My $signed
    if ($LASTEXITCODE -ne 0) {throw 'Local test package signing failed'}
    & $sdk verify /pa /v $signed
    if ($LASTEXITCODE -ne 0) {throw 'Local test package signature verification failed'}
    Add-AppxPackage -Path $signed -ErrorAction Stop
    $installed=Get-AppxPackage -Name $identity.name
    if (!$installed -or $installed.PackageFamilyName -cne $pfn -or $installed.Architecture.ToString() -ne 'X64') {throw 'Actual installed package identity mismatch'}
    $report.installed=$true
    $report.packageFullName=$installed.PackageFullName
    Save-Report
    $exe=Join-Path $installed.InstallLocation 'app\ApkStart International.exe'
    if ((Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash -cne $dpiBuild.afterSha256) {throw 'Installed executable differs from verified DPI build'}
    $report.dpiBuildVerified=$true
    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
[ComImport, Guid("2e941141-7f97-4756-ba1d-9decde894a3d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAsiActivation {
  [PreserveSig] int ActivateApplication([MarshalAs(UnmanagedType.LPWStr)] string id, [MarshalAs(UnmanagedType.LPWStr)] string args, uint flags, out uint pid);
}
public static class AsiActivation {
  public static uint Start(string id,string args) {
    var type=Type.GetTypeFromCLSID(new Guid("45BA127D-10A8-46EA-8AB7-56EA9078943C"));
    var instance=Activator.CreateInstance(type);
    try {
      uint pid; Marshal.ThrowExceptionForHR(((IAsiActivation)instance).ActivateApplication(id,args,0,out pid)); return pid;
    } finally {Marshal.ReleaseComObject(instance);}
  }
}
'@
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class ShellWindowState {
  private delegate bool Visitor(IntPtr hwnd, IntPtr extra);
  [DllImport("user32.dll")] private static extern bool EnumWindows(Visitor callback, IntPtr extra);
  [DllImport("user32.dll")] private static extern bool EnumChildWindows(IntPtr root, Visitor callback, IntPtr extra);
  [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint process);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern int GetClassName(IntPtr hwnd, StringBuilder text, int size);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern int GetWindowText(IntPtr hwnd, StringBuilder text, int size);
  [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hwnd);
  [DllImport("user32.dll")] private static extern bool PostMessage(IntPtr hwnd, uint msg, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hwnd, int command);
  public static string WindowClass(IntPtr h) { var s=new StringBuilder(256); GetClassName(h,s,s.Capacity); return s.ToString(); }
  public static string Caption(IntPtr h) { var s=new StringBuilder(1024); GetWindowText(h,s,s.Capacity); return s.ToString(); }
  public static IntPtr[] VisibleWindows(int[] pids, string cls, string caption) {
    var found=new List<IntPtr>();
    EnumWindows(delegate(IntPtr h, IntPtr extra) {
      uint pid; Rect bounds; GetWindowThreadProcessId(h,out pid);
      if (Array.IndexOf(pids,(int)pid)>=0 && IsWindowVisible(h) &&
          (String.IsNullOrEmpty(cls) || WindowClass(h)==cls) &&
          (String.IsNullOrEmpty(caption) || Caption(h)==caption) &&
          GetWindowRect(h,out bounds) && bounds.right>bounds.left && bounds.bottom>bounds.top) found.Add(h);
      return true;
    },IntPtr.Zero);
    return found.ToArray();
  }
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern IntPtr SendMessageTimeout(IntPtr h, uint msg, UIntPtr w, StringBuilder l, uint flags, uint timeout, out UIntPtr result);
  [DllImport("user32.dll")] private static extern int GetDlgCtrlID(IntPtr h);
  [DllImport("user32.dll")] private static extern bool IsWindowEnabled(IntPtr h);
  [StructLayout(LayoutKind.Sequential)] private struct Rect { public int left,top,right,bottom; }
  [StructLayout(LayoutKind.Sequential)] private struct Point { public int x,y; }
  [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr h,out Rect r);
  [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] private static extern IntPtr WindowFromPoint(Point p);
  [DllImport("user32.dll")] private static extern bool IsChild(IntPtr parent, IntPtr child);
  [DllImport("user32.dll")] private static extern bool SetCursorPos(int x,int y);
  [DllImport("user32.dll")] private static extern void mouse_event(uint flags,uint dx,uint dy,uint data,UIntPtr extra);
  public static bool Click(IntPtr dialog, string name) {
    IntPtr button=IntPtr.Zero;
    EnumChildWindows(dialog,delegate(IntPtr h, IntPtr extra) {
      if (WindowClass(h)=="Button") {
        var label=new StringBuilder(512); UIntPtr result;
        SendMessageTimeout(h,0x000D,(UIntPtr)512,label,2,1000,out result);
        Console.WriteLine("Native button {0} [{1}] enabled={2}",GetDlgCtrlID(h),label,IsWindowEnabled(h));
        if (label.ToString().Replace("&","").Trim()==name && IsWindowEnabled(h)) button=h;
      }
      return true;
    },IntPtr.Zero);
    if (button==IntPtr.Zero) return false;
    SetForegroundWindow(dialog);
    Rect rect;
    if (!GetWindowRect(button,out rect)) return false;
    var point=new Point {x=(rect.left+rect.right)/2,y=(rect.top+rect.bottom)/2};
    IntPtr hit=WindowFromPoint(point);
    if (hit!=button && !IsChild(button,hit)) {
      // UIA may virtualize controls under DirectUI. BM_CLICK still targets only
      // the verified, enabled button on this dialog, regardless of focus.
      return PostMessage(button,0x00F5,IntPtr.Zero,IntPtr.Zero);
    }
    if (!SetCursorPos(point.x,point.y)) return false;
    mouse_event(2,0,0,0,UIntPtr.Zero);
    mouse_event(4,0,0,0,UIntPtr.Zero);
    return true;
  }
}
'@
$UI = [System.Windows.Automation.AutomationElement]
$scope = [System.Windows.Automation.TreeScope]
$any = [System.Windows.Automation.Condition]::TrueCondition
function Find-Approval([string]$Digest, [string]$ProfileId, [string]$ProfileField) {
    [int[]]$owned = @(Get-Process -Name ([IO.Path]::GetFileNameWithoutExtension($exe)) -ErrorAction SilentlyContinue |
        Where-Object { $_.Path -eq $exe } | ForEach-Object { $_.Id })
    foreach ($hwnd in [ShellWindowState]::VisibleWindows($owned,'#32770',$null)) {
        $native = $UI::FromHandle($hwnd)
        $labels = ($native.FindAll($scope::Descendants,$any) | ForEach-Object { $_.Current.Name }) -join "`n"
        if ($labels.Contains($Digest) -and $labels.Contains($ProfileField + ': ' + $ProfileId)) {
            return [pscustomobject]@{Handle=$hwnd; ProcessId=$native.Current.ProcessId; Labels=$labels}
        }
    }
}
function Invoke-AppButton([IntPtr]$Handle, [string]$Label) {
    $window = $UI::FromHandle($Handle)
    $condition = [System.Windows.Automation.PropertyCondition]::new($UI::NameProperty,$Label)
    $deadline = [datetime]::UtcNow.AddSeconds(12)
    do {
        $buttons = @($window.FindAll($scope::Descendants,$condition) | Where-Object {
            $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::Button -and $_.Current.IsEnabled
        })
        if ($buttons.Count -eq 1) {
            $buttons[0].GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
            return
        }
        Start-Sleep -Milliseconds 200
    } until ([datetime]::UtcNow -ge $deadline)
    throw "Could not identify the app window button '$Label'"
}
function Assert-WindowState([IntPtr]$Handle, [bool]$Minimized, [bool]$Maximized) {
    $deadline = [datetime]::UtcNow.AddSeconds(10)
    do {
        if ([ShellWindowState]::IsWindow($Handle) -and
            [ShellWindowState]::IsIconic($Handle) -eq $Minimized -and [ShellWindowState]::IsZoomed($Handle) -eq $Maximized) {return}
        Start-Sleep -Milliseconds 200
    } until ([datetime]::UtcNow -ge $deadline)
    throw "Window state did not reach minimized=$Minimized maximized=$Maximized"
}
function Open-Apk([string]$Name, [string]$Source, [string]$Package, [string]$ProfileId, [string]$Button, [string]$ProfileField='Profile', [string]$PackageField='Package') {
    $apk = Join-Path $root $Name
    Copy-Item -LiteralPath $Source -Destination $apk
    $sha = (Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash.ToLowerInvariant()
    # Use ShellExecute on the APK itself, with the same file association used by Explorer.
    # Activate the registered installed MSIX via its AUMID, not registry associations.
    $null=[AsiActivation]::Start("$pfn!ApkStartInternational", ('"'+$apk+'"'))
    $deadline = [datetime]::UtcNow.AddSeconds(60)
    do {
        Start-Sleep -Milliseconds 400
        $dialog = Find-Approval $sha $ProfileId $ProfileField
    } until ($null -ne $dialog -or [datetime]::UtcNow -ge $deadline)
    if (!$dialog) {
        Write-Host 'Store APK activation did not produce the expected native approval'
        foreach ($window in $UI::RootElement.FindAll($scope::Children,$any)) {
            $owner = Get-Process -Id $window.Current.ProcessId -ErrorAction SilentlyContinue
            Write-Host "Desktop window $($owner.Name) | $($window.Current.ClassName) | $($window.Current.Name)"
            if ($owner.Path -eq $exe -or $owner.Name -match 'OpenWith|ShellExperience') {
                $window.FindAll($scope::Descendants,$any) | Select-Object -First 40 | ForEach-Object {Write-Host "Control $($_.Current.ControlType.ProgrammaticName) $($_.Current.Name)"}
            }
        }
        throw "Windows did not open the native APK approval for $Name"
    }
    foreach ($needle in @($Name,$sha,($ProfileField + ': ' + $ProfileId),($PackageField + ': ' + $Package))) {
        if (!($dialog.Labels.Contains($needle))) {throw "Native approval did not identify $needle"}
    }
    if (![ShellWindowState]::Click($dialog.Handle,$Button)) {throw "Could not activate $Button in the identified approval dialog"}
    $deadline = [datetime]::UtcNow.AddSeconds(10)
    while ([ShellWindowState]::IsWindow($dialog.Handle) -and [datetime]::UtcNow -lt $deadline) {Start-Sleep -Milliseconds 200}
    if ([ShellWindowState]::IsWindow($dialog.Handle)) {throw 'Native APK dialog remained open after selecting the button'}
    if ((Get-Process -Id $dialog.ProcessId -ErrorAction SilentlyContinue).Path -ne $exe) {throw 'Packaged app exited after closing its APK dialog'}
    if ($Button -in @('Cancel','Hủy','取消')) {
        node -e "if(require('./src/core/store').getApps().length) process.exit(1)"
        if ($LASTEXITCODE -ne 0) {throw 'Cancelled APK was added to the Profile catalog'}
        Write-Output "SHELL_APK_CANCEL_OK $Name $sha"
    }
}
    $png=Join-Path $reportDir 'installed-smoke.png'
    $appPid=[AsiActivation]::Start("$pfn!ApkStartInternational", ('--smoke "'+$png+'" --settings --store-check --profiles --backup'))
    $report.activationPid=$appPid
    $report.activated=$true
    Save-Report
    $deadline=(Get-Date).AddMinutes(4)
    $policyPath=$png+'.store.json'
    while (!(Test-Path -LiteralPath (Join-Path $reportDir 'installed-smoke-backup.png')) -and (Get-Date) -lt $deadline) {Start-Sleep -Seconds 2}
    if (!(Test-Path -LiteralPath $png) -or !(Test-Path -LiteralPath $policyPath)) {throw 'Actual installed UI/Store policy smoke did not produce evidence'}
    foreach ($name in @('installed-smoke.png','installed-smoke-profiles.png','installed-smoke-backup.png')) {
      $file=Join-Path $reportDir $name
      if (!(Test-Path -LiteralPath $file) -or (Get-Item -LiteralPath $file).Length -lt 1024) {throw "Missing screenshot: $name"}
    }
    $policy=Get-Content -Raw -LiteralPath $policyPath | ConvertFrom-Json
    if (!$policy.packaged -or !$policy.blocked -or !$policy.update -or !$policy.assoc -or !$policy.driver -or !$policy.uninstall -or $policy.dataDir -cne (Join-Path $localState 'data')) {throw 'Installed app policy/data path check failed'}
    if (!$standaloneWasPresent -and (Test-Path -LiteralPath $standalone)) {throw 'Store app wrote standalone data'}
    $report.policyVerified=$true
    $report.policy=$policy
    $deadline=(Get-Date).AddSeconds(120)
    do {
      $procs=@(Get-Process -Name 'ApkStart International' -ErrorAction SilentlyContinue | Where-Object {$_.Path -eq $exe})
      if ($procs.Count) {Start-Sleep -Milliseconds 500}
    } while ($procs.Count -and (Get-Date) -lt $deadline)
    if ($procs.Count) {throw 'Installed app did not exit gracefully'}
    $log=Join-Path $localState 'data\logs\app.log'
    if (!(Test-Path -LiteralPath $log)) {throw 'Installed app log missing'}
    Copy-Item -LiteralPath $log -Destination $reportDir
    if (Select-String -LiteralPath $log -SimpleMatch 'Packaged smoke failed:' -Quiet) {throw 'Installed application reported a smoke failure'}
    $report.profileAndBackupSmoke=$true
    $profileIndex=Join-Path $localState 'data\profiles.json'
    if (!(Test-Path -LiteralPath $profileIndex)) {throw 'Created Profile registry missing'}
    $before=(Get-FileHash -LiteralPath $profileIndex -Algorithm SHA256).Hash
    $restart=Join-Path $reportDir 'restart.png'
    $null=[AsiActivation]::Start("$pfn!ApkStartInternational", ('--smoke "'+$restart+'" --store-check'))
    $deadline=(Get-Date).AddMinutes(3)
    while (!(Test-Path -LiteralPath $restart) -and (Get-Date) -lt $deadline) {Start-Sleep -Seconds 2}
    if (!(Test-Path -LiteralPath $restart) -or !(Test-Path -LiteralPath ($restart+'.store.json'))) {throw 'Restart smoke failed'}
    $deadline=(Get-Date).AddSeconds(60)
    do {
      $procs=@(Get-Process -Name 'ApkStart International' -ErrorAction SilentlyContinue | Where-Object {$_.Path -eq $exe})
      if ($procs.Count) {Start-Sleep -Milliseconds 500}
    } while ($procs.Count -and (Get-Date) -lt $deadline)
    if ($procs.Count) {throw 'Restart did not exit gracefully'}
    if ((Get-FileHash -LiteralPath $profileIndex -Algorithm SHA256).Hash -cne $before) {throw 'Profile registry changed during restart'}
    $report.restartPreservedProfile=$true
    Copy-Item -LiteralPath $log -Destination $reportDir -Force
    if (Select-String -LiteralPath $log -SimpleMatch 'Packaged smoke failed:' -Quiet) {throw 'Restart reported a smoke failure'}

    # Real guest validation using an already provisioned SDK on this disposable developer runner.
    $env:ASI_STORE_TEST_DATA=Join-Path $localState 'data'
    $env:ANDROID_ADB_SERVER_PORT='5044'
    $adb=Join-Path $env:ANDROID_HOME 'platform-tools\adb.exe'
    if (!(Test-Path -LiteralPath $adb)) {throw 'Official test SDK missing'}
    & (Join-Path $env:ANDROID_HOME 'emulator\emulator.exe') -accel-check
    if ($LASTEXITCODE -ne 0) {throw 'Android hardware acceleration unavailable'}
    $profileId = @'
const fs=require('node:fs'),path=require('node:path');
const root=process.env.ASI_STORE_TEST_DATA;
const r=require('./src/core/profiles').createRegistry(root);
const id=r.create('Store Guest CI').id;
r.activate(id);
const settingsFile=path.join(root,'settings.json');
const settings=JSON.parse(fs.readFileSync(settingsFile,'utf8').replace(/^\uFEFF/,''));
settings.runtime={...settings.runtime,dir:process.env.ANDROID_HOME};
settings.engine={...settings.engine,prewarm:false};
settings.uiLocale='en';
fs.writeFileSync(settingsFile,JSON.stringify(settings,null,2));
console.log(id);
'@ | node
    if ($LASTEXITCODE -ne 0 -or $profileId -notmatch '^p_[a-f0-9]{16}$') {throw 'Failed to create disposable Store Guest Profile'}
    $report.guestProfile=$profileId
    $src=Join-Path $env:RUNNER_TEMP 'store-api.apk'
    $expected='a9eecf37b26cd084855c530db81c2bb1b91f4c1b095a04f47aa7c20e2791f686'
    if ((Get-FileHash -LiteralPath $src -Algorithm SHA256).Hash.ToLowerInvariant() -cne $expected) {throw 'Unexpected guest APK fixture'}
    $pkg='io.appium.android.apis'
    $report.guestApkSha256=$expected
    $report.guestPackage=$pkg
    Save-Report
    Open-Apk 'API Demos Store test.apk' $src $pkg $profileId 'Install to Store Guest CI'
    $report.nativeApprovalVerified=$true
    Save-Report
    $profileRoot=Join-Path $localState "data\profiles\$profileId"
    $ownerFile=Join-Path $profileRoot 'runtime-owner.json'
    $appsFile=Join-Path $profileRoot 'apps.json'
    $deadline=(Get-Date).AddMinutes(18)
    $present=$false
    do {
      Start-Sleep -Seconds 3
      $failure=Select-String -LiteralPath $log -SimpleMatch 'APK installation failed:' | Select-Object -Last 1
      if ($failure) {
        # Read-only diagnostics from the synthetic CI guest only. Never replay
        # install-commit, abandon a submitted session, or disable verification.
        try {
          if (Test-Path -LiteralPath $ownerFile) {
            $diagnosticOwner=Get-Content -Raw -LiteralPath $ownerFile | ConvertFrom-Json
            if ($diagnosticOwner.profileId -ceq $profileId -and $diagnosticOwner.serial -match '^emulator-\d+$') {
              $s=$diagnosticOwner.serial
              $avd=@(& $adb -s $s emu avd name)
              if ($LASTEXITCODE -eq 0 -and $avd.Count -gt 0 -and $avd[0].Trim() -ceq ('apkstart_'+$profileId)) {
                $owner=$diagnosticOwner
                $report.guestFailureDiagnosticOwnerVerified=$true
                $diag=@(& $adb -s $s shell getprop sys.boot_completed 2>&1)
                $diag+=@(& $adb -s $s shell pm path $pkg 2>&1)
                $diag | Out-String | Set-Content -LiteralPath (Join-Path $reportDir 'guest-failure-state.txt') -Encoding UTF8
                & $adb -s $s logcat -d -t 500 -s PackageManager PackageInstaller PackageInstallerSession installd 2>&1 |
                  Out-String | Set-Content -LiteralPath (Join-Path $reportDir 'guest-failure-package-manager.txt') -Encoding UTF8
              }
            }
          }
        } catch { $report.guestFailureDiagnosticError=$_.Exception.Message }
        Save-Report
        throw $failure.Line
      }
      if ((Test-Path -LiteralPath $ownerFile) -and (Test-Path -LiteralPath $appsFile)) {
        $owner=Get-Content -Raw -LiteralPath $ownerFile | ConvertFrom-Json
        $catalog=Get-Content -Raw -LiteralPath $appsFile | ConvertFrom-Json
        if ($owner.profileId -ceq $profileId -and $owner.serial -match '^emulator-\d+$' -and @($catalog.apps | Where-Object {$_.package -ceq $pkg}).Count -eq 1) {
          $avd=@(& $adb -s $owner.serial emu avd name)
          if ($LASTEXITCODE -eq 0 -and $avd[0].Trim() -ceq ('apkstart_'+$profileId)) {
            $installedApk=@(& $adb -s $owner.serial shell pm path $pkg)
            $present=($LASTEXITCODE -eq 0 -and ($installedApk -match 'package:/.*base.apk'))
          }
        }
      }
    } until ($present -or (Get-Date) -gt $deadline)
    if (!$present) {throw 'Store app did not install the actual APK in the selected Profile'}
    $report.guestInstalled=$true
    $report.guestSerial=$owner.serial
    Save-Report
    $count=@(Get-Content -LiteralPath $log -Encoding UTF8).Count
    $null=[AsiActivation]::Start("$pfn!ApkStartInternational", ('--launch='+$pkg+' --profile='+$profileId))
    $deadline=(Get-Date).AddMinutes(5)
    $foreground=$null
    do {
      Start-Sleep -Seconds 2
      $recent=@(Get-Content -LiteralPath $log -Encoding UTF8 | Select-Object -Skip $count)
      $received=$recent | Select-String -SimpleMatch "Received shortcut for $pkg in Profile $profileId" -Quiet
      $attached=$recent | Select-String -SimpleMatch "launch ok $pkg embed=true" -Quiet
      $foreground=& $adb -s $owner.serial shell dumpsys activity activities | Select-String ('topResumedActivity.*'+[regex]::Escape($pkg)+'/')
    } until (($received -and $attached -and $foreground) -or (Get-Date) -gt $deadline)
    if (!$received -or !$attached -or !$foreground) {throw 'Installed Store app did not open the APK in a visible embedded Android activity'}
    [int[]]$owned=@(Get-Process -Name 'ApkStart International' -ErrorAction SilentlyContinue | Where-Object {$_.Path -eq $exe} | ForEach-Object {$_.Id})
    $label=($catalog.apps | Where-Object {$_.package -ceq $pkg} | Select-Object -First 1).label
    if (!$label -or !([ShellWindowState]::VisibleWindows($owned,$null,$label).Count)) {throw 'Visible packaged APK window not found'}
    $report.guestForeground=@($foreground)[0].Line.Trim()
    $report.guestLaunched=$true
    $report.guestVisibleWindow=$label
    Save-Report
    Copy-Item -LiteralPath $log -Destination $reportDir -Force
    Write-Output "STORE_INSTALLED_SIGNED_APK_LAUNCH_OK $profileId $pkg $($report.guestForeground)"
    # Stop only the AVD whose identity was confirmed in this disposable Profile.
    $avd=@(& $adb -s $owner.serial emu avd name)
    if ($LASTEXITCODE -ne 0 -or $avd[0].Trim() -cne ('apkstart_'+$profileId)) {throw 'AVD ownership changed before cleanup'}
    & $adb -s $owner.serial emu kill
    if ($LASTEXITCODE -ne 0) {throw 'Could not stop owned guest'}
    # Verify the exact serial is no longer registered, rather than asking a
    # stopped guest for its AVD name in the finally block.
    $deadline=(Get-Date).AddSeconds(60)
    $gone=$false
    do {
      $devices=@(& $adb devices)
      if ($LASTEXITCODE -eq 0) {
        $gone=-not ($devices -match ('^'+[regex]::Escape($owner.serial)+'\s'))
      }
      if (!$gone) {Start-Sleep -Seconds 2}
    } until ($gone -or (Get-Date) -ge $deadline)
    if (!$gone) {throw 'Owned guest did not disappear from ADB'}
    $report.guestStopped=$true
    Save-Report
    Get-Process -Name 'ApkStart International' -ErrorAction SilentlyContinue | Where-Object {$_.Path -eq $exe} | Stop-Process -Force

    Remove-AppxPackage -Package $installed.PackageFullName -ErrorAction Stop
    if (Get-AppxPackage -Name $identity.name) {throw 'Package remained registered after uninstall'}
    $report.uninstalled=$true
    if ((Get-FileHash -LiteralPath $original -Algorithm SHA256).Hash -cne $originalHash) {throw 'Unsigned submission bytes changed during testing'}
    $report.installLifecyclePassed=$true
    Save-Report
} catch {
    $report.error=$_.Exception.Message
    $log=Join-Path $localState 'data\logs\app.log'
    if (Test-Path -LiteralPath $log) {Copy-Item -LiteralPath $log -Destination $reportDir -Force}
    Save-Report
    throw
} finally {
    if (!$report.guestStopped -and $profileId -and $adb -and $owner -and $owner.profileId -ceq $profileId -and $owner.serial -match '^emulator-\d+$') {
      try {
        $avd=@(& $adb -s $owner.serial emu avd name 2>$null)
        if ($LASTEXITCODE -eq 0 -and $avd.Count -gt 0 -and $avd[0].Trim() -ceq ('apkstart_'+$profileId)) { & $adb -s $owner.serial emu kill }
      } catch {}
    }
    if ($exe) {Get-Process -Name 'ApkStart International' -ErrorAction SilentlyContinue | Where-Object {$_.Path -eq $exe} | Stop-Process -Force -ErrorAction SilentlyContinue}
    if ($installed -and (Get-AppxPackage -Name $identity.name)) {Remove-AppxPackage -Package $installed.PackageFullName -ErrorAction SilentlyContinue}
    if ($cert) {
      Remove-Item -LiteralPath "Cert:\LocalMachine\TrustedPeople\$($cert.Thumbprint)" -ErrorAction SilentlyContinue
      Remove-Item -LiteralPath "Cert:\CurrentUser\My\$($cert.Thumbprint)" -ErrorAction SilentlyContinue
    }
    Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue
}
# This code is unreachable if the try/catch threw. Verify cleanup independently
# before returning success; do not let stale native ADB exit codes determine CI.
if (!$report.installLifecyclePassed -or !$report.guestStopped -or !$report.guestLaunched -or !$report.uninstalled) {throw 'Required guest evidence missing'}
if (Get-AppxPackage -Name $identity.name) {throw 'Package still installed after cleanup'}
if (Test-Path -LiteralPath $root) {throw 'Temporary test package directory remains'}
if ($cert -and ((Test-Path -LiteralPath "Cert:\LocalMachine\TrustedPeople\$($cert.Thumbprint)") -or (Test-Path -LiteralPath "Cert:\CurrentUser\My\$($cert.Thumbprint)"))) {throw 'Temporary signing certificate remains'}
$report.cleanupVerified=$true
$report.success=$true
Save-Report
Write-Output 'MSIX_INSTALL_ACTIVATE_POLICY_PROFILE_BACKUP_RESTART_UNINSTALL_OK'
exit 0
