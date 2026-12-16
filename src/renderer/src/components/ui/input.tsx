import * as React from 'react'
import { cn } from '../../lib/cn'

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  /** Wrap long, non-sensitive controlled text at rest. Editing stays single-line. */
  showOverflow?: boolean
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = 'text', showOverflow, ...props }, ref) => {
    const input = (
      <input
        ref={ref}
        type={type}
        className={cn(
          'flex h-control-form min-w-0 w-full rounded-md border-0 bg-secondary px-3 py-1 text-sm text-foreground transition-colors duration-fast ease-tm-standard placeholder:text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[invalid=true]:bg-destructive/10 aria-[invalid=true]:text-destructive disabled:cursor-not-allowed disabled:bg-disabled-surface disabled:text-disabled-foreground disabled:opacity-100 disabled:placeholder:text-disabled-foreground',
          className
        )}
        {...props}
      />
    )
    if (!showOverflow || type !== 'text' || typeof props.value !== 'string') return input

    return (
      <span className="tm-readable-field">
        {input}
        <span aria-hidden="true" data-display-value={props.value} />
      </span>
    )
  }
)
Input.displayName = 'Input'
