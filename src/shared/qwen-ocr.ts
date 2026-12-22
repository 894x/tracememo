export const ocrModels = ['qwen3.5-ocr', 'qwen-vl-ocr-2025-11-20'] as const
export const ocrRegions = {
  'cn-beijing': '北京',
  'ap-southeast-1': '新加坡',
  'us-east-1': '美国（弗吉尼亚）'
} as const
export interface QwenOcrConfig {
  enabled: boolean
  region: keyof typeof ocrRegions
  model: (typeof ocrModels)[number]
  workspace: string
}
export const defaultOcrConfig: QwenOcrConfig = {
  enabled: false,
  region: 'cn-beijing',
  model: ocrModels[0],
  workspace: ''
}
export interface QwenOcrStatus extends QwenOcrConfig {
  hasKey: boolean
  error?: string
}
export interface QwenOcrInput extends QwenOcrConfig {
  apiKey?: string
}
export interface QwenOcrPreview {
  text: string
  durationMs: number
  lineCount: number
  error?: string
}
