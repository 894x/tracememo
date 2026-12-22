import { useRef, useState, type ReactElement } from 'react'
import { Button, Input, Switch, SegmentedControl, SegmentedControlItem } from '../../components/ui'
import { Download, Pencil, Plus, Trash2 } from '../../components/ui/icons'
import { useConfirmation } from '../../components/ui/useConfirmation'
import { Choice, Modal } from './ChannelForms'
import { channels, modelKey, norm, type Resource } from './catalog'
import {
  blankResource,
  discountNumber,
  makeComparator,
  updateResources,
  validate
} from './comparison'
import { costUnits, currencies, priceUnit, pricedCost, unitPrice } from './unitPrice'
import { exportSheet, planImport, readSheet } from './resourceFiles'

type Persist = (items: Resource[]) => Promise<boolean>
export function ResourceEditor({
  resources,
  initial,
  close,
  save,
  error
}: {
  resources: Resource[]
  initial: Resource
  close: () => void
  save: Persist
  error: string
}): ReactElement {
  const original = unitPrice(initial.discount)
  const [unit, chooseUnit] = useState(() => priceUnit(original).split('/')[1] || '')
  const [currency, chooseCurrency] = useState(() =>
    original.startsWith('$') ? '美元' : !original || original.startsWith('¥') ? '人民币' : '未注明'
  )
  const [draft, set] = useState(() => ({
    ...initial,
    discount: original
      ? original.replace(/^[¥$]/, '').split('/')[0]
      : discountNumber(initial.discount)
  }))
  const cost = {
    ...draft,
    discount: unit ? pricedCost(draft.discount, unit, currency) : draft.discount,
    tier: unit ? draft.tier.trim().toUpperCase() : original ? '' : initial.tier
  }
  const [warning, warn] = useState('')
  const [pending, working] = useState(false)
  const submit = async (): Promise<void> => {
    working(true)
    try {
      const clean = { ...cost }
      for (const key of ['model', 'channel', 'region', 'supplier', 'discount'] as const)
        clean[key] = clean[key].trim()
      if (await save(updateResources(resources, [clean]))) close()
    } catch (e) {
      warn((e as Error).message)
    } finally {
      working(false)
    }
  }
  const field = (
    k: 'model' | 'channel' | 'supplier',
    label: string,
    hint: string
  ): ReactElement => (
    <label>
      {label}
      <Input
        value={draft[k]}
        placeholder={hint}
        onChange={(e) => set({ ...draft, [k]: e.target.value })}
      />
    </label>
  )
  const validation =
    unit && !cost.discount
      ? '请输入大于 0 的单价'
      : !unit && unitPrice(draft.discount)
        ? '请先选择相应的计价方式'
        : validate(cost)
  return (
    <Modal
      title={initial.id ? '编辑资源' : '新增资源'}
      description="成本只保存在当前账号的本地资源库。指定基准会替换相同条件下的原指定项。"
      close={close}
    >
      {field('model', '模型名称', '含完整版本，如 MiniMax M4')}
      <div className="grid grid-cols-2 gap-3">
        {field('channel', '资源类型', '填写官转、自部署等，或自定义')}
        <div>
          地区
          <Choice
            label="选择地区"
            items={['未注明', '国内', '海外']}
            value={draft.region || '未注明'}
            onChange={(region) => set({ ...draft, region: region === '未注明' ? '' : region })}
          />
        </div>
      </div>
      <div className="flex gap-1 flex-wrap">
        {channels.map((channel) => (
          <Button
            key={channel}
            variant="outline"
            size="sm"
            aria-pressed={draft.channel === channel}
            onClick={() => set({ ...draft, channel })}
          >
            {channel}
          </Button>
        ))}
      </div>
      <div className="flex gap-3 items-center flex-wrap">
        <b>计价方式</b>
        <SegmentedControl
          aria-label="计价方式"
          value={unit || '折'}
          onValueChange={(v) => {
            const next = v === '折' ? '' : v
            chooseUnit(next)
            set({ ...draft, discount: '', tier: next ? draft.tier : '' })
            warn('')
          }}
        >
          {[
            '折',
            ...costUnits.slice(0, 4),
            ...(unit && !costUnits.slice(0, 4).includes(unit) ? [unit] : [])
          ].map((u) => (
            <SegmentedControlItem key={u} value={u}>
              {u === '折' ? '折扣' : '按' + u}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label>
          {unit ? '拿货单价' : '拿货折扣'}
          <span className="resource-discount">
            <Input
              aria-label={unit ? '拿货单价' : '拿货折扣'}
              inputMode="decimal"
              placeholder={unit ? '如 0.35' : '如 7.8'}
              value={draft.discount}
              onChange={(e) =>
                set({ ...draft, discount: unit ? e.target.value : discountNumber(e.target.value) })
              }
            />
            <span aria-hidden="true">
              {unit
                ? (currency === '人民币' ? '元' : currency === '美元' ? '美元' : '') + '/' + unit
                : '折'}
            </span>
          </span>
        </label>
        {field('supplier', '供应商', '名称或内部代号')}
      </div>
      {unit && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            币种
            <Choice label="币种" items={currencies} value={currency} onChange={chooseCurrency} />
          </div>
          <label>
            分辨率（可选）
            <Input
              aria-label="分辨率"
              placeholder="如 720P，留空匹配未注明"
              value={draft.tier}
              onChange={(e) => set({ ...draft, tier: e.target.value })}
            />
          </label>
        </div>
      )}
      <div className="flex gap-4 flex-wrap">
        {(['enabled', 'track', 'preferred'] as const).map((key, i) => {
          const name = ['启用', '参与采集', '指定基准'][i]
          return (
            <div className="flex gap-2 items-center" key={key}>
              <Switch
                aria-label={name}
                checked={draft[key]}
                disabled={key !== 'enabled' && !draft.enabled}
                onCheckedChange={(v) => set({ ...draft, [key]: v })}
              />
              {name}
            </div>
          )
        })}
      </div>
      {!!initial.history.length && (
        <details>
          <summary className="cursor-pointer">成本记录 · {initial.history.length} 次</summary>
          {initial.history.map((h, i) => (
            <p key={i}>
              {new Date(h.at).toLocaleString('zh-CN')} · {h.discount}
            </p>
          ))}
        </details>
      )}
      {(error || warning) && (
        <p className="text-destructive" role="alert">
          {error || warning}
        </p>
      )}
      <div className="flex items-center gap-3">
        <small>{validation || '请核对型号、类型和拿货价'}</small>
        <Button
          className="ml-auto"
          disabled={pending || !!validation}
          onClick={() => void submit()}
        >
          保存资源
        </Button>
      </div>
    </Modal>
  )
}

export function ResourceLibrary({
  resources,
  save,
  edit
}: {
  resources: Resource[]
  save: Persist
  edit: (r: Resource) => void
}): ReactElement {
  const [query, search] = useState('')
  const [warning, warn] = useState('')
  const [pending, working] = useState(false)
  const [limit, setLimit] = useState(100)
  const input = useRef<HTMLInputElement>(null)
  const ask = useConfirmation()
  const compare = makeComparator(resources)
  const visible = resources.filter(
    (r) =>
      modelKey(r.model).includes(modelKey(query)) ||
      norm([r.model, r.channel, r.region, r.supplier, r.discount, r.tier].join(' ')).includes(
        norm(query)
      )
  )
  const download = async (format: 'csv' | 'xlsx', template = false): Promise<void> => {
    working(true)
    warn('')
    try {
      const blob = await exportSheet(template ? [] : resources, format)
      const a = document.createElement('a')
      a.download = (template ? 'TraceMemo-资源库模板.' : '我的资源库.') + format
      a.href = URL.createObjectURL(blob)
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 60000)
    } catch {
      warn('导出失败，请重试')
    } finally {
      working(false)
    }
  }
  const upload = async (file: File): Promise<void> => {
    working(true)
    warn('')
    try {
      const plan = planImport(await readSheet(file), resources)
      if (
        await ask({
          title: '确认导入资源？',
          description:
            '新增 ' +
            plan.added +
            ' 条，更新 ' +
            plan.updated +
            ' 条。模型、类型、地区和供应商均相同的资源会更新，其他资源保留。',
          action: '确认导入'
        })
      ) {
        if (await save(plan.resources)) search('')
      }
    } catch (e) {
      warn((e as Error).message || '请检查表格格式')
    } finally {
      working(false)
    }
  }
  const remove = async (r: Resource): Promise<void> => {
    if (
      await ask({
        title: '删除资源？',
        description:
          r.model + ' · ' + r.channel + ' ' + r.discount + ' 及其成本记录将被删除，群内报价保留。',
        action: '删除',
        destructive: true
      })
    )
      await save(resources.filter((item) => item.id !== r.id))
  }
  return (
    <>
      <div className="channel-filters">
        <Input
          type="search"
          className="min-w-40 flex-1"
          aria-label="搜索资源"
          placeholder="搜索模型、类型、供应商"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <input
          hidden
          ref={input}
          type="file"
          accept=".csv,.xlsx"
          aria-label="选择资源表格"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void upload(f)
          }}
        />
        <Button variant="outline" disabled={pending} onClick={() => void download('xlsx', true)}>
          <Download size={16} />
          下载模板
        </Button>
        <Button variant="outline" disabled={pending} onClick={() => input.current?.click()}>
          导入表格
        </Button>
        {(['xlsx', 'csv'] as const).map((f) => (
          <Button key={f} variant="outline" disabled={pending} onClick={() => void download(f)}>
            <Download size={16} />
            {f.toUpperCase()}
          </Button>
        ))}
        <Button disabled={pending} onClick={() => edit(blankResource)}>
          <Plus size={16} />
          新增资源
        </Button>
      </div>
      <p className="channel-note">
        导入 XLSX 首张表或 UTF-8 CSV。拿货价填 7.8 表示 7.8 折，按量可填 0.35元/秒、2元/次。
      </p>
      {warning && (
        <p className="text-destructive" role="alert">
          {warning}
        </p>
      )}
      <div className="channel-list">
        {visible.length ? (
          <table className="resource-table">
            <thead>
              <tr>
                {['模型名称', '类型 / 地区', '供应商', '拿货价', '状态', '操作'].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.slice(0, limit).map((r) => {
                const base = compare({ ...r, channel: r.channel + r.region }).base?.id === r.id
                return (
                  <tr key={r.id}>
                    <td>
                      <b>{r.model}</b>
                      {unitPrice(r.discount) && r.tier && <small>{r.tier}</small>}
                    </td>
                    <td>
                      {r.channel}
                      <small>{r.region}</small>
                    </td>
                    <td>{r.supplier || '—'}</td>
                    <td>
                      <b>{r.discount}</b>
                      {base && (
                        <small className="verified">{r.preferred ? '指定基准' : '最低基准'}</small>
                      )}
                    </td>
                    <td>
                      {r.enabled ? '启用' : '停用'}
                      <small>{r.enabled && r.track ? '参与采集' : '不参与采集'}</small>
                    </td>
                    <td>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={'编辑 ' + r.model}
                        disabled={pending}
                        onClick={() => edit(r)}
                      >
                        <Pencil size={16} />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={'删除 ' + r.model}
                        disabled={pending}
                        onClick={() => void remove(r)}
                      >
                        <Trash2 size={16} />
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : (
          <div className="channel-empty">
            {resources.length ? '没有匹配资源' : '新增第一条拿货成本，或导入已有价格表'}
          </div>
        )}
        {visible.length > limit && (
          <Button variant="ghost" onClick={() => setLimit(limit + 100)}>
            显示更多
          </Button>
        )}
      </div>
    </>
  )
}
