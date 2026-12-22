import { useCallback, useEffect, useState, type ReactElement } from 'react'
import type {
  ProfileSummary,
  ProfileRequest,
  ProfilePreview
} from '../../../../../shared/profile-storage'
import { formatBytes } from '../../../components/search/searchFormatters'
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  DialogHeader,
  DialogDescription,
  DialogFooter
} from '../../../components/ui'

const titles = {
  move: '更改应用数据位置',
  default: '迁回系统盘',
  backup: '备份应用数据',
  restore: '恢复应用数据',
  cleanup: '清理副本'
}
const copies = { previous: '迁移前副本', backup: '手动备份', upgrade: '升级前备份' }
function describe(e: unknown): string {
  return e instanceof Error
    ? e.message.replace(/^Error invoking remote method '[^']+': Error: /, '')
    : '操作失败，请检查存储位置'
}
export function ProfileStorageCard(): ReactElement | null {
  const [summary, load] = useState<ProfileSummary>()
  const [busy, lock] = useState(false)
  const [error, fail] = useState('')
  const [plan, preview] = useState<ProfilePreview>()
  const refresh = useCallback(async () => {
    try {
      fail('')
      load(await window.api.getProfileStorage())
    } catch (e) {
      fail(describe(e))
    }
  }, [])
  useEffect(() => {
    if (typeof window.api?.getProfileStorage === 'function') void refresh()
  }, [refresh])
  const run = async (job: () => Promise<void>): Promise<void> => {
    lock(true)
    fail('')
    try {
      await job()
    } catch (e) {
      fail(describe(e))
    } finally {
      lock(false)
    }
  }
  const prepare = (request: ProfileRequest): void =>
    void run(async () => {
      const result = await window.api.prepareProfileStorage(request)
      if (result) preview(result)
    })
  const confirm = async (): Promise<void> => {
    if (!plan || busy) return
    lock(true)
    fail('')
    try {
      await window.api.confirmProfileStorage(plan.token)
    } catch (e) {
      fail(describe(e))
      preview(undefined)
      lock(false)
    }
  }
  if (!window.api?.getProfileStorage) return null
  const disabled = busy || !summary || !!summary.disabled
  const metrics = summary
    ? [
        { label: '应用数据合计', value: summary.bytes },
        { label: '渠道、推广等本地数据', value: summary.browser },
        { label: '本地模型', value: summary.models },
        { label: '渠道自动备份', value: summary.backups }
      ]
    : []
  return (
    <section className="local-index-card" aria-label="应用数据位置">
      <header className="local-index-card-head">
        <div className="local-index-card-title">
          <h3>应用数据位置</h3>
          <p>
            所有账号共用。包含资源库、采集规则、推广分组与记录、模型、配置和扩展。已单独迁出的索引保持原位置。
          </p>
        </div>
        {summary && (
          <span className={'local-index-badge ' + (summary.custom ? 'is-ok' : 'is-idle')}>
            <i className="local-index-badge-dot" />
            {summary.custom ? '自定义位置' : '系统位置'}
          </span>
        )}
      </header>
      {summary && (
        <div className="index-storage-path">
          <code className="index-storage-path-value" title={summary.root}>
            {summary.root}
          </code>
        </div>
      )}
      {!summary && !error && <p className="local-index-note">正在统计应用数据…</p>}
      {summary && !summary.disabled && (
        <div className="local-index-stats">
          {metrics.map((m) => (
            <div key={m.label} className="local-index-stat">
              <strong className="local-index-stat-value">{formatBytes(m.value)}</strong>
              <span className="local-index-stat-label">{m.label}</span>
            </div>
          ))}
        </div>
      )}
      {summary?.disabled && <p className="local-index-note">{summary.disabled}</p>}
      {summary?.notice && (
        <p role="status" className="local-index-note">
          {summary.notice}
        </p>
      )}
      {(error || summary?.error) && (
        <p role="alert" className="local-index-note is-error">
          {error || summary?.error}
        </p>
      )}
      <div className="local-index-footer">
        <p className="local-index-note">重启后复制并校验。确认新位置可用后，再清理旧副本。</p>
        <div className="local-index-inline">
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => void run(refresh)}>
            刷新占用
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => void run(() => window.api.openProfileStorage())}
          >
            打开数据目录
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => prepare({ action: 'backup' })}
          >
            立即备份
          </Button>
          {summary?.custom && (
            <Button
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={() => prepare({ action: 'default' })}
            >
              迁回系统盘
            </Button>
          )}
          <Button size="sm" disabled={disabled} onClick={() => prepare({ action: 'move' })}>
            更改应用数据位置
          </Button>
        </div>
      </div>
      {!!summary?.copies.length && (
        <details className="local-index-note">
          <summary className="cursor-pointer">备份与旧副本（{summary.copies.length}）</summary>
          {summary.copies.map((c) => (
            <div className="local-index-footer mt-3" key={c.id}>
              <div className="min-w-0 break-all">
                <b>
                  {copies[c.kind]} · {c.version} · {formatBytes(c.bytes)}
                </b>
                <div>
                  {new Date(c.created).toLocaleString('zh-CN')} · {c.root}
                </div>
              </div>
              <div className="local-index-inline">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={disabled}
                  onClick={() => void run(() => window.api.openProfileStorage(c.id))}
                >
                  打开副本
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  onClick={() => prepare({ action: 'restore', id: c.id })}
                >
                  恢复副本
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={disabled}
                  onClick={() => prepare({ action: 'cleanup', id: c.id })}
                >
                  清理副本
                </Button>
              </div>
            </div>
          ))}
        </details>
      )}
      <Dialog
        open={!!plan}
        onOpenChange={(open) => {
          if (!open && !busy) preview(undefined)
        }}
      >
        {plan && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{titles[plan.action]}</DialogTitle>
              <DialogDescription>
                {plan.action === 'cleanup'
                  ? '重启并校验后，永久删除下列副本中的已迁移文件。请先核对当前数据，无法撤销。'
                  : plan.action === 'backup'
                    ? '重启后会生成完整应用副本，包含本地消息、配置和加密凭据。请保存到仅自己可访问的磁盘。'
                    : plan.action === 'restore'
                      ? '重启后从副本创建新的数据目录并切换，当前目录保留。恢复会回到备份时的推广、拒收名单和统计状态，请重新核对。'
                      : '重启后切换到新位置，原目录保留。请选择长期连接、仅自己可访问的本地磁盘。'}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-2 text-sm break-all">
              <div>
                {plan.action === 'cleanup' ? '将清理' : '来源'} · {plan.source}
              </div>
              <div>
                {plan.action === 'cleanup' ? '当前使用' : '目标'} · {plan.target}
              </div>
              <div>
                预计 {formatBytes(plan.bytes)}
                {plan.action !== 'cleanup' ? ' · 可用 ' + formatBytes(plan.freeBytes) : ''}
              </div>
              <p className="local-index-note">
                不复制微信原始数据库或单独迁出的索引。请保存未完成的编辑并停止推广，重启时校验大文件可能需要几分钟。
              </p>
            </div>
            <DialogFooter>
              <Button disabled={busy} variant="outline" onClick={() => preview(undefined)}>
                取消
              </Button>
              <Button
                disabled={busy}
                variant={plan.action === 'cleanup' ? 'destructive' : 'default'}
                onClick={() => void confirm()}
              >
                {busy ? '准备重启…' : '确认并重启'}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </section>
  )
}
