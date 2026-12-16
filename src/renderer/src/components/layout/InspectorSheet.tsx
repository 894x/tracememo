import * as Dialog from '@radix-ui/react-dialog'
import type { ReactElement, ReactNode } from 'react'
import { Button, DialogOverlay } from '../ui'
import { SlidersHorizontal, X } from '../ui/icons'

export function InspectorSheet({
  label,
  children,
  onDismiss
}: {
  label: string
  children: ReactNode
  onDismiss?: () => void
}): ReactElement {
  return (
    <Dialog.Root
      onOpenChange={(open) => {
        if (!open) onDismiss?.()
      }}
    >
      <Dialog.Trigger asChild>
        <Button size="sm" variant="secondary">
          <SlidersHorizontal size={16} />
          {label}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <DialogOverlay />
        <Dialog.Content className="inspector-sheet" aria-describedby={undefined}>
          <Dialog.Title className="sr-only">{label}</Dialog.Title>
          <Dialog.Close asChild>
            <Button
              size="icon"
              variant="ghost"
              aria-label={`关闭${label}`}
              className="absolute right-2 top-2 z-10"
            >
              <X size={16} />
            </Button>
          </Dialog.Close>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
