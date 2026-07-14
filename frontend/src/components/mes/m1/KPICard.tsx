'use client'

import { cn } from '@/lib/utils'

export type KPIVariant = 'production' | 'quality' | 'equipment' | 'shipment'
export type KPIStatus  = 'normal' | 'warning' | 'critical'

export interface KPICardProps {
  variant:  KPIVariant
  value:    number | string
  unit:     string
  status:   KPIStatus
  trend:    number
  asOf?:    string
  onClick?: () => void
  loading?: boolean
}

const variantLabels: Record<KPIVariant, string> = {
  production: '생산현황',
  quality:    '불량률',
  equipment:  '설비가동률',
  shipment:   '출하현황',
}

const variantIcons: Record<KPIVariant, string> = {
  production: '🏭',
  quality:    '🔬',
  equipment:  '⚙️',
  shipment:   '🚚',
}

const statusBorderColors: Record<KPIStatus, string> = {
  normal:   'border-l-green-500',
  warning:  'border-l-yellow-500',
  critical: 'border-l-red-500',
}

const statusBadgeColors: Record<KPIStatus, string> = {
  normal:   'bg-green-100 text-green-700',
  warning:  'bg-yellow-100 text-yellow-700',
  critical: 'bg-red-100 text-red-700 animate-pulse',
}

const statusLabels: Record<KPIStatus, string> = {
  normal:   '정상',
  warning:  '주의',
  critical: '위험',
}

function TrendArrow({ value }: { value: number }) {
  if (value === 0) {
    return <span className="text-xs text-gray-400">변동없음</span>
  }
  const isUp = value > 0
  return (
    <span className={cn('text-xs font-medium flex items-center gap-0.5', isUp ? 'text-green-600' : 'text-red-600')}>
      {isUp ? '▲' : '▼'} {Math.abs(value).toFixed(1)}%
    </span>
  )
}

function formatAsOf(asOf?: string): string {
  if (!asOf) return ''
  try {
    const d = new Date(asOf)
    if (isNaN(d.getTime())) return asOf
    return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')} 기준`
  } catch {
    return asOf
  }
}

export function KPICard({ variant, value, unit, status, trend, asOf, onClick, loading }: KPICardProps) {
  if (loading) {
    return (
      <div className="rounded-lg border bg-card p-5 h-28 animate-pulse bg-muted" />
    )
  }

  return (
    <div
      role="button"
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={(e) => e.key === 'Enter' && onClick?.()}
      className={cn(
        'bg-white rounded-lg p-4 border-l-4 border border-border shadow-sm transition-shadow',
        statusBorderColors[status],
        onClick && 'cursor-pointer hover:shadow-md',
      )}
      onClick={onClick}
    >
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm text-gray-500 flex items-center gap-1.5">
          <span>{variantIcons[variant]}</span>
          {variantLabels[variant]}
        </span>
        <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', statusBadgeColors[status])}>
          {statusLabels[status]}
        </span>
      </div>

      <div className="text-3xl font-bold text-gray-900">
        {value}
        <span className="text-sm font-normal text-gray-500 ml-1">{unit}</span>
      </div>

      <div className="flex items-center justify-between mt-2">
        <TrendArrow value={trend} />
        {asOf && (
          <span className="text-xs text-gray-400">{formatAsOf(asOf)}</span>
        )}
      </div>
    </div>
  )
}
