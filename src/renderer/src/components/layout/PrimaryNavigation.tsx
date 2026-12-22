import { groupExitMonitoring } from '../../../../shared/desktop-features'
import React from 'react'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger
} from '../ui'
import {
  Messages,
  WalletCards,
  Send,
  Search,
  FileText,
  Users,
  Bolt,
  Boxes,
  Robot,
  Download,
  Terminal,
  Settings,
  Sparkles,
  Bell,
  ImageUp,
  Compass,
  Ellipsis
} from '../ui/icons'
import { AppPage, PRIMARY_NAV_ITEMS } from './navigation'
import type { GroupExitMonitorState } from '../../../../shared/group-exit-monitor'
import type { ExtensionNavigationIcon } from '../../../../shared/extensions/manifest'
import type {
  ExtensionNotificationSummary,
  PinnedExtensionNavItem
} from '../../../../shared/extensions/types'

interface PrimaryNavigationProps {
  activePage: AppPage
  onPageChange: (page: AppPage) => void
  /** 可选外部注入（便于测试）；省略时自动从宿主加载并订阅变更。 */
  pinnedExtensions?: PinnedExtensionNavItem[]
  /** 可选外部注入（便于测试）；省略时自动从宿主加载扩展通知汇总。 */
  notificationSummary?: ExtensionNotificationSummary
  activePinnedExtensionId?: string | null
  onOpenPinnedExtension?: (item: PinnedExtensionNavItem) => void
}

const pageIcons = {
  desk: Compass,
  archive: Messages,
  channels: WalletCards,
  promotion: Send,
  search: Search,
  report: FileText,
  'exit-monitor': Users,
  automation: Bolt,
  extensions: Boxes,
  'agent-hub': Robot,
  export: Download,
  api: Terminal,
  settings: Settings
} satisfies Record<AppPage, typeof Messages>

const extensionIcons = {
  spark: Sparkles,
  bot: Robot,
  digest: FileText,
  bell: Bell,
  media: ImageUp,
  compass: Compass,
  message: Messages,
  puzzle: Boxes
} satisfies Record<ExtensionNavigationIcon, typeof Messages>

function ExtensionNavIcon({ icon }: { icon: ExtensionNavigationIcon }): React.ReactElement {
  const Icon = extensionIcons[icon] ?? Boxes
  return <Icon size={18} />
}

/** 发送能力探活间隔：轮询只为点亮导航红点，低频足够。 */
const SEND_CAPABILITY_POLL_MS = 30 * 60 * 1000
const formatUnreadCount = (count: number): string => (count > 99 ? '99+' : String(count))

export function PrimaryNavigation({
  activePage,
  onPageChange,
  pinnedExtensions: pinnedOverride,
  notificationSummary: notificationOverride,
  activePinnedExtensionId,
  onOpenPinnedExtension
}: PrimaryNavigationProps): React.ReactElement {
  const [unreadExitCount, setUnreadExitCount] = React.useState(0)
  const [sendUnavailable, setSendUnavailable] = React.useState(false)
  const [loadedPinned, setLoadedPinned] = React.useState<PinnedExtensionNavItem[]>([])
  const [loadedSummary, setLoadedSummary] = React.useState<ExtensionNotificationSummary>({
    totalUnread: 0,
    unpinnedUnread: 0,
    unreadByExtension: {}
  })

  const pinnedExtensions = pinnedOverride ?? loadedPinned
  const notificationSummary = notificationOverride ?? loadedSummary

  React.useEffect(() => {
    if (pinnedOverride && notificationOverride) return
    const api = typeof window !== 'undefined' ? window.api : undefined
    if (!api) return
    let disposed = false
    const refreshExtensionNavState = (): void => {
      if (!pinnedOverride && typeof api.listPinnedExtensionNav === 'function') {
        void api
          .listPinnedExtensionNav()
          .then((items) => {
            if (!disposed && Array.isArray(items)) setLoadedPinned(items)
          })
          .catch(() => undefined)
      }
      if (!notificationOverride && typeof api.getExtensionNotificationSummary === 'function') {
        void api
          .getExtensionNotificationSummary()
          .then((summary) => {
            if (!disposed && summary) setLoadedSummary(summary)
          })
          .catch(() => undefined)
      }
    }
    refreshExtensionNavState()
    const unsubscribe =
      typeof api.onExtensionChanged === 'function'
        ? api.onExtensionChanged(() => refreshExtensionNavState())
        : null
    return () => {
      disposed = true
      unsubscribe?.()
    }
  }, [pinnedOverride, notificationOverride])

  React.useEffect(() => {
    const api = typeof window !== 'undefined' ? window.api : undefined
    if (!api || typeof api.getPersonalWechatSendCapability !== 'function') return
    let disposed = false
    const checkSendCapability = (): void => {
      void api
        .getPersonalWechatSendCapability()
        .then((cap) => {
          if (!disposed) setSendUnavailable(Boolean(cap && cap.ready === false))
        })
        .catch(() => undefined)
    }
    checkSendCapability()
    const timer = window.setInterval(checkSendCapability, SEND_CAPABILITY_POLL_MS)
    const onVisibilityChange = (): void => {
      if (!document.hidden) checkSendCapability()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      disposed = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [activePage])

  React.useEffect(() => {
    const api = typeof window !== 'undefined' ? window.api : undefined
    if (!groupExitMonitoring || !api || typeof api.getGroupExitMonitorState !== 'function') return
    let disposed = false
    const update = (state: GroupExitMonitorState): void => {
      if (disposed) return
      setUnreadExitCount(activePage === 'exit-monitor' ? 0 : state.unreadCount)
    }
    void api
      .getGroupExitMonitorState()
      .then(update)
      .catch(() => undefined)
    const unsubscribe =
      typeof api.onGroupExitMonitorState === 'function' ? api.onGroupExitMonitorState(update) : null
    return () => {
      disposed = true
      unsubscribe?.()
    }
  }, [activePage])

  React.useEffect(() => {
    if (!groupExitMonitoring || activePage !== 'exit-monitor') return
    const api = typeof window !== 'undefined' ? window.api : undefined
    if (!api || typeof api.markGroupExitMonitorRead !== 'function') return
    setUnreadExitCount(0)
    void api.markGroupExitMonitorRead().catch(() => undefined)
  }, [activePage])

  const pages = React.useRef<HTMLDivElement>(null)
  const previousPage = React.useRef<AppPage | null>(null)
  const narrow = useMediaQuery('(max-width: 1100px)')
  const [hidden, setHidden] = React.useState<string[]>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('tracememo.hiddenPages') || '[]')
      return Array.isArray(stored) ? stored : []
    } catch {
      return []
    }
  })
  const secondary = PRIMARY_NAV_ITEMS.filter(
    (item) => !['settings', 'desk', 'archive', 'channels', 'promotion'].includes(item.id)
  )
  const togglePage = (id: string): void => {
    const next = hidden.includes(id) ? hidden.filter((k) => k !== id) : [...hidden, id]
    setHidden(next)
    localStorage.setItem('tracememo.hiddenPages', JSON.stringify(next))
  }
  const [start, startAt] = React.useState(() => {
    try {
      return localStorage.getItem('tracememo.startPage') || 'archive'
    } catch {
      return 'archive'
    }
  })
  const pinLimit = narrow ? 2 : 4
  const visiblePins =
    pinnedExtensions.length > pinLimit ? pinnedExtensions.slice(0, pinLimit - 1) : pinnedExtensions
  const morePins = pinnedExtensions.slice(visiblePins.length)
  const moreUnread = morePins.reduce(
    (total, item) => total + (notificationSummary.unreadByExtension[item.extensionId] ?? 0),
    0
  )
  const moreActive = morePins.some((item) => item.extensionId === activePinnedExtensionId)

  React.useLayoutEffect(() => {
    const strip = pages.current
    if (!strip) return
    const revealCurrent = (): void => {
      strip
        .querySelector<HTMLElement>('[aria-current="page"]')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
    revealCurrent()

    // Move only the selected tab's backdrop. Labels and hit targets stay still.
    const from = previousPage.current
    previousPage.current = activePinnedExtensionId ? null : activePage
    const leaf = strip.querySelector<HTMLElement>('.primary-nav-leaf')
    const previous = strip.querySelector<HTMLElement>(`[data-destination="${from}"]`)
    if (
      from !== activePage &&
      previous &&
      leaf?.animate &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      const before = previous.getBoundingClientRect()
      const after = leaf.getBoundingClientRect()
      const dx = before.left + before.width / 2 - after.left - after.width / 2
      if (after.width > 0) {
        leaf.animate(
          [
            { transform: `translateX(${dx}px) scaleX(${before.width / after.width})` },
            { transform: `translateX(${dx * 0.38}px) scaleX(1.07) scaleY(0.94)`, offset: 0.48 },
            { transform: 'none' }
          ],
          { duration: 220, easing: 'cubic-bezier(.28,.75,.27,1)' }
        )
      }
    }
    const observer = new ResizeObserver(revealCurrent)
    observer.observe(strip)
    return () => observer.disconnect()
  }, [activePage, activePinnedExtensionId])

  const pinBadge = (unread: number): React.ReactNode =>
    unread > 0 && (
      <span
        className="primary-nav-badge primary-nav-badge-notification"
        data-badge-kind="pinned-unread"
        data-overflow={unread > 99 || undefined}
        data-wide={unread > 9 || undefined}
      >
        {formatUnreadCount(unread)}
      </span>
    )

  const renderBuiltInItem = (item: (typeof PRIMARY_NAV_ITEMS)[number]): React.ReactElement => {
    const Icon = pageIcons[item.id]
    const selected = !activePinnedExtensionId && activePage === item.id
    const unpinnedUnread = item.id === 'extensions' ? notificationSummary.unpinnedUnread : 0
    const titleParts = [item.label]
    if (item.id === 'exit-monitor' && unreadExitCount > 0)
      titleParts.push(`${unreadExitCount} 条未读通知`)
    if (item.id === 'extensions' && sendUnavailable) titleParts.push('当前暂无发送能力')
    if (unpinnedUnread > 0) titleParts.push(`${unpinnedUnread} 条未读扩展通知`)
    return (
      <Button
        variant="ghost"
        size={item.id === 'settings' ? 'icon' : 'sm'}
        data-destination={item.id}
        key={item.id}
        type="button"
        className="primary-nav-item"
        aria-current={selected ? 'page' : undefined}
        onClick={() => onPageChange(item.id)}
        aria-label={item.label}
        aria-description={titleParts.slice(1).join(' · ') || undefined}
        title={titleParts.join(' · ')}
      >
        {selected && item.id !== 'settings' && <span aria-hidden className="primary-nav-leaf" />}
        <span className="primary-nav-mark" aria-hidden>
          <Icon />
        </span>
        <span className="primary-nav-label">{item.label}</span>
        {(item.id === 'exit-monitor' && unreadExitCount > 0) ||
        (item.id === 'extensions' && (sendUnavailable || unpinnedUnread > 0)) ? (
          <span className="primary-nav-item-badges">
            {item.id === 'exit-monitor' && unreadExitCount > 0 && (
              <span
                className="primary-nav-badge"
                data-overflow={unreadExitCount > 99 || undefined}
                data-wide={unreadExitCount > 9 || undefined}
              >
                {formatUnreadCount(unreadExitCount)}
              </span>
            )}
            {item.id === 'extensions' && sendUnavailable && (
              <span
                className="primary-nav-badge primary-nav-badge-warn"
                data-badge-kind="send-warning"
                title="当前暂无发送能力"
              >
                !
              </span>
            )}
            {unpinnedUnread > 0 && (
              <span
                className="primary-nav-badge primary-nav-badge-notification"
                data-badge-kind="extension-unread"
                data-overflow={unpinnedUnread > 99 || undefined}
                data-wide={unpinnedUnread > 9 || undefined}
                title={`未固定扩展有 ${unpinnedUnread} 条未读通知`}
              >
                {formatUnreadCount(unpinnedUnread)}
              </span>
            )}
          </span>
        ) : null}
      </Button>
    )
  }

  return (
    <nav className="primary-navigation" aria-label="一级导航">
      <div ref={pages} className="primary-nav-pages">
        {PRIMARY_NAV_ITEMS.filter(
          (item) => item.id !== 'settings' && (!hidden.includes(item.id) || activePage === item.id)
        ).map(renderBuiltInItem)}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              title="更多与自定义导航"
              aria-label="更多与自定义导航"
            >
              <Ellipsis size={16} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-48 max-h-[82vh] overflow-auto">
            <div className="px-2 py-1 text-xs text-muted-foreground">启动后打开</div>
            {PRIMARY_NAV_ITEMS.filter((i) =>
              ['archive', 'desk', 'channels', 'promotion'].includes(i.id)
            ).map((i) => (
              <DropdownMenuItem
                key={i.id}
                onSelect={() => {
                  localStorage.setItem('tracememo.startPage', i.id)
                  startAt(i.id)
                }}
              >
                {i.id === start ? '✓ ' : ''}
                {i.label}
              </DropdownMenuItem>
            ))}
            {secondary
              .filter((item) => hidden.includes(item.id))
              .map((item) => (
                <DropdownMenuItem key={item.id} onSelect={() => onPageChange(item.id)}>
                  {item.label}
                </DropdownMenuItem>
              ))}
            <div className="px-2 py-1 text-xs text-muted-foreground">
              自定义顶栏 · 点击固定或收起
            </div>
            {secondary.map((item) => (
              <DropdownMenuItem
                key={item.id}
                onSelect={(e) => {
                  e.preventDefault()
                  togglePage(item.id)
                }}
              >
                {hidden.includes(item.id) ? '＋ 固定' : '✓ 已固定'} {item.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="app-header-spacer" aria-hidden />
      <div className="primary-nav-tools">
        <TooltipProvider delayDuration={350}>
          {visiblePins.map((item) => {
            const unread = notificationSummary.unreadByExtension[item.extensionId] ?? 0
            const isActive = activePinnedExtensionId === item.extensionId
            const label = unread > 0 ? `${item.label}，${unread} 条未读通知` : item.label
            return (
              <Tooltip key={item.extensionId}>
                <TooltipTrigger asChild>
                  <Button
                    size="icon"
                    variant="ghost"
                    data-pinned-extension-id={item.extensionId}
                    aria-current={isActive ? 'page' : undefined}
                    className="primary-nav-item primary-nav-item-pinned"
                    onClick={() => onOpenPinnedExtension?.(item)}
                    aria-label={label}
                  >
                    <ExtensionNavIcon icon={item.icon} />
                    <span className="sr-only">{item.label}</span>
                    {pinBadge(unread)}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">{label}</TooltipContent>
              </Tooltip>
            )
          })}
        </TooltipProvider>
        {morePins.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="primary-nav-item primary-nav-more"
                aria-current={moreActive ? 'page' : undefined}
                aria-label={moreUnread ? `更多固定扩展，${moreUnread} 条未读通知` : '更多固定扩展'}
                title="更多固定扩展"
              >
                <Ellipsis />
                {pinBadge(moreUnread)}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-w-72">
              {morePins.map((item) => {
                const unread = notificationSummary.unreadByExtension[item.extensionId] ?? 0
                return (
                  <DropdownMenuItem
                    key={item.extensionId}
                    data-pinned-extension-id={item.extensionId}
                    className="gap-2 aria-[current=page]:bg-accent"
                    aria-current={activePinnedExtensionId === item.extensionId ? 'page' : undefined}
                    onSelect={() => onOpenPinnedExtension?.(item)}
                  >
                    <ExtensionNavIcon icon={item.icon} />
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{item.label}</span>
                    {pinBadge(unread)}
                  </DropdownMenuItem>
                )
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {PRIMARY_NAV_ITEMS.filter((item) => item.id === 'settings').map(renderBuiltInItem)}
      </div>
    </nav>
  )
}
