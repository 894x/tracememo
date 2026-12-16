import React from 'react'
import type { GeneratedReportRecord } from './types'
import { Button } from '../ui'

interface ReportExportStatusProps {
  report: GeneratedReportRecord | null
  onReveal: (report: GeneratedReportRecord) => Promise<{ success: boolean; error?: string }>
}

export function ReportExportStatus({
  report,
  onReveal
}: ReportExportStatusProps): React.ReactElement {
  const [status, setStatus] = React.useState('')

  if (!report) {
    return (
      <section className="report-settings-section">
        <h3>导出状态</h3>
        <p>尚未选择报告。</p>
      </section>
    )
  }

  const handleReveal = async (): Promise<void> => {
    const result = await onReveal(report)
    setStatus(result.success ? '已打开报告所在文件夹' : result.error || '打开文件夹失败')
  }

  return (
    <section className="report-settings-section">
      <h3>导出状态</h3>
      <dl className="report-export-list">
        <div>
          <dt>HTML</dt>
          <dd>{report.htmlStatus === 'ready' ? '已保存' : '缺失'}</dd>
        </div>
        <div>
          <dt>PNG 长图</dt>
          <dd>{report.pngStatus === 'ready' ? '已保存' : '缺失'}</dd>
        </div>
        {report.imageSize && (
          <div>
            <dt>图片尺寸</dt>
            <dd>
              {report.imageSize.width} x {report.imageSize.height}
            </dd>
          </div>
        )}
      </dl>
      {(report.pngPath || report.htmlPath) && (
        <Button variant="outline" size="sm" onClick={() => void handleReveal()}>
          打开文件夹
        </Button>
      )}
      {status && <p>{status}</p>}
    </section>
  )
}
