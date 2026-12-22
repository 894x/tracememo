import type { Contact, Message } from '../../../../shared/types'
import { encodeMessageRef } from '../../../../shared/local-query-api'
import { displayContactName } from '../../../../shared/contact-name'

import {
  allModels,
  brandNames,
  catalogNames,
  modelKey,
  norm,
  splitChannel,
  unknownChannel,
  words,
  type Resource
} from './catalog'
import { pricePattern, normalizedPrice, priceUnit, resolution } from './unitPrice'
import { normalizeScope, selection, dictionaryNames, modelMatcher } from './modelScope'

export interface Offer {
  model: string
  channel: string
  discount: string
  tier: string
  ignored?: boolean
  verified?: boolean
  edited?: boolean
  sourceChanged?: boolean
  unavailable?: boolean
  observed?: string
  observedChannel?: string
  changes?: { at: number; discount: string }[]
  changedAt?: number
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
  seen?: string[]
  // Unfiltered source variants are transient. A narrower rule never invalidates old prices.
  sourceKeys?: string[]
  offers: Offer[]
}
export const scanRanges = [
  { hours: 1, label: '近 1 小时' },
  { hours: 24, label: '近 24 小时' },
  { hours: 168, label: '近 7 天' },
  { hours: 720, label: '近 30 天' }
]

export interface Rule {
  historyHours?: number
  reviewMinutes?: number
  validityDays?: number
  alerts?: boolean
  continuous?: boolean
  sourceSets?: { name: string; ids: string[] }[]
  groups: string[]
  include: string
  exclude: string
  brands: string
  scope?: string
  withResources?: boolean
  custom?: string
  excludedModels?: string[]
  channelTypes?: string[]
  auto: boolean
}
export function scanRange(rule: Rule): (typeof scanRanges)[number] {
  return scanRanges.find((range) => range.hours === rule.historyHours) ?? scanRanges[1]
}

export const defaultRule: Rule = {
  scope: allModels,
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
  const normalized = raw.normalize('NFKC').trim()
  if (/^(?:\d+|\d*\.\d+)$/.test(normalized)) {
    const n = Number(normalized)
    return n > 0 && n <= 10 ? n / 10 : null
  }
  const match = normalized.match(/^(\d+(?:\.\d+)?)\s*(折|倍率|倍|%|％)$/)
  if (!match) return null
  const value = Number(match[1])
  if (!Number.isFinite(value) || value <= 0) return null
  if (match[2] === '折') return value > 100 ? null : value / (value > 10 ? 100 : 10)
  if (/[%％]/.test(match[2])) return value / 100
  return value
}

const channelPattern =
  /海外版?|国内版?|国外版?|火山(?:引擎)?|阿里云|腾讯云|原厂|官转|官方(?:资源|直连)?|自部署|中转|号池|代理|直连|专线|独享|共享|Azure|AWS|Vertex/gi
const versionPattern =
  /^\s*[-_:：]?\s*((?:(?:sonnet|opus|haiku|coder)\s*[- ]?)?[vrmkh]?\d+(?:[.-]\d+)*(?:\s*[- ]?(?:flash|pro|plus|max|lite|turbo|mini|nano|opus|sonnet|haiku|thinking|fast|o|chat|instruct|reasoner|coder|preview|terminus|exp|speciale|distill|astra)(?:[- ]?\d+)?)*(?:\s*系列)?|(?:chat|reasoner|coder|pro|flash|lite|mini|thinking|turbo|plus|max)(?![a-z]))/i

function compileBrands(
  customBrands: string,
  resources: Resource[] = []
): { names: Map<string, string>; channel: RegExp; pattern: RegExp } {
  const names = new Map(Object.entries(brandNames))
  for (const name of words(catalogNames(resources, customBrands))) {
    // Keep built-in brand/version parsing so later versions can inherit the brand.
    const key = name.normalize('NFKC').toLowerCase()
    if (
      Object.keys(brandNames).some((brand) => {
        if (!key.startsWith(brand)) return false
        const suffix = key.slice(brand.length)
        return !suffix || suffix.match(versionPattern)?.[0] === suffix
      })
    )
      continue
    names.set(key, name)
  }
  const pattern = Array.from(names.keys())
    .sort((a, b) => b.length - a.length)
    .map(
      (name) =>
        name.replace(/[.*+?^{}$()|[\]\\]/g, '\\$&') + (/\d$/.test(name) ? '(?![0-9]|[.][0-9])' : '')
    )
    .join('|')
  const standard = new RegExp('^(?:' + channelPattern.source + ')$', 'i')
  const custom = [
    ...new Set(resources.map((r) => r.channel).filter((name) => name && !standard.test(name)))
  ]
    .sort((a, b) => b.length - a.length)
    .map((name) => name.replace(/[.*+?^{}$()|[\]\\]/g, '\\$&'))
  const channel = new RegExp([...custom, channelPattern.source].join('|'), 'gi')
  return {
    names,
    channel,
    pattern: new RegExp('(?<![a-z])(' + pattern + ')(?=[vrmkh]\\d|(?![a-z]))', 'gi')
  }
}

export function extractOffers(
  text: string,
  customBrands = '',
  resources: Resource[] = []
): Offer[] {
  return parseOffers(text, compileBrands(customBrands, resources))
}

function parseOffers(
  text: string,
  { names, pattern: brandPattern, channel: channels }: ReturnType<typeof compileBrands>
): Offer[] {
  // Convert written discounts only next to the explicit unit, keeping the original message untouched.
  text = text
    .normalize('NFKC')
    .replace(/\b(?:deep[\s_-]+seek|seed[\s_-]+dance|mini[\s_-]+max)(?![a-z](?!\d))/gi, (name) =>
      name.replace(/[\s_-]+/g, '')
    )
    .replace(/\b(deepseek|kimi|ds|wan|sd|seedance|minimax|qwen|glm)[_-](?=[vrkmh]?\d)/gi, '$1 ')
    .replace(
      /([零一二三四五六七八九十两])点?([零一二三四五六七八九])?(?=\s*折)/g,
      (_, n, d) =>
        String(n === '两' ? 2 : '零一二三四五六七八九十'.indexOf(n)) +
        (d ? '.' + '零一二三四五六七八九'.indexOf(d) : '')
    )
  const offers: Offer[] = []
  let brand = ''
  let model = ''
  let channel = ''
  let unitChannel = ''
  let tierBase: Offer | undefined
  for (const line of text.replace(/\\[ \t]*$/gm, '').split(/\r?\n/)) {
    if (!line.trim()) continue
    const tiers = Array.from(line.matchAll(/【([^】\n]+)】\s*(国外版|海外版|国内版)/g))
    const prices = Array.from(line.matchAll(pricePattern)).filter((match) => {
      if (!/[%％]$/.test(match[0])) return true
      const before = line.slice(0, match.index).trim()
      const after = line.slice((match.index ?? 0) + match[0].length)
      return (
        !/(?:可用率|成功率|在线率|稳定性?|返利?|返现|赠送?|赠金|加收?|税率?|手续费|佣金|优惠|利润率|并发|SLA|充值送|上浮|下浮|开票)\s*[:：+为达约]?\s*$/i.test(
          before
        ) && !/^\s*(?:返利|可用率|成功率|税费|赠金|手续费)/.test(after)
      )
    })
    if (tiers.length && tierBase && !prices.length) {
      if (offers[offers.length - 1] === tierBase) offers.pop()
      for (const [, tier, region] of tiers) {
        offers.push({ ...tierBase, channel: tierBase.channel + region, tier })
      }
      continue
    }
    let start = 0
    let tier = ''
    // Later versions can inherit the brand, but not another version's platform.
    for (let i = 0; i <= prices.length; i++) {
      const price = prices[i]
      const segment = line.slice(start, price?.index).replace(/^[\s，,；;、/]+/, '')
      const namesInLine = Array.from(segment.matchAll(brandPattern))
      const seen = namesInLine.pop()
      const tail = seen ? segment.slice((seen.index ?? 0) + seen[0].length) : segment
      if (seen) {
        tierBase = undefined
        brand = names.get(seen[0].toLowerCase())!
      }
      const size = Array.from(tail.matchAll(resolution)).pop()
      const modelTail = size ? tail.slice(0, size.index) : tail
      const version = modelTail.match(versionPattern)?.[1]?.trim()
      if (seen || (price && version && brand)) {
        model = [brand, version].filter(Boolean).join(' ')
        channel = ''
        unitChannel = ''
        tier = ''
      }
      if (size) tier = size[0].toUpperCase()
      if (model) channel += (segment.match(channels) || []).join('')
      if (!price) break
      start = (price.index ?? 0) + price[0].length
      const discount = normalizedPrice(price[0])
      if (!model || !discount) continue
      const unit = priceUnit(discount)
      if (unit) {
        // A price line may continue a model heading. Don't link a separate
        // unnamed product to the last price in an advertisement.
        if (
          !seen &&
          !version &&
          !/^(?:[\s|,，:：;；、/·-]|\d{3,4}p|[248]k|按[秒张条次帧]|低至|单价|每[秒张条次帧]|起价|报价|仅需)*$/i.test(
            segment.replace(channels, '')
          )
        ) {
          model = ''
          brand = ''
          channel = ''
          unitChannel = ''
          continue
        }
        if (channel) unitChannel = channel
        channel = unitChannel
      } else unitChannel = ''
      if (seen && /均|同价|都是|统一/.test(tail)) {
        for (const match of namesInLine) {
          const suffix = segment.slice((match.index ?? 0) + match[0].length)
          const sharedModel = [
            names.get(match[0].toLowerCase()),
            suffix.match(versionPattern)?.[1]?.trim()
          ]
            .filter(Boolean)
            .join(' ')
          offers.push({
            model: sharedModel,
            channel,
            discount,
            tier
          })
        }
      }
      tierBase = { model, channel, discount, tier }
      offers.push(tierBase)
      channel = ''
    }
  }
  return offers
}

export interface ScanCounts {
  filtered: number
  noPrice: number
  nonText: number
  skipped: number
}
export function emptyCounts(): ScanCounts {
  return { filtered: 0, noPrice: 0, nonText: 0, skipped: 0 }
}
export function buildCollector(
  rule: Rule,
  resources: Resource[] = [],
  explain?: (message: Message, reason: string) => void,
  previous?: (id: string) => Listing | undefined
): (group: Contact, messages: Message[], counts?: ScanCounts) => Listing[] {
  const settings = normalizeScope(rule, resources)
  const matches =
    settings.scope === allModels
      ? undefined
      : modelMatcher(selection(settings, resources), resources)
  const accepts = (offer: Offer): boolean => {
    if (matches && !matches(offer.model)) return false
    const type = splitChannel(offer.channel).channel
    return (
      !rule.channelTypes ||
      rule.channelTypes.some((c) => (type ? norm(type).includes(norm(c)) : c === unknownChannel))
    )
  }
  const include = words(rule.include.toLowerCase())
  const exclude = words(rule.exclude.toLowerCase())
  const dictionary = compileBrands(dictionaryNames(rule), resources)
  return (group: Contact, messages: Message[], counts?: ScanCounts): Listing[] => {
    const found: Listing[] = []
    for (const message of messages) {
      const reject = (reason: string, kind: keyof ScanCounts = 'skipped'): void => {
        if (counts) counts[kind]++
        explain?.(message, reason)
      }
      if (message.isSender || !message.id) {
        reject(message.isSender ? '自己发布' : '缺少消息标识')
        continue
      }
      const id = encodeMessageRef(group.md5, message.id)
      const old = previous?.(id)
      if (message.recalled) {
        reject('已撤回')
        if (old?.offers.length && old.offers.some((o) => !o.unavailable))
          found.push({ ...old, text: '[已撤回]', offers: [], sourceKeys: [] })
        continue
      }
      if (
        !message.content ||
        (!['普通文本', '文本', '文字', 'text', '1'].includes(message.type) &&
          message.contentData?.type !== 'text')
      ) {
        reject('非文字消息', 'nonText')
        continue
      }
      const text = message.content
      const lower = text.toLowerCase()
      const included = !include.length || include.some((word) => lower.includes(word))
      const hasExcluded = exclude.some((word) => lower.includes(word))
      const filtered = hasExcluded
        ? text
            .split(/[，,；;。\n]/)
            .filter((s) => !exclude.some((word) => s.toLowerCase().includes(word)))
            .join('\n')
        : text
      const parsed = included ? parseOffers(filtered, dictionary) : []
      const offers = parsed.filter(accepts)
      const changed = !!old?.offers.length && old.text !== text
      if (!offers.length) {
        reject(
          !included
            ? '未命中包含词'
            : parsed.length
              ? '型号或资源类型不匹配 · ' + parsed.map((o) => o.model).join('、')
              : hasExcluded
                ? '命中排除词'
                : '未识别到型号与价格',
          !included || parsed.length || hasExcluded ? 'filtered' : 'noPrice'
        )
        if (!changed) continue
      }
      found.push({
        id,
        groupId: group.md5,
        group: displayContactName(group),
        messageId: message.id,
        time: message.createTime || 0,
        sender: message.name || message.senderId || '',
        senderId: message.senderId,
        text,
        ...(changed ? { sourceKeys: parseOffers(text, dictionary).map(variant) } : {}),
        seen: offers.map(offerKey),
        offers
      })
    }
    return found
  }
}

export function collect(
  group: Contact,
  messages: Message[],
  rule: Rule,
  resources: Resource[] = []
): Listing[] {
  return buildCollector(rule, resources)(group, messages)
}

function quoteTier(o: Offer): string {
  const unit = priceUnit(o.discount)
  return norm(o.tier) + (unit ? '|' + unit : '')
}
function offerKey(o: Offer): string {
  return JSON.stringify([modelKey(o.model), norm(o.channel), quoteTier(o), o.discount])
}

// Before alias support, seen keys used the literal abbreviation. Canonicalize
// these too so a rescan never resurrects a manually removed quote.
function normalizeSeen(value: string): string {
  try {
    const parts = JSON.parse(value)
    if (Array.isArray(parts) && typeof parts[0] === 'string') {
      parts[0] = modelKey(parts[0])
      return JSON.stringify(parts)
    }
  } catch {
    /* Keep legacy fingerprints opaque. */
  }
  return value
}
function variant(o: Offer): string {
  return JSON.stringify([modelKey(o.model), norm(o.channel), quoteTier(o)])
}

// The message ID stays stable when a group message changes. Match price changes
// within that message, keeping the position used by the quote editor and history.
export function mergeScan(old: Listing | undefined, incoming: Listing): Listing | undefined {
  if (!old) return incoming
  if (!old.offers.length && !old.text) return
  const changed = old.text !== incoming.text
  const fingerprints = old.seen?.map(normalizeSeen)
  const seen = new Set(fingerprints ?? old.offers.map(offerKey))
  const offers = old.offers.map((o) => ({ ...o }))
  let dirty =
    changed ||
    old.sender !== incoming.sender ||
    old.group !== incoming.group ||
    old.senderId !== incoming.senderId ||
    old.time !== incoming.time
  const exact = new Set(incoming.offers.map(offerKey))
  const remaining = new Set(
    old.offers.map((_, i) => i).filter((i) => !exact.has(offerKey(old.offers[i])))
  )
  for (const offer of incoming.offers) {
    const key = offerKey(offer)
    const matchingSlot = [...remaining].find((i) => variant(old.offers[i]) === variant(offer))
    const current = matchingSlot === undefined ? undefined : old.offers[matchingSlot]
    const returningPrice =
      changed && current && current.observed !== undefined && current.observed !== offer.discount
    if (seen.has(key) && !returningPrice) {
      const match = offers.find((o) => offerKey(o) === key)
      if (
        match &&
        changed &&
        (match.unavailable ||
          match.sourceChanged ||
          (match.observed && match.observed !== offer.discount))
      ) {
        match.unavailable = false
        if (match.observed && match.observed !== offer.discount) {
          match.changes = [
            ...(match.changes || []),
            { at: match.changedAt || old.time, discount: match.observed }
          ]
          match.changedAt = Math.floor(Date.now() / 1000)
        }
        match.observed = offer.discount
        match.sourceChanged = true
      }
      continue
    }
    const slot = variant(offer)
    let index = changed ? matchingSlot : undefined
    // A single unambiguous channel correction can also be applied in place.
    if (changed && index === undefined && remaining.size === 1 && incoming.offers.length === 1) {
      const [i] = remaining
      if (
        modelKey(old.offers[i].model) === modelKey(offer.model) &&
        quoteTier(old.offers[i]) === quoteTier(offer)
      )
        index = i
    }
    if (index !== undefined) {
      remaining.delete(index)
      const previous = old.offers[index]
      const revision = {
        unavailable: false,
        observed: offer.discount,
        observedChannel: offer.channel,
        changedAt: Math.floor(Date.now() / 1000),
        changes: [
          ...(previous.changes || []),
          { at: previous.changedAt || old.time, discount: previous.observed || previous.discount }
        ]
      }
      if (previous.verified || previous.edited || !seen.has(offerKey(previous))) {
        offers[index] = { ...previous, ...revision, sourceChanged: true }
      } else {
        seen.delete(offerKey(previous))
        offers[index] = { ...previous, ...offer, ...revision }
      }
    } else {
      // Missing entries in seen are new models. An absent row with an old
      // fingerprint was removed or corrected manually and must stay that way.
      const removed = fingerprints?.some(
        (k) => k.startsWith(slot.slice(0, -1) + ',') && !old.offers.some((o) => offerKey(o) === k)
      )
      if (removed || (!old.seen && !changed && !priceUnit(offer.discount))) continue
      offers.push(offer)
    }
    seen.add(key)
    dirty = true
  }
  if (changed) {
    const keys = new Set(incoming.sourceKeys ?? incoming.offers.map(variant))
    for (const idx of remaining) {
      const o = offers[idx]
      if (!keys.has(variant(o))) offers[idx] = { ...o, unavailable: true }
      else if (!incoming.offers.some((v) => variant(v) === variant(o)))
        offers[idx] = { ...o, sourceChanged: true }
    }
  }
  if (!dirty) return
  return { ...incoming, sourceKeys: undefined, offers, seen: [...seen] }
}

export interface Quote extends Offer {
  source: Listing
  index: number
  id: string
  supplier: string
}
function historyKey(source: Listing, offer: Offer): string {
  return JSON.stringify([
    supplierId(source),
    modelKey(offer.model),
    norm(offer.channel),
    quoteTier(offer),
    norm(offer.basis)
  ])
}

export function offerHistory(records: Listing[]): Map<string, Quote[]> {
  return updateHistory(new Map(), new Map(), records)
}
export function updateHistory(
  history: Map<string, Quote[]>,
  previous: Map<string, Listing>,
  records: Listing[]
): Map<string, Quote[]> {
  const next = new Map(history)
  const touched = new Set<string>()
  const changed = new Set(records.map((r) => r.id))
  for (const source of records) {
    const old = previous.get(source.id)
    old?.offers.forEach((o) => touched.add(historyKey(old, o)))
  }
  for (const key of touched) {
    const kept = next.get(key)?.filter((q) => !changed.has(q.source.id))
    if (kept?.length) next.set(key, kept)
    else next.delete(key)
  }
  for (const source of [...records].sort((a, b) => b.time - a.time)) {
    const supplier = supplierId(source)
    source.offers.forEach((offer, index) => {
      const key = historyKey(source, offer)
      if (!touched.has(key)) {
        touched.add(key)
        next.set(key, [...(next.get(key) || [])])
      }
      if (!next.has(key)) next.set(key, [])
      next.get(key)!.push({ ...offer, source, index, id: source.id + ':' + index, supplier })
    })
  }
  for (const key of touched)
    next
      .get(key)
      ?.sort(
        (a, b) =>
          b.source.time - a.source.time ||
          b.source.id.localeCompare(a.source.id, 'en', { numeric: true })
      )
  return next
}
