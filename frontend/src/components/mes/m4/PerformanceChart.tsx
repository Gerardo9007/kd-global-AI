'use client'

import { LineChart } from '@/components/mes/data/LineChart'
import { cn } from '@/lib/utils'

interface PerformanceData {
  period: string
  on_time_rate: number
  target_rate: number
  avg_delay_days: number
  total_count: number
  on_time_count: number
}

interface PerformanceChartProps {
  data: PerformanceData[]
  currentRate: number
  targetRate?: number
  className?: string
}

function getGaugeColor(rate: number): string {
  if (rate >= 95) return '#22c55e'
  if (rate >= 80) return '#f59e0b'
  return '#ef4444'
}

function getGaugeLabel(rate: number): string {
  if (rate >= 95) return '목표 달성'
  if (rate >= 80) return '주의'
  return '개선 필요'
}

export function PerformanceChart({
  data,
  currentRate,
  targetRate = 95,
  className,
}: PerformanceChartProps) {
  const gaugeColor = getGaugeColor(currentRate)
  const gaugeLabel = getGaugeLabel(currentRate)

  // 반원 SVG 게이지 계산 (0~180도)
  const radius = 70
  const cx = 100
  const cy = 90
  const circumference = Math.PI * radius  // 반원 둘레
  const angle = (currentRate / 100) * 180  // 0~180도
  const targetAngle = (targetRate / 100) * 180

  // 호 path 계산
  function polarToCartesian(angleDeg: number) {
    const rad = (angleDeg - 180) * (Math.PI / 180)
    return {
      x: cx + radius * Math.cos(rad),
      y: cy + radius * Math.sin(rad),
    }
  }

  const startPt = polarToCartesian(0)
  const endPt = polarToCartesian(angle)
  const targetPt = polarToCartesian(targetAngle)
  const largeArc = angle > 90 ? 1 : 0
  const targetLargeArc = targetAngle > 90 ? 1 : 0

  const lineChartData = data.map(d => ({ label: d.period, value: d.on_time_rate }))

  return (
    <div className={cn('space-y-4', className)}>
      {/* 반원 게이지 */}
      <div className="rounded-xl border border-border bg-card p-4">
        <p className="text-sm font-medium text-muted-foreground mb-2">이번 달 납기 준수율</p>
        <div className="flex flex-col items-center">
          <svg viewBox="0 0 200 110" className="w-48 h-24">
            {/* 배경 반원 */}
            <path
              d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
              fill="none"
              stroke="#e5e7eb"
              strokeWidth="14"
              strokeLinecap="round"
            />
            {/* 진행 반원 */}
            {currentRate > 0 && (
              <path
                d={`M ${startPt.x} ${startPt.y} A ${radius} ${radius} 0 ${largeArc} 1 ${endPt.x} ${endPt.y}`}
                fill="none"
                stroke={gaugeColor}
                strokeWidth="14"
                strokeLinecap="round"
              />
            )}
            {/* 목표선 (점선) */}
            <line
              x1={cx}
              y1={cy}
              x2={targetPt.x}
              y2={targetPt.y}
              stroke="#9ca3af"
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />
            {/* 중앙 텍스트 */}
            <text x={cx} y={cy - 5} textAnchor="middle" className="fill-foreground" fontSize="22" fontWeight="700">
              {currentRate.toFixed(1)}%
            </text>
            <text x={cx} y={cy + 14} textAnchor="middle" fontSize="10" fill={gaugeColor} fontWeight="600">
              {gaugeLabel}
            </text>
            <text x={cx - radius + 4} y={cy + 16} textAnchor="start" fontSize="9" fill="#9ca3af">0%</text>
            <text x={cx + radius - 4} y={cy + 16} textAnchor="end" fontSize="9" fill="#9ca3af">100%</text>
          </svg>
          <p className="text-xs text-muted-foreground mt-1">목표: {targetRate}% (점선)</p>
        </div>
      </div>

      {/* 월별 추이 LineChart */}
      <LineChart
        data={lineChartData}
        threshold={targetRate}
        unit="%"
        height={180}
        title="월별 납기 준수율 추이"
        color="#3b82f6"
      />
    </div>
  )
}
