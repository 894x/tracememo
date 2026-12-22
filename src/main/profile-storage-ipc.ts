import { app, dialog, ipcMain, shell, type BrowserWindow, type IpcMainInvokeEvent } from 'electron'
import path from 'node:path'
import type { ProfileStorage } from './profile-storage'
import type { ProfileRequest } from '../shared/profile-storage'

export function registerProfileStorage(deps: {
  store?: ProfileStorage
  window: () => BrowserWindow | null
  settings: () => { indexStorageRoot: string; dbRoot: string; imageKeyRoot: string }
  busy: () => string
  restart: () => Promise<void>
}): void {
  function check(event: IpcMainInvokeEvent): BrowserWindow {
    const window = deps.window()
    if (
      !window ||
      window.isDestroyed() ||
      event.sender !== window.webContents ||
      event.senderFrame !== window.webContents.mainFrame
    )
      throw new Error('仅主窗口可管理应用数据')
    return window
  }
  function available(event: IpcMainInvokeEvent): ProfileStorage {
    check(event)
    if (!deps.store || process.env.WE_SETTINGS_DIR)
      throw new Error('隔离运行或外部设置目录不支持迁移')
    const busy = deps.busy()
    if (busy) throw new Error(busy)
    return deps.store
  }
  ipcMain.handle('profile:summary', (event) => {
    check(event)
    if (!deps.store || process.env.WE_SETTINGS_DIR)
      return {
        disabled: '隔离运行或外部设置目录不支持迁移',
        root: app.getPath('userData'),
        copies: [],
        bytes: 0,
        browser: 0,
        models: 0,
        backups: 0,
        custom: false
      }
    return deps.store.summary(!!deps.settings().indexStorageRoot)
  })
  ipcMain.handle('profile:open', async (event, id?: string) => {
    check(event)
    if (!deps.store) throw new Error('不可用')
    const error = await shell.openPath(deps.store.folder(id))
    if (error) throw new Error(error)
  })
  ipcMain.handle('profile:prepare', async (event, request: ProfileRequest) => {
    available(event)
    let parent = ''
    if (request.action === 'move' || request.action === 'backup') {
      const result = await dialog.showOpenDialog(check(event), {
        title: request.action === 'move' ? '选择应用数据的父目录' : '选择应用备份的父目录',
        properties: ['openDirectory', 'createDirectory']
      })
      if (result.canceled || !result.filePaths[0]) return null
      parent = result.filePaths[0]
    }
    const settings = deps.settings()
    const protectedPaths = [
      settings.indexStorageRoot,
      settings.dbRoot,
      settings.imageKeyRoot,
      app.isPackaged ? path.dirname(process.execPath) : app.getAppPath(),
      process.env.SystemRoot || ''
    ].filter(Boolean)
    return available(event).preview(request, parent, !!settings.indexStorageRoot, protectedPaths)
  })
  ipcMain.handle('profile:confirm', async (event, token: string) => {
    available(event).schedule(token)
    await deps.restart()
  })
}
