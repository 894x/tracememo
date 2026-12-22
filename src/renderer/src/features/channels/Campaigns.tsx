import { useMemo, useState, type ReactElement } from 'react'
import { Button, ScrollArea } from '../../components/ui'
import { Copy, Send, Trash2, Check, RefreshCw } from '../../components/ui/icons'
import { useConfirmation } from '../../components/ui/useConfirmation'
import { deliveryBatches, taskLabels, type PromotionTask } from './promotions'
import { Person, Roster, SearchBox, Switcher } from './Recipients'
import type { Change } from './useChannelBook'
type Task = PromotionTask
const stamp = (t: number): string =>
  new Date(t).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })
const unresolved = (t: Task): boolean => t.state === 'uncertain' || t.state === 'copied'
const pending = (t: Task): boolean => t.state === 'queued' || t.state === 'failed'
const batchKey = (t: Task): string => t.batchId ?? t.id
export function Campaigns({
  summary,
  tasks,
  batchId,
  select,
  connected,
  busy,
  issue,
  save,
  publish,
  reuse
}: {
  summary: string
  tasks: Task[]
  batchId: string
  select: (id: string) => void
  connected: boolean
  busy: boolean
  issue: (t: Task) => string
  save: (change: Change) => Promise<boolean>
  publish: (tasks: Task[]) => Promise<void>
  reuse: (t: Task) => Promise<void>
}): ReactElement {
  const [query, find] = useState('')
  const [search, set] = useState('')
  const [filter, pick] = useState('全部')
  const [locking, lock] = useState(false)
  const ask = useConfirmation()
  const disabled = busy || locking
  const sentNames = useMemo(
    () =>
      new Set(
        tasks.filter((t) => t.state === 'sent').map((t) => JSON.stringify([t.username, t.content]))
      ),
    [tasks]
  )
  const batches = useMemo(
    () =>
      deliveryBatches(tasks).filter((items) =>
        items.some((t) =>
          [t.content, t.groupName, t.username].some((v) =>
            v.toLowerCase().includes(query.trim().toLowerCase())
          )
        )
      ),
    [tasks, query]
  )
  const rows = batches.find((b) => batchKey(b[0]) === batchId) ?? batches[0] ?? []
  const first = rows[0]
  const sent = rows.filter((t) => t.state === 'sent').length
  // A lost write after dispatch leaves 'sending' in the book until reload.
  const needsReview = (t: Task): boolean => unresolved(t) || (!busy && t.state === 'sending')
  const check = rows.filter(needsReview)
  const next = rows.filter(pending)
  const failed = rows.filter((t) => t.state === 'failed')
  const reason = first && issue(first)
  const visible = rows.filter(
    (t) =>
      (filter === '全部' ||
        (filter === '待核对' ? needsReview(t) : taskLabels[t.state] === filter)) &&
      (t.groupName + ' ' + t.username).toLowerCase().includes(search.trim().toLowerCase())
  )
  const confirmAction = async (
    items: Task[],
    action: '发送' | '取消' | '标记' | '未发送'
  ): Promise<void> => {
    if (disabled || !items.length) return
    lock(true)
    try {
      const send = action === '发送',
        remove = action === '取消'
      const duplicates = send
        ? items.filter((t) => sentNames.has(JSON.stringify([t.username, t.content]))).length
        : 0
      const name = items.length === 1 ? '「' + items[0].groupName + '」' : items.length + ' 个会话'
      if (
        !(await ask({
          title: send
            ? '确认发送至' + name + '？'
            : remove
              ? '取消向' + name + '发送？'
              : '已在微信核对' + name + '？',
          description: send
            ? (items[0].mode === 'external'
                ? '通过外部接口逐个发送。'
                : '发送时将切换到微信，请勿操作键鼠。') +
              summary +
              '。超出每日上限的部分保留待办。请确认收件人同意接收。' +
              (duplicates ? '其中 ' + duplicates + ' 个会话已发过相同文案，今日已发的会跳过。' : '')
            : remove
              ? '仅移除本次未发送的任务，不撤回已发消息。'
              : action === '标记'
                ? '已找到对应消息，标记为已发送。'
                : '确认微信中尚未发出这条消息，将它放回待发送列表。',
          action: send
            ? '确认发送'
            : remove
              ? '取消发送'
              : action === '标记'
                ? '确认已发送'
                : '确认未发送',
          destructive: remove
        }))
      )
        return
      if (send) await publish(items)
      else if (remove) await save({ removeTasks: items.map((t) => t.id) })
      else
        await save({
          tasks: items.map((t) => ({
            ...t,
            state: action === '标记' ? 'sent' : 'queued',
            updatedAt: Date.now(),
            automatic: false,
            error: undefined
          }))
        })
    } finally {
      lock(false)
    }
  }
  return (
    <div className="pr-body pr-batches">
      <aside className="pr-pane">
        <h2>推广批次 · {batches.length}</h2>
        <SearchBox name="搜文案、好友或群" value={query} set={find} />
        <ScrollArea className="pr-roster">
          {batches.map((b) => {
            const top = b[0],
              n = b.filter((t) => t.state === 'sent').length
            return (
              <button
                key={batchKey(top)}
                className={'pr-folder ' + (b === rows ? 'picked' : '')}
                onClick={() => {
                  select(batchKey(top))
                  pick('全部')
                  set('')
                }}
              >
                <b>{top.content}</b>
                <small>
                  {stamp(top.createdAt)} · {top.kind === 'custom' ? '自定义文案' : '渠道报价'}
                </small>
                <small>
                  已发送 {n} / {b.length} ·{' '}
                  {b.some(needsReview)
                    ? '待核对'
                    : b.some((t) => t.state === 'sending')
                      ? '发送中'
                      : b.some((t) => t.state === 'failed')
                        ? '失败'
                        : n === b.length
                          ? '已完成'
                          : '待发送'}
                </small>
              </button>
            )
          })}
        </ScrollArea>
      </aside>
      <section className="pr-pane">
        {first ? (
          <>
            <div className="pr-line wrap">
              <h2>发送明细</h2>
              <small>
                {first.mode === 'external' ? '外部发送接口' : '本地自动发送'} ·{' '}
                {stamp(first.createdAt)}
              </small>
              <Button
                className="ml-auto"
                variant="outline"
                disabled={disabled || !!reason}
                onClick={() => void reuse(first)}
              >
                <Copy size={15} />
                复用文案
              </Button>
            </div>
            <p className="pr-message">{first.content}</p>
            <div className="pr-line wrap">
              <b>
                已发送 {sent} / {rows.length}
              </b>
              <progress value={sent} max={rows.length} />
              <small>
                待核对 {check.length} · 失败 {failed.length} · 待发送 {next.length - failed.length}
              </small>
            </div>
            {reason && <span role="alert">{reason}</span>}
            {!!check.length && (
              <span role="alert">请先在微信核对发送结果。核对前不会自动重发。</span>
            )}
            <div className="pr-line wrap">
              <Switcher
                name="任务状态"
                value={filter}
                set={pick}
                items={['全部', '待发送', '失败', '待核对', '已发送']}
              />
              <SearchBox name="筛选本批收件人" value={search} set={set} />
            </div>
            <Roster
              items={visible}
              reset={filter + search + batchKey(first)}
              id={(t) => t.id}
              label="发送明细"
              height={64}
              row={(t) => (
                <div className="pr-person">
                  <Person
                    name={t.groupName}
                    user={t.recipientType === 'user'}
                    detail={t.username}
                  />
                  <span className={'pr-status ' + (t.state === 'sent' ? 'pr-ok' : '')}>
                    {needsReview(t) ? '待核对' : taskLabels[t.state]}
                    <small>{stamp(t.updatedAt)}</small>
                  </span>
                  {t.error && (
                    <span className="pr-reason" title={t.error}>
                      {t.error}
                    </span>
                  )}
                  {needsReview(t) ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={disabled}
                        onClick={() => void confirmAction([t], '标记')}
                      >
                        <Check size={14} />
                        已发送
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={disabled}
                        onClick={() => void confirmAction([t], '未发送')}
                      >
                        未发送
                      </Button>
                    </>
                  ) : (
                    pending(t) && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={disabled || !connected || !!issue(t) || !!check.length}
                          onClick={() => void confirmAction([t], '发送')}
                        >
                          {t.state === 'failed' ? '重试' : '发送'}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={'取消发送给' + t.groupName}
                          disabled={disabled}
                          onClick={() => void confirmAction([t], '取消')}
                        >
                          <Trash2 size={15} />
                        </Button>
                      </>
                    )
                  )}
                </div>
              )}
            />
            {!!next.length && (
              <footer className="pr-line wrap">
                <Button
                  variant="ghost"
                  disabled={disabled}
                  onClick={() => void confirmAction(next, '取消')}
                >
                  取消剩余 ({next.length})
                </Button>
                <span className="ml-auto" />
                {!!failed.length && (
                  <Button
                    variant="outline"
                    disabled={disabled || !!check.length || !connected || !!reason}
                    onClick={() => void confirmAction(failed, '发送')}
                  >
                    <RefreshCw size={15} />
                    仅重试失败
                  </Button>
                )}
                <Button
                  disabled={disabled || !connected || !!check.length || !!reason}
                  onClick={() => void confirmAction(next, '发送')}
                >
                  <Send size={15} />
                  发送本批剩余 ({next.length})
                </Button>
              </footer>
            )}
          </>
        ) : (
          <p className="pr-empty">
            {query ? '没有匹配的推广任务' : '暂无推广任务，选择「新建推广」开始编辑。'}
          </p>
        )}
      </section>
    </div>
  )
}
