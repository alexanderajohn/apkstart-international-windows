# Exercise the packaged application's normal Windows shell entry points.
[CmdletBinding()]
param([Parameter(Mandatory)][string]$Executable, [switch]$InstallLiveApk,[switch]$UseInstalledRegistration,[switch]$FreshRuntime,
      [ValidateSet('api','calculator')][string]$Fixture='api',[switch]$NativeDisplayDiagnostic)
$ErrorActionPreference = 'Stop'
if($NativeDisplayDiagnostic -and !$InstallLiveApk){throw 'Native diagnostic requires live APK'}
if ($FreshRuntime -and (!$InstallLiveApk -or !$UseInstalledRegistration)) {throw 'Fresh runtime validation requires a signed APK and the installed Setup handler'}
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:ASI_RUNNER_KIND -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') {
    throw 'Requires a disposable hosted Windows runner'
}
$exe = (Resolve-Path -LiteralPath $Executable).Path
$root = Join-Path $env:RUNNER_TEMP ('asi-shell-' + [guid]::NewGuid().ToString('N'))
$env:APPDATA = Join-Path $root 'roaming'
$env:ASI_SHELL_EXE = $exe
$env:ASI_SHELL_USERDATA = if ($InstallLiveApk -or $UseInstalledRegistration) { '' } else { Join-Path $root 'chromium' }
New-Item -ItemType Directory -Path $env:APPDATA | Out-Null
$extension = 'HKCU:\Software\Classes\.apk'
function Get-Handler {
    if (Test-Path -LiteralPath $extension) { return (Get-Item -LiteralPath $extension).GetValue('') }
}
if ((Get-Handler) -or (Test-Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.apk\UserChoice')) {
    throw 'The hosted desktop already has a user-selected APK association'
}
function Register-App {
    $previous=Get-Handler
    if ($UseInstalledRegistration) {
        $registered=(Get-Item -LiteralPath 'HKCU:\Software\Classes\ApkStartInternational.apk\shell\open\command').GetValue('')
        if ($registered -cne ('"'+$exe+'" "%1"')) {throw 'Setup did not register its own executable'}
        $null=Get-ItemProperty -LiteralPath 'HKCU:\Software\Classes\.apk\OpenWithProgids' -Name 'ApkStartInternational.apk' -ErrorAction Stop
        $null=Get-ItemProperty -LiteralPath 'HKCU:\Software\RegisteredApplications' -Name 'ApkStart International' -ErrorAction Stop
    } else {
        @'
const {registerAssociation} = require('./src/core/assoc');
const data = process.env.ASI_SHELL_USERDATA;
const r=registerAssociation(process.env.ASI_SHELL_EXE, undefined, data ? '--user-data-dir="' + data + '"' : '');
if(!r.ok)throw Error('Registration failed: '+JSON.stringify(r));
'@ | node
        if ($LASTEXITCODE -ne 0) {throw 'Registration failed'}
    }
    if ((Get-Handler) -ne $previous) {throw 'Registration changed the prior default'}
    # Test-only legacy fallback in a disposable clean runner. Do not edit UserChoice.
    if (!$previous) {
        if (Test-Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.apk\UserChoice') {throw 'Unexpected user choice'}
        Set-Item -LiteralPath $extension -Value 'ApkStartInternational.apk'
    }
}
function Unregister-App {
    node -e "require('./src/core/assoc').unregisterAssociation()"
    if ($LASTEXITCODE -ne 0) {throw 'Unregister failed'}
}
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes,System.Drawing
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
  [DllImport("user32.dll")] private static extern int GetWindowLong(IntPtr h,int index);
  [DllImport("user32.dll")] private static extern IntPtr GetSystemMenu(IntPtr h,bool revert);
  [DllImport("user32.dll")] private static extern uint GetMenuState(IntPtr menu,uint item,uint flags);
  [DllImport("user32.dll")] private static extern IntPtr GetAncestor(IntPtr h,uint flags);
  public static string DescribeState(IntPtr h) {
    if(!IsWindow(h))return "window-missing";
    uint pid; GetWindowThreadProcessId(h,out pid);
    var menu=GetSystemMenu(h,false); Rect rect; GetWindowRect(h,out rect);
    uint max=menu==IntPtr.Zero?0xffffffffu:GetMenuState(menu,0xF030,0);
    uint min=menu==IntPtr.Zero?0xffffffffu:GetMenuState(menu,0xF020,0);
    uint restore=menu==IntPtr.Zero?0xffffffffu:GetMenuState(menu,0xF120,0);
    return String.Format("pid={0} class={1} root={2} visible={3} minimized={4} maximized={5} style=0x{6:X8} exstyle=0x{7:X8} maxMenu=0x{8:X8} minMenu=0x{9:X8} restoreMenu=0x{10:X8} rect={11},{12},{13},{14}",
      pid,WindowClass(h),GetAncestor(h,2)==h,IsWindowVisible(h),IsIconic(h),IsZoomed(h),
      unchecked((uint)GetWindowLong(h,-16)),unchecked((uint)GetWindowLong(h,-20)),
      max,min,restore,rect.left,rect.top,rect.right,rect.bottom);
  }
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
  public static IntPtr[] VisibleOwnedQtChildren(IntPtr host,int[] pids) {
    var found=new List<IntPtr>();
    if(!IsWindow(host)||GetAncestor(host,2)!=host)return found.ToArray();
    EnumChildWindows(host,delegate(IntPtr h,IntPtr unused){
      uint pid;Rect r;GetWindowThreadProcessId(h,out pid);
      if(Array.IndexOf(pids,(int)pid)>=0&&GetAncestor(h,2)==host&&IsWindowVisible(h)&&
         WindowClass(h).IndexOf("QWindowIcon",StringComparison.Ordinal)>=0&&GetWindowRect(h,out r)&&
         r.right-r.left>=200&&r.bottom-r.top>=300)found.Add(h);
      return true;
    },IntPtr.Zero);
    return found.ToArray();
  }
  public static string DescribeCaptureTarget(IntPtr target,IntPtr focus,int x,int y) {
    IntPtr foreground=GetForegroundWindow();
    IntPtr hit=WindowFromPoint(new Point{x=x,y=y});
    uint hitPid=0,fgPid=0;
    if(hit!=IntPtr.Zero)GetWindowThreadProcessId(hit,out hitPid);
    if(foreground!=IntPtr.Zero)GetWindowThreadProcessId(foreground,out fgPid);
    return String.Format("target={0} focus={1} foreground={2} fgPid={3} fgClass={4} hit={5} hitPid={6} hitClass={7} visible={8}",
      target,focus,foreground,fgPid,WindowClass(foreground),hit,hitPid,WindowClass(hit),IsWindowVisible(target));
  }
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern IntPtr SendMessageTimeout(IntPtr h, uint msg, UIntPtr w, StringBuilder l, uint flags, uint timeout, out UIntPtr result);
  [DllImport("user32.dll")] private static extern int GetDlgCtrlID(IntPtr h);
  [DllImport("user32.dll")] private static extern bool IsWindowEnabled(IntPtr h);
  [StructLayout(LayoutKind.Sequential)] private struct Rect { public int left,top,right,bottom; }
  [StructLayout(LayoutKind.Sequential)] private struct Point { public int x,y; }
  [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr h,out Rect r);
  [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
  public static bool NativeCommand(IntPtr h,uint command) {
    if(!IsWindow(h) || !IsWindowVisible(h))return false;
    return PostMessage(h,0x0112,new IntPtr((long)command),IntPtr.Zero);
  }
  public static bool RespondsToMessage(IntPtr h) {
    if (!IsWindow(h)) return false;
    UIntPtr result;
    // WM_NULL is a bounded responsiveness probe, never a state change.
    return SendMessageTimeout(h,0,UIntPtr.Zero,null,2u,1500u,out result)!=IntPtr.Zero;
  }
  public static bool FocusForCapture(IntPtr h) {
    SetForegroundWindow(h); return GetForegroundWindow()==h;
  }
  public static int[] CaptureBounds(IntPtr h) {
    Rect r; if (!GetWindowRect(h,out r)) return null;
    return new int[]{r.left,r.top,r.right-r.left,r.bottom-r.top};
  }
  public static bool OwnsPoint(IntPtr h,int x,int y) {
    var hit=WindowFromPoint(new Point{x=x,y=y});
    return hit==h || IsChild(h,hit);
  }
  public static bool ClickOwnedPoint(IntPtr h,int x,int y,bool right) {
    if (!IsWindow(h) || !OwnsPoint(h,x,y) || !SetCursorPos(x,y)) return false;
    mouse_event(right?8u:2u,0,0,0,UIntPtr.Zero);
    mouse_event(right?16u:4u,0,0,0,UIntPtr.Zero);
    return true;
  }
  public static string ChildLayout(IntPtr h) {
    var s=new StringBuilder();
    EnumChildWindows(h,delegate(IntPtr c,IntPtr unused){
      Rect r;
      if (GetWindowRect(c,out r)) {
        uint pid; GetWindowThreadProcessId(c,out pid);
        s.AppendFormat("class={0} pid={1} visible={2} rect={3},{4},{5},{6}\n",
          WindowClass(c),pid,IsWindowVisible(c),r.left,r.top,r.right,r.bottom);
      }
      return true;
    },IntPtr.Zero);
    return s.ToString();
  }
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
function Get-NativeAppWindows([string]$Label) {
    $sdk=[IO.Path]::GetFullPath($env:ASI_DESKTOP_RUNTIME_DIR).TrimEnd('\')+'\'
    [int[]]$owned=@(Get-Process -ErrorAction SilentlyContinue | Where-Object {
        $_.Name -match '^(emulator|qemu-system-)' -and $_.Path -and $_.Path.StartsWith($sdk,[StringComparison]::OrdinalIgnoreCase)
    } | ForEach-Object {$_.Id})
    if(!$owned.Count){return}
    foreach($h in [ShellWindowState]::VisibleWindows($owned,$null,$Label)) {
        if([ShellWindowState]::WindowClass($h) -match 'QWindowIcon'){ $h }
    }
}
function Get-HostedAppWindows([string]$Label) {
    [int[]]$owned=@(Get-Process -Name ([IO.Path]::GetFileNameWithoutExtension($exe)) -ErrorAction SilentlyContinue |
        Where-Object {$_.Path -eq $exe} | ForEach-Object {$_.Id})
    if(!$owned.Count){return}
    [ShellWindowState]::VisibleWindows($owned,$null,$Label)
}
function Get-TestAppWindows([string]$Label) {
    if($NativeDisplayDiagnostic){Get-NativeAppWindows $Label}
    else {Get-HostedAppWindows $Label}
}
function Get-OwnedHostedSurface([IntPtr]$HostHandle,[string]$Label) {
    if(@(Get-HostedAppWindows $Label) -notcontains $HostHandle){throw 'Hosted window is no longer owned'}
    if(@(Get-NativeAppWindows $Label).Count){throw 'Unexpected native Qt fallback alongside hosted window'}
    $sdk=[IO.Path]::GetFullPath($env:ASI_DESKTOP_RUNTIME_DIR).TrimEnd('\')+'\'
    [int[]]$owned=@(Get-Process -ErrorAction SilentlyContinue | Where-Object {
        $_.Name -match '^(emulator|qemu-system-)' -and $_.Path -and $_.Path.StartsWith($sdk,[StringComparison]::OrdinalIgnoreCase)
    } | ForEach-Object {$_.Id})
    $matches=@([ShellWindowState]::VisibleOwnedQtChildren($HostHandle,$owned))
    if($matches.Count -ne 1){throw "Expected one owned Qt child, got $($matches.Count)"}
    return $matches[0]
}
function Assert-TestCalculator([IntPtr]$Handle,[string]$Phase,[string]$Label) {
    if($NativeDisplayDiagnostic){Assert-RenderedCalculator $Handle $Phase}
    else {Assert-RenderedCalculator (Get-OwnedHostedSurface $Handle $Label) $Phase $Handle}
}
function Invoke-HostedControl([IntPtr]$Handle,[string]$Label,[string]$Button) {
    $null=Get-OwnedHostedSurface $Handle $Label
    Invoke-OwnedControl $Handle $Button ([System.Windows.Automation.ControlType]::Button)
}
function Save-WindowControlState([IntPtr]$Handle,[string]$Stage) {
    $description = "$Stage " + [ShellWindowState]::DescribeState($Handle)
    Write-Host "Native window state: $description"
    $description | Add-Content -LiteralPath (Join-Path $env:RUNNER_TEMP 'desktop-layout-window-controls.txt') -Encoding UTF8
}
function Invoke-NativeControl([IntPtr]$Handle,[string]$Label,[uint32]$Command) {
    if(@(Get-NativeAppWindows $Label) -notcontains $Handle){throw 'Native window is no longer the owned Android window'}
    Save-WindowControlState $Handle ("before-0x{0:X4}" -f $Command)
    if(![ShellWindowState]::NativeCommand($Handle,$Command)){throw "Native window system command failed: $Command"}
}
function Assert-WindowState([IntPtr]$Handle, [bool]$Minimized, [bool]$Maximized) {
    $deadline = [datetime]::UtcNow.AddSeconds(10)
    do {
        if ([ShellWindowState]::IsWindow($Handle) -and
            [ShellWindowState]::IsIconic($Handle) -eq $Minimized -and [ShellWindowState]::IsZoomed($Handle) -eq $Maximized) {
            Save-WindowControlState $Handle "verified-minimized=$Minimized-maximized=$Maximized"
            return
        }
        Start-Sleep -Milliseconds 200
    } until ([datetime]::UtcNow -ge $deadline)
    Save-WindowControlState $Handle "failed-minimized=$Minimized-maximized=$Maximized"
    throw "Window state did not reach minimized=$Minimized maximized=$Maximized"
}
# Diagnostic only, after the real SC_MAXIMIZE assertion has failed.
# Never accept this probe as a successful maximize or suppress the gate error.
function Trace-FailedNativeMaximize([IntPtr]$Handle,[string]$Label) {
    if (@(Get-NativeAppWindows $Label) -notcontains $Handle) {return}
    Save-WindowControlState $Handle 'maximize-diagnostic-before-direct'
    $responsive=[ShellWindowState]::RespondsToMessage($Handle)
    Write-Host "Native maximize diagnostic WM_NULL responsive=$responsive"
    if(!$responsive){return}
    try {
        $element=[System.Windows.Automation.AutomationElement]::FromHandle($Handle)
        $pattern=$null
        if($element.TryGetCurrentPattern([System.Windows.Automation.WindowPattern]::Pattern,[ref]$pattern)){
            Write-Host ("Native maximize UIA: CanMaximize={0} CanMinimize={1} VisualState={2}" -f $pattern.Current.CanMaximize,$pattern.Current.CanMinimize,$pattern.Current.WindowVisualState)
        } else {Write-Host 'Native maximize UIA: WindowPattern unavailable'}
    } catch {Write-Warning ('Native maximize UIA diagnostic unavailable: '+$_.Exception.Message)}
    if (@(Get-NativeAppWindows $Label) -notcontains $Handle) {return}
    try {
        $queued=[ShellWindowState]::ShowWindowAsync($Handle,3)
        Write-Host "Native maximize diagnostic SW_MAXIMIZE queued=$queued"
        foreach($delay in @(100,400,1500)){
            Start-Sleep -Milliseconds $delay
            if (@(Get-NativeAppWindows $Label) -notcontains $Handle) {break}
            Save-WindowControlState $Handle ("maximize-diagnostic-direct-after-{0}ms" -f $delay)
        }
    } finally {
        if (@(Get-NativeAppWindows $Label) -contains $Handle) {
            if([ShellWindowState]::IsZoomed($Handle)){
                $null=[ShellWindowState]::ShowWindowAsync($Handle,9)
                Start-Sleep -Milliseconds 300
            }
            Save-WindowControlState $Handle 'maximize-diagnostic-after-restore'
        }
    }
}
function Open-Apk([string]$Name, [string]$Source, [string]$Package, [string]$ProfileId, [string]$Button, [string]$ProfileField='Profile', [string]$PackageField='Package') {
    $apk = Join-Path $root $Name
    Copy-Item -LiteralPath $Source -Destination $apk
    $sha = (Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash.ToLowerInvariant()
    # Use ShellExecute on the APK itself, with the same file association used by Explorer.
    $start = New-Object Diagnostics.ProcessStartInfo
    $start.FileName = $apk
    $start.UseShellExecute = $true
    $null = [Diagnostics.Process]::Start($start)
    $deadline = [datetime]::UtcNow.AddSeconds(60)
    do {
        Start-Sleep -Milliseconds 400
        $dialog = Find-Approval $sha $ProfileId $ProfileField
    } until ($null -ne $dialog -or [datetime]::UtcNow -ge $deadline)
    if (!$dialog) {
        Get-Item -LiteralPath 'HKCU:\Software\Classes\ApkStartInternational.apk\shell\open\command' | ForEach-Object {Write-Host "Registered command $($_.GetValue(''))"}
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
if ($InstallLiveApk) {
    $report = [ordered]@{revision=$env:GITHUB_SHA; fixture=$Fixture; phases=@(); complete=$false}
    $reportPath = Join-Path $env:RUNNER_TEMP 'desktop-evidence.json'
}
function Invoke-OwnedControl([IntPtr]$Handle,[string]$Label,[System.Windows.Automation.ControlType]$Type,[bool]$Right=$false) {
    $window=$UI::FromHandle($Handle)
    $condition=[System.Windows.Automation.PropertyCondition]::new($UI::NameProperty,$Label)
    $deadline=[datetime]::UtcNow.AddSeconds(25)
    do {
        $null=[ShellWindowState]::FocusForCapture($Handle)
        $items=@($window.FindAll($scope::Descendants,$condition)|Where-Object{
            $_.Current.ControlType -eq $Type -and $_.Current.IsEnabled -and !$_.Current.IsOffscreen
        })
        if($items.Count -eq 1) {
            $r=$items[0].Current.BoundingRectangle
            if(!$r.IsEmpty -and $r.Width -gt 0 -and $r.Height -gt 0) {
                $x=[int]($r.X+$r.Width/2); $y=[int]($r.Y+$r.Height/2)
                if([ShellWindowState]::ClickOwnedPoint($Handle,$x,$y,$Right)){return}
            }
        }
        Start-Sleep -Milliseconds 250
    } until([datetime]::UtcNow -ge $deadline)
    throw "Could not click the unique owned control '$Label' ($Type)"
}
function Find-PackageDialog([string]$Package,[string]$ProfileId,[string]$Caption) {
    [int[]]$owned=@(Get-Process -Name ([IO.Path]::GetFileNameWithoutExtension($exe)) -ErrorAction SilentlyContinue |
        Where-Object {$_.Path -eq $exe} | ForEach-Object {$_.Id})
    foreach($h in [ShellWindowState]::VisibleWindows($owned,'#32770',$Caption)){
        $native=$UI::FromHandle($h)
        $labels=($native.FindAll($scope::Descendants,$any)|ForEach-Object{$_.Current.Name}) -join "`n"
        if($labels.Contains($Package) -and $labels.Contains($ProfileId)){return $h}
    }
}
function Invoke-FixtureUninstall([IntPtr]$Manager,[string]$Label,[string]$Package,[string]$ProfileId,[string]$Button) {
    Invoke-OwnedControl $Manager $Label ([System.Windows.Automation.ControlType]::Button) $true
    Invoke-OwnedControl $Manager 'Gỡ cài đặt' ([System.Windows.Automation.ControlType]::MenuItem)
    $deadline=[datetime]::UtcNow.AddSeconds(100)
    do {
        Start-Sleep -Milliseconds 300
        $dialog=Find-PackageDialog $Package $ProfileId 'Gỡ cài đặt'
    } until($dialog -or [datetime]::UtcNow -ge $deadline)
    if(!$dialog){throw 'No owned uninstall confirmation for the approved CI package'}
    if(![ShellWindowState]::Click($dialog,$Button)){throw "Could not click uninstall confirmation $Button"}
    $deadline=[datetime]::UtcNow.AddSeconds(20)
    while([ShellWindowState]::IsWindow($dialog) -and [datetime]::UtcNow -lt $deadline){Start-Sleep -Milliseconds 200}
    if([ShellWindowState]::IsWindow($dialog)){throw 'Uninstall dialog did not close'}
}
function Assert-RenderedCalculator([IntPtr]$Handle,[string]$Phase,[IntPtr]$FocusHandle=[IntPtr]::Zero) {
    # In embedded mode focus the app-owned host but sample the actual Qt child.
    if($FocusHandle -eq [IntPtr]::Zero){$FocusHandle=$Handle}
    # Capture only the owned fixture's interior in this disposable hosted desktop.
    # A visible HWND and topResumedActivity alone do not prove pixels are rendered.
    $file=Join-Path $env:RUNNER_TEMP ('desktop-calculator-'+$Phase+'.png')
    $guestFrame=Join-Path $env:RUNNER_TEMP ('desktop-calculator-guest-'+$Phase+'.png')
    node scripts/asi/owned-desktop-check.cjs capture $adb $profileId $pkg $guestFrame
    $guestReady=$LASTEXITCODE -eq 0
    [ShellWindowState]::ChildLayout($Handle) | Set-Content -LiteralPath (Join-Path $env:RUNNER_TEMP ('desktop-layout-'+$Phase+'.txt')) -Encoding UTF8
    $captureCounts=[ordered]@{focus=0;geometry=0;hit=0;captured=0}
    $lastCaptureState=''
    for ($attempt=0;$attempt -lt 12;$attempt++) {
        $null=[ShellWindowState]::FocusForCapture($FocusHandle)
        Start-Sleep -Milliseconds 500
        if (![ShellWindowState]::FocusForCapture($FocusHandle)) {
            $captureCounts.focus++
            $lastCaptureState=[ShellWindowState]::DescribeCaptureTarget($Handle,$FocusHandle,0,0)
            continue
        }
        $b=[ShellWindowState]::CaptureBounds($Handle)
        if (!$b -or $b[2] -lt 200 -or $b[3] -lt 300) {$captureCounts.geometry++;continue}
        $x=[int]($b[0]+$b[2]*0.12); $y=[int]($b[1]+$b[3]*0.20)
        $w=[int]($b[2]*0.76); $h=[int]($b[3]*0.70)
        $cx=$x+[int]($w/2);$cy=$y+[int]($h/2)
        if (![ShellWindowState]::OwnsPoint($Handle,$cx,$cy)) {
            $captureCounts.hit++
            $lastCaptureState=[ShellWindowState]::DescribeCaptureTarget($Handle,$FocusHandle,$cx,$cy)
            continue
        }
        $bitmap=[System.Drawing.Bitmap]::new($w,$h)
        $graphics=[System.Drawing.Graphics]::FromImage($bitmap)
        try {
            $graphics.CopyFromScreen($x,$y,0,0,$bitmap.Size)
            $bitmap.Save($file,[System.Drawing.Imaging.ImageFormat]::Png)
            $captureCounts.captured++
            $bright=0; $total=0; $min=255; $max=0
            $colors=[System.Collections.Generic.HashSet[string]]::new()
            for($i=1;$i -le 24;$i++) {
                for($j=1;$j -le 24;$j++) {
                    $pixel=$bitmap.GetPixel([int]($i*$w/25),[int]($j*$h/25))
                    $luma=[int](($pixel.R+$pixel.G+$pixel.B)/3)
                    if($luma -gt 40){$bright++}
                    $total++; $min=[Math]::Min($min,$luma); $max=[Math]::Max($max,$luma)
                    $null=$colors.Add(('{0}-{1}-{2}' -f [int]($pixel.R/32),[int]($pixel.G/32),[int]($pixel.B/32)))
                }
            }
            if($bright -ge [Math]::Ceiling($total*0.05) -and ($max-$min) -ge 35 -and $colors.Count -ge 3) {
                Write-Host "Rendered calculator frame ${Phase}: $bright/$total bright samples, $($colors.Count) color bins"
                if(!$guestReady){throw 'Android guest did not have a healthy foreground Calculator; see guest frame and state evidence'}
                return
            }
        } finally { $graphics.Dispose(); $bitmap.Dispose() }
    }
    Write-Host ("Desktop capture failure ${Phase}: "+($captureCounts|ConvertTo-Json -Compress))
    Write-Host "Desktop capture state: $lastCaptureState"
    if(!$captureCounts.captured){throw "Calculator desktop capture unavailable ($Phase); no pixel result"}
    throw "Calculator window is black, flat or rendered incorrectly ($Phase)"
}
function Save-DesktopPhase([string]$Name) {
    $report.phases += $Name
    $report | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $reportPath -Encoding UTF8
    Write-Host "Desktop evidence: $Name"
}
try {
    Register-App
    if ($InstallLiveApk) {
        $env:ASI_DESKTOP_RUNTIME_DIR = if ($FreshRuntime) { Join-Path $root 'fresh-sdk' } else { $env:ANDROID_HOME }
        if ($FreshRuntime -and (Test-Path -LiteralPath $env:ASI_DESKTOP_RUNTIME_DIR)) {throw 'Fresh SDK path is not empty'}
        $report.freshRuntime = [bool]$FreshRuntime
        $env:ASI_SHORTCUT_DIR = Join-Path $root 'shortcuts'
        New-Item -ItemType Directory -Path $env:ASI_SHORTCUT_DIR | Out-Null
        $uiText = if ($Fixture -eq 'calculator') {
            @{code='vi'; install='Cài vào Desktop CI'; profile='Hồ sơ'; package='Mã gói'; maximize='Phóng to'; restore='Khôi phục cửa sổ'; minimize='Thu nhỏ'; close='Đóng'}
        } else {
            @{code='en'; install='Install to Desktop CI'; profile='Profile'; package='Package'; maximize='Maximize'; restore='Restore window'; minimize='Minimize'; close='Close'}
        }
        $env:ASI_DESKTOP_LANGUAGE = $uiText.code
        $env:ASI_NATIVE_DISPLAY_DIAGNOSTIC = if($NativeDisplayDiagnostic){'1'}else{'0'}
        $profileId = @'
const store = require('./src/core/store');
const id = store.profiles.create('Desktop CI').id;
store.profiles.activate(id);
store.ensureDirs();
store.saveSettings({runtime:{dir:process.env.ASI_DESKTOP_RUNTIME_DIR}, uiLocale:process.env.ASI_DESKTOP_LANGUAGE, engine:{prewarm:false},
                    shortcutDir:process.env.ASI_SHORTCUT_DIR, createShortcutOnInstall:true, createStartMenuShortcut:false});
if(process.env.ASI_NATIVE_DISPLAY_DIAGNOSTIC==='1')store.saveSettings({display:{windowEmbed:false}});
else if(store.getSettings().display.windowEmbed!==true)throw Error('Expected unmodified hosted display default');
console.log(id);
'@ | node
        if ($LASTEXITCODE -ne 0 -or $profileId -notmatch '^p_[a-f0-9]{16}$') {throw 'Expected a new owned Profile'}
        $inputApk = @{
            api = @{package='io.appium.android.apis'; file='api.apk'; title='API Demos'; hash='a9eecf37b26cd084855c530db81c2bb1b91f4c1b095a04f47aa7c20e2791f686'}
            calculator = @{package='org.fossify.math'; file='calculator.apk'; title='Fossify Calculator'; hash='7c5443c22d6d62c67dfe80df33ea9161ff0fa440f92590bcb45d7008b57613ed'}
        }[$Fixture]
        $src = Join-Path $env:RUNNER_TEMP ('guest-fixtures/' + $inputApk.file)
        if ((Get-FileHash $src -Algorithm SHA256).Hash -ne $inputApk.hash) {throw 'Unexpected fixture APK'}
        $pkg = $inputApk.package
        $report.profile = $profileId
        $report.package = $pkg
        $report.language = $uiText.code
        $report.displayMode=if($NativeDisplayDiagnostic){'native-diagnostic'}else{'hosted-default'}
        $expectedAttach=if($NativeDisplayDiagnostic){'detached=true'}else{'embed=true'}
        $report.sha256 = $inputApk.hash
        Save-DesktopPhase 'Verified signed fixture digest and created isolated Profile'
        Open-Apk ($inputApk.title + ' from Explorer.apk') $src $pkg $profileId $uiText.install $uiText.profile $uiText.package
        Save-DesktopPhase 'Approved package, SHA-256 and Profile in native Windows dialog'
        $log = Join-Path $env:APPDATA 'apkstart-international/logs/app.log'
        $deadline = [datetime]::UtcNow.AddMinutes($(if ($FreshRuntime) { 65 } else { 18 }))
        $firstBootAnrCaptured = $false
        do {
            Start-Sleep -Seconds 3
            if (Test-Path -LiteralPath $log) {
                # Preserve evidence while the failing guest still exists. A
                # successful shutdown followed by a lock failure otherwise loses ANR details.
                if ($FreshRuntime -and $Fixture -eq 'calculator' -and !$firstBootAnrCaptured -and
                    (Select-String -LiteralPath $log -SimpleMatch 'Android System UI' -Quiet) -and
                    (Select-String -LiteralPath $log -Pattern 'ANR observed|not responding; waiting for recovery' -Quiet)) {
                    $firstBootAnrCaptured = $true
                    try {
                        $env:ANDROID_ADB_SERVER_PORT='5044'
                        $diagnosticAdb=Join-Path $env:ASI_DESKTOP_RUNTIME_DIR 'platform-tools/adb.exe'
                        if(Test-Path -LiteralPath $diagnosticAdb -PathType Leaf){
                            node scripts/asi/owned-desktop-check.cjs diagnostic $diagnosticAdb $profileId $pkg (Join-Path $env:RUNNER_TEMP 'desktop-calculator-guest-firstboot.png')
                            if($LASTEXITCODE -ne 0){Write-Warning 'First boot ANR evidence unavailable'}
                        }
                    }catch{Write-Warning ('First boot ANR diagnostic: '+$_.Exception.Message)}
                }
                $failure = Select-String -LiteralPath $log -SimpleMatch 'APK installation failed:' | Select-Object -Last 1
                if ($failure) {throw $failure.Line}
            }
            $links = @(Get-ChildItem -LiteralPath $env:ASI_SHORTCUT_DIR -Filter '*.lnk')
        } until ($links.Count -or [datetime]::UtcNow -gt $deadline)
        if ($links.Count -ne 1) {throw 'Packaged application did not install and create the expected shortcut'}
        $link = (New-Object -ComObject WScript.Shell).CreateShortcut($links[0].FullName)
        if ($link.TargetPath -ne $exe -or $link.Arguments -ne ('--launch='+$pkg+' --profile='+$profileId)) {throw 'Shortcut target or Profile does not match'}
        $owner = Get-Content -Raw (Join-Path $env:APPDATA "apkstart-international/profiles/$profileId/runtime-owner.json") | ConvertFrom-Json
        if ($owner.profileId -ne $profileId -or $owner.serial -notmatch '^emulator-\d+$') {throw 'Unknown emulator owner'}
        $env:ANDROID_ADB_SERVER_PORT = '5044'
        $adb = Join-Path $env:ASI_DESKTOP_RUNTIME_DIR 'platform-tools/adb.exe'
        $installed = & $adb -s $owner.serial shell pm path $pkg
        if ($LASTEXITCODE -ne 0 -or $installed -notmatch 'package:/.*base.apk') {throw 'Installed package file not found'}
        Save-DesktopPhase 'Verified installed package and Profile-qualified shortcut target'
        if ($FreshRuntime) {
            foreach ($component in @('adb','emulator','system-image')) {
                if (!(Select-String -LiteralPath $log -SimpleMatch ('Runtime setup stage: '+$component) -Quiet)) {throw "No acquisition evidence for $component"}
            }
            foreach ($file in @('platform-tools/adb.exe','emulator/emulator.exe','system-images/android-34/google_apis_playstore/x86_64/system.img')) {
                if (!(Test-Path -LiteralPath (Join-Path $env:ASI_DESKTOP_RUNTIME_DIR $file) -PathType Leaf)) {throw "Fresh SDK missing $file"}
            }
            Save-DesktopPhase 'Acquired fresh Android SDK components through application provisioning'
            $deadline = [datetime]::UtcNow.AddMinutes(5)
            do {
                Start-Sleep -Seconds 2
                $autoOpened = Select-String -LiteralPath $log -SimpleMatch "launch ok $pkg $expectedAttach" -Quiet
            } until ($autoOpened -or [datetime]::UtcNow -gt $deadline)
            if (!$autoOpened) {throw 'Approved APK did not open automatically before clicking the shortcut'}
            $foreground = & $adb -s $owner.serial shell dumpsys activity activities | Select-String ('topResumedActivity.*' + [regex]::Escape($pkg) + '/')
            if ($LASTEXITCODE -ne 0 -or !$foreground) {throw 'Automatically opened APK did not reach foreground'}
            Save-DesktopPhase 'Verified automatic launch after approved installation, before opening any shortcut'
        }
        $label = node -e "const a=require('./src/core/store').getApp(process.argv[1]); if(!a)process.exit(1); console.log(a.label || a.package)" $pkg
        if ($LASTEXITCODE -ne 0 -or !($label -is [string]) -or !$label.Trim()) {throw 'Missing desktop app label in this Profile'}
        $logBefore = @(Get-Content -LiteralPath $log -Encoding UTF8).Count
        $openLink = New-Object Diagnostics.ProcessStartInfo
        $openLink.FileName = $links[0].FullName
        $openLink.UseShellExecute = $true
        $null = [Diagnostics.Process]::Start($openLink)
        $deadline = [datetime]::UtcNow.AddMinutes(5)
        do {
            Start-Sleep -Seconds 2
            $newLog = @(Get-Content -LiteralPath $log -Encoding UTF8 | Select-Object -Skip $logBefore)
            $attached = $newLog | Select-String -SimpleMatch "launch ok $pkg $expectedAttach" -Quiet
            $received = $newLog | Select-String -SimpleMatch "Received shortcut for $pkg in Profile $profileId" -Quiet
        } until (($received -and $attached) -or [datetime]::UtcNow -gt $deadline)
        if (!$received -or !$attached) {throw "Shortcut received=$([bool]$received), desktop display attached=$([bool]$attached)"}
        $windows = @(Get-TestAppWindows $label)
        if (!$windows.Count) {throw 'No visible owned Android app window in the expected display mode'}
        if ($windows.Count -ne 1) {throw 'App window title matched multiple owned windows'}
        $report.windowTitle = $label
        Save-DesktopPhase 'Opened original shortcut and observed the visible app window'
        $handle = $windows[0]
        if ($FreshRuntime -and $Fixture -eq 'calculator') {
            Assert-TestCalculator $handle 'initial' $label
            Save-DesktopPhase 'Verified non-black calculator content before window state changes'
        }
        if($NativeDisplayDiagnostic){
        Invoke-NativeControl $handle $label 0xF030
        try {
            Assert-WindowState $handle $false $true
        } catch {
            $maximizeFailure=$_
            try {Trace-FailedNativeMaximize $handle $label}
            catch {Write-Warning ('Native maximize diagnostic failed: '+$_.Exception.Message)}
            # Keep the native release gate red. Exercise the application's own
            # display-mode handoff rather than reparenting its HWND externally.
            if($FreshRuntime -and $Fixture -eq 'calculator'){
                try {
                    . (Join-Path $PSScriptRoot 'native-host-probe.ps1')
                    Invoke-OwnedNativeHostProbe $handle $label
                } catch {Write-Warning ('Native host experiment failed: '+$_.Exception.Message)}
            }
            throw $maximizeFailure
        }
        Invoke-NativeControl $handle $label 0xF120
        Assert-WindowState $handle $false $false
        Invoke-NativeControl $handle $label 0xF020
        Assert-WindowState $handle $true $false
        # Bring back the minimized window just as Windows does from its taskbar.
        $null = [ShellWindowState]::ShowWindowAsync($handle,9)
        Assert-WindowState $handle $false $false
        Save-DesktopPhase 'Verified maximize, restore and minimize with native window system commands'
        }else{
            $beforeSurface=Get-OwnedHostedSurface $handle $label
            $before=[ShellWindowState]::CaptureBounds($beforeSurface)
            if(!$before){throw 'Missing initial hosted Qt bounds'}
            Invoke-HostedControl $handle $label $uiText.maximize
            Assert-WindowState $handle $false $true
            Start-Sleep -Seconds 2
            $afterSurface=Get-OwnedHostedSurface $handle $label
            $after=[ShellWindowState]::CaptureBounds($afterSurface)
            if(!$after -or ($after[2]*$after[3]) -le ($before[2]*$before[3]*1.10)){throw 'Host maximize did not enlarge the actual Qt window'}
            if($Fixture -eq 'calculator'){Assert-TestCalculator $handle 'maximized' $label}
            Invoke-HostedControl $handle $label $uiText.restore
            Assert-WindowState $handle $false $false
            Invoke-HostedControl $handle $label $uiText.minimize
            Assert-WindowState $handle $true $false
            if(![ShellWindowState]::IsWindow($handle)){throw 'Minimized host lost its window'}
            $null=[ShellWindowState]::ShowWindowAsync($handle,9)
            Assert-WindowState $handle $false $false
            if($Fixture -eq 'calculator'){Assert-TestCalculator $handle 'restored' $label}
            Save-DesktopPhase 'Verified maximize, restore and minimize with app-owned window buttons and taskbar restore'
            Save-DesktopPhase 'Verified owned Qt content grows on maximize and renders after restore'
        }
        $activity = & $adb -s $owner.serial shell dumpsys activity activities | Select-String ('topResumedActivity.*' + [regex]::Escape($pkg) + '/')
        if ($LASTEXITCODE -ne 0 -or !$activity) {throw "$pkg did not reach the foreground"}
        $report.activity = @($activity)[0].Line.Trim()
        Save-DesktopPhase 'Observed installed Android Activity in the foreground'
        if ($FreshRuntime -and $Fixture -eq 'calculator') {
            Assert-TestCalculator $handle 'open' $label
            Save-DesktopPhase 'Verified non-black calculator desktop content after launch'
        }
        if ($FreshRuntime) {
            if($NativeDisplayDiagnostic){Invoke-NativeControl $handle $label 0xF060}
            else{Invoke-HostedControl $handle $label $uiText.close}
            $deadline=[datetime]::UtcNow.AddSeconds(45)
            do {
                Start-Sleep -Milliseconds 500
                $closed=![ShellWindowState]::IsWindow($handle)
            } until ($closed -or [datetime]::UtcNow -gt $deadline)
            if (!$closed) {throw 'The Android app window did not close'}
            Start-Sleep -Seconds 8
            $logBefore=@(Get-Content -LiteralPath $log -Encoding UTF8).Count
            $null=[Diagnostics.Process]::Start($openLink)
            $deadline=[datetime]::UtcNow.AddMinutes(5)
            do {
                Start-Sleep -Seconds 2
                $newLog=@(Get-Content -LiteralPath $log -Encoding UTF8 | Select-Object -Skip $logBefore)
                $received=$newLog | Select-String -SimpleMatch "Received shortcut for $pkg in Profile $profileId" -Quiet
                $attached=$newLog | Select-String -SimpleMatch "launch ok $pkg $expectedAttach" -Quiet
            } until (($received -and $attached) -or [datetime]::UtcNow -gt $deadline)
            if (!$received -or !$attached) {throw 'Closed app did not reopen through its Profile-qualified shortcut'}
            $reopened=@(Get-TestAppWindows $label)
            if ($reopened.Count -ne 1) {throw 'Expected one visible reopened app window'}
            $after=Get-Content -Raw (Join-Path $env:APPDATA "apkstart-international/profiles/$profileId/runtime-owner.json") | ConvertFrom-Json
            if ($after.profileId -ne $profileId -or $after.serial -notmatch '^emulator-\d+$') {throw 'Reopen lost Profile ownership'}
            $activity=& $adb -s $after.serial shell dumpsys activity activities | Select-String ('topResumedActivity.*'+[regex]::Escape($pkg)+'/')
            if ($LASTEXITCODE -ne 0 -or !$activity) {throw 'Reopened app is not in the foreground'}
            Save-DesktopPhase 'Closed and reopened the installed Android app from the original shortcut'
            if($Fixture -eq 'calculator') {
                Assert-TestCalculator $reopened[0] 'reopen' $label
                Save-DesktopPhase 'Verified non-black calculator desktop content after reopen'
            }
            node scripts/asi/live-package-recovery.cjs $adb $profileId $pkg $src $inputApk.hash
            if ($LASTEXITCODE -ne 0) {throw 'Live package recovery regression failed'}
            Save-DesktopPhase 'Verified absent and delayed package paths with real APK digest checks'
            if($Fixture -eq 'calculator'){
                # Exercise the actual packaged UI with a single isolated, signed
                # fixture. Cancellation must retain the app and its cached APK.
                # Exercise removal while the app is running, without stopping
                # or replacing its owned guest before checking the package.
                $null=Start-Process -FilePath $exe -PassThru
                $deadline=[datetime]::UtcNow.AddSeconds(40)
                do{
                    Start-Sleep -Milliseconds 500
                    [int[]]$owned=@(Get-Process -Name ([IO.Path]::GetFileNameWithoutExtension($exe)) -ErrorAction SilentlyContinue | Where-Object {$_.Path -eq $exe} | ForEach-Object {$_.Id})
                    $managers=@([ShellWindowState]::VisibleWindows($owned,$null,'ApkStart International'))
                }until($managers.Count -eq 1 -or [datetime]::UtcNow -ge $deadline)
                if($managers.Count -ne 1){throw 'Could not find the packaged management window'}
                node scripts/asi/owned-desktop-check.cjs present $adb $profileId $pkg $inputApk.hash
                if($LASTEXITCODE -ne 0){throw 'Fixture was not present before uninstall'}
                $cached=node -e "const a=require('./src/core/store').getApp(process.argv[1]);if(!a?.apkPath)process.exit(1);console.log(a.apkPath)" $pkg
                if($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $cached -PathType Leaf)){throw 'No cached fixture before uninstall'}
                Invoke-FixtureUninstall $managers[0] $label $pkg $profileId 'Hủy'
                node scripts/asi/owned-desktop-check.cjs present $adb $profileId $pkg $inputApk.hash
                if($LASTEXITCODE -ne 0){throw 'Cancelling uninstall did not preserve the fixture'}
                Save-DesktopPhase 'Cancelled real uninstall through localized UI and retained package and cache'
                Invoke-FixtureUninstall $managers[0] $label $pkg $profileId 'Gỡ cài đặt'
                $deadline=[datetime]::UtcNow.AddSeconds(120)
                do {
                    Start-Sleep -Seconds 2
                    node -e "if(require('./src/core/store').getApp(process.argv[1]))process.exit(1)" $pkg
                    $removed=$LASTEXITCODE -eq 0
                }until($removed -or [datetime]::UtcNow -ge $deadline)
                if(!$removed){throw 'Uninstall did not update the owned Profile catalog'}
                node scripts/asi/owned-desktop-check.cjs absent $adb $profileId $pkg
                if($LASTEXITCODE -ne 0){throw 'Guest package still exists after UI uninstall'}
                if((Get-FileHash -LiteralPath $cached -Algorithm SHA256).Hash -ne $inputApk.hash -or
                   (Get-FileHash -LiteralPath $src -Algorithm SHA256).Hash -ne $inputApk.hash){throw 'Uninstall changed host APK copies'}
                Save-DesktopPhase 'Confirmed real uninstall through localized UI, package removed and host APKs retained'
            }
        }
        Write-Output "LIVE_DESKTOP_INSTALL_LAUNCH_OK $profileId $($owner.serial) $($report.activity)"
    } else {
        $approvalApk = Join-Path $root 'approval-fixture.apk'
        node -e "require('node:fs').writeFileSync(process.argv[1],require('./test/lib/make-apk').buildApkBytes({abis:['x86_64']}))" $approvalApk
        if ($LASTEXITCODE -ne 0) {throw 'Could not generate the APK approval fixture'}
        Open-Apk 'APK first launch.apk' $approvalApk 'com.example.test' 'default' 'Cancel'
        Open-Apk 'Ứng dụng thử nghiệm có dấu.apk' $approvalApk 'com.example.test' 'default' 'Cancel'
        foreach ($language in @(
            @{Code='vi'; Button='Hủy'; Profile='Hồ sơ'; Package='Mã gói'},
            @{Code='zh-CN'; Button='取消'; Profile='配置文件'; Package='包名'}
        )) {
            $env:ASI_TEST_LOCALE = $language.Code
            node -e "require('./src/core/store').saveSettings({uiLocale:process.env.ASI_TEST_LOCALE})"
            if ($LASTEXITCODE -ne 0) {throw 'Could not set the disposable UI language'}
            Open-Apk ('APK ' + $language.Code + '.apk') $approvalApk 'com.example.test' 'default' $language.Button $language.Profile $language.Package
        }
    }
    if ($UseInstalledRegistration) {
        Set-Item -LiteralPath $extension -Value ''
        Write-Output 'SETUP_SHELL_APK_APPROVAL_OK'
    } else {
    Unregister-App
    if (Get-Handler) {throw 'Initial empty association was not restored'}
    Set-Item -LiteralPath $extension -Value 'ASI.Test.Previous'
    Register-App
    Unregister-App
    if ((Get-Handler) -ne 'ASI.Test.Previous') {throw 'Previous handler was not restored'}
    Register-App
    Set-Item -LiteralPath $extension -Value 'ASI.Test.LaterSelection'
    Unregister-App
    if ((Get-Handler) -ne 'ASI.Test.LaterSelection') {throw 'A subsequent handler choice was overwritten'}
    Write-Output 'SHELL_HANDLER_PRESERVATION_OK'
    }
    if ($InstallLiveApk) {
        $report.complete = $true
        Save-DesktopPhase 'Verified Windows file association restoration'
    }
} catch {
    if ($InstallLiveApk) {
        $report.error = $_.Exception.Message
        $report | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $reportPath -Encoding UTF8
        # Capture the owned disposable Android guest before cleanup, even if
        # install or launch failed before the normal pixel checkpoint.
        if($FreshRuntime -and $Fixture -eq 'calculator' -and $profileId -match '^p_[a-f0-9]{16}$'){
            try {
                $env:ANDROID_ADB_SERVER_PORT='5044'
                $failureAdb=Join-Path $env:ASI_DESKTOP_RUNTIME_DIR 'platform-tools/adb.exe'
                if(Test-Path -LiteralPath $failureAdb -PathType Leaf){
                    node scripts/asi/owned-desktop-check.cjs diagnostic $failureAdb $profileId 'org.fossify.math' (Join-Path $env:RUNNER_TEMP 'desktop-calculator-guest-failure.png')
                    if($LASTEXITCODE -ne 0){Write-Warning 'Owned failure diagnostics unavailable'}
                }
            }catch{Write-Warning ('Guest failure diagnostic: '+$_.Exception.Message)}
        }
    }
    $logs = Join-Path $env:APPDATA 'apkstart-international/logs'
    foreach ($name in @('app.log','emulator.log')) {
        if (Test-Path (Join-Path $logs $name)) {Get-Content (Join-Path $logs $name) -Encoding UTF8 -Tail 80 | Write-Host}
    }
    throw
} finally {
    if ((Get-Handler) -eq 'ApkStartInternational.apk') {if ($UseInstalledRegistration) {Set-Item -LiteralPath $extension -Value ''} else {Unregister-App}}
    if ((Get-Handler) -in @('ASI.Test.Previous','ASI.Test.LaterSelection')) {Set-Item -LiteralPath $extension -Value ''}
    Get-Process -Name ([IO.Path]::GetFileNameWithoutExtension($exe)) -ErrorAction SilentlyContinue |
        Where-Object { $_.Path -eq $exe } | Stop-Process -Force
}
