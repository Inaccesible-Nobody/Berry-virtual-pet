# Long-running helper: reads one command per line, writes one JSON reply per line.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int RegisterControlChangeNotify(IntPtr p); int UnregisterControlChangeNotify(IntPtr p); int GetChannelCount(out uint c);
  int SetMasterVolumeLevel(float l, ref Guid g); int SetMasterVolumeLevelScalar(float l, ref Guid g);
  int GetMasterVolumeLevel(out float l); int GetMasterVolumeLevelScalar(out float l);
  int SetChannelVolumeLevel(uint n, float l, ref Guid g); int SetChannelVolumeLevelScalar(uint n, float l, ref Guid g);
  int GetChannelVolumeLevel(uint n, out float l); int GetChannelVolumeLevelScalar(uint n, out float l);
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool m, ref Guid g); int GetMute([MarshalAs(UnmanagedType.Bool)] out bool m);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice { int Activate(ref Guid id, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator { int EnumAudioEndpoints(int f, int s, out IntPtr c); int GetDefaultAudioEndpoint(int f, int r, out IMMDevice d); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumerator {}
public static class PetWin {
  [DllImport("user32.dll")] static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
  [DllImport("user32.dll")] public static extern bool LockWorkStation();
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, System.Text.StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  public static string Front() { IntPtr h = GetForegroundWindow(); var s = new System.Text.StringBuilder(256); GetClassName(h, s, 256); uint p; GetWindowThreadProcessId(h, out p); return p + " " + s; }
  delegate bool EnumProc(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint c);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, System.Text.StringBuilder s, int n);
  [DllImport("user32.dll", SetLastError = true)] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int n);
  // The windows you would see on the taskbar, as "handle|process id|class|title".
  public static string[] Windows() {
    var list = new System.Collections.Generic.List<string>();
    EnumWindows(delegate(IntPtr h, IntPtr x) {
      int cloaked = 0; DwmGetWindowAttribute(h, 14, out cloaked, 4);
      if (!IsWindowVisible(h) || cloaked != 0 || GetWindow(h, 4) != IntPtr.Zero || (GetWindowLong(h, -20) & 0x80) != 0) return true;
      var t = new System.Text.StringBuilder(512); GetWindowText(h, t, 512); if (t.Length == 0) return true;
      var c = new System.Text.StringBuilder(256); GetClassName(h, c, 256); uint p; GetWindowThreadProcessId(h, out p);
      list.Add(h.ToInt64() + "|" + p + "|" + c.ToString().Replace("|", " ") + "|" + t); return true;
    }, IntPtr.Zero);
    return list.ToArray();
  }
  // Same as pressing the X, so an app can still ask about unsaved work.
  public static bool CloseWindow(long h) { return PostMessage(new IntPtr(h), 0x10, IntPtr.Zero, IntPtr.Zero); }
  static IAudioEndpointVolume Vol() {
    IMMDevice d; Marshal.ThrowExceptionForHR(((IMMDeviceEnumerator)(new MMDeviceEnumerator())).GetDefaultAudioEndpoint(0, 1, out d));
    Guid id = typeof(IAudioEndpointVolume).GUID; object o; Marshal.ThrowExceptionForHR(d.Activate(ref id, 23, IntPtr.Zero, out o));
    return (IAudioEndpointVolume)o;
  }
  public static int Get() { float f; Marshal.ThrowExceptionForHR(Vol().GetMasterVolumeLevelScalar(out f)); return (int)Math.Round(f * 100); }
  public static int Set(int n) { Guid g = Guid.Empty; n = Math.Max(0, Math.Min(100, n)); Marshal.ThrowExceptionForHR(Vol().SetMasterVolumeLevelScalar(n / 100f, ref g)); return n; }
  public static void Mute(bool m) { Guid g = Guid.Empty; Marshal.ThrowExceptionForHR(Vol().SetMute(m, ref g)); }
  public static void Key(byte k) { keybd_event(k, 0, 1, UIntPtr.Zero); keybd_event(k, 0, 3, UIntPtr.Zero); }
}
'@
while ($null -ne ($line = [Console]::In.ReadLine())) {
  try {
    $verb, $arg = $line.Trim() -split ' ', 2
    $r = switch ($verb) {
      'get'  { [PetWin]::Get() }
      'set'  { [PetWin]::Set([int]$arg) }
      'step' { [PetWin]::Set([PetWin]::Get() + [int]$arg) }
      'mute' { [PetWin]::Mute($arg -eq '1'); 1 }
      'key'  { [PetWin]::Key([byte]$arg); 1 }
      'front' { [PetWin]::Front() }
      'lock' { [void][PetWin]::LockWorkStation(); 1 }
      'apps' { ,@(Get-StartApps | ForEach-Object { @{ name = $_.Name; id = $_.AppID } }) }
      'launch' {
        $style, $b64 = $arg -split ' ', 2
        $id = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($b64))
        Start-Process -FilePath "shell:AppsFolder\$id" -WindowStyle $(if ($style -eq 'min') { 'Minimized' } else { 'Normal' }); 1
      }
      'windows' {
        $info = @{}
        ,@([PetWin]::Windows() | ForEach-Object {
          $h, $id, $class, $title = $_ -split '\|', 4
          if (-not $info.ContainsKey($id)) {
            $q = Get-Process -Id $id -ErrorAction SilentlyContinue; $v = $null; try { $v = $q.MainModule.FileVersionInfo } catch {}
            $info[$id] = @("$($q.ProcessName)", "$($v.FileDescription)", "$($v.ProductName)")
          }
          @{ h = $h; pid = [int]$id; class = $class; title = $title; names = $info[$id] }
        })
      }
      'close' { @($arg -split ' ' | Where-Object { [PetWin]::CloseWindow([long]$_) }).Count }
      # Spotify can hide in the tray and keep playing. It never holds unsaved work, so it is the only app that is ended outright.
      'endspotify' { $q = @(Get-Process Spotify -ErrorAction SilentlyContinue | Where-Object { -not $_.HasExited }); $q | Stop-Process -Force -ErrorAction SilentlyContinue; if ($q) { $q | Wait-Process -Timeout 3 -ErrorAction SilentlyContinue }; $q.Count }
      default { throw "Unknown command $verb" }
    }
    [Console]::Out.WriteLine((ConvertTo-Json @{ ok = $true; value = $r } -Compress -Depth 4))
  } catch { [Console]::Out.WriteLine((ConvertTo-Json @{ ok = $false; error = "$($_.Exception.Message)" } -Compress)) }
}
