import { useState, type ReactElement, type ReactNode } from 'react'
import type { Contact } from '../../../../shared/types'
import { displayContactName } from '../../../../shared/contact-name'
import { ConversationMultiSelect } from '../../components/search/ConversationMultiSelect'
import type { ConversationSelectOption } from '../../components/search/conversationOptions'
import { createTask, defaultPromotionMode, planPromotion, type PromotionTask } from './promotions'
import { PromotionModePicker } from './WechatDesktop'
import { isWindows } from '../../utils/runtime-environment'
import { useConfirmation } from '../../components/ui/useConfirmation'
import { DateField } from '../../components/ui/date-field'
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  Input,
  SegmentedControl,
  SegmentedControlItem,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Textarea
} from '../../components/ui'
import { Plus, Trash2, ClipboardList } from '../../components/ui/icons'
import {
  extractOffers,
  stages,
  multiplier,
  type Offer,
  type FollowUp,
  type Listing,
  type Rule
} from './quotes'

export function Choice({
  label,
  items,
  value,
  onChange
}: {
  label: string
  items: string[]
  value: string
  onChange: (value: string) => void
}): ReactElement {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item} value={item}>
            {item}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function Modal({
  title,
  description,
  children,
  close
}: {
  title: string
  description: string
  children: ReactNode
  close: () => void
}): ReactElement {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="channel-form max-w-2xl">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        {children}
      </DialogContent>
    </Dialog>
  )
}

function groupOptions(groups: Contact[]): ConversationSelectOption[] {
  return groups.map((group) => ({
    type: group.type,
    name: displayContactName(group),
    conversationId: group.md5,
    groupIdentifier: group.m_nsUsrName,
    keywords: group.m_nsUsrName + ' ' + (group.remark || ''),
    lastActiveAt: null,
    messageCount: null,
    approximate: false,
    countMeasured: false
  }))
}

export function RuleEditor({
  rule,
  groups,
  save
}: {
  rule: Rule
  groups: Contact[]
  save: (rule: Rule, hours?: number) => void
}): ReactElement {
  const [draft, setDraft] = useState(rule)
  const [range, setRange] = useState('24')
  const options = groupOptions(groups)
  return (
    <>
      <div>
        来源群聊
        <ConversationMultiSelect
          triggerLabel="选择要采集的群聊"
          inlinePanel
          summaryMode="groups"
          emptyHint="没有可用的群聊"
          options={options}
          selectedIds={draft.groups}
          onChange={(ids) => setDraft({ ...draft, groups: ids })}
        />
      </div>
      <label>
        补充模型名称
        <Input
          value={draft.brands}
          placeholder="内置常见模型，可添加其他品牌，用逗号分隔"
          onChange={(e) => setDraft({ ...draft, brands: e.target.value })}
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label>
          消息包含任一词
          <Input
            value={draft.include}
            placeholder="留空匹配所有报价"
            onChange={(e) => setDraft({ ...draft, include: e.target.value })}
          />
        </label>
        <label>
          排除含任一词的消息
          <Input
            value={draft.exclude}
            placeholder="多个词用逗号分隔"
            onChange={(e) => setDraft({ ...draft, exclude: e.target.value })}
          />
        </label>
      </div>
      <div className="flex items-center gap-3">
        <Switch
          aria-label="自动采集"
          checked={draft.auto}
          onCheckedChange={(auto) => setDraft({ ...draft, auto })}
        />
        <div>
          自动采集新消息
          <p className="text-xs text-muted-foreground">
            连接期间在后台检查新消息，每分钟补查一次。仅采集他人发布的文字报价。
          </p>
        </div>
      </div>
      <div>历史扫描范围</div>
      <SegmentedControl value={range} onValueChange={setRange} aria-label="历史扫描范围">
        {['1', '24', '168', '720'].map((value, i) => (
          <SegmentedControlItem key={value} value={value}>
            {['近 1 小时', '近 24 小时', '近 7 天', '近 30 天'][i]}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      <div className="flex justify-end gap-2">
        <Button
          variant="outline"
          disabled={draft.auto && !draft.groups.length}
          onClick={() => save(draft)}
        >
          保存规则
        </Button>
        <Button disabled={!draft.groups.length} onClick={() => save(draft, Number(range))}>
          保存并扫描
        </Button>
      </div>
    </>
  )
}

const blankOffer: Offer = { model: '', channel: '', discount: '', tier: '' }
export function OfferFields({
  offer,
  update
}: {
  offer: Offer
  update: (offer: Offer) => void
}): ReactElement {
  return (
    <div className="grid grid-cols-[1.45fr_1fr_1fr_0.75fr] gap-2">
      {(['model', 'channel', 'tier', 'discount'] as const).map((key, i) => (
        <label key={key}>
          {['模型名称', '渠道', '档位', '报价'][i]}
          <Input
            value={offer[key]}
            onChange={(e) => update({ ...offer, [key]: e.target.value, verified: false })}
            placeholder={['型号和版本', '待确认', '可选', '如 7.1折'][i]}
          />
        </label>
      ))}
    </div>
  )
}

export function EditQuote({
  offer,
  save
}: {
  offer: Offer
  save: (next: Offer) => void
}): ReactElement {
  const [draft, setDraft] = useState<Offer>({
    model: offer.model,
    channel: offer.channel,
    discount: offer.discount,
    tier: offer.tier,
    verified: offer.verified,
    basis: offer.basis
  })
  return (
    <>
      <OfferFields offer={draft} update={setDraft} />
      <label>
        计价依据与合作条件
        <Input
          value={draft.basis || ''}
          placeholder="如官网每百万 Token 输入价，用量门槛"
          onChange={(e) => setDraft({ ...draft, basis: e.target.value })}
        />
      </label>
      <div className="flex items-center gap-2">
        <Checkbox
          id="offer-verified"
          checked={!!draft.verified}
          onCheckedChange={(checked) => setDraft({ ...draft, verified: checked === true })}
        />
        <label htmlFor="offer-verified">已向发布者核实报价和渠道</label>
        <Button
          className="ml-auto"
          disabled={!draft.model.trim() || !draft.discount.trim()}
          onClick={() => save(draft)}
        >
          保存报价
        </Button>
      </div>
    </>
  )
}

export function PasteForm({
  brands,
  save
}: {
  brands: string
  save: (item: Listing) => void
}): ReactElement {
  const [text, setText] = useState('')
  const [sender, setSender] = useState('')
  const [group, setGroup] = useState('')
  const [offers, setOffers] = useState<Offer[]>([])
  const [parsed, setParsed] = useState(false)
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <label>
          发布者
          <Input
            value={sender}
            placeholder="昵称或自定义代号"
            onChange={(e) => setSender(e.target.value)}
          />
        </label>
        <label>
          来源群
          <Input value={group} placeholder="可选" onChange={(e) => setGroup(e.target.value)} />
        </label>
      </div>
      <Textarea
        rows={5}
        aria-label="广告原文"
        value={text}
        placeholder="粘贴一条群广告，可包含多个模型和折扣"
        onChange={(e) => {
          setText(e.target.value)
          setParsed(false)
          setOffers([])
        }}
      />
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          disabled={!text.trim()}
          onClick={() => {
            setOffers(extractOffers(text, brands))
            setParsed(true)
          }}
        >
          <ClipboardList size={16} />
          提取报价
        </Button>
        <Button variant="ghost" onClick={() => setOffers([...offers, blankOffer])}>
          <Plus size={16} />
          添加一行
        </Button>
        <span className="ml-auto text-xs text-muted-foreground">{offers.length} 条报价</span>
      </div>
      {parsed && !offers.length && <p>未识别到模型和折扣，可手动添加一行。</p>}
      {offers.map((offer, i) => (
        <div key={i} className="grid grid-cols-[1fr_auto] gap-1 items-end">
          <OfferFields
            offer={offer}
            update={(next) => setOffers(offers.map((row, j) => (i === j ? next : row)))}
          />
          <Button
            size="icon"
            variant="ghost"
            aria-label={'移除第' + (i + 1) + '条'}
            onClick={() => setOffers(offers.filter((_, j) => i !== j))}
          >
            <Trash2 size={16} />
          </Button>
        </div>
      ))}
      <Button
        className="justify-self-end"
        disabled={
          !text.trim() ||
          !offers.length ||
          offers.some((o) => !o.model.trim() || !o.discount.trim())
        }
        onClick={() =>
          save({
            id: crypto.randomUUID(),
            time: Math.floor(Date.now() / 1000),
            text,
            group: group.trim(),
            sender: sender.trim(),
            offers
          })
        }
      >
        保存到报价库
      </Button>
    </>
  )
}

export function FollowForm({
  value,
  save
}: {
  value: FollowUp
  save: (value: FollowUp) => void
}): ReactElement {
  const [info, setInfo] = useState(value)
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <div>
          合作进度
          <Choice
            label="合作进度"
            items={stages}
            value={info.stage}
            onChange={(stage) => setInfo({ ...info, stage })}
          />
        </div>
        <div>
          下次联系
          <DateField
            label="下次联系"
            value={info.next}
            onChange={(next) => setInfo({ ...info, next })}
          />
        </div>
      </div>
      <label>
        跟进笔记
        <Textarea
          rows={6}
          value={info.notes}
          placeholder="联系方式、沟通日期、测试情况、议价结果…"
          onChange={(e) => setInfo({ ...info, notes: e.target.value })}
        />
      </label>
      <Button className="justify-self-end" onClick={() => save(info)}>
        保存跟进
      </Button>
    </>
  )
}

export function PromotionForm({
  offers,
  groups,
  tasks,
  enqueue,
  onSendSettings
}: {
  offers: Offer[]
  tasks: PromotionTask[]
  enqueue: (items: PromotionTask[], publish: boolean) => Promise<void>
  groups: Contact[]
  onSendSettings: () => void
}): ReactElement {
  const [mode, setMode] = useState(defaultPromotionMode)
  const [targets, setTargets] = useState<string[]>([])
  const confirm = useConfirmation()
  const assisted = mode === 'assisted'
  const [points, setPoints] = useState('5')
  const [target, setTarget] = useState('')
  const [search, setSearch] = useState('')
  const [custom, setCustom] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState('')
  const selected = groups.find((g) => g.md5 === target)
  const visible = groups.filter(
    (g) => displayContactName(g).includes(search) || g.m_nsUsrName.includes(search)
  )
  const valid = points.trim() !== '' && Number.isFinite(Number(points)) && Number(points) >= 0
  const preview = offers
    .map((offer) => {
      const rate = multiplier(offer.discount)
      const percent = rate === null || !valid ? null : rate * 100 + Number(points)
      let sale = '请询价'
      if (percent !== null) {
        sale =
          percent > 100
            ? Number((percent / 100).toFixed(5)) + ' 倍率'
            : Number((percent / 10).toFixed(3)) + '折'
      }
      return [offer.model, offer.channel, offer.tier, sale].filter(Boolean).join('  ')
    })
    .join('\n')
  const content = (custom ?? preview).trim()
  const ids = new Set(targets)
  const recipients = groups.filter((group) => ids.has(group.md5))
  const plan = planPromotion(recipients, content, tasks)
  const queue = async (publish: boolean): Promise<void> => {
    if (sending || !valid || !content || !plan.targets.length) return
    setSending(true)
    try {
      if (
        plan.repeated &&
        !(await confirm({
          title: '再次推广相同文案？',
          description: '其中 ' + plan.repeated + ' 个群已有相同文案的已发送记录。',
          action: publish ? '继续发布' : '继续加入队列'
        }))
      )
        return
      await enqueue(
        plan.targets.map((group) => createTask(group, content)),
        publish
      )
    } finally {
      setSending(false)
    }
  }
  const send = async (): Promise<void> => {
    if (!selected || !content || sending) return
    setSending(true)
    setStatus('')
    try {
      const result = await window.api.sendPersonalWechatMessage({
        to: selected.m_nsUsrName,
        isGroup: true,
        type: 'text',
        text: content
      })
      if (!result.success) throw new Error(result.error || '发送失败')
      setSent(target + content)
      setStatus('已发送至 ' + displayContactName(selected))
    } catch (err) {
      setStatus(err instanceof Error ? err.message : '发送失败，请检查微信发送设置')
    } finally {
      setSending(false)
    }
  }
  return (
    <>
      {isWindows && (
        <div>
          <PromotionModePicker
            value={mode}
            disabled={sending}
            onChange={(next) => {
              setMode(next)
              setStatus('')
            }}
          />
        </div>
      )}
      <div className="flex gap-2 items-end">
        <label className="w-40">
          加价（百分点）
          <Input
            type="number"
            min="0"
            value={points}
            disabled={sending || custom !== null}
            onChange={(e) => setPoints(e.target.value)}
          />
        </label>
        <Button
          variant="outline"
          disabled={sending || custom === null}
          onClick={() => setCustom(null)}
        >
          恢复计算文案
        </Button>
      </div>
      <label>
        对外文案
        <Textarea
          rows={6}
          disabled={sending}
          value={custom ?? preview}
          onChange={(e) => setCustom(e.target.value)}
        />
      </label>
      {assisted ? (
        <div className="grid gap-2 min-w-0">
          <span>推广目标群</span>
          <ConversationMultiSelect
            triggerLabel="选择一个或多个目标群"
            inlinePanel
            summaryMode="groups"
            emptyHint="没有可用的群聊"
            options={groupOptions(groups)}
            selectedIds={targets}
            disabled={sending}
            onChange={setTargets}
          />
          {!!recipients.length && (
            <p className="text-muted-foreground break-words">
              {recipients
                .slice(0, 4)
                .map((g) => displayContactName(g))
                .join('、')}
              {recipients.length > 4 ? ' 等 ' + recipients.length + ' 个群' : ''}
            </p>
          )}
          {!!plan.skipped && <p role="status">已跳过 {plan.skipped} 个群的重复待办。</p>}
          <small className="text-muted-foreground">
            发布后会切换到微信，逐群自动发送。请确认登录账号和回车发送设置，期间请勿操作键鼠。
          </small>
          {content.length > 2000 && (
            <p role="alert" className="text-destructive">
              文案超过 2000 字，请缩短后发布。
            </p>
          )}
        </div>
      ) : (
        <>
          <p className="text-muted-foreground">
            外部接口会以当前登录账号直接发送，请核对群名和文案。
          </p>
          <Input
            placeholder="查找目标群"
            aria-label="查找目标群"
            disabled={sending}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setTarget('')
            }}
          />
          <Select disabled={sending || !visible.length} value={target} onValueChange={setTarget}>
            <SelectTrigger aria-label="推广目标群">
              <SelectValue placeholder={visible.length ? '选择一个目标群' : '暂无匹配的目标群'} />
            </SelectTrigger>
            <SelectContent>
              {visible.map((g) => (
                <SelectItem key={g.md5} value={g.md5}>
                  {displayContactName(g)}（{g.m_nsUsrName}）
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </>
      )}
      {status && <p role="status">{status}</p>}
      <div className="flex flex-wrap gap-2 items-center">
        <Button variant="link" disabled={sending} onClick={onSendSettings}>
          微信发送设置
        </Button>
        <Button
          className="ml-auto"
          variant="outline"
          disabled={!valid || !content}
          onClick={async () => {
            try {
              const res = await window.api.copyText(content)
              setStatus(res.success ? '已复制文案' : '复制失败，请手动复制')
            } catch {
              setStatus('复制失败，请手动复制')
            }
          }}
        >
          复制文案
        </Button>
        {assisted ? (
          <>
            <Button
              variant="outline"
              disabled={sending || !valid || !content || !plan.targets.length}
              onClick={() => void queue(false)}
            >
              仅存待办
            </Button>
            <Button
              disabled={
                sending || !valid || !content || content.length > 2000 || !plan.targets.length
              }
              onClick={() => void queue(true)}
            >
              发布推广{plan.targets.length ? ' (' + plan.targets.length + ')' : ''}
            </Button>
          </>
        ) : (
          <Button
            disabled={!valid || !selected || !content || sending || sent === target + content}
            onClick={() => void send()}
          >
            {sending ? '发送中' : '确认发送到所选群'}
          </Button>
        )}
      </div>
    </>
  )
}
