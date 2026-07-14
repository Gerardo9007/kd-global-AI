'use client'

import { cn } from '@/lib/utils'
import type { EquipmentStatusItem } from '@/lib/api/endpoints/dashboard'

interface EquipmentGridProps {
  equipment: EquipmentStatusItem[]
  loading?:  boolean
  onSelect?: (eq: EquipmentStatusItem) => void
}

type EqStatus = 'running' | 'warning' | 'critical' | 'offline'

const statusConfig: Record<EqStatus, { bg: string; border: string; text: string; dot: string }> = {
  running:  { bg: 'bg-green-50',  border: 'border-green-300',  text: '정상가동', dot: 'bg-green-500' },
  warning:  { bg: 'bg-yellow-50', border: 'border-yellow-300', text: '주의',    dot: 'bg-yellow-500' },
  critical: { bg: 'bg-red-50',    border: 'border-red-300',    text: '위험',    dot: 'bg-red-500 animate-pulse' },
  offline:  { bg: 'bg-gray-50',   border: 'border-gray-300',   text: '오프라인', dot: 'bg-gray-400' },
}

function getStatusConfig(status: string) {
  return statusConfig[status as EqStatus] ?? statusConfig.offline
}

function getDisplayName(eq: EquipmentStatusItem): string {
  return eq.equipment_name ?? eq.name ?? eq.equipment_id
}

function getUtilization(eq: EquipmentStatusItem): number {
  return eq.utilization ?? eq.uptime ?? 0
}

export function EquipmentGrid({ equipment, loading, onSelect }: EquipmentGridProps) {
  if (loading) {
    return (
      <div className="grid grid-cols-4 gap-3">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-24 rounded-lg bg-muted animate-pulse" />
        ))}
      </div>
    )
  }

  if (equipment.length === 0) {
    return (
      <div className="flex items-center justify-center h-24 text-sm text-muted-foreground rounded-lg border border-dashed">
        설비 데이터가 없습니다.
      </div>
    )
  }

  return (
    <div className="grid grid-cols-4 gap-3">
      {equipment.map((eq) => {
        const cfg  = getStatusConfig(eq.status)
        const util = getUtilization(eq)

        return (
          <div
            key={eq.equipment_id}
            role={onSelect ? 'button' : undefined}
            tabIndex={onSelect ? 0 : undefined}
            onKeyDown={(e) => e.key === 'Enter' && onSelect?.(eq)}
            onClick={() => onSelect?.(eq)}
            className={cn(
              'rounded-lg p-3 border-2 flex flex-col gap-1',
              cfg.bg, cfg.border,
              onSelect && 'cursor-pointer hover:shadow-md transition-shadow',
            )}
          >
            <div className="flex items-center gap-1.5">
              <span className={cn('w-2 h-2 rounded-full flex-shrink-0', cfg.dot)} />
              <span className="text-[11px] font-medium truncate">{getDisplayName(eq)}</span>
            </div>
            {eq.line && (
              <span className="text-[10px] text-gray-500">{eq.line}</span>
            )}
            <span className="text-xs text-gray-500">{cfg.text}</span>
            <span className="text-base font-bold tabular-nums">
              {util.toFixed(0)}<span className="text-xs font-normal text-gray-500">%</span>
            </span>
          </div>
        )
      })}
    </div>
  )
}
