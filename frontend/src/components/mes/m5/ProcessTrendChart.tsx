'use client'

import { cn } from '@/lib/utils'

export interface TrendPoint {
  recorded_at: string
  value: number
  unit?: string | null
}

interface ProcessTrendChartProps {
  points: TrendPoint[]
  metricType: string
  warnMax?: number
  critMax?: number
  height?: number
  className?: string
}

const METRIC_LABELS: Record<string, string> = {
  temperature: '온도',
  pressure: '압력',
  current: '전류',
}

const METRIC_UNITS: Record<string, string> = {
  temperature: '°C',
  pressure: 'bar',
  current: 'A',
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })
  } catch {
    return iso
  }
}

export function ProcessTrendChart({
  points,
  metricType,
  warnMax,
  critMax,
  height = 160,
  className,
}: ProcessTrendChartProps) {
  if (points.length === 0) {
    return (
      <div
        className={cn('flex items-center justify-center rounded-lg border bg-card text-muted-foreground text-sm', className)}
        style={{ height }}
      >
        데이터 없음
      </div>
    )
  }

  const values = points.map(p => p.value)
  const minVal = Math.min(...values)
  const maxVal = Math.max(...values)
  const padding = (maxVal - minVal) * 0.1 || 1
  const yMin = minVal - padding
  const yMax = maxVal + padding
  const yRange = yMax - yMin

  const W = 600
  const H = height - 40 // reserve space for labels
  const MARGIN = { left: 44, right: 16, top: 12, bottom: 24 }
  const plotW = W - MARGIN.left - MARGIN.right
  const plotH = H - MARGIN.top - MARGIN.bottom

  const toX = (i: number) => MARGIN.left + (i / (points.length - 1)) * plotW
  const toY = (v: number) => MARGIN.top + (1 - (v - yMin) / yRange) * plotH

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.value).toFixed(1)}`)
    .join(' ')

  const unit = points[0]?.unit ?? METRIC_UNITS[metricType] ?? ''

  // Tick labels: show 6 evenly spaced time labels
  const tickIndices = [0, Math.floor(points.length * 0.2), Math.floor(points.length * 0.4),
    Math.floor(points.length * 0.6), Math.floor(points.length * 0.8), points.length - 1]

  return (
    <div className={cn('rounded-lg border bg-card p-3', className)}>
      <p className="text-xs text-muted-foreground mb-2">
        {METRIC_LABELS[metricType] ?? metricType} ({unit}) — 최근 {points.length}개 포인트
      </p>
      <svg
        viewBox={`0 0 ${W} ${H + 40}`}
        className="w-full"
        style={{ height }}
        aria-label={`${metricType} 추이 차트`}
      >
        {/* Y-axis grid lines */}
        {[0, 0.25, 0.5, 0.75, 1].map(frac => {
          const y = MARGIN.top + frac * plotH
          const v = yMax - frac * yRange
          return (
            <g key={frac}>
              <line
                x1={MARGIN.left} y1={y} x2={MARGIN.left + plotW} y2={y}
                stroke="#E2E8F0" strokeWidth={0.5}
              />
              <text x={MARGIN.left - 4} y={y + 3} textAnchor="end" fontSize={9} fill="#94A3B8">
                {v.toFixed(1)}
              </text>
            </g>
          )
        })}

        {/* Warn threshold line */}
        {warnMax !== undefined && warnMax >= yMin && warnMax <= yMax && (
          <line
            x1={MARGIN.left} y1={toY(warnMax)} x2={MARGIN.left + plotW} y2={toY(warnMax)}
            stroke="#F59E0B" strokeWidth={1} strokeDasharray="4 3"
          />
        )}

        {/* Crit threshold line */}
        {critMax !== undefined && critMax >= yMin && critMax <= yMax && (
          <line
            x1={MARGIN.left} y1={toY(critMax)} x2={MARGIN.left + plotW} y2={toY(critMax)}
            stroke="#EF4444" strokeWidth={1} strokeDasharray="4 3"
          />
        )}

        {/* Data line */}
        <path d={linePath} fill="none" stroke="#3B82F6" strokeWidth={1.5} strokeLinejoin="round" />

        {/* X-axis time labels */}
        {tickIndices.map(idx => {
          if (idx >= points.length) return null
          return (
            <text
              key={idx}
              x={toX(idx)} y={MARGIN.top + plotH + 16}
              textAnchor="middle" fontSize={8} fill="#94A3B8"
            >
              {formatTime(points[idx].recorded_at)}
            </text>
          )
        })}
      </svg>
    </div>
  )
}
