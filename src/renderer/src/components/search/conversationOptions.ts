/** 一个可被勾选的会话。 */
export interface ConversationSelectOption {
  conversationId: string
  name: string
  type: 'user' | 'group'
  /** `null` = 数量未知（统计失败或尚未统计）。**不能**当成 0。 */
  messageCount: number | null
  /** 分片重叠导致条数只是上限时为 true。 */
  approximate: boolean
  /** 最后活跃时间（epoch ms）；`null` = 无可靠数据。 */
  lastActiveAt: number | null
  /** 区分「还在统计」与「统计失败」：两者都是 null，都不能显示成 0。 */
  countMeasured: boolean
  /** 名称之外可被搜到的文本：备注 / 昵称 / 微信号。 */
  keywords: string
  groupIdentifier?: string
}

export type ConversationSortMode = 'messages-desc' | 'messages-asc' | 'recent' | 'name'
export type ConversationTypeFilter = 'all' | 'group' | 'user'

export const CONVERSATION_SORT_LABELS: Record<ConversationSortMode, string> = {
  'messages-desc': '消息数最多',
  'messages-asc': '消息数最少',
  recent: '最近活跃',
  name: '名称'
}

function normalize(value: string): string {
  return value.toLocaleLowerCase().replace(/\s+/g, '')
}

/** 未知数量恒排最后（升降序都一样）：混进最小端会被读成"这个群没消息"。 */
export function sortConversationOptions(
  options: readonly ConversationSelectOption[],
  mode: ConversationSortMode
): ConversationSelectOption[] {
  const byName = (left: ConversationSelectOption, right: ConversationSelectOption): number =>
    left.name.localeCompare(right.name, 'zh-Hans-CN')

  const sorted = [...options]
  if (mode === 'name') return sorted.sort(byName)

  if (mode === 'recent') {
    return sorted.sort((left, right) => {
      const leftAt = left.lastActiveAt ?? -1
      const rightAt = right.lastActiveAt ?? -1
      if (leftAt !== rightAt) return rightAt - leftAt
      return byName(left, right)
    })
  }

  const direction = mode === 'messages-desc' ? -1 : 1
  return sorted.sort((left, right) => {
    const leftCount = left.messageCount
    const rightCount = right.messageCount
    if (leftCount === null && rightCount === null) return byName(left, right)
    if (leftCount === null) return 1
    if (rightCount === null) return -1
    if (leftCount !== rightCount) return (leftCount - rightCount) * direction
    return byName(left, right)
  })
}

export function filterConversationOptions(
  options: readonly ConversationSelectOption[],
  criteria: {
    query?: string
    typeFilter?: ConversationTypeFilter
    onlySelected?: boolean
    selectedIds?: readonly string[]
  }
): ConversationSelectOption[] {
  const query = normalize(criteria.query ?? '')
  const selected = new Set(criteria.selectedIds ?? [])
  return options.filter((option) => {
    if (
      criteria.typeFilter &&
      criteria.typeFilter !== 'all' &&
      option.type !== criteria.typeFilter
    ) {
      return false
    }
    if (criteria.onlySelected && !selected.has(option.conversationId)) return false
    if (!query) return true
    return normalize(option.name).includes(query) || normalize(option.keywords).includes(query)
  })
}

/** 已知条数之和；有未知项时 `unknownCount > 0`，调用方必须显示「至少」。 */
export function summarizeSelection(
  options: readonly ConversationSelectOption[],
  selectedIds: readonly string[]
): { conversations: number; messages: number; unknownCount: number } {
  const selected = new Set(selectedIds)
  let messages = 0
  let unknownCount = 0
  for (const option of options) {
    if (!selected.has(option.conversationId)) continue
    if (option.messageCount === null) unknownCount += 1
    else messages += option.messageCount
  }
  return { conversations: selected.size, messages, unknownCount }
}

export function formatConversationCount(
  count: number | null,
  approximate: boolean,
  measured = true
): string {
  // 失败是"未知"，不是"永远统计中"：这两种状态必须能分辨，否则用户会一直等。
  if (count === null) return measured ? '未知' : '统计中'
  const text = count.toLocaleString()
  return approximate ? `≥ ${text}` : text
}
