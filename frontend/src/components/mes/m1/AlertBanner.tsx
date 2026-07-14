'use client'

import { cn } from '@/lib/utils'

export interface AlarmLike {
  id:        string | number
  severity?: string
  type?:     string
  message:   string
  equipment_id?: string
  equipment?: string
  acked:     boolean
}

interface AlertBannerProps {
  alarms: AlarmLike[]
}

/**
 * BR-4 준수: critical 미확인 알람은 강제 노출, 닫기 버튼 없음
 */
export function AlertBanner({ alarms }: AlertBannerProps) {
  const critical = alarms.filter(
    (a) => (a.severity === 'critical' || a.type === 'critical') && !a.acked,
  )

  if (critical.length === 0) return null

  return (
    <div
      role="alert"
      aria-live="assertive"
      aria-atomic="true"
      className={cn(
        'bg-red-600 text-white px-4 py-3 rounded-lg',
        'flex items-start gap-3',
      )}
    >
      {/* 경고 아이콘 */}
      <svg
        className="h-5 w-5 flex-shrink-0 mt-0.5"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
        />
      </svg>

      <div className="flex-1 min-w-0">
        <p className="font-semibold text-sm">
          위험 알람 {critical.length}건 — 즉시 확인 필요
        </p>
        <ul className="mt-1 space-y-0.5">
          {critical.map((alarm) => (
            <li key={alarm.id} className="text-sm opacity-90 truncate">
              {(alarm.equipment_id ?? alarm.equipment)
                ? `[${alarm.equipment_id ?? alarm.equipment}] `
                : ''}
              {alarm.message}
            </li>
          ))}
        </ul>
      </div>
      {/* 닫기 버튼 없음 — BR-4 */}
    </div>
  )
}
