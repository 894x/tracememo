import { useCallback, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from './alert-dialog'
import { Button } from './button'
import { AlertTriangle, Info } from './icons'
import { ConfirmationContext, type ConfirmationOptions } from './useConfirmation'

export function ConfirmationProvider({ children }: { children: ReactNode }): ReactElement {
  const [options, setOptions] = useState<ConfirmationOptions | null>(null)
  const [open, setOpen] = useState(false)
  const settle = useRef<((accepted: boolean) => void) | null>(null)
  const trigger = useRef<HTMLElement | null>(null)

  const request = useCallback(
    (next: ConfirmationOptions, signal: AbortSignal): Promise<boolean> => {
      if (settle.current || signal.aborted) return Promise.resolve(false)
      trigger.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null
      setOptions(next)
      setOpen(true)
      return new Promise((resolve) => {
        const cancel = (): void => settle.current?.(false)
        settle.current = (accepted) => {
          signal.removeEventListener('abort', cancel)
          settle.current = null
          setOpen(false)
          resolve(accepted)
        }
        signal.addEventListener('abort', cancel, { once: true })
      })
    },
    []
  )

  useEffect(() => () => settle.current?.(false), [])

  return (
    <ConfirmationContext.Provider value={request}>
      {children}
      <AlertDialog open={open} onOpenChange={(next) => !next && settle.current?.(false)}>
        <AlertDialogContent
          className="max-w-sm gap-4 p-4"
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (trigger.current?.isConnected) trigger.current.focus({ preventScroll: true })
            trigger.current = null
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              {options?.destructive ? <AlertTriangle size={18} /> : <Info size={18} />}
              {options?.title}
            </AlertDialogTitle>
            <AlertDialogDescription className="whitespace-pre-line text-[13px] leading-5 [overflow-wrap:anywhere]">
              {options?.description}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <Button
              variant={options?.destructive ? 'destructive' : 'default'}
              onClick={() => settle.current?.(true)}
            >
              {options?.action}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ConfirmationContext.Provider>
  )
}
