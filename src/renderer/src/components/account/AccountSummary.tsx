import { Settings } from '../ui/icons'
import React from 'react'

interface SelfInfo {
  wxid: string
  nickname: string
  avatar?: string
  accountRoot: string
}

interface AccountSummaryProps {
  selfInfo: SelfInfo | null
  dbReady: boolean
  dbConnecting?: boolean
  compact?: boolean
  onClick?: () => void
}

export function AccountSummary({
  selfInfo,
  dbReady,
  dbConnecting = false,
  compact = false,
  onClick
}: AccountSummaryProps): React.ReactElement {
  const showAccount = Boolean(selfInfo && (dbReady || dbConnecting))
  const displayName =
    showAccount && selfInfo ? selfInfo.nickname || selfInfo.wxid || '当前账号' : '未连接'
  const subtitle = showAccount && selfInfo ? selfInfo.wxid : '打开设置'
  const statusText = dbReady ? '数据库已连接' : dbConnecting ? '正在连接数据库' : '数据库未连接'
  const statusClass = dbReady ? 'ready' : dbConnecting ? 'connecting' : ''
  const initial = (displayName || '?').charAt(0)
  const title = `${displayName}\n${subtitle}`
  const avatar = (
    <span className="account-summary-avatar">
      {selfInfo?.avatar ? (
        <img src={selfInfo.avatar} alt={displayName} referrerPolicy="no-referrer" />
      ) : (
        initial
      )}
      <span className={`account-summary-status ${statusClass}`} aria-hidden />
    </span>
  )

  if (compact) {
    return (
      <button
        type="button"
        className="account-summary compact"
        onClick={onClick}
        aria-label={`账号与数据库，${displayName}，${statusText}`}
        title={`${title}\n${statusText} · 打开设置`}
      >
        {avatar}
      </button>
    )
  }

  return (
    <div className="account-summary" title={title}>
      {avatar}
      <span className="account-summary-text">
        <span className="account-summary-name">{displayName}</span>
        <span className="account-summary-meta">{subtitle}</span>
        <span className="account-summary-state">
          <span className={`account-summary-state-dot ${statusClass}`} aria-hidden />
          {statusText}
        </span>
      </span>
      <button type="button" className="account-summary-settings" onClick={onClick} title="设置">
        <Settings />
      </button>
    </div>
  )
}
