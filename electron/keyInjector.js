import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const KEYEVENTF_KEYUP = 0x0002;
const KEYEVENTF_SCANCODE = 0x0008;
const KEYEVENTF_EXTENDEDKEY = 0x0001;

export const MAME_KEYS = {
  left: { scan: 0x4B, vk: 0x25, extended: true },
  right: { scan: 0x4D, vk: 0x27, extended: true },
  up: { scan: 0x48, vk: 0x26, extended: true },
  down: { scan: 0x50, vk: 0x28, extended: true },
  alt: { scan: 0x38, vk: 0x12, extended: false },
  shift: { scan: 0x2A, vk: 0x10, extended: false },
  tab: { scan: 0x0F, vk: 0x09, extended: false },
  pause: { scan: 0x19, vk: 0x50, extended: false },
  esc: { scan: 0x01, vk: 0x1B, extended: false },
  select: { scan: 0x02, vk: 0x31, extended: false },
  coin: { scan: 0x06, vk: 0x35, extended: false },
};

const INJECTOR_SCRIPT = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class JukeKeys {
  public const int INPUT_KEYBOARD = 1;
  public const uint KEYEVENTF_KEYUP = 0x0002;
  public const uint KEYEVENTF_SCANCODE = 0x0008;
  public const uint KEYEVENTF_EXTENDEDKEY = 0x0001;
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);
  [DllImport("user32.dll", SetLastError = true)]
  public static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);

  [StructLayout(LayoutKind.Sequential)]
  public struct MOUSEINPUT {
    public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo;
  }
  [StructLayout(LayoutKind.Sequential)]
  public struct KEYBDINPUT {
    public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo;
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

  public static uint Send(ushort scan, uint flags) {
    INPUT input = new INPUT();
    input.type = INPUT_KEYBOARD;
    input.U.ki.wVk = 0;
    input.U.ki.wScan = scan;
    input.U.ki.dwFlags = flags;
    INPUT[] inputs = new INPUT[] { input };
    return SendInput(1, inputs, Marshal.SizeOf(typeof(INPUT)));
  }

  public static void Focus(IntPtr hWnd) {
    if (hWnd != IntPtr.Zero && IsWindow(hWnd)) {
      ShowWindow(hWnd, 5);
      BringWindowToTop(hWnd);
      SetForegroundWindow(hWnd);
    }
  }

  public static void PostKey(IntPtr hWnd, ushort vk, ushort scan, uint extended, bool up) {
    if (hWnd == IntPtr.Zero || !IsWindow(hWnd)) return;
    uint msg = up ? 0x0101u : 0x0100u;
    uint lParam = 1u | ((uint)scan << 16);
    if (extended != 0) lParam |= 0x01000000u;
    if (up) lParam |= 0xC0000000u;
    PostMessage(hWnd, msg, (IntPtr)vk, new IntPtr(unchecked((int)lParam)));
  }
}
"@
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding $false
while (($line = [Console]::In.ReadLine()) -ne $null) {
  $p = $line.Trim() -split '\\s+'
  if ($p.Length -lt 1) { continue }
  switch ($p[0]) {
    'f' { if ($p.Length -ge 2) { [JukeKeys]::Focus([IntPtr][int64]$p[1]) } }
    'd' { if ($p.Length -ge 3) { [void][JukeKeys]::Send([uint16]$p[1], [uint32]$p[2]) } }
    'u' { if ($p.Length -ge 3) { [void][JukeKeys]::Send([uint16]$p[1], [uint32]$p[2]) } }
    'k' {
      if ($p.Length -ge 6) {
        [JukeKeys]::PostKey(
          [IntPtr][int64]$p[1],
          [uint16]$p[2],
          [uint16]$p[3],
          [uint32]$p[4],
          ($p[5] -eq '1')
        )
      }
    }
    'q' { exit 0 }
  }
}
`;

let child = null;
let starting = null;
const held = new Set();

function flagsFor(key, up) {
  let flags = KEYEVENTF_SCANCODE;
  if (key.extended) flags |= KEYEVENTF_EXTENDEDKEY;
  if (up) flags |= KEYEVENTF_KEYUP;
  return flags;
}

function write(line) {
  if (!child || !child.stdin || child.killed) return false;
  try {
    child.stdin.write(`${line}\n`);
    return true;
  } catch {
    return false;
  }
}

function injectorScriptPath() {
  const dest = path.join(os.tmpdir(), 'cd-jukebox-key-injector.ps1');
  fs.writeFileSync(dest, INJECTOR_SCRIPT.trim(), 'utf8');
  return dest;
}

export async function startKeyInjector() {
  if (child && child.exitCode == null) return child;
  if (starting) return starting;

  const pending = new Promise((resolve, reject) => {
    let next;
    try {
      next = spawn('powershell', ['-NoProfile', '-STA', '-File', injectorScriptPath()], {
        windowsHide: true,
        stdio: ['pipe', 'ignore', 'ignore'],
      });
    } catch (err) {
      reject(err);
      return;
    }
    next.stdin.setDefaultEncoding('utf8');
    next.on('error', (err) => {
      if (child === next) child = null;
      reject(err);
    });
    next.on('exit', () => {
      if (child === next) child = null;
    });
    child = next;
    resolve(next);
  });

  starting = pending;
  try {
    return await pending;
  } catch (err) {
    console.error('[keys] injector failed to start', err);
    return null;
  } finally {
    if (starting === pending) starting = null;
  }
}

export function stopKeyInjector() {
  releaseAllKeys();
  if (!child) return;
  write('q');
  try {
    child.stdin.end();
  } catch {
    // already closed
  }
  try {
    child.kill();
  } catch {
    // already gone
  }
  child = null;
}

export function focusMameHwnd(hwnd) {
  if (!hwnd) return;
  write(`f ${hwnd}`);
}

export function keyDown(name, hwnd) {
  const key = MAME_KEYS[name];
  if (!key) return false;
  if (hwnd) focusMameHwnd(hwnd);
  held.add(name);
  return write(`d ${key.scan} ${flagsFor(key, false)}`);
}

export function keyUp(name) {
  const key = MAME_KEYS[name];
  if (!key) return false;
  held.delete(name);
  return write(`u ${key.scan} ${flagsFor(key, true)}`);
}

function postWindowKey(hwnd, key, up) {
  if (!hwnd || !key.vk) return;
  const ext = key.extended ? 1 : 0;
  write(`k ${hwnd} ${key.vk} ${key.scan} ${ext} ${up ? 1 : 0}`);
}

export function keyTap(name, hwnd) {
  const key = MAME_KEYS[name];
  if (!key) return false;
  if (hwnd) focusMameHwnd(hwnd);
  write(`d ${key.scan} ${flagsFor(key, false)}`);
  if (name === 'pause' || name === 'esc') postWindowKey(hwnd, key, false);
  setTimeout(() => {
    write(`u ${key.scan} ${flagsFor(key, true)}`);
    if (name === 'pause' || name === 'esc') postWindowKey(hwnd, key, true);
  }, name === 'pause' || name === 'esc' ? 80 : 50);
  return true;
}

export function releaseAllKeys() {
  for (const name of [...held]) {
    keyUp(name);
  }
  held.clear();
}
