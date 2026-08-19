import { runPowerShell, runPowerShellCapture } from './asyncUtils.js';

const WIN32 = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class JukeWin32 {
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr hWnd, int nIndex);
  [DllImport("user32.dll")] public static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);
  public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }

  public static void PlaceBorderless(IntPtr hWnd, int x, int y, int cx, int cy, bool activate) {
    const int GWL_STYLE = -16;
    const int GWL_EXSTYLE = -20;
    const int WS_CAPTION = 0x00C00000;
    const int WS_THICKFRAME = 0x00040000;
    const int WS_MINIMIZEBOX = 0x00020000;
    const int WS_MAXIMIZEBOX = 0x00010000;
    const int WS_SYSMENU = 0x00080000;
    const int WS_BORDER = 0x00800000;
    const int WS_VISIBLE = 0x10000000;
    const int WS_POPUP = unchecked((int)0x80000000);
    const int WS_EX_WINDOWEDGE = 0x00000100;
    const int WS_EX_DLGMODALFRAME = 0x00000001;
    const int WS_EX_CLIENTEDGE = 0x00000200;
    const uint SWP_SHOWWINDOW = 0x0040;
    const uint SWP_NOACTIVATE = 0x0010;
    const uint SWP_FRAMECHANGED = 0x0020;

    int style = GetWindowLong(hWnd, GWL_STYLE);
    style &= ~(WS_CAPTION | WS_THICKFRAME | WS_MINIMIZEBOX | WS_MAXIMIZEBOX | WS_SYSMENU | WS_BORDER);
    style |= WS_POPUP | WS_VISIBLE;
    SetWindowLong(hWnd, GWL_STYLE, style);

    int ex = GetWindowLong(hWnd, GWL_EXSTYLE);
    ex &= ~(WS_EX_WINDOWEDGE | WS_EX_DLGMODALFRAME | WS_EX_CLIENTEDGE);
    SetWindowLong(hWnd, GWL_EXSTYLE, ex);

    if (IsIconic(hWnd)) ShowWindow(hWnd, 9);
    ShowWindow(hWnd, activate ? 9 : 4);
    IntPtr z = activate ? IntPtr.Zero : new IntPtr(-2);
    uint flags = SWP_FRAMECHANGED | SWP_SHOWWINDOW;
    if (!activate) flags |= SWP_NOACTIVATE;
    SetWindowPos(hWnd, z, x, y, cx, cy, flags);
    if (activate) {
      BringWindowToTop(hWnd);
      SetForegroundWindow(hWnd);
    }
  }
}
"@
`;

function hwndLiteral(hwnd) {
  const value = String(hwnd).replace(/[^\d-]/g, '');
  return `[IntPtr][int64]${value}`;
}

export async function findMainWindowForPid(pid, processName = '') {
  const id = Number(pid);
  if (!id) return null;
  const name = String(processName || '').replace(/[^A-Za-z0-9._-]/g, '');

  try {
    const handle = await runPowerShellCapture(`
$ids = @(${id})
Get-CimInstance Win32_Process -Filter "ParentProcessId=${id}" -ErrorAction SilentlyContinue | ForEach-Object { $ids += [int]$_.ProcessId }
if ('${name}') {
  Get-Process -Name '${name}' -ErrorAction SilentlyContinue | ForEach-Object { $ids += $_.Id }
}
$ids = $ids | Select-Object -Unique
foreach ($processId in $ids) {
  $proc = Get-Process -Id $processId -ErrorAction SilentlyContinue
  if ($proc -and $proc.MainWindowHandle -ne [IntPtr]::Zero) {
    Write-Output ([int64]$proc.MainWindowHandle)
    exit 0
  }
}
`, 3000);
    if (handle) return handle;
  } catch {
    // fall through to EnumWindows
  }

  const script = `
${WIN32}
$ids = @(${id})
Get-CimInstance Win32_Process -Filter "ParentProcessId=${id}" -ErrorAction SilentlyContinue | ForEach-Object { $ids += [int]$_.ProcessId }
$script:best = [IntPtr]::Zero
$script:bestArea = 0
$callback = [JukeWin32+EnumProc] {
  param($hWnd, $lParam)
  $processId = [uint32]0
  [void][JukeWin32]::GetWindowThreadProcessId($hWnd, [ref]$processId)
  if ($ids -notcontains [int]$processId) { return $true }
  $rect = New-Object JukeWin32+RECT
  if (-not [JukeWin32]::GetWindowRect($hWnd, [ref]$rect)) { return $true }
  $area = [Math]::Abs($rect.Right - $rect.Left) * [Math]::Abs($rect.Bottom - $rect.Top)
  if ($area -gt $script:bestArea) {
    $script:bestArea = $area
    $script:best = $hWnd
  }
  return $true
}
[void][JukeWin32]::EnumWindows($callback, [IntPtr]::Zero)
if ($script:best -ne [IntPtr]::Zero -and $script:bestArea -ge 400) {
  Write-Output $script:best.ToInt64()
}
`;

  try {
    const out = await runPowerShellCapture(script, 4000);
    return out || null;
  } catch {
    return null;
  }
}

export async function isWindowHandle(hwnd) {
  if (!hwnd) return false;
  try {
    const out = await runPowerShellCapture(
      `${WIN32}\nif ([JukeWin32]::IsWindow(${hwndLiteral(hwnd)})) { Write-Output '1' }`,
      2000,
    );
    return out === '1';
  } catch {
    return false;
  }
}

export async function closeWindow(hwnd) {
  if (!hwnd) return false;
  const script = `
${WIN32}
$h = ${hwndLiteral(hwnd)}
if (-not [JukeWin32]::IsWindow($h)) { Write-Output '0'; exit 0 }
$ok = [JukeWin32]::PostMessage($h, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero)
if ($ok) { Write-Output '1' } else { Write-Output '0' }
`;
  try {
    const out = await runPowerShellCapture(script, 2000);
    return out === '1';
  } catch {
    return false;
  }
}

export async function placeWindow(hwnd, bounds, { activate = true } = {}) {
  if (!hwnd || !bounds) return false;
  const { x, y, width, height } = bounds;
  const activateLit = activate ? '$true' : '$false';
  const script = `
${WIN32}
$h = ${hwndLiteral(hwnd)}
if (-not [JukeWin32]::IsWindow($h)) { exit 0 }
[JukeWin32]::PlaceBorderless($h, ${x | 0}, ${y | 0}, ${width | 0}, ${height | 0}, ${activateLit})
`;
  try {
    await runPowerShell(script, 2500);
    return true;
  } catch {
    return false;
  }
}

const VK_5 = 0x35;
const SCAN_5 = 0x06;

const SEND_KEY = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class JukeSendKey {
  public const int INPUT_KEYBOARD = 1;
  public const uint KEYEVENTF_KEYUP = 0x0002;
  public const uint KEYEVENTF_SCANCODE = 0x0008;

  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hWnd);
  [DllImport("user32.dll", SetLastError = true)]
  public static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);
  [DllImport("user32.dll")] public static extern uint MapVirtualKey(uint uCode, uint uMapType);

  [StructLayout(LayoutKind.Sequential)]
  public struct MOUSEINPUT {
    public int dx;
    public int dy;
    public uint mouseData;
    public uint dwFlags;
    public uint time;
    public IntPtr dwExtraInfo;
  }
  [StructLayout(LayoutKind.Sequential)]
  public struct KEYBDINPUT {
    public ushort wVk;
    public ushort wScan;
    public uint dwFlags;
    public uint time;
    public IntPtr dwExtraInfo;
  }
  [StructLayout(LayoutKind.Explicit)]
  public struct InputUnion {
    [FieldOffset(0)] public MOUSEINPUT mi;
    [FieldOffset(0)] public KEYBDINPUT ki;
  }
  [StructLayout(LayoutKind.Sequential)]
  public struct INPUT {
    public uint type;
    public InputUnion U;
  }

  static uint SendScan(ushort scan, uint flags) {
    INPUT input = new INPUT();
    input.type = INPUT_KEYBOARD;
    input.U.ki.wVk = 0;
    input.U.ki.wScan = scan;
    input.U.ki.dwFlags = KEYEVENTF_SCANCODE | flags;
    INPUT[] inputs = new INPUT[] { input };
    return SendInput(1, inputs, Marshal.SizeOf(typeof(INPUT)));
  }

  public static uint Tap(IntPtr hWnd, ushort scan) {
    if (hWnd != IntPtr.Zero && IsWindow(hWnd)) {
      ShowWindow(hWnd, 9);
      BringWindowToTop(hWnd);
      SetForegroundWindow(hWnd);
      System.Threading.Thread.Sleep(40);
    }
    uint down = SendScan(scan, 0);
    System.Threading.Thread.Sleep(50);
    uint up = SendScan(scan, KEYEVENTF_KEYUP);
    return down + up;
  }
}
"@
`;

export async function sendVirtualKey(hwnd, vk = VK_5) {
  const scan = vk === VK_5 ? SCAN_5 : vk;
  const handle = hwnd ? hwndLiteral(hwnd) : '[IntPtr]::Zero';
  const script = `
${SEND_KEY}
$sent = [JukeSendKey]::Tap(${handle}, ${scan})
Write-Output $sent
`;
  try {
    const sent = await runPowerShellCapture(script, 8000);
    console.log('[mame] send-key scan', scan, 'hwnd', hwnd || 0, 'sent', sent);
    return Number(sent) > 0;
  } catch (err) {
    console.error('[mame] send-key failed', err);
    return false;
  }
}
