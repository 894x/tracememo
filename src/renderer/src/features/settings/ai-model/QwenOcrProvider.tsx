import { useEffect, useState, type ReactElement } from 'react'
import {
  ocrModels,
  ocrRegions,
  defaultOcrConfig,
  type QwenOcrInput,
  type QwenOcrStatus,
  type QwenOcrPreview
} from '../../../../../shared/qwen-ocr'
import {
  Button,
  Input,
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
  SelectItem,
  Switch
} from '../../../components/ui'
import { ModelIcon } from '../../../components/ui/ModelIcon'
import { Monitor, Trash2 } from '../../../components/ui/icons'
import { useConfirmation } from '../../../components/ui/useConfirmation'
import { LocalImageTextRecognition } from './LocalImageTextRecognition'

function sample(): string {
  const canvas = document.createElement('canvas')
  canvas.width = 480
  canvas.height = 100
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, 480, 100)
  ctx.fillStyle = '#182337'
  ctx.font = '32px Microsoft YaHei, sans-serif'
  ctx.fillText('TraceMemo 测试群 (123)', 25, 61)
  return canvas.toDataURL('image/png')
}

export function QwenOcrProvider(): ReactElement {
  const [stored, setStored] = useState<QwenOcrStatus>({ ...defaultOcrConfig, hasKey: false })
  const [draft, set] = useState<QwenOcrInput>(defaultOcrConfig)
  const [message, notify] = useState('')
  const [error, fail] = useState('')
  const [busy, lock] = useState(false)
  const [image, selectImage] = useState<File>()
  const [result, preview] = useState<QwenOcrPreview>()
  const [expand, show] = useState(false)
  const [unreadable, markUnreadable] = useState(false)
  const ask = useConfirmation()
  const load = (s: QwenOcrStatus): void => {
    setStored(s)
    markUnreadable(!!s.error)
    set({ enabled: s.enabled, region: s.region, workspace: s.workspace, model: s.model })
    fail(s.error || '')
  }
  useEffect(() => {
    let active = true
    void window.api
      .getQwenOcrStatus?.()
      .then((s) => {
        if (active) load(s)
      })
      .catch(() => {
        if (active) fail('无法读取千问 OCR 设置')
      })
    return () => {
      active = false
    }
  }, [])
  const patch = (change: Partial<QwenOcrInput>): void => {
    set({ ...draft, ...change })
    notify('')
    fail('')
    preview(undefined)
  }
  const ready =
    !!(draft.apiKey?.trim() || stored.hasKey) &&
    (!draft.workspace || /^[a-z0-9][a-z0-9-]{0,62}$/i.test(draft.workspace)) &&
    (draft.region !== 'us-east-1' || !!draft.workspace)
  const save = async (clear = false): Promise<void> => {
    if (busy) return
    if (
      clear &&
      !(await ask({
        title: '清除千问 OCR 配置？',
        description: '删除保存的密钥并恢复系统 OCR。',
        action: '清除配置',
        destructive: true
      }))
    )
      return
    if (
      !clear &&
      draft.enabled &&
      !(await ask({
        title: '启用千问云端 OCR？',
        description:
          '本设备各微信账号进行本地自动发送时，会将搜索框或会话标题截图发送至阿里云百炼（' +
          ocrRegions[draft.region] +
          '）。可能包含昵称和群名，每次核对可能多次请求并产生费用。',
        action: '确认启用'
      }))
    )
      return
    lock(true)
    fail('')
    notify('')
    try {
      const status = await window.api.saveQwenOcr(clear ? null : draft)
      if (status.error) {
        fail(status.error)
        return
      }
      load(status)
      preview(undefined)
      selectImage(undefined)
      notify(status.enabled ? '千问 OCR 已启用' : '当前使用系统 OCR')
    } catch {
      fail('保存失败，请重试')
    } finally {
      lock(false)
    }
  }
  const test = async (): Promise<void> => {
    lock(true)
    fail('')
    notify('')
    preview(undefined)
    try {
      if (image && (!image.size || image.size > 10 * 1024 * 1024)) {
        fail('请选择 10 MB 以内的图片')
        return
      }
      const data = image
        ? await new Promise<string>((resolve, reject) => {
            const reader = new FileReader()
            reader.onerror = () => reject(Error())
            reader.onload = () => resolve(String(reader.result))
            reader.readAsDataURL(image)
          })
        : sample()
      const status = await window.api.previewQwenOcr(expand ? draft : stored, data)
      if (status.error) fail(status.error)
      else preview(status)
    } catch {
      fail('读取图片或测试失败，请检查配置')
    } finally {
      lock(false)
    }
  }
  return (
    <>
      <section className="settings-card local-ocr-test" aria-label="OCR 供应商">
        <header>
          <div>
            <h2>OCR 供应商</h2>
            <p>
              {stored.enabled
                ? '阿里云百炼 · ' + stored.model + ' · ' + ocrRegions[stored.region]
                : '当前使用本机系统 OCR'}
            </p>
          </div>
          <Button variant="outline" onClick={() => show(!expand)} aria-expanded={expand}>
            <ModelIcon provider="qwen" />
            {expand ? '收起设置' : '配置千问 OCR'}
          </Button>
        </header>
        {expand && (
          <div className="grid gap-3 text-sm" inert={busy}>
            <div className="flex gap-3 items-center">
              <Switch
                aria-label="启用千问 OCR"
                checked={draft.enabled}
                onCheckedChange={(enabled) => patch({ enabled })}
              />
              <b>启用千问 OCR</b>
              <small>保存后生效</small>
            </div>
            <p className="local-ocr-privacy">
              启用后，微信本地自动发送改用千问核对搜索框和会话标题截图。云端异常时暂停发送。聊天图片后台索引和扩展仍在本机识别。
            </p>
            <div
              className="grid gap-3"
              style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,220px),1fr))' }}
            >
              <div className="grid gap-1">
                服务地域
                <Select
                  value={draft.region}
                  icon={<Monitor size={15} />}
                  onValueChange={(region) => patch({ region: region as QwenOcrInput['region'] })}
                >
                  <SelectTrigger aria-label="OCR 地域">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(ocrRegions).map(([id, label]) => (
                      <SelectItem key={id} value={id} icon={<Monitor size={15} />}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1">
                高精识别模型
                <Select
                  value={draft.model}
                  icon={<ModelIcon provider="qwen" />}
                  onValueChange={(model) => patch({ model: model as QwenOcrInput['model'] })}
                >
                  <SelectTrigger aria-label="OCR 模型">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ocrModels.map((id) => (
                      <SelectItem key={id} value={id} icon={<ModelIcon provider="qwen" />}>
                        {id}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <label className="grid gap-1">
              业务空间 ID
              <Input
                aria-label="业务空间 ID"
                placeholder={
                  draft.region === 'us-east-1' ? '美国地域必填' : '可选，留空使用该地域公共域名'
                }
                value={draft.workspace}
                onChange={(e) => patch({ workspace: e.target.value.trim() })}
              />
            </label>
            <label className="grid gap-1">
              百炼 API Key
              <Input
                type="password"
                autoComplete="off"
                aria-label="百炼 API Key"
                value={draft.apiKey || ''}
                onChange={(e) => patch({ apiKey: e.target.value })}
                placeholder={stored.hasKey ? '已加密保存，留空沿用' : '填写对应地域的 API Key'}
              />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <Button disabled={!ready || busy} onClick={() => void save()}>
                保存 OCR 配置
              </Button>
              {(stored.hasKey || unreadable) && (
                <Button variant="ghost" onClick={() => void save(true)}>
                  <Trash2 size={15} />
                  清除密钥
                </Button>
              )}
            </div>
          </div>
        )}
        {(stored.enabled || expand) && (
          <div className="grid gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <label className="cursor-pointer text-sm text-primary truncate">
                选择测试图片
                <input
                  type="file"
                  disabled={busy}
                  className="sr-only"
                  aria-label="千问测试图片"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    selectImage(e.target.files?.[0])
                    preview(undefined)
                    e.target.value = ''
                  }}
                />
              </label>
              <span className="text-xs truncate max-w-48">{image?.name || '内置示例图'}</span>
              {image && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    selectImage(undefined)
                    preview(undefined)
                  }}
                >
                  移除
                </Button>
              )}
              <Button
                className="ml-auto"
                variant="outline"
                disabled={!(expand ? ready : stored.hasKey) || busy}
                onClick={() => void test()}
              >
                {busy ? '处理中…' : '测试千问 OCR'}
              </Button>
            </div>
            <p className="local-ocr-hint">
              测试会向百炼（{ocrRegions[expand ? draft.region : stored.region]}
              ）发送所选图片或内置示例图，可能产生费用。不会操作微信。
            </p>
            {result && (
              <div className="local-ocr-result">
                <b>
                  识别耗时 {result.durationMs} ms · {result.lineCount} 行坐标
                </b>
                {!result.lineCount && <p role="alert">缺少文字坐标，无法用于微信标题核对。</p>}
                <pre className="local-ocr-text">{result.text}</pre>
              </div>
            )}
          </div>
        )}
        {message && <p role="status">{message}</p>}
        {error && (
          <p role="alert" className="local-ocr-error">
            {error}
          </p>
        )}
      </section>
      {!stored.enabled && <LocalImageTextRecognition />}
    </>
  )
}
