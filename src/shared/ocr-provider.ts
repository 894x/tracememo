export const ocrModels = ['qwen3.5-ocr', 'qwen-vl-ocr-2025-11-20'] as const
export const ocrRegions = {
  'cn-beijing': '北京',
  'ap-southeast-1': '新加坡',
  'us-east-1': '美国（弗吉尼亚）'
} as const
export interface QwenOcrConfig {
  kind: 'qwen'
  id: 'qwen'
  region: keyof typeof ocrRegions
  model: (typeof ocrModels)[number]
  workspace: string
}
export const defaultOcrConfig: QwenOcrConfig = {
  kind: 'qwen',
  id: 'qwen',
  region: 'cn-beijing',
  model: ocrModels[0],
  workspace: ''
}

export const ocrProtocols = { paddle: 'PaddleOCR 服务', json: '通用 HTTP JSON' } as const
export const ocrAuth = { none: '无需鉴权', bearer: 'Bearer Token', apiKey: 'X-API-Key' } as const

export interface CustomOcrConfig {
  kind: 'custom'
  id: string
  name: string
  protocol: keyof typeof ocrProtocols
  auth: keyof typeof ocrAuth
  model: string
  endpoint: string
}
export type OcrProvider = QwenOcrConfig | CustomOcrConfig
export type OcrInput = OcrProvider & { apiKey?: string }
export type OcrProfile = OcrProvider & { hasKey: boolean }
export interface OcrStatus {
  active: string
  profiles: OcrProfile[]
  error?: string
}
export type OcrChange =
  | { action: 'save'; input: OcrInput; activate: boolean }
  | { action: 'select' | 'delete'; id: string }
  | { action: 'reset' }
export const ocrName = (provider: OcrProvider): string =>
  provider.kind === 'qwen' ? '千问 OCR' : provider.name
export const ocrTarget = (provider: OcrProvider): string =>
  provider.kind === 'qwen' ? '阿里云百炼 · ' + ocrRegions[provider.region] : provider.endpoint

export function endpointError(value: string): string {
  try {
    const url = new URL(value)
    if (
      !/^https?:\/\//i.test(value) ||
      /[\\\s?#]/.test(value) ||
      url.username ||
      url.password ||
      value.length > 2048
    )
      return '请填写完整接口地址，去掉账号、密码、查询参数和片段'
    const local =
      /^(localhost|\[::1\]|(?:127|10|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.[\d.]+)$/.test(
        url.hostname
      )
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local))
      return '公网接口请使用 HTTPS，HTTP 仅支持本机或内网 IPv4 地址'
    return ''
  } catch {
    return '请填写完整的 HTTP 或 HTTPS 接口地址'
  }
}
export interface OcrPreview {
  text: string
  durationMs: number
  lineCount: number
  error?: string
}
