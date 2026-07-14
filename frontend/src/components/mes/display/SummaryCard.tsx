import { cn } from '@/lib/utils'
import type { StatusType } from '@/types/mes'

interface Delta {
  value: number
  label: string
}

interface SummaryCardProps {
  title: string
  value: string | number
  unit?: string
  status: StatusType
  delta?: Delta
  icon?: React.ReactNode
  onClick?: () => void
  className?: string
}

const BORDER_COLORS: Record<StatusType, string> = {
  normal:   'border-l-[var(--color-mes-normal)]',
  warning:  'border-l-[var(--color-mes-warning)]',
  critical: 'border-l-[var(--color-mes-critical)]',
  info:     'border-l-[var(--color-mes-info)]',
  approved: 'border-l-green-500',
  pending:  'border-l-gray-400',
}

export function SummaryCard({ title, value, unit, status, delta, icon, onClick, className }: SummaryCardProps) {
  const isPositiveDelta = delta && delta.value > 0
  const isNeutralDelta = delta && delta.value === 0

  return (
    <div
      className={cn(
        'rounded-lg border bg-card p-5 border-l-4 shadow-sm',
        BORDER_COLORS[status],
        onClick && 'cursor-pointer hover:shadow-md transition-shadow',
        className
      )}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
    >
      <div className="flex items-start justify-between mb-2">
        <p className="text-sm text-muted-foreground font-medium">{title}</p>
        {icon && <span className="text-xl opacity-70">{icon}</span>}
      </div>

      <div className="flex items-baseline gap-1">
        <span className="text-2xl font-bold text-foreground">
          {typeof value === 'number' ? value.toLocaleString('ko-KR') : value}
        </span>
        {unit && <span className="text-sm text-muted-foreground">{unit}</span>}
      </div>

      {delta && (
        <p className={cn(
          'text-xs mt-1.5 font-medium',
          isNeutralDelta ? 'text-muted-foreground' : isPositiveDelta ? 'text-mes-normal' : 'text-mes-critical'
        )}>
          {isPositiveDelta ? '▲' : delta.value < 0 ? '▼' : '—'}{' '}
          {Math.abs(delta.value).toLocaleString('ko-KR')} {delta.label}
        </p>
      )}
    </div>
  )
}
