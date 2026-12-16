import { CheckCircle2, XCircle } from './ui/icons'
import { useToast } from './ui/toast'

export function useMediaNotice(): (message: string, variant: 'success' | 'destructive') => void {
  const { toast } = useToast()
  return (message, variant) => {
    const Icon = variant === 'success' ? CheckCircle2 : XCircle
    toast({
      variant,
      description: (
        <span className="flex items-start gap-2 [overflow-wrap:anywhere]">
          <Icon size={16} />
          {message}
        </span>
      )
    })
  }
}
