// A price per unit cannot be converted to a discount without a matching list price.
const amount =
  /((?:[¥$]\s*)?)(\d+(?:\.\d+)?|\.\d+)\s*(元|美元|人民币)?\s*\/\s*(秒|条|张|次|分钟|分|个|帧|secs?|s|min)(?![a-z])/i
const fullAmount = new RegExp('^' + amount.source + '$', 'i')
const standard = /\d+(?:\.\d+)?\s*(?:折|倍率(?!\s*[:=]?\s*[.\d])|倍(?!率)|%)|面议|价格私聊|私聊报价/
const ratio = /倍率\s*[:=]?\s*(\d+(?:\.\d+)?|\.\d+)(?![\d.]|\s*(?:折|倍|%|\/))/
export const pricePattern = new RegExp(
  '(?:' + ratio.source + '|(?<![\\d.])(?:' + amount.source + '|' + standard.source + '))',
  'gi'
)
function formatAmount(match: RegExpMatchArray): string {
  const [, rawPrefix, value, currency, raw] = match
  const prefix = rawPrefix.trim()
  if (!(Number(value) > 0 && Number.isFinite(Number(value)))) return ''
  const symbol = currency === '美元' ? '$' : currency ? '¥' : prefix
  if (prefix && symbol !== prefix) return ''
  const unit = /^s/i.test(raw) ? '秒' : /^(min|分)$/i.test(raw) ? '分钟' : raw
  return symbol + (value.startsWith('.') ? '0' : '') + value + '/' + unit
}
export function unitPrice(raw: string): string {
  if (!raw.includes('/') && !raw.includes('／')) return ''
  const match = raw.normalize('NFKC').trim().match(fullAmount)
  return match ? formatAmount(match) : ''
}
export function priceUnit(raw: string): string {
  const value = unitPrice(raw)
  if (!value) return ''
  return (/^[¥$]/.test(value) ? value[0] : '') + value.slice(value.indexOf('/'))
}
export function normalizedPrice(raw: string): string {
  const input = raw.normalize('NFKC').trim()
  if (input.includes('/')) return unitPrice(input)
  const prefix = input.match(ratio)
  if (prefix?.[0] === input) return (prefix[1].startsWith('.') ? '0' : '') + prefix[1] + '倍率'
  return input.replace(/\s/g, '')
}
export const resolution = /\b(?:\d{3,4}p|[248]k)(?![a-z0-9])/gi

export function unitAmount(raw: string): number | null {
  const value = unitPrice(raw)
  return value ? Number(value.replace(/^[¥$]/, '').split('/')[0]) : null
}
export const costUnits = ['次', '秒', '条', '张', '分钟', '个', '帧']
export const currencies = ['人民币', '美元', '未注明']
export function pricedCost(value: string, unit: string, currency: string): string {
  const amount = value.normalize('NFKC').trim()
  if (!unit) return amount
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(amount)) return ''
  return unitPrice(
    (currency === '人民币' ? '¥' : currency === '美元' ? '$' : '') + amount + '/' + unit
  )
}
