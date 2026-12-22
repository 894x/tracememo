import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import type { Contact } from '../../../../shared/types'
import {
  Button,
  Input,
  SegmentedControl,
  SegmentedControlItem,
  useToast
} from '../../components/ui'
import { useConfirmation } from '../../components/ui/useConfirmation'
import { ModelIcon } from '../../components/ui/ModelIcon'
import {
  Database,
  Activity,
  ArrowUpRight,
  ChartNoAxesColumn,
  ClipboardList,
  Clock,
  ListChecks,
  Messages,
  Pencil,
  Plus,
  Search,
  Send,
  SlidersHorizontal,
  Trash2,
  Users,
  WalletCards
} from '../../components/ui/icons'
import {
  Choice,
  EditQuote,
  FollowForm,
  Modal,
  PasteForm,
  PromotionForm,
  RuleEditor
} from './ChannelForms'
import { Desk, Trend, ScanPanel, BatchPanel, BackupPanel } from './ChannelTools'
import { MarketTable, ColumnPicker } from './MarketTable'
import { orderRows, defaultView, type ViewOptions } from './marketView'
import { unitPrice, priceUnit } from './unitPrice'
import { groupReport } from './channelData'
import { eligible, stateOf, quoteIssue, revision } from './pricing'
import type { PromotionDraft } from './ChannelForms'
import { useChannelBook } from './useChannelBook'
import {
  dayStart as deliveryDay,
  deliveryCountdown,
  nextDelivery,
  duplicateToday,
  limitsFor,
  usage,
  waitForDelivery
} from './delivery'
import { PromotionWorkspace } from './PromotionWorkspace'
import { usePromotionDraft } from './usePromotionDraft'
import { PromotionQueue } from './PromotionQueue'
import type { PromotionTask } from './promotions'
import type { ChannelPromotionResult } from '../../../../shared/channel-promotion'
import { isWindows } from '../../utils/runtime-environment'
import {
  multiplier,
  newFollowUp,
  scanRange,
  stages,
  type FollowUp,
  type Listing,
  type Quote
} from './quotes'
import { ResourceLibrary, ResourceEditor } from './ResourceLibrary'
import { byAdvantage, makeComparator, sortModes, type Comparison, fromQuote } from './comparison'
import { type Resource, modelKey } from './catalog'
import { dictionaryNames, modelMatcher, modelTerms } from './modelScope'
import './channels.scss'

interface Props {
  promotion: boolean
  accountName: string
  onOpenPromotion: () => void
  owner: string
  desk: boolean
  onOpenChannels: () => void
  active: boolean
  connected: boolean
  account: string
  contacts: Contact[]
  onLocate: (item: Listing, group: Contact) => void
  onSendSettings: () => void
}

const when = (seconds: number): string =>
  seconds
    ? new Date(seconds * 1000).toLocaleString('zh-CN', {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      })
    : '时间未知'
const nameOf = (item: Listing): string => item.sender || '发布者待补充'
const tabs = ['模型报价', '供应商', '渠道比价', '我的资源库']
const sortOptions = ['最新发布', '倍率从低到高', '倍率从高到低']
const titles = {
  rules: '采集规则',
  paste: '粘贴群消息',
  edit: '核对报价',
  follow: '合作跟进',
  promote: '推广文案'
}
type Panel =
  | { type: 'rules' | 'paste' }
  | { type: 'edit' | 'follow'; quote: Quote }
  | {
      type: 'promote'
      offers: Quote[]
      draft?: PromotionDraft
      sources: { id: string; version: string }[]
    }
function rateOrder(a: Quote, b: Quote, reverse = false): number {
  const left = multiplier(a.discount)
  const right = multiplier(b.discount)
  if (left === null) return right === null ? 0 : 1
  if (right === null) return -1
  return reverse ? right - left : left - right
}

export function ChannelWorkspace({
  account,
  owner,
  promotion,
  accountName,
  onOpenPromotion,
  desk,
  onOpenChannels,
  active,
  connected,
  contacts,
  onLocate,
  onSendSettings
}: Props): ReactElement | null {
  const groups = useMemo(() => contacts.filter((c) => c.type === 'group'), [contacts])
  const { book, currentBook, save, error, retry, scan, stop, status, busy, scanProgress } =
    useChannelBook(account, connected, groups, owner)
  const campaign = usePromotionDraft(account)
  const [tool, openTool] = useState<'' | 'scan' | 'backup' | 'batch'>('')
  const [collapsed, collapse] = useState(false)
  const [progress, setProgress] = useState('')
  const [now, clock] = useState(Date.now)
  useEffect(() => {
    if (!active && !progress) return
    const handle = window.setInterval(() => clock(Date.now()), 30000)
    return () => window.clearInterval(handle)
  }, [active, progress])
  const prefKey = 'channel-views:' + owner
  const [preferences, remember] = useState<{
    views: Record<string, ViewOptions>
    sort?: string
    order?: string
    filter?: string
  }>(() => {
    try {
      const prefs = JSON.parse(localStorage.getItem(prefKey) || '{}')
      return { ...prefs, views: prefs.views || {} }
    } catch {
      return { views: {} }
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(prefKey, JSON.stringify(preferences))
    } catch {
      /* Storage can be disabled. */
    }
  }, [preferences, prefKey])
  const { toast } = useToast()
  const confirm = useConfirmation()
  const [panel, setPanel] = useState<Panel | null>(null)
  const [queueId, setQueueId] = useState<string | null>(null)
  const batch = useRef<AbortController | null>(null)
  useEffect(() => {
    if (!connected) batch.current?.abort()
    return () => batch.current?.abort()
  }, [account, connected])
  useEffect(() => () => batch.current?.abort(), [active, desk, promotion])
  const publish = async (tasks: PromotionTask[]): Promise<void> => {
    if (batch.current || !connected || !tasks.length) return
    const controller = new AbortController()
    batch.current = controller
    const start = Date.now()
    const limits = limitsFor(currentBook()?.sendLimits)
    const pause = (title: string): void => {
      toast({ title })
    }
    let blocked = 0
    let attempts = 0,
      skipped = 0
    try {
      for (const [index, task] of tasks.entries()) {
        const snapshot = currentBook()
        if (!snapshot || controller.signal.aborted) break
        const stored = snapshot.tasks.find((t) => t.id === task.id)
        if (
          !stored ||
          stored.state !== task.state ||
          stored.content !== task.content ||
          stored.username !== task.username ||
          ['sending', 'sent'].includes(stored.state)
        ) {
          pause('任务已变化，请重新核对')
          break
        }
        if (snapshot.excludedRecipients?.includes(task.groupId)) {
          blocked++
          continue
        }
        if (duplicateToday(task, snapshot.tasks, Date.now())) {
          skipped++
          continue
        }
        const { used, last } = usage(snapshot.deliveries ?? [], Date.now())
        if (used >= limits.daily) {
          pause('已达今日尝试上限，剩余任务保留在待发送列表')
          break
        }
        const { due, resting } = nextDelivery(task, snapshot.tasks, last, limits)
        const info = index + 1 + ' / ' + tasks.length + ' · ' + task.groupName
        if (deliveryDay(start) !== deliveryDay(Math.max(due, Date.now()))) {
          pause('已暂停跨日任务，请重新确认')
          break
        }
        if (due > Date.now()) {
          const ready = await waitForDelivery(due, controller.signal, (seconds) =>
            setProgress(deliveryCountdown(seconds, resting) + ' · ' + info)
          )
          if (!ready || controller.signal.aborted) break
          if (deliveryDay(start) !== deliveryDay(Date.now()) || Date.now() - due > 15000) {
            pause('等待期间任务已超时，请重新确认发送')
            break
          }
        }
        const issue = validateTask.current(task)
        if (issue) {
          pause(issue)
          break
        }
        setProgress('正在发送 ' + info)
        const sending: PromotionTask = {
          ...task,
          state: 'sending',
          automatic: true,
          updatedAt: Date.now(),
          error: undefined
        }
        if (!(await save({ tasks: [sending] }))) break
        if (controller.signal.aborted) {
          await save({ tasks: [task], deliveries: snapshot.deliveries ?? [] })
          break
        }
        attempts++
        let result: ChannelPromotionResult
        try {
          result = await window.api.publishPromotion({
            attempt: crypto.randomUUID(),
            account,
            recipientType: task.recipientType,
            mode: task.mode,
            groupId: task.groupId,
            username: task.username,
            groupName: task.groupName,
            content: task.content
          })
        } catch {
          result = { state: 'uncertain', error: '发送响应中断，请核对微信中的记录。' }
        }
        if (!(await save({ tasks: [{ ...sending, ...result, updatedAt: Date.now() }] }))) break
        if (result.state !== 'sent') {
          pause(result.error || '推广已暂停，请核对发送记录')
          break
        }
        if (!promotion && index + 1 === tasks.length)
          toast({ title: '已发送至 ' + attempts + ' 个会话', variant: 'success' })
      }
    } finally {
      if (blocked) pause('已跳过拒收名单中的 ' + blocked + ' 个会话，可在推广任务中取消对应待办')
      if (skipped) pause('已跳过 ' + skipped + ' 个今日已发或待核对的同文案会话，任务保留在待办中')
      batch.current = null
      setProgress('')
    }
  }
  const [resource, editResource] = useState<Resource | null>(null)
  const [order, setOrder] = useState(preferences.order ?? sortModes[0])
  const [tab, setTab] = useState(tabs[0])
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState(preferences.filter ?? '全部状态')
  const [sort, setSort] = useState(preferences.sort ?? sortOptions[0])
  const [selection, select] = useState('')
  const [checked, setChecked] = useState<string[]>([])
  const [limit, setLimit] = useState(100)
  const [historyLimit, showHistory] = useState({ id: '', limit: 100 })
  const history = active || progress ? book?.history : undefined
  const focused = useMemo(
    () => modelMatcher(modelTerms(book?.rule.custom), book?.resources || []),
    [book?.rule.custom, book?.resources]
  )
  const quotes = useMemo(
    () =>
      Array.from(history?.values() ?? [], (rows) => rows[0]).sort(
        (a, b) => b.source.time - a.source.time
      ),
    [history]
  )
  const days = book?.rule.validityDays
  const comparisons = useMemo(() => {
    const compare = makeComparator(book?.resources || [])
    return new Map(
      quotes.map((q) => {
        const result = compare(q)
        return [
          q.id,
          eligible(q, days, now) ? result : { base: result.base, label: stateOf(q, days, now) }
        ]
      })
    )
  }, [quotes, book?.resources, days, now])
  const currentQuotes = useMemo(() => new Map(quotes.map((q) => [q.id, q])), [quotes])
  const validateTask = useRef<(t: PromotionTask) => string>(() => '请重新核价')
  const taskIssue = (task: PromotionTask): string =>
    task.kind === 'custom' && !task.sources
      ? ''
      : quoteIssue(task.sources, currentQuotes, comparisons, days)
  useEffect(() => {
    validateTask.current = taskIssue
  })
  const people = useMemo(() => {
    const map = new Map<string, Quote[]>()
    if (!active || desk || promotion) return map
    for (const row of quotes) {
      const rows = map.get(row.supplier)
      if (rows) rows.push(row)
      else map.set(row.supplier, [row])
    }
    return map
  }, [quotes, active, desk, promotion])
  if (!active) return null
  if (!book)
    return (
      <div className="m-auto text-sm">
        {error || status || '读取渠道数据…'}
        {error && <Button onClick={retry}>重试</Button>}
      </div>
    )
  if (promotion)
    return (
      <PromotionWorkspace
        quotes={currentQuotes}
        comparisons={comparisons}
        owner={owner}
        accountName={accountName}
        book={book}
        campaign={campaign}
        contacts={contacts}
        connected={connected}
        issue={taskIssue}
        save={save}
        error={error}
        publish={publish}
        stop={() => batch.current?.abort()}
        progress={progress}
        settings={onSendSettings}
        channels={() => {
          setQueueId(null)
          setPanel(null)
          onOpenChannels()
        }}
      />
    )
  const report = groupReport(book)
  const failed = report.filter((g) => g.record?.error).length
  const monitorStatus = !connected
    ? '等待连接'
    : !book.rule.auto
      ? '自动采集已关闭'
      : !groups.length
        ? '等待群聊'
        : failed
          ? (failed === report.length ? '采集异常' : '部分异常') + ' · ' + failed + ' 群失败'
          : (book.rule.continuous ? '时刻监控中 · ' : '自动采集 · ') + report.length + ' 群'
  const overlay =
    tool === 'scan' ? (
      <ScanPanel
        progress={scanProgress}
        book={book}
        close={() => openTool('')}
        busy={busy}
        status={status}
        connected={connected}
        retry={(id) => void scan(scanRange(book.rule).hours, undefined, [id])}
      />
    ) : tool === 'backup' ? (
      <BackupPanel
        book={book}
        owner={owner}
        locked={busy || !!progress}
        save={save}
        close={() => openTool('')}
        restored={() => {
          openTool('')
          setChecked([])
          setQueueId(null)
          setPanel(null)
          select('')
          setFilter('全部状态')
          setQuery('')
          toast({ title: '渠道数据已恢复，已暂停自动任务' })
        }}
      />
    ) : null
  if (desk)
    return (
      <>
        <Desk
          book={book}
          quotes={quotes}
          connected={connected}
          monitor={() => openTool('scan')}
          backups={() => openTool('backup')}
          compare={(q) => comparisons.get(q.id)!}
          open={(view, id) => {
            setQueueId(view === 'tasks' ? '' : null)
            setTab(view === 'library' ? tabs[3] : view === 'low' ? tabs[2] : tabs[0])
            setQuery('')
            setChecked([])
            select(id || '')
            collapse(false)
            setFilter(
              (
                {
                  review: '原文有变',
                  pending: '待复核',
                  low: '低价机会',
                  today: '今日发布',
                  changed: '有变动记录'
                } as Record<string, string>
              )[view] || '全部状态'
            )
            const destination = view === 'low' ? tabs[2] : tabs[0]
            const destView = preferences.views[destination]
            if (destView)
              remember({
                ...preferences,
                views: { ...preferences.views, [destination]: { ...destView, type: '', group: '' } }
              })
            setPanel(view === 'rules' ? { type: 'rules' } : null)
            onOpenChannels()
          }}
        />
        {overlay}
      </>
    )
  if (queueId !== null) {
    return (
      <PromotionQueue
        issue={taskIssue}
        publish={publish}
        connected={connected}
        progress={progress}
        stop={() => batch.current?.abort()}
        tasks={book.tasks}
        save={save}
        error={error}
        initialId={queueId}
        back={() => setQueueId(null)}
      />
    )
  }
  const pendingTasks = book.tasks.filter((task) => task.state !== 'sent').length
  const { rule, resources } = book
  const range = scanRange(rule)
  const library = tab === tabs[3]
  const storeResources = async (items: Resource[]): Promise<boolean> => {
    if (!(await save({ resources: items }))) return false
    toast({ title: '资源库已更新', variant: 'success' })
    return true
  }
  const comparison = (row: Quote): Comparison => comparisons.get(row.id)!
  const low = (row: Quote): boolean => (comparison(row).gap ?? 0) > 0 && !row.ignored
  const pending = (row: Quote): boolean =>
    comparison(row).gap === undefined && eligible(row, days, now)
  const view = preferences.views[tab] ?? defaultView
  const setView = (v: ViewOptions): void =>
    remember({ ...preferences, views: { ...preferences.views, [tab]: v } })
  const supplierMode = tab === tabs[1]
  const comparing = tab === tabs[2]
  const follow = (row: Quote): FollowUp => book.people.get(row.supplier) || newFollowUp
  const keyword = query.trim().toLowerCase()
  const keywordModel = modelKey(keyword)
  const dayStart = new Date(now).setHours(0, 0, 0, 0) / 1000
  const matches = quotes.filter((row) => {
    if (!supplierMode) {
      if (
        (view.group && view.group !== row.source.group) ||
        (view.type && view.type !== row.channel)
      )
        return false
      const state = stateOf(row, days, now)
      const conditions: Record<string, boolean> = {
        全部状态: true,
        重点关注: focused(row.model),
        按量单价: !!unitPrice(row.discount),
        低价机会: low(row),
        待确认: pending(row),
        缺比价条件: pending(row),
        待复核: state === '待核价' || state === '原文有变',
        今日发布: row.source.time >= dayStart,
        有变动记录: !!row.changes?.length || !!row.sourceChanged
      }
      if (!(conditions[filter] ?? state === filter)) return false
    } else if (filter !== '全部状态' && follow(row).stage !== filter) return false
    if (keywordModel && modelKey(row.model).includes(keywordModel)) return true
    return [
      row.model,
      comparison(row).base?.model,
      row.channel,
      row.tier,
      row.source.sender,
      row.source.senderId,
      row.source.group,
      follow(row).notes,
      row.basis
    ]
      .join(' ')
      .toLowerCase()
      .includes(keyword)
  })
  const rows = supplierMode
    ? Array.from(
        new Map(matches.map((row) => [row.supplier, row])).keys(),
        (id) => people.get(id)![0]
      )
    : matches
  if (comparing) {
    const mixedUnits = new Set(rows.map((r) => priceUnit(r.discount))).size > 1
    rows.sort((a, b) => {
      if (order === sortModes[4]) return b.source.time - a.source.time
      if (order === sortModes[2] || order === sortModes[3])
        return rateOrder(a, b, order === sortModes[3])
      if (order === sortModes[5])
        return a.model.localeCompare(b.model, 'zh-CN', { numeric: true }) || rateOrder(a, b)
      return (
        Number(!!a.ignored) - Number(!!b.ignored) ||
        byAdvantage(comparison(a), comparison(b), order === sortModes[1] || mixedUnits) ||
        b.source.time - a.source.time
      )
    })
  } else if (!supplierMode && sort !== sortOptions[0])
    rows.sort((a, b) => rateOrder(a, b, sort === sortOptions[2]))
  if (!supplierMode) orderRows(rows, view, comparison, days)
  const selected = rows.find((row) => row.id === selection) ?? rows[0]
  const result = selected && comparison(selected)
  const detailLimit = historyLimit.id === selected?.id ? historyLimit.limit : 100
  const selectedSource = selected?.source
  const group = selectedSource?.groupId
    ? groups.find((g) => g.md5 === selectedSource.groupId)
    : undefined
  const timeline = selected
    ? Array.from(book.history.values()).find((items) => items[0] === selected) || []
    : []
  const toggleIgnore = async (row: Quote): Promise<void> => {
    const offers = row.source.offers.map((o, i) =>
      i === row.index ? { ...o, ignored: !o.ignored } : o
    )
    await save({ listings: [{ ...row.source, offers }] })
  }
  const picked = quotes.filter((row) => checked.includes(row.id))
  const visibleIds = new Set(rows.map((r) => r.id))
  const hidden = picked.filter((q) => !visibleIds.has(q.id))
  const close = (): void => setPanel(null)
  const done = (title: string): void => {
    toast({ title, variant: 'success' })
    close()
  }
  const switchTab = (value: string): void => {
    setTab(value)
    collapse(false)
    if (value === tabs[2]) select('')
    setFilter('全部状态')
    setLimit(100)
  }
  const viewQuote = (row: Quote): void => {
    setQuery('')
    switchTab(tabs[0])
    select(row.id)
  }
  const remove = async (row: Quote): Promise<void> => {
    if (
      !(await confirm({
        title: '移除这条报价？',
        description:
          '将从报价库移除本次报价。同款较早的报价会重新显示，群聊原消息仍可在档案中查看。',
        action: '移除',
        destructive: true
      }))
    )
      return
    const offers = row.source.offers.filter((_, i) => i !== row.index)
    // Keep just a message ID after removing the last offer to avoid re-imports.
    const source = offers.length
      ? { ...row.source, offers }
      : {
          id: row.source.id,
          seen: row.source.seen,
          offers: [],
          time: 0,
          group: '',
          text: '',
          sender: ''
        }
    if (await save({ listings: [source] })) {
      setChecked([])
      select('')
    }
  }
  const stats = [
    { name: '我的资源', count: resources.length, Icon: Database, view: tabs[3] },
    { name: '市场报价', count: quotes.length, Icon: WalletCards, view: tabs[0] },
    {
      name: '低价机会',
      count: quotes.filter(low).length,
      Icon: ChartNoAxesColumn,
      view: tabs[2],
      filterBy: '低价机会'
    },
    {
      name: '待确认报价',
      count: quotes.filter(pending).length,
      Icon: Clock,
      view: tabs[2],
      filterBy: '缺比价条件'
    }
  ]
  const trigger = (): void => setPanel({ type: 'paste' })
  const config = (): void => setPanel({ type: 'rules' })
  const sorted = rows.slice(0, limit)
  return (
    <div className={'channel-hub' + (library || collapsed || !selected ? ' has-library' : '')}>
      <section className="channel-main">
        <div className="channel-top">
          <h1>模型渠道</h1>
          <Button
            variant="ghost"
            size="sm"
            aria-label="采集运行记录"
            title="查看采集运行记录"
            className={
              'channel-monitor ' +
              (failed ? 'channel-error' : rule.auto && connected && groups.length ? 'online' : '')
            }
            onClick={() => openTool('scan')}
          >
            <Activity size={15} />
            {monitorStatus}
          </Button>
          <div className="flex gap-2 ml-auto">
            <Button variant="ghost" onClick={() => openTool('backup')}>
              数据管理
            </Button>
            {isWindows && (
              <Button variant="outline" onClick={() => setQueueId('')}>
                <ListChecks size={16} />
                推广任务{pendingTasks > 0 ? ' (' + pendingTasks + ')' : ''}
              </Button>
            )}
            <Button variant="outline" onClick={config}>
              <SlidersHorizontal size={16} />
              采集规则
            </Button>
            <Button variant="outline" onClick={trigger}>
              <Plus size={16} />
              粘贴消息
            </Button>
          </div>
        </div>
        <div className="channel-stats">
          {stats.map(({ name, count, Icon, view, filterBy }) => (
            <Button
              key={name}
              variant="ghost"
              onClick={() => {
                switchTab(view)
                const previousView = preferences.views[view]
                if (previousView)
                  remember({
                    ...preferences,
                    views: {
                      ...preferences.views,
                      [view]: {
                        ...previousView,
                        type: '',
                        group: '',
                        sort: filterBy ? -1 : previousView.sort
                      }
                    }
                  })
                setQuery('')
                if (filterBy) {
                  setFilter(filterBy)
                  setOrder(sortModes[0])
                  select('')
                }
              }}
            >
              <span>
                <Icon size={20} />
              </span>
              <div>
                <small>{name}</small>
                <strong>{count.toLocaleString()}</strong>
              </div>
            </Button>
          ))}
        </div>
        <div className="channel-tools">
          <SegmentedControl value={tab} onValueChange={switchTab} aria-label="渠道视图">
            {tabs.map((value, i) => {
              const Icon = [ClipboardList, Users, ChartNoAxesColumn, Database][i]
              return (
                <SegmentedControlItem key={value} value={value}>
                  <Icon size={16} />
                  {value}
                </SegmentedControlItem>
              )
            })}
          </SegmentedControl>
          {!library && selected && (
            <Button size="sm" variant="ghost" onClick={() => collapse(!collapsed)}>
              {collapsed ? '展开详情' : '收起详情'}
            </Button>
          )}
          {!library && (
            <Button
              className="ml-auto"
              variant="outline"
              disabled={supplierMode || (checked.length ? !picked.length : !selected)}
              onClick={() => {
                const offers = picked.length ? picked : [selected]
                setPanel({
                  type: 'promote',
                  offers,
                  sources: offers.map((q) => ({ id: q.id, version: revision(q, comparison(q)) }))
                })
              }}
            >
              <Send size={16} />
              生成推广{picked.length ? ' (' + picked.length + ')' : ''}
            </Button>
          )}
        </div>
        {!library && !supplierMode && picked.length > 0 && (
          <div className="channel-selected">
            <details>
              <summary>
                已选 {picked.length} 条 · 筛选外 {hidden.length} 条
              </summary>
              {picked.map((q) => (
                <p key={q.id}>
                  {q.model} {q.channel} · {q.discount} {visibleIds.has(q.id) ? '' : '（筛选外）'}
                </p>
              ))}
            </details>
            {!!hidden.length && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setChecked(checked.filter((id) => visibleIds.has(id)))}
              >
                清除隐藏项
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => openTool('batch')}>
              批量编辑
            </Button>
          </div>
        )}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        {library ? (
          <ResourceLibrary resources={resources} edit={editResource} save={storeResources} />
        ) : (
          <>
            <div className="channel-filters">
              <div className="relative flex-1 min-w-40">
                <Search className="absolute left-3 top-2" size={16} />
                <Input
                  className="pl-9"
                  type="search"
                  aria-label="搜索报价"
                  placeholder="搜索模型、渠道、发布者或群名"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setLimit(100)
                  }}
                />
              </div>
              <Choice
                label="筛选状态"
                value={filter}
                onChange={(v) => {
                  setFilter(v)
                  if (!supplierMode) remember({ ...preferences, filter: v })
                }}
                items={[
                  '全部状态',
                  ...(supplierMode
                    ? stages
                    : [
                        '重点关注',
                        '按量单价',
                        '低价机会',
                        '缺比价条件',
                        '待复核',
                        '待核价',
                        '已核价',
                        '原文有变',
                        '已忽略',
                        '已过期',
                        '来源失效',
                        '今日发布',
                        '有变动记录'
                      ])
                ]}
              />
              {comparing && (
                <Choice
                  label="比价排序"
                  items={sortModes}
                  value={order}
                  onChange={(v) => {
                    setOrder(v)
                    remember({
                      ...preferences,
                      order: v,
                      views: { ...preferences.views, [tab]: { ...view, sort: -1 } }
                    })
                  }}
                />
              )}
              {!supplierMode && !comparing && (
                <Choice
                  label="报价排序"
                  value={sort}
                  onChange={(v) => {
                    setSort(v)
                    remember({
                      ...preferences,
                      sort: v,
                      views: { ...preferences.views, [tab]: { ...view, sort: -1 } }
                    })
                  }}
                  items={sortOptions}
                />
              )}
              {!supplierMode && (
                <ColumnPicker view={view} set={setView} quotes={quotes} comparing={comparing} />
              )}
            </div>
            {comparing && (
              <p className="channel-note">
                按型号、资源类型和地区比价。单价还需币种、单位和分辨率相同，未注明仅匹配未注明。
              </p>
            )}
            <div
              className={'channel-list' + (comparing ? ' comparisons' : '')}
              key={tab + query + sort + filter + order}
            >
              {supplierMode ? (
                <>
                  <div className="channel-header person-columns">
                    {['发布者', '最新报价数', '合作进度', '下次联系', '最近发布'].map((label) => (
                      <span key={label}>{label}</span>
                    ))}
                  </div>
                  {sorted.map((row) => {
                    const source = row.source
                    const person = follow(row)
                    return (
                      <div
                        className={'channel-entry ' + (row === selected ? 'is-selected' : '')}
                        key={row.id}
                      >
                        <Button
                          variant="ghost"
                          className="person-columns"
                          aria-pressed={selected === row}
                          onClick={() => select(row.id)}
                        >
                          <span className="channel-name">
                            <i>{nameOf(source).slice(0, 1)}</i>
                            <b>{nameOf(source)}</b>
                          </span>
                          <span>{people.get(row.supplier)?.length}</span>
                          <span>{person.stage}</span>
                          <span>{person.next || '未安排'}</span>
                          <time>{when(source.time)}</time>
                        </Button>
                      </div>
                    )
                  })}
                </>
              ) : (
                <MarketTable
                  view={view}
                  set={setView}
                  rows={sorted}
                  compare={comparison}
                  focused={focused}
                  comparing={comparing}
                  days={days}
                  checked={checked}
                  toggle={(id, yes) =>
                    setChecked((ids) => (yes ? [...ids, id] : ids.filter((k) => k !== id)))
                  }
                  select={(q) => select(q.id)}
                  selected={selected}
                  when={when}
                />
              )}
              {rows.length > limit && (
                <Button variant="ghost" className="w-full" onClick={() => setLimit((n) => n + 100)}>
                  显示更多
                </Button>
              )}
              {!rows.length && (
                <div className="channel-empty">
                  <WalletCards size={36} />
                  <h2>{quotes.length ? '没有符合筛选条件的记录' : '开始整理模型报价'}</h2>
                  {quotes.length ? (
                    <Button
                      variant="outline"
                      onClick={() => {
                        setQuery('')
                        setFilter('全部状态')
                        setView(defaultView)
                      }}
                    >
                      清除筛选
                    </Button>
                  ) : (
                    <>
                      <p>粘贴一条广告预览提取结果，或在采集规则里选择来源群。</p>
                      <div className="flex gap-2">
                        <Button variant="outline" onClick={() => switchTab(tabs[3])}>
                          导入拿货成本
                        </Button>
                        <Button onClick={config}>选择来源群并试采</Button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </>
        )}
        <footer>
          <span>
            共 {library ? resources.length : rows.length}{' '}
            {library ? '条资源' : supplierMode ? '位发布者' : '条报价'}
          </span>
          {checked.length > 0 && (
            <Button variant="link" size="sm" onClick={() => setChecked([])}>
              清除勾选
            </Button>
          )}
          <span className="ml-auto" role="status">
            {status ||
              (book.lastScan
                ? '上次采集 ' + when(book.lastScan)
                : '已选 ' + rule.groups.length + ' 个来源群')}
          </span>
          {rule.continuous && (
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                if (await save({ rule: { ...rule, auto: false, continuous: false } }))
                  toast({ title: '已停止时刻监控' })
              }}
            >
              停止监控
            </Button>
          )}
          {busy && !rule.continuous ? (
            <Button variant="outline" size="sm" onClick={stop}>
              停止
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              disabled={!connected || busy}
              onClick={() => (rule.groups.length ? void scan(range.hours) : config())}
            >
              {rule.continuous ? (busy ? '补采中…' : '立即补采') : '扫描' + range.label}
            </Button>
          )}
        </footer>
      </section>
      {!library && !collapsed && selected && (
        <aside className="channel-detail" key={selected?.id + tab}>
          {selected ? (
            <div>
              {!supplierMode && (
                <>
                  <div className="flex items-center justify-between">
                    <h2>报价详情</h2>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setPanel({ type: 'edit', quote: selected })}
                    >
                      <Pencil size={15} />
                      核对报价
                    </Button>
                  </div>
                  <section className="channel-price">
                    <div className="channel-name">
                      <i>
                        <ModelIcon model={selected.model} vision={/kling/i.test(selected.model)} />
                      </i>
                      <b>{selected.model}</b>
                    </div>
                    <p>
                      {[selected.channel || '渠道待确认', selected.tier]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <div className="flex gap-3 items-baseline">
                      <strong>{selected.discount}</strong>
                      {unitPrice(selected.discount) ? (
                        <span>按量单价</span>
                      ) : (
                        <span>
                          {stateOf(selected, days, now) === '已核价' ? '已核倍率' : '参考倍率'}{' '}
                          {multiplier(selected.discount) ?? '待确认'}
                        </span>
                      )}
                    </div>
                    <small>
                      {selected.basis ||
                        (unitPrice(selected.discount)
                          ? '按同币种、单位和分辨率比价，不参与折扣加价推广。'
                          : '基准价与计费单位待确认')}
                    </small>
                    <em>
                      {stateOf(selected, days, now)}
                      {selected.sourceChanged && !selected.unavailable
                        ? ' · 最新 ' + (selected.observed || '待确认') + '，请重新核价'
                        : ''}
                    </em>
                  </section>
                  <div className="channel-source">
                    <div className="flex gap-2 items-center justify-between">
                      <b>我的成本 {result.base?.discount || '—'}</b>
                      <em className={low(selected) ? 'verified' : ''}>{result.label}</em>
                    </div>
                    {result.base && (
                      <small>
                        {result.base.model} · {result.base.preferred ? '指定基准' : '最低基准'} ·{' '}
                        {result.base.supplier || '未填供应商'}
                      </small>
                    )}
                    <div className="flex gap-1 flex-wrap mt-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!eligible(selected, days, now)}
                        onClick={() => editResource(fromQuote(resources, selected, result))}
                      >
                        设为拿货价
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => void toggleIgnore(selected)}>
                        {selected.ignored ? '恢复报价' : '忽略报价'}
                      </Button>
                    </div>
                  </div>
                </>
              )}
              <div className="flex items-center justify-between">
                <h2>发布者</h2>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setPanel({ type: 'follow', quote: selected })}
                >
                  <Pencil size={15} />
                  记录跟进
                </Button>
              </div>
              <div className="channel-name">
                <i>{nameOf(selectedSource).slice(0, 1)}</i>
                <b>
                  {nameOf(selectedSource)}
                  <small>{selectedSource.senderId || '手动记录或缺少微信标识'}</small>
                </b>
                <em>{follow(selected).stage}</em>
              </div>
              {follow(selected).next && <p>下次联系 {follow(selected).next}</p>}
              {follow(selected).notes && (
                <p className="whitespace-pre-wrap">{follow(selected).notes}</p>
              )}
              {supplierMode ? (
                <>
                  <h2>该发布者的最新报价</h2>
                  {people.get(selected.supplier)?.map((row) => (
                    <Button
                      variant="outline"
                      key={row.id}
                      className="w-full justify-between h-auto py-2 whitespace-normal text-left"
                      onClick={() => viewQuote(row)}
                    >
                      {row.model} {row.channel}
                      <b>{row.discount}</b>
                    </Button>
                  ))}
                </>
              ) : (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    switchTab(tabs[1])
                    setQuery('')
                    select(people.get(selected.supplier)![0].id)
                  }}
                >
                  查看该发布者全部 {people.get(selected.supplier)?.length} 条报价
                  <ArrowUpRight size={16} />
                </Button>
              )}
              <h2>
                <Messages size={17} />
                消息原文
              </h2>
              <div className="channel-source">
                <small>
                  {selectedSource.group || '手动录入'} · {when(selectedSource.time)}
                  {!selectedSource.groupId && ' 录入'}
                </small>
                <p>{selectedSource.text}</p>
                {selectedSource.groupId && (
                  <Button
                    variant="link"
                    size="sm"
                    disabled={!group || !connected}
                    onClick={() => group && onLocate(selectedSource, group)}
                  >
                    定位原消息
                    <ArrowUpRight size={14} />
                  </Button>
                )}
              </div>
              {!supplierMode && (
                <>
                  <h2>
                    <Clock size={16} />
                    报价记录（{timeline.length}）
                  </h2>
                  <Trend rows={timeline} />
                  {!!selected.changes?.length && (
                    <details>
                      <summary>同条消息的历史价格（{selected.changes.length}）</summary>
                      {[...selected.changes].reverse().map((p, i) => (
                        <div className="channel-log" key={i}>
                          <span>{when(p.at)}</span>
                          <b>{p.discount}</b>
                        </div>
                      ))}
                    </details>
                  )}
                  {timeline.slice(0, detailLimit).map((row) => (
                    <details key={row.id}>
                      <summary className="channel-log cursor-pointer">
                        <span>{when(row.source.time)}</span>
                        <span>{row.source.group || '手动录入'}</span>
                        <b>{row.discount}</b>
                      </summary>
                      <div className="channel-source">
                        <small>
                          {nameOf(row.source)} · {row.basis || '计价依据待确认'}
                        </small>
                        <p>{row.source.text}</p>
                      </div>
                    </details>
                  ))}
                  {timeline.length > detailLimit && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => showHistory({ id: selected.id, limit: detailLimit + 100 })}
                    >
                      加载更早的报价
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-muted-foreground"
                    onClick={() => void remove(selected)}
                  >
                    <Trash2 size={15} />
                    移除报价
                  </Button>
                </>
              )}
            </div>
          ) : (
            <div className="channel-empty">
              <Messages size={34} />
              选择记录查看发布者和原文
            </div>
          )}
        </aside>
      )}
      {overlay}
      {tool === 'batch' && (
        <BatchPanel book={book} close={() => openTool('')} picked={picked} save={save} />
      )}
      {resource && (
        <ResourceEditor
          resources={resources}
          initial={resource}
          close={() => editResource(null)}
          save={storeResources}
          error={error}
        />
      )}
      {panel && (
        <Modal
          title={titles[panel.type]}
          close={close}
          description={
            {
              rules: '先按关键词筛选，再按型号、分辨率和计费单位拆分报价。',
              paste: '同一来源群和发布者代号共用跟进笔记。多条报价可逐行校正。',
              edit: '原始广告仍保留在消息原文中。',
              follow:
                panel.type === 'follow'
                  ? nameOf(panel.quote.source) + ' 的笔记与合作进度适用于该发布者的全部报价。'
                  : '',
              promote:
                panel.type === 'promote'
                  ? '共 ' +
                    panel.offers.length +
                    ' 条，其中 ' +
                    panel.offers.filter((o) => stateOf(o, days, now) !== '已核价').length +
                    ' 条待核价。请核对售价与目标群。'
                  : ''
            }[panel.type]
          }
        >
          {error && panel.type !== 'rules' && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          {panel.type === 'rules' && (
            <RuleEditor
              account={account}
              connected={connected}
              busy={busy}
              error={error}
              groups={groups}
              rule={rule}
              resources={resources}
              save={async (next, hours) => {
                if (await save({ rule: next, lastScan: 0 })) {
                  done(next.continuous ? '已保存时刻监控规则' : '已保存采集规则')
                  if (hours && !next.continuous) void scan(hours)
                }
              }}
            />
          )}
          {panel.type === 'paste' && (
            <PasteForm
              brands={dictionaryNames(rule)}
              resources={resources}
              save={async (item) => {
                if (await save({ listings: [item] })) {
                  switchTab(tabs[0])
                  setQuery('')
                  select(item.id + ':0')
                  done('已收录 ' + item.offers.length + ' 条报价')
                }
              }}
            />
          )}
          {panel.type === 'edit' && (
            <EditQuote
              offer={panel.quote}
              save={async (next) => {
                const { index } = panel.quote
                const source = book.listings.get(panel.quote.source.id) || panel.quote.source
                if (source !== panel.quote.source) {
                  toast({ title: '原消息已更新，请重新打开核价' })
                  close()
                  return
                }
                const offers = source.offers.map((offer, i) => (i === index ? next : offer))
                if (await save({ listings: [{ ...source, offers }] })) done('报价已保存')
              }}
            />
          )}
          {panel.type === 'follow' && (
            <FollowForm
              value={follow(panel.quote)}
              save={async (value) => {
                if (await save({ follow: { id: panel.quote.supplier, value } })) done('跟进已保存')
              }}
            />
          )}
          {panel.type === 'promote' && (
            <PromotionForm
              openPromotion={async (text, targets, mode) => {
                if (
                  campaign.draft.text.trim() &&
                  campaign.draft.text !== text &&
                  !(await confirm({
                    title: '替换推广页的已有草稿？',
                    description: '将当前核价文案带入推广页，原文案会被替换。',
                    action: '替换草稿'
                  }))
                )
                  return
                campaign.importQuote(text, targets, mode, panel.sources)
                close()
                onOpenPromotion()
              }}
              initial={panel.draft}
              prices={comparisons}
              templates={book.templates}
              saveTemplates={(templates) => save({ templates })}
              issue={quoteIssue(panel.sources, currentQuotes, comparisons, days)}
              groups={connected ? groups : []}
              offers={panel.offers}
              tasks={book.tasks}
              enqueue={async (tasks, sendNow) => {
                if (tasks.some((task) => validateTask.current(task))) {
                  toast({ title: '数据已变化，请重新生成推广' })
                  return
                }
                const batchId = crypto.randomUUID()
                tasks = tasks.map((t) => ({ ...t, batchId, kind: 'quote', mode: 'assisted' }))
                if (await save({ tasks })) {
                  setQueueId(tasks[0].id)
                  close()
                  if (sendNow) await publish(tasks)
                  else toast({ title: '已保存 ' + tasks.length + ' 个待办', variant: 'success' })
                }
              }}
              onSendSettings={(draft) => {
                setPanel({ ...panel, draft })
                onSendSettings()
              }}
            />
          )}
        </Modal>
      )}
    </div>
  )
}
