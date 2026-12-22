import { useEffect, useState, type ReactElement } from 'react'
import { Button, SegmentedControl, SegmentedControlItem } from '../../components/ui'
import { ExternalLink, Monitor, RefreshCw, Send } from '../../components/ui/icons'
import { focusWechat, type PromotionMode } from './promotions'

export function PromotionModePicker({
  value,
  onChange,
  disabled
}: {
  value: PromotionMode
  onChange: (mode: PromotionMode) => void
  disabled?: boolean
}): ReactElement {
  const [ocr, setOcr] = useState('')
  useEffect(() => {
    let active = true
    void window.api
      .getOcrStatus?.()
      .then((s) => {
        if (active)
          setOcr(
            s.error
              ? 'OCR 配置异常'
              : s.active === 'system'
                ? ''
                : s.active === 'qwen'
                  ? '千问 OCR'
                  : '自定义 OCR'
          )
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])
  return (
    <SegmentedControl
      aria-label="渠道推广方式"
      value={value}
      disabled={disabled}
      onValueChange={(next) => onChange(next === 'external' ? 'external' : 'assisted')}
    >
      <SegmentedControlItem value="assisted" className="gap-2">
        <Monitor size={16} />
        {ocr ? '本地自动发送 · ' + ocr : '本地自动发送'}
      </SegmentedControlItem>
      <SegmentedControlItem value="external" className="gap-2">
        <Send size={16} />
        外部发送接口
      </SegmentedControlItem>
    </SegmentedControl>
  )
}

export function WechatDesktopCard(): ReactElement {
  const [status, setStatus] = useState<{ running: boolean; version: string } | null>(null)
  const [revision, setRevision] = useState(0)
  const [checking, setChecking] = useState(true)
  const [opening, setOpening] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => {
    let active = true
    async function check(): Promise<void> {
      setChecking(true)
      setMessage('')
      try {
        const result = await window.api.getWechatDesktopStatus()
        if (active) setStatus(result)
      } catch {
        if (active) setStatus(null)
      } finally {
        if (active) setChecking(false)
      }
    }
    void check()
    return () => {
      active = false
    }
  }, [revision])
  const test = async (): Promise<void> => {
    setOpening(true)
    const focused = await focusWechat()
    setMessage(focused ? '已切换到微信窗口' : '请从系统托盘打开微信主窗口，再试一次。')
    setOpening(false)
  }
  return (
    <>
      <h2 className="settings-section-heading">电脑微信</h2>
      <section className="settings-card grid gap-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <strong role="status" className="flex items-center gap-2 text-base">
            <Monitor size={19} />
            {checking
              ? '正在检测…'
              : !status
                ? '检测失败'
                : status.running
                  ? '微信正在运行'
                  : '未检测到微信进程'}
          </strong>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={checking || opening}
              onClick={() => setRevision((n) => n + 1)}
            >
              <RefreshCw size={15} />
              重新检测
            </Button>
            <Button
              size="sm"
              disabled={checking || opening || !status?.running}
              onClick={() => void test()}
            >
              <ExternalLink size={15} />
              {opening ? '切换中…' : '测试切换到微信'}
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[
            ['微信版本', checking ? '检测中' : status?.version || '未知'],
            ['推广内容', '文字文案'],
            ['发送确认', '匹配目标会话新消息']
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg bg-surface px-3 py-2">
              <span className="block text-xs text-muted-foreground">{label}</span>
              <strong className="mt-1 block text-sm">{value}</strong>
            </div>
          ))}
        </div>
        {message && <p role="status">{message}</p>}
      </section>
      <h2 className="settings-section-heading">如何推广</h2>
      <section className="settings-card grid gap-3 text-sm">
        <p>
          在「推广」编写文案，选择好友、群聊或保存的分组。也可以在「渠道」勾选报价后点击「生成推广」。
        </p>
        <p>
          请登录当前账号，打开微信主窗口并设置回车发送。确认发送后会依次搜索会话、核对标题、粘贴并发送。操作期间请勿切换窗口或使用键鼠。
        </p>
        <p>在「推广任务」查看结果。会话同名、标题识别失败或发送结果待核对时会暂停后续任务。</p>
      </section>
      <p className="settings-footnote">
        本地自动发送使用剪贴板，默认使用 Windows 文字识别，也可在「AI 模型 → OCR
        供应商」启用千问云端识别。日报和档案发送需单独配置外部接口。
      </p>
    </>
  )
}
