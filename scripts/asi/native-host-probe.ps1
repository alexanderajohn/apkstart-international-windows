# Architecture experiment, only in the disposable hosted desktop after the
# existing native-Qt maximize assertion failed. Not shipped in the application.
function Invoke-OwnedNativeHostProbe([IntPtr]$Child,[string]$Label) {
    if ($env:GITHUB_ACTIONS -ne 'true' -or $env:ASI_RUNNER_KIND -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') {
        throw 'Native host experiment requires a disposable hosted Windows runner'
    }
    if (@(Get-NativeAppWindows $Label) -notcontains $Child -or ![ShellWindowState]::RespondsToMessage($Child)) {
        throw 'Native host experiment cannot verify the responsive owned Qt window'
    }
    # The host is a real native top-level window, without a Chromium overlay.
    # Qt retains its own rendering and input. Its parent, styles and bounds
    # must be restored before the probe closes. No emulator DLL modification.
    Add-Type -AssemblyName System.Windows.Forms,System.Drawing
    Add-Type -ReferencedAssemblies System.Windows.Forms.dll,System.Drawing.dll -TypeDefinition @'
using System;
using System.Drawing;
using System.Windows.Forms;
using System.Runtime.InteropServices;
public sealed class AsiNativeHostProbe : IDisposable {
  [StructLayout(LayoutKind.Sequential)] struct R {public int L,T,Rt,B;}
  [StructLayout(LayoutKind.Sequential)] struct P {public int X,Y;}
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetParent(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h,uint flags);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h,out R r);
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h,out R r);
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h,ref P p);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h,int index);
  [DllImport("user32.dll",SetLastError=true)] static extern int SetWindowLong(IntPtr h,int index,int value);
  [DllImport("user32.dll",SetLastError=true)] static extern IntPtr SetParent(IntPtr h,IntPtr parent);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h,int command);
  [DllImport("user32.dll",SetLastError=true)] static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int height,uint flags);
  const int Style=-16,ExStyle=-20;
  const uint ChildFlag=0x40000000u,PopupFlag=0x80000000u,Caption=0x00c00000u,
    Frame=0x00040000u,SysMenu=0x00080000u,MinMax=0x00030000u;
  const uint NoActivate=0x0010u,FrameChanged=0x0020u,Show=0x0040u,NoZOrder=0x0004u;
  readonly IntPtr child;
  readonly uint pid;
  readonly R original;
  readonly int style,exstyle;
  readonly double ratio;
  readonly Form form;
  bool attached,changed;
  int previousWidth,previousHeight;
  public IntPtr Handle {get{return form.Handle;}}
  bool SameChild() {
    uint actual;return IsWindow(child)&&GetWindowThreadProcessId(child,out actual)!=0&&actual==pid;
  }
  public AsiNativeHostProbe(IntPtr h) {
    child=h;
    uint owner;
    if(!IsWindow(h)||GetParent(h)!=IntPtr.Zero||GetAncestor(h,2)!=h||
        GetWindowThreadProcessId(h,out owner)==0||owner==0)throw new InvalidOperationException("Not an unowned top-level Qt window");
    pid=owner;
    R bounds,client;
    if(!GetWindowRect(h,out bounds)||!GetClientRect(h,out client)||
       bounds.Rt<=bounds.L||bounds.B<=bounds.T||client.Rt<=0||client.B<=0)
       throw new InvalidOperationException("Invalid original Qt geometry");
    original=bounds;style=GetWindowLong(h,Style);exstyle=GetWindowLong(h,ExStyle);
    ratio=(double)client.Rt/client.B;
    form=new Form();
    form.Text="ApkStart native host experiment";
    form.StartPosition=FormStartPosition.Manual;
    form.AutoScaleMode=AutoScaleMode.None;
    form.FormBorderStyle=FormBorderStyle.Sizable;
    form.MaximizeBox=true;form.MinimizeBox=true;form.ShowInTaskbar=true;
    form.BackColor=Color.FromArgb(18,18,18);
    form.ClientSize=new Size(Math.Max(260,client.Rt),Math.Max(420,client.B));
    form.Location=new Point(bounds.L,bounds.T);
    form.FormClosing+=delegate(object sender,FormClosingEventArgs args){if(attached)args.Cancel=true;};
    try {
      form.Show();
      if(!SameChild()||GetParent(child)!=IntPtr.Zero)throw new InvalidOperationException("Qt ownership changed before attach");
      ShowWindow(child,0);
      changed=true;
      uint desired=(unchecked((uint)style)&~(PopupFlag|Caption|Frame|SysMenu|MinMax))|ChildFlag|0x04000000u;
      SetWindowLong(child,Style,unchecked((int)desired));
      SetWindowLong(child,ExStyle,exstyle&~(0x00040000|0x00000080));
      SetParent(child,form.Handle);
      attached=GetParent(child)==form.Handle;
      if(!attached||GetAncestor(child,2)!=form.Handle||
         (unchecked((uint)GetWindowLong(child,Style))&ChildFlag)==0)
         throw new InvalidOperationException("SetParent did not attach the owned Qt surface");
      Pump();
    } catch {Dispose();throw;}
  }
  public bool OwnsSurface() {
    return attached&&SameChild()&&GetParent(child)==form.Handle&&GetAncestor(child,2)==form.Handle;
  }
  public void Pump() {
    Application.DoEvents();
    if(!OwnsSurface())throw new InvalidOperationException("Prototype lost its Qt child");
    if(form.WindowState==FormWindowState.Minimized)return;
    R r;
    if(!GetClientRect(form.Handle,out r)||r.Rt<=0||r.B<=0)return;
    int w=Math.Max(1,Math.Min(r.Rt,(int)Math.Floor(r.B*ratio)));
    int h=Math.Max(1,Math.Min(r.B,(int)Math.Floor(w/ratio)));
    // No periodic FRAMECHANGED or resize storm: only update when the
    // actual host client area changes. Preserve the same live surface.
    if(r.Rt!=previousWidth||r.B!=previousHeight){
      uint flags=NoActivate|Show|NoZOrder;
      if(previousWidth==0)flags|=FrameChanged;
      if(!SetWindowPos(child,IntPtr.Zero,(r.Rt-w)/2,(r.B-h)/2,w,h,flags))
        throw new InvalidOperationException("Could not fit the native Qt surface");
      previousWidth=r.Rt;previousHeight=r.B;
    }
    Application.DoEvents();
  }
  public bool FitsInHost() {
    if(!OwnsSurface())return false;
    R c,r; P o=new P();
    if(!GetClientRect(form.Handle,out c)||!GetWindowRect(child,out r)||!ClientToScreen(form.Handle,ref o))return false;
    return r.Rt>r.L&&r.B>r.T&&r.L>=o.X-2&&r.T>=o.Y-2&&r.Rt<=o.X+c.Rt+2&&r.B<=o.Y+c.B+2;
  }
  public void Dispose() {
    // Never destroy the host while it still parents a live foreign surface.
    // A changed handle or unknown parent is not permission to modify it.
    if(changed&&SameChild()) {
      IntPtr parent=GetParent(child);
      if(parent!=IntPtr.Zero&&parent!=form.Handle)throw new InvalidOperationException("Qt parent changed; refusing prototype cleanup");
      ShowWindow(child,0);
      if(parent==form.Handle)SetParent(child,IntPtr.Zero);
      if(GetParent(child)==form.Handle)throw new InvalidOperationException("Cannot safely detach Qt surface");
      attached=false;
      SetWindowLong(child,Style,style);
      SetWindowLong(child,ExStyle,exstyle);
      if(!SetWindowPos(child,IntPtr.Zero,original.L,original.T,original.Rt-original.L,original.B-original.T,FrameChanged|Show|NoZOrder))
        throw new InvalidOperationException("Could not restore Qt surface geometry");
    }
    if(IsWindow(child)&&GetParent(child)==form.Handle)throw new InvalidOperationException("Refusing to destroy a host with a live child");
    attached=false;
    form.Close();form.Dispose();
    Application.DoEvents();
  }
}
'@
    $hostProbe=$null
    try {
        $hostProbe=[AsiNativeHostProbe]::new($Child)
        $hostHandle=$hostProbe.Handle
        function Assert-ProbeState([bool]$Min,[bool]$Max) {
            $end=[datetime]::UtcNow.AddSeconds(10)
            do {
                $hostProbe.Pump()
                if([ShellWindowState]::IsIconic($hostHandle) -eq $Min -and [ShellWindowState]::IsZoomed($hostHandle) -eq $Max) {
                    if(!$hostProbe.OwnsSurface()){throw 'Prototype lost the original Qt surface'}
                    if(!$Min){
                        for($i=0;$i -lt 4;$i++){$hostProbe.Pump();Start-Sleep -Milliseconds 150}
                        if(!$hostProbe.FitsInHost()){throw 'Qt surface is clipped outside the host'}
                    }
                    return
                }
                Start-Sleep -Milliseconds 100
            }while([datetime]::UtcNow -lt $end)
            throw "Prototype native window state failed: minimized=$Min maximized=$Max"
        }
        Assert-ProbeState $false $false
        $before=[ShellWindowState]::CaptureBounds($Child)
        Assert-RenderedCalculator $Child 'host-probe-initial' $hostHandle
        if(![ShellWindowState]::NativeCommand($hostHandle,0xF030)){throw 'Prototype maximize command not posted'}
        Assert-ProbeState $false $true
        $after=[ShellWindowState]::CaptureBounds($Child)
        if(!$before -or !$after -or ($after[2]*$after[3]) -le ($before[2]*$before[3]*1.10)){throw 'Prototype maximize did not enlarge the real Qt framebuffer'}
        Assert-RenderedCalculator $Child 'host-probe-maximized' $hostHandle
        if(![ShellWindowState]::NativeCommand($hostHandle,0xF120)){throw 'Prototype restore command not posted'}
        Assert-ProbeState $false $false
        if(![ShellWindowState]::NativeCommand($hostHandle,0xF020)){throw 'Prototype minimize command not posted'}
        Assert-ProbeState $true $false
        $null=[ShellWindowState]::ShowWindowAsync($hostHandle,9)
        Assert-ProbeState $false $false
        Assert-RenderedCalculator $Child 'host-probe-restored' $hostHandle
        Write-Host 'NATIVE_HOST_EXPERIMENT_RENDER_AND_CONTROLS_OK (diagnostic only, release gate remains failed)'
    } finally {
        if($hostProbe){$hostProbe.Dispose()}
    }
}
