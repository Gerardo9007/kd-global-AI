'use client'

import { StatusBadge } from '@/components/mes/feedback/StatusBadge'
import type { StatusType } from '@/types/mes'
import { cn } from '@/lib/utils'

interface ShipmentPlanCardProps {
  shipment: {
    id: string
    shipment_no: string
    customer_name: string
    planned_date: string
    actual_date?: string | null
    status: string
    item_count: number
    carrier?: string | null
    is_on_time?: boolean | null
  }
  onClick?: (id: string) => void
  className?: string
}

const STATUS_TYPE_MAP: Record<string, StatusType> = {
  planned:         'pending',
  quality_pending: 'info',
  quality_pass:    'approved',
  dispatched:      'warning',
  in_transit:      'info',
  delivered:       'approved',
  cancelled:       'critical',
}

const STATUS_LABEL_MAP: Record<string, string> = {
  planned:         '출하 계획',
  quality_pending: '품질 검사 대기',
  quality_pass:    '품질 통과',
  dispatched:      '출하 완료',
  in_transit:      '운송 중',
  delivered:       '납품 완료',
  cancelled:       '취소',
}

export function ShipmentPlanCard({ shipment, onClick, className }: ShipmentPlanCardProps) {
  const statusType = STATUS_TYPE_MAP[shipment.status] ?? 'pending'
  const statusLabel = STATUS_LABEL_MAP[shipment.status] ?? shipment.status

  return (
    <div
      className={cn(
        'rounded-xl border border-border bg-card p-4 shadow-sm transition-shadow',
        onClick && 'cursor-pointer hover:shadow-md',
        className
      )}
      onClick={() => onClick?.(shipment.id)}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={(e) => e.key === 'Enter' && onClick?.(shipment.id)}
    >
      <div className="flex items-start justify-between mb-2">
        <span className="text-sm font-semibold text-foreground font-mono">
          {shipment.shipment_no}
        </span>
        <StatusBadge status={statusType} label={statusLabel} size="sm" />
      </div>

      <p className="text-base font-medium text-foreground mb-3">{shipment.customer_name}</p>

      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <div>
          <span className="font-medium">계획일</span>
          <span className="ml-1">{shipment.planned_date}</span>
        </div>
        <div>
          <span className="font-medium">품목수</span>
          <span className="ml-1">{shipment.item_count}건</span>
        </div>
        {shipment.carrier && (
          <div className="col-span-2">
            <span className="font-medium">운송사</span>
            <span className="ml-1">{shipment.carrier}</span>
          </div>
        )}
      </div>

      {shipment.is_on_time !== null && shipment.is_on_time !== undefined && (
        <div className="mt-2 pt-2 border-t border-border">
          <span className="text-xs font-medium">납기준수 </span>
          {shipment.is_on_time ? (
            <span className="text-xs text-green-600 font-semibold">✓ 준수</span>
          ) : (
            <span className="text-xs text-red-500 font-semibold">✗ 지연</span>
          )}
        </div>
      )}
    </div>
  )
}
