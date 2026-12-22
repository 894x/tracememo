import { multiplier, type Quote } from './quotes'
import type { Comparison } from './comparison'
import { unitAmount, priceUnit } from './unitPrice'
import { stateOf } from './pricing'
export interface ViewOptions {
  columns: number[]
  widths: number[]
  sort: number
  reverse: boolean
  type: string
  group: string
}
export const defaultView: ViewOptions = {
  columns: [],
  widths: [],
  sort: -1,
  reverse: false,
  type: '',
  group: ''
}
export function orderRows(
  rows: Quote[],
  view: ViewOptions,
  compare: (q: Quote) => Comparison,
  days?: number
): void {
  if (view.sort < 0) return
  const mixed = view.sort === 4 && new Set(rows.map((r) => priceUnit(r.discount))).size > 1
  const value = (q: Quote): string | number | undefined => {
    const c = compare(q)
    return [
      q.model,
      q.channel,
      unitAmount(c.base?.discount || '') ?? multiplier(c.base?.discount || '') ?? undefined,
      unitAmount(q.discount) ?? multiplier(q.discount) ?? undefined,
      mixed ? c.saving : c.gap,
      q.source.sender,
      stateOf(q, days),
      q.source.time
    ][view.sort]
  }
  rows.sort((a, b) => {
    const left = value(a),
      right = value(b)
    if (left === undefined || right === undefined)
      return left === right ? 0 : left === undefined ? 1 : -1
    return (
      (view.reverse ? -1 : 1) *
      (typeof left === 'number' && typeof right === 'number'
        ? left - right
        : String(left).localeCompare(String(right), 'zh-CN', { numeric: true }))
    )
  })
}
