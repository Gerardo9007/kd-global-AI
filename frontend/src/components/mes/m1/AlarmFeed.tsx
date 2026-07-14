'use client'

import { cn } from '@/lib/utils'
import type { AlarmLike } from './AlertBanner'

interface AlarmFeedProps {
  alarms:   AlarmLike[]
  onAck:    (id: string | number) => void
  loading?: boolean
  isPending?: boolean
}

type Severity = 'critical' | 'warning' | 'info'

const severityConfig: Record<Severity, { border: string; bg: string; badge: string; label: string }> = {
  critical: { border: 'border-red-200',    bg: 'bg-red-50',    badge: 'bg-red-100 text-red-700',    label: '위험' },
  warning:  { border: 'border-yellow-200', bg: 'bg-yellow-50', badge: 'bg-yellow-100 text-yellow-700', label: '주의' },
  info:     { border: 'border-gray-200',   bg: 'bg-white',     badge: 'bg-gray-100 text-gray-700',   label: '정보' },
}

function getSeverity(alarm: AlarmLike): Severity {
  const s = alarm.severity ?? alarm.type ?? 'info'
  if (s === 'critical') return 'critical'
  if (s === 'warning')  return 'warning'
  return 'info'
}

function formatTime(alarm: AlarmLike): string {
  const raw = (alarm as Record<string, unknown>)['time'] as string | undefined
  if (raw) return raw
  const ca  = (alarm as Record<string, unknown>)['created_at'] as string | undefined
  if (!ca) return ''
  try {
    const d = new Date(ca)
    return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`
  } catch {
    return ''
  }
}

export function AlarmFeed({ alarms, onAck, loading, isPending }: AlarmFeedProps) {
  if (loading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-14 rounded-lg bg-muted animate-pulse" />
        ))}
      </div>
    )
  }

  if (alarms.length === 0) {
    return (
      <div className="flex items-center justify-center h-16 text-sm text-muted-foreground rounded-lg border border-dashed">
        활성 알람이 없습니다.
      </div>
    )
  }

  return (
    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
      {alarms.map((alarm) => {
        const sev = getSeverity(alarm)
        const cfg = severityConfig[sev]
        const time = formatTime(alarm)
        const eqName = alarm.equipment_id ?? alarm.equipment

        return (
          <div
            key={alarm.id}
            className={cn(
              'flex items-center gap-3 p-3 rounded-lg border',
              cfg.border, cfg.bg,
            )}
          >
            <span className={cn('text-[10px] px-1.5 py-0.5 rounded-full font-medium flex-shrink-0', cfg.badge)}>
              {cfg.label}
            </span>

            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{alarm.message}</p>
              {eqName && (
                <p className="text-xs text-gray-500 truncate">{eqName}</p>
              )}
            </div>

            {time && (
              <span className="text-xs text-gray-400 flex-shrink-0">{time}</span>
            )}

            {!alarm.acked ? (
              <button
                onClick={() => onAck(alarm.id)}
                disabled={isPending}
                className={cn(
                  'text-xs px-2 py-1 bg-white border border-gray-300 rounded hover:bg-gray-50',
                  'transition-colors flex-shrink-0',
                  isPending && 'opacity-50 cursor-not-allowed',
                )}
              >
                확인
              </button>
            ) : (
              <span className="text-xs text-gray-400 flex-shrink-0">확인됨</span>
            )}
          </div>
        )
      })}
    </div>
  )
}
