'use client'
import { cn } from '@/lib/utils'

interface TargetActualBarProps {
  label: string
  actual: number
  target: number
  unit?: string
  inverse?: boolean
  className?: string
}

export function TargetActualBar({
  label, actual, target, unit = '%', inverse = false, className,
}: TargetActualBarProps) {
  const achievement = inverse
    ? target > 0 ? Math.min(100, (target / Math.max(actual, 0.01)) * 100) : 0
    : target > 0 ? Math.min(100, (actual / target) * 100) : 0

  const barColor =
    achievement >= 90 ? 'bg-green-500'
    : achievement >= 70 ? 'bg-amber-500'
    : 'bg-red-500'

  const badge =
    achievement >= 90 ? 'bg-green-100 text-green-700'
    : achievement >= 70 ? 'bg-amber-100 text-amber-700'
    : 'bg-red-100 text-red-700'

  // Use 130% of target as scale max so the bar doesn't overflow at 100%
  const scale = target * 1.3

  return (
    <div className={cn('space-y-1', className)}>
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium text-gray-700">{label}</span>
        <span className={cn('px-2 py-0.5 rounded-full text-xs font-semibold', badge)}>
          {achievement.toFixed(1)}% 달성
        </span>
      </div>
      <div className="relative h-4 bg-gray-200 rounded-full overflow-hidden">
        {/* target marker */}
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-gray-500 z-10"
          style={{ left: `${Math.min(100, (target / scale) * 100)}%` }}
        />
        {/* actual bar */}
        <div
          className={cn('h-full rounded-full transition-all duration-500', barColor)}
          style={{ width: `${Math.min(100, (actual / scale) * 100)}%` }}
        />
      </div>
      <div className="flex justify-between text-xs text-gray-500">
        <span>실적: {actual.toLocaleString()}{unit}</span>
        <span>목표: {target.toLocaleString()}{unit}</span>
      </div>
    </div>
  )
}
