import { Sparkles } from '../ui/icons'
import React from 'react'
import { Button } from '../ui'

interface ReportEmptyStateProps {
  icon?: 'spark'
  title: string
  message: string
  actionLabel: string
  onAction: () => void
}

export function ReportEmptyState({
  icon,
  title,
  message,
  actionLabel,
  onAction
}: ReportEmptyStateProps): React.ReactElement {
  return (
    <div className="report-center-empty">
      {icon === 'spark' && (
        <div className="report-center-empty-icon" aria-hidden="true">
          <Sparkles />
        </div>
      )}
      <h2>{title}</h2>
      <p>{message}</p>
      <Button onClick={onAction}>{actionLabel}</Button>
    </div>
  )
}
