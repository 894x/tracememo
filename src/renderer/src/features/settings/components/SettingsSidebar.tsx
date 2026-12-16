import { ScrollArea } from '../../../components/ui/scroll-area'
import {
  Search,
  Database,
  KeyRound,
  ImageUp,
  Send,
  ClipboardList,
  CloudDownload,
  Headset,
  Activity,
  Cpu,
  Layers,
  Trash2,
  Monitor,
  SlidersHorizontal,
  Info
} from '../../../components/ui/icons'
import { useMemo, useState } from 'react'
import { Button, Input } from '../../../components/ui'
import { SETTINGS_NAVIGATION } from '../model/settingsNavigation'
import type { SettingsCategoryId } from '../model/types'

const categoryIcons: Partial<Record<SettingsCategoryId, typeof Search>> = {
  'account-database': Database,
  'database-key': KeyRound,
  'image-key': ImageUp,
  'wechat-send': Send,
  'wechat-action-logs': ClipboardList,
  'auto-download-original-image': CloudDownload,
  'voice-recognition': Headset,
  'text-to-speech': Activity,
  'ai-model': Cpu,
  'local-index': Layers,
  'cache-cleanup': Trash2,
  appearance: Monitor,
  advanced: SlidersHorizontal,
  about: Info
}

export function SettingsSidebar({
  selectedId,
  onSelect
}: {
  selectedId: SettingsCategoryId
  onSelect: (id: SettingsCategoryId) => void
}): React.ReactElement {
  const [keyword, setKeyword] = useState('')
  const groups = useMemo(
    () =>
      SETTINGS_NAVIGATION.map((group) => ({
        ...group,
        items: group.items.filter((item) => item.label.includes(keyword.trim()))
      })).filter((group) => group.items.length),
    [keyword]
  )
  return (
    <aside className="settings-sidebar">
      <header>
        <h1>设置</h1>
        <p>管理账号、数据连接和本地能力</p>
        <label className="settings-search">
          <Search size={16} />
          <Input
            className="settings-search-input"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            aria-label="搜索设置"
            placeholder="搜索设置"
          />
        </label>
      </header>
      <ScrollArea className="min-h-0 flex-1" viewportProps={{ className: 'settings-sidebar-list' }}>
        {groups.length === 0 && (
          <p className="px-2 text-xs text-muted-foreground">没有匹配的设置</p>
        )}
        {groups.map((group) => (
          <section key={group.label}>
            <h2>{group.label}</h2>
            {group.items.map((item) => {
              const Icon = categoryIcons[item.id]
              return (
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  key={item.id}
                  aria-current={selectedId === item.id ? 'page' : undefined}
                  className={selectedId === item.id ? 'active' : ''}
                  onClick={() => onSelect(item.id)}
                >
                  {Icon && <Icon size={16} />} {item.label}
                </Button>
              )
            })}
          </section>
        ))}
      </ScrollArea>
    </aside>
  )
}
