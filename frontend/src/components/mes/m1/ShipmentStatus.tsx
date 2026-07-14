'use client'

import { cn } from '@/lib/utils'
import type { ShipmentScheduleItem } from '@/lib/api/endpoints/dashboard'

interface ShipmentStatusProps {
  schedule: ShipmentScheduleItem[]
  loading?: boolean
}

type ShipStatus = 'normal' | 'warning' | 'critical'

const statusConfig: Record<ShipStatus, { badge: string; label: string }> = {
  normal:   { badge: 'bg-green-100 text-green-700',    label: '정상' },
  warning:  { badge: 'bg-yellow-100 text-yellow-700',  label: '지연위험' },
  critical: { badge: 'bg-red-100 text-red-700',        label: '지연' },
}

function getStatusCfg(status: string) {
  return statusConfig[status as ShipStatus] ?? statusConfig.normal
}

function getOrderNo(item: ShipmentScheduleItem): string {
  return item.order_no ?? item.order ?? ''
}
function getCustomer(item: ShipmentScheduleItem): string {
  return item.customer_name ?? item.customer ?? ''
}
function getDate(item: ShipmentScheduleItem): string {
  return item.planned_date ?? item.dueDate ?? ''
}
function getProgress(item: ShipmentScheduleItem): number {
  return item.production_progress ?? item.progress ?? 0
}

export function ShipmentStatus({ schedule, loading }: ShipmentStatusProps) {
  if (loading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-12 rounded-lg bg-muted animate-pulse" />
        ))}
      </div>
    )
  }

  if (schedule.length === 0) {
    return (
      <div className="flex items-center justify-center h-16 text-sm text-muted-foreground rounded-lg border border-dashed">
        출하 일정이 없습니다.
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {schedule.map((item, idx) => {
        const cfg      = getStatusCfg(item.status)
        const progress = getProgress(item)

        return (
          <div
            key={item.id ?? getOrderNo(item) ?? idx}
            className="flex items-center gap-3 p-2.5 rounded-lg border border-border bg-white text-sm"
          >
            <span className={cn('text-[10px] px-1.5 py-0.5 rounded-full font-medium flex-shrink-0', cfg.badge)}>
              {cfg.label}
            </span>

            <div className="flex-1 min-w-0">
              <p className="font-medium truncate">
                {getCustomer(item)}
                {item.item && <span className="font-normal text-gray-600"> · {item.item}</span>}
              </p>
              <p className="text-xs text-gray-500 truncate">{getOrderNo(item)}</p>
            </div>

            <span className="text-xs text-gray-400 flex-shrink-0">{getDate(item)}</span>

            <div className="flex items-center gap-1.5 flex-shrink-0 w-28">
              <div className="flex-1 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full transition-all',
                    item.status === 'critical' ? 'bg-red-500' :
                    item.status === 'warning'  ? 'bg-yellow-500' : 'bg-green-500',
                  )}
                  style={{ width: `${Math.min(progress, 100)}%` }}
                />
              </div>
              <span className="text-xs tabular-nums w-8 text-right">{progress}%</span>
            </div>
          </div>
        )
      })}
    </div>
  )
}
