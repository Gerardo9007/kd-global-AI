'use client'

import { cn } from '@/lib/utils'

interface ThresholdConfig {
  warn_min?: number
  warn_max?: number
  crit_min?: number
  crit_max?: number
}

interface ProcessGaugeProps {
  metricType: 'temperature' | 'pressure' | 'current'
  value: number
  thresholds?: ThresholdConfig
  unit?: string
  size?: 'sm' | 'md'
  className?: string
}

const METRIC_LABELS: Record<string, string> = {
  temperature: '온도',
  pressure: '압력',
  current: '전류',
}

const METRIC_ICONS: Record<string, string> = {
  temperature: '🌡',
  pressure: '🔥',
  current: '⚡',
}

const DEFAULT_UNITS: Record<string, string> = {
  temperature: '°C',
  pressure: 'bar',
  current: 'A',
}

type GaugeLevel = 'critical' | 'warning' | 'normal' | 'neutral'

function getLevel(value: number, thresholds?: ThresholdConfig): GaugeLevel {
  if (!thresholds) return 'neutral'
  const { crit_min, crit_max, warn_min, warn_max } = thresholds
  if ((crit_max !== undefined && value > crit_max) || (crit_min !== undefined && value < crit_min)) {
    return 'critical'
  }
  if ((warn_max !== undefined && value > warn_max) || (warn_min !== undefined && value < warn_min)) {
    return 'warning'
  }
  return 'normal'
}

const LEVEL_STYLES: Record<GaugeLevel, { text: string; bg: string; border: string }> = {
  critical: { text: 'text-red-600',   bg: 'bg-red-50',    border: 'border-red-300' },
  warning:  { text: 'text-amber-600', bg: 'bg-amber-50',  border: 'border-amber-300' },
  normal:   { text: 'text-green-600', bg: 'bg-green-50',  border: 'border-green-200' },
  neutral:  { text: 'text-gray-700',  bg: 'bg-card',      border: 'border-border' },
}

export function ProcessGauge({ metricType, value, thresholds, unit, size = 'md', className }: ProcessGaugeProps) {
  const level = getLevel(value, thresholds)
  const styles = LEVEL_STYLES[level]
  const displayUnit = unit ?? DEFAULT_UNITS[metricType] ?? ''
  const isSmall = size === 'sm'

  return (
    <div
      className={cn(
        'rounded-lg border p-3 flex flex-col items-center gap-1 transition-colors duration-300',
        styles.bg,
        styles.border,
        isSmall ? 'min-w-[80px]' : 'min-w-[100px]',
        className
      )}
    >
      <div className="flex items-center gap-1">
        <span className={isSmall ? 'text-sm' : 'text-base'} aria-hidden="true">
          {METRIC_ICONS[metricType]}
        </span>
        <span className={cn('font-medium text-muted-foreground', isSmall ? 'text-xs' : 'text-sm')}>
          {METRIC_LABELS[metricType]}
        </span>
      </div>

      <div className="flex items-baseline gap-0.5">
        <span
          className={cn(
            'font-bold tabular-nums transition-all duration-300',
            isSmall ? 'text-lg' : 'text-2xl',
            styles.text
          )}
        >
          {value.toFixed(1)}
        </span>
        <span className={cn('text-muted-foreground', isSmall ? 'text-xs' : 'text-sm')}>
          {displayUnit}
        </span>
      </div>

      {level === 'critical' && (
        <p className={cn('font-medium text-red-600', isSmall ? 'text-[10px]' : 'text-xs')}>
          ⚠ 임계값 초과
        </p>
      )}
      {level === 'warning' && (
        <p className={cn('font-medium text-amber-600', isSmall ? 'text-[10px]' : 'text-xs')}>
          ⚠ 주의
        </p>
      )}
    </div>
  )
}
