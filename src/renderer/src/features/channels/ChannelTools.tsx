import { useState, type ReactElement } from 'react'
import { Button, Input, Checkbox } from '../../components/ui'
import { useConfirmation } from '../../components/ui/useConfirmation'
import { priceUnit, unitPrice } from './unitPrice'
import { Choice, Modal } from './ChannelForms'
import { groupReport, exportBook, restoreBook, type Book, type ScanLog } from './channelData'
import { multiplier, type Quote, scanRange, type Listing } from './quotes'
import { eligible, stateOf, normalPrice } from './pricing'
import type { Change } from './useChannelBook'
import type { Comparison } from './comparison'

type Persist = (change: Change) => Promise<boolean>
const stamp = (time: number): string =>
  time
    ? new Date(time * 1000).toLocaleString('zh-CN', {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      })
    : '暂无'
function ScanDetails({ row }: { row?: ScanLog['groups'][number] }): ReactElement | null {
  if (!row?.counts) return null
  const c = row.counts
  return (
    <small className="block text-muted-foreground">
      识别 {row.hits || 0} 条报价 · 规则过滤 {c.filtered} · 未识别报价 {c.noPrice} · 非文字{' '}
      {c.nonText} · 其他跳过 {c.skipped}
    </small>
  )
}
export function ScanPanel({
  progress,
  book,
  close,
  busy,
  connected,
  retry,
  status
}: {
  book: Book
  close: () => void
  progress: { current: number; total: number }
  busy: boolean
  connected: boolean
  retry: (id: string) => void
  status: string
}): ReactElement {
  const rows = groupReport(book)
  const errors = rows.filter((r) => r.record?.error)
  const start = new Date().setHours(0, 0, 0, 0) / 1000
  const today = book.logs.filter((log) => log.at >= start)
  return (
    <Modal
      title="采集运行记录"
      description="本机保留最近 100 轮。读取数含重叠回查，新增和更新按消息去重。"
      close={close}
    >
      <div className="channel-preview">
        <b>
          {!connected
            ? '等待连接'
            : busy
              ? '采集中'
              : errors.length
                ? '有群聊异常'
                : book.rule.auto
                  ? '自动采集已开启'
                  : '手动扫描'}{' '}
          · {rows.filter((r) => r.record && !r.record.error).length} / {rows.length} 群最近成功
        </b>
        <small>
          {scanRange(book.rule).label} ·{' '}
          {book.rule.continuous
            ? '每分钟补查新消息，每 ' + (book.rule.reviewMinutes || 1) + ' 分钟回查一段历史'
            : '按当前规则运行'}
        </small>
        <span>
          今日记录内读到 {today.reduce((n, l) => n + l.count, 0)} 条 · 新增{' '}
          {today.reduce((n, l) => n + l.added, 0)} 条 · 更新{' '}
          {today.reduce((n, l) => n + l.updated, 0)} 条
        </span>
        <span role="status">{status}</span>
        {busy && (
          <progress
            aria-label="采集群聊进度"
            className="w-full"
            max={progress.total}
            value={progress.current}
          />
        )}
      </div>
      {rows.map(({ id, record, at, latestMessage }) => (
        <div key={id} className="flex gap-2 items-center">
          <div className="flex-1">
            <b>{record?.name || '等待首次检查'}</b>
            {record?.error && <span className="text-destructive">{record.error}</span>}
            <small className="block">
              最近成功 {stamp(at)} · 本轮读到 {record?.count || 0} 条
            </small>
            <small className="block">近期读到的最新消息 {stamp(latestMessage)}</small>
            <ScanDetails row={record} />
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={busy || !connected}
            onClick={() => retry(id)}
          >
            {record?.error ? '重试' : '单独补采'}
          </Button>
        </div>
      ))}
      <b>最近执行</b>
      <div className="channel-logbook">
        {book.logs.map((l, i) => (
          <details key={i}>
            <summary>
              {stamp(l.at)} {l.kind} 新增 {l.added} · 更新 {l.updated} · 失败{' '}
              {l.groups.filter((g) => g.error).length} 群
            </summary>
            {l.groups.map((g) => (
              <p key={g.id}>
                {g.name} ·{' '}
                {g.error || '读取 ' + g.count + ' 条 · 新增 ' + g.added + ' · 更新 ' + g.updated}
                <ScanDetails row={g} />
              </p>
            ))}
          </details>
        ))}
        {!book.logs.length && '运行扫描后可查看记录'}
      </div>
    </Modal>
  )
}
export function BackupPanel({
  book,
  owner,
  close,
  restored,
  save,
  locked
}: {
  book: Book
  owner: string
  restored: () => void
  close: () => void
  save: Persist
  locked: boolean
}): ReactElement {
  const ask = useConfirmation()
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState(false)
  const backup = (): void => {
    const blob = new Blob([exportBook(book, owner)], { type: 'application/json' })
    if (blob.size > 100 * 1024 * 1024) {
      setNotice('数据已超过可导入的 100 MB，请先归档历史，避免产生无法恢复的文件。')
      return
    }
    const link = document.createElement('a')
    link.download = 'TraceMemo-渠道备份-' + Date.now() + '.json'
    link.href = URL.createObjectURL(blob)
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 60000)
  }
  const load = async (file: File): Promise<void> => {
    setPending(true)
    setNotice('')
    try {
      if (file.size > 100 * 1024 * 1024) throw new Error('备份超过 100 MB，无法恢复')
      const data = restoreBook(await file.text(), owner)
      if (
        !(await ask({
          title: '替换当前账号的渠道数据？',
          description:
            '将恢复 ' +
            data.resources.length +
            ' 条资源、' +
            data.listings.size +
            ' 条消息记录、' +
            data.tasks.length +
            ' 条任务和 ' +
            (data.audiences?.length ?? 0) +
            ' 个推广分组、' +
            (data.templates.length + (data.textTemplates?.length ?? 0)) +
            ' 个自定义模板。现有渠道数据将被覆盖。监控和自动备份关闭，未完成推广转为待核对。请先另存当前数据。',
          action: '确认替换',
          destructive: true
        }))
      )
        return
      if (!(await save({ replace: data }))) throw new Error('恢复未完成，请等待当前操作结束后重试')
      restored()
    } catch (e) {
      setNotice(
        e instanceof SyntaxError ? '无法读取备份文件' : e instanceof Error ? e.message : '恢复失败'
      )
    } finally {
      setPending(false)
    }
  }
  return (
    <Modal
      title="渠道数据管理"
      description="备份含本账号的资源与成本历史、报价原文、规则、采集日志、跟进记录、推广分组及成员标识、任务与模板。文件为明文，请妥善保管。"
      close={close}
    >
      <div className="channel-preview">
        <b>本地备份</b>
        <span>
          {book.resources.length} 条资源 · {book.listings.size} 条消息记录 · {book.tasks.length}{' '}
          条推广任务
        </span>
        <div className="flex gap-2">
          <Button disabled={pending} onClick={backup}>
            导出完整备份
          </Button>
          <Button
            variant="outline"
            onClick={async () => {
              try {
                if (!(await window.api.channelBackup(owner))) throw new Error()
              } catch {
                setNotice('无法打开自动备份目录')
              }
            }}
          >
            打开自动备份目录
          </Button>
        </div>
      </div>
      <div>
        定期备份
        <Choice
          label="定期备份"
          items={['关闭', '每天', '每周']}
          value={book.backupDays === 1 ? '每天' : book.backupDays === 7 ? '每周' : '关闭'}
          onChange={(v) => void save({ backupDays: v === '每天' ? 1 : v === '每周' ? 7 : 0 })}
        />
      </div>
      <p>
        账号连接期间执行，应用数据目录下按账号保留最新 7 份。上次自动备份{' '}
        {stamp(book.backupAt / 1000)}。
      </p>
      <label>
        换机或重装后恢复同一微信账号的备份
        <Input
          aria-label="选择渠道备份"
          type="file"
          accept=".json"
          disabled={pending || locked || book.rule.auto}
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void load(file)
          }}
        />
      </label>
      {(book.rule.auto || locked) && <p>恢复前请先停止采集并等待推广完成。</p>}
      {notice && <p role="alert">{notice}</p>}
    </Modal>
  )
}
export function Trend({ rows }: { rows: Quote[] }): ReactElement {
  const unit = priceUnit(rows[0]?.discount || '')
  const points = rows
    .flatMap((q) => [
      ...(q.changes || []),
      { at: q.changedAt || q.source.time, discount: (q.sourceChanged && q.observed) || q.discount }
    ])
    .map((p) => ({
      ...p,
      value: unit
        ? priceUnit(p.discount) === unit
          ? Number(unitPrice(p.discount).replace(/^[¥$]/, '').split('/')[0])
          : null
        : multiplier(p.discount)
    }))
    .filter((p) => p.value !== null)
    .sort((a, b) => a.at - b.at)
    .slice(-60)
  const [cursor, set] = useState(-1)
  const selected = points[cursor] || points.at(-1)
  const values = points.map((p) => p.value!)
  const min = Math.min(...values),
    max = Math.max(...values)
  const coords = values.map((v, i) => ({
    x: 10 + (280 * i) / (points.length - 1 || 1),
    y: 85 - ((v - min) * 70) / (max - min || 1)
  }))
  return (
    <div className="channel-chart">
      <b>价格走势</b>
      <small>{selected ? stamp(selected.at) + ' · ' + selected.discount : '暂无数字报价'}</small>
      {points.length < 2 ? (
        <p>有两次报价后显示趋势</p>
      ) : (
        <>
          <svg
            viewBox="0 0 300 100"
            role="img"
            aria-label="最近 60 次价格变化"
            onMouseLeave={() => set(-1)}
          >
            {[15, 50, 85].map((y) => (
              <path key={y} d={'M 10 ' + y + ' H 290'} stroke="currentColor" opacity=".12" />
            ))}
            <polyline
              stroke="var(--wxex-brand)"
              fill="none"
              strokeWidth="2.5"
              points={coords.map((p) => p.x + ',' + p.y).join(' ')}
            />
            {coords.map((p, i) => (
              <circle
                key={i}
                fill="var(--wxex-brand)"
                r={i === cursor ? 5 : 3}
                cx={p.x}
                cy={p.y}
                onMouseEnter={() => set(i)}
              >
                <title>
                  {stamp(points[i].at)} · {points[i].discount}
                </title>
              </circle>
            ))}
          </svg>
          <small>
            {unit
              ? '最低 ' + min + ' · 最高 ' + max + '（' + unit + '）'
              : '最低 ' +
                Number((min * 10).toFixed(3)) +
                ' 折 · 最高 ' +
                Number((max * 10).toFixed(3)) +
                ' 折'}{' '}
            · 按报价时间排序
          </small>
        </>
      )}
    </div>
  )
}
export function Desk({
  book,
  quotes,
  compare,
  open,
  monitor,
  connected,
  backups
}: {
  book: Book
  quotes: Quote[]
  compare: (q: Quote) => Comparison
  open: (view: string, id?: string) => void
  monitor: () => void
  connected: boolean
  backups: () => void
}): ReactElement {
  const rows = groupReport(book)
  const failed = rows.filter((r) => r.record?.error).length
  const today = new Date().setHours(0, 0, 0, 0) / 1000
  const low = quotes
    .filter((q) => eligible(q, book.rule.validityDays) && (compare(q).gap ?? 0) > 0)
    .sort((a, b) => compare(b).saving! - compare(a).saving!)
  const pending = quotes.filter((q) =>
    ['待核价', '原文有变'].includes(stateOf(q, book.rule.validityDays))
  )
  const tasks = book.tasks.filter((t) => t.state !== 'sent')
  const changed = quotes.filter((q) => q.sourceChanged || !!q.changes?.length)
  const [selected, set] = useState('')
  const chosen = quotes.find((q) => q.id === selected) || changed[0] || low[0] || quotes[0]
  const chart = chosen ? [...book.history.values()].find((r) => r[0].id === chosen.id) || [] : []
  return (
    <section className="channel-desk">
      <div className="flex items-center justify-between gap-3">
        <h1>工作台</h1>
        <Button variant="outline" onClick={backups}>
          数据管理
        </Button>
        <Button onClick={() => open('all')}>查看全部报价</Button>
      </div>
      <div className="desk-stats">
        {[
          ['今日发布报价', quotes.filter((q) => q.source.time >= today).length, 'today'],
          ['低价机会', low.length, 'low'],
          ['有变动记录', changed.length, 'changed'],
          ['待人工核价', pending.length, 'pending']
        ].map(([name, n, view]) => (
          <Button key={view} variant="ghost" onClick={() => open(String(view))}>
            {name}
            <b>{n}</b>
          </Button>
        ))}
      </div>
      <div className="desk-panels">
        <section>
          <h2>
            低价机会 <small>按价差排序 · 点击查看原文</small>
          </h2>
          {!low.length && (
            <div className="channel-empty">
              <p>添加拿货成本并采集群内报价后，即可查看价差。</p>
              <Button onClick={() => open('library')}>管理拿货成本</Button>
              <Button variant="outline" onClick={() => open('rules')}>
                选择来源群
              </Button>
            </div>
          )}
          {low.slice(0, 12).map((q) => (
            <Button
              className="desk-line"
              variant="ghost"
              key={q.id}
              onClick={() => open('quote', q.id)}
            >
              <b>
                {q.model} {q.channel}
              </b>
              <span>
                {q.discount} · {stateOf(q, book.rule.validityDays)}
              </span>
              <strong>{compare(q).label}</strong>
            </Button>
          ))}
        </section>
        <section>
          <h2>今日待办</h2>
          <Button className="desk-line" variant="ghost" onClick={() => open('review')}>
            待复核原文<b>{quotes.filter((q) => q.sourceChanged && !q.unavailable).length}</b>
          </Button>
          <Button className="desk-line" variant="ghost" onClick={() => open('tasks')}>
            推广待办 {tasks.length} 项
            <b>{tasks.filter((t) => ['failed', 'uncertain'].includes(t.state)).length} 项异常</b>
          </Button>
          <h2>采集运行情况</h2>
          <Button variant="outline" onClick={monitor}>
            {!connected
              ? '等待连接'
              : failed
                ? failed + ' 个群异常'
                : book.rule.auto
                  ? '监控中 · ' + rows.length + ' 群'
                  : '自动采集已关闭'}{' '}
            · 查看记录
          </Button>
          <small>最近整轮成功 {stamp(book.lastScan)}</small>
          <Button variant="link" onClick={() => open('rules')}>
            修改采集规则
          </Button>
        </section>
        <section>
          <h2>报价变化</h2>
          {chosen ? (
            <>
              <Choice
                label="选择价格走势"
                items={quotes.map((q, i) => [i + 1, q.model, q.channel, q.source.sender].join(' '))}
                value={[
                  quotes.indexOf(chosen) + 1,
                  chosen.model,
                  chosen.channel,
                  chosen.source.sender
                ].join(' ')}
                onChange={(v) => set(quotes[parseInt(v) - 1].id)}
              />
              <Trend key={chosen.id} rows={chart} />
            </>
          ) : (
            <p>采集报价后可查看价格走势。</p>
          )}
        </section>
        <section>
          <h2>快速开始</h2>
          {['导入拿货成本', '选择群聊并测试规则', '查看待核价报价'].map((s, i) => (
            <Button
              className="desk-line"
              variant="ghost"
              key={s}
              onClick={() => open(['library', 'rules', 'pending'][i])}
            >
              {i + 1} {s} <span>→</span>
            </Button>
          ))}
          <small>采集与比价在本机完成。更新或更换电脑前请先导出完整备份。</small>
        </section>
      </div>
    </section>
  )
}
export function BatchPanel({
  picked,
  close,
  save,
  book
}: {
  picked: Quote[]
  close: () => void
  save: Persist
  book: Book
}): ReactElement {
  const [action, set] = useState('忽略报价')
  const [value, change] = useState('')
  const [accepted, accept] = useState('')
  const token = JSON.stringify(
    picked.map((q) => [
      q.id,
      q.model,
      q.channel,
      q.discount,
      q.sourceChanged,
      q.ignored,
      q.unavailable,
      q.verified
    ])
  )
  const ok = accepted === token
  const needsValue = ['修改渠道', '修改折扣'].includes(action)
  const valid =
    (!needsValue ||
      !!(action === '修改渠道'
        ? value.trim()
        : normalPrice(value) && !unitPrice(value) && !picked.some((q) => unitPrice(q.discount)))) &&
    picked.length &&
    ok
  const submit = async (): Promise<void> => {
    const next = new Map<string, Listing>()
    for (const q of picked) {
      const row = next.get(q.source.id) || q.source
      const offers = row.offers.slice()
      const old = offers[q.index]
      offers[q.index] = needsValue
        ? {
            ...old,
            edited: true,
            verified: false,
            ...(action === '修改渠道'
              ? { channel: value.trim() }
              : {
                  discount: normalPrice(value),
                  changedAt: Math.floor(Date.now() / 1000),
                  changes: [
                    ...(old.changes || []),
                    { at: old.changedAt || row.time, discount: old.discount }
                  ]
                })
          }
        : { ...old, ignored: action === '忽略报价' }
      next.set(row.id, { ...row, offers })
    }
    if (await save({ listings: [...next.values()] })) close()
  }
  return (
    <Modal
      title="批量编辑报价"
      description={'共 ' + picked.length + ' 条，修改渠道或折扣后需要重新核价。'}
      close={close}
    >
      <Choice
        label="批量操作"
        value={action}
        items={['忽略报价', '恢复报价', '修改渠道', '修改折扣']}
        onChange={(v) => {
          set(v)
          change('')
          accept('')
        }}
      />
      {needsValue && (
        <Input
          aria-label="批量新值"
          value={value}
          onChange={(e) => {
            change(e.target.value)
            accept('')
          }}
          placeholder={action === '修改渠道' ? '新渠道' : '输入折数，如 7.8'}
        />
      )}
      {action === '修改折扣' && picked.some((q) => unitPrice(q.discount)) && (
        <p role="alert">请先移除按量单价，再批量修改折扣。</p>
      )}
      <div className="channel-logbook">
        {picked.map((q) => (
          <p key={q.id}>
            {q.model} · {q.channel} · {q.discount} · {q.source.group} ·{' '}
            {stateOf(q, book.rule.validityDays)}
          </p>
        ))}
      </div>
      <label>
        <Checkbox checked={ok} onCheckedChange={(v) => accept(v === true ? token : '')} />{' '}
        已核对所有勾选项，包含筛选外报价
      </label>
      <Button disabled={!valid} onClick={() => void submit()}>
        应用批量修改
      </Button>
    </Modal>
  )
}
