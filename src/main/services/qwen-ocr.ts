import { app, nativeImage, safeStorage } from 'electron'
import { existsSync, readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import {
  defaultOcrConfig,
  ocrModels,
  ocrRegions,
  type QwenOcrInput,
  type QwenOcrConfig,
  type QwenOcrStatus,
  type QwenOcrPreview
} from '../../shared/qwen-ocr'
import type { SystemOcrLine } from '../../shared/system-ocr'

const endpoint = '/api/v1/services/aigc/multimodal-generation/generation'
export function qwenEndpoint(config: QwenOcrConfig): string {
  const { workspace, region, model } = config
  if (
    typeof region !== 'string' ||
    !Object.hasOwn(ocrRegions, region) ||
    !ocrModels.includes(model) ||
    typeof config.enabled !== 'boolean' ||
    typeof workspace !== 'string' ||
    (workspace && !/^[a-z0-9][a-z0-9-]{0,62}$/i.test(workspace))
  )
    throw new Error('请检查千问 OCR 地域、模型和业务空间 ID')
  if (!workspace && region === 'us-east-1') throw new Error('美国地域请填写业务空间 ID')
  const host = workspace
    ? workspace + '.' + region + '.maas.aliyuncs.com'
    : region === 'cn-beijing'
      ? 'dashscope.aliyuncs.com'
      : 'dashscope-intl.aliyuncs.com'
  return 'https://' + host + endpoint
}
type Secret = QwenOcrConfig & { apiKey: string }
const file = (): string => join(app.getPath('userData'), 'qwen-ocr.bin')
function read(): Secret {
  if (!existsSync(file())) return { ...defaultOcrConfig, apiKey: '' }
  try {
    const value = JSON.parse(safeStorage.decryptString(readFileSync(file())))
    qwenEndpoint(value)
    if (typeof value.apiKey !== 'string' || !value.apiKey) throw Error()
    return value
  } catch {
    throw new Error('无法读取千问 OCR 配置，请重新配置或清除密钥')
  }
}
export function qwenStatus(): QwenOcrStatus {
  try {
    const { region, workspace, enabled, model, apiKey } = read()
    return { region, workspace, enabled, model, hasKey: !!apiKey }
  } catch {
    return {
      ...defaultOcrConfig,
      hasKey: false,
      error: '千问 OCR 配置不可读，请重新配置或清除密钥'
    }
  }
}
function resolve(input: QwenOcrInput): Secret {
  qwenEndpoint(input)
  const { workspace, region, enabled, model } = input
  const key = input.apiKey?.trim() || read().apiKey
  if (!key || key.length > 1024 || !/^\S+$/.test(key)) throw new Error('请填写百炼 API Key')
  return { workspace, region, enabled, model, apiKey: key }
}
export function saveQwen(input: QwenOcrInput | null): QwenOcrStatus {
  try {
    if (input === null) {
      rmSync(file(), { force: true })
      rmSync(file() + '.tmp', { force: true })
      return qwenStatus()
    }
    if (
      !safeStorage.isEncryptionAvailable() ||
      (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')
    )
      return { ...qwenStatus(), error: '系统安全存储不可用，配置未保存' }
    const config = resolve(input)
    const buffer = safeStorage.encryptString(JSON.stringify(config))
    writeFileSync(file() + '.tmp', buffer, { mode: 0o600 })
    renameSync(file() + '.tmp', file())
    return qwenStatus()
  } catch {
    return { ...qwenStatus(), error: '无法保存，请检查 API Key、地域、业务空间 ID 和系统安全存储' }
  }
}
type Word = { text?: string; location?: number[]; rotate_rect?: number[] }
type Part = { text?: string; ocr_result?: { processed_text?: string; words_info?: Word[] } }
type Reply = { output?: { choices?: { finish_reason?: string; message?: { content?: Part[] } }[] } }
type Result = { text: string; lines: SystemOcrLine[] }
export function decodeQwen(
  data: Reply,
  width: number,
  height: number,
  requireBoxes: boolean
): Result {
  const choice = data?.output?.choices?.[0]
  const parts = choice?.message?.content
  if (
    !Array.isArray(parts) ||
    !parts.length ||
    (choice?.finish_reason && choice.finish_reason !== 'stop')
  )
    throw new Error('千问 OCR 返回不完整，请检查模型或更换图片')
  const lines: SystemOcrLine[] = []
  const text: string[] = []
  for (const part of parts) {
    const info = part.ocr_result
    const words = info?.words_info
    if (!Array.isArray(words) || !words.length) {
      if (requireBoxes) throw new Error('千问 OCR 未返回文字坐标，无法核对微信会话')
      const plain = info?.processed_text || part.text
      if (typeof plain === 'string' && plain.trim()) text.push(plain.trim())
      continue
    }
    for (const word of words) {
      const value = word.text?.trim()
      if (!value) continue
      text.push(value)
      const points = word.location
      if (!Array.isArray(points) || points.length !== 8 || !points.every(Number.isFinite)) {
        if (requireBoxes) throw new Error('千问 OCR 文字坐标无效')
        continue
      }
      const xs = [points[0], points[2], points[4], points[6]],
        ys = [points[1], points[3], points[5], points[7]]
      const x = Math.max(0, Math.min(...xs)),
        y = Math.max(0, Math.min(...ys))
      const w = Math.min(width, Math.max(...xs)) - x,
        h = Math.min(height, Math.max(...ys)) - y
      if (w <= 0 || h <= 0) {
        if (requireBoxes) throw new Error('千问 OCR 文字坐标超出图片')
        continue
      }
      lines.push({
        text: value,
        confidence: 1,
        boundingBox: { x: x / width, y: y / height, width: w / width, height: h / height }
      })
    }
  }
  if (!text.length) throw new Error('千问 OCR 未识别到文字')
  return { text: text.join('\n'), lines }
}
export async function callQwen(
  config: Secret,
  image: string,
  width: number,
  height: number,
  desktop: boolean
): Promise<Result> {
  const url = qwenEndpoint(config)
  if (
    !/^data:image\/(png|jpeg|webp|bmp|gif);base64,[a-z0-9+/]+=*$/i.test(image) ||
    image.length > 14 * 1024 * 1024
  )
    throw new Error('请使用 10 MB 以内的本地图片')
  const signal = AbortSignal.timeout(desktop ? 15000 : 45000)
  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      signal,
      headers: { Authorization: 'Bearer ' + config.apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.model,
        input: { messages: [{ role: 'user', content: [{ image, enable_rotate: false }] }] },
        parameters: { ocr_options: { task: 'advanced_recognition' } }
      })
    })
  } catch {
    throw new Error(signal.aborted ? '千问 OCR 请求超时' : '无法连接阿里云百炼，请检查网络和地域')
  }
  if (!response.ok) {
    const message: Record<number, string> = {
      400: '请检查模型、地域和图片格式',
      401: '请检查 API Key 是否与所选地域一致',
      403: '请检查业务空间和模型权限',
      404: '请检查模型和业务空间 ID',
      429: '请求受限，请稍后重试或检查额度'
    }
    throw new Error(
      '千问 OCR 请求失败（' +
        response.status +
        '）' +
        (message[response.status] || '请检查服务状态')
    )
  }
  try {
    return decodeQwen((await response.json()) as Reply, width, height, desktop)
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('千问 OCR')) throw err
    throw new Error('千问 OCR 返回格式异常或读取超时')
  }
}

// An active desktop task must never silently change providers midway.
export function desktopQwen():
  | ((image: Electron.NativeImage) => Promise<SystemOcrLine[]>)
  | undefined {
  const config = read()
  if (!config.enabled) return
  return async (image) => {
    const current = read()
    if (JSON.stringify(current) !== JSON.stringify(config))
      throw new Error('OCR 配置已改变，请重新发起推广')
    const { width, height } = image.getSize()
    const result = await callQwen(
      config,
      'data:image/png;base64,' + image.toPNG().toString('base64'),
      width,
      height,
      true
    )
    if (JSON.stringify(read()) !== JSON.stringify(config))
      throw new Error('OCR 配置已改变，请重新核对')
    return result.lines
  }
}
export async function previewQwen(input: QwenOcrInput, image: string): Promise<QwenOcrPreview> {
  const start = Date.now()
  try {
    if (
      typeof image !== 'string' ||
      image.length > 14 * 1024 * 1024 ||
      !image.startsWith('data:image/')
    )
      throw new Error('请选择 10 MB 以内的图片')
    const config = resolve(input)
    const { width, height } = nativeImage.createFromDataURL(image).getSize()
    const result = await callQwen(config, image, width, height, false)
    return { text: result.text, durationMs: Date.now() - start, lineCount: result.lines.length }
  } catch (e) {
    return {
      error:
        e instanceof Error && /^(千问 OCR|请|美国地域|无法)/.test(e.message)
          ? e.message
          : '千问 OCR 测试失败，请检查配置和图片',
      text: '',
      lineCount: 0,
      durationMs: Date.now() - start
    }
  }
}
