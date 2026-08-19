import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

const DEFAULT_POWERSHELL_TIMEOUT_MS = 4000;

export function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function withTimeout(promise, ms, label = 'Operation') {
  let timer;

  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function runPowerShell(script, timeoutMs = DEFAULT_POWERSHELL_TIMEOUT_MS) {
  await execFileAsync('powershell', ['-NoProfile', '-Command', script], {
    timeout: timeoutMs,
    killSignal: 'SIGKILL',
    windowsHide: true,
  });
}

export async function runPowerShellCapture(script, timeoutMs = DEFAULT_POWERSHELL_TIMEOUT_MS) {
  const { stdout } = await execFileAsync('powershell', ['-NoProfile', '-Command', script], {
    timeout: timeoutMs,
    killSignal: 'SIGKILL',
    windowsHide: true,
    encoding: 'utf8',
  });
  return String(stdout || '').trim();
}
