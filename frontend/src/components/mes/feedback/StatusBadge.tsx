import { cn } from '@/lib/utils'
import { STATUS_CONFIG, type StatusType } from '@/types/mes'

interface StatusBadgeProps {
  status: StatusType
  label?: string
  showIcon?: boolean
  size?: 'sm' | 'md'
  className?: string
}

const FALLBACK_STATUS_MAP: Record<string, StatusType> = {
  active: 'normal', inactive: 'pending', approved: 'approved',
  running: 'normal', stopped: 'pending', error: 'critical',
}

export function StatusBadge({ status, label, showIcon = true, size = 'md', className }: StatusBadgeProps) {
  const resolvedStatus: StatusType = STATUS_CONFIG[status] ? status : (FALLBACK_STATUS_MAP[status] ?? 'pending')
  const config = STATUS_CONFIG[resolvedStatus]
  const text = label ?? config.label

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border font-medium',
        size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs',
        config?.className,
        className
      )}
    >
      {showIcon && <span aria-hidden="true">{config.icon}</span>}
      <span>{text}</span>
    </span>
  )
}
