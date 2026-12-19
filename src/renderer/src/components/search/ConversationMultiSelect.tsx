import { ChevronDown, Messages, ChartNoAxesColumn, Clock, UserRound } from '../ui/icons'
import * as React from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import {
  Checkbox,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Popover,
  PopoverTrigger,
  PopoverContent,
  ScrollArea
} from '../ui'
import { cn } from '../../lib/cn'

import {
  CONVERSATION_SORT_LABELS,
  filterConversationOptions,
  formatConversationCount,
  sortConversationOptions,
  summarizeSelection,
  type ConversationSelectOption,
  type ConversationSortMode,
  type ConversationTypeFilter
} from './conversationOptions'

const ROW_HEIGHT = 52
const LIST_HEIGHT = 300
const VIRTUALIZE_THRESHOLD = 60

interface ConversationMultiSelectProps {
  options: readonly ConversationSelectOption[]
  selectedIds: readonly string[]
  onChange: (conversationIds: string[]) => void
  disabled?: boolean
  /** 空列表时的提示，例如「还没有可索引的会话」。 */
  emptyHint?: string
  /** 触发器上的说明文案，两个页面语义不同，必须各自写清楚。 */
  triggerLabel?: string
  /** 摘要展示口径：`messages` 显示消息条数；`breakdown` 显示群聊/联系人数量分布。 */
  summaryMode?: 'messages' | 'breakdown' | 'groups'
  /** 是否在文档流内展开下拉面板（避免浮层遮挡下方提示与保存按钮）。 */
  inlinePanel?: boolean
}

/** 选择状态由父组件持有：两个页面的语义不同（单次查询 vs 长期索引），组件不持久化。 */
export function ConversationMultiSelect({
  options,
  selectedIds,
  onChange,
  disabled,
  emptyHint = '没有匹配的会话',
  triggerLabel = '选择会话',
  summaryMode = 'messages',
  inlinePanel = false
}: ConversationMultiSelectProps): React.ReactElement {
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState('')
  const groupsOnly = summaryMode === 'groups'
  const [sortMode, setSortMode] = React.useState<ConversationSortMode>(
    groupsOnly ? 'name' : 'messages-desc'
  )
  const [typeFilter, setTypeFilter] = React.useState<ConversationTypeFilter>('all')
  const [onlySelected, setOnlySelected] = React.useState(false)
  const triggerRef = React.useRef<HTMLButtonElement>(null)
  const scrollRef = React.useRef<HTMLDivElement | null>(null)

  React.useEffect(() => {
    if (!inlinePanel || !open) return
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [inlinePanel, open])

  const selectedSet = React.useMemo(() => new Set(selectedIds), [selectedIds])
  const visible = React.useMemo(
    () =>
      sortConversationOptions(
        filterConversationOptions(options, { query, typeFilter, onlySelected, selectedIds }),
        sortMode
      ),
    [options, query, typeFilter, onlySelected, selectedIds, sortMode]
  )
  const summary = React.useMemo(
    () => summarizeSelection(options, selectedIds),
    [options, selectedIds]
  )
  const breakdown = React.useMemo(() => {
    let groups = 0
    let users = 0
    for (const option of options) {
      if (!selectedSet.has(option.conversationId)) continue
      if (option.type === 'group') groups += 1
      else users += 1
    }
    return { groups, users }
  }, [options, selectedSet])
  const hasVisibleSelected = React.useMemo(
    () => visible.some((option) => selectedSet.has(option.conversationId)),
    [selectedSet, visible]
  )

  const toggle = React.useCallback(
    (conversationId: string): void => {
      const next = new Set(selectedIds)
      if (next.has(conversationId)) next.delete(conversationId)
      else next.add(conversationId)
      onChange(Array.from(next))
    },
    [onChange, selectedIds]
  )

  const selectVisible = React.useCallback((): void => {
    const next = new Set(selectedIds)
    for (const option of visible) next.add(option.conversationId)
    onChange(Array.from(next))
  }, [onChange, selectedIds, visible])

  const deselectVisible = React.useCallback((): void => {
    const visibleIds = new Set(visible.map((option) => option.conversationId))
    onChange(selectedIds.filter((id) => !visibleIds.has(id)))
  }, [onChange, selectedIds, visible])

  const virtualize = visible.length > VIRTUALIZE_THRESHOLD
  const virtualizer = useVirtualizer({
    count: virtualize ? visible.length : 0,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 8
  })

  const triggerText = summary.conversations
    ? `已选 ${summary.conversations} 个${groupsOnly ? '群聊' : '会话'}`
    : triggerLabel

  const triggerMetaText = !summary.conversations
    ? '未选择'
    : groupsOnly
      ? '查看已选群聊'
      : summaryMode === 'breakdown'
        ? `${breakdown.groups} 个群聊 · ${breakdown.users} 个联系人`
        : `${summary.unknownCount ? '至少 ' : ''}${summary.messages.toLocaleString()} 条消息`

  const trigger = (
    <button
      ref={triggerRef}
      type="button"
      className={cn('cms-trigger', open && 'is-open')}
      disabled={disabled}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={inlinePanel ? () => setOpen((value) => !value) : undefined}
    >
      <Messages size={16} />
      <span className="cms-trigger-label">{triggerText}</span>
      <span className="cms-trigger-right">
        <span className="cms-trigger-count">{triggerMetaText}</span>
        <span className="cms-trigger-chevron" aria-hidden="true">
          <ChevronDown size={16} />
        </span>
      </span>
    </button>
  )
  const panel = (
    <>
      <div className="cms-toolbar">
        <input
          className="cms-search"
          type="search"
          value={query}
          placeholder={groupsOnly ? '搜索群名、备注或群 ID' : '搜索群名、备注、昵称或微信号'}
          onChange={(event) => setQuery(event.target.value)}
        />
        {!groupsOnly && (
          <Select
            icon={<ChartNoAxesColumn size={16} />}
            value={sortMode}
            onValueChange={(value) => setSortMode(value as ConversationSortMode)}
          >
            <SelectTrigger aria-label="排序方式" className="w-32 shrink-0 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(CONVERSATION_SORT_LABELS) as ConversationSortMode[]).map((mode) => (
                <SelectItem
                  key={mode}
                  value={mode}
                  icon={
                    mode === 'recent' ? (
                      <Clock size={16} />
                    ) : mode === 'name' ? (
                      <UserRound size={16} />
                    ) : undefined
                  }
                >
                  {CONVERSATION_SORT_LABELS[mode]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      <div className="cms-filters">
        {(
          [
            ['all', '全部'],
            ['group', '仅群聊'],
            ['user', '仅单聊'],
            ['selected', '仅已选']
          ] as const
        )
          .filter(([value]) => !groupsOnly || value === 'all' || value === 'selected')
          .map(([value, label]) => {
            const active =
              value === 'selected' ? onlySelected : !onlySelected && typeFilter === value
            return (
              <button
                key={value}
                type="button"
                className={cn('cms-filter', active && 'is-active')}
                onClick={() => {
                  if (value === 'selected') {
                    setOnlySelected(true)
                    return
                  }
                  setOnlySelected(false)
                  setTypeFilter(value)
                }}
              >
                {label}
              </button>
            )
          })}
        <span className="cms-filter-spacer" />
        <button
          type="button"
          className="cms-link"
          onClick={selectVisible}
          disabled={!visible.length}
        >
          选择当前结果
        </button>
        <button
          type="button"
          className="cms-link"
          onClick={deselectVisible}
          disabled={!hasVisibleSelected}
        >
          取消当前
        </button>
        <button
          type="button"
          className="cms-link"
          onClick={() => onChange([])}
          disabled={!selectedIds.length}
        >
          清空
        </button>
      </div>

      <ScrollArea
        className="min-h-0"
        viewportProps={{ ref: scrollRef, className: 'cms-list' }}
        style={{ height: LIST_HEIGHT }}
      >
        {visible.length === 0 ? (
          <p className="cms-empty">{emptyHint}</p>
        ) : virtualize ? (
          <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
            {virtualizer.getVirtualItems().map((item) => {
              const option = visible[item.index]
              return (
                <div
                  key={option.conversationId}
                  className="cms-row"
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: item.size,
                    transform: `translateY(${item.start}px)`
                  }}
                >
                  <ConversationRow
                    option={option}
                    checked={selectedSet.has(option.conversationId)}
                    onToggle={toggle}
                  />
                </div>
              )
            })}
          </div>
        ) : (
          visible.map((option) => (
            <ConversationRow
              key={option.conversationId}
              option={option}
              checked={selectedSet.has(option.conversationId)}
              onToggle={toggle}
            />
          ))
        )}
      </ScrollArea>

      <div className="cms-footer">
        <span>
          {groupsOnly ? (
            `已选 ${summary.conversations} 个群聊`
          ) : summaryMode === 'breakdown' ? (
            <>
              已选 {summary.conversations} 个会话（{breakdown.groups} 个群聊 · {breakdown.users}{' '}
              个联系人）
            </>
          ) : (
            <>
              已选 {summary.conversations} 个 · 共 {summary.unknownCount ? '至少 ' : ''}
              {summary.messages.toLocaleString()} 条消息
              {summary.unknownCount ? ` · ${summary.unknownCount} 个会话数量未知` : ''}
            </>
          )}
        </span>
        <button type="button" className="cms-link" onClick={() => setOpen(false)}>
          完成
        </button>
      </div>
    </>
  )

  return (
    <div className="conversation-multi-select">
      {inlinePanel ? (
        <>
          {trigger}
          {open && (
            <div className="cms-panel is-inline" role="dialog" aria-label="选择会话">
              {panel}
            </div>
          )}
        </>
      ) : (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>{trigger}</PopoverTrigger>
          <PopoverContent
            align="start"
            collisionPadding={8}
            aria-label="选择会话"
            className="cms-panel"
          >
            {panel}
          </PopoverContent>
        </Popover>
      )}
    </div>
  )
}

function ConversationRow({
  option,
  checked,
  onToggle
}: {
  option: ConversationSelectOption
  checked: boolean
  onToggle: (conversationId: string) => void
}): React.ReactElement {
  const countText = formatConversationCount(
    option.messageCount,
    option.approximate,
    option.countMeasured
  )
  return (
    <label className="cms-row-inner" data-selected={checked ? 'true' : undefined}>
      <Checkbox
        checked={checked}
        aria-label={option.name}
        onCheckedChange={() => onToggle(option.conversationId)}
      />
      <span className="cms-row-main">
        <span className="cms-row-name" title={option.name}>
          {option.name}
        </span>
        <span className="cms-row-meta">
          {option.groupIdentifier ||
            `${option.type === 'group' ? '群聊' : '单聊'} · ${countText} 条`}
          {option.messageCount !== null && option.approximate ? '（估算）' : ''}
        </span>
      </span>
    </label>
  )
}
