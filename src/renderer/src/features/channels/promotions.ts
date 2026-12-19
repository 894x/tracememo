import type { Contact } from '../../../../shared/types'
import { displayContactName } from '../../../../shared/contact-name'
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
export interface PromotionTask {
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
  const targets = groups.filter((group) => !pending.has(group.md5))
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
    groupName: displayContactName(group),
    username: group.m_nsUsrName,
    content,
    createdAt: now,
    updatedAt: now,
    state: 'queued'
  }
}
