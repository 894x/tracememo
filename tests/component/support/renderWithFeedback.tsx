import { render, type RenderResult } from '@testing-library/react'
import type { ReactElement } from 'react'
import { ConfirmationProvider } from '../../../src/renderer/src/components/ui/confirmation'
import { ToastProvider } from '../../../src/renderer/src/components/ui/toast'

export function renderWithFeedback(ui: ReactElement): RenderResult {
  return render(ui, {
    wrapper: ({ children }) => (
      <ToastProvider>
        <ConfirmationProvider>{children}</ConfirmationProvider>
      </ToastProvider>
    )
  })
}
