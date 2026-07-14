'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

export interface AlarmItem {
  id: string
  equipment_id: string
  equipment_name: string
  alarm_type: string
  severity: string
  message: string
  metric_type?: string | null
  metric_value?: number | null
  triggered_at: string
  acked_at?: string | null
  acked_by_name?: string | null
  is_active: boolean
}

interface AlarmListProps {
  alarms: AlarmItem[]
  onAck: (alarmId: string) => Promise<void>
  compact?: boolean
  maxHeight?: string
  className?: string
}

const SEVERITY_ICONS: Record<string, string> = {
  critical: '🔴',
  warning:  '🟡',
  info:     '🔵',
}

function relativeTime(iso: string): string {
  try {
    const diffMs = Date.now() - new Date(iso).getTime()
    const diffMin = Math.floor(diffMs / 60_000)
    if (diffMin < 1) return '방금 전'
    if (diffMin < 60) return `${diffMin}분 전`
    const diffH = Math.floor(diffMin / 60)
    if (diffH < 24) return `${diffH}시간 전`
    return `${Math.floor(diffH / 24)}일 전`
  } catch {
    return iso
  }
}

export function AlarmList({ alarms, onAck, compact = false, maxHeight, className }: AlarmListProps) {
  const [ackingIds, setAckingIds] = useState<Set<string>>(new Set())

  const displayed = compact ? alarms.slice(0, 3) : alarms
  const extraCount = compact ? Math.max(0, alarms.length - 3) : 0

  async function handleAck(id: string) {
    setAckingIds(prev => new Set(prev).add(id))
    try {
      await onAck(id)
    } finally {
      setAckingIds(prev => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
    }
  }

  if (alarms.length === 0) {
    return (
      <div className={cn('flex flex-col items-center justify-center py-8 text-muted-foreground', className)}>
        <span className="text-2xl mb-2">✅</span>
        <p className="text-sm">활성 알람 없음</p>
      </div>
    )
  }

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <div
        className="flex flex-col gap-1 overflow-y-auto"
        style={maxHeight ? { maxHeight } : undefined}
      >
        {displayed.map(alarm => (
          <div
            key={alarm.id}
            className={cn(
              'flex items-start gap-3 px-3 py-2.5 rounded-lg border text-sm',
              alarm.severity === 'critical'
                ? 'bg-red-50 border-red-200 dark:bg-red-950/20 dark:border-red-800'
                : 'bg-card border-border'
            )}
          >
            <span className="text-base shrink-0 mt-0.5" aria-hidden="true">
              {SEVERITY_ICONS[alarm.severity] ?? '⚪'}
            </span>

            <div className="flex-1 min-w-0">
              <p className="font-medium text-foreground truncate">{alarm.equipment_name}</p>
              <p className="text-muted-foreground text-xs mt-0.5 line-clamp-2">{alarm.message}</p>
              <p className="text-muted-foreground text-[11px] mt-1">{relativeTime(alarm.triggered_at)}</p>
            </div>

            <div className="shrink-0 mt-0.5">
              {alarm.is_active ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  disabled={ackingIds.has(alarm.id)}
                  onClick={() => handleAck(alarm.id)}
                >
                  {ackingIds.has(alarm.id) ? (
                    <span className="animate-pulse">처리중...</span>
                  ) : '확인'}
                </Button>
              ) : (
                <div className="text-xs text-muted-foreground text-right">
                  <p>확인됨</p>
                  {alarm.acked_by_name && (
                    <p className="text-[10px]">{alarm.acked_by_name}</p>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {compact && extraCount > 0 && (
        <a
          href="/process/data-monitoring#alarms"
          className="text-xs text-primary hover:underline text-center mt-1"
        >
          외 {extraCount}건 더 보기
        </a>
      )}
    </div>
  )
}
