import { useEffect, useMemo, useRef, type ReactElement, type ReactNode } from 'react'
import { Popover, PopoverAnchor, PopoverContent } from './ui/popover'

interface MediaMenuProps {
  label: string
  position: { x: number; y: number }
  onClose: () => void
  children: ReactNode
}

export function MediaContextMenu({
  label,
  position,
  onClose,
  children
}: MediaMenuProps): ReactElement {
  const menu = useRef<HTMLDivElement>(null)
  const previous = useRef<HTMLElement | null>(null)
  const { x, y } = position
  const anchor = useMemo(
    () => ({
      current: { getBoundingClientRect: () => new DOMRect(x, y, 0, 0) }
    }),
    [x, y]
  )

  useEffect(() => {
    const dismiss = (event: Event): void => {
      if (event.target instanceof Node && menu.current?.contains(event.target)) return
      onClose()
    }
    document.addEventListener('scroll', dismiss, true)
    window.addEventListener('resize', dismiss)
    return () => {
      document.removeEventListener('scroll', dismiss, true)
      window.removeEventListener('resize', dismiss)
    }
  }, [onClose])

  return (
    <Popover
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <PopoverAnchor virtualRef={anchor} />
      <PopoverContent
        ref={menu}
        role="menu"
        aria-label={label}
        align="start"
        sideOffset={3}
        collisionPadding={8}
        className="media-context-menu"
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          previous.current =
            document.activeElement instanceof HTMLElement ? document.activeElement : null
          menu.current
            ?.querySelector<HTMLButtonElement>('button:enabled')
            ?.focus({ preventScroll: true })
        }}
        onInteractOutside={() => {
          previous.current = null
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          previous.current?.focus({ preventScroll: true })
        }}
        onContextMenu={(event) => event.preventDefault()}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
          event.preventDefault()
          event.stopPropagation()
          const items = Array.from(event.currentTarget.querySelectorAll('button:enabled'))
          const index = items.findIndex((item) => item === document.activeElement)
          const next =
            event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? items.length - 1
                : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
          if (items[next] instanceof HTMLElement) items[next].focus()
        }}
      >
        {children}
      </PopoverContent>
    </Popover>
  )
}
