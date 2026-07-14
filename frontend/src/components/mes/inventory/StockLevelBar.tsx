import { cn } from '@/lib/utils'

interface StockLevelBarProps {
  current: number
  safety: number
  unit: string
  className?: string
}

export function StockLevelBar({ current, safety, unit, className }: StockLevelBarProps) {
  const ratio = safety > 0 ? current / safety : 99
  const pct = Math.min(ratio * 100, 100)

  const color =
    ratio >= 1.5 ? 'bg-green-500' :
    ratio >= 1.0 ? 'bg-amber-400' :
                   'bg-red-500'

  const label =
    ratio >= 1.5 ? 'text-green-700' :
    ratio >= 1.0 ? 'text-amber-700' :
                   'text-red-700'

  return (
    <div className={cn('space-y-1', className)}>
      <div className="flex items-center justify-between text-xs">
        <span className={cn('font-medium', label)}>
          {current.toLocaleString()}{unit}
        </span>
        <span className="text-muted-foreground">
          안전재고 {safety.toLocaleString()}{unit}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
        <div
          className={cn('h-full rounded-full transition-all', color)}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}
