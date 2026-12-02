# Only run on a fresh disposable GitHub-hosted Windows runner.
[CmdletBinding()]
param([Parameter(Mandatory)][string]$Package,[switch]$RunWack,[switch]$SeparateWackGate)
if ($SeparateWackGate -and !$RunWack) {throw 'Separate gate requires an actual WACK run'}
$ErrorActionPreference='Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:ASI_RUNNER_KIND -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') { throw 'Disposable hosted Windows runner required' }
$identity=Get-Content -Raw build/store-identity.json | ConvertFrom-Json
$pfn='ApkStartInternational.ApkStartInternational_d8dbpa8ww8fg2'
$original=(Resolve-Path -LiteralPath $Package).Path
$originalHash=(Get-FileHash -LiteralPath $original -Algorithm SHA256).Hash
$root=Join-Path $env:RUNNER_TEMP ('asi-store-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $root | Out-Null
$reportDir=Join-Path $env:RUNNER_TEMP 'store-install-evidence'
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
$wackBlock=$null
$report.wackFullPass=$false
$report.functionalSuccess=$false
$report.publicationReady=$false
$report.wackRequested=[bool]$RunWack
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
    $png=Join-Path $reportDir 'installed-smoke.png'
    $appPid=[AsiActivation]::Start("$pfn!ApkStartInternational", ('--smoke "'+$png+'" --settings --store-check --profiles --backup'))
    $report.activationPid=$appPid
    $report.activated=$true
    # Independently observe the actual installed process's DPI awareness.
    # This is diagnostic evidence, not a replacement for WACK.
    try {
      Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class AsiDpiEvidence {
  [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
  struct ACTCTX {
    public uint cbSize,dwFlags;
    [MarshalAs(UnmanagedType.LPWStr)] public string lpSource;
    public ushort wProcessorArchitecture,wLangId;
    [MarshalAs(UnmanagedType.LPWStr)] public string lpAssemblyDirectory;
    public IntPtr lpResourceName;
    [MarshalAs(UnmanagedType.LPWStr)] public string lpApplicationName;
    public IntPtr hModule;
  }
  [DllImport("kernel32.dll",EntryPoint="CreateActCtxW",CharSet=CharSet.Unicode,SetLastError=true)]
  static extern IntPtr CreateActCtx(ref ACTCTX ctx);
  [DllImport("kernel32.dll")] static extern void ReleaseActCtx(IntPtr ctx);
  [DllImport("kernel32.dll",CharSet=CharSet.Unicode)]
  static extern int GetCurrentPackageFullName(ref uint length,StringBuilder name);
  public static int PackageContextStatus() {
    uint length=0; return GetCurrentPackageFullName(ref length,null);
  }
  public static int ProbeActivationContext(string file,bool embedded) {
    var ctx=new ACTCTX();
    ctx.cbSize=(uint)Marshal.SizeOf(typeof(ACTCTX));
    ctx.lpSource=file;
    if(embedded) { ctx.dwFlags=8; ctx.lpResourceName=new IntPtr(1); }
    IntPtr result=CreateActCtx(ref ctx);
    if(result==new IntPtr(-1)) return Marshal.GetLastWin32Error();
    ReleaseActCtx(result);
    return 0;
  }
  public delegate bool EnumProc(IntPtr hwnd,IntPtr param);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc callback,IntPtr param);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd,out uint pid);
  [DllImport("user32.dll")] static extern IntPtr GetWindowDpiAwarenessContext(IntPtr hwnd);
  [DllImport("user32.dll")] static extern bool AreDpiAwarenessContextsEqual(IntPtr a,IntPtr b);
  [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr hwnd);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr hwnd,StringBuilder name,int length);
  public class WindowEvidence {
    public string ClassName {get;set;}
    public uint Dpi {get;set;}
    public bool PerMonitorV2 {get;set;}
    public bool PerMonitor {get;set;}
  }
  public static WindowEvidence[] VisibleWindows(uint pid) {
    var list=new List<WindowEvidence>();
    EnumWindows(delegate(IntPtr hwnd,IntPtr param) {
      uint actual; GetWindowThreadProcessId(hwnd,out actual);
      if(actual!=pid || !IsWindowVisible(hwnd)) return true;
      var cls=new StringBuilder(256);
      GetClassName(hwnd,cls,cls.Capacity);
      var ctx=GetWindowDpiAwarenessContext(hwnd);
      if(ctx==IntPtr.Zero) return true;
      list.Add(new WindowEvidence {
        ClassName=cls.ToString(),Dpi=GetDpiForWindow(hwnd),
        PerMonitorV2=AreDpiAwarenessContextsEqual(ctx,new IntPtr(-4)),
        PerMonitor=AreDpiAwarenessContextsEqual(ctx,new IntPtr(-3))
      });
      return true;
    },IntPtr.Zero);
    return list.ToArray();
  }
  [DllImport("kernel32.dll",SetLastError=true)] static extern IntPtr OpenProcess(uint access,bool inherit,uint pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
  [DllImport("shcore.dll")] static extern int GetProcessDpiAwareness(IntPtr process,out int value);
  public static int Read(uint pid) {
    IntPtr p=OpenProcess(0x1000,false,pid);
    if(p==IntPtr.Zero) throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
    try { int value; Marshal.ThrowExceptionForHR(GetProcessDpiAwareness(p,out value)); return value; }
    finally {CloseHandle(p);}
  }
}
'@
      $actual=Get-Process -Id $appPid -ErrorAction Stop
      if ($actual.Path -ne $exe) {throw 'Activation PID is not the installed launcher'}
      $report.dpiProcessAwareness=[AsiDpiEvidence]::Read([uint32]$appPid)
      Write-Output "Store process DPI awareness (0=unaware,1=system,2=per-monitor): $($report.dpiProcessAwareness)"
      $deadline=(Get-Date).AddSeconds(15)
      do {
        $windows=@([AsiDpiEvidence]::VisibleWindows([uint32]$appPid))
        if (!$windows.Count) {Start-Sleep -Milliseconds 250}
      } until ($windows.Count -or (Get-Date) -ge $deadline)
      $report.dpiWindows=$windows
      $report.actualWindowPerMonitorV2=(@($windows | Where-Object {$_.PerMonitorV2 -and $_.Dpi -gt 0}).Count -gt 0)
      Write-Output ("Actual visible window DPI: "+($windows | ConvertTo-Json -Compress -Depth 4))
      # This is independent native evidence, not a WACK override.
      if (!$windows.Count) {$report.dpiWindowEvidenceError='No visible window sampled during smoke'}
    } catch {
      $report.dpiEvidenceError=$_.Exception.Message
    }
    # Inspect embedded RT_MANIFEST independently of the running DPI mode.
    # Do not rewrite Electron's manifest or change WindowsApps permissions.
    try {
      $mtRoot=Join-Path ([Environment]::GetEnvironmentVariable('ProgramFiles(x86)')) 'Windows Kits\10\bin'
      $mt=Get-ChildItem -LiteralPath $mtRoot -Directory | Where-Object {$_.Name -match '^\d+\.\d+\.\d+\.\d+$'} | Sort-Object {[version]$_.Name} -Descending | ForEach-Object {Join-Path $_.FullName 'x64\mt.exe'} | Where-Object {Test-Path -LiteralPath $_} | Select-Object -First 1
      if (!$mt) {throw 'Windows SDK mt.exe not found'}
      $copy=Join-Path $root 'dpi-launcher.exe'
      Copy-Item -LiteralPath $exe -Destination $copy
      if ((Get-FileHash -LiteralPath $copy -Algorithm SHA256).Hash -cne (Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash) {throw 'DPI diagnostic copy differs'}
      foreach ($target in @(@{name='installed';file=$exe},@{name='copy';file=$copy})) {
        $out=Join-Path $reportDir ("dpi-"+$target.name+".manifest.xml")
        $logFile=Join-Path $reportDir ("dpi-"+$target.name+"-mt.txt")
        # Use Start-Process with separately quoted arguments so a space in the
        # application path does not truncate the resource path.
        $mtError=$logFile+'.stderr'
        $run=Start-Process -FilePath $mt -ArgumentList @('-nologo',('-inputresource:"'+$target.file+'";#1'),('-out:"'+$out+'"')) -RedirectStandardOutput $logFile -RedirectStandardError $mtError -Wait -PassThru
        $entry=[ordered]@{exit=$run.ExitCode;manifestExtracted=$false}
        if ($run.ExitCode -eq 0 -and (Test-Path -LiteralPath $out)) {
          [xml]$embedded=Get-Content -LiteralPath $out -Raw
          $entry.manifestExtracted=$true
          $entry.dpiAware=@($embedded.SelectNodes("//*[local-name()='dpiAware']") | ForEach-Object {$_.InnerText})
          $entry.dpiAwareness=@($embedded.SelectNodes("//*[local-name()='dpiAwareness']") | ForEach-Object {$_.InnerText})
        }
        $report["dpiManifest_"+$target.name]=$entry
        Write-Output ("DPI embedded manifest "+$target.name+": "+($entry | ConvertTo-Json -Compress -Depth 4))
      }
    } catch {
      $report.dpiManifestError=$_.Exception.Message
    }
    try {
      # WACK says it cannot process the binary. Determine whether the same
      # Windows activation-context API can read the installed PE and byte-
      # identical copies. This is a probe from the QA process, not a trace
      # of WACK itself. Never alter ACLs, ownership, package registration,
      # OS security settings or the executable to obtain a favorable result.
      $spacedCopy=Join-Path $root 'dpi launcher with spaces.exe'
      Copy-Item -LiteralPath $exe -Destination $spacedCopy
      foreach ($candidate in @($copy,$spacedCopy)) {
        if ((Get-FileHash -LiteralPath $candidate -Algorithm SHA256).Hash -cne $dpiBuild.afterSha256) {throw 'Activation-context probe copy is not byte-identical'}
      }
      $report.activationContextProbe=[ordered]@{
        callerPackageQueryStatus=[AsiDpiEvidence]::PackageContextStatus()
        callerIs64Bit=[Environment]::Is64BitProcess
        probes=@()
      }
      foreach ($target in @(
        @{label='installed PE';file=$exe;embedded=$true},
        @{label='same bytes, short filename';file=$copy;embedded=$true},
        @{label='same bytes, spaced filename';file=$spacedCopy;embedded=$true},
        @{label='extracted manifest XML';file=(Join-Path $reportDir 'dpi-installed.manifest.xml');embedded=$false}
      )) {
        if (!(Test-Path -LiteralPath $target.file -PathType Leaf)) {
          $report.activationContextProbe.probes+=@{label=$target.label;status='missing';win32Error=$null}
          continue
        }
        $err=[AsiDpiEvidence]::ProbeActivationContext($target.file,[bool]$target.embedded)
        $description=if ($err -eq 0) {'SUCCESS'} else {(New-Object System.ComponentModel.Win32Exception($err)).Message}
        $report.activationContextProbe.probes+=@{label=$target.label;status=$description;win32Error=$err}
      }
      Write-Output ("ACTCTX_DIAGNOSTICS "+($report.activationContextProbe | ConvertTo-Json -Compress -Depth 6))
    } catch {$report.activationContextProbeError=$_.Exception.Message}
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
    if (!$policy.licenseBlocked -or !$policy.packaged -or !$policy.blocked -or !$policy.update -or !$policy.assoc -or !$policy.driver -or !$policy.uninstall -or $policy.dataDir -cne (Join-Path $localState 'data')) {throw 'Installed app policy/data path check failed'}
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
    if ($RunWack) {
      try {
      $kit=Join-Path ([Environment]::GetEnvironmentVariable('ProgramFiles(x86)')) 'Windows Kits\10\App Certification Kit\appcert.exe'
      $report.wack='BLOCKED'
      Save-Report
      if (!(Test-Path -LiteralPath $kit)) {throw 'Windows App Certification Kit is not installed on this runner'}
      if ([Diagnostics.Process]::GetCurrentProcess().SessionId -eq 0) {throw 'WACK requires an active non-Session-0 user session'}
      $xmlPath=Join-Path $reportDir 'WACK.xml'
      $report.wackKit=(Get-Item -LiteralPath $kit).VersionInfo.FileVersion
      # Microsoft documents running both commands from the WACK installation
      # directory. Do not inherit the GitHub checkout as the working directory.
      $kitDir=Split-Path -Parent $kit
      $report.wackWorkingDirectory=$kitDir
      $wackStart=Get-Date
      $reset=Start-Process -FilePath $kit -WorkingDirectory $kitDir -ArgumentList 'reset' -Wait -PassThru
      if ($reset.ExitCode -ne 0) {throw "WACK reset failed: $($reset.ExitCode)"}
      $proc=Start-Process -FilePath $kit -WorkingDirectory $kitDir -ArgumentList @('test','-packagefullname',('"' + $installed.PackageFullName + '"'),'-reportoutputpath',('"' + $xmlPath + '"')) -PassThru
      if (!$proc.WaitForExit(1200000)) {try {$proc.Kill()} catch {}; throw 'WACK timed out'}
      $report.wackExitCode=$proc.ExitCode
      if (!(Test-Path -LiteralPath $xmlPath)) {throw "WACK did not produce its requested XML report; exit $($proc.ExitCode)"}
      [xml]$result=Get-Content -LiteralPath $xmlPath -Raw
      $report.wackXmlSha256=(Get-FileHash -LiteralPath $xmlPath -Algorithm SHA256).Hash
      $rootNode=$result.DocumentElement
      $overall=$rootNode.GetAttribute('OVERALL_RESULT')
      $partial=$rootNode.GetAttribute('PARTIAL_RUN')
      $report.wack=$overall
      $report.wackPartial=$partial
      $report.wackApp=$rootNode.GetAttribute('APP_NAME')
      $tests=@($result.SelectNodes('//TEST'))
      $report.wackTests=@($tests | ForEach-Object {
        [ordered]@{name=$_.GetAttribute('NAME');optional=$_.GetAttribute('OPTIONAL');result=$_.SelectSingleNode('RESULT').InnerText}
      })
      $report.wackReviewRequired=@($report.wackTests | Where-Object {$_.result -ne 'PASS'})
      $report.wackRequiredFindings=@($report.wackReviewRequired | Where-Object {$_.optional -eq 'FALSE'})
      $report.wackOptionalFindings=@($report.wackReviewRequired | Where-Object {$_.optional -eq 'TRUE'})
      # Record the actual report messages, without reclassifying them as PASS.
      $report.wackFindingDetails=@($tests | Where-Object {$_.SelectSingleNode('RESULT').InnerText -ne 'PASS'} | ForEach-Object {
        [ordered]@{index=$_.GetAttribute('INDEX');name=$_.GetAttribute('NAME');messages=@($_.SelectNodes('MESSAGES/MESSAGE') | ForEach-Object {$_.GetAttribute('TEXT')})}
      })
      # Record narrowly scoped SideBySide diagnostics during the WACK run.
      # This runner contains synthetic test data only.
      try {
        $sxs=@(Get-WinEvent -FilterHashtable @{LogName='Application';ProviderName='SideBySide';StartTime=$wackStart} -ErrorAction SilentlyContinue |
          Where-Object {$_.Message -match 'ApkStartInternational|ApkStart International|AppCertKit|appcert'} |
          Select-Object -First 30 TimeCreated,Id,LevelDisplayName,Message)
        $sxs | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $reportDir 'wack-sxs-events.json') -Encoding UTF8
        $report.wackSideBySideEventCount=$sxs.Count
      } catch {$report.wackSideBySideEvidenceError=$_.Exception.Message}
      $report.wackFullPass=($overall -in @('PASS','PASSED') -and $partial -eq 'FALSE' -and $proc.ExitCode -eq 0 -and $tests.Count -gt 0 -and $report.wackReviewRequired.Count -eq 0)
      Save-Report
      if ($env:GITHUB_STEP_SUMMARY) {
        @("### Installed package / WACK diagnostic results",
          "WACK raw result: $overall (partial=$partial, exit=$($proc.ExitCode))",
          "Required findings: $($report.wackRequiredFindings.Count); optional findings: $($report.wackOptionalFindings.Count)",
          "Runtime DPI awareness: $($report.dpiProcessAwareness); actual window PMv2: $($report.actualWindowPerMonitorV2)",
          "WACK remains a diagnostic tool; the release gate is unchanged. Inspect install-evidence.json and WACK.xml.") | Add-Content -LiteralPath $env:GITHUB_STEP_SUMMARY -Encoding UTF8
      }
      foreach ($item in $report.wackReviewRequired) {Write-Output "WACK REVIEW: $($item.name) optional=$($item.optional) result=$($item.result)"}
      if (!$report.wackFullPass) {
        $wackBlock="WACK not a full pass: result=$overall partial=$partial exit=$($proc.ExitCode)"
      } else {Write-Output 'WACK_FULL_REPORT_PASS_REVIEW_WARNINGS'}
      } catch {
        $report.wackToolError=$_.Exception.Message
        $report.wackFullPass=$false
        $wackBlock="WACK could not complete: $($report.wackToolError)"
        Save-Report
        Write-Output "WACK TOOL ERROR: $($report.wackToolError)"
      }
    }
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
    if ($exe) {Get-Process -Name 'ApkStart International' -ErrorAction SilentlyContinue | Where-Object {$_.Path -eq $exe} | Stop-Process -Force -ErrorAction SilentlyContinue}
    if ($installed -and (Get-AppxPackage -Name $identity.name)) {Remove-AppxPackage -Package $installed.PackageFullName -ErrorAction SilentlyContinue}
    if ($cert) {
      Remove-Item -LiteralPath "Cert:\LocalMachine\TrustedPeople\$($cert.Thumbprint)" -ErrorAction SilentlyContinue
      Remove-Item -LiteralPath "Cert:\CurrentUser\My\$($cert.Thumbprint)" -ErrorAction SilentlyContinue
    }
    Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue
}

# An exception from the main try/catch does not reach this code. Do not report
# functional success until package, test certificate, and private temp files
# have actually been removed. WACK evidence remains separate and unmodified.
if (!$report.installLifecyclePassed -or !$report.uninstalled) {throw 'Lifecycle evidence incomplete'}
if (Get-AppxPackage -Name $identity.name) {throw 'Package remains registered after cleanup'}
if (Test-Path -LiteralPath $root) {throw 'Temporary test package directory remains'}
if ($cert -and ((Test-Path -LiteralPath "Cert:\LocalMachine\TrustedPeople\$($cert.Thumbprint)") -or (Test-Path -LiteralPath "Cert:\CurrentUser\My\$($cert.Thumbprint)"))) {throw 'Temporary test signing certificate remains'}
$report.cleanupVerified=$true
$report.functionalSuccess=$true
$report.success=(!$RunWack -or $report.wackFullPass)
Save-Report
Write-Output 'MSIX_INSTALL_ACTIVATE_POLICY_PROFILE_BACKUP_RESTART_UNINSTALL_OK'
if ($wackBlock) {
    $report.wackGateBlocked=$true
    $report.wackGateReason=$wackBlock
    Save-Report
    if (!$SeparateWackGate) {throw $wackBlock}
    Write-Output "WACK_GATE_PENDING: $wackBlock"
}
# SeparateWackGate is only for the workflow which immediately performs an
# independent strict gate from this JSON, raw WACK.xml and exact MSIX hash.
# It never marks the combined test or publication readiness as successful.
exit 0
