import { app, ipcMain, shell, type WebContents } from 'electron'
import { mkdir, readdir, rename, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'

// Timers live in Electron's main process so Chromium's hidden-tab timer throttling
// does not determine the polling frequency. The renderer owns its account's IDB.
export function registerChannelRuntime(): void {
  const timers = new Map<WebContents, ReturnType<typeof setInterval>>()
  const stop = (sender: WebContents): void => {
    clearInterval(timers.get(sender))
    timers.delete(sender)
  }
  const attached = new WeakSet<WebContents>()
  ipcMain.handle('channels:clock', ({ sender }, interval: number) => {
    stop(sender)
    if (interval !== 2000 && interval !== 10000) return false
    if (!attached.has(sender)) {
      attached.add(sender)
      sender.once('destroyed', () => stop(sender))
      sender.on('did-start-navigation', (details) => {
        if (details.isMainFrame && !details.isSameDocument) stop(sender)
      })
      sender.on('render-process-gone', () => stop(sender))
    }
    timers.set(
      sender,
      setInterval(() => {
        if (!sender.isDestroyed()) sender.send('channels:pulse')
      }, interval)
    )
    return true
  })
  const folder = (): string => join(app.getPath('userData'), 'channel-backups')
  ipcMain.handle('channels:backup', async (_, id: string, raw?: string) => {
    await mkdir(folder(), { recursive: true })
    if (raw === undefined) return !(await shell.openPath(folder()))
    if (
      typeof raw !== 'string' ||
      !id ||
      typeof id !== 'string' ||
      Buffer.byteLength(raw) > 100 * 1024 * 1024
    )
      return false
    const prefix = createHash('sha256').update(id).digest('hex').slice(0, 16) + '-'
    const name = join(folder(), prefix + Date.now() + '.json')
    await writeFile(name + '.tmp', raw, { mode: 0o600 })
    await rename(name + '.tmp', name)
    const copies = (await readdir(folder()))
      .filter((f) => f.startsWith(prefix) && /^\d+\.json$/.test(f.slice(prefix.length)))
      .sort()
      .reverse()
    for (const file of copies.slice(7)) await unlink(join(folder(), file))
    return true
  })
}
