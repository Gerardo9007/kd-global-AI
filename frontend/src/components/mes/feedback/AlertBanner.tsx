import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface AlertBannerAction {
  label: string
  onClick: () => void
  variant?: 'default' | 'destructive'
}

interface AlertBannerProps {
  message: string
  detail?: string
  timestamp?: string
  actions?: AlertBannerAction[]
  onDismiss?: () => void
  className?: string
}

export function AlertBanner({ message, detail, timestamp, actions, onDismiss, className }: AlertBannerProps) {
  return (
    <div
      className={cn(
        'flex items-center gap-3 px-4 py-3 rounded-md mb-4 text-sm',
        'bg-red-50 border border-red-200 border-l-4 border-l-red-600',
        'dark:bg-red-950/30 dark:border-red-800 dark:border-l-red-500',
        className
      )}
    >
      <span className="text-red-600 dark:text-red-400 text-lg shrink-0" aria-hidden="true">🔴</span>

      <div className="flex-1 min-w-0">
        <p className="font-medium text-red-800 dark:text-red-300">{message}</p>
        {detail && <p className="text-red-600/80 dark:text-red-400/80 text-xs mt-0.5">{detail}</p>}
      </div>

      {timestamp && (
        <span className="text-red-500/70 text-xs shrink-0">{timestamp}</span>
      )}

      {actions && actions.length > 0 && (
        <div className="flex gap-2 shrink-0">
          {actions.map((action, i) => (
            <Button
              key={i}
              size="sm"
              variant={action.variant === 'destructive' ? 'destructive' : 'outline'}
              onClick={action.onClick}
              className="text-xs h-7"
            >
              {action.label}
            </Button>
          ))}
        </div>
      )}

      {onDismiss && (
        <button
          onClick={onDismiss}
          className="text-red-400 hover:text-red-600 transition-colors shrink-0"
          aria-label="닫기"
        >
          <X size={16} />
        </button>
      )}
    </div>
  )
}
