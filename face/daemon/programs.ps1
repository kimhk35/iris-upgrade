# IRIS-Face P18 17차 16번. add <묶음> <대화 PID> <데몬 PID> = 묶음에 넣고 손잡이를 데몬에 맡긴다 / list <묶음,…> <PID,…> = 식구 보기. 끄는 일은 하지 않는다.
param([string]$act, [string]$a, [string]$b, [string]$c)
$ErrorActionPreference = 'Stop'; [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class IrisJob {
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)] static extern IntPtr CreateJobObjectW(IntPtr a, string n);
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)] static extern IntPtr OpenJobObjectW(uint a, bool i, string n);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool AssignProcessToJobObject(IntPtr j, IntPtr p);
  [DllImport("kernel32.dll", SetLastError=true)] static extern IntPtr OpenProcess(uint a, bool i, int pid);
  [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool DuplicateHandle(IntPtr sp, IntPtr h, IntPtr tp, out IntPtr o, uint a, bool i, uint opt);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool SetInformationJobObject(IntPtr j, int c, IntPtr p, int n);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool QueryInformationJobObject(IntPtr j, int c, IntPtr p, int n, IntPtr r);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("ntdll.dll")] static extern int NtQueryInformationProcess(IntPtr p, int c, IntPtr b, int n, IntPtr r);
  public static long Parent(int pid) { IntPtr h = OpenProcess(0x1000, false, pid); if (h == IntPtr.Zero) return 0; IntPtr b = Marshal.AllocHGlobal(64); try { return NtQueryInformationProcess(h, 0, b, 6 * IntPtr.Size, IntPtr.Zero) == 0 ? Marshal.ReadIntPtr(b, 5 * IntPtr.Size).ToInt64() : 0; } finally { Marshal.FreeHGlobal(b); CloseHandle(h); } }
  public static bool Add(string name, int pid, int keep) {
    IntPtr k = OpenProcess(0x0040, false, keep), h = OpenProcess(0x0101, false, pid); if (k == IntPtr.Zero || h == IntPtr.Zero) return false;
    IntPtr j = CreateJobObjectW(IntPtr.Zero, name); if (j == IntPtr.Zero) return false;
    IntPtr b = Marshal.AllocHGlobal(64); for (int i = 0; i < 64; i++) Marshal.WriteByte(b, i, 0); Marshal.WriteInt32(b, 16, 0x800); SetInformationJobObject(j, 2, b, 64);
    IntPtr o; return DuplicateHandle(GetCurrentProcess(), j, k, out o, 0, false, 2) && AssignProcessToJobObject(j, h);
  }
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] struct PE { public int size; public int u; public int pid; public IntPtr h; public int m; public int t; public int ppid; public int pri; public int f; [MarshalAs(UnmanagedType.ByValTStr, SizeConst=260)] public string exe; }
  [DllImport("kernel32.dll", SetLastError=true)] static extern IntPtr CreateToolhelp32Snapshot(uint f, int pid);
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode)] static extern bool Process32FirstW(IntPtr h, ref PE e);
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode)] static extern bool Process32NextW(IntPtr h, ref PE e);
  [DllImport("kernel32.dll")] static extern bool GetProcessTimes(IntPtr h, out long c, out long e, out long k, out long u);
  static long Born(IntPtr h) { long c, e, k, u; return h != IntPtr.Zero && GetProcessTimes(h, out c, out e, out k, out u) ? c : 0; }
  // CLI 가 껍데기(cmd) 아래에 떠 있으면 껍데기만 들어가므로 이미 뜬 자식도 넣는다. 부모보다 먼저 태어난 것은 번호만 되풀이 쓰인 남의 것이다.
  public static void Tree(string name, int root) {
    IntPtr j = OpenJobObjectW(1, false, name), z = CreateToolhelp32Snapshot(2, 0); if (j == IntPtr.Zero) return; var kids = new System.Collections.Generic.Dictionary<int, System.Collections.Generic.List<int>>(); var e = new PE(); e.size = Marshal.SizeOf(e);
    for (bool ok = Process32FirstW(z, ref e); ok; ok = Process32NextW(z, ref e)) { if (!kids.ContainsKey(e.ppid)) kids[e.ppid] = new System.Collections.Generic.List<int>(); kids[e.ppid].Add(e.pid); } CloseHandle(z);
    var had = new System.Collections.Generic.List<int>(List(name)); var q = new System.Collections.Generic.Queue<int>(); var seen = new System.Collections.Generic.List<int>(); q.Enqueue(root); seen.Add(root);
    while (q.Count > 0) { int p = q.Dequeue(); IntPtr hp = OpenProcess(0x1000, false, p); long t = Born(hp); if (hp != IntPtr.Zero) CloseHandle(hp); if (t == 0 || !kids.ContainsKey(p)) continue;
      foreach (int k in kids[p]) { if (seen.Contains(k)) continue; IntPtr h = OpenProcess(0x1101, false, k); if (h == IntPtr.Zero) continue; if (Born(h) >= t) { seen.Add(k); q.Enqueue(k); if (!had.Contains(k)) AssignProcessToJobObject(j, h); } CloseHandle(h); } }
    CloseHandle(j);
  }
  public static int[] List(string name) {
    IntPtr j = OpenJobObjectW(4, false, name); if (j == IntPtr.Zero) return new int[0]; int n = 8 + 8 * 2000; IntPtr b = Marshal.AllocHGlobal(n);
    if (!QueryInformationJobObject(j, 3, b, n, IntPtr.Zero)) return new int[0]; var s = new int[Marshal.ReadInt32(b, 4)]; for (int i = 0; i < s.Length; i++) s[i] = (int)Marshal.ReadInt64(b, 8 + i * 8); return s;
  }
}
'@
function Show-Rows($ids) { foreach ($i in $ids) { try { $p = [Diagnostics.Process]::GetProcessById([int]$i); '{0}|{1}|{2}|{3}|{4}|{5}' -f $p.Id, [IrisJob]::Parent($p.Id), $p.StartTime.ToFileTimeUtc(), [math]::Round($p.PrivateMemorySize64 / 1MB, 1).ToString([Globalization.CultureInfo]::InvariantCulture), [int]($p.MainWindowHandle -ne [IntPtr]::Zero), $p.ProcessName } catch {} } }
if ($act -eq 'add') { if ([IrisJob]::Add($a, [int]$b, [int]$c)) { [IrisJob]::Tree($a, [int]$b); [IrisJob]::Tree($a, [int]$b); 'ok' } else { 'fail' } }
elseif ($act -eq 'list') { if ($a -ne '0') { foreach ($n in $a.Split(',')) { "#$n"; Show-Rows ([IrisJob]::List($n)) } }; '#pids'; if ($b -ne '0') { Show-Rows $b.Split(',') } }
