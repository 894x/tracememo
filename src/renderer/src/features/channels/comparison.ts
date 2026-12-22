import { aliasesFor, modelKey, norm, splitChannel, type Resource } from './catalog'
import { unitPrice, priceUnit, unitAmount } from './unitPrice'
import { multiplier, type Offer, type Quote } from './quotes'

export const sortModes = [
  '价格优势优先',
  '节省比例优先',
  '倍率从低到高',
  '倍率从高到低',
  '最新发布',
  '按模型分组'
]
export const blankResource: Resource = {
  id: '',
  model: '',
  channel: '',
  region: '',
  discount: '',
  supplier: '',
  tier: '',
  basis: '',
  aliases: '',
  track: true,
  enabled: true,
  preferred: false,
  history: []
}

// Bare values in the cost library are always expressed in 折. Market messages
// still use the original parser for explicit percentages, 倍 and two-digit 折.
export function discountNumber(raw: string): string {
  const text = raw.normalize('NFKC').trim()
  if (/^(?:\d+\.?\d*|\.\d+)$/.test(text)) return text
  const rate = multiplier(text)
  return rate === null ? text : String(Number((rate * 10).toPrecision(15)))
}

export function costDiscount(raw: string): string | null {
  const value = discountNumber(raw)
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)) return null
  const number = Number(value)
  if (!(number > 0 && number <= 10)) return null
  return String(number).includes('e') ? null : number + '折'
}

export function costPrice(raw: string): string | null {
  return unitPrice(raw) || costDiscount(raw)
}
function valueOfPrice(raw: string): number | null {
  const unit = unitAmount(raw)
  if (unit !== null) return unit
  const rate = multiplier(raw)
  return rate === null ? null : rate * 10
}
export function resourceKey(
  r: Pick<Resource, 'model' | 'channel' | 'region' | 'discount' | 'tier'>
): string {
  const unit = priceUnit(r.discount)
  return JSON.stringify([
    modelKey(r.model),
    norm(r.channel),
    norm(r.region),
    unit,
    unit ? norm(r.tier) : ''
  ])
}
export function identity(r: Resource): string {
  return JSON.stringify([resourceKey(r), norm(r.supplier)])
}

export function fromQuote(resources: Resource[], quote: Quote, result: Comparison): Resource {
  const canonical = aliasesFor(resources).get(modelKey(quote.model))
  const model =
    result.base?.model ||
    resources.find((r) => modelKey(r.model) === canonical)?.model ||
    quote.model
  const proposed = {
    ...blankResource,
    model,
    ...splitChannel(quote.channel),
    discount: quote.discount,
    tier: unitPrice(quote.discount) ? quote.tier : '',
    supplier: quote.source.sender,
    preferred: true
  }
  const matches = resources.filter((r) => identity(r) === identity(proposed))
  const previous = matches.length === 1 ? matches[0] : undefined
  return previous
    ? { ...previous, discount: quote.discount, preferred: true, enabled: true }
    : proposed
}

export function validate(r: Resource): string {
  if (!modelKey(r.model) || !norm(r.channel)) return '请填写模型名称和资源类型'
  if (/[，,、;；\n]/.test(r.model + r.channel)) return '每条资源只填写一个模型和一种类型'
  if (splitChannel(r.channel).region) return '请将国内或海外填写在地区栏'
  if (r.region && !['国内', '海外'].includes(r.region)) return '地区仅支持国内、海外或留空'
  if (r.discount.includes('/') && !unitPrice(r.discount))
    return '请填写大于 0 的拿货单价和有效的计费单位'
  if (!costPrice(r.discount)) return '请输入大于 0 且不超过 10 的折扣，如 7.8'
  return ''
}

export function updateResources(resources: Resource[], drafts: Resource[]): Resource[] {
  const rows = new Map(resources.map((r) => [r.id, r]))
  // Old records may differ only by retired fields. Leave those rows intact
  // and reject ambiguous writes without blocking unrelated edits.
  const occupied = new Map<string, number>()
  const preferred = new Map<string, Set<string>>()
  for (const r of resources) {
    const key = identity(r)
    occupied.set(key, (occupied.get(key) ?? 0) + 1)
    if (r.enabled && r.preferred) {
      const group = resourceKey(r)
      if (!preferred.has(group)) preferred.set(group, new Set())
      preferred.get(group)!.add(r.id)
    }
  }
  for (const draft of drafts) {
    const error = validate(draft)
    if (error) throw new Error(error)
    const row = {
      ...draft,
      discount: costPrice(draft.discount)!,
      id: draft.id || crypto.randomUUID(),
      preferred: draft.enabled && draft.preferred
    }
    const old = rows.get(row.id)
    const key = identity(row)
    if (old) {
      const oldKey = identity(old)
      occupied.set(oldKey, occupied.get(oldKey)! - 1)
      preferred.get(resourceKey(old))?.delete(old.id)
    }
    if (occupied.get(key))
      throw new Error('相同型号、类型、地区、计费条件和供应商已存在，请编辑原资源或区分供应商')
    occupied.set(key, 1)
    if (row.preferred) {
      const group = resourceKey(row)
      for (const id of preferred.get(group) || [])
        rows.set(id, { ...rows.get(id)!, preferred: false })
      preferred.set(group, new Set([row.id]))
    }
    row.history = old?.history || []
    if (!old || costPrice(old.discount) !== row.discount)
      row.history = [{ discount: row.discount, at: Date.now() }, ...row.history]
    rows.set(row.id, row)
  }
  const result = [...rows.values()]
  if ([...aliasesFor(result).values()].includes(''))
    throw new Error('型号与历史资源名称冲突，请核对模型名称')
  return result
}
export interface Comparison {
  base?: Resource
  gap?: number
  saving?: number
  label: string
}
export function makeComparator(resources: Resource[]): (offer: Offer) => Comparison {
  const aliases = aliasesFor(resources)
  const models = new Set<string>()
  const index = new Map<string, Resource>()
  const conflicts = new Set<string>()
  for (const r of resources) {
    if (!r.enabled) continue
    models.add(modelKey(r.model))
    const key = resourceKey(r)
    const other = index.get(key)
    if (other?.preferred && r.preferred) conflicts.add(key)
    if (
      !other ||
      r.preferred ||
      (!other.preferred && valueOfPrice(r.discount)! < valueOfPrice(other.discount)!)
    )
      index.set(key, r)
  }
  return (o) => {
    const unit = priceUnit(o.discount)
    const model = aliases.get(modelKey(o.model)) ?? modelKey(o.model)
    if (!models.has(model)) return { label: '无基准' }
    const { channel, region } = splitChannel(o.channel)
    if (!channel) return { label: '类型待确认' }
    const key = resourceKey({ model, channel, region, discount: o.discount, tier: o.tier })
    if (conflicts.has(key)) return { label: '基准冲突' }
    const base = index.get(key)
    if (!base) return { label: unit ? '无同规格成本' : '条件待确认' }
    const market = valueOfPrice(o.discount)
    if (market === null) return { base, label: '价格待确认' }
    const cost = valueOfPrice(base.discount)!
    const gap = Number((cost - market).toPrecision(12))
    const saving = gap / cost
    return {
      base,
      gap,
      saving,
      label:
        gap === 0
          ? '持平'
          : (gap > 0 ? '低' : '高') +
            Math.abs(gap) +
            (unit ? unit.replace('¥', '元').replace('$', '美元') : '折')
    }
  }
}
export function byAdvantage(a: Comparison, b: Comparison, percent = false): number {
  const key = percent ? 'saving' : 'gap'
  const left = a[key],
    right = b[key]
  return left === undefined
    ? right === undefined
      ? 0
      : 1
    : right === undefined
      ? -1
      : right - left
}
