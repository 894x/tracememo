import { clipboard, nativeImage } from 'electron'
import { setTimeout as wait } from 'node:timers/promises'
import { windowsWechatProcessIds } from './wechat-process-status'
import { desktopOcr } from './ocr-provider'
import { systemOcrService } from './system-ocr-service'

type WindowsApi = Record<
  | 'foreground'
  | 'activate'
  | 'restore'
  | 'find'
  | 'owner'
  | 'visible'
  | 'minimized'
  | 'enabled'
  | 'hung'
  | 'className'
  | 'print'
  | 'keyState'
  | 'input'
  | 'client'
  | 'dpi'
  | 'dc'
  | 'release'
  | 'copyDC'
  | 'bitmap'
  | 'select'
  | 'blit'
  | 'pixels'
  | 'deleteObject'
  | 'deleteDC',
  ReturnType<import('koffi').LibraryHandle['func']>
>

async function windowsApi(): Promise<WindowsApi> {
  const koffi = await import('koffi')
  const user = koffi.load('user32.dll')
  const gdi = koffi.load('gdi32.dll')
  return {
    foreground: user.func('uintptr_t GetForegroundWindow()'),
    activate: user.func('int SetForegroundWindow(uintptr_t)'),
    restore: user.func('int ShowWindowAsync(uintptr_t, int)'),
    find: user.func('uintptr_t FindWindowExW(uintptr_t, uintptr_t, str16, str16)'),
    owner: user.func('uint32_t GetWindowThreadProcessId(uintptr_t, void *)'),
    visible: user.func('int IsWindowVisible(uintptr_t)'),
    minimized: user.func('int IsIconic(uintptr_t)'),
    enabled: user.func('int IsWindowEnabled(uintptr_t)'),
    hung: user.func('int IsHungAppWindow(uintptr_t)'),
    className: user.func('int GetClassNameW(uintptr_t, void *, int)'),
    print: user.func('int PrintWindow(uintptr_t, uintptr_t, uint32_t)'),
    keyState: user.func('short GetAsyncKeyState(int)'),
    input: user.func('uint32_t SendInput(uint32_t, void *, int)'),
    client: user.func('int GetClientRect(uintptr_t, void *)'),
    dpi: user.func('uint32_t GetDpiForWindow(uintptr_t)'),
    dc: user.func('uintptr_t GetDC(uintptr_t)'),
    release: user.func('int ReleaseDC(uintptr_t, uintptr_t)'),
    copyDC: gdi.func('uintptr_t CreateCompatibleDC(uintptr_t)'),
    bitmap: gdi.func('uintptr_t CreateCompatibleBitmap(uintptr_t, int, int)'),
    select: gdi.func('uintptr_t SelectObject(uintptr_t, uintptr_t)'),
    blit: gdi.func('int BitBlt(uintptr_t, int, int, int, int, uintptr_t, int, int, uint32_t)'),
    pixels: gdi.func(
      'int GetDIBits(uintptr_t, uintptr_t, uint32_t, uint32_t, void *, void *, uint32_t)'
    ),
    deleteObject: gdi.func('int DeleteObject(uintptr_t)'),
    deleteDC: gdi.func('int DeleteDC(uintptr_t)')
  }
}
let bindings: WindowsApi | undefined

function windowProcess(api: WindowsApi, handle: number): number {
  const pid = Buffer.alloc(4)
  api.owner(handle, pid)
  return pid.readUInt32LE()
}

// A Weixin process can own a main window, detached conversations and popups.
// Process.MainWindowHandle can point to any of them as their Z-order changes.
async function findMainWindow(api: WindowsApi): Promise<number> {
  const processes = await windowsWechatProcessIds()
  if (!processes.size) throw new Error('未检测到微信进程，请先启动并登录微信')
  const candidates = new Set<number>()
  for (const title of ['微信', 'Weixin', 'WeChat']) {
    let handle = 0
    const seen = new Set<number>()
    while ((handle = Number(api.find(0, handle, null, title))) && !seen.has(handle)) {
      seen.add(handle)
      if (!api.visible(handle) || !processes.has(windowProcess(api, handle))) continue
      const buffer = Buffer.alloc(256)
      const length = api.className(handle, buffer, 128)
      if (
        /^(Qt\d+QWindowIcon|WeChatMainWndForPC)$/.test(buffer.toString('utf16le', 0, length * 2))
      ) {
        candidates.add(handle)
      }
    }
  }
  if (!candidates.size) throw new Error('微信已运行，请从系统托盘打开微信主窗口后重试')
  if (candidates.size > 1) throw new Error('检测到多个微信主窗口，请只保留目标账号的主窗口')
  return [...candidates][0]
}

async function activateMainWindow(api: WindowsApi): Promise<number> {
  const handle = await findMainWindow(api)
  if (!api.enabled(handle) || api.hung(handle))
    throw new Error('微信窗口暂不可用，请先关闭微信弹窗')
  if (api.minimized(handle)) {
    api.restore(handle, 9)
    for (let i = 0; i < 15 && api.minimized(handle); i++) await wait(60)
  }
  // Request activation in the foreground Electron process and wait for Windows to complete it.
  if (Number(api.foreground()) !== handle) api.activate(handle)
  for (let i = 0; i < 24; i++) {
    await wait(60)
    if (Number(api.foreground()) === handle && api.visible(handle) && !api.minimized(handle)) {
      return handle
    }
  }
  throw new Error('微信主窗口未切到前台。请打开微信聊天列表，关闭弹窗后重试')
}

export async function focusWechatWindow(): Promise<boolean> {
  if (process.platform !== 'win32') return false
  try {
    await activateMainWindow((bindings ??= await windowsApi()))
    return true
  } catch {
    return false
  }
}

// Only copy the client header (search field and conversation title) into memory.
function readHeader(api: WindowsApi, handle: number): Electron.NativeImage {
  const rect = Buffer.alloc(16)
  const scale = api.dpi(handle) / 96
  if (!scale || !api.client(handle, rect)) throw new Error('无法读取微信窗口')
  const width = Math.min(rect.readInt32LE(8), Math.round(1250 * scale))
  const height = Math.round(80 * scale)
  if (width < 580 * scale || height > 600 || rect.readInt32LE(12) < 360 * scale)
    throw new Error('请打开并放大微信主窗口')
  const source = api.dc(handle)
  const dest = api.copyDC(source)
  const bitmap = api.bitmap(source, width, height)
  const failure = new Error('无法读取微信标题，请保持主窗口可见')
  try {
    if (!source || !dest || !bitmap) throw failure
    const original = api.select(dest, bitmap)
    // Weixin 4.x renders into a separate surface. BitBlt can succeed with a solid bitmap.
    // PW_CLIENTONLY | PW_RENDERFULLCONTENT renders into the clipped header bitmap.
    const copied =
      api.print(handle, dest, 3) || api.blit(dest, 0, 0, width, height, source, 0, 0, 0x00cc0020)
    api.select(dest, original)
    if (!copied) throw failure
    const info = Buffer.alloc(40)
    info.writeUInt32LE(40)
    info.writeInt32LE(width, 4)
    info.writeInt32LE(-height, 8)
    info.writeUInt16LE(1, 12)
    info.writeUInt16LE(32, 14)
    const data = Buffer.alloc(width * height * 4)
    if (api.pixels(dest, bitmap, 0, height, data, info, 0) !== height) throw failure
    for (let i = 3; i < data.length; i += 4) data[i] = 255
    return nativeImage.createFromBitmap(data, { width, height })
  } finally {
    if (bitmap) api.deleteObject(bitmap)
    if (dest) api.deleteDC(dest)
    if (source) api.release(handle, source)
  }
}

const keys = { search: 70, paste: 86, select: 65, copy: 67, end: 35, enter: 13 }

type HeaderFrame = { data: Buffer; width: number; height: number }

// Weixin can render a circular icon after the member count. Windows OCR
// sometimes merges it into the title as "0". A real digit is narrower and
// closer to the preceding glyph. Keep the raw text on ambiguous layouts.
export function groupTitleText(
  text: string,
  box: { x: number; y: number; width: number; height: number },
  { data, width, height }: HeaderFrame
): string {
  if (!/\(\d+\)0$/.test(text.normalize('NFKC').replace(/\s/g, ''))) return text
  const scale = height / 80
  const top = Math.max(0, Math.floor(box.y * height))
  const bottom = Math.min(height, Math.ceil((box.y + box.height) * height))
  const right = Math.min(width - 1, Math.ceil((box.x + box.width) * width))
  const left = Math.max(Math.floor(box.x * width), right - Math.round(36 * scale))
  const background = data[(top * width + Math.max(0, Math.floor(box.x * width) - 4)) * 4 + 1]
  let end = -1
  let start = -1
  for (let x = right; x >= left; x--) {
    let ink = false
    for (let y = top; y < bottom; y++) {
      if (Math.abs(data[(y * width + x) * 4 + 1] - background) >= 40) {
        ink = true
        break
      }
    }
    if (!ink) continue
    if (end < 0) end = x
    if (start >= 0 && start - x - 1 >= 5 * scale) {
      const size = (end - start + 1) / scale
      if (size >= 15 && size <= 21 && start - x <= 13 * scale) return text.replace(/[0０]\s*$/, '')
      break
    }
    start = x
  }
  return text
}

// Weixin 4 draws the sidebar and the chat on different backgrounds. The
// divider spans the whole toolbar below the window caption, unlike an icon.
export function titleBoundary({ data, width, height }: HeaderFrame): number | undefined {
  const scale = height / 80
  const top = Math.round(34 * scale)
  const bottom = Math.round(78 * scale)
  const end = Math.min(width, Math.round(700 * scale))
  for (let x = Math.round(200 * scale); x < end; x++) {
    let edges = 0
    for (let y = top; y < bottom; y++) {
      const i = (y * width + x) * 4
      if (Math.abs(data[i + 1] - data[i - 3]) >= 6) edges++
    }
    if (edges >= (bottom - top) * 0.9) return x
  }
  return undefined
}

// Ctrl+A highlights the query even when OCR drops punctuation or the field
// scrolls. Only accept a text-height band starting in the search field.
export function hasSearchSelection(before: HeaderFrame, after: HeaderFrame): boolean {
  const { width, height } = before
  if (after.width !== width || after.height !== height) return false
  const scale = height / 80
  const left = Math.round(75 * scale)
  const right = Math.min(width, Math.round(295 * scale))
  let first = height
  let last = 0
  let rows = 0
  for (let y = 0; y < height; y++) {
    let hits = 0
    let start = right
    for (let x = left; x < right; x++) {
      const i = (y * width + x) * 4
      for (let c = i; c < i + 3; c++) {
        if (Math.abs(before.data[c] - after.data[c]) < 32) continue
        start = Math.min(start, x)
        hits++
        break
      }
    }
    if (hits < 6 * scale || start > 150 * scale) continue
    first = Math.min(first, y)
    last = y
    rows++
  }
  return rows >= 7 * scale && first >= 12 * scale && last - first < 26 * scale
}

export async function readSelectedText(read: () => string): Promise<string> {
  for (let i = 0; i < 20; i++) {
    await wait(50)
    const value = read()
    if (value) return value
  }
  return ''
}

export interface WechatWindow {
  key: (key: keyof typeof keys) => void
  paste: (text: string) => void
  verifyInput: (text: string, field?: 'search') => Promise<'search-selected' | void>
  header: (
    region: 'search' | 'title',
    zoom: number
  ) => Promise<Array<{ text: string; left: number }>>
  restore: () => void
}

export async function openWechatWindow(checkAccount: () => void): Promise<WechatWindow> {
  if (process.platform !== 'win32' || process.arch !== 'x64')
    throw new Error('桌面自动发送需要 Windows x64')
  const providerOcr = desktopOcr()
  if (!providerOcr && !(await systemOcrService.getCapability()).available)
    throw new Error('本机文字识别不可用，请检查 Windows 中文语言包')
  const api = (bindings ??= await windowsApi())
  checkAccount()
  const handle = await activateMainWindow(api)
  const processId = windowProcess(api, handle)
  const guard = (): void => {
    checkAccount()
    if (
      Number(api.foreground()) !== handle ||
      !processId ||
      windowProcess(api, handle) !== processId ||
      !api.enabled(handle) ||
      api.minimized(handle)
    )
      throw new Error('微信窗口失去焦点，已停止操作')
  }
  const key = (name: keyof typeof keys): void => {
    guard()
    if ([16, 17, 18, 91, 92].some((code) => api.keyState(code) < 0))
      throw new Error('检测到键盘操作，已暂停推广')
    const vk = keys[name]
    const ctrl = name !== 'enter' && name !== 'end'
    const sequence = ctrl ? [17, vk, -vk, -17] : [vk, -vk]
    // Win64 INPUT is 40 bytes. KEYBDINPUT begins at byte 8, KEYEVENTF_KEYUP = 2.
    const buffer = Buffer.alloc(sequence.length * 40)
    sequence.forEach((code, i) => {
      const offset = i * 40
      buffer.writeUInt32LE(1, offset)
      buffer.writeUInt16LE(Math.abs(code), offset + 8)
      buffer.writeUInt32LE((code < 0 ? 2 : 0) | (name === 'end' ? 1 : 0), offset + 12)
    })
    if (api.input(sequence.length, buffer, 40) !== sequence.length)
      throw new Error('微信未接受键盘操作，请检查窗口权限')
  }
  const previous = clipboard.readText()
  const normalize = (value: string): string => value.replace(/\r\n/g, '\n')
  let owned: string | undefined
  let searchHeader: Electron.NativeImage | undefined
  const frame = (image: Electron.NativeImage): HeaderFrame => ({
    ...image.getSize(),
    data: image.toBitmap()
  })
  return {
    key,
    paste(text) {
      guard()
      clipboard.writeText(text)
      owned = text
      if (normalize(clipboard.readText()) !== normalize(text)) throw new Error('无法写入剪贴板')
      key('paste')
    },
    async verifyInput(text, field) {
      guard()
      const before = readHeader(api, handle)
      searchHeader = field === 'search' ? before : undefined
      key('select')
      await wait(150)
      guard()
      const selected = hasSearchSelection(frame(before), frame(readHeader(api, handle)))
      if (field !== 'search' && selected)
        throw new Error('焦点仍在搜索框，未发送文案。请关闭搜索并检查微信当前会话')
      clipboard.clear()
      owned = ''
      if (clipboard.readText()) throw new Error('无法清空剪贴板，已停止核对输入内容')
      key('copy')
      const actual = await readSelectedText(() => {
        guard()
        return clipboard.readText()
      })
      if (normalize(actual) !== normalize(text))
        throw new Error(
          field === 'search'
            ? '未能从微信搜索框回读完整群名，请清空搜索内容后重试'
            : '文案回读不一致，请检查聊天输入框和已有草稿'
        )
      owned = actual
      // End can move the result selection in Weixin 4.x. Enter opens the
      // focused result without having to collapse the selected search text.
      if (field === 'search') return selected ? 'search-selected' : undefined
      key('end')
      await wait(80)
      return undefined
    },
    async header(region, zoom) {
      guard()
      const header = region === 'search' && searchHeader ? searchHeader : readHeader(api, handle)
      const { width, height } = header.getSize()
      const scale = height / 80
      const divider = titleBoundary(frame(header))
      // The magnifier can merge with the first glyph. Try a tighter crop on retries.
      const searchLeft = zoom === 2 ? 58 : zoom === 1.5 ? 94 : 98
      const x =
        region === 'search' ? Math.round(searchLeft * scale) : (divider ?? Math.round(200 * scale))
      const right =
        region === 'search' ? (divider ?? Math.min(width, Math.round(390 * scale))) : width
      const image = header
        .crop({ x, y: 0, width: right - x, height })
        .resize({ height: Math.round(80 * zoom), quality: 'best' })
      let lines
      if (providerOcr) {
        lines = await providerOcr(image)
        guard()
        if (region === 'title') {
          const current = readHeader(api, handle)
          if (
            current.getSize().width !== width ||
            current.getSize().height !== height ||
            !current
              .crop({ x, y: 0, width: right - x, height })
              .toBitmap()
              .equals(header.crop({ x, y: 0, width: right - x, height }).toBitmap())
          )
            throw new Error('OCR 识别期间微信标题发生变化，已停止发送')
        }
      } else {
        const result = await systemOcrService.recognize({ imageDataUrl: image.toDataURL() })
        guard()
        if (!result.success && result.errorCode !== 'OCR_EMPTY_RESULT')
          throw new Error(result.error || '微信窗口文字识别失败')
        lines = result.lines
      }
      const title = region === 'title' && !providerOcr ? frame(image) : undefined
      return lines.map((line) => ({
        text: title ? groupTitleText(line.text, line.boundingBox, title) : line.text,
        left: (x + line.boundingBox.x * (right - x)) / scale
      }))
    },
    restore() {
      if (owned !== undefined && normalize(clipboard.readText()) === normalize(owned))
        clipboard.writeText(previous)
    }
  }
}
