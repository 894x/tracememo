import { endpointError, type CustomOcrConfig } from '../../shared/ocr-provider'
import type { SystemOcrLine } from '../../shared/system-ocr'

type Row = {
  text?: string
  box?: number[]
  confidence?: number
  boundingBox?: SystemOcrLine['boundingBox']
}
type PaddlePage = {
  rec_texts?: string[]
  rec_scores?: number[]
  rec_boxes?: number[][]
  rec_polys?: number[][][]
}
type Reply = {
  text?: string
  lines?: Row[]
  errorCode?: number
  result?: { ocrResults?: { prunedResult?: PaddlePage }[] }
}

function paddleRows(data: Reply): Row[] {
  const pages = data?.result?.ocrResults
  const page = pages?.[0]?.prunedResult
  if (
    (data.errorCode != null && data.errorCode !== 0) ||
    pages?.length !== 1 ||
    !Array.isArray(page?.rec_texts)
  )
    throw new Error('PaddleOCR 返回格式异常，请检查 /ocr 接口')
  return page.rec_texts.map((text, i) => {
    const poly = page.rec_polys?.[i]
    const box = page.rec_boxes?.[i] ?? (Array.isArray(poly) ? poly.flat() : undefined)
    return { text, confidence: page.rec_scores?.[i], box }
  })
}

function coordinates(
  { box, boundingBox }: Row,
  width: number,
  height: number
): SystemOcrLine['boundingBox'] | undefined {
  if (boundingBox) {
    const { x, y, width: w, height: h } = boundingBox
    if (
      [x, y, w, h].every(Number.isFinite) &&
      x >= 0 &&
      y >= 0 &&
      w > 0 &&
      h > 0 &&
      x + w <= 1 &&
      y + h <= 1
    )
      return { x, y, width: w, height: h }
    return
  }
  if (!Array.isArray(box) || ![4, 8].includes(box.length) || !box.every(Number.isFinite)) return
  const xs = box.filter((_, i) => i % 2 === 0),
    ys = box.filter((_, i) => i % 2 === 1)
  const x = Math.min(...xs),
    y = Math.min(...ys),
    right = Math.max(...xs),
    bottom = Math.max(...ys)
  if (
    x < 0 ||
    y < 0 ||
    right > width ||
    bottom > height ||
    x >= right ||
    y >= bottom ||
    (box.length === 4 && (box[0] !== x || box[1] !== y))
  )
    return
  return { x: x / width, y: y / height, width: (right - x) / width, height: (bottom - y) / height }
}

export function decodeCustom(
  data: Reply,
  protocol: CustomOcrConfig['protocol'],
  width: number,
  height: number,
  desktop: boolean
): { text: string; lines: SystemOcrLine[] } {
  const rows = protocol === 'paddle' ? paddleRows(data) : data?.lines
  const lines: SystemOcrLine[] = []
  const text: string[] = []
  if (Array.isArray(rows)) {
    for (const row of rows) {
      if (typeof row?.text !== 'string') throw new Error('自定义 OCR 返回了无效文字行')
      const value = row.text.trim()
      if (!value) continue
      text.push(value)
      const boundingBox = coordinates(row, width, height)
      const score = row.confidence ?? 1
      if (boundingBox && Number.isFinite(score) && score >= 0 && score <= 1)
        lines.push({ text: value, confidence: score, boundingBox })
    }
  }
  if (!text.length && protocol === 'json' && typeof data?.text === 'string' && data.text.trim())
    text.push(data.text.trim())
  if (!text.length) throw new Error('自定义 OCR 未返回文字，请检查接口协议和图片')
  if (lines.length !== text.length) {
    if (desktop) throw new Error('自定义 OCR 文字坐标缺失或无效，已停止核对')
    return { text: text.join('\n'), lines: [] }
  }
  return { text: text.join('\n'), lines }
}

export async function callCustom(
  config: CustomOcrConfig & { apiKey: string },
  image: string,
  width: number,
  height: number,
  desktop: boolean
): Promise<{ text: string; lines: SystemOcrLine[] }> {
  const error = endpointError(config.endpoint)
  if (error) throw new Error(error)
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (config.auth === 'bearer') headers.Authorization = 'Bearer ' + config.apiKey
  if (config.auth === 'apiKey') headers['X-API-Key'] = config.apiKey
  const body =
    config.protocol === 'paddle'
      ? {
          file: image.split(',')[1],
          fileType: 1,
          useDocOrientationClassify: false,
          useDocUnwarping: false,
          useTextlineOrientation: false,
          visualize: false
        }
      : { image, model: config.model || undefined }
  const signal = AbortSignal.timeout(desktop ? 15000 : 45000)
  let response: Response
  try {
    response = await fetch(config.endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      redirect: 'error',
      signal
    })
  } catch {
    throw new Error(
      signal.aborted ? '自定义 OCR 请求超时' : '无法连接 OCR 服务，请检查接口地址和服务状态'
    )
  }
  if (!response.ok)
    throw new Error('自定义 OCR 请求失败（' + response.status + '），请检查地址、权限和模型')
  try {
    return decodeCustom(await response.json(), config.protocol, width, height, desktop)
  } catch (e) {
    if (e instanceof Error && /^(自定义 OCR|PaddleOCR)/.test(e.message)) throw e
    throw new Error('自定义 OCR 返回格式异常或读取超时')
  }
}
