import { multiplier, type Quote, type Offer } from './quotes'
import { unitPrice, normalizedPrice } from './unitPrice'
import type { Comparison } from './comparison'
export const pricingModes = ['按拿货成本加价', '按已核实群价加价', '按目标毛利率', '手动指定售价']
export const defaultTemplates = [
  '{报价}',
  '今日模型报价\n{报价}\n需要测试请联系我',
  '现货供应\n{报价}\n以实际确认为准'
]
export function normalPrice(raw: string): string {
  const value =
    raw.includes('/') || raw.includes('／') || raw.trim().startsWith('倍率')
      ? normalizedPrice(raw)
      : raw.normalize('NFKC').trim()
  if (unitPrice(value)) return value
  if (/^(面议|价格私聊|私聊报价)$/.test(value)) return value
  if (!multiplier(value)) return ''
  return /^[\d.]+$/.test(value) ? Number(value) + '折' : value
}
export function stateOf(q: Quote, days = 0, now = Date.now()): string {
  if (q.unavailable) return '来源失效'
  if (q.sourceChanged) return '原文有变'
  if (q.ignored) return '已忽略'
  if (days && now >= ((q.changedAt || q.source.time) + days * 86400) * 1000) return '已过期'
  return q.verified && (multiplier(q.discount) !== null || unitPrice(q.discount))
    ? '已核价'
    : '待核价'
}
export function eligible(q: Quote, days = 0, now = Date.now()): boolean {
  return ['已核价', '待核价'].includes(stateOf(q, days, now))
}
export function revision(q: Quote, c: Comparison): string {
  return JSON.stringify([
    q.model,
    q.channel,
    q.tier,
    q.discount,
    !!q.verified,
    q.basis,
    q.observed,
    q.changedAt,
    c.base?.id,
    c.base?.discount
  ])
}
export function quoteIssue(
  sources: { id: string; version: string }[] | undefined,
  quotes: Map<string, Quote>,
  comparisons: Map<string, Comparison>,
  days = 0
): string {
  if (!sources?.length) return '缺少来源记录，请重新生成推广'
  for (const ref of sources) {
    const q = quotes.get(ref.id)
    if (q && unitPrice(q.discount)) return '按量单价不能按折扣加价，请移除单价报价后再生成推广'
    if (!q || !eligible(q, days) || revision(q, comparisons.get(ref.id)!) !== ref.version)
      return '报价或成本已变更、失效，请重新核价并生成推广'
  }
  return ''
}
export function calculatePrice(
  offer: Offer,
  base: string | undefined,
  mode: string,
  amount: string,
  manual: string
): { start: string; sale: string; valid: boolean; below: boolean; margin: string } {
  if (unitPrice(offer.discount))
    return { start: '按量单价', sale: '请单独核价', below: false, valid: false, margin: '—' }
  const cost = multiplier(base || '')
  const market = multiplier(offer.discount)
  const n = Number(amount)
  const manualSale = mode === pricingModes[3]
  const margin = mode === pricingModes[2]
  const marketOnly = mode === pricingModes[1]
  const start = marketOnly ? market : (cost ?? market)
  const valid = amount.trim() !== '' && Number.isFinite(n) && n >= 0
  const sale = manualSale
    ? multiplier(manual)
    : !valid || start === null || (marketOnly && !offer.verified)
      ? null
      : margin
        ? cost !== null && n < 100
          ? cost / (1 - n / 100)
          : null
        : start + n / 100
  const value = sale !== null && Number.isFinite(sale) ? Number(sale.toFixed(5)) : 0
  return {
    start: manualSale
      ? '手填'
      : marketOnly || cost === null
        ? '群价 ' + offer.discount
        : '成本 ' + base,
    sale:
      value > 0 ? (value > 1 ? value + '倍率' : Number((value * 10).toFixed(4)) + '折') : '请询价',
    valid: value > 0,
    below: value > 0 && cost !== null && value < cost,
    margin: cost !== null && value > 0 ? ((1 - cost / value) * 100).toFixed(1) + '%' : '—'
  }
}
