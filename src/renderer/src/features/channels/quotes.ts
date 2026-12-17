import type { Contact, Message } from '../../../../shared/types'
import { encodeMessageRef } from '../../../../shared/local-query-api'
import { displayContactName } from '../../../../shared/contact-name'

export interface Offer {
  model: string
  channel: string
  discount: string
  tier: string
  verified?: boolean
  basis?: string
}
export interface Listing {
  id: string
  group: string
  groupId?: string
  messageId?: string
  time: number
  sender: string
  senderId?: string
  text: string
  offers: Offer[]
}
export interface Rule {
  groups: string[]
  include: string
  exclude: string
  brands: string
  auto: boolean
}
export const defaultRule: Rule = {
  groups: [],
  include: '',
  exclude: '求购，求渠道，谁有，收购',
  brands: '',
  auto: false
}
export const stages = ['待联系', '已联系', '测试中', '洽谈中', '合作中', '暂缓']
export interface FollowUp {
  stage: string
  notes: string
  next: string
}
export const newFollowUp: FollowUp = { stage: stages[0], notes: '', next: '' }
export function supplierId(item: Listing): string {
  // A nickname alone is not a stable identity in a group.
  if (item.senderId) return 'wechat:' + item.senderId
  if (!item.groupId && item.sender) return JSON.stringify(['manual', item.group, item.sender])
  return 'source:' + item.id
}

export function multiplier(raw: string): number | null {
  const match = raw.trim().match(/^(\d+(?:\.\d+)?)\s*(折|倍率|倍|%|％)$/)
  if (!match) return null
  const value = Number(match[1])
  if (!Number.isFinite(value) || value <= 0) return null
  if (match[2] === '折') return value > 100 ? null : value / (value > 10 ? 100 : 10)
  if (/[%％]/.test(match[2])) return value / 100
  return value
}

const brandNames: Record<string, string> = {
  可灵kling: 'Kling',
  可灵: 'Kling',
  kling: 'Kling',
  minimax: 'MiniMax',
  deepseek: 'DeepSeek',
  glm: 'GLM',
  智谱: 'GLM',
  kimi: 'Kimi',
  qwen: 'Qwen',
  通义千问: 'Qwen',
  通义: 'Qwen',
  gpt: 'GPT',
  openai: 'OpenAI',
  claude: 'Claude',
  gemini: 'Gemini',
  grok: 'Grok',
  豆包: '豆包',
  seedance: 'Seedance',
  即梦: '即梦',
  veo: 'Veo',
  sora: 'Sora',
  海螺: '海螺',
  doubao: '豆包'
}
const words = (value: string): string[] =>
  value
    .split(/[,，、\n;；]/)
    .map((v) => v.trim())
    .filter(Boolean)
const channelPattern =
  /海外版|国内版|国外版|海外|火山(?:引擎)?|阿里云|腾讯云|原厂|官转|官方(?:资源|直连)?|自部署|中转|代理|直连|专线|独享|共享|Azure|AWS|Vertex/gi
const pricePattern = /(?<![\d.])(?:\d+(?:\.\d+)?\s*(?:折|倍率|倍|[%％])|面议|价格私聊|私聊报价)/g
const versionPattern =
  /^\s*[-_:：]?\s*((?:(?:sonnet|opus|haiku)\s*[- ]?)?[vmk]?\d+(?:[.-]\d+)*(?:\s*[- ]?(?:flash|pro|plus|max|lite|turbo|mini|nano|opus|sonnet|haiku|thinking|fast|o)(?:[- ]?\d+)?)?(?:\s*系列)?)/i

function compileBrands(customBrands: string): { names: Map<string, string>; pattern: RegExp } {
  const names = new Map(Object.entries(brandNames))
  for (const name of words(customBrands)) names.set(name.toLowerCase(), name)
  const pattern = Array.from(names.keys())
    .sort((a, b) => b.length - a.length)
    .map((name) => name.replace(/[.*+?^{}$()|[\]\\]/g, '\\$&'))
    .join('|')
  return { names, pattern: new RegExp('(?<![a-z])(' + pattern + ')(?![a-z])', 'gi') }
}

export function extractOffers(text: string, customBrands = ''): Offer[] {
  return parseOffers(text, compileBrands(customBrands))
}

function parseOffers(
  text: string,
  { names, pattern: brandPattern }: ReturnType<typeof compileBrands>
): Offer[] {
  const offers: Offer[] = []
  let brand = ''
  let model = ''
  let channel = ''
  let tierBase: Offer | undefined
  for (const line of text.replace(/\\[ \t]*$/gm, '').split(/\r?\n/)) {
    if (!line.trim()) continue
    const tiers = Array.from(line.matchAll(/【([^】\n]+)】\s*(国外版|海外版|国内版)/g))
    const prices = Array.from(line.matchAll(pricePattern))
    if (tiers.length && tierBase && !prices.length) {
      if (offers[offers.length - 1] === tierBase) offers.pop()
      for (const [, tier, region] of tiers) {
        offers.push({ ...tierBase, channel: tierBase.channel + region, tier })
      }
      continue
    }
    let start = 0
    // Later versions can inherit the brand, but not another version's platform.
    for (let i = 0; i <= prices.length; i++) {
      const price = prices[i]
      const segment = line.slice(start, price?.index).replace(/^[\s，,；;、/]+/, '')
      const seen = Array.from(segment.matchAll(brandPattern)).pop()
      const tail = seen ? segment.slice((seen.index ?? 0) + seen[0].length) : segment
      if (seen) {
        tierBase = undefined
        brand = names.get(seen[0].toLowerCase())!
      }
      const version = tail.match(versionPattern)?.[1]?.trim()
      if (seen || (price && version && brand)) {
        model = [brand, version].filter(Boolean).join(' ')
        channel = ''
      }
      if (model) channel += (segment.match(channelPattern) || []).join('')
      if (!price) break
      start = (price.index ?? 0) + price[0].length
      if (!model) continue
      tierBase = { model, channel, discount: price[0].replace(/\s/g, ''), tier: '' }
      offers.push(tierBase)
      channel = ''
    }
  }
  return offers
}

export function collect(group: Contact, messages: Message[], rule: Rule): Listing[] {
  const include = words(rule.include.toLowerCase())
  const exclude = words(rule.exclude.toLowerCase())
  const found: Listing[] = []
  const dictionary = compileBrands(rule.brands)
  for (const message of messages) {
    if (message.isSender || message.recalled || !message.id || !message.content) continue
    if (
      !['普通文本', '文本', '文字', 'text', '1'].includes(message.type) &&
      message.contentData?.type !== 'text'
    )
      continue
    const text = message.content
    const lower = text.toLowerCase()
    if (include.length && !include.some((word) => lower.includes(word))) continue
    if (exclude.some((word) => lower.includes(word))) continue
    const offers = parseOffers(text, dictionary)
    if (!offers.length) continue
    found.push({
      id: encodeMessageRef(group.md5, message.id),
      groupId: group.md5,
      group: displayContactName(group),
      messageId: message.id,
      time: message.createTime || 0,
      sender: message.name || message.senderId || '',
      senderId: message.senderId,
      text,
      offers
    })
  }
  return found
}

export interface Quote extends Offer {
  source: Listing
  index: number
  id: string
  supplier: string
}
export function offerHistory(records: Listing[]): Map<string, Quote[]> {
  const history = new Map<string, Quote[]>()
  for (const source of [...records].sort((a, b) => b.time - a.time)) {
    const supplier = supplierId(source)
    source.offers.forEach((offer, index) => {
      const quote = { ...offer, source, index, id: source.id + ':' + index, supplier }
      const key = JSON.stringify([
        supplier,
        offer.model.toLowerCase().replace(/\s/g, ''),
        offer.channel,
        offer.tier
      ])
      const entries = history.get(key)
      if (!entries) history.set(key, [quote])
      else entries.push(quote)
    })
  }
  return history
}
