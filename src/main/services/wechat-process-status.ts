import { execFile } from 'child_process'
import { promisify } from 'util'

const execFileAsync = promisify(execFile)
const WINDOWS_WECHAT_IMAGES = ['Weixin.exe', 'WeChat.exe']

async function processIds(name: string): Promise<number[]> {
  try {
    const { stdout } = await execFileAsync(
      'tasklist',
      ['/FI', `IMAGENAME eq ${name}`, '/FO', 'CSV', '/NH'],
      { windowsHide: true, timeout: 3500 }
    )
    return Array.from(stdout.matchAll(/^"(?:Weixin|WeChat)\.exe","(\d+)"/gim), (match) =>
      Number(match[1])
    )
  } catch {
    return []
  }
}

export async function windowsWechatProcessIds(): Promise<Set<number>> {
  if (process.platform !== 'win32') return new Set()
  return new Set((await Promise.all(WINDOWS_WECHAT_IMAGES.map(processIds))).flat())
}

export async function isWindowsWechatRunning(): Promise<boolean> {
  if (process.platform !== 'win32') return false
  for (const name of WINDOWS_WECHAT_IMAGES) {
    if ((await processIds(name)).length) return true
  }
  return false
}

export async function isWechatRunning(): Promise<boolean> {
  if (process.platform === 'win32') return isWindowsWechatRunning()
  if (process.platform !== 'darwin') return false

  for (const args of [
    ['-x', 'WeChat'],
    ['-f', 'WeChat.app/Contents/MacOS/WeChat']
  ]) {
    try {
      const { stdout } = await execFileAsync('/usr/bin/pgrep', args)
      if (stdout.trim()) return true
    } catch {
      // Try the next macOS process lookup strategy.
    }
  }
  return false
}
