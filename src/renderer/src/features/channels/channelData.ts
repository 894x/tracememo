import type { Resource } from './catalog'
import type { Listing, Rule, FollowUp, Quote, ScanCounts } from './quotes'
import { offerHistory, scanRanges } from './quotes'
import type { Audience, PromotionTask } from './promotions'
import { validate } from './comparison'
import { normalizeScope } from './modelScope'
import type { Delivery, SendLimits } from './delivery'
export interface ScanLog {
  at: number
  kind: string
  count: number
  added: number
  updated: number
  groups: {
    id: string
    name: string
    error?: string
    latest?: number
    hits?: number
    counts?: ScanCounts
    count: number
    added: number
    updated: number
  }[]
}
export interface Book {
  excludedRecipients?: string[]
  sendLimits?: SendLimits
  deliveries?: Delivery[]
  audiences?: Audience[]
  textTemplates?: string[]
  resources: Resource[]
  listings: Map<string, Listing>
  history: Map<string, Quote[]>
  people: Map<string, FollowUp>
  tasks: PromotionTask[]
  rule: Rule
  lastScan: number
  checkpoints: Record<string, number>
  logs: ScanLog[]
  templates: string[]
  backupDays: number
  backupAt: number
}
export function exportBook(book: Book, account: string): string {
  return JSON.stringify({
    format: 'TraceMemo.channels',
    version: 1,
    account,
    at: Date.now(),
    resources: book.resources,
    listings: [...book.listings.values()],
    people: [...book.people],
    tasks: book.tasks,
    rule: book.rule,
    templates: book.templates,
    audiences: book.audiences ?? [],
    textTemplates: book.textTemplates ?? [],
    logs: book.logs
  })
}
function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string')
}
function check(value: unknown): asserts value {
  if (!value) throw new Error('备份内容不完整或格式不兼容')
}
const string = (v: unknown): boolean => typeof v === 'string'
const optString = (v: unknown): boolean => v === undefined || string(v)
const optBoolean = (v: unknown): boolean => v === undefined || typeof v === 'boolean'
function checkIds(rows: { id: string }[]): void {
  check(
    Array.isArray(rows) &&
      rows.every((r) => r.id && string(r.id)) &&
      new Set(rows.map((r) => r.id)).size === rows.length
  )
}
export function restoreBook(raw: string, account: string): Book {
  const data = JSON.parse(raw)
  check(data?.format === 'TraceMemo.channels' && data.version === 1 && account)
  if (data.account !== account) throw new Error('当前微信账号与备份账号不同，已取消恢复')
  const { resources, listings, tasks, rule, templates, logs } = data as {
    resources: Resource[]
    listings: Listing[]
    tasks: PromotionTask[]
    rule: Rule
    templates: string[]
    logs: ScanLog[]
  }
  const audiences: Audience[] = data.audiences ?? []
  const textTemplates: string[] = data.textTemplates ?? []
  checkIds(audiences)
  check(
    audiences.every(
      (g) =>
        string(g.name) && g.name.trim() && strings(g.ids) && new Set(g.ids).size === g.ids.length
    ) && strings(textTemplates)
  )
  checkIds(resources)
  checkIds(listings)
  checkIds(tasks)
  for (const r of resources) {
    check(
      strings([r.model, r.channel, r.region, r.discount, r.supplier, r.aliases, r.tier, r.basis]) &&
        !validate(r) &&
        [r.enabled, r.track, r.preferred].every((b) => typeof b === 'boolean') &&
        Array.isArray(r.history) &&
        r.history.every((h) => Number.isFinite(h.at) && string(h.discount))
    )
  }
  for (const l of listings) {
    check(
      strings([l.text, l.group, l.sender]) &&
        [l.groupId, l.senderId, l.messageId].every(optString) &&
        Number.isFinite(l.time) &&
        (!l.seen || strings(l.seen)) &&
        Array.isArray(l.offers)
    )
    for (const o of l.offers)
      check(
        strings([o.model, o.channel, o.tier, o.discount]) &&
          [o.observed, o.observedChannel, o.basis].every(optString) &&
          [o.ignored, o.verified, o.edited, o.sourceChanged, o.unavailable].every(optBoolean) &&
          (o.changedAt === undefined || Number.isFinite(o.changedAt)) &&
          (!o.changes ||
            (Array.isArray(o.changes) &&
              o.changes.every((h) => Number.isFinite(h.at) && string(h.discount))))
      )
  }
  for (const t of tasks)
    check(
      strings([t.groupId, t.groupName, t.username, t.content]) &&
        optString(t.batchId) &&
        [undefined, 'custom', 'quote'].includes(t.kind) &&
        [undefined, 'external', 'assisted'].includes(t.mode) &&
        [undefined, 'group', 'user'].includes(t.recipientType) &&
        Number.isFinite(t.createdAt) &&
        Number.isFinite(t.updatedAt) &&
        ['sent', 'queued', 'sending', 'copied', 'uncertain', 'failed'].includes(t.state)
    )
  check(
    strings(rule.groups) &&
      new Set(rule.groups).size === rule.groups.length &&
      (rule.sourceSets === undefined ||
        (Array.isArray(rule.sourceSets) &&
          rule.sourceSets.every((group) => string(group.name) && strings(group.ids)))) &&
      strings([rule.include, rule.exclude, rule.brands]) &&
      optString(rule.custom) &&
      optString(rule.scope) &&
      optBoolean(rule.withResources) &&
      [rule.excludedModels, rule.channelTypes].every((x) => x === undefined || strings(x)) &&
      (!rule.historyHours || scanRanges.some((r) => r.hours === rule.historyHours)) &&
      [undefined, 1, 5, 15].includes(rule.reviewMinutes) &&
      [undefined, 0, 1, 3, 7, 30].includes(rule.validityDays)
  )
  check(strings(templates) && Array.isArray(data.people) && Array.isArray(logs))
  for (const log of logs)
    check(
      Number.isFinite(log.at) &&
        string(log.kind) &&
        [log.count, log.added, log.updated].every(Number.isFinite) &&
        Array.isArray(log.groups) &&
        log.groups.every(
          (g) =>
            strings([g.id, g.name]) &&
            optString(g.error) &&
            (g.latest === undefined || Number.isFinite(g.latest)) &&
            (g.hits === undefined || Number.isFinite(g.hits)) &&
            (g.counts === undefined ||
              (!!g.counts &&
                [g.counts.noPrice, g.counts.filtered, g.counts.nonText, g.counts.skipped].every(
                  Number.isFinite
                ))) &&
            [g.count, g.added, g.updated].every(Number.isFinite)
        )
    )
  const people = new Map<string, FollowUp>(data.people)
  for (const [id, p] of people) check(strings([id, p.notes, p.next, p.stage]))
  return {
    resources,
    listings: new Map(listings.map((l) => [l.id, l])),
    history: offerHistory(listings),
    people,
    templates,
    audiences,
    textTemplates,
    logs: logs.slice(0, 100),
    rule: { ...normalizeScope(rule, resources), auto: false, continuous: false, alerts: false },
    lastScan: 0,
    checkpoints: {},
    backupDays: 0,
    backupAt: 0,
    tasks: tasks.map((t) => ({
      ...t,
      error: undefined,
      sources: undefined,
      state: t.state === 'sent' ? 'sent' : 'uncertain'
    }))
  }
}
export function scanSignature(resources: Resource[]): string {
  return JSON.stringify(resources.map((r) => [r.model, r.aliases, r.channel, r.enabled, r.track]))
}

export function groupReport(book: Book): {
  id: string
  record: ScanLog['groups'][number] | undefined
  at: number
  latestMessage: number
}[] {
  return book.rule.groups.map((id) => {
    const latest = book.logs.find((log) => log.groups.some((g) => g.id === id))
    const record = latest?.groups.find((g) => g.id === id)
    const success = book.logs.find((log) => log.groups.some((g) => g.id === id && !g.error))
    const latestMessage = book.logs.reduce(
      (max, log) => Math.max(max, log.groups.find((g) => g.id === id)?.latest || 0),
      0
    )
    return { id, record, at: success?.at || book.checkpoints[id] || 0, latestMessage }
  })
}
