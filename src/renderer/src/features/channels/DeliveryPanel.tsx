import { useEffect, useMemo, useState, type ReactElement } from 'react'
import type { Contact } from '../../../../shared/types'
import {
  Button,
  Input,
  ScrollArea,
  useToast,
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription
} from '../../components/ui'
import { Person, Roster, SearchBox, Switcher, Recipients } from './Recipients'
import type { Book } from './channelData'
import type { Change } from './useChannelBook'
import {
  dayStart,
  deliveryLabels,
  limitsFor,
  limitFields,
  usage,
  validLimits,
  type SendLimits
} from './delivery'

export function DeliveryPanel({
  book,
  people,
  busy,
  save,
  openTask
}: {
  book: Book
  people: Contact[]
  busy: boolean
  save: (change: Change) => Promise<boolean>
  openTask: (id: string) => void
}): ReactElement {
  const [blocked, setBlocked] = useState<Set<string> | null>(null)
  const limits = limitsFor(book.sendLimits)
  const [draft, edit] = useState<SendLimits>(limits)
  const [saving, lock] = useState(false)
  const [range, select] = useState('今天')
  const [query, search] = useState('')
  const [filter, pick] = useState('全部')
  const [now, clock] = useState(Date.now)
  const { toast } = useToast()
  useEffect(() => {
    const id = window.setInterval(() => clock(Date.now()), 15000)
    return () => window.clearInterval(id)
  }, [])
  const records = book.deliveries ?? []
  const { used } = usage(records, now)
  const from = new Date(dayStart(now))
  if (range === '近 7 天') from.setDate(from.getDate() - 6)
  const since = range === '全部时间' ? 0 : from.getTime()
  const tasks = useMemo(() => new Map(book.tasks.map((t) => [t.id, t])), [book.tasks])
  const inRange = records.filter((r) => r.at >= since)
  const sent = inRange.filter((r) => r.state === 'sent')
  const friends = sent.filter((r) => r.user).length
  const visible = inRange.filter((r) => {
    const task = tasks.get(r.taskId)
    return (
      (filter === '全部' || filter === deliveryLabels[r.state]) &&
      [task?.groupName, task?.username, task?.content, r.error].some((value) =>
        (value ?? '').toLowerCase().includes(query.trim().toLowerCase())
      )
    )
  })
  const apply = async (): Promise<void> => {
    lock(true)
    try {
      if (await save({ sendLimits: draft })) toast({ title: '发送设置已保存', variant: 'success' })
    } finally {
      lock(false)
    }
  }
  return (
    <div className="pr-body pr-batches">
      <aside className="pr-pane">
        <h2>发送设置</h2>
        <ScrollArea className="pr-roster">
          <div className="grid gap-2 p-1">
            {limitFields.map(({ key, label, min, max, unit }) => (
              <label key={key} className="grid gap-1">
                {label}
                <Input
                  type="number"
                  aria-label={label}
                  disabled={busy || saving}
                  value={draft[key] || ''}
                  min={min}
                  max={max}
                  step={1}
                  onChange={(e) => edit({ ...draft, [key]: Number(e.target.value) })}
                />
                <small>
                  {min} – {max}
                  {' ' + unit}
                </small>
              </label>
            ))}
            <div className="pr-status">
              <b>
                今日已尝试 {used} / {limits.daily}
              </b>
              <small>好友与群聊共用。失败和待核对也计入，人工标记不另计。</small>
            </div>
            <small>
              从上一条处理结束开始计时。每轮发完后休息，倒计时结束自动继续。达到每日上限后保留待办。当天同一会话已发过的相同文案会跳过。
            </small>
            <small>只向同意接收的好友和允许推广的群发送。间隔和上限不能保证账号不受限。</small>
          </div>
        </ScrollArea>
        <Button
          variant="outline"
          disabled={busy || saving}
          onClick={() => setBlocked(new Set(book.excludedRecipients))}
        >
          拒收名单 ({book.excludedRecipients?.length ?? 0})
        </Button>
        {blocked && (
          <Dialog
            open
            onOpenChange={() => {
              if (!saving) setBlocked(null)
            }}
          >
            <DialogContent className="pr-modal pr-confirm">
              <DialogTitle>拒收名单</DialogTitle>
              <DialogDescription>
                勾选不再接收推广的好友和群聊。保存后，已有待办也会跳过这些会话。分组成员保持不变。
              </DialogDescription>
              <Recipients
                label="拒收对象"
                people={people}
                ids={blocked}
                change={(ids, add) => {
                  const next = new Set(blocked)
                  for (const id of ids) {
                    if (add) next.add(id)
                    else next.delete(id)
                  }
                  setBlocked(next)
                }}
              />
              <div className="pr-line">
                <span>已排除 {blocked.size} 个会话</span>
                <Button
                  className="ml-auto"
                  variant="outline"
                  disabled={saving}
                  onClick={() => setBlocked(null)}
                >
                  取消
                </Button>
                <Button
                  disabled={saving || busy}
                  onClick={async () => {
                    lock(true)
                    try {
                      if (await save({ excludedRecipients: [...blocked] })) setBlocked(null)
                    } finally {
                      lock(false)
                    }
                  }}
                >
                  保存拒收名单
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
        <Button disabled={!validLimits(draft) || busy || saving} onClick={() => void apply()}>
          保存发送设置
        </Button>
      </aside>
      <section className="pr-pane">
        <div className="pr-line wrap">
          <h2>发送统计</h2>
          <Switcher
            name="统计时间"
            value={range}
            items={['今天', '近 7 天', '全部时间']}
            set={select}
          />
        </div>
        <div className="pr-metrics">
          {[
            ['已发送', sent.length],
            ['好友', friends],
            ['群聊', sent.length - friends],
            ['失败', inRange.filter((r) => r.state === 'failed').length],
            ['待核对', inRange.filter((r) => r.state === 'uncertain').length]
          ].map(([label, count]) => (
            <div key={label}>
              <small>{label}</small>
              <strong>{count}</strong>
            </div>
          ))}
        </div>
        <div className="pr-line wrap">
          <Switcher
            name="记录状态"
            value={filter}
            items={['全部', '已发送', '失败', '待核对', '确认未发']}
            set={pick}
          />
          <SearchBox name="搜索收件人、文案或失败原因" value={query} set={search} />
        </div>
        <Roster
          items={visible}
          id={(r) => r.taskId + '-' + r.at}
          label="推广发送记录"
          reset={query + filter + range}
          height={66}
          row={(r) => {
            const t = tasks.get(r.taskId)
            return (
              <div className="pr-person">
                <Person
                  user={r.user}
                  name={t?.groupName ?? '已移除任务'}
                  detail={t?.content || '无文案'}
                />
                <span className="pr-status">
                  {r.method === 'manual'
                    ? '人工标记'
                    : r.method === 'external'
                      ? '外部接口'
                      : '本地自动'}
                  <small>{new Date(r.at).toLocaleString('zh-CN', { hour12: false })}</small>
                </span>
                <span className={'pr-status ' + (r.state === 'sent' ? 'pr-ok' : '')}>
                  {deliveryLabels[r.state]}
                  {r.checked && <small>人工核对</small>}
                </span>
                {r.error && (
                  <span className="pr-reason" title={r.error}>
                    {r.error}
                  </span>
                )}
                {t && (
                  <Button size="sm" variant="ghost" onClick={() => openTask(t.batchId ?? t.id)}>
                    查看任务
                  </Button>
                )}
              </div>
            )
          }}
        />
        <small>
          共 {visible.length} 条记录 · 按尝试开始时间统计，重试单独记录。保留最近 5000
          条和今日全部记录。
        </small>
      </section>
    </div>
  )
}
