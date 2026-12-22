import { groupExitMonitoring } from '../../../../shared/desktop-features'
export type AppPage =
  | 'desk'
  | 'archive'
  | 'channels'
  | 'promotion'
  | 'search'
  | 'report'
  | 'exit-monitor'
  | 'automation'
  | 'agent-hub'
  | 'extensions'
  | 'export'
  | 'api'
  | 'settings'

export interface NavigationItem {
  id: AppPage
  label: string
}

export const PRIMARY_NAV_ITEMS: NavigationItem[] = [
  { id: 'desk', label: '工作台' },
  { id: 'archive', label: '档案' },
  { id: 'channels', label: '渠道' },
  { id: 'promotion', label: '推广' },
  { id: 'search', label: '问问微信' },
  { id: 'report', label: '日报' },
  ...(groupExitMonitoring ? [{ id: 'exit-monitor' as const, label: '退群监控' }] : []),
  { id: 'automation', label: '自动化' },
  { id: 'extensions', label: '扩展' },
  { id: 'agent-hub', label: 'Agent' },
  { id: 'export', label: '导出' },
  { id: 'api', label: 'API' },
  { id: 'settings', label: '设置' }
]
