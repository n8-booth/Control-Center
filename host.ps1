$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)

$audioSrc = @'
using System;
using System.Runtime.InteropServices;
using System.Text;

[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] public class MMDeviceEnumeratorCom { }
[ComImport, Guid("870AF99C-171D-4F9E-AF0D-E63DF40C2BC9")] public class PolicyConfigCom { }

[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IMMDeviceEnumerator {
  void EnumAudioEndpoints(int dataFlow, int stateMask, out IMMDeviceCollection devices);
  void GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice device);
  void GetDevice([MarshalAs(UnmanagedType.LPWStr)] string id, out IMMDevice device);
  void RegisterEndpointNotificationCallback(IntPtr c);
  void UnregisterEndpointNotificationCallback(IntPtr c);
}
[ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IMMDeviceCollection { void GetCount(out int n); void Item(int i, out IMMDevice d); }
[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IMMDevice {
  void Activate(ref Guid iid, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o);
  void OpenPropertyStore(int access, out IPropertyStore ps);
  void GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
  void GetState(out int st);
}
[StructLayout(LayoutKind.Sequential)] public struct PropKey { public Guid fmtid; public int pid; }
[StructLayout(LayoutKind.Explicit, Size = 24)] public struct PropVar { [FieldOffset(0)] public ushort vt; [FieldOffset(8)] public IntPtr p; }
[ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IPropertyStore {
  void GetCount(out int c); void GetAt(int i, out PropKey k); void GetValue(ref PropKey k, out PropVar v);
  void SetValue(ref PropKey k, ref PropVar v); void Commit();
}
[ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IAudioSessionManager2 {
  void GetAudioSessionControl(IntPtr g, int f, out IntPtr c);
  void GetSimpleAudioVolume(IntPtr g, int f, out IntPtr v);
  void GetSessionEnumerator(out IAudioSessionEnumerator e);
  void RegisterSessionNotification(IntPtr n);
  void UnregisterSessionNotification(IntPtr n);
  void RegisterDuckNotification([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr n);
  void UnregisterDuckNotification(IntPtr n);
}
[ComImport, Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IAudioSessionEnumerator { void GetCount(out int n); void GetSession(int i, out IAudioSessionControl2 s); }
[ComImport, Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IAudioSessionControl2 {
  void GetState(out int s);
  void GetDisplayName([MarshalAs(UnmanagedType.LPWStr)] out string n);
  void SetDisplayName([MarshalAs(UnmanagedType.LPWStr)] string n, ref Guid c);
  void GetIconPath([MarshalAs(UnmanagedType.LPWStr)] out string p);
  void SetIconPath([MarshalAs(UnmanagedType.LPWStr)] string p, ref Guid c);
  void GetGroupingParam(out Guid g);
  void SetGroupingParam(ref Guid o, ref Guid c);
  void RegisterAudioSessionNotification(IntPtr n);
  void UnregisterAudioSessionNotification(IntPtr n);
  void GetSessionIdentifier([MarshalAs(UnmanagedType.LPWStr)] out string id);
  void GetSessionInstanceIdentifier([MarshalAs(UnmanagedType.LPWStr)] out string id);
  void GetProcessId(out uint pid);
  [PreserveSig] int IsSystemSoundsSession();
  void SetDuckingPreference([MarshalAs(UnmanagedType.Bool)] bool opt);
}
[ComImport, Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ISimpleAudioVolume {
  void SetMasterVolume(float v, ref Guid c); void GetMasterVolume(out float v);
  void SetMute([MarshalAs(UnmanagedType.Bool)] bool m, ref Guid c); void GetMute([MarshalAs(UnmanagedType.Bool)] out bool m);
}
[ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IAudioEndpointVolume {
  void RegisterControlChangeNotify(IntPtr n); void UnregisterControlChangeNotify(IntPtr n); void GetChannelCount(out int c);
  void SetMasterVolumeLevel(float l, ref Guid c); void SetMasterVolumeLevelScalar(float l, ref Guid c);
  void GetMasterVolumeLevel(out float l); void GetMasterVolumeLevelScalar(out float l);
  void SetChannelVolumeLevel(int ch, float l, ref Guid c); void SetChannelVolumeLevelScalar(int ch, float l, ref Guid c);
  void GetChannelVolumeLevel(int ch, out float l); void GetChannelVolumeLevelScalar(int ch, out float l);
  void SetMute([MarshalAs(UnmanagedType.Bool)] bool m, ref Guid c); void GetMute([MarshalAs(UnmanagedType.Bool)] out bool m);
}
[ComImport, Guid("F8679F50-850A-41CF-9C72-430F290290C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IPolicyConfig {
  void GetMixFormat(IntPtr a, IntPtr b); void GetDeviceFormat(IntPtr a, int b, IntPtr c); void ResetDeviceFormat(IntPtr a);
  void SetDeviceFormat(IntPtr a, IntPtr b, IntPtr c); void GetProcessingPeriod(IntPtr a, int b, IntPtr c, IntPtr d);
  void SetProcessingPeriod(IntPtr a, IntPtr b); void GetShareMode(IntPtr a, IntPtr b); void SetShareMode(IntPtr a, IntPtr b);
  void GetPropertyValue(IntPtr a, int b, IntPtr c, IntPtr d); void SetPropertyValue(IntPtr a, int b, IntPtr c, IntPtr d);
  void SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, int role); void SetEndpointVisibility(IntPtr a, int b);
}

public static class AudioHelper {
  [DllImport("ole32.dll")] static extern int PropVariantClear(ref PropVar pv);
  static IMMDeviceEnumerator En() { return (IMMDeviceEnumerator)(new MMDeviceEnumeratorCom()); }
  static string Name(IMMDevice d) {
    try {
      IPropertyStore ps; d.OpenPropertyStore(0, out ps);
      PropKey k = new PropKey(); k.fmtid = new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"); k.pid = 14;
      PropVar v; ps.GetValue(ref k, out v);
      string s = (v.vt == 31) ? Marshal.PtrToStringUni(v.p) : "";
      PropVariantClear(ref v);
      return s;
    } catch { return ""; }
  }
  public static string Devices() {
    StringBuilder sb = new StringBuilder();
    for (int flow = 0; flow < 2; flow++) {
      IMMDeviceCollection c; En().EnumAudioEndpoints(flow, 1, out c);
      int n; c.GetCount(out n);
      string defId = "";
      try { IMMDevice def; En().GetDefaultAudioEndpoint(flow, 1, out def); def.GetId(out defId); } catch { }
      for (int i = 0; i < n; i++) {
        IMMDevice d; c.Item(i, out d); string id; d.GetId(out id);
        sb.Append(flow).Append('\t').Append(id).Append('\t').Append(Name(d)).Append('\t').Append(id == defId ? 1 : 0).Append('\n');
      }
    }
    return sb.ToString();
  }
  static IAudioSessionEnumerator Sess() {
    IMMDevice d; En().GetDefaultAudioEndpoint(0, 1, out d);
    Guid iid = new Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"); object o;
    d.Activate(ref iid, 23, IntPtr.Zero, out o);
    IAudioSessionEnumerator e; ((IAudioSessionManager2)o).GetSessionEnumerator(out e);
    return e;
  }
  public static string Sessions() {
    IAudioSessionEnumerator e = Sess(); int n; e.GetCount(out n);
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < n; i++) {
      IAudioSessionControl2 c; e.GetSession(i, out c);
      int st; c.GetState(out st); if (st == 2) continue;
      uint pid; c.GetProcessId(out pid);
      bool sys = c.IsSystemSoundsSession() == 0;
      ISimpleAudioVolume sv = (ISimpleAudioVolume)c; float vol; bool mute;
      sv.GetMasterVolume(out vol); sv.GetMute(out mute);
      sb.Append(pid).Append('\t').Append(sys ? 1 : 0).Append('\t').Append((int)Math.Round(vol * 100)).Append('\t').Append(mute ? 1 : 0).Append('\n');
    }
    return sb.ToString();
  }
  public static void SetSession(uint target, float vol, int mute) {
    IAudioSessionEnumerator e = Sess(); int n; e.GetCount(out n);
    for (int i = 0; i < n; i++) {
      IAudioSessionControl2 c; e.GetSession(i, out c);
      uint pid; c.GetProcessId(out pid);
      if (pid != target) continue;
      ISimpleAudioVolume sv = (ISimpleAudioVolume)c; Guid g = Guid.Empty;
      if (vol >= 0) sv.SetMasterVolume(vol, ref g);
      if (mute >= 0) sv.SetMute(mute == 1, ref g);
    }
  }
  static IAudioEndpointVolume EV(int flow) {
    IMMDevice d; En().GetDefaultAudioEndpoint(flow, 1, out d);
    Guid iid = new Guid("5CDF2C82-841E-4546-9722-0CF74078229A"); object o;
    d.Activate(ref iid, 23, IntPtr.Zero, out o);
    return (IAudioEndpointVolume)o;
  }
  public static string MicGet() {
    IAudioEndpointVolume ev = EV(1); float v; bool m;
    ev.GetMasterVolumeLevelScalar(out v); ev.GetMute(out m);
    return ((int)Math.Round(v * 100)) + "\t" + (m ? 1 : 0);
  }
  public static void MicSet(float v, int mute) {
    IAudioEndpointVolume ev = EV(1); Guid g = Guid.Empty;
    if (v >= 0) ev.SetMasterVolumeLevelScalar(v, ref g);
    if (mute >= 0) ev.SetMute(mute == 1, ref g);
  }
  public static void SetDefault(string id) {
    IPolicyConfig pc = (IPolicyConfig)(new PolicyConfigCom());
    for (int r = 0; r < 3; r++) pc.SetDefaultEndpoint(id, r);
  }
}
'@

$spiSrc = @'
using System;
using System.Runtime.InteropServices;
public static class Spi {
  [DllImport("user32.dll", SetLastError = true)] static extern bool SystemParametersInfo(uint action, uint param, IntPtr data, uint winIni);
  [StructLayout(LayoutKind.Sequential)] struct HC { public uint cb; public uint flags; public IntPtr scheme; }
  static uint GetFlags(uint action, int size) {
    IntPtr p = Marshal.AllocHGlobal(size);
    try {
      for (int i = 0; i < size; i++) Marshal.WriteByte(p, i, 0);
      Marshal.WriteInt32(p, 0, size);
      SystemParametersInfo(action, (uint)size, p, 0);
      return (uint)Marshal.ReadInt32(p, 4);
    } finally { Marshal.FreeHGlobal(p); }
  }
  static void SetFlags(uint action, int size, uint flags) {
    IntPtr p = Marshal.AllocHGlobal(size);
    try {
      for (int i = 0; i < size; i++) Marshal.WriteByte(p, i, 0);
      Marshal.WriteInt32(p, 0, size); Marshal.WriteInt32(p, 4, (int)flags);
      SystemParametersInfo(action, (uint)size, p, 3);
    } finally { Marshal.FreeHGlobal(p); }
  }
  public static bool Contrast() { return (GetFlags(0x42, Marshal.SizeOf(typeof(HC))) & 1) != 0; }
  public static void SetContrast(bool on) { SetFlags(0x43, Marshal.SizeOf(typeof(HC)), on ? 3u : 2u); }
  public static bool Sticky() { return (GetFlags(0x3A, 8) & 1) != 0; }
  public static void SetSticky(bool on) { uint f = GetFlags(0x3A, 8); f = on ? (f | 1u | 2u) : (f & ~1u); SetFlags(0x3B, 8, f); }
}
'@

$audioErr = $null; $spiErr = $null
try { Add-Type -TypeDefinition $audioSrc -Language CSharp } catch { $audioErr = $_.Exception.Message }
try { Add-Type -TypeDefinition $spiSrc -Language CSharp } catch { $spiErr = $_.Exception.Message }

function ProcInfo($procId) {
  try {
    $p = Get-Process -Id $procId -ErrorAction Stop
    $path = $null; $desc = $null
    try { $path = $p.Path } catch { }
    try { $desc = $p.MainModule.FileVersionInfo.FileDescription } catch { }
    if ([string]::IsNullOrWhiteSpace($desc)) { $desc = $p.ProcessName }
    return @{ name = $desc; path = $path }
  } catch { return @{ name = "PID $procId"; path = $null } }
}
function Running($n) { return [bool](Get-Process -Name $n -ErrorAction SilentlyContinue) }
function Toggle($n, $exe, $on) {
  if ($on) { if (-not (Running $n)) { Start-Process $exe } }
  else { Get-Process -Name $n -ErrorAction SilentlyContinue | Stop-Process -Force }
}

function Handle($r) {
  switch ($r.op) {
    'devices' {
      if ($audioErr) { return @{ error = ('audio: ' + $audioErr) } }
      $rows = @()
      foreach ($line in [AudioHelper]::Devices().Split("`n", [StringSplitOptions]::RemoveEmptyEntries)) {
        $f = $line.Split("`t")
        $rows += @{ flow = [int]$f[0]; id = $f[1]; name = $f[2]; def = ($f[3] -eq '1') }
      }
      return @{ data = $rows }
    }
    'sessions' {
      if ($audioErr) { return @{ error = ('audio: ' + $audioErr) } }
      $rows = @(); $seen = @{}
      foreach ($line in [AudioHelper]::Sessions().Split("`n", [StringSplitOptions]::RemoveEmptyEntries)) {
        $f = $line.Split("`t"); $procId = [int]$f[0]; $isSys = ($f[1] -eq '1')
        if ($seen.ContainsKey($procId)) { continue }
        $seen[$procId] = $true
        if ($isSys) { $name = 'System sounds'; $path = $null } else { $i = ProcInfo $procId; $name = $i.name; $path = $i.path }
        $rows += @{ pid = $procId; name = $name; path = $path; vol = [int]$f[2]; mute = ($f[3] -eq '1'); sys = $isSys }
      }
      return @{ data = $rows }
    }
    'setSession' { [AudioHelper]::SetSession([uint32]$r.pid, [single]$r.vol, [int]$r.mute); return @{ ok = $true } }
    'setDefault' { [AudioHelper]::SetDefault([string]$r.id); return @{ ok = $true } }
    'micGet' { $f = [AudioHelper]::MicGet().Split("`t"); return @{ data = @{ vol = [int]$f[0]; mute = ($f[1] -eq '1') } } }
    'micSet' { [AudioHelper]::MicSet([single]$r.vol, [int]$r.mute); return @{ ok = $true } }
    'brGet' {
      try {
        $m = Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness -ErrorAction Stop | Select-Object -First 1
        return @{ data = [int]$m.CurrentBrightness }
      } catch { return @{ data = $null } }
    }
    'brSet' {
      $n = [byte][int]$r.value
      Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods -ErrorAction Stop | ForEach-Object {
        Invoke-CimMethod -InputObject $_ -MethodName WmiSetBrightness -Arguments @{ Timeout = [uint32]1; Brightness = $n } | Out-Null
      }
      return @{ ok = $true }
    }
    'accGet' {
      $o = @{ narrator = (Running 'Narrator'); magnifier = (Running 'Magnify'); osk = (Running 'osk'); captions = (Running 'LiveCaptions'); contrast = $false; sticky = $false; mono = $false }
      if (-not $spiErr) { try { $o.contrast = [Spi]::Contrast(); $o.sticky = [Spi]::Sticky() } catch { } }
      try { $m = Get-ItemProperty -Path 'HKCU:\Software\Microsoft\Multimedia\Audio' -Name AccessibilityMonoMixState -ErrorAction Stop; $o.mono = ($m.AccessibilityMonoMixState -eq 1) } catch { }
      return @{ data = $o }
    }
    'accSet' {
      $on = [bool]$r.on
      switch ($r.key) {
        'narrator' { Toggle 'Narrator' 'narrator.exe' $on }
        'magnifier' { Toggle 'Magnify' 'magnify.exe' $on }
        'osk' { Toggle 'osk' 'osk.exe' $on }
        'captions' { Toggle 'LiveCaptions' 'LiveCaptions.exe' $on }
        'contrast' { if ($spiErr) { return @{ error = $spiErr } }; [Spi]::SetContrast($on) }
        'sticky' { if ($spiErr) { return @{ error = $spiErr } }; [Spi]::SetSticky($on) }
        'mono' {
          $k = 'HKCU:\Software\Microsoft\Multimedia\Audio'
          if (-not (Test-Path $k)) { New-Item -Path $k -Force | Out-Null }
          Set-ItemProperty -Path $k -Name AccessibilityMonoMixState -Value ([int]$on) -Type DWord
        }
        default { return @{ error = 'unknown key' } }
      }
      return @{ ok = $true }
    }
    'procs' {
      $g = @(Get-Process | Group-Object ProcessName | ForEach-Object { @{ name = $_.Name; cpu = [double](($_.Group | Measure-Object CPU -Sum).Sum); ws = [double](($_.Group | Measure-Object WorkingSet64 -Sum).Sum) } })
      return @{ data = $g; cores = [Environment]::ProcessorCount }
    }
    'rebootPending' {
      $x = (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired') -or (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending')
      return @{ data = [bool]$x }
    }
    'uwpIcon' {
      try {
        if (-not $script:pk) { $script:pk = @{}; Get-AppxPackage | ForEach-Object { $script:pk[$_.PackageFamilyName] = $_.InstallLocation } }
        $parts = ([string]$r.id).Split('!'); $loc = $script:pk[$parts[0]]
        if (-not $loc) { return @{ data = $null } }
        $mf = [xml](Get-Content -LiteralPath (Join-Path $loc 'AppxManifest.xml') -Raw)
        $a = @($mf.Package.Applications.Application) | Where-Object { $_.Id -eq $parts[1] } | Select-Object -First 1
        $rel = $a.VisualElements.Square44x44Logo
        if (-not $rel) { return @{ data = $null } }
        $base = Join-Path $loc $rel
        $dir = Split-Path $base; $stem = [IO.Path]::GetFileNameWithoutExtension($base)
        $c = @(Get-ChildItem -LiteralPath $dir -Filter ($stem + '*.png') -ErrorAction Stop | Where-Object { $_.Name -notmatch 'contrast|altform-lightunplated' })
        $pick = $c | Where-Object { $_.Name -match 'targetsize-48' -and $_.Name -notmatch 'altform' } | Select-Object -First 1
        if (-not $pick) { $pick = $c | Where-Object { $_.Name -match 'scale-200' } | Select-Object -First 1 }
        if (-not $pick) { $pick = $c | Select-Object -First 1 }
        if (-not $pick) { return @{ data = $null } }
        return @{ data = ('data:image/png;base64,' + [Convert]::ToBase64String([IO.File]::ReadAllBytes($pick.FullName))) }
      } catch { return @{ data = $null } }
    }
    default { return @{ error = 'unknown op' } }
  }
}

while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  if (-not $line.Trim()) { continue }
  $resp = $null; $req = $null
  try {
    $req = $line | ConvertFrom-Json
    $resp = Handle $req
    if ($null -eq $resp) { $resp = @{} }
  } catch { $resp = @{ error = $_.Exception.Message } }
  try { $resp['id'] = $req.id } catch { }
  [Console]::Out.WriteLine(($resp | ConvertTo-Json -Compress -Depth 6))
  [Console]::Out.Flush()
}
