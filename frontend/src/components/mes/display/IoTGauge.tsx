'use client'

import { cn } from '@/lib/utils'
import type { StatusType } from '@/types/mes'

interface IoTGaugeProps {
  label: string
  value: number
  unit: string
  min: number
  max: number
  warningThreshold: number
  criticalThreshold: number
  timestamp?: Date
  connected?: boolean
  className?: string
}

function getStatus(value: number, warn: number, crit: number): StatusType {
  if (value >= crit) return 'critical'
  if (value >= warn) return 'warning'
  return 'normal'
}

const STATUS_COLORS: Record<string, string> = {
  normal: 'var(--color-mes-normal)',
  warning: 'var(--color-mes-warning)',
  critical: 'var(--color-mes-critical)',
}

export function IoTGauge({ label, value, unit, min, max, warningThreshold, criticalThreshold, timestamp, connected = true, className }: IoTGaugeProps) {
  const status = connected ? getStatus(value, warningThreshold, criticalThreshold) : 'pending'
  const pct = Math.min(Math.max((value - min) / (max - min), 0), 1)
  const color = connected ? STATUS_COLORS[status] : '#9CA3AF'

  // 반원 SVG 게이지 (180도)
  const R = 40; const cx = 50; const cy = 50
  const arc = (angle: number) => {
    const rad = (angle - 180) * Math.PI / 180
    return { x: cx + R * Math.cos(rad), y: cy + R * Math.sin(rad) }
  }
  const endAngle = pct * 180
  const end = arc(endAngle)
  const largeArc = endAngle > 90 ? 1 : 0

  return (
    <div className={cn('flex flex-col items-center rounded-xl border border-border bg-card p-4 gap-1', className)}>
      {/* 반원 SVG */}
      <svg viewBox="0 0 100 55" className="w-24">
        {/* 배경 트랙 */}
        <path d="M 10 50 A 40 40 0 0 1 90 50" fill="none" stroke="#E2E8F0" strokeWidth="8" strokeLinecap="round" />
        {/* 값 아크 */}
        {pct > 0 && (
          <path
            d={`M 10 50 A 40 40 0 ${largeArc} 1 ${end.x.toFixed(1)} ${end.y.toFixed(1)}`}
            fill="none"
            stroke={color}
            strokeWidth="8"
            strokeLinecap="round"
          />
        )}
        {/* 값 텍스트 */}
        <text x="50" y="44" textAnchor="middle" fontSize="14" fontWeight="700" fill={color}>
          {connected ? value : '—'}
        </text>
        <text x="50" y="54" textAnchor="middle" fontSize="8" fill="#94A3B8">{unit}</text>
      </svg>

      <p className="text-xs font-medium text-foreground text-center">{label}</p>

      {/* 연결 상태 */}
      <div className="flex items-center gap-1">
        <span
          className={cn('w-1.5 h-1.5 rounded-full', connected ? 'animate-pulse' : '')}
          style={{ background: connected ? color : '#9CA3AF' }}
        />
        <span className="text-[10px] text-muted-foreground">
          {connected ? (timestamp ? timestamp.toLocaleTimeString('ko-KR') : '연결됨') : '연결 없음'}
        </span>
      </div>
    </div>
  )
}
