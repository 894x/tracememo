import type { Contact } from '../../../../shared/types'
import { promotionName } from '../../../../shared/channel-promotion'
import { isWindows } from '../../utils/runtime-environment'

export type PromotionMode = 'assisted' | 'external'
export const promotionModeKey = 'tracememo.promotionMode'

export function defaultPromotionMode(): PromotionMode {
  if (!isWindows) return 'external'
  try {
    if (localStorage.getItem(promotionModeKey) === 'external') return 'external'
  } catch {
    // A blocked preference store should still allow clipboard assistance.
  }
  return 'assisted'
}

export async function focusWechat(): Promise<boolean> {
  try {
    return await window.api.focusWechatWindow()
  } catch {
    return false
  }
}

export const taskLabels = {
  queued: '待发送',
  sending: '发送中',
  uncertain: '待核对',
  copied: '待确认',
  failed: '失败',
  sent: '已发送'
}
export interface Audience {
  id: string
  name: string
  ids: string[]
}
export interface PromotionTask {
  recipientType?: Contact['type']
  batchId?: string
  mode?: PromotionMode
  kind?: 'custom' | 'quote'
  id: string
  groupId: string
  groupName: string
  username: string
  content: string
  createdAt: number
  updatedAt: number
  state: keyof typeof taskLabels
  sources?: { id: string; version: string }[]
  automatic?: boolean
  error?: string
}

export function planPromotion(
  groups: Contact[],
  content: string,
  tasks: PromotionTask[]
): {
  targets: Contact[]
  skipped: number
  repeated: number
} {
  const pending = new Set<string>()
  const sent = new Set<string>()
  for (const task of tasks) {
    if (task.content !== content) continue
    if (task.state === 'sent') sent.add(task.groupId)
    else pending.add(task.groupId)
  }
  const targets = [...new Map(groups.map((c) => [c.m_nsUsrName, c])).values()].filter(
    (group) => !pending.has(group.md5)
  )
  return {
    targets,
    skipped: groups.length - targets.length,
    repeated: targets.filter((group) => sent.has(group.md5)).length
  }
}

export function createTask(group: Contact, content: string): PromotionTask {
  const now = Date.now()
  return {
    id: crypto.randomUUID(),
    groupId: group.md5,
    groupName: promotionName(group),
    recipientType: group.type,
    username: group.m_nsUsrName,
    content,
    createdAt: now,
    updatedAt: now,
    state: 'queued'
  }
}

export function audienceSummary(rows: Contact[]): string {
  const n = rows.filter((c) => c.type === 'user').length
  return n + ' 位联系人 · ' + (rows.length - n) + ' 个群聊'
}
export function matchContacts(contacts: Contact[], value: string): Contact[] {
  const search = value.normalize('NFKC').trim().toLowerCase()
  return search
    ? contacts.filter((c) =>
        [
          c.m_nsNickName,
          c.wechatNickname,
          c.m_nsUsrName,
          c.remark,
          c.alias,
          c.wechatId,
          c.wxid
        ].some((s) => s?.normalize('NFKC').toLowerCase().includes(search))
      )
    : contacts
}
export interface AudienceChoice {
  groups: string[]
  extra: string[]
  excluded: string[]
}
export const emptyChoice: AudienceChoice = { groups: [], extra: [], excluded: [] }
export function audienceTargets(
  choice: AudienceChoice,
  groups: Audience[]
): { ids: Set<string>; duplicates: number; members: Set<string> } {
  const all = groups.filter((g) => choice.groups.includes(g.id)).flatMap((g) => g.ids)
  const members = new Set(all)
  const ids = new Set([...members, ...choice.extra])
  for (const id of choice.excluded) ids.delete(id)
  return { ids, duplicates: all.length - members.size, members }
}
export function amendChoice(
  choice: AudienceChoice,
  members: Set<string>,
  ids: string[],
  add: boolean
): AudienceChoice {
  const extra = new Set(choice.extra),
    excluded = new Set(choice.excluded)
  for (const id of ids) {
    if (add) {
      excluded.delete(id)
      if (!members.has(id)) extra.add(id)
    } else {
      extra.delete(id)
      if (members.has(id)) excluded.add(id)
    }
  }
  return { ...choice, extra: [...extra], excluded: [...excluded] }
}
export function toggleAudience(
  choice: AudienceChoice,
  group: Audience,
  groups: Audience[]
): AudienceChoice {
  const next = {
    ...choice,
    groups: choice.groups.includes(group.id)
      ? choice.groups.filter((id) => id !== group.id)
      : [...choice.groups, group.id]
  }
  const { members } = audienceTargets(next, groups)
  return { ...next, excluded: choice.excluded.filter((id) => members.has(id)) }
}
export function deliveryBatches(tasks: PromotionTask[]): PromotionTask[][] {
  const batches = new Map<string, PromotionTask[]>()
  for (const t of tasks) {
    const key = JSON.stringify([t.batchId || t.id, t.content, t.mode, t.kind])
    const rows = batches.get(key)
    if (rows) rows.push(t)
    else batches.set(key, [t])
  }
  return [...batches.values()].sort((a, b) => b[0].createdAt - a[0].createdAt)
}
