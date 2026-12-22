import { useEffect, useState, type ReactElement } from 'react'
import {
  defaultOcrConfig,
  ocrModels,
  ocrRegions,
  ocrProtocols,
  ocrAuth,
  endpointError,
  ocrName,
  ocrTarget,
  type CustomOcrConfig,
  type OcrProvider,
  type OcrChange,
  type OcrStatus,
  type OcrInput,
  type OcrPreview
} from '../../../../../shared/ocr-provider'
import {
  Button,
  Input,
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
  SelectItem
} from '../../../components/ui'
import { ModelIcon } from '../../../components/ui/ModelIcon'
import { Monitor, Trash2, Plus, Link2, KeyRound, Boxes } from '../../../components/ui/icons'
import { useConfirmation } from '../../../components/ui/useConfirmation'
import { LocalImageTextRecognition } from './LocalImageTextRecognition'

const preset: CustomOcrConfig = {
  id: '',
  kind: 'custom',
  name: '',
  endpoint: '',
  model: '',
  auth: 'none',
  protocol: 'paddle'
}
const grid = { gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,210px),1fr))' }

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

function Choice<K extends string>({
  label,
  options,
  value,
  onChange,
  icon
}: {
  label: string
  options: Record<K, string>
  value: K
  onChange: (value: K) => void
  icon: ReactElement
}): ReactElement {
  return (
    <div className="grid min-w-0 gap-1">
      {label}
      <Select value={value} icon={icon} onValueChange={(v) => onChange(v as K)}>
        <SelectTrigger aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Object.keys(options).map((key) => (
            <SelectItem key={key} value={key} icon={icon}>
              {options[key as K]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

function Connection({
  draft,
  update,
  retained
}: {
  retained?: boolean
  draft: OcrInput
  update: (next: OcrInput) => void
}): ReactElement {
  const keyField = (
    <label className="grid gap-1">
      {draft.kind === 'qwen' ? '百炼 API Key' : 'API Key'}
      <Input
        aria-label={draft.kind === 'qwen' ? '百炼 API Key' : 'API Key'}
        type="password"
        autoComplete="off"
        value={draft.apiKey || ''}
        onChange={(e) => update({ ...draft, apiKey: e.target.value })}
        placeholder={retained ? '已加密保存，留空沿用' : '填写当前服务的密钥'}
      />
    </label>
  )
  if (draft.kind === 'qwen')
    return (
      <>
        <div className="grid gap-3" style={grid}>
          <Choice
            label="服务地域"
            options={ocrRegions}
            value={draft.region}
            onChange={(region) => update({ ...draft, region })}
            icon={<Monitor size={15} />}
          />
          <Choice
            label="OCR 模型"
            options={
              Object.fromEntries(ocrModels.map((m) => [m, m])) as Record<typeof draft.model, string>
            }
            value={draft.model}
            onChange={(model) => update({ ...draft, model })}
            icon={<ModelIcon provider="qwen" />}
          />
        </div>
        <label className="grid gap-1">
          业务空间 ID
          <Input
            aria-label="业务空间 ID"
            placeholder={
              draft.region === 'us-east-1' ? '美国地域必填' : '可选，留空使用该地域公共域名'
            }
            value={draft.workspace}
            onChange={(e) => update({ ...draft, workspace: e.target.value.trim() })}
          />
        </label>
        {keyField}
      </>
    )
  return (
    <>
      <div className="grid gap-3" style={grid}>
        <label className="grid gap-1">
          服务名称
          <Input
            aria-label="服务名称"
            value={draft.name}
            maxLength={60}
            placeholder="如 本机 OCR"
            onChange={(e) => update({ ...draft, name: e.target.value })}
          />
        </label>
        <Choice
          label="接口协议"
          options={ocrProtocols}
          value={draft.protocol}
          onChange={(protocol) => update({ ...draft, protocol })}
          icon={<Boxes size={15} />}
        />
      </div>
      <label className="grid gap-1">
        接口地址
        <Input
          aria-label="接口地址"
          value={draft.endpoint}
          placeholder="http://127.0.0.1:8080/ocr"
          spellCheck={false}
          onChange={(e) => update({ ...draft, endpoint: e.target.value.trim(), apiKey: '' })}
        />
      </label>
      <p className="local-ocr-hint">
        {(draft.endpoint && endpointError(draft.endpoint)) ||
          (draft.endpoint.startsWith('http:')
            ? 'HTTP 明文传输，仅在可信网络使用。'
            : '填写完整的 POST 地址。公网请使用 HTTPS。')}
      </p>
      <div className="grid gap-3" style={grid}>
        <Choice
          label="鉴权方式"
          options={ocrAuth}
          value={draft.auth}
          onChange={(auth) => update({ ...draft, auth, apiKey: '' })}
          icon={<KeyRound size={15} />}
        />
        {draft.protocol === 'json' && (
          <label className="grid gap-1">
            模型名称（可选）
            <Input
              aria-label="模型名称"
              maxLength={160}
              value={draft.model}
              placeholder="留空使用服务端默认模型"
              onChange={(e) => update({ ...draft, model: e.target.value })}
            />
          </label>
        )}
        {draft.auth !== 'none' && keyField}
      </div>
      <details className="local-ocr-hint min-w-0">
        <summary className="cursor-pointer text-primary">查看接口格式与文字坐标要求</summary>
        {draft.protocol === 'paddle' ? (
          <p className="break-all mt-2">
            向 /ocr 发送 Base64 图片和 fileType 1。读取 result.ocrResults[0].prunedResult 中的
            rec_texts、rec_boxes 或 rec_polys。模型由服务端指定。
          </p>
        ) : (
          <>
            <pre className="local-ocr-text">
              {'POST ' +
                JSON.stringify({
                  image: 'data:image/png;base64,...',
                  model: draft.model.trim() || undefined
                }) +
                '\n返回 ' +
                JSON.stringify({ lines: [{ text: '测试群', box: [10, 8, 110, 32] }] })}
            </pre>
            <p>box 按原图像素填写左、上、右、下边界。仅返回 text 可预览文字，无法核对微信会话。</p>
          </>
        )}
      </details>
    </>
  )
}

function confirmation(provider: OcrProvider): string {
  return (
    '本机各微信账号使用本地自动发送时，搜索框和会话标题的局部截图将发往 ' +
    ocrTarget(provider) +
    '。截图可能包含昵称和群名，服务可能计费。请确认你信任该服务。'
  )
}

function Editor({
  provider,
  stored,
  save,
  cancel
}: {
  provider: OcrProvider
  stored: OcrStatus
  save: (change: OcrChange) => Promise<void>
  cancel: () => void
}): ReactElement {
  const [draft, set] = useState<OcrInput>(provider)
  const [image, selectImage] = useState<File>()
  const [result, preview] = useState<OcrPreview>()
  const [busy, lock] = useState(false)
  const [error, fail] = useState('')
  const ask = useConfirmation()
  const previous = stored.profiles.find((p) => p.id === draft.id)
  const active = stored.active === draft.id
  const needsKey = draft.kind === 'qwen' || draft.auth !== 'none'
  const retained =
    previous?.hasKey &&
    (draft.kind === 'qwen' ||
      (previous.kind === 'custom' &&
        previous.endpoint === draft.endpoint &&
        previous.auth === draft.auth))
  const ready =
    (!needsKey || retained || !!draft.apiKey?.trim()) &&
    (draft.kind === 'custom'
      ? !!draft.name.trim() && !endpointError(draft.endpoint)
      : (!draft.workspace || /^[a-z0-9][a-z0-9-]{0,62}$/i.test(draft.workspace)) &&
        (draft.region !== 'us-east-1' || !!draft.workspace))
  const update = (next: OcrInput): void => {
    set(next)
    fail('')
    preview(undefined)
  }
  const submit = async (activate: boolean): Promise<void> => {
    if (
      activate &&
      !(await ask({
        title: '启用' + ocrName(draft) + '？',
        description: confirmation(draft),
        action: '确认启用'
      }))
    )
      return
    await save({ action: 'save', input: draft, activate })
  }
  const remove = async (): Promise<void> => {
    if (
      await ask({
        title: '删除' + ocrName(draft) + '配置？',
        description: '将删除该服务在本机保存的配置和密钥。' + (active ? '随后恢复系统 OCR。' : ''),
        action: '确认删除',
        destructive: true
      })
    )
      await save({ action: 'delete', id: draft.id })
  }
  const test = async (): Promise<void> => {
    lock(true)
    fail('')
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
      const status = await window.api.previewOcr(draft, data)
      if (status.error) fail(status.error)
      else preview(status)
    } catch {
      fail('读取图片或测试失败，请检查配置')
    } finally {
      lock(false)
    }
  }

  return (
    <div className="grid min-w-0 gap-3 text-sm" inert={busy}>
      <h3 className="font-medium">
        {draft.kind === 'qwen' ? '配置千问 OCR' : previous ? '编辑自定义服务' : '添加自定义服务'}
      </h3>
      <Connection draft={draft} update={update} retained={retained} />
      <div className="grid gap-2 min-w-0 rounded-xl p-3 bg-[var(--wxex-bg-sidebar)]">
        <div className="flex flex-wrap items-center gap-2">
          <label className="cursor-pointer text-sm text-primary truncate">
            选择测试图片
            <input
              type="file"
              disabled={busy}
              className="sr-only"
              aria-label="OCR 测试图片"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                fail('')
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
                fail('')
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
            disabled={!ready || busy}
            onClick={() => void test()}
          >
            {busy ? '处理中…' : '测试识别'}
          </Button>
        </div>

        <p className="local-ocr-hint break-all">
          测试会将示例图或所选图片发往 {ocrTarget(draft) || '所填接口'}
          ，可能产生费用。不会操作微信。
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
      {error && (
        <p className="local-ocr-error" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {previous && (
          <Button variant="ghost" onClick={() => void remove()}>
            <Trash2 size={15} />
            删除配置
          </Button>
        )}
        <Button variant="ghost" className="ml-auto" onClick={cancel}>
          取消
        </Button>
        {!active && (
          <Button variant="outline" disabled={!ready} onClick={() => void submit(false)}>
            仅保存
          </Button>
        )}
        <Button
          disabled={!ready || !!error || result?.lineCount === 0}
          onClick={() => void submit(true)}
        >
          {active ? '保存修改' : '保存并启用'}
        </Button>
      </div>
    </div>
  )
}

export function OcrProviders(): ReactElement {
  const [stored, load] = useState<OcrStatus>({ active: 'system', profiles: [] })
  const [editor, edit] = useState<OcrProvider>()
  const [message, notify] = useState('')
  const [error, fail] = useState('')
  const [busy, lock] = useState(false)
  const ask = useConfirmation()
  useEffect(() => {
    let active = true
    void window.api
      .getOcrStatus?.()
      .then((s) => {
        if (active) load(s)
      })
      .catch(() => {
        if (active) fail('无法读取 OCR 设置')
      })
    return () => {
      active = false
    }
  }, [])
  const open = (provider?: OcrProvider): void => {
    notify('')
    fail('')
    edit(provider)
  }
  const save = async (change: OcrChange): Promise<void> => {
    lock(true)
    fail('')
    notify('')
    try {
      const status = await window.api.changeOcr(change)
      if (status.error) {
        fail(status.error)
        return
      }
      load(status)
      edit(undefined)
      const enabled = status.profiles.find((p) => p.id === status.active)
      notify(
        change.action === 'save' && !change.activate
          ? '已保存，当前服务保持不变'
          : enabled
            ? ocrName(enabled) + ' 已启用'
            : '已恢复系统 OCR'
      )
    } catch {
      fail('保存失败，请重试')
    } finally {
      lock(false)
    }
  }
  const activate = async (provider?: OcrProvider): Promise<void> => {
    if (
      provider &&
      !(await ask({
        title: '启用' + ocrName(provider) + '？',
        description: confirmation(provider),
        action: '确认启用'
      }))
    )
      return
    await save({ action: 'select', id: provider?.id ?? 'system' })
  }
  const reset = async (): Promise<void> => {
    if (
      await ask({
        title: '重置所有 OCR 服务？',
        description: '清除本机保存的全部 OCR 配置和密钥，恢复系统识别。',
        action: '重置',
        destructive: true
      })
    )
      await save({ action: 'reset' })
  }
  const qwen = stored.profiles.find((p) => p.kind === 'qwen')
  const services = [
    undefined,
    qwen ?? defaultOcrConfig,
    ...stored.profiles.filter((p) => p.kind === 'custom')
  ]
  const current = stored.profiles.find((p) => p.id === stored.active)
  return (
    <>
      <section className="settings-card local-ocr-test" aria-label="OCR 供应商" inert={busy}>
        <header className="flex-wrap">
          <div className="min-w-0">
            <h2>OCR 供应商</h2>
            <p className="break-all">
              微信本地自动发送 ·{' '}
              {stored.error ? '配置不可用' : current ? ocrName(current) : '系统 OCR'}
            </p>
          </div>
          {!editor && !stored.error && (
            <Button variant="outline" onClick={() => open(preset)}>
              <Plus size={15} />
              添加自定义服务
            </Button>
          )}
        </header>
        {stored.error ? (
          <div>
            <p role="alert" className="local-ocr-error">
              {stored.error}
            </p>
            <Button variant="outline" onClick={() => void reset()}>
              重置配置
            </Button>
          </div>
        ) : editor ? (
          <Editor provider={editor} stored={stored} save={save} cancel={() => open()} />
        ) : (
          <div className="grid gap-2 min-w-0">
            {services.map((provider) => {
              const id = provider?.id ?? 'system'
              const name = provider ? ocrName(provider) : '系统 OCR'
              const selected = stored.active === id
              const configured = id !== 'qwen' || !!qwen
              return (
                <div
                  className="flex flex-wrap items-center gap-2 rounded-xl bg-[var(--wxex-bg-sidebar)] p-3"
                  key={id}
                >
                  <div className="flex flex-1 min-w-[min(100%,180px)] items-center gap-3">
                    <span className="text-primary shrink-0">
                      {!provider ? (
                        <Monitor size={18} />
                      ) : provider.kind === 'qwen' ? (
                        <ModelIcon provider="qwen" />
                      ) : (
                        <Link2 size={18} />
                      )}
                    </span>
                    <div className="min-w-0 grid gap-1">
                      <strong className="text-sm truncate" title={name}>
                        {name}
                      </strong>
                      <span
                        className="local-ocr-hint truncate"
                        title={provider ? ocrTarget(provider) : undefined}
                      >
                        {!provider
                          ? '使用本机识别，无需联网'
                          : provider.kind === 'qwen'
                            ? configured
                              ? provider.model + ' · ' + ocrRegions[provider.region]
                              : '阿里云百炼 · 未配置'
                            : ocrProtocols[provider.protocol] +
                              ' · ' +
                              (provider.model ? provider.model + ' · ' : '') +
                              provider.endpoint}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 ml-auto">
                    {selected ? (
                      <span className="local-ocr-capability supported">使用中</span>
                    ) : (
                      configured && (
                        <Button
                          size="sm"
                          variant="outline"
                          aria-label={'启用' + name}
                          onClick={() => void activate(provider)}
                        >
                          启用
                        </Button>
                      )
                    )}
                    {provider && (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={'配置' + name}
                        onClick={() => open(provider)}
                      >
                        {configured ? '编辑与测试' : '配置'}
                      </Button>
                    )}
                  </div>
                </div>
              )
            })}
            <p className="local-ocr-hint">
              仅用于核对微信搜索框和会话标题。识别异常时暂停发送，聊天图片索引和扩展仍使用本机识别。
            </p>
          </div>
        )}
        {message && (
          <p className="text-sm text-primary" role="status">
            {message}
          </p>
        )}
        {error && (
          <p className="local-ocr-error" role="alert">
            {error}
          </p>
        )}
      </section>
      {!stored.error && !editor && stored.active === 'system' && <LocalImageTextRecognition />}
    </>
  )
}
