// One long-lived PowerShell process that does the two things Electron can't do alone:
//   - press Ctrl+V / Enter in whatever app currently has focus
//   - tell us which app is in the foreground and where its window is (for docking)
// Keeping it alive avoids ~300ms of PowerShell start-up on every phrase.
const { spawn, execFile } = require('child_process')
const fs = require('fs')
const path = require('path')

const SCRIPT = `
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class W {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, System.Text.StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int attr, out RECT r, int size);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
}
"@
[void][W]::SetProcessDPIAware()
# Real key events with scan codes (SendKeys omits them and some apps, e.g. Qt ones like Telegram, ignore that)
function Press([byte]$vk, [byte]$scan) { [W]::keybd_event($vk, $scan, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 20 }
function Release([byte]$vk, [byte]$scan) { [W]::keybd_event($vk, $scan, 2, [UIntPtr]::Zero); Start-Sleep -Milliseconds 20 }
$lastPid = 0; $lastName = ''
while (($line = [Console]::In.ReadLine()) -ne $null) {
  try {
    if ($line -eq 'paste') { Press 0x11 0x1D; Press 0x56 0x2F; Release 0x56 0x2F; Release 0x11 0x1D; [Console]::Out.WriteLine('ok') }
    elseif ($line -eq 'enter') { Press 0x0D 0x1C; Release 0x0D 0x1C; [Console]::Out.WriteLine('ok') }
    elseif ($line -like 'focus *') {
      # Windows only lets the current foreground owner hand focus away, so briefly join its input queue
      $target = [IntPtr][int64]$line.Substring(6)
      [uint32]$fp = 0
      $ft = [W]::GetWindowThreadProcessId([W]::GetForegroundWindow(), [ref]$fp)
      $me = [W]::GetCurrentThreadId()
      if ($ft -ne $me) { [void][W]::AttachThreadInput($me, $ft, $true) }
      # a (meaningless) key event counts as user input, which lifts Windows' foreground lock for this call
      [W]::keybd_event(0xE8, 0, 0, [UIntPtr]::Zero); [W]::keybd_event(0xE8, 0, 2, [UIntPtr]::Zero)
      [void][W]::SetForegroundWindow($target)
      if ($ft -ne $me) { [void][W]::AttachThreadInput($me, $ft, $false) }
      [Console]::Out.WriteLine('ok')
    }
    elseif ($line -eq 'fg') {
      $h = [W]::GetForegroundWindow()
      [uint32]$procId = 0
      [void][W]::GetWindowThreadProcessId($h, [ref]$procId)
      if ($procId -ne $lastPid) {
        $lastPid = $procId
        $p = Get-Process -Id $procId -ErrorAction SilentlyContinue
        $lastName = if ($p) { $p.ProcessName } else { '' }
      }
      $r = New-Object W+RECT
      # DWMWA_EXTENDED_FRAME_BOUNDS (9) = the visible edges, without Windows 11's invisible resize border
      if ([W]::DwmGetWindowAttribute($h, 9, [ref]$r, 16) -ne 0) { [void][W]::GetWindowRect($h, [ref]$r) }
      $sb = New-Object System.Text.StringBuilder 256
      [void][W]::GetWindowText($h, $sb, 256)
      $title = $sb.ToString().Replace("|", " ")
      # a popup (right-click menu, dropdown) is a tool window (ex-style 0x80) without a title bar (0xC00000)
      $popup = [int]((([W]::GetWindowLong($h, -20) -band 0x80) -ne 0) -and (([W]::GetWindowLong($h, -16) -band 0xC00000) -ne 0xC00000))
      [Console]::Out.WriteLine("$lastName|$procId|$($r.L)|$($r.T)|$($r.R)|$($r.B)|$($h.ToInt64())|$popup|$title")
    }
    else { [Console]::Out.WriteLine('?') }
  } catch { [Console]::Out.WriteLine('err') }
}
`

class Helper {
  constructor(dir) {
    this.dir = dir
    this.queue = [] // resolvers waiting for a reply line, in order
    this.buf = ''
    this.proc = null
  }

  start() {
    if (process.platform !== 'win32') return
    fs.mkdirSync(this.dir, { recursive: true })
    const file = path.join(this.dir, 'helper.ps1')
    fs.writeFileSync(file, SCRIPT)
    this.proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file], {
      windowsHide: true,
    })
    this.proc.stdout.on('data', (d) => {
      this.buf += d.toString()
      let i
      while ((i = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, i).replace(/\r$/, '')
        this.buf = this.buf.slice(i + 1)
        const res = this.queue.shift()
        if (res) res(line)
      }
    })
    this.proc.on('exit', () => {
      this.proc = null
      this.queue.splice(0).forEach((r) => r(''))
    })
  }

  call(cmd) {
    return new Promise((resolve) => {
      if (!this.proc) return resolve('')
      const t = setTimeout(() => resolve(''), 3000)
      this.queue.push((line) => {
        clearTimeout(t)
        resolve(line)
      })
      this.proc.stdin.write(cmd + '\n')
    })
  }

  async foreground() {
    const line = await this.call('fg')
    const [proc, pid, l, t, r, b, hwnd, popup, ...rest] = line.split('|')
    if (b === undefined) return null
    return {
      proc: (proc || '').toLowerCase(),
      pid: Number(pid),
      hwnd,
      popup: popup === '1',
      title: rest.join(' '),
      rect: { x: +l, y: +t, width: +r - +l, height: +b - +t },
    }
  }

  stop() {
    if (this.proc) this.proc.kill()
  }
}

// Apps that currently have a visible window - used by the "Dock" tab to pick programs.
function listRunningApps() {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve([])
    const cmd =
      "Get-Process | Where-Object { $_.MainWindowTitle -ne '' } | Select-Object -Property ProcessName,MainWindowTitle | ConvertTo-Json -Compress"
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { windowsHide: true }, (err, out) => {
      if (err) return resolve([])
      try {
        let rows = JSON.parse(out)
        if (!Array.isArray(rows)) rows = [rows]
        const seen = new Set()
        resolve(
          rows
            .filter((r) => !seen.has(r.ProcessName) && seen.add(r.ProcessName))
            .map((r) => ({ name: r.ProcessName.toLowerCase(), label: r.ProcessName, title: r.MainWindowTitle }))
        )
      } catch {
        resolve([])
      }
    })
  })
}

module.exports = { Helper, listRunningApps }
