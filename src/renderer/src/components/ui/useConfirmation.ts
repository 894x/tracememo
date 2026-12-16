import { createContext, useCallback, useContext, useEffect, useRef } from 'react'

export interface ConfirmationOptions {
  title: string
  description: string
  action: string
  destructive?: boolean
}

export type ConfirmAction = (options: ConfirmationOptions) => Promise<boolean>
type RequestConfirmation = (options: ConfirmationOptions, signal: AbortSignal) => Promise<boolean>

export const ConfirmationContext = createContext<RequestConfirmation | null>(null)

export function useConfirmation(): ConfirmAction {
  const request = useContext(ConfirmationContext)
  const pending = useRef<AbortController | null>(null)
  // Switching accounts or leaving the initiating workspace cancels a pending decision.
  useEffect(() => () => pending.current?.abort(), [])
  if (!request) throw new Error('useConfirmation requires a ConfirmationProvider')
  return useCallback(
    async (options: ConfirmationOptions): Promise<boolean> => {
      if (pending.current) return false
      const controller = new AbortController()
      pending.current = controller
      try {
        return await request(options, controller.signal)
      } finally {
        pending.current = null
      }
    },
    [request]
  )
}
