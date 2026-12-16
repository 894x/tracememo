import { cn } from '../../lib/cn'

export function Spinner({
  className,
  label = '加载中'
}: {
  className?: string
  label?: string
}): React.ReactElement {
  return (
    <span
      role="status"
      aria-label={label}
      className={cn('tm-spinner inline-block h-4 w-4 animate-spin rounded-full', className)}
    />
  )
}
