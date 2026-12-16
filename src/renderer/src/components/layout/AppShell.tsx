import { BookOpen, Moon, Sun, Monitor } from '../ui/icons'
import {
  Button,
  IconButton,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem
} from '../ui'
import React from 'react'
import { DesktopHeader } from './DesktopHeader'
import { AccountSummary } from '../account/AccountSummary'
import { PrimaryNavigation } from './PrimaryNavigation'
import { AppPage, PRIMARY_NAV_ITEMS } from './navigation'
import type { PinnedExtensionNavItem } from '../../../../shared/extensions/types'

interface SelfInfo {
  wxid: string
  nickname: string
  avatar?: string
  accountRoot: string
}

const themes = {
  system: { label: '跟随系统', Icon: Monitor },
  light: { label: '浅色', Icon: Sun },
  dark: { label: '深色', Icon: Moon }
}

type Theme = keyof typeof themes

interface AppShellProps {
  activePage: AppPage
  selfInfo: SelfInfo | null
  dbReady: boolean
  dbConnecting?: boolean
  onPageChange: (page: AppPage) => void
  activePinnedExtensionId?: string | null
  activePinnedExtensionTitle?: string
  onOpenPinnedExtension?: (item: PinnedExtensionNavItem) => void
  onOpenSettings: () => void
  onOpenGuide: () => void
  appearanceTheme?: Theme
  onThemeChange?: (theme: Theme) => Promise<void>
  compactMode?: boolean
  children: React.ReactNode
}

export function AppShell({
  activePage,
  selfInfo,
  dbReady,
  dbConnecting = false,
  onPageChange,
  activePinnedExtensionId,
  activePinnedExtensionTitle,
  onOpenPinnedExtension,
  onOpenSettings,
  onOpenGuide,
  appearanceTheme = 'system',
  onThemeChange,
  compactMode = false,
  children
}: AppShellProps): React.ReactElement {
  const [savingTheme, setSavingTheme] = React.useState(false)
  const ThemeIcon = themes[appearanceTheme].Icon

  const activeItem = PRIMARY_NAV_ITEMS.find((item) => item.id === activePage)

  return (
    <div
      className={`app-shell theme-${appearanceTheme} ${compactMode ? 'is-navigation-compact' : ''}`}
    >
      <DesktopHeader>
        <PrimaryNavigation
          activePage={activePage}
          onPageChange={onPageChange}
          activePinnedExtensionId={activePinnedExtensionId}
          onOpenPinnedExtension={onOpenPinnedExtension}
        />
        <div className="app-header-tools">
          <IconButton label="新手引导" tooltip="重新打开新手引导" onClick={onOpenGuide}>
            <BookOpen />
          </IconButton>
          {onThemeChange && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="icon"
                  variant="ghost"
                  className="app-theme-trigger"
                  aria-label={`显示主题，${themes[appearanceTheme].label}`}
                  title="显示主题"
                >
                  <ThemeIcon size={17} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="bottom" align="end" sideOffset={6}>
                <DropdownMenuRadioGroup
                  value={appearanceTheme}
                  onValueChange={(value) => {
                    if (savingTheme || value === appearanceTheme || !(value in themes)) return
                    setSavingTheme(true)
                    void onThemeChange(value as Theme).finally(() => setSavingTheme(false))
                  }}
                >
                  {(Object.keys(themes) as Theme[]).map((key) => {
                    const { Icon, label } = themes[key]
                    return (
                      <DropdownMenuRadioItem
                        key={key}
                        value={key}
                        disabled={savingTheme}
                        className="gap-2"
                      >
                        <Icon size={16} />
                        {label}
                      </DropdownMenuRadioItem>
                    )
                  })}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <AccountSummary
            selfInfo={selfInfo}
            dbReady={dbReady}
            dbConnecting={dbConnecting}
            compact
            onClick={onOpenSettings}
          />
        </div>
      </DesktopHeader>
      <main
        className="app-shell-main"
        aria-label={activePinnedExtensionTitle || activeItem?.label || '工作区'}
      >
        <div className="app-shell-content">{children}</div>
      </main>
    </div>
  )
}
