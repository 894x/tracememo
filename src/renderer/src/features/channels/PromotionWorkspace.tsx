import { useState, useMemo, useRef, useEffect, type ReactElement } from 'react'
import { isPromotionContact, promotionName } from '../../../../shared/channel-promotion'
import type { Contact } from '../../../../shared/types'
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  ScrollArea,
  Textarea,
  useToast
} from '../../components/ui'
import {
  BookOpen,
  Copy,
  Plus,
  Send,
  Settings,
  Trash2,
  Users,
  Check,
  CheckCircle2
} from '../../components/ui/icons'
import { useConfirmation } from '../../components/ui/useConfirmation'
import {
  amendChoice,
  audienceTargets,
  emptyChoice,
  toggleAudience,
  audienceSummary,
  createTask,
  defaultPromotionMode,
  planPromotion,
  type PromotionTask,
  type Audience
} from './promotions'
import { Recipients, AudienceManager, Switcher, SearchBox } from './Recipients'
import { PromotionModePicker } from './WechatDesktop'
import { isWindows } from '../../utils/runtime-environment'
import type { Book } from './channelData'
import type { Change } from './useChannelBook'
import { DeliveryPanel } from './DeliveryPanel'
import { limitsFor, usage } from './delivery'
import { Campaigns } from './Campaigns'
import { quoteIssue } from './pricing'
import type { Quote } from './quotes'
import type { Comparison } from './comparison'
import './promotion.scss'

import { blank, type References, type CampaignState } from './usePromotionDraft'
interface Props {
  owner: string
  accountName: string
  book: Book
  campaign: CampaignState
  contacts: Contact[]
  connected: boolean
  issue: (task: PromotionTask) => string
  save: (change: Change) => Promise<boolean>
  error: string
  publish: (tasks: PromotionTask[]) => Promise<void>
  stop: () => void
  progress: string
  settings: () => void
  channels: () => void
  quotes: Map<string, Quote>
  comparisons: Map<string, Comparison>
}
const noGroups: Audience[] = []
export function PromotionWorkspace({
  owner,
  accountName,
  book,
  campaign,
  contacts,
  connected,
  issue,
  save,
  error,
  publish,
  stop,
  progress,
  settings,
  channels,
  quotes,
  comparisons
}: Props): ReactElement {
  const { draft, update, saved, tab, show, batchId, select } = campaign
  const { choice, mode, sources } = draft
  const text = draft.text.trim()
  const patch = (change: Partial<CampaignState['draft']>): void => update({ ...draft, ...change })
  const [search, find] = useState('')
  const [templates, open] = useState(false)
  const [saving, lock] = useState(false)
  const submitting = useRef(false)
  const [review, preview] = useState<PromotionTask[] | null>(null)
  const [showManager, manage] = useState(tab === '分组管理')
  const ask = useConfirmation()
  const { toast } = useToast()
  const people = useMemo(
    () => [
      ...new Map(
        contacts.filter((c) => isPromotionContact(c, owner)).map((c) => [c.m_nsUsrName, c])
      ).values()
    ],
    [contacts, owner]
  )
  const index = useMemo(() => new Map(people.map((c) => [c.md5, c])), [people])
  const groups = book.audiences ?? noGroups
  const templatesList = book.textTemplates ?? []
  const { ids, members, duplicates } = useMemo(
    () => audienceTargets(choice, groups),
    [choice, groups]
  )
  const selected = useMemo(() => people.filter((c) => ids.has(c.md5)), [ids, people])
  const missing = ids.size - selected.length
  const eligiblePeople = useMemo(() => {
    const excluded = new Set(book.excludedRecipients)
    return selected.filter((c) => !excluded.has(c.md5))
  }, [selected, book.excludedRecipients])
  const plan = useMemo(
    () => planPromotion(eligiblePeople, text, book.tasks),
    [eligiblePeople, text, book.tasks]
  )
  const problem = sources ? quoteIssue(sources, quotes, comparisons, book.rule.validityDays) : ''
  const [ack, confirm] = useState('')
  const ready =
    connected &&
    text.length > 0 &&
    text.length <= 2000 &&
    plan.targets.length > 0 &&
    !problem &&
    (!sources || ack === text) &&
    !saving &&
    !progress
  const go = (next: string): void => {
    if (next === '分组管理') manage(true)
    show(next)
  }
  const already = plan.repeated > 0
  const resetText = async (value: string, refs?: References): Promise<boolean> => {
    if (
      text &&
      draft.text !== value &&
      !(await ask({
        title: '替换当前推广文案？',
        description: '尚未发布的内容将被替换。',
        action: '替换文案'
      }))
    )
      return false
    patch({ text: value, sources: refs })
    confirm('')
    return true
  }
  const make = (): PromotionTask[] => {
    const id = crypto.randomUUID(),
      now = Date.now()
    return plan.targets.map((c) => ({
      ...createTask(c, text),
      batchId: id,
      mode,
      kind: sources ? 'quote' : 'custom',
      sources,
      createdAt: now
    }))
  }
  const submit = async (tasks: PromotionTask[], send: boolean): Promise<void> => {
    if (submitting.current || !ready || !tasks.length) return
    submitting.current = true
    lock(true)
    try {
      if (
        tasks.some((task, i) => {
          const c = plan.targets[i]
          return (
            !c ||
            task.groupId !== c.md5 ||
            task.username !== c.m_nsUsrName ||
            task.groupName !== promotionName(c) ||
            task.recipientType !== c.type ||
            task.content !== text ||
            issue(task)
          )
        }) ||
        plan.targets.length !== tasks.length
      ) {
        preview(null)
        toast({ title: '名单或报价已变化，请重新核对' })
        return
      }
      if (
        !send &&
        already &&
        !(await ask({
          title: '已有相同推广记录',
          description: plan.repeated + ' 个会话曾发送过相同文案，确定再次加入待办？',
          action: '继续加入待办'
        }))
      )
        return
      if (!(await save({ tasks }))) return
      select(tasks[0].batchId!)
      preview(null)
      show('推广任务')
      update({ ...blank(), mode })
      confirm('')
      if (send) await publish(tasks)
    } finally {
      lock(false)
      submitting.current = false
    }
  }
  const groupLabels = useMemo(
    () =>
      new Map(
        groups.map((g) => {
          const rows = g.ids.map((id) => index.get(id)).filter((c): c is Contact => !!c)
          return [
            g.id,
            audienceSummary(rows) + (rows.length !== g.ids.length ? ' · 部分不可用' : '')
          ]
        })
      ),
    [groups, index]
  )
  const [copied, markCopy] = useState(false)
  useEffect(() => {
    markCopy(false)
  }, [text])
  const include = (g: Audience): void => {
    patch({ choice: toggleAudience(choice, g, groups) })
  }
  const shown =
    groups.length <= 4
      ? groups
      : groups.filter((g) => g.name.toLowerCase().includes(search.toLowerCase()))
  const reviewPeople =
    review?.map((t) => index.get(t.groupId)).filter((c): c is Contact => !!c) ?? []
  const busy = saving || !!progress
  const limits = limitsFor(book.sendLimits)
  const remaining = Math.max(0, limits.daily - usage(book.deliveries ?? [], Date.now()).used)
  const summary =
    '间隔 ' +
    limits.seconds +
    ' 秒 · 每 ' +
    limits.batch +
    ' 个会话休息 ' +
    limits.restMinutes +
    ' 分钟后自动继续 · 今日剩余 ' +
    remaining +
    ' 次'
  const modeLabel = mode === 'external' ? '外部发送接口' : '本地自动发送'
  const hint =
    mode === 'external' ? '将通过已配置的外部接口逐个发送。' : '发送时将切换至微信，请勿操作键鼠。'
  return (
    <div className="pr-work">
      <header className="pr-pane pr-line wrap">
        <h1>微信推广</h1>
        <Switcher
          name="推广页面"
          value={tab}
          set={go}
          items={['新建推广', '分组管理', '推广任务', '发送管理']}
        />
        <span className="ml-auto" />
        {progress ? (
          <>
            <span role="status" className="truncate" title={progress}>
              {progress}
            </span>
            <Button size="sm" onClick={stop}>
              {progress.startsWith('正在发送') ? '发完当前后暂停' : '立即暂停'}
            </Button>
          </>
        ) : (
          <>
            {tab === '新建推广' && (
              <small className="pr-note">{saved ? '草稿已保存' : '草稿保存失败'}</small>
            )}
            <b className="pr-account truncate" title={accountName}>
              {accountName}
            </b>
            <small className={connected ? 'pr-ok' : ''}>
              {connected ? '微信已连接' : '微信未连接'}
            </small>
            <Button aria-label="微信发送设置" variant="ghost" size="icon" onClick={settings}>
              <Settings size={17} />
            </Button>
          </>
        )}
      </header>
      {error && <div role="alert">{error}</div>}
      {showManager && (
        <div className="pr-body" hidden={tab !== '分组管理'}>
          <AudienceManager
            groups={groups}
            people={people}
            connected={connected}
            save={async (next) => {
              if (!(await save({ audiences: next }))) return false
              const kept = choice.groups.filter((id) => next.some((g) => g.id === id))
              if (kept.length !== choice.groups.length)
                patch({ choice: { ...choice, groups: kept } })

              return true
            }}
            applyGroup={(g) => {
              patch({ choice: { ...emptyChoice, groups: [g.id] } })
              show('新建推广')
              find('')
            }}
          />
        </div>
      )}
      {tab === '发送管理' && (
        <DeliveryPanel
          people={people}
          book={book}
          busy={busy}
          save={save}
          openTask={(id) => {
            select(id)
            show('推广任务')
          }}
        />
      )}
      {tab === '推广任务' && (
        <Campaigns
          tasks={book.tasks}
          summary={summary}
          batchId={batchId}
          select={select}
          connected={connected}
          busy={busy}
          issue={issue}
          save={save}
          publish={publish}
          reuse={async (t) => {
            if (await resetText(t.content, t.sources)) {
              update({
                ...blank(),
                mode: t.mode ?? defaultPromotionMode(),
                text: t.content,
                sources: t.sources
              })
              show('新建推广')
            }
          }}
        />
      )}
      {tab === '新建推广' && (
        <div className="pr-body pr-compose">
          <section className="pr-pane">
            <div className="pr-line wrap">
              <h2>推广内容</h2>
              <Switcher
                name="文案来源"
                items={['自定义文案', '引用渠道报价']}
                value={sources ? '引用渠道报价' : '自定义文案'}
                set={(v) => {
                  if (v === '引用渠道报价') {
                    channels()
                    toast({ title: '勾选报价，点击「生成推广」，核价后转到推广页' })
                  } else void resetText('')
                }}
              />
              <Button className="ml-auto" variant="outline" size="sm" onClick={() => open(true)}>
                <BookOpen size={15} />
                常用模板
              </Button>
            </div>
            <div className="pr-writing">
              <Textarea
                aria-label="推广文案"
                value={draft.text}
                placeholder="直接输入要发送的文字，无需选择渠道报价…"
                onChange={(e) => {
                  patch({ text: e.target.value })
                  confirm('')
                }}
              />
              <div className="pr-line">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={!text || !!problem}
                  onClick={async () => {
                    try {
                      if (!(await window.api.copyText(text)).success) throw Error()
                      markCopy(true)
                    } catch {
                      toast({ title: '复制失败' })
                    }
                  }}
                >
                  <Copy size={14} />
                  {copied ? '已复制' : '复制文案'}
                </Button>
                {!sources && (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={!text || text.length > 2000 || templatesList.includes(text)}
                    onClick={async () => {
                      await save({ textTemplates: [text, ...templatesList] })
                    }}
                  >
                    <Plus size={14} />
                    {templatesList.includes(text) ? '已存为模板' : '存为模板'}
                  </Button>
                )}
                {sources && (
                  <Button variant="ghost" size="sm" onClick={channels}>
                    重新选报价
                  </Button>
                )}
                <small className="ml-auto" role={text.length > 2000 ? 'alert' : undefined}>
                  {text.length} / 2000
                </small>
              </div>
            </div>
            <div className="pr-line">
              <h2>微信预览</h2>
              <small>仅发送上方文案</small>
            </div>
            <div className="pr-preview">
              <p>{text || '微信消息将在此预览'}</p>
            </div>
            {problem ? (
              <span role="alert">{problem}</span>
            ) : (
              sources && (
                <label className="pr-line">
                  <Checkbox
                    checked={ack === text && !!text}
                    onCheckedChange={(v) => confirm(v ? text : '')}
                  />
                  我已核对本次引用的报价和文案
                </label>
              )
            )}
            <div className="pr-line wrap">
              {isWindows ? (
                <PromotionModePicker value={mode} onChange={(mode) => patch({ mode })} />
              ) : (
                <b>{modeLabel}</b>
              )}
              <Button size="sm" variant="link" onClick={() => go('发送管理')}>
                间隔 {limits.seconds} 秒
              </Button>
            </div>
            {(plan.skipped > 0 || already) && (
              <small role="alert">
                同文案已跳过 {plan.skipped} 个待办，另有 {plan.repeated} 个会话曾发送过
              </small>
            )}
            <footer className="pr-line wrap">
              <strong>{plan.targets.length} 个会话</strong>
              <Button
                className="ml-auto"
                variant="outline"
                disabled={!ready}
                onClick={() => void submit(make(), false)}
              >
                仅存待办
              </Button>
              <Button disabled={!ready} onClick={() => preview(make())}>
                <Send size={15} />
                预览并确认 ({plan.targets.length})
              </Button>
            </footer>
          </section>
          <section className="pr-pane">
            <div className="pr-line wrap">
              <h2>发送对象</h2>
              <b className="pr-ok">{audienceSummary(selected)}</b>
              <Button
                className="ml-auto"
                size="sm"
                variant="outline"
                onClick={() => go('分组管理')}
              >
                <Users size={15} />
                管理分组
              </Button>
            </div>
            {groups.length > 0 ? (
              <>
                <div className="pr-line">
                  <b>按分组选择</b>
                  {groups.length > 4 && <SearchBox name="搜索分组" value={search} set={find} />}
                </div>
                <ScrollArea
                  className="pr-sets"
                  viewportProps={{ role: 'region', 'aria-label': '可选分组', tabIndex: 0 }}
                >
                  <div className="pr-set-grid">
                    {shown.map((g) => {
                      const active = choice.groups.includes(g.id)

                      return (
                        <button
                          key={g.id}
                          className={'pr-folder ' + (active ? 'picked' : '')}
                          aria-pressed={active}
                          onClick={() => include(g)}
                        >
                          <span className="pr-line">
                            <span className="pr-box">{active && <Check size={14} />}</span>
                            <b title={g.name}>{g.name}</b>
                          </span>
                          <small>{groupLabels.get(g.id)}</small>
                        </button>
                      )
                    })}
                    {!shown.length && <small>没有匹配分组</small>}
                  </div>
                </ScrollArea>
              </>
            ) : (
              <Button variant="outline" onClick={() => go('分组管理')}>
                <Plus size={15} />
                新建分组，快速选择好友和群聊
              </Button>
            )}
            <div className="pr-line wrap">
              <small>
                已选 {selected.length} · 合并重复 {duplicates} · 临时排除 {choice.excluded.length}
              </small>
              <Button
                size="sm"
                variant="ghost"
                disabled={!ids.size && !choice.groups.length}
                className="ml-auto"
                onClick={() => patch({ choice: emptyChoice })}
              >
                清空已选
              </Button>
            </div>
            {(missing > 0 || eligiblePeople.length < selected.length) && (
              <small role="alert">
                已跳过 {missing} 个不可用会话、{selected.length - eligiblePeople.length} 个拒收会话
              </small>
            )}
            <Recipients
              key={choice.groups.join(':')}
              initial={choice.groups.length && selected.length ? '已选' : '全部'}
              people={people}
              ids={ids}
              change={(values, add) => patch({ choice: amendChoice(choice, members, values, add) })}
            />
            <small className="pr-note">在名单中增减只影响本次推广，不改动分组。</small>
          </section>
        </div>
      )}
      {templates && (
        <Dialog open onOpenChange={() => open(false)}>
          <DialogContent className="pr-modal">
            <DialogTitle>常用模板</DialogTitle>
            <DialogDescription>选择模板填入文案，已选对象保持不变。</DialogDescription>
            <div className="pr-templates">
              {!templatesList.length && (
                <p className="pr-empty">输入自定义文案后点击「存为模板」。</p>
              )}
              {templatesList.map((value, i) => (
                <div className="pr-line" key={value}>
                  <button
                    className="pr-folder"
                    onClick={async () => {
                      if (await resetText(value)) open(false)
                    }}
                  >
                    {value}
                  </button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={'删除模板 ' + (i + 1)}
                    onClick={async () => {
                      if (
                        await ask({
                          title: '删除此模板？',
                          description: '已保存的任务和草稿不会改变。',
                          action: '删除',
                          destructive: true
                        })
                      )
                        await save({ textTemplates: templatesList.filter((t) => t !== value) })
                    }}
                  >
                    <Trash2 size={16} />
                  </Button>
                </div>
              ))}
            </div>
          </DialogContent>
        </Dialog>
      )}
      {review && (
        <Dialog
          open
          onOpenChange={() => {
            if (!saving) preview(null)
          }}
        >
          <DialogContent className="pr-modal pr-confirm">
            <DialogTitle>确认微信推广</DialogTitle>
            <DialogDescription>
              {accountName} · {modeLabel} · {audienceSummary(reviewPeople)}
            </DialogDescription>
            <div className="pr-review">
              <div className="pr-stack">
                <h2>发送内容</h2>
                <div className="pr-preview">
                  <p>{review[0].content}</p>
                </div>
              </div>
              <Recipients label="核对名单" people={reviewPeople} review />
            </div>
            <b>{summary} · 超出每日上限保留待办</b>
            <small>{hint} 请确认好友同意接收、群内允许推广。自动发送可能导致账号受限。</small>
            {already && (
              <span role="alert">{plan.repeated} 个会话曾发过相同文案，今日已发的会跳过。</span>
            )}
            {(!ready || error) && (
              <span role="alert">{error || problem || '请返回核对名单和连接状态'}</span>
            )}
            <div className="pr-line">
              <Button
                className="ml-auto"
                variant="outline"
                disabled={saving}
                onClick={() => preview(null)}
              >
                返回修改
              </Button>
              <Button
                disabled={!ready || remaining === 0}
                onClick={() => void submit(review, true)}
              >
                <CheckCircle2 size={16} />
                确认发送 ({review.length})
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
