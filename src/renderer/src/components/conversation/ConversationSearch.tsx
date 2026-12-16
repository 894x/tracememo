import { Search } from '../ui/icons'
import React from 'react'
import { Input } from '../ui'

interface ConversationSearchProps {
  value: string
  onChange: (value: string) => void
}

function SearchIcon(): React.ReactElement {
  return <Search />
}

export function ConversationSearch({
  value,
  onChange
}: ConversationSearchProps): React.ReactElement {
  return (
    <label className="conversation-search">
      <span className="conversation-search-icon">
        <SearchIcon />
      </span>
      <Input
        type="search"
        aria-label="搜索会话"
        className="h-control-standard pl-8 pr-2 text-[13px]"
        value={value}
        placeholder="搜索群聊、联系人或 wxid"
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  )
}
