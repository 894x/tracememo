import { Messages } from '../ui/icons'
import React from 'react'

export function EmptyConversationState(): React.ReactElement {
  return (
    <div className="chat-window empty">
      <div className="empty-conversation-state">
        <Messages size={44} className="mx-auto mb-3 text-primary" />
        <h2>选择一条消息</h2>
        <p>从左侧选择群聊或联系人以浏览历史记录</p>
      </div>
    </div>
  )
}
