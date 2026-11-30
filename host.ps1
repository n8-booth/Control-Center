$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)

try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $script:asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
} catch { $script:asTask = $null }
function Await($op, $type) { $m = $script:asTask.MakeGenericMethod($type); $t = $m.Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }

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
  static string KeyOf(IAudioSessionControl2 c) {
    try {
      if (c.IsSystemSoundsSession() == 0) return "*system*";
      uint pid; c.GetProcessId(out pid);
      return System.Diagnostics.Process.GetProcessById((int)pid).ProcessName.ToLowerInvariant();
    } catch { return ""; }
  }
  public static string SessionsGrouped() {
    IAudioSessionEnumerator e = Sess(); int n; e.GetCount(out n);
    System.Collections.Generic.Dictionary<string, string> seen = new System.Collections.Generic.Dictionary<string, string>();
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < n; i++) {
      IAudioSessionControl2 c; e.GetSession(i, out c);
      int st; c.GetState(out st); if (st == 2) continue;
      string key = KeyOf(c); if (key == "" || seen.ContainsKey(key)) continue;
      seen[key] = "1";
      uint pid; c.GetProcessId(out pid);
      ISimpleAudioVolume sv = (ISimpleAudioVolume)c; float vol; bool mute;
      sv.GetMasterVolume(out vol); sv.GetMute(out mute);
      sb.Append(key).Append('\t').Append(pid).Append('\t').Append((int)Math.Round(vol * 100)).Append('\t').Append(mute ? 1 : 0).Append('\n');
    }
    return sb.ToString();
  }
  public static int SetKey(string key, float vol, int mute) {
    IAudioSessionEnumerator e = Sess(); int n; e.GetCount(out n); int hit = 0;
    for (int i = 0; i < n; i++) {
      IAudioSessionControl2 c; e.GetSession(i, out c);
      if (KeyOf(c) != key) continue;
      ISimpleAudioVolume sv = (ISimpleAudioVolume)c; Guid g = Guid.Empty;
      if (vol >= 0) sv.SetMasterVolume(vol, ref g);
      if (mute >= 0) sv.SetMute(mute == 1, ref g);
      hit++;
    }
    return hit;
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
  public static string VolGet() {
    IAudioEndpointVolume ev = EV(0); float v; bool m;
    ev.GetMasterVolumeLevelScalar(out v); ev.GetMute(out m);
    return ((int)Math.Round(v * 100)) + "\t" + (m ? 1 : 0);
  }
  public static void VolSet(float v, int mute) {
    IAudioEndpointVolume ev = EV(0); Guid g = Guid.Empty;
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
  [DllImport("user32.dll")] static extern IntPtr GetDC(IntPtr h);
  [DllImport("user32.dll")] static extern int ReleaseDC(IntPtr h, IntPtr dc);
  [DllImport("gdi32.dll")] static extern bool SetDeviceGammaRamp(IntPtr dc, ushort[] ramp);
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
  public static bool Warm(double r, double g, double b) {
    ushort[] ramp = new ushort[768];
    for (int i = 0; i < 256; i++) { int v = i * 257; ramp[i] = (ushort)(v * r); ramp[256 + i] = (ushort)(v * g); ramp[512 + i] = (ushort)(v * b); }
    IntPtr dc = GetDC(IntPtr.Zero); bool ok = SetDeviceGammaRamp(dc, ramp); ReleaseDC(IntPtr.Zero, dc); return ok;
  }
  public static void Key(byte vk) { keybd_event(vk, 0, 0, UIntPtr.Zero); keybd_event(vk, 0, 2, UIntPtr.Zero); }
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool f);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] static extern void SwitchToThisWindow(IntPtr h, bool alt);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr h);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
  public static IntPtr FindWin(uint pid) {
    IntPtr best = IntPtr.Zero; long ba = -1;
    EnumWindows(delegate(IntPtr h, IntPtr l) {
      uint p; GetWindowThreadProcessId(h, out p);
      if (p != pid || !IsWindowVisible(h)) return true;
      int ex = GetWindowLong(h, -20);
      if ((ex & 0x80) != 0 && (ex & 0x40000) == 0) return true;
      if (GetWindowTextLength(h) == 0) return true;
      RECT r; GetWindowRect(h, out r);
      long a = (long)(r.R - r.L) * (r.B - r.T);
      if (a > ba) { ba = a; best = h; }
      return true;
    }, IntPtr.Zero);
    return best;
  }
  public static bool Focus(IntPtr h) {
    if (h == IntPtr.Zero) return false;
    if (IsIconic(h)) ShowWindow(h, 9);
    uint dummy; uint me = GetCurrentThreadId();
    uint fg = GetWindowThreadProcessId(GetForegroundWindow(), out dummy);
    uint tg = GetWindowThreadProcessId(h, out dummy);
    bool a1 = fg != 0 && fg != me && AttachThreadInput(me, fg, true);
    bool a2 = tg != 0 && tg != me && tg != fg && AttachThreadInput(me, tg, true);
    BringWindowToTop(h);
    SetForegroundWindow(h);
    if (GetForegroundWindow() != h) SwitchToThisWindow(h, true);
    if (a2) AttachThreadInput(me, tg, false);
    if (a1) AttachThreadInput(me, fg, false);
    return GetForegroundWindow() == h;
  }
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int attr, out int val, int size);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint cmd);
  public static string ListWins() {
    System.Text.StringBuilder sb = new System.Text.StringBuilder();
    EnumWindows(delegate(IntPtr h, IntPtr l) {
      if (!IsWindowVisible(h)) return true;
      if (GetWindow(h, 4) != IntPtr.Zero) return true;
      int ex = GetWindowLong(h, -20);
      if ((ex & 0x80) != 0 && (ex & 0x40000) == 0) return true;
      if (GetWindowTextLength(h) == 0) return true;
      int cl = 0; DwmGetWindowAttribute(h, 14, out cl, 4); if (cl != 0) return true;
      RECT r; GetWindowRect(h, out r);
      if (!IsIconic(h) && ((r.R - r.L) < 50 || (r.B - r.T) < 50)) return true;
      uint pid; GetWindowThreadProcessId(h, out pid);
      sb.Append(pid).Append('\n');
      return true;
    }, IntPtr.Zero);
    return sb.ToString();
  }
  [DllImport("Magnification.dll")] static extern bool MagInitialize();
  [DllImport("Magnification.dll")] static extern bool MagUninitialize();
  [DllImport("Magnification.dll")] static extern bool MagSetFullscreenColorEffect(IntPtr effect);
  static bool magOn = false;
  public static bool Night(bool on, float r, float g, float b) {
    try {
      if (!on) { if (magOn) { float[] id = new float[25]; for (int i = 0; i < 5; i++) id[i * 6] = 1f; Mag(id); MagUninitialize(); magOn = false; } return true; }
      if (!magOn) { if (!MagInitialize()) return false; magOn = true; }
      float[] m = new float[25]; m[0] = r; m[6] = g; m[12] = b; m[18] = 1f; m[24] = 1f;
      return Mag(m);
    } catch { return false; }
  }
  static bool Mag(float[] m) {
    IntPtr p = Marshal.AllocHGlobal(100);
    try { Marshal.Copy(m, 0, p, 25); return MagSetFullscreenColorEffect(p); } finally { Marshal.FreeHGlobal(p); }
  }
  public static bool Contrast() { return (GetFlags(0x42, Marshal.SizeOf(typeof(HC))) & 1) != 0; }
  public static void SetContrast(bool on) { SetFlags(0x43, Marshal.SizeOf(typeof(HC)), on ? 3u : 2u); }
  public static bool Sticky() { return (GetFlags(0x3A, 8) & 1) != 0; }
  public static void SetSticky(bool on) { uint f = GetFlags(0x3A, 8); f = on ? (f | 1u | 2u) : (f & ~1u); SetFlags(0x3B, 8, f); }
}
'@

$shSrc = @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
[StructLayout(LayoutKind.Sequential)] public struct SHSIZE { public int cx; public int cy; }
[StructLayout(LayoutKind.Sequential)] public struct SHBITMAP { public int bmType; public int bmWidth; public int bmHeight; public int bmWidthBytes; public ushort bmPlanes; public ushort bmBitsPixel; public IntPtr bmBits; }
[ComImport, Guid("BCC18B79-BA16-442F-80C4-8A59C30C463B"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IShellItemImageFactory { [PreserveSig] int GetImage(SHSIZE size, int flags, out IntPtr hbm); }
public static class ShellIcon {
  [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern int SHCreateItemFromParsingName(string path, IntPtr pbc, ref Guid riid, out IShellItemImageFactory f);
  [DllImport("gdi32.dll")] static extern int GetObject(IntPtr h, int cb, ref SHBITMAP bm);
  [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr h);
  public static string Get(string id, int sz) {
    IShellItemImageFactory f; Guid iid = new Guid("BCC18B79-BA16-442F-80C4-8A59C30C463B");
    if (SHCreateItemFromParsingName("shell:AppsFolder\\" + id, IntPtr.Zero, ref iid, out f) != 0 || f == null) return "";
    IntPtr hb; SHSIZE s = new SHSIZE(); s.cx = sz; s.cy = sz;
    if (f.GetImage(s, 4, out hb) != 0 || hb == IntPtr.Zero) return "";
    try {
      SHBITMAP bm = new SHBITMAP();
      if (GetObject(hb, Marshal.SizeOf(typeof(SHBITMAP)), ref bm) == 0) return "";
      using (Bitmap outB = new Bitmap(bm.bmWidth, bm.bmHeight, PixelFormat.Format32bppArgb)) {
        if (bm.bmBitsPixel == 32 && bm.bmBits != IntPtr.Zero) {
          using (Bitmap pa = new Bitmap(bm.bmWidth, bm.bmHeight, bm.bmWidthBytes, PixelFormat.Format32bppPArgb, bm.bmBits))
          using (Graphics g = Graphics.FromImage(outB)) { g.Clear(Color.Transparent); g.DrawImage(pa, 0, 0, bm.bmWidth, bm.bmHeight); }
        } else {
          using (Bitmap raw = Bitmap.FromHbitmap(hb)) using (Graphics g = Graphics.FromImage(outB)) { g.DrawImage(raw, 0, 0, bm.bmWidth, bm.bmHeight); }
        }
        using (MemoryStream ms = new MemoryStream()) { outB.Save(ms, ImageFormat.Png); return Convert.ToBase64String(ms.ToArray()); }
      }
    } finally { DeleteObject(hb); }
  }
}
'@

$audioErr = $null; $spiErr = $null; $shErr = $null
try { Add-Type -TypeDefinition $audioSrc -Language CSharp } catch { $audioErr = $_.Exception.Message }
try { Add-Type -TypeDefinition $spiSrc -Language CSharp } catch { $spiErr = $_.Exception.Message }
try { Add-Type -TypeDefinition $shSrc -Language CSharp -ReferencedAssemblies System.Drawing } catch { $shErr = $_.Exception.Message }

$script:pinfo = @{}
function ProcInfo($procId) {
  try {
    $p = Get-Process -Id $procId -ErrorAction Stop
    if ($script:pinfo.ContainsKey($p.ProcessName)) { return $script:pinfo[$p.ProcessName] }
    $path = $null; $desc = $null
    try { $path = $p.Path } catch { }
    try { $desc = $p.MainModule.FileVersionInfo.FileDescription } catch { }
    if ([string]::IsNullOrWhiteSpace($desc)) { $desc = $p.ProcessName }
    $script:pinfo[$p.ProcessName] = @{ name = $desc; path = $path }
    return $script:pinfo[$p.ProcessName]
  } catch { return @{ name = "PID $procId"; path = $null } }
}
function Running($n) { return [bool](Get-Process -Name $n -ErrorAction SilentlyContinue) }
function Toggle($n, $exe, $on) {
  if ($on) { if (-not (Running $n)) { Start-Process $exe } }
  else { Get-Process -Name $n -ErrorAction SilentlyContinue | Stop-Process -Force }
}

$script:netPrev = @{}; $script:netT = $null; $script:gpuH = @{}; $script:gpuT = $null; $script:gpuName = $null
$script:bh = $null; $script:bhT = $null; $script:tmp = $null; $script:tmpT = $null; $script:radioOk = $false; $script:smtc = $null

function Radios {
  $null = [Windows.Devices.Radios.Radio,Windows.System.Devices,ContentType=WindowsRuntime]
  $null = [Windows.Devices.Radios.RadioAccessStatus,Windows.System.Devices,ContentType=WindowsRuntime]
  if (-not $script:radioOk) { $null = Await ([Windows.Devices.Radios.Radio]::RequestAccessAsync()) ([Windows.Devices.Radios.RadioAccessStatus]); $script:radioOk = $true }
  return Await ([Windows.Devices.Radios.Radio]::GetRadiosAsync()) ([System.Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]])
}
function SetRadio($kind, $on) {
  $x = @(Radios) | Where-Object { "$($_.Kind)" -eq $kind } | Select-Object -First 1
  if (-not $x) { throw "No $kind radio" }
  $state = 'Off'; if ($on) { $state = 'On' }
  $null = Await ($x.SetStateAsync($state)) ([Windows.Devices.Radios.RadioAccessStatus])
}
function GpuUtil {
  try {
    $now = [DateTime]::UtcNow
    if (-not $script:gpuT -or ($now - $script:gpuT).TotalSeconds -gt 20) {
      $script:gpuT = $now
      $cat = New-Object System.Diagnostics.PerformanceCounterCategory('GPU Engine')
      $names = @($cat.GetInstanceNames() | Where-Object { $_ -like '*engtype_3D*' })
      foreach ($k in @($script:gpuH.Keys)) { if ($names -notcontains $k) { $script:gpuH.Remove($k) } }
      foreach ($n in $names) { if (-not $script:gpuH.ContainsKey($n)) { $c = New-Object System.Diagnostics.PerformanceCounter('GPU Engine', 'Utilization Percentage', $n, $true); [void]$c.NextValue(); $script:gpuH[$n] = $c } }
    }
    $sum = 0.0
    foreach ($c in $script:gpuH.Values) { try { $sum += $c.NextValue() } catch { } }
    return [int][Math]::Min(100, [Math]::Round($sum))
  } catch { return $null }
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
      $rows = @()
      foreach ($line in [AudioHelper]::SessionsGrouped().Split("`n", [StringSplitOptions]::RemoveEmptyEntries)) {
        $f = $line.Split("`t"); $isSys = ($f[0] -eq '*system*')
        if ($isSys) { $name = 'System sounds'; $path = $null } else { $i = ProcInfo ([int]$f[1]); $name = $i.name; $path = $i.path }
        $rows += @{ key = $f[0]; pid = [int]$f[1]; name = $name; path = $path; vol = [int]$f[2]; mute = ($f[3] -eq '1'); sys = $isSys }
      }
      return @{ data = $rows }
    }
    'setSession' { if ($audioErr) { return @{ error = $audioErr } }; $n = [AudioHelper]::SetKey([string]$r.key, [single]$r.vol, [int]$r.mute); return @{ ok = ($n -gt 0); count = $n } }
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
    'shellIcon' {
      if ($shErr) { return @{ error = ('icon: ' + $shErr) } }
      try { $d = [ShellIcon]::Get([string]$r.id, 64); if ($d) { return @{ data = ('data:image/png;base64,' + $d) } } } catch { }
      return @{ data = $null }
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
    'volGet' { $f = [AudioHelper]::VolGet().Split("`t"); return @{ data = @{ vol = [int]$f[0]; mute = ($f[1] -eq '1') } } }
    'volSet' { [AudioHelper]::VolSet([single]$r.vol, [int]$r.mute); return @{ ok = $true } }
    'mediaKey' { if ($spiErr) { return @{ error = $spiErr } }; [Spi]::Key([byte]$r.key); return @{ ok = $true } }
    'focus' { if ($spiErr) { return @{ error = $spiErr } }; $h = [Spi]::FindWin([uint32]$r.pid); if ($h -eq [IntPtr]::Zero) { $q = Get-Process -Id ([int]$r.pid) -ErrorAction Stop; $h = $q.MainWindowHandle }; $ok = [Spi]::Focus($h); return @{ ok = $ok } }
    'wins' {
      if ($spiErr) { return @{ error = $spiErr } }
      $self = [int]$r.self; $seen = @{}; $l = @()
      foreach ($line in [Spi]::ListWins().Split("`n", [StringSplitOptions]::RemoveEmptyEntries)) {
        $wp = [int]$line; if ($wp -eq $self -or $seen.ContainsKey($wp)) { continue }
        $seen[$wp] = $true
        try {
          $q = Get-Process -Id $wp -ErrorAction Stop
          if ($q.ProcessName -in 'TextInputHost','ApplicationFrameHost','Control Centre','electron','SearchHost','StartMenuExperienceHost','ShellExperienceHost','LockApp') { continue }
          $pp = $null; try { $pp = $q.Path } catch { }
          $st = 0; try { $st = $q.StartTime.Ticks } catch { }
          $l += @{ id = $wp; name = $q.ProcessName; path = $pp; st = $st }
        } catch { }
      }
      $l = @($l | Sort-Object { $_.st } | Select-Object -First 14)
      return @{ data = $l }
    }
    'recent' {
      $out = @()
      try {
        $root = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\UserAssist'
        foreach ($g in @(Get-ChildItem $root -ErrorAction Stop)) {
          $ck = $g.OpenSubKey('Count'); if (-not $ck) { continue }
          foreach ($n in $ck.GetValueNames()) {
            $b = $ck.GetValue($n); if ($b -isnot [byte[]] -or $b.Length -lt 68) { continue }
            $ft = [BitConverter]::ToInt64($b, 60); if ($ft -le 0) { continue }
            $dec = New-Object System.Text.StringBuilder
            foreach ($ch in $n.ToCharArray()) {
              if ($ch -ge 'a' -and $ch -le 'z') { [void]$dec.Append([char](((([int]$ch - 97) + 13) % 26) + 97)) }
              elseif ($ch -ge 'A' -and $ch -le 'Z') { [void]$dec.Append([char](((([int]$ch - 65) + 13) % 26) + 65)) }
              else { [void]$dec.Append($ch) }
            }
            $out += @{ n = $dec.ToString(); t = [Math]::Round($ft / 10000 - 11644473600000) }
          }
        }
      } catch { }
      $out = @($out | Sort-Object { $_.t } -Descending | Select-Object -First 60)
      return @{ data = $out }
    }
    'startapps' { $a = @(Get-StartApps | Sort-Object Name | ForEach-Object { @{ Name = $_.Name; AppID = $_.AppID } }); return @{ data = $a } }
    'media' {
      try {
        $null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime]
        $null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties,Windows.Media.Control,ContentType=WindowsRuntime]
        if (-not $script:smtc) { $script:smtc = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]) }
        $s = $script:smtc.GetCurrentSession()
        if ($null -eq $s) { return @{ data = $null } }
        $mp = Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
        $tl = $s.GetTimelineProperties()
        $data = @{ title = $mp.Title; artist = $mp.Artist; status = [string]$s.GetPlaybackInfo().PlaybackStatus; pos = $tl.Position.TotalSeconds; dur = ($tl.EndTime.TotalSeconds - $tl.StartTime.TotalSeconds) }
        try {
          $key = "$($mp.Title)|$($mp.Artist)"
          if ($r.have -ne $key -and $mp.Thumbnail) {
            $null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType,Windows.Storage.Streams,ContentType=WindowsRuntime]
            $st = Await ($mp.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
            $net = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($st)
            $ms = New-Object System.IO.MemoryStream
            $net.CopyTo($ms)
            if ($ms.Length -gt 0 -and $ms.Length -lt 3000000) {
              $ct = $st.ContentType; if (-not $ct) { $ct = 'image/jpeg' }
              $data.art = ('data:' + $ct + ';base64,' + [Convert]::ToBase64String($ms.ToArray()))
            }
            $net.Dispose(); $st.Dispose()
          }
        } catch { }
        return @{ data = $data }
      } catch { return @{ data = $null } }
    }
    'hw' {
      $o = @{}
      try {
        $b = Get-CimInstance Win32_Battery -ErrorAction Stop | Select-Object -First 1
        if ($b) {
          $st = [int]$b.BatteryStatus; $run = [int]$b.EstimatedRunTime; if ($run -gt 100000) { $run = $null }
          $o.bat = @{ pct = [int]$b.EstimatedChargeRemaining; ac = (@(2,3,6,7,8,9,11) -contains $st); charging = (@(6,7,8,9) -contains $st); run = $run }
          if (-not $script:bhT -or ([DateTime]::UtcNow - $script:bhT).TotalMinutes -gt 10) {
            $script:bhT = [DateTime]::UtcNow; $script:bh = $null
            try {
              $full = (Get-CimInstance -Namespace root/WMI -ClassName BatteryFullChargedCapacity -ErrorAction Stop | Select-Object -First 1).FullChargedCapacity
              $des = (Get-CimInstance -Namespace root/WMI -ClassName BatteryStaticData -ErrorAction Stop | Select-Object -First 1).DesignedCapacity
              $cyc = $null; try { $cyc = (Get-CimInstance -Namespace root/WMI -ClassName BatteryCycleCount -ErrorAction Stop | Select-Object -First 1).CycleCount } catch { }
              if ($full -and $des) { $script:bh = @{ health = [Math]::Round($full / $des * 100); cycles = $cyc } }
            } catch { }
          }
          if ($script:bh) { $o.bat.health = $script:bh.health; $o.bat.cycles = $script:bh.cycles }
        }
      } catch { }
      if ($r.full) {
        try {
          $now = [DateTime]::UtcNow; $dt = 0.0; if ($script:netT) { $dt = ($now - $script:netT).TotalSeconds }
          $best = $null; $bd = -1.0; $cur = @{}; $rxm = 0.0; $txm = 0.0
          foreach ($a in @(Get-NetAdapterStatistics -ErrorAction Stop)) {
            $rb = [double]$a.ReceivedBytes; $sb = [double]$a.SentBytes
            $cur[$a.Name] = @($rb, $sb)
            if ($script:netPrev.ContainsKey($a.Name) -and $dt -gt 0.2) {
              $drx = ($rb - $script:netPrev[$a.Name][0]) * 8 / 1e6 / $dt
              $dtx = ($sb - $script:netPrev[$a.Name][1]) * 8 / 1e6 / $dt
              if (($drx + $dtx) -gt $bd) { $bd = $drx + $dtx; $best = $a.Name; $rxm = $drx; $txm = $dtx }
            }
          }
          if (-not $best) { $fa = Get-NetAdapter -Physical -ErrorAction SilentlyContinue | Where-Object { $_.Status -eq 'Up' } | Select-Object -First 1; if ($fa) { $best = $fa.Name } }
          $script:netPrev = $cur; $script:netT = $now
          $o.net = @{ rx = [Math]::Max(0, $rxm); tx = [Math]::Max(0, $txm); iface = $best }
        } catch { }
        $g = GpuUtil; if ($null -ne $g) { $o.gpu = $g }
        if (-not $script:gpuName) { try { $script:gpuName = (Get-CimInstance Win32_VideoController | Select-Object -First 1).Name } catch { $script:gpuName = '' } }
        $o.gpuName = $script:gpuName
        if (-not $script:tmpT -or ([DateTime]::UtcNow - $script:tmpT).TotalSeconds -gt 15) {
          $script:tmpT = [DateTime]::UtcNow; $script:tmp = $null
          try { $z = Get-CimInstance -Namespace root/WMI -ClassName MSAcpi_ThermalZoneTemperature -ErrorAction Stop | Select-Object -First 1; if ($z) { $script:tmp = [Math]::Round($z.CurrentTemperature / 10 - 273.15) } } catch { }
        }
        $o.temp = $script:tmp
      }
      return @{ data = $o }
    }
    'tiles' {
      $o = @{ wifi = $null; bt = $null; ssid = $null; dark = $null; dev = $null }
      try { foreach ($x in @(Radios)) { if ("$($x.Kind)" -eq 'WiFi') { $o.wifi = ("$($x.State)" -eq 'On') } elseif ("$($x.Kind)" -eq 'Bluetooth') { $o.bt = ("$($x.State)" -eq 'On') } } } catch { }
      try { if ($o.wifi) { $np = Get-NetConnectionProfile -ErrorAction Stop | Where-Object { $_.InterfaceAlias -match 'Wi-?Fi|Wireless' } | Select-Object -First 1; if ($np) { $o.ssid = $np.Name } } } catch { }
      try { $v = (Get-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize' -ErrorAction Stop).AppsUseLightTheme; $o.dark = ($v -eq 0) } catch { }
      if (-not $audioErr) { try { foreach ($line in [AudioHelper]::Devices().Split("`n", [StringSplitOptions]::RemoveEmptyEntries)) { $f = $line.Split("`t"); if ($f[0] -eq '0' -and $f[3] -eq '1') { $o.dev = ($f[2] -split ' \(')[0] } } } catch { } }
      return @{ data = $o }
    }
    'tileSet' {
      $on = [bool]$r.on
      switch ($r.key) {
        'wifi' { SetRadio 'WiFi' $on }
        'bt' { SetRadio 'Bluetooth' $on }
        'dark' { $k = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'; foreach ($n in 'AppsUseLightTheme','SystemUsesLightTheme') { Set-ItemProperty -Path $k -Name $n -Value ([int](-not $on)) -Type DWord } }
        'night' {
          if ($spiErr) { return @{ error = $spiErr } }
          if ($on) { $ok = [Spi]::Night($true, 1.0, 0.82, 0.58); if (-not $ok) { $ok = [Spi]::Warm(1.0, 0.82, 0.58) } }
          else { $ok = [Spi]::Night($false, 1.0, 1.0, 1.0); [void][Spi]::Warm(1.0, 1.0, 1.0) }
          if (-not $ok) { return @{ error = 'Night light could not be applied' } }
        }
        default { return @{ error = 'unknown tile' } }
      }
      return @{ ok = $true }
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
