import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import type { Contact } from '../../../../shared/types'
import {
  Button,
  Checkbox,
  Input,
  SegmentedControl,
  SegmentedControlItem,
  useToast
} from '../../components/ui'
import { useConfirmation } from '../../components/ui/useConfirmation'
import { ModelIcon } from '../../components/ui/ModelIcon'
import {
  Activity,
  ArrowUpRight,
  ChartNoAxesColumn,
  ClipboardList,
  Clock,
  Layers,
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
import { useChannelBook } from './useChannelBook'
import { PromotionQueue } from './PromotionQueue'
import type { PromotionTask } from './promotions'
import type { ChannelPromotionResult } from '../../../../shared/channel-promotion'
import { isWindows } from '../../utils/runtime-environment'
import {
  multiplier,
  newFollowUp,
  offerHistory,
  stages,
  type FollowUp,
  type Listing,
  type Quote
} from './quotes'
import './channels.scss'

interface Props {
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
const tabs = ['模型报价', '供应商', '渠道比价']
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
  | { type: 'promote'; offers: Quote[] }
function rateOrder(a: Quote, b: Quote, reverse = false): number {
  const left = multiplier(a.discount)
  const right = multiplier(b.discount)
  if (left === null) return right === null ? 0 : 1
  if (right === null) return -1
  return reverse ? right - left : left - right
}

export function ChannelWorkspace({
  account,
  active,
  connected,
  contacts,
  onLocate,
  onSendSettings
}: Props): ReactElement | null {
  const groups = useMemo(() => contacts.filter((c) => c.type === 'group'), [contacts])
  const { book, save, error, retry, scan, stop, status, busy } = useChannelBook(
    account,
    connected,
    groups
  )
  const { toast } = useToast()
  const confirm = useConfirmation()
  const [panel, setPanel] = useState<Panel | null>(null)
  const [queueId, setQueueId] = useState<string | null>(null)
  const batch = useRef<AbortController | null>(null)
  const [progress, setProgress] = useState('')
  useEffect(() => {
    if (!connected) batch.current?.abort()
    return () => batch.current?.abort()
  }, [account, connected])
  const publish = async (tasks: PromotionTask[]): Promise<void> => {
    if (batch.current || !connected || !tasks.length) return
    const controller = new AbortController()
    batch.current = controller
    try {
      for (const [index, task] of tasks.entries()) {
        if (controller.signal.aborted) break
        setProgress('正在发送 ' + (index + 1) + ' / ' + tasks.length + ' · ' + task.groupName)
        const sending: PromotionTask = {
          ...task,
          state: 'sending',
          automatic: true,
          updatedAt: Date.now(),
          error: undefined
        }
        if (!(await save({ tasks: [sending] }))) break
        if (controller.signal.aborted) {
          await save({ tasks: [task] })
          break
        }
        let result: ChannelPromotionResult
        try {
          result = await window.api.publishPromotion({
            attempt: crypto.randomUUID(),
            account,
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
          toast({ title: result.error || '推广已暂停' })
          break
        }
        if (index + 1 === tasks.length)
          toast({ title: '已发送至 ' + tasks.length + ' 个群', variant: 'success' })
      }
    } finally {
      batch.current = null
      setProgress('')
    }
  }
  const [tab, setTab] = useState(tabs[0])
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('全部状态')
  const [sort, setSort] = useState(sortOptions[0])
  const [selection, select] = useState('')
  const [checked, setChecked] = useState<string[]>([])
  const [limit, setLimit] = useState(100)
  const history = useMemo(
    () => offerHistory(Array.from(book?.listings.values() || [])),
    [book?.listings]
  )
  const quotes = useMemo(() => Array.from(history.values(), (rows) => rows[0]), [history])
  const people = useMemo(() => {
    const map = new Map<string, Quote[]>()
    for (const row of quotes) {
      const rows = map.get(row.supplier)
      if (rows) rows.push(row)
      else map.set(row.supplier, [row])
    }
    return map
  }, [quotes])
  if (!active) return null
  if (!book)
    return (
      <div className="m-auto text-sm">
        {error || status || '读取渠道数据…'}
        {error && <Button onClick={retry}>重试</Button>}
      </div>
    )
  if (queueId !== null) {
    return (
      <PromotionQueue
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
  const { rule } = book
  const supplierMode = tab === tabs[1]
  const comparing = tab === tabs[2]
  const follow = (row: Quote): FollowUp => book.people.get(row.supplier) || newFollowUp
  const keyword = query.trim().toLowerCase()
  const matches = quotes.filter((row) => {
    if (
      filter !== '全部状态' &&
      filter !== (supplierMode ? follow(row).stage : row.verified ? '已核价' : '待核价')
    )
      return false
    return [
      row.model,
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
  if (comparing)
    rows.sort(
      (a, b) => a.model.localeCompare(b.model, 'zh-CN', { numeric: true }) || rateOrder(a, b)
    )
  else if (!supplierMode && sort !== sortOptions[0])
    rows.sort((a, b) => rateOrder(a, b, sort === sortOptions[2]))
  const selected = rows.find((row) => row.id === selection) ?? rows[0]
  const selectedSource = selected?.source
  const group = selectedSource?.groupId
    ? groups.find((g) => g.md5 === selectedSource.groupId)
    : undefined
  const timeline = selected
    ? Array.from(history.values()).find((items) => items[0] === selected) || []
    : []
  const picked = quotes.filter((row) => checked.includes(row.id))
  const close = (): void => setPanel(null)
  const done = (title: string): void => {
    toast({ title, variant: 'success' })
    close()
  }
  const switchTab = (value: string): void => {
    setTab(value)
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
      : { id: row.source.id, offers: [], time: 0, group: '', text: '', sender: '' }
    if (await save({ listings: [source] })) {
      setChecked([])
      select('')
    }
  }
  const stats = [
    { name: '最新报价', count: quotes.length, Icon: WalletCards },
    {
      name: '模型与系列',
      count: new Set(quotes.map((q) => q.model.toLowerCase())).size,
      Icon: Layers
    },
    { name: '发布者', count: people.size, Icon: Users },
    { name: '待核价', count: quotes.filter((q) => !q.verified).length, Icon: Clock }
  ]
  const trigger = (): void => setPanel({ type: 'paste' })
  const config = (): void => setPanel({ type: 'rules' })
  const sorted = rows.slice(0, limit)
  return (
    <div className="channel-hub">
      <section className="channel-main">
        <div className="channel-top">
          <h1>模型渠道</h1>
          <span className={'channel-monitor ' + (rule.auto && connected ? 'online' : '')}>
            <Activity size={15} />
            {!connected
              ? '连接已断开'
              : rule.auto
                ? '自动采集 · ' + rule.groups.length + ' 群'
                : '自动采集已关闭'}
          </span>
          <div className="flex gap-2 ml-auto">
            {isWindows && (
              <Button variant="outline" onClick={() => setQueueId('')}>
                <ListChecks size={16} />
                推广任务{pendingTasks > 0 ? ' (' + pendingTasks + ')' : ''}
              </Button>
            )}
            <Button variant="outline" onClick={config} disabled={busy}>
              <SlidersHorizontal size={16} />
              采集规则
            </Button>
            <Button onClick={trigger}>
              <Plus size={16} />
              粘贴消息
            </Button>
          </div>
        </div>
        <div className="channel-stats">
          {stats.map(({ name, count, Icon }) => (
            <div key={name}>
              <span>
                <Icon size={20} />
              </span>
              <div>
                <small>{name}</small>
                <strong>{count.toLocaleString()}</strong>
              </div>
            </div>
          ))}
        </div>
        <div className="channel-tools">
          <SegmentedControl value={tab} onValueChange={switchTab} aria-label="渠道视图">
            {tabs.map((value, i) => {
              const Icon = [ClipboardList, Users, ChartNoAxesColumn][i]
              return (
                <SegmentedControlItem key={value} value={value}>
                  <Icon size={16} />
                  {value}
                </SegmentedControlItem>
              )
            })}
          </SegmentedControl>
          <Button
            className="ml-auto"
            variant="outline"
            disabled={supplierMode || (checked.length ? !picked.length : !selected)}
            onClick={() =>
              setPanel({ type: 'promote', offers: picked.length ? picked : [selected] })
            }
          >
            <Send size={16} />
            生成推广{picked.length ? ' (' + picked.length + ')' : ''}
          </Button>
        </div>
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
            onChange={setFilter}
            items={['全部状态', ...(supplierMode ? stages : ['待核价', '已核价'])]}
          />
          {!supplierMode && !comparing && (
            <Choice label="报价排序" value={sort} onChange={setSort} items={sortOptions} />
          )}
        </div>
        {comparing && (
          <p className="channel-note">
            按型号分组，倍率从低到高排列。请核对基准价、计费单位和渠道后再比价。
          </p>
        )}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        <div className="channel-list" key={tab + query + sort + filter}>
          <div className={'channel-header ' + (supplierMode ? 'person-columns' : 'offer-columns')}>
            {(supplierMode
              ? ['发布者', '最新报价数', '合作进度', '下次联系', '最近发布']
              : ['', '模型 / 档位', '渠道', '报价', '发布者', '核价', '时间']
            ).map((label) => (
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
                {!supplierMode && (
                  <Checkbox
                    aria-label={'选择 ' + row.model + ' ' + row.channel}
                    checked={checked.includes(row.id)}
                    onCheckedChange={(yes) =>
                      setChecked((ids) =>
                        yes ? [...ids, row.id] : ids.filter((id) => id !== row.id)
                      )
                    }
                  />
                )}
                <Button
                  variant="ghost"
                  aria-pressed={selected === row}
                  className={supplierMode ? 'person-columns' : 'offer-columns'}
                  onClick={() => select(row.id)}
                >
                  {supplierMode ? (
                    <>
                      <span className="channel-name">
                        <i>{nameOf(source).slice(0, 1)}</i>
                        <b>{nameOf(source)}</b>
                      </span>
                      <span>{people.get(row.supplier)?.length}</span>
                      <span>{person.stage}</span>
                      <span>{person.next || '未安排'}</span>
                    </>
                  ) : (
                    <>
                      <span className="channel-name">
                        <i>
                          <ModelIcon model={row.model} vision={/kling|可灵/i.test(row.model)} />
                        </i>
                        <b title={row.model}>
                          {row.model}
                          {row.tier && <small>{row.tier}</small>}
                        </b>
                      </span>
                      <span title={row.channel}>{row.channel || '待确认'}</span>
                      <strong>{row.discount}</strong>
                      <span title={nameOf(source)}>{nameOf(source)}</span>
                      <span>
                        <em className={row.verified ? 'verified' : ''}>
                          {row.verified ? '已核价' : '待核价'}
                        </em>
                      </span>
                    </>
                  )}
                  <time>{when(source.time)}</time>
                </Button>
              </div>
            )
          })}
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
                  }}
                >
                  清除筛选
                </Button>
              ) : (
                <>
                  <p>粘贴一条广告预览提取结果，或在采集规则里选择来源群。</p>
                  <Button onClick={trigger}>粘贴群消息</Button>
                </>
              )}
            </div>
          )}
        </div>
        <footer>
          <span>
            共 {rows.length} {supplierMode ? '位发布者' : '条报价'}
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
          {busy ? (
            <Button variant="outline" size="sm" onClick={stop}>
              停止
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              disabled={!connected}
              onClick={() => (rule.groups.length ? void scan(24) : config())}
            >
              扫描近 24 小时
            </Button>
          )}
        </footer>
      </section>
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
                    {[selected.channel || '渠道待确认', selected.tier].filter(Boolean).join(' · ')}
                  </p>
                  <div className="flex gap-3 items-baseline">
                    <strong>{selected.discount}</strong>
                    <span>
                      {selected.verified ? '成本倍率' : '参考倍率'}{' '}
                      {multiplier(selected.discount) ?? '待确认'}
                    </span>
                  </div>
                  <small>{selected.basis || '基准价与计费单位待确认'}</small>
                </section>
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
                {timeline.map((row) => (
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
      {panel && (
        <Modal
          title={titles[panel.type]}
          close={close}
          description={
            {
              rules: '先按关键词筛选，再从同一条群消息里拆出模型、渠道和折扣。',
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
                    panel.offers.filter((o) => !o.verified).length +
                    ' 条待核价。请核对售价与目标群。'
                  : ''
            }[panel.type]
          }
        >
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          {panel.type === 'rules' && (
            <RuleEditor
              groups={groups}
              rule={rule}
              save={async (next, hours) => {
                if (await save({ rule: next, lastScan: Math.floor(Date.now() / 1000) })) {
                  done('已保存采集规则')
                  if (hours) void scan(hours)
                }
              }}
            />
          )}
          {panel.type === 'paste' && (
            <PasteForm
              brands={rule.brands}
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
                const { source, index } = panel.quote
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
              groups={connected ? groups : []}
              offers={panel.offers}
              tasks={book.tasks}
              enqueue={async (tasks, sendNow) => {
                if (await save({ tasks })) {
                  setQueueId(tasks[0].id)
                  close()
                  if (sendNow) await publish(tasks)
                  else toast({ title: '已保存 ' + tasks.length + ' 个待办', variant: 'success' })
                }
              }}
              onSendSettings={() => {
                close()
                onSendSettings()
              }}
            />
          )}
        </Modal>
      )}
    </div>
  )
}
