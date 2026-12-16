import React from 'react'
import { IconButton, Input } from '../ui'
import { CloseIcon, SearchIcon } from './icons'

interface ConversationContentSearchProps {
  value: string
  resultCount: number
  onChange: (value: string) => void
  onClose: () => void
}

export function ConversationContentSearch({
  value,
  resultCount,
  onChange,
  onClose
}: ConversationContentSearchProps): React.ReactElement {
  return (
    <div className="chat-content-search">
      <span className="chat-content-search-icon flex shrink-0" aria-hidden>
        <SearchIcon />
      </span>
      <Input
        type="text"
        value={value}
        aria-label="搜索当前聊天内容"
        placeholder="搜索当前聊天内容"
        onChange={(event) => onChange(event.target.value)}
        className="flex-1 bg-transparent px-0 text-[13px] hover:bg-transparent focus-visible:ring-0"
        autoFocus
      />
      {value && (
        <span className="chat-content-search-count" role="status">
          {resultCount} 条结果
        </span>
      )}
      <IconButton label="关闭搜索" variant="ghost" tooltip="关闭搜索" onClick={onClose}>
        <CloseIcon />
      </IconButton>
    </div>
  )
}
