Add-Type @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public class TaskbarWin32 {
  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string className, string windowName);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr hWnd, int X, int Y, int nWidth, int nHeight, bool bRepaint);
  public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }

  static List<IntPtr> Trays() {
    var list = new List<IntPtr>();
    foreach (string cls in new string[] { "Shell_TrayWnd", "Shell_SecondaryTrayWnd" }) {
      IntPtr hwnd = IntPtr.Zero;
      while (true) {
        hwnd = FindWindowEx(IntPtr.Zero, hwnd, cls, null);
        if (hwnd == IntPtr.Zero) break;
        list.Add(hwnd);
      }
    }
    return list;
  }

  public static int ShowAll() {
    const uint SWP_NOSIZE = 0x0001;
    const uint SWP_NOMOVE = 0x0002;
    const uint SWP_NOZORDER = 0x0004;
    const uint SWP_SHOWWINDOW = 0x0040;
    var trays = Trays();
    foreach (IntPtr hwnd in trays) {
      ShowWindow(hwnd, 5);
      ShowWindow(hwnd, 8);
      SetWindowPos(hwnd, IntPtr.Zero, 0, 0, 0, 0, SWP_NOSIZE | SWP_NOMOVE | SWP_NOZORDER | SWP_SHOWWINDOW);
      RECT rc;
      if (GetWindowRect(hwnd, out rc)) {
        int w = rc.Right - rc.Left;
        int h = rc.Bottom - rc.Top;
        if (w > 0 && h > 0) MoveWindow(hwnd, rc.Left, rc.Top, w, h, true);
      }
    }
    return trays.Count;
  }
}
"@
$count = [TaskbarWin32]::ShowAll()
Write-Host "Taskbar restored on $count monitor bar(s)."
