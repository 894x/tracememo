import { app, nativeImage, safeStorage } from 'electron'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import {
  ocrProtocols,
  ocrAuth,
  endpointError,
  type OcrChange,
  type OcrInput,
  type OcrPreview,
  type OcrStatus
} from '../../shared/ocr-provider'
import type { SystemOcrLine } from '../../shared/system-ocr'
import { qwenEndpoint, callQwen } from './qwen-ocr'
import { callCustom } from './custom-ocr'

type Secret = OcrInput & { apiKey: string }
type Store = { active: string; profiles: Secret[] }
// Keep the original encrypted file. Upgrade legacy single-provider records on the next write.
const file = (): string => join(app.getPath('userData'), 'qwen-ocr.bin')
const empty = (): Store => ({ active: 'system', profiles: [] })
const unreadable = '无法读取 OCR 配置，请检查系统安全存储或重置配置'

function resolve(input: OcrInput, previous?: Secret): Secret {
  const replacement = input.apiKey?.trim()
  if (replacement && (!/^[!-~]+$/.test(replacement) || replacement.length > 1024))
    throw new Error('请检查 API Key 格式')
  if (input.kind === 'qwen' && input.id === 'qwen') {
    qwenEndpoint(input)
    const apiKey = replacement || (previous?.kind === 'qwen' ? previous.apiKey : '')
    if (!apiKey) throw new Error('请填写百炼 API Key')
    const { kind, id, model, workspace, region } = input
    return { kind, id, model, workspace, region, apiKey }
  }
  if (
    input.kind !== 'custom' ||
    typeof input.id !== 'string' ||
    (input.id && !/^[a-f0-9-]{36}$/.test(input.id)) ||
    typeof input.protocol !== 'string' ||
    !Object.hasOwn(ocrProtocols, input.protocol) ||
    typeof input.auth !== 'string' ||
    !Object.hasOwn(ocrAuth, input.auth)
  )
    throw new Error('请检查 OCR 接口协议和鉴权方式')
  const { protocol, auth, kind } = input
  const endpoint = input.endpoint.trim()
  const error = endpointError(endpoint)
  if (error) throw new Error(error)
  const name = input.name.trim()
  const model = protocol === 'json' ? input.model.trim() : ''
  if (!name || name.length > 60 || model.length > 160 || ['系统 OCR', '千问 OCR'].includes(name))
    throw new Error('请检查服务名称和模型名称')
  const retained =
    previous?.kind === 'custom' && previous.endpoint === endpoint && previous.auth === auth
      ? previous.apiKey
      : ''
  const apiKey = auth === 'none' ? '' : replacement || retained
  if (auth !== 'none' && !apiKey) throw new Error('请为当前接口地址和鉴权方式填写 API Key')
  return { kind, id: input.id || randomUUID(), name, model, protocol, auth, endpoint, apiKey }
}

function read(): Store {
  if (!existsSync(file())) return empty()
  try {
    const value = JSON.parse(safeStorage.decryptString(readFileSync(file())))
    if (typeof value.enabled === 'boolean' && !value.version) {
      return {
        active: value.enabled ? 'qwen' : 'system',
        profiles: [resolve({ ...value, kind: 'qwen', id: 'qwen' })]
      }
    }
    if (value.version !== 2 || !Array.isArray(value.profiles)) throw Error()
    const profiles: Secret[] = value.profiles.map((p: Secret) => resolve(p))
    if (value.active !== 'system' && !profiles.some((p) => p.id === value.active)) throw Error()
    return { active: value.active, profiles }
  } catch {
    throw new Error(unreadable)
  }
}

export function ocrStatus(): OcrStatus {
  try {
    const { active, profiles } = read()
    return {
      active,
      profiles: profiles.map(({ apiKey, ...provider }) => ({ ...provider, hasKey: !!apiKey }))
    }
  } catch {
    return { active: 'system', profiles: [], error: unreadable }
  }
}

function publicMessage(e: unknown, fallback: string): string {
  return e instanceof Error &&
    /^(请|无法|千问 OCR|美国地域|自定义 OCR|PaddleOCR|公网接口|系统安全存储)/.test(e.message)
    ? e.message
    : fallback
}

export function changeOcr(change: OcrChange): OcrStatus {
  try {
    if (change.action === 'reset') {
      rmSync(file() + '.tmp', { force: true })
      rmSync(file(), { force: true })
      return ocrStatus()
    }
    const store = read()
    if (change.action === 'save') {
      const prev = store.profiles.find((p) => p.id === change.input.id)
      const next = resolve(change.input, prev)
      if (
        next.kind === 'custom' &&
        store.profiles.some((p) => p.kind === 'custom' && p.name === next.name && p.id !== next.id)
      )
        throw new Error('请使用不同的服务名称')
      if (prev) store.profiles[store.profiles.indexOf(prev)] = next
      else store.profiles.push(next)
      if (change.activate === true) store.active = next.id
    } else if (
      change.action === 'select' &&
      (change.id === 'system' || store.profiles.some((p) => p.id === change.id))
    ) {
      store.active = change.id
    } else if (change.action === 'delete') {
      store.profiles = store.profiles.filter((p) => p.id !== change.id)
      if (store.active === change.id) store.active = 'system'
    } else throw new Error('请选择已保存的 OCR 服务')
    if (
      !safeStorage.isEncryptionAvailable() ||
      (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')
    )
      throw new Error('系统安全存储不可用，配置未保存')
    const buffer = safeStorage.encryptString(JSON.stringify({ version: 2, ...store }))
    writeFileSync(file() + '.tmp', buffer, { mode: 0o600 })
    renameSync(file() + '.tmp', file())
    return ocrStatus()
  } catch (e) {
    return {
      ...ocrStatus(),
      error: publicMessage(e, '无法保存 OCR 配置，请检查输入和系统安全存储')
    }
  }
}

function current(): Secret | undefined {
  const store = read()
  return store.profiles.find((p) => p.id === store.active)
}

function recognize(
  config: Secret,
  image: string,
  width: number,
  height: number,
  desktop: boolean
): Promise<{ text: string; lines: SystemOcrLine[] }> {
  if (!width || !height) throw new Error('请使用有效的本地图片')
  return config.kind === 'qwen'
    ? callQwen(config, image, width, height, desktop)
    : callCustom(config, image, width, height, desktop)
}

export function desktopOcr():
  | ((image: Electron.NativeImage) => Promise<SystemOcrLine[]>)
  | undefined {
  const config = current()
  if (!config) return
  const check = (): void => {
    if (JSON.stringify(current()) !== JSON.stringify(config))
      throw new Error('OCR 配置已改变，请重新发起推广')
  }
  return async (image) => {
    check()
    const { width, height } = image.getSize()
    const result = await recognize(
      config,
      'data:image/png;base64,' + image.toPNG().toString('base64'),
      width,
      height,
      true
    )
    check()
    return result.lines
  }
}

export async function previewOcr(input: OcrInput, image: string): Promise<OcrPreview> {
  const start = Date.now()
  try {
    if (
      typeof image !== 'string' ||
      image.length > 14 * 1024 * 1024 ||
      !/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/]+=*$/i.test(image)
    )
      throw new Error('请选择 10 MB 以内的 PNG、JPEG 或 WebP 图片')
    const config = resolve(
      input,
      read().profiles.find((p) => p.id === input.id)
    )
    const { width, height } = nativeImage.createFromDataURL(image).getSize()
    const result = await recognize(config, image, width, height, false)
    return { text: result.text, durationMs: Date.now() - start, lineCount: result.lines.length }
  } catch (e) {
    return {
      error: publicMessage(e, '请检查 OCR 配置和图片'),
      text: '',
      lineCount: 0,
      durationMs: Date.now() - start
    }
  }
}
